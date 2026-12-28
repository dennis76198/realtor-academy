/* ========== 我的案件 ========== */
function reviewStamp(l) {
  if (l.deal) return '<span class="stamp deal">已成交</span>';
  if (!l.review) return '<span class="stamp wait">待回饋</span>';
  return l.review.state === 'ok' ? '<span class="stamp ok">已確認</span>' : '<span class="stamp info">待補資料</span>';
}
function srcLabel(l) { if (!l.source || l.source === 'own') return ''; const p = IX.p.get(l.source); return p ? (p.zone === 'dean' ? '院長案源' : '助教案源') : '案源'; }
function sumBar(a) {
  return `<div class="sumbar">${METRICS.map(([k, l, u]) => `<span>${l} <b>${nf(a[k])}</b> ${u}</span>`).join('')}</div>`;
}
function feedbackList(l) {
  if (!l.feedback.length) return '';
  return `<div class="subh">院長／助教回饋 <span class="mute">${l.feedback.length}</span></div><div class="fb">${l.feedback.map(f => `<div class="fbi">${seal(sealCh(IX.u.get(f.by)), 'sm')}<div><b>${esc(uName(f.by))}</b> <span class="mute" style="font-size:13px">${fmtAt(f.at)}</span><p>${esc(f.text)}</p></div></div>`).join('')}</div>`;
}
function clientRow(l, c, ed) {
  const dis = ed ? '' : ' disabled';
  return `<div class="cli"><input aria-label="客戶稱呼" id="cn-${c.id}" value="${esc(c.name)}" placeholder="客戶稱呼" data-chg="cli" data-l="${l.id}" data-c="${c.id}" data-k="name"${dis}>
   <div class="seg" role="group" aria-label="客戶溫度">${Object.entries(TEMPS).map(([k, t]) => `<button class="${k}${c.temp === k ? ' on' : ''}" data-act="cliTemp" data-l="${l.id}" data-c="${c.id}" data-t="${k}" aria-pressed="${c.temp === k}"${dis}>${t}</button>`).join('')}</div>
   <select aria-label="考慮狀況" data-chg="cli" data-l="${l.id}" data-c="${c.id}" data-k="status"${dis}>${Object.entries(CSTAT).map(([k, t]) => opt(k, t, c.status)).join('')}</select>
   <input class="nt" aria-label="備註" value="${esc(c.note)}" placeholder="備註：預算、需求、卡在哪裡" data-chg="cli" data-l="${l.id}" data-c="${c.id}" data-k="note"${dis}>
   <span class="row" style="gap:4px;flex-wrap:nowrap"><span class="wk">${md(c.week)} 登記</span>${ed ? `<button class="btn sm ghost" data-act="delClient" data-l="${l.id}" data-c="${c.id}" aria-label="刪除客戶">刪除</button>` : ''}</span></div>`;
}
function caseCard(l, wk, ed) {
  const s = l.stats[wk] || {}, sl = srcLabel(l), url = safeUrl(l.url);
  const inp = (k, lab) => `<label>${lab}<input id="st-${l.id}-${k}" type="number" min="0" inputmode="numeric" value="${s[k] ?? ''}" placeholder="0" data-chg="stat" data-id="${l.id}" data-k="${k}"${ed ? '' : ' disabled'}></label>`;
  return `<article class="case" id="L-${l.id}">
   <header class="ch"><div><h4>${esc(l.title)}</h4><div class="meta">${[l.city + l.district, l.type, l.layout, l.size ? l.size + ' 坪' : ''].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('・')}</div></div><div class="price">${nf(l.price)}<small>萬</small></div></header>
   <div class="meta2"><span>${md(l.posted)} 發文</span><span>${l.channels.map(esc).join('、')}</span><span>共 ${l.posts} 則</span>${sl ? `<span class="tag red">${sl}</span>` : ''}${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">貼文連結</a>` : ''}${reviewStamp(l)}${l.closed ? '<span class="tag">已下架</span>' : ''}</div>
   <div class="subh">${wkLabel(wk)} 這週的數據</div>
   <div class="statin">${inp('v', '瀏覽數')}${inp('b', '買方數')}${inp('s', '帶看數')}</div>
   <div class="subh">客戶考慮狀況 <span class="mute">${l.clients.length} 位</span></div>
   <div class="cl">${l.clients.map(c => clientRow(l, c, ed)).join('') || '<span class="mute" style="font-size:14px">還沒有登記客戶，有買方留下聯絡方式就加進來。</span>'}</div>
   ${l.deal ? `<div class="deal">${seal('成', 'fill')}<b>已成交 ${nf(l.deal.price)} 萬</b><span class="mute">${wkLabel(l.deal.week)}${l.deal.fee ? `・服務費 ${nf(l.deal.fee)} 萬` : ''}</span>${ed ? '<button class="btn sm ghost" data-act="undeal" data-id="' + l.id + '">取消成交</button>' : ''}</div>` : ''}
   ${feedbackList(l)}
   ${ed ? `<div class="cfoot"><button class="btn sm" data-act="addClient" data-id="${l.id}">＋ 新增客戶</button>${l.deal ? '' : `<button class="btn sm" data-act="deal" data-id="${l.id}">標記成交</button>`}<button class="btn sm" data-act="editCase" data-id="${l.id}">編輯案件</button><button class="btn sm ghost" data-act="closeCase" data-id="${l.id}">${l.closed ? '重新上架' : '下架'}</button><button class="btn sm ghost danger" data-act="delCase" data-id="${l.id}">刪除</button></div>` : ''}
  </article>`;
}
V.cases = () => {
  const wk = UI.caseWeek || CUR_WEEK, weeks = weeksBack(8);
  const mine = IX.byUser.get(ME.id) || [];
  const a = aggr(mine, wk);
  const byP = (x, y) => y.posted.localeCompare(x.posted);
  const fresh = mine.filter(l => l.week === wk).sort(byP), going = mine.filter(l => l.week < wk && isActive(l, wk)).sort(byP);
  const old = mine.filter(l => l.week < wk && !isActive(l, wk)).length;
  const ser = k => weeks.map(w => aggr(mine, w)[k]);
  const ci = weeks.indexOf(wk);
  const labs = weeks.map(w => md(w));
  const tl = i => wkLabel(weeks[i]);
  return ph('我的案件', '每週把發出去的案件貼上來，回報瀏覽、買方、帶看與客戶溫度，院長和助教會在這裡給你回饋。', '<button class="btn pri" data-act="newCase">＋ 新增本週案件</button>')
    + examBar(ME.id)
    + weekChips(weeks, wk, 'caseWeek')
    + `<div id="sum">${sumBar(a)}</div>`
    + `<div class="charts" style="margin-top:18px"><div class="chart"><h4>每週發案 <span class="mute">件</span></h4>${vbars(ser('cases'), labs, ci, '件', tl)}</div><div class="chart"><h4>每週帶看 <span class="mute">組</span></h4>${vbars(ser('shows'), labs, ci, '組', tl)}</div><div class="chart"><h4>客戶溫度 <span class="mute">當週新登記</span></h4>${stackTemps(weeks.slice(-5).map(w => ({ label: md(w), ...aggr(mine, w) })))}</div></div>`
    + `<h3 class="h3">這週新發的案件 <span class="mute">${fresh.length} 件</span></h3>${fresh.map(l => caseCard(l, wk, true)).join('') || `<div class="empty">${wk === CUR_WEEK ? '這週還沒有發案。發出去之後按「新增本週案件」把它貼上來。' : '這週沒有新發的案件'}</div>`}`
    + `<h3 class="h3">持續追蹤中 <span class="mute">${going.length} 件・發文後 4 週內、未成交未下架</span></h3>${going.map(l => caseCard(l, wk, true)).join('') || '<div class="empty">沒有追蹤中的案件</div>'}`
    + (old ? `<p class="mute" style="margin-top:14px;font-size:14px">另有 ${old} 件較早的案件已結束追蹤，切換到當時的週次就能看到。</p>` : '');
};
/* 學員自己的考核進度。數字跟下面的圖表同一個來源（aggr），
   不會出現「上面說差兩件、下面圖表看起來夠了」這種事。 */
function examBar(uid) {
  if (!examOn()) return '';
  const E = examSet(), ws = examWeeks(E), st = examStat(uid, E, ws);
  if (!ws.length) return '';
  const line = (label, got, due, need, unit) => {
    const short = Math.max(0, due - got), pct = need ? Math.min(100, Math.round(got / need * 100)) : 100;
    return `<div class="exrow"><span class="exlab">${label}</span>
      <span class="exbar"><i style="width:${pct}%" class="${short ? 'late' : ''}"></i></span>
      <span class="exnum"><b class="${short ? 't-hot' : 't-ok'}">${got}</b> <span class="mute">/ ${need} ${unit}</span></span>
      <span class="exgap">${short ? `<b class="t-hot">目前還差 ${short} ${unit}</b>` : '<span class="t-ok">進度達標</span>'}</span></div>`;
  };
  const over = TODAY_S > E.to;
  return `<div class="card exam"><div class="row" style="justify-content:space-between;align-items:baseline;gap:8px">
     <b>考核進度</b>
     <span class="mute" style="font-size:13.5px">${md(E.from)}–${md(E.to)}・共 ${ws.length} 週・每週 ${E.cases} 件案件宣傳與 ${E.shows} 組帶看${over ? '・已結束' : `・已過 ${st.done} 週`}</span></div>
   ${line('案件宣傳', st.cases, st.dueC, st.needC, '件')}
   ${line('帶看', st.shows, st.dueS, st.needS, '組')}
   ${st.miss.length ? `<p class="mute" style="font-size:13.5px;margin:8px 0 0">沒達到當週標準的週次：${st.miss.map(w => wkLabel(w)).join('、')}</p>` : ''}
   <p class="mute" style="font-size:13.5px;margin:6px 0 0">數字取自下面的案件：案件宣傳算當週新發的件數，帶看取每件案件「每週數據」裡填的帶看組數。</p></div>`;
}
ACT.caseWeek = el => { UI.caseWeek = el.dataset.v; render(); };
CHG.stat = el => {
  const l = IX.l.get(el.dataset.id), wk = UI.caseWeek || CUR_WEEK;
  const s = l.stats[wk] || (l.stats[wk] = { v: 0, b: 0, s: 0 });
  s[el.dataset.k] = Math.max(0, Math.round(Number(el.value) || 0));
  save(); $('#sum').innerHTML = sumBar(aggr(IX.byUser.get(ME.id) || [], wk)); toast('已儲存本週數據');
};
const findC = el => { const l = IX.l.get(el.dataset.l); return [l, l.clients.find(c => c.id === el.dataset.c)]; };
CHG.cli = el => { const [l, c] = findC(el); c[el.dataset.k] = el.value; if (el.dataset.k === 'status') { if (el.value === 'deal' && !l.deal) { save(); return dealModal(l, c.id); } } save(); if (el.dataset.k === 'status') rerender(); };
ACT.cliTemp = el => { const [, c] = findC(el); c.temp = el.dataset.t; save(); rerender(); };
ACT.addClient = el => { const l = IX.l.get(el.dataset.id); const c = { id: uid('c'), name: '', temp: 'warm', status: 'consider', note: '', week: UI.caseWeek || CUR_WEEK }; l.clients.push(c); save(); render(); $('#cn-' + c.id)?.focus(); };
ACT.delClient = async el => { const [l, c] = findC(el); if (await askConfirm(`刪除客戶「${esc(c.name || '未命名')}」？`, '刪除')) { l.clients = l.clients.filter(x => x !== c); save(); render(); } };
ACT.closeCase = el => { const l = IX.l.get(el.dataset.id); l.closed = l.closed ? null : (UI.caseWeek || CUR_WEEK); save(); render(); toast(l.closed ? '已下架，下週起不再列入追蹤' : '已重新上架'); };
ACT.delCase = async el => { const l = IX.l.get(el.dataset.id); if (await askConfirm(`刪除「${esc(l.title)}」以及它的所有數據與回饋？刪除後無法復原。`, '刪除')) { SYNC.drop('listings', l.id); DB.listings = DB.listings.filter(x => x !== l); save(); render(); toast('已刪除'); } };
ACT.undeal = el => { const l = IX.l.get(el.dataset.id); const c = l.clients.find(x => x.id === l.deal.client); if (c) c.status = 'offer'; l.deal = null; save(); render(); };
ACT.deal = el => dealModal(IX.l.get(el.dataset.id));
function dealModal(l, cid) {
  const wk = UI.caseWeek || CUR_WEEK;
  modal(`${seal('成', 'fill')}標記成交`, `<form data-form="deal" style="display:grid;gap:12px"><input type="hidden" name="id" value="${l.id}"><p><b>${esc(l.title)}</b>・開價 ${nf(l.price)} 萬</p>
   <div class="grid2"><label class="f">成交總價（萬）<input name="price" id="dlP" type="number" min="0" required value="${l.price}"></label><label class="f">服務費（萬）<span>選填</span><input name="fee" type="number" min="0" step="any"></label>
   <label class="f">成交週<select name="week">${weeksBack(8).map(w => opt(w, wkLabel(w), wk)).join('')}</select></label>
   <label class="f">成交客戶<select name="client">${opt('', '（未指定）')}${l.clients.map(c => opt(c.id, c.name || '未命名', cid)).join('')}</select></label></div>
   <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">確認成交</button></div></form>`);
}
FORMS.deal = f => {
  const l = IX.l.get(f.id.value);
  l.deal = { week: f.week.value, price: Number(f.price.value) || 0, fee: Number(f.fee.value) || 0, client: f.client.value || null };
  const c = l.clients.find(x => x.id === f.client.value); if (c) c.status = 'deal';
  save(); closeModal(); render(); toast('恭喜成交！已記錄到本週績效');
};

