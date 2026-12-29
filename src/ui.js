/* ========== 畫面框架 ========== */
const UI = { compose: null, menu: false, drawer: null, open: {} };
const V = {}, AFTER = {}, ACT = {}, CHG = {}, INP = {}, FORMS = {};
/* 這台裝置實際跑的版本。畫面問題有一半是「某台還在用舊版」，
   把版本寫在角落，一眼就能分辨，不用再靠猜。 */
const BUILD_AT = (document.querySelector('meta[name=build]') || {}).content || '開發中';

/* 有沒有新版。
   ⚠️ 2026-12-29。秘書那台的分頁從早上開著沒關過，所以一整天都在跑早上
      那個版本 —— 中間修掉的「同步斷掉會靜悄悄吃資料」那個 bug，對他來說
      等於沒有修過，分組又被吃了一次。
      這是單頁應用：不重新整理，版本永遠不會變，而系統從來沒有告訴過任何人
      「有新版了」。現在會自己去問，並且擋在畫面上講。
   檢查時機：每十分鐘、分頁從背景切回前景時、同步出錯時。
      「切回前景」是最重要的那個 —— 人離開座位再回來，正好就是該換版本的
      時候。 */
const VER = {
  latest: null,
  async check() {
    if (this.latest || BUILD_AT === '開發中') return;
    try {
      const r = await fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const m = /<meta name="build" content="([^"]*)"/.exec(await r.text());
      if (!m || !m[1] || m[1] === BUILD_AT) return;
      this.latest = m[1];
      try { render(); } catch (e) { /* 畫面還沒好就算了，下一次重畫會帶上 */ }
      this.nag();
    } catch (e) { /* 連不出去就算了，不要吵 */ }
  },
  nag() {
    if (!this.latest) return;
    try {
      modal('有新版本了', `<p style="font-size:15px">這台電腦跑的是 <b>${esc(BUILD_AT)}</b>，最新版是 <b>${esc(this.latest)}</b>。</p>
        <p style="font-size:14px">舊版可能含有已經修好的問題。<b>請先重新整理再繼續輸入資料</b>，以免白做。</p>
        <div class="foot"><button class="btn" data-act="closeModal">晚點再說</button><button class="btn pri" data-act="reloadNew">重新整理</button></div>`);
    } catch (e) { /* 畫面出不來也不能擋住流程 */ }
  },
};
/* 換頁網址帶上時間戳，才真的拿得到新的 HTML —— 單純 reload 有可能
   被瀏覽器的快取擋下來（GitHub Pages 的 HTML 快取十分鐘）。 */
ACT.reloadNew = () => location.replace(location.pathname + '?v=' + Date.now());
ACT.verNag = () => VER.nag();
setInterval(() => VER.check(), 600000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) VER.check(); });
setTimeout(() => VER.check(), 8000);
const ICON = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  intern: 'M5 3h11l3 3v15H5zM9 8h6M9 12h6M9 16h3',
  cases: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
  review: 'M4 5h16v11H9l-5 4zM8.5 10.5l2.2 2.2 4.8-4.8',
  lic: 'M4 4h16v12H4zM8 8h8M8 12h5M9 20l3-3 3 3',
  reports: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  bulletin: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7M7 16h4',
  shifts: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5M12 13v5M9.5 15.5h5',
  board: 'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16',
  courses: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7',
  admin: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  down: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  play: 'M6 4l14 8-14 8z',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5',
  img: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5a1 1 0 1 0 0-.1',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  swap: 'M7 7h12l-3-3M17 17H5l3 3',
  folder: 'M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  up: 'M12 16V5M7 10l5-5 5 5M5 20h14'
};
/* 查不到就畫空的。少一個圖示不該在主控台洗出一排 SVG 錯誤，
   那會把真正的錯誤蓋掉 —— 這次就是這樣差點看漏。 */
const ico = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] ? `<path d="${ICON[k]}"/>` : ''}</svg>`;
const seal = (ch, cls = '') => `<span class="seal ${cls}" aria-hidden="true">${esc(ch)}</span>`;
const roleName = u => u ? (isStu(u) && u.isLeader ? '組長' : ROLES[u.role].n) : '';
const sealCh = u => u ? (isStu(u) && u.isLeader ? '組' : ROLES[u.role].s) : '？';
const uName = id => IX.u.get(id)?.name || '（已移除）';
const coName = id => IX.c.get(id)?.name || '';
const grpName = u => { const l = u && IX.u.get(u.leaderId); return l ? l.groupName : '未分組'; };
const opt = (v, label, sel) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(label)}</option>`;
const latestCohort = () => DB.cohorts[DB.cohorts.length - 1]?.id || '';
const tempTag = t => `<span class="tp t-${t}"><i></i>${TEMPS[t]}</span>`;
const isStaff = u => u && !isStu(u);

function dlt(a, b) {
  const d = a - b;
  if (!a && !b) return '<span class="dl">—</span>';
  const c = d > 0 ? 'up' : d < 0 ? 'dn' : '';
  return `<span class="dl ${c}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${nf(Math.abs(d))}</span>`;
}
function figs(rows) {
  return `<div class="figs${rows.length === 8 ? ' f8' : ''}">${rows.map(([l, a, b, unit]) => `<div class="fig"><div class="fl">${l}</div><div class="fv">${nf(a)}<small>${unit || ''}</small></div><div class="fd">${b == null ? '&nbsp;' : dlt(a, b) + ' 比上週'}</div></div>`).join('')}</div>`;
}
function ph(title, sub, acts = '') { return `<div class="ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>`; }
/* 週次籤：由近到遠，預設只露最近 4 週，其餘收起來。
   八個並排太長，而且最常點的「本週」被擠到最右邊，很違反直覺。
   目前選中的那一週一定會顯示，即使它在收起來的範圍裡。 */
function weekChips(weeks, cur, act, show = 4) {
  const ordered = weeks.slice().reverse();            // 近 → 遠
  const open = !!UI.wkOpen;
  const head = ordered.slice(0, show);
  const rest = ordered.slice(show);
  const curHidden = rest.includes(cur);
  const vis = open ? ordered : (curHidden ? head.concat([cur]) : head);
  const label = w => [w, wkLabel(w), w === CUR_WEEK ? '本週' : ''];
  const more = rest.length
    ? `<button class="chip ghost" data-act="wkMore">${open ? '收起' : `更早 ${rest.length} 週`}</button>`
    : '';
  return `<div class="chips" role="tablist">${vis.map(w => {
    const [v, l, sm] = label(w);
    return `<button class="chip${v === cur ? ' on' : ''}" data-act="${act}" data-v="${esc(v)}" role="tab" aria-selected="${v === cur}">${esc(l)}${sm ? `<small>${esc(sm)}</small>` : ''}</button>`;
  }).join('')}${more}</div>`;
}
ACT.wkMore = () => { UI.wkOpen = !UI.wkOpen; render(); };

