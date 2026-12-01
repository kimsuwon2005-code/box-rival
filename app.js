// BOX RIVAL — Firebase(Authentication + Firestore + AI Logic) 버전
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail }
  from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, orderBy, limit, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, increment }
  from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-ai.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-app-check.js";
import { firebaseConfig, GEMINI_MODELS, RECAPTCHA_SITE_KEY } from "./firebase-config.js";

const fbApp = initializeApp(firebaseConfig);
// App Check: Gemini(AI Logic)는 이 앱에서 온 요청만 받도록 보호돼 있어요
try { initializeAppCheck(fbApp, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true }); } catch (e) { console.warn("App Check 초기화 실패", e); }
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
let ai = null;
try { ai = getAI(fbApp, { backend: new GoogleAIBackend() }); } catch (e) { console.warn("AI Logic 초기화 실패", e); }

/* ---------- 공통 도구 ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const dkey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const fmtT = s => Math.floor(s / 60) + ":" + pad(s % 60);
const parseT = t => { const m = String(t).trim().match(/^(\d{1,3})(?::(\d{1,2}))?$/); if (!m) return null; return m[2] == null ? +m[1] * 60 : +m[1] * 60 + +m[2]; };
const boxIdOf = name => { let h = 2166136261; for (const c of name.trim().toLowerCase().replace(/\s+/g, "")) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return "b" + h.toString(36); };
const COLS = ["#1e9fe3", "#ff5a1f", "#24424a", "#111214", "#e2231a", "#0f8f8a", "#5b6170", "#d9822b"];
const avc = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLS[h % COLS.length]; };
const ini = n => esc([...String(n || "?")][0].toUpperCase());
const safeUrl = u => /^https:\/\//i.test(String(u || "")) ? String(u) : "";
const ERR = {
  "auth/invalid-email": "이메일 형식이 올바르지 않아요",
  "auth/email-already-in-use": "이미 가입된 이메일이에요. 로그인해 주세요",
  "auth/weak-password": "비밀번호는 6자 이상이어야 해요",
  "auth/invalid-credential": "이메일 또는 비밀번호가 맞지 않아요",
  "auth/too-many-requests": "시도가 너무 많아요. 잠시 후 다시 해 주세요",
  "permission-denied": "권한이 없어요 (Firestore 규칙 확인 필요)"
};
const errText = e => ERR[e?.code] || (e?.code ? "오류: " + e.code : "오류가 발생했어요");

let me = null;          // Firebase 사용자
let profile = null;     // users/{uid}
let pendingNick = "";  // 회원가입 때 입력한 닉네임
const S = { box: null, boxes: [], date: new Date(), wod: null, wodLoaded: false, scores: [], members: [], open: null, gen: false, flt: "all", q: "", tab: "wod", posts: [], postsLoaded: false, openPost: null, comments: [], cat: "all", draft: "", dcat: "free", cdraft: "", chats: [], chat: null, msgs: [], mdraft: "" };
let unComments = null, unChats = null, unMsgs = null;
let unsub = [];
const off = () => { unsub.forEach(f => f && f()); unsub = []; };
let unWod = null, unScores = null, unBoxes = null;

function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2400); }
function dialog(title, html) { $("#dlgT").textContent = title; $("#dlgB").innerHTML = html; $("#dlg").showModal(); }
$("#dlgX").onclick = () => $("#dlg").close();

/* ---------- 로그인 / 회원가입 (Firebase Authentication) ---------- */
function authScreen(mode = "login") {
  $("#chip").hidden = true; $("#cta").hidden = true;
  $("#app").innerHTML = `<div class="auth">
  <div class="mark" aria-label="BOX RIVAL League 2026 Season"><b>BoxRival</b><span class="mk2"><span>L E A G U E</span><i></i><span class="yr">20<br>26</span></span><hr><strong>SEASON</strong></div>
  <section class="land"><h1>우리 박스가<br><em>곧 나의 리그.</em></h1>
  <p>같은 박스 사람들과 같은 와드로 겨루고, 기록과 전략을 공유하세요.</p></section>
  <div class="tabs" role="tablist"><button role="tab" data-m="login" aria-selected="${mode === "login"}">로그인</button><button role="tab" data-m="join" aria-selected="${mode === "join"}">회원가입</button></div>
  <form class="f panel" id="af">
    ${mode === "join" ? `<label>닉네임 (기록판에 표시)<input name="nick" required maxlength="16" autocomplete="nickname"></label>` : ""}
    <label>이메일<input name="email" type="email" required autocomplete="email"></label>
    <label>비밀번호<input name="pw" type="password" required minlength="6" autocomplete="${mode === "join" ? "new-password" : "current-password"}"></label>
    ${mode === "join" ? `<label>비밀번호 확인<input name="pw2" type="password" required minlength="6" autocomplete="new-password"></label>` : ""}
    <p class="note" id="aerr" style="color:var(--err);margin:0"></p>
    <button class="btn" id="asub">${mode === "join" ? "가입하고 시작하기" : "로그인"}</button>
    ${mode === "login" ? `<button type="button" class="link" id="reset">비밀번호를 잊었어요</button>` : ""}
  </form></div>`;
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => authScreen(b.dataset.m));
  $("#reset") && ($("#reset").onclick = async () => {
    const email = $("#af").email.value.trim(); if (!email) { $("#aerr").textContent = "이메일을 먼저 입력해 주세요"; return; }
    try { await sendPasswordResetEmail(auth, email); $("#aerr").className = "note ok-msg"; $("#aerr").textContent = "비밀번호 재설정 메일을 보냈어요"; } catch (e) { $("#aerr").textContent = errText(e); }
  });
  $("#af").onsubmit = async e => {
    e.preventDefault(); const f = e.target, err = $("#aerr"); err.textContent = ""; const btn = $("#asub"); btn.disabled = true;
    try {
      if (mode === "join") {
        if (f.pw.value !== f.pw2.value) throw { code: "x", msg: "비밀번호가 서로 달라요" };
        pendingNick = f.nick.value.trim();
        await createUserWithEmailAndPassword(auth, f.email.value.trim(), f.pw.value);
      } else await signInWithEmailAndPassword(auth, f.email.value.trim(), f.pw.value);
    } catch (x) { err.textContent = x.msg || errText(x); btn.disabled = false; }
  };
}

