-- 房仲實戰學院 — 階段三（第一批）：人事檢核與營業員課程上雲
--
-- 在 01〜04 之後執行。可重複執行。
--
-- 這一批把「人員 / 梯次 / 分組 / 人事檢核 / 營業員課程報名」搬成全院共用。
-- 案件、報表、排班、課程教材是下一批。

-- ── 人事檢核：勾選結果掛在人身上 ──────────────────────────
-- 用 jsonb 而不是七個欄位，是因為檢核項目之後會增減（例如加「勞保加保」），
-- 用欄位的話每次都要改資料表結構。key 對應前端的 HR_ITEMS。
alter table profiles add column if not exists hr jsonb not null default '{}'::jsonb;

-- ── 營業員課程場次 ───────────────────────────────────────
create table if not exists lic_sessions (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  date       date not null,
  start_time time not null,
  end_time   time not null,
  place      text,
  note       text,
  cap        int  not null default 0,          -- 0 = 不限名額
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
-- 課程常常是連著幾天（例如 11/29–11/30），所以日期也要能寫區間。
-- date 是起日，date_end 空白就表示只有一天。
alter table lic_sessions add column if not exists date_end date;
create index if not exists lic_sessions_date_idx on lic_sessions(date);

-- 報名。一人一場只能報一次，靠主鍵擋掉重複送出。
create table if not exists lic_signups (
  session_id uuid not null references lic_sessions(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

alter table lic_sessions enable row level security;
alter table lic_signups  enable row level security;

-- 場次：全院看得到，只有院長／秘書能開課改課
create policy lic_sessions_read  on lic_sessions for select to authenticated using (true);
create policy lic_sessions_write on lic_sessions for all    to authenticated
  using (is_admin()) with check (is_admin());

-- 報名：全院看得到誰報了（秘書要點名、學員要知道還剩幾位）；
--       學員只能報自己那一筆，院長／秘書可以代為增刪。
create policy lic_signups_read  on lic_signups for select to authenticated using (true);
create policy lic_signups_own   on lic_signups for all    to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy lic_signups_admin on lic_signups for all    to authenticated
  using (is_admin()) with check (is_admin());

-- 新表要補 GRANT（03_grants.sql 的 alter default privileges 只管它之後建的，
-- 這兩張正好是之後建的，所以其實會自動套；這裡再寫一次確保萬無一失）
grant select, insert, update, delete on lic_sessions, lic_signups to authenticated;
revoke all on lic_sessions, lic_signups from anon;

-- ── 驗收 ────────────────────────────────────────────────
select 'profiles.hr 欄位' as 項目,
       (select count(*) from information_schema.columns
         where table_name = 'profiles' and column_name = 'hr')::text as 結果
union all
select '新表數量（應為 2）',
       (select count(*) from information_schema.tables
         where table_schema = 'public' and table_name in ('lic_sessions','lic_signups'))::text
union all
select 'anon 可存取表數（應為 0）',
       (select count(distinct table_name) from information_schema.role_table_grants
         where table_schema = 'public' and grantee = 'anon')::text
union all
select 'authenticated 可存取表數（應為 18）',
       (select count(distinct table_name) from information_schema.role_table_grants
         where table_schema = 'public' and grantee = 'authenticated')::text;
