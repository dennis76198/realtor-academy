/* ========== 人事檢核表 ＋ 營業員課程報名 ==========
 * 兩個都是秘書在用的：
 *   1. 人事檢核 —— 每梯一張表，逐項勾選學員的文件繳交狀況
 *   2. 營業員課程 —— 秘書開場次，學員自己挑時段報名
 */

/* 檢核項目。順序就是表格欄位的順序，要增減項目改這裡即可；
   已經勾過的資料是存在 u.hr[key]，改 label 不影響，改 key 才會失效。 */
const HR_ITEMS = [
  ['ins', '誠實險600元'],
  ['form', '人事資料填寫'],
  ['contract', '承攬合約書簽名'],
  ['idcard', '身分證正反'],
  ['cert', '營業員證書'],
  ['licence', '有營業員證'],
  ['ctbc', '中信開通'],
  ['hai', 'HAI'],
];

const hrOf = u => (u.hr || (u.hr = {}));
const hrDone = u => HR_ITEMS.filter(([k]) => hrOf(u)[k]).length;
/* 已經拿到證的人不需要再上課，催件名單與「未報課」人數都要跳過他們 */
const licNeeded = u => !hrOf(u).licence && !licOf(u.id);

/* ---------- 後台 → 人事檢核 ---------- */
function adHr() {
  const cos = DB.cohorts.slice().sort((a, b) => b.start.localeCompare(a.start));
  if (!cos.length) return `<p class="mute">還沒有梯次。請先到「梯次與分組」新增。</p>`;

  // 預設只展開最新一梯，舊梯收起來，免得一進來就是一長串表格
  if (!UI.hrOpen) UI.hrOpen = { [cos[0].id]: true };

  return `<p class="mute" style="font-size:14px;margin-bottom:12px">勾選每位學員的文件繳交狀況。勾完會即時存檔，不用另外按儲存。</p>`
    + cos.map(c => {
      const st = studentsOf({ cohort: c.id }).sort((a, b) => a.id.localeCompare(b.id));
      const open = !!UI.hrOpen[c.id];
      const total = st.length * HR_ITEMS.length;
      const done = st.reduce((a, u) => a + hrDone(u), 0);
      const pct = total ? Math.round(done / total * 100) : 0;
      const miss = st.filter(u => hrDone(u) < HR_ITEMS.length).length;
      const noLic = DB.lic.length ? st.filter(licNeeded).length : 0;

      const head = `<button class="hr-head" data-act="hrToggle" data-co="${c.id}" aria-expanded="${open}">
        <span class="hr-caret">${open ? '▾' : '▸'}</span>
        ${seal(c.name[1], 'fill')}
        <span class="hr-title">${esc(c.name)}人事檢核表</span>
        <span class="mute" style="font-size:14px">${st.length} 位學員・完成 ${pct}%${miss ? `・<b class="t-hot">${miss} 人未齊</b>` : '・<b class="t-ok">全部齊備</b>'}${noLic ? `・<b class="t-hot">${noLic} 人未報營業員課</b>` : ''}</span>
      </button>`;

      if (!open) return `<section class="card hr-card">${head}</section>`;
      if (!st.length) return `<section class="card hr-card">${head}<p class="mute" style="margin-top:10px">這一梯還沒有學員。</p></section>`;

      const rows = st.map((u, i) => `<tr>
        <td class="num mute">${i + 1}</td>
        <td class="nw"><b>${esc(u.name)}</b><small class="mute"> ${esc(u.id)}</small></td>
        ${HR_ITEMS.map(([k, lb]) => `<td class="hr-cell"><label class="hr-box"><input type="checkbox" id="hr-${esc(u.id)}-${k}" data-chg="hrTick" data-u="${esc(u.id)}" data-k="${k}"${hrOf(u)[k] ? ' checked' : ''} aria-label="${esc(u.name)}：${esc(lb)}"><span></span></label></td>`).join('')}
        <td class="nw" style="font-size:13px">${(() => { const g = licOf(u.id); if (g) return `<span class="t-ok">${esc(licDaysShort(g))}</span><br><span class="mute">${esc(g.title)}</span>`; return hrOf(u).licence ? '<span class="t-ok">已有證照</span>' : '<span class="mute">未報名</span>'; })()}</td>
        <td class="num ${hrDone(u) === HR_ITEMS.length ? 't-ok' : 'mute'}">${hrDone(u)}/${HR_ITEMS.length}</td>
      </tr>`).join('');

      const colDone = HR_ITEMS.map(([k]) => st.filter(u => hrOf(u)[k]).length);
      const licNo = st.filter(licNeeded).length;

      return `<section class="card hr-card">${head}
        <div class="scroll" style="margin-top:10px"><table class="tbl mid hr-tbl">
          <thead><tr><th class="num">#</th><th>姓名</th>${HR_ITEMS.map(([, lb]) => `<th class="hr-cell">${esc(lb)}</th>`).join('')}<th class="nw">營業員課程</th><th class="num">完成</th></tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr><td></td><td class="mute">已繳人數</td>${colDone.map(n => `<td class="hr-cell ${n === st.length ? 't-ok' : 'mute'}">${n}</td>`).join('')}<td class="nw ${licNo === 0 ? 't-ok' : 'mute'}" style="font-size:13px">${licNo ? `還有 ${licNo} 人要報名` : '都不用再報名'}</td><td></td></tr></tfoot>
        </table></div>
        <div class="row" style="margin-top:10px;gap:8px">
          <button class="btn sm ghost" data-act="hrAll" data-co="${c.id}">整梯全部勾選</button>
          <button class="btn sm ghost" data-act="hrNone" data-co="${c.id}">整梯全部取消</button>
          <button class="btn sm" data-act="hrCopy" data-co="${c.id}">複製未繳名單</button>
        </div></section>`;
    }).join('');
}

