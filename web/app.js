const LANG_KEY = "commission_game_lang";
const table = document.querySelector("#table");
const guide = document.querySelector("#guide");
const creator = document.querySelector("#creator");
const creatorBody = document.querySelector("#creator-body");
const rulesLink = document.querySelector("#rules-link");
const langToggle = document.querySelector("#lang-toggle");
rulesLink.onclick = () => guide.showModal();

const I18N = {
  zh: {
    htmlLang: "zh-CN",
    docTitle: "甲方，猜中了吗？ · 委托牌桌",
    brand: "委托牌桌",
    navRules: "玩法",
    navApi: "接口手册",
    switchBtn: "EN",
    switchAria: "Switch to English",
    closeLabel: "关闭",
    guideTitle: "一局怎么玩",
    guideSteps: [
      {
        title: "从委托库选题入席",
        body: "出题人公开一句委托，在「核心动力／底细」里写甲方为何上门，再把验收条件封进私密底牌。你选一席，把另一席的邀请发给朋友或 Agent。",
      },
      {
        title: "甲方应答，乙方猜条件",
        body: "乙方每问一次占一问。甲方根据核心动力和底牌答到对方问的那一层，留白的细节可以自由发挥，已经说过的话要接得上。乙方猜中时，甲方要明确表态。",
      },
      {
        title: "交卷，翻牌",
        body: "乙方用自己的话复述。独立裁判只按私密底牌逐条给分，可在线判定，也可导出给真人阅读。",
      },
    ],
    creatorTitle: "编写 / 导入委托素材",
    roles: { author: "出题人", client: "甲方", guesser: "乙方", judge: "裁判" },
    stages: { draft: "准备封牌", playing: "提问中", judging: "等待判卷", finished: "已揭晓" },
    clientGuide: "按底牌和核心动力回应对方问到的那一层。卡里留白的细节可以自由演绎，前后说法要一致。",
    judgeGuide: "只按封牌时的私密底牌给分。在整份答卷中逐条核对意思，每张底牌最多计分一次。核心动力和临场偏好都只供理解问答。",
    verdicts: { yes: "是", no: "否", indifferent: "无所谓", clarify: "请澄清", context: "就事回答" },
    requestFailed: "请求失败",
    askCounter: (unitsText, limit, over) =>
      `当前 ${unitsText} / ${limit} 汉字等效（ASCII 字符按 0.5 字计）${over ? " · 已超出上限" : ""}`,
    rules: {
      maxQuestions: "提问上限",
      pointsPerHit: "每条分值",
      extraGuesses: "交卷可多写几条猜想",
      qLimit: "单问字数上限（汉字等效）",
      answerMode: "回答方式",
      modeLayered: "按问作答，可简短说明",
      modeClosed: "封闭判断，仅澄清时补充文字",
      allowEarly: "允许提前交卷",
    },
    creator: {
      loadJson: "从 JSON 文件载入",
      exportJson: "导出当前为 JSON",
      saveHint: "保存后会直接进入本机委托库，随时开桌。",
      titleLabel: "题名",
      titlePlaceholder: "例如：周六深夜的修鞋摊",
      idLabel: "题号 ID（留空自动生成）",
      idPlaceholder: "如 night-cobbler",
      revisionLabel: "版本号",
      teachingLabel: "标记为教学委托",
      briefLabel: "公开委托（一句话，乙方可见）",
      briefPlaceholder: "例如：周六晚上十点前，帮我把楼下那张旧修鞋摊收拾出来。",
      factsLabel: "核心动力／底细（选填，仅甲方与裁判参考）",
      factsPlaceholder: "用两三句写最近发生了什么、甲方为何偏偏现在提出委托。",
      conditionsTitle: "私密底牌（1–8 条，裁判按此计分）",
      addCondition: "+ 添加一条底牌",
      saveBtn: "保存到委托库",
      revisionNote: "同名修改请提高版本号，避免覆盖旧局记录。",
      maxConditionsMsg: "每张委托最多 8 条底牌",
      minConditionsMsg: "至少保留一条底牌",
      fileTooLarge: "委托文件过大",
      loadedJsonNotice: "已载入 JSON，确认无误后点击「保存到委托库」",
      badJsonNotice: "JSON 解析失败，请检查文件格式",
      exportedJsonNotice: "已导出 JSON 文件",
      restartHint: "当前牌桌服务尚未重启以启用网页入库，请先重启 server.py 或点「导出当前为 JSON」用 catalog.py 导入",
    },
    conditionForm: {
      heading: "验收条件",
      remove: "移除",
      criterion: "做到什么就满意",
      counterexample: "哪种看似合理的做法会被拒绝",
    },
    lobby: {
      teachingBadge: "教学委托",
      challengeBadge: "挑战委托",
      teachingShort: "教学",
      challengeShort: "挑战",
      heroHtml: "甲方，<br><em>猜中了吗？</em>",
      pitch: "从委托库选一张题，坐到你想玩的那边。把另一席留给朋友或 Agent。",
      libraryLabel: "委托库",
      createBtn: "+ 编写 / 导入素材",
      rulesSummary: "本局规则",
      asClient: "我当甲方",
      asGuesser: "我当乙方",
      seatClientDesc: "照着核心动力和底牌答问，细节由你演。",
      seatGuesserDesc: "提出猜想，用自己的话交卷。",
      seatJudgeDesc: "只按封好的私密底牌逐条给分。",
      loadError: "牌桌暂时无法打开，请刷新重试。",
    },
    invite: {
      clientExtra: " facts 是核心动力／底细，conditions 是封好的得分条件。领取后将 {url: 房间 API 地址, token: 本席凭证} 存为本地席位 JSON。在游戏目录运行 python -X utf8 listen.py 席位.json，保持在本次会话等待。看到 pending 后按 number 调用 /answer，继续监听，直到交卷。等待命令仍运行时继续等它返回，玩家只在网页操作。",
      guesserGuide: "只看公开委托和问答，提出自己的猜想，最后用自己的话复述条件。",
      judgeExtra: " 请为每项判定写一句理由。",
      body: (roleName, title, guideText, href, origin, rid) =>
        `请以${roleName}身份加入《${title}》。${guideText}\n${href}\n\n人类可打开链接确认入席。Agent 请取链接片段中的 room、as 和 invite，生成并保留一个随机 nonce（至少 24 字符），向 ${origin}/api/rooms/${rid}/claim POST JSON {role: as, invite, nonce}。用返回的 token 作 Bearer 凭证，读取本席 allowed_actions 后行动。接口手册 ${origin}/api-guide`,
      headingJudging: "交给独立裁判",
      headingOther: "邀请另一席",
      claimNote: roleName => `领取人确认后独占${roleName}席。复制内容含一次性链接和 Agent 入席说明。`,
      copyBtn: roleName => `复制${roleName}邀请与说明`,
      previewSummary: roleName => `查看${roleName}邀请文本`,
      copyAria: roleName => `${roleName}邀请与说明`,
    },
    claim: {
      invalid: "邀请缺少有效席位。",
      heading: roleName => `请入${roleName}席`,
      judgeNote: "这局答卷已锁定。入席后可在线判分，也可导出给真人阅读。",
      playerNote: "确认后，这个一次性邀请会换成你的个人续局入口。",
      btn: "确认入席",
    },
    judgeTools: {
      heading: "人工判卷",
      desc: "阅读稿可交给真人。判定可在本页录入，也可填写 JSON 的 verdict 后载入核对。",
      exportMd: "导出阅读稿",
      exportJson: "导出 JSON",
      loadLabel: "载入判定 JSON",
      exportErr: "无法导出判卷材料",
      tooLarge: "判定文件过大",
      mismatch: "牌桌或答卷版本不匹配",
      invalidVerdict: "请填写每条命中结果和理由",
      loadedVerdict: "已载入，请核对并确认判分",
    },
    setup: {
      heading: "制作委托牌",
      title: "题名",
      brief: "公开委托",
      facts: "核心动力／底细（选填）",
      factsHint: "用两三句告诉甲方，最近发生了什么，为什么偏偏现在来委托。决定验收成败的要求请写进下面的私密底牌。",
      conditionsHeading: "私密底牌",
      addCondition: "添加条件",
      rulesHeading: "本局规则",
      sealBtn: "封牌开局",
      sealHint: "封牌后，本局题面与规则锁定。",
    },
    authorInvites: {
      heading: "分发席位",
      hint: "每位玩家只领取自己的入口。请留存当前出题人页面地址以便续局。",
      seatLabel: roleName => `${roleName}专属入口`,
      seatAria: roleName => `${roleName}入口`,
      copyBtn: "复制入口",
    },
    agentAccess: {
      summary: "Agent 接入",
      desc: "复制本席的房间地址和 Bearer 凭证给扮演同一角色的 Agent。",
      copyBtn: "复制本席接入参数",
      previewSummary: "查看本席接入参数",
      aria: "本席 Agent 接入参数",
    },
    privateCard: {
      counterexamplePrefix: "反例 · ",
      factsSummary: "核心动力／底细",
      conditionsSummary: n => `私密底牌 · ${n} 条`,
    },
    history: {
      turnHeader: num => `第 ${num} 问 · 乙方`,
      repliedPrefix: "甲方 · ",
      waitingReply: "等待甲方回应",
      heading: "问答记录",
      countTag: n => `${n} 问`,
      empty: "乙方的第一问会记在这里。",
    },
    answerBox: {
      heading: num => `回应第 ${num} 问`,
      verdictLabel: "判断",
      detailLabel: "简短答语",
      submitBtn: num => `回答第 ${num} 问`,
    },
    result: {
      heading: "翻牌结果",
      hit: "命中",
      miss: "未命中",
      judgePrefix: "裁判 · ",
      newTable: "另开一桌",
    },
    actions: {
      gradeHeading: "按意思逐条判卷",
      hit: "命中",
      miss: "未命中",
      reasonLabel: "判定理由",
      gradeBtn: "确认判分并翻牌",
      judgingBanner: "答卷已锁定，等待裁判判卷。",
      askLabel: n => `你的第 ${n} 问`,
      askPlaceholder: limit => `写下你想验证的猜想（限 ${limit} 汉字等效）`,
      askBtn: "提出猜想",
      submitSummary: "写下最终猜测并交卷",
      submitHint: (limit, conds) => `每行一条，最多 ${limit} 条。裁判按 ${conds} 条底牌分别计分。`,
      submitLabel: "你认为甲方在意什么",
      submitBtn: "提交最终答卷",
      pendingMsg: (nums, canAsk) => `待答 · 第 ${nums.join("、")} 问。${canAsk ? "还可以继续提问。" : "答齐后可交卷。"}`,
      waitAnswer: "甲方回答",
      waitSubmit: "乙方交卷",
      waitGuesser: "乙方行动",
      waitingBanner: target => `等待${target}，牌桌会自动更新。`,
    },
    board: {
      waitingSeal: "等待出题人封牌",
      newCard: "新委托",
      seatReady: "你的席位已就绪",
      seatReadyDesc: "封牌后，公开委托会出现在这里。",
      submissionHeading: "乙方的答卷",
      briefHeading: "公开委托",
      conditionsTag: n => `底牌 ${n} 条`,
      modeClosed: "封闭判断",
      modeLayered: "按问作答",
      earlyAllowed: "可提前交卷",
      earlyAfterLimit: "用完问数后交卷",
      metaSummary: (modeText, earlyText, qLimit, pts) => `${modeText} · ${earlyText} · 单问限 ${qLimit} 汉字等效 · 每条 ${pts} 分`,
      eyebrow: (roleName, stageName) => `${roleName}席 · ${stageName}`,
      remainingLabel: "剩余问数",
      joining: "正在入席…",
      joinFailedHeading: "无法入席",
      backHome: "回到牌桌首页",
      copied: "已复制",
      manualCopyAria: "请手动复制",
      manualCopyNotice: "请复制选中的文本",
      maxCondRuntime: "每局最多 8 条底牌",
      minCondRuntime: "至少保留一条底牌",
    },
  },
  en: {
    htmlLang: "en",
    docTitle: "Did You Guess It? · Commission Table",
    brand: "Commission Table",
    navRules: "How to Play",
    navApi: "API Guide",
    switchBtn: "中文",
    switchAria: "切换到中文",
    closeLabel: "Close",
    guideTitle: "How a Round Works",
    guideSteps: [
      {
        title: "Pick a Card & Take a Seat",
        body: "The author shares a one-line public brief, notes the Client's hidden motivation, and seals acceptance conditions face-down. Pick one seat and send the invite link to a friend or an AI Agent.",
      },
      {
        title: "Client Answers, Guesser Probes",
        body: "Each question spends one turn. The Client answers strictly up to what was asked based on their motivation and hidden conditions—improvising unstated details consistently, and confirming directly if a condition is guessed.",
      },
      {
        title: "Submit & Reveal",
        body: "The Guesser states the final requirements in their own words. An independent Judge scores strictly against the sealed conditions—online or via exported packets.",
      },
    ],
    creatorTitle: "Create / Import Commission Card",
    roles: { author: "Author", client: "Client", guesser: "Guesser", judge: "Judge" },
    stages: { draft: "Preparing Seal", playing: "In Q&A", judging: "Awaiting Verdict", finished: "Revealed" },
    clientGuide: "Answer based on your hidden conditions and core motivation, strictly at the level asked. Improvise unspecified details while staying consistent.",
    judgeGuide: "Score strictly against the sealed conditions at game start. Check the whole submission for intent; each condition scores at most once. Motivation and ad-lib notes only provide context.",
    verdicts: { yes: "Yes", no: "No", indifferent: "Doesn't matter", clarify: "Please clarify", context: "In context" },
    requestFailed: "Request failed",
    askCounter: (unitsText, limit, over) =>
      `${unitsText} / ${limit} CJK-equiv chars (ASCII = 0.5)${over ? " · Over limit" : ""}`,
    rules: {
      maxQuestions: "Question limit",
      pointsPerHit: "Points per hit",
      extraGuesses: "Extra guesses allowed",
      qLimit: "Chars per question (CJK-equiv)",
      answerMode: "Answer mode",
      modeLayered: "Layered (brief explanation allowed)",
      modeClosed: "Closed (details only when clarifying)",
      allowEarly: "Allow early submission",
    },
    creator: {
      loadJson: "Load from JSON",
      exportJson: "Export JSON",
      saveHint: "Saved cards are added straight to your local library.",
      titleLabel: "Title",
      titlePlaceholder: "e.g. Saturday Midnight Cobbler Stall",
      idLabel: "Card ID (auto-generated if blank)",
      idPlaceholder: "e.g. night-cobbler",
      revisionLabel: "Revision",
      teachingLabel: "Mark as teaching card",
      briefLabel: "Public brief (one sentence, visible to Guesser)",
      briefPlaceholder: "e.g. Help me tidy up the old cobbler stall downstairs before 10 PM Saturday.",
      factsLabel: "Core motivation (optional, Client & Judge only)",
      factsPlaceholder: "Two or three sentences explaining what happened recently and why the Client asks now.",
      conditionsTitle: "Hidden conditions (1–8 items, scored by Judge)",
      addCondition: "+ Add condition",
      saveBtn: "Save to Library",
      revisionNote: "Bump the revision number when updating an existing ID to preserve old rounds.",
      maxConditionsMsg: "At most 8 hidden conditions per card",
      minConditionsMsg: "Keep at least 1 hidden condition",
      fileTooLarge: "Card file is too large",
      loadedJsonNotice: "JSON loaded. Review and click Save to Library.",
      badJsonNotice: "Failed to parse JSON. Check the file format.",
      exportedJsonNotice: "Exported JSON file",
      restartHint: "Restart server.py to enable web saving, or Export JSON and import via catalog.py.",
    },
    conditionForm: {
      heading: "Condition",
      remove: "Remove",
      criterion: "What satisfies the Client",
      counterexample: "Plausible shortcut that would be rejected",
    },
    lobby: {
      teachingBadge: "Teaching",
      challengeBadge: "Challenge",
      teachingShort: "Teaching",
      challengeShort: "Challenge",
      heroHtml: "Client,<br><em>did you guess it?</em>",
      pitch: "Pick a commission card from the library, claim your seat, and invite a friend or AI Agent to the other side of the table.",
      libraryLabel: "Card Library",
      createBtn: "+ Create / Import",
      rulesSummary: "Round Rules",
      asClient: "Play as Client",
      asGuesser: "Play as Guesser",
      seatClientDesc: "Answer from hidden motivation and sealed conditions; improvise the blanks.",
      seatGuesserDesc: "Ask sharp questions and submit the true requirements in your own words.",
      seatJudgeDesc: "Score the final submission strictly against the sealed conditions.",
      loadError: "Unable to open the table right now. Please refresh.",
    },
    invite: {
      clientExtra: " `facts` is your core motivation; `conditions` are sealed scoring criteria. After claiming, save `{url, token}` to a local seat JSON file and run `python -X utf8 listen.py seat.json` in the game directory, keeping it waiting in this session. When pending questions arrive, call `/answer` by `number` and resume listening until submission. Keep waiting while the command runs; the human player stays in the browser.",
      guesserGuide: "Read only the public brief and Q&A, ask questions, and finally restate the conditions in your own words.",
      judgeExtra: " Provide one brief reason per condition.",
      body: (roleName, title, guideText, href, origin, rid) =>
        `Join "${title}" as ${roleName}.${guideText}\n${href}\n\nHumans: open the link to claim your seat. Agents: extract room, as, and invite from the URL fragment, generate a random nonce (>= 24 chars), and POST JSON {role: as, invite, nonce} to ${origin}/api/rooms/${rid}/claim. Use the returned token as a Bearer credential and act on allowed_actions. API Guide: ${origin}/api-guide`,
      headingJudging: "Send to Independent Judge",
      headingOther: "Invite the Other Seat",
      claimNote: roleName => `First claimant claims the ${roleName} seat exclusively. Includes a one-time link and Agent onboarding details.`,
      copyBtn: roleName => `Copy ${roleName} Invite`,
      previewSummary: roleName => `Preview ${roleName} invite`,
      copyAria: roleName => `${roleName} invitation`,
    },
    claim: {
      invalid: "Invitation is missing a valid seat.",
      heading: roleName => `Take the ${roleName} Seat`,
      judgeNote: "The submission is locked. Claim to score online or export packets for offline review.",
      playerNote: "Confirming trades this one-time invite for your personal resume link.",
      btn: "Claim Seat",
    },
    judgeTools: {
      heading: "Offline Judging Tools",
      desc: "Export a readable Markdown packet for a human reviewer, or load a filled verdict JSON before submitting.",
      exportMd: "Export Markdown",
      exportJson: "Export JSON",
      loadLabel: "Load verdict JSON",
      exportErr: "Failed to export judging packet",
      tooLarge: "Verdict file is too large",
      mismatch: "Room or submission version mismatch",
      invalidVerdict: "Provide a hit boolean and non-empty reason for every condition",
      loadedVerdict: "Loaded verdict. Review and submit.",
    },
    setup: {
      heading: "Craft Commission Card",
      title: "Title",
      brief: "Public brief",
      facts: "Core motivation (optional)",
      factsHint: "Tell the Client in a few sentences what sparked this commission. Put actual grading criteria in Hidden Conditions below.",
      conditionsHeading: "Hidden conditions",
      addCondition: "Add condition",
      rulesHeading: "Round rules",
      sealBtn: "Seal & Start",
      sealHint: "Card text and rules lock once sealed.",
    },
    authorInvites: {
      heading: "Share Seats",
      hint: "Each player should open only their own link. Bookmark this author URL to resume.",
      seatLabel: roleName => `${roleName} seat link`,
      seatAria: roleName => `${roleName} seat link`,
      copyBtn: "Copy link",
    },
    agentAccess: {
      summary: "Agent Access",
      desc: "Copy this seat's room URL and Bearer token to hand control to an Agent.",
      copyBtn: "Copy Seat Credentials",
      previewSummary: "Show seat credentials",
      aria: "Seat Agent credentials",
    },
    privateCard: {
      counterexamplePrefix: "Reject · ",
      factsSummary: "Core Motivation",
      conditionsSummary: n => `Hidden Conditions · ${n}`,
    },
    history: {
      turnHeader: num => `Q${num} · Guesser`,
      repliedPrefix: "Client · ",
      waitingReply: "Awaiting Client reply",
      heading: "Q&A Log",
      countTag: n => `${n} Qs`,
      empty: "The Guesser's first question will appear here.",
    },
    answerBox: {
      heading: num => `Answer Q${num}`,
      verdictLabel: "Verdict",
      detailLabel: "Brief note",
      submitBtn: num => `Submit Answer #${num}`,
    },
    result: {
      heading: "Reveal",
      hit: "Hit",
      miss: "Miss",
      judgePrefix: "Judge · ",
      newTable: "Open New Table",
    },
    actions: {
      gradeHeading: "Score by Intent",
      hit: "Hit",
      miss: "Miss",
      reasonLabel: "Reason",
      gradeBtn: "Confirm Verdict & Reveal",
      judgingBanner: "Submission locked. Waiting for the Judge to score.",
      askLabel: n => `Your Question #${n}`,
      askPlaceholder: limit => `Ask a targeted question (limit ${limit} CJK-equiv chars)`,
      askBtn: "Ask Question",
      submitSummary: "Write Final Guesses & Submit",
      submitHint: (limit, conds) => `One guess per line, up to ${limit} lines. Judge scores against ${conds} hidden conditions.`,
      submitLabel: "What does the Client truly care about?",
      submitBtn: "Submit Final Answers",
      pendingMsg: (nums, canAsk) => `Pending reply · Q${nums.join(", Q")}. ${canAsk ? "You may keep asking." : "Wait for replies before submitting."}`,
      waitAnswer: "Client to answer",
      waitSubmit: "Guesser to submit",
      waitGuesser: "Guesser to act",
      waitingBanner: target => `Waiting for ${target}. Table updates automatically.`,
    },
    board: {
      waitingSeal: "Waiting for Author to seal",
      newCard: "New Card",
      seatReady: "Your seat is ready",
      seatReadyDesc: "The public brief will appear here once sealed.",
      submissionHeading: "Guesser's Submission",
      briefHeading: "Public Brief",
      conditionsTag: n => `${n} conditions`,
      modeClosed: "Closed",
      modeLayered: "Layered",
      earlyAllowed: "Early submit",
      earlyAfterLimit: "Submit after limit",
      metaSummary: (modeText, earlyText, qLimit, pts) => `${modeText} · ${earlyText} · ${qLimit} CJK-equiv/Q · ${pts} pts/hit`,
      eyebrow: (roleName, stageName) => `${roleName} Seat · ${stageName}`,
      remainingLabel: "Questions left",
      joining: "Joining table…",
      joinFailedHeading: "Unable to join seat",
      backHome: "Back to Lobby",
      copied: "Copied",
      manualCopyAria: "Copy manually",
      manualCopyNotice: "Please copy the selected text",
      maxCondRuntime: "At most 8 hidden conditions per round",
      minCondRuntime: "Keep at least 1 hidden condition",
    },
  },
};

