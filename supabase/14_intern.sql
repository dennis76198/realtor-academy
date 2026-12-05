-- 店內實習（實習護照）
--
-- 在 13_lic_forms.sql 之後執行。可重複執行。
--
-- 角色對應（刻意不另外開一套身分）：
--   實習生 = 學員（profiles.role = 'student'），在 intern_members 有一列
--   師父   = 助教（profiles.role = 'ta'），掛在 intern_members.mentor_id
--   店長   = 院長與秘書（is_admin()）
--
-- 為什麼拆成這麼多張表：RLS 擋的是「列」不是「欄」。
-- 任務打勾是實習生自己做的、檢核只有師父與店長能按 —— 兩者放同一列就
-- 沒辦法分開，所以 intern_progress 與 intern_checks 一定要分開。
-- 同理，動態的「讚」另開一張 intern_feed_likes，否則按讚等於可以改內文。

-- ───────────────────────── 判斷用的小函式 ─────────────────────────

-- 這個人是不是我帶的實習生
create or replace function is_intern_mentor(target uuid) returns boolean
  language sql stable security definer set search_path = public as
$$ select exists (select 1 from intern_members m
                  where m.profile_id = target and m.mentor_id = auth.uid()) $$;

-- 我有沒有參與店內實習（實習生本人，或幹部）
create or replace function in_intern_program() returns boolean
  language sql stable security definer set search_path = public as
$$ select is_staff() or exists (select 1 from intern_members m
                                where m.profile_id = auth.uid()) $$;

-- ───────────────────────── 資料表 ─────────────────────────

-- 名冊。誰在實習、誰帶他。只有院長與秘書能改。
create table if not exists intern_members (
  profile_id uuid primary key references profiles(id) on delete cascade,
  mentor_id  uuid references profiles(id) on delete set null,
  start_date date,
  status     text not null default 'active' check (status in ('active','done','archived')),
  created_at timestamptz not null default now()
);

-- 實習生自己的那一份：任務打勾、路線、加強項目、宣言、已通知過的徽章與等級
create table if not exists intern_progress (
  intern_id uuid primary key references profiles(id) on delete cascade,
  tasks  jsonb not null default '{}'::jsonb,
  ann    jsonb not null default '{}'::jsonb,
  track  text check (track in ('walk','visit')),
  focus  text[] not null default '{}',
  motto  text,
  updated_at timestamptz not null default now()
);