ACT.hrToggle = el => { const co = el.dataset.co; UI.hrOpen[co] = !UI.hrOpen[co]; render(); };

CHG.hrTick = el => {
  const u = IX.u.get(el.dataset.u); if (!u) return;
  hrOf(u)[el.dataset.k] = el.checked;
  save(); rerender();
};

ACT.hrAll = async el => {
  const co = el.dataset.co, st = studentsOf({ cohort: co });
  if (!(await askConfirm(`把${esc(coName(co))}全部 ${st.length} 位學員的 ${HR_ITEMS.length} 個項目都勾起來？`, '全部勾選', false))) return;
  st.forEach(u => HR_ITEMS.forEach(([k]) => { hrOf(u)[k] = true; }));
  save(); render(); toast('已全部勾選');
};
ACT.hrNone = async el => {
  const co = el.dataset.co, st = studentsOf({ cohort: co });
  if (!(await askConfirm(`清掉${esc(coName(co))}全部 ${st.length} 位學員的勾選？`, '全部取消'))) return;
  st.forEach(u => { u.hr = {}; });
  save(); render(); toast('已清除');
};

/* 把還沒繳齊的人整理成一段文字，方便貼到 LINE 群催件 */
ACT.hrCopy = el => {
  const co = el.dataset.co;
  const lines = studentsOf({ cohort: co })
    .filter(u => hrDone(u) < HR_ITEMS.length || (DB.lic.length && licNeeded(u)))
    .map(u => {
      const miss = HR_ITEMS.filter(([k]) => !hrOf(u)[k]).map(([, lb]) => lb);
      if (DB.lic.length && licNeeded(u)) miss.push('營業員課程報名');
      return `${u.name}：${miss.join('、')}`;
    });
  if (!lines.length) return toast('這一梯都繳齊了');
  copyText(`【${coName(co)}・尚未繳交】\n` + lines.join('\n'));
};

/* ---------- 營業員課程報名 ---------- */
const licSorted = () => DB.lic.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
/* 上課日期是一組日子，不一定連著（例如 12/15、12/17、12/20）。
   dates 是正式的來源；舊資料只有 date / dateEnd，就把中間那幾天補出來。 */