function detectInitialLang() {
  const queryLang = new URLSearchParams(location.search).get("lang");
  if (queryLang === "zh" || queryLang === "en") {
    try { localStorage.setItem(LANG_KEY, queryLang); } catch {}
    return queryLang;
  }
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "zh" || saved === "en") return saved;
  } catch {}
  return "zh";
}

let lang = detectInitialLang();
const d = () => I18N[lang];
const roleName = r => d().roles[r] || r;
const stageName = s => d().stages[s] || s;
const verdictName = v => d().verdicts[v] || v;

const params = new URLSearchParams(location.hash.slice(1));
const roomId = params.get("room");
const token = params.get("key");
let state;
let lastLib;
let creatorSavedCb = null;
let busy = false;
let timer;
let polling = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
const e = escapeHtml;

function applyStaticUi() {
  const txt = d();
  document.documentElement.lang = txt.htmlLang;
  document.title = txt.docTitle;
  document.querySelector("#brand-name").textContent = txt.brand;
  rulesLink.textContent = txt.navRules;
  document.querySelector("#api-link").textContent = txt.navApi;
  langToggle.textContent = txt.switchBtn;
  langToggle.setAttribute("aria-label", txt.switchAria);
  document.querySelector("#guide-close").setAttribute("aria-label", txt.closeLabel);
  document.querySelector("#creator-close").setAttribute("aria-label", txt.closeLabel);
  document.querySelector("#guide-title").textContent = txt.guideTitle;
  document.querySelector("#guide-list").innerHTML = txt.guideSteps
    .map(step => `<li><b>${e(step.title)}</b>${e(step.body)}</li>`)
    .join("");
  document.querySelector("#creator-title").textContent = txt.creatorTitle;
}