/* ---------- 박스 선택 (CrossFit 공식 지부 검색) ---------- */
// crossfit.com 지도(Find a Gym)에 나오는 공식 지부 전체를 앱 안에 등록해 둔 목록 (affiliates.json)
const AFF_URL = "./affiliates.json";
let AFF = null, AFF_DAY = "", affState = "idle";
// 한글 검색어 → 로마자 (예: 강남 → gangnam). 지부 이름이 영어라서 필요해요.
const RR_I = ["g","kk","n","d","tt","r","m","b","pp","s","ss","","j","jj","ch","k","t","p","h"];
const RR_V = ["a","ae","ya","yae","eo","e","yeo","ye","o","wa","wae","oe","yo","u","wo","we","wi","yu","eu","ui","i"];
const RR_F = ["","k","k","k","n","n","n","t","l","k","m","l","l","l","p","l","m","p","p","t","t","ng","t","t","k","t","p","t"];
const roman = s => [...s].map(ch => { const c = ch.charCodeAt(0) - 0xAC00; if (c < 0 || c > 11171) return ch; return RR_I[Math.floor(c / 588)] + RR_V[Math.floor((c % 588) / 28)] + RR_F[c % 28]; }).join("");
const norm = s => String(s || "").toLowerCase().replace(/crossfit|크로스핏|cf\b/g, "").replace(/[^a-z0-9가-힣]/g, "");
async function loadAffiliates() {
  if (AFF || affState === "loading") return; affState = "loading";
  try {
    const j = await (await fetch(AFF_URL)).json();
    AFF = j.list; AFF_DAY = j.updated || "";
    AFF.forEach(a => a.key = norm(a.name + " " + a.city + " " + a.state + " " + a.addr));
    affState = "ok";
  } catch (e) { console.error("공식 지부 목록 불러오기 실패", e); affState = "err"; }
  if (!S.box) boxScreen();
}
function searchAff(q) {
  if (!AFF) return [];
  const raw = q.trim(); if (!raw) return [];
  const clean = raw.replace(/크로스핏|crossfit/gi, " ");
  const keys = [...new Set([norm(clean), norm(roman(clean))])].filter(Boolean);
  if (!keys.length) return [];
  const hit = AFF.filter(a => keys.some(k => a.key.includes(k) || norm(a.name).includes(k)));
  hit.sort((a, b) => (b.cc === "KR") - (a.cc === "KR") || (norm(b.name).startsWith(keys[keys.length - 1]) - norm(a.name).startsWith(keys[keys.length - 1])) || a.name.localeCompare(b.name));
  return hit.slice(0, 30);
}
function listenBoxes() {
  unBoxes && unBoxes();
  unBoxes = onSnapshot(collection(db, "boxes"), s => { S.boxes = s.docs.map(d => ({ id: d.id, ...d.data() })); if (!S.box) boxScreen(); }, e => toast(errText(e)));
}
function boxScreen() {
  loadAffiliates();
  const chip = $("#chip"); chip.hidden = false; chip.innerHTML = `<span>${esc(profile?.nick)}</span><button id="lo">로그아웃</button>`; $("#lo").onclick = () => signOut(auth);
  $("#cta").hidden = true;
  const active = S.boxes.filter(b => b.verified && b.affiliateId);
  const res = searchAff(S.q);
  const inApp = id => S.boxes.find(b => b.id === "cf" + id);
  const row = a => { const b = inApp(a.id); return `<li><button data-aff="${esc(a.id)}"><span class="bi">${ini(String(a.name).replace(/^crossfit\s*/i, ""))}</span><span><b>${esc(a.name)}</b> <span class="ver" title="CrossFit 공식 지부">✓</span><br><small>${esc(String(a.city).replace(/[,\s]+$/, ""))}${b ? " · BOX RIVAL 활동 중" : ""}</small></span><span class="go">가입 →</span></button></li>`; };
  const status = affState === "loading" || affState === "idle" ? '<li class="emptyc">공식 지부 목록을 불러오는 중…</li>'
    : affState === "err" ? '<li class="emptyc">공식 지부 목록을 불러오지 못했어요.<br><button class="btn ghost" id="retry" style="margin-top:12px">다시 시도</button></li>'
    : !S.q.trim() ? `<li class="emptyc">박스 이름이나 지역을 입력해 보세요.<br>예: 토라, 강남, 신당, Pitbull<br><small>등록된 국내 공식 지부 ${AFF.length.toLocaleString()}곳</small></li>`
    : res.length ? res.map(row).join("") : '<li class="emptyc">검색 결과가 없어요.<br>영어 이름(예: CrossFit Geomdan)으로도 찾아보세요.</li>';
  $("#app").innerHTML = `
  <section class="land"><h1>내 박스를<br><em>찾아 주세요.</em></h1>
  <p>CrossFit 공식 홈페이지(crossfit.com)에 등록된 정식 지부만 가입할 수 있어요. 같은 박스 멤버와 매일 같은 와드로 겨뤄요.</p></section>
  <div class="search"><input id="q" placeholder="박스 이름이나 지역 (한글·영어)" value="${esc(S.q)}" aria-label="공식 지부 검색" autocomplete="off"></div>
  <ul class="boxes">${status}</ul>
  ${active.length ? `<div class="sec"><h3>BOX RIVAL에서 활동 중</h3></div><ul class="boxes">${active.map(b => `<li><button data-box="${esc(b.id)}"><span class="bi">${ini(String(b.name).replace(/^crossfit\s*/i, ""))}</span><span><b>${esc(b.name)}</b> <span class="ver" title="CrossFit 공식 지부">✓</span><br><small>${esc(b.city)}</small></span><span class="go">가입 →</span></button></li>`).join("")}</ul>` : ""}
  <p class="note" style="margin-top:18px">지부 목록 출처: <a href="https://www.crossfit.com/map" target="_blank" rel="noopener" style="color:inherit">crossfit.com 공식 지부 지도</a>${AFF_DAY ? " · " + esc(AFF_DAY) + " 기준" : ""}</p>`;
  $("#q").oninput = e => { S.q = e.target.value; const p = e.target.selectionStart; boxScreen(); const n = $("#q"); n.focus(); n.setSelectionRange(p, p); };
  $("#retry") && ($("#retry").onclick = () => { affState = "idle"; boxScreen(); });
  document.querySelectorAll("[data-box]").forEach(b => b.onclick = () => joinDialog(S.boxes.find(x => x.id === b.dataset.box)));
  document.querySelectorAll("[data-aff]").forEach(b => b.onclick = () => {
    const a = AFF.find(x => String(x.id) === b.dataset.aff); const ex = inApp(a.id);
    joinDialog(ex || { id: "cf" + a.id, name: a.name, city: [a.city, a.state].filter(Boolean).join(", "), addr: a.addr, affiliateId: a.id, slug: a.slug, isNew: true });
  });
}
function joinDialog(b) {
  const link = b.slug ? `https://www.crossfit.com${b.slug}` : "";
  dialog(b.name, `<form class="f" id="jf"><p class="note" style="margin-top:0">✓ CrossFit 공식 지부 · ${esc(b.city || "")}${b.addr ? "<br>" + esc(b.addr) : ""}${link ? `<br><a href="${esc(link)}" target="_blank" rel="noopener" style="color:inherit">crossfit.com에서 보기</a>` : ""}</p>
  <p class="note" style="margin:0">${esc(profile?.nick)} 님으로 가입해요. 평소 수행 기준을 골라 주세요.</p>
  <div class="seg" id="lvSeg"><button type="button" aria-pressed="${profile?.lv !== "sc"}">Rx</button><button type="button" aria-pressed="${profile?.lv === "sc"}">Scaled</button></div>
  <button class="btn">가입하기</button></form>`);
  let lv = profile?.lv === "sc" ? "sc" : "rx"; const bs = document.querySelectorAll("#lvSeg button");
  bs.forEach((x, i) => x.onclick = () => { lv = i ? "sc" : "rx"; bs.forEach((y, j) => y.setAttribute("aria-pressed", i === j)); });
  $("#jf").onsubmit = async e => {
    e.preventDefault();
    try {
      if (b.isNew && !(await getDoc(doc(db, "boxes", b.id))).exists()) await setDoc(doc(db, "boxes", b.id), { name: b.name, city: b.city, addr: b.addr || "", slug: b.slug || "", affiliateId: b.affiliateId, verified: true, source: "crossfit.com", createdBy: me.uid, createdAt: serverTimestamp() });
      await setDoc(doc(db, "boxes", b.id, "members", me.uid), { nick: profile.nick, lv, joinedAt: serverTimestamp() });
      profile = { ...profile, box: b.id, lv };
      await setDoc(doc(db, "users", me.uid), profile);
      $("#dlg").close(); enterBox(b.id);
    } catch (x) { toast("가입하지 못했어요 · " + errText(x)); }
  };
}

