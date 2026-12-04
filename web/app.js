const table = document.querySelector("#table");
const guide = document.querySelector("#guide");
const creator = document.querySelector("#creator");
const creatorBody = document.querySelector("#creator-body");
document.querySelector("#rules-link").onclick = () => guide.showModal();

const roles = {author:"出题人", client:"甲方", guesser:"乙方", judge:"裁判"};
const stages = {draft:"准备封牌", playing:"提问中", judging:"等待判卷", finished:"已揭晓"};
const clientGuide = "按底牌和核心动力回应对方问到的那一层。卡里留白的细节可以自由演绎，前后说法要一致。";
const judgeGuide = "只按封牌时的私密底牌给分。在整份答卷中逐条核对意思，每张底牌最多计分一次。核心动力和临场偏好都只供理解问答。";
const verdicts = {yes:"是", no:"否", indifferent:"无所谓", clarify:"请澄清", context:"就事回答"};
const params = new URLSearchParams(location.hash.slice(1));
const roomId = params.get("room");
const token = params.get("key");
let state;
let busy = false;
let timer;
let polling = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
const e = escapeHtml;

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
  if (!response.ok) throw Object.assign(new Error(result.error || "请求失败"), {status:response.status});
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
  counter.textContent = `当前 ${formatCjk(units)} / ${limit} 汉字等效（ASCII 字符按 0.5 字计）${over ? " · 已超出上限" : ""}`;
  counter.style.color = over ? "#b42318" : "";
  if (btn && !busy) btn.disabled = over;
}

