"""Local three-seat requirements guessing game. Python 3.10+, standard library."""

import argparse
import hashlib
import hmac
import json
import mimetypes
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from game_rules import (
    GameError,
    field,
    integer,
    question_field,
    require,
    validate_card,
    validate_rules,
)
from catalog import (
    database,
    ensure_catalog,
    import_materials,
    public_card,
    read_material,
    validate_material,
)

ROOT = Path(__file__).resolve().parent
PLAYERS = ("client", "guesser")
OWNERS = {
    "seal": "author",
    "ask": "guesser",
    "answer": "client",
    "submit": "guesser",
    "grade": "author",
}
VERDICTS = {"yes", "no", "indifferent", "clarify", "context"}


def seat_key(seed, role):
    return hmac.new(seed, role.encode(), hashlib.sha256).hexdigest()


def role_for(seed, token, roles):
    for role in roles:
        if hmac.compare_digest(token.encode(), seat_key(seed, role).encode()):
            return role
    raise GameError("该凭证不能进入此牌桌", 403)


def project(room, role):
    phase = room["phase"]
    card = room["card"]
    view = {
        "role": role,
        "phase": phase,
        "version": room["version"],
        "turns": room["turns"],
        "rules": room["rules"],
        "allowed_actions": [],
    }
    referee = "judge" if "material" in room else "author"
    if "material" in room:
        view["material"] = room["material"]
    if phase == "draft" and role != "author":
        return view
    view.update(
        title=card["title"],
        brief=card["brief"],
        condition_count=len(card["conditions"]),
        submission_limit=len(card["conditions"]) + room["rules"].get("extra_guesses", 0),
    )
    if role in (referee, "client") or phase == "finished":
        view["conditions"] = card["conditions"]
        view["facts"] = card["facts"]
    if phase in ("judging", "finished"):
        view["submission"] = room["submission"]
    if phase == "finished":
        view["hits"] = room["hits"]
        view["reasons"] = room.get("reasons", [])
        view["score"] = sum(room["hits"]) * room["rules"]["points_per_hit"]
        view["max_score"] = len(card["conditions"]) * room["rules"]["points_per_hit"]
    if phase == "draft" and role == "author":
        view["allowed_actions"] = ["seal"]
    if phase == "playing":
        turns = room["turns"]
        pending = any(turn["answer"] is None for turn in turns)
        remaining = room["rules"]["max_questions"] - len(turns)
        if role == "guesser":
            if remaining:
                view["allowed_actions"].append("ask")
            if not pending and (not remaining or room["rules"]["allow_early"]):
                view["allowed_actions"].append("submit")
        if role == "client" and pending:
            view["allowed_actions"] = ["answer"]
    if phase == "judging" and role == referee:
        view["allowed_actions"] = ["grade"]
    return view


