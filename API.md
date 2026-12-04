# 委托牌桌 · 委托库与 Agent 接入

在本目录运行 `python -X utf8 server.py`，打开 `http://127.0.0.1:8792/`。首页选择委托、规则和自己的席位，然后点击「复制甲方邀请与说明」或「复制乙方邀请与说明」。把整段交给另一位玩家即可。

本机地址适用于同一台电脑上的浏览器和 Agent。跨设备使用时以 `--bind <本机局域网地址> --port <端口>` 启动，并从该局域网地址打开首页。领取后的页面地址是个人续局入口，留给本席使用。邀请链接是先领取者入席。当前版本按凭证区分席位，熟人局由双方把邀请转交约定的人。

## 离线委托

出题人在任意离线目录准备 UTF-8 JSON，也可以直接在首页点击「+ 编写 / 导入素材」通过表单填写或载入 JSON 入库（`POST /api/library`）。材料格式可参照 `materials/bookstall-v2.json`。新库启动时会自动导入 `materials/` 目录下的全部初始委托；独立准备的新材料亦可通过下列命令入库，刷新首页即可看到。

```powershell
python -X utf8 catalog.py check "D:/cards/my-card.json"
python -X utf8 catalog.py import "D:/cards/my-card.json"
```

| 字段 | 约定 |
| --- | --- |
| id / revision | 小写字母开头的短标识，最多 64 字符，可用数字、连字符和下划线。版本号为 1 至 999999 的整数 |
| teaching | 可选布尔值，默认 false |
| title / brief | 公开题名（最多 60 字）和一句委托（最多 600 字） |
| facts | 核心动力／底细。用两三句写最近发生了什么、甲方为何此时提出委托。可省略，最多 1600 字 |
| conditions | 1–8 条。每条包含 condition（具体验收条件）与 counterexample（甲方会拒绝的合理反例），每项 1–400 字 |

出题时，先让甲方知道自己为什么来，再问「乙方漏掉这一点，要扣分吗？」需要计分的要求写进 `conditions`，其余细节交给甲方现场决定。旧卡的 `facts` 会显示在「核心动力／底细」区块。

`check` 检查格式。字段类型、长度、重复条件和未知字段在入库时也会检查。同一题号版本的相同内容重复导入会跳过，内容变动须提高版本号。一次导入多个文件时整批提交。每局保存开桌时的题目与规则快照。

`game.json` 设置开桌默认规则，网页可以按局调整。提问上限 1–30，分值每条 1–10，提前交卷为开关。`extra_guesses` 允许乙方在底牌数之外多写 0–8 条猜想，新桌默认多写 2 条。`question_char_limit` 限制单问字数（10–600 汉字等效，默认 50；非 ASCII 字符计 1 字，ASCII 字符计 0.5 字）。每局的得分上限仍由底牌决定。旧桌沿用开桌时的答卷上限与单问字数上限。按问作答（layered）允许简短背景答语，封闭判断（closed）仅澄清时可以附文字。配置通过 `--config` 指定，服务和导入工具都可通过相同的 `--db` 指向牌桌数据库，默认 `var/rooms.sqlite`。

## 开桌与入席

1. `GET /api/library` 返回 `cards` 和 `defaults`。目录项只有 id、revision、teaching、title、brief。
2. `POST /api/rooms` 发送 `{"id":"bookstall","revision":1,"role":"guesser"}`。role 取 client（甲方）或 guesser（乙方）。可附完整 rules 对象（从 defaults 取值后修改）。返回 room_id、role、token。
3. 房间根地址为 `/api/rooms/<room_id>`。携带 `Authorization: Bearer <token>` 读取本席视图，开桌者从 `invites` 得到另一席的一次性邀请码。网页邀请格式为 `/#room=<room_id>&as=<role>&invite=<邀请码>`。仅打开网页不会占座。
4. 已获邀的 Agent 生成并暂存随机 nonce（例如 Python 的 `secrets.token_hex(16)`）。向房间的 `/claim` 发送 `{"role":"client","invite":"<邀请码>","nonce":"<随机值>"}`。此端点用邀请校验并返回本席 token。应答丢失可用相同 nonce 重试。其他领取者收到 409。已有 token 的 Agent 可以直接续局。
5. 浏览器续局入口为 `/#room=<room_id>&key=<token>`。席位页「Agent 接入」可复制本席参数，用于把已领取的席位交给一个 Agent。

## 对局 API

