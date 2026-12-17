-- 實習護照：助教也能按檢核、寫檢核意見
--
-- 在 17_course_time.sql 之後執行。可重複執行。
--
-- 原本 intern_checks 的寫入是「院長、秘書，或名冊上指定給他的那位師父」。
-- 改成 is_staff()（院長、秘書、助教）—— 助教之間常要互相代班，指定的
-- 那位不在就沒人按得動。
--
-- 名冊 intern_members.mentor_id 沒有拿掉，護照上還是會顯示誰帶他，
-- 只是不再當成按檢核的門檻。
--
-- 其他三件事都沒有動：
--   進度與日誌  本人或幹部（原本就是 is_staff()）
--   名冊        只有院長與秘書
--   讀取        所有登入者

drop policy if exists intern_checks_staff on intern_checks;
create policy intern_checks_staff on intern_checks for all to authenticated
  using (is_staff()) with check (is_staff());

-- 驗收：intern_checks 應該是 2 條（read = SELECT、staff = ALL）
select policyname as 政策, cmd as 動作, qual as 讀得到誰, with_check as 寫得動誰
from pg_policies where tablename = 'intern_checks' order by policyname;