def apply_action(room, role, action, data):
    owner = "judge" if action == "grade" and "material" in room else OWNERS.get(action)
    require(owner == role, "此操作属于其他席位", 403)
    version = data.get("version")
    addressed = action == "answer" and "number" in data
    keyed = action == "ask" and "request_id" in data
    require(
        type(version) is int and 0 <= version <= room["version"]
        and (version == room["version"] or addressed or keyed),
        "牌桌已更新，请刷新后核对再操作",
        409,
    )
    q_limit = room["rules"].get("question_char_limit", 600)
    if keyed:
        request_id = field(data["request_id"], "提问请求标识", 96)
        previous = room.get("ask_requests", {}).get(request_id)
        if previous is not None:
            require(room["turns"][previous - 1]["question"] == question_field(data.get("question"), q_limit),
                    "同一请求标识已用于另一问", 409)
            return
    view = project(room, role)
    require(action in view["allowed_actions"], "当前回合不能执行此操作", 409)
    if action == "seal":
        card = validate_card(data)
        rules = validate_rules(data.get("rules"))
        room.update(card=card, rules=rules, phase="playing")
    elif action == "ask":
        room["turns"].append(
            {
                "number": len(room["turns"]) + 1,
                "question": question_field(data.get("question"), q_limit),
                "answer": None,
            }
        )
        if keyed:
            room.setdefault("ask_requests", {})[request_id] = len(room["turns"])
    elif action == "answer":
        if addressed:
            number = integer(data["number"], 1, len(room["turns"]), "题号")
            turn = room["turns"][number - 1]
            require(turn["answer"] is None, "这问已经有人回答了", 409)
        else:
            pending = [turn for turn in room["turns"] if turn["answer"] is None]
            require(len(pending) == 1 and pending[0] is room["turns"][-1],
                    "请按待答题号指定 number", 409)
            turn = pending[0]
        kind = data.get("kind")
        require(isinstance(kind, str) and kind in VERDICTS, "请选择回答类型")
        if room["rules"]["answer_mode"] == "closed":
            require(kind != "context", "封闭模式只接受明确判断或澄清")
        detail = field(
            data.get("detail", ""),
            "答语",
            200,
            optional=kind not in ("context", "clarify"),
        )
        if room["rules"]["answer_mode"] == "closed" and kind != "clarify":
            require(not detail, "封闭模式仅在澄清时附加文字")
        turn["answer"] = {"kind": kind, "detail": detail}
    elif action == "submit":
        guesses = data.get("guesses")
        require(
            isinstance(guesses, list)
            and 1 <= len(guesses) <= view["submission_limit"],
            f"请写 1 至 {view['submission_limit']} 条猜想，每行一条",
        )
        room.update(
            submission=[field(g, "复述", 600) for g in guesses], phase="judging"
        )
    elif action == "grade":
        hits = data.get("hits")
        require(
            isinstance(hits, list)
            and len(hits) == len(room["card"]["conditions"])
            and all(type(h) is bool for h in hits),
            "请逐条判定命中或未命中",
        )
        if "material" in room:
            reasons = data.get("reasons")
            require(
                isinstance(reasons, list) and len(reasons) == len(hits),
                "请为每条判定写一句理由",
            )
            room["reasons"] = [field(item, "判定理由", 600) for item in reasons]
        room.update(hits=hits, phase="finished")
    room["version"] += 1