/* 新增、編輯案件 */
function caseForm(l, pre = {}) {
  const v = { ...pre, ...(l || {}) };
  const srcs = DB.posts.filter(p => p.kind === 'source' && visiblePost(p));
  return `<form data-form="case" style="display:grid;gap:12px"><input type="hidden" name="id" value="${esc(l?.id || '')}">
   <div class="grid3"><label class="f full">案名<input name="title" id="cfT" required value="${esc(v.title || '')}" placeholder="例如：板橋新埔捷運三房平車"></label>
   ${citySelects(v.city, v.district, 'cf')}
   <label class="f">類型<select name="type">${TYPES.map(t => opt(t, t, v.type || '電梯大樓')).join('')}</select></label>
   <label class="f">總價（萬）<input name="price" type="number" min="0" required value="${esc(v.price ?? '')}"></label>
   <label class="f">格局<input name="layout" value="${esc(v.layout || '')}" placeholder="3房2廳2衛"></label>
   <label class="f">坪數<input name="size" type="number" min="0" step="any" value="${esc(v.size ?? '')}"></label>
   <label class="f">發文日期<input name="posted" type="date" required value="${esc(v.posted || TODAY_S)}" max="${TODAY_S}"></label>
   <label class="f">案源<select name="source" data-chg="caseSrc">${opt('own', '自己開發', v.source)}${srcs.map(p => opt(p.id, `${p.zone === 'dean' ? '院長' : '助教'}案源：${p.title}`, v.source)).join('')}</select><span id="cfSrcHint">${srcHintHTML(v.source)}</span></label></div>
   <fieldset style="border:0;padding:0;margin:0"><legend style="font-size:14px;font-weight:600;margin-bottom:4px">發在哪些平台</legend><div class="row">${CHANNELS.map(c => `<label class="ck"><input type="checkbox" name="ch" value="${c}"${(v.channels || []).includes(c) ? ' checked' : ''}>${c}</label>`).join('')}</div></fieldset>
   <div class="grid2"><label class="f">發文則數<span>同一案發到 5 個社團就是 5 則</span><input name="posts" type="number" min="1" required value="${esc(v.posts ?? 1)}"></label>
   <label class="f">貼文連結<span>選填，需以 https:// 開頭</span><input name="url" type="url" value="${esc(v.url || '')}" placeholder="https://"></label></div>
   <label class="f">貼文內容<span>把發出去的文案貼上來，方便院長和助教回饋</span><textarea name="text" rows="5">${esc(v.text || '')}</textarea></label>
   <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">${l ? '儲存' : '新增案件'}</button></div></form>`;
}
/* 選了案源，就把那間房子的資料帶進來。
   案源貼文本來就存著縣市、區域、類型、總價、格局、坪數（放案源時填的），
   讓人照著卡片再抄一次，只是多一次抄錯的機會。
   規則：縣市、區域、類型是下拉選單，沒有「空白」可言，一律跟著案源走；
   案名、總價、格局、坪數只補還沒填的，已經打過字的不動，並且在提示裡
   點名是哪幾欄沒有動 —— 不然使用者會以為系統漏帶。 */