function licDates(s) {
  if (s.dates && s.dates.length) return s.dates.slice().sort();
  if (!s.date) return [];
  const out = [s.date];
  if (s.dateEnd && s.dateEnd > s.date) {
    for (let d = addDays(parseYmd(s.date), 1); ymd(d) <= s.dateEnd; d = addDays(d, 1)) out.push(ymd(d));
  }
  return out;
}
const licDays = s => { const a = licDates(s); return a.length > 1 ? `${a.map(mdw).join('、')}（共 ${a.length} 天）` : (a[0] ? mdw(a[0]) : '—'); };
const licDaysShort = s => { const a = licDates(s); return a.length > 1 ? `${md(a[0])} 等 ${a.length} 天` : (a[0] ? md(a[0]) : '—'); };
const licFull = s => s.cap > 0 && (s.signups || []).length >= s.cap;
/* 考試是另外一天，常常跟上課隔一兩週。沒排到之前三個欄位都可以留空。 */
const licExam = s => s.examDate
  ? mdw(s.examDate) + (s.examStart ? `　${s.examStart}${s.examEnd ? '–' + s.examEnd : ''}` : '')
  : '';
/* 空陣列 = 全梯都能報。限定之後其他梯看得到但報不了，避免報錯場次。 */
const licOpenTo = (s, u) => !s.cohorts || !s.cohorts.length || s.cohorts.includes(u.cohort);
const licCoLabel = s => (!s.cohorts || !s.cohorts.length) ? '全梯皆可報名' : s.cohorts.map(coName).join('、');
/* 這個人報了哪一場（人事檢核表要用） */
const licOf = uid => DB.lic.find(s => (s.signups || []).includes(uid)) || null;

/* 上課日期用月曆勾。點日期只換這一塊的 innerHTML，不整頁重繪 ——
   不然表單其他欄位打到一半會被清掉。 */
