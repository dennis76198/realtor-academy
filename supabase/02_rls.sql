-- 房仲實戰學院 學員系統 — Row Level Security
-- 在 01_schema.sql 之後執行。
--
-- 這份檔案就是 README 裡那張權限表的「可執行版本」。
-- 原型的權限只在畫面層判斷，任何人打開開發者工具就能繞過；
-- 寫成 RLS 之後，規則在資料庫裡，前端怎麼改都繞不過。
--
-- 角色：dean 院長 / secretary 秘書 / ta 助教 / guardian 守護長 /
--       legal 法務長 / student 學員（is_leader = true 即組長）
--
-- 注意：me_role() / is_staff() / is_admin() 是 security definer，
--       會跳過 RLS 讀 profiles，所以不會遞迴。

alter table cohorts          enable row level security;
alter table groups           enable row level security;
alter table profiles         enable row level security;
alter table listings         enable row level security;
alter table listing_stats    enable row level security;
alter table clients          enable row level security;
alter table listing_feedback enable row level security;
alter table posts            enable row level security;
alter table post_replies     enable row level security;
alter table post_interest    enable row level security;
alter table shifts           enable row level security;
alter table courses          enable row level security;
alter table course_assets    enable row level security;
alter table attendance       enable row level security;
alter table course_reviewed  enable row level security;
alter table settings         enable row level security;

-- ─────────────── 組織：大家都讀得到，只有院長／秘書能改 ───────────────

create policy cohorts_read  on cohorts  for select to authenticated using (true);
create policy cohorts_write on cohorts  for all    to authenticated using (is_admin()) with check (is_admin());

create policy groups_read   on groups   for select to authenticated using (true);
create policy groups_write  on groups   for all    to authenticated using (is_admin()) with check (is_admin());

-- 名字要讓全院看得到（排班大總表、小組名單、貼文作者都要顯示姓名）
create policy profiles_read on profiles for select to authenticated using (true);
-- 自己只能改自己的密碼與組長歸屬（透過 app 層；這裡限制可寫的列）
create policy profiles_self on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin on profiles for all to authenticated
  using (is_admin()) with check (is_admin());

-- ─────────────── 案件：學員看自己、組長看小組、幹部看全院 ───────────────

create or replace function can_see_listing(l_owner uuid) returns boolean
  language sql stable security definer set search_path = public as
$$
  select
    l_owner = auth.uid()                                  -- 自己的案件
    or is_staff()                                         -- 幹部看全院
    or (                                                  -- 組長看自己小組
      (select is_leader from profiles where id = auth.uid())
      and (select group_id from profiles where id = l_owner)
          = (select group_id from profiles where id = auth.uid())
    )
$$;

create policy listings_read on listings for select to authenticated
  using (can_see_listing(owner_id));
-- 只有學員／組長能貼自己的案件
create policy listings_own on listings for all to authenticated
  using (owner_id = auth.uid() and me_role() = 'student')
  with check (owner_id = auth.uid() and me_role() = 'student');
-- 院長、秘書、助教可以蓋「已確認／請補資料」，所以要能更新
create policy listings_review on listings for update to authenticated
  using (me_role() in ('dean','secretary','ta'))
  with check (me_role() in ('dean','secretary','ta'));

create policy stats_read on listing_stats for select to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and can_see_listing(l.owner_id)));
create policy stats_own on listing_stats for all to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and l.owner_id = auth.uid()))
  with check (exists (select 1 from listings l where l.id = listing_id and l.owner_id = auth.uid()));

-- 客戶個資：可見範圍跟案件一樣，但「寫」只有案件本人與院長／秘書／助教
create policy clients_read on clients for select to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and can_see_listing(l.owner_id)));
create policy clients_own on clients for all to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and l.owner_id = auth.uid()))
  with check (exists (select 1 from listings l where l.id = listing_id and l.owner_id = auth.uid()));
create policy clients_staff on clients for update to authenticated
  using (me_role() in ('dean','secretary','ta'))
  with check (me_role() in ('dean','secretary','ta'));

create policy feedback_read on listing_feedback for select to authenticated
  using (exists (select 1 from listings l where l.id = listing_id and can_see_listing(l.owner_id)));
create policy feedback_write on listing_feedback for all to authenticated
  using (me_role() in ('dean','secretary','ta'))
  with check (me_role() in ('dean','secretary','ta') and author_id = auth.uid());

-- ─────────────── 專區貼文 ───────────────

create policy posts_read on posts for select to authenticated using (true);

-- 幹部只能在「自己的專區」發布；助教也可以在院長專區放案源
create policy posts_insert on posts for insert to authenticated
  with check (
    author_id = auth.uid() and (
      (me_role() = 'dean'      and zone = 'dean')
      or (me_role() = 'secretary' and zone in ('dean','secretary','ta','guardian','legal'))
      or (me_role() = 'ta'        and zone in ('ta','dean'))
      or (me_role() = 'guardian'  and zone = 'guardian')
      or (me_role() = 'legal'     and zone = 'legal')
    )
  );
-- 自己發的可以改；院長、秘書可以改刪所有人的
create policy posts_own   on posts for all to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy posts_admin on posts for all to authenticated
  using (is_admin()) with check (is_admin());

create policy replies_read  on post_replies for select to authenticated using (true);
create policy replies_write on post_replies for all    to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy replies_admin on post_replies for all    to authenticated
  using (is_admin()) with check (is_admin());

-- 「我想接」：只有學員／組長能按，而且只能代表自己
create policy interest_read  on post_interest for select to authenticated using (true);
create policy interest_write on post_interest for all    to authenticated
  using (user_id = auth.uid() and me_role() = 'student')
  with check (user_id = auth.uid() and me_role() = 'student');

-- ─────────────── 排班：大總表全院可見 ───────────────

create policy shifts_read  on shifts for select to authenticated using (true);
create policy shifts_own   on shifts for all    to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy shifts_admin on shifts for all    to authenticated
  using (is_admin()) with check (is_admin());

-- ─────────────── 課程與教材 ───────────────

create policy courses_read  on courses for select to authenticated using (true);
create policy courses_write on courses for all    to authenticated
  using (is_admin()) with check (is_admin());

create policy assets_read  on course_assets for select to authenticated using (true);
create policy assets_write on course_assets for all    to authenticated
  using (is_admin()) with check (is_admin());

-- 出席：自己一定看得到，幹部看全部；只有院長／秘書能改
create policy attend_read  on attendance for select to authenticated
  using (user_id = auth.uid() or is_staff());
create policy attend_write on attendance for all    to authenticated
  using (is_admin()) with check (is_admin());

-- 「已複習」是學員自己勾的
create policy reviewed_read  on course_reviewed for select to authenticated
  using (user_id = auth.uid() or is_staff());
create policy reviewed_write on course_reviewed for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─────────────── 設定 ───────────────

create policy settings_read  on settings for select to authenticated using (true);
create policy settings_write on settings for all    to authenticated
  using (is_admin()) with check (is_admin());
