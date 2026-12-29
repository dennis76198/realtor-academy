/* ========== 雲端同步（階段三・第一批） ==========
 *
 * 搬上雲的範圍：梯次、分組、人員（含人事檢核）、營業員課程與報名。
 * 案件、報表、排班、課程教材還在本機，下一批處理。
 *
 * 作法：維持原本「全域 DB 物件 ＋ render()」的架構不動，只把 DB 的來源
 * 從 localStorage 換成 Supabase。登入後 pull 一次灌進 DB，之後每次 save()
 * 觸發 push，用「跟上次同步後的快照比對」算出哪幾列變了，只送那幾列。
 *
 * 刻意不走 aitry 那種「整包 JSON 丟上去」的作法 —— 那會在多人同時編輯時
 * 需要手寫一堆合併規則，而且整包來回很快就把流量吃光。
 */

const SYNC = {
  on: false,          // 這次登入有沒有成功 pull 過
  pending: 0,         // 本機有、雲端還沒有帳號的人數
  toDelete: new Set(), // 使用者明確移除、要一併從雲端刪掉的 profiles id
  /* ⚠️ 案件、排班、貼文要刪掉雲端那一列，只認「使用者真的按了刪除」。
     以前是拿快照比對：本機沒有、快照有，就去雲端刪。那條路會吃掉真資料 ——
     本機資料只要暫時不完整（存檔失敗、重整到一半、換裝置、清過快取），
     下一次同步就把雲端還在的東西刪光。profiles 早就改掉了（見 toDelete
     旁邊那段註解），這三張表一直沒跟上。
     寧可留下沒人要的舊資料，也不要自動刪。 */
  /* ⚠️ 2026-12-28。報名（signups）與場次（licSessions）本來是用「快照有、
     現在沒有」推論出來的刪除。本機只要有一瞬間看不到報名（拉到一半失敗、
     對照表還沒建好、某個人的 profiles 讀不到），下一次推送就會把雲端那幾列
     真的刪掉 —— 營業員課程的報名名單整批消失就是這樣來的。
     跟案件、貼文、小組一樣，改成只刪「使用者真的按過取消」的那幾筆。 */
  gone: { listings: new Set(), shifts: new Set(), posts: new Set(), groups: new Set(), signups: new Set(), licSessions: new Set(), cohorts: new Set(), courses: new Set(), library: new Set() },
  state: 'idle',      // 'idle' | 'pulling' | 'pushing' | 'ok' | 'error'
  msg: '',
  at: 0,              // 上次同步成功的時間
  _snap: null,        // 上次同步後的快照，用來算差異
  _t: 0,              // push 的 debounce
  _busy: false,

  /* 同步的表。本機欄位 ↔ 資料庫欄位的對應都在各自的 map 裡。 */
  mark(state, msg = '') {
    this.state = state; this.msg = msg;
    if (state === 'ok') this.at = Date.now();
    const el = document.getElementById('syncTag');
    if (el) el.outerHTML = syncTagHTML();
  }
};

function syncTagHTML() {
  if (MODE !== 'live') return `<span id="syncTag"></span>`;
  const S = SYNC;
  const t = { pulling: ['讀取雲端…', ''], pushing: ['同步中…', ''], ok: ['已同步', 'ok'], error: ['⚠ 同步失敗・點我', 'hot'], idle: ['—', ''] }[S.state] || ['—', ''];
  const warn = (S.pending ? `<a href="#admin" class="synctag hot" title="這些人只存在這台電腦，還不能登入。點一下去處理。">⚠ ${S.pending} 人不能登入</a>` : '')
    + (S.noTimeCol ? `<span class="synctag hot" title="courses 這張表還沒有 time_text 欄位，課程的上課時間存不進雲端。請跑 supabase/17_course_time.sql。">⚠ 課程時間沒存到雲端</span>` : '')
    + (S.softWarn ? `<span class="synctag hot" title="${esc(S.softWarn)}">⚠ 有一項清理沒成功</span>` : '')
    + (S.keptLocal ? `<span class="synctag hot" title="這台裝置上有 ${S.keptLocal} 筆資料雲端還沒有，已經保留下來並重新送出。">⚠ ${S.keptLocal} 筆待上傳</span>` : '')
    + (S.noAccountRows ? `<a href="#admin" class="synctag hot" title="有 ${S.noAccountRows} 筆案件或排班，它們的主人還沒有雲端登入帳號，所以上不了雲端（只存在這台裝置）。到後台「人員與角色」替那些人建立帳號就會自動補上去。">⚠ ${S.noAccountRows} 筆上不了雲端</a>` : '');
  // ⚠️ 警告必須包在 id="syncTag" 裡面。放在外面的話，mark() 用 outerHTML 置換時
  //    只會換掉那個 span，先前插入的警告會變成兄弟節點留著，一次疊一個。
  /* 失敗的時候要點得開 —— 錯誤訊息塞在 title 裡等於沒有人看得到。 */
  const main = S.state === 'error'
    ? `<button class="synctag hot" data-act="syncErr">${t[0]}</button>`
    : `<span class="synctag ${t[1]}" ${S.msg ? `title="${esc(S.msg)}"` : ''}>${t[0]}</span>`;
  return `<span id="syncTag">${main}${warn}</span>`;
}

/* ---------- uuid ↔ 編號 ---------- */
const U2N = new Map();   // uuid → student_no
const N2U = new Map();   // student_no → uuid
function mapUser(uuid, no) { if (uuid && no) { U2N.set(uuid, no); N2U.set(no, uuid); } }
/* ⚠️ 編號 ↔ 帳號的對照表原本只在 pull 時建立。
   但登入流程是「先把沒同步的資料推上去，再拉雲端那份」—— 推的時候
   對照表還是空的，於是貼文的作者寫成 null（顯示成「？（已移除）」），
   案件更慘，對不出主人會被整筆丟掉。
   本機的使用者身上就有帳號編號（_uuid），推之前先從這裡補起來。 */
function mapLocal() {
  (DB.users || []).forEach(u => { if (u && u._uuid) mapUser(u._uuid, u.id); });
}