function chips(list, cur, act) { return `<div class="chips" role="tablist">${list.map(([v, l, s]) => `<button class="chip${v === cur ? ' on' : ''}" data-act="${act}" data-v="${esc(v)}" role="tab" aria-selected="${v === cur}">${esc(l)}${s ? `<small>${esc(s)}</small>` : ''}</button>`).join('')}</div>`; }
function vbars(vals, labels, curIdx, unit, title) {
  const max = Math.max(1, ...vals);
  return `<div class="vbars">${vals.map((v, i) => `<div class="vb${i === curIdx ? ' cur' : ''}" data-tip="${esc(title(i))}：${nf(v)} ${unit}"><span>${nf(v)}</span><i style="height:${(v / max * 100).toFixed(1)}%"></i></div>`).join('')}</div><div class="vlab">${labels.map(l => `<span>${esc(l)}</span>`).join('')}</div>`;
}
function stackTemps(rows) {
  const max = Math.max(1, ...rows.map(r => r.hot + r.warm + r.cold));
  return `<div class="stk">${rows.map(r => { const t = r.hot + r.warm + r.cold; return `<div class="stkr" data-tip="${esc(r.label)}\n熱 ${r.hot}・溫 ${r.warm}・冷 ${r.cold}"><span class="mute">${esc(r.label)}</span><div class="bar" style="width:${(t / max * 100).toFixed(1)}%">${['hot', 'warm', 'cold'].map(k => r[k] ? `<i class="${k}" style="flex:${r[k]}"></i>` : '').join('')}</div><span class="num">${t}</span></div>`; }).join('')}</div><div class="legend"><span><i style="background:var(--hot)"></i>熱</span><span><i style="background:var(--warm)"></i>溫</span><span><i style="background:var(--cold)"></i>冷</span></div>`;
}

/* ---- 對話框、提示 ---- */
function toast(msg) { $$('.toast:not(.busy)').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function modal(title, body, { wide = false, onClose } = {}) {
  closeModal();
  const ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'ov';
  ov.innerHTML = `<div class="mdl${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title.replace(/<[^>]+>/g, ''))}"><h2>${title}</h2>${body}</div>`;
  ov.addEventListener('mousedown', e => { if (e.target === ov) { closeModal(); onClose && onClose(); } });
  document.body.appendChild(ov);
  const f = ov.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea'); f && f.focus();
  return ov;
}
function closeModal() { $('#ov')?.remove(); }
function askConfirm(msg, okText = '確定', danger = true) {
  return new Promise(res => {
    const ov = modal('請確認', `<p>${msg}</p><div class="foot"><button class="btn" id="cfNo">取消</button><button class="btn ${danger ? 'pri' : 'dark'}" id="cfOk">${okText}</button></div>`, { onClose: () => res(false) });
    ov.querySelector('#cfNo').onclick = () => { closeModal(); res(false); };
    ov.querySelector('#cfOk').onclick = () => { closeModal(); res(true); };
    ov.querySelector('#cfOk').focus();
  });
}

/* ---- 導覽 ---- */
const NAV = [
  ['home', '首頁', () => true],
  ['cases', '我的案件', u => can(u, 'cases')],
  ['intern', '實習護照', u => isStu(u) || can(u, 'review')],
  ['review', '案件回饋', u => can(u, 'review')],
  ['reports', '數據報表', u => can(u, 'reportsAll') || can(u, 'reportsGroup')],
  ['bulletin', '週快報・DM', () => true],
  ['shifts', '排班登記', u => can(u, 'shifts')],
  ['board', '排班總表', () => true],
  ['courses', '課程教材', () => true],
  ['lic', '營業員課程', () => true],
  ['admin', '後台管理', u => can(u, 'adminView')],
  ['me', '我的資料', () => true]
];
function route() { const r = (location.hash || '').slice(1); if (FOLDER_RE.test(r) && (!r.endsWith('-src') || ZONES.find(z => z.k === r.split('-')[1]).src)) return r; return NAV.find(n => n[0] === r && n[2](ME)) ? r : 'home'; }
/* 示範帳號已經全面停用。
   它們的編號跟真人重疊，出現在登入頁只會讓學員以為自己該用那些帳號；
   連不上雲端時更會把人帶進假資料裡。正式上線後不該再有這條路。 */
function demoAccounts() { return []; }
function shell(inner, r) {
  const pend = can(ME, 'review') ? DB.listings.filter(l => l.week === CUR_WEEK && pendingReview(l)).length : 0;
  const menu = UI.menu ? `<div class="menu" role="menu">
    <div class="lbl">${esc(ME.name)}・${esc(ME.id)}・${roleName(ME)}</div>
    <a href="#me" data-act="closeMenu">${ico('me')}我的資料</a>
    ${demoAccounts().length ? `<hr><div class="lbl">切換示範身分（原型用）</div>
    ${demoAccounts().map(([id, l]) => `<button data-act="loginAs" data-id="${esc(id)}">${seal(sealCh(IX.u.get(id)), 'sm')}${esc(l)}・${esc(uName(id))}${id === ME.id ? ' <span class="mute">（目前）</span>' : ''}</button>`).join('')}` : ''}
    <hr><button data-act="logout">${ico('logout')}登出</button></div>` : '';
  return `<header class="top"><a class="brand" href="#home"><span class="logo" aria-hidden="true"></span><div><b>未來仲介研究所-房仲實戰學院</b><br><span>學員系統</span></div></a>
    <button class="me-btn" data-act="toggleMenu" aria-haspopup="menu" aria-expanded="${UI.menu}">${seal(sealCh(ME), 'sm')}<span class="nm">${esc(ME.name)}・${roleName(ME)}</span></button>${menu}</header>
    <div class="shell"><nav class="nav" aria-label="主選單">${NAV.filter(n => n[2](ME)).map(([k, l]) => `<a href="#${k}" class="${k === r ? 'on' : ''}"${k === r ? ' aria-current="page"' : ''}>${ico(k)}${l}${k === 'review' && pend ? `<span class="cnt">${pend}</span>` : ''}</a>`).join('')}
    <div class="proto">${VER.latest ? `<button class="ver hot" data-act="verNag" title="點我看怎麼更新">⚠ 有新版 ${esc(VER.latest)}・請重新整理</button>` : ''}${`<span class="ver" title="這台裝置跑的版本。跟別人不一樣就是沒更新到，請按 Cmd/Ctrl + Shift + R 重新整理。">版本 ${esc(BUILD_AT)}</span>`}${MODE === 'live'
      ? `☁️ 雲端模式・${esc(ME.id)} ${syncTagHTML()}<br><small>全部資料已全院共用：人員、梯次、案件、客戶、排班、貼文、課程教材與檔案、人事檢核、營業員課程。</small>${SYNC.state === 'error' && SYNC.msg ? `<div class="syncerr"><b>同步失敗的原因</b><br>${esc(SYNC.msg)}</div>` : ''}`
      : (ME._uuid
        ? `<span class="t-hot">⚠ 沒有連上雲端</span><br><small>現在顯示的是這台電腦上的舊資料，在這裡做的修改<b>不會同步給其他人</b>。請重新整理或重新登入。</small>`
        : '原型示範版：資料為範例，只存在這台瀏覽器。')}</div></nav>
    <main id="main">${inner}</main></div>`;
}
let lastRoute = '';
/* 正在打字的時候不要重畫。
   畫面是整塊 innerHTML 換掉的，而同步每 60 秒、以及每次切回分頁都會
   拉一次資料再重畫 —— 日誌打到一半剛好遇上，整篇就不見了，看起來像
   「送出後變空白、沒有完成」。延到游標離開再補畫。 */
function typingNow() {
  const a = document.activeElement;
  if (!a || !a.closest || !a.closest('#app')) return false;
  if (a.isContentEditable || a.tagName === 'TEXTAREA') return true;
  return a.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'file', 'range'].includes(a.type);
}
let renderPending = false;
/* 重畫會整塊換掉 innerHTML，頁面上填到一半的表單就沒了。
   最常見的觸發不是同步，而是表單自己：選「縣市」會重畫以便更新「區域」
   的選項，結果把剛打好的案名、總價一起清掉。
   所以重畫前先把頁面上每個表單欄位的值記下來，畫完再放回去。
   只認 #app 裡面 [data-form] 底下的欄位 —— 彈出視窗是獨立建立與銷毀的，
   不歸這裡管。 */
