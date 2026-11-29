-- 房仲實戰學院 — 階段三（第三批）：課程教材檔案改放 Supabase Storage
--
-- 在 01〜06 之後執行。可重複執行。
--
-- 原本上傳的 PDF 與圖檔存在瀏覽器的 IndexedDB，等於每個人各存各的 ——
-- 秘書上傳的講義，學員打開看不到。改放 Storage 之後才是真的共用。

-- 私有 bucket：檔案不開放匿名直連，一律要登入後透過 API 取。
insert into storage.buckets (id, name, public)
values ('materials', 'materials', false)
on conflict (id) do nothing;

-- 政策名稱可能已存在，先清掉再建，整份才能重複執行
drop policy if exists "materials_read"   on storage.objects;
drop policy if exists "materials_insert" on storage.objects;
drop policy if exists "materials_update" on storage.objects;
drop policy if exists "materials_delete" on storage.objects;

-- 全院都看得到教材；只有院長／秘書能上傳、覆蓋、刪除
create policy "materials_read" on storage.objects for select to authenticated
  using (bucket_id = 'materials');
create policy "materials_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and is_admin());
create policy "materials_update" on storage.objects for update to authenticated
  using (bucket_id = 'materials' and is_admin())
  with check (bucket_id = 'materials' and is_admin());
create policy "materials_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and is_admin());

-- 驗收
select 'materials bucket（應為 1）' as 項目,
       (select count(*) from storage.buckets where id = 'materials')::text as 結果
union all
select 'bucket 是私有的（應為 f）',
       (select coalesce(public::text, '?') from storage.buckets where id = 'materials')
union all
select 'materials 政策數（應為 4）',
       (select count(*) from pg_policies
         where schemaname = 'storage' and tablename = 'objects'
           and policyname like 'materials\_%')::text;

-- ── 營業員課程：限定哪幾梯可以報名 ──────────────────────
-- 空陣列 = 全梯都能報。限定之後，其他梯次的學員看得到但報不了，
-- 避免第三梯的人跑去報只開給第五梯的場次。
alter table lic_sessions add column if not exists cohorts text[] not null default '{}'::text[];

select 'lic_sessions.cohorts 欄位（應為 1）' as 項目,
       (select count(*) from information_schema.columns
         where table_name = 'lic_sessions' and column_name = 'cohorts')::text as 結果;
