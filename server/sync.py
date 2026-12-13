#!/usr/bin/env python3
"""Синхронизация общего плана меню на двоих.

Без внешних зависимостей: стандартная библиотека Python 3.8+ и SQLite.
Слушает 127.0.0.1, наружу выставляется через Caddy (HTTPS).

API (JSON):
  GET  /api/health                 -> {"ok": true}       (HEAD /api/health -> 200 без тела)
  POST /api/rooms                  -> {"code": "...", "rev": 0}           создать комнату
  GET  /api/rooms/<code>           -> {"rev": n, "data": {...}}           прочитать
  PUT  /api/rooms/<code>  {"rev": n, "data": {"state": {...}, "checked": {...}}}
                                   -> {"rev": n+1}                         записать, если rev совпал
                                   -> 409 {"rev": m, "data": {...}}        если кто-то записал раньше
Код комнаты — это и есть ключ доступа: кто знает код, тот видит и правит план.
"""
import contextlib
import ipaddress
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("SYNC_HOST", "127.0.0.1")
PORT = int(os.environ.get("SYNC_PORT", "8787"))
DB_PATH = os.environ.get("SYNC_DB", "/var/lib/menu-sync/rooms.db")
ORIGINS = {o.strip() for o in os.environ.get("SYNC_ORIGINS", "https://idaniil24.github.io").split(",") if o.strip()}
MAX_BODY = 512 * 1024          # план с несколькими неделями весит десятки КБ
MAX_ROOMS_PER_IP_HOUR = 5
REQS_PER_IP_MINUTE = 240
MAX_ROOMS = int(os.environ.get("SYNC_MAX_ROOMS", "2000"))
EMPTY_ROOM_TTL = 24 * 3600         # созданная, но ни разу не записанная комната
IDLE_ROOM_TTL = 180 * 24 * 3600    # комната, которую полгода никто не трогал
MAX_BUCKET = 10000                 # сколько адресов помним для лимитов
MAX_THREADS = int(os.environ.get("SYNC_MAX_THREADS", "12"))  # потоков на запросы одновременно (TasksMax=64, 768 МБ RAM)

ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"  # без похожих символов
CODE_RE = re.compile(r"^[a-z2-9]{12}$")

_lock = threading.Lock()
_hits = {}      # адрес -> [время запросов за последнюю минуту]
_creates = {}   # адрес -> [время создания комнат за последний час]


def db():
    con = sqlite3.connect(DB_PATH, timeout=10, isolation_level=None)  # транзакции открываем сами
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA busy_timeout=10000")
    return con


def init_db():
    os.makedirs(os.path.dirname(DB_PATH) or ".", exist_ok=True)
    with contextlib.closing(db()) as con:
        con.execute("""CREATE TABLE IF NOT EXISTS rooms (
            code TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL,
            created INTEGER NOT NULL, updated INTEGER NOT NULL)""")


def cleanup(con, now=None):
    """Удаляет пустые комнаты старше суток и заброшенные комнаты старше полугода."""
    now = int(now if now is not None else time.time())
    con.execute("DELETE FROM rooms WHERE rev=0 AND created < ?", (now - EMPTY_ROOM_TTL,))
    con.execute("DELETE FROM rooms WHERE updated < ?", (now - IDLE_ROOM_TTL,))


def allow(bucket, key, limit, window):
    """Скользящее окно на адрес. Старые адреса вытесняются по очереди, а не все сразу."""
    now = time.time()
    with _lock:
        arr = [t for t in bucket.pop(key, []) if now - t < window]
        ok = len(arr) < limit
        if ok:
            arr.append(now)
        bucket[key] = arr  # в конец словаря: порядок ключей = порядок последней активности
        if len(bucket) > MAX_BUCKET:
            for k in [k for k, v in bucket.items() if not v or now - v[-1] >= window]:
                del bucket[k]
            while len(bucket) > MAX_BUCKET:
                del bucket[next(iter(bucket))]
        return ok


def norm_ip(raw):
    """IPv4 как есть, IPv6 — до сети /64 (у одного абонента их целая сеть)."""
    try:
        ip = ipaddress.ip_address(raw.strip().strip("[]"))
    except ValueError:
        return raw.strip()[:64] or "?"
    if ip.version == 6:
        if ip.ipv4_mapped:
            return str(ip.ipv4_mapped)
        return str(ipaddress.ip_network(f"{ip}/64", strict=False))
    return str(ip)


def valid_data(d):
    return isinstance(d, dict) and isinstance(d.get("state"), dict) and isinstance(d.get("checked"), dict)


class BadRequest(Exception):
    pass