let skipRestore = null;      // 剛送出的那張表單要清空，不要又被填回去
const FIELDS = '#app input, #app select, #app textarea';
/* 每個欄位要有一把跨重畫仍然相同的鑰匙。表單裡用「表單名＋欄位名」；
   零散的欄位（搜尋框、後台直接編輯的姓名欄）沒有 name，就用 id，
   再不然用它身上的 data-* —— 那些本來就是拿來識別自己的。 */
function fieldKey(el) {
  const f = el.closest('[data-form]');
  if (f && el.name) return 'f:' + f.dataset.form + '|' + el.name;
  if (el.id) return 'i:' + el.id;
  const d = el.dataset || {};
  if (d.chg || d.inp) return 'd:' + (d.chg || d.inp) + '|' + (d.id || d.u || d.c || d.k || d.d || '');
  return null;
}
/* ⚠️ 隱藏欄位一律不碰。
   它們帶的是「這張表單在做什麼」—— 是提醒還是案源、在編輯哪一則、
   屬於哪個專區 —— 不是使用者填的內容。還原它們會造成：開了「放案源」，
   卻因為上一次開的是「發布提醒」而被還原成提醒，送出去就變成提醒；
   更糟的是 id 被還原，等於去改到別人那一則。 */
const SKIP_TYPES = ['file', 'button', 'submit', 'hidden', 'reset', 'image'];
function formSnap() {
  const m = new Map();
  m.inForm = new Set();
  $$(FIELDS).forEach(el => {
    if (SKIP_TYPES.includes(el.type)) return;
    const k = fieldKey(el); if (!k) return;
    if (k.startsWith('f:')) m.inForm.add(k);
    if (el.type === 'checkbox' || el.type === 'radio') m.set(k + '|' + el.value, el.checked);
    else m.set(k, el.value);
  });
  const a = document.activeElement;
  if (a && a.closest && a.closest('#app')) {
    const k = fieldKey(a);
    if (k) { m.focus = k; try { m.pos = a.selectionStart; } catch (e) { /* select 沒有游標位置 */ } }
  }
  return m;
}
/* 還原之後要重新觸發的「連動選單」。
   它們的共通點是：只負責依另一個欄位重建自己的選項，不會寫進任何資料。
   不重新觸發的話，會出現「縣市已經換成台北市，區域還停在板橋區」——
   因為區域的選項是用重畫當下的縣市產生的，還原只改了縣市那一格。
   ⚠️ 只能放這種純畫面的；會存檔的（例如改姓名）放進來就會變成
   每次重畫都偷偷存一次。 */
const RESTORE_HOOKS = ['city', 'msCo', 'crRep'];
function runRestoreHooks() {
  $$('#app [data-chg]').forEach(el => {
    if (RESTORE_HOOKS.includes(el.dataset.chg) && CHG[el.dataset.chg]) {
      try { CHG[el.dataset.chg](el); } catch (e) { /* 連動失敗不該擋住畫面 */ }
    }
  });
}
function formRestore(m) {
  if (!m.size) { skipRestore = null; return; }
  let focusEl = null;
  $$(FIELDS).forEach(el => {
    if (SKIP_TYPES.includes(el.type)) return;
    const k = fieldKey(el); if (!k) return;
    if (k === m.focus) focusEl = el;
    const f = el.closest('[data-form]');
    if (skipRestore && f && f.dataset.form === skipRestore) return;
    /* 表單欄位一律還原（那是使用者正在填的草稿）。
       零散欄位的值是從資料來的，只還原「剛剛游標就在上面」的那一個 ——
       其他的讓它顯示最新資料，不要用舊值蓋掉別人改過的東西。 */
    if (!k.startsWith('f:') && k !== m.focus) return;
    if (el.type === 'checkbox' || el.type === 'radio') {
      const v = m.get(k + '|' + el.value); if (v !== undefined) el.checked = v;
    } else {
      const v = m.get(k); if (v === undefined) return;
      // 下拉的選項可能已經換掉（例如換縣市之後的區域），沒有這個值就別硬塞
      if (el.tagName === 'SELECT') { if ([...el.options].some(o => o.value === v)) el.value = v; }
      else el.value = v;
    }
  });
  /* 先讓連動選單依還原後的值重建選項，再還原一次 —— 第一輪時
     「區域」的選項還是舊縣市的，塞不進去。 */
  runRestoreHooks();
  $$(FIELDS).forEach(el => {
    if (el.tagName !== 'SELECT') return;
    const k = fieldKey(el); if (!k || !k.startsWith('f:')) return;
    const f = el.closest('[data-form]');
    if (skipRestore && f && f.dataset.form === skipRestore) return;
    const v = m.get(k);
    if (v !== undefined && [...el.options].some(o => o.value === v)) el.value = v;
  });
  skipRestore = null;
  if (focusEl) { try { focusEl.focus({ preventScroll: true }); if (m.pos != null && focusEl.setSelectionRange) focusEl.setSelectionRange(m.pos, m.pos); } catch (e) { /* */ } }
}
function render() {
  if (typingNow()) { renderPending = true; return; }
  renderPending = false;
  const app = $('#app');
  if (!ME) { app.innerHTML = V.login(); return; }
  const r = route();
  if (r !== lastRoute) { UI.compose = null; UI.drawer = null; UI.fq = ''; }
  const y = r === lastRoute ? window.scrollY : 0;
  const isF = r.startsWith('f-');
  const snap = formSnap();
  app.innerHTML = shell(isF ? V.folder(r) : V[r](), isF ? 'home' : r);
  // 抽屜是畫完才補上的，所以要等它進來再還原，否則抽屜裡的表單救不到
  if (UI.drawer && V.drawer) app.insertAdjacentHTML('beforeend', V.drawer());
  formRestore(snap);
  AFTER[r] && AFTER[r]();
  lastRoute = r;
  window.scrollTo(0, y);
}
function rerender() { const a = document.activeElement?.id; render(); if (a) { const el = document.getElementById(a); el && el.focus(); } }
function loginAs(id) {
  const u = IX.u.get(id); if (!u) return;
  ME = u; UI.menu = false; UI.askedLeader = false;
  try { localStorage.setItem(KEY + '-me', id); } catch (e) { /* */ }
  if (location.hash.slice(1) && route() !== location.hash.slice(1)) location.hash = 'home';
  render();
  if (isStu(ME) && !ME.leaderId && !ME.isLeader) setTimeout(chooseLeader, 50);
}