/* ---------- 박스 홈 ---------- */
function enterBox(id) {
  off(); unBoxes && unBoxes(); unBoxes = null;
  S.boxId = id;
  unsub.push(onSnapshot(doc(db, "boxes", id), d => { S.box = d.exists() ? { id, ...d.data() } : { id, name: "박스", city: "" }; render(); }, e => toast(errText(e))));
  unsub.push(onSnapshot(collection(db, "boxes", id, "members"), s => { S.members = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }));
  S.posts = []; S.postsLoaded = false; S.openPost = null;
  unChats && unChats(); S.chats = []; closeChat();
  unChats = onSnapshot(query(collection(db, "chats"), where("members", "array-contains", me.uid)), q => { S.chats = q.docs.map(d => ({ id: d.id, ...d.data() })).filter(c => c.box === id).sort((a, b) => tms(b.updatedAt) - tms(a.updatedAt)); render(); }, e => console.warn("chats", e));
  unsub.push(onSnapshot(query(collection(db, "boxes", id, "posts"), orderBy("at", "desc"), limit(60)), q => { S.posts = q.docs.map(d => ({ id: d.id, ...d.data() })); S.postsLoaded = true; if (S.tab === "feed") render(); }, e => { S.postsLoaded = true; toast(errText(e)); }));
  subDay();
}
function subDay() {
  const k = dkey(S.date);
  unWod && unWod(); unScores && unScores(); S.wodLoaded = false; S.open = null; S.scores = [];
  unWod = onSnapshot(doc(db, "boxes", S.boxId, "wods", k), d => { S.wod = d.exists() ? d.data() : null; S.wodLoaded = true; render(); }, e => { S.wodLoaded = true; toast(errText(e)); render(); });
  unScores = onSnapshot(query(collection(db, "boxes", S.boxId, "scores"), where("date", "==", k)), s => { S.scores = s.docs.map(d => d.data()); render(); }, e => toast(errText(e)));
}
function leaveBox() {
  off(); unComments && unComments(); unComments = null; unChats && unChats(); unChats = null; closeChat(); S.tab = "wod"; unWod && unWod(); unScores && unScores(); S.box = null; S.boxId = null;
  profile = { ...profile, box: null }; setDoc(doc(db, "users", me.uid), profile).catch(() => {});
  listenBoxes(); boxScreen();
}
function rankKey(s) {
  const r = s.rx ? 0 : 1e12;
  if (s.type === "amrap") return r - (s.rounds * 1000 + s.reps) * 1000 + (s.tb || 0);
  if (s.type === "load") return r - s.kg * 1000;
  return r + (s.capped ? 5e9 - s.reps * 1000 : s.time * 1000) + (s.tb || 0);
}
function scoreText(s) {
  if (s.type === "amrap") return s.rounds + "R+" + s.reps;
  if (s.type === "load") return s.kg + "KG";
  return s.capped ? "CAP+" + s.reps : fmtT(s.time);
}
function gapText(a, m) {
  if (a.rx !== m.rx) return a.rx ? "Rx로 올리면 따라잡을 수 있어요" : "";
  if (m.type === "amrap") { const rp = S.wod.repsPerRound; if (!rp) return a.rounds > m.rounds ? (a.rounds - m.rounds) + "라운드 차이" : (a.reps - m.reps) + "회 차이"; const d = (a.rounds * rp + a.reps) - (m.rounds * rp + m.reps); return d > 0 ? d + "회 차이" : "타이브레이크 차이"; }
  if (m.type === "load") return (a.kg - m.kg) + "kg 차이";
  if (!a.capped && !m.capped) return (m.time - a.time) + "초 차이";
  if (a.capped && m.capped) return (a.reps - m.reps) + "회 차이";
  return "타임캡 안에 완주하면 역전";
}
function weekHTML() {
  const t = new Date(), k = dkey(S.date); let h = "";
  for (let i = 6; i >= 0; i--) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i); const dk = dkey(d);
    h += `<button data-d="${dk}" class="${i === 0 ? "td" : ""}" aria-current="${dk === k}" aria-label="${d.getMonth() + 1}월 ${d.getDate()}일">${i === 0 ? "오늘" : DAYS[d.getDay()]}<b>${d.getDate()}</b></button>`;
  }
  return `<nav class="week" aria-label="날짜 선택">${h}</nav>`;
}
function vsHTML(list, mine, myI, b) {
  if (!S.wod) return "";
  if (!mine) return `<div class="vs"><div class="lbl">오늘의 라이벌</div><p style="margin:6px 0 0;font-weight:700">기록을 올리면 바로 위 순위 멤버와의 차이를 보여 드려요.</p></div>`;
  if (myI === 0) {
    const n = list[1];
    return `<div class="vs"><div class="lbl">오늘 ${esc(b.name)}</div>
    <div class="vsrow"><div class="side me-s"><small>나 · 1위</small><span class="num">${esc(scoreText(mine))}</span></div><span class="v">VS</span><div class="side r"><small>${n ? esc(n.nick) + " · 2위" : "아직 없음"}</small><span class="num">${n ? esc(scoreText(n)) : "—"}</span></div></div>
    <div class="gap"><span>선두를 지키는 중</span><span>${n ? "바로 뒤 추격 중" : "첫 기록"}</span></div></div>`;
  }
  const a = list[myI - 1];
  return `<div class="vs"><div class="lbl">다음 라이벌</div>
    <div class="vsrow"><div class="side me-s"><small>나 · ${myI + 1}위</small><span class="num">${esc(scoreText(mine))}</span></div><span class="v">VS</span><div class="side r"><small>${esc(a.nick)} · ${myI}위</small><span class="num">${esc(scoreText(a))}</span></div></div>
    <div class="gap"><span>${esc(gapText(a, mine)) || "한 단계 위"}</span><span>${myI}위까지</span></div></div>`;
}
function render() {
  if (!S.box) return;
  const b = S.box, k = dkey(S.date), today = k === dkey(new Date());
  const chip = $("#chip"); chip.hidden = false;
  chip.innerHTML = `<span>${esc(b.name)}</span>${b.verified ? '<span class="ver" title="공식 지부 인증">✓</span>' : ""}<span class="n" style="color:var(--mut);font-weight:500">· ${S.members.length}명</span><button id="sw">메뉴</button>`;
  $("#sw").onclick = () => {
    dialog("메뉴", `<div class="f"><p class="note" style="margin:0">${esc(profile.nick)} · ${esc(me.email)}</p><button class="btn ghost" id="mBox">박스 변경</button><button class="btn ghost" id="mOut">로그아웃</button></div>`);
    $("#mBox").onclick = () => { $("#dlg").close(); leaveBox(); };
    $("#mOut").onclick = () => { $("#dlg").close(); signOut(auth); };
  };
  if (S.tab === "feed") return renderFeed();
  if (S.tab === "chat") return renderChat();
  const w = S.wod;
  const all = S.scores.filter(s => s.type === w?.type).sort((a, c) => rankKey(a) - rankKey(c));
  const myI = all.findIndex(s => s.uid === me.uid), mine = all[myI];
  const list = S.flt === "all" ? all : all.filter(s => S.flt === "rx" ? s.rx : !s.rx);
  $("#app").innerHTML = `
  ${b.verified ? "" : '<p class="banner">공식 지부 인증 대기 중인 박스예요. 기록은 그대로 올릴 수 있어요.</p>'}
  ${tabsHTML()}
  ${weekHTML()}
  ${wodHTML(w, today)}
  ${vsHTML(all, mine, myI, b)}
  <div class="sec"><h3>리더보드</h3>${w ? `<div class="flt">${[["all", "전체"], ["rx", "Rx"], ["sc", "Scaled"]].map(([v, t]) => `<button data-f="${v}" aria-pressed="${S.flt === v}">${t}</button>`).join("")}</div>` : ""}</div>
  ${!w ? '<div class="emptyc">와드가 정해지면 리더보드가 열려요.</div>' : !list.length ? '<div class="emptyc">아직 기록이 없어요.<br>첫 기록의 주인공이 되어 보세요.</div>' :
    `<ul class="lb">${list.map(s => {
      const r = all.indexOf(s) + 1, v = safeUrl(s.video);
      return `<li class="${s.uid === me.uid ? "mine" : ""}"><button class="row" data-u="${esc(s.uid)}" aria-expanded="${S.open === s.uid}">
    <span class="rk ${r <= 3 ? "p" : ""}">${r}</span><span class="av" style="background:${avc(s.uid)}">${ini(s.nick)}</span>
    <span class="who"><b>${esc(s.nick)}${s.uid === me.uid ? " (나)" : ""}</b><small><span class="tg ${s.rx ? "" : "s"}">${s.rx ? "RX" : "SC"}</span>${[s.strategy ? "전략" : "", v ? "영상" : ""].filter(Boolean).join(" · ")}</small></span>
    <span class="sc">${esc(scoreText(s))}</span></button>
    ${S.open === s.uid ? `<div class="detail">${s.tb ? `<p class="note">타이브레이크 ${fmtT(s.tb)}</p>` : ""}${s.strategy ? `<p class="st">${esc(s.strategy)}</p>` : '<p class="note">전략 메모가 없어요.</p>'}${v ? `<p style="margin:10px 0 0"><a class="btn ghost" style="display:inline-grid;place-items:center;text-decoration:none" href="${esc(v)}" target="_blank" rel="noopener">▶ 전략 영상 보기</a></p>` : ""}</div>` : ""}</li>`;
    }).join("")}</ul>`}`;
  bindTabs();
  document.querySelectorAll(".week button").forEach(x => x.onclick = () => { const [y, m, d] = x.dataset.d.split("-").map(Number); S.date = new Date(y, m - 1, d); subDay(); render(); });
  document.querySelectorAll(".flt button").forEach(x => x.onclick = () => { S.flt = x.dataset.f; render(); });
  $("#gen") && ($("#gen").onclick = () => genWod(false)); $("#regen") && ($("#regen").onclick = () => genWod(true));
  document.querySelectorAll(".row").forEach(r => r.onclick = () => { S.open = S.open === r.dataset.u ? null : r.dataset.u; render(); });
  const cta = $("#cta"); cta.hidden = !w; $("#ctaB").textContent = mine ? "내 기록 수정" : "기록 올리기"; $("#ctaB").onclick = () => postDialog(mine);
}
function wodHTML(w, today) {
  if (!S.wodLoaded) return '<div class="hero empty"><p>와드 불러오는 중…</p></div>';
  if (!w) return `<div class="hero empty"><div class="ev"><span class="pill">WOD</span>${today ? "오늘의 이벤트" : "지난 와드"}</div>
    <h2>${today ? "READY?" : "REST DAY"}</h2>${today ? `<p>아직 오늘 와드가 없어요. Gemini가 짜 주면 박스 멤버 모두에게 같은 와드가 올라가요.</p><button class="btn" id="gen" ${S.gen ? "disabled" : ""}>${S.gen ? "Gemini가 와드를 짜는 중…" : "AI로 오늘 와드 만들기"}</button>` : "<p>이 날은 와드가 없었어요.</p>"}</div>`;
  const typ = { fortime: "FOR TIME", amrap: "AMRAP", load: "STRENGTH" }[w.type];
  return `<div class="hero"><div class="ev"><span class="pill">${typ}</span>${w.cap ? esc(w.cap) + "분 타임캡" : ""}</div>
  <h2>${esc(w.name)}</h2><p class="scheme">${esc(w.scheme)}</p>
  <ul class="mv">${(w.movements || []).map(m => `<li><span class="num">${esc(m.reps)}</span><span class="nm">${esc(m.name)}</span><span class="ld">${esc(m.load)}</span></li>`).join("")}</ul>
  <div class="meta"><div><b>목표 자극</b>${esc(w.stimulus)}</div><div><b>스케일</b>${esc(w.scaling)}</div>${w.tiebreak ? `<div><b>타이브레이크</b>${esc(w.tiebreak)}</div>` : ""}</div>
  <div class="hfoot"><span>${w.by === "ai" ? "Gemini가 생성한 와드" : "기본 와드 (AI 연결 실패 시)"}</span>${today && w.createdBy === me.uid ? '<button id="regen">다시 생성</button>' : ""}</div></div>`;
}