function licCalHTML() {
  const [y, m] = UI.licMon.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  const sel = new Set(UI.licSel);
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m)}-${pad(d)}`;
    cells += `<button type="button" class="lcal-d${sel.has(k) ? ' on' : ''}${k === TODAY_S ? ' today' : ''}" data-act="licDay" data-d="${k}" aria-pressed="${sel.has(k)}">${d}</button>`;
  }
  const list = UI.licSel.slice().sort();
  return `<div class="lcal-h">
      <button type="button" class="btn sm ghost" data-act="licMon" data-v="-1" aria-label="上個月">‹</button>
      <b>${mLabel(UI.licMon)}</b>
      <button type="button" class="btn sm ghost" data-act="licMon" data-v="1" aria-label="下個月">›</button>
      ${list.length ? `<button type="button" class="btn sm ghost" data-act="licClr" style="margin-left:auto">清掉這 ${list.length} 天</button>` : ''}
    </div>
    <div class="lcal-w">${WD.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="lcal-g">${cells}</div>
    <p class="mute" style="font-size:13px;margin:8px 0 0">${list.length
      ? `已選 <b>${list.length}</b> 天：${list.map(mdw).join('、')}`
      : '點日期選上課日。可以跳著選，也可以換月份。'}</p>`;
}
const licCalDraw = () => { const el = document.getElementById('licCal'); if (el) el.innerHTML = licCalHTML(); };
ACT.licDay = el => { const d = el.dataset.d, i = UI.licSel.indexOf(d); i >= 0 ? UI.licSel.splice(i, 1) : UI.licSel.push(d); licCalDraw(); };
ACT.licMon = el => { const [y, m] = UI.licMon.split('-').map(Number); UI.licMon = monthKey(new Date(y, m - 1 + Number(el.dataset.v), 1)); licCalDraw(); };
ACT.licClr = () => { UI.licSel = []; licCalDraw(); };

/* 後台 → 營業員課程（秘書開場次、看報名名單） */
function adLic() {
  const ss = licSorted();
  const rows = ss.map(s => {
    const n = (s.signups || []).length;
    return `<tr>
      <td class="nw"><b>${esc(s.title)}</b>${s.place ? `<small class="mute"><br>${esc(s.place)}</small>` : ''}<small class="mute"><br>${esc(licCoLabel(s))}</small></td>
      <td style="min-width:13em">${licDays(s)}<small class="mute"><br>每日 ${esc(s.start)}–${esc(s.end)}</small>${licExam(s) ? `<small class="t-hot"><br>考試 ${esc(licExam(s))}</small>` : '<small class="mute"><br>考試未定</small>'}</td>
      <td class="num ${licFull(s) ? 't-hot' : ''}">${n}${s.cap > 0 ? ` / ${s.cap}` : ''}</td>
      <td style="font-size:14px">${n ? (s.signups).map(id => esc(uName(id))).join('、') : '<span class="mute">還沒有人報名</span>'}</td>
      <td class="nw"><button class="btn sm ghost" data-act="licEdit" data-id="${s.id}">編輯</button><button class="btn sm ghost danger" data-act="licDel" data-id="${s.id}">刪除</button></td>
    </tr>`;
  }).join('');

  return `<p class="mute" style="font-size:14px;margin-bottom:12px">開出營業員證照課的場次，學員會在「課程教材 → 營業員課程」看到並自己報名。</p>
   <section class="card"><div class="scroll"><table class="tbl mid">
     <thead><tr><th>場次</th><th>時間</th><th class="num">報名</th><th>報名者</th><th></th></tr></thead>
     <tbody>${rows || '<tr><td colspan="5" class="mute">還沒有場次</td></tr>'}</tbody></table></div>
    <div class="row" style="margin-top:12px;gap:8px"><button class="btn pri" data-act="licAdd">＋ 新增場次</button>${ss.length ? `<button class="btn sm ghost" data-act="licCopyAll">複製報名總表</button>` : ''}</div>
   </section>`;
}

function licForm(s) {
  return `<form data-form="lic" style="display:grid;gap:12px">
    <input type="hidden" name="id" value="${esc(s?.id || '')}">
    <label class="f">場次名稱<input name="title" id="licT" required value="${esc(s?.title || '營業員證照課')}" placeholder="例如：營業員證照課（第一場）"></label>
    <div class="f"><label>上課日期</label><div id="licCal" class="lcal">${licCalHTML()}</div></div>
    <div class="grid2">
      <label class="f">每日開始<input type="time" name="start" required value="${esc(s?.start || '09:00')}"></label>
      <label class="f">每日結束<input type="time" name="end" required value="${esc(s?.end || '17:00')}"></label>
      <label class="f full">名額<input type="number" name="cap" min="0" step="1" value="${esc(String(s?.cap ?? 0))}" placeholder="0 = 不限名額"></label>
    </div>
    <p class="mute" style="font-size:13px;margin:-4px 0 0">時間是每一天共通的上課時段。</p>
    <div class="grid2">
      <label class="f full">考試日期<input type="date" name="examDate" value="${esc(s?.examDate || '')}"></label>
      <label class="f">考試開始<input type="time" name="examStart" value="${esc(s?.examStart || '')}"></label>
      <label class="f">考試結束<input type="time" name="examEnd" value="${esc(s?.examEnd || '')}"></label>
    </div>
    <p class="mute" style="font-size:13px;margin:-4px 0 0">考試通常是上完課之後另外一天。還沒排到就整個留空，學員那邊會顯示「考試日期未定」。</p>
    <div class="f"><label>開放報名的梯次</label>
      <div class="row" style="gap:12px;flex-wrap:wrap;margin-top:4px">${DB.cohorts.slice().reverse().map(co =>
        `<label class="opt" style="display:inline-flex;align-items:center;gap:5px;font-size:14px"><input type="checkbox" name="co-${esc(co.id)}"${(s?.cohorts || []).includes(co.id) ? ' checked' : ''}> ${esc(co.name)}</label>`).join('') || '<span class="mute">還沒有梯次</span>'}</div>
      <span class="mute" style="font-size:13px">都不勾 = 全梯都能報名。</span></div>
    <label class="f">地點<input name="place" value="${esc(s?.place || '')}" placeholder="例如：公司三樓教室"></label>
    <label class="f">備註<input name="note" value="${esc(s?.note || '')}" placeholder="要帶什麼、費用、報到時間…"></label>
    <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">儲存</button></div></form>`;
}
ACT.licAdd = () => { UI.licSel = []; UI.licMon = CUR_MONTH; modal('新增營業員課程場次', licForm(null)); };
ACT.licEdit = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  UI.licSel = licDates(s);
  UI.licMon = monthKey(parseYmd(UI.licSel[0] || TODAY_S));
  modal('編輯場次', licForm(s));
};
FORMS.lic = f => {
  const dates = UI.licSel.slice().sort();
  if (!dates.length) return toast('至少要選一天上課日期');
  const d = {
    title: f.title.value.trim(), dates, date: dates[0], dateEnd: dates[dates.length - 1],
    start: f.start.value, end: f.end.value,
    examDate: f.examDate.value || '', examStart: f.examStart.value || '', examEnd: f.examEnd.value || '',
    place: f.place.value.trim(), note: f.note.value.trim(), cap: Math.max(0, Number(f.cap.value) || 0),
    cohorts: DB.cohorts.filter(co => f['co-' + co.id]?.checked).map(co => co.id)
  };
  if (d.end <= d.start) return toast('每日的結束時間要晚於開始時間');
  if (!d.examDate) { d.examStart = d.examEnd = ''; }   // 沒有日期就不留孤單的時間
  if (d.examEnd && d.examStart && d.examEnd <= d.examStart) return toast('考試的結束時間要晚於開始時間');
  const cur = f.id.value && DB.lic.find(x => x.id === f.id.value);
  if (cur) {
    // 縮名額時不會把已報名的人踢掉，只是擋住後面的人
    if (d.cap > 0 && (cur.signups || []).length > d.cap) toast(`已經有 ${cur.signups.length} 人報名，名額設成 ${d.cap} 不會踢人，但不再開放報名`);
    Object.assign(cur, d);
  } else DB.lic.push({ id: uid('lic'), signups: [], ...d });
  save(); closeModal(); render(); toast('已儲存場次');
};
ACT.licDel = async el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  const n = (s.signups || []).length;
  if (!(await askConfirm(`刪除「${esc(s.title)}」（${licDays(s)}）？${n ? `已報名的 <b>${n}</b> 人會一併取消。` : ''}`, '刪除'))) return;
  DB.lic = DB.lic.filter(x => x.id !== s.id);
  save(); render(); toast('已刪除');
};
ACT.licCopyAll = () => {
  const t = licSorted().map(s => `【${s.title}】${licDays(s)} 每日 ${s.start}–${s.end}${s.place ? '｜' + s.place : ''}${licExam(s) ? '\n考試 ' + licExam(s) : ''}\n報名 ${(s.signups || []).length}${s.cap > 0 ? '/' + s.cap : ''} 人：${(s.signups || []).map(uName).join('、') || '（無）'}`).join('\n\n');
  copyText('營業員課程報名總表\n\n' + t);
};

