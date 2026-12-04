"""Unit tests for POST /api/library web creator and listen.py guesser long-polling."""

import json
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import server as game_server


def post_json(url, data, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = Request(url, data=json.dumps(data, ensure_ascii=False).encode(), headers=headers)
    with urlopen(req, timeout=10) as resp:
        return resp.status, json.load(resp)


class WebCreatorAndListenTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="commission_ext_"))
        cfg = json.loads((ROOT / "game.json").read_text(encoding="utf-8-sig"))
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), game_server.Handler)
        self.httpd.store = game_server.Store(self.tmp / "rooms.sqlite", cfg)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=2)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_post_library_creator_and_conflict_and_no_spoiler_leak(self):
        custom = {
            "id": "night-tea-test",
            "revision": 1,
            "teaching": False,
            "title": "深夜茶摊测试卡",
            "brief": "今晚帮我在巷口摆一张热茶小桌。",
            "facts": "摊主刚忙完搬家，想请老邻居临别前坐一会儿。",
            "conditions": [
                {"condition": "免费请熟人喝茶", "counterexample": "按杯收高价茶位费"},
                {"condition": "留两把空椅子让人坐下聊天", "counterexample": "只打包不让停留"},
            ],
        }
        status, res = post_json(f"{self.base}/api/library", custom)
        self.assertEqual(status, 201)
        self.assertEqual(res["status"], "已入库")
        self.assertEqual(res["card"]["id"], "night-tea-test")
        # Public library card must NOT leak facts or conditions!
        self.assertNotIn("facts", res["card"])
        self.assertNotIn("conditions", res["card"])
        self.assertTrue(any(c["id"] == "night-tea-test" for c in res["library"]["cards"]))

        # Same id + revision with modified content -> 409 conflict
        modified = dict(custom, title="改名冲突测试")
        with self.assertRaises(HTTPError) as ctx:
            post_json(f"{self.base}/api/library", modified)
        self.assertEqual(ctx.exception.code, 409)

        # Open a room using the newly created card and play full listen.py loop!
        _, room_info = post_json(
            f"{self.base}/api/rooms",
            {"id": "night-tea-test", "revision": 1, "role": "guesser"},
        )
        rid = room_info["room_id"]
        guesser_seat = self.tmp / "guesser.json"
        guesser_seat.write_text(
            json.dumps({"url": f"{self.base}/api/rooms/{rid}", "role": "guesser", "token": room_info["token"]}),
            encoding="utf-8",
        )
        # Claim client seat
        gview = game_server.Store.use(self.httpd.store, rid, room_info["token"])
        invite_code = gview["invites"]["client"]
        _, client_info = post_json(
            f"{self.base}/api/rooms/{rid}/claim",
            {"role": "client", "invite": invite_code, "nonce": secrets.token_hex(16)},
        )
        client_seat = self.tmp / "client.json"
        client_seat.write_text(
            json.dumps({"url": f"{self.base}/api/rooms/{rid}", "role": "client", "token": client_info["token"]}),
            encoding="utf-8",
        )

        # Start guesser `--ask ... --wait` in a subprocess while client answers 0.25s later!
        guesser_proc = subprocess.Popen(
            [
                sys.executable, "-X", "utf8", "-B", str(ROOT / "listen.py"),
                str(guesser_seat), "--ask", "请问这桌热茶是要收费的吗？", "--wait",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
        )
        try:
            # Client listens and immediately catches question 1
            c_wait = subprocess.run(
                [sys.executable, "-X", "utf8", "-B", str(ROOT / "listen.py"), str(client_seat)],
                capture_output=True, text=True, encoding="utf-8", timeout=10, check=True,
            )
            c_snap = json.loads(c_wait.stdout)
            self.assertEqual(c_snap["status"], "questions")
            self.assertEqual(c_snap["pending"][0]["number"], 1)

            # Client answers via listen.py --answer
            time.sleep(0.1)
            c_ans = subprocess.run(
                [
                    sys.executable, "-X", "utf8", "-B", str(ROOT / "listen.py"),
                    str(client_seat), "--answer", "1", "--kind", "no", "--detail", "熟人来喝不收钱。",
                ],
                capture_output=True, text=True, encoding="utf-8", timeout=10, check=True,
            )
            self.assertEqual(json.loads(c_ans.stdout)["status"], "answered")

            # Guesser `--ask --wait` wakes up automatically with the client's answer!
            g_out, g_err = guesser_proc.communicate(timeout=10)
            self.assertEqual(guesser_proc.returncode, 0, g_err)
            g_snap = json.loads(g_out)
            self.assertEqual(g_snap["status"], "answered")
            self.assertEqual(g_snap["turns"][0]["answer"]["kind"], "no")
            self.assertIn("不收钱", g_snap["turns"][0]["answer"]["detail"])
            self.assertNotIn("conditions", g_snap)

            # Guesser submits guesses cleanly via --submit
            g_sub = subprocess.run(
                [
                    sys.executable, "-X", "utf8", "-B", str(ROOT / "listen.py"),
                    str(guesser_seat), "--submit", "免费请熟人喝茶", "留座位让人坐下聊天",
                ],
                capture_output=True, text=True, encoding="utf-8", timeout=10, check=True,
            )
            sub_snap = json.loads(g_sub.stdout)
            self.assertEqual(sub_snap["status"], "judging")
            self.assertEqual(len(sub_snap["submission"]), 2)
        finally:
            if guesser_proc.poll() is None:
                guesser_proc.kill()

    def test_question_cjk_equivalent_limit(self):
        _, room_info = post_json(
            f"{self.base}/api/rooms",
            {"id": "bookstall", "revision": 2, "role": "guesser"},
        )
        rid = room_info["room_id"]
        tok = room_info["token"]
        # Default limit is 50 CJK-equivalent
        view = game_server.Store.use(self.httpd.store, rid, tok)
        self.assertEqual(view["rules"]["question_char_limit"], 50)

        # 51 CJK chars -> 400 rejected
        with self.assertRaises(HTTPError) as ctx1:
            post_json(f"{self.base}/api/rooms/{rid}/ask", {"version": 0, "question": "字" * 51}, tok)
        self.assertEqual(ctx1.exception.code, 400)

        # 50 CJK chars -> passes
        status, res = post_json(
            f"{self.base}/api/rooms/{rid}/ask", {"version": 0, "question": "字" * 50}, tok
        )
        self.assertEqual(status, 200)
        v = res["version"]

        # 101 ASCII chars (= 50.5 CJK) -> 400 rejected
        with self.assertRaises(HTTPError) as ctx2:
            post_json(f"{self.base}/api/rooms/{rid}/ask", {"version": v, "question": "a" * 101}, tok)
        self.assertEqual(ctx2.exception.code, 400)

        # 100 ASCII chars (= 50 CJK) -> passes
        status, res = post_json(
            f"{self.base}/api/rooms/{rid}/ask", {"version": v, "question": "a" * 100}, tok
        )
        self.assertEqual(status, 200)
        v = res["version"]

        # Mixed 40 CJK + 21 ASCII (= 50.5 CJK) -> 400 rejected
        with self.assertRaises(HTTPError) as ctx3:
            post_json(
                f"{self.base}/api/rooms/{rid}/ask",
                {"version": v, "question": ("问" * 40) + ("x" * 21)},
                tok,
            )
        self.assertEqual(ctx3.exception.code, 400)

        # Mixed 40 CJK + 20 ASCII (= 50.0 CJK) -> passes
        status, _ = post_json(
            f"{self.base}/api/rooms/{rid}/ask",
            {"version": v, "question": ("问" * 40) + ("x" * 20)},
            tok,
        )
        self.assertEqual(status, 200)

        # Custom per-room limit (e.g. 20 CJK-equivalent) is enforced
        _, custom_room = post_json(
            f"{self.base}/api/rooms",
            {
                "id": "bookstall",
                "revision": 2,
                "role": "guesser",
                "rules": {
                    "max_questions": 8,
                    "points_per_hit": 1,
                    "extra_guesses": 2,
                    "question_char_limit": 20,
                    "allow_early": True,
                    "answer_mode": "layered",
                },
            },
        )
        with self.assertRaises(HTTPError) as ctx4:
            post_json(
                f"{self.base}/api/rooms/{custom_room['room_id']}/ask",
                {"version": 0, "question": "字" * 21},
                custom_room["token"],
            )
        self.assertEqual(ctx4.exception.code, 400)


if __name__ == "__main__":
    unittest.main()
