/* ========== 啟動與事件 ========== */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (UI.menu && !e.target.closest('.menu') && !e.target.closest('.me-btn')) { UI.menu = false; if (!a) { render(); return; } }
  if (!a || a.disabled) return;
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
  try {
    modal('這個動作出錯了', `<div class="syncerr">${esc(m)}</div>
      <p style="font-size:14px;margin-top:10px">資料沒有被改動。把這段訊息給工程師就能定位問題。</p>
      <div class="foot"><button class="btn pri" data-act="closeModal">知道了</button></div>`);
  } catch (e) { alert('出錯了：' + m); }
}
document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); FORMS[f.dataset.form] && FORMS[f.dataset.form](f); });
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el); });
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
  if (!SB.ready()) return;
  try {
    const p = await AUTH.restore();
    if (p) { loginLive(p); }
  } catch (e) { /* 連不上雲端就維持本機模式 */ }
});