/* ---- 登入 ---- */
V.login = () => `<div class="login">
  <section class="lhero"><span class="logo" aria-hidden="true"></span>
  <div><h1>未來仲介研究所-房仲實戰學院</h1><p>發案、帶看、客戶溫度，每週的進度都在這裡。用你的學員編號登入。</p></div></section>
  <section class="lform"><h2>登入</h2>
   <form data-form="login" class="grid" style="display:grid;gap:12px">
    <label class="f">學員編號<input id="lgId" name="id" autocomplete="username" placeholder="例如 5-002" required></label>
    <label class="f">密碼<input id="lgPw" name="pw" type="password" autocomplete="current-password" required></label>
    <div id="lgErr" class="lgerr" role="alert" aria-live="assertive">${SB.failed ? '⚠ 連不上雲端服務（可能是網路或公司防火牆擋住）。請檢查網路後重新整理，這個狀態下無法登入。' : ''}</div>
    <button class="btn pri" type="submit">登入</button>
   </form>
   ${demoAccounts().length ? `<div><p class="mute" style="font-size:14px;margin-bottom:8px">原型示範帳號（密碼都是 1234），點一下直接進入：</p>
   <div class="demo">${demoAccounts().map(([id, l]) => `<button class="btn sm" data-act="loginAs" data-id="${esc(id)}">${seal(sealCh(IX.u.get(id)), 'sm')}${esc(l)}<small>${esc(id)}</small></button>`).join('')}</div></div>` : ''}
  </section></div>`;
FORMS.login = async f => {
  const id = f.id.value.trim().toUpperCase(), pw = f.pw.value;
  const err = $('#lgErr'), btn = f.querySelector('button[type=submit]');

  // 先問雲端。帳號是真的就走線上模式，資料全院共用。
  if (SB.ready()) {
    err.textContent = ''; btn.disabled = true; btn.textContent = '登入中…';
    const r = await AUTH.signIn(id, pw);
    btn.disabled = false; btn.textContent = '登入';
    if (r.ok) { loginLive(r.profile); return; }
    /* ⚠️ 這裡原本會退而求其次，拿本機示範資料裡同編號的人登入。
       示範資料的編號（2-006…）跟真人完全重疊，結果就是學員打對編號、
       密碼打錯，畫面上卻登入成功、變成另一個人的資料。寧可讓他看到
       「密碼不正確」。 */
    err.textContent = r.msg;
    return;
  }

  /* 連不上雲端就不要假裝驗證過 —— 以前這裡會退回本機示範資料，
     學員看到的是「編號或密碼不正確」，真正的原因卻是元件沒載到。 */
  err.textContent = '連不上雲端服務，沒辦法驗證帳號。請檢查網路後重新整理頁面再試。';
};

/* 線上模式登入成功：把 profiles 那一列接成畫面在用的 user 物件。
   資料本身還在逐模組搬，所以先沿用本機那份；身分已經是真的了。 */
async function loginLive(p) {
  const u = profileToUser(p);
  const local = IX.u.get(u.id);
  if (local) { Object.assign(local, u); ME = local; }
  else { DB.users.push(u); reindex(); ME = u; }
  UI.menu = false; UI.askedLeader = false;
  try { localStorage.setItem(KEY + '-me', u.id); } catch (e) { /* */ }
  if (location.hash.slice(1) && route() !== location.hash.slice(1)) location.hash = 'home';
  render();

  /* ⚠️ 下面的 pull 會用雲端那份蓋掉本機 —— 所以「本機有、雲端還沒有」的
     東西一定要先送上去，不然重新整理一次就永遠消失。
     上次同步成功的樣子存在 localStorage，重新整理後才判斷得出哪些沒推成功。 */
  /* ⚠️ 一定要排在推送之前：示範資料會被當成真資料送上雲端，
     變成「院長沒寫過卻存在」的案源與提醒。 */
  const dropped = dropDemo();
  if (dropped) { save(); toast(`已清掉這台電腦上的 ${dropped} 筆示範資料`); }

  SYNC.loadSnap();
  SYNC.loadGone();   // 上次按過刪除、還沒送出去的那幾筆
  /* 無條件先留一份。第一次用新版的裝置還沒有上次同步的記錄，判斷不出
     哪些沒推成功 —— 那種情況下這份備份是唯一的退路。 */
  SYNC.backup(SYNC._snap ? '登入前' : '登入前（這台還沒有同步記錄）');
  if (SYNC.hasUnsynced()) {
    SYNC.on = true;                       // push 需要這個旗標
    await SYNC.push();
    if (SYNC.state === 'error') {
      SYNC.on = false;
      modal('有資料還沒送上雲端', `<div class="syncerr">${esc(SYNC.msg)}</div>
        <p style="font-size:14px;margin-top:10px">這台電腦上有還沒同步成功的資料。為了不蓋掉它們，<b>這次先不從雲端重新載入</b>。</p>
        <p style="font-size:14px">把上面這段訊息給工程師處理好再重整；在那之前不要清除瀏覽器資料。</p>
        <div class="foot"><button class="btn pri" data-act="closeModal">知道了</button></div>`);
      render();
      return;
    }
  }

  // 把雲端那份灌進來蓋掉本機快取，這樣全院看到的才是同一份
  if (await SYNC.pull()) {
    const mine = IX.u.get(u.id);
    if (mine) ME = mine;
    SYNC.watch();
    render();
  }
}
ACT.loginAs = el => {
  if (SB.ready()) return toast('請用自己的編號與密碼登入');
  closeModal(); loginAs(el.dataset.id);
};
ACT.logout = async () => {
  ME = null; UI.menu = false;
  try { localStorage.removeItem(KEY + '-me'); } catch (e) { /* */ }
  await AUTH.signOut();
  location.hash = ''; render();
};
ACT.toggleMenu = () => { UI.menu = !UI.menu; render(); };
ACT.closeMenu = () => { UI.menu = false; };

/* ---- 選組長 ---- */
function leaderPicker(sel) {
  const ls = leadersOf(ME.cohort);
  const plan = (DB.groupPlan && DB.groupPlan[ME.cohort]) || [];
  if (!ls.length) return `<div class="empty">這一梯還沒有設定組長，請洽秘書。${plan.length ? `（已設定的小組：${plan.map(esc).join('、')}）` : ''}</div>`;
  return `<div style="display:grid;gap:8px">${ls.map(l => { const n = studentsOf({ leader: l.id }).length; return `<label class="card ck" style="padding:12px 14px;display:flex"><input type="radio" name="leader" value="${esc(l.id)}"${l.id === sel ? ' checked' : ''} required>${seal('組', 'sm')}<span><b>${esc(l.groupName)}</b>・組長 ${esc(l.name)}<br><span class="mute" style="font-size:13px">目前 ${n} 人</span></span></label>`; }).join('')}${plan.map(g => `<div class="card ck" style="padding:12px 14px;display:flex;opacity:.55">${seal('組', 'sm')}<span><b>${esc(g)}</b>・尚未指定組長，暫時不能選</span></div>`).join('')}</div>`;
}
function chooseLeader() {
  if (UI.askedLeader) return; UI.askedLeader = true;
  modal('選擇你的組長', `<p class="mute" style="margin-bottom:12px">${esc(coName(ME.cohort))}的組別如下，選好後你的案件數據會算進該組。之後可以在「我的資料」更改。</p><form data-form="leader">${leaderPicker(ME.leaderId)}<div class="foot"><button type="button" class="btn" data-act="closeModal">稍後再選</button><button class="btn pri">確認加入</button></div></form>`);
}
ACT.closeModal = () => closeModal();
FORMS.leader = f => {
  const v = f.querySelector('[name=leader]:checked')?.value; if (!v) return;
  ME.leaderId = v; save(); closeModal(); toast(`已加入 ${IX.u.get(v).groupName}`); render();
};

