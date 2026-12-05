-- 鼓勵可以收回
--
-- 在 15_intern_open.sql 之後執行。可重複執行。
--
-- 原本 intern_cheers 的 self 政策只開放 insert，送出去就撤不回來了
-- （只有院長與秘書刪得掉）。送錯人或講錯話應該自己收得回來，
-- 改成「自己送的那幾列都可以動」。別人送的還是碰不到。

drop policy if exists intern_cheers_self on intern_cheers;
create policy intern_cheers_self on intern_cheers for all to authenticated
  using (from_id = auth.uid()) with check (from_id = auth.uid());

-- 驗收：應該看到 3 條政策（read / self / admin）
select policyname as 政策, cmd as 動作 from pg_policies
where tablename = 'intern_cheers' order by policyname;
