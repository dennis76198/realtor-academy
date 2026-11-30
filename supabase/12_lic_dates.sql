-- 營業員課程改成可以勾選多個上課日期
--
-- 在 11_lic_exam.sql 之後執行。可重複執行，不會動到現有資料。
--
-- 原本只有 date / date_end 兩個欄位，表達得了「連著上三天」，表達不了
-- 「12/15、12/17、12/20 跳著上」。dates 存實際的每一天。
-- date 與 date_end 保留並繼續寫入（取最早與最晚那天），排序和舊資料都還要用。

alter table lic_sessions add column if not exists dates date[];

-- 既有場次補上 dates：把 date 到 date_end 之間的每一天展開
update lic_sessions
set dates = (
  select array_agg(d::date order by d)
  from generate_series(date, coalesce(date_end, date), interval '1 day') as d
)
where dates is null;

-- 驗收：每一列都該有 dates，天數至少 1
select id, title, date as 起, date_end as 迄, array_length(dates, 1) as 天數, dates
from lic_sessions order by date;
