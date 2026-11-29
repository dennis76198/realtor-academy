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
  const t = { pulling: ['讀取雲端…', ''], pushing: ['同步中…', ''], ok: ['已同步', 'ok'], error: ['⚠ 同步失敗', 'hot'], idle: ['—', ''] }[S.state] || ['—', ''];
  return `<span id="syncTag" class="synctag ${t[1]}" ${S.msg ? `title="${esc(S.msg)}"` : ''}>${t[0]}</span>`;
}

/* ---------- uuid ↔ 編號 ---------- */
const U2N = new Map();   // uuid → student_no
const N2U = new Map();   // student_no → uuid
function mapUser(uuid, no) { if (uuid && no) { U2N.set(uuid, no); N2U.set(no, uuid); } }

/* ---------- 取回全部（登入後一次） ---------- */
SYNC.pull = async function () {
  const c = SB.client(); if (!c) return false;
  this.mark('pulling');
  try {
    const [co, gr, pf, ls, su] = await Promise.all([
      c.from('cohorts').select('*'),
      c.from('groups').select('*'),
      c.from('profiles').select('*'),
      c.from('lic_sessions').select('*'),
      c.from('lic_signups').select('*'),
    ]);
    for (const r of [co, gr, pf, ls, su]) if (r.error) throw new Error(r.error.message);

    U2N.clear(); N2U.clear();
    pf.data.forEach(p => mapUser(p.id, p.student_no));

    DB.cohorts = co.data.map(x => ({ id: x.id, name: x.name, start: x.start_date, end: x.end_date }))
      .sort((a, b) => a.start.localeCompare(b.start));

    // 小組：資料庫是一張表，本機是「組長身上掛 groupName、組員掛 leaderId」
    const gById = new Map(gr.data.map(g => [g.id, g]));
    DB.users = pf.data.filter(p => p.status === 'active').map(p => {
      const g = p.group_id ? gById.get(p.group_id) : null;
      const leaderNo = g && g.leader_id ? U2N.get(g.leader_id) : null;
      return {
        id: p.student_no, name: p.name, role: p.role, cohort: p.cohort_id || undefined,
        isLeader: !!p.is_leader, hr: p.hr || {}, _uuid: p.id,
        ...(p.is_leader && g ? { groupName: g.name } : {}),
        ...(leaderNo ? { leaderId: leaderNo } : {}),
      };
    });

    // 還沒指定組長的小組 → groupPlan
    DB.groupPlan = {};
    gr.data.filter(g => !g.leader_id).forEach(g => (DB.groupPlan[g.cohort_id] ||= []).push(g.name));

    // 報名記錄依場次分組，順便把 uuid 換回編號
    const byS = new Map();
    su.data.forEach(s => {
      const n = U2N.get(s.user_id); if (!n) return;
      const a = byS.get(s.session_id) || []; a.push(n); byS.set(s.session_id, a);
    });

    DB.lic = ls.data.map(x => ({
      id: x.id, title: x.title, date: x.date, dateEnd: x.date_end || '',
      start: x.start_time.slice(0, 5), end: x.end_time.slice(0, 5),
      place: x.place || '', note: x.note || '', cap: x.cap || 0, signups: byS.get(x.id) || []
    }));

    reindex();
    this._snap = this.snapshot();
    this.on = true;
    this.mark('ok');
    return true;
  } catch (e) {
    this.on = false;
    this.mark('error', e.message || String(e));
    return false;
  }
};

/* ---------- 快照：只記有上雲的那幾塊 ---------- */
SYNC.snapshot = function () {
  return JSON.parse(JSON.stringify({
    cohorts: DB.cohorts, users: DB.users, groupPlan: DB.groupPlan, lic: DB.lic
  }));
};

/* ---------- 推送差異 ---------- */
SYNC.schedule = function () {
  if (!this.on || MODE !== 'live') return;
  clearTimeout(this._t);
  this._t = setTimeout(() => this.push(), 600);
};

