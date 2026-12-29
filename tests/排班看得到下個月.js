/* 排班登記的月份清單要含「下個月」，而且每一顆的註腳要講對。
   程式碼直接從 src/core.js、src/shifts.js 抽出來跑。 */
const fs = require('fs');
const path = require('path');
const core = fs.readFileSync(path.join(__dirname, '../src/core.js'), 'utf8');
const shifts = fs.readFileSync(path.join(__dirname, '../src/shifts.js'), 'utf8');
const grab = (src, re) => { const m = src.match(re); if (!m) throw new Error('抽不到：' + re); return m[0]; };

const nextExpr = grab(core, /^const NEXT_MONTH = \(\(\) => \{.*$/m).replace(/^const NEXT_MONTH = /, '').replace(/;$/, '');
const monthsLine = grab(shifts, /^ *const months = \[\.\.\.new Set\(\[S\.month, CUR_MONTH, NEXT_MONTH\]\)\]\.sort\(\);$/m);
const chipExpr = grab(shifts, /months\.map\(m => \[m, mLabel\(m\), [\s\S]*?\]\)/);
const whyShut = grab(shifts, /^ *const whyShut = \(\) =>[\s\S]*?`;$/m);

const pad = n => String(n).padStart(2, '0');
const nextOf = cur => new Function('CUR_MONTH', 'pad', 'return (' + nextExpr + ')')(cur, pad);
const monthsOf = (openM, cur) => new Function('S', 'CUR_MONTH', 'NEXT_MONTH', monthsLine + '\nreturn months;')({ month: openM }, cur, nextOf(cur));
const chipsOf = (openM, cur, isOpen) => new Function('months', 'S', 'CUR_MONTH', 'NEXT_MONTH', 'mLabel', 'shiftOpen', 'return ' + chipExpr)(
  monthsOf(openM, cur), { month: openM }, cur, nextOf(cur), m => m, () => isOpen);

let bad = 0;
const t = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log((ok ? '✅' : '❌') + ' ' + name + (ok ? '' : `\n   得到 ${JSON.stringify(got, null, 0)}\n   應該 ${JSON.stringify(want, null, 0)}`));
};

t('十二月的下個月是隔年一月', nextOf('2026-12'), '2027-01');
t('七月的下個月是八月（補零）', nextOf('2026-07'), '2026-08');
t('一月的下個月是二月', nextOf('2027-01'), '2027-02');

/* 截圖上的實況：今天 2026-12，開放登記的是 2026-12 */
t('十二月底看得到一月', monthsOf('2026-12', '2026-12'), ['2026-12', '2027-01']);
t('註腳：開放中的那個月寫「開放登記」、下個月寫「下個月」',
  chipsOf('2026-12', '2026-12', true), [['2026-12', '2026-12', '開放登記'], ['2027-01', '2027-01', '下個月']]);
t('截止之後，開放月份的註腳改寫「已截止」',
  chipsOf('2026-12', '2026-12', false).map(x => x[2]), ['已截止', '下個月']);

/* 秘書把開放月份切到一月之後：十二月還看得到（只能查看） */
t('開放月份切到一月，十二月仍然列得出來', monthsOf('2027-01', '2026-12'), ['2026-12', '2027-01']);
t('註腳：本月寫「本月」、開放中的一月寫「開放登記」',
  chipsOf('2027-01', '2026-12', true).map(x => x[2]), ['本月', '開放登記']);

/* 開放月份落在更前面（秘書早早就開了二月） */
t('開放月份比下個月還遠也不會漏掉任何一個', monthsOf('2027-02', '2026-12'), ['2026-12', '2027-01', '2027-02']);
t('註腳：本月、下個月、開放登記', chipsOf('2027-02', '2026-12', true).map(x => x[2]), ['本月', '下個月', '開放登記']);

/* 不能登記時的說明：要講得出「現在開放的是哪個月、該找誰」 */
const whyOf = (role, mk, openM) => new Function('can', 'ME', 'mk', 'S', 'mLabel', 'md',
  whyShut + '\nreturn whyShut();')(
  (_, k) => k === 'admin' && role === 'admin', {}, mk, { month: openM, deadline: '2026-12-31' },
  m => m, d => d);

t('學員看還沒開放的月份：說得出目前開放的是哪一個月',
  /還沒開放登記，目前開放的是2026-12/.test(whyOf('student', '2027-01', '2026-12')), true);
t('學員看還沒開放的月份：說得出要找誰',
  /請找秘書開放/.test(whyOf('student', '2027-01', '2026-12')), true);
t('學員看已經過去的月份：不會講成「還沒開放」',
  /只能查看，不能再修改/.test(whyOf('student', '2026-12', '2027-01')), true);
t('學員看開放中但已截止的月份：講截止日',
  /已於 2026-12-31 截止/.test(whyOf('student', '2026-12', '2026-12')), true);
t('幹部看任何月份：告訴他可以代排、以及去哪裡開放',
  /代排/.test(whyOf('admin', '2027-01', '2026-12')) && /排班設定/.test(whyOf('admin', '2027-01', '2026-12')), true);

console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
process.exit(bad ? 1 : 0);
