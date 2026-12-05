// 房仲實戰學院 — 帳號管理 Edge Function
//
// 為什麼要有這支：建帳號必須用 service_role（可繞過所有 RLS），那把鑰匙
// 絕對不能進瀏覽器。所以把它留在 Supabase 的伺服器端，前端只能透過這支
// 函式、而且只有院長／秘書呼叫得動。
//
// 部署：Supabase Dashboard → Edge Functions → 新增一支叫 admin-users，
//       把這份整個貼上。SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY 是
//       平台自動注入的環境變數，不用自己設。
//
// 呼叫方式（前端帶著自己的 access token）：
//   POST /functions/v1/admin-users
//   { "action": "create", "users": [{ student_no, name, role, cohort_id, group_id, is_leader }] }
//   { "action": "reset",   "student_no": "5-002" }
//   { "action": "archive", "student_no": "5-002" }

import { createClient } from 'jsr:@supabase/supabase-js@2';

const URL = Deno.env.get('SUPABASE_URL')!;

// 這個專案用的是新版金鑰系統，平台自動注入的舊式 SUPABASE_SERVICE_ROLE_KEY
// 已經失效 —— 它有值，但拿去查資料會得到 42501 permission denied，因為實際
// 權限等同未登入。所以優先讀我們自己設的 ACADEMY_SECRET_KEY
// （Settings → API Keys 建一把 sb_secret_... 貼進 Edge Functions → Secrets）。
const KEY_VARS = ['ACADEMY_SECRET_KEY', 'SB_SECRET_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
let SERVICE = '', SERVICE_FROM = '';
for (const n of KEY_VARS) {
  const v = Deno.env.get(n);
  if (v) { SERVICE = v; SERVICE_FROM = n; break; }
}
const DOMAIN = 'cchouse.local';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  // 要含 apikey 與 x-client-info：supabase-js 預設會送這兩個，沒列進來
  // 瀏覽器的 CORS 預檢就會失敗，而且只會得到沒有資訊的 "Failed to fetch"。
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

const emailOf = (no: string) => `${String(no).trim().toLowerCase()}@${DOMAIN}`;

// 初始密碼：去掉 0/O/1/l/I 這些看起來一樣的字元，避免抄錯
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function newPassword(len = 10) {
  const b = new Uint32Array(len);
  crypto.getRandomValues(b);
  return Array.from(b, (n) => ALPHABET[n % ALPHABET.length]).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  if (!SERVICE) {
    return json({ error: '伺服器沒有可用的金鑰。請到 Settings → API Keys 建一把 secret key，再到 Edge Functions → Secrets 新增 ACADEMY_SECRET_KEY。' }, 500);
  }
  const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });

  // ── 先確認呼叫者是誰。沒有這段，任何人都能拿這支函式開帳號。 ──
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: '未登入' }, 401);

  const { data: caller, error: ce } = await admin.auth.getUser(token);
  if (ce || !caller?.user) return json({ error: '登入狀態無效：' + (ce?.message || '查不到使用者') }, 401);

  // 這裡失敗過一次而且訊息完全看不出原因，所以把每一種情況分開講。
  const { data: me, error: pe } = await admin
    .from('profiles').select('student_no, role, status').eq('id', caller.user.id).maybeSingle();

  if (pe) {
    return json({ error: `讀取權限資料失敗（${pe.code || '?'}）：${pe.message}。目前使用的金鑰來自 ${SERVICE_FROM}，它沒有 service role 權限 —— 請到 Settings → API Keys 建一把 secret key，再到 Edge Functions → Secrets 新增名為 ACADEMY_SECRET_KEY 的變數。` }, 500);
  }
  if (!me) {
    return json({ error: `profiles 裡找不到你的資料（登入 id ${caller.user.id}）。請確認這個 auth 帳號有對應的 profiles 列。` }, 403);
  }
  if (me.status !== 'active') {
    return json({ error: `你的帳號狀態是 ${me.status}，不是 active` }, 403);
  }
  if (!['dean', 'secretary'].includes(me.role)) {
    return json({ error: `只有院長或秘書能管理帳號（你目前是 ${me.role}，編號 ${me.student_no}）` }, 403);
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: '格式錯誤' }, 400); }

  // ── 建立帳號（可批次，給 Excel 匯入用）──────────────────────
  if (body.action === 'create') {
    const list = Array.isArray(body.users) ? body.users : [];
    if (!list.length) return json({ error: '沒有要建立的對象' }, 400);
    if (list.length > 300) return json({ error: '一次最多 300 筆' }, 400);

    const created: any[] = [];
    const failed: any[] = [];

    for (const u of list) {
      const no = String(u.student_no || '').trim();
      if (!no || !u.name) { failed.push({ student_no: no, reason: '編號或姓名空白' }); continue; }

      const email = emailOf(no);
      const password = newPassword();

      const { data: made, error: ae } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,   // 內部 email 收不到信，直接標記已驗證
        user_metadata: { student_no: no, name: u.name },
      });
      if (ae || !made?.user) { failed.push({ student_no: no, reason: ae?.message || '建立失敗' }); continue; }

      const { error: pe } = await admin.from('profiles').insert({
        id: made.user.id,
        student_no: no,
        name: u.name,
        role: u.role || 'student',
        cohort_id: u.cohort_id ?? null,
        group_id: u.group_id ?? null,
        is_leader: !!u.is_leader,
      });
      if (pe) {
        // profiles 寫不進去就把 auth 使用者收回，不要留下半套帳號
        await admin.auth.admin.deleteUser(made.user.id);
        failed.push({ student_no: no, reason: pe.message });
        continue;
      }

      created.push({ student_no: no, name: u.name, email, password });
    }

    // created 裡帶著明碼初始密碼 —— 這是唯一一次看得到的機會，
    // 前端要讓秘書當場下載對照表，不要只顯示在畫面上。
    return json({ created, failed });
  }

  // ── 重設密碼 ────────────────────────────────────────────
  if (body.action === 'reset') {
    const no = String(body.student_no || '').trim();
    if (!no) return json({ error: '缺少編號' }, 400);

    const { data: p } = await admin
      .from('profiles').select('id, name').eq('student_no', no).single();
    if (!p) return json({ error: '找不到這個編號' }, 404);

    // 可以指定密碼（秘書想統一設定時用），沒指定就配發隨機的
    const want = typeof body.password === 'string' ? body.password.trim() : '';
    if (want && want.length < 4) return json({ error: '密碼至少 4 個字' }, 400);
    const password = want || newPassword();
    const { error } = await admin.auth.admin.updateUserById(p.id, { password });
    if (error) return json({ error: error.message }, 400);

    return json({ student_no: no, name: p.name, email: emailOf(no), password });
  }

  // ── 停用（離職／結訓）：資料全部保留，只是不再出現在名單 ──────
  if (body.action === 'archive') {
    const no = String(body.student_no || '').trim();
    if (!no) return json({ error: '缺少編號' }, 400);

    const { error } = await admin.from('profiles')
      .update({ status: 'archived', archived_at: new Date().toISOString() })
      .eq('student_no', no);
    if (error) return json({ error: error.message }, 400);

    return json({ ok: true, student_no: no });
  }

  return json({ error: '不支援的動作' }, 400);
});