class Handler(BaseHTTPRequestHandler):
    server_version = "menu-sync"
    sys_version = ""
    timeout = 10                 # медленный клиент не держит поток дольше 10 секунд
    protocol_version = "HTTP/1.0"

    def log_message(self, fmt, *args):  # без кодов комнат в логах
        pass

    def version_string(self):  # без версии Python в заголовке Server
        return self.server_version

    def client_ip(self):
        ip = self.client_address[0]
        if ip in ("127.0.0.1", "::1"):
            fwd = self.headers.get("X-Forwarded-For", "")
            if fwd:
                # Caddy дописывает настоящий адрес в конец; всё, что левее, мог прислать сам клиент
                ip = fwd.split(",")[-1]
        return norm_ip(ip)

    def cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, PUT, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Max-Age", "86400")

    def reply(self, status, obj=None, head=False):
        body = b"" if obj is None else json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body and not head:
            self.wfile.write(body)

    def read_json(self):
        try:
            n = int(self.headers.get("Content-Length") or "")
        except ValueError:
            raise BadRequest("bad length")
        if n <= 0:
            raise BadRequest("empty body")
        if n > MAX_BODY:
            raise BadRequest("too large")
        raw = self.rfile.read(n)
        if len(raw) != n:
            raise BadRequest("short body")
        try:
            return json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError, RecursionError):
            raise BadRequest("bad json")

    def guard(self):
        if not allow(_hits, self.client_ip(), REQS_PER_IP_MINUTE, 60):
            self.reply(429, {"error": "too many requests"})
            return False
        return True

    def path_only(self):
        return self.path.split("?")[0]

    def room_code(self):
        m = re.match(r"^/api/rooms/([^/?#]+)$", self.path_only())
        if not m or not CODE_RE.match(m.group(1)):
            return None
        return m.group(1)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        if self.path_only() == "/api/health":
            return self.reply(200, {"ok": True}, head=True)
        self.reply(404, {"error": "not found"}, head=True)

    def do_GET(self):
        if not self.guard():
            return
        if self.path_only() == "/api/health":
            return self.reply(200, {"ok": True})
        code = self.room_code()
        if not code:
            return self.reply(404, {"error": "not found"})
        with contextlib.closing(db()) as con:
            row = con.execute("SELECT rev, data FROM rooms WHERE code=?", (code,)).fetchone()
        if not row:
            return self.reply(404, {"error": "no such room"})
        self.reply(200, {"rev": row[0], "data": json.loads(row[1])})

    def do_POST(self):
        if not self.guard():
            return
        if self.path_only() != "/api/rooms":
            return self.reply(404, {"error": "not found"})
        if not allow(_creates, self.client_ip(), MAX_ROOMS_PER_IP_HOUR, 3600):
            return self.reply(429, {"error": "too many rooms"})
        now = int(time.time())
        status, out = 500, {"error": "try again"}
        with contextlib.closing(db()) as con:
            con.execute("BEGIN IMMEDIATE")
            try:
                cleanup(con, now)
                if con.execute("SELECT COUNT(*) FROM rooms").fetchone()[0] >= MAX_ROOMS:
                    status, out = 503, {"error": "server full"}
                else:
                    for _ in range(5):
                        code = "".join(secrets.choice(ALPHABET) for _ in range(12))
                        try:
                            con.execute("INSERT INTO rooms VALUES (?, 0, '{}', ?, ?)", (code, now, now))
                        except sqlite3.IntegrityError:
                            continue
                        status, out = 201, {"code": code, "rev": 0}
                        break
                con.execute("COMMIT")
            except Exception:
                con.execute("ROLLBACK")
                raise
        self.reply(status, out)

    def do_PUT(self):
        if not self.guard():
            return
        code = self.room_code()
        if not code:
            return self.reply(404, {"error": "not found"})
        try:
            body = self.read_json()
            if not isinstance(body, dict):
                raise BadRequest("bad body")
            rev = body.get("rev")
            if type(rev) is not int or rev < 0 or not valid_data(body.get("data")):
                raise BadRequest("bad body")
            data = json.dumps(body["data"], ensure_ascii=False, separators=(",", ":"))
        except (BadRequest, RecursionError, ValueError):
            self.close_connection = True
            return self.reply(400, {"error": "bad request"})
        status, out = 500, {"error": "try again"}
        with contextlib.closing(db()) as con:
            con.execute("BEGIN IMMEDIATE")
            try:
                row = con.execute("SELECT rev, data FROM rooms WHERE code=?", (code,)).fetchone()
                if not row:
                    status, out = 404, {"error": "no such room"}
                elif row[0] != rev:
                    status, out = 409, {"rev": row[0], "data": json.loads(row[1])}
                else:
                    con.execute("UPDATE rooms SET rev=rev+1, data=?, updated=? WHERE code=?", (data, int(time.time()), code))
                    status, out = 200, {"rev": row[0] + 1}
                con.execute("COMMIT")
            except Exception:
                con.execute("ROLLBACK")
                raise
        self.reply(status, out)  # ответ уже после транзакции: медленный клиент не держит блокировку базы


class Server(ThreadingHTTPServer):
    """Не больше MAX_THREADS потоков на запросы: медленные подключения не исчерпают лимит потоков сервиса.
    Лишние ждут свободного места в очереди ядра (request_queue_size), а не плодят потоки."""
    daemon_threads = True
    request_queue_size = 64

    def __init__(self, *a, max_threads=None, **kw):
        self._slots = threading.BoundedSemaphore(max_threads or MAX_THREADS)
        super().__init__(*a, **kw)

    def process_request(self, request, client_address):
        # ждём свободный слот; если за 5 секунд не освободился — закрываем подключение, поток не создаём
        if not self._slots.acquire(timeout=5):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self._slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._slots.release()


def janitor():
    while True:
        time.sleep(3600)
        try:
            with contextlib.closing(db()) as con:
                cleanup(con)
        except sqlite3.Error:
            pass


def main():
    init_db()
    with contextlib.closing(db()) as con:
        cleanup(con)
    threading.Thread(target=janitor, daemon=True).start()
    srv = Server((HOST, PORT), Handler)
    print(f"menu-sync on {HOST}:{PORT}, db {DB_PATH}, origins {sorted(ORIGINS)}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