function srcHintHTML(id) {
  const p = id && id !== 'own' ? IX.p.get(id) : null;
  const lk = p && safeUrl(p.src?.link);
  return lk ? `<a href="${esc(lk)}" target="_blank" rel="noopener">看物件資料</a>` : '';
}
CHG.caseSrc = el => {
  const f = el.closest('form'), p = el.value && el.value !== 'own' ? IX.p.get(el.value) : null, s = p?.src;
  const hint = document.getElementById('cfSrcHint');
  if (hint) hint.innerHTML = srcHintHTML(el.value);
  if (!f || !s) return;
  const kept = [];
  const pick = (name, val) => { const q = f.elements[name]; if (!q || !val || ![...q.options].some(o => o.value === val)) return false; q.value = val; return true; };
  if (pick('city', s.city)) { CHG.city(f.elements.city); pick('district', s.district); }
  pick('type', s.type);
  const put = (name, val, lab) => {
    const q = f.elements[name];
    if (!q || val === '' || val === null || val === undefined || val === 0) return;
    if (String(q.value).trim()) { if (String(q.value).trim() !== String(val)) kept.push(lab); return; }
    q.value = val;
  };
  put('title', p.title, '案名');
  put('price', s.price, '總價');
  put('layout', s.layout, '格局');
  put('size', s.size, '坪數');
  toast(`已帶入「${p.title}」的物件資料${kept.length ? `。${kept.join('、')}你已經填過，沒有動` : '，可以再修改'}`);
};
ACT.newCase = () => modal('新增案件', caseForm(null, { channels: ['591', 'FB社團'] }), { wide: true });
ACT.editCase = el => modal('編輯案件', caseForm(IX.l.get(el.dataset.id)), { wide: true });
ACT.src2case = el => {
  const p = IX.p.get(el.dataset.id), s = p.src;
  const open = () => modal('轉成我的案件', caseForm(null, { title: p.title, city: s.city, district: s.district, type: s.type, price: s.price, layout: s.layout, size: s.size, source: p.id, channels: ['591', 'FB社團'] }), { wide: true });
  if (route() === 'cases') open(); else { UI.after = open; location.hash = 'cases'; }
};
FORMS.case = f => {
  const fd = new FormData(f), id = fd.get('id');
  const posted = fd.get('posted') > TODAY_S ? TODAY_S : fd.get('posted');
  const d = {
    title: fd.get('title').trim(), city: fd.get('city'), district: fd.get('district'), type: fd.get('type'), price: Number(fd.get('price')) || 0,
    layout: fd.get('layout').trim(), size: Number(fd.get('size')) || 0, posted, week: weekKey(parseYmd(posted)), source: fd.get('source'),
    channels: fd.getAll('ch'), posts: Math.max(1, Number(fd.get('posts')) || 1), url: safeUrl(fd.get('url').trim()), text: fd.get('text')
  };
  if (!d.channels.length) return toast('請至少勾選一個發文平台');
  const lid = id || uid('L');
  if (id) Object.assign(IX.l.get(id), d);
  else DB.listings.push({ id: lid, uid: ME.id, cohort: ME.cohort, stats: {}, clients: [], deal: null, closed: null, feedback: [], review: null, ...d });
  UI.caseWeek = d.week; save(); closeModal(); render();
  toast(id ? '案件已更新' : '已新增案件，接著填下面的瀏覽、買方、帶看');
  /* 新增完直接捲到那張卡片、游標停在「瀏覽數」。
     買方與帶看是在卡片上填的，不是在新增表單裡 —— 不帶過去的話使用者
     會以為系統沒有這些欄位。 */
  if (!id) setTimeout(() => {
    const card = document.getElementById('L-' + lid);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('st-' + lid + '-v')?.focus();
  }, 60);
};

