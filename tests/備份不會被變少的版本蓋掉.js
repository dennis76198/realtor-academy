/* 2026-12-28。營業員課程的報名整批消失，想用本機備份救回來，才發現備份
   每次登入就覆寫一次 —— 唯一那份早就被「消失後的狀態」蓋掉了。
   資料出事通常過幾天才會被發現，那時候備份已經沒有價值。
   這支測試把 sync.js 裡真正的 bulk 與 backup 抽出來跑。 */
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'sync.js'), 'utf8');

const bulkM = src.match(/SYNC\.bulk = function \(db\) \{[\s\S]*?\n\};/);
const bakM  = src.match(/SYNC\.backup = function \(why\) \{[\s\S]*?\n\};/);
if (!bulkM || !bakM) { console.error('抽不出 bulk / backup'); process.exit(1); }

const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
};
const BAKK = 'shizhan-unsynced-bak';
const BAKRICH = 'shizhan-bak-rich-v1';
const SYNC = { snapshot: () => SYNC._db };
eval(bulkM[0] + '\n' + bakM[0]);

const db = (signups, posts) => ({
  users: [1, 2], listings: [], shifts: [], posts: new Array(posts).fill(0),
  courses: [], library: [], cohorts: [1], attend: {}, intern: {},
  lic: [{ id: 'S1', signups, reg: {} }],
});
const sg = k => {
  const r = JSON.parse(localStorage.getItem(k) || 'null');
  return r ? SYNC.bulk(r.db).signups : null;
};

const rows = [];
const t = (name, got, want) => { rows.push([name, got === want, got, want]); };

// 1. 第一次登入：兩格都存
SYNC._db = db(['1-001', '1-005', '1-007'], 3);
SYNC.backup('登入前');
t('第一次登入 → 最新那格有 3 筆報名', sg(BAKK), 3);
t('第一次登入 → 最多那格有 3 筆報名', sg(BAKRICH), 3);

// 2. 報名被清光之後又登入一次（就是這次出事的樣子）
SYNC._db = db(['1-005'], 3);
SYNC.backup('登入前');
t('出事後登入 → 最新那格跟著變成 1 筆', sg(BAKK), 1);
t('出事後登入 → 最多那格必須還是 3 筆', sg(BAKRICH), 3);

// 3. 再登入幾次也不准被蓋掉
SYNC._db = db([], 3);
SYNC.backup('登入前');
t('再登入一次 → 最多那格仍然是 3 筆', sg(BAKRICH), 3);

// 4. 資料真的長回來了，才可以覆寫
SYNC._db = db(['1-001', '1-005', '1-007', '1-009'], 4);
SYNC.backup('登入前');
t('資料長回來 → 最多那格更新成 4 筆', sg(BAKRICH), 4);

// 5. 只有一類變少也不覆寫（貼文少了）
SYNC._db = db(['1-001', '1-005', '1-007', '1-009', '1-010'], 1);
SYNC.backup('登入前');
t('報名變多但貼文變少 → 不覆寫', sg(BAKRICH), 4);

let bad = 0;
rows.forEach(([n, ok, got, want]) => {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${n}`);
  if (!ok) console.log(`    要 ${want}　拿到 ${got}`);
});
console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
process.exit(bad ? 1 : 0);