function readCreatorDraft() {
  const form = creatorBody.querySelector("#creator-form");
  const condList = creatorBody.querySelector("#creator-conditions");
  if (!form || !condList) return null;
  const f = new FormData(form);
  return {
    id: String(f.get("id") || "").trim(),
    revision: Number(f.get("revision")) || 1,
    teaching: f.has("teaching"),
    title: String(f.get("title") || ""),
    brief: String(f.get("brief") || ""),
    facts: String(f.get("facts") || ""),
    conditions: [...condList.querySelectorAll(".condition")].map(n => ({
      condition: n.querySelector(".criterion").value,
      counterexample: n.querySelector(".counterexample").value,
    })),
  };
}

function readSealDraft() {
  const form = table.querySelector("#seal");
  if (!form) return null;
  const f = new FormData(form);
  return {
    title: String(f.get("title") || ""),
    brief: String(f.get("brief") || ""),
    facts: String(f.get("facts") || ""),
    conditions: [...form.querySelectorAll(".condition")].map(n => ({
      condition: n.querySelector(".criterion").value,
      counterexample: n.querySelector(".counterexample").value,
    })),
    rules: readRules(f),
  };
}

function restoreSealDraft(draft) {
  const form = table.querySelector("#seal");
  if (!form || !draft) return;
  form.elements.title.value = draft.title;
  form.elements.brief.value = draft.brief;
  form.elements.facts.value = draft.facts;
  const condBox = form.querySelector("#conditions");
  if (condBox && draft.conditions.length) {
    condBox.innerHTML = draft.conditions.map(conditionForm).join("");
  }
  form.elements.limit.value = String(draft.rules.max_questions);
  form.elements.points.value = String(draft.rules.points_per_hit);
  form.elements.extra.value = String(draft.rules.extra_guesses);
  form.elements.q_limit.value = String(draft.rules.question_char_limit);
  form.elements.mode.value = draft.rules.answer_mode;
  form.elements.early.checked = draft.rules.allow_early;
}

