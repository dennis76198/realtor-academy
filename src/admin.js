/* ========== 後台管理 ========== */
V.admin = () => {
  const ro = !can(ME, 'admin');          // 助教：看得到，改不了
  const tab = UI.adTab || 'people';
  const T = [['people', '人員與角色'], ['cohorts', '梯次與分組'], ['hr', '人事檢核'], ['lic', '營業員課程'], ['shift', '排班設定'], ['exam', '考核'], ['perm', '權限說明'], ['data', '示範資料']]
    .filter(([k]) => !(ro && k === 'data'));   // 清空／重設示範資料不給唯讀的人看到
  const body = ({ people: adPeople, cohorts: adCohorts, hr: adHr, lic: adLic, shift: adShift, exam: adExam, perm: adPerm, data: adData }[tab] || adPeople)();
  return ph('後台管理', ro
    ? '可以查看梯次、分組、人事檢核與報名狀況。修改要請院長或秘書處理。'
    : '設定人員身分、組長、梯次與排班規則。院長與秘書可以使用。')
    + `<div class="tabs" role="tablist">${T.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="adTab" data-v="${k}">${l}</button>`).join('')}</div>`
    /* inert 讓整個子樹不能點、不能用鍵盤聚焦 —— 比逐個控制項加 disabled 可靠，
       之後新增欄位也不會漏掉。真正的防線還是資料庫：助教對人員與梯次沒有寫入權。 */
    + (ro ? `<div class="robar">🔒 唯讀檢視 —— 這一頁的內容助教只能看，要修改請找院長或秘書。</div><div class="roBody" inert>${body}</div>` : body);
};
ACT.adTab = el => { UI.adTab = el.dataset.v; render(); };
/* 只存在本機、還沒有 Supabase 登入帳號的人 */
const noAccount = () => DB.users.filter(u => !u._uuid);
/* 梯次已經被刪掉、但人還留著的學員。
   下拉選單挑不到對應的值時，瀏覽器會自己顯示第一個選項 —— 畫面上看起來
   就是「全部都在第一梯」，其實是這一梯根本不存在了。 */
const orphan = u => isStu(u) && !!u.cohort && !IX.c.get(u.cohort);
/* 篩選後的人員清單。adPeople 與「全選」共用同一份 —— 兩邊各寫一份已經不同步過一次。 */
function peopleList() {
  const F = UI.adF || { co: '', role: '', q: '' };
  let us = DB.users.slice();
  if (F.role) us = us.filter(u => F.role === 'leader' ? isStu(u) && u.isLeader : u.role === F.role);
  if (F.co === '__none__') us = us.filter(orphan); else if (F.co) us = us.filter(u => u.cohort === F.co);
  if ((F.q || '').trim()) us = us.filter(u => u.name.includes(F.q.trim()) || u.id.toUpperCase().includes(F.q.trim().toUpperCase()));
  return us.sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || (a.cohort || '').localeCompare(b.cohort || '') || a.id.localeCompare(b.id));
}
/* 有篩選或在搜尋時不分梯，直接平鋪 —— 不然收起來的梯次會讓人以為沒搜到。 */
const peopleFlat = () => { const F = UI.adF || {}; return !!(F.co || F.role || (F.q || '').trim()); };
/* 畫面上真的看得到的那些。收起來的梯次不算，「全選」才不會連看不到的人一起勾。 */
function peopleVisible() {
  const us = peopleList();
  if (peopleFlat()) return us;
  const open = UI.puOpen || {};
  return us.filter(u => !isStu(u) || (orphan(u) ? open.__none : open[u.cohort]));
}

function adPeople() {
  const F = UI.adF || (UI.adF = { co: '', role: '', q: '' });
  const pend = MODE === 'live' ? noAccount() : [];
  const pendBox = pend.length ? `<section class="card" style="border-color:var(--hot);background:var(--redbg);margin-bottom:14px">
    <b class="t-hot">有 ${pend.length} 位還不能登入</b>
    <p style="font-size:14.5px;margin:6px 0 10px">
      這 ${pend.length} 位目前<b>只存在你這台電腦</b>：他們沒有登入帳號，其他人的電腦也看不到他們。<br>
      原因是匯入的時候建帳號的功能還沒設定好。按下面的按鈕補建就會正常。
    </p>
    <div class="row" style="gap:8px;align-items:center">
      <button class="btn pri" data-act="mkAccounts">替這 ${pend.length} 位建立登入帳號</button>
      <button class="btn ghost danger" data-act="delPend">這些人不該在這裡，全部移除</button>
    </div>
    <p class="mute" style="font-size:13px;margin:8px 0 0">建帳號會產生隨機初始密碼，建完給你一份清單可下載。<br>
      如果這些是舊的示範資料或別人已經刪掉的人，按右邊那顆清掉 —— 他們只存在這台電腦，移除不會動到雲端，其他人的電腦也不受影響。</p>
    </section>` : '';
  const us = peopleList();
  const flat = peopleFlat();
  // 預設只展開最新一梯，跟人事檢核的作法一致
  if (!UI.puOpen) { const c0 = DB.cohorts.slice().sort((a, b) => b.start.localeCompare(a.start))[0]; UI.puOpen = c0 ? { [c0.id]: true } : {}; }
  UI.selU = UI.selU || new Set();
  const selectable = peopleVisible().filter(u => can(ME, 'editUser', u) && u.id !== ME.id);
  const selN = selectable.filter(u => UI.selU.has(u.id)).length;
  const dupes = (() => { const seen = new Set(), d = new Set(); DB.users.forEach(u => { if (seen.has(u.id)) d.add(u.id); seen.add(u.id); }); return d; })();
  const selBar = (selN || dupes.size) ? `<div class="row" style="gap:8px;align-items:center;margin-bottom:10px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--panel)">
     ${selN ? `<b>已選 ${selN} 人</b><button class="btn sm" data-act="mentorSel">批次指定師父</button><button class="btn sm" data-act="resetSel">批次重設密碼</button><button class="btn sm ghost danger" data-act="delSel">批次移除</button><button class="btn sm ghost" data-act="selNone">取消選取</button>` : ''}
     ${dupes.size ? `<span class="t-hot" style="font-size:14px;margin-left:auto">偵測到 ${dupes.size} 個重複編號</span><button class="btn sm" data-act="dedupe">清掉重複的列</button>` : ''}
   </div>` : '';

  const row = u => {
    const ed = can(ME, 'editUser', u), dis = ed ? '' : ' disabled', st = isStu(u);
    const roles = ROLE_ORDER.filter(r => r !== 'dean' || can(ME, 'setDean'));
    return `<tr><td class="hr-cell">${ed && u.id !== ME.id ? `<label class="hr-box"><input type="checkbox" data-chg="selUser" data-id="${esc(u.id)}"${UI.selU?.has(u.id) ? ' checked' : ''}><span></span></label>` : ''}</td><td class="nw"><b>${esc(u.id)}</b></td><td class="nw">${ed
       ? `<input class="nm" value="${esc(u.name)}" data-chg="uName" data-id="${esc(u.id)}" aria-label="${esc(u.id)} 的姓名" style="width:7em">`
       : esc(u.name)}${u.phone ? `<br><span class="mute" style="font-size:13px">${esc(u.phone)}</span>` : ''}</td>
     <td><select aria-label="${esc(u.name)} 的身分" data-chg="uRole" data-id="${esc(u.id)}"${dis} style="min-width:7em">${(ed ? roles : ROLE_ORDER).map(r => opt(r, ROLES[r].n, u.role)).join('')}</select></td>
     <td>${st ? `<label class="ck"><input type="checkbox" data-chg="uLeader" data-id="${esc(u.id)}"${u.isLeader ? ' checked' : ''}${dis}>${u.isLeader ? (esc(u.groupName) || '（還沒有組名）') : '設為組長'}</label>${u.isLeader && !u.groupName ? `<button class="lk" data-act="nameG" data-id="${esc(u.id)}">命名</button>` : ''}` : '<span class="mute">—</span>'}</td>
     <td>${st ? (can(ME, 'admin')
      ? `<select aria-label="${esc(u.name)} 的實習師父" data-chg="ipMentor" data-id="${esc(u.id)}" style="min-width:7em">${opt('', '未指定', ipMentorOf(u.id))}${DB.users.filter(x => x.role === 'ta' || x.role === 'dean' || x.role === 'secretary').map(x => opt(x.id, x.name, ipMentorOf(u.id))).join('')}</select>`
      : `<span class="mute">${esc(ipMentorOf(u.id) ? uName(ipMentorOf(u.id)) : '—')}</span>`) : '<span class="mute">—</span>'}</td>
    <td>${st ? `<select aria-label="${esc(u.name)} 的梯次" data-chg="uCo" data-id="${esc(u.id)}"${dis}>${orphan(u) ? opt(u.cohort, '⚠ 梯次已不存在', u.cohort) : ''}${DB.cohorts.map(c => opt(c.id, c.name, u.cohort)).join('')}</select>` : '<span class="mute">—</span>'}</td>
     <td>${st && !u.isLeader ? `<select aria-label="${esc(u.name)} 的小組" data-chg="uGrp" data-id="${esc(u.id)}"${dis}>${opt('', '未分組', u.leaderId)}${leadersOf(u.cohort).map(l => opt(l.id, `${l.groupName}（${l.name}）`, u.leaderId)).join('')}</select>` : st ? '<span class="mute">組長本人</span>' : '<span class="mute">—</span>'}</td>
     <td class="nw">${ed ? `<button class="btn sm ghost" data-act="resetPw" data-id="${esc(u.id)}">重設密碼</button>${u.id !== ME.id ? `<button class="btn sm ghost danger" data-act="delUser" data-id="${esc(u.id)}">移除</button>` : ''}` : ''}</td></tr>`;
  };
  return pendBox + `<div class="imp-card" data-xdrop="roster"><span class="lic link">${ico('up')}</span><div style="flex:1 1 260px"><b>用 Excel 匯入名單</b><p>把 Excel（.xlsx、.xls）或 CSV 拖到這裡，系統會自動建好帳號、梯次和小組，匯入前會先讓你確認。</p></div><label class="btn pri" style="cursor:pointer">${ico('up')}選擇 Excel 檔<input type="file" class="sr" accept=".xlsx,.xls,.csv" data-chg="impFile"></label><button class="btn" data-act="impTpl">${ico('down')}下載範本</button></div>
   <div class="row" style="margin-bottom:12px"><select id="adCo" data-chg="adF" data-k="co" aria-label="梯次">${opt('', '全部梯次', F.co)}${DB.cohorts.map(c => opt(c.id, c.name, F.co)).join('')}${DB.users.some(orphan) ? opt('__none__', `⚠ 梯次已不存在（${DB.users.filter(orphan).length} 人）`, F.co) : ''}</select>
    <select id="adRole" data-chg="adF" data-k="role" aria-label="身分">${opt('', '全部身分', F.role)}${ROLE_ORDER.map(r => opt(r, ROLES[r].n, F.role)).join('')}${opt('leader', '組長', F.role)}</select>
    <input id="adQ" type="search" placeholder="搜尋姓名或編號" value="${esc(F.q)}" data-inp="adq" aria-label="搜尋"><button class="btn sm pri" data-act="addUser" style="margin-left:auto">＋ 新增人員</button></div>
   <p class="mute" style="font-size:14px;margin-bottom:8px">共 ${us.length} 人${flat ? '' : '，學員依梯次收合，點梯次名稱展開'}。勾「設為組長」可以選這一梯在「梯次與分組」設定好的組名，該梯學員登入後就能選這位組長。${can(ME, 'setDean') ? '' : '秘書無法修改院長帳號，也不能把別人設為院長。'}</p>
   ${selBar}
   <div class="scroll"><table class="tbl mid"><thead><tr><th class="hr-cell"><label class="hr-box"><input type="checkbox" data-chg="selAll"${selectable.length && selectable.every(u => UI.selU?.has(u.id)) ? ' checked' : ''} aria-label="全選"><span></span></label></th><th>編號</th><th class="nw">姓名 <small class="mute" style="font-weight:400">點了可改</small></th><th>身分</th><th>組長</th><th class="nw">實習師父</th><th>梯次</th><th>所屬小組</th><th></th></tr></thead><tbody>${(() => {
    if (flat) return us.map(row).join('') || `<tr><td colspan="9" class="mute">沒有符合的人</td></tr>`;
    const fold = (key, label, list) => {
      const open = !!UI.puOpen[key], nl = list.filter(u => u.isLeader).length;
      return `<tr class="grp"><td></td><td colspan="8"><button class="exp" data-act="puOpen" data-k="${esc(key)}" aria-expanded="${open}">${open ? '−' : '+'} ${label}</button><span class="mute" style="font-size:13px"> ${list.length} 人${nl ? `・${nl} 組` : ''}</span></td></tr>`
        + (open ? list.map(row).join('') : '');
    };
    let out = us.filter(u => !isStu(u)).map(row).join('');
    DB.cohorts.slice().sort((a, b) => b.start.localeCompare(a.start)).forEach(c => {
      const list = us.filter(u => isStu(u) && u.cohort === c.id);
      if (list.length) out += fold(c.id, `<b>${esc(c.name)}</b>`, list);
    });
    const lost = us.filter(orphan);
    if (lost.length) out += fold('__none', '<b class="t-hot">⚠ 梯次已不存在</b>', lost);
    return out || `<tr><td colspan="9" class="mute">還沒有人員</td></tr>`;
  })()}</tbody></table></div>`;
}
CHG.adF = el => { UI.adF[el.dataset.k] = el.value; render(); };
let adT = 0;
INP.adq = el => { UI.adF.q = el.value; clearTimeout(adT); adT = setTimeout(rerender, 250); };
const U = el => IX.u.get(el.dataset.id);
CHG.uRole = async el => {
  const u = U(el), r = el.value;
  if (!can(ME, 'editUser', u) || (r === 'dean' && !can(ME, 'setDean'))) { render(); return; }
  if (u.role === 'student' && r !== 'student') {
    if (!(await askConfirm(`把 ${esc(u.name)} 改為「${ROLES[r].n}」？他的學員資料（案件、排班）會保留，但不再列入小組統計。`, '確定修改', false))) { render(); return; }
    if (u.isLeader) dropLeader(u);
    u.leaderId = null; u.isLeader = false;
  }
  if (r === 'student' && !u.cohort) u.cohort = latestCohort();
  u.role = r; save(); render(); toast(`${u.name} 已改為${ROLES[r].n}`);
  if (u === ME && route() !== location.hash.slice(1)) location.hash = 'home';
};
/* 取消組長。組員會變成未分組 —— 這是使用者明確要的，所以蓋上 _ungroup，
   同步才敢把雲端的 group_id 清掉。沒有這個記號的「看不到組」一律維持原狀。 */
function dropLeader(u) {
  if (!u || !u.id) return;
  DB.users.forEach(m => { if (m.leaderId === u.id) { m.leaderId = null; m._ungroup = true; } });
  u.isLeader = false; u._ungroup = true; delete u.groupName;
}
const planOf = co => (DB.groupPlan[co] || (DB.groupPlan[co] = []));
const groupNamesOf = co => [...leadersOf(co).map(l => l.groupName), ...(DB.groupPlan[co] || [])].filter(Boolean);
function unplan(co, name) { const a = DB.groupPlan[co]; const i = a ? a.indexOf(name) : -1; if (i >= 0) a.splice(i, 1); }
/* 組長的命名視窗。設為組長、以及「已經是組長但組名掉了」兩邊共用。
   ⚠️ 2026-12-28。分組毀掉之後，後台留下 5 位「是組長、但沒有組名」的人，
      而畫面沒有任何一條路可以替他們命名：人員那欄的勾已經打上了，再點是
      取消組長；小組管理那張表的「改名」帶的是空字串，按了什麼都不會發生。
      結果使用者看到的是「連重新設定都設不回去」。能壞就要能修。 */
function leaderModal(u, mode) {
  const plan = DB.groupPlan[u.cohort] || [];
  const title = mode === 'name' ? '替這一組命名' : '設為組長';
  const ov = modal(title, `<form data-form="mkLeader" style="display:grid;gap:12px"><input type="hidden" name="id" value="${esc(u.id)}"><p>${esc(u.name)}・${esc(coName(u.cohort))}</p>
     ${plan.length ? `<div><b style="font-size:14px">${esc(coName(u.cohort))}設定好、還沒有組長的小組</b><div class="pres" style="margin-top:6px">${plan.map(n => `<button type="button" class="chip" data-act="pickG" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>` : ''}
     <label class="f">帶哪一組<span>${plan.length ? '點上面的組名，或自己輸入新組名' : '這一梯還沒有預設組名，可以直接輸入，或先到「梯次與分組」設定'}</span><input name="g" id="mkG" required value="${esc(plan[0] || (u.name.length > 1 ? u.name.slice(1) : u.name) + '組')}" autocomplete="off"></label>
     <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">${title}</button></div></form>`, { onClose: render });
  ov.querySelector('[data-act=closeModal]').addEventListener('click', () => setTimeout(render, 0));
}
/* 已經是組長、但組名掉了 —— 直接開命名視窗，不要先取消組長再設一次
   （那會順手把組員的 leaderId 清掉）。 */