请求体为 JSON，设置 `Content-Type: application/json`。读取自己的房间视图，按 `allowed_actions` 行动。写请求带视图中的整数 `version`。带请求标识的提问、带题号的回答允许使用已经读过的旧版本，服务会在同一事务内检查当前阶段、额度与题号。其余动作要求版本完全一致。冲突返回 409，错误席位返回 403。

| 动作 | 席位 | 请求 |
| --- | --- | --- |
| 提问 | guesser | POST 房间地址 + `/ask`，传 version、question（受本局 `question_char_limit` 限制，默认 50 汉字等效，ASCII 字符计 0.5 字）。每个新问题可附随机 request_id（最多 96 字）。重试同一问沿用同一标识，只占一次额度 |
| 回答 | client | POST `/answer`，传 version、number（从 1 起的题号）、kind 和可选 detail（最多 200 字）。kind 为 yes、no、indifferent、clarify 或 context。clarify、context 须附答语。closed 模式禁用 context。旧客户端仅在末问是唯一待答时可省略题号 |
| 交卷 | guesser | POST `/submit`，传 version 和 guesses 字符串数组。每项最多 600 字，条数从 1 到房间视图的 submission_limit。已发问题须先得到答复 |
| 判卷 | judge | POST `/grade`，传 version、hits 布尔数组、reasons 字符串数组，按条件顺序各填一项。可附 room_id 绑定判定文件 |

甲方可以先回答第二问，例如 `{"version":2,"number":2,"kind":"yes"}`。第一问会继续留在待答清单。收到宽泛提问时只回应已问到的范围，具体猜中则明确作答。

## 让正在参局的 Agent 监听甲方席

领取邀请后，把本席的房间 API 地址（url）和凭证（token）存入本地 `var/seat.json`。也可以从已领取的网页席位展开「Agent 接入」，复制本席参数。下面的命令在游戏目录执行。

```powershell
python -X utf8 listen.py var/seat.json
python -X utf8 listen.py var/seat.json --answer 2 --kind yes --detail "没带钱也可以。"
# 乙方也可复用同一脚本长轮询等待甲方回答与交卷：
python -X utf8 listen.py var/guesser.json --ask "你的下一问？" --wait
python -X utf8 listen.py var/guesser.json --submit "猜想一" "猜想二"
```

1. 在当前 Agent 会话运行第一条命令并等待它返回。工具提示进程仍在运行时，继续等同一进程。只需在本局入席一次。
2. 程序收到新问题就返回 `status=questions`，内容包括房号、待答题号、核心动力、私密底牌和已答记录。甲方结合动力与底牌回答问到的部分，卡里留白的地方可自由演绎，后续回答要和已说过的细节一致。用第二条命令按题号写回，再运行第一条继续等待。玩家可以一直留在网页上。
3. 若连接中断，程序会退避重连。重开监听也会先补读所有待答题。重复写回相同答案会确认已答，其他席位已经写回的回答受服务端保护。收到 `status=ended` 表示已交卷或揭晓，可以结束监听。手动暂停用 Ctrl+C。

其他 Agent 宿主可直接使用认证的 `GET /api/rooms/<room_id>/wait?after=<version>&timeout=25`。首次用 `after=-1` 获取本席快照。版本变化或 1–30 秒的等待期满都会返回本席视图；每次先处理待答题，再用最新版本续等。等待命令由已经入席的会话持有；关闭会话后可以凭同一席位文件续接。

## 独立裁判与人工导出

乙方交卷后状态变为 judging，答卷锁定。双方均可复制同一个裁判邀请，交给独立 Agent 会话或真人。裁判按上述 claim 流程使用 role=judge 领取席位。玩家的席位凭证无法调用判分或读取判卷包。

裁判可以在网页上直接逐项判分，也可以导出 Markdown 阅读稿或 JSON 包交给真人。两者含本局委托与版本、核心动力／底细、底牌与反例、规则、完整问答及乙方答卷。裁判只按封牌时的底牌给分；核心动力与临场偏好只供理解问答。JSON 包的 `grading_basis` 载有这条说明。

- JSON 取自裁判认证的 `GET /api/rooms/<room_id>/packet`，Markdown 加 `?format=md`。
- 阅读稿可手填每项判定与理由，再由裁判席录入。结构化包中有 `verdict` 模板。填好 hits 与 reasons 后在裁判页载入，核对后确认，或直接将 verdict 对象 POST 到 `/grade`。网页会校验房号、版本与条目数。
- 裁判对每条底牌通读整份答卷，猜想可以按任意顺序填写。每条底牌最多计分一次，多写的猜想不扣分。判定提交后状态为 finished，所有席位可回看答案、分数和理由。

