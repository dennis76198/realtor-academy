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
  ['licence', '已有營業員證'],
  ['cert', '已繳交營業員證書'],
  ['ctbc', '中信開通'],
  ['hai', 'HAI'],
];

const hrOf = u => (u.hr || (u.hr = {}));
/* 表格的欄位順序。營業員課程不是勾選項目，是報名狀態，但位置要夾在
   「已繳交營業員證書」與「中信開通」之間，所以這裡統一決定順序。 */
const HR_COLS = () => {
  const out = [];
  HR_ITEMS.forEach(it => { out.push({ k: it[0], lb: it[1] }); if (it[0] === 'cert') out.push({ lic: true, lb: '營業員課程' }); });
  return out;
};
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
        ${HR_COLS().map(c => c.lic
    ? `<td class="nw" style="font-size:13px">${(() => { const g = licOf(u.id); if (g) return `<span class="t-ok">${esc(licDaysShort(g))}</span><br><span class="mute">${esc(g.title)}</span>`; return hrOf(u).licence ? '<span class="t-ok">已有證照</span>' : '<span class="mute">未報名</span>'; })()}</td>`
    : `<td class="hr-cell"><label class="hr-box"><input type="checkbox" id="hr-${esc(u.id)}-${c.k}" data-chg="hrTick" data-u="${esc(u.id)}" data-k="${c.k}"${hrOf(u)[c.k] ? ' checked' : ''} aria-label="${esc(u.name)}：${esc(c.lb)}"><span></span></label></td>`).join('')}
        <td class="num ${hrDone(u) === HR_ITEMS.length ? 't-ok' : 'mute'}">${hrDone(u)}/${HR_ITEMS.length}</td>
      </tr>`).join('');

      const colDone = {}; HR_ITEMS.forEach(([k]) => { colDone[k] = st.filter(u => hrOf(u)[k]).length; });
      const licNo = st.filter(licNeeded).length;

      return `<section class="card hr-card">${head}
        <div class="scroll" style="margin-top:10px"><table class="tbl mid hr-tbl">
          <thead><tr><th class="num">#</th><th>姓名</th>${HR_COLS().map(c => `<th class="${c.lic ? 'nw' : 'hr-cell'}">${esc(c.lb)}</th>`).join('')}<th class="num">完成</th></tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr><td></td><td class="mute">已繳人數</td>${HR_COLS().map(c => c.lic
    ? `<td class="nw ${licNo === 0 ? 't-ok' : 'mute'}" style="font-size:13px">${licNo ? `還有 ${licNo} 人要報名` : '都不用再報名'}</td>`
    : `<td class="hr-cell ${colDone[c.k] === st.length ? 't-ok' : 'mute'}">${colDone[c.k]}</td>`).join('')}<td></td></tr></tfoot>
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
/* 報名表。協會送件要的欄位，照紙本的順序排。 */
const LIC_JOBS = ['土地開發', '營建業', '地政士', '代管業', '包租業', '仲介業', '代銷業', '其他'];
const licRegOf = (s, uid) => (s.reg || {})[uid] || null;
/* 民國年。送出去的名冊是用民國寫的，這裡只負責顯示，存的還是西元。 */
const roc = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${y - 1911}/${m}/${d}`; };
/* 身分證：一個英文字母加九個數字。只擋明顯打錯的，不做檢查碼 ——
   新式居留證的編碼規則不同，驗太嚴會把人擋在外面。 */
const idOk = v => /^[A-Za-z][0-9]{9}$/.test(String(v || '').trim());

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

/* 一場什麼時候算結束：有排考試就以考試那天為準，沒排就看最後一堂課。
   考試通常在課後一兩週，用上課日判斷會太早把還在等考試的場次收起來。 */
const licEndS = s => s.examDate || (licDates(s).pop() || s.date || '');
const licOver = s => { const e = licEndS(s); return !!e && e < TODAY_S; };

/* 後台 → 營業員課程（秘書開場次、看報名名單） */
function adLic() {
  const ss = licSorted();
  const row = s => {
    const n = (s.signups || []).length;
    return `<tr>
      <td class="nw"><b>${esc(s.title)}</b>${s.place ? `<small class="mute"><br>${esc(s.place)}</small>` : ''}<small class="mute"><br>${esc(licCoLabel(s))}</small></td>
      <td style="min-width:13em">${licDays(s)}<small class="mute"><br>每日 ${esc(s.start)}–${esc(s.end)}</small>${licExam(s) ? `<small class="t-hot"><br>考試 ${esc(licExam(s))}</small>` : '<small class="mute"><br>考試未定</small>'}</td>
      <td class="num ${licFull(s) ? 't-hot' : ''}">${n}${s.cap > 0 ? ` / ${s.cap}` : ''}</td>
      <td style="font-size:14px">${n ? (s.signups).map(id => licRegOf(s, id) ? esc(uName(id)) : `<span class="t-hot" title="還沒填報名資料">${esc(uName(id))}⚠</span>`).join('、') : '<span class="mute">還沒有人報名</span>'}</td>
      <td class="nw">${n ? `<button class="btn sm" data-act="licRegs" data-id="${s.id}">報名資料</button>` : ''}<button class="btn sm ghost" data-act="licAddPpl" data-id="${s.id}">代為報名</button><button class="btn sm ghost" data-act="licEdit" data-id="${s.id}">編輯</button><button class="btn sm ghost danger" data-act="licDel" data-id="${s.id}">刪除</button></td>
    </tr>`;
  };

  /* 考完的場次收進月份子夾，預設收起來 —— 一年下來會累積幾十場，
     全部攤在同一張表上會把正在進行的那幾場淹掉。 */
  const live = ss.filter(x => !licOver(x));
  const over = ss.filter(licOver).sort((a, b) => licEndS(b).localeCompare(licEndS(a)));
  const mons = [];
  over.forEach(x => {
    const m = licEndS(x).slice(0, 7);
    const last = mons[mons.length - 1];
    if (last && last.m === m) last.list.push(x); else mons.push({ m, list: [x] });
  });

  const rows = live.map(row).join('')
    + mons.map(({ m, list }) => {
      const k = 'lm' + m, open = !!UI.open[k];
      return `<tr class="grp"><td colspan="5"><button class="exp" data-act="rowOpen" data-k="${k}" aria-expanded="${open}">${open ? '−' : '+'} ${esc(mLabel(m))}</button><span class="mute" style="font-size:13px"> 已結束 ${list.length} 場・報名 ${list.reduce((a, x) => a + (x.signups || []).length, 0)} 人次</span></td></tr>`
        + (open ? list.map(row).join('') : '');
    }).join('');

  return `<p class="mute" style="font-size:14px;margin-bottom:12px">開出營業員證照課的場次，學員會在「課程教材 → 營業員課程」看到並自己報名。${over.length ? `<br>考試日期已經過的場次會收進下面的月份裡，點開還是看得到報名資料。` : ''}</p>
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
/* 秘書代為報名。
   ⚠️ 2026-12-28。報名名單整批被同步刪掉過一次，雲端與本機備份都救不回來。
      讓秘書至少能把「誰報了哪一場」填回去 —— 填回去之後，報名者那一欄會用
      ⚠ 標出誰還沒有報名表，只要追那幾個人補，不必整批重來。
      身分證字號那些還是本人自己填，這裡不代填也不該代填。 */