/* ========== 案件回饋（院長、秘書、助教） ========== */
V.review = () => {
  const f = UI.rv || (UI.rv = { co: '', g: '', wk: CUR_WEEK, st: 'pending', q: '' });
  const weeks = weeksBack(8);
  let ls = DB.listings.filter(l => l.week === f.wk && (!f.co || l.cohort === f.co) && (!f.g || IX.u.get(l.uid)?.leaderId === f.g));
  const cnt = { all: ls.length, pending: ls.filter(l => !l.review).length, info: ls.filter(l => l.review?.state === 'info').length, ok: ls.filter(l => l.review?.state === 'ok').length };
  if (f.st === 'pending') ls = ls.filter(l => !l.review); else if (f.st !== 'all') ls = ls.filter(l => l.review?.state === f.st);
  const q = f.q.trim();
  if (q) ls = ls.filter(l => l.title.includes(q) || uName(l.uid).includes(q) || l.district.includes(q));
  ls.sort((a, b) => b.posted.localeCompare(a.posted));
  const row = l => {
    const u = IX.u.get(l.uid), s = l.stats[f.wk] || {}, t = { hot: 0, warm: 0, cold: 0 }; l.clients.forEach(c => t[c.temp]++);
    return `<div class="rv"><div class="who">${seal(sealCh(u), 'sm')}<div><b>${esc(u?.name)}</b><small>${esc(coName(l.cohort))}・${esc(grpName(u))}</small></div></div>
     <div><h4>${esc(l.title)} <span class="price" style="font-size:16px">${nf(l.price)}<small>萬</small></span></h4><div class="nums"><span>${esc(l.district)}・${esc(l.type)}</span><span>瀏覽 ${nf(s.v)}</span><span>買方 ${nf(s.b)}</span><span>帶看 ${nf(s.s)}</span><span>${Object.entries(t).filter(e => e[1]).map(([k, n]) => `${tempTag(k)} ${n}`).join(' ') || '尚無客戶'}</span></div></div>
     <div class="side">${reviewStamp(l)}<button class="btn sm" data-act="openRv" data-id="${l.id}">查看與回饋${l.feedback.length ? `（${l.feedback.length}）` : ''}</button></div></div>`;
  };
  return ph('案件回饋', `${coName(f.co) || '全部梯次'}・${wkLabel(f.wk)}・${cnt.all} 件新案，其中 ${cnt.pending} 件還沒回饋。確認客戶與案件狀況後蓋上「已確認」。`)
    + `<div class="row" style="margin-bottom:10px"><select id="rvCo" data-chg="rv" data-k="co" aria-label="梯次">${opt('', '全部梯次', f.co)}${DB.cohorts.map(c => opt(c.id, c.name, f.co)).join('')}</select>
      <select id="rvG" data-chg="rv" data-k="g" aria-label="小組">${opt('', '全部小組', f.g)}${leadersOf(f.co).map(l => opt(l.id, `${l.groupName}（${l.name}）`, f.g)).join('')}</select>
      <select id="rvW" data-chg="rv" data-k="wk" aria-label="週次">${weeks.slice().reverse().map(w => opt(w, wkLabel(w) + (w === CUR_WEEK ? '（本週）' : ''), f.wk)).join('')}</select>
      <input id="rvQ" type="search" placeholder="搜尋學員、案名、區域" value="${esc(f.q)}" data-inp="rvq" aria-label="搜尋"></div>`
    + chips([['pending', '待回饋', cnt.pending], ['info', '待補資料', cnt.info], ['ok', '已確認', cnt.ok], ['all', '全部', cnt.all]], f.st, 'rvSt')
    + `<div class="rvl" style="margin-top:8px">${ls.map(row).join('') || '<div class="empty">這個條件下沒有案件</div>'}</div>`;
};
CHG.rv = el => { UI.rv[el.dataset.k] = el.value; if (el.dataset.k === 'co') UI.rv.g = ''; render(); };
let rvT = 0;
INP.rvq = el => { UI.rv.q = el.value; clearTimeout(rvT); rvT = setTimeout(rerender, 250); };
ACT.rvSt = el => { UI.rv.st = el.dataset.v; render(); };
ACT.openRv = el => { UI.drawer = el.dataset.id; render(); $('#fbT')?.focus(); };
ACT.closeDrw = () => { UI.drawer = null; render(); };
V.drawer = () => {
  const l = IX.l.get(UI.drawer); if (!l) return '';
  const u = IX.u.get(l.uid), weeks = Object.keys(l.stats).sort();
  const url = safeUrl(l.url);
  return `<div class="ov" data-act="closeDrw" style="z-index:59"></div><aside class="drw" role="dialog" aria-modal="true" aria-label="案件回饋">
   <button class="btn sm x" data-act="closeDrw">關閉</button>
   <div class="row">${seal(sealCh(u))}<div><b>${esc(u?.name)}</b> <span class="mute">${esc(u?.id)}</span><br><span class="mute" style="font-size:14px">${esc(coName(l.cohort))}・${esc(grpName(u))}</span></div></div>
   <h2 style="font:700 24px/1.25 'Noto Serif TC',serif;margin-top:16px">${esc(l.title)}</h2>
   <div class="meta">${esc(l.city)}${esc(l.district)}・${esc(l.type)}・${esc(l.layout)}${l.size ? `・${l.size} 坪` : ''}・<b style="color:var(--ink)">${nf(l.price)} 萬</b></div>
   <div class="meta2"><span>${md(l.posted)} 發文</span><span>${l.channels.map(esc).join('、')}・${l.posts} 則</span>${srcLabel(l) ? `<span class="tag red">${srcLabel(l)}</span>` : ''}${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">貼文連結</a>` : ''}${reviewStamp(l)}</div>
   ${l.text ? `<div class="panel" style="margin-top:12px;white-space:pre-wrap;font-size:14.5px">${esc(l.text)}</div>` : ''}
   <div class="subh">每週數據</div><div class="scroll"><table class="tbl"><thead><tr><th>週次</th><th class="num">瀏覽</th><th class="num">買方</th><th class="num">帶看</th></tr></thead><tbody>${weeks.map(w => `<tr><td class="nw">${wkLabel(w)}</td><td class="num">${nf(l.stats[w].v)}</td><td class="num">${nf(l.stats[w].b)}</td><td class="num">${nf(l.stats[w].s)}</td></tr>`).join('') || '<tr><td colspan="4" class="mute">學員還沒回報數據</td></tr>'}</tbody></table></div>
   <div class="subh">客戶考慮狀況 <span class="mute">${l.clients.length} 位</span></div>
   <div class="scroll"><table class="tbl"><thead><tr><th>客戶</th><th>溫度</th><th>狀況</th><th>備註</th></tr></thead><tbody>${l.clients.map(c => `<tr><td class="nw">${esc(c.name || '未命名')}<br><span class="mute" style="font-size:13px">${md(c.week)} 登記</span></td><td>${tempTag(c.temp)}</td><td class="nw">${CSTAT[c.status]}</td><td>${esc(c.note)}</td></tr>`).join('') || '<tr><td colspan="4" class="mute">尚無客戶</td></tr>'}</tbody></table></div>
   ${l.deal ? `<div class="deal">${seal('成', 'fill')}<b>已成交 ${nf(l.deal.price)} 萬</b><span class="mute">${wkLabel(l.deal.week)}</span></div>` : ''}
   ${feedbackList(l)}
   <form data-form="fb" class="compose" style="margin-top:16px"><input type="hidden" name="id" value="${l.id}"><b>給 ${esc(u?.name)} 的回饋</b>
    <textarea name="text" id="fbT" placeholder="文案、定價、客戶下一步…" rows="4"></textarea>
    <div class="row"><label class="ck"><input type="radio" name="state" value="ok"${l.review?.state !== 'info' ? ' checked' : ''}>已確認客戶與案件狀況</label><label class="ck"><input type="radio" name="state" value="info"${l.review?.state === 'info' ? ' checked' : ''}>請學員補資料</label></div>
    <div class="acts"><button class="btn pri">送出回饋</button></div></form></aside>`;
};
FORMS.fb = f => {
  const l = IX.l.get(f.id.value), t = f.text.value.trim(), st = f.querySelector('[name=state]:checked').value, now = new Date().toISOString();
  if (t) l.feedback.push({ id: uid('f'), by: ME.id, at: now, text: t });
  l.review = { state: st, by: ME.id, at: now };
  save(); render(); toast(st === 'ok' ? '已確認並送出回饋' : '已請學員補資料');
};