/* ---------- 取回全部（登入後一次） ---------- */
SYNC.pull = async function () {
  const c = SB.client(); if (!c) return false;
  // 防重入：visibilitychange 與 focus 可能同時觸發，兩個 pull 交錯執行時
  // 會各自把「未上雲的人」再接一次，人數就會翻倍再翻倍（實際發生過 32→384）。
  /* ⚠️ 已經有一個 pull 在跑的時候，以前是直接回傳 false。呼叫的人會
     以為「拉失敗」而跳過重畫畫面 —— 資料其實已經換成雲端那份了，
     畫面卻停在拉之前的樣子，看起來就像「東西不見了」，重整一次又回來。
     改成把正在跑的那個等回來，答案跟自己跑完全一樣。 */
  if (this._pulling) return this._pulling;
  let done; this._pulling = new Promise(r => { done = r; });
  let settled = false;
  const finish = ok => { if (!settled) { settled = true; this._pulling = null; done(ok); } return ok; };
  this.mark('pulling');
  try {
    const [co, gr, pf, ls, su, lf, li, st, cl, fb, sh, po, pr, pi, ks, ka, at, rv, se,
      im, ig, ic2, il, if2, ik, ih] = await Promise.all([
      c.from('cohorts').select('*'),
      c.from('groups').select('*'),
      c.from('profiles').select('*'),
      c.from('lic_sessions').select('*'),
      c.from('lic_signups').select('*'),
      /* 報名表帶個資，RLS 只會給自己那幾列；幹部才拿得到全部。 */
      c.from('lic_forms').select('*'),
      c.from('listings').select('*'),
      c.from('listing_stats').select('*'),
      c.from('clients').select('*'),
      c.from('listing_feedback').select('*'),
      c.from('shifts').select('*'),
      c.from('posts').select('*'),
      c.from('post_replies').select('*'),
      c.from('post_interest').select('*'),
      c.from('courses').select('*'),
      c.from('course_assets').select('*'),
      c.from('attendance').select('*'),
      c.from('course_reviewed').select('*'),
      c.from('settings').select('*'),
      /* 店內實習。14_intern.sql 還沒跑的話這幾張表不存在 —— 不放進下面的
         錯誤檢查，否則整個系統在跑 SQL 之前都開不起來。 */
      c.from('intern_members').select('*'),
      c.from('intern_progress').select('*'),
      c.from('intern_checks').select('*'),
      c.from('intern_logs').select('*'),
      c.from('intern_feed').select('*'),
      c.from('intern_feed_likes').select('*'),
      c.from('intern_cheers').select('*'),
    ]);
    for (const r of [co, gr, pf, ls, su, li, st, cl, fb, sh, po, pr, pi, ks, ka, at, rv]) {
      if (r.error) { const e = new Error(r.error.message); e.code = r.error.code; throw e; }
    }

    /* 下面會用雲端那份整個換掉本機，所以先把覆蓋前的留著 */
    const localWas = { listings: DB.listings || [], shifts: DB.shifts || [], posts: DB.posts || [] };

    U2N.clear(); N2U.clear();
    pf.data.forEach(p => mapUser(p.id, p.student_no));

    DB.cohorts = co.data.map(x => ({ id: x.id, name: x.name, start: x.start_date, end: x.end_date }))
      .sort((a, b) => a.start.localeCompare(b.start));

    /* ⚠️ 還沒建立雲端帳號的人（_uuid 是空的）必須留著。
       直接用雲端那份覆蓋 DB.users 的話，Excel 剛匯入、帳號還沒建好的
       學員會在下一次 pull 被整批抹掉 —— 那是實際發生過的資料遺失。 */
    const pendingUsers = (DB.users || []).filter(u => !u._uuid && !u._demo);

    /* 小組：資料庫是一張表，本機是「組長身上掛 groupName、組員掛 leaderId」。
       ⚠️ 2026-12-21。組長的組名要從 groups.leader_id 反查，不可以只看
          profiles.group_id。只看 group_id 的話，組長那一欄一旦變成空的
          （小組被刪掉連帶清空、匯入中斷、哪一次同步寫壞），整組就從本機
          消失 —— 接著 push 會把它當成「使用者刪掉了」去刪雲端那一列，刪組
          又把所有組員的 group_id 連帶清成 null，一路滾成整梯都沒有分組。
          第一梯 40 人的分組就是這樣全部掉光的。 */
    const gById = new Map(gr.data.map(g => [g.id, g]));
    const gByLeader = new Map(gr.data.filter(g => g.leader_id).map(g => [g.leader_id, g]));
    const activePf = pf.data.filter(p => p.status === 'active');
    DB.users = activePf.map(p => {
      const g = (p.is_leader && gByLeader.get(p.id)) || (p.group_id ? gById.get(p.group_id) : null);
      const leaderNo = g && g.leader_id ? U2N.get(g.leader_id) : null;
      return {
        /* _gid＝雲端目前把他掛在哪一組。push 要靠它判斷「雲端跟本機對不上」，
           以及在本機查不到那一組時維持原狀，不要寫成空白。 */
        id: p.student_no, name: p.name, role: p.role, cohort: p.cohort_id || undefined,
        isLeader: !!p.is_leader, hr: p.hr || {}, _uuid: p.id, _gid: p.group_id || null,
        ...(p.is_leader && g ? { groupName: g.name } : {}),
        ...(leaderNo ? { leaderId: leaderNo } : {}),
      };
    });
    // 以編號去重：雲端那份優先，本機未上雲的只補雲端沒有的那些。
    // 少了這道，重覆接上去就會出現同一個人好幾列。
    const have = new Set(DB.users.map(u => u.id));
    const add = [];
    pendingUsers.forEach(u => { if (!have.has(u.id)) { have.add(u.id); add.push(u); } });
    if (add.length) DB.users = DB.users.concat(add);
    this.pending = add.length;

    /* 畫面上沒有由組長代表出來的小組 → 一律收進 groupPlan（「還沒指定組長
       的小組」）。不只是 leader_id 空的那些，組長已經離院、或已經不是組長的
       組也要收進來 —— 本機看不到的組會被 push 當成刪掉。 */
    const shownG = new Set(activePf.filter(p => p.is_leader && gByLeader.get(p.id)).map(p => gByLeader.get(p.id).id));
    DB.groupPlan = {};
    gr.data.filter(g => !shownG.has(g.id)).forEach(g => (DB.groupPlan[g.cohort_id] ||= []).push(g.name));

    // 報名記錄依場次分組，順便把 uuid 換回編號
    const byF = new Map();
    (lf.data || []).forEach(r => {
      const n = U2N.get(r.user_id); if (!n) return;
      const m = byF.get(r.session_id) || {}; byF.set(r.session_id, m);
      m[n] = {
        name: r.name || '', idNo: r.id_no || '', birth: r.birth || '',
        tel: r.tel || '', mobile: r.mobile || '', email: r.email || '',
        addr: [r.city === '其他' ? '' : r.city, r.district, r.addr].filter(Boolean).join(''),
        job: r.job || '', at: r.updated_at || ''
      };
    });
    const byS = new Map();
    su.data.forEach(s => {
      const n = U2N.get(s.user_id); if (!n) return;
      const a = byS.get(s.session_id) || []; a.push(n); byS.set(s.session_id, a);
    });

    DB.lic = ls.data.map(x => ({
      id: x.id, title: x.title, date: x.date, dateEnd: x.date_end || '',
      start: x.start_time.slice(0, 5), end: x.end_time.slice(0, 5),
      place: x.place || '', note: x.note || '', cap: x.cap || 0,
      dates: x.dates || [],
      examDate: x.exam_date || '', examStart: (x.exam_start || '').slice(0, 5), examEnd: (x.exam_end || '').slice(0, 5),
      cohorts: x.cohorts || [], signups: byS.get(x.id) || [], reg: byF.get(x.id) || {}
    }));

    /* 案件：每週數據、客戶、回饋原本是巢狀在案件物件裡，資料庫拆成三張表，
       這裡再組回去，讓既有的畫面程式不用改。 */
    const stBy = {}, clBy = {}, fbBy = {};
    st.data.forEach(r => ((stBy[r.listing_id] ||= {})[r.week] = { v: r.views, b: r.buyers, s: r.shows }));
    cl.data.forEach(r => (clBy[r.listing_id] ||= []).push({ id: r.id, name: r.name || '', phone: r.phone || '', temp: r.temp, status: r.status, note: r.note || '', week: r.week }));
    fb.data.forEach(r => (fbBy[r.listing_id] ||= []).push({ id: r.id, by: U2N.get(r.author_id) || '', at: r.created_at, text: r.body }));

    DB.listings = li.data.map(x => ({
      id: x.id, uid: U2N.get(x.owner_id) || '', cohort: x.cohort_id || undefined,
      week: x.week, posted: x.posted_date || x.week, title: x.title,
      city: x.city || '', district: x.district || '', type: x.type || '', layout: x.layout || '',
      size: x.size_ping == null ? null : Number(x.size_ping),
      price: x.price == null ? null : Number(x.price),
      channels: x.channels || [], posts: x.post_count || 0, url: x.url || '', text: x.body || '',
      source: x.source || 'own',
      stats: stBy[x.id] || {}, clients: clBy[x.id] || [], feedback: fbBy[x.id] || [],
      closed: x.closed_week || null,
      deal: x.deal_week ? { week: x.deal_week, price: Number(x.deal_price || 0), fee: Number(x.deal_fee || 0), client: x.deal_client || null } : null,
      /* 資料庫的 review 是受限字串（confirmed / need_info），畫面用的是
         { state: 'ok' | 'info' } 物件。兩邊在這裡換算。 */
      review: x.review ? { state: x.review === 'confirmed' ? 'ok' : 'info' } : null,
    })).filter(l => l.uid);

    DB.shifts = sh.data.map(x => ({ id: x.id, uid: U2N.get(x.user_id) || '', date: x.date, start: x.start_time.slice(0, 5), end: x.end_time.slice(0, 5) })).filter(x => x.uid);

    /* ⚠️ 到這裡為止，案件、排班、貼文都是「用雲端那份整個換掉本機」。
       本機有、雲端沒有的東西會在這一刻消失 —— 學員剛貼的案件如果還沒
       推上去（推送失敗、或剛好還沒輪到），重整一次就不見了。
       所以凡是「上次同步時還不存在」的本機項目，一律留下來等下次推送。
       上次同步就有、現在雲端沒有的，那是別人真的刪掉了，照常移除。 */
    /* ⚠️ 快照代表「雲端目前有什麼」，不是「畫面上有什麼」。
       下面會把本機還沒上傳的項目併回畫面，但那些絕對不能算進快照 ——
       算進去就等於宣告它們已經在雲端，下一次 pull 看到「上次同步有、
       雲端沒有」就會把它們刪掉。補回來的排班同步一次就消失，正是這樣。 */
    const cloudOnly = {};
    let kept = 0;
    /* ⚠️ 只保留「自己推得上去」的東西。
       學員在資料庫只能寫自己的案件與排班，留下別人的不但推不上去，
       還會讓整批同步被 RLS 擋下來（new row violates row-level security
       policy for table "listings"）。幹部可以代寫，所以不受此限。 */
    const canPush = (key, x) => {
      if (!x.uid) return true;
      if (key === 'listings' ? amStaffNow() : amAdminNow()) return true;
      return !!ME && x.uid === ME.id;
    };
    const keepLocal = (key, cloud) => {
      cloudOnly[key] = cloud.slice();
      const was = new Set((((this._snap || {})[key]) || []).map(x => x.id));
      const now = new Set(cloud.map(x => x.id));
      const mine = (localWas[key] || []).filter(x => x && x.id && !now.has(x.id) && !was.has(x.id) && !x._demo && canPush(key, x));
      kept += mine.length;
      return mine.length ? cloud.concat(mine) : cloud;
    };
    DB.listings = keepLocal('listings', DB.listings);
    DB.shifts = keepLocal('shifts', DB.shifts);

    const prBy = {}, piBy = {};
    pr.data.forEach(r => (prBy[r.post_id] ||= []).push({ id: r.id, by: U2N.get(r.author_id) || '', at: r.created_at, text: r.body }));
    pi.data.forEach(r => { const n = U2N.get(r.user_id); if (n) (piBy[r.post_id] ||= []).push(n); });
    DB.posts = po.data.map(x => ({
      id: x.id, zone: x.zone, kind: x.kind, by: U2N.get(x.author_id) || '', at: x.created_at,
      title: x.title || '', body: x.body || '', cohort: x.cohort_id || 'all', pinned: !!x.pinned,
      replies: prBy[x.id] || [], interest: piBy[x.id] || [], ...(x.payload || {})
    }));

    /* 課程與教材。course_assets 一張表同時裝「課堂的影片與檔案」和
       「不綁課堂的教材資料庫」，差別只在 course_id 是不是 null。 */
    const vidBy = {}, filBy = {};
    ka.data.filter(a => a.course_id).forEach(a => {
      if (a.kind === 'video') (vidBy[a.course_id] ||= []).push({ id: a.id, title: a.name, url: a.url || '' });
      else (filBy[a.course_id] ||= []).push({ id: a.id, name: a.name, kind: a.kind, size: a.note || '', stored: !!a.storage_path, by: U2N.get(a.uploaded_by) || '', at: a.created_at });
    });
    DB.courses = ks.data.map(k => ({
      id: k.id, cohort: k.cohort_id || 'all', no: k.seq, title: k.title,
      teacher: k.lecturer || '', time: k.time_text || '', date: k.date,
      videos: vidBy[k.id] || [], files: filBy[k.id] || []
    })).sort((a, b) => (a.no || 0) - (b.no || 0));

    DB.library = ka.data.filter(a => !a.course_id).map(a => ({
      id: a.id, kind: a.kind, name: a.name, url: a.url || '', cat: a.category || '其他',
      size: a.note || '', note: a.note2 || '', stored: !!a.storage_path,
      by: U2N.get(a.uploaded_by) || '', at: a.created_at
    })).sort((a, b) => (b.at || '').localeCompare(a.at || ''));

    /* 設定（排班月份、截止日、時段、不開放時段）。雲端還沒有就維持本機那份，
       第一次由院長或秘書按儲存時推上去。 */
    const sRow = (se.data || []).find(x => x.key === 'shift');
    /* 雲端還沒有這筆設定時也要留住預設值，不能變成 undefined —— 首頁讀它。 */
    if (!DB.settings) DB.settings = {};
    DB.settings.shift = { ...DEFAULT_SHIFT(), ...(DB.settings.shift || {}), ...((sRow && sRow.value) || {}) };
    const eRow = (se.data || []).find(x => x.key === 'exam');
    DB.settings.exam = { ...DEFAULT_EXAM(), ...(DB.settings.exam || {}), ...((eRow && eRow.value) || {}) };
    if (!DB.settings.shift.closed) DB.settings.shift.closed = [];

    DB.posts = keepLocal('posts', DB.posts);
    this.keptLocal = kept;
    if (kept) setTimeout(() => { try { SYNC.schedule(); } catch (e) { /* */ } }, 0);

    DB.attend = {};
    at.data.forEach(r => { const n = U2N.get(r.user_id); if (n) (DB.attend[r.course_id] ||= {})[n] = r.status; });
    DB.reviewed = {};
    rv.data.forEach(r => { const n = U2N.get(r.user_id); if (n) (DB.reviewed[r.course_id] ||= []).push(n); });

    /* 店內實習。資料表還沒建就保持本機那份，不要把畫面清空。 */
    if (!im.error) {
      const N = u => U2N.get(u) || '';
      const ip = { members: {}, progress: {}, checks: {}, logs: {}, feed: [], cheers: [], likes: {} };
      (im.data || []).forEach(r => { const n = N(r.profile_id); if (n) ip.members[n] = { mentor: N(r.mentor_id), start: r.start_date || '', status: r.status || 'active' }; });
      (ig.data || []).forEach(r => { const n = N(r.intern_id); if (n) ip.progress[n] = { tasks: r.tasks || {}, ann: r.ann || {}, track: r.track || '', focus: r.focus || [], motto: r.motto || '' }; });
      (ic2.data || []).forEach(r => { const n = N(r.intern_id); if (n) ip.checks[n] = { items: r.checks || {}, notes: r.notes || {} }; });
      (il.data || []).forEach(r => {
        const n = N(r.intern_id); if (!n) return;
        (ip.logs[n] || (ip.logs[n] = {}))[r.day] = {
          nums: r.nums || {}, did: r.did || '', stuck: r.stuck || '', nxt: r.nxt || '',
          card: r.card, at: r.updated_at || r.created_at,
          reply: r.reply ? { ...r.reply, by: N(r.reply.by) || r.reply.by } : undefined
        };
      });
      ip.feed = (if2.data || []).map(r => ({ id: r.id, who: N(r.who), kind: r.kind, body: r.body, at: r.created_at }))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)));
      (ik.data || []).forEach(r => { const n = N(r.user_id); if (n) (ip.likes[r.feed_id] || (ip.likes[r.feed_id] = [])).push(n); });
      ip.cheers = (ih.data || []).map(r => ({ id: r.id, to: N(r.to_id), from: N(r.from_id), sticker: r.sticker, body: r.body || '', at: r.created_at }));
      DB.intern = ip;
    }

    reindex();
    this._snap = this.snapshot();
    // 快照裡這三塊換成雲端那份，不要把剛剛留下來的本機項目算成已同步
    Object.keys(cloudOnly).forEach(k => { this._snap[k] = JSON.parse(JSON.stringify(cloudOnly[k])); });
    this.saveSnap();
    this.on = true;
    this._retryN = 0; this._warned = false;
    this.mark('ok');
    /* ⚠️ 拉完一定要重畫。以前只有登入流程那一條路會畫，其他路徑
       （定時重拉、重新登入後重試）換了資料卻不換畫面。 */
    try {
      const me = ME && ME.id; if (me) { const u = IX.u.get(me); if (u) ME = u; }
      render();
    } catch (e2) { /* 畫面畫不出來不該讓這次同步算失敗 */ }
    return finish(true);
  } catch (e) {
    this.on = false;
    if (e.code === '42501' && !this._reauth) {
      /* 換新的登入憑證再試一次。要先把「正在拉」的鎖放掉，
         不然下面那個 pull 會被自己的防重入擋住。 */
      finish(false); this._reauth = true;
      try {
        const { data, error } = await c.auth.refreshSession();
        if (!error && data && data.session) { const ok = await this.pull(); this._reauth = false; return ok; }
      } catch (x) { /* 換不到就走下面的登出 */ }
      this._reauth = false;
      this.mark('error', '登入已失效，請重新登入');
      try { await AUTH.signOut(); } catch (x) { /* */ }
      ME = null; location.hash = ''; render();
      toast('登入已過期，請重新登入');
      return false;
    }
    this.mark('error', e.message || String(e));
    this.armRetry();
    return finish(false);
  } finally {
    /* ⚠️ 不管從哪條路離開，等在這個 pull 上的人都要收到答案，
       否則他們會永遠卡住。finish 重複呼叫是安全的。 */
    finish(false);
  }
};