ACT.licAddPpl = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  const on = new Set(s.signups || []);
  const all = studentsOf().filter(u => !on.has(u.id));
  const ok = all.filter(u => licOpenTo(s, u));
  const no = all.length - ok.length;
  if (!ok.length) {
    return modal('代為報名', `<p class="mute">${all.length ? `這一場限定${esc(licCoLabel(s))}，沒有其他可以報名的學員。` : '所有學員都已經報名了。'}</p>
      <div class="foot"><button type="button" class="btn" data-act="closeModal">關閉</button></div>`);
  }
  const byCo = [];
  ok.forEach(u => {
    const k = u.cohort || '';
    const g = byCo.find(x => x.k === k);
    if (g) g.list.push(u); else byCo.push({ k, list: [u] });
  });
  modal(`代為報名「${s.title}」`, `<form data-form="licAddPpl" style="display:grid;gap:12px">
    <input type="hidden" name="id" value="${esc(s.id)}">
    <p class="mute" style="font-size:14px;margin:0">${esc(licDays(s))}${s.cap > 0 ? `・名額 ${s.cap} 人，已報 ${(s.signups || []).length} 人` : ''}。
    <br>勾起來的人會直接列進報名名單，但<b>報名表要本人自己填</b> —— 名單上會標 ⚠ 提醒你去追。${no ? `<br><span class="mute">另有 ${no} 位非本梯的學員沒有列出（這一場限定${esc(licCoLabel(s))}）。</span>` : ''}</p>
    ${byCo.map(g => `<div class="f"><label>${esc(coName(g.k) || '未分梯')}</label>
      <div class="row" style="gap:10px 16px;flex-wrap:wrap;margin-top:4px">${g.list.map(u => `<label class="opt" style="display:inline-flex;align-items:center;gap:5px;font-size:14px"><input type="checkbox" name="u-${esc(u.id)}"> ${esc(u.name)}<small class="mute">${esc(u.id)}</small></label>`).join('')}</div></div>`).join('')}
    <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">加入名單</button></div></form>`);
};
FORMS.licAddPpl = f => {
  const s = DB.lic.find(x => x.id === f.id.value); if (!s) return toast('找不到這個場次');
  const pick = studentsOf().filter(u => f['u-' + u.id]?.checked).map(u => u.id);
  if (!pick.length) return toast('還沒有勾選任何人');
  s.signups = s.signups || [];
  pick.forEach(id => {
    if (!s.signups.includes(id)) s.signups.push(id);
    SYNC.undrop('signups', s.id + '\u0000' + id);   // 舊的取消意圖作廢
  });
  if (s.cap > 0 && s.signups.length > s.cap) toast(`已超過名額（${s.signups.length}/${s.cap}），不會擋人，但學員端不再開放報名`);
  save(); closeModal(); render();
  toast(`已把 ${pick.length} 位加進名單，記得請他們補報名表`);
};
ACT.licDel = async el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  const n = (s.signups || []).length;
  if (!(await askConfirm(`刪除「${esc(s.title)}」（${licDays(s)}）？${n ? `已報名的 <b>${n}</b> 人會一併取消。` : ''}`, '刪除'))) return;
  SYNC.drop('licSessions', s.id);
  DB.lic = DB.lic.filter(x => x.id !== s.id);
  save(); render(); toast('已刪除');
};
/* 後台 → 看某一場的報名資料。要送件給協會，所以能整表複製或下載 CSV。 */
const LIC_COLS = [['name', '姓名'], ['idNo', '身分證字號'], ['birth', '出生（民國）'], ['mobile', '手機'], ['tel', '聯絡電話'], ['email', 'E-mail'], ['addr', '通訊地址'], ['job', '職業']];
const licCell = (r, k) => k === 'birth' ? roc(r.birth) : (r[k] || '');
function licRegRows(s) {
  return (s.signups || []).map(id => ({ id, u: uName(id), r: licRegOf(s, id) }));
}
ACT.licRegs = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  const list = licRegRows(s);
  const body = list.map((x, i) => x.r
    ? `<tr><td class="num mute">${i + 1}</td><td class="nw"><b>${esc(x.u)}</b><small class="mute"> ${esc(x.id)}</small></td>${LIC_COLS.map(([k]) => `<td class="nw">${esc(licCell(x.r, k))}</td>`).join('')}<td class="nw"><button class="btn sm ghost danger" data-act="licKick" data-id="${s.id}" data-u="${esc(x.id)}">取消報名</button></td></tr>`
    : `<tr><td class="num mute">${i + 1}</td><td class="nw"><b>${esc(x.u)}</b><small class="mute"> ${esc(x.id)}</small></td><td colspan="${LIC_COLS.length}" class="t-hot">還沒填報名資料</td><td class="nw"><button class="btn sm ghost danger" data-act="licKick" data-id="${s.id}" data-u="${esc(x.id)}">取消報名</button></td></tr>`).join('');
  modal(`${s.title}・報名資料`, `<p class="mute" style="font-size:14px;margin:0 0 10px">${esc(licDays(s))}・共 ${list.length} 人。身分證字號等資料只有院長、秘書、助教看得到。</p>
    <div class="scroll" style="max-height:52vh;overflow:auto"><table class="tbl mid"><thead><tr><th class="num">#</th><th>學員</th>${LIC_COLS.map(([, l]) => `<th class="nw">${l}</th>`).join('')}<th></th></tr></thead><tbody>${body}</tbody></table></div>
    <div class="foot"><button class="btn" data-act="closeModal">關閉</button><button class="btn" data-act="licRegCopy" data-id="${s.id}">複製成文字</button><button class="btn pri" data-act="licRegCsv" data-id="${s.id}">下載 CSV</button></div>`, { wide: true });
};
/* 學員自己退不掉，所以這裡是唯一的出口 */
ACT.licKick = async el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  const uid = el.dataset.u;
  if (!(await askConfirm(`取消 <b>${esc(uName(uid))}</b> 在「${esc(s.title)}」的報名？<br>他填的報名資料也會一起刪掉。`, '取消報名'))) return;
  SYNC.drop('signups', s.id + '\u0000' + uid);   // 真的按過取消，才准刪雲端那一列
  s.signups = (s.signups || []).filter(x => x !== uid);
  if (s.reg) delete s.reg[uid];
  save(); closeModal(); render(); toast(`已取消 ${uName(uid)} 的報名`);
};