class Store:
    def __init__(self, filename, configuration):
        filename.parent.mkdir(parents=True, exist_ok=True)
        self.filename = filename
        self.changed = threading.Condition()
        self.defaults = validate_rules(configuration["defaults"])
        with database(filename) as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, seed BLOB NOT NULL, state TEXT NOT NULL)"
            )
            ensure_catalog(db)
            starters = []
            materials_dir = ROOT / "materials"
            if materials_dir.is_dir():
                for path in sorted(materials_dir.glob("*.json")):
                    card = read_material(path)
                    if not db.execute(
                        "SELECT 1 FROM commissions WHERE id=? AND revision=?",
                        (card["id"], card["revision"]),
                    ).fetchone():
                        starters.append(card)
            if starters:
                import_materials(db, starters)
            sample = db.execute(
                "SELECT material FROM commissions WHERE id='bookstall' AND revision=2"
            ).fetchone()
            self.sample = validate_card(
                configuration.get("sample", json.loads(sample[0]))
            )

    def library(self):
        with database(self.filename) as db:
            cards = [
                public_card(json.loads(row[0]))
                for row in db.execute(
                    "SELECT material FROM commissions ORDER BY id, revision DESC"
                )
            ]
        return {
            "cards": sorted(cards, key=lambda c: not c["teaching"]),
            "defaults": self.defaults,
        }

    def add_material(self, data):
        card = validate_material(data)
        with database(self.filename) as db:
            status = import_materials(db, [card])[0]
        return {"status": status, "card": public_card(card), "library": self.library()}

    def open_table(self, data):
        code = field(data.get("id"), "题号", 64)
        rev = integer(data.get("revision"), 1, 999999, "题目版本")
        role = data.get("role")
        require(role in PLAYERS, "请选择甲方或乙方")
        rules = validate_rules(data.get("rules", self.defaults))
        room_id = secrets.token_hex(8)
        seed = secrets.token_bytes(32)
        with database(self.filename) as db:
            row = db.execute(
                "SELECT material FROM commissions WHERE id=? AND revision=?",
                (code, rev),
            ).fetchone()
            require(row, "未找到此版本的委托", 404)
            material = json.loads(row[0])
            room = {
                "phase": "playing",
                "version": 0,
                "host": role,
                "claims": {},
                "material": {
                    "id": code,
                    "revision": rev,
                    "teaching": material["teaching"],
                },
                "card": validate_card(material),
                "rules": rules,
                "turns": [],
            }
            db.execute(
                "INSERT INTO rooms VALUES (?, ?, ?)",
                (room_id, seed, json.dumps(room, ensure_ascii=False)),
            )
        return {"room_id": room_id, "role": role, "token": seat_key(seed, role)}

    def claim(self, room_id, data):
        role = data.get("role")
        require(role in (*PLAYERS, "judge"), "无效的受邀席位")
        invitation = field(data.get("invite"), "邀请", 128)
        nonce = field(data.get("nonce"), "领取标识", 128)
        require(len(nonce) >= 24, "领取标识至少 24 字符，请使用随机值")
        receipt = hashlib.sha256(nonce.encode()).hexdigest()
        with database(self.filename) as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT seed, state FROM rooms WHERE id=?", (room_id,)
            ).fetchone()
            require(row, "找不到牌桌", 404)
            seed, raw = row
            room = json.loads(raw)
            require(
                "material" in room
                and role != room["host"]
                and hmac.compare_digest(
                    invitation.encode(), seat_key(seed, "invite:" + role).encode()
                ),
                "邀请与席位不匹配",
                403,
            )
            if role == "judge":
                require(room["phase"] in ("judging", "finished"), "答卷尚未锁定", 409)
            old = room["claims"].get(role)
            require(
                old is None or old == receipt,
                "这个席位已被领取，请使用领取后的个人入口",
                409,
            )
            if old is None:
                room["claims"][role] = receipt
                db.execute(
                    "UPDATE rooms SET state=? WHERE id=?",
                    (json.dumps(room, ensure_ascii=False), room_id),
                )
        return {"room_id": room_id, "role": role, "token": seat_key(seed, role)}

    def create(self, use_sample):
        room_id = secrets.token_hex(8)
        seed = secrets.token_bytes(32)
        card = (
            self.sample
            if use_sample
            else {"title": "", "brief": "", "facts": "", "conditions": []}
        )
        room = {
            "phase": "draft",
            "version": 0,
            "card": card,
            "rules": self.defaults,
            "turns": [],
        }
        with database(self.filename) as db:
            db.execute(
                "INSERT INTO rooms VALUES (?, ?, ?)",
                (room_id, seed, json.dumps(room, ensure_ascii=False)),
            )
        return {"room_id": room_id, "author_token": seat_key(seed, "author")}

    def wait(self, room_id, token, after, timeout):
        deadline = time.monotonic() + timeout
        with self.changed:
            while True:
                view = self.use(room_id, token)
                remaining = deadline - time.monotonic()
                if view["version"] != after or view["phase"] == "finished" or remaining <= 0:
                    return view
                self.changed.wait(remaining)

    def use(self, room_id, token, action=None, data=None):
        with database(self.filename) as db:
            if action:
                db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT seed, state FROM rooms WHERE id=?", (room_id,)
            ).fetchone()
            require(row is not None, "找不到这张牌桌", 404)
            seed, raw = row
            room = json.loads(raw)
            eligible = (
                (room["host"], *room["claims"])
                if "material" in room
                else ("author", *PLAYERS)
            )
            role = role_for(seed, token, eligible)
            if action:
                if action == "grade" and "room_id" in data:
                    require(data["room_id"] == room_id, "判定文件属于另一张牌桌", 409)
                apply_action(room, role, action, data)
                db.execute(
                    "UPDATE rooms SET state=? WHERE id=?",
                    (json.dumps(room, ensure_ascii=False), room_id),
                )
            view = project(room, role)
            view["room_id"] = room_id
            if role == "author":
                view["seats"] = {r: seat_key(seed, r) for r in PLAYERS}
            if "material" in room and role in PLAYERS:
                invites = {}
                if role == room["host"] and room["phase"] == "playing":
                    opposing = "client" if role == "guesser" else "guesser"
                    if opposing not in room["claims"]:
                        invites[opposing] = seat_key(seed, "invite:" + opposing)
                if room["phase"] == "judging" and "judge" not in room["claims"]:
                    invites["judge"] = seat_key(seed, "invite:judge")
                view["invites"] = invites
        if action:
            with self.changed:
                self.changed.notify_all()
        return view


