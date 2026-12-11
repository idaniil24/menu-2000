#!/usr/bin/env python3
"""Синхронизация общего плана меню на двоих.

Без внешних зависимостей: стандартная библиотека Python 3.8+ и SQLite.
Слушает 127.0.0.1, наружу выставляется через Caddy (HTTPS).

API (JSON):
  GET  /api/health                 -> {"ok": true}
  POST /api/rooms                  -> {"code": "...", "rev": 0}           создать комнату
  GET  /api/rooms/<code>           -> {"rev": n, "data": {...}}           прочитать
  PUT  /api/rooms/<code>  {"rev": n, "data": {...}}
                                   -> {"rev": n+1}                         записать, если rev совпал
                                   -> 409 {"rev": m, "data": {...}}        если кто-то записал раньше
Код комнаты — это и есть ключ доступа: кто знает код, тот видит и правит план.
"""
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

ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"  # без похожих символов
CODE_RE = re.compile(r"^[a-z2-9]{12}$")

_lock = threading.Lock()
_hits = {}      # ip -> [timestamps] за последнюю минуту
_creates = {}   # ip -> [timestamps] за последний час


def db():
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.execute("PRAGMA journal_mode=WAL")
    return con


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with db() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS rooms (
            code TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL,
            created INTEGER NOT NULL, updated INTEGER NOT NULL)""")


def allow(bucket, ip, limit, window):
    now = time.time()
    with _lock:
        arr = [t for t in bucket.get(ip, []) if now - t < window]
        ok = len(arr) < limit
        if ok:
            arr.append(now)
        bucket[ip] = arr
        if len(bucket) > 10000:   # не даём словарю расти бесконечно
            bucket.clear()
        return ok


class Handler(BaseHTTPRequestHandler):
    server_version = "menu-sync/1"

    def log_message(self, fmt, *args):  # без кодов комнат в логах
        pass

    def client_ip(self):
        ip = self.client_address[0]
        if ip in ("127.0.0.1", "::1"):
            fwd = self.headers.get("X-Forwarded-For", "")
            if fwd:
                ip = fwd.split(",")[0].strip()
        return ip

    def cors(self):
        origin = self.headers.get("Origin", "")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, PUT, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Max-Age", "86400")

    def reply(self, status, obj=None):
        body = b"" if obj is None else json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            return None
        try:
            return json.loads(self.rfile.read(n).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return None

    def guard(self):
        if not allow(_hits, self.client_ip(), REQS_PER_IP_MINUTE, 60):
            self.reply(429, {"error": "too many requests"})
            return False
        return True

    def room_code(self):
        m = re.match(r"^/api/rooms/([^/?#]+)$", self.path.split("?")[0])
        if not m or not CODE_RE.match(m.group(1)):
            return None
        return m.group(1)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        if not self.guard():
            return
        if self.path.split("?")[0] == "/api/health":
            return self.reply(200, {"ok": True})
        code = self.room_code()
        if not code:
            return self.reply(404, {"error": "not found"})
        with db() as con:
            row = con.execute("SELECT rev, data FROM rooms WHERE code=?", (code,)).fetchone()
        if not row:
            return self.reply(404, {"error": "no such room"})
        self.reply(200, {"rev": row[0], "data": json.loads(row[1])})

    def do_POST(self):
        if not self.guard():
            return
        if self.path.split("?")[0] != "/api/rooms":
            return self.reply(404, {"error": "not found"})
        if not allow(_creates, self.client_ip(), MAX_ROOMS_PER_IP_HOUR, 3600):
            return self.reply(429, {"error": "too many rooms"})
        now = int(time.time())
        with db() as con:
            for _ in range(5):
                code = "".join(secrets.choice(ALPHABET) for _ in range(12))
                try:
                    con.execute("INSERT INTO rooms VALUES (?, 0, '{}', ?, ?)", (code, now, now))
                    break
                except sqlite3.IntegrityError:
                    continue
            else:
                return self.reply(500, {"error": "try again"})
        self.reply(201, {"code": code, "rev": 0})

    def do_PUT(self):
        if not self.guard():
            return
        code = self.room_code()
        if not code:
            return self.reply(404, {"error": "not found"})
        body = self.read_json()
        if not isinstance(body, dict) or not isinstance(body.get("rev"), int) or not isinstance(body.get("data"), dict):
            return self.reply(400, {"error": "bad body"})
        data = json.dumps(body["data"], ensure_ascii=False, separators=(",", ":"))
        with db() as con:
            con.execute("BEGIN IMMEDIATE")
            row = con.execute("SELECT rev, data FROM rooms WHERE code=?", (code,)).fetchone()
            if not row:
                return self.reply(404, {"error": "no such room"})
            if row[0] != body["rev"]:
                return self.reply(409, {"rev": row[0], "data": json.loads(row[1])})
            con.execute("UPDATE rooms SET rev=rev+1, data=?, updated=? WHERE code=?", (data, int(time.time()), code))
        self.reply(200, {"rev": row[0] + 1})


def main():
    init_db()
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    srv.daemon_threads = True
    print(f"menu-sync on {HOST}:{PORT}, db {DB_PATH}, origins {sorted(ORIGINS)}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
