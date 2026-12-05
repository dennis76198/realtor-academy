-- 店內實習改成全部學員都能用
--
-- 在 14_intern.sql 之後執行。可重複執行。
--
-- 原本要先被院長加進 intern_members 才看得到護照。改成每位學員都有自己的
-- 一本，名冊只剩「誰帶他」這一件事（師父在後台 → 人員與角色指定）。
--
-- 只放寬「讀」。寫入完全沒有動：
--   進度與日誌  本人或幹部
--   檢核        只有院長、秘書，或名冊上指定給他的師父

create or replace function in_intern_program() returns boolean
  language sql stable security definer set search_path = public as
$$ select auth.uid() is not null $$;

-- 驗收：登入者應該讀得到 intern_members（目前可能是 0 列，那也正常）
select count(*) as "名冊列數" from intern_members;
