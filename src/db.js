/* ========== Supabase 連線與登入 ==========
 *
 * 學員記住的是編號（A001、5-002），Supabase Auth 用的是 email。
 * 兩者的換算只在這個檔案裡發生，介面上永遠只出現編號。
 *
 *     A001   →  a001@cchouse.local
 *     5-002  →  5-002@cchouse.local
 *
 * URL 與 publishable key 放在前端是正常的 —— 安全性靠資料庫的 RLS 與
 * GRANT（未登入者對 16 張表都是 42501），不靠把 key 藏起來。
 * 真正不能外流的是 service_role key，那把只存在 Supabase 的伺服器端。
 */

const SB = {
  url: 'https://tsqdvvyvjkfvrqlmtryg.supabase.co',
  key: 'sb_publishable_Ewe-eaWNaAnM1Z1XlHtnsQ_SkeJPpQU',
  domain: 'cchouse.local',
  _c: null,

  /* supabase-js 是 defer 載入的，而這支 script 在解析時就執行，
     所以不能在載入當下建 client，要等第一次真的要用才建。 */
  client() {
    if (this._c) return this._c;
    if (!window.supabase || !window.supabase.createClient) return null;
    this._c = window.supabase.createClient(this.url, this.key, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cch-auth' }
    });
    return this._c;
  },

  ready() { return !!this.client(); },
  /* 元件是 defer 載入的，開場那一刻本來就還沒好。要等開機流程真的等過
     一輪、確認載不進來，才算「連不上」—— 否則登入頁一打開就先嚇人一跳。 */
  failed: false,

  /* 編號 → 內部 email。編號一律轉小寫，避免 A001 / a001 被當成兩個帳號。 */
  emailOf(no) { return String(no || '').trim().toLowerCase() + '@' + this.domain; }
};

/* 線上模式 or 示範模式。
   demo 模式沿用原本的 localStorage 假資料，讓公開的原型網址還能照常試玩；
   線上模式的身分來自 Supabase，資料也會逐步搬過去。 */
let MODE = 'demo';           // 'demo' | 'live'
let SESSION = null;          // Supabase session
let PROFILE = null;          // profiles 那一列

const AUTH = {
  /* 用編號＋密碼登入。回傳 { ok } 或 { ok:false, msg } */
  async signIn(no, pw) {
    const c = SB.client();
    if (!c) return { ok: false, msg: '雲端連線尚未就緒，請重新整理頁面再試' };

    const { data, error } = await c.auth.signInWithPassword({
      email: SB.emailOf(no), password: pw
    });
    if (error) {
      // Supabase 一律回 "Invalid login credentials"，不區分帳號不存在或密碼錯 —— 這是刻意的，
      // 避免外人用錯誤訊息試出哪些編號存在。對學員就說同一句話。
      return { ok: false, msg: '編號或密碼不正確' };
    }

    const { data: p, error: pe } = await c
      .from('profiles').select('*').eq('id', data.user.id).single();
    if (pe || !p) {
      await c.auth.signOut();
      return { ok: false, msg: '這個帳號還沒建立資料，請聯絡秘書' };
    }
    if (p.status !== 'active') {
      await c.auth.signOut();
      return { ok: false, msg: '這個帳號已停用，請聯絡秘書' };
    }

    SESSION = data.session; PROFILE = p; MODE = 'live';
    return { ok: true, profile: p };
  },

  async signOut() {
    const c = SB.client();
    if (c) { try { await c.auth.signOut(); } catch (e) { /* 離線也要能登出 */ } }
    SESSION = null; PROFILE = null; MODE = 'demo';
  },

  /* 重新整理後把登入狀態接回來。回傳 profiles 那一列，沒登入就 null。 */
  async restore() {
    const c = SB.client();
    if (!c) return null;
    const { data } = await c.auth.getSession();
    if (!data || !data.session) return null;

    const { data: p } = await c
      .from('profiles').select('*').eq('id', data.session.user.id).single();
    if (!p || p.status !== 'active') { await c.auth.signOut(); return null; }

    SESSION = data.session; PROFILE = p; MODE = 'live';
    return p;
  },

  /* 自己改密碼。舊密碼用「重新登入一次」來驗證 —— Supabase 的
     updateUser 不會檢查舊密碼，不先驗的話別人借用沒鎖的電腦就能改掉。 */
  async changePassword(oldPw, newPw) {
    const c = SB.client();
    if (!c || !PROFILE) return { ok: false, msg: '尚未登入' };

    const { error: ve } = await c.auth.signInWithPassword({
      email: SB.emailOf(PROFILE.student_no), password: oldPw
    });
    if (ve) return { ok: false, msg: '目前密碼不正確' };

    const { error } = await c.auth.updateUser({ password: newPw });
    if (error) return { ok: false, msg: error.message || '更新失敗' };
    return { ok: true };
  }
};

/* 批次建立雲端帳號。service_role 在 Edge Function 裡，不會進瀏覽器；
   那支函式也會先確認呼叫者確實是院長或秘書。
   回傳 { ok, created:[{student_no,name,email,password}], failed:[...] } */
/* 重設某個人的密碼。一定要走 Edge Function —— 改別人的密碼需要
   service_role，那把鑰匙只在伺服器端。pw 留空就由伺服器配發隨機密碼。 */
AUTH.resetPw = async function (studentNo, pw) {
  const c = SB.client();
  if (!c) return { ok: false, msg: '雲端連線尚未就緒' };
  const { data } = await c.auth.getSession();
  if (!data?.session) return { ok: false, msg: '尚未登入' };
  try {
    const res = await fetch(SB.url + '/functions/v1/admin-users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token },
      body: JSON.stringify({ action: 'reset', student_no: studentNo, password: pw || undefined })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, msg: j.error || ('HTTP ' + res.status) };
    return { ok: true, password: j.password, name: j.name };
  } catch (e) {
    return { ok: false, msg: e.message || String(e) };
  }
};

AUTH.createUsers = async function (list) {
  const c = SB.client();
  if (!c) return { ok: false, msg: '雲端連線尚未就緒' };
  const { data } = await c.auth.getSession();
  if (!data?.session) return { ok: false, msg: '尚未登入' };
  try {
    const res = await fetch(SB.url + '/functions/v1/admin-users', {
      method: 'POST',
      // ⚠️ 不要帶 apikey。Edge Function 的 Access-Control-Allow-Headers 只列了
      //    authorization 與 content-type，多送 apikey 會讓 CORS 預檢失敗，
      //    瀏覽器只會回一句 "Failed to fetch"，完全看不出原因。函式本身也用不到它。
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token },
      body: JSON.stringify({ action: 'create', users: list })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, msg: j.error || ('HTTP ' + res.status) };
    return { ok: true, created: j.created || [], failed: j.failed || [] };
  } catch (e) {
    return { ok: false, msg: e.message || String(e) };
  }
};

/* profiles 那一列 → 原本畫面在用的 user 物件形狀。
   這層對應讓既有的 UI 程式碼先不用改，資料再一個模組一個模組搬。 */
function profileToUser(p) {
  return {
    id: p.student_no,
    name: p.name,
    role: p.role,
    cohort: p.cohort_id,
    groupId: p.group_id,
    isLeader: !!p.is_leader,
    _uuid: p.id              // 寫回 Supabase 時要用的真正主鍵
  };
}