function switchLang() {
  lang = lang === "zh" ? "en" : "zh";
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  applyStaticUi();
  if (creator.open) {
    const cDraft = readCreatorDraft();
    openCreator(cDraft, creatorSavedCb);
  }
  if (state) {
    const sealDraft = state.phase === "draft" && state.role === "author" ? readSealDraft() : null;
    render(state);
    if (sealDraft) restoreSealDraft(sealDraft);
  } else if (roomId && params.get("invite")) {
    claimPage();
  } else if (lastLib) {
    const form = table.querySelector("#open-table");
    const selectedIdx = form ? Number(form.elements.card.value) : 0;
    const selectedCard = lastLib.cards[selectedIdx];
    const openRules = Boolean(form?.querySelector(".rulebox")?.open);
    const savedRules = form ? readRules(new FormData(form)) : null;
    lobby(lastLib, selectedCard, savedRules, openRules);
  }
}

langToggle.onclick = switchLang;

function notice(message) {
  clearTimeout(timer);
  const node = document.querySelector("#notice");
  node.textContent = message;
  timer = setTimeout(() => { node.textContent = ""; }, 5200);
}

async function request(path, data, credential) {
  const headers = {};
  if (credential) headers.Authorization = `Bearer ${credential}`;
  const options = {headers, cache:"no-store"};
  if (data !== undefined) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || d().requestFailed), {status:response.status});
  return result;
}

function seatLink(key) {
  const url = new URL("/", location.href);
  url.hash = new URLSearchParams({room:roomId, key}).toString();
  return url.href;
}

function cjkUnits(str) {
  let units = 0;
  for (const ch of String(str || "").trim()) units += ch.codePointAt(0) < 128 ? 1 : 2;
  return units;
}
function formatCjk(units) {
  return units % 2 === 0 ? String(units / 2) : (units / 2).toFixed(1);
}
function syncAskCounter(form) {
  if (!form || form.id !== "ask") return;
  const field = form.elements.namedItem("question");
  const counter = form.querySelector("#ask-counter");
  const btn = form.querySelector("button");
  if (!field || !counter) return;
  const limit = Number(form.dataset.qLimit || 50);
  const units = cjkUnits(field.value);
  const over = units > limit * 2;
  counter.textContent = d().askCounter(formatCjk(units), limit, over);
  counter.style.color = over ? "#b42318" : "";
  if (btn && !busy) btn.disabled = over;
}

function rulesForm(r) {
  const txt = d().rules;
  return `<div class="two"><label>${txt.maxQuestions}<input type="number" name="limit" min="1" max="30" value="${r.max_questions}" required></label>
    <label>${txt.pointsPerHit}<input type="number" name="points" min="1" max="10" value="${r.points_per_hit}" required></label></div>
    <div class="two"><label>${txt.extraGuesses}<input type="number" name="extra" min="0" max="8" value="${r.extra_guesses ?? 0}" required></label>
    <label>${txt.qLimit}<input type="number" name="q_limit" min="10" max="600" value="${r.question_char_limit ?? 50}" required></label></div>
    <label>${txt.answerMode}<select name="mode"><option value="layered" ${r.answer_mode==="layered"?"selected":""}>${txt.modeLayered}</option><option value="closed" ${r.answer_mode==="closed"?"selected":""}>${txt.modeClosed}</option></select></label>
    <label class="check"><input type="checkbox" name="early" ${r.allow_early?"checked":""}>${txt.allowEarly}</label>`;
}
function readRules(f) {
  return {max_questions:Number(f.get("limit")), points_per_hit:Number(f.get("points")),
    extra_guesses:Number(f.get("extra")), question_char_limit:Number(f.get("q_limit") || 50),
    answer_mode:f.get("mode"), allow_early:f.has("early")};
}
function makeCustomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return `custom-${hex}`;
}

