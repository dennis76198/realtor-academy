/* 營業員課程這一頁要回答「現在可以報哪一場」。考完的場次要收進月份子夾，
   不然一年累積幾十場，正在開放報名的那幾場會被淹掉。
   把 vLic 裡真正的分組那段抽出來跑。 */
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'hr.js'), 'utf8');

const m = src.match(/\n(  const live = ss\.filter[\s\S]*?\n  \}\);\n)/);
if (!m) { console.error('抽不出分組那段'); process.exit(1); }

function group(ss, today) {
  const licEndS = s => s.examDate || ((s.dates || []).slice().sort().pop() || s.date || '');
  const licOver = s => { const e = licEndS(s); return !!e && e < today; };
  let live, over, mons;
  const body = m[1] + '\nreturn { live, over, mons };';
  return new Function('ss', 'licEndS', 'licOver', body.replace(/const (live|over|mons)/g, 'var $1'))
    (ss, licEndS, licOver);
}

const S = o => JSON.stringify(o);
const rows = [];
const t = (n, ok, extra) => rows.push([n, ok, extra]);

const ss = [
  { id: 'a', date: '2026-11-09', dates: ['2026-11-09'], examDate: '2026-11-16' },
  { id: 'b', date: '2026-11-23', dates: ['2026-11-23'], examDate: '2026-12-03' },
  { id: 'c', date: '2026-12-01', dates: ['2026-12-01'], examDate: '2026-12-07' },
  { id: 'd', date: '2027-01-05', dates: ['2027-01-05'], examDate: '2027-01-12' },
  { id: 'e', date: '2027-02-02', dates: ['2027-02-02'], examDate: '' },   // 考試未定
];

let r = group(ss, '2026-12-28');
t('尚未考完的留在上面', S(r.live.map(x => x.id)) === S(['d', 'e']), S(r.live.map(x => x.id)));
t('考完的收起來', S(r.over.map(x => x.id)) === S(['c', 'b', 'a']), S(r.over.map(x => x.id)));
t('照月份分夾，新的在前',
  S(r.mons.map(x => x.m + ':' + x.list.map(y => y.id).join(''))) === S(['2026-12:cb', '2026-11:a']),
  S(r.mons.map(x => x.m + ':' + x.list.map(y => y.id).join(''))));

// 考試日期是「今天」的場次還沒過
r = group(ss, '2026-12-07');
t('考試就在今天 → 還算進行中', r.live.some(x => x.id === 'c'), S(r.live.map(x => x.id)));

// 考試未定時，用最後一天上課日判斷 —— 課都上完了就算結束
r = group(ss, '2027-01-01');
t('考試未定、課還沒上 → 留在上面', r.live.some(x => x.id === 'e'), S(r.live.map(x => x.id)));
r = group(ss, '2030-01-01');
t('考試未定、課早就上完 → 收起來', r.over.some(x => x.id === 'e'), S(r.over.map(x => x.id)));
t('考試未定的場次照上課日分到正確月份',
  r.mons.some(x => x.m === '2027-02' && x.list.some(y => y.id === 'e')),
  S(r.mons.map(x => x.m)));

let bad = 0;
rows.forEach(([n, ok, extra]) => {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${n}`);
  if (!ok) console.log('    拿到 ' + extra);
});
console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
process.exit(bad ? 1 : 0);