ACT.nameG = el => { const u = IX.u.get(el.dataset.id); if (u) leaderModal(u, 'name'); };

CHG.uLeader = async el => {
  const u = U(el);
  if (el.checked) {
    leaderModal(u, 'make');
  } else {
    const n = studentsOf({ leader: u.id }).length - 1;
    if (await askConfirm(`取消 ${esc(u.name)} 的組長身分？「${esc(u.groupName)}」會保留組名${n > 0 ? `，${n} 位組員會變成未分組` : ''}。`, '取消組長')) {
      const g = u.groupName;
      dropLeader(u); u.leaderId = null;
      /* ⚠️ 組名可能是空的（分組毀掉之後就是這樣）。push(undefined) 會讓
         groupPlan 長出一個沒有名字的組，下一次同步 insert 會撞 not null，
         整批推送跟著失敗 —— 連不相干的改動都送不出去。 */
      if (g) planOf(u.cohort).push(g);
      save(); toast('已取消組長');
    }
    render();
  }
};
ACT.pickG = el => { const f = el.closest('form'); f.g.value = el.dataset.v; };
FORMS.mkLeader = f => {
  const u = IX.u.get(f.id.value), g = f.g.value.trim();
  const was = u.isLeader && u.groupName;   // 本來就有組名＝這次是改名，不是新設組長
  if (leadersOf(u.cohort).some(l => l.groupName === g && l.id !== u.id)) return toast(`${coName(u.cohort)}已經有「${g}」了，換一個組名`);
  u.isLeader = true; u.groupName = g; u.leaderId = u.id; delete u._ungroup; unplan(u.cohort, g);
  SYNC.undrop('groups', u.cohort + '\u0000' + g);
  save(); closeModal(); render();
  toast(was ? `已改名為「${g}」` : `${u.name} 成為 ${g} 的組長`);
};
CHG.uCo = async el => { const u = U(el); if (u.isLeader && !(await askConfirm(`${esc(u.name)} 是組長，換梯次會一起移動「${esc(u.groupName)}」的組員嗎？選「取消」則不變更。`, '一起移動', false))) { render(); return; } const old = u.id; u.cohort = el.value; if (u.isLeader) DB.users.forEach(m => { if (m.leaderId === old) m.cohort = el.value; }); else { u.leaderId = null; u._ungroup = true; } DB.listings.forEach(l => { const o = IX.u.get(l.uid); if (o) l.cohort = o.cohort; }); save(); render(); };
CHG.uGrp = el => {
  const u = U(el);
  u.leaderId = el.value || null;
  if (el.value) delete u._ungroup; else u._ungroup = true;
  save(); toast(el.value ? `已分到 ${IX.u.get(el.value).groupName}` : '已設為未分組');
};
ACT.resetPw = el => { const u = U(el); modal('重設密碼', `<form data-form="rpw" style="display:grid;gap:12px"><input type="hidden" name="id" value="${esc(u.id)}"><p>${esc(u.name)}（${esc(u.id)}）</p><label class="f">新密碼<input name="pw" id="rpwI" minlength="6" placeholder="至少 6 個字；留空＝系統配發隨機密碼"></label>
   <p class="mute" style="font-size:13px;margin:-4px 0 0">長度下限由 Supabase 決定（Authentication → Sign In / Providers → Minimum password length）。被退回時下面會顯示它要求幾個字。</p><div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">重設</button></div></form>`); };
/* ⚠️ 這裡原本只改 u.pw —— 那是示範模式用的本機欄位，雲端的密碼
   完全沒動。畫面跳「已重設密碼」，本人卻怎麼登都進不去。
   雲端模式一定要走 Edge Function，改別人的密碼需要 service_role。 */
FORMS.rpw = async f => {
  const u = IX.u.get(f.id.value); if (!u) return;
  const pw = f.pw.value.trim();
  if (pw && pw.length < 6) return toast('密碼至少 6 個字（Supabase 的下限，改不掉）');
  if (MODE !== 'live') { u.pw = pw || '1234'; save(); closeModal(); return toast('已重設密碼，請轉告本人'); }
  if (!u._uuid) { closeModal(); return toast('這個人還沒有雲端帳號，請先按「建立登入帳號」'); }

  const btn = f.querySelector('button.pri'); if (btn) { btn.disabled = true; btn.textContent = '重設中…'; }
  const r = await AUTH.resetPw(u.id, pw);
  if (!r.ok) {
    if (btn) { btn.disabled = false; btn.textContent = '重設'; }
    return modal('重設失敗', `<div class="syncerr">${esc(r.msg)}</div>
      <p style="font-size:14px;margin-top:10px">密碼沒有改動，本人還是用舊的。把上面這段訊息給工程師。</p>
      <div class="foot"><button class="btn pri" data-act="closeModal">知道了</button></div>`);
  }
  u.pw = r.password || pw;
  save();
  modal('密碼已重設', `<p>${esc(u.name)}（${esc(u.id)}）的新密碼：</p>
    <p style="font:700 28px/1.3 ui-monospace,monospace;letter-spacing:.08em;margin:10px 0;padding:12px;border:1px solid var(--line);border-radius:10px;text-align:center">${esc(r.password || pw)}</p>
    <p class="mute" style="font-size:14px">這組密碼只會在這裡顯示一次，抄下來給本人。他登入後可以到「我的資料 → 修改密碼」自己換。</p>
    <div class="foot"><button class="btn pri" data-act="closeModal">好</button></div>`);
};
/* 依編號產生好記的初始密碼。Supabase 的長度下限是 6 且改不動，
   所以不能用 4 位數；用「cch＋編號」每個人不同、唸得出來、也夠長。
     2-017 → cch2017    A001 → ccha001 */
const pwOfId = id => 'cch' + String(id).replace(/-/g, '').toLowerCase();

/* 33 位學員一個一個選師父太慢。只動學員，幹部沒有師父這回事。 */
ACT.mentorSel = () => {
  const ids = [...(UI.selU || [])].filter(id => { const u = IX.u.get(id); return u && isStu(u); });
  if (!ids.length) return toast('沒有選到學員（師父只設定給學員）');
  const tas = DB.users.filter(u => u.role === 'ta' || u.role === 'dean' || u.role === 'secretary');
  if (!tas.length) return toast('還沒有助教可以當師父');
  modal(`替 ${ids.length} 位指定實習師父`, `<form data-form="mentorSel" style="display:grid;gap:12px">
    <p class="mute" style="font-size:14px;margin:0">${ids.slice(0, 12).map(i => esc(uName(i))).join('、')}${ids.length > 12 ? ` …等 ${ids.length} 位` : ''}</p>
    <label class="f">師父<select name="mentor">${opt('', '清除師父（改回未指定）', '')}${tas.map(u => opt(u.id, `${u.name}（${roleName(u)}）`, '')).join('')}</select></label>
    <p class="mute" style="font-size:13px;margin:-4px 0 0">師父可以按自己帶的這幾位的每週檢核、回覆他們的收尾日誌。原本設過師父的人會被覆蓋。</p>
    <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">套用</button></div></form>`, { wide: true });
};
FORMS.mentorSel = f => {
  const ids = [...(UI.selU || [])].filter(id => { const u = IX.u.get(id); return u && isStu(u); });
  const m = f.mentor.value, db = ipDB();
  ids.forEach(id => {
    const row = db.members[id] || (db.members[id] = { mentor: '', start: '', status: 'active' });
    row.mentor = m;
  });
  save(); closeModal(); render();
  toast(m ? `${ids.length} 位的師父已設為 ${uName(m)}` : `已清除 ${ids.length} 位的師父`);
};