-- 檢核。分開存，實習生勾不到自己的。
create table if not exists intern_checks (
  intern_id uuid primary key references profiles(id) on delete cascade,
  checks jsonb not null default '{}'::jsonb,
  notes  jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 收尾日誌。一天一列。
create table if not exists intern_logs (
  intern_id  uuid not null references profiles(id) on delete cascade,
  day        int  not null check (day >= 0 and day < 60),
  nums       jsonb not null default '{}'::jsonb,
  did        text,
  stuck      text,
  nxt        text,                        -- next 是保留字，欄位名用 nxt
  card       int,
  reply      jsonb,                       -- {text, by, at}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (intern_id, day)
);

-- 動態。只有參與實習的人看得到，不進全院首頁。
create table if not exists intern_feed (
  id         text primary key,
  who        uuid not null references profiles(id) on delete cascade,
  kind       text not null,
  body       text not null,
  created_at timestamptz not null default now()
);
create table if not exists intern_feed_likes (
  feed_id text not null references intern_feed(id) on delete cascade,
  user_id uuid not null references profiles(id)   on delete cascade,
  primary key (feed_id, user_id)
);

-- 鼓勵貼紙
create table if not exists intern_cheers (
  id         text primary key,
  to_id      uuid not null references profiles(id) on delete cascade,
  from_id    uuid references profiles(id) on delete set null,
  sticker    text not null,
  body       text,
  created_at timestamptz not null default now()
);

create index if not exists intern_logs_intern_idx  on intern_logs(intern_id);
create index if not exists intern_feed_at_idx      on intern_feed(created_at desc);
create index if not exists intern_cheers_to_idx    on intern_cheers(to_id);

-- ───────────────────────── RLS ─────────────────────────

alter table intern_members    enable row level security;
alter table intern_progress   enable row level security;
alter table intern_checks     enable row level security;
alter table intern_logs       enable row level security;
alter table intern_feed       enable row level security;
alter table intern_feed_likes enable row level security;
alter table intern_cheers     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['intern_members','intern_progress','intern_checks',
                           'intern_logs','intern_feed','intern_feed_likes','intern_cheers']
  loop
    execute format('drop policy if exists %I_read  on %I', t, t);
    execute format('drop policy if exists %I_self  on %I', t, t);
    execute format('drop policy if exists %I_staff on %I', t, t);
    execute format('drop policy if exists %I_admin on %I', t, t);
  end loop;
end $$;

-- 名冊：參與的人都看得到（護照上要顯示師父是誰），只有院長與秘書能改
create policy intern_members_read  on intern_members for select to authenticated
  using (in_intern_program());
create policy intern_members_admin on intern_members for all to authenticated
  using (is_admin()) with check (is_admin());

-- 進度：本人讀寫自己那列；幹部可讀，也可以代勾（師父陪著做的時候會用到）
create policy intern_progress_read  on intern_progress for select to authenticated
  using (in_intern_program());
create policy intern_progress_self  on intern_progress for all to authenticated
  using (intern_id = auth.uid()) with check (intern_id = auth.uid());
create policy intern_progress_staff on intern_progress for all to authenticated
  using (is_staff()) with check (is_staff());

-- 檢核：誰都看得到，只有師父與店長寫得動。實習生勾不了自己的。
create policy intern_checks_read  on intern_checks for select to authenticated
  using (in_intern_program());
create policy intern_checks_staff on intern_checks for all to authenticated
  using (is_admin() or is_intern_mentor(intern_id))
  with check (is_admin() or is_intern_mentor(intern_id));

-- 日誌：本人讀寫自己的；幹部可讀、可回覆（回覆與代填都是同一個寫入權限）
create policy intern_logs_read  on intern_logs for select to authenticated
  using (in_intern_program());
create policy intern_logs_self  on intern_logs for all to authenticated
  using (intern_id = auth.uid()) with check (intern_id = auth.uid());
create policy intern_logs_staff on intern_logs for all to authenticated
  using (is_staff()) with check (is_staff());

-- 動態：參與的人可讀；自己只能發自己的那一則；院長與秘書可以刪
create policy intern_feed_read  on intern_feed for select to authenticated
  using (in_intern_program());
create policy intern_feed_self  on intern_feed for insert to authenticated
  with check (who = auth.uid() or is_staff());
create policy intern_feed_admin on intern_feed for all to authenticated
  using (is_admin()) with check (is_admin());

-- 讚：一人一列，只能按自己的
create policy intern_feed_likes_read on intern_feed_likes for select to authenticated
  using (in_intern_program());
create policy intern_feed_likes_self on intern_feed_likes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 鼓勵：參與的人可讀；只能用自己的名義送
create policy intern_cheers_read  on intern_cheers for select to authenticated
  using (in_intern_program());
create policy intern_cheers_self  on intern_cheers for insert to authenticated
  with check (from_id = auth.uid());
create policy intern_cheers_admin on intern_cheers for all to authenticated
  using (is_admin()) with check (is_admin());

-- ───────────────────────── GRANT ─────────────────────────
-- 03_grants.sql 的 default privileges 理論上會涵蓋，但那份當初漏過
-- service_role，這裡寫死比較保險。

do $$
declare t text;
begin
  foreach t in array array['intern_members','intern_progress','intern_checks',
                           'intern_logs','intern_feed','intern_feed_likes','intern_cheers']
  loop
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('revoke all on %I from anon', t);
  end loop;
end $$;

-- ───────────────────────── 驗收 ─────────────────────────
select tablename as 資料表, count(*) as 政策數
from pg_policies
where tablename like 'intern%'
group by tablename order by tablename;
