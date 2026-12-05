-- 實習護照：鼓勵可以收回、動態可以撤掉
--
-- 在 15_intern_open.sql 之後執行。可重複執行。
--
-- 兩張表原本的 self 政策都只開放 insert —— 送出去就撤不回來。
--   鼓勵：送錯人、講錯話，本人應該收得回來。
--   動態：動態現在是「依當下狀態算出來的」，任務取消勾選之後，對應的
--         那一則要能被刪掉，否則牆上會留著一件已經不成立的事。
--         刪的人可能是本人（自己取消任務）或師父（代為取消），所以
--         self 與 staff 都要有刪除權。

drop policy if exists intern_cheers_self on intern_cheers;
create policy intern_cheers_self on intern_cheers for all to authenticated
  using (from_id = auth.uid()) with check (from_id = auth.uid());

drop policy if exists intern_feed_self  on intern_feed;
drop policy if exists intern_feed_staff on intern_feed;
create policy intern_feed_self  on intern_feed for all to authenticated
  using (who = auth.uid()) with check (who = auth.uid());
create policy intern_feed_staff on intern_feed for all to authenticated
  using (is_staff()) with check (is_staff() or who = auth.uid());

-- 驗收：intern_cheers 3 條、intern_feed 3 條
select tablename as 資料表, policyname as 政策, cmd as 動作 from pg_policies
where tablename in ('intern_cheers', 'intern_feed') order by tablename, policyname;