/* 學員端：課程教材 → 營業員課程 */
function vLic() {
  const ss = licSorted();
  const stu = isStu(ME);                       // 幹部是開課的人，不報名，只看名單
  const mine = ss.filter(s => (s.signups || []).includes(ME.id));
  if (!ss.length) return `<p class="mute">${stu ? '秘書還沒開放營業員課程的報名場次。' : '還沒有場次。到「後台管理 → 營業員課程」新增。'}</p>`;
  if (!stu) return `<p class="mute" style="font-size:14px;margin-bottom:12px">以下是學員看到的報名狀況。要新增或修改場次請到「後台管理 → 營業員課程」。</p>
   <div class="grid2" style="align-items:start">${ss.map(s => `<section class="card">
      <b style="font-size:16px">${esc(s.title)}</b>
      <div class="mute" style="font-size:14px;margin-top:4px">${licDays(s)}・每日 ${esc(s.start)}–${esc(s.end)}${s.place ? '<br>' + esc(s.place) : ''}<br>考試 ${licExam(s) ? esc(licExam(s)) : '日期未定'}</div>
      <div style="font-size:14px;margin-top:10px">已報名 <b>${(s.signups || []).length}</b>${s.cap > 0 ? ` / ${s.cap}` : ' 人'}${(s.signups || []).length ? '：' + s.signups.map(id => esc(uName(id))).join('、') : ''}</div>
    </section>`).join('')}</div>`;

  return `<p class="mute" style="font-size:14px;margin-bottom:12px">${mine.length
    ? `你已報名 <b>${mine.length}</b> 個場次：${mine.map(s => esc(s.title) + '（' + licDaysShort(s) + '）').join('、')}`
    : '挑一個方便的時段報名。報名後還可以取消。'}</p>
   <div class="grid2" style="align-items:start">${ss.map(s => {
    const on = (s.signups || []).includes(ME.id);
    const n = (s.signups || []).length;
    const okCo = licOpenTo(s, ME);
    const full = licFull(s) && !on;
    return `<section class="card${on ? ' lic-on' : ''}">
      <div class="row" style="justify-content:space-between;align-items:start">
        <div><b style="font-size:16px">${esc(s.title)}</b>
          <div class="mute" style="font-size:14px;margin-top:4px">${licDays(s)}・每日 ${esc(s.start)}–${esc(s.end)}${s.place ? '<br>' + esc(s.place) : ''}<br>${esc(licCoLabel(s))}</div>
          <div style="font-size:14px;margin-top:6px">考試 ${licExam(s) ? `<b>${esc(licExam(s))}</b>` : '<span class="mute">日期未定</span>'}</div>
          ${s.note ? `<div style="font-size:14px;margin-top:6px">${esc(s.note)}</div>` : ''}</div>
        ${on ? '<span class="tag ok">已報名</span>' : !okCo ? '<span class="tag">非本梯場次</span>' : full ? '<span class="tag">額滿</span>' : ''}
      </div>
      <div class="row" style="margin-top:12px;justify-content:space-between">
        <span class="mute" style="font-size:14px">已報名 ${n}${s.cap > 0 ? ` / ${s.cap}` : ' 人'}</span>
        <button class="btn sm ${on ? 'ghost' : 'pri'}" data-act="licJoin" data-id="${s.id}"${(full || !okCo) && !on ? ' disabled' : ''}>${on ? '取消報名' : !okCo ? '非本梯' : full ? '已額滿' : '我要報名'}</button>
      </div></section>`;
  }).join('')}</div>`;
}

ACT.licJoin = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  s.signups = s.signups || [];
  const i = s.signups.indexOf(ME.id);
  if (i >= 0) { s.signups.splice(i, 1); save(); render(); return toast('已取消報名'); }
  if (!licOpenTo(s, ME)) return toast(`這個場次只開放${licCoLabel(s)}報名`);
  if (licFull(s)) return toast('這個場次已經額滿');
  s.signups.push(ME.id); save(); render(); toast(`已報名「${s.title}」`);
};

/* 獨立一頁，學員從左側欄直接進得來 —— 原本藏在「課程教材」的分頁裡太難找。 */
V.lic = () => {
  const stu = isStu(ME);
  const n = DB.lic.length;
  const mine = stu ? DB.lic.filter(s => (s.signups || []).includes(ME.id)).length : 0;
  const sub = stu
    ? (n ? (mine ? `已報名 ${mine} 個場次。選錯可以取消再重選。` : `共 ${n} 個場次，挑一個方便的時段報名。`) : '秘書還沒開放報名。')
    : `共 ${n} 個場次。要新增或修改請到「後台管理 → 營業員課程」。`;
  return ph('營業員課程', sub) + vLic();
};