ACT.resetSel = () => {
  const ids = [...(UI.selU || [])].filter(id => id !== ME.id);
  if (!ids.length) return toast('沒有選取任何人');
  if (MODE !== 'live') return toast('目前不是雲端模式');
  modal(`批次重設 ${ids.length} 人的密碼`, `<form data-form="rpwSel" style="display:grid;gap:12px">
    <p class="mute" style="font-size:14px;margin:0">${ids.slice(0, 10).map(i => esc(uName(i))).join('、')}${ids.length > 10 ? ` …等 ${ids.length} 位` : ''}</p>
    <label class="f">密碼規則<select name="mode" id="rsM">
      ${opt('id', '依編號產生（例如 2-017 → ' + pwOfId('2-017') + '）', 'id')}
      ${opt('rand', '每人一組隨機密碼（最安全）', 'id')}
      ${opt('same', '全部用同一組密碼', 'id')}
    </select></label>
    <label class="f">同一組密碼要用什麼<input name="same" minlength="6" placeholder="至少 6 個字，只有上面選「同一組」時才會用到"></label>
    <p class="mute" style="font-size:13px;margin:-4px 0 0">Supabase 規定密碼至少 6 個字，這個下限改不掉，所以沒辦法用 4 位數。<br>重設後舊密碼立刻失效，請確定名單正確。</p>
    <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">開始重設</button></div></form>`, { wide: true });
};
FORMS.rpwSel = async f => {
  const ids = [...(UI.selU || [])].filter(id => id !== ME.id);
  const mode = f.mode.value, same = f.same.value.trim();
  if (mode === 'same' && same.length < 6) return toast('同一組密碼至少 6 個字');

  const t = document.createElement('div'); t.className = 'toast busy'; document.body.appendChild(t);
  const done = [], bad = [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i], u = IX.u.get(id);
    t.textContent = `重設中… ${i + 1} / ${ids.length}　${u ? u.name : id}`;
    if (!u) { bad.push([id, '', '找不到這個人']); continue; }
    if (!u._uuid) { bad.push([id, u.name, '還沒有雲端帳號']); continue; }
    const want = mode === 'rand' ? '' : mode === 'same' ? same : pwOfId(id);
    const r = await AUTH.resetPw(id, want);
    if (r.ok) { u.pw = r.password; done.push([id, u.name, r.password]); }
    else bad.push([id, u.name, r.msg]);
  }
  t.remove(); save(); closeModal();

  UI.rpwDone = done;
  modal('批次重設完成', `<p>成功 <b class="t-ok">${done.length}</b> 人${bad.length ? `，失敗 <b class="t-hot">${bad.length}</b> 人` : ''}。</p>
    ${done.length ? `<p class="mute" style="font-size:14px;margin:6px 0 10px">這份清單只會出現這一次，先下載或複製起來。</p>
    <div class="scroll" style="max-height:44vh;overflow:auto;border:1px solid var(--line);border-radius:10px"><table class="tbl"><thead><tr><th>編號</th><th>姓名</th><th>新密碼</th></tr></thead><tbody>${done.map(r => `<tr><td class="nw"><b>${esc(r[0])}</b></td><td class="nw">${esc(r[1])}</td><td class="nw" style="font-family:ui-monospace,monospace">${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${bad.length ? `<div class="syncerr" style="margin-top:10px"><b>這 ${bad.length} 位沒有改到，還是用舊密碼</b><br>${bad.map(r => `${esc(r[0])} ${esc(r[1])}：${esc(r[2])}`).join('<br>')}</div>` : ''}
    <div class="foot"><button class="btn" data-act="closeModal">關閉</button>${done.length ? `<button class="btn" data-act="rpwCopy">複製成文字</button><button class="btn pri" data-act="rpwCsv">下載 CSV</button>` : ''}</div>`, { wide: true });
};
ACT.rpwCopy = () => copyText('編號\t姓名\t新密碼\n' + (UI.rpwDone || []).map(r => r.join('\t')).join('\n'));
ACT.rpwCsv = () => saveText(`初始密碼_${TODAY_S}.csv`, toCSV([['編號', '姓名', '新密碼'], ...(UI.rpwDone || [])]));

ACT.delUser = async el => { const u = U(el); const n = (IX.byUser.get(u.id) || []).length; if (await askConfirm(`移除 ${esc(u.name)}（${esc(u.id)}）？${n ? `他的 ${n} 件案件與排班也會一起刪除，` : ''}這個動作無法復原。`, '移除')) { if (u._uuid) SYNC.toDelete.add(u._uuid); if (u.isLeader) dropLeader(u); DB.users = DB.users.filter(x => x !== u);
    SYNC.drop('listings', DB.listings.filter(l => l.uid === u.id).map(l => l.id));
    SYNC.drop('shifts', DB.shifts.filter(s => s.uid === u.id).map(s => s.id));
    DB.listings = DB.listings.filter(l => l.uid !== u.id); DB.shifts = DB.shifts.filter(s => s.uid !== u.id); save(); render(); toast('已移除'); } };
function nextId(role, co) {
  if (role === 'student') { const n = co.replace('c', ''); const max = Math.max(0, ...DB.users.filter(u => u.id.startsWith(n + '-')).map(u => Number(u.id.split('-')[1]) || 0)); return `${n}-${String(max + 1).padStart(3, '0')}`; }
  const p = { dean: 'A', secretary: 'S', ta: 'T', guardian: 'G', legal: 'L' }[role]; const max = Math.max(0, ...DB.users.filter(u => u.id.startsWith(p) && /^\D\d+$/.test(u.id)).map(u => Number(u.id.slice(1)))); return p + String(max + 1).padStart(3, '0');
}
ACT.addUser = () => {
  const co = UI.adF.co || latestCohort();
  modal('新增人員', `<form data-form="addUser" style="display:grid;gap:12px"><div class="grid2">
   <label class="f">身分<select name="role" id="auR" data-chg="auId">${ROLE_ORDER.filter(r => r !== 'dean' || can(ME, 'setDean')).map(r => opt(r, ROLES[r].n, 'student')).join('')}</select></label>
   <label class="f">梯次<span>學員才需要</span><select name="cohort" id="auC" data-chg="auId">${DB.cohorts.map(c => opt(c.id, c.name, co)).join('')}</select></label>
   <label class="f">編號<input name="id" id="auI" required value="${esc(nextId('student', co))}"></label><label class="f">姓名<input name="name" id="auN" required></label>
   <label class="f">初始密碼<input name="pw" required minlength="4" value="1234"></label></div>
   <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">新增</button></div></form>`);
  $('#auN').focus();
};
CHG.auId = () => { $('#auI').value = nextId($('#auR').value, $('#auC').value); };
FORMS.addUser = f => {
  const id = f.id.value.trim();
  if (DB.users.some(u => u.id.toUpperCase() === id.toUpperCase())) return toast('這個編號已經有人使用');
  const u = { id, pw: f.pw.value, name: f.name.value.trim(), role: f.role.value };
  if (u.role === 'student') Object.assign(u, { cohort: f.cohort.value, isLeader: false, leaderId: null });
  DB.users.push(u); save(); closeModal(); render(); toast(`已新增 ${u.name}，請告知編號 ${u.id} 與密碼`);
};
function adCohorts() {
  return `<p class="mute" style="font-size:14px;margin-bottom:12px">每一梯可以先設定小組名稱，再替每一組指定組長。學員登入後選組長，就會分到那一組。</p><div style="display:grid;gap:14px">${DB.cohorts.slice().reverse().map(c => {
    const st = studentsOf({ cohort: c.id }), ls = leadersOf(c.id), plan = DB.groupPlan[c.id] || [], un = st.filter(u => !u.leaderId);
    const cand = st.filter(u => !u.isLeader).sort((a, b) => a.name.localeCompare(b.name));
    const sel = (cur, g) => `<select aria-label="${esc(g)} 的組長" data-chg="setGL" data-co="${c.id}" data-g="${esc(g)}" style="min-width:10em">${opt('', '尚未指定組長', cur ? cur.id : '')}${cur ? opt(cur.id, cur.name, cur.id) : ''}${cand.map(u => opt(u.id, `${u.name}（${u.leaderId ? grpName(u) : '未分組'}）`, '')).join('')}</select>`;
    const btns = g => `<button class="btn sm ghost" data-act="renameG" data-co="${c.id}" data-g="${esc(g)}">改名</button><button class="btn sm ghost danger" data-act="delG" data-co="${c.id}" data-g="${esc(g)}">刪除</button>`;
    /* 組名可能是空的。空的時候「改名」「刪除」帶的是空字串，按下去配不到
       任何一組，等於兩顆死鈕 —— 改成只給「命名」這一條真的走得通的路。 */
    const rows = ls.map(l => { const m = studentsOf({ leader: l.id }); const named = !!l.groupName; return `<tr><td class="nw">${named ? `<b>${esc(l.groupName)}</b>` : '<span class="mute">（還沒有組名）</span>'}</td><td>${sel(l, l.groupName)}</td><td class="num">${m.length}</td><td style="font-size:14px">${m.filter(x => x !== l).map(x => esc(x.name)).join('、') || '<span class="mute">還沒有組員</span>'}</td><td class="nw">${named ? btns(l.groupName) : `<button class="btn sm ghost" data-act="nameG" data-id="${esc(l.id)}">命名</button>`}</td></tr>`; }).join('')
      + plan.map(g => `<tr><td class="nw"><b>${esc(g)}</b></td><td>${sel(null, g)}</td><td class="num">0</td><td class="mute" style="font-size:14px">指定組長後，學員才選得到這一組</td><td class="nw">${btns(g)}</td></tr>`).join('')
      + (un.length ? `<tr><td class="mute">未分組</td><td></td><td class="num">${un.length}</td><td style="font-size:14px">${un.map(x => esc(x.name)).join('、')}</td><td class="nw"><button class="btn sm" data-act="assignUn" data-co="${c.id}">指派小組</button></td></tr>` : '');
    return `<section class="card"><div class="row">${seal(c.name[1], 'fill')}<div><h3 style="font:700 20px/1.2 'Noto Serif TC',serif">${esc(c.name)}</h3><span class="mute" style="font-size:14px">${md(c.start)}–${md(c.end)}・${st.length} 位學員・${ls.length + plan.length} 組${plan.length ? `（${plan.length} 組還沒組長）` : ''}${un.length ? `・<b class="t-hot">${un.length} 人未分組</b>` : ''}</span></div><button class="btn sm ghost" style="margin-left:auto" data-act="editCo" data-id="${c.id}">編輯梯次</button><button class="btn sm ghost danger" data-act="delCo" data-id="${c.id}">刪除梯次</button></div>
     <div class="scroll" style="margin-top:10px"><table class="tbl mid"><thead><tr><th>小組名稱</th><th>組長</th><th class="num">人數</th><th>組員</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="mute">還沒有小組，先在下面新增小組名稱</td></tr>'}</tbody></table></div>
     <form data-form="addG" class="row" style="margin-top:10px;flex-wrap:nowrap"><input type="hidden" name="co" value="${c.id}"><input name="g" id="addG-${c.id}" placeholder="新小組名稱，例如：衝刺組" required style="flex:0 1 280px" aria-label="${esc(c.name)} 新小組名稱"><button class="btn sm">＋ 新增小組</button></form></section>`;
  }).join('')}</div><div style="margin-top:14px"><button class="btn pri" data-act="addCo">＋ 新增梯次</button></div>`;
}
FORMS.addG = f => {
  const co = f.co.value, g = f.g.value.trim(); if (!g) return;
  if (groupNamesOf(co).includes(g)) return toast(`${coName(co)}已經有「${g}」了`);
  planOf(co).push(g);
  SYNC.undrop('groups', co + '\u0000' + g);   // 又要這一組了，舊的刪除意圖作廢
  save(); render(); toast(`已新增「${g}」，記得指定組長`); $('#addG-' + co)?.focus();
};
CHG.setGL = async el => {
  const co = el.dataset.co, g = el.dataset.g, v = el.value, cur = leadersOf(co).find(l => l.groupName === g);
  if (cur && v === cur.id) return;
  if (!v) {
    const n = studentsOf({ leader: cur.id }).length - 1;
    if (!(await askConfirm(`取消 ${esc(cur.name)} 的組長身分？「${esc(g)}」會保留組名${n > 0 ? `，${n} 位組員會變成未分組` : ''}。`, '取消組長'))) { render(); return; }
    dropLeader(cur); cur.leaderId = null; planOf(co).push(g);
  } else {
    const x = IX.u.get(v);
    if (cur) { DB.users.forEach(m => { if (m.leaderId === cur.id) m.leaderId = x.id; }); cur.isLeader = false; delete cur.groupName; cur.leaderId = x.id; }
    else unplan(co, g);
    Object.assign(x, { isLeader: true, groupName: g, leaderId: x.id });
  }
  save(); render(); toast(v ? `${uName(v)} 是「${g}」的組長了${cur ? `，原組員一起轉給他` : ''}` : `已取消組長，「${g}」保留組名`);
};
ACT.renameG = el => modal('小組改名', `<form data-form="rnG" style="display:grid;gap:12px"><input type="hidden" name="co" value="${esc(el.dataset.co)}"><input type="hidden" name="old" value="${esc(el.dataset.g)}"><label class="f">${esc(coName(el.dataset.co))}・小組名稱<input name="g" id="rnI" required value="${esc(el.dataset.g)}"></label><div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">儲存</button></div></form>`);
FORMS.rnG = f => {
  const co = f.co.value, old = f.old.value, g = f.g.value.trim();
  if (g !== old && groupNamesOf(co).includes(g)) return toast(`${coName(co)}已經有「${g}」了`);
  const l = leadersOf(co).find(x => x.groupName === old);
  /* 有組長的組，同步那邊會比對組長、直接改雲端那一列的名字（組員的 group_id
     指著那一列，不能用「刪掉舊的、開一組新的」）。沒有組長的組本來就沒有組員，
     改名就把舊名字登記成要刪，不然雲端會留一個空殼。 */
  /* 沒有組長的組也可能已經有組員（組長離院、或匯入時先建了組）。
     改名一律用改名，不要刪掉再開一組 —— 刪掉雲端那一列，組員的
     group_id 會被連帶清空。 */
  if (l) l.groupName = g;
  else {
    const a = planOf(co), i = a.indexOf(old); if (i >= 0) a[i] = g;
    SYNC.renameGroup(co, old, g);
    SYNC.undrop('groups', co + '\u0000' + old);
  }
  save(); closeModal(); render(); toast('已改名');
};
ACT.delG = async el => {
  const co = el.dataset.co, g = el.dataset.g, l = leadersOf(co).find(x => x.groupName === g);
  const n = l ? studentsOf({ leader: l.id }).length : 0;
  if (!(await askConfirm(`刪除「${esc(g)}」？${l ? `組長 ${esc(l.name)} 和組員共 ${n} 人會變成未分組。` : ''}`, '刪除'))) return;
  if (l) { dropLeader(l); l.leaderId = null; } else unplan(co, g);
  // 要明確登記雲端也刪 —— 同步那邊不再用「本機看不到」推斷要刪哪一組
  SYNC.drop('groups', co + '\u0000' + g);
  save(); render(); toast(`已刪除「${g}」`);
};

/* 指派小組：Excel 匯入進來的學員只有梯次、沒有組別，這裡讓院長／秘書
   一次把他們分進各組。小組的成員關係是靠 leaderId 掛在組長身上，
   所以只有「已經指定組長」的組才收得了人。 */
ACT.assignUn = el => {
  const co = el.dataset.co;
  const un = studentsOf({ cohort: co }).filter(u => !u.leaderId);
  const ls = leadersOf(co);
  if (!un.length) return toast('這一梯沒有未分組的學員');
  if (!ls.length) return toast('請先替小組指定組長，才有組別可以分');

  const rows = un.map(u => `<tr><td class="nw">${esc(u.name)}<small class="mute"> ${esc(u.id)}</small></td>
    <td><select name="g-${esc(u.id)}" aria-label="${esc(u.name)} 的小組"><option value="">維持未分組</option>${ls.map(l => `<option value="${esc(l.id)}">${esc(l.groupName)}（${esc(l.name)}）</option>`).join('')}</select></td></tr>`).join('');

  modal(`${coName(co)}・指派小組`, `<form data-form="assignUn" style="display:grid;gap:12px">
    <input type="hidden" name="co" value="${esc(co)}">
    <p class="mute" style="font-size:14px">共 ${un.length} 位未分組。沒選的人維持原狀。</p>
    <div class="row" style="gap:8px"><span class="mute" style="font-size:14px">全部設為</span>
      <select id="auAll" aria-label="全部設為"><option value="">（逐一選擇）</option>${ls.map(l => `<option value="${esc(l.id)}">${esc(l.groupName)}</option>`).join('')}</select>
      <button type="button" class="btn sm" data-act="assignAll">套用到全部</button></div>
    <div class="scroll" style="max-height:48vh"><table class="tbl mid"><thead><tr><th>學員</th><th>小組</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">儲存分組</button></div></form>`);
};
ACT.assignAll = () => {
  const v = $('#auAll')?.value; if (!v) return;
  $$('[data-form=assignUn] select[name^="g-"]').forEach(s => { s.value = v; });
};
FORMS.assignUn = f => {
  let n = 0;
  studentsOf({ cohort: f.co.value }).filter(u => !u.leaderId).forEach(u => {
    const v = f['g-' + u.id]?.value;
    /* ⚠️ _ungroup 是「院長真的把這個人設成未分組」的旗標，同步那邊看到它
       才敢把雲端的分組清成空白。指派小組之後沒清掉的話，日後只要有一刻
       查不到組長（還沒拉完、組長離院），就會拿著這面舊旗把雲端寫成未分組。 */
    if (v && IX.u.get(v)) { u.leaderId = v; delete u._ungroup; n++; }
  });
  if (!n) { closeModal(); return toast('沒有變更'); }
  save(); closeModal(); render(); toast(`已分配 ${n} 位學員`);
};

/* 刪除梯次。學員、案件、排班都是掛在梯次底下的，所以把後果講清楚再動手。 */
ACT.delCo = async el => {
  const c = IX.c.get(el.dataset.id); if (!c) return;
  const st = studentsOf({ cohort: c.id });
  const nL = st.reduce((a, u) => a + (IX.byUser.get(u.id) || []).length, 0);
  const nS = DB.shifts.filter(s => st.some(u => u.id === s.uid)).length;
  const warn = st.length
    ? `這一梯有 <b>${st.length}</b> 位學員，${nL ? `他們的 <b>${nL}</b> 件案件` : ''}${nL && nS ? '與' : ''}${nS ? `<b>${nS}</b> 筆排班` : ''}${nL || nS ? '也會' : '會'}一起刪除。`
    : '這一梯目前沒有學員。';
  if (!(await askConfirm(`刪除「${esc(c.name)}」？<br>${warn}<br>這個動作無法復原。`, '刪除梯次'))) return;

  const ids = new Set(st.map(u => u.id));
  // 要明確登記雲端也刪 —— 少了這行，本機是乾淨了，下次 pull 整梯又長回來
  st.filter(u => u._uuid).forEach(u => SYNC.toDelete.add(u._uuid));
  DB.users = DB.users.filter(u => !ids.has(u.id));
  SYNC.drop('listings', DB.listings.filter(l => ids.has(l.uid)).map(l => l.id));
  SYNC.drop('shifts', DB.shifts.filter(s => ids.has(s.uid)).map(s => s.id));
  DB.listings = DB.listings.filter(l => !ids.has(l.uid));
  DB.shifts = DB.shifts.filter(s => !ids.has(s.uid));
  SYNC.drop('courses', DB.courses.filter(k => k.cohort === c.id).map(k => k.id));
  SYNC.drop('cohorts', c.id);
  DB.courses = DB.courses.filter(k => k.cohort !== c.id);
  DB.cohorts = DB.cohorts.filter(x => x.id !== c.id);
  delete DB.groupPlan[c.id];
  save(); render(); toast(`已刪除「${c.name}」`);
};

ACT.delPend = async () => {
  const pend = noAccount().filter(u => u.id !== ME.id);
  if (!pend.length) return toast('沒有這樣的人');
  const names = pend.slice(0, 8).map(u => u.name).join('、');
  if (!(await askConfirm(`移除這 <b>${pend.length}</b> 位只存在這台電腦的人？<br><span class="mute">${esc(names)}${pend.length > 8 ? ` …等 ${pend.length} 位` : ''}</span><br><br>他們沒有雲端帳號，移除<b>只影響這台電腦</b>，不會動到雲端，也不會影響其他人看到的名單。`, '全部移除'))) return;
  const set = new Set(pend.map(u => u.id));
  pend.filter(u => u.isLeader).forEach(dropLeader);
  DB.users = DB.users.filter(u => !set.has(u.id));
  DB.listings = DB.listings.filter(l => !set.has(l.uid));
  DB.shifts = DB.shifts.filter(x => !set.has(x.uid));
  UI.selU = new Set();
  save(); render(); toast(`已移除 ${pend.length} 位`);
};

ACT.clearAll = async () => {
  const n = DB.users.length, nl = DB.listings.length;
  const cloud = MODE === 'live' && SYNC.on;
  // ⚠️ 原本不分模式都只清本機 —— 雲端模式下按了等於沒按，重新登入資料全部回來。
  if (!(await askConfirm(`清空示範資料？<br>目前的 <b>${n}</b> 位人員、<b>${nl}</b> 件案件，以及所有貼文、排班、課程與教材都會刪除。<br>${cloud ? '<b class="t-hot">雲端上的也會一起刪掉，全院所有人都會受影響。</b><br>' : ''}排班時段等設定會保留。<br>這個動作無法復原 —— 想留底的話先按「下載 JSON」。`, '清空'))) return;

  if (cloud) {
    // 自己那列要留著，不然推完就沒有管理者，也登不回來
    DB.users.filter(u => u._uuid && u.id !== ME.id).forEach(u => SYNC.toDelete.add(u._uuid));
    clearAll(DB.users.filter(u => u.id === ME.id));
    await SYNC.push();
    if (SYNC.state !== 'ok') { render(); return toast('雲端沒有清乾淨：' + SYNC.msg); }
  } else clearAll();

  await AUTH.signOut();
  ME = null; UI.menu = false; location.hash = '';
  render(); toast('已清空，請重新登入');
};

/* 替只存在本機的人補建 Supabase 登入帳號。
   會走 admin-users Edge Function（service_role 留在伺服器端）。 */
ACT.mkAccounts = async () => {
  if (MODE !== 'live' || !SYNC.on) return toast('目前不是雲端模式');
  const pend = noAccount();
  if (!pend.length) return toast('每個人都有帳號了');
  if (!(await askConfirm(`替這 ${pend.length} 位建立登入帳號？<br>系統會配發隨機初始密碼，建完給你一份可下載的清單。`, '建立', false))) return;

  const t = document.createElement('div'); t.className = 'toast busy';
  t.textContent = `正在建立 ${pend.length} 個帳號…`; document.body.appendChild(t);
  const r = await AUTH.createUsers(pend.map(u => ({
    student_no: u.id, name: u.name, role: u.role,
    cohort_id: u.cohort || null, is_leader: !!u.isLeader
  })));
  t.remove();

  if (!r.ok) {
    return modal('建立失敗', `<div class="syncerr">${esc(r.msg)}</div>
      <p style="font-size:14px;margin-top:10px">這些人還是只存在這台電腦。把上面這段訊息給工程師。</p>
      <div class="foot"><button class="btn pri" data-act="closeModal">知道了</button></div>`);
  }

  // 建完要把雲端配發的 uuid 接回來，之後的異動才推得上去
  await SYNC.push(); await SYNC.pull(); render();

  const rows = r.created.map(c2 => { const u = IX.u.get(c2.student_no); return [c2.student_no, c2.name, u && u.cohort ? coName(u.cohort) : '', c2.email, c2.password]; });
  UI.impDone = rows.map(x => [x[0], x[1], '', x[2], '', x[4]]);
  modal('帳號建立完成', `
    ${r.failed.length ? `<div class="syncerr" style="margin-bottom:10px"><b>${r.failed.length} 位失敗</b><br>${r.failed.map(f => esc(f.student_no + '：' + f.reason)).join('<br>')}</div>` : ''}
    <p style="font-size:16px">成功建立 <b>${r.created.length}</b> 個帳號。</p>
    <p class="mute" style="font-size:14px;margin-top:6px">初始密碼只會在這裡出現這一次，請先下載或複製再關閉。學員登入後可以自己改。</p>
    <div class="scroll" style="max-height:44vh;overflow-y:auto;margin-top:10px;border:1px solid var(--line);border-radius:10px">
      <table class="tbl"><thead><tr><th>編號</th><th>姓名</th><th>梯次</th><th>登入用 email</th><th>初始密碼</th></tr></thead>
      <tbody>${rows.map(x => `<tr>${x.map((v, i) => `<td class="nw"${i === 0 || i === 4 ? ' style="font-weight:700"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="foot"><button class="btn" data-act="mkCopy">${ico('copy')}複製清單</button><button class="btn" data-act="impAcct">${ico('down')}下載 Excel</button><button class="btn pri" data-act="closeModal">完成</button></div>`, { wide: true });
};
ACT.mkCopy = () => {
  const rows = UI.impDone || [];
  copyText('編號\t姓名\t登入用 email\t初始密碼\n' + rows.map(x => [x[0], x[1], x[3], x[5]].join('\t')).join('\n'));
};

/* 姓名可以直接改 —— Excel 匯入打錯字、或要改顯示名稱時不用動資料庫。
   編號是身分識別不能改（改了等於換一個人），要換編號得移除重建。 */
CHG.uName = el => {
  const u = IX.u.get(el.dataset.id); if (!u) return;
  const v = el.value.trim();
  if (!v) { el.value = u.name; return toast('姓名不能空白'); }
  if (v === u.name) return;
  u.name = v; save();
  if (ME && ME.id === u.id) render();   // 改到自己就順便更新右上角
  toast('已更名為 ' + v);
};

/* ---- 批次選取與移除 ---- */
CHG.selUser = el => { const id = el.dataset.id; UI.selU = UI.selU || new Set(); el.checked ? UI.selU.add(id) : UI.selU.delete(id); rerender(); };
ACT.puOpen = el => { const k = el.dataset.k; UI.puOpen[k] = !UI.puOpen[k]; render(); };
CHG.selAll = el => {
  UI.selU = UI.selU || new Set();
  const us = peopleVisible();
  us.filter(u => can(ME, 'editUser', u) && u.id !== ME.id).forEach(u => el.checked ? UI.selU.add(u.id) : UI.selU.delete(u.id));
  render();
};
ACT.selNone = () => { UI.selU = new Set(); render(); };

ACT.delSel = async () => {
  const ids = [...(UI.selU || [])].filter(id => id !== ME.id);
  if (!ids.length) return toast('沒有選取任何人');
  const nl = DB.listings.filter(l => ids.includes(l.uid)).length;
  const ns = DB.shifts.filter(x => ids.includes(x.uid)).length;
  if (!(await askConfirm(`移除這 <b>${ids.length}</b> 位？${nl || ns ? `<br>他們的 ${nl ? `<b>${nl}</b> 件案件` : ''}${nl && ns ? '與' : ''}${ns ? `<b>${ns}</b> 筆排班` : ''}也會一起刪除。` : ''}<br>這個動作無法復原。`, '移除'))) return;
  const set = new Set(ids);
  // 明確登記要從雲端刪掉的人 —— 同步端只認這份名單，不再自己推斷
  DB.users.filter(u => set.has(u.id) && u._uuid).forEach(u => SYNC.toDelete.add(u._uuid));
  DB.users.filter(u => set.has(u.id) && u.isLeader).forEach(dropLeader);
  DB.users = DB.users.filter(u => !set.has(u.id));
  SYNC.drop('listings', DB.listings.filter(l => set.has(l.uid)).map(l => l.id));
  SYNC.drop('shifts', DB.shifts.filter(x => set.has(x.uid)).map(x => x.id));
  DB.listings = DB.listings.filter(l => !set.has(l.uid));
  DB.shifts = DB.shifts.filter(x => !set.has(x.uid));
  UI.selU = new Set();
  save(); render(); toast(`已移除 ${ids.length} 人`);
};

/* 同一個編號出現好幾列：留第一列（雲端那份優先），其餘丟掉。 */
ACT.dedupe = async () => {
  const seen = new Set(), dup = [];
  DB.users.forEach(u => { if (seen.has(u.id)) dup.push(u); else seen.add(u.id); });
  if (!dup.length) return toast('沒有重複的列');
  if (!(await askConfirm(`清掉 <b>${dup.length}</b> 列重複資料？<br>每個編號只會留下一列，案件與排班不受影響。`, '清掉重複'))) return;
  const keep = new Set(); const out = [];
  DB.users.forEach(u => { if (!keep.has(u.id)) { keep.add(u.id); out.push(u); } });
  DB.users = out;
  save(); render(); toast(`已清掉 ${dup.length} 列`);
};

const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];
function coForm(c) { const n = DB.cohorts.length + 1; return `<form data-form="co" style="display:grid;gap:12px"><input type="hidden" name="id" value="${esc(c?.id || '')}"><div class="grid2"><label class="f full">名稱<input name="name" id="coN" required value="${esc(c?.name || `第${CN_NUM[n] || n}梯`)}"></label><label class="f">開訓日<input type="date" name="start" required value="${esc(c?.start || TODAY_S)}"></label><label class="f">結訓日<input type="date" name="end" required value="${esc(c?.end || ymd(addDays(TODAY, 63)))}"></label></div><div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">儲存</button></div></form>`; }
ACT.addCo = () => modal('新增梯次', coForm(null));
ACT.editCo = el => modal('編輯梯次', coForm(IX.c.get(el.dataset.id)));
FORMS.co = f => { const d = { name: f.name.value.trim(), start: f.start.value, end: f.end.value }; if (f.id.value) Object.assign(IX.c.get(f.id.value), d); else DB.cohorts.push({ id: 'c' + (Math.max(0, ...DB.cohorts.map(c => Number(c.id.slice(1)) || 0)) + 1), ...d }); save(); closeModal(); render(); toast('已儲存梯次'); };
function adShift() {
  const S = DB.settings.shift;
  return `<form class="card" data-form="shiftSet" style="display:grid;gap:14px;max-width:720px"><div class="grid2">
   <label class="f full">下個月班表截止日<span>每月幾號。學員隨時排得動本月（今天以後）；下個月的班過了這一天就定稿，只有院長與秘書能再異動。目前是每月 ${shiftCutoffDay()} 號，也就是本月的 ${md(shiftCutoffDate())}。</span><input type="number" name="cutoff" min="1" max="31" required value="${shiftCutoffDay()}"></label>
   <label class="f">最早可登記<select name="from">${timeOpts(S.from, '06:00', '23:00')}</select></label><label class="f">最晚可登記<select name="to">${timeOpts(S.to, '06:00', '23:30')}</select></label></div>
   <div><b style="font-size:14px">總表時段欄位</b><p class="mute" style="font-size:13.5px">排班大總表依這些時段分欄，學員登記時也會出現成快捷按鈕。</p>
   <div style="display:grid;gap:8px;margin-top:8px">${S.blocks.map((b, i) => `<div class="row" style="flex-wrap:nowrap"><select name="bs${i}" aria-label="時段 ${i + 1} 開始">${timeOpts(b[0], '06:00', '23:30')}</select><span>到</span><select name="be${i}" aria-label="時段 ${i + 1} 結束">${timeOpts(b[1], '06:00', '23:30')}</select><button type="button" class="btn sm ghost danger" data-act="delBlock" data-i="${i}">移除</button></div>`).join('')}</div>
   <button type="button" class="btn sm" style="margin-top:8px" data-act="addBlock">＋ 新增時段</button></div>

   <div><b style="font-size:14px">不開放排班的時段</b><p class="mute" style="font-size:13.5px">公司會議、教育訓練這類固定不排班的時間先劃掉，學員就登記不進去。<br>院長與秘書不受限制，還是可以代排 —— 總會有例外。</p>
   <div style="display:grid;gap:8px;margin-top:8px">${(S.closed || []).map((r, i) => `<div class="row" style="flex-wrap:wrap;gap:6px">
     <select name="cr${i}" data-chg="crRep" aria-label="不開放 ${i + 1} 重複方式" style="min-width:8em">${opt('everyday', '每天', r.rep)}${WD.map((w, d) => opt('w' + d, '每週' + w, r.rep)).join('')}${opt('date', '指定日期', r.rep)}</select>
     <input type="date" name="cd${i}" aria-label="不開放 ${i + 1} 日期" value="${esc(r.date || '')}"${r.rep === 'date' ? '' : ' disabled'} style="min-width:9em">
     <select name="cs${i}" aria-label="不開放 ${i + 1} 開始">${timeOpts(r.s, '06:00', '23:30')}</select><span>到</span><select name="ce${i}" aria-label="不開放 ${i + 1} 結束">${timeOpts(r.e, '06:00', '23:30')}</select>
     <input name="cn${i}" aria-label="不開放 ${i + 1} 說明" value="${esc(r.note || '')}" placeholder="原因（例如：全員會議）" style="flex:1 1 10em">
     <button type="button" class="btn sm ghost danger" data-act="delClosed" data-i="${i}">移除</button></div>`).join('') || '<p class="mute" style="font-size:14px">目前沒有限制，學員在開放的月份裡任何時段都排得進去。</p>'}</div>
   <button type="button" class="btn sm" style="margin-top:8px" data-act="addClosed">＋ 新增不開放時段</button></div>

   <div><button class="btn pri">儲存設定</button></div></form>`;
}
/* 選了「指定日期」才讓日期欄能填，其他重複方式關掉免得誤填 */
CHG.crRep = el => {
  const d = el.closest('.row')?.querySelector('input[type=date]');
  if (!d) return;
  d.disabled = el.value !== 'date';
  if (!d.disabled && !d.value) { d.value = TODAY_S; d.focus(); }
};
function readClosed(f) {
  return (DB.settings.shift.closed || []).map((r, i) => ({
    rep: f['cr' + i]?.value || r.rep,
    date: f['cd' + i]?.value || r.date || '',
    s: f['cs' + i]?.value || r.s,
    e: f['ce' + i]?.value || r.e,
    note: (f['cn' + i]?.value ?? r.note ?? '').trim()
  }));
}
ACT.addClosed = () => {
  const S = DB.settings.shift, f = $('[data-form=shiftSet]');
  S.blocks = readBlocks(f); S.closed = readClosed(f);
  S.closed.push({ rep: 'w3', date: '', s: '09:00', e: '12:00', note: '' });
  render();
};
ACT.delClosed = el => {
  const S = DB.settings.shift, f = $('[data-form=shiftSet]');
  S.blocks = readBlocks(f); S.closed = readClosed(f);
  S.closed.splice(Number(el.dataset.i), 1); render();
};
function readBlocks(f) { const S = DB.settings.shift; return S.blocks.map((b, i) => [f['bs' + i]?.value || b[0], f['be' + i]?.value || b[1]]); }
ACT.addBlock = () => { const S = DB.settings.shift; const f = $('[data-form=shiftSet]'); S.blocks = readBlocks(f); const last = S.blocks[S.blocks.length - 1] || ['18:00', '18:00']; S.blocks.push([last[1], fromMin(Math.min(toMin(last[1]) + 180, 23 * 60 + 30))]); render(); };
ACT.delBlock = el => { const S = DB.settings.shift; S.blocks = readBlocks($('[data-form=shiftSet]')); if (S.blocks.length <= 1) return toast('至少保留一個時段'); S.blocks.splice(Number(el.dataset.i), 1); render(); };
FORMS.shiftSet = f => {
  const bl = readBlocks(f).filter(b => toMin(b[1]) > toMin(b[0])).sort((a, b) => toMin(a[0]) - toMin(b[0]));
  if (!bl.length) return toast('時段的結束時間要晚於開始時間');
  const cl = readClosed(f).filter(r => toMin(r.e) > toMin(r.s) && (r.rep !== 'date' || r.date));
  Object.assign(DB.settings.shift, { cutoff: Math.min(31, Math.max(1, Number(f.cutoff.value) || 31)), from: f.from.value, to: f.to.value, blocks: bl, closed: cl });
  UI.bd = null; UI.shM = null; save(); render(); toast('排班設定已儲存');
};
/* ---- 考核 ----
   標準是「考核期間內，每一週要發幾件案、帶看幾組」。達成數不另外記一份，
   直接用學員在「我的案件」填的資料算 —— 案件的週次就是發案，帶看取
   每週數據的「帶看」欄。學員改案件，這裡跟著動，不會有兩套數字打架。 */
function adExam() {
  const E = examSet(), ws = examWeeks(E), F = UI.exF || (UI.exF = { co: '' });
  const form = `<form class="card" data-form="examSet" style="display:grid;gap:14px;max-width:720px">
   <label class="ck"><input type="checkbox" name="on"${E.on ? ' checked' : ''}><span>開啟考核（學員在「我的案件」會看到自己的進度）</span></label>
   <div class="grid2">
    <label class="f">考核開始<input type="date" name="from" value="${esc(E.from || '')}"></label>
    <label class="f">考核結束<input type="date" name="to" value="${esc(E.to || '')}"></label>
    <label class="f">每週案件宣傳<input type="number" name="cases" min="0" step="1" value="${E.cases}"></label>
    <label class="f">每週帶看組數<input type="number" name="shows" min="0" step="1" value="${E.shows}"></label>
   </div>
   <p class="mute" style="font-size:13.5px;margin:-4px 0 0">期間以「週」計算，跟系統其他統計一樣從星期一算起。${ws.length ? `目前設定涵蓋 <b>${ws.length}</b> 週（${wkLabel(ws[0])} 到 ${wkLabel(ws[ws.length - 1])}），全期需求是每人 <b>${ws.length * E.cases}</b> 件案件宣傳、<b>${ws.length * E.shows}</b> 組帶看。` : '填好起訖日期才會開始計算。'}</p>
   <div><button class="btn pri">儲存考核設定</button></div></form>`;

  if (!examOn()) return form + `<div class="empty" style="margin-top:12px">${E.from && E.to ? '考核還沒開啟，勾選上面那一格就會開始計算。' : '設定考核期間並開啟後，這裡會列出每位學員的達成狀況與落差。'}</div>`;

  let us = studentsOf().filter(u => !F.co || u.cohort === F.co);
  const rows = us.map(u => ({ u, st: examStat(u.id, E, ws) }));
  rows.sort((a, b) => (b.st.lateC + b.st.lateS) - (a.st.lateC + a.st.lateS) || a.u.id.localeCompare(b.u.id));
  const okN = rows.filter(r => r.st.ok).length, lateN = rows.filter(r => r.st.lateC || r.st.lateS).length;
  const cell = (got, due, need, unit) => {
    const short = Math.max(0, due - got);
    return `<td class="nw"><b class="${short ? 't-hot' : 't-ok'}">${got}</b> <span class="mute">/ ${need} ${unit}</span>${short ? `<br><small class="t-hot">目前進度差 ${short}</small>` : ''}</td>`;
  };
  const table = `<div class="scroll"><table class="tbl"><thead><tr><th>學員</th><th>梯次・組別</th><th>案件宣傳</th><th>帶看</th><th>還差</th><th>沒達標的週</th></tr></thead><tbody>${rows.map(({ u, st }) => `<tr>
    <td class="nw"><b>${esc(u.name)}</b> <span class="mute">${esc(u.id)}</span></td>
    <td class="nw"><span class="mute">${esc(coName(u.cohort))}・${esc(grpName(u))}</span></td>
    ${cell(st.cases, st.dueC, st.needC, '件')}
    ${cell(st.shows, st.dueS, st.needS, '組')}
    <td class="nw">${st.ok ? '<b class="t-ok">已達標</b>' : `${st.gapC ? `案件 <b class="t-hot">${st.gapC}</b> 件` : ''}${st.gapC && st.gapS ? '、' : ''}${st.gapS ? `帶看 <b class="t-hot">${st.gapS}</b> 組` : ''}`}</td>
    <td>${st.miss.length ? st.miss.map(w => `<span class="tag">${wkLabel(w)}</span>`).join(' ') : '<span class="mute">—</span>'}</td></tr>`).join('') || '<tr><td colspan="6"><div class="empty">這個條件下沒有學員</div></td></tr>'}</tbody></table></div>`;

  return form
    + `<h3 class="h3" style="margin-top:18px">達成狀況 <span class="mute">${rows.length} 位學員・${okN} 位已達全期標準・${lateN} 位進度落後</span></h3>`
    + `<div class="row" style="margin-bottom:8px"><select id="exCo" data-chg="exF" data-k="co" aria-label="梯次">${opt('', '全部梯次', F.co)}${DB.cohorts.map(c => opt(c.id, c.name, F.co)).join('')}</select></div>`
    + `<p class="mute" style="font-size:13.5px;margin:0 0 8px">「目前進度差」算的是已經過完的週；「還差」算的是整個考核期間的總需求。數字都來自學員「我的案件」裡的案件與每週帶看。</p>`
    + table;
}
CHG.exF = el => { UI.exF[el.dataset.k] = el.value; render(); };
FORMS.examSet = f => {
  const from = f.from.value, to = f.to.value;
  if (f.on.checked && !(from && to)) return toast('要開啟考核，請先填考核期間的起訖日期');
  if (from && to && to < from) return toast('考核結束日不能早於開始日');
  Object.assign(DB.settings.exam, {
    on: f.on.checked, from, to,
    cases: Math.max(0, Number(f.cases.value) || 0),
    shows: Math.max(0, Number(f.shows.value) || 0)
  });
  save(); render(); toast('考核設定已儲存');
};

function adPerm() {
  const cols = ['院長', '秘書', '助教', '守護長', '法務長', '組長', '學員'];
  return `<p class="mute" style="margin-bottom:10px;font-size:14px">原型目前的權限安排，依規格「秘書原則上與院長相同」，只差不能動院長帳號。哪裡要調整跟我說。</p><div class="scroll"><table class="tbl"><thead><tr><th>功能</th>${cols.map(c => `<th style="text-align:center">${c}</th>`).join('')}</tr></thead><tbody>${PERM_TABLE.map(([f, v]) => `<tr><td>${f}</td>${v.map(x => `<td style="text-align:center">${x ? '<b class="t-hot" aria-label="可以">●</b>' : '<span class="mute" aria-label="不行">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/* 被雲端蓋掉之前留下的那一份。比對目前的資料，把少掉的補回來。
   只補「雲端沒有、備份裡有」的，不動已經存在的東西。 */
function bakInfo() {
  /* 兩份都看：最近一次登入前的，以及歷來東西最多的那一份。
     哪一份補得回比較多就用哪一份 —— 資料出事往往過幾天才發現。 */
  const a = bakOne('shizhan-unsynced-bak'), b = bakOne('shizhan-bak-rich-v1');
  if (!a) return b;
  if (!b) return a;
  return b.n > a.n ? b : a;
}
function bakOne(key) {
  try {
    const raw = localStorage.getItem(key); if (!raw) return null;
    const b = JSON.parse(raw); if (!b || !b.db) return null;
    const miss = { listings: [], shifts: [], posts: [], logs: [], signups: [], groups: [] };
    const has = (arr, id) => (arr || []).some(x => x.id === id);
    /* ⚠️ 備份是登入前存的，舊版開機會先灌一整套示範資料，所以備份裡
       混著幾百筆假資料。不濾掉的話，「補回來」會把假排班、假案件
       全部塞進正式資料。只認得出主人的真實資料才補。 */
    const real = x => !x._demo;
    const owned = x => !x.uid || IX.u.get(x.uid);
    (b.db.listings || []).forEach(x => { if (real(x) && owned(x) && !has(DB.listings, x.id)) miss.listings.push(x); });
    (b.db.shifts || []).forEach(x => { if (real(x) && owned(x) && !has(DB.shifts, x.id)) miss.shifts.push(x); });
    (b.db.posts || []).forEach(x => { if (real(x) && (!x.by || IX.u.get(x.by)) && !has(DB.posts, x.id)) miss.posts.push(x); });
    /* 營業員課程的報名。⚠️ 2026-12-28 整批名單消失過一次，這份備份是
       雲端之外唯一還留著名單的地方，所以也要補得回來。 */
    (b.db.lic || []).forEach(s => {
      const cur = (DB.lic || []).find(x => x.id === s.id); if (!cur) return;
      (s.signups || []).forEach(n => {
        if (!IX.u.get(n) || (cur.signups || []).includes(n)) return;
        miss.signups.push({ sid: s.id, no: n, reg: (s.reg || {})[n] || null });
      });
    });
    /* 小組。⚠️ 2026-12-29 秘書分好的一整梯分組消失過一次 —— 當時分組根本
       不在備份的涵蓋範圍內，只能賭同步自己補回來。
       分組不是獨立一張表，是掛在人身上的三個欄位（組長的 groupName、
       組員的 leaderId），所以只能一個一個人比對。
       只補「現在沒有組」的人：備份是舊的，拿舊的分組去蓋現在的，等於把
       後來的調動整批洗掉。
       _ungroup 是院長真的把這個人設成未分組的旗標 —— 那就是他要的結果，
       不可以用備份覆寫回去。 */
    (b.db.users || []).forEach(x => {
      if (x._demo || !isStu(x)) return;
      const cur = IX.u.get(x.id);
      if (!cur || !isStu(cur) || cur.cohort !== x.cohort) return;   // 換過梯次就不是同一組的事了
      if (cur.isLeader || cur.leaderId || cur._ungroup) return;
      if (x.isLeader && x.groupName) miss.groups.push({ uid: x.id, isLeader: true, groupName: x.groupName });
      else if (x.leaderId && x.leaderId !== x.id) miss.groups.push({ uid: x.id, leaderId: x.leaderId });
    });
    const nowLogs = (DB.intern || {}).logs || {};
    Object.entries(((b.db.intern || {}).logs) || {}).forEach(([uid2, days]) =>
      Object.entries(days || {}).forEach(([d, lo]) => { if (!(nowLogs[uid2] || {})[d]) miss.logs.push({ uid: uid2, day: d, log: lo }); }));
    const n = miss.listings.length + miss.shifts.length + miss.posts.length + miss.logs.length + miss.signups.length + miss.groups.length;
    return { at: b.at, why: b.why, miss, n };
  } catch (e) { return null; }
}
ACT.bakRestore = async () => {
  const b = bakInfo(); if (!b || !b.n) return toast('沒有需要補回來的資料');
  if (!(await askConfirm(`把這 <b>${b.n}</b> 筆補回目前的資料？<br>只會補「現在沒有」的，已經存在的不會被覆蓋。`, '補回來'))) return;
  b.miss.listings.forEach(x => DB.listings.push(x));
  b.miss.shifts.forEach(x => DB.shifts.push(x));
  b.miss.posts.forEach(x => DB.posts.push(x));
  b.miss.signups.forEach(x => {
    const s = DB.lic.find(y => y.id === x.sid); if (!s) return;
    s.signups = s.signups || [];
    if (!s.signups.includes(x.no)) s.signups.push(x.no);
    if (x.reg) { s.reg = s.reg || {}; if (!s.reg[x.no]) s.reg[x.no] = x.reg; }
    SYNC.undrop('signups', x.sid + '\u0000' + x.no);
  });
  /* 先補組長、再補組員 —— 組員是掛在組長身上的，順序顛倒會掛到空的。 */
  b.miss.groups.filter(x => x.isLeader).forEach(x => {
    const u = IX.u.get(x.uid); if (!u || u.isLeader || u.leaderId) return;
    Object.assign(u, { isLeader: true, groupName: x.groupName, leaderId: u.id });
    delete u._ungroup; unplan(u.cohort, x.groupName);
  });
  b.miss.groups.filter(x => !x.isLeader).forEach(x => {
    const u = IX.u.get(x.uid), l = IX.u.get(x.leaderId);
    if (!u || u.isLeader || u.leaderId) return;
    if (!l || !l.isLeader || l.cohort !== u.cohort) return;   // 組長已經離院、或已經不是組長，就補不回去
    u.leaderId = l.id; delete u._ungroup;
  });
  if (b.miss.logs.length) {
    const ip = DB.intern || (DB.intern = { members: {}, progress: {}, checks: {}, logs: {}, feed: [], cheers: [], likes: {} });
    b.miss.logs.forEach(x => { (ip.logs[x.uid] || (ip.logs[x.uid] = {}))[x.day] = x.log; });
  }
  save(); render(); toast(`已補回 ${b.n} 筆，正在同步到雲端`);
};
ACT.bakDrop = async () => {
  if (!(await askConfirm('刪掉這份備份？確認資料都正常之後再刪。', '刪掉備份'))) return;
  try { localStorage.removeItem('shizhan-unsynced-bak'); localStorage.removeItem('shizhan-bak-rich-v1'); } catch (e) { /* */ }
  render(); toast('已刪除備份');
};

/* 作者或案主已經不在名單上的內容。
   示範資料被推上雲端之後就是這個樣子：貼文還在，作者是早就刪掉的假帳號，
   畫面上顯示「（已移除）」。真實資料不會這樣 —— 移除學員時他的案件與
   排班會一起刪掉，所以剩下的孤兒幾乎都是示範資料的殘留。 */
function orphanContent() {
  const alive = id => !!IX.u.get(id);
  return {
    posts: DB.posts.filter(p => p.by && !alive(p.by)),
    listings: DB.listings.filter(l => l.uid && !alive(l.uid)),
    shifts: DB.shifts.filter(x => x.uid && !alive(x.uid))
  };
}
ACT.dropOrphan = async () => {
  const o = orphanContent(), n = o.posts.length + o.listings.length + o.shifts.length;
  if (!n) return toast('沒有這樣的內容');
  if (!(await askConfirm(`刪除這 <b>${n}</b> 筆沒有主人的內容？<br>${o.posts.length} 則貼文（含案源）、${o.listings.length} 件案件、${o.shifts.length} 筆排班。<br>它們的作者已經不在名單上，畫面上顯示「（已移除）」。<br>這個動作無法復原。`, '刪除'))) return;
  const pid = new Set(o.posts.map(x => x.id)), lid = new Set(o.listings.map(x => x.id)), sid = new Set(o.shifts.map(x => x.id));
  SYNC.drop('posts', [...pid]); SYNC.drop('listings', [...lid]); SYNC.drop('shifts', [...sid]);
  DB.posts = DB.posts.filter(x => !pid.has(x.id));
  DB.listings = DB.listings.filter(x => !lid.has(x.id));
  DB.shifts = DB.shifts.filter(x => !sid.has(x.id));
  save(); render(); toast(`已刪除 ${n} 筆，正在同步`);
};

function adData() {
  const b = bakInfo();
  const o = orphanContent(), on = o.posts.length + o.listings.length + o.shifts.length;
  const orph = on ? `<div class="card full" style="border-color:var(--hot)"><b class="t-hot">有 ${on} 筆內容的作者已經不在名單上</b>
    <p class="mute" style="font-size:14px;margin:6px 0 10px">${o.posts.length} 則貼文（含放案源）、${o.listings.length} 件案件、${o.shifts.length} 筆排班。<br>
    畫面上它們的作者顯示「（已移除）」。這通常是示範資料被推上雲端的殘留 —— 院長、秘書、助教都沒有寫過這些內容。</p>
    <button class="btn danger" data-act="dropOrphan">刪掉這 ${on} 筆</button></div>` : '';
  const bak = b ? `<div class="card full" style="border-color:var(--hot)"><b class="t-hot">這台電腦有一份被覆蓋前的備份</b>
    <p class="mute" style="font-size:14px;margin:6px 0 10px">留存時間 ${esc(fmtAt(b.at))}（${esc(b.why || '')}）。<br>
    跟目前的資料比對，少了：<b>${b.miss.listings.length}</b> 件案件、<b>${b.miss.shifts.length}</b> 筆排班、<b>${b.miss.posts.length}</b> 則貼文、<b>${b.miss.logs.length}</b> 篇實習日誌、<b>${b.miss.signups.length}</b> 筆營業員課程報名、<b>${b.miss.groups.length}</b> 人沒有小組。<br>
    <span class="mute">（已排除示範資料，以及主人已經不在名單上的紀錄）</span></p>
    ${b.miss.listings.length ? `<p style="font-size:14px;margin:0 0 10px"><b>案件</b>：${b.miss.listings.slice(0, 8).map(x => esc(`${uName(x.uid)}／${x.title || '未命名'}`)).join('、')}${b.miss.listings.length > 8 ? ' …' : ''}</p>` : ''}
    ${b.miss.groups.length ? `<p style="font-size:14px;margin:0 0 10px"><b>小組</b>：${b.miss.groups.slice(0, 12).map(x => esc(`${uName(x.uid)}→${x.isLeader ? x.groupName + '（組長）' : (IX.u.get(x.leaderId)?.groupName || (b.miss.groups.find(y => y.uid === x.leaderId) || {}).groupName || uName(x.leaderId) + '組')}`)).join('、')}${b.miss.groups.length > 12 ? ' …' : ''}</p>` : ''}
    ${b.miss.signups.length ? `<p style="font-size:14px;margin:0 0 10px"><b>課程報名</b>：${[...new Set(b.miss.signups.map(x => uName(x.no)))].slice(0, 12).map(esc).join('、')}${b.miss.signups.length > 12 ? ' …' : ''}</p>` : ''}
    ${b.miss.shifts.length ? `<p style="font-size:14px;margin:0 0 10px"><b>排班</b>：${[...new Set(b.miss.shifts.map(x => uName(x.uid)))].slice(0, 8).map(esc).join('、')}${b.miss.shifts.length > 8 ? ' …' : ''}</p>` : ''}
    ${b.n ? `<button class="btn pri" data-act="bakRestore">把這 ${b.n} 筆補回來</button> ` : '<p class="mute" style="font-size:14px">目前的資料都有，沒有東西需要補。</p>'}
    <button class="btn ghost" data-act="bakDrop">刪掉備份</button></div>` : '';
  /* 雲端模式下不提供產生示範資料 —— 產生出來只會在下次登入被清掉，
     中間還有被推上雲端的風險。要展示的話用另一個瀏覽器、不要登入。 */
  const demoCard = MODE === 'live'
    ? `<div class="card"><b>示範資料</b><p class="mute" style="font-size:14px;margin:6px 0 0">雲端模式下不產生示範資料。這套系統現在跑的是真實資料，示範資料只會混淆視聽，而且有被推上雲端的風險。</p></div>`
    : `<div class="card"><b>重設示範資料</b><p class="mute" style="font-size:14px;margin:6px 0 12px">把所有資料還原成一開始的範例（這台瀏覽器裡的修改會清掉）。</p><button class="btn danger" data-act="resetDemo">重設示範資料</button></div>`;
  return orph + bak + `<div class="grid2" style="align-items:start">${demoCard}
   <div class="card"><b>匯出全部資料</b><p class="mute" style="font-size:14px;margin:6px 0 12px">下載目前所有資料（JSON），之後搬到正式平台時可以直接匯入。</p><button class="btn" data-act="exportJson">${ico('down')}下載 JSON</button></div>
   <div class="card" style="border-color:var(--hot)"><b>清空示範資料</b><p class="mute" style="font-size:14px;margin:6px 0 12px">把範例的學員、案件、貼文、排班、課程全部刪掉，留下一個乾淨的系統，再用 Excel 匯入真實名單。排班時段等設定會保留。<br><b class="t-hot">清空後會自動登出。</b></p><button class="btn danger" data-act="clearAll">清空示範資料</button></div></div>`;
}
ACT.resetDemo = async () => { if (await askConfirm('把所有資料還原成範例？這台瀏覽器裡的修改都會清掉。', '重設')) { const id = ME.id; resetDemo(); ME = IX.u.get(id) || IX.u.get('A001'); UI.rv = UI.rp = UI.bl = UI.bd = null; render(); toast('已重設示範資料'); } };
ACT.exportJson = () => saveText(`未來仲介研究所-房仲實戰學院_資料_${TODAY_S}.json`, JSON.stringify(DB, null, 1));

/* ========== 用 Excel 匯入名單 ========== */
let XLSX_P = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!XLSX_P) XLSX_P = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = () => res(window.XLSX); s.onerror = () => { XLSX_P = null; rej(new Error('xlsxlib')); }; document.head.appendChild(s); });
  return XLSX_P;
}
const HEAD = { id: ['編號', '學員編號', '學號', '帳號', 'id'], name: ['姓名', '名字', '學員姓名', 'name'], role: ['身分', '身份', '角色', '職稱', '職務'], cohort: ['梯次', '期別', '梯', '班別', '期數'], group: ['小組', '組別', '組名', '組', '所屬小組'], leader: ['組長'], phone: ['手機', '電話', '聯絡電話', '手機號碼', '行動電話'], pw: ['密碼', '初始密碼'] };
function mapHeader(row) { const m = {}; row.forEach((h, i) => { const t = String(h).trim().toLowerCase().replace(/\s/g, ''); for (const [k, syn] of Object.entries(HEAD)) if (m[k] == null && syn.includes(t)) m[k] = i; }); return m; }
const CNUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function cnToNum(t) { if (/^\d+$/.test(t)) return Number(t); if (t === '十') return 10; let m = t.match(/^十([一二三四五六七八九])$/); if (m) return 10 + CNUM[m[1]]; m = t.match(/^([一二三四五六七八九])十([一二三四五六七八九])?$/); if (m) return CNUM[m[1]] * 10 + (m[2] ? CNUM[m[2]] : 0); return CNUM[t] || null; }
function cohortNo(s) { const m = String(s).replace(/\s/g, '').match(/([0-9]+|[一二三四五六七八九十]+)/); return m ? cnToNum(m[1]) : null; }
function findCohort(t) { const ex = DB.cohorts.find(c => c.name === t); if (ex) return ex.id; const n = cohortNo(t); const c = n && DB.cohorts.find(x => cohortNo(x.name) === n); return c ? c.id : null; }
const ROLE_TXT = { 學員: 'student', 學生: 'student', 組長: 'leader', 小組長: 'leader', 助教: 'ta', 秘書: 'secretary', 守護長: 'guardian', 法務長: 'legal', 院長: 'dean' };
const YES = /^(是|y|yes|v|✓|o|1|組長)$/i, NO = /^(否|n|no|x|0)$/i;
const sheetRows = (X, wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false, blankrows: false });
function planImport(rows) {
  const hi = rows.findIndex((r, i) => i < 10 && mapHeader(r).name != null);
  if (hi < 0) return { error: '找不到「姓名」這一欄。請確認最上面有一列欄位名稱，例如：編號、姓名、身分、梯次、小組。可以先下載範本照著填。' };
  const H = mapHeader(rows[hi]), cell = (r, k) => H[k] == null ? '' : String(r[H[k]] ?? '').trim();
  const items = [], newCo = new Map(), seenId = new Set(), seenKey = new Set();
  rows.slice(hi + 1).forEach((r, i) => {
    if (r.every(v => !String(v).trim())) return;
    const it = { line: hi + i + 2, name: cell(r, 'name'), id: cell(r, 'id').toUpperCase(), roleTxt: cell(r, 'role'), coTxt: cell(r, 'cohort'), group: cell(r, 'group'), leaderTxt: cell(r, 'leader'), phone: cell(r, 'phone'), pw: cell(r, 'pw'), msgs: [], status: 'new' };
    items.push(it);
    if (!it.name) { it.status = 'error'; it.msgs.push('沒有姓名'); return; }
    let role = it.roleTxt ? ROLE_TXT[it.roleTxt.replace(/\s/g, '')] : 'student';
    if (!role) { it.msgs.push(`看不懂身分「${it.roleTxt}」，先當學員`); role = 'student'; }
    it.isLeader = role === 'leader' || YES.test(it.leaderTxt);
    it.role = role === 'leader' ? 'student' : role;
    if (it.role === 'dean' && !can(ME, 'setDean')) { it.status = 'error'; it.msgs.push('只有院長可以建立院長帳號'); return; }
    if (it.role === 'student') {
      if (!it.coTxt) { it.status = 'error'; it.msgs.push('學員要填梯次'); return; }
      it.cohort = findCohort(it.coTxt);
      if (!it.cohort) { const n = cohortNo(it.coTxt); const nm = n ? `第${CN_NUM[n] || n}梯` : it.coTxt; it.cohort = 'new:' + nm; newCo.set(nm, 1); }
    } else it.isLeader = false;
    if (it.id) {
      if (seenId.has(it.id)) { it.status = 'error'; it.msgs.push('編號在檔案裡重複'); return; }
      seenId.add(it.id);
      const ex = DB.users.find(u => u.id.toUpperCase() === it.id);
      if (ex) { if (!can(ME, 'editUser', ex)) { it.status = 'error'; it.msgs.push('不能修改院長帳號'); return; } it.status = 'update'; it.exist = ex.id; it.id = ex.id; }
    } else {
      const key = it.name + '|' + (it.cohort || it.role);
      if (seenKey.has(key)) { it.status = 'skip'; it.msgs.push('檔案裡重複出現'); return; }
      seenKey.add(key);
      const ex = DB.users.find(u => u.name === it.name && (it.role === 'student' ? u.cohort === it.cohort : u.role === it.role));
      if (ex) { it.status = 'skip'; it.exist = ex.id; it.msgs.push(`系統已有 ${ex.id}，略過（要更新請填編號）`); }
    }
  });
  const ok = items.filter(it => it.status === 'new' || it.status === 'update');
  const fileLeaders = new Map(), lk = (c, g) => c + '|' + g;
  ok.filter(it => it.role === 'student' && it.isLeader).forEach(it => {
    if (!it.group) it.group = it.name[0] + '組';
    const k = lk(it.cohort, it.group);
    if (fileLeaders.has(k) || leadersOf(it.cohort).some(l => l.groupName === it.group && l.id !== it.exist)) { it.msgs.push(`這一梯已經有「${it.group}」的組長，這列改成組員`); it.isLeader = false; }
    else fileLeaders.set(k, it);
  });
  ok.filter(it => it.role === 'student' && !it.isLeader).forEach(it => {
    const want = it.group || (it.leaderTxt && !YES.test(it.leaderTxt) && !NO.test(it.leaderTxt) ? it.leaderTxt : '');
    if (!want) return;
    const fl = fileLeaders.get(lk(it.cohort, want)) || [...fileLeaders.values()].find(l => l.cohort === it.cohort && l.name === want);
    const ex = !fl && leadersOf(it.cohort).find(l => l.groupName === want || l.name === want);
    if (fl) it.target = { file: fl }; else if (ex) it.target = { id: ex.id };
    else it.msgs.push((DB.groupPlan[it.cohort] || []).includes(want) ? `「${want}」還沒指定組長，先設為未分組` : `找不到「${want}」的組長，先設為未分組`);
  });
  const base = Math.max(0, ...DB.cohorts.map(c => Number(c.id.slice(1)) || 0));
  const coIds = {}; [...newCo.keys()].forEach((nm, i) => { coIds['new:' + nm] = 'c' + (base + i + 1); });
  const used = new Set(DB.users.map(u => u.id.toUpperCase())); items.forEach(it => it.id && used.add(it.id));
  const pre = { dean: 'A', secretary: 'S', ta: 'T', guardian: 'G', legal: 'L' };
  items.filter(it => it.status === 'new' && !it.id).forEach(it => {
    const p = it.role === 'student' ? (coIds[it.cohort] || it.cohort).replace('c', '') + '-' : pre[it.role];
    let n = 1; while (used.has((p + String(n).padStart(3, '0')).toUpperCase())) n++;
    it.id = p + String(n).padStart(3, '0'); it.autoId = true; used.add(it.id.toUpperCase());
  });
  return { items, newCo: [...newCo.keys()], coIds, newGroups: [...fileLeaders.values()].filter(l => !(l.exist && IX.u.get(l.exist)?.isLeader)) };
}
const impCo = (P, c) => c && c.startsWith('new:') ? c.slice(4) : coName(c);
function impGroup(it) {
  if (it.role !== 'student') return '—';
  if (it.isLeader) return `${it.group}（組長）`;
  if (it.target) return it.target.file ? it.target.file.group : IX.u.get(it.target.id).groupName;
  return '未分組';
}
async function handleRoster(file) {
  if (!file) return;
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return toast('請選 Excel（.xlsx、.xls）或 CSV 檔');
  const t = document.createElement('div'); t.className = 'toast busy'; t.textContent = '讀取名單中…'; document.body.appendChild(t);
  try {
    const X = await loadXLSX(), buf = await file.arrayBuffer();
    let wb;
    if (/\.csv$/i.test(file.name)) { let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('big5').decode(buf); } wb = X.read(text.replace(/^﻿/, ''), { type: 'string' }); }
    else wb = X.read(buf, { type: 'array' });
    const sheet = wb.SheetNames.find(n => sheetRows(X, wb, n).slice(0, 10).some(r => mapHeader(r).name != null)) || wb.SheetNames[0];
    UI.imp = { name: file.name, wb, sheet };
    showImport();
  } catch (e) { console.error(e); toast(e && e.message === 'xlsxlib' ? '讀取元件載入失敗，請檢查網路後再試' : '讀不到這個檔案，請確認是 Excel 或 CSV'); }
  finally { t.remove(); }
}
function showImport() {
  const I = UI.imp, X = window.XLSX;
  I.plan = planImport(sheetRows(X, I.wb, I.sheet));
  const P = I.plan;
  const sheetSel = I.wb.SheetNames.length > 1 ? `<label class="f" style="max-width:280px">工作表<select id="impSh" data-chg="impSheet">${I.wb.SheetNames.map(n => opt(n, n, I.sheet)).join('')}</select></label>` : '';
  if (P.error) { modal('匯入名單', `<p class="mute" style="margin-bottom:8px">${esc(I.name)}</p><p>${esc(P.error)}</p>${sheetSel}<div class="foot"><button class="btn" data-act="impTpl">${ico('down')}下載範本</button><button class="btn pri" data-act="closeModal">好</button></div>`); return; }
  const n = s => P.items.filter(it => it.status === s).length, go = n('new') + n('update');
  const ST = { new: ['ok', '新增'], update: ['info', '更新'], skip: ['wait', '略過'], error: ['deal', '有問題'] };
  const rows = P.items.map(it => `<tr><td class="num mute">${it.line}</td><td><span class="stamp ${ST[it.status][0]}">${ST[it.status][1]}</span></td><td class="nw">${esc(it.id || '')}${it.autoId ? ' <span class="mute" style="font-size:12.5px">自動</span>' : ''}</td><td class="nw"><b>${esc(it.name || '（空白）')}</b></td><td class="nw">${it.role ? (it.isLeader ? '組長' : ROLES[it.role].n) : ''}</td><td class="nw">${it.role === 'student' && it.cohort ? esc(impCo(P, it.cohort)) + (it.cohort.startsWith('new:') ? ' <span class="tag red">新</span>' : '') : '—'}</td><td class="nw">${esc(impGroup(it))}</td><td style="font-size:13.5px;color:${it.status === 'error' ? 'var(--red)' : 'var(--warm)'}">${it.msgs.map(esc).join('；')}</td></tr>`).join('');
  modal('確認匯入名單', `<p class="mute" style="margin:-6px 0 12px">${esc(I.name)}・讀到 ${P.items.length} 列。先看一下對不對，按「確認建檔」才會寫進系統。</p>${sheetSel}
   <div class="todo" style="margin:0 0 10px"><a class="hot" style="cursor:default">新增 ${n('new')} 人</a><a style="cursor:default">更新 ${n('update')} 人</a><a style="cursor:default">略過 ${n('skip')} 列</a>${n('error') ? `<a style="cursor:default;color:var(--red)">有問題 ${n('error')} 列（不會匯入）</a>` : ''}</div>
   ${P.newCo.length ? `<p style="font-size:14.5px">會新增梯次：<b>${P.newCo.map(esc).join('、')}</b></p>` : ''}
   ${P.newGroups.length ? `<p style="font-size:14.5px;margin-top:4px">會建立小組：${P.newGroups.map(l => `<b>${esc(l.group)}</b>（${esc(impCo(P, l.cohort))}，組長 ${esc(l.name)}）`).join('、')}</p>` : ''}
   <div class="scroll" style="max-height:46vh;overflow-y:auto;margin-top:10px;border:1px solid var(--line);border-radius:10px"><table class="tbl mid imp"><thead><tr><th class="num">列</th><th>狀態</th><th>編號</th><th>姓名</th><th>身分</th><th>梯次</th><th>小組</th><th>說明</th></tr></thead><tbody>${rows}</tbody></table></div>
   <div class="row" style="margin-top:14px"><label class="f" style="flex:0 1 260px">沒填密碼的人，初始密碼<input id="impPw" value="1234" minlength="4"></label></div>
   <div class="foot"><label class="btn ghost" style="cursor:pointer;margin-right:auto">換一個檔案<input type="file" class="sr" accept=".xlsx,.xls,.csv" data-chg="impFile"></label><button class="btn" data-act="closeModal">取消</button><button class="btn pri" data-act="impGo"${go ? '' : ' disabled'}>確認建檔（${go} 人）</button></div>`, { wide: true });
}
CHG.impFile = el => { const f = el.files[0]; el.value = ''; handleRoster(f); };
CHG.impSheet = el => { UI.imp.sheet = el.value; showImport(); };
{
  const zone = e => e.target.closest && e.target.closest('[data-xdrop]');
  document.addEventListener('dragover', e => { const z = zone(e); if (z) { e.preventDefault(); z.classList.add('over'); } });
  document.addEventListener('dragleave', e => { const z = zone(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
  document.addEventListener('drop', e => { const z = zone(e); if (!z) return; e.preventDefault(); z.classList.remove('over'); handleRoster(e.dataTransfer?.files?.[0]); });
}
ACT.impGo = async () => {
  const P = UI.imp?.plan; if (!P || !can(ME, 'admin')) return;
  const defPw = ($('#impPw')?.value || '').trim() || '1234';
  P.newCo.forEach(nm => DB.cohorts.push({ id: P.coIds['new:' + nm], name: nm, start: TODAY_S, end: ymd(addDays(TODAY, 63)) }));
  const co = c => (c && P.coIds[c]) || c;
  const acct = [];
  const live = P.items.filter(it => it.status === 'new' || it.status === 'update');
  live.forEach(it => {
    const cohort = it.role === 'student' ? co(it.cohort) : undefined;
    let u;
    if (it.status === 'update') {
      u = IX.u.get(it.exist);
      if (u.isLeader && (it.role !== 'student' || !it.isLeader)) dropLeader(u);
      Object.assign(u, { name: it.name, role: it.role });
      if (it.phone) u.phone = it.phone;
      if (it.pw) u.pw = it.pw;
      if (it.role === 'student') { if (u.cohort !== cohort) u.leaderId = null; u.cohort = cohort; } else { delete u.cohort; u.leaderId = null; u.isLeader = false; }
    } else {
      u = { id: it.id, pw: it.pw || defPw, name: it.name, role: it.role };
      if (it.phone) u.phone = it.phone;
      if (it.role === 'student') Object.assign(u, { cohort, isLeader: false, leaderId: null });
      DB.users.push(u);
    }
    if (it.role === 'student' && it.isLeader) { Object.assign(u, { isLeader: true, groupName: it.group, leaderId: u.id }); unplan(u.cohort, it.group); }
    it.uid = u.id;
    if (it.status === 'new' || it.pw) acct.push([u.id, u.name, it.isLeader ? '組長' : ROLES[u.role].n, cohort ? impCo(P, it.cohort) : '', '', u.pw, it]);
  });
  live.forEach(it => { if (it.role === 'student' && !it.isLeader && it.target) { const u = DB.users.find(x => x.id === it.uid); u.leaderId = it.target.file ? it.target.file.uid : it.target.id; } });

  /* 雲端模式：真的去 Supabase 建帳號。少了這一步，匯入的人只存在本機，
     下一次 pull 就會被雲端那份覆蓋掉 —— 學員「過一陣子就消失」的原因。 */
  reindex();   // ⚠️ 新人是 DB.users.push 進去的，索引要先更新，否則下面查不到
  let cloudErr = '';
  if (MODE === 'live' && SYNC.on) {
    const need = live.filter(it => it.status === 'new')
      .map(it => IX.u.get(it.uid))
      .filter(Boolean)
      .map(u => ({ student_no: u.id, name: u.name, role: u.role, cohort_id: u.cohort || null, is_leader: !!u.isLeader }));
    if (need.length) {
      const t = document.createElement('div'); t.className = 'toast busy';
      t.textContent = `正在建立 ${need.length} 個雲端帳號…`; document.body.appendChild(t);
      const r = await AUTH.createUsers(need);
      t.remove();
      if (!r.ok) cloudErr = r.msg;
      else {
        r.created.forEach(c2 => {
          const u = IX.u.get(c2.student_no);
          if (u) { u._uuid = null; u.pw = c2.password; }          // 密碼改用系統產生的
          const row = acct.find(a => a[0] === c2.student_no);
          if (row) row[5] = c2.password;
        });
        if (r.failed.length) cloudErr = r.failed.map(f => `${f.student_no}：${f.reason}`).join('；');
      }
    }
  }
  save();
  acct.forEach(a => { const u = IX.u.get(a[0]); a[4] = isStu(u) ? grpName(u) : ''; a.pop(); });
  UI.impDone = acct;
  const nNew = live.filter(it => it.status === 'new').length, nUp = live.length - nNew;
  closeModal(); UI.adTab = 'people'; render();
  // 重新拉一次，把 Supabase 配發的 uuid 接回本機，之後的異動才推得上去
  if (MODE === 'live' && SYNC.on && !cloudErr) { await SYNC.push(); await SYNC.pull(); render(); }
  modal('名單建檔完成', `${cloudErr ? `<div class="syncerr" style="margin-bottom:10px"><b>⚠ 雲端帳號沒有建立成功</b><br>${esc(cloudErr)}<br>這些人目前只存在這台電腦，其他人看不到，而且重新整理後可能消失。請把這段訊息給工程師。</div>` : ''}<p style="font-size:16px">新增 <b>${nNew}</b> 人${nUp ? `、更新 <b>${nUp}</b> 人` : ''}${P.newCo.length ? `，新增梯次 ${P.newCo.map(esc).join('、')}` : ''}${P.newGroups.length ? `，建立 ${P.newGroups.length} 個小組` : ''}。</p>
   ${acct.length ? `<p class="mute" style="margin-top:8px;font-size:14.5px">下面是 ${acct.length} 個帳號的登入資料，可以下載成 Excel 或複製後發給學員。</p><div class="scroll" style="max-height:40vh;overflow-y:auto;margin-top:10px;border:1px solid var(--line);border-radius:10px"><table class="tbl"><thead><tr><th>編號</th><th>姓名</th><th>身分</th><th>梯次</th><th>小組</th><th>初始密碼</th></tr></thead><tbody>${acct.map(a => `<tr>${a.map((v, i) => `<td class="nw"${i === 0 ? ' style="font-weight:700"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
   <div class="foot">${acct.length ? `<button class="btn" data-act="impCopy">${ico('copy')}複製帳號密碼</button><button class="btn" data-act="impAcct">${ico('down')}下載帳號清單 Excel</button>` : ''}<button class="btn pri" data-act="closeModal">完成</button></div>`, { wide: true });
};
ACT.impAcct = () => runExport(async () => {
  const X = await loadXLSX();
  const ws = X.utils.aoa_to_sheet([['編號', '姓名', '身分', '梯次', '小組', '初始密碼'], ...UI.impDone]);
  ws['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 10 }];
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, '帳號清單');
  await saveBlob(`學員帳號清單_${TODAY_S}.xlsx`, new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })]), 'file');
}, '正在產生 Excel…');
ACT.impCopy = () => copyText(`未來仲介研究所-房仲實戰學院 學員系統帳號\n${UI.impDone.map(a => `${a[1]}（${a[3] || a[2]}${a[4] ? '・' + a[4] : ''}）編號 ${a[0]}，密碼 ${a[5]}`).join('\n')}\n登入後請到「我的資料」修改密碼。`);
ACT.impTpl = () => runExport(async () => {
  const X = await loadXLSX(), nxt = DB.cohorts.length + 1, cn = `第${CN_NUM[nxt] || nxt}梯`;
  const ws = X.utils.aoa_to_sheet([['編號', '姓名', '身分', '梯次', '小組', '手機', '密碼'], ['', '王小明', '組長', cn, '衝刺組', '0912-345-678', ''], ['', '陳美玲', '學員', cn, '衝刺組', '', ''], ['', '林志豪', '學員', cn, '衝刺組', '', ''], ['', '黃怡君', '組長', cn, '旭日組', '', ''], ['', '張家豪', '學員', cn, '旭日組', '', ''], ['', '李助教', '助教', '', '', '', '']]);
  ws['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 14 }, { wch: 8 }];
  const help = X.utils.aoa_to_sheet([['欄位', '怎麼填'], ['編號', '選填。空白的話系統自動編號（例如 6-001）。填了系統裡已有的編號，會更新那個人的資料。'], ['姓名', '必填。'], ['身分', '學員、組長、助教、秘書、守護長、法務長。空白就當學員。'], ['梯次', '學員和組長必填，寫「第六梯」或「6」都可以。系統沒有的梯次會自動新增。'], ['小組', '組長那一列寫他帶的組名；組員寫同一個組名就會分到他底下。也可以寫組長的名字。'], ['手機', '選填。'], ['密碼', '選填。空白就用匯入時設定的初始密碼（預設 1234）。'], ['', '範例的人名都是示範，請換成你的名單。']]);
  help['!cols'] = [{ wch: 8 }, { wch: 70 }];
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, '名單'); X.utils.book_append_sheet(wb, help, '填寫說明');
  await saveBlob('學員名單範本.xlsx', new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })]), 'file');
}, '正在產生範本…');