/* ---------- 박스 커뮤니티 (같은 박스 멤버만) ---------- */
const CATS = [["free", "자유"], ["review", "와드 후기"], ["qna", "질문"], ["notice", "모임·공지"]];
const catName = c => (CATS.find(x => x[0] === c) || CATS[0])[1];
function ago(ts) {
  const t = ts?.toMillis ? ts.toMillis() : (typeof ts === "number" ? ts : Date.now());
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return "방금"; if (m < 60) return m + "분 전"; const h = Math.floor(m / 60); if (h < 24) return h + "시간 전";
  const d = new Date(t); return (d.getMonth() + 1) + "월 " + d.getDate() + "일";
}
function tabsHTML() {
  const unread = S.chats.filter(isUnread).length;
  return `<div class="tabs" role="tablist" style="margin:0 0 12px"><button role="tab" data-t="wod" aria-selected="${S.tab === "wod"}">와드</button><button role="tab" data-t="feed" aria-selected="${S.tab === "feed"}">커뮤니티</button><button role="tab" data-t="chat" aria-selected="${S.tab === "chat"}">메시지${unread ? ` <span class="dot">${unread}</span>` : ""}</button></div>`;
}
function bindTabs() {
  document.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { if (S.tab === b.dataset.t) return; S.tab = b.dataset.t; closePost(); if (S.tab !== "chat") closeChat(); render(); window.scrollTo(0, 0); });
}
function closePost() { unComments && unComments(); unComments = null; S.openPost = null; S.comments = []; S.cdraft = ""; }
function openPost(id) {
  closePost(); S.openPost = id;
  unComments = onSnapshot(query(collection(db, "boxes", S.boxId, "posts", id, "comments"), orderBy("at", "asc"), limit(100)),
    q => { S.comments = q.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, e => toast(errText(e)));
}
function renderFeed() {
  $("#cta").hidden = true;
  const b = S.box, list = S.cat === "all" ? S.posts : S.posts.filter(p => p.cat === S.cat);
  const active = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  const post = p => {
    const liked = (p.likes || []).includes(me.uid), open = S.openPost === p.id, mine = p.uid === me.uid;
    return `<li class="post${mine ? " mine" : ""}">
      <div class="ph"><span class="av${mine ? "" : " tap"}" style="background:${avc(p.uid)}" ${mine ? "" : `data-dm="${esc(p.uid)}" role="button" tabindex="0" title="${esc(p.nick)}님에게 메시지"`}>${ini(p.nick)}</span><span class="who"><b>${esc(p.nick)}${mine ? " (나)" : ""}</b><small><span class="tg s">${esc(catName(p.cat))}</span>${esc(ago(p.at))}</small></span>${mine ? `<button class="pdel" data-del="${esc(p.id)}" aria-label="글 삭제">삭제</button>` : ""}</div>
      <p class="pt">${esc(p.text)}</p>
      <div class="pa"><button data-like="${esc(p.id)}" aria-pressed="${liked}">${liked ? "♥" : "♡"} ${(p.likes || []).length}</button><button data-open="${esc(p.id)}" aria-expanded="${open}">댓글 ${p.cc || 0}</button></div>
      ${open ? `<div class="cm"><ul>${S.comments.map(c => `<li><b>${esc(c.nick)}</b> ${esc(c.text)} <small>${esc(ago(c.at))}</small>${c.uid === me.uid ? ` <button class="cdel" data-cdel="${esc(c.id)}">삭제</button>` : ""}</li>`).join("") || '<li class="note">첫 댓글을 남겨 보세요.</li>'}</ul>
        <form class="cf" id="cf"><input id="cin" maxlength="300" placeholder="댓글 달기" value="${esc(S.cdraft)}" autocomplete="off"><button class="btn">등록</button></form></div>` : ""}
    </li>`;
  };
  $("#app").innerHTML = `
  ${tabsHTML()}
  <form class="f panel" id="pf2">
    <p class="note" style="margin:0">${esc(b.name)} 멤버 ${S.members.length}명만 볼 수 있어요</p>
    <div class="flt" style="align-self:start">${CATS.map(([v, t]) => `<button type="button" data-dc="${v}" aria-pressed="${S.dcat === v}">${t}</button>`).join("")}</div>
    <textarea id="ptext" maxlength="1000" placeholder="오늘 와드 어땠어요? 박스 멤버들과 이야기해 보세요.">${esc(S.draft)}</textarea>
    <button class="btn" id="psend">올리기</button>
  </form>
  <div class="sec"><h3>박스 이야기</h3></div>
  <div class="cats"><div class="flt">${[["all", "전체"], ...CATS].map(([v, t]) => `<button data-c="${v}" aria-pressed="${S.cat === v}">${t}</button>`).join("")}</div></div>
  ${!S.postsLoaded ? '<div class="emptyc">불러오는 중…</div>' : list.length ? `<ul class="feed">${list.map(post).join("")}</ul>` : '<div class="emptyc">아직 글이 없어요.<br>박스 멤버들에게 첫 인사를 남겨 보세요.</div>'}`;
  bindTabs();
  const ta = $("#ptext"); ta.oninput = e => S.draft = e.target.value;
  document.querySelectorAll("[data-dc]").forEach(x => x.onclick = () => { S.dcat = x.dataset.dc; render(); });
  document.querySelectorAll("[data-c]").forEach(x => x.onclick = () => { S.cat = x.dataset.c; render(); });
  $("#pf2").onsubmit = async e => {
    e.preventDefault(); const text = S.draft.trim(); if (!text) { toast("내용을 입력해 주세요"); return; }
    const btn = $("#psend"); btn.disabled = true;
    try { await addDoc(collection(db, "boxes", S.boxId, "posts"), { uid: me.uid, nick: profile.nick, cat: S.dcat, text, likes: [], cc: 0, at: serverTimestamp() }); S.draft = ""; toast("글을 올렸어요"); render(); }
    catch (x) { toast("올리지 못했어요 · " + errText(x)); btn.disabled = false; }
  };
  document.querySelectorAll("[data-like]").forEach(x => x.onclick = async () => {
    const p = S.posts.find(q => q.id === x.dataset.like), on = (p.likes || []).includes(me.uid);
    try { await updateDoc(doc(db, "boxes", S.boxId, "posts", p.id), { likes: on ? arrayRemove(me.uid) : arrayUnion(me.uid) }); } catch (e) { toast(errText(e)); }
  });
  document.querySelectorAll("[data-open]").forEach(x => x.onclick = () => { if (S.openPost === x.dataset.open) { closePost(); render(); } else openPost(x.dataset.open); });
  document.querySelectorAll("[data-del]").forEach(x => x.onclick = () => {
    dialog("글 삭제", `<div class="f"><p style="margin:0">이 글을 삭제할까요? 되돌릴 수 없어요.</p><button class="btn" id="delok">삭제</button></div>`);
    $("#delok").onclick = async () => { try { if (S.openPost === x.dataset.del) closePost(); await deleteDoc(doc(db, "boxes", S.boxId, "posts", x.dataset.del)); $("#dlg").close(); toast("삭제했어요"); } catch (e) { toast(errText(e)); } };
  });
  document.querySelectorAll("[data-cdel]").forEach(x => x.onclick = async () => {
    try { await deleteDoc(doc(db, "boxes", S.boxId, "posts", S.openPost, "comments", x.dataset.cdel)); await updateDoc(doc(db, "boxes", S.boxId, "posts", S.openPost), { cc: increment(-1) }); } catch (e) { toast(errText(e)); }
  });
  document.querySelectorAll("[data-dm]").forEach(x => x.onclick = () => openDM(x.dataset.dm));
  const cf = $("#cf");
  if (cf) {
    $("#cin").oninput = e => S.cdraft = e.target.value;
    cf.onsubmit = async e => {
      e.preventDefault(); const text = S.cdraft.trim(); if (!text) return; const pid = S.openPost;
      try { await addDoc(collection(db, "boxes", S.boxId, "posts", pid, "comments"), { uid: me.uid, nick: profile.nick, text, at: serverTimestamp() }); await updateDoc(doc(db, "boxes", S.boxId, "posts", pid), { cc: increment(1) }); S.cdraft = ""; render(); }
      catch (x) { toast("댓글을 달지 못했어요 · " + errText(x)); }
    };
  }
  if (active) { const el = document.getElementById(active); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) {} } }
}