ACT.licRegCopy = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  const t = licRegRows(s).map((x, i) => x.r
    ? `${i + 1}. ${x.u}　${LIC_COLS.map(([k, l]) => `${l} ${licCell(x.r, k)}`).join('　')}`
    : `${i + 1}. ${x.u}　（還沒填報名資料）`).join('\n');
  copyText(`【${s.title}】${licDays(s)}\n報名資料 ${licRegRows(s).length} 人\n\n${t}`);
};
ACT.licRegCsv = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  const rows = [['編號', '學員', ...LIC_COLS.map(c => c[1])],
  ...licRegRows(s).map(x => [x.id, x.u, ...LIC_COLS.map(([k]) => x.r ? licCell(x.r, k) : '')])];
  saveText(`${s.title}_報名資料_${s.date}.csv`, toCSV(rows));
};

ACT.licCopyAll = () => {
  const t = licSorted().map(s => `【${s.title}】${licDays(s)} 每日 ${s.start}–${s.end}${s.place ? '｜' + s.place : ''}${licExam(s) ? '\n考試 ' + licExam(s) : ''}\n報名 ${(s.signups || []).length}${s.cap > 0 ? '/' + s.cap : ''} 人：${(s.signups || []).map(uName).join('、') || '（無）'}`).join('\n\n');
  copyText('營業員課程報名總表\n\n' + t);
};

