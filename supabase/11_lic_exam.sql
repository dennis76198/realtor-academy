-- 營業員課程場次加上考試日期與時間
--
-- 在 06_phase3b.sql 之後執行。可重複執行，不會動到現有資料。
-- 三個欄位都允許空白 —— 開場次的時候還沒排到考試是正常的。

alter table lic_sessions add column if not exists exam_date  date;
alter table lic_sessions add column if not exists exam_start time;
alter table lic_sessions add column if not exists exam_end   time;

-- 驗收：應該看到 exam_date / exam_start / exam_end 三列
select column_name as 欄位, data_type as 型別, is_nullable as 可空白
from information_schema.columns
where table_name = 'lic_sessions' and column_name like 'exam%'
order by column_name;