/* ---------- 메시지 (DM · 단체방, 같은 박스 멤버끼리) ---------- */
const tms = t => t?.toMillis ? t.toMillis() : (typeof t === "number" ? t : 0);
const isUnread = c => c.last && c.last.uid !== me.uid && tms(c.last.at) > tms((c.reads || {})[me.uid]);
const nickOf = uid => (S.members.find(m => m.id === uid) || {}).nick;
function chatTitle(c) {
  if (c.type === "group" && c.title) return c.title;
  const others = c.members.filter(u => u !== me.uid).map(u => nickOf(u) || (c.names || {})[u] || "멤버");
  return others.join(", ") || "나와의 대화";
}
function closeChat() { unMsgs && unMsgs(); unMsgs = null; S.chat = null; S.msgs = []; }
function openChat(id) {
  closeChat(); S.chat = id; S.tab = "chat";
  unMsgs = onSnapshot(query(collection(db, "chats", id, "msgs"), orderBy("at", "asc"), limit(300)), q => {
    S.msgs = q.docs.map(d => ({ id: d.id, ...d.data() })); render(); markRead();
  }, e => toast(errText(e)));
  render();
}
let readTimer = null;
function markRead() {
  const c = S.chats.find(x => x.id === S.chat); if (!c || !isUnread(c)) return;
  clearTimeout(readTimer); readTimer = setTimeout(() => updateDoc(doc(db, "chats", c.id), { ["reads." + me.uid]: serverTimestamp() }).catch(() => {}), 400);
}
async function openDM(uid) {
  const id = "dm_" + S.boxId + "_" + [me.uid, uid].sort().join("_");
  try {
    const d = await getDoc(doc(db, "chats", id));
    if (!d.exists()) await setDoc(doc(db, "chats", id), { box: S.boxId, type: "dm", members: [me.uid, uid].sort(), names: { [me.uid]: profile.nick, [uid]: nickOf(uid) || "멤버" }, createdBy: me.uid, title: "", last: null, reads: {}, updatedAt: serverTimestamp() });
    openChat(id);
  } catch (e) { toast("대화를 열지 못했어요 · " + errText(e)); }
}
function newChatDialog() {
  const others = S.members.filter(m => m.id !== me.uid);
  if (!others.length) { toast("아직 대화할 박스 멤버가 없어요"); return; }
  dialog("새 메시지", `<form class="f" id="ncf"><p class="note" style="margin:0">한 명을 고르면 1:1 대화, 여러 명을 고르면 단체방이 만들어져요.</p>
    <ul class="pick">${others.map(m => `<li><label class="chk"><input type="checkbox" value="${esc(m.id)}"><span class="av" style="background:${avc(m.id)}">${ini(m.nick)}</span><span>${esc(m.nick)}</span></label></li>`).join("")}</ul>
    <label id="gtl" hidden>단체방 이름 (선택)<input name="title" maxlength="30" placeholder="예: 새벽반 6시"></label>
    <button class="btn" id="ncgo" disabled>대화 시작</button></form>`);
  const boxes = [...document.querySelectorAll("#ncf input[type=checkbox]")];
  const upd = () => { const n = boxes.filter(b => b.checked).length; $("#ncgo").disabled = !n; $("#gtl").hidden = n < 2; $("#ncgo").textContent = n > 1 ? `단체방 만들기 (${n + 1}명)` : "대화 시작"; };
  boxes.forEach(b => b.onchange = upd);
  $("#ncf").onsubmit = async e => {
    e.preventDefault(); const sel = boxes.filter(b => b.checked).map(b => b.value);
    if (sel.length === 1) { $("#dlg").close(); return openDM(sel[0]); }
    const members = [me.uid, ...sel], names = Object.fromEntries(members.map(u => [u, u === me.uid ? profile.nick : (nickOf(u) || "멤버")]));
    try {
      const ref = await addDoc(collection(db, "chats"), { box: S.boxId, type: "group", members, names, createdBy: me.uid, title: e.target.title.value.trim(), last: { uid: me.uid, text: `${profile.nick}님이 단체방을 만들었어요`, at: serverTimestamp() }, reads: {}, updatedAt: serverTimestamp() });
      $("#dlg").close(); openChat(ref.id);
    } catch (x) { toast("단체방을 만들지 못했어요 · " + errText(x)); }
  };
}
function renderChat() {
  $("#cta").hidden = true;
  const active = document.activeElement?.id;
  if (!S.chat) {
    $("#app").innerHTML = `${tabsHTML()}
    <div class="sec" style="margin-top:6px"><h3>메시지</h3><button class="btn" id="newc" style="min-height:42px;padding:0 16px">＋ 새 메시지</button></div>
    ${S.chats.length ? `<ul class="clist">${S.chats.map(c => { const un = isUnread(c), g = c.type === "group"; const other = c.members.find(u => u !== me.uid) || me.uid;
      return `<li><button data-chat="${esc(c.id)}"><span class="av${g ? " grp" : ""}" style="background:${g ? "var(--hero)" : avc(other)}">${g ? c.members.length : ini(chatTitle(c))}</span>
      <span class="who"><b>${esc(chatTitle(c))}</b><small class="${un ? "un" : ""}">${esc(c.last ? c.last.text : "대화를 시작해 보세요")}</small></span>
      <span class="ct">${c.last ? esc(ago(c.last.at)) : ""}${un ? '<i class="udot"></i>' : ""}</span></button></li>`; }).join("")}</ul>`
      : '<div class="emptyc">아직 대화가 없어요.<br>박스 멤버에게 먼저 말을 걸어 보세요.<br><small>커뮤니티 글쓴이의 프로필을 눌러도 대화할 수 있어요.</small></div>'}`;
    bindTabs(); $("#newc").onclick = newChatDialog;
    document.querySelectorAll("[data-chat]").forEach(b => b.onclick = () => openChat(b.dataset.chat));
    return;
  }
  const c = S.chats.find(x => x.id === S.chat);
  if (!c) { $("#app").innerHTML = `${tabsHTML()}<div class="emptyc">대화를 불러오는 중…</div>`; bindTabs(); return; }
  const g = c.type === "group";
  let lastDay = "";
  const bubbles = S.msgs.map(m => {
    const mine = m.uid === me.uid, t = tms(m.at) || Date.now(), d = new Date(t), day = dkey(d);
    const sep = day !== lastDay ? `<li class="day">${d.getMonth() + 1}월 ${d.getDate()}일</li>` : ""; lastDay = day;
    return sep + `<li class="msg${mine ? " me" : ""}">${!mine && g ? `<small>${esc(m.nick)}</small>` : ""}<span class="bub">${esc(m.text)}</span><time>${pad(d.getHours())}:${pad(d.getMinutes())}</time></li>`;
  }).join("");
  $("#app").innerHTML = `${tabsHTML()}
  <div class="chead"><button class="x" id="cback" aria-label="목록으로">←</button><div class="who"><b>${esc(chatTitle(c))}</b><small>${g ? `단체방 · ${c.members.length}명` : "1:1 대화"}</small></div>${g ? '<button class="pdel" id="cleave">나가기</button>' : ""}</div>
  <ul class="msgs" id="msgs">${bubbles || '<li class="note" style="text-align:center">첫 메시지를 보내 보세요</li>'}</ul>
  <form class="cbar" id="mf"><input id="min" maxlength="1000" placeholder="메시지 보내기" value="${esc(S.mdraft)}" autocomplete="off"><button class="btn" aria-label="보내기">보내기</button></form>`;
  bindTabs();
  $("#cback").onclick = () => { closeChat(); render(); };
  $("#cleave") && ($("#cleave").onclick = () => {
    dialog("단체방 나가기", `<div class="f"><p style="margin:0">이 단체방에서 나갈까요?</p><button class="btn" id="lvok">나가기</button></div>`);
    $("#lvok").onclick = async () => { try { await updateDoc(doc(db, "chats", c.id), { members: c.members.filter(u => u !== me.uid) }); $("#dlg").close(); closeChat(); render(); toast("단체방에서 나왔어요"); } catch (e) { toast(errText(e)); } };
  });
  $("#min").oninput = e => S.mdraft = e.target.value;
  $("#mf").onsubmit = async e => {
    e.preventDefault(); const text = S.mdraft.trim(); if (!text) return; S.mdraft = "";
    try {
      await addDoc(collection(db, "chats", c.id, "msgs"), { uid: me.uid, nick: profile.nick, text, at: serverTimestamp() });
      await updateDoc(doc(db, "chats", c.id), { last: { uid: me.uid, text: text.slice(0, 80), at: serverTimestamp() }, updatedAt: serverTimestamp(), ["reads." + me.uid]: serverTimestamp() });
    } catch (x) { S.mdraft = text; toast("보내지 못했어요 · " + errText(x)); render(); }
  };
  const box = $("#msgs"); box.scrollTop = box.scrollHeight;
  if (active === "min") $("#min").focus({ preventScroll: true });
}

