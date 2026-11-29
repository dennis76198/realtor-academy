-- 房仲實戰學院 — 階段三（第二批）：案件、排班、專區貼文上雲
--
-- 在 01〜05 之後執行。可重複執行。
--
-- ⚠️ 這份會「重建」內容表（案件、客戶、回饋、貼文、排班、課程、營業員場次）。
--    這些表目前是空的 —— 同步一直失敗，從來沒有資料寫進去過 —— 所以重建不會
--    掉東西。人員、梯次、分組（profiles / cohorts / groups）完全不動，
--    院長帳號和你已經建好的資料都安全。
--
-- 為什麼要重建：原本把 id 設成 uuid，但 app 內部產生的 id 是 'L1'、
-- 'lic_m8x2ab' 這種短字串，送進 uuid 欄位會被資料庫拒絕（22P02 invalid
-- input syntax for type uuid）—— 這就是課程場次存不上去的第二個原因。
-- 與其加一層 uuid 對照表，不如讓資料表直接吃 app 既有的 id 格式。
-- 只有「人」的 id 必須維持 uuid，因為那是 auth.users 的主鍵。

drop table if exists course_reviewed cascade;
drop table if exists attendance      cascade;
drop table if exists course_assets   cascade;
drop table if exists courses         cascade;
drop table if exists lic_signups     cascade;
drop table if exists lic_sessions    cascade;
drop table if exists post_interest   cascade;
drop table if exists post_replies    cascade;
drop table if exists posts           cascade;
drop table if exists shifts          cascade;
drop table if exists listing_feedback cascade;
drop table if exists clients         cascade;
drop table if exists listing_stats   cascade;
drop table if exists listings        cascade;

-- ───────────────────────── 案件 ─────────────────────────

create table listings (
  id           text primary key,
  owner_id     uuid not null references profiles(id) on delete cascade,
  cohort_id    text references cohorts(id) on delete set null,
  week         date not null,                -- 該週的週一
  posted_date  date,
  title        text not null,
  city         text,
  district     text,
  type         text,
  layout       text,
  size_ping    numeric(8,2),
  price        numeric(12,2),                -- 萬元
  channels     text[] not null default '{}',
  post_count   int    not null default 0,
  url          text,
  body         text,
  source       text not null default 'own',
  closed_week  date,
  deal_week    date,
  deal_price   numeric(12,2),
  deal_fee     numeric(12,2),
  deal_client  text,
  review       text check (review in ('confirmed','need_info')),
  updated_at   timestamptz not null default now()
);
create index listings_owner_idx  on listings(owner_id);
create index listings_cohort_idx on listings(cohort_id, week);

create table listing_stats (
  listing_id text not null references listings(id) on delete cascade,
  week       date not null,
  views      int not null default 0,
  buyers     int not null default 0,
  shows      int not null default 0,
  primary key (listing_id, week)
);

-- ⚠️ 第三人個資。預設永久保存；客戶行使刪除權時填 anonymized_at
--    並清空 name/phone/note，溫度與狀態等統計數字不受影響。
create table clients (
  id            text primary key,
  listing_id    text not null references listings(id) on delete cascade,
  name          text,
  phone         text,
  temp          text not null check (temp in ('hot','warm','cold')),
  status        text not null check (status in ('consider','compare','offer','deal','drop')),
  note          text,
  week          date not null,
  anonymized_at timestamptz
);
create index clients_listing_idx on clients(listing_id);

create table listing_feedback (
  id         text primary key,
  listing_id text not null references listings(id) on delete cascade,
  author_id  uuid references profiles(id) on delete set null,
  body       text not null,
  created_at timestamptz not null default now()
);
create index listing_feedback_idx on listing_feedback(listing_id);

-- ───────────────────────── 排班 ─────────────────────────

create table shifts (
  id         text primary key,
  user_id    uuid not null references profiles(id) on delete cascade,
  date       date not null,
  start_time time not null,
  end_time   time not null
);
create index shifts_date_idx on shifts(date);
create index shifts_user_idx on shifts(user_id);

-- ───────────────────────── 專區貼文 ─────────────────────────