SYNC.push = async function () {
  if (!this.on || MODE !== 'live' || this._busy) return;
  const c = SB.client(); if (!c) return;
  const prev = this._snap, now = this.snapshot();
  if (JSON.stringify(prev) === JSON.stringify(now)) return;

  this._busy = true; this.mark('pushing');
  try {
    /* 梯次 */
    const coRows = now.cohorts.map(x => ({ id: x.id, name: x.name, start_date: x.start, end_date: x.end || null }));
    if (coRows.length) { const r = await c.from('cohorts').upsert(coRows); if (r.error) throw new Error('梯次：' + r.error.message); }
    const coGone = prev.cohorts.filter(a => !now.cohorts.some(b => b.id === a.id)).map(a => a.id);
    if (coGone.length) { const r = await c.from('cohorts').delete().in('id', coGone); if (r.error) throw new Error('刪梯次：' + r.error.message); }

    /* 小組：由組長與 groupPlan 推導出應該存在哪些組 */
    const want = [];
    now.users.filter(u => u.isLeader && u.groupName && u.cohort)
      .forEach(u => want.push({ cohort_id: u.cohort, name: u.groupName, leader: N2U.get(u.id) || null }));
    Object.entries(now.groupPlan || {}).forEach(([co, names]) =>
      (names || []).forEach(n => { if (!want.some(w => w.cohort_id === co && w.name === n)) want.push({ cohort_id: co, name: n, leader: null }); }));

    const cur = await c.from('groups').select('id, cohort_id, name, leader_id');
    if (cur.error) throw new Error('讀小組：' + cur.error.message);
    const key = g => g.cohort_id + '\u0000' + g.name;
    const curMap = new Map(cur.data.map(g => [key(g), g]));
    const wantMap = new Map(want.map(w => [key(w), w]));

    const ins = want.filter(w => !curMap.has(key(w))).map(w => ({ cohort_id: w.cohort_id, name: w.name, leader_id: w.leader }));
    if (ins.length) { const r = await c.from('groups').insert(ins); if (r.error) throw new Error('新增小組：' + r.error.message); }
    for (const [k, g] of curMap) {
      const w = wantMap.get(k);
      if (!w) { const r = await c.from('groups').delete().eq('id', g.id); if (r.error) throw new Error('刪小組：' + r.error.message); }
      else if ((g.leader_id || null) !== (w.leader || null)) { const r = await c.from('groups').update({ leader_id: w.leader }).eq('id', g.id); if (r.error) throw new Error('改組長：' + r.error.message); }
    }

    /* 重讀一次小組，拿到新增那幾組的 id，才能寫 profiles.group_id */
    const after = await c.from('groups').select('id, cohort_id, name, leader_id');
    if (after.error) throw new Error('重讀小組：' + after.error.message);
    const gid = new Map(after.data.map(g => [key(g), g.id]));
    const leaderGroupName = new Map(now.users.filter(u => u.isLeader && u.groupName).map(u => [u.id, u.groupName]));

    /* 人員：只送有變的列。沒有 _uuid 的是本機新增但還沒建 auth 帳號的人，
       那種要走 admin-users Edge Function，這裡略過不送。 */
    const prevById = new Map(prev.users.map(u => [u.id, JSON.stringify(u)]));
    const upd = [];
    for (const u of now.users) {
      if (!u._uuid) continue;
      if (prevById.get(u.id) === JSON.stringify(u)) continue;
      const gname = u.isLeader ? u.groupName : (u.leaderId ? leaderGroupName.get(u.leaderId) : null);
      upd.push({
        id: u._uuid, student_no: u.id, name: u.name, role: u.role,
        cohort_id: u.cohort || null,
        group_id: (u.cohort && gname) ? (gid.get(u.cohort + '\u0000' + gname) || null) : null,
        is_leader: !!u.isLeader, hr: u.hr || {}, status: 'active',
      });
    }
    if (upd.length) { const r = await c.from('profiles').upsert(upd); if (r.error) throw new Error('人員：' + r.error.message); }

    /* 營業員課程 */
    const licRows = now.lic.map(x => ({
      id: x.id, title: x.title, date: x.date, date_end: x.dateEnd || null,
      start_time: x.start, end_time: x.end,
      place: x.place || null, note: x.note || null, cap: x.cap || 0
    }));
    if (licRows.length) { const r = await c.from('lic_sessions').upsert(licRows); if (r.error) throw new Error('課程場次：' + r.error.message); }
    const licGone = prev.lic.filter(a => !now.lic.some(b => b.id === a.id)).map(a => a.id);
    if (licGone.length) { const r = await c.from('lic_sessions').delete().in('id', licGone); if (r.error) throw new Error('刪場次：' + r.error.message); }

    /* 報名：逐場比對加入與退出 */
    for (const s of now.lic) {
      const before = (prev.lic.find(x => x.id === s.id)?.signups) || [];
      const nowS = s.signups || [];
      const added = nowS.filter(n => !before.includes(n)).map(n => N2U.get(n)).filter(Boolean);
      const removed = before.filter(n => !nowS.includes(n)).map(n => N2U.get(n)).filter(Boolean);
      if (added.length) { const r = await c.from('lic_signups').upsert(added.map(u => ({ session_id: s.id, user_id: u }))); if (r.error) throw new Error('報名：' + r.error.message); }
      if (removed.length) { const r = await c.from('lic_signups').delete().eq('session_id', s.id).in('user_id', removed); if (r.error) throw new Error('取消報名：' + r.error.message); }
    }

    this._snap = now;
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
  if (this._busy || this.state === 'pulling') return;
  // 本機還有沒送出去的改動就先送，免得被雲端蓋掉
  if (JSON.stringify(this._snap) !== JSON.stringify(this.snapshot())) { await this.push(); return; }
  const me = ME && ME.id;
  await this.pull();
  if (me) { const u = IX.u.get(me); if (u) ME = u; }
  render();
};