/* ---------- AI 데일리 와드 (Firebase AI Logic → Gemini) ---------- */
const MOVES = [["Thruster", "43/29kg"], ["Pull-up", ""], ["Wall Ball", "9/6kg"], ["Row (cal)", ""], ["Burpee Over Bar", ""], ["Kettlebell Swing", "24/16kg"], ["Box Jump", "24/20in"], ["Toes-to-Bar", ""], ["Deadlift", "100/70kg"], ["Double-Under", ""], ["Push Press", "50/35kg"], ["Air Squat", ""]];
function fallbackWod() {
  const [a, b, c] = MOVES.slice().sort(() => Math.random() - .5);
  return Math.random() < .5
    ? { name: "Box Grinder", type: "amrap", cap: 14, scheme: "14분 동안 최대 라운드", movements: [{ reps: "10", name: a[0], load: a[1] }, { reps: "15", name: b[0], load: b[1] }, { reps: "20", name: c[0], load: c[1] }], repsPerRound: 45, stimulus: "라운드당 약 2분, 쉬지 않고 이어가기", scaling: "무게 30% 감량, 동작 난이도 낮추기", tiebreak: "마지막 완료 라운드 시간", by: "base" }
    : { name: "Rival 21-15-9", type: "fortime", cap: 12, scheme: "21-15-9 For Time", movements: [{ reps: "21-15-9", name: a[0], load: a[1] }, { reps: "21-15-9", name: b[0], load: b[1] }], repsPerRound: 0, stimulus: "6~9분 안에 끝나는 빠른 스프린트", scaling: "무게 30~40% 감량, 보조 동작으로 대체", tiebreak: "15회 라운드 끝난 시간", by: "base" };
}
async function askGemini(prompt) {
  if (!ai) throw new Error("AI Logic이 초기화되지 않았어요");
  let last;
  for (const name of GEMINI_MODELS) {
    try {
      const model = getGenerativeModel(ai, { model: name, generationConfig: { responseMimeType: "application/json" } });
      const res = await model.generateContent(prompt);
      console.info("Gemini 모델 사용:", name);
      return JSON.parse(res.response.text());
    } catch (e) { last = e; console.warn("Gemini 모델 실패:", name, e?.message || e); }
  }
  throw last;
}
async function genWod(force) {
  if (S.gen) return; const k = dkey(new Date()), ref = doc(db, "boxes", S.boxId, "wods", k);
  if (!force) { const ex = await getDoc(ref).catch(() => null); if (ex?.exists()) { toast("이미 오늘 와드가 있어요"); return; } }
  S.gen = true; render(); let w = null;
  try {
    const recent = [];
    for (let i = 1; i <= 3; i++) { const d = await getDoc(doc(db, "boxes", S.boxId, "wods", dkey(new Date(Date.now() - i * 864e5)))).catch(() => null); if (d?.exists()) { const x = d.data(); recent.push(x.name + ": " + (x.movements || []).map(m => m.name).join(", ")); } }
    const r = await askGemini(`당신은 크로스핏 박스의 헤드 코치입니다. 박스 멤버 전원(Rx와 Scaled)이 함께 수행할 오늘의 와드 1개를 만드세요.
오늘: ${k} (${DAYS[new Date().getDay()]}요일). 최근 3일 와드(겹치지 않게): ${recent.join(" / ") || "없음"}
규칙: type은 "fortime" 또는 "amrap" 또는 "load" 중 하나. 10~20분 컨디셔닝 위주, 가끔 load(1RM/3RM 등 근력). 동작 이름은 영어 표준 크로스핏 명칭, 무게는 남/여 kg 표기(예: 43/29kg). 박스 안에서 기록 경쟁이 되도록 점수 방식이 명확해야 함. 와드 이름은 짧은 영어. 설명 문장은 한국어.
JSON만 출력: {"name":"와드 이름","type":"fortime|amrap|load","cap":분(숫자, load면 null),"scheme":"예: 3라운드 For Time / 12분 AMRAP / 20분 안에 3RM Clean","movements":[{"reps":"횟수 또는 21-15-9","name":"동작","load":"무게 또는 빈 문자열"}],"repsPerRound":AMRAP일 때 1라운드 총 횟수(그 외 0),"stimulus":"목표 자극과 예상 시간 한 줄","scaling":"Scaled 옵션 한 줄","tiebreak":"타이브레이크 기준 한 줄 또는 빈 문자열"}`);
    if (r && ["fortime", "amrap", "load"].includes(r.type) && Array.isArray(r.movements) && r.movements.length) {
      w = { name: String(r.name || "Daily WOD").slice(0, 40), type: r.type, cap: r.type === "load" ? null : (+r.cap || null), scheme: String(r.scheme || "").slice(0, 80),
        movements: r.movements.slice(0, 8).map(m => ({ reps: String(m.reps || "").slice(0, 20), name: String(m.name || "").slice(0, 40), load: String(m.load || "").slice(0, 20) })),
        repsPerRound: +r.repsPerRound || 0, stimulus: String(r.stimulus || "").slice(0, 120), scaling: String(r.scaling || "").slice(0, 120), tiebreak: String(r.tiebreak || "").slice(0, 80), by: "ai" };
    }
  } catch (e) { console.error("Gemini 와드 생성 실패", e); toast("Gemini 연결이 안 돼 기본 와드를 올렸어요"); }
  if (!w) w = fallbackWod();
  w.createdAt = serverTimestamp(); w.createdBy = me.uid;
  try { await setDoc(ref, w); toast("오늘의 와드가 올라갔어요"); } catch (e) { toast("와드를 저장하지 못했어요 · " + errText(e)); }
  S.gen = false; render();
}