function openCreator(initial, onSaved) {
  creatorSavedCb = onSaved;
  const txt = d().creator;
  const init = initial || {id:"", revision:1, teaching:false, title:"", brief:"", facts:"", conditions:[{}, {}]};
  creatorBody.innerHTML = `<div class="creator-tools">
      <label class="btn pale file-trigger">${txt.loadJson}<input type="file" id="creator-import-file" accept=".json,application/json"></label>
      <button type="button" class="btn pale" id="creator-export-btn">${txt.exportJson}</button>
      <span class="meta">${txt.saveHint}</span>
    </div>
    <form id="creator-form" class="stack">
      <div class="two">
        <label>${txt.titleLabel}<input name="title" required maxlength="60" placeholder="${e(txt.titlePlaceholder)}" value="${e(init.title)}"></label>
        <label>${txt.idLabel}<input name="id" maxlength="64" pattern="[a-z][a-z0-9_-]{0,63}" placeholder="${e(txt.idPlaceholder)}" value="${e(init.id)}"></label>
      </div>
      <div class="two">
        <label>${txt.revisionLabel}<input type="number" name="revision" min="1" max="999999" value="${Number(init.revision) || 1}" required></label>
        <label class="check" style="align-self:end;padding-bottom:8px;"><input type="checkbox" name="teaching" ${init.teaching ? "checked" : ""}>${txt.teachingLabel}</label>
      </div>
      <label>${txt.briefLabel}<textarea name="brief" required maxlength="600" placeholder="${e(txt.briefPlaceholder)}">${e(init.brief)}</textarea></label>
      <label>${txt.factsLabel}<textarea name="facts" maxlength="1600" placeholder="${e(txt.factsPlaceholder)}">${e(init.facts)}</textarea></label>
      <h3>${txt.conditionsTitle}</h3>
      <div id="creator-conditions" class="stack">${(init.conditions?.length ? init.conditions : [{}]).map(conditionForm).join("")}</div>
      <div><button type="button" class="btn pale" id="creator-add-cond">${txt.addCondition}</button></div>
      <div class="row section"><button class="btn" type="submit">${txt.saveBtn}</button><span class="meta">${txt.revisionNote}</span></div>
    </form>`;

  const form = creatorBody.querySelector("#creator-form");
  const condList = creatorBody.querySelector("#creator-conditions");
  const buildPayload = () => {
    const f = new FormData(form);
    let idVal = String(f.get("id") || "").trim().toLowerCase();
    if (!idVal) {
      idVal = makeCustomId();
      form.elements.id.value = idVal;
    }
    return {
      id: idVal,
      revision: Number(f.get("revision")) || 1,
      teaching: f.has("teaching"),
      title: String(f.get("title") || "").trim(),
      brief: String(f.get("brief") || "").trim(),
      facts: String(f.get("facts") || "").trim(),
      conditions: [...condList.querySelectorAll(".condition")].map(n => ({
        condition: n.querySelector(".criterion").value.trim(),
        counterexample: n.querySelector(".counterexample").value.trim(),
      })),
    };
  };

  creatorBody.querySelector("#creator-add-cond").onclick = () => {
    if (condList.children.length >= 8) return notice(d().creator.maxConditionsMsg);
    condList.insertAdjacentHTML("beforeend", conditionForm());
    condList.lastElementChild.querySelector("input").focus();
  };
  condList.addEventListener("click", ev => {
    const rm = ev.target.closest(".remove");
    if (!rm) return;
    if (condList.querySelectorAll(".condition").length <= 1) return notice(d().creator.minConditionsMsg);
    rm.closest(".condition").remove();
  });
  creatorBody.querySelector("#creator-import-file").onchange = async ev => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    if (file.size > 262144) return notice(d().creator.fileTooLarge);
    try {
      const parsed = JSON.parse(await file.text());
      openCreator(parsed, onSaved);
      notice(d().creator.loadedJsonNotice);
    } catch {
      notice(d().creator.badJsonNotice);
    }
  };
  creatorBody.querySelector("#creator-export-btn").onclick = () => {
    const payload = buildPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json; charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${payload.id}-v${payload.revision}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notice(d().creator.exportedJsonNotice);
  };
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (busy) return;
    busy = true;
    const btn = ev.submitter;
    if (btn) btn.disabled = true;
    try {
      const payload = buildPayload();
      const res = await request("/api/library", payload);
      creator.close();
      notice(`${res.status}: ${res.card.title} v${res.card.revision}`);
      onSaved(res.library, res.card);
    } catch (err) {
      notice(err.status === 404 ? d().creator.restartHint : err.message);
    } finally {
      busy = false;
      if (btn) btn.disabled = false;
    }
  };
  if (!creator.open) creator.showModal();
}

