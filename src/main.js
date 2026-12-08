/* ========== 啟動與事件 ========== */
/* 唯讀區塊（助教的後台）靠 inert 擋互動，但那是瀏覽器支援度的問題，
   舊版沒有 inert 就等於沒擋。事件這一層再攔一次，不依賴瀏覽器。 */
function readOnlyBlocked(el) {
  if (!el.closest || !el.closest('.roBody')) return false;
  toast('唯讀檢視：這一頁只能看，要修改請找院長或秘書');
  return true;
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (UI.menu && !e.target.closest('.menu') && !e.target.closest('.me-btn')) { UI.menu = false; if (!a) { render(); return; } }
  if (!a || a.disabled) return;
  if (readOnlyBlocked(a)) return;
  // 游標還在輸入框裡時按按鈕：先讓它離開，延後的重畫才補得上
  const ae = document.activeElement;
  if (ae && ae !== a && typingNow()) ae.blur();
  const f = ACT[a.dataset.act]; if (!f) return;
  if (a.tagName === 'A' && a.getAttribute('href') === '#courses') e.preventDefault();
  /* 動作丟出例外時，原本會整個靜悄悄什麼都沒發生 —— 使用者只看到「按了沒反應」，
     完全無從判斷。一律接住並顯示出來。 */
  try {
    const r = f(a, e);
    if (r && typeof r.then === 'function') r.catch(showActErr);
  } catch (err) { showActErr(err); }
});
function showActErr(err) {
  console.error(err);
  const m = (err && (err.message || err.error_description)) || String(err);
  // 只有訊息沒有位置的話，等於還是要用猜的。把堆疊一起帶出來。
  const stack = (err && err.stack) ? String(err.stack).split('\n').slice(0, 6).join('\n') : '';
  LAST_ERR = m + (stack ? '\n\n' + stack : '');
  try {
    modal('這個動作出錯了', `<div class="syncerr">${esc(m)}</div>
      ${stack ? `<details style="margin-top:8px"><summary style="cursor:pointer;font-size:13px;color:var(--mute)">出錯的位置</summary><pre class="syncerr" style="white-space:pre-wrap;margin-top:6px">${esc(stack)}</pre></details>` : ''}
      <p style="font-size:14px;margin-top:10px">資料沒有被改動。按「複製錯誤訊息」貼給工程師就能直接定位。</p>
      <div class="foot"><button class="btn" data-act="copyErr">複製錯誤訊息</button><button class="btn pri" data-act="closeModal">知道了</button></div>`);
  } catch (e) { alert('出錯了：' + m); }
}
let LAST_ERR = '';
ACT.copyErr = () => copyText(LAST_ERR || '(沒有錯誤訊息)');
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  // 送出之後那張表單要是空的，不要被「保留填寫內容」又填回去
  skipRestore = f.dataset.form;
  /* 送出原本完全沒有接住例外 —— 處理函式一丟錯就什麼都不會發生，
     使用者只看到「按了沒反應」，跟點擊那一層一樣要接住並顯示。 */
  try { FORMS[f.dataset.form] && FORMS[f.dataset.form](f); }
  catch (err) { showActErr(err); }
});
/* 有必填欄位沒填時，瀏覽器會直接擋下送出，連 submit 事件都不會發生 ——
   那個欄位如果剛好捲出畫面，使用者就只感覺到「按了沒反應」。
   攔下來講清楚是哪一欄，並捲到它旁邊。 */
document.addEventListener('invalid', e => {
  const el = e.target;
  if (!el.closest || !el.closest('form[data-form]')) return;
  const lab = el.closest('label');
  const name = (lab ? lab.textContent.trim().split('\n')[0].slice(0, 12) : '') || el.name || '這個欄位';
  toast(el.validity.valueMissing ? `還沒填「${name}」` : `「${name}」的格式不對`);
  try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { /* */ }
}, true);
/* 打字時被擋下來的重畫，等游標離開再補 */
document.addEventListener('focusout', () => setTimeout(() => { if (renderPending && !typingNow()) render(); }, 0));
document.addEventListener('change', e => {
  const el = e.target.closest('[data-chg]');
  if (!el || readOnlyBlocked(el)) return;
  if (CHG[el.dataset.chg]) CHG[el.dataset.chg](el);
});
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) INP[el.dataset.inp](el); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#ov')) closeModal(); else if (UI.drawer) { UI.drawer = null; render(); } else if (UI.menu) { UI.menu = false; render(); } } });
window.addEventListener('hashchange', () => { UI.menu = false; closeModal(); render(); const f = UI.after; UI.after = null; f && f(); });
{
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.appendChild(tip);
  const show = (el, x, y) => { tip.textContent = el.dataset.tip; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - r.width - 8, Math.max(8, x + 12)) + 'px'; tip.style.top = Math.max(8, y - r.height - 12) + 'px'; };
  document.addEventListener('pointermove', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); show(el, r.left, r.top); } });
  document.addEventListener('focusout', () => { tip.hidden = true; });
}
load();
initCaps();
try { const id = localStorage.getItem(KEY + '-me'); if (id && IX.u.get(id)) ME = IX.u.get(id); } catch (e) { /* */ }
render();

/* supabase-js 是 defer 載入的，這支 script 跑完它才就緒 —— 所以先用本機
   狀態把畫面畫出來（不讓使用者盯著白畫面），等函式庫載好再把真正的登入
   狀態接回來。接回來之後身分若有變，重畫一次。 */
window.addEventListener('DOMContentLoaded', async () => {
  /* 元件是 defer 載入的，網路慢或換到備用來源時會晚一點才就緒。
     以前這裡直接 return，使用者就停在「示範模式」再也接不回雲端。 */
  for (let i = 0; i < 40 && !SB.ready(); i++) await new Promise(r => setTimeout(r, 250));
  if (!SB.ready()) { SB.failed = true; render(); return; }
  try {
    const p = await AUTH.restore();
    if (p) { loginLive(p); return; }
    /* 雲端就緒卻接不回登入狀態，就不該有人停在畫面裡 —— 不管他是過期的
       真帳號（看到的是舊快取，改的東西只留在這台電腦），還是本機示範資料
       裡同編號的假身分（畫面上會是別人的名字和數據）。兩種都請他重新登入。 */
    if (ME) {
      ME = null;
      try { localStorage.removeItem(KEY + '-me'); } catch (x) { /* */ }
      location.hash = ''; render();
      toast('登入已過期，請重新登入');
    }
  } catch (e) { /* 連不上雲端就維持本機模式 */ }
});
