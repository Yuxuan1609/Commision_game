"""Long-poll and act for either Client (甲方) or Guesser (乙方) in an Agent's current session."""

import argparse
import json
import secrets
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # A seat's Bearer credential belongs to its original room server.


def request(seat, suffix="", data=None, timeout=40):
    headers = {"Authorization": "Bearer " + seat["token"]}
    body = None
    if data is not None:
        body = json.dumps(data, ensure_ascii=False).encode()
        headers["Content-Type"] = "application/json"
    req = Request(seat["url"].rstrip("/") + suffix, headers=headers, data=body)
    host = (urlsplit(seat["url"]).hostname or "").lower()
    handlers = [NoRedirect]
    if host in ("127.0.0.1", "localhost", "::1"):
        handlers.append(ProxyHandler({}))
    with build_opener(*handlers).open(req, timeout=timeout) as response:
        return json.load(response)


def pending(view):
    return [turn for turn in view["turns"] if turn["answer"] is None]


def snapshot(view):
    result = {key: view[key] for key in ("room_id", "role", "phase", "version")}
    if view["role"] == "client":
        if view["phase"] == "playing" and pending(view):
            result.update(
                status="questions",
                pending=pending(view),
                brief=view["brief"],
                facts=view["facts"],
                conditions=view["conditions"],
                guidance="facts 是核心动力／底细。依照它和私密底牌回答问到的部分，留白处可自由演绎，前后保持一致。只有 conditions 是得分点。",
                rules=view["rules"],
                answered=[t for t in view["turns"] if t["answer"]],
            )
        else:
            result["status"] = "ended" if view["phase"] in ("judging", "finished") else "waiting"
        return result

    # Guesser (乙方) view — never contains sealed conditions/facts until phase == "finished"
    remaining = view["rules"]["max_questions"] - len(view["turns"])
    result.update(
        title=view.get("title", ""),
        brief=view.get("brief", ""),
        condition_count=view.get("condition_count"),
        submission_limit=view.get("submission_limit"),
        remaining_questions=remaining,
        allowed_actions=view.get("allowed_actions", []),
        rules=view["rules"],
        turns=view["turns"],
        pending=[t["number"] for t in pending(view)],
    )
    if view["phase"] == "finished":
        result.update(
            status="finished",
            score=view.get("score"),
            max_score=view.get("max_score"),
            submission=view.get("submission"),
            conditions=view.get("conditions"),
            hits=view.get("hits"),
            reasons=view.get("reasons"),
        )
    elif view["phase"] == "judging":
        result.update(status="judging", submission=view.get("submission"))
    elif pending(view):
        result["status"] = "waiting_answer"
    else:
        result["status"] = "answered" if view["turns"] else "ready"
    return result


def check_role(view, expected="client"):
    if view["role"] != expected:
        label = "甲方" if expected == "client" else "乙方"
        raise ValueError(f"该操作须使用{label}席位文件（当前为 {view['role']}）")


def _wait_loop(seat, predicate):
    version = -1
    backoff = 1
    while True:
        try:
            view = request(seat, f"/wait?after={version}&timeout=25")
        except HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504):
                raise
        except (URLError, TimeoutError, ConnectionError):
            pass
        else:
            if predicate(view):
                return snapshot(view)
            version = view["version"]
            backoff = 1
            continue
        print(f"连接暂时中断，{backoff} 秒后重连", file=sys.stderr, flush=True)
        time.sleep(backoff)
        backoff = min(15, backoff * 2)


def wait_for_questions(seat):
    def ready(view):
        check_role(view, "client")
        return bool(pending(view)) or view["phase"] in ("judging", "finished")

    return _wait_loop(seat, ready)


def wait_for_guesser_update(seat, *, target_number=None, after_version=None):
    def ready(view):
        check_role(view, "guesser")
        if view["phase"] in ("judging", "finished"):
            return True
        if target_number is not None:
            if target_number <= len(view["turns"]) and view["turns"][target_number - 1]["answer"] is not None:
                return True
            return False
        if after_version is not None:
            return view["version"] > after_version and not pending(view)
        return not pending(view)

    return _wait_loop(seat, ready)


def wait_auto(seat, *, after_version=None):
    view = request(seat)
    role = view["role"]
    if role == "client":
        return wait_for_questions(seat)
    if role == "guesser":
        return wait_for_guesser_update(seat, after_version=after_version)
    raise ValueError(f"当前席位角色不支持监听：{role}")