function rulesForm(r) {
  return `<div class="two"><label>提问上限<input type="number" name="limit" min="1" max="30" value="${r.max_questions}" required></label>
    <label>每条分值<input type="number" name="points" min="1" max="10" value="${r.points_per_hit}" required></label></div>
    <div class="two"><label>交卷可多写几条猜想<input type="number" name="extra" min="0" max="8" value="${r.extra_guesses ?? 0}" required></label>
    <label>单问字数上限（汉字等效）<input type="number" name="q_limit" min="10" max="600" value="${r.question_char_limit ?? 50}" required></label></div>
    <label>回答方式<select name="mode"><option value="layered" ${r.answer_mode==="layered"?"selected":""}>按问作答，可简短说明</option><option value="closed" ${r.answer_mode==="closed"?"selected":""}>封闭判断，仅澄清时补充文字</option></select></label>
    <label class="check"><input type="checkbox" name="early" ${r.allow_early?"checked":""}>允许提前交卷</label>`;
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
  const init = initial || {id:"", revision:1, teaching:false, title:"", brief:"", facts:"", conditions:[{}, {}]};
  creatorBody.innerHTML = `<div class="creator-tools">
      <label class="btn pale file-trigger">从 JSON 文件载入<input type="file" id="creator-import-file" accept=".json,application/json"></label>
      <button type="button" class="btn pale" id="creator-export-btn">导出当前为 JSON</button>
      <span class="meta">保存后会直接进入本机委托库，随时开桌。</span>
    </div>
    <form id="creator-form" class="stack">
      <div class="two">
        <label>题名<input name="title" required maxlength="60" placeholder="例如：周六深夜的修鞋摊" value="${e(init.title)}"></label>
        <label>题号 ID（留空自动生成）<input name="id" maxlength="64" pattern="[a-z][a-z0-9_-]{0,63}" placeholder="如 night-cobbler" value="${e(init.id)}"></label>
      </div>
      <div class="two">
        <label>版本号<input type="number" name="revision" min="1" max="999999" value="${Number(init.revision) || 1}" required></label>
        <label class="check" style="align-self:end;padding-bottom:8px;"><input type="checkbox" name="teaching" ${init.teaching ? "checked" : ""}>标记为教学委托</label>
      </div>
      <label>公开委托（一句话，乙方可见）<textarea name="brief" required maxlength="600" placeholder="例如：周六晚上十点前，帮我把楼下那张旧修鞋摊收拾出来。">${e(init.brief)}</textarea></label>
      <label>核心动力／底细（选填，仅甲方与裁判参考）<textarea name="facts" maxlength="1600" placeholder="用两三句写最近发生了什么、甲方为何偏偏现在提出委托。">${e(init.facts)}</textarea></label>
      <h3>私密底牌（1–8 条，裁判按此计分）</h3>
      <div id="creator-conditions" class="stack">${(init.conditions?.length ? init.conditions : [{}]).map(conditionForm).join("")}</div>
      <div><button type="button" class="btn pale" id="creator-add-cond">+ 添加一条底牌</button></div>
      <div class="row section"><button class="btn" type="submit">保存到委托库</button><span class="meta">同名修改请提高版本号，避免覆盖旧局记录。</span></div>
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
    if (condList.children.length >= 8) return notice("每张委托最多 8 条底牌");
    condList.insertAdjacentHTML("beforeend", conditionForm());
    condList.lastElementChild.querySelector("input").focus();
  };
  condList.addEventListener("click", ev => {
    const rm = ev.target.closest(".remove");
    if (!rm) return;
    if (condList.querySelectorAll(".condition").length <= 1) return notice("至少保留一条底牌");
    rm.closest(".condition").remove();
  });
  creatorBody.querySelector("#creator-import-file").onchange = async ev => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    if (file.size > 262144) return notice("委托文件过大");
    try {
      const parsed = JSON.parse(await file.text());
      openCreator(parsed, onSaved);
      notice("已载入 JSON，确认无误后点击「保存到委托库」");
    } catch {
      notice("JSON 解析失败，请检查文件格式");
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
    notice("已导出 JSON 文件");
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
      notice(`${res.status}：${res.card.title} v${res.card.revision}`);
      onSaved(res.library, res.card);
    } catch (err) {
      notice(err.status === 404 ? "当前牌桌服务尚未重启以启用网页入库，请先重启 server.py 或点「导出当前为 JSON」用 catalog.py 导入" : err.message);
    } finally {
      busy = false;
      if (btn) btn.disabled = false;
    }
  };
  if (!creator.open) creator.showModal();
}

function lobby(lib, selectCard) {
  let cards = lib.cards;
  const publicCard = c => `<div class="card-head"><strong>${c.teaching?"教学委托":"挑战委托"}</strong><span class="suit" aria-hidden="true">◆</span></div>
    <blockquote>${e(c.brief)}</blockquote><div class="card-foot"><span>${e(c.title)}</span><span>v${c.revision}</span></div>`;
  table.innerHTML = `<section class="landing"><div class="pitch"><h1>甲方，<br><em>猜中了吗？</em></h1>
    <p>从委托库选一张题，坐到你想玩的那边。把另一席留给朋友或 Agent。</p>
    <form id="open-table" class="opener stack">
      <div class="opener-head"><label for="card-select">委托库</label><button type="button" class="linkbtn" id="open-creator">+ 编写 / 导入素材</button></div>
      <select id="card-select" name="card" aria-label="委托库">${cards.map((c,i)=>`<option value="${i}">${e(c.title)} · ${c.teaching?"教学":"挑战"} · v${c.revision}</option>`).join("")}</select>
    <details class="rulebox"><summary>本局规则</summary><div class="stack">${rulesForm(lib.defaults)}</div></details>
    <div class="row"><button class="btn gold" name="role" value="client">我当甲方</button><button class="btn ghost" name="role" value="guesser">我当乙方</button></div></form></div>
    <div class="deck"><article class="playing-card" id="preview"></article></div></section>
    <section class="seats"><div class="seat"><b>甲方</b><p>照着核心动力和底牌答问，细节由你演。</p></div><div class="seat"><b>乙方</b><p>提出猜想，用自己的话交卷。</p></div><div class="seat"><b>裁判</b><p>只按封好的私密底牌逐条给分。</p></div></section>`;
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
  const url=new URL("/",location.href);
  url.hash=new URLSearchParams({room:roomId,as:role,invite:invitation}).toString();
  const guide={client:clientGuide+" facts 是核心动力／底细，conditions 是封好的得分条件。领取后将 {url: 房间 API 地址, token: 本席凭证} 存为本地席位 JSON。在游戏目录运行 python -X utf8 listen.py 席位.json，保持在本次会话等待。看到 pending 后按 number 调用 /answer，继续监听，直到交卷。等待命令仍运行时继续等它返回，玩家只在网页操作。",
    guesser:"只看公开委托和问答，提出自己的猜想，最后用自己的话复述条件。",
    judge:judgeGuide+" 请为每项判定写一句理由。"};
  return `请以${roles[role]}身份加入《${title}》。${guide[role]}\n${url.href}\n\n人类可打开链接确认入席。Agent 请取链接片段中的 room、as 和 invite，生成并保留一个随机 nonce（至少 24 字符），向 ${location.origin}/api/rooms/${roomId}/claim POST JSON {role: as, invite, nonce}。用返回的 token 作 Bearer 凭证，读取本席 allowed_actions 后行动。接口手册 ${location.origin}/api-guide`;
}
function agentAccessText(s) {
  return JSON.stringify({url:`${location.origin}/api/rooms/${roomId}`,role:s.role,token},null,2);
}
function claimPage() {
  const role=params.get("as");
  if(!["client","guesser","judge"].includes(role)){
    table.textContent="邀请缺少有效席位。"; return;
  }
  table.innerHTML=`<section class="paper join-card"><h1>请入${roles[role]}席</h1><p>${role==="judge"?"这局答卷已锁定。入席后可在线判分，也可导出给真人阅读。":"确认后，这个一次性邀请会换成你的个人续局入口。"}</p><button class="btn" id="claim">确认入席</button></section>`;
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
  return `<section class="slip"><h3>${s.phase==="judging"?"交给独立裁判":"邀请另一席"}</h3>${entries.map(([role, invitation])=>`
    <p class="meta invite">领取人确认后独占${roles[role]}席。复制内容含一次性链接和 Agent 入席说明。</p>
    <div class="row invite"><button class="btn pale" data-invite="${role}">复制${roles[role]}邀请与说明</button></div>
    <details class="copy-preview" data-invite-preview="${role}"><summary>查看${roles[role]}邀请文本</summary>
      <textarea class="copy-box" readonly rows="5" aria-label="${roles[role]}邀请与说明">${e(inviteText(role, invitation, s.title))}</textarea>
    </details>`).join("")}</section>`;
}
function judgeTools(s) {
  if(s.role!=="judge") return "";
  return `<section class="slip stack"><h3>人工判卷</h3><p class="meta">阅读稿可交给真人。判定可在本页录入，也可填写 JSON 的 verdict 后载入核对。</p>
    <div class="row"><button class="btn pale" data-export="md">导出阅读稿</button><button class="btn pale" data-export="json">导出 JSON</button></div>
    ${s.phase==="judging"?'<label>载入判定 JSON<input id="load-verdict" type="file" accept=".json,application/json"></label>':""}</section>`;
}
async function downloadPacket(fmt) {
  const response=await fetch(`/api/rooms/${roomId}/packet?format=${fmt}`,{headers:{Authorization:`Bearer ${token}`}});
  if(!response.ok) throw new Error("无法导出判卷材料");
  const url=URL.createObjectURL(await response.blob());
  const a=document.createElement("a"); a.href=url; a.download=`judging-${roomId}.${fmt}`; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function loadVerdict(file) {
  if(!file) return;
  if(file.size>524288) throw new Error("判定文件过大");
  const raw=JSON.parse(await file.text()), v=raw.verdict??raw;
  if(v.room_id!==roomId || v.version!==state.version) throw new Error("牌桌或答卷版本不匹配");
  const n=state.condition_count;
  if(!Array.isArray(v.hits)||!Array.isArray(v.reasons)||v.hits.length!==n||v.reasons.length!==n||
     !v.hits.every(x=>typeof x==="boolean")||!v.reasons.every(x=>typeof x==="string"&&x.trim()&&x.trim().length<=600))
    throw new Error("请填写每条命中结果和理由");
  const f=document.querySelector("#grade");
  v.hits.forEach((hit,i)=>{
    f.elements[`hit${i}`].value=hit?"yes":"no";
    f.elements[`reason${i}`].value=v.reasons[i];
  });
  notice("已载入，请核对并确认判分");
}

function conditionForm(c = {}) {
  return `<div class="condition"><div class="row"><b>验收条件</b><button type="button" class="linkbtn remove">移除</button></div>
    <label>做到什么就满意<input class="criterion" required maxlength="400" value="${e(c.condition)}"></label>
    <label>哪种看似合理的做法会被拒绝<input class="counterexample" required maxlength="400" value="${e(c.counterexample)}"></label></div>`;
}

function setup(s) {
  const r = s.rules;
  return `<section class="paper"><header><h2>制作委托牌</h2></header><form id="seal" class="stack">
    <label>题名<input name="title" required maxlength="60" value="${e(s.title)}"></label>
    <label>公开委托<textarea name="brief" required maxlength="600">${e(s.brief)}</textarea></label>
    <label>核心动力／底细（选填）<span class="meta">用两三句告诉甲方，最近发生了什么，为什么偏偏现在来委托。决定验收成败的要求请写进下面的私密底牌。</span><textarea name="facts" maxlength="1600">${e(s.facts)}</textarea></label>
    <h3>私密底牌</h3><div id="conditions" class="stack">${(s.conditions.length ? s.conditions : [{}]).map(conditionForm).join("")}</div>
    <div><button type="button" class="btn pale" id="add">添加条件</button></div>
    <div class="section stack"><h3>本局规则</h3>${rulesForm(r)}</div>
    <div class="row"><button class="btn">封牌开局</button><span class="meta">封牌后，本局题面与规则锁定。</span></div></form></section>`;
}

function invitations(s) {
  if (s.role !== "author") return "";
  const links = Object.entries(s.seats).map(([r,k]) => `<div class="rolelink">
    <label>${roles[r]}专属入口<input readonly value="${e(seatLink(k))}" aria-label="${roles[r]}入口"></label>
    <button class="linkbtn" data-copy-seat="${r}">复制入口</button></div>`).join("");
  return `<section class="slip"><h3>分发席位</h3><p class="meta">每位玩家只领取自己的入口。请留存当前出题人页面地址以便续局。</p>${links}</section>`;
}

function credentials(s) {
  return `<details class="slip" id="agent-access"><summary>Agent 接入</summary><p class="meta invite">复制本席的房间地址和 Bearer 凭证给扮演同一角色的 Agent。</p>
    <div class="row invite"><button type="button" class="linkbtn" id="copy-agent">复制本席接入参数</button></div>
    <details class="copy-preview" id="agent-access-preview"><summary>查看本席接入参数</summary>
      <textarea class="copy-box" readonly rows="5" aria-label="本席 Agent 接入参数">${e(agentAccessText(s))}</textarea>
    </details></details>`;
}

function privateCard(s) {
  if (!s.conditions || s.phase === "draft" || s.phase === "finished") return "";
  const entries = s.conditions.map(c=>`<div class="mark"><b>${e(c.condition)}</b><span class="meta">反例 · ${e(c.counterexample)}</span></div>`).join("");
  const motivation = s.facts || s.role==="client" ? `<details class="slip" ${s.role==="client"?"open":""}><summary>核心动力／底细</summary>
    ${s.facts?`<p class="turned">${e(s.facts)}</p>`:""}
    ${s.role==="client"?`<p class="meta">${clientGuide}</p>`:""}</details>` : "";
  return motivation+`<details class="slip" ${s.role==="client"?"open":""}><summary>私密底牌 · ${s.condition_count} 条</summary>${entries}</details>`;
}

function history(s) {
  const list = s.turns.map(t=>`<article class="turn"><small>第 ${t.number} 问 · 乙方</small><p>${e(t.question)}</p>
    <p class="reply">${t.answer?`甲方 · ${e(verdicts[t.answer.kind])}${t.answer.detail?`　${e(t.answer.detail)}`:""}`:"等待甲方回应"}</p></article>`).join("");
  return `<section class="slip"><header><h3>问答记录</h3><span class="tag">${s.turns.length} 问</span></header>${list||'<p class="empty">乙方的第一问会记在这里。</p>'}</section>`;
}

function answerBox(s, turn) {
  const opts = s.rules.answer_mode === "closed" ? Object.keys(verdicts).filter(k=>k!=="context") : Object.keys(verdicts);
  return `<form id="answer-${turn.number}" data-number="${turn.number}" class="stack section"><h3>回应第 ${turn.number} 问</h3><p class="brief">${e(turn.question)}</p>
    <label>判断<select name="kind">${opts.map(k=>`<option value="${k}">${verdicts[k]}</option>`).join("")}</select></label>
    <label>简短答语<textarea name="detail" maxlength="200"></textarea></label><div><button class="btn">回答第 ${turn.number} 问</button></div></form>`;
}

function result(s) {
  return `<div class="stack"><h3>翻牌结果</h3><div class="score">${s.score} / ${s.max_score}</div><div>
    ${s.conditions.map((c,i)=>`<div class="mark"><b>${s.hits[i]?"命中":"未命中"} · ${e(c.condition)}</b><span class="meta">反例 · ${e(c.counterexample)}</span>${s.reasons?.[i]?`<p>裁判 · ${e(s.reasons[i])}</p>`:""}</div>`).join("")}</div>
    <div><a class="btn" href="/">另开一桌</a></div></div>`;
}

function actionArea(s) {
  const allowed = s.allowed_actions;
  if (s.phase === "finished") return result(s);
  if (allowed.includes("grade")) {
    return `<form id="grade" class="stack"><h3>按意思逐条判卷</h3><p class="meta">${judgeGuide}</p>${s.conditions.map((c,i)=>`<div class="mark">
      <b>${e(c.condition)}</b><div class="grade-row"><label><input type="radio" required name="hit${i}" value="yes">命中</label>
      <label><input type="radio" required name="hit${i}" value="no">未命中</label></div>${s.material?`<label>判定理由<textarea required maxlength="600" name="reason${i}"></textarea></label>`:""}</div>`).join("")}<div><button class="btn">确认判分并翻牌</button></div></form>`;
  }
  if (s.phase === "judging") return '<p class="banner">答卷已锁定，等待裁判判卷。</p>';
  const pending = s.turns.filter(t=>t.answer === null);
  if (allowed.includes("answer")) return pending.map(t=>answerBox(s,t)).join("");
  if (s.role === "guesser" && s.phase === "playing") {
    const qLimit = s.rules.question_char_limit ?? 600;
    const ask = allowed.includes("ask")?`<form id="ask" data-q-limit="${qLimit}" class="stack"><label>你的第 ${s.turns.length+1} 问<textarea name="question" required maxlength="${qLimit * 2}" placeholder="写下你想验证的猜想（限 ${qLimit} 汉字等效）"></textarea><span class="meta" id="ask-counter">当前 0 / ${qLimit} 汉字等效（ASCII 字符按 0.5 字计）</span></label><div><button class="btn">提出猜想</button></div></form>`:"";
    const guess = s.rules.allow_early || !ask ?`<details class="section" ${ask?"":"open"}><summary>写下最终猜测并交卷</summary>
      <form id="submit" class="stack"><p class="meta">每行一条，最多 ${s.submission_limit} 条。裁判按 ${s.condition_count} 条底牌分别计分。</p>
      <label>你认为甲方在意什么<textarea name="guesses" required rows="4"></textarea></label><div><button class="btn" ${allowed.includes("submit")?"":"disabled"}>提交最终答卷</button></div></form></details>`:"";
    const waiting = pending.length ? `<p class="meta">待答 · 第 ${pending.map(t=>t.number).join("、")} 问。${ask?"还可以继续提问。":"答齐后可交卷。"}</p>` : "";
    return ask+waiting+guess;
  }
  const waitingOn = pending.length?"甲方回答":s.turns.length>=s.rules.max_questions?"乙方交卷":"乙方行动";
  return `<p class="banner">等待${waitingOn}，牌桌会自动更新。</p>`;
}

function render(s, submitted) {
  // The other seat can act while the user is typing. Keep each draft with its question.
  const drafts = [...table.querySelectorAll("#ask, #submit, form[data-number]")]
    .filter(f=>f!==submitted).map(f=>({
      id:f.id, values:new FormData(f), open:f.closest("details")?.open,
      requestId:f.dataset.requestId, field:f.contains(document.activeElement)?document.activeElement.name:null,
      caret:document.activeElement.selectionStart, end:document.activeElement.selectionEnd
    }));
  const openPreviews = {
    agent: Boolean(document.querySelector("#agent-access")?.open),
    agentBox: Boolean(document.querySelector("#agent-access-preview")?.open),
    invites: [...table.querySelectorAll("details[data-invite-preview][open]")].map(d=>d.dataset.invitePreview),
  };
  const draft = s.phase === "draft";
  const heading = s.title || (draft&&s.role!=="author"?"等待出题人封牌":"新委托");
  const aside = `<div id="invite-slot" ${Object.keys(s.invites||s.seats||{}).length?"":"hidden"}>${invitesPanel(s)}</div>`+judgeTools(s)+privateCard(s)+(!draft?history(s):"")+credentials(s);
  let body;
  if (draft) {
    body = s.role==="author"?setup(s):'<section class="paper"><h2>你的席位已就绪</h2><p class="empty">封牌后，公开委托会出现在这里。</p></section>';
  } else {
    const submission = s.submission ? `<div class="section"><h3>乙方的答卷</h3><ol>${s.submission.map(g=>`<li class="turned">${e(g)}</li>`).join("")}</ol></div>`:"";
    body = `<section class="paper"><header><h2>公开委托</h2><span class="tag">底牌 ${s.condition_count} 条</span></header>
      <p class="brief">${e(s.brief)}</p><p class="meta section">${s.rules.answer_mode==="closed"?"封闭判断":"按问作答"} · ${s.rules.allow_early?"可提前交卷":"用完问数后交卷"} · 单问限 ${s.rules.question_char_limit ?? 600} 汉字等效 · 每条 ${s.rules.points_per_hit} 分</p>${submission}
      <div class="section">${actionArea(s)}</div></section>`;
  }
  table.innerHTML=`<div class="table-head"><div><div class="eyebrow">${roles[s.role]}席 · ${stages[s.phase]}</div><h1>${e(heading)}</h1></div>
    ${draft?"":`<div class="counter"><strong>${s.rules.max_questions-s.turns.length}</strong> / ${s.rules.max_questions}<br>剩余问数</div>`}</div>
    <div class="board">${body}<aside class="side">${aside}</aside></div>`;
  for (const draft of drafts) {
    const form = document.getElementById(draft.id);
    if (!form) continue;
    for (const [name,value] of draft.values) form.elements.namedItem(name).value=value;
    if (draft.requestId) form.dataset.requestId=draft.requestId;
    if (draft.open !== undefined) form.closest("details").open=draft.open;
    const focus = form.elements.namedItem(draft.field);
    if (focus) {
      focus.focus({preventScroll:true});
      if (focus.setSelectionRange && draft.caret != null) focus.setSelectionRange(draft.caret,draft.end);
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
    if (!state) table.innerHTML=`<section class="paper"><h2>无法入席</h2><p>${e(err.message)}</p><a href="/">回到牌桌首页</a></section>`;
    else notice(err.message);
  } finally {polling=false;}
}

async function copy(text) {
  if (navigator.clipboard?.writeText) {
    try {await navigator.clipboard.writeText(text); notice("已复制"); return;} catch {}
  }
  const box=document.createElement("textarea");
  box.value=text;
  document.body.append(box);
  box.select();
  const ok=document.execCommand("copy");
  if (ok) {box.remove(); notice("已复制");}
  else {box.setAttribute("aria-label","请手动复制"); notice("请复制选中的文本");}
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
    if (list.children.length>=8) return notice("每局最多 8 条底牌");
    list.insertAdjacentHTML("beforeend",conditionForm());
    list.lastElementChild.querySelector("input").focus();
  } else if (button.classList.contains("remove")) {
    if (document.querySelectorAll(".condition").length<=1) return notice("至少保留一条底牌");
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

window.addEventListener("hashchange",()=>location.reload());
if (roomId && token) {
  table.innerHTML='<p>正在入席…</p>';
  refresh();
  setInterval(refresh,1800);
} else if (roomId && params.get("invite")) {
  claimPage();
} else {
  request("/api/library").then(lobby).catch(err => {
    table.textContent = "牌桌暂时无法打开，请刷新重试。";
    notice(err.message);
  });
}
