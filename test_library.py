import json
import secrets
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from catalog import database, import_materials, read_material, validate_material
from server import ROOT, GameError, Store, judge_packet


class LibraryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "game.sqlite"
        self.store = Store(self.db, json.loads((ROOT / "game.json").read_bytes()))
        self.card = read_material(ROOT / "materials/bookstall.json")

    def test_validation_and_atomic_import(self):
        new = dict(self.card, id="new-card")
        for bad in [
            dict(new, id="bad/id"),
            dict(new, revision=True),
            dict(new, secret=True),
            dict(new, conditions=new["conditions"] * 2),
            dict(new, title=" "),
        ]:
            with self.assertRaises(GameError):
                validate_material(bad)
        with self.assertRaises(GameError), database(self.db) as db:
            import_materials(db, [new, dict(self.card, brief="发生冲突")])
        self.assertNotIn("new-card", [c["id"] for c in self.store.library()["cards"]])
        with database(self.db) as db:
            self.assertEqual(import_materials(db, [self.card]), ["已存在"])

    def test_one_time_claims_and_independent_referee(self):
        room = self.store.open_table(dict(id="bookstall", revision=1, role="guesser"))
        rid, player = room["room_id"], room["token"]

        def get(token):
            return self.store.use(rid, token)

        invitation = get(player)["invites"]["client"]
        self.assertNotIn("conditions", get(player))
        self.assertNotIn("judge", get(player)["invites"])

        def redeem(nonce):
            claim = dict(role="client", invite=invitation, nonce=nonce)
            try:
                return self.store.claim(rid, claim)
            except GameError as exc:
                return exc.status

        nonces = [secrets.token_hex(16) for _ in range(2)]
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(redeem, nonces))
        self.assertEqual(results.count(409), 1)
        winner = 1 - results.index(409)
        self.assertEqual(redeem(nonces[winner]), results[winner])
        client = results[winner]["token"]
        self.assertIn("conditions", get(client))
        self.store.use(rid, player, "submit", dict(version=0, guesses=["当天接手"]))
        with self.assertRaises(GameError):
            judge_packet(get(player))
        invite = get(client)["invites"]["judge"]
        judge = self.store.claim(
            rid, dict(role="judge", invite=invite, nonce=secrets.token_hex(16))
        )["token"]
        packet = judge_packet(get(judge))
        verdict = dict(
            packet["verdict"], hits=[False, True], reasons=["未提及费用", "说清了当天"]
        )
        with self.assertRaises(GameError):
            self.store.use(rid, player, "grade", verdict)
        with self.assertRaises(GameError):
            self.store.use(rid, judge, "grade", dict(verdict, room_id="another"))
        self.assertEqual(self.store.use(rid, judge, "grade", verdict)["score"], 1)
        self.assertEqual(get(player)["reasons"], verdict["reasons"])
        with self.assertRaises(GameError):
            self.store.use(rid, judge, "grade", verdict)

    def test_snapshot_and_legacy_room(self):
        old = self.store.open_table(dict(id="bookstall", revision=1, role="client"))
        with database(self.db) as db:
            import_materials(db, [dict(self.card, revision=3, brief="另一句委托")])
        new = self.store.open_table(dict(id="bookstall", revision=3, role="client"))
        self.assertEqual(
            self.store.use(old["room_id"], old["token"])["brief"], self.card["brief"]
        )
        self.assertEqual(
            self.store.use(new["room_id"], new["token"])["brief"], "另一句委托"
        )
        for c in self.store.library()["cards"]:
            self.assertEqual(set(c), {"id", "revision", "teaching", "title", "brief"})
        legacy = self.store.create(True)
        author = self.store.use(legacy["room_id"], legacy["author_token"])
        self.assertEqual(author["allowed_actions"], ["seal"])
        self.assertEqual(set(author["seats"]), {"client", "guesser"})

    def test_pipelined_questions_wake_and_submit(self):
        rules = dict(self.store.defaults, max_questions=2)
        seat = self.store.open_table(dict(id="bookstall", revision=1, role="guesser", rules=rules))
        rid, player = seat["room_id"], seat["token"]
        invite = self.store.use(rid, player)["invites"]["client"]
        client = self.store.claim(rid, dict(role="client", invite=invite, nonce=secrets.token_hex(16)))["token"]

        def ask(label):
            return self.store.use(rid, player, "ask", dict(version=0, request_id=label, question=label))

        with ThreadPoolExecutor(4) as pool:
            waiter = pool.submit(self.store.wait, rid, client, 0, 10)
            list(pool.map(ask, ["甲", "乙", "甲"]))
            self.assertIn("answer", waiter.result(timeout=2)["allowed_actions"])

        view = self.store.use(rid, player)
        self.assertEqual(view["version"], 2)
        self.assertEqual({q["question"] for q in view["turns"]}, {"甲", "乙"})
        self.assertEqual(view["allowed_actions"], [])
        with self.assertRaises(GameError):
            ask("超额")
        with self.assertRaises(GameError):
            self.store.use(rid, client, "answer", dict(version=2, kind="no"))
        with self.assertRaises(GameError):
            self.store.use(rid, player, "submit", dict(version=2, guesses=["提前"]))
        self.store.use(rid, client, "answer", dict(version=2, number=2, kind="no"))
        with self.assertRaises(GameError):
            self.store.use(rid, client, "answer", dict(version=2, number=2, kind="yes"))
        self.store.use(rid, client, "answer", dict(version=2, number=1, kind="yes"))
        view = self.store.use(rid, player)
        self.assertEqual([q["answer"]["kind"] for q in view["turns"]], ["yes", "no"])
        self.assertEqual(view["submission_limit"], 4)
        with self.assertRaises(GameError):
            self.store.use(rid, player, "submit", dict(version=4, guesses=["猜想"]*5))
        self.store.use(rid, player, "submit", dict(version=4, guesses=["一", "二", "三", "四"]))
        invite = self.store.use(rid, player)["invites"]["judge"]
        judge = self.store.claim(rid, dict(role="judge", invite=invite, nonce=secrets.token_hex(16)))["token"]
        result = self.store.use(rid, judge, "grade", dict(version=5, hits=[True, True], reasons=["一", "三"]))
        self.assertEqual((len(result["submission"]), result["score"], result["max_score"]), (4, 2, 2))

    def test_extra_guesses_snapshot(self):
        for extra in (0, 3, 8):
            rules = dict(self.store.defaults, extra_guesses=extra)
            seat = self.store.open_table(dict(id="bookstall", revision=1, role="guesser", rules=rules))
            self.assertEqual(self.store.use(seat["room_id"], seat["token"])["submission_limit"], 2 + extra)
        with database(self.db) as db:
            row = db.execute("SELECT state FROM rooms WHERE id=?", (seat["room_id"],)).fetchone()
            old_room = json.loads(row[0])
            del old_room["rules"]["extra_guesses"]
            db.execute("UPDATE rooms SET state=? WHERE id=?", (json.dumps(old_room), seat["room_id"]))
        self.assertEqual(self.store.use(seat["room_id"], seat["token"])["submission_limit"], 2)


if __name__ == "__main__":
    unittest.main()