create table posts (
  id         text primary key,
  zone       text not null check (zone in ('dean','secretary','ta','guardian','legal')),
  kind       text not null default 'note',
  author_id  uuid references profiles(id) on delete set null,
  title      text,
  body       text,
  cohort_id  text,
  pinned     boolean not null default false,
  payload    jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index posts_zone_idx on posts(zone, created_at desc);

create table post_replies (
  id         text primary key,
  post_id    text not null references posts(id) on delete cascade,
  author_id  uuid references profiles(id) on delete set null,
  body       text not null,
  created_at timestamptz not null default now()
);

create table post_interest (
  post_id text not null references posts(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  primary key (post_id, user_id)
);

-- ───────────────────────── 課程與教材 ─────────────────────────

create table courses (
  id        text primary key,
  cohort_id text references cohorts(id) on delete cascade,
  seq       int,
  title     text not null,
  lecturer  text,
  date      date
);

create table course_assets (
  id           text primary key,
  course_id    text references courses(id) on delete cascade,
  kind         text not null,
  name         text not null,
  storage_path text,
  url          text,
  category     text,
  note         text,
  uploaded_by  uuid references profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);

create table attendance (
  course_id text not null references courses(id) on delete cascade,
  user_id   uuid not null references profiles(id) on delete cascade,
  status    text not null check (status in ('present','absent','leave')),
  primary key (course_id, user_id)
);

create table course_reviewed (
  course_id text not null references courses(id) on delete cascade,
  user_id   uuid not null references profiles(id) on delete cascade,
  primary key (course_id, user_id)
);

-- ───────────────────────── 營業員課程 ─────────────────────────

create table lic_sessions (
  id         text primary key,
  title      text not null,
  date       date not null,
  date_end   date,
  start_time time not null,
  end_time   time not null,
  place      text,
  note       text,
  cap        int not null default 0
);
create index lic_sessions_date_idx on lic_sessions(date);

create table lic_signups (
  session_id text not null references lic_sessions(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  primary key (session_id, user_id)
);

-- ───────────────────────── RLS ─────────────────────────

alter table listings         enable row level security;
alter table listing_stats    enable row level security;
alter table clients          enable row level security;
alter table listing_feedback enable row level security;
alter table shifts           enable row level security;
alter table posts            enable row level security;
alter table post_replies     enable row level security;
alter table post_interest    enable row level security;
alter table courses          enable row level security;
alter table course_assets    enable row level security;
alter table attendance       enable row level security;
alter table course_reviewed  enable row level security;
alter table lic_sessions     enable row level security;
alter table lic_signups      enable row level security;

-- 案件：學員看自己、組長看小組、幹部看全院
create or replace function can_see_listing(l_owner uuid) returns boolean
  language sql stable security definer set search_path = public as
$$
  select
    l_owner = auth.uid()
    or is_staff()
    or (
      (select is_leader from profiles where id = auth.uid())
      and (select group_id from profiles where id = l_owner)
          = (select group_id from profiles where id = auth.uid())
    )
$$;

create policy listings_read   on listings for select to authenticated using (can_see_listing(owner_id));
create policy listings_own    on listings for all    to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy listings_staff  on listings for all    to authenticated
  using (is_staff()) with check (is_staff());

create policy stats_read  on listing_stats for select to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and can_see_listing(l.owner_id)));
create policy stats_write on listing_stats for all to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and (l.owner_id = auth.uid() or is_staff())))
  with check (exists (select 1 from listings l where l.id = listing_id and (l.owner_id = auth.uid() or is_staff())));

create policy clients_read  on clients for select to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and can_see_listing(l.owner_id)));
create policy clients_write on clients for all to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and (l.owner_id = auth.uid() or is_staff())))
  with check (exists (select 1 from listings l where l.id = listing_id and (l.owner_id = auth.uid() or is_staff())));

create policy feedback_read  on listing_feedback for select to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and can_see_listing(l.owner_id)));
create policy feedback_write on listing_feedback for all to authenticated
  using (me_role() in ('dean','secretary','ta')) with check (me_role() in ('dean','secretary','ta'));

-- 排班：大總表全院可見；自己登記自己的，院長／秘書可代登記
create policy shifts_read  on shifts for select to authenticated using (true);
create policy shifts_own   on shifts for all    to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy shifts_admin on shifts for all    to authenticated
  using (is_admin()) with check (is_admin());

-- 貼文：全院可讀；作者可改自己的，院長／秘書可改全部
create policy posts_read  on posts for select to authenticated using (true);
create policy posts_own   on posts for all    to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy posts_admin on posts for all    to authenticated
  using (is_admin()) with check (is_admin());

create policy replies_read  on post_replies for select to authenticated using (true);
create policy replies_own   on post_replies for all    to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy replies_admin on post_replies for all    to authenticated
  using (is_admin()) with check (is_admin());

create policy interest_read  on post_interest for select to authenticated using (true);
create policy interest_own   on post_interest for all    to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy interest_admin on post_interest for all    to authenticated
  using (is_admin()) with check (is_admin());

-- 課程教材：全院可讀，院長／秘書可改
create policy courses_read  on courses for select to authenticated using (true);
create policy courses_write on courses for all    to authenticated
  using (is_admin()) with check (is_admin());
create policy assets_read   on course_assets for select to authenticated using (true);
create policy assets_write  on course_assets for all    to authenticated
  using (is_admin()) with check (is_admin());
create policy attend_read   on attendance for select to authenticated using (user_id = auth.uid() or is_staff());
create policy attend_write  on attendance for all    to authenticated
  using (is_admin()) with check (is_admin());
create policy reviewed_read  on course_reviewed for select to authenticated using (user_id = auth.uid() or is_staff());
create policy reviewed_write on course_reviewed for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 營業員課程
create policy lic_sessions_read  on lic_sessions for select to authenticated using (true);
create policy lic_sessions_write on lic_sessions for all    to authenticated
  using (is_admin()) with check (is_admin());
create policy lic_signups_read   on lic_signups for select to authenticated using (true);
create policy lic_signups_own    on lic_signups for all    to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy lic_signups_admin  on lic_signups for all    to authenticated
  using (is_admin()) with check (is_admin());

-- ───────────────────────── GRANT ─────────────────────────
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- service_role：Edge Function 用 secret key 連線時的角色，別漏掉
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;

-- ───────────────────────── 驗收 ─────────────────────────
select 'public 的表數（應為 18）' as 項目,
       (select count(*) from information_schema.tables
         where table_schema = 'public' and table_type = 'BASE TABLE')::text as 結果
union all
select 'anon 可存取表數（應為 0）',
       (select count(distinct table_name) from information_schema.role_table_grants
         where table_schema = 'public' and grantee = 'anon')::text
union all
select 'authenticated 可存取表數（應為 18）',
       (select count(distinct table_name) from information_schema.role_table_grants
         where table_schema = 'public' and grantee = 'authenticated')::text
union all
select '沒開 RLS 的表（應為 0）',
       (select count(*) from pg_tables t
         where t.schemaname = 'public'
           and not exists (select 1 from pg_class c
                 where c.relname = t.tablename and c.relrowsecurity))::text
union all
select '院長帳號還在嗎（應為 1）',
       (select count(*) from profiles where role = 'dean')::text;
