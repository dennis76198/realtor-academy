-- 院長改名
--
-- 跟在後台管理 → 人員與角色改姓名是同一件事，只是不用登入。
-- 改完回系統按重新整理（或切到別的分頁再切回來）就會拉到新的名字。

update profiles set name = '老蕭' where student_no = 'A001';

-- 驗收：應該只有一列，name 是老蕭
select student_no as 編號, name as 姓名, role as 身分, status as 狀態
from profiles where student_no = 'A001';
