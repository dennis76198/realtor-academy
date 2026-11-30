/* ========== 匯出：圖檔、PDF、CSV、複製 ========== */
let DL = null;
function initCaps() { try { const p = window.claude && window.claude.use && window.claude.use('downloads'); if (p && p.then) p.then(n => { DL = n; }).catch(() => { }); } catch (e) { /* 無此能力 */ } }
function stage(html) { const s = $('#stage'); s.innerHTML = html; return s.firstElementChild; }
let busy = false;
async function runExport(fn, msg = '正在產生檔案…') {
  if (busy) return; busy = true;
  const t = document.createElement('div'); t.className = 'toast busy'; t.textContent = msg; document.body.appendChild(t);
  try { await fn(); } catch (e) { console.error(e); const m = e && e.message; toast(m === 'nolib' ? '匯出元件還在載入，請稍候再試' : m === 'missing' ? '找不到這個檔案的內容（原型版的檔案只存在上傳的那台電腦）' : '處理失敗，請再試一次'); }
  finally { t.remove(); busy = false; $('#stage').innerHTML = ''; }
}
async function capture(node, scale = 2) {
  if (!window.html2canvas) throw new Error('nolib');
  try { await document.fonts.ready; } catch (e) { /* */ }
  return window.html2canvas(node, { scale, backgroundColor: '#ffffff', logging: false, useCORS: false, windowWidth: Math.max(node.scrollWidth, 1200) });
}
const canvasBlob = (c, type = 'image/png', q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('blob')), type, q));
async function toPNG(node, name, scale = 2) { const c = await capture(node, scale); await saveBlob(name, await canvasBlob(c), 'img'); }
async function toPDF(node, name, orient = 'p', fit = false) {
  if (!window.jspdf) throw new Error('nolib');
  const top = node.getBoundingClientRect().top, nw = node.offsetWidth;
  const brk = $$('[data-brk]', node).map(e => e.getBoundingClientRect().bottom - top);
  const c = await capture(node, 2), k0 = c.width / nw;
  const pdf = new window.jspdf.jsPDF({ orientation: orient, unit: 'pt', format: 'a4' });
  const PW = pdf.internal.pageSize.getWidth(), PH = pdf.internal.pageSize.getHeight(), M = 24;
  let k = (PW - 2 * M) / c.width;
  if (fit && c.height * k > PH - 2 * M) k = (PH - 2 * M) / c.height;
  const pageH = Math.floor((PH - 2 * M) / k), bpx = brk.map(b => b * k0);
  let y = 0, first = true;
  while (y < c.height - 2) {
    let end = Math.min(c.height, y + pageH);
    if (end < c.height) { const cand = bpx.filter(b => b > y + pageH * 0.4 && b <= end); if (cand.length) end = Math.floor(Math.max(...cand)); }
    const h = end - y, pc = document.createElement('canvas'); pc.width = c.width; pc.height = h;
    const g = pc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, pc.width, h); g.drawImage(c, 0, y, c.width, h, 0, 0, c.width, h);
    if (!first) pdf.addPage(); first = false;
    pdf.addImage(pc.toDataURL('image/jpeg', 0.92), 'JPEG', (PW - c.width * k) / 2, M, c.width * k, h * k);
    y = end;
  }
  await saveBlob(name, pdf.output('blob'), 'pdf');
}
async function saveBlob(name, blob, kind) {
  if (DL) {
    try { await DL.save({ filename: name, data: blob }); toast('已下載：' + name); return; }
    catch (e) { const c = e && e.code; if (c === 'declined') { toast('已取消下載'); return; } if (c === 'rate_limited') { toast('上一個下載還在確認中，請稍候'); return; } }
  }
  if (!window.claude) {
    try { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('已下載：' + name); return; } catch (e) { /* 改用預覽 */ }
  }
  fallback(name, blob, kind);
}
function saveText(name, text) { runExport(() => saveBlob(name, new Blob([text], { type: 'text/plain' }), 'text')); }
function toCSV(rows) { return '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n'); }
function fallback(name, blob, kind) {
  const url = URL.createObjectURL(blob);
  if (kind === 'img') modal('圖檔已產生', `<p class="mute" style="margin-bottom:10px">這個檢視環境不能直接下載，請在圖片上按右鍵（手機長按）另存：<b>${esc(name)}</b></p><img src="${url}" alt="${esc(name)}" style="max-width:100%;border:1px solid var(--line);border-radius:8px"><div class="foot"><button class="btn" data-act="closeModal">關閉</button></div>`, { wide: true });
  else if (kind === 'text') blob.text().then(t => modal('檔案內容', `<p class="mute" style="margin-bottom:10px">這個檢視環境不能直接下載 <b>${esc(name)}</b>，可以複製下面的內容貼到 Excel 或記事本。</p><textarea id="fbTxt" rows="12" style="font-size:13px" readonly>${esc(t)}</textarea><div class="foot"><button class="btn" data-act="closeModal">關閉</button><button class="btn pri" data-act="copyFb">複製</button></div>`, { wide: true }));
  else modal('檔案已產生', `<p>這個檢視環境不能直接下載 <b>${esc(name)}</b>。</p><p class="mute" style="margin-top:8px">在 claude.ai 或 Claude 桌面版開啟這個頁面就能下載；也可以先改用圖檔。</p><div class="foot"><a class="btn" href="${url}" target="_blank" rel="noopener">嘗試開啟</a><button class="btn pri" data-act="closeModal">好</button></div>`);
}
ACT.copyFb = () => copyText($('#fbTxt').value);
function copyText(t) {
  const done = () => toast('已複製，可以直接貼到 LINE 群組');
  try { navigator.clipboard.writeText(t).then(done, () => showCopy(t)); } catch (e) { showCopy(t); }
}
function showCopy(t) { modal('複製文字', `<p class="mute" style="margin-bottom:8px">這個環境不能自動複製，請全選後複製：</p><textarea id="cpTxt" rows="10" readonly style="font-size:14px">${esc(t)}</textarea><div class="foot"><button class="btn pri" data-act="closeModal">完成</button></div>`, { wide: true }); const ta = $('#cpTxt'); ta.focus(); ta.select(); }
function dataUrlBlob(d) { const [h, b] = d.split(','); const bin = atob(b); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: (h.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream' }); }
async function demoFile(f, c) {
  const html = f.kind === 'image'
    ? `<div class="ex" style="width:1200px;padding:56px"><div class="xh"><div><h1>${esc(f.name.replace(/\.\w+$/, ''))}</h1><p>${c ? `第 ${c.no} 堂・${esc(c.title)}` : '未來仲介研究所-房仲實戰學院・教材資料庫'}</p></div><p>示範檔案</p></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:18px;margin-top:24px">${(f.name.includes('溫度') ? ['熱：要約第二次看、開始問價', '溫：有興趣、還在比較', '冷：暫不考慮、保持聯繫', '回訪：帶看後 24 小時內'] : ['約看：確認需求與預算', '帶看：動線與重點說明', '回訪：24 小時內追問', '斡旋：確認底價再出價']).map((t, i) => `<div style="border:3px solid #b3141b;border-radius:14px;padding:22px;min-height:180px"><b style="font:900 40px 'Noto Serif TC',serif;color:#b3141b">${i + 1}</b><p style="font-size:22px;margin-top:10px">${esc(t)}</p></div>`).join('')}</div></div>`
    : `<div class="ex" style="width:794px;padding:56px"><div class="xh"><div><h1>${esc(c ? c.title : f.name.replace(/\.\w+$/, ''))}</h1><p>${c ? `未來仲介研究所-房仲實戰學院・第 ${c.no} 堂講義・${mdw(c.date)}` : '未來仲介研究所-房仲實戰學院・教材資料庫'}</p></div><p>示範檔案</p></div><p style="font-size:16px;line-height:1.8;margin-top:20px">這是原型用的示範講義。正式上線後，管理者在「課程教材」上傳的圖檔與 PDF 會原檔保存，學員點下去就能下載。</p><ul style="font-size:16px;line-height:2;margin-top:12px"><li>本堂重點一：課程大綱</li><li>本堂重點二：實戰演練</li><li>本堂重點三：課後作業與數據回報</li></ul></div>`;
  const node = stage(html);
  if (f.kind === 'image') { const cv = await capture(node, 1); return canvasBlob(cv); }
  if (!window.jspdf) throw new Error('nolib');
  const cv = await capture(node, 2), pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' }), PW = pdf.internal.pageSize.getWidth();
  pdf.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, PW, cv.height * PW / cv.width);
  return pdf.output('blob');
}