/* ---- 首頁 ---- */
const todayLabel = () => `${TODAY.getFullYear()}/${TODAY.getMonth() + 1}/${TODAY.getDate()}（${WD[TODAY.getDay()]}）`;
function nextCourse(co) { return DB.courses.filter(c => c.cohort === co && c.date >= TODAY_S).sort((a, b) => a.date.localeCompare(b.date))[0]; }
V.home = () => {
  const u = ME, wk = CUR_WEEK, pw = wkAdd(wk, -1);
  const hr = new Date().getHours(), hi = hr < 11 ? '早安' : hr < 18 ? '午安' : '晚安';
  let sub = '', body = '';
  const todo = [];
  if (isStu(u)) {
    const mine = IX.byUser.get(u.id) || [], a = aggr(mine, wk), b = aggr(mine, pw);
    sub = `${roleName(u)}・${esc(coName(u.cohort))}・${u.leaderId ? esc(grpName(u)) : '尚未選組長'}・今天 ${todayLabel()}`;
    body += `<h3 class="h3">我的本週數據</h3>` + figs([['發案', a.cases, b.cases, '件'], ['發文', a.posts, b.posts, '則'], ['瀏覽', a.views, b.views, ''], ['買方', a.buyers, b.buyers, '組'], ['帶看', a.shows, b.shows, '組'], ['熱客戶', a.hot, b.hot, '位']]);
    if (u.isLeader) {
      const g = lsOf(studentsOf({ leader: u.id })), ga = aggr(g, wk), gb = aggr(g, pw);
      body += `<h3 class="h3">${esc(u.groupName)} 全組 <span class="mute">${studentsOf({ leader: u.id }).length} 人</span></h3>` + figs([['發案', ga.cases, gb.cases, '件'], ['發文', ga.posts, gb.posts, '則'], ['瀏覽', ga.views, gb.views, ''], ['買方', ga.buyers, gb.buyers, '組'], ['帶看', ga.shows, gb.shows, '組'], ['熱客戶', ga.hot, gb.hot, '位']]);
    }
    if (!u.leaderId && !u.isLeader) todo.push(['me', '還沒選組長，點這裡選擇', 1]);
    const noData = mine.filter(l => isActive(l, wk) && !l.stats[wk]).length;
    if (noData) todo.push(['cases', `${noData} 件案件還沒填本週數據`, 1]);
    if (!mine.some(l => l.week === wk)) todo.push(['cases', '本週還沒發新案', 1]);
    /* 本月與下個月各一行。只催下個月的話，月初的人會以為本月不用排；
       只催本月的話，下個月的班表永遠沒人提醒。 */
    const myCur = DB.shifts.filter(s => s.uid === u.id && s.date.startsWith(CUR_MONTH)).length;
    const myNext = DB.shifts.filter(s => s.uid === u.id && s.date.startsWith(NEXT_MONTH)).length;
    todo.push(['shifts', myCur ? `${mLabel(CUR_MONTH)}已登記 ${myCur} 段班` : `${mLabel(CUR_MONTH)}排班還沒登記`, !myCur]);
    todo.push(['shifts', myNext ? `${mLabel(NEXT_MONTH)}已登記 ${myNext} 段班`
      : nextMonthOpen() ? `${mLabel(NEXT_MONTH)}排班還沒登記，${md(shiftCutoffDate())} 截止` : `${mLabel(NEXT_MONTH)}排班已截止，要補請找秘書`,
      !myNext && nextMonthOpen()]);
    const ns = DB.shifts.filter(s => s.uid === u.id && s.date >= TODAY_S).sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start))[0];
    if (ns) todo.push(['shifts', `下次到班 ${mdw(ns.date)} ${ns.start}–${ns.end}`]);
    const nc = nextCourse(u.cohort); if (nc) todo.push(['courses', `下次上課 ${mdw(nc.date)} 第 ${nc.no} 堂・${nc.title}`]);
    if (DB.lic.length) {
      const my = DB.lic.filter(x => (x.signups || []).includes(u.id));
      todo.push(['lic', my.length ? `營業員課程已報名 ${licDaysShort(my[0])} ${my[0].title}` : '營業員課程還沒報名，點這裡選時段', !my.length]);
    }
  } else {
    const all = DB.listings, a = aggr(all, wk), b = aggr(all, pw);
    sub = `${roleName(u)}・今天 ${todayLabel()}`;
    body += `<h3 class="h3">全院本週 <span class="mute">${DB.cohorts.length} 梯・${studentsOf().length} 位學員</span></h3>` + figs([['發案', a.cases, b.cases, '件'], ['發文', a.posts, b.posts, '則'], ['瀏覽', a.views, b.views, ''], ['買方', a.buyers, b.buyers, '組'], ['帶看', a.shows, b.shows, '組'], ['熱客戶', a.hot, b.hot, '位']]);
    if (can(u, 'review')) {
      const p = DB.listings.filter(l => l.week === wk && pendingReview(l)).length, info = DB.listings.filter(l => l.review?.state === 'info' && isActive(l, wk)).length;
      todo.push(['review', `${p} 件本週新案待回饋`, p > 0]);
      if (info) todo.push(['review', `${info} 件待學員補資料`]);
    }
    const stu = studentsOf().filter(s => s.leaderId), reg = new Set(DB.shifts.filter(s => s.date.startsWith(NEXT_MONTH)).map(s => s.uid));
    if (can(u, 'board')) todo.push(['board', `${mLabel(NEXT_MONTH)}排班 ${reg.size}/${stu.length} 人已登記・${nextMonthOpen() ? `${md(shiftCutoffDate())} 截止` : '已截止'}`]);
    const nc = nextCourse(latestCohort()); if (nc) todo.push(['courses', `${coName(nc.cohort)}下次上課 ${mdw(nc.date)} 第 ${nc.no} 堂`]);
    const unassigned = studentsOf().filter(s => !s.leaderId).length;
    if (unassigned && can(u, 'admin')) todo.push(['admin', `${unassigned} 位學員尚未分組`]);
    if (DB.lic.length) {
      const signed = new Set(DB.lic.flatMap(x => x.signups || [])).size, all = studentsOf().length;
      todo.push(['lic', `營業員課程報名 ${signed}/${all} 人`, all > 0 && signed < all]);
    }
  }
  const todoH = todo.length ? `<div class="todo">${todo.map(([h, t, hot]) => `<a href="#${h}" class="${hot ? 'hot' : ''}">${esc(t)}</a>`).join('')}</div>` : '';
  return ph(`${hi}，${esc(u.name)}`, sub) + todoH + body + `<div class="zones">${ZONES.map(zoneHTML).join('')}</div>`;
};

