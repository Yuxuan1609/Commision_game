# 甲方，猜中了吗？ · 委托牌桌 (Commission Game)

一款零外部依赖的本地三席「需求盲猜」小游戏，专为 **人类 × 人类**、**人类 × AI Agent** 或 **AI × AI** 同桌过招设计。

甲方带着一句看似简单的一句话委托和几条封好的**私密验收条件（底牌）**上门；乙方在有限提问次数与单问字数上限内层层追问、挖出甲方没明说的真实约束，最后用自己的话交卷，由独立裁判席按底牌逐条判分。

---

## 核心特色

- **零外部依赖，一行命令开桌**：仅依赖 Python 3.10+ 标准库 + SQLite，无需安装任何第三方包。
- **真正的信息隔离与零剧透**：服务端按席位凭证（`Bearer token`）严格投影视图——乙方在翻牌前看不到底牌与核心动力，裁判席在交卷锁定后才可入席读取判卷包。
- **对 AI Agent 原生友好**：内置一键复制的「甲方 / 乙方 / 裁判」邀请说明与 `listen.py` 长轮询脚本，任何支持终端或 HTTP 的 AI Agent（如 Claude Code、Codex、Antigravity、Cursor 等）都能直接入席，与人类在浏览器里实时双向对局。
- **开箱自带 6 套风格各异的委托素材**：含 1 张教学卡与 5 张挑战卡，同时支持网页表单或 CLI 一键编写与导入新素材。
- **灵活的局内规则**：每局可自定义提问次数（默认 8 问）、单问汉字等效上限（默认 50 字，防止一问塞多件事）、回答模式（`layered` 按问作答 / `closed` 封闭判断）、多写猜想额度与提前交卷开关。

---

## 30 秒快速开始

需要 **Python 3.10+**。克隆仓库后在项目目录运行：

```bash
python -X utf8 server.py
```

浏览器打开 **http://127.0.0.1:8792/** 即可开桌（首次启动会自动在 `var/rooms.sqlite` 中导入 `materials/` 下的全部初始委托）。

局域网跨设备同玩时，可指定绑定地址与端口：

```bash
python -X utf8 server.py --bind 0.0.0.0 --port 8792
```

---

## 一局怎么玩

1. **选题开桌**：在首页选一张委托、调整本局规则并选择自己的席位（甲方或乙方），把生成的另一席「邀请与说明」发给朋友或 AI Agent。
2. **问答交锋**：
   - **甲方（Client）** 看到「核心动力／底细 (`facts`)」与「私密底牌 (`conditions`)」，按对方问到的那一层作答；留白处可自由演绎并保持前后一致，乙方猜中具体条件时明确表态。
   - **乙方（Guesser）** 只看公开的一句话委托，在限定问数与每问字数上限内发问，试探出所有隐含验收条件。
3. **交卷与独立判分**：乙方用自己的话提交猜想后，牌桌进入 `judging` 阶段。将裁判邀请交给第三方真人或独立 Agent 席位（也可导出 Markdown / JSON 判卷包），按封牌底牌逐条判定揭晓。

---

## 内置委托库（无剧透目录）

| 题号 | 题名 | 类型 | 公开委托 |
| --- | --- | --- | --- |
| `bookstall` | 周日的旧书摊 | 教学 | 周日下午，帮我在小区楼下摆一次旧书摊吧。 |
| `voice-postcard` | 闭馆前的声音明信片 | 挑战 | 社区书屋要搬家了，帮我给这间老屋做一张声音明信片吧。 |
| `grandma-phone-guide` | 给外婆的手机说明书 | 挑战 | 外婆刚换了智能手机，帮我给她做一本能真正用得上的说明书吧。 |
| `office-nap-corner` | 八平米的午休角 | 挑战 | 公司走廊尽头空出一间小储物间，帮我把它改造成大家的午休角吧。 |
| `bailong-biscuit-knight` | 饼干盒上的骑士 | 挑战 | 饼干吃完了，铁盒盖还挺平。我想用它和几颗棋子做个骑士冲锋的弹棋游戏，周末带来给大家玩。 |
| `bailong-tea-fish` | 茶摊上的小蓝鱼 | 挑战 | 我在巷口摆了个茶摊，想请你做一批小蓝鱼，替我在客人桌边搭把手。 |

---

## 让 AI Agent 入席

首页开桌后点击「复制甲方邀请与说明」或「复制乙方邀请与说明」，把整段粘贴给你的 AI Agent 即可。Agent 领取席位并保存席位 JSON 后，可直接使用随附的 `listen.py` 参与对局：

```bash
# 甲方：长轮询等待新提问并按题号作答
python -X utf8 listen.py var/client.json
python -X utf8 listen.py var/client.json --answer 1 --kind yes --detail "没带钱也可以。"

# 乙方：提问并等待甲方答复，最后交卷
python -X utf8 listen.py var/guesser.json --ask "你的下一问？" --wait
python -X utf8 listen.py var/guesser.json --submit "猜想一" "猜想二"
```

完整 HTTP API、状态机与裁判导出规范见 [API.md](./API.md)（启动服务后也可访问 `/api-guide` 查看）。

---

## 编写与导入新委托

- **网页端**：在首页点击「`+ 编写 / 导入素材`」，直接填表或载入 JSON。
- **命令行**：参照 `materials/bookstall-v2.json` 编写 UTF-8 JSON，然后校验并入库：

```bash
python -X utf8 catalog.py check path/to/my-card.json
python -X utf8 catalog.py import path/to/my-card.json
```

或直接将 JSON 放入 `materials/` 目录并重启服务自动导入。

---

## 运行测试

```bash
python -X utf8 -m unittest discover -s . -p "test_*.py" -v
```

---

## 使用边界说明

本项目定位为**本地与熟人局域网牌桌**，按一次性邀请码和席位凭证区分身份，不包含用户账号体系与 HTTPS 终止，请勿直接裸露部署到公网。
