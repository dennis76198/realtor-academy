-- 房仲實戰學院 學員系統 — 資料表
-- 在 Supabase SQL Editor 裡整份貼上執行。可重複執行（都有 if not exists）。
--
-- 設計原則
--   1. 一筆資料一列，不再像原型那樣把整個系統塞進一個 JSON。
--   2. 權限靠 Row Level Security（見 02_rls.sql），不靠前端畫面判斷。
--   3. 客戶個資獨立成一張表，支援單筆去識別化 —— 預設永久保存，
--      但客戶本人若要求刪除，不必動到結構就能處理。

create extension if not exists "pgcrypto";

-- ───────────────────────── 組織 ─────────────────────────

create table if not exists cohorts (
  id          text primary key,              -- 'c5'
  name        text not null,                 -- '第五梯'
  start_date  date not null,
  end_date    date,
  created_at  timestamptz not null default now()
);

create table if not exists groups (
  id          uuid primary key default gen_random_uuid(),
  cohort_id   text not null references cohorts(id) on delete cascade,
  name        text not null,                 -- '衝鋒組'
  leader_id   uuid,                          -- → profiles.id，建完 profiles 後加外鍵
  sort        int  not null default 0,
  unique (cohort_id, name)
);

-- profiles.id 就是 auth.users.id。登入帳號是「編號＠內部網域」，
-- 學員實際記住的是 student_no（5-002），email 只是 Supabase Auth 的載體。
create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  student_no  text not null unique,          -- 'A001' / '5-002'
  name        text not null,
  role        text not null check (role in ('dean','secretary','ta','guardian','legal','student')),
  cohort_id   text references cohorts(id) on delete set null,
  group_id    uuid references groups(id) on delete set null,
  is_leader   boolean not null default false,
  status      text not null default 'active' check (status in ('active','archived')),
  archived_at timestamptz,                   -- 離職／結訓：資料保留，只是不再出現在名單
  created_at  timestamptz not null default now()
);

do $$ begin
  alter table groups add constraint groups_leader_fk
    foreign key (leader_id) references profiles(id) on delete set null;
exception when duplicate_object then null; end $$;

create index if not exists profiles_cohort_idx on profiles(cohort_id) where status = 'active';
create index if not exists profiles_group_idx  on profiles(group_id)  where status = 'active';

-- ───────────────────────── 案件 ─────────────────────────

