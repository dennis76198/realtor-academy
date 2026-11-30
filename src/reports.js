/* ========== 數據報表 ========== */
function scopeOf(R) {
  if (!can(ME, 'reportsAll')) { const ldr = ME; return { name: ldr.groupName, cohorts: [ME.cohort], leaders: [ldr], lock: true }; }
  const cohorts = R.co ? [R.co] : DB.cohorts.map(c => c.id);
  return { name: R.co ? coName(R.co) : '全院', cohorts, leaders: cohorts.flatMap(c => leadersOf(c)), lock: false };
}
const mcols = (keys = METRICS.map(m => m[0])) => METRICS.filter(m => keys.includes(m[0]));
function mrow(a, keys) { return mcols(keys).map(([k]) => `<td class="num">${nf(a[k])}</td>`).join(''); }
function mhead(keys) { return mcols(keys).map(([, l]) => `<th class="num">${l}</th>`).join(''); }
function reportBody(R, forExport) {
  const S = scopeOf(R), wk = R.wk, pw = wkAdd(wk, -1), weeks = weeksBack(6, wk);
  const users = S.lock ? studentsOf({ leader: ME.id }) : DB.users.filter(u => isStu(u) && S.cohorts.includes(u.cohort));
  const ls = lsOf(users);
  const a = aggr(ls, wk), b = aggr(ls, pw);
  const d = a.shows - b.shows;
  const title = `${esc(S.name)}本週帶看 ${nf(a.shows)} 組，${d === 0 ? '和上週持平' : `比上週${d > 0 ? '多' : '少'} ${nf(Math.abs(d))} 組`}`;
  const ser = weeks.map(w => aggr(ls, w));
  const labs = weeks.map(w => md(w)), tl = i => wkLabel(weeks[i]);
  let h = `<h2 style="font:700 clamp(22px,2.6vw,28px)/1.25 'Noto Serif TC',serif;margin:6px 0 12px">${title}</h2>`
    + figs([['發案', a.cases, b.cases, '件'], ['發文', a.posts, b.posts, '則'], ['瀏覽', a.views, b.views, ''], ['買方', a.buyers, b.buyers, '組'], ['帶看', a.shows, b.shows, '組'], ['熱客戶', a.hot, b.hot, '位'], ['斡旋', a.offers, b.offers, '件'], ['成交', a.deals, b.deals, '件']])
    + `<div class="charts" style="margin-top:20px"><div class="chart"><h4>每週發案 <span class="mute">件</span></h4>${vbars(ser.map(x => x.cases), labs, 5, '件', tl)}</div><div class="chart"><h4>每週帶看 <span class="mute">組</span></h4>${vbars(ser.map(x => x.shows), labs, 5, '組', tl)}</div><div class="chart"><h4>客戶考慮情形 <span class="mute">當週新登記</span></h4>${stackTemps(weeks.map((w, i) => ({ label: md(w), ...ser[i] })))}</div></div>`;
  if (!S.lock && !R.co) {
    let tot = blank();
    const rows = DB.cohorts.map(c => { const x = aggr(lsOf(studentsOf({ cohort: c.id })), wk); tot = sumT(tot, x); return `<tr data-brk><td class="nw"><b>${esc(c.name)}</b></td><td class="num">${studentsOf({ cohort: c.id }).length}</td>${mrow(x)}</tr>`; }).join('');
    h += `<h3 class="h3">各梯本週總表 <span class="mute">${wkLabel(wk)}</span></h3><div class="scroll"><table class="tbl"><thead><tr><th>梯次</th><th class="num">學員</th>${mhead()}</tr></thead><tbody>${rows}</tbody><tfoot><tr><td>合計</td><td class="num">${users.length}</td>${mrow(tot)}</tr></tfoot></table></div>`;
  }
  h += `<h3 class="h3">${esc(S.name)}每週明細 <span class="mute">近 6 週</span></h3><div class="scroll"><table class="tbl"><thead><tr><th>週次</th>${mhead()}</tr></thead><tbody>${weeks.slice().reverse().map((w, i) => `<tr data-brk${w === wk ? ' style="font-weight:700"' : ''}><td class="nw">${wkLabel(w)}</td>${mrow(ser[5 - i])}</tr>`).join('')}</tbody></table></div>`;
  const keys = ['cases', 'posts', 'buyers', 'shows', 'hot', 'warm', 'cold', 'offers', 'deals'];
  const byShows = (x, y) => y.a.shows - x.a.shows || y.a.cases - x.a.cases;
  const grpOf = l => { const m = studentsOf({ leader: l.id }); return { l, m, a: aggr(lsOf(m), wk) }; };
  /* 全院視角用三層：梯次 → 小組 → 個人。只看一梯（或組長本人）時沒有
     第一層，維持兩層就好，不然每次都要多點一下。 */
  const byCo = !S.lock && !R.co;
  const pad = d => d ? ` style="padding-left:${(d * 1.6).toFixed(1)}em"` : '';
  const isOpen = k => forExport ? R.expAll : !!UI.open[k];
  const exp = (k, open, label) => forExport ? label
    : `<button class="exp" data-act="rowOpen" data-k="${esc(k)}" aria-expanded="${!!open}">${open ? '−' : '+'} ${label}</button>`;

  const memRows = (m, d) => m.map(u => ({ u, a: aggr(IX.byUser.get(u.id) || [], wk) })).sort(byShows)
    .map(({ u, a }) => `<tr class="sub" data-brk><td class="nw"${pad(d)}>${esc(u.name)}${u.isLeader ? ' <span class="tag">組長</span>' : ''}</td><td></td>${mrow(a, keys)}</tr>`).join('');

  /* 一梯之內的小組，外加該梯沒選組長的人 */
  const grpRows = (gs, un, d, kp) => {
    let out = gs.map((g, i) => {
      const k = 'g' + g.l.id, open = S.lock || isOpen(k);
      return `<tr class="grp" data-brk><td class="nw"${pad(d)}>${exp(k, open, `${i + 1}. ${esc(g.l.groupName)}`)}<span class="mute" style="font-weight:400;font-size:13px"> 組長 ${esc(g.l.name)}</span></td><td class="nw mute">${g.m.length} 人</td>${mrow(g.a, keys)}</tr>${open ? memRows(g.m, d + 1) : ''}`;
    }).join('');
    if (un.length) {
      const k = 'un' + kp, open = isOpen(k);
      out += `<tr class="grp" data-brk><td class="nw"${pad(d)}>${exp(k, open, '未分組')}</td><td class="nw mute">${un.length} 人</td>${mrow(aggr(lsOf(un), wk), keys)}</tr>${open ? memRows(un, d + 1) : ''}`;
    }
    return out;
  };

  const rowsG = byCo
    ? DB.cohorts.map(c => {
      const st = studentsOf({ cohort: c.id }), k = 'co' + c.id, open = isOpen(k);
      const inner = open ? grpRows(leadersOf(c.id).map(grpOf).sort(byShows), st.filter(u => !u.leaderId), 1, c.id) : '';
      return `<tr class="grp" data-brk><td class="nw">${exp(k, open, `<b>${esc(c.name)}</b>`)}</td><td class="nw mute">${st.length} 人</td>${mrow(aggr(lsOf(st), wk), keys)}</tr>${inner}`;
    }).join('')
    : grpRows(S.leaders.map(grpOf).sort(byShows), S.lock ? [] : users.filter(u => !u.leaderId), 0, R.co || 'me');

  h += `<h3 class="h3">${byCo ? '各梯小組與個人' : '小組與個人'} <span class="mute">${wkLabel(wk)}・依帶看排序${S.lock ? '' : byCo ? '，點梯次展開小組，再點小組展開組員' : '，點小組展開組員'}</span></h3><div class="scroll"><table class="tbl"><thead><tr><th>${byCo ? '梯次／小組' : '小組'}</th><th>人數</th>${mhead(keys)}</tr></thead><tbody>${rowsG}</tbody></table></div>`;
  return h;
}
V.reports = () => {
  const R = UI.rp || (UI.rp = { co: can(ME, 'reportsAll') ? '' : ME.cohort, wk: CUR_WEEK });
  const lock = !can(ME, 'reportsAll');
  const weeks = weeksBack(8);
  return ph('數據報表', lock ? `${esc(ME.groupName)}的組內數據：個人累計成小組總和。` : '個人數據累計到小組，小組再累計到每一梯。', `<button class="btn sm" data-act="repCsv">${ico('down')}明細 CSV</button><button class="btn sm" data-act="repPng">${ico('img')}圖檔</button><button class="btn sm" data-act="repPdf">${ico('doc')}PDF</button>`)
    + `<div class="row">${lock ? '' : `<select id="rpCo" data-chg="rp" data-k="co" aria-label="梯次">${opt('', '全院（所有梯次）', R.co)}${DB.cohorts.map(c => opt(c.id, c.name, R.co)).join('')}</select>`}
      <select id="rpW" data-chg="rp" data-k="wk" aria-label="週次">${weeks.slice().reverse().map(w => opt(w, wkLabel(w) + (w === CUR_WEEK ? '（本週）' : ''), R.wk)).join('')}</select></div>`
    + `<div id="rep">${reportBody(R)}</div>`;
};
CHG.rp = el => { UI.rp[el.dataset.k] = el.value; render(); };
ACT.rowOpen = el => { const k = el.dataset.k; UI.open[k] = !UI.open[k]; render(); };
function repExportNode() {
  const R = { ...UI.rp, expAll: true }, S = scopeOf(R);
  return stage(`<div class="ex" style="width:1180px"><div class="xh"><div><h1>未來仲介研究所-房仲實戰學院・數據報表</h1><p>${esc(S.name)}・${wkLabel(R.wk)}（第 ${wkNo(R.wk)} 週）</p></div><p>產出時間 ${fmtAt(new Date().toISOString())}</p></div>${reportBody(R, true)}</div>`);
}
ACT.repPng = () => runExport(async () => toPNG(repExportNode(), `數據報表_${scopeOf(UI.rp).name}_${UI.rp.wk}.png`));
ACT.repPdf = () => runExport(async () => toPDF(repExportNode(), `數據報表_${scopeOf(UI.rp).name}_${UI.rp.wk}.pdf`, 'l'));
ACT.repCsv = () => {
  const R = UI.rp, S = scopeOf(R), weeks = weeksBack(6, R.wk);
  const users = S.lock ? studentsOf({ leader: ME.id }) : DB.users.filter(u => isStu(u) && S.cohorts.includes(u.cohort));
  const head = ['梯次', '小組', '組長', '學員編號', '姓名', '週次', ...METRICS.map(m => m[1])];
  const rows = [head];
  users.forEach(u => { const ls = IX.byUser.get(u.id) || []; const ld = IX.u.get(u.leaderId); weeks.forEach(w => { const a = aggr(ls, w); rows.push([coName(u.cohort), ld?.groupName || '未分組', ld?.name || '', u.id, u.name, wkLabel(w), ...METRICS.map(m => a[m[0]])]); }); });
  saveText(`數據明細_${S.name}_${weeks[0]}_${R.wk}.csv`, toCSV(rows));
};

