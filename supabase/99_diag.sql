-- 診斷：確認院長帳號在 profiles 裡還在不在
--
-- Edge Function 回「只有院長或秘書能管理帳號」，而它的判斷是拿登入者的
-- id 去 profiles 查 role 與 status。查不到就會回這句。這份用來確認到底
-- 是「查不到」還是「查到了但角色不對」。

-- ① auth 有哪些使用者、對得上 profiles 嗎
select
  u.email,
  u.id                                   as auth_id,
  case when p.id is null then '❌ profiles 沒有這一列' else '✅ 有' end as profile,
  p.student_no, p.role, p.status
from auth.users u
left join profiles p on p.id = u.id
order by u.created_at;

-- ② profiles 裡有沒有孤兒（auth 已經沒有對應使用者）
select count(*) as "profiles 孤兒數（應為 0）"
from profiles p
left join auth.users u on u.id = p.id
where u.id is null;

-- ③ 目前有幾個可以管理帳號的人（dean / secretary 且 active）
select count(*) as "可管理帳號的人數（至少要 1）"
from profiles
where status = 'active' and role in ('dean', 'secretary');
