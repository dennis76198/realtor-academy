-- 房仲實戰學院 學員系統 — 資料表層級權限（GRANT）
-- 在 01_schema.sql、02_rls.sql 之後執行。可重複執行。
--
-- 為什麼需要這份：
--   Postgres 有兩層關卡 —— 先看 GRANT（這個角色能不能碰這張表），
--   再看 RLS（能碰的話，看得到哪幾列）。02_rls.sql 只處理了第二層。
--
--   實測這個專案的 anon 角色連第一層都沒有（讀任何表都回 42501），
--   很可能 authenticated 也一樣。那樣的話學員登入後照樣讀不到資料。
--   所以這裡把兩個角色的權限寫死，不依賴預設值：
--
--     anon          → 什麼都不給（未登入者一列都讀不到）
--     authenticated → 給表的存取權，實際看得到哪幾列由 RLS 決定
--
-- ⚠️ 這份不會放寬 RLS。GRANT 只是「允許敲門」，門後有誰能進去還是 RLS 說了算。

-- ── 未登入：一律擋掉 ──────────────────────────────
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

-- ── 已登入：給存取權，細部由 RLS 把關 ─────────────
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables    in schema public to authenticated;
grant usage, select                  on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- ── service_role：Edge Function 用 secret key 連線時就是這個角色 ──
-- 它能繞過 RLS，但繞不過資料表層級的 GRANT —— 漏掉這段，函式查任何表
-- 都會得到 42501 permission denied。
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;

-- 之後再建的新表也自動套用同一套，不必每次手動補
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
alter default privileges in schema public
  grant execute on functions to authenticated;

-- ── 驗收：跑完應該看到 anon 0 張、authenticated 16 張 ──
select
  grantee,
  count(distinct table_name) as 可存取的表數
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
group by grantee
order by grantee;
