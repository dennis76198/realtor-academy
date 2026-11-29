-- 房仲實戰學院 — 開出第一個院長帳號
--
-- 為什麼要獨立一份：admin-users 這支 Edge Function 規定呼叫者必須已經是
-- 院長或秘書，而自助註冊又關掉了 —— 第一個帳號沒有人能幫忙開。所以第一個
-- 院長用手動方式生出來，之後所有帳號都由他在系統裡開，不會再用到這份。
--
-- ── 先做這一步（在 Dashboard，不是在這裡）─────────────────────
-- Authentication → Users → 右上角 Add user → Create new user
--
--     Email              a001@cchouse.local
--     Password           自己想一個，先記起來（登入後可以改）
--     Auto Confirm User  ✅ 一定要打勾
--                        （內部 email 收不到驗證信，沒打勾會登不進去）
--
-- ── 再回來執行這份 ─────────────────────────────────────────
-- 想換編號或姓名，就改下面 insert 裡的 'A001' 和 '院長'，
-- 以及 where 條件裡的 email（要跟上面建立時填的一致）。

insert into profiles (id, student_no, name, role, status)
select u.id, 'A001', '院長', 'dean', 'active'
from auth.users u
where u.email = 'a001@cchouse.local'
on conflict (id) do update
  set student_no = excluded.student_no,
      name       = excluded.name,
      role       = excluded.role,
      status     = 'active';

-- 驗收：應該出現一列 A001 / 院長 / dean / active
-- 如果是 0 rows，代表上面那步的 email 跟這裡的不一致，或使用者還沒建立。
select p.student_no, p.name, p.role, p.status, u.email
from profiles p
join auth.users u on u.id = p.id
where p.student_no = 'A001';