/* ========== 週快報與 DM ========== */
function bulData(B) {
  const wk = B.wk, pw = wkAdd(wk, -1);
  const users = DB.users.filter(u => isStu(u) && (!B.co || u.cohort === B.co));
  const ls = lsOf(users);
  const a = aggr(ls, wk), b = aggr(ls, pw);
  const cos = (B.co ? DB.cohorts.filter(c => c.id === B.co) : DB.cohorts).map(c => ({ c, a: aggr(lsOf(studentsOf({ cohort: c.id })), wk) }));
  const groups = (B.co ? leadersOf(B.co) : leadersOf()).map(l => ({ l, a: aggr(lsOf(studentsOf({ leader: l.id })), wk) })).sort((x, y) => y.a.shows - x.a.shows || y.a.cases - x.a.cases).slice(0, 5);
  const per = users.map(u => ({ u, a: aggr(IX.byUser.get(u.id) || [], wk) }));
  const top = k => per.slice().sort((x, y) => y.a[k] - x.a[k])[0];
  const stars = [['發案王', top('cases'), 'cases', '件'], ['帶看王', top('shows'), 'shows', '組'], ['熱度王', top('hot'), 'hot', '位熱客戶']].filter(s => s[1] && s[1].a[s[2]] > 0);
  const deals = ls.filter(l => l.deal && l.deal.week === wk);
  const lastDean = sortPosts(DB.posts.filter(p => p.zone === 'dean' && p.kind === 'note'))[0];
  const note = B.note ?? (lastDean ? lastDean.title + '。' + lastDean.body : '');
  return { wk, a, b, cos, groups, stars, deals, note, scope: B.co ? coName(B.co) : '全院', n: users.length };
}
const pct = (a, b) => b ? `${a >= b ? '+' : '−'}${Math.round(Math.abs(a - b) / b * 100)}%` : '';
function newsHTML(B) {
  const D = bulData(B), a = D.a, b = D.b;
  const k = [['發案', a.cases, b.cases, '件'], ['發文', a.posts, b.posts, '則'], ['瀏覽', a.views, b.views, '次'], ['買方', a.buyers, b.buyers, '組'], ['帶看', a.shows, b.shows, '組'], ['熱客戶', a.hot, b.hot, '位']];
  const gmax = Math.max(1, ...D.groups.map(g => g.a.shows));
  const tt = a.hot + a.warm + a.cold || 1;
  return `<div class="nws" id="nws">
   <div class="nws-mast"><div><div class="nws-k">未來仲介研究所-房仲實戰學院</div><div class="nws-t">週快報</div></div><div class="nws-wk"><b>第 ${wkNo(D.wk)} 週</b><br>${wkLabel(D.wk)}<br>${esc(D.scope)}・${D.n} 位學員</div></div>
   <div class="nws-head">${esc(D.scope)}本週帶看 ${nf(a.shows)} 組，發案 ${nf(a.cases)} 件${b.shows ? `，帶看比上週 ${pct(a.shows, b.shows)}` : ''}</div>
   <div class="nws-kpi">${k.map(([l, v, p, u]) => `<div><span>${l}</span><b>${nf(v)}<small>${u}</small></b><em class="${v >= p ? 'up' : 'dn'}">${v === p ? '持平' : (v > p ? '+' : '−') + nf(Math.abs(v - p))} 比上週</em></div>`).join('')}</div>
   <div class="nws-cols"><div>
     <h3>各梯戰況</h3><table class="nws-tb"><thead><tr><th>梯次</th><th>發案</th><th>帶看</th><th>熱</th><th>斡旋</th><th>成交</th></tr></thead><tbody>${D.cos.map(({ c, a }) => `<tr><td>${esc(c.name)}</td><td>${a.cases}</td><td>${a.shows}</td><td>${a.hot}</td><td>${a.offers}</td><td>${a.deals}</td></tr>`).join('')}</tbody></table>
     <h3>小組帶看排行</h3>${D.groups.map((g, i) => `<div class="nws-bar"><span>${i + 1}. ${esc(g.l.groupName)}</span><div><i style="width:${(g.a.shows / gmax * 100).toFixed(1)}%"></i></div><b>${g.a.shows}</b></div>`).join('')}
   </div><div>
     <h3>本週之星</h3>${D.stars.map(([t, s, key, u]) => `<div class="nws-star"><span class="nws-seal">${t[0]}${t[1]}</span><div><small>${t}</small><b>${esc(s.u.name)}</b><span>${esc(coName(s.u.cohort))}・${esc(grpName(s.u))}・${nf(s.a[key])} ${u}</span></div></div>`).join('') || '<p>本週尚無數據</p>'}
     <h3>客戶溫度</h3><div class="nws-temp">${['hot', 'warm', 'cold'].map(t => a[t] ? `<i class="${t}" style="flex:${a[t]}"></i>` : '').join('')}</div><div class="nws-tl">${['hot', 'warm', 'cold'].map(t => `<span>${TEMPS[t]} ${a[t]} 位（${Math.round(a[t] / tt * 100)}%）</span>`).join('')}</div>
     <h3>成交喜報</h3>${D.deals.length ? D.deals.slice(0, 4).map(l => `<div class="nws-deal"><b>賀</b><span>${esc(uName(l.uid))}・${esc(l.district)}${esc(l.type)}<br><small>${esc(l.title)}</small></span></div>`).join('') : '<p>本週還在醞釀中，下週見！</p>'}
   </div></div>
   ${D.note ? `<div class="nws-note"><b>院長叮嚀</b><p>${esc(D.note)}</p></div>` : ''}
   <div class="nws-foot"><span>未來仲介研究所-房仲實戰學院 學員系統</span><span>產出 ${fmtAt(new Date().toISOString())}</span></div></div>`;
}
function dmHTML(B) {
  const D = bulData(B), a = D.a;
  return `<div class="dm" id="dm"><div class="dm-top"><span class="dm-seal">實戰</span><div><b>未來仲介研究所-房仲實戰學院</b><br>第 ${wkNo(D.wk)} 週戰報・${wkLabel(D.wk)}</div></div>
   <div class="dm-big"><small>${esc(D.scope)}本週帶看</small><b>${nf(a.shows)}</b><span>組</span></div>
   <div class="dm-row"><div><b>${nf(a.cases)}</b><small>件發案</small></div><div><b>${nf(a.buyers)}</b><small>組買方</small></div><div><b>${nf(a.hot)}</b><small>位熱客戶</small></div></div>
   <div class="dm-stars">${D.stars.map(([t, s, key, u]) => `<div><small>${t}</small><b>${esc(s.u.name)}</b><span>${nf(s.a[key])} ${u.replace('熱客戶', '')}</span></div>`).join('')}</div>
   <div class="dm-foot">${D.deals.length ? `<b>賀</b> 本週成交 ${D.deals.length} 件：${D.deals.slice(0, 3).map(l => esc(uName(l.uid))).join('、')}` : `<b>衝</b> 下週目標：每人 3 案、2 組帶看`}</div></div>`;
}
function bulText(B) {
  const D = bulData(B), a = D.a, b = D.b, L = [];
  L.push(`【未來仲介研究所-房仲實戰學院 週快報｜第${wkNo(D.wk)}週 ${wkLabel(D.wk)}】`);
  L.push(`${D.scope}：發案 ${a.cases} 件（${a.cases - b.cases >= 0 ? '+' : ''}${a.cases - b.cases}）、帶看 ${a.shows} 組（${a.shows - b.shows >= 0 ? '+' : ''}${a.shows - b.shows}）、買方 ${a.buyers} 組、熱客戶 ${a.hot} 位`);
  if (D.cos.length > 1) L.push('各梯：' + D.cos.map(({ c, a }) => `${c.name} 發案${a.cases}／帶看${a.shows}`).join('；'));
  if (D.groups.length) L.push('小組帶看排行：' + D.groups.map((g, i) => `${i + 1}.${g.l.groupName} ${g.a.shows}組`).join('、'));
  if (D.stars.length) L.push('本週之星：' + D.stars.map(([t, s, k, u]) => `${t} ${s.u.name} ${s.a[k]}${u}`).join('；'));
  if (D.deals.length) L.push('成交喜報：' + D.deals.map(l => `${uName(l.uid)}（${l.district}${l.type}）`).join('、'));
  if (D.note) L.push('院長叮嚀：' + D.note);
  return L.join('\n');
}
V.bulletin = () => {
  const B = UI.bl || (UI.bl = { wk: CUR_WEEK, co: '', tab: 'news', note: null });
  const D = bulData(B);
  return ph('週快報・DM', '每週進度一鍵做成快報與 DM，傳到群組讓大家看見彼此的進度與溫度。', `<button class="btn sm pri" data-act="bulPng">${ico('img')}下載圖檔</button>${B.tab === 'news' ? `<button class="btn sm" data-act="bulPdf">${ico('doc')}下載 PDF</button>` : ''}<button class="btn sm" data-act="bulCopy">${ico('copy')}複製文字版</button>`)
    + `<div class="row" style="margin-bottom:12px"><select id="blW" data-chg="bl" data-k="wk" aria-label="週次">${weeksBack(8).reverse().map(w => opt(w, wkLabel(w) + (w === CUR_WEEK ? '（本週）' : ''), B.wk)).join('')}</select>
     <select id="blCo" data-chg="bl" data-k="co" aria-label="範圍">${opt('', '全院', B.co)}${DB.cohorts.map(c => opt(c.id, c.name, B.co)).join('')}</select></div>`
    + `<div class="tabs" role="tablist"><button class="${B.tab === 'news' ? 'on' : ''}" data-act="blTab" data-v="news">週快報（A4）</button><button class="${B.tab === 'dm' ? 'on' : ''}" data-act="blTab" data-v="dm">DM（社群 4:5）</button></div>`
    + `<div class="shl"><div class="pv"><div class="pvin" id="pvin">${B.tab === 'news' ? newsHTML(B) : dmHTML(B)}</div></div>
      <div class="card"><label class="f">院長叮嚀<span>會印在快報最下方，預設帶入最新一則院長提醒</span><textarea id="blNote" data-inp="bnote" rows="6">${esc(D.note)}</textarea></label>
      <p class="mute" style="font-size:13.5px;margin-top:12px">圖檔適合直接貼到 LINE 群組或 IG；PDF 方便列印與存檔；文字版可以貼在群組公告。</p></div></div>`;
};
AFTER.bulletin = () => {
  const pv = $('.pv'), inn = $('#pvin'); if (!pv || !inn) return;
  const node = inn.firstElementChild, fit = () => { const w = pv.clientWidth - 32, nw = node.offsetWidth, s = Math.min(1, w / nw); inn.style.transform = `scale(${s})`; inn.style.height = node.offsetHeight * s + 'px'; inn.style.width = nw + 'px'; };
  fit(); if (window.__pvRO) window.__pvRO.disconnect(); window.__pvRO = new ResizeObserver(fit); window.__pvRO.observe(pv);
};
CHG.bl = el => { UI.bl[el.dataset.k] = el.value; render(); };
ACT.blTab = el => { UI.bl.tab = el.dataset.v; render(); };
let blT = 0;
INP.bnote = el => { UI.bl.note = el.value; clearTimeout(blT); blT = setTimeout(() => { const inn = $('#pvin'); if (inn) { inn.innerHTML = UI.bl.tab === 'news' ? newsHTML(UI.bl) : dmHTML(UI.bl); AFTER.bulletin(); } }, 300); };
ACT.bulPng = () => runExport(async () => { const B = UI.bl; const node = stage(B.tab === 'news' ? newsHTML(B) : dmHTML(B)); await toPNG(node, `${B.tab === 'news' ? '週快報' : 'DM'}_第${wkNo(B.wk)}週_${B.co ? coName(B.co) : '全院'}.png`, B.tab === 'dm' ? 1 : 2); });
ACT.bulPdf = () => runExport(async () => { const B = UI.bl; await toPDF(stage(newsHTML(B)), `週快報_第${wkNo(B.wk)}週_${B.co ? coName(B.co) : '全院'}.pdf`, 'p', true); });
ACT.bulCopy = () => copyText(bulText(UI.bl));
