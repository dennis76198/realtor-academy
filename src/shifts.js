/* ========== 排班：共用 ========== */
function timeOpts(sel, from, to) { const o = []; for (let m = toMin(from); m <= toMin(to); m += 30) o.push(opt(fromMin(m), fromMin(m), sel)); return o.join(''); }
function monthGrid(mk, cell) {
  const days = monthDays(mk), lead = (parseYmd(days[0]).getDay() + 6) % 7;
  return `<div class="cal">${['一', '二', '三', '四', '五', '六', '日'].map(w => `<div class="wd">${w}</div>`).join('')}${'<div class="blank"></div>'.repeat(lead)}${days.map(cell).join('')}</div>`;
}
/* 學員自己排得動哪些班。
     本月  ：今天以後隨時可以排、可以改 —— 班還沒上，臨時調整本來就該自己來。
     下個月：每月截止日之前可以排，過了就定稿，要異動找秘書。
   截止日存的是「每月幾號」，不是一個會過期的固定日期。 */
function shiftCutoffDay() {
  const S = DB.settings.shift, n = Number(S.cutoff);
  if (n >= 1 && n <= 31) return n;
  const old = /^\d{4}-\d{2}-(\d{2})$/.exec(S.deadline || '');   // 舊版存的是固定日期
  return old ? Number(old[1]) : 31;
}
/* 本月的截止日落在哪一天。二月沒有 31 號，就收到最後一天。 */
function shiftCutoffDate(mk) { const d = monthDays(mk || CUR_MONTH); return d[Math.min(shiftCutoffDay(), d.length) - 1]; }
const nextMonthOpen = () => TODAY_S <= shiftCutoffDate(CUR_MONTH);
const shiftOpenM = mk => mk === CUR_MONTH || (mk === NEXT_MONTH && nextMonthOpen());
const touchErr = d => d < TODAY_S ? '過去的班不能再改，要異動請找秘書'
  : d.slice(0, 7) === NEXT_MONTH ? `${mLabel(NEXT_MONTH)}的登記已於 ${md(shiftCutoffDate())} 截止，要異動請找秘書`
    : `只能登記本月與${mLabel(NEXT_MONTH)}、今天以後的班`;
/* 院長與秘書預先劃掉的時段（公司會議、教育訓練…）。學員排不進去，
   幹部仍可代排 —— 總會有例外，擋死反而要他們去改設定。 */