/* created_at 這類欄位在資料庫是 not null，但本機舊資料不一定有 at
   （示範資料、早期匯入的都可能沒有）。送出 null 會讓整批推送失敗，
   而且錯誤訊息指向資料表，很難想到源頭在這裡。一律補成現在時間。 */
const ts = v => v || new Date().toISOString();
/* 誰可以代別人寫。注意三張表的門檻不一樣（見 02_rls / 06_phase3b）：
     案件 listings  → is_staff()：院長、秘書、助教
     排班 shifts    → is_admin()：只有院長與秘書
     貼文 posts     → is_admin()：只有院長與秘書
   門檻抓錯就等於送出注定被退回的列，整次同步一起失敗。 */
const amAdminNow = () => !!ME && (ME.role === 'dean' || ME.role === 'secretary');
const amStaffNow = () => amAdminNow() || (!!ME && ME.role === 'ta');

/* ⚠️ 這個名字帶版本號，而且是故意的。
   今天稍早有一版會把「本機還沒上傳的項目」也寫進這份記錄，等於宣告
   它們已經在雲端。那份錯誤的記錄留在每個人的瀏覽器裡，會讓新版程式
   繼續誤判：既然「已經同步過」，pull 時看到雲端沒有就刪掉。
   換個名字，舊的那份自然失效，所有裝置都從乾淨的狀態重新開始。 */
const SNAPK = 'shizhan-sync-snap-v2';   // 上次同步成功時的樣子
const BAKK = 'shizhan-unsynced-bak';    // 被雲端蓋掉之前的最後一份本機資料
const BAKRICH = 'shizhan-bak-rich-v1';  // 歷來「東西最多」的那一份，不被變少的版本覆寫

/* ---------- 快照：只記有上雲的那幾塊 ---------- */
const GONEK = 'shizhan-sync-gone-v1';
const RENK  = 'shizhan-group-renames-v1';
/* 還沒指定組長的小組改名時登記在這裡。
   ⚠️ 2026-12-27。原本是「把舊名字登記成刪除，再用新名字開一組」。那會刪掉
      雲端那一列，而 profiles.group_id 是 on delete set null —— 整組組員的
      分組就跟著被清成空白。改名要用 update，永遠不要經過刪除。 */
SYNC.renames = [];
SYNC.renameGroup = function (co, oldName, newName) {
  if (!co || !oldName || !newName || oldName === newName) return;
  this.renames = this.renames.filter(r => !(r.co === co && r.to === oldName));
  this.renames.push({ co, from: oldName, to: newName });
  this.saveRenames();
};
SYNC.saveRenames = function () {
  try { localStorage.setItem(RENK, JSON.stringify(this.renames)); } catch (e) { /* 存不下就算了 */ }
};
SYNC.loadRenames = function () {
  try { const a = JSON.parse(localStorage.getItem(RENK) || '[]'); if (Array.isArray(a)) this.renames = a; } catch (e) { this.renames = []; }
};
/* 使用者又把這一組建回來了 —— 舊的刪除意圖作廢。 */
SYNC.undrop = function (kind, id) {
  const set = this.gone[kind]; if (!set) return;
  if (set.delete(id)) this.saveGone();
};
/* 使用者按下刪除時呼叫。存起來，這樣按完馬上重整也不會忘記要刪雲端那一列。 */
SYNC.drop = function (kind, ids) {
  const set = this.gone[kind]; if (!set) return;
  (Array.isArray(ids) ? ids : [ids]).forEach(id => { if (id) set.add(id); });
  this.saveGone();
};
SYNC.saveGone = function () {
  try {
    localStorage.setItem(GONEK, JSON.stringify({
      listings: [...this.gone.listings], shifts: [...this.gone.shifts],
      posts: [...this.gone.posts], groups: [...this.gone.groups],
      signups: [...this.gone.signups], licSessions: [...this.gone.licSessions],
      cohorts: [...this.gone.cohorts], courses: [...this.gone.courses], library: [...this.gone.library]
    }));
  } catch (e) { /* 存不下就算了 */ }
};
SYNC.loadGone = function () {
  try {
    const o = JSON.parse(localStorage.getItem(GONEK) || '{}');
    ['listings', 'shifts', 'posts', 'groups', 'signups', 'licSessions', 'cohorts', 'courses', 'library'].forEach(k => (o[k] || []).forEach(id => this.gone[k].add(id)));
    this.loadRenames();
  } catch (e) { /* 壞了就當成沒有 */ }
};

SYNC.saveSnap = function () {
  try { localStorage.setItem(SNAPK, JSON.stringify(this._snap)); } catch (e) { /* 空間不足就算了，頂多少一層保護 */ }
};
SYNC.loadSnap = function () {
  try { const s = localStorage.getItem(SNAPK); if (s) this._snap = JSON.parse(s); } catch (e) { this._snap = null; }
  try { localStorage.removeItem('shizhan-sync-snap'); } catch (e) { /* 舊版留下的，清掉 */ }
  this.fixInternSnap();
};
/* ⚠️ 2026-12-10 修補。push 裡的「店內實習」整段曾經被誤包在
   if (amAdmin) { } 裡面（課程那一段加上身分判斷時沒有跟著縮排，
   括號就一路吃到出席才收掉）—— 學員與助教在實習護照存的每一筆
   都沒有被送上雲端，快照卻照樣記成「已同步」。
   光把括號修好不夠：那些裝置的快照仍然宣稱實習資料已經同步，
   下一次 pull 就會用雲端那份（空的）把它們蓋掉。
   所以把快照裡的 intern 抹掉一次，讓它重新被當成「還沒上傳」，
   登入時那段「先推再拉」就會把本機這份補上去。
   只跑一次（旗標記在 localStorage），重複執行也無害 —— 推送是
   upsert，而且刪除只看 A 有 B 沒有，A 空的時候不會刪掉任何東西。 */