/* 學員端：課程教材 → 營業員課程 */
function vLic() {
  const stu = isStu(ME);
  const ss = stu ? licSorted().filter(s => !licOver(s) || (s.signups || []).includes(ME.id)) : licSorted();                       // 幹部是開課的人，不報名，只看名單
  const mine = ss.filter(s => (s.signups || []).includes(ME.id));
  if (!ss.length) return `<p class="mute">${stu ? '秘書還沒開放營業員課程的報名場次。' : '還沒有場次。到「後台管理 → 營業員課程」新增。'}</p>`;
  if (!stu) return `<p class="mute" style="font-size:14px;margin-bottom:12px">以下是學員看到的報名狀況。要新增或修改場次請到「後台管理 → 營業員課程」。</p>
   <div class="grid2" style="align-items:start">${ss.map(s => `<section class="card">
      <b style="font-size:16px">${esc(s.title)}</b>
      <div class="mute" style="font-size:14px;margin-top:4px">${licDays(s)}・每日 ${esc(s.start)}–${esc(s.end)}${s.place ? '<br>' + esc(s.place) : ''}<br>考試 ${licExam(s) ? esc(licExam(s)) : '日期未定'}</div>
      <div style="font-size:14px;margin-top:10px">已報名 <b>${(s.signups || []).length}</b>${s.cap > 0 ? ` / ${s.cap}` : ' 人'}${(s.signups || []).length ? '：' + s.signups.map(id => esc(uName(id))).join('、') : ''}</div>
    </section>`).join('')}</div>`;

  return `<p class="mute" style="font-size:14px;margin-bottom:12px">${mine.length
    ? `你已報名 <b>${mine.length}</b> 個場次：${mine.map(s => esc(s.title) + '（' + licDaysShort(s) + '）').join('、')}。要改場次或取消，請洽秘書。${(() => {
      const nr = mine.filter(s => !licRegOf(s, ME.id) && !licOver(s));
      return nr.length ? `<br><b class="t-hot">其中 ${nr.length} 個場次還沒填報名表，名冊要靠它送件，請點下面的「填寫報名表」補齊。</b>` : '';
    })()}`
    : '挑一個方便的時段報名。<b>送出後不能自己取消</b>，要調整請洽秘書。'}</p>
   <div class="grid2" style="align-items:start">${ss.map(s => {
    const on = (s.signups || []).includes(ME.id);
    const n = (s.signups || []).length;
    const okCo = licOpenTo(s, ME);
    const over = licOver(s);
    const full = licFull(s) && !on;
    /* 秘書代為報名的人在名單上，卻還沒填報名表。這一格一定要顯眼 ——
       他沒填，名冊就送不出去，而他自己完全不會知道。 */
    const noReg = on && !licRegOf(s, ME.id) && !over;
    return `<section class="card${on ? ' lic-on' : ''}">
      <div class="row" style="justify-content:space-between;align-items:start">
        <div><b style="font-size:16px">${esc(s.title)}</b>
          <div class="mute" style="font-size:14px;margin-top:4px">${licDays(s)}・每日 ${esc(s.start)}–${esc(s.end)}${s.place ? '<br>' + esc(s.place) : ''}<br>${esc(licCoLabel(s))}</div>
          <div style="font-size:14px;margin-top:6px">考試 ${licExam(s) ? `<b>${esc(licExam(s))}</b>` : '<span class="mute">日期未定</span>'}</div>
          ${s.note ? `<div style="font-size:14px;margin-top:6px">${esc(s.note)}</div>` : ''}</div>
        ${over ? '<span class="tag">已結束</span>' : noReg ? '<span class="tag" style="border-color:var(--hot);color:var(--hot);font-weight:700">還沒填報名表</span>' : on ? '<span class="tag ok">已報名</span>' : !okCo ? '<span class="tag">非本梯場次</span>' : full ? '<span class="tag">額滿</span>' : ''}
      </div>
      <div class="row" style="margin-top:12px;justify-content:space-between">
        <span class="mute" style="font-size:14px">已報名 ${n}${s.cap > 0 ? ` / ${s.cap}` : ' 人'}</span>
        <span class="row" style="gap:6px">${on
      ? `<span class="${noReg ? 't-hot' : 'mute'}" style="font-size:13px">${over ? '這一場已經結束' : noReg ? '秘書已經幫你列進名單，請補填報名表' : '要取消請洽秘書'}</span>${over ? '' : `<button class="btn sm ${noReg ? 'pri' : ''}" data-act="licRegEdit" data-id="${s.id}">${noReg ? '填寫報名表' : '修改我的資料'}</button>`}`
      : `<button class="btn sm pri" data-act="licJoin" data-id="${s.id}"${(full || !okCo || over) ? ' disabled' : ''}>${over ? '已結束' : !okCo ? '非本梯' : full ? '已額滿' : '我要報名'}</button>`}</span>
      </div></section>`;
  }).join('')}</div>`;
}