def judge_packet(view):
    require(view["role"] == "judge", "判卷包只向本局裁判提供", 403)
    require(view["phase"] in ("judging", "finished"), "答卷尚未锁定", 409)
    packet = {
        k: view[k]
        for k in (
            "room_id",
            "version",
            "material",
            "title",
            "brief",
            "facts",
            "rules",
            "conditions",
            "turns",
            "submission",
        )
    }
    packet["grading_basis"] = "只按封牌时的 conditions（私密底牌）逐条核对乙方答卷并说明理由。facts（核心动力／底细）和甲方即兴补充的偏好只供理解问答。每张底牌最多计分一次。"
    packet["verdict"] = {
        "room_id": view["room_id"],
        "version": view["version"],
        "hits": view.get("hits", [None] * view["condition_count"]),
        "reasons": view.get("reasons", [""] * view["condition_count"]),
    }
    return packet


def packet_markdown(packet):
    def quote(value):
        return "\n".join("    " + line for line in value.splitlines())

    lines = [
        "# 委托牌桌 · 人工判卷单",
        "",
        f"牌桌 `{packet['room_id']}` · 委托 `{packet['material']['id']}` v{packet['material']['revision']}",
        "",
        "## 公开委托",
        "",
        quote(packet["title"]),
        "",
        quote(packet["brief"]),
        "",
        "## 核心动力／底细（演绎参考）",
        "",
        quote(packet["facts"]),
        "",
        "## 判分规则",
        "",
        quote(json.dumps(packet["rules"], ensure_ascii=False)),
        "",
        packet["grading_basis"],
        "",
        "## 乙方最终答卷",
        "",
    ]
    lines += [quote(f"{i}. {g}") for i, g in enumerate(packet["submission"], 1)]
    lines += ["", "## 逐项判定", ""]
    for i, item in enumerate(packet["conditions"]):
        hit = packet["verdict"]["hits"][i]
        mark = "待判" if hit is None else ("命中" if hit else "未命中")
        lines += [
            f"### 条件 {i + 1}",
            "",
            quote(item["condition"]),
            "",
            quote("反例 · " + item["counterexample"]),
            "",
            "判定 · " + mark,
            "",
            quote("理由 · " + packet["verdict"]["reasons"][i]),
            "",
        ]
    lines += ["## 完整问答", ""]
    for turn in packet["turns"]:
        answer = turn["answer"]
        labels = {
            "yes": "是",
            "no": "否",
            "indifferent": "无所谓",
            "clarify": "请澄清",
            "context": "就事回答",
        }
        lines += [
            quote(f"第 {turn['number']} 问 · {turn['question']}"),
            quote(f"甲方 · {labels[answer['kind']]} {answer['detail']}"),
            "",
        ]
    return "\n".join(lines)


