/* ========== 啟動與事件 ========== */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (UI.menu && !e.target.closest('.menu') && !e.target.closest('.me-btn')) { UI.menu = false; if (!a) { render(); return; } }
  if (!a || a.disabled) return;
  const f = ACT[a.dataset.act]; if (!f) return;
  if (a.tagName === 'A' && a.getAttribute('href') === '#courses') e.preventDefault();
  f(a, e);
});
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