ACT.licJoin = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  s.signups = s.signups || [];
  /* 報名後不讓學員自己退掉：名冊要送協會，退掉會影響場次人數與繳費，
     由秘書統一處理。資料填錯還是可以自己改。 */
  if (s.signups.includes(ME.id)) return toast('已經報名了。要改場次或取消請洽秘書');
  if (licOver(s)) return toast('這一場已經結束了');
  if (!licOpenTo(s, ME)) return toast(`這個場次只開放${licCoLabel(s)}報名`);
  if (licFull(s)) return toast('這個場次已經額滿');
  modal(`報名「${s.title}」`, licRegForm(s));
};
/* 已經報名的人要改填錯的資料 */
ACT.licRegEdit = el => {
  const s = DB.lic.find(x => x.id === el.dataset.id); if (!s) return;
  modal('修改報名資料', licRegForm(s));
};

/* 報名表。欄位照協會紙本的順序，送件時好對。 */
function licRegForm(s) {
  /* 同一個人在別場填過就拿來帶入，不用重打身分證和地址 */
  const prev = licRegOf(s, ME.id)
    || (DB.lic.map(x => licRegOf(x, ME.id)).filter(Boolean).pop())
    || {};
  const job = prev.job || '仲介業';
  return `<form data-form="licReg" style="display:grid;gap:12px">
    <input type="hidden" name="sid" value="${esc(s.id)}">
    <p class="mute" style="font-size:14px;margin:0">${esc(licDays(s))}・每日 ${esc(s.start)}–${esc(s.end)}${licExam(s) ? `<br>考試 ${esc(licExam(s))}` : ''}</p>
    <div class="grid2">
      <label class="f">姓名<input name="name" required value="${esc(prev.name || ME.name)}"></label>
      <label class="f">身分證字號<input name="idNo" required value="${esc(prev.idNo || '')}" placeholder="A123456789" style="text-transform:uppercase"></label>
      <label class="f">出生日期<input type="date" name="birth" required value="${esc(prev.birth || '')}"></label>
      <label class="f">職業<select name="job" required>${LIC_JOBS.map(j => opt(j, j, job)).join('')}</select></label>
      <label class="f">手機<input name="mobile" required inputmode="tel" value="${esc(prev.mobile || '')}" placeholder="0910123456"></label>
      <label class="f">聯絡電話<input name="tel" inputmode="tel" value="${esc(prev.tel || '')}" placeholder="02-12345678（可不填）"></label>
      <label class="f full">E-mail<input type="email" name="email" required value="${esc(prev.email || '')}" placeholder="發送課程通知用"></label>
      <label class="f full">通訊地址<input name="addr" required value="${esc(prev.addr || '')}" placeholder="例如：台北市大安區復興南路一段368號4樓之1"></label>
    </div>
    <p class="mute" style="font-size:13px;margin:-4px 0 0">這些是報名營業員證照課要送給協會的資料，只有你自己和院長、秘書、助教看得到，同梯的人看不到。</p>
    <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">送出報名</button></div></form>`;
}
FORMS.licReg = f => {
  const s = DB.lic.find(x => x.id === f.sid.value); if (!s) return toast('找不到這個場次');
  const idNo = f.idNo.value.trim().toUpperCase();
  if (!idOk(idNo)) return toast('身分證字號格式不對，應該是 1 個英文字母加 9 個數字');
  if (licFull(s) && !(s.signups || []).includes(ME.id)) return toast('不好意思，剛剛已經額滿了');
  const d = {
    name: f.name.value.trim(), idNo, birth: f.birth.value,
    tel: f.tel.value.trim(), mobile: f.mobile.value.trim(), email: f.email.value.trim(),
    addr: f.addr.value.trim(),
    job: f.job.value, at: new Date().toISOString()
  };
  s.reg = s.reg || {};
  s.reg[ME.id] = d;
  s.signups = s.signups || [];
  const isNew = !s.signups.includes(ME.id);
  if (isNew) s.signups.push(ME.id);
  SYNC.undrop('signups', s.id + '\u0000' + ME.id);   // 又報名了，舊的取消意圖作廢
  save(); closeModal(); render();
  toast(isNew ? `已報名「${s.title}」` : '報名資料已更新');
};

/* 獨立一頁，學員從左側欄直接進得來 —— 原本藏在「課程教材」的分頁裡太難找。 */
V.lic = () => {
  const stu = isStu(ME);
  const n = stu ? DB.lic.filter(s => !licOver(s) || (s.signups || []).includes(ME.id)).length : DB.lic.length;
  const mine = stu ? DB.lic.filter(s => (s.signups || []).includes(ME.id)).length : 0;
  const sub = stu
    ? (n ? (mine ? `已報名 ${mine} 個場次。選錯可以取消再重選。` : `共 ${n} 個場次，挑一個方便的時段報名。`) : '秘書還沒開放報名。')
    : `共 ${n} 個場次。要新增或修改請到「後台管理 → 營業員課程」。`;
  return ph('營業員課程', sub) + vLic();
};