/* ---- 專區 ---- */
const visiblePost = p => p.cohort === 'all' || isStaff(ME) || p.cohort === ME.cohort;
const sortPosts = a => a.slice().sort((x, y) => (y.pinned - x.pinned) || y.at.localeCompare(x.at));
const WEEK_MS = 7 * 864e5;
const onHome = p => p.pinned || (Date.now() - new Date(p.at).getTime()) < WEEK_MS;
const HOME_N = 3;
function zoneHTML(z) {
  const ps = DB.posts.filter(p => p.zone === z.k && visiblePost(p));
  const notes = sortPosts(ps.filter(p => p.kind === 'note')), srcs = sortPosts(ps.filter(p => p.kind === 'source'));
  const mine = can(ME, 'post', z.k);
  const zl = ROLES[z.k];
  const acts = mine ? `<div class="acts"><button class="btn sm" data-act="compose" data-z="${z.k}" data-k="note">＋ 發布提醒</button>${z.src ? `<button class="btn sm" data-act="compose" data-z="${z.k}" data-k="source">＋ ${z.src}</button>` : ''}</div>` : '';
  const comp = UI.compose && UI.compose.z === z.k ? composer(z) : '';
  const list = (arr, isSrc) => {
    /* 提醒有時效性，過了一週就收進收藏夾；案源不一樣 —— 它是推薦清單，
       一週沒有新案不代表舊的不能看，所以一律顯示最新的三則。 */
    const recent = isSrc ? arr : arr.filter(onHome);
    const show = recent.slice(0, HOME_N);
    const older = arr.length - recent.length, more = recent.length - show.length;
    const fold = `<a class="fold" href="#f-${z.k}${isSrc ? '-src' : ''}">${ico('folder')}<span>${isSrc ? z.src : zl.n + '提醒'}收藏夾</span><b>${arr.length}</b><span class="mute">${[older ? `${older} 則超過一週` : '', more > 0 ? `本週另有 ${more} 則` : ''].filter(Boolean).join('・')}</span><span aria-hidden="true">›</span></a>`;
    return {
      body: show.length ? show.map(isSrc ? srcHTML : postHTML).join('')
        : `<div class="empty" style="margin-top:10px;padding:16px">${isSrc ? '還沒有案源' : '最近一週沒有新提醒'}</div>`,
      fold: arr.length ? fold : ''
    };
  };
  const head = `<div class="zh">${seal(zl.s, z.k === 'dean' ? 'fill' : '')}<h2>${z.t}</h2><span class="mute">提醒顯示最近一週的 ${HOME_N} 則${z.src ? `，${z.src}顯示最新 ${HOME_N} 則` : ''}</span>${acts}</div>`;
  if (z.src) {
    const n = list(notes, false), sc = list(srcs, true);
    /* 收藏夾放在欄位的最後一個子元素，再用 margin-top:auto 壓到底 ——
       這樣左右兩欄的收藏夾會對齊在同一條水平線上。 */
    return `<section class="zone${z.k === 'dean' ? ' wide' : ''}" id="z-${z.k}">${head}${comp}<div class="${z.k === 'dean' ? 'zcols' : ''}"><div><h3>${zl.n}提醒</h3><div class="zbody">${n.body}</div>${n.fold}</div><div><h3>${z.src}</h3><div class="zbody"><div class="srcs">${sc.body}</div></div>${sc.fold}</div></div></section>`;
  }
  const n2 = list(notes, false);
  return `<section class="zone" id="z-${z.k}">${head}${comp}<div class="posts">${n2.body}</div>${n2.fold}</section>`;
}
/* ---- 專區收藏夾 ---- */
const FOLDER_RE = /^f-(dean|secretary|ta|guardian|legal)(-src)?$/;
function monthOf(iso) { const d = new Date(iso); return `${d.getFullYear() === TODAY.getFullYear() ? '' : d.getFullYear() + ' 年 '}${d.getMonth() + 1} 月`; }
V.folder = r => {
  const k = r.split('-')[1], isSrc = r.endsWith('-src'), z = ZONES.find(x => x.k === k), zl = ROLES[k];
  const kind = isSrc ? 'source' : 'note';
  const all = DB.posts.filter(p => p.zone === k && p.kind === kind && visiblePost(p)).sort((a, b) => b.at.localeCompare(a.at));
  const q = (UI.fq || '').trim();
  const list = q ? all.filter(p => p.title.includes(q) || (p.body || '').includes(q) || (p.src && `${p.src.city}${p.src.district}`.includes(q))) : all;
  const groups = new Map();
  for (const p of list) { const g = (Date.now() - new Date(p.at).getTime()) < WEEK_MS ? '最近一週' : monthOf(p.at); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  const older = all.filter(p => !onHome(p)).length, count = kk => DB.posts.filter(p => p.zone === k && p.kind === kk && visiblePost(p)).length;
  const label = isSrc ? z.src : `${zl.n}提醒`;
  const canP = can(ME, 'post', k);
  const comp = UI.compose && UI.compose.z === k ? composer(z) : '';
  return `<a href="#home" class="back">← 回首頁</a>`
    + ph(`${seal(zl.s, k === 'dean' ? 'fill' : '')} ${label}收藏夾`, `${z.t}共 ${all.length} 則，其中 ${older} 則超過一週、已從首頁收進這裡。首頁每區只顯示最近一週的 ${HOME_N} 則${isSrc ? '' : '，置頂的會一直留在首頁'}。`, canP ? `<button class="btn sm pri" data-act="compose" data-z="${k}" data-k="${kind}">＋ ${isSrc ? z.src : '發布提醒'}</button>` : '')
    + (z.src ? `<div class="tabs"><a href="#f-${k}" class="${isSrc ? '' : 'on'}">${zl.n}提醒（${count('note')}）</a><a href="#f-${k}-src" class="${isSrc ? 'on' : ''}">${z.src}（${count('source')}）</a></div>` : '')
    + comp
    + `<div class="row" style="margin-bottom:6px"><input id="fq" type="search" placeholder="搜尋標題或內容" value="${esc(q)}" data-inp="fq" aria-label="搜尋收藏夾"></div>`
    + ([...groups.entries()].map(([g, ps]) => `<h3 class="h3">${g} <span class="mute">${ps.length} 則</span></h3>${isSrc ? `<div class="srcs">${ps.map(srcHTML).join('')}</div>` : `<div class="card foldl">${ps.map(postHTML).join('')}</div>`}`).join('') || `<div class="empty" style="margin-top:12px">${q ? '找不到符合的內容' : '收藏夾還是空的'}</div>`);
};
let fqT = 0;
INP.fq = el => { UI.fq = el.value; clearTimeout(fqT); fqT = setTimeout(rerender, 250); };
function postMeta(p) {
  /* ed 是「編得動這一則」：作者本人，或院長／秘書。
     編輯、置頂、刪除三顆鈕一起由它決定 —— 之前刪除另外加了 can('admin')，
     結果助教改得了自己的貼文卻刪不掉，只能發完就留著。資料庫那關本來就
     放行（posts_own policy 是 for all），擋住的一直只有這顆按鈕。 */
  const ed = can(ME, 'editPost', p);
  /* 作者對不出來時不要顯示「？（已移除）」—— 這些貼文本來就只有該專區的
     人發得了，退而用專區的身分表示，至少是正確的資訊。
     （作者會遺失是因為舊版推送時對照表還沒建立，已在 fd44133 修掉。） */
  const au = IX.u.get(p.by);
  const auCh = au ? sealCh(au) : (ROLES[p.zone] || {}).s || '？';
  const auName = au ? au.name : ((ROLES[p.zone] || {}).n || '已移除');
  return `<div class="pmeta">${seal(auCh, 'sm')}<span>${esc(auName)}</span><span>${fmtAt(p.at)}${p.edited ? '・已編輯' : ''}</span>${p.cohort !== 'all' ? `<span class="tag">${esc(coName(p.cohort))}</span>` : ''}${ed ? `<button class="lk" data-act="editPost" data-id="${p.id}">編輯</button><button class="lk" data-act="pinPost" data-id="${p.id}">${p.pinned ? '取消置頂' : '置頂'}</button><button class="lk" data-act="delPost" data-id="${p.id}">刪除</button>` : ''}</div>`;
}
function postHTML(p) { return `<article class="post"><h4>${p.pinned ? '<span class="tag red">置頂</span>' : ''}${esc(p.title)}</h4>${p.body ? `<div class="body">${esc(p.body)}</div>` : ''}${postMeta(p)}</article>`; }
function srcHTML(p) {
  const s = p.src || {};
  const link = safeUrl(s.link);
  const rep = UI.open['rep' + p.id];
  return `<article class="src"><div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap"><h4>${p.pinned ? '<span class="tag red">置頂</span> ' : ''}${esc(p.title)}</h4></div>
   <div class="price">${nf(s.price)}<small>萬</small></div>
   <div class="meta">${[`${s.city || ''}${s.district || ''}`, s.type, s.layout, s.size ? s.size + ' 坪' : ''].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('・')}</div>
   ${(() => {
    if (!p.body) return '';
    /* 案源的文案常常是整篇貼上來的，攤開會把整張首頁撐爆。
       超過一定長度就收起來，點一下展開；短的照常全顯示。 */
    /* 收合時只顯示第一段，省略號直接接在文字後面。
       原本是用 CSS 的行數裁切，但文案裡有空行，裁到空行時省略號就
       單獨佔掉一行 —— 既浪費高度又難看。改成直接截字，不會有這問題。 */
    const open = UI.open['srcb' + p.id];
    const first = p.body.split(/\n\s*\n/)[0].trim();
    const head = first.length > 110 ? first.slice(0, 110).trimEnd() : first;
    const long = head.length < p.body.trim().length;
    return `<div class="note">${open || !long ? esc(p.body) : esc(head) + '…'}</div>`;
  })()}
   ${(() => {
    /* 展開全文、看物件資料、想接與回饋原本各佔一行，三行只放三個連結，
       案源卡片被拉得很長。併成同一列。 */
    const open = UI.open['srcb' + p.id];
    const first = (p.body || '').split(/\n\s*\n/)[0].trim();
    const head = first.length > 110 ? first.slice(0, 110).trimEnd() : first;
    const long = !!p.body && head.length < p.body.trim().length;
    return `<div class="srcbar">
      ${long ? `<button class="lk" data-act="srcMore" data-id="${p.id}">${open ? '收起' : '展開全文'}</button>` : ''}
      ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">看物件資料</a>` : ''}
      <button class="lk" data-act="toggleRep" data-id="${p.id}">回饋 ${p.replies.length}</button>
      ${p.interest.length ? `<span class="mute"><b>${p.interest.length}</b> 位想接${isStaff(ME) ? '：' + p.interest.map(i => esc(uName(i))).join('、') : ''}</span>` : ''}
    </div>`;
  })()}
   ${rep ? `<div class="replies">${p.replies.map(r => `<div class="reply">${seal(sealCh(IX.u.get(r.by)), 'sm')}<div><b>${esc(uName(r.by))}</b> <span class="mute" style="font-size:13px">${fmtAt(r.at)}</span><br>${esc(r.text)}</div></div>`).join('')}<form data-form="reply" class="row" style="flex-wrap:nowrap"><input type="hidden" name="pid" value="${p.id}"><input id="rp-${p.id}" name="text" placeholder="回饋這個案源…" required style="flex:1 1 auto"><button class="btn sm">送出</button></form></div>` : ''}
   ${postMeta(p)}</article>`;
}
function composer(z) {
  const c = UI.compose, p = c.id ? IX.p.get(c.id) : null, s = p?.src || {};
  const isSrc = c.k === 'source';
  const coSel = `<label class="f">對象<select name="cohort" id="cpCo">${opt('all', '全體', p?.cohort || 'all')}${DB.cohorts.map(x => opt(x.id, x.name, p?.cohort)).join('')}</select></label>`;
  const fields = isSrc ? `<div class="grid3"><label class="f full">案名<input name="title" id="cpT" required value="${esc(p?.title || '')}" placeholder="例如：板橋新埔捷運三房平車"></label>
   ${citySelects(s.city, s.district, 'cp')}<label class="f">類型<select name="type">${TYPES.map(t => opt(t, t, s.type || '電梯大樓')).join('')}</select></label>
   <label class="f">總價（萬）<input name="price" type="number" min="0" step="any" required value="${esc(s.price ?? '')}"></label><label class="f">格局<input name="layout" value="${esc(s.layout || '')}" placeholder="3房2廳2衛"></label><label class="f">坪數<input name="size" type="number" min="0" step="any" value="${esc(s.size ?? '')}"></label>
   <label class="f full">物件連結<span>選填，需以 https:// 開頭</span><input name="link" type="url" value="${esc(s.link || '')}" placeholder="https://"></label>
   <label class="f full">說明<textarea name="body" placeholder="為什麼推薦這個案子、適合哪種買方">${esc(p?.body || '')}</textarea></label>${coSel}</div>`
    : `<div class="grid2"><label class="f full">標題<input name="title" id="cpT" required value="${esc(p?.title || '')}"></label><label class="f full">內容<textarea name="body">${esc(p?.body || '')}</textarea></label>${coSel}<label class="ck" style="align-self:end"><input type="checkbox" name="pinned"${p?.pinned ? ' checked' : ''}>置頂</label></div>`;
  return `<form class="compose" data-form="post"><b>${p ? '編輯' : '新增'}${isSrc ? (z.src) : '提醒'}</b><input type="hidden" name="z" value="${z.k}"><input type="hidden" name="k" value="${c.k}"><input type="hidden" name="id" value="${esc(c.id || '')}">${fields}
   <p class="mute" style="font-size:13px">新貼文會加在最上面，舊貼文保留不覆蓋。</p><div class="acts"><button class="btn pri">${p ? '儲存' : '發布'}</button><button type="button" class="btn" data-act="cancelCompose">取消</button></div></form>`;
}
/* 同步失敗時左下角那顆標籤。點了把完整訊息攤開，並且附複製鈕 —— 使用者
   沒辦法把 title 裡的字轉給工程師。 */
ACT.syncErr = () => { SYNC._warned = false; SYNC.warnOffline(); };
ACT.copySyncErr = () => copyText(SYNC.msg || '(沒有錯誤訊息)');
function citySelects(city, district, pre) {
  city = city || '新北市';
  return `<label class="f">縣市<select name="city" id="${pre}City" data-chg="city" data-pre="${pre}">${Object.keys(CITIES).map(c => opt(c, c, city)).join('')}</select></label><label class="f">區域<select name="district" id="${pre}Dist">${CITIES[city].map(d => opt(d, d, district)).join('')}</select></label>`;
}
CHG.city = el => { const d = document.getElementById(el.dataset.pre + 'Dist'); d.innerHTML = CITIES[el.value].map(x => opt(x, x)).join(''); };
ACT.srcMore = el => { const k = 'srcb' + el.dataset.id; UI.open[k] = !UI.open[k]; render(); };
ACT.compose = el => { UI.compose = { z: el.dataset.z, k: el.dataset.k }; render(); $('#cpT')?.focus(); };
ACT.cancelCompose = () => { UI.compose = null; render(); };
ACT.editPost = el => { const p = IX.p.get(el.dataset.id); UI.compose = { z: p.zone, k: p.kind, id: p.id }; render(); $('#cpT')?.focus(); };
ACT.pinPost = el => { const p = IX.p.get(el.dataset.id); p.pinned = !p.pinned; save(); render(); };
ACT.delPost = async el => { if (await askConfirm('刪除後這則貼文就不會出現在專區，確定刪除？', '刪除')) { SYNC.drop('posts', el.dataset.id); DB.posts = DB.posts.filter(p => p.id !== el.dataset.id); save(); render(); toast('已刪除'); } };
ACT.toggleRep = el => { UI.open['rep' + el.dataset.id] = !UI.open['rep' + el.dataset.id]; render(); $('#rp-' + el.dataset.id)?.focus(); };
ACT.interest = el => { const p = IX.p.get(el.dataset.id); const i = p.interest.indexOf(ME.id); if (i >= 0) p.interest.splice(i, 1); else p.interest.push(ME.id); save(); render(); toast(i >= 0 ? '已取消' : '已通知院長與助教你想接這個案'); };
FORMS.post = f => {
  const fd = new FormData(f), z = fd.get('z'), k = fd.get('k'), id = fd.get('id');
  if (!can(ME, 'post', z)) return;
  const data = { title: fd.get('title').trim(), body: (fd.get('body') || '').trim(), cohort: fd.get('cohort') || 'all' };
  if (k === 'note') data.pinned = !!fd.get('pinned');
  if (k === 'source') data.src = { city: fd.get('city'), district: fd.get('district'), type: fd.get('type'), price: Number(fd.get('price')) || 0, layout: fd.get('layout').trim(), size: Number(fd.get('size')) || 0, link: safeUrl(fd.get('link').trim()) };
  if (id) {
    const old = IX.p.get(id);
    // 作者遺失的舊貼文（顯示成「已移除」），由管理者編輯時順手補回來
    if (!old.by || !IX.u.get(old.by)) data.by = ME.id;
    Object.assign(old, data, { edited: new Date().toISOString() }); toast('已更新');
  }
  else { DB.posts.push({ id: uid('P'), zone: z, kind: k, by: ME.id, at: new Date().toISOString(), pinned: false, replies: [], interest: [], ...data }); toast('已發布'); }
  UI.compose = null; save(); render();
};
FORMS.reply = f => { const p = IX.p.get(f.pid.value); const t = f.text.value.trim(); if (!t) return; p.replies.push({ id: uid('r'), by: ME.id, at: new Date().toISOString(), text: t }); save(); render(); $('#rp-' + p.id)?.focus(); };

/* ---- 我的資料 ---- */
V.me = () => {
  const u = ME;
  /* 姓名在這裡就能改。原本只有後台 → 人員與角色改得動，但會來找「我的名字」
     的人第一個點的一定是這一頁，找不到就以為名字是固定的。
     資料庫規則本來就允許每個人改自己那一列，不用額外開權限。 */
  const info = [
    ['編號', esc(u.id)],
    ['姓名', `<input class="nm" value="${esc(u.name)}" data-chg="uName" data-id="${esc(u.id)}" aria-label="姓名" style="width:9em"> <small class="mute">點了可改</small>`],
    ['身分', esc(roleName(u))]
  ];
  if (isStu(u)) info.push(['梯次', esc(coName(u.cohort))], ['小組', esc(u.leaderId ? grpName(u) : '尚未選擇')]);
  return ph('我的資料', '') + `<div class="grid2" style="align-items:start"><div class="card"><div class="row">${seal(sealCh(u), 'lg fill')}<div><b style="font-size:18px">${esc(u.name)}</b><br><span class="mute">${roleName(u)}</span></div></div>
   <table class="tbl" style="margin-top:14px"><tbody>${info.map(([k, v]) => `<tr><td class="mute" style="width:6em">${k}</td><td>${v}</td></tr>`).join('')}</tbody></table></div>
   <form class="card" data-form="pw" style="display:grid;gap:12px"><b>修改密碼</b><label class="f">目前密碼<input type="password" name="old" id="pwOld" required autocomplete="current-password"></label><label class="f">新密碼<input type="password" name="n1" id="pwN1" required minlength="4" autocomplete="new-password"></label><label class="f">再輸入一次<input type="password" name="n2" id="pwN2" required autocomplete="new-password"></label><div><button class="btn dark">更新密碼</button></div></form>
   ${isStu(u) && !u.isLeader ? `<form class="card full" data-form="leader"><b>選擇組長</b><p class="mute" style="margin:4px 0 12px;font-size:14px">選擇後，你的案件數據會累計到該組。</p>${leaderPicker(u.leaderId)}<div style="margin-top:12px"><button class="btn pri">確認</button></div></form>` : ''}
   ${isStu(u) && u.isLeader ? `<div class="card full"><b>${esc(u.groupName)}的組員</b><div class="row" style="margin-top:10px">${studentsOf({ leader: u.id }).map(m => `<span class="tag">${esc(m.name)}</span>`).join('')}</div><p class="mute" style="font-size:13px;margin-top:10px">組長身分由後台設定。</p></div>` : ''}</div>`;
};
FORMS.pw = async f => {
  if (f.n1.value !== f.n2.value) return toast('兩次輸入的新密碼不一樣');
  if (MODE === 'live') {
    const r = await AUTH.changePassword(f.old.value, f.n1.value);
    if (!r.ok) return toast(r.msg);
    f.reset(); return toast('密碼已更新');
  }
  if (f.old.value !== ME.pw) return toast('目前密碼不正確');
  ME.pw = f.n1.value; save(); f.reset(); toast('密碼已更新');
};