/* ---------- 기록 + 전략 공유 ---------- */
function postDialog(prev) {
  const w = S.wod, t = w.type; let rx = prev ? prev.rx : (profile.lv !== "sc"), capped = prev?.capped || false;
  const field = t === "amrap" ? `<div class="two"><label>완료 라운드<input name="rounds" type="number" min="0" inputmode="numeric" required value="${prev?.rounds ?? ""}"></label><label>추가 횟수<input name="reps" type="number" min="0" inputmode="numeric" required value="${prev?.reps ?? ""}"></label></div>`
    : t === "load" ? `<label>최고 무게 (kg)<input name="kg" type="number" min="0" step="0.5" inputmode="decimal" required value="${prev?.kg ?? ""}"></label>`
    : `<div class="seg" id="capSeg"><button type="button" aria-pressed="${!capped}">완주</button><button type="button" aria-pressed="${capped}">타임캡</button></div>
     <label id="tl" ${capped ? "hidden" : ""}>완주 시간 (분:초)<input name="time" placeholder="7:42" value="${prev && !prev.capped ? fmtT(prev.time) : ""}"></label>
     <label id="rl" ${capped ? "" : "hidden"}>타임캡까지 한 총 횟수<input name="capreps" type="number" min="0" inputmode="numeric" value="${prev?.capped ? prev.reps : ""}"></label>`;
  dialog(prev ? "내 기록 수정" : "기록 올리기", `<form class="f" id="pf">
   <div class="seg" id="rxSeg"><button type="button" aria-pressed="${rx}">Rx</button><button type="button" aria-pressed="${!rx}">Scaled</button></div>
   ${field}
   ${w.tiebreak && t !== "load" ? `<label>타이브레이크 (분:초, 선택)<input name="tb" placeholder="${esc(w.tiebreak)}" value="${prev?.tb ? fmtT(prev.tb) : ""}"></label>` : ""}
   <label>전략 메모<textarea name="strategy" maxlength="600" placeholder="예: 땡스터 21개를 8-7-6으로 끊고, 풀업은 언브로큰 유지">${esc(prev?.strategy || "")}</textarea></label>
   <label>전략 영상 링크 (선택)<input name="video" type="url" placeholder="https://youtube.com/shorts/... 또는 인스타그램 링크" value="${esc(prev?.video || "")}"></label>
   <p class="note" id="perr" style="color:var(--err);margin:0"></p>
   <button class="btn" id="psub">리더보드에 올리기</button></form>`);
  const tog = (id, fn) => { const bs = document.querySelectorAll("#" + id + " button"); bs.forEach((b, i) => b.onclick = () => { bs.forEach((x, j) => x.setAttribute("aria-pressed", i === j)); fn(i); }); };
  tog("rxSeg", i => rx = i === 0);
  t === "fortime" && tog("capSeg", i => { capped = i === 1; $("#tl").hidden = capped; $("#rl").hidden = !capped; });
  $("#pf").onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), err = $("#perr"); err.textContent = "";
    const s = { uid: me.uid, nick: profile.nick, date: dkey(S.date), type: t, rx, strategy: String(f.get("strategy") || "").trim(), video: "", at: serverTimestamp() };
    const v = String(f.get("video") || "").trim(); if (v && !safeUrl(v)) { err.textContent = "영상 링크는 https:// 로 시작해야 해요"; return; } s.video = v;
    if (t === "amrap") { s.rounds = +f.get("rounds"); s.reps = +f.get("reps"); }
    else if (t === "load") s.kg = +f.get("kg");
    else if (capped) { if (!f.get("capreps")) { err.textContent = "횟수를 입력해 주세요"; return; } s.capped = true; s.reps = +f.get("capreps"); }
    else { s.capped = false; s.time = parseT(f.get("time")); if (s.time == null || s.time <= 0) { err.textContent = "시간은 7:42처럼 분:초로 입력해 주세요"; return; } }
    const tb = f.get("tb"); if (tb) { s.tb = parseT(tb); if (s.tb == null) { err.textContent = "타이브레이크는 분:초로 입력해 주세요"; return; } }
    const btn = $("#psub"); btn.disabled = true; btn.textContent = "저장 중…";
    try { await setDoc(doc(db, "boxes", S.boxId, "scores", s.date + "_" + me.uid), s); $("#dlg").close(); S.open = me.uid; toast("기록이 올라갔어요"); render(); }
    catch (x) { err.textContent = "저장하지 못했어요 · " + errText(x); btn.disabled = false; btn.textContent = "리더보드에 올리기"; }
  };
}

/* ---------- 시작 ---------- */
onAuthStateChanged(auth, async u => {
  off(); unChats && unChats(); unChats = null; closeChat(); S.tab = "wod"; unWod && unWod(); unScores && unScores(); unBoxes && unBoxes(); unBoxes = null;
  S.box = null; S.boxId = null; me = u;
  if (!u) { profile = null; return authScreen("login"); }
  $("#app").innerHTML = '<p class="note">불러오는 중…</p>';
  try {
    const p = await getDoc(doc(db, "users", u.uid));
    profile = p.exists() ? p.data() : { nick: pendingNick || (u.email || "멤버").split("@")[0], email: u.email, lv: "rx", box: null };
    pendingNick = "";
    if (!p.exists()) await setDoc(doc(db, "users", u.uid), profile);
  } catch (e) { toast(errText(e)); profile = { nick: (u.email || "멤버").split("@")[0], lv: "rx", box: null }; }
  if (profile.box) enterBox(profile.box); else { listenBoxes(); boxScreen(); }
});
