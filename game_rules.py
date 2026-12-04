"""Shared validation for offline cards and live rounds."""


class GameError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def require(check, message, status=400):
    if not check:
        raise GameError(message, status)


def field(value, label, maximum=1000, optional=False):
    require(isinstance(value, str), f"{label}须为文本")
    value = value.strip()
    require(
        (value or optional) and len(value) <= maximum,
        f"请检查{label}，最多 {maximum} 字",
    )
    return value


def integer(value, lo, hi, label):
    require(
        type(value) is int and lo <= value <= hi, f"{label}须为 {lo} 至 {hi} 的整数"
    )
    return value


def validate_card(data):
    title = field(data.get("title"), "题名", 60)
    brief = field(data.get("brief"), "公开委托", 600)
    facts = field(data.get("facts", ""), "核心动力／底细", 1600, optional=True)
    items = data.get("conditions")
    require(isinstance(items, list) and 1 <= len(items) <= 8, "请设置 1 至 8 条底牌")
    conditions = []
    for item in items:
        require(isinstance(item, dict), "每条底牌须含条件与反例")
        conditions.append(
            {
                "condition": field(item.get("condition"), "条件", 400),
                "counterexample": field(item.get("counterexample"), "反例", 400),
            }
        )
    require(
        len({c["condition"] for c in conditions}) == len(conditions), "请合并重复条件"
    )
    return {"title": title, "brief": brief, "facts": facts, "conditions": conditions}


DEFAULT_QUESTION_CHAR_LIMIT = 50


def cjk_equivalent_units(value):
    """Return length in half-CJK units (ASCII char = 1 unit = 0.5 CJK; non-ASCII = 2 units = 1 CJK)."""
    return sum(1 if ord(ch) < 128 else 2 for ch in value)


def format_cjk_equivalent(units):
    return str(units // 2) if units % 2 == 0 else f"{units / 2:.1f}"


def question_field(value, limit=DEFAULT_QUESTION_CHAR_LIMIT):
    require(isinstance(value, str), "问题须为文本")
    value = value.strip()
    require(bool(value), "请写下你的问题")
    units = cjk_equivalent_units(value)
    require(
        units <= limit * 2,
        f"问题超出本局字数上限（当前 {format_cjk_equivalent(units)} / {limit} 汉字等效，ASCII 字符按 0.5 字计）",
    )
    return value


def validate_rules(data):
    require(isinstance(data, dict), "缺少规则")
    mode = data.get("answer_mode")
    require(mode in ("layered", "closed"), "请选择回答模式")
    require(type(data.get("allow_early")) is bool, "请设置提前交卷开关")
    return {
        "max_questions": integer(data.get("max_questions"), 1, 30, "提问次数"),
        "points_per_hit": integer(data.get("points_per_hit"), 1, 10, "每条分值"),
        "extra_guesses": integer(data.get("extra_guesses", 2), 0, 8, "可多写的猜想"),
        "question_char_limit": integer(
            data.get("question_char_limit", DEFAULT_QUESTION_CHAR_LIMIT),
            10,
            600,
            "单问字数上限",
        ),
        "allow_early": data["allow_early"],
        "answer_mode": mode,
    }