function lobby(lib, selectCard, ruleOverrides, openRules = false) {
  lastLib = lib;
  const txt = d().lobby;
  const cards = lib.cards;
  const rulesValue = ruleOverrides || lib.defaults;
  const publicCard = c => `<div class="card-head"><strong>${c.teaching ? txt.teachingBadge : txt.challengeBadge}</strong><span class="suit" aria-hidden="true">◆</span></div>
    <blockquote>${e(c.brief)}</blockquote><div class="card-foot"><span>${e(c.title)}</span><span>v${c.revision}</span></div>`;
  table.innerHTML = `<section class="landing"><div class="pitch"><h1>${txt.heroHtml}</h1>
    <p>${txt.pitch}</p>
    <form id="open-table" class="opener stack">
      <div class="opener-head"><label for="card-select">${txt.libraryLabel}</label><button type="button" class="linkbtn" id="open-creator">${txt.createBtn}</button></div>
      <select id="card-select" name="card" aria-label="${e(txt.libraryLabel)}">${cards.map((c,i)=>`<option value="${i}">${e(c.title)} · ${c.teaching ? txt.teachingShort : txt.challengeShort} · v${c.revision}</option>`).join("")}</select>
    <details class="rulebox" ${openRules ? "open" : ""}><summary>${txt.rulesSummary}</summary><div class="stack">${rulesForm(rulesValue)}</div></details>
    <div class="row"><button class="btn gold" name="role" value="client">${txt.asClient}</button><button class="btn ghost" name="role" value="guesser">${txt.asGuesser}</button></div></form></div>
    <div class="deck"><article class="playing-card" id="preview"></article></div></section>
    <section class="seats"><div class="seat"><b>${roleName("client")}</b><p>${txt.seatClientDesc}</p></div><div class="seat"><b>${roleName("guesser")}</b><p>${txt.seatGuesserDesc}</p></div><div class="seat"><b>${roleName("judge")}</b><p>${txt.seatJudgeDesc}</p></div></section>`;
  const form=document.querySelector("#open-table");
  if (selectCard) {
    const idx = cards.findIndex(c => c.id === selectCard.id && c.revision === selectCard.revision);
    if (idx >= 0) form.elements.card.value = String(idx);
  }
  const selection=()=>cards[Number(form.elements.card.value)];
  const preview=()=>{document.querySelector("#preview").innerHTML=publicCard(selection());};
  form.elements.card.addEventListener("change",preview);
  document.querySelector("#open-creator").onclick = () => openCreator(null, (nextLib, created) => lobby(nextLib, created));
  form.addEventListener("submit", async ev=>{
    ev.preventDefault();
    ev.stopPropagation();
    if(busy) return;
    busy=true;
    const c=selection();
    try {
      const result=await request("/api/rooms",{id:c.id, revision:c.revision,
        role:ev.submitter.value, rules:readRules(new FormData(form))});
      enterSeat(result);
    } catch(err) {notice(err.message);}
    finally {busy=false;}
  });
  preview();
}
function enterSeat(seat) {
  const url=new URL("/",location.href);
  url.hash=new URLSearchParams({room:seat.room_id,key:seat.token}).toString();
  location.replace(url.href);
}
function inviteText(role, invitation, title = state?.title) {
  const txt = d().invite;
  const url=new URL("/",location.href);
  url.hash=new URLSearchParams({room:roomId,as:role,invite:invitation}).toString();
  const guide={
    client: d().clientGuide + txt.clientExtra,
    guesser: txt.guesserGuide,
    judge: d().judgeGuide + txt.judgeExtra,
  };
  return txt.body(roleName(role), title, guide[role], url.href, location.origin, roomId);
}
function agentAccessText(s) {
  return JSON.stringify({url:`${location.origin}/api/rooms/${roomId}`,role:s.role,token},null,2);
}
function claimPage() {
  const txt = d().claim;
  const role=params.get("as");
  if(!["client","guesser","judge"].includes(role)){
    table.textContent=txt.invalid; return;
  }
  table.innerHTML=`<section class="paper join-card"><h1>${txt.heading(roleName(role))}</h1><p>${role==="judge" ? txt.judgeNote : txt.playerNote}</p><button class="btn" id="claim">${txt.btn}</button></section>`;
  document.querySelector("#claim").onclick=async event=>{
    const button=event.currentTarget;
    button.disabled=true;
    try {
      const storageKey=`claim:${roomId}:${role}:${params.get("invite")}`;
      let nonce=sessionStorage.getItem(storageKey);
      if(!nonce) {
        nonce=Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>b.toString(16).padStart(2,"0")).join("");
        sessionStorage.setItem(storageKey,nonce);
      }
      const result=await request(`/api/rooms/${roomId}/claim`,{role,invite:params.get("invite"),nonce});
      enterSeat(result);
    } catch(err) {notice(err.message); button.disabled=false;}
  };
}
function invitesPanel(s) {
  if(!s.material) return invitations(s);
  const entries=Object.entries(s.invites||{});
  if(!entries.length) return "";
  const txt = d().invite;
  return `<section class="slip"><h3>${s.phase==="judging" ? txt.headingJudging : txt.headingOther}</h3>${entries.map(([role, invitation])=>`
    <p class="meta invite">${txt.claimNote(roleName(role))}</p>
    <div class="row invite"><button class="btn pale" data-invite="${role}">${txt.copyBtn(roleName(role))}</button></div>
    <details class="copy-preview" data-invite-preview="${role}"><summary>${txt.previewSummary(roleName(role))}</summary>
      <textarea class="copy-box" readonly rows="5" aria-label="${e(txt.copyAria(roleName(role)))}">${e(inviteText(role, invitation, s.title))}</textarea>
    </details>`).join("")}</section>`;
}
function judgeTools(s) {
  if(s.role!=="judge") return "";
  const txt = d().judgeTools;
  return `<section class="slip stack"><h3>${txt.heading}</h3><p class="meta">${txt.desc}</p>
    <div class="row"><button class="btn pale" data-export="md">${txt.exportMd}</button><button class="btn pale" data-export="json">${txt.exportJson}</button></div>
    ${s.phase==="judging"?`<label>${txt.loadLabel}<input id="load-verdict" type="file" accept=".json,application/json"></label>`:""}</section>`;
}
async function downloadPacket(fmt) {
  const response=await fetch(`/api/rooms/${roomId}/packet?format=${fmt}`,{headers:{Authorization:`Bearer ${token}`}});
  if(!response.ok) throw new Error(d().judgeTools.exportErr);
  const url=URL.createObjectURL(await response.blob());
  const a=document.createElement("a"); a.href=url; a.download=`judging-${roomId}.${fmt}`; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function loadVerdict(file) {
  const txt = d().judgeTools;
  if(!file) return;
  if(file.size>524288) throw new Error(txt.tooLarge);
  const raw=JSON.parse(await file.text()), v=raw.verdict??raw;
  if(v.room_id!==roomId || v.version!==state.version) throw new Error(txt.mismatch);
  const n=state.condition_count;
  if(!Array.isArray(v.hits)||!Array.isArray(v.reasons)||v.hits.length!==n||v.reasons.length!==n||
     !v.hits.every(x=>typeof x==="boolean")||!v.reasons.every(x=>typeof x==="string"&&x.trim()&&x.trim().length<=600))
    throw new Error(txt.invalidVerdict);
  const f=document.querySelector("#grade");
  v.hits.forEach((hit,i)=>{
    f.elements[`hit${i}`].value=hit?"yes":"no";
    f.elements[`reason${i}`].value=v.reasons[i];
  });
  notice(txt.loadedVerdict);
}

function conditionForm(c = {}) {
  const txt = d().conditionForm;
  return `<div class="condition"><div class="row"><b>${txt.heading}</b><button type="button" class="linkbtn remove">${txt.remove}</button></div>
    <label>${txt.criterion}<input class="criterion" required maxlength="400" value="${e(c.condition)}"></label>
    <label>${txt.counterexample}<input class="counterexample" required maxlength="400" value="${e(c.counterexample)}"></label></div>`;
}

function setup(s) {
  const txt = d().setup;
  const r = s.rules;
  return `<section class="paper"><header><h2>${txt.heading}</h2></header><form id="seal" class="stack">
    <label>${txt.title}<input name="title" required maxlength="60" value="${e(s.title)}"></label>
    <label>${txt.brief}<textarea name="brief" required maxlength="600">${e(s.brief)}</textarea></label>
    <label>${txt.facts}<span class="meta">${txt.factsHint}</span><textarea name="facts" maxlength="1600">${e(s.facts)}</textarea></label>
    <h3>${txt.conditionsHeading}</h3><div id="conditions" class="stack">${(s.conditions.length ? s.conditions : [{}]).map(conditionForm).join("")}</div>
    <div><button type="button" class="btn pale" id="add">${txt.addCondition}</button></div>
    <div class="section stack"><h3>${txt.rulesHeading}</h3>${rulesForm(r)}</div>
    <div class="row"><button class="btn">${txt.sealBtn}</button><span class="meta">${txt.sealHint}</span></div></form></section>`;
}

function invitations(s) {
  if (s.role !== "author") return "";
  const txt = d().authorInvites;
  const links = Object.entries(s.seats).map(([r,k]) => `<div class="rolelink">
    <label>${txt.seatLabel(roleName(r))}<input readonly value="${e(seatLink(k))}" aria-label="${e(txt.seatAria(roleName(r)))}"></label>
    <button class="linkbtn" data-copy-seat="${r}">${txt.copyBtn}</button></div>`).join("");
  return `<section class="slip"><h3>${txt.heading}</h3><p class="meta">${txt.hint}</p>${links}</section>`;
}

function credentials(s) {
  const txt = d().agentAccess;
  return `<details class="slip" id="agent-access"><summary>${txt.summary}</summary><p class="meta invite">${txt.desc}</p>
    <div class="row invite"><button type="button" class="linkbtn" id="copy-agent">${txt.copyBtn}</button></div>
    <details class="copy-preview" id="agent-access-preview"><summary>${txt.previewSummary}</summary>
      <textarea class="copy-box" readonly rows="5" aria-label="${e(txt.aria)}">${e(agentAccessText(s))}</textarea>
    </details></details>`;
}

function privateCard(s) {
  if (!s.conditions || s.phase === "draft" || s.phase === "finished") return "";
  const txt = d().privateCard;
  const entries = s.conditions.map(c=>`<div class="mark"><b>${e(c.condition)}</b><span class="meta">${txt.counterexamplePrefix}${e(c.counterexample)}</span></div>`).join("");
  const motivation = s.facts || s.role==="client" ? `<details class="slip" ${s.role==="client"?"open":""}><summary>${txt.factsSummary}</summary>
    ${s.facts?`<p class="turned">${e(s.facts)}</p>`:""}
    ${s.role==="client"?`<p class="meta">${d().clientGuide}</p>`:""}</details>` : "";
  return motivation+`<details class="slip" ${s.role==="client"?"open":""}><summary>${txt.conditionsSummary(s.condition_count)}</summary>${entries}</details>`;
}

function history(s) {
  const txt = d().history;
  const list = s.turns.map(t=>`<article class="turn"><small>${txt.turnHeader(t.number)}</small><p>${e(t.question)}</p>
    <p class="reply">${t.answer?`${txt.repliedPrefix}${e(verdictName(t.answer.kind))}${t.answer.detail?`  ${e(t.answer.detail)}`:""}`:txt.waitingReply}</p></article>`).join("");
  return `<section class="slip"><header><h3>${txt.heading}</h3><span class="tag">${txt.countTag(s.turns.length)}</span></header>${list||`<p class="empty">${txt.empty}</p>`}</section>`;
}

function answerBox(s, turn) {
  const txt = d().answerBox;
  const opts = s.rules.answer_mode === "closed" ? Object.keys(d().verdicts).filter(k=>k!=="context") : Object.keys(d().verdicts);
  return `<form id="answer-${turn.number}" data-number="${turn.number}" class="stack section"><h3>${txt.heading(turn.number)}</h3><p class="brief">${e(turn.question)}</p>
    <label>${txt.verdictLabel}<select name="kind">${opts.map(k=>`<option value="${k}">${verdictName(k)}</option>`).join("")}</select></label>
    <label>${txt.detailLabel}<textarea name="detail" maxlength="200"></textarea></label><div><button class="btn">${txt.submitBtn(turn.number)}</button></div></form>`;
}

function result(s) {
  const txt = d().result;
  return `<div class="stack"><h3>${txt.heading}</h3><div class="score">${s.score} / ${s.max_score}</div><div>
    ${s.conditions.map((c,i)=>`<div class="mark"><b>${s.hits[i]?txt.hit:txt.miss} · ${e(c.condition)}</b><span class="meta">${d().privateCard.counterexamplePrefix}${e(c.counterexample)}</span>${s.reasons?.[i]?`<p>${txt.judgePrefix}${e(s.reasons[i])}</p>`:""}</div>`).join("")}</div>
    <div><a class="btn" href="/">${txt.newTable}</a></div></div>`;
}

function actionArea(s) {
  const txt = d().actions;
  const allowed = s.allowed_actions;
  if (s.phase === "finished") return result(s);
  if (allowed.includes("grade")) {
    return `<form id="grade" class="stack"><h3>${txt.gradeHeading}</h3><p class="meta">${d().judgeGuide}</p>${s.conditions.map((c,i)=>`<div class="mark">
      <b>${e(c.condition)}</b><div class="grade-row"><label><input type="radio" required name="hit${i}" value="yes">${txt.hit}</label>
      <label><input type="radio" required name="hit${i}" value="no">${txt.miss}</label></div>${s.material?`<label>${txt.reasonLabel}<textarea required maxlength="600" name="reason${i}"></textarea></label>`:""}</div>`).join("")}<div><button class="btn">${txt.gradeBtn}</button></div></form>`;
  }
  if (s.phase === "judging") return `<p class="banner">${txt.judgingBanner}</p>`;
  const pending = s.turns.filter(t=>t.answer === null);
  if (allowed.includes("answer")) return pending.map(t=>answerBox(s,t)).join("");
  if (s.role === "guesser" && s.phase === "playing") {
    const qLimit = s.rules.question_char_limit ?? 600;
    const ask = allowed.includes("ask")?`<form id="ask" data-q-limit="${qLimit}" class="stack"><label>${txt.askLabel(s.turns.length+1)}<textarea name="question" required maxlength="${qLimit * 2}" placeholder="${e(txt.askPlaceholder(qLimit))}"></textarea><span class="meta" id="ask-counter">${d().askCounter("0", qLimit, false)}</span></label><div><button class="btn">${txt.askBtn}</button></div></form>`:"";
    const guess = s.rules.allow_early || !ask ?`<details class="section" ${ask?"":"open"}><summary>${txt.submitSummary}</summary>
      <form id="submit" class="stack"><p class="meta">${txt.submitHint(s.submission_limit, s.condition_count)}</p>
      <label>${txt.submitLabel}<textarea name="guesses" required rows="4"></textarea></label><div><button class="btn" ${allowed.includes("submit")?"":"disabled"}>${txt.submitBtn}</button></div></form></details>`:"";
    const waiting = pending.length ? `<p class="meta">${txt.pendingMsg(pending.map(t=>t.number), Boolean(ask))}</p>` : "";
    return ask+waiting+guess;
  }
  const waitingOn = pending.length ? txt.waitAnswer : s.turns.length>=s.rules.max_questions ? txt.waitSubmit : txt.waitGuesser;
  return `<p class="banner">${txt.waitingBanner(waitingOn)}</p>`;
}

function render(s, submitted) {
  const txt = d().board;
  // The other seat can act while the user is typing. Keep each draft with its question.
  const drafts = [...table.querySelectorAll("#ask, #submit, form[data-number]")]
    .filter(f=>f!==submitted).map(f=>({
      id:f.id, values:new FormData(f), open:f.closest("details")?.open,
      requestId:f.dataset.requestId, field:f.contains(document.activeElement)?document.activeElement.name:null,
      caret:document.activeElement?.selectionStart, end:document.activeElement?.selectionEnd
    }));
  const openPreviews = {
    agent: Boolean(document.querySelector("#agent-access")?.open),
    agentBox: Boolean(document.querySelector("#agent-access-preview")?.open),
    invites: [...table.querySelectorAll("details[data-invite-preview][open]")].map(d=>d.dataset.invitePreview),
  };
  const draft = s.phase === "draft";
  const heading = s.title || (draft&&s.role!=="author"?txt.waitingSeal:txt.newCard);
  const aside = `<div id="invite-slot" ${Object.keys(s.invites||s.seats||{}).length?"":"hidden"}>${invitesPanel(s)}</div>`+judgeTools(s)+privateCard(s)+(!draft?history(s):"")+credentials(s);
  let body;
  if (draft) {
    body = s.role==="author"?setup(s):`<section class="paper"><h2>${txt.seatReady}</h2><p class="empty">${txt.seatReadyDesc}</p></section>`;
  } else {
    const submission = s.submission ? `<div class="section"><h3>${txt.submissionHeading}</h3><ol>${s.submission.map(g=>`<li class="turned">${e(g)}</li>`).join("")}</ol></div>`:"";
    const modeText = s.rules.answer_mode==="closed" ? txt.modeClosed : txt.modeLayered;
    const earlyText = s.rules.allow_early ? txt.earlyAllowed : txt.earlyAfterLimit;
    body = `<section class="paper"><header><h2>${txt.briefHeading}</h2><span class="tag">${txt.conditionsTag(s.condition_count)}</span></header>
      <p class="brief">${e(s.brief)}</p><p class="meta section">${txt.metaSummary(modeText, earlyText, s.rules.question_char_limit ?? 600, s.rules.points_per_hit)}</p>${submission}
      <div class="section">${actionArea(s)}</div></section>`;
  }
  table.innerHTML=`<div class="table-head"><div><div class="eyebrow">${txt.eyebrow(roleName(s.role), stageName(s.phase))}</div><h1>${e(heading)}</h1></div>
    ${draft?"":`<div class="counter"><strong>${s.rules.max_questions-s.turns.length}</strong> / ${s.rules.max_questions}<br>${txt.remainingLabel}</div>`}</div>
    <div class="board">${body}<aside class="side">${aside}</aside></div>`;
  for (const item of drafts) {
    const form = document.getElementById(item.id);
    if (!form) continue;
    for (const [name,value] of item.values) form.elements.namedItem(name).value=value;
    if (item.requestId) form.dataset.requestId=item.requestId;
    if (item.open !== undefined) form.closest("details").open=item.open;
    const focus = form.elements.namedItem(item.field);
    if (focus) {
      focus.focus({preventScroll:true});
      if (focus.setSelectionRange && item.caret != null) focus.setSelectionRange(item.caret,item.end);
    }
    if (form.id === "ask") syncAskCounter(form);
  }
  if (openPreviews.agent) {
    const el = document.querySelector("#agent-access");
    if (el) el.open = true;
  }
  if (openPreviews.agentBox) {
    const el = document.querySelector("#agent-access-preview");
    if (el) el.open = true;
  }
  for (const role of openPreviews.invites) {
    const el = table.querySelector(`details[data-invite-preview="${role}"]`);
    if (el) el.open = true;
  }
  for (const form of table.querySelectorAll("form[data-number]")) syncAnswerField(form);
}

function syncAnswerField(f) {
  const kind = f.elements.kind.value;
  const enabled = state.rules.answer_mode==="layered" || kind==="clarify";
  f.elements.detail.disabled = !enabled;
  f.elements.detail.required = ["clarify","context"].includes(kind);
  f.elements.detail.closest("label").hidden = !enabled;
}

async function refresh() {
  if (busy || polling) return;
  polling = true;
  try {
    const s = await request(`/api/rooms/${roomId}`, undefined, token);
    if (!busy && (!state || s.version>state.version)) {
      state=s;
      render(s);
    } else if (!busy && state && s.version===state.version &&
               JSON.stringify(s.invites)!==JSON.stringify(state.invites)) {
      state=s;
      const slot=document.querySelector("#invite-slot");
      slot.innerHTML=invitesPanel(s);
      slot.hidden=!slot.innerHTML;
    }
  } catch (err) {
    if (!state) table.innerHTML=`<section class="paper"><h2>${d().board.joinFailedHeading}</h2><p>${e(err.message)}</p><a href="/">${d().board.backHome}</a></section>`;
    else notice(err.message);
  } finally {polling=false;}
}

async function copy(text) {
  const txt = d().board;
  if (navigator.clipboard?.writeText) {
    try {await navigator.clipboard.writeText(text); notice(txt.copied); return;} catch {}
  }
  const box=document.createElement("textarea");
  box.value=text;
  document.body.append(box);
  box.select();
  const ok=document.execCommand("copy");
  if (ok) {box.remove(); notice(txt.copied);}
  else {box.setAttribute("aria-label",txt.manualCopyAria); notice(txt.manualCopyNotice);}
}

table.addEventListener("click", async event=>{
  const button=event.target.closest("button");
  if (!button || busy) return;
  if (button.dataset.invite) {
    const preview=table.querySelector(`details[data-invite-preview="${button.dataset.invite}"]`);
    if (preview) preview.open=true;
    await copy(inviteText(button.dataset.invite, state.invites[button.dataset.invite]));
  } else if (button.dataset.export) {
    try {await downloadPacket(button.dataset.export);} catch(err) {notice(err.message);}
  } else if (button.id==="add") {
    const list=document.querySelector("#conditions");
    if (list.children.length>=8) return notice(d().board.maxCondRuntime);
    list.insertAdjacentHTML("beforeend",conditionForm());
    list.lastElementChild.querySelector("input").focus();
  } else if (button.classList.contains("remove")) {
    if (document.querySelectorAll(".condition").length<=1) return notice(d().board.minCondRuntime);
    button.closest(".condition").remove();
  } else if (button.dataset.copySeat) {
    await copy(seatLink(state.seats[button.dataset.copySeat]));
  } else if (button.id==="copy-agent") {
    const preview=document.querySelector("#agent-access-preview");
    if (preview) preview.open=true;
    await copy(agentAccessText(state));
  }
});

table.addEventListener("change",async event=>{
  if(event.target.id==="load-verdict"){
    try {await loadVerdict(event.target.files[0]);} catch(err) {notice(err.message);}
    event.target.value="";
  }
  if (event.target.name==="kind") syncAnswerField(event.target.form);
});

table.addEventListener("input",event=>{
  if (event.target.name==="question") {
    delete event.target.form.dataset.requestId;
    syncAskCounter(event.target.form);
  }
});

table.addEventListener("submit", async event=>{
  event.preventDefault();
  if (busy) return;
  const form=event.target;
  const f=new FormData(form);
  const action=form.dataset.number?"answer":form.id;
  const data={version:state.version};
  if (action==="seal") Object.assign(data,{title:f.get("title"), brief:f.get("brief"), facts:f.get("facts"),
    conditions:[...form.querySelectorAll(".condition")].map(n=>({condition:n.querySelector(".criterion").value,counterexample:n.querySelector(".counterexample").value})),
    rules:readRules(f)});
  if (action==="ask") {
    form.dataset.requestId ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,"0")).join("");
    Object.assign(data,{question:f.get("question"),request_id:form.dataset.requestId});
  }
  if (action==="answer") Object.assign(data,{number:Number(form.dataset.number),kind:f.get("kind"),detail:f.get("detail")||""});
  if (action==="submit") data.guesses=f.get("guesses").split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
  if (action==="grade") {
    data.hits=state.conditions.map((_,i)=>f.get(`hit${i}`)==="yes");
    if (state.material) {
      data.room_id=roomId;
      data.reasons=state.conditions.map((_,i)=>f.get(`reason${i}`));
    }
  }
  busy=true;
  const button=event.submitter;
  if (button) button.disabled=true;
  let stale=false;
  try {
    state=await request(`/api/rooms/${roomId}/${action}`,data,token);
    render(state,form);
  } catch(err) {notice(err.message); stale=err.status===409;}
  finally {busy=false; if (button) button.disabled=false;}
  if (stale) await refresh();
});

applyStaticUi();
window.addEventListener("hashchange",()=>location.reload());
if (roomId && token) {
  table.innerHTML=`<p>${d().board.joining}</p>`;
  refresh();
  setInterval(refresh,1800);
} else if (roomId && params.get("invite")) {
  claimPage();
} else {
  request("/api/library").then(lobby).catch(err => {
    table.textContent = d().lobby.loadError;
    notice(err.message);
  });
}