const closedList = () => DB.settings.shift.closed || [];
function closedHit(date, st, en) {
  const dow = parseYmd(date).getDay();
  return closedList().find(r => {
    const sameDay = r.rep === 'everyday' || (r.rep === 'date' ? r.date === date : r.rep === 'w' + dow);
    return sameDay && toMin(r.s) < toMin(en) && toMin(r.e) > toMin(st);
  }) || null;
}
const closedWhen = r => r.rep === 'everyday' ? '每天' : r.rep === 'date' ? mdw(r.date) : '每週' + WD[Number(r.rep.slice(1))];
const closedLabel = r => `${closedWhen(r)} ${hm(r.s)}–${hm(r.e)}${r.note ? `（${r.note}）` : ''}`;
/* 院長、秘書可以改任何人的班；學員只能改自己的、本月或下個月、今天以後 */
function canTouchShift(uidv, date) {
  if (can(ME, 'admin')) return true;
  return isStu(ME) && uidv === ME.id && date >= TODAY_S && shiftOpenM(date.slice(0, 7));
}
const clashOf = (uidv, date, st, en, skip) => DB.shifts.find(s => s.id !== skip && s.uid === uidv && s.date === date && toMin(s.start) < toMin(en) && toMin(s.end) > toMin(st));
function shiftModal(o) {
  const S = DB.settings.shift, s = o.id ? DB.shifts.find(x => x.id === o.id) : null;
  if (s && !canTouchShift(s.uid, s.date)) return toast(touchErr(s.date));
  const boss = can(ME, 'admin');
  const date = s ? s.date : o.date, who = s ? s.uid : (isStu(ME) ? ME.id : '');
  const days = monthDays(date.slice(0, 7)).filter(d => boss || d >= TODAY_S);
  const co0 = (who && IX.u.get(who)?.cohort) || UI.bd?.co || latestCohort();
  const whoF = boss ? `<label class="f">梯次<select name="co" id="msC" data-chg="msCo">${DB.cohorts.slice().reverse().map(c => opt(c.id, c.name, co0)).join('')}</select></label><label class="f">學員<select name="uid" id="msU" required>${stuOptions(co0, who)}</select></label>` : `<input type="hidden" name="uid" value="${esc(who)}">`;
  modal(s ? '修改排班' : '登記排班', `<form data-form="shiftEdit" style="display:grid;gap:12px"><input type="hidden" name="id" value="${esc(s?.id || '')}">
   ${s && boss && s.uid !== ME.id ? `<p class="mute" style="font-size:14px">正在修改 <b style="color:var(--ink)">${esc(uName(s.uid))}</b> 的班。</p>` : ''}
   <div class="grid2">${whoF}
    <label class="f full">日期<select name="date" id="msD">${days.map(d => opt(d, mdw(d), date)).join('')}</select></label>
    <div class="pres full">${S.blocks.map(b => { const x = boss ? null : closedHit(date, b[0], b[1]); return `<button type="button" class="chip${x ? ' shut' : ''}" data-act="preset" data-s="${b[0]}" data-e="${b[1]}"${x ? ` disabled title="不開放：${esc(closedLabel(x))}"` : ''}>${x ? '🚫 ' : ''}${hm(b[0])}–${hm(b[1])}</button>`; }).join('')}<button type="button" class="chip" data-act="preset" data-s="${S.from}" data-e="${S.to}">全天</button></div>
    ${(() => { const rs = closedList().filter(r => r.rep === 'everyday' || (r.rep === 'date' ? r.date === date : r.rep === 'w' + parseYmd(date).getDay())); return rs.length ? `<p class="mute full" style="font-size:13px;margin:-4px 0 0">${mdw(date)} 不開放：${rs.map(r => esc(`${hm(r.s)}–${hm(r.e)}${r.note ? '（' + r.note + '）' : ''}`)).join('、')}</p>` : ''; })()}
    <label class="f">開始<select name="start" id="msS">${timeOpts(s ? s.start : o.start, S.from, S.to)}</select></label>
    <label class="f">結束<select name="end" id="msE">${timeOpts(s ? s.end : o.end, S.from, S.to)}</select></label>
    ${s ? '' : '<label class="ck full"><input type="checkbox" name="rep">這個月每週同一天都套用</label>'}</div>
   <div class="foot">${s ? `<button type="button" class="btn ghost danger" style="margin-right:auto" data-act="delShift" data-id="${s.id}">刪除這段班</button>` : ''}<button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">${s ? '儲存修改' : '登記'}</button></div></form>`);
}
function stuOptions(co, sel) {
  const groups = leadersOf(co).map(l => [l.groupName, studentsOf({ leader: l.id })]);
  const un = studentsOf({ cohort: co }).filter(u => !u.leaderId); if (un.length) groups.push(['未分組', un]);
  return opt('', groups.length ? '請選擇學員' : '這一梯還沒有學員', sel) + groups.map(([g, m]) => `<optgroup label="${esc(g)}">${m.slice().sort((x, y) => (y.isLeader ? 1 : 0) - (x.isLeader ? 1 : 0) || x.name.localeCompare(y.name)).map(u => opt(u.id, u.name + (u.isLeader ? '（組長）' : ''), sel)).join('')}</optgroup>`).join('');
}
CHG.msCo = el => { const u = $('#msU'); u.innerHTML = stuOptions(el.value, ''); u.focus(); };
ACT.editShift = el => shiftModal({ id: el.dataset.id });
ACT.addShiftAt = el => {
  const b = closedHit(el.dataset.d, el.dataset.s, el.dataset.e);
  if (b && !can(ME, 'admin')) return toast(`這段時間不開放排班：${closedLabel(b)}`);
  shiftModal({ date: el.dataset.d, start: el.dataset.s, end: el.dataset.e });
};
ACT.preset = el => { const f = el.closest('form'); f.start.value = el.dataset.s; f.end.value = el.dataset.e; };
ACT.delShift = async el => {
  const s = DB.shifts.find(x => x.id === el.dataset.id); if (!s) return;
  if (!canTouchShift(s.uid, s.date)) return toast(touchErr(s.date));
  const mine = s.uid === ME.id;
  if (!(await askConfirm(`刪除${mine ? '' : ` ${esc(uName(s.uid))} 的`} ${mdw(s.date)} ${s.start}–${s.end} 這段班？`, '刪除'))) return;
  SYNC.drop('shifts', s.id);
  DB.shifts = DB.shifts.filter(x => x !== s); save(); render(); toast('已刪除這段班');
};
FORMS.shiftEdit = f => {
  const id = f.id.value, who = f.uid.value, d = f.date.value, st = f.start.value, en = f.end.value;
  if (!who) return toast('請選擇學員');
  if (toMin(en) <= toMin(st)) return toast('結束時間要晚於開始時間');
  if (!canTouchShift(who, d)) return toast(touchErr(d));
  const blocked = closedHit(d, st, en);
  if (blocked && !can(ME, 'admin')) return toast(`這段時間不開放排班：${closedLabel(blocked)}`);
  if (id) {
    const s = DB.shifts.find(x => x.id === id); if (!s) return;
    const c = clashOf(who, d, st, en, id); if (c) return toast(`和同一天已登記的 ${c.start}–${c.end} 重疊`);
    Object.assign(s, { uid: who, date: d, start: st, end: en });
    save(); closeModal(); render(); toast(`已改成 ${mdw(d)} ${st}–${en}`); return;
  }
  const dow = parseYmd(d).getDay();
  const dates = f.rep && f.rep.checked ? monthDays(d.slice(0, 7)).filter(x => parseYmd(x).getDay() === dow && canTouchShift(who, x)) : [d];
  if (dates.length === 1) { const c = clashOf(who, d, st, en); if (c) return toast(`和同一天已登記的 ${c.start}–${c.end} 重疊`); }
  let add = 0, skip = 0, shut = 0;
  dates.forEach(x => {
    if (closedHit(x, st, en) && !can(ME, 'admin')) { shut++; return; }
    if (clashOf(who, x, st, en)) { skip++; return; }
    DB.shifts.push({ id: uid('s'), uid: who, date: x, start: st, end: en }); add++;
  });
  save(); closeModal(); render();
  toast(`已登記 ${add} 天${skip ? `，${skip} 天重疊略過` : ''}${shut ? `，${shut} 天不開放排班` : ''}`);
};

