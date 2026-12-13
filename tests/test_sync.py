"""Тесты сервера синхронизации: python3 -m unittest discover -s tests (из корня репозитория)."""
import http.client
import json
import os
import socket
import sys
import tempfile
import threading
import time
import unittest

TMP = tempfile.mkdtemp()
os.environ["SYNC_DB"] = os.path.join(TMP, "rooms.db")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "server"))
import sync  # noqa: E402

STATE = {"state": {"weeks": []}, "checked": {}}


class SyncTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sync.init_db()
        cls.srv = sync.Server(("127.0.0.1", 0), sync.Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def setUp(self):
        sync._hits.clear()
        sync._creates.clear()

    def req(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        data = None if body is None else (body if isinstance(body, bytes) else json.dumps(body).encode())
        h = {"Content-Type": "application/json"}
        h.update(headers or {})
        c.request(method, path, body=data, headers=h)
        r = c.getresponse()
        raw = r.read()
        c.close()
        return r.status, (json.loads(raw) if raw else None), r

    def raw(self, text):
        s = socket.create_connection(("127.0.0.1", self.port), timeout=5)
        s.sendall(text.encode())
        out = b""
        while True:
            chunk = s.recv(65536)
            if not chunk:
                break
            out += chunk
        s.close()
        return int(out.split(b" ", 2)[1])

    def new_room(self, ip="10.0.0.1"):
        st, j, _ = self.req("POST", "/api/rooms", headers={"X-Forwarded-For": ip})
        self.assertEqual(st, 201)
        return j["code"]

    def test_health_get_and_head(self):
        self.assertEqual(self.req("GET", "/api/health")[0], 200)
        st, body, r = self.req("HEAD", "/api/health")
        self.assertEqual(st, 200)
        self.assertIsNone(body)
        self.assertEqual(r.getheader("Server"), "menu-sync")
        self.assertEqual(r.getheader("X-Content-Type-Options"), "nosniff")

    def test_put_get_conflict(self):
        code = self.new_room()
        self.assertEqual(self.req("PUT", f"/api/rooms/{code}", {"rev": 0, "data": STATE})[0], 200)
        st, j, _ = self.req("PUT", f"/api/rooms/{code}", {"rev": 0, "data": STATE})
        self.assertEqual(st, 409)
        self.assertEqual(j["rev"], 1)
        st, j, _ = self.req("GET", f"/api/rooms/{code}")
        self.assertEqual((st, j["rev"], j["data"]), (200, 1, STATE))

    def test_bad_requests_are_400(self):
        code = self.new_room()
        path = f"/api/rooms/{code}"
        self.assertEqual(self.req("PUT", path, {"rev": True, "data": STATE})[0], 400)
        self.assertEqual(self.req("PUT", path, {"rev": -1, "data": STATE})[0], 400)
        self.assertEqual(self.req("PUT", path, {"rev": 0, "data": {"state": {}}})[0], 400)
        self.assertEqual(self.req("PUT", path, {"rev": 0, "data": {"checked": {}}})[0], 400)
        self.assertEqual(self.req("PUT", path, b"[" * 100000 + b"]" * 100000)[0], 400)
        deep = b'{"rev":0,"data":{"state":' + b'{"a":' * 50000 + b"1" + b"}" * 50000 + b',"checked":{}}}'
        self.assertEqual(self.req("PUT", path, deep)[0], 400)
        self.assertEqual(self.raw(f"PUT {path} HTTP/1.1\r\nHost: x\r\nContent-Length: abc\r\n\r\n"), 400)
        self.assertEqual(self.raw(f"PUT {path} HTTP/1.1\r\nHost: x\r\nContent-Length: 99999999\r\n\r\n"), 400)
        # после всех плохих запросов комната цела
        self.assertEqual(self.req("GET", path)[1]["rev"], 0)

    def test_xff_uses_last_address(self):
        old = sync.REQS_PER_IP_MINUTE
        sync.REQS_PER_IP_MINUTE = 3
        try:
            codes = [self.req("GET", "/api/health", headers={"X-Forwarded-For": f"6.6.6.{i}, 9.9.9.9"})[0] for i in range(5)]
            self.assertEqual(codes, [200, 200, 200, 429, 429])  # подмена слева не помогает
            self.assertEqual(self.req("GET", "/api/health", headers={"X-Forwarded-For": "9.9.9.9, 8.8.8.8"})[0], 200)
        finally:
            sync.REQS_PER_IP_MINUTE = old

    def test_ipv6_by_64(self):
        self.assertEqual(sync.norm_ip("2a01:db8:1:2:aaaa::1"), sync.norm_ip("2a01:db8:1:2:bbbb::9"))
        self.assertNotEqual(sync.norm_ip("2a01:db8:1:2::1"), sync.norm_ip("2a01:db8:1:3::1"))
        self.assertEqual(sync.norm_ip(" 1.2.3.4 "), "1.2.3.4")
        self.assertEqual(sync.norm_ip("::ffff:1.2.3.4"), "1.2.3.4")

    def test_allow_fifo_not_clear(self):
        old = sync.MAX_BUCKET
        sync.MAX_BUCKET = 50
        try:
            b = {}
            for i in range(5):
                self.assertTrue(sync.allow(b, "busy", 5, 60))
            for i in range(200):
                sync.allow(b, f"ip{i}", 5, 60)
            self.assertLessEqual(len(b), 50)
            # самый активный адрес вытеснился по очереди, но лимит у недавних сохраняется
            for i in range(4):
                sync.allow(b, "ip199", 5, 60)
            self.assertFalse(sync.allow(b, "ip199", 5, 60))
        finally:
            sync.MAX_BUCKET = old

    def test_room_limits_and_cleanup(self):
        import contextlib
        with contextlib.closing(sync.db()) as con:
            con.execute("DELETE FROM rooms")
            now = int(time.time())
            con.execute("INSERT INTO rooms VALUES ('aaaaaaaaaaaa', 0, '{}', ?, ?)", (now - 2 * 86400, now - 2 * 86400))
            con.execute("INSERT INTO rooms VALUES ('bbbbbbbbbbbb', 3, '{}', ?, ?)", (now - 200 * 86400, now - 200 * 86400))
            con.execute("INSERT INTO rooms VALUES ('cccccccccccc', 3, '{}', ?, ?)", (now - 200 * 86400, now - 86400))
        old = sync.MAX_ROOMS
        sync.MAX_ROOMS = 2
        try:
            self.new_room("10.1.1.1")  # чистка перед созданием убирает пустую и заброшенную
            with contextlib.closing(sync.db()) as con:
                codes = {r[0] for r in con.execute("SELECT code FROM rooms")}
            self.assertNotIn("aaaaaaaaaaaa", codes)
            self.assertNotIn("bbbbbbbbbbbb", codes)
            self.assertIn("cccccccccccc", codes)
            st = self.req("POST", "/api/rooms", headers={"X-Forwarded-For": "10.1.1.2"})[0]
            self.assertEqual(st, 503)
        finally:
            sync.MAX_ROOMS = old

    def test_create_rate_limit(self):
        sts = [self.req("POST", "/api/rooms", headers={"X-Forwarded-For": "10.9.9.9"})[0] for _ in range(6)]
        self.assertEqual(sts, [201] * 5 + [429])


if __name__ == "__main__":
    unittest.main()


class ThreadCapTest(unittest.TestCase):
    def test_slow_clients_do_not_spawn_threads(self):
        srv = sync.Server(("127.0.0.1", 0), sync.Handler, max_threads=3)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            before = threading.active_count()
            slow = []
            for _ in range(8):  # подключаются и молчат
                s = socket.create_connection(("127.0.0.1", port), timeout=5)
                slow.append(s)
            time.sleep(0.5)
            self.assertLessEqual(threading.active_count() - before, 3 + 1)
            for s in slow:
                s.close()
            time.sleep(0.3)
            # после того как медленные ушли, сервер отвечает
            deadline = time.time() + 15
            while True:
                try:
                    c = http.client.HTTPConnection("127.0.0.1", port, timeout=12)
                    try:
                        c.request("GET", "/api/health")
                        self.assertEqual(c.getresponse().status, 200)
                    finally:
                        c.close()
                    break
                except (OSError, http.client.HTTPException):
                    if time.time() > deadline:
                        raise
                    time.sleep(0.5)
        finally:
            srv.shutdown()
            srv.server_close()