class Handler(BaseHTTPRequestHandler):
    def send_bytes(self, code, data, ctype, filename=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        if filename:
            self.send_header(
                "Content-Disposition", f'attachment; filename="{filename}"'
            )
        self.end_headers()
        self.wfile.write(data)

    def send_json(self, code, obj):
        self.send_bytes(
            code,
            json.dumps(obj, ensure_ascii=False).encode(),
            "application/json; charset=utf-8",
        )

    def route(self, method):
        url = urlsplit(self.path)
        path = url.path
        files = {
            "/": "web/index.html",
            "/style.css": "web/style.css",
            "/app.js": "web/app.js",
            "/api-guide": "API.md",
        }
        if method == "GET" and path in files:
            src = ROOT / files[path]
            ctype = (
                "text/plain"
                if path == "/api-guide"
                else mimetypes.guess_type(src.name)[0] or "text/plain"
            )
            self.send_bytes(200, src.read_bytes(), ctype + "; charset=utf-8")
            return
        data = {}
        if method == "POST":
            require(
                self.headers.get_content_type() == "application/json",
                "请求体须为 JSON",
                415,
            )
            length = self.headers.get("Content-Length", "")
            require(
                length.isdecimal() and 0 < int(length) <= 65536, "请求体长度无效", 413
            )
            try:
                data = json.loads(self.rfile.read(int(length)))
            except (ValueError, UnicodeError):
                raise GameError("JSON 解析失败")
            require(isinstance(data, dict), "请求体须为对象")
        if method == "GET" and path == "/api/sample":
            card = self.server.store.sample
            self.send_json(200, {"title": card["title"], "brief": card["brief"]})
            return
        if method == "GET" and path == "/api/library":
            self.send_json(200, self.server.store.library())
            return
        if method == "POST" and path == "/api/library":
            self.send_json(201, self.server.store.add_material(data))
            return
        parts = path.strip("/").split("/")
        require(parts[:2] == ["api", "rooms"], "没有此入口", 404)
        if method == "POST" and len(parts) == 2:
            if any(key in data for key in ("id", "revision", "role")):
                self.send_json(201, self.server.store.open_table(data))
                return
            template = data.get("template", "blank")
            require(template in ("bookstall", "blank"), "未知题卡")
            self.send_json(201, self.server.store.create(template == "bookstall"))
            return
        if method == "POST" and len(parts) == 4 and parts[3] == "claim":
            self.send_json(200, self.server.store.claim(parts[2], data))
            return
        is_packet = method == "GET" and len(parts) == 4 and parts[3] == "packet"
        is_wait = method == "GET" and len(parts) == 4 and parts[3] == "wait"
        require(
            is_packet or is_wait
            or (method == "GET" and len(parts) == 3)
            or (method == "POST" and len(parts) == 4 and parts[3] in OWNERS),
            "没有此入口",
            404,
        )
        auth = self.headers.get("Authorization", "")
        require(auth.startswith("Bearer ") and len(auth) > 7, "需要席位凭证", 401)
        if is_wait:
            query = parse_qs(url.query)
            after = query.get("after", ["-1"])[0]
            timeout = query.get("timeout", ["25"])[0]
            require(after == "-1" or (len(after) < 10 and after.isascii() and after.isdigit()), "after 须为版本号")
            require(len(timeout) <= 2 and timeout.isascii() and timeout.isdigit()
                    and 1 <= int(timeout) <= 30, "等待时间为 1 至 30 秒")
            self.send_json(200, self.server.store.wait(parts[2], auth[7:], int(after), int(timeout)))
            return
        view = self.server.store.use(
            parts[2], auth[7:], parts[3] if method == "POST" else None, data
        )
        if is_packet:
            packet = judge_packet(view)
            fmt = parse_qs(url.query).get("format", ["json"])[0]
            require(fmt in ("json", "md"), "支持 json 或 md 格式")
            if fmt == "md":
                self.send_bytes(
                    200,
                    packet_markdown(packet).encode(),
                    "text/markdown; charset=utf-8",
                    f"judging-{parts[2]}.md",
                )
            else:
                self.send_json(200, packet)
            return
        self.send_json(200, view)

    def handle_request(self, method):
        try:
            self.route(method)
        except GameError as exc:
            self.send_json(exc.status, {"error": str(exc)})
        except (ConnectionResetError, BrokenPipeError):
            pass
        except sqlite3.OperationalError:
            self.send_json(503, {"error": "牌桌暂时无法存取，请稍后重试"})

    def do_GET(self):
        self.handle_request("GET")

    def do_POST(self):
        self.handle_request("POST")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8792)
    parser.add_argument("--db", type=Path, default=ROOT / "var" / "rooms.sqlite")
    parser.add_argument("--config", type=Path, default=ROOT / "game.json")
    args = parser.parse_args()
    server = ThreadingHTTPServer((args.bind, args.port), Handler)
    server.store = Store(
        args.db, json.loads(args.config.read_text(encoding="utf-8-sig"))
    )
    print(f"牌桌已开启 http://{args.bind}:{server.server_port}/", flush=True)
    server.serve_forever()