const IPFIXK = 'shizhan-intern-resync-v1';
SYNC.fixInternSnap = function () {
  try {
    if (localStorage.getItem(IPFIXK)) return;
    if (this._snap && this._snap.intern) delete this._snap.intern;
    localStorage.setItem(IPFIXK, new Date().toISOString());
  } catch (e) { /* 旗標存不下就下次再補一次，沒有副作用 */ }
};
/* 本機有、雲端還沒有的東西。重新整理之後 _snap 從 localStorage 讀回來，
   才判斷得出來。 */
SYNC.hasUnsynced = function () {
  if (!this._snap) return false;
  return JSON.stringify(this._snap) !== JSON.stringify(this.snapshot());
};
/* 每一份快照「有多少東西」。用來判斷新的備份是不是比舊的少。 */
SYNC.bulk = function (db) {
  const n = a => (a || []).length;
  return {
    users: n(db.users), listings: n(db.listings), shifts: n(db.shifts), posts: n(db.posts),
    courses: n(db.courses), library: n(db.library), cohorts: n(db.cohorts),
    signups: (db.lic || []).reduce((a, x) => a + n(x.signups), 0),
    regs: (db.lic || []).reduce((a, x) => a + Object.keys(x.reg || {}).length, 0),
    attend: Object.values(db.attend || {}).reduce((a, m) => a + Object.keys(m || {}).length, 0),
    logs: Object.values((db.intern || {}).logs || {}).reduce((a, m) => a + Object.keys(m || {}).length, 0)
  };
};
/* 要被雲端蓋掉之前，先把本機這份留一份 —— 推不上去的時候這是唯一的退路。
   ⚠️ 2026-12-28。這份備份本來每次登入就覆寫一次。營業員課程的報名整批
      消失之後想拿它救回來，才發現唯一的那份早就被「消失後的狀態」蓋掉了
      —— 資料出事通常要過幾天才會被發現，那時候備份已經沒有價值。
      所以分成兩格：
        BAKK     最近一次登入前的樣子（原本的用途，推不上去時的退路）
        BAKRICH  「東西最多」的那一份。新的只要有任何一類比它少就不覆寫。
      少掉的那次才是要救的那次，它得留下來。 */
SYNC.backup = function (why) {
  const db = this.snapshot();
  const rec = JSON.stringify({ at: new Date().toISOString(), why, db });
  try { localStorage.setItem(BAKK, rec); } catch (e) { /* 存不下就算了 */ }
  try {
    const cur = JSON.parse(localStorage.getItem(BAKRICH) || 'null');
    if (cur && cur.db) {
      const a = this.bulk(cur.db), b = this.bulk(db);
      if (Object.keys(a).some(k => b[k] < a[k])) return;   // 有東西變少，舊的那份留著
    }
    localStorage.setItem(BAKRICH, rec);
  } catch (e) { /* 存不下就算了 */ }
};

SYNC.snapshot = function () {
  /* 示範資料絕對不送上雲端。 */
  const real = a => (a || []).filter(x => !x._demo);
  /* ⚠️ 主人還沒有雲端帳號的案件與排班，推送時會被默默跳過
     （資料庫要的是帳號的 uuid，本機只有編號）。
     如果把它們算進快照，推送完就等於宣告「已經同步」，下一次從雲端
     拉資料時就會判定成「別人刪掉了」而真的刪掉 —— 按了補回來、
     同步一次就又不見，就是這樣來的。
     算不進快照，它們就永遠是「還沒上傳」，pull 會留著它們。 */
  const hasAcc = uid => !!((IX.u.get(uid) || {})._uuid);
  const owned = a => real(a).filter(x => !x.uid || hasAcc(x.uid));
  const orphanN = real(DB.listings).filter(x => x.uid && !hasAcc(x.uid)).length
    + real(DB.shifts).filter(x => x.uid && !hasAcc(x.uid)).length;
  SYNC.noAccountRows = orphanN;
  return JSON.parse(JSON.stringify({
    cohorts: DB.cohorts, users: real(DB.users), groupPlan: DB.groupPlan, lic: DB.lic, settings: DB.settings, intern: DB.intern,
    listings: owned(DB.listings), shifts: owned(DB.shifts), posts: real(DB.posts),
    courses: real(DB.courses), library: real(DB.library), attend: DB.attend, reviewed: DB.reviewed
  }));
};

/* ---------- 推送差異 ---------- */
SYNC.schedule = function () {
  if (MODE !== 'live') return;
  /* ⚠️ 2026-12-29。同步停掉之後，這裡原本是直接 return —— 使用者接下來做的
     每一件事都只留在這台電腦，畫面上沒有任何阻擋，而下一次重新整理就會被
     雲端那份蓋掉。秘書花一小時分好的組就是這樣整批消失的。
     現在改成：擋在這裡講清楚，同時自己試著把連線接回來。 */
  if (!this.on) { this.warnOffline(); this.reconnect(); return; }
  clearTimeout(this._t);
  this._t = setTimeout(() => this.push(), 600);
};

/* 斷線重連。
   ⚠️ 順序不能顛倒：一定要先把本機沒送出去的推上去，成功了才准拉。
      反過來的話，拉下來的雲端那份會直接蓋掉使用者離線期間做的事。 */
SYNC.reconnect = async function () {
  if (this.on || MODE !== 'live' || this._busy || this._pulling || this._reconnecting) return false;
  if (!SB.client()) return false;
  this._reconnecting = true;
  try {
    this.on = true;
    if (this.hasUnsynced()) {
      await this.push();
      if (this.state === 'error') { this.on = false; this.armRetry(); return false; }
    }
    if (!(await this.pull())) { this.on = false; this.armRetry(); return false; }
    toast('雲端連線已恢復，這台電腦上的修改都送上去了');
    return true;
  } finally { this._reconnecting = false; }
};
/* 退避重試：5 秒、10 秒、20 秒…最多一分鐘一次。大部分的失敗是網路閃一下，
   自己接回來就好，不需要使用者做任何事。 */
SYNC.armRetry = function () {
  if (this._retryT || MODE !== 'live') return;
  const wait = Math.min(60000, 5000 * Math.pow(2, this._retryN || 0));
  this._retryN = (this._retryN || 0) + 1;
  this._retryT = setTimeout(() => { this._retryT = null; this.reconnect(); }, wait);
};
/* 同步停掉之後第一次改資料，擋下來講清楚。每次斷線只講一次，不要變成騷擾。 */
SYNC.warnOffline = function () {
  if (this._warned) return; this._warned = true;
  /* 同步出問題，有不小的機會是這台還在跑舊版 —— 順便問一下。 */
  try { VER.check(); } catch (e) { /* ui.js 還沒跑到就算了 */ }
  const msg = this.msg || '連不上雲端';
  try {
    modal('⚠ 雲端同步已經停止', `<div class="syncerr">${esc(msg)}</div>
      <p style="font-size:15px;margin-top:12px"><b>你現在做的修改只留在這台電腦</b>，其他人看不到，而且重新整理之後會被雲端那份蓋掉。</p>
      <p style="font-size:14px">系統正在自動重連。請等左下角變回「已同步」再繼續；超過一兩分鐘還沒恢復，先停手，把上面那段訊息複製給工程師。</p>
      <div class="foot"><button class="btn" data-act="copySyncErr">複製錯誤訊息</button><button class="btn pri" data-act="closeModal">知道了</button></div>`);
  } catch (e) { /* 畫面出不來也不能擋住流程 */ }
};

