# 接後端：Supabase 設定

把學員系統從「資料存在各自瀏覽器」改成「全院共用同一份資料」。
這個資料夾是第 1 階段的產出：資料表設計與權限規則。

## 為什麼選 Supabase

| 需求 | 怎麼解 |
|---|---|
| 資料共用 | Postgres，一筆一筆讀寫，不搬整包 JSON |
| 真正的登入 | 內建 Auth，密碼雜湊、session token |
| 權限表 | Row Level Security，規則寫在資料庫，前端改不動 |
| 課程 PDF／圖 | 內建 Storage |
| 多人同時看 | 內建 Realtime |

anon key 可以安全放在前端（安全性靠 RLS，不靠藏 key），所以
**現在「單一 HTML 檔 + build.py」的做法可以保留**，不用改成需要建置的框架。

## 登入帳號怎麼配

Supabase Auth 用 email 當帳號，但學員記住的是編號。規則：

```
編號        內部 email
A001   →   a001@cchouse.local
5-002  →   5-002@cchouse.local
```

轉換規則：**編號轉小寫，接上 `@cchouse.local`**。學員看到的、
輸入的永遠是編號，email 由系統在背後組出來，介面上不會出現。

因為沒有真的信箱，**「忘記密碼」不能用寄信重設**，改由院長／秘書在後台
重設 —— 跟現在的設計一致。

> 為什麼是 `.local`：email 的網域部分一定要有一個點，`@cchouse` 這種
> 沒有點的寫法會被 Supabase 的驗證擋掉。`.local` 是保留給內部網路的
> 後綴，永遠不會跟真實網域撞到 —— 不像 `cchouse.com` 可能是別人的站。
>
> ⚠️ 這個字串一旦開始建帳號就不好改（每個 auth 使用者都要重建）。

### Excel 匯入要產出對照表

秘書上傳名單後，除了建帳號，還要能下載一份對照表，欄位：

| 編號 | 姓名 | 梯次 | 小組 | 內部 email | 初始密碼 |
|---|---|---|---|---|---|
| 5-002 | 王小明 | 第五梯 | 衝鋒組 | 5-002@cchouse.local | （隨機產生） |

初始密碼改成**隨機產生**，不再是全部 `1234`。對照表可下載成 Excel，
發給學員之後請他們自行修改。

## 個資政策（已確認）

- **保存期限：永久。**
- **離職／結訓**：`profiles.status` 改成 `archived`，資料全部留著，
  只是不再出現在名單與報表裡；同時提供「匯出這個人的完整資料」做備份。
- **客戶個資**（`clients` 表的姓名、電話）：預設一樣永久保存。但客戶本人
  依個資法有權要求刪除，所以 `clients` 留了 `anonymized_at` 欄位 ——
  要處理時把 `name`/`phone`/`note` 清空、填上時間即可，溫度與狀態等
  統計數字不受影響，報表不會因此變動。

## 怎麼裝

1. 到 https://supabase.com 建一個新專案（區域選 **Northeast Asia (Tokyo)**，離台灣最近）。
2. 左側 **SQL Editor** → 貼上 `01_schema.sql` 整份 → Run。
3. 再貼 `02_rls.sql` 整份 → Run。
4. **Authentication → Providers → Email**：把 **Confirm email 關掉**
   （內部 email 收不到信，開著會卡住所有人無法登入）。
5. 左側 **Project Settings → API**，把這兩個值給我：
   - `Project URL`
   - `anon public` key
   （這兩個是公開可用的。**`service_role` key 千萬不要給任何人，也不要放進前端。**）

## 接下來的階段

| 階段 | 內容 | 狀態 |
|---|---|---|
| 1 | 資料表設計 ＋ RLS | ✅ 這個資料夾 |
| 2 | 真正的帳號驗證（編號登入、後台重設密碼） | 等 Supabase 專案建好 |
| 3 | 先把「我的案件」一個模組端到端搬通，驗證模式 | |
| 4 | 其餘模組逐一搬：報表、排班、專區貼文、課程 | |
| 5 | 檔案上傳改走 Storage | |
| 6 | 清空示範資料，用真實名單重建；備份機制 | |

**第 3 階段是關鍵**：先把一個模組做完做對，模式確定了其餘才是重複勞動。
中途若發現架構不對，損失只有一個模組。

## 資料表對照

原型的 `localStorage` 單一 JSON 拆成這些表：

| 原型 | 資料表 |
|---|---|
| `users[]` | `profiles`（＋ `auth.users` 管密碼） |
| `cohorts[]`、users 上的 `groupName`/`leaderId` | `cohorts`、`groups` |
| `listings[]` | `listings` |
| `listing.stats{週:{v,b,s}}` | `listing_stats` |
| `listing.clients[]` | `clients` ← 第三人個資 |
| `listing.feedback[]` | `listing_feedback` |
| `posts[]`、`.replies`、`.interest` | `posts`、`post_replies`、`post_interest` |
| `shifts[]` | `shifts` |
| `courses[]`、`attend{}`、`reviewed{}` | `courses`、`course_assets`、`attendance`、`course_reviewed` |
| `library[]` | `course_assets`（`course_id` 為 null） |
| `settings{}` | `settings` |
| IndexedDB 裡的檔案 | Supabase Storage |
