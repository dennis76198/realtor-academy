-- 營業員課程報名表（身分證字號、生日、地址這些個資）
--
-- 在 12_lic_dates.sql 之後執行。可重複執行。
--
-- 為什麼另外開一張表，不直接加在 lic_signups 上：
--   lic_signups 是「誰報了哪一場」，學員彼此看得到（卡片上要顯示已報名
--   的同仁名單、算剩餘名額），規則是 select using (true)。
--   報名表裡是身分證字號、生日、住家地址、電話 —— 這些不能讓同梯的人
--   互相看到。Postgres 的 RLS 擋的是「列」不是「欄」，同一張表做不到
--   「名字大家看、身分證只有自己和幹部看」，所以拆成兩張。
--
--   lic_signups  誰報名了      → 全院可讀
--   lic_forms    他填了什麼    → 只有本人與幹部可讀

create table if not exists lic_forms (
  session_id text not null references lic_sessions(id) on delete cascade,
  user_id    uuid not null references profiles(id)     on delete cascade,
  name       text,
  id_no      text,          -- 身分證字號
  birth      date,
  tel        text,          -- 市話
  mobile     text,
  email      text,
  city       text,
  district   text,
  addr       text,          -- 地址其餘部分
  job        text,
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

alter table lic_forms enable row level security;

drop policy if exists lic_forms_self  on lic_forms;
drop policy if exists lic_forms_staff on lic_forms;
drop policy if exists lic_forms_admin on lic_forms;

-- 本人：自己的那一列可讀可寫
create policy lic_forms_self on lic_forms for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- 幹部（院長、秘書、助教）：全部可讀，要彙整名冊送件
create policy lic_forms_staff on lic_forms for select to authenticated
  using (is_staff());
-- 院長與秘書：可以代為修改或刪除
create policy lic_forms_admin on lic_forms for all to authenticated
  using (is_admin()) with check (is_admin());

grant select, insert, update, delete on lic_forms to authenticated;
grant all on lic_forms to service_role;

-- 驗收：應該看到 3 條政策，RLS 是開著的
select policyname as 政策, cmd as 動作 from pg_policies
where tablename = 'lic_forms' order by policyname;
