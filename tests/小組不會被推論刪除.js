const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'sync.js'), 'utf8');

// 把真正的 wantGid 從 sync.js 抽出來測，不要另外抄一份（抄的那份永遠會跟本尊走散）
const m = src.match(/const wantGid = u => \{[\s\S]*?\n    \};/);
if (!m) { console.error('抽不出 wantGid'); process.exit(1); }

// 情境：第一梯有「柏紅組」，組長 1-003，組員 1-001。
const gid = new Map([['1\u0000柏紅組', 'G-UUID']]);
const leaderGroupName = new Map([['1-003', '柏紅組']]);
let wantGid; eval(m[0].replace('const wantGid =', 'wantGid ='));

const U = o => Object.assign({ cohort: '1', _gid: null }, o);
const rows = [
  ['組長本人，組名在',
    wantGid(U({ id: '1-003', isLeader: true, groupName: '柏紅組' })), 'G-UUID'],
  ['組員，組長的組名在',
    wantGid(U({ id: '1-001', leaderId: '1-003' })), 'G-UUID'],

  // ↓ 這三個是會毀資料的那一類：本機看不到組，但雲端有
  ['組員，組長的組名掉了（雲端仍有組）→ 必須維持原狀',
    wantGid(U({ id: '1-001', leaderId: '1-009', _gid: 'G-UUID' })), undefined],
  ['組員，連 leaderId 都掉了（雲端仍有組）→ 必須維持原狀',
    wantGid(U({ id: '1-001', _gid: 'G-UUID' })), undefined],
  ['組長，組名掉了（雲端仍有組）→ 必須維持原狀',
    wantGid(U({ id: '1-003', isLeader: true, _gid: 'G-UUID' })), undefined],
  ['小組還沒建好（查不到 id）→ 必須維持原狀',
    wantGid(U({ id: '1-002', leaderId: '1-003', cohort: '9', _gid: 'G-UUID' })), undefined],
  ['沒有梯次 → 必須維持原狀',
    wantGid(U({ id: '1-004', isLeader: true, groupName: '柏紅組', cohort: null, _gid: 'G-UUID' })), undefined],

  // ↓ 明確意圖，這時候才准清空
  ['院長把他選成「未分組」→ 才准寫 null',
    wantGid(U({ id: '1-001', _ungroup: true, _gid: 'G-UUID' })), null],
  ['取消組長，組員被標記未分組 → 才准寫 null',
    wantGid(U({ id: '1-006', _ungroup: true, _gid: 'G-UUID' })), null],
];

let bad = 0;
rows.forEach(r => {
  const ok = r[1] === r[2];
  if (!ok) bad++;
  console.log((ok ? '✓ ' : '✗ ') + r[0] + '　→ ' + String(r[1]) + '（應為 ' + String(r[2]) + '）');
});
console.log(bad ? '\n' + bad + ' 項不符' : '\n九項全對');
process.exit(bad ? 1 : 0);