/* ========== 排班登記（學員的月曆） ========== */
V.shifts = () => {
  const S = DB.settings.shift;
  const shut = closedList();
  const mk = UI.shM || CUR_MONTH;
  const open = shiftOpenM(mk);
  const mine = DB.shifts.filter(s => s.uid === ME.id && s.date.startsWith(mk)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const tot = mine.reduce((t, s) => t + hrs(s), 0);
  const sel = UI.shDay && UI.shDay.startsWith(mk) ? UI.shDay : null;
  const months = [CUR_MONTH, NEXT_MONTH];
  const cell = d => {
    const ms = mine.filter(s => s.date === d), others = new Set(DB.shifts.filter(s => s.date === d && s.uid !== ME.id).map(s => s.uid)).size;
    const dow = parseYmd(d).getDay();
    const rs = shut.filter(r => r.rep === 'everyday' || (r.rep === 'date' ? r.date === d : r.rep === 'w' + dow));
    return `<button class="day${d === sel ? ' on' : ''}${dow === 0 || dow === 6 ? ' we' : ''}${d < TODAY_S ? ' past' : ''}${rs.length ? ' shut' : ''}" data-act="pickDay" data-d="${d}" title="${rs.length ? esc('不開放：' + rs.map(r => hm(r.s) + '–' + hm(r.e)).join('、')) : ''}" aria-label="${mdw(d)}，我登記 ${ms.length} 段，其他 ${others} 人${rs.length ? '，有不開放的時段' : ''}"><span class="dn">${parseYmd(d).getDate()}</span>${ms.map(s => `<span class="mine">${hm(s.start)}–${hm(s.end)}</span>`).join('')}${rs.length ? `<span class="shutm">🚫 ${rs.map(r => hm(r.s) + '–' + hm(r.e)).join('、')}</span>` : ''}${others ? `<span class="oth">另 ${others} 人</span>` : ''}</button>`;
  };
  const slotBtns = s => canTouchShift(ME.id, s.date) ? `<button class="btn sm ghost" data-act="editShift" data-id="${s.id}">修改</button><button class="btn sm ghost danger" data-act="delShift" data-id="${s.id}">刪除</button>` : '';
  let panel;
  /* 「這個月只能查看」等於什麼都沒說 —— 使用者不知道是還沒開放、已經截止，
     還是系統壞了。把截止在哪一天、該找誰，直接寫在上面。 */
  const whyShut = () => can(ME, 'admin')
    ? `${mLabel(mk)}的登記已於 ${md(shiftCutoffDate())} 截止，學員改不動了。你是幹部，還是可以代排。`
    : `${mLabel(mk)}的登記已於 ${md(shiftCutoffDate())} 截止，要異動請找秘書。這裡可以看別人排了哪些班。`;
  if (!sel) panel = `<div class="card"><b>${open ? '點日期來登記' : mLabel(mk)}</b><p class="mute" style="font-size:14px;margin-top:6px">${open ? '選一天，挑幾點到幾點來上班。可以一次套用到這個月每週的同一天；登記過的班可以再修改或刪除。' : whyShut()}</p></div>`;
  else {
    const ds = mine.filter(s => s.date === sel), dow = parseYmd(sel).getDay(), addable = canTouchShift(ME.id, sel);
    const who = DB.shifts.filter(s => s.date === sel && s.uid !== ME.id).sort((a, b) => a.start.localeCompare(b.start));
    panel = `<div class="card"><h3 style="font:700 20px/1.2 'Noto Serif TC',serif">${mdw(sel)}</h3>
     <div style="margin-top:8px">${ds.map(s => { const x = closedHit(s.date, s.start, s.end); return `<div class="slot"><b class="nw">${s.start}–${s.end}</b><span class="mute">${hrs(s)} 小時</span>${x ? `<span class="tag hot" title="${esc(closedLabel(x))}">不開放・請改掉</span>` : ''}<span style="margin-left:auto;display:flex;gap:4px">${slotBtns(s)}</span></div>`; }).join('') || '<p class="mute" style="font-size:14px">這天還沒登記</p>'}</div>
     ${addable ? `<form data-form="shift" style="display:grid;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)"><input type="hidden" name="date" value="${sel}">
      <div class="pres">${S.blocks.map(b => { const x = can(ME, 'admin') ? null : closedHit(sel, b[0], b[1]); return `<button type="button" class="chip${x ? ' shut' : ''}" data-act="preset" data-s="${b[0]}" data-e="${b[1]}"${x ? ` disabled title="不開放：${esc(closedLabel(x))}"` : ''}>${x ? '🚫 ' : ''}${hm(b[0])}–${hm(b[1])}</button>`; }).join('')}${(() => { const x = can(ME, 'admin') ? null : closedHit(sel, S.from, S.to); return `<button type="button" class="chip${x ? ' shut' : ''}" data-act="preset" data-s="${S.from}" data-e="${S.to}"${x ? ' disabled title="這天有不開放的時段"' : ''}>${x ? '🚫 ' : ''}全天</button>`; })()}</div>
      <div class="grid2"><label class="f">開始<select name="start" id="shS">${timeOpts('13:00', S.from, S.to)}</select></label><label class="f">結束<select name="end" id="shE">${timeOpts('18:00', S.from, S.to)}</select></label></div>
      <label class="ck"><input type="checkbox" name="rep">${mLabel(mk)}每週${WD[dow]}都套用</label>
      <button class="btn pri">加入這段班</button></form>` : ''}
     <div class="subh" style="margin-top:16px">這天其他人 <span class="mute">${new Set(who.map(s => s.uid)).size} 人</span></div>
     <div style="font-size:14px;margin-top:4px">${who.map(s => `<div class="slot"><span class="nw">${s.start}–${s.end}</span><span>${esc(uName(s.uid))}</span></div>`).join('') || '<span class="mute">目前沒有人</span>'}</div></div>`;
  }
  return ph('排班登記', `本月與${mLabel(NEXT_MONTH)}都可以登記${nextMonthOpen() ? `，${mLabel(NEXT_MONTH)}的班 ${mdw(shiftCutoffDate())} 截止` : `（${mLabel(NEXT_MONTH)}已截止）`}。你在${mLabel(mk)}登記了 ${mine.length} 段，共 ${tot} 小時。`, `<a class="btn sm" href="#board">${ico('board')}看排班大總表</a>`)
    + chips(months.map(m => [m, mLabel(m), m === CUR_MONTH ? '本月' : nextMonthOpen() ? '下個月・開放登記' : '下個月・已截止']), mk, 'shM')
    /* 先把排不進去的時段講清楚，比讓人按下去才跳錯誤好 */
    + (shut.length ? `<div class="robar" style="border-left-color:var(--hot)">🚫 <b>不開放排班的時段</b>：${shut.map(r => esc(closedLabel(r))).join('、')}</div>` : '')
    + `<div class="shl" style="margin-top:8px"><div>${monthGrid(mk, cell)}</div><div class="dayp">${panel}</div></div>`
    + `<h3 class="h3">我的${mLabel(mk)}班表 <span class="mute">${mine.length} 段・${tot} 小時</span></h3>${mine.length ? `<div class="scroll"><table class="tbl mid"><thead><tr><th>日期</th><th>時段</th><th class="num">時數</th><th></th></tr></thead><tbody>${mine.map(s => `<tr><td class="nw">${mdw(s.date)}</td><td class="nw">${s.start}–${s.end}</td><td class="num">${hrs(s)}</td><td class="nw" style="text-align:right">${slotBtns(s)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">還沒登記任何班</div>'}`;
};
ACT.shM = el => { UI.shM = el.dataset.v; UI.shDay = null; render(); };
ACT.pickDay = el => { UI.shDay = el.dataset.d; render(); if (innerWidth < 900) $('.dayp')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
FORMS.shift = f => {
  const st = f.start.value, en = f.end.value, d0 = f.date.value;
  if (toMin(en) <= toMin(st)) return toast('結束時間要晚於開始時間');
  if (!canTouchShift(ME.id, d0)) return toast('登記已截止，需要異動請找秘書');
  const boss = can(ME, 'admin');
  const b0 = closedHit(d0, st, en);
  if (b0 && !boss) return toast(`這段時間不開放排班：${closedLabel(b0)}`);
  const dates = f.rep.checked ? monthDays(d0.slice(0, 7)).filter(d => parseYmd(d).getDay() === parseYmd(d0).getDay() && canTouchShift(ME.id, d)) : [d0];
  let add = 0, skip = 0, shut = 0;
  dates.forEach(d => {
    if (!boss && closedHit(d, st, en)) { shut++; return; }
    if (clashOf(ME.id, d, st, en)) { skip++; return; }
    DB.shifts.push({ id: uid('s'), uid: ME.id, date: d, start: st, end: en }); add++;
  });
  save(); render();
  toast(add ? `已登記 ${add} 天${skip ? `，${skip} 天重疊略過` : ''}${shut ? `，${shut} 天不開放排班` : ''}`
    : shut ? '這幾天都不開放排班' : '這個時段和你已登記的班重疊');
};

/* ========== 排班大總表（全員可看；學員改自己的，院長、秘書改任何人的） ========== */
function boardData(B) {
  const S = DB.settings.shift;
  const ss = DB.shifts.filter(s => s.date.startsWith(B.m) && (!B.co || IX.u.get(s.uid)?.cohort === B.co) && IX.u.get(s.uid));
  return { S, ss, days: monthDays(B.m) };
}
function boardTable(B, forExport) {
  const { S, ss, days } = boardData(B);
  const chip = (s, label) => {
    if (forExport) return label;
    const me = s.uid === ME.id;
    if (canTouchShift(s.uid, s.date)) return `<button class="who${me ? ' me' : ''}" data-act="editShift" data-id="${s.id}" aria-label="修改 ${esc(uName(s.uid))} ${mdw(s.date)} ${s.start}–${s.end}">${label}</button>`;
    return me ? `<span class="who me">${label}</span>` : label;
  };
  if (B.view === 'person') {
    const by = new Map(); ss.forEach(s => { if (!by.has(s.uid)) by.set(s.uid, []); by.get(s.uid).push(s); });
    const rows = [...by.entries()].map(([id, a]) => ({ u: IX.u.get(id), a: a.sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start)) })).sort((x, y) => (y.u.id === ME.id) - (x.u.id === ME.id) || x.u.cohort.localeCompare(y.u.cohort) || grpName(x.u).localeCompare(grpName(y.u)) || x.u.name.localeCompare(y.u.name));
    return `<table class="tbl board person"><thead><tr><th>姓名</th><th>梯次・小組</th><th class="num">天數</th><th class="num">時數</th><th>登記時段</th></tr></thead><tbody>${rows.map(({ u, a }) => `<tr data-brk><td class="nw"><b>${esc(u.name)}</b>${!forExport && u.id === ME.id ? ' <span class="tag red">我</span>' : ''}</td><td class="nw">${esc(coName(u.cohort))}・${esc(grpName(u))}</td><td class="num">${new Set(a.map(s => s.date)).size}</td><td class="num">${a.reduce((t, s) => t + hrs(s), 0)}</td><td>${a.map(s => chip(s, `${md(s.date)} ${hm(s.start)}–${hm(s.end)}`)).join('、')}</td></tr>`).join('')}</tbody></table>`;
  }
  const boss = can(ME, 'admin');
  const rows = days.map(d => {
    const dow = parseYmd(d).getDay(), we = dow === 0 || dow === 6;
    const dayN = new Set();
    const cells = S.blocks.map(([bs, be]) => {
      const on = ss.filter(s => s.date === d && toMin(s.start) < toMin(be) && toMin(s.end) > toMin(bs)).sort((a, b) => (b.uid === ME.id) - (a.uid === ME.id) || uName(a.uid).localeCompare(uName(b.uid)));
      on.forEach(s => dayN.add(s.uid));
      const n = on.length, c = n >= 7 ? 'c3' : n >= 4 ? 'c2' : n >= 1 ? 'c1' : '';
      /* 院長與秘書劃掉的時段。學員排不進去，所以直接標出來，不要讓人點了才知道。 */
      const bk = closedHit(d, bs, be);
      const addable = !forExport && (boss || (canTouchShift(ME.id, d) && !on.some(s => s.uid === ME.id) && !bk));
      const names = on.map(s => { const part = toMin(s.start) > toMin(bs) || toMin(s.end) < toMin(be); return chip(s, `${esc(uName(s.uid))}${part ? `<span class="pt">（${hm(s.start)}–${hm(s.end)}）</span>` : ''}`); }).join('、');
      return `<td class="${c}${bk ? ' shut' : ''}"${bk ? ` title="不開放排班：${esc(closedLabel(bk))}"` : ''}>${bk ? `<span class="shutx">🚫 不開放${bk.note ? `・${esc(bk.note)}` : ''}</span>` : ''}${n ? `<span class="cn">${n}</span>` : (addable || bk ? '' : '<span class="pt">—</span>')}${names}${addable ? `<button class="addc" data-act="addShiftAt" data-d="${d}" data-s="${bs}" data-e="${be}" aria-label="登記 ${mdw(d)} ${bs}–${be}">＋</button>` : ''}</td>`;
    }).join('');
    return `<tr data-brk class="${we ? 'we' : ''}"><td class="dcell">${md(d)}（${WD[dow]}）</td>${cells}<td class="num">${dayN.size}</td></tr>`;
  }).join('');
  return `<table class="tbl board"><thead><tr><th>日期</th>${S.blocks.map(b => `<th>${b[0]}–${b[1]}</th>`).join('')}<th class="num">當天人數</th></tr></thead><tbody>${rows}</tbody></table>`;
}
V.board = () => {
  const staff = can(ME, 'board'), boss = can(ME, 'admin'), stu = isStu(ME);
  const B = UI.bd || (UI.bd = { m: CUR_MONTH, co: '', view: 'slot' });
  const months = [...new Set([CUR_MONTH, NEXT_MONTH, ...DB.shifts.map(s => s.date.slice(0, 7))])].sort().reverse();
  const { ss } = boardData(B);
  const ppl = new Set(ss.map(s => s.uid)), tot = ss.reduce((t, s) => t + hrs(s), 0);
  const eligible = studentsOf(B.co ? { cohort: B.co } : {}).filter(u => u.leaderId);
  const missing = eligible.filter(u => !ppl.has(u.id));
  const myS = stu ? DB.shifts.filter(s => s.uid === ME.id && s.date.startsWith(B.m)) : [];
  const editable = shiftOpenM(B.m);
  let how = '';
  if (stu) how = editable
    ? `點格子裡的「＋」登記；點紅底的自己可以修改時間或刪除。${B.m === NEXT_MONTH ? `${mLabel(B.m)}的班 ${md(shiftCutoffDate())} 截止，之後要異動請找秘書。` : '本月今天以後的班都可以自己調整。'}`
    : B.m === NEXT_MONTH ? `${mLabel(B.m)}登記已於 ${md(shiftCutoffDate())} 截止，要異動請找秘書。` : '這個月只能查看。';
  else if (boss) how = '院長、秘書可以點任何人的名字修改或刪除，也可以用「＋」幫學員登記。';
  return ph('排班大總表', `${mLabel(B.m)}・${B.co ? coName(B.co) : '全部梯次'}・已登記 ${ppl.size} 人、共 ${nf(tot)} 小時${B.m === NEXT_MONTH && nextMonthOpen() ? `・登記 ${md(shiftCutoffDate())} 截止` : ''}`, `<button class="btn sm pri" data-act="bdPng">${ico('img')}下載圖檔</button><button class="btn sm" data-act="bdPdf">${ico('doc')}下載 PDF</button>`)
    + (how ? `<div class="panel" style="margin-bottom:14px;font-size:14.5px;display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center">${stu ? `<b>你在${mLabel(B.m)}登記了 ${myS.length} 段、${myS.reduce((t, s) => t + hrs(s), 0)} 小時</b>` : ''}<span>${how}</span></div>` : '')
    + `<div class="row" style="margin-bottom:12px"><select id="bdM" data-chg="bd" data-k="m" aria-label="月份">${months.map(m => opt(m, mLabel(m) + (m === CUR_MONTH ? '（本月）' : m === NEXT_MONTH ? '（下個月）' : ''), B.m)).join('')}</select>
      <select id="bdCo" data-chg="bd" data-k="co" aria-label="梯次">${opt('', '全部梯次', B.co)}${DB.cohorts.map(c => opt(c.id, c.name, B.co)).join('')}</select></div>`
    + `<div class="tabs" role="tablist"><button class="${B.view === 'slot' ? 'on' : ''}" data-act="bdView" data-v="slot">依時段</button><button class="${B.view === 'person' ? 'on' : ''}" data-act="bdView" data-v="person">依人員</button></div>`
    + (B.view === 'slot' ? `<div class="legend" style="margin:-6px 0 10px"><span><i style="background:var(--h1)"></i>1–3 人</span><span><i style="background:var(--h2)"></i>4–6 人</span><span><i style="background:var(--h3)"></i>7 人以上</span>${stu ? '<span><i style="background:var(--band)"></i>你自己</span>' : ''}<span><i style="background:var(--redbg);border:1px solid var(--hot)"></i>不開放排班</span><span class="mute">括號是只上部分時段</span></div>` : '')
    + `<div class="scroll">${boardTable(B)}</div>`
    + (staff && (B.m === CUR_MONTH || B.m === NEXT_MONTH) ? `<h3 class="h3">還沒登記的學員 <span class="mute">${missing.length} 人</span></h3><div class="row">${missing.map(u => `<span class="tag">${esc(u.name)}・${esc(coName(u.cohort))}</span>`).join('') || '<span class="mute">全部都登記了</span>'}</div>${missing.length ? `<div style="margin-top:10px"><button class="btn sm" data-act="copyMissing">${ico('copy')}複製提醒名單</button></div>` : ''}` : '');
};
CHG.bd = el => { UI.bd[el.dataset.k] = el.value; render(); };
ACT.bdView = el => { UI.bd.view = el.dataset.v; render(); };
ACT.copyMissing = () => {
  const B = UI.bd, { ss } = boardData(B), ppl = new Set(ss.map(s => s.uid));
  const miss = studentsOf(B.co ? { cohort: B.co } : {}).filter(u => u.leaderId && !ppl.has(u.id));
  copyText(`提醒：${mLabel(B.m)}排班登記${B.m === NEXT_MONTH && nextMonthOpen() ? ` ${mdw(shiftCutoffDate())} 截止` : ''}，還沒登記的同學請盡快到系統「排班大總表」完成：\n${miss.map(u => u.name).join('、')}`);
};
function bdNode() {
  const B = UI.bd, { ss } = boardData(B), ppl = new Set(ss.map(s => s.uid)), tot = ss.reduce((t, s) => t + hrs(s), 0);
  return stage(`<div class="ex" style="width:${B.view === 'slot' ? 1400 : 1180}px"><div class="xh"><div><h1>未來仲介研究所-房仲實戰學院・${mLabel(B.m)}排班大總表</h1><p>${B.co ? esc(coName(B.co)) : '全部梯次'}・${B.view === 'slot' ? '依時段' : '依人員'}・${ppl.size} 人、共 ${nf(tot)} 小時</p></div><p>產出時間 ${fmtAt(new Date().toISOString())}</p></div>${boardTable(B, true)}</div>`);
}
ACT.bdPng = () => runExport(async () => toPNG(bdNode(), `排班總表_${UI.bd.m}${UI.bd.co ? '_' + coName(UI.bd.co) : ''}.png`, 1.5));
ACT.bdPdf = () => runExport(async () => toPDF(bdNode(), `排班總表_${UI.bd.m}${UI.bd.co ? '_' + coName(UI.bd.co) : ''}.pdf`, 'l'));
