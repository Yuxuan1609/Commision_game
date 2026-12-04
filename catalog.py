"""Validate offline commissions and import immutable editions into the game database."""

from contextlib import closing, contextmanager
import argparse
import json
import re
import sqlite3
from pathlib import Path

from game_rules import GameError, integer, require, validate_card

ROOT = Path(__file__).resolve().parent


def validate_material(raw):
    require(isinstance(raw, dict), "委托须为 JSON 对象")
    keys = {"id", "revision", "teaching", "title", "brief", "facts", "conditions"}
    require(not (raw.keys() - keys), "委托含未知字段")
    code = raw.get("id")
    require(
        isinstance(code, str) and re.fullmatch(r"[a-z][a-z0-9_-]{0,63}", code),
        "id 须为小写字母开头的短标识，可含数字、下划线和连字符",
    )
    revision = integer(raw.get("revision"), 1, 999999, "题目版本")
    teaching = raw.get("teaching", False)
    require(type(teaching) is bool, "teaching 须为布尔值")
    card = validate_card(raw)
    for item in raw["conditions"]:
        require(
            set(item) == {"condition", "counterexample"},
            "条件项仅接受 condition 和 counterexample",
        )
    return {"id": code, "revision": revision, "teaching": teaching, **card}


def read_material(path):
    require(path.stat().st_size <= 262144, "委托文件过大")
    return validate_material(json.loads(path.read_text(encoding="utf-8-sig")))


@contextmanager
def database(path):
    with closing(sqlite3.connect(path, timeout=5)) as connection, connection:
        yield connection


def ensure_catalog(db):
    db.execute("""CREATE TABLE IF NOT EXISTS commissions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, material TEXT NOT NULL,
        PRIMARY KEY (id, revision))""")


def import_materials(db, cards):
    db.execute("BEGIN IMMEDIATE")
    ensure_catalog(db)
    statuses = []
    for card in cards:
        key = (card["id"], card["revision"])
        saved = db.execute(
            "SELECT material FROM commissions WHERE id=? AND revision=?", key
        ).fetchone()
        if saved:
            require(
                json.loads(saved[0]) == card,
                f"{key[0]} v{key[1]} 内容冲突，请提高版本号",
                409,
            )
            statuses.append("已存在")
        else:
            db.execute(
                "INSERT INTO commissions VALUES (?, ?, ?)",
                (*key, json.dumps(card, ensure_ascii=False)),
            )
            statuses.append("已入库")
    return statuses


def public_card(card):
    return {k: card[k] for k in ("id", "revision", "teaching", "title", "brief")}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="离线委托格式检查与入库")
    parser.add_argument("action", choices=("check", "import"))
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--db", type=Path, default=ROOT / "var" / "rooms.sqlite")
    args = parser.parse_args()
    try:
        cards = [read_material(path) for path in args.files]
        statuses = ["格式通过"] * len(cards)
        if args.action == "import":
            args.db.parent.mkdir(parents=True, exist_ok=True)
            with database(args.db) as db:
                statuses = import_materials(db, cards)
        for card, status in zip(cards, statuses):
            print(f"{card['id']} v{card['revision']} · {status}")
    except (GameError, OSError, ValueError, sqlite3.Error) as exc:
        parser.exit(1, f"委托未导入：{exc}\n")