create table if not exists listings (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references profiles(id) on delete restrict,
  cohort_id    text references cohorts(id) on delete set null,
  week         date not null,                -- 該週的週一
  posted_date  date,
  title        text not null,
  city         text,
  district     text,
  type         text,                         -- 公寓／電梯／透天／店面
  layout       text,
  size_ping    numeric(8,2),
  price        numeric(12,2),                -- 萬元
  channels     text[] not null default '{}', -- ['591','FB社團']
  post_count   int    not null default 0,
  url          text,
  body         text,
  source       text not null default 'own',  -- 'own' 或案源貼文 id
  closed_week  date,
  deal_week    date,
  deal_price   numeric(12,2),
  deal_fee     numeric(12,2),
  deal_client  uuid,                         -- → clients.id
  review       text check (review in ('confirmed','need_info')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists listings_owner_idx  on listings(owner_id);
create index if not exists listings_cohort_idx on listings(cohort_id, week);

-- 每週回報的數字（原型是 listing.stats = { '2026-11-23': {v,b,s} }）
create table if not exists listing_stats (
  listing_id uuid not null references listings(id) on delete cascade,
  week       date not null,
  views      int not null default 0,
  buyers     int not null default 0,
  shows      int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (listing_id, week)
);

-- ⚠️ 第三人個資：客戶姓名、聯絡方式、看屋狀況。
--    預設永久保存；客戶若行使個資法的刪除權，把 anonymized_at 填上並清空
--    name/phone/note 即可，統計數字（溫度、狀態）不受影響。
create table if not exists clients (
  id             uuid primary key default gen_random_uuid(),
  listing_id     uuid not null references listings(id) on delete cascade,
  name           text,
  phone          text,
  temp           text not null check (temp in ('hot','warm','cold')),
  status         text not null check (status in ('consider','compare','offer','deal','drop')),
  note           text,
  week           date not null,
  anonymized_at  timestamptz,                -- 填了就代表已應要求去識別化
  created_at     timestamptz not null default now()
);
create index if not exists clients_listing_idx on clients(listing_id);

create table if not exists listing_feedback (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  author_id  uuid not null references profiles(id) on delete restrict,
  body       text not null,
  created_at timestamptz not null default now()
);
create index if not exists listing_feedback_idx on listing_feedback(listing_id);

-- ───────────────────────── 專區貼文 ─────────────────────────

create table if not exists posts (
  id         uuid primary key default gen_random_uuid(),
  zone       text not null check (zone in ('dean','secretary','ta','guardian','legal')),
  kind       text not null default 'note' check (kind in ('note','src')),  -- note=提醒, src=案源
  author_id  uuid not null references profiles(id) on delete restrict,
  title      text,
  body       text,
  cohort_id  text,                           -- 'all' 或梯次 id
  pinned     boolean not null default false,
  payload    jsonb not null default '{}',    -- 案源的物件欄位（city/district/price…）
  created_at timestamptz not null default now()
);
create index if not exists posts_zone_idx on posts(zone, created_at desc);

create table if not exists post_replies (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references posts(id) on delete cascade,
  author_id  uuid not null references profiles(id) on delete restrict,
  body       text not null,
  created_at timestamptz not null default now()
);

-- 「我想接」
create table if not exists post_interest (
  post_id    uuid not null references posts(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ───────────────────────── 排班 ─────────────────────────

create table if not exists shifts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  date       date not null,
  start_time time not null,
  end_time   time not null,
  created_at timestamptz not null default now(),
  unique (user_id, date, start_time)
);
create index if not exists shifts_date_idx on shifts(date);

-- ───────────────────────── 課程與教材 ─────────────────────────

create table if not exists courses (
  id         uuid primary key default gen_random_uuid(),
  cohort_id  text references cohorts(id) on delete cascade,
  seq        int,
  title      text not null,
  lecturer   text,
  date       date,
  created_at timestamptz not null default now()
);

-- kind='file' 走 Supabase Storage（storage_path）；kind='link' 用 url
create table if not exists course_assets (
  id           uuid primary key default gen_random_uuid(),
  course_id    uuid references courses(id) on delete cascade,
  kind         text not null check (kind in ('pdf','image','video','link')),
  name         text not null,
  storage_path text,
  url          text,
  category     text,
  note         text,
  uploaded_by  uuid references profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
-- course_id 為 null 的就是不綁課堂的「教材資料庫」
create index if not exists course_assets_course_idx on course_assets(course_id);

create table if not exists attendance (
  course_id  uuid not null references courses(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  status     text not null check (status in ('present','absent','excused')),
  updated_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

create table if not exists course_reviewed (
  course_id  uuid not null references courses(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

-- ───────────────────────── 系統設定 ─────────────────────────

create table if not exists settings (
  key        text primary key,               -- 'shift'
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── 方便查詢的輔助函式 ─────────────────────────

create or replace function me_role() returns text
  language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;

create or replace function me_group() returns uuid
  language sql stable security definer set search_path = public as
$$ select group_id from profiles where id = auth.uid() $$;

create or replace function is_staff() returns boolean
  language sql stable security definer set search_path = public as
$$ select me_role() in ('dean','secretary','ta','guardian','legal') $$;

create or replace function is_admin() returns boolean
  language sql stable security definer set search_path = public as
$$ select me_role() in ('dean','secretary') $$;

-- 更新時間戳
create or replace function touch_updated_at() returns trigger
  language plpgsql as
$$ begin new.updated_at = now(); return new; end $$;

do $$ begin
  create trigger listings_touch before update on listings
    for each row execute function touch_updated_at();
exception when duplicate_object then null; end $$;
