-- 課程：補上時間欄位，並讓「全體學員」的課存得進去
--
-- 在 16_intern_undo.sql 之後執行。可重複執行。
--
-- 兩個問題：
--   1. 課程有「時間」（19:00–21:30 這種字串），但 courses 表沒有對應欄位，
--      所以雲端模式下每次重新拉資料就被清成空白。
--      （講師也接錯 —— 本機叫 teacher，同步時卻讀 lecturer，同樣會掉。
--        那一個是程式的 bug，已經修好，不用動資料表。）
--   2. 不分梯次的「全體學員」課程用 cohort_id = null 表示。原本的外鍵
--      是 on delete cascade，可為 null，所以不用改結構。

alter table courses add column if not exists time_text text;

-- 驗收
select column_name as 欄位, data_type as 型別
from information_schema.columns
where table_name = 'courses' order by ordinal_position;