SYNC.push = async function () {
  if (!this.on || MODE !== 'live' || this._busy) return;
  const c = SB.client(); if (!c) return;
  const prev = this._snap, now = this.snapshot();
  if (JSON.stringify(prev) === JSON.stringify(now)) return;

  this._busy = true; this.mark('pushing');
  mapLocal();                       // pull 還沒跑過也要有對照表
  try {
    /* 先看自己是誰。管理用的表（梯次、小組、課程、教材、出席、課程場次）
       在資料庫端只開放給院長與秘書 —— 學員照推會被 RLS 擋下來，而且是
       整次同步一起失敗，連他自己的案件都存不上去。所以這裡照身分分流，
       該由別人寫的表就不要碰。 */
    const myRole = (ME && ME.role) || 'student';
    const amAdmin = myRole === 'dean' || myRole === 'secretary';
    const amStaff = amAdmin || myRole === 'ta';
    const myUid = (ME && ME._uuid) || null;
    const myId  = (ME && ME.id) || null;   // 自己的編號；案件與排班的 uid 就是編號

    /* 梯次 */
    if (amAdmin) {
      const coPrev = new Map(prev.cohorts.map(x => [x.id, JSON.stringify(x)]));
      const coRows = now.cohorts.filter(x => coPrev.get(x.id) !== JSON.stringify(x))
        .map(x => ({ id: x.id, name: x.name, start_date: x.start, end_date: x.end || null }));
      if (coRows.length) { const r = await c.from('cohorts').upsert(coRows); if (r.error) throw new Error('梯次：' + r.error.message); }
      const coGone = [...SYNC.gone.cohorts].filter(id => !now.cohorts.some(b => b.id === id));
      if (coGone.length) { const r = await c.from('cohorts').delete().in('id', coGone); if (r.error) throw new Error('刪梯次：' + r.error.message); }
      if (SYNC.gone.cohorts.size) { SYNC.gone.cohorts.clear(); SYNC.saveGone(); }
    }

    /* 小組。讀是全院都能讀，改只有院長與秘書 —— 學員要組別的 id 來填
       自己的 group_id，所以 select 不分身分都要跑。 */
    const key = g => g.cohort_id + '\u0000' + g.name;
    const cur = await c.from('groups').select('id, cohort_id, name, leader_id');
    if (cur.error) throw new Error('讀小組：' + cur.error.message);
    let groupRows = cur.data;

    if (amAdmin) {
      const want = [];
      now.users.filter(u => u.isLeader && u.groupName && u.cohort)
        .forEach(u => want.push({ cohort_id: u.cohort, name: u.groupName, leader: N2U.get(u.id) || null }));
      /* ⚠️ 2026-12-28。groupPlan 裡可能混進空的名字（取消一個沒有組名的
         組長就會）。空名字 insert 進 groups 會撞 not null，整批推送失敗，
         連不相干的改動都送不出去。這裡擋掉，不要讓一個壞值癱瘓整個同步。 */
      Object.entries(now.groupPlan || {}).forEach(([co, names]) =>
        (names || []).forEach(n => { if (n && !want.some(w => w.cohort_id === co && w.name === n)) want.push({ cohort_id: co, name: n, leader: null }); }));

      /* 〇、先把登記過的改名套下去。用 update，不經過刪除，組員的
         group_id 指著同一列，所以分組不會掉。 */
      for (const rn of [...SYNC.renames]) {
        const g = cur.data.find(x => x.cohort_id === rn.co && x.name === rn.from);
        if (g) {
          const r = await c.from('groups').update({ name: rn.to }).eq('id', g.id);
          if (r.error) throw new Error('小組改名：' + r.error.message);
          g.name = rn.to;
        }
      }
      if (SYNC.renames.length) { SYNC.renames = []; SYNC.saveRenames(); }

      const curMap = new Map(cur.data.map(g => [key(g), g]));
      const wantMap = new Map(want.map(w => [key(w), w]));

      /* ⚠️ 2026-12-27。刪除登記簿存的是「梯次＋組名」，不是那一列的 id。
         院長刪掉「柏紅組」又建一個同名的回來，舊的刪除意圖會把新的那一組
         再殺一次 —— 使用者看到的就是「手動加回去，過一陣子又不見了」。
         現在的名冊說這一組應該存在，那就以現在的為準，把過期的意圖丟掉。 */
      for (const k of [...SYNC.gone.groups]) if (wantMap.has(k)) SYNC.gone.groups.delete(k);

      /* 一、刪除。只認「院長真的按了刪除」登記下來的那幾組。
         ⚠️ 2026-12-21。原本是拿本機比對推斷：雲端有、本機看不到就刪。那條路
            會吃掉真資料 —— 刪掉小組，資料庫會把所有組員的 group_id 連帶清成
            null，等於整組分組直接消失，而且下一台裝置同步時又刪一輪。跟案件、
            排班、貼文、人員那四次是同一個錯。寧可留著沒人用的空組。 */
      for (const k of [...SYNC.gone.groups]) {
        const g = curMap.get(k); if (!g) continue;
        const r = await c.from('groups').delete().eq('id', g.id);
        if (r.error) throw new Error('刪小組：' + r.error.message);
        curMap.delete(k);
      }
      if (SYNC.gone.groups.size) { SYNC.gone.groups.clear(); SYNC.saveGone(); }

      /* 二、改名。同一位組長名下的組換了名字，就改那一列的 name。
         不可以走「刪掉舊的、再開一組新的」—— 組員的 group_id 指著舊那一列，
         刪掉他們就全部變成未分組。 */
      const byLeader = new Map([...curMap.values()].filter(g => g.leader_id).map(g => [g.leader_id, g]));
      for (const w of want) {
        if (!w.leader || curMap.has(key(w))) continue;
        const g = byLeader.get(w.leader);
        if (!g || wantMap.has(key(g))) continue;
        const r = await c.from('groups').update({ name: w.name, cohort_id: w.cohort_id }).eq('id', g.id);
        if (r.error) throw new Error('小組改名：' + r.error.message);
        curMap.delete(key(g)); curMap.set(key(w), { ...g, name: w.name, cohort_id: w.cohort_id });
      }

      /* 三、新增，四、換組長 */
      const ins = want.filter(w => !curMap.has(key(w))).map(w => ({ cohort_id: w.cohort_id, name: w.name, leader_id: w.leader }));
      if (ins.length) { const r = await c.from('groups').insert(ins); if (r.error) throw new Error('新增小組：' + r.error.message); }
      for (const [k, g] of curMap) {
        const w = wantMap.get(k); if (!w) continue;
        if ((g.leader_id || null) !== (w.leader || null)) { const r = await c.from('groups').update({ leader_id: w.leader }).eq('id', g.id); if (r.error) throw new Error('改組長：' + r.error.message); }
      }

      /* 重讀一次，拿到新增那幾組的 id，才能寫 profiles.group_id */
      const after = await c.from('groups').select('id, cohort_id, name, leader_id');
      if (after.error) throw new Error('重讀小組：' + after.error.message);
      groupRows = after.data;
    }
    const gid = new Map(groupRows.map(g => [key(g), g.id]));
    const leaderGroupName = new Map(now.users.filter(u => u.isLeader && u.groupName).map(u => [u.id, u.groupName]));
    /* 這個人照本機看應該掛在哪一組。
       回 null＝本機明確顯示「未分組」，那是真的要清掉。
       回 undefined＝查不到（小組還沒建好、組長不在這份名單裡、名冊匯入到
       一半）。⚠️ 這種情況絕對不能寫 null —— 寫下去就是把雲端的分組抹掉，
       而且抹掉之後本機更看不到，下一輪再抹一次。 */
    const wantGid = u => {
      const gname = u.isLeader ? u.groupName : (u.leaderId ? leaderGroupName.get(u.leaderId) : null);
      /* ⚠️ 2026-12-27。本機查不到這個人的組，不等於他沒有組。
         可能是小組那一列的 leader_id 是空的、組長離院、pull 到一半。
         原本這裡會回 null，等於把雲端的分組抹掉 —— 抹掉之後本機更看不到，
         下一輪再抹一次，一路滾成整梯都沒有分組。這是「從缺席推論刪除」
         在這個專案的第六次。
         現在只有 _ungroup（院長真的把他選成「未分組」）才寫 null。 */
      if (!gname) return u._ungroup ? null : undefined;
      if (!u.cohort) return undefined;
      return gid.get(u.cohort + '\u0000' + gname);
    };

    /* 人員：只送有變的列。沒有 _uuid 的是本機新增但還沒建 auth 帳號的人，
       那種要走 admin-users Edge Function，這裡略過不送。 */
    const prevById = new Map(prev.users.map(u => [u.id, JSON.stringify(u)]));
    const upd = [], unknownGid = [], rowOwner = [];
    for (const u of now.users) {
      if (!u._uuid) continue;
      // 不是管理者就只准動自己那一列（學員會改的只有「選擇組長」）
      if (!amAdmin && u._uuid !== myUid) continue;
      const g = wantGid(u);
      const changed = prevById.get(u.id) !== JSON.stringify(u);
      /* 本機沒變、但雲端掛的組跟本機看到的對不上 → 補一次，讓掉了的分組自己
         長回來。只補「補得上去」的（g 有值）；在這裡一律不清成 null，不然
         本機暫時看不到某一組時，又會把雲端的分組抹掉一輪。 */
      if (!changed && !(g && g !== (u._gid || null))) continue;
      const row = {
        id: u._uuid, student_no: u.id, name: u.name, role: u.role,
        cohort_id: u.cohort || null,
        is_leader: !!u.isLeader, hr: u.hr || {}, status: 'active',
      };
      /* ⚠️ 2026-12-29。這裡原本是 `g === undefined ? (u._gid || null) : g` ——
         上面 wantGid 才剛費力回了 undefined（＝本機查不到，不准動），
         兩行之後就被 `|| null` 拆掉：_gid 是上一次 pull 記下的雲端分組，
         那一次 pull 要是剛好拉到已經被抹掉的狀態，_gid 就是 null，
         於是這台電腦把 null 再推上去一次，下一台再一次，愈滾愈乾淨。
         第一梯的分組今天中午就是這樣在雲端被抹掉第二次的。
         現在：本機不知道就去雲端讀現在的值當底，永遠不拿 null 當底。 */
      if (g === undefined) unknownGid.push([row, u]); else row.group_id = g;
      rowOwner.push([row, u]);
      upd.push(row);
    }
    /* 本機查不到組的那些人，用雲端現在的值原封不動寫回去。
       少了這一步，整批 upsert 會缺欄位；拿 null 補又回到上面那個坑。 */
    if (unknownGid.length) {
      const r = await c.from('profiles').select('id, group_id').in('id', unknownGid.map(([row]) => row.id));
      if (r.error) throw new Error('讀取現有分組：' + r.error.message);
      const cloudGid = new Map(r.data.map(p => [p.id, p.group_id || null]));
      unknownGid.forEach(([row]) => { row.group_id = cloudGid.has(row.id) ? cloudGid.get(row.id) : null; });
    }
    /* 本機與快照一起記起來，不然每次同步都會重送同一列 */
    for (const [row, u] of rowOwner) {
      u._gid = row.group_id;
      const lu = (DB.users || []).find(x => x._uuid === u._uuid); if (lu) lu._gid = row.group_id;
    }
    const pushed = upd.map(x => x.id);
    if (upd.length) {
      if (amAdmin) { const r = await c.from('profiles').upsert(upd); if (r.error) throw new Error('人員：' + r.error.message); }
      else {
        // upsert 會帶上 role、status 這些學員改不得的欄位，改用 update 只送會變的那兩個
        const m = upd[0];
        const r = await c.from('profiles').update({ name: m.name, group_id: m.group_id }).eq('id', m.id);
        if (r.error) throw new Error('我的資料：' + r.error.message);
      }
      /* 「設為未分組」已經送到雲端了，意圖收掉。留著的話，下一次同步
         又會把它當成新的指令再送一次。 */
      const sent = new Set(pushed);
      [...now.users, ...(DB.users || [])].forEach(u => { if (u._uuid && sent.has(u._uuid)) delete u._ungroup; });
    }

    /* 刪除 profiles 只認「使用者明確按了移除」這件事。
       ⚠️ 原本是拿快照比對推斷誰不見了就刪 —— 那太危險：本機資料只要
          暫時不完整（pull 進行到一半、重整、匯入中斷），就會把還在的
          真人從雲端刪掉。實際上就誤刪過院長自己的 profiles 列，導致
          後台整個鎖死。寧可留下孤兒資料，也不要自動刪人。 */
    if (SYNC.toDelete && SYNC.toDelete.size) {
      const ids = [...SYNC.toDelete];
      const r = await c.from('profiles').delete().in('id', ids);
      if (r.error) throw new Error('移除人員：' + r.error.message);
      SYNC.toDelete.clear();
    }

    /* 營業員課程。場次是秘書開的，學員只負責報名那一段。 */
    if (amAdmin) {
    const licRows = now.lic.filter(x => JSON.stringify(x) !== JSON.stringify(prev.lic.find(y => y.id === x.id) || null)).map(x => ({
      id: x.id, title: x.title, date: x.date, date_end: x.dateEnd || null,
      start_time: x.start, end_time: x.end,
      place: x.place || null, note: x.note || null, cap: x.cap || 0,
      dates: (x.dates && x.dates.length) ? x.dates : null,
      exam_date: x.examDate || null, exam_start: x.examStart || null, exam_end: x.examEnd || null,
      cohorts: x.cohorts || []
    }));
    if (licRows.length) { const r = await c.from('lic_sessions').upsert(licRows); if (r.error) throw new Error('課程場次：' + r.error.message); }
    /* ⚠️ 2026-12-28。刪場次本來是「快照裡有、現在沒有就刪」。lic_signups 的
       session_id 是 on delete cascade —— 本機只要有一瞬間看不到場次，整批
       報名就跟著陪葬。改成只刪秘書真的按過刪除的那幾場。 */
    const licGone = [...SYNC.gone.licSessions].filter(id => !now.lic.some(b => b.id === id));
    if (licGone.length) {
      const r = await c.from('lic_sessions').delete().in('id', licGone);
      if (r.error) throw new Error('刪場次：' + r.error.message);
    }
    if (SYNC.gone.licSessions.size) { SYNC.gone.licSessions.clear(); SYNC.saveGone(); }
    }

    /* 報名：多出來的照推（多報一個就是多報一個，推上去沒有風險）；
       ⚠️ 2026-12-28。少掉的「絕對不要」當成取消報名。本機看不到一個人的報名
          有太多無辜的原因 —— 拉雲端拉到一半失敗、編號對照表還沒建好、那個人的
          profiles 這次沒讀到。以前這裡會照著把雲端那一列刪掉，整個場次的報名
          名單就這樣一次清空。現在只刪秘書真的按過「取消報名」的那幾筆。 */
    const sgOf = k => { const i = k.indexOf('\u0000'); return i < 0 ? null : { sid: k.slice(0, i), no: k.slice(i + 1) }; };
    for (const s of now.lic) {
      const before = (prev.lic.find(x => x.id === s.id)?.signups) || [];
      const nowS = s.signups || [];
      /* 報名也只能動自己那一列（lic_signups_own）。學員端拿到的名單是
         全院的，一有落差就會變成去幫別人報名，整次同步被退回。 */
      const mineOnly = n => amAdmin || n === myId;
      const added = nowS.filter(n => !before.includes(n) && mineOnly(n)).map(n => N2U.get(n)).filter(Boolean);
      const kicked = [...SYNC.gone.signups].map(sgOf)
        .filter(x => x && x.sid === s.id && !nowS.includes(x.no) && mineOnly(x.no)).map(x => x.no);
      const removed = kicked.map(n => N2U.get(n)).filter(Boolean);
      if (added.length) { const r = await c.from('lic_signups').upsert(added.map(u => ({ session_id: s.id, user_id: u }))); if (r.error) throw new Error('報名：' + r.error.message); }
      if (removed.length) { const r = await c.from('lic_signups').delete().eq('session_id', s.id).in('user_id', removed); if (r.error) throw new Error('取消報名：' + r.error.message); }
      if (kicked.length) { kicked.forEach(n => SYNC.gone.signups.delete(s.id + '\u0000' + n)); SYNC.saveGone(); }

      /* 報名表。學員拉下來的只有自己那一列，所以只能比對自己那一筆 ——
         拿整個 reg 去推會變成要寫別人的資料，被 RLS 擋下來。 */
      const regWas = (prev.lic.find(x => x.id === s.id) || {}).reg || {};
      const regNow = s.reg || {};
      const who = amAdmin ? [...new Set([...Object.keys(regWas), ...Object.keys(regNow)])] : [ME.id];
      for (const n of who) {
        const uid = N2U.get(n); if (!uid) continue;
        const a = regWas[n], b = regNow[n];
        if (JSON.stringify(a || null) === JSON.stringify(b || null)) continue;
        /* 同理：報名表不見了不代表要刪，只有取消報名才刪。 */
        if (!b) {
          if (!kicked.includes(n)) continue;
          const r = await c.from('lic_forms').delete().eq('session_id', s.id).eq('user_id', uid);
          if (r.error) throw new Error('刪報名資料：' + r.error.message);
          continue;
        }
        const r = await c.from('lic_forms').upsert({
          session_id: s.id, user_id: uid,
          name: b.name || null, id_no: b.idNo || null, birth: b.birth || null,
          tel: b.tel || null, mobile: b.mobile || null, email: b.email || null,
          city: null, district: null, addr: b.addr || null,
          job: b.job || null, updated_at: ts(b.at)
        });
        if (r.error) throw new Error(r.error.code === 'PGRST205'
          ? '報名資料：雲端還沒有 lic_forms 這張表，請先在 Supabase 跑 13_lic_forms.sql'
          : '報名資料：' + r.error.message);
      }
    }

    /* 案件。巢狀的每週數據、客戶、回饋各自拆成子表，用「整案重寫」處理 ——
       一個案件的子資料量很小（最多幾十列），比逐列算差異單純且不易出錯。 */
    /* 只刪「使用者按過刪除」的那幾筆，不再拿快照比對推斷（見檔案開頭 gone 的註解）。
       刪除同樣只能動自己的：學員送出別人的 id，資料庫雖然只會「刪到 0 列」
       不報錯，但那代表我們在猜 —— 不要送。 */
    const liGone = [...SYNC.gone.listings].filter(id => { const w = prev.listings.find(x => x.id === id); return amStaff || !w || w.uid === myId; });
    if (liGone.length) {
      const r = await c.from('listings').delete().in('id', liGone);
      if (r.error) throw new Error('刪案件：' + r.error.message);
      liGone.forEach(id => SYNC.gone.listings.delete(id)); SYNC.saveGone();
    }

    const liPrev = new Map(prev.listings.map(l => [l.id, JSON.stringify(l)]));
    const liDirty = now.listings.filter(l => liPrev.get(l.id) !== JSON.stringify(l) && (amStaff || l.uid === myId));
    if (liDirty.length) {
      const rows = liDirty.map(l => ({
        id: l.id, owner_id: N2U.get(l.uid), cohort_id: l.cohort || null, week: l.week,
        posted_date: l.posted || null, title: l.title || '(未命名)', city: l.city || null,
        district: l.district || null, type: l.type || null, layout: l.layout || null,
        size_ping: l.size ?? null, price: l.price ?? null, channels: l.channels || [],
        post_count: l.posts || 0, url: l.url || null, body: l.text || null, source: l.source || 'own',
        closed_week: l.closed || null,
        deal_week: l.deal?.week || null, deal_price: l.deal?.price ?? null,
        deal_fee: l.deal?.fee ?? null, deal_client: l.deal?.client || null,
        /* ⚠️ 這裡原本直接把整個 review 物件丟進去，但資料庫那一欄是
           text 而且有 check (review in ('confirmed','need_info'))。
           結果每一次案件推送都被擋下來，整批同步跟著中斷 —— 後面的排班、
           貼文、實習、設定全都推不上去。要換算成約定的字串。 */
        review: l.review ? (l.review.state === 'ok' ? 'confirmed' : 'need_info') : null,
        updated_at: new Date().toISOString(),
      })).filter(r => r.owner_id);
      if (rows.length) { const r = await c.from('listings').upsert(rows); if (r.error) throw new Error('案件：' + r.error.message); }

      for (const l of liDirty) {
        if (!N2U.get(l.uid)) continue;
        const statRows = Object.entries(l.stats || {}).map(([wk, v]) => ({ listing_id: l.id, week: wk, views: v.v || 0, buyers: v.b || 0, shows: v.s || 0 }));
        let r = await c.from('listing_stats').delete().eq('listing_id', l.id); if (r.error) throw new Error('每週數據：' + r.error.message);
        if (statRows.length) { r = await c.from('listing_stats').insert(statRows); if (r.error) throw new Error('每週數據：' + r.error.message); }

        const clRows = (l.clients || []).map(x => ({ id: x.id, listing_id: l.id, name: x.name || null, phone: x.phone || null, temp: x.temp, status: x.status, note: x.note || null, week: x.week }));
        r = await c.from('clients').delete().eq('listing_id', l.id); if (r.error) throw new Error('客戶：' + r.error.message);
        if (clRows.length) { r = await c.from('clients').insert(clRows); if (r.error) throw new Error('客戶：' + r.error.message); }

        /* 回饋是院長、秘書、助教寫的。學員改自己的案件時不能連回饋一起重寫，
           不然等於要去新增別人的那幾列，會被 RLS 擋下來。 */
        if (amStaff) {
          const fbRows = (l.feedback || []).map(x => ({ id: x.id, listing_id: l.id, author_id: N2U.get(x.by) || null, body: x.text || '', created_at: ts(x.at) }));
          r = await c.from('listing_feedback').delete().eq('listing_id', l.id); if (r.error) throw new Error('回饋：' + r.error.message);
          if (fbRows.length) { r = await c.from('listing_feedback').insert(fbRows); if (r.error) throw new Error('回饋：' + r.error.message); }
        }
      }
    }

    /* 排班 */
    const shGone = [...SYNC.gone.shifts].filter(id => { const w = prev.shifts.find(x => x.id === id); return amAdmin || !w || w.uid === myId; });
    if (shGone.length) {
      const r = await c.from('shifts').delete().in('id', shGone);
      if (r.error) throw new Error('刪排班：' + r.error.message);
      shGone.forEach(id => SYNC.gone.shifts.delete(id)); SYNC.saveGone();
    }
    const shPrev = new Map(prev.shifts.map(x => [x.id, JSON.stringify(x)]));
    const shRows = now.shifts.filter(x => shPrev.get(x.id) !== JSON.stringify(x) && (amAdmin || x.uid === myId))
      .map(x => ({ id: x.id, user_id: N2U.get(x.uid), date: x.date, start_time: x.start, end_time: x.end }))
      .filter(x => x.user_id);
    if (shRows.length) { const r = await c.from('shifts').upsert(shRows); if (r.error) throw new Error('排班：' + r.error.message); }

    /* 專區貼文。replies / interest 同樣整則重寫。 */
    const poGone = [...SYNC.gone.posts].filter(id => { const w = prev.posts.find(x => x.id === id); return amAdmin || !w || w.by === myId; });
    if (poGone.length) {
      const r = await c.from('posts').delete().in('id', poGone);
      if (r.error) throw new Error('刪貼文：' + r.error.message);
      poGone.forEach(id => SYNC.gone.posts.delete(id)); SYNC.saveGone();
    }
    const poPrev = new Map(prev.posts.map(x => [x.id, JSON.stringify(x)]));
    const poDirty = now.posts.filter(x => poPrev.get(x.id) !== JSON.stringify(x));
    /* ⚠️ 貼文那一列只有作者與院長／秘書寫得動。別人的貼文留在 poDirty
       是因為底下的留言要處理，但「貼文本體」不能跟著送。 */
    const poMine = poDirty.filter(x => amAdmin || x.by === myId);
    if (poDirty.length) {
      const KNOWN = ['id', 'zone', 'kind', 'by', 'at', 'title', 'body', 'cohort', 'pinned', 'replies', 'interest'];
      const rows = poMine.map(x => {
        const extra = {}; Object.keys(x).forEach(k => { if (!KNOWN.includes(k)) extra[k] = x[k]; });
        return { id: x.id, zone: x.zone, kind: x.kind || 'note', author_id: N2U.get(x.by) || null, title: x.title || null, body: x.body || null, cohort_id: x.cohort || 'all', pinned: !!x.pinned, payload: extra, created_at: ts(x.at) };
      });
      if (rows.length) { const r0 = await c.from('posts').upsert(rows); if (r0.error) throw new Error('貼文：' + r0.error.message); }
      for (const x of poDirty) {
        if (amAdmin) {
          // 管理者可以整則重寫，最單純
          let r = await c.from('post_replies').delete().eq('post_id', x.id); if (r.error) throw new Error('留言：' + r.error.message);
          const rr = (x.replies || []).map(v => ({ id: v.id, post_id: x.id, author_id: N2U.get(v.by) || null, body: v.text || '', created_at: ts(v.at) }));
          if (rr.length) { r = await c.from('post_replies').insert(rr); if (r.error) throw new Error('留言：' + r.error.message); }
          r = await c.from('post_interest').delete().eq('post_id', x.id); if (r.error) throw new Error('我想接：' + r.error.message);
          const ii = (x.interest || []).map(n => N2U.get(n)).filter(Boolean).map(u => ({ post_id: x.id, user_id: u }));
          if (ii.length) { r = await c.from('post_interest').insert(ii); if (r.error) throw new Error('我想接：' + r.error.message); }
          continue;
        }
        /* 其他人只能寫自己的留言與自己的「我想接」。整則重寫會變成去新增
           別人那幾列，被擋掉之後連自己的留言都送不出去。 */
        if (!myUid) continue;
        const was = prev.posts.find(p => p.id === x.id) || {};
        const mineNow = (x.replies || []).filter(v => v.by === ME.id);
        const mineWas = (was.replies || []).filter(v => v.by === ME.id);
        const rGone = mineWas.filter(v => !mineNow.some(w => w.id === v.id)).map(v => v.id);
        if (rGone.length) { const r = await c.from('post_replies').delete().in('id', rGone); if (r.error) throw new Error('刪留言：' + r.error.message); }
        const rNew = mineNow.filter(v => JSON.stringify(v) !== JSON.stringify(mineWas.find(w => w.id === v.id) || null))
          .map(v => ({ id: v.id, post_id: x.id, author_id: myUid, body: v.text || '', created_at: ts(v.at) }));
        if (rNew.length) { const r = await c.from('post_replies').upsert(rNew); if (r.error) throw new Error('留言：' + r.error.message); }

        const iNow = (x.interest || []).includes(ME.id), iWas = (was.interest || []).includes(ME.id);
        if (iNow && !iWas) { const r = await c.from('post_interest').upsert({ post_id: x.id, user_id: myUid }); if (r.error) throw new Error('我想接：' + r.error.message); }
        if (!iNow && iWas) { const r = await c.from('post_interest').delete().eq('post_id', x.id).eq('user_id', myUid); if (r.error) throw new Error('取消我想接：' + r.error.message); }
      }
    }

    /* 課程、教材、出席都是後台在維護的，學員端不碰 */
    if (amAdmin) {
      const ksGone = [...SYNC.gone.courses].filter(id => !now.courses.some(b => b.id === id));
      if (ksGone.length) { const r = await c.from('courses').delete().in('id', ksGone); if (r.error) throw new Error('刪課程：' + r.error.message); }
      if (SYNC.gone.courses.size) { SYNC.gone.courses.clear(); SYNC.saveGone(); }
      const ksPrev = new Map(prev.courses.map(k => [k.id, JSON.stringify(k)]));
      const ksDirty = now.courses.filter(k => ksPrev.get(k.id) !== JSON.stringify(k));
      if (ksDirty.length) {
        /* time_text 是後來加的欄位。資料表還沒補上就整條路掛掉太脆弱 ——
           課程連帶它底下的教材檔案都推不上去，而且下一次 pull 會把本機
           剛加的檔案洗掉。偵測到欄位不存在就先不送那一欄，其餘照常。 */
        const kRow = k => ({
          id: k.id, cohort_id: (k.cohort && k.cohort !== 'all') ? k.cohort : null,
          seq: k.no || null, title: k.title || '(未命名)',
          lecturer: k.teacher || null, date: k.date || null
        });
        let r = await c.from('courses').upsert(ksDirty.map(k => ({ ...kRow(k), time_text: k.time || null })));
        if (r.error && /time_text/.test(r.error.message || '')) {
          SYNC.noTimeCol = true;
          r = await c.from('courses').upsert(ksDirty.map(kRow));
        }
        if (r.error) throw new Error('課程：' + r.error.message);
        // 該堂的影片與檔案整批重寫
        for (const k of ksDirty) {
          let d = await c.from('course_assets').delete().eq('course_id', k.id); if (d.error) throw new Error('課程教材：' + d.error.message);
          const rows = [
            ...(k.videos || []).map(v => ({ id: v.id, course_id: k.id, kind: 'video', name: v.title || '影片', url: v.url || null, created_at: ts(v.at) })),
            ...(k.files || []).map(f => ({ id: f.id, course_id: k.id, kind: f.kind || 'pdf', name: f.name || '未命名檔案', storage_path: f.stored ? f.id : null, note: f.size || null, uploaded_by: N2U.get(f.by) || null, created_at: ts(f.at) })),
          ];
          if (rows.length) { d = await c.from('course_assets').insert(rows); if (d.error) throw new Error('課程教材：' + d.error.message); }
        }
      }

      /* 教材資料庫（course_id 為 null 的那些） */
      if (JSON.stringify(prev.library) !== JSON.stringify(now.library)) {
        const libGone = [...SYNC.gone.library].filter(id => !now.library.some(b => b.id === id));
        if (libGone.length) { const r = await c.from('course_assets').delete().in('id', libGone); if (r.error) throw new Error('刪教材：' + r.error.message); }
        if (SYNC.gone.library.size) { SYNC.gone.library.clear(); SYNC.saveGone(); }
        const rows = now.library.map(x => ({
          id: x.id, course_id: null, kind: x.kind || 'pdf', name: x.name || '未命名檔案', url: x.url || null,
          storage_path: x.stored ? x.id : null, category: x.cat || null, note: x.size || null,
          uploaded_by: N2U.get(x.by) || null, created_at: ts(x.at)
        }));
        if (rows.length) { const r = await c.from('course_assets').upsert(rows); if (r.error) throw new Error('教材：' + r.error.message); }
      }
    }

    /* ── 店內實習 ───────────────────────────────────
       寫入權限跟畫面上一致：名冊只有院長與秘書；進度與日誌是本人或幹部；
       檢核是店長與助教。這裡先擋一次，不要送出注定被 RLS 退回的列。 */
    if (JSON.stringify(prev.intern) !== JSON.stringify(now.intern)) {
      const A = prev.intern || {}, B = now.intern || {};
      const U = n => N2U.get(n) || null;
      const diff = (a, b) => JSON.stringify(a || null) !== JSON.stringify(b || null);
      /* 檢核：院長、秘書、助教都寫得動（18_intern_ta_check.sql 之後
         資料庫那邊也是 is_staff()）。不再看名冊上指定了哪位師父。 */
      const mayCheck = () => amStaff;

      if (amAdmin) {
        for (const n of Object.keys(B.members || {})) {
          if (!diff((A.members || {})[n], B.members[n])) continue;
          const uid2 = U(n); if (!uid2) continue;
          const m = B.members[n];
          const r = await c.from('intern_members').upsert({ profile_id: uid2, mentor_id: U(m.mentor), start_date: m.start || null, status: m.status || 'active' });
          if (r.error) throw new Error('實習名冊：' + r.error.message);
        }
        const gone = Object.keys(A.members || {}).filter(n => !(B.members || {})[n]).map(U).filter(Boolean);
        if (gone.length) { const r = await c.from('intern_members').delete().in('profile_id', gone); if (r.error) throw new Error('移出實習名冊：' + r.error.message); }
      }

      for (const n of Object.keys(B.progress || {})) {
        if (!diff((A.progress || {})[n], B.progress[n])) continue;
        if (!amStaff && n !== ME.id) continue;
        const uid2 = U(n); if (!uid2) continue;
        const g = B.progress[n];
        const r = await c.from('intern_progress').upsert({ intern_id: uid2, tasks: g.tasks || {}, ann: g.ann || {}, track: g.track || null, focus: g.focus || [], motto: g.motto || null, updated_at: new Date().toISOString() });
        if (r.error) throw new Error('實習進度：' + r.error.message);
      }

      for (const n of Object.keys(B.checks || {})) {
        if (!diff((A.checks || {})[n], B.checks[n])) continue;
        if (!mayCheck(n)) continue;
        const uid2 = U(n); if (!uid2) continue;
        const k = B.checks[n];
        const r = await c.from('intern_checks').upsert({ intern_id: uid2, checks: k.items || {}, notes: k.notes || {}, updated_at: new Date().toISOString() });
        if (r.error) throw new Error('實習檢核：' + r.error.message);
      }

      for (const n of Object.keys(B.logs || {})) {
        if (!amStaff && n !== ME.id) continue;
        const uid2 = U(n); if (!uid2) continue;
        for (const day of Object.keys(B.logs[n])) {
          const lo = B.logs[n][day];
          if (!diff(((A.logs || {})[n] || {})[day], lo)) continue;
          const r = await c.from('intern_logs').upsert({
            intern_id: uid2, day: Number(day), nums: lo.nums || {}, did: lo.did || null,
            stuck: lo.stuck || null, nxt: lo.nxt || null, card: lo.card ?? null,
            reply: lo.reply ? { ...lo.reply, by: U(lo.reply.by) || lo.reply.by } : null,
            updated_at: new Date().toISOString()
          });
          if (r.error) throw new Error('實習日誌：' + r.error.message);
        }
      }

      /* 清除某個人的紀錄：進度、檢核、日誌整列刪掉 */
      if (amStaff) {
        const gone = k => Object.keys(A[k] || {}).filter(n => !(B[k] || {})[n]).map(U).filter(Boolean);
        const gp = gone('progress'); if (gp.length) { const r = await c.from('intern_progress').delete().in('intern_id', gp); if (r.error) throw new Error('清除實習進度：' + r.error.message); }
        const gc = gone('checks'); if (gc.length) { const r = await c.from('intern_checks').delete().in('intern_id', gc); if (r.error) throw new Error('清除實習檢核：' + r.error.message); }
        const gl = gone('logs'); if (gl.length) { const r = await c.from('intern_logs').delete().in('intern_id', gl); if (r.error) throw new Error('清除實習日誌：' + r.error.message); }
      }
      /* 單篇日誌被刪掉（整個人還在） */
      for (const n of Object.keys(A.logs || {})) {
        if (!(B.logs || {})[n]) continue;
        if (!amStaff && n !== ME.id) continue;
        const uid2 = U(n); if (!uid2) continue;
        const days = Object.keys(A.logs[n]).filter(d => !(B.logs[n] || {})[d]).map(Number);
        if (days.length) { const r = await c.from('intern_logs').delete().eq('intern_id', uid2).in('day', days); if (r.error) throw new Error('刪實習日誌：' + r.error.message); }
      }

      /* 以下都是清理：刪掉已經不成立的動態、收回的鼓勵。失敗不該擋住
         真正的資料（任務、日誌、檢核都已經在上面寫完了）。 */
      const soft = async (fn, what) => { try { const r = await fn(); if (r && r.error) SYNC.softWarn = what + '：' + r.error.message; } catch (e) { SYNC.softWarn = what + '：' + ((e && e.message) || e); } };

      /* 動態與鼓勵：只會新增或整則刪掉，不會改內容 */
      /* ⚠️ 動態、鼓勵、讚這三種列只會「新增」或「整列刪掉」，內容永遠不會改。
         所以一律用 ignoreDuplicates（ON CONFLICT DO NOTHING）送：id 已經在
         雲端就什麼都不做。
         不加這個參數的話，重送一筆既有的 id 會走 UPDATE，而 intern_feed 的
         self 政策只開放 insert（16_intern_undo.sql 沒跑的話），整次同步就
         會倒在 "new row violates row-level security policy (USING expression)
         for table intern_feed" —— 連同他自己的日誌一起推不上去。 */
      const hadF = new Set((A.feed || []).map(x => x.id));
      /* 動態那一列只有本人（或幹部代發）寫得動 —— 規則是
         with check (who = auth.uid() or is_staff())。 */
      const newF = (B.feed || []).filter(x => !hadF.has(x.id) && U(x.who) && (amStaff || x.who === ME.id)).map(x => ({ id: x.id, who: U(x.who), kind: x.kind, body: x.body, created_at: ts(x.at) }));
      if (newF.length) { const r = await c.from('intern_feed').upsert(newF, { ignoreDuplicates: true }); if (r.error) throw new Error('實習動態：' + r.error.message); }
      const hadC = new Set((A.cheers || []).map(x => x.id));
      const newC = (B.cheers || []).filter(x => !hadC.has(x.id) && x.from === ME.id && U(x.to)).map(x => ({ id: x.id, to_id: U(x.to), from_id: U(x.from), sticker: x.sticker, body: x.body || null, created_at: ts(x.at) }));
      if (newC.length) { const r = await c.from('intern_cheers').upsert(newC, { ignoreDuplicates: true }); if (r.error) throw new Error('實習鼓勵：' + r.error.message); }

      const nowF = new Set((B.feed || []).map(x => x.id));
      const delF = (A.feed || []).filter(x => !nowF.has(x.id)).map(x => x.id);
      /* 動態會因為任務取消而自動撤掉，不是只有院長手動刪 —— 本人與幹部都要推得動 */
      if (delF.length) await soft(() => c.from('intern_feed').delete().in('id', delF), '刪實習動態');
      const nowC = new Set((B.cheers || []).map(x => x.id));
      const delC = (A.cheers || []).filter(x => !nowC.has(x.id) && (amAdmin || x.from === ME.id)).map(x => x.id);
      if (delC.length) await soft(() => c.from('intern_cheers').delete().in('id', delC), '收回鼓勵');

      /* 讚：資料庫規則是一人一列，所以只動自己那幾列 */
      if (myUid) {
        const mineOf = o => new Set(Object.keys(o.likes || {}).filter(f => (o.likes[f] || []).includes(ME.id)));
        const a = mineOf(A), b = mineOf(B);
        const add = [...b].filter(x => !a.has(x)).map(f => ({ feed_id: f, user_id: myUid }));
        const del = [...a].filter(x => !b.has(x));
        if (add.length) { const r = await c.from('intern_feed_likes').upsert(add, { ignoreDuplicates: true }); if (r.error) throw new Error('實習動態按讚：' + r.error.message); }
        if (del.length) { const r = await c.from('intern_feed_likes').delete().eq('user_id', myUid).in('feed_id', del); if (r.error) throw new Error('取消按讚：' + r.error.message); }
      }
    }

    /* 設定：只有院長與秘書改得動（資料庫規則也是 is_admin）。
       一個 key 一列，只送真的變了的那一列。 */
    if (amAdmin) {
      const at = new Date().toISOString();
      const sets = [['shift', '排班設定'], ['exam', '考核設定']];
      for (const [k, label] of sets) {
        if (JSON.stringify((prev.settings || {})[k]) === JSON.stringify((now.settings || {})[k])) continue;
        const r = await c.from('settings').upsert({ key: k, value: now.settings[k], updated_at: at });
        if (r.error) throw new Error(label + '：' + r.error.message);
      }
    }

    /* 出席。
       ⚠️ 2026-12-28。本來是「整表先刪光再整批寫回去」。只要本機這一刻少看到
          什麼（編號對照表還沒建好、拉雲端拉到一半失敗、課程被篩掉），刪已經
          執行了，寫回去的卻是殘缺的那一份 —— 全院的出席紀錄一次歸零。
          改成逐格比對：有改的才寫，真的被改成空白的才刪那一格。 */
    if (amAdmin && JSON.stringify(prev.attend) !== JSON.stringify(now.attend)) {
      const flat = o => {
        const m = new Map();
        Object.entries(o || {}).forEach(([cid, mm]) =>
          Object.entries(mm || {}).forEach(([n, stt]) => { if (stt) m.set(cid + '\u0000' + n, stt); }));
        return m;
      };
      const A = flat(prev.attend), B = flat(now.attend);
      const rows = [];
      B.forEach((stt, k) => {
        if (A.get(k) === stt) return;
        const i = k.indexOf('\u0000'), u = N2U.get(k.slice(i + 1));
        if (u) rows.push({ course_id: k.slice(0, i), user_id: u, status: stt });
      });
      /* 只刪真的被改掉的那一格，而且那位的編號要對得出帳號 —— 對不出來
         就代表這次本機沒看到他，不是有人把他的出席清掉。 */
      const del = [];
      A.forEach((_, k) => {
        if (B.has(k)) return;
        const i = k.indexOf('\u0000'), u = N2U.get(k.slice(i + 1));
        if (u) del.push({ course_id: k.slice(0, i), user_id: u });
      });
      for (const d of del) {
        const r = await c.from('attendance').delete().eq('course_id', d.course_id).eq('user_id', d.user_id);
        if (r.error) throw new Error('出席：' + r.error.message);
      }
      if (rows.length) { const r = await c.from('attendance').upsert(rows); if (r.error) throw new Error('出席：' + r.error.message); }
    }
    /* 已複習：資料庫規則是「每個人只能寫自己那幾列」，院長也不例外，
       所以這裡一律只送自己的差異，不做整表重寫。 */
    if (myUid && JSON.stringify(prev.reviewed) !== JSON.stringify(now.reviewed)) {
      const mineOf = m => new Set(Object.entries(m || {}).filter(([, a]) => (a || []).includes(ME.id)).map(([cid]) => cid));
      const a = mineOf(prev.reviewed), b = mineOf(now.reviewed);
      const add = [...b].filter(x => !a.has(x)).map(cid => ({ course_id: cid, user_id: myUid }));
      const del = [...a].filter(x => !b.has(x));
      if (add.length) { const r = await c.from('course_reviewed').upsert(add); if (r.error) throw new Error('已複習：' + r.error.message); }
      if (del.length) { const r = await c.from('course_reviewed').delete().eq('user_id', myUid).in('course_id', del); if (r.error) throw new Error('取消已複習：' + r.error.message); }
    }

    this._snap = now;
    this.saveSnap();
    this.mark('ok');
  } catch (e) {
    // 失敗就不要更新快照，下次 save 會再試一次同一批差異
    this.mark('error', e.message || String(e));
  } finally {
    this._busy = false;
  }
};

/* 其他人改了東西，這邊要看得到。回到分頁時拉一次就夠，不用一直輪詢。 */
SYNC.watch = function () {
  if (this._watched) return; this._watched = true;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && this.on) this.refresh(); });
  window.addEventListener('focus', () => { if (this.on) this.refresh(); });
  setInterval(() => { if (this.on && !document.hidden) this.refresh(); }, 60000);
};
SYNC.refresh = async function () {
  // 上傳或其他長時間的操作進行中就先不要重拉 —— 拉下來會把手上的資料換掉
  if (this.pause || this._busy || this.state === 'pulling') return;
  // 本機還有沒送出去的改動就先送，免得被雲端蓋掉
  if (JSON.stringify(this._snap) !== JSON.stringify(this.snapshot())) { await this.push(); return; }
  const me = ME && ME.id;
  await this.pull();
  if (me) { const u = IX.u.get(me); if (u) ME = u; }
  render();
};
