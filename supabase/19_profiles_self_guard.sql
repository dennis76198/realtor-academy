-- 學員系統 — 補上「自己不能把自己升成院長」的防線
--
-- 現狀的洞：
--   02_rls.sql 的 profiles_self 政策是
--     for update using (id = auth.uid()) with check (id = auth.uid())
--   而 03_grants.sql 給 authenticated 的是整張表的 update 權限。
--   with check 只看得到「改完之後的那一列」，沒辦法比對改之前是什麼，
--   所以它擋得住「改別人」，擋不住「把自己的 role 改成 dean」。
--
-- 後果：任何一位在籍學員，登入後用一行 REST 請求就能把自己變成院長，
--       接著 is_admin() 為真 —— 讀得到全部客戶個資、以及 lic_forms 裡
--       每個人的身分證字號、生日、地址，也改得動所有資料。
--
-- 修法：加一個 before update 的 trigger，非院長／秘書不得改動身分相關欄位。
--       RLS 政策不用動，前端也不用改。

create or replace function guard_profile_self_update() returns trigger
  language plpgsql security definer set search_path = public as
$$ begin
  if is_admin() then return new; end if;
  if new.role       is distinct from old.role
  or new.status     is distinct from old.status
  or new.student_no is distinct from old.student_no
  or new.cohort_id  is distinct from old.cohort_id
  or new.is_leader  is distinct from old.is_leader then
    raise exception '身分、編號、梯次只有院長與秘書改得動';
  end if;
  return new;
end $$;

drop trigger if exists profiles_self_guard on profiles;
create trigger profiles_self_guard before update on profiles
  for each row execute function guard_profile_self_update();

-- 學員本來就要改得動的欄位（姓名、group_id）不受影響，
-- 所以 src/sync.js 裡那段 update({ name, group_id }) 照常會過。

select tgname as 觸發器, tgenabled as 啟用
from pg_trigger where tgrelid = 'profiles'::regclass and not tgisinternal;
