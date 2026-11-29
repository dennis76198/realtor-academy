-- 房仲實戰學院 — 補上 service_role 的資料表權限
--
-- 在 01〜07 之後執行。可重複執行。
--
-- 為什麼需要：03_grants.sql 當初只處理了兩個角色 —— 給 authenticated、
-- 收回 anon —— 完全沒有管 service_role。而這個專案的預設權限本來就是空的
-- （anon 一開始就是 0 張表），所以 service_role 同樣一張表都碰不到。
--
-- 後果：Edge Function 用 secret key（= service_role）查 profiles 時得到
-- 42501 permission denied。service_role 能繞過 RLS，但繞不過資料表層級的
-- GRANT —— 這兩層是分開的，我當初只補了其中一層。

grant usage on schema public to service_role;
grant all on all tables     in schema public to service_role;
grant all on all sequences  in schema public to service_role;
grant all on all functions  in schema public to service_role;

-- 之後新建的表也自動套用，不用再補一次
alter default privileges in schema public grant all on tables     to service_role;
alter default privileges in schema public grant all on sequences  to service_role;
alter default privileges in schema public grant all on functions  to service_role;

-- 順便確認另外兩個角色沒被動到
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ── 驗收：service_role 要有 18 張、authenticated 18 張、anon 0 張 ──
select grantee as 角色, count(distinct table_name) as 可存取的表數
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'service_role')
group by grantee
order by grantee;