def answer_question(seat, number, kind, detail):
    view = request(seat)
    check_role(view, "client")
    body = dict(version=view["version"], number=number, kind=kind, detail=detail)
    # A retry after a lost response can confirm its own already-committed answer.
    if 1 <= number <= len(view["turns"]):
        saved = view["turns"][number - 1]["answer"]
        if saved == {"kind": kind, "detail": detail.strip()}:
            return {"status": "already_answered", "number": number}
    view = request(seat, "/answer", body)
    return {"status": "answered", "number": number, "pending": [t["number"] for t in pending(view)]}


def ask_question(seat, question, *, request_id=None, wait=False):
    view = request(seat)
    check_role(view, "guesser")
    req_id = request_id or f"ask_{secrets.token_hex(12)}"
    view = request(seat, "/ask", {"version": view["version"], "question": question, "request_id": req_id})
    number = len(view["turns"])
    if wait:
        return wait_for_guesser_update(seat, target_number=number)
    return {
        "status": "asked",
        "room_id": view["room_id"],
        "number": number,
        "version": view["version"],
        "remaining_questions": view["rules"]["max_questions"] - number,
        "request_id": req_id,
    }


def submit_guesses(seat, guesses, *, wait=False):
    view = request(seat)
    check_role(view, "guesser")
    cleaned = [g.strip() for g in guesses if g and g.strip()]
    view = request(seat, "/submit", {"version": view["version"], "guesses": cleaned})
    if wait:
        return _wait_loop(seat, lambda v: v["phase"] == "finished")
    return snapshot(view)


def main():
    parser = argparse.ArgumentParser(
        description="在当前 Agent 会话监听牌桌更新：甲方等提问/--answer，乙方 --ask/--submit/--wait。"
    )
    parser.add_argument("seat", type=Path, help="席位 JSON（url、token）")
    parser.add_argument("--status", action="store_true", help="立即查看当前席位状态（不阻塞）")
    parser.add_argument("--after", type=int, default=None, help="等待牌桌版本大于该值后再返回")
    # Client (甲方) flags
    parser.add_argument("--answer", type=int, metavar="NUMBER", help="[甲方] 要回答的题号")
    parser.add_argument("--kind", choices=("yes", "no", "indifferent", "clarify", "context"))
    parser.add_argument("--detail", default="", help="[甲方] 可选简短答语")
    # Guesser (乙方) flags
    parser.add_argument("--ask", default=None, metavar="QUESTION", help="[乙方] 提交下一问")
    parser.add_argument("--request-id", default=None, help="[乙方] 幂等提问标识")
    parser.add_argument("--submit", nargs="+", metavar="GUESS", help="[乙方] 提交最终猜想列表")
    parser.add_argument("--submit-file", type=Path, default=None, help="[乙方] 从每行一条的文件读取最终猜想并交卷")
    parser.add_argument("--wait", action="store_true", help="[乙方] 提问或交卷后直接阻塞等待对方回应/翻牌")
    args = parser.parse_args()

    if (args.answer is None) != (args.kind is None) or (args.detail and args.answer is None):
        parser.error("请同时给出 --answer 题号和 --kind 判断")
    actions = sum(bool(x) for x in (args.status, args.answer is not None, args.ask is not None, args.submit, args.submit_file))
    if actions > 1:
        parser.error("--status / --answer / --ask / --submit 请每次只执行一项操作")

    try:
        seat = json.loads(args.seat.read_text(encoding="utf-8-sig"))
        if urlsplit(seat["url"]).scheme not in ("http", "https") or not seat["token"]:
            raise ValueError("请检查席位文件的 url 和 token")
        if args.status:
            result = snapshot(request(seat))
        elif args.answer is not None:
            result = answer_question(seat, args.answer, args.kind, args.detail)
        elif args.ask is not None:
            result = ask_question(seat, args.ask, request_id=args.request_id, wait=args.wait)
        elif args.submit or args.submit_file:
            guesses = list(args.submit or [])
            if args.submit_file:
                guesses.extend(args.submit_file.read_text(encoding="utf-8-sig").splitlines())
            result = submit_guesses(seat, guesses, wait=args.wait)
        else:
            result = wait_auto(seat, after_version=args.after)
    except HTTPError as exc:
        parser.exit(1, f"牌桌返回 HTTP {exc.code} · {exc.read().decode('utf-8', 'replace')}\n")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.exit(1, f"无法操作席位 · {exc}\n")
    print(json.dumps(result, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
