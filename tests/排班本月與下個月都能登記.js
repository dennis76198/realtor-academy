/* 排班：學員可以自己排本月（今天以後）與下個月（每月截止日之前）。
   程式碼直接從 src/core.js、src/shifts.js 抽出來跑，不另外抄一份。 */
const fs = require('fs');
const path = require('path');
const core = fs.readFileSync(path.join(__dirname, '../src/core.js'), 'utf8');
const shifts = fs.readFileSync(path.join(__dirname, '../src/shifts.js'), 'utf8');
const grab = (src, re) => { const m = src.match(re); if (!m) throw new Error('抽不到：' + re); return m[0]; };

const code = [
  grab(core, /^const NEXT_MONTH = \(\(\) => \{.*$/m),
  grab(shifts, /^function shiftCutoffDay\(\) \{[\s\S]*?^\}$/m),
  grab(shifts, /^function shiftCutoffDate\(mk\) \{.*$/m),
  grab(shifts, /^const nextMonthOpen = .*$/m),
  grab(shifts, /^const shiftOpenM = .*$/m),
  grab(shifts, /^const touchErr = [\s\S]*?今天以後的班`;$/m),
  grab(shifts, /^function canTouchShift\(uidv, date\) \{[\s\S]*?^\}$/m),
].join('\n');

const pad = n => String(n).padStart(2, '0');
const monthDays = mk => { const [y, m] = mk.split('-').map(Number); const o = []; for (let d = 1; new Date(y, m - 1, d).getMonth() === m - 1; d++) o.push(`${y}-${pad(m)}-${pad(d)}`); return o; };

/* 今天是 today、設定是 cfg 時，把那一組函式做出來 */
function 世界(today, cfg, me = { role: 'student', id: 'u1' }) {
  const CUR_MONTH = today.slice(0, 7);
  const env = {
    CUR_MONTH, TODAY_S: today, pad, monthDays,
    DB: { settings: { shift: cfg } },
    ME: me,
    can: (_, k) => k === 'admin' && (me.role === 'dean' || me.role === 'secretary'),
    isStu: u => u.role === 'student',
    mLabel: mk => mk,
    md: d => d,
  };
  const names = Object.keys(env);
  const out = {};
  new Function(...names, 'out', code + '\nObject.assign(out, { NEXT_MONTH, shiftCutoffDay, shiftCutoffDate, nextMonthOpen, shiftOpenM, touchErr, canTouchShift });')
    (...names.map(k => env[k]), out);
  return out;
}

let bad = 0;
const t = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log((ok ? '✅' : '❌') + ' ' + name + (ok ? '' : `\n   得到 ${JSON.stringify(got)}\n   應該 ${JSON.stringify(want)}`));
};

/* 截圖上的實況：今天 2026-12-29，設定還是舊版留下的 month/deadline */
{
  const w = 世界('2026-12-29', { month: '2026-12', deadline: '2026-12-31' });
  t('舊設定沒有 cutoff，就從舊的截止日期取「號」', w.shiftCutoffDay(), 31);
  t('學員排得動本月今天以後的班', w.canTouchShift('u1', '2026-12-30'), true);
  t('學員排得動下個月的班（這就是原本做不到的事）', w.canTouchShift('u1', '2027-01-15'), true);
  t('學員排不動昨天的班', w.canTouchShift('u1', '2026-12-28'), false);
  t('學員排不動下下個月的班', w.canTouchShift('u1', '2027-02-02'), false);
  t('學員排不動別人的班', w.canTouchShift('u9', '2027-01-15'), false);
}

/* 每月 25 號截止：25 號當天還能排下個月，26 號就不行了 */
{
  const a = 世界('2027-03-25', { cutoff: 25 });
  t('截止日當天還能排下個月', a.canTouchShift('u1', '2027-04-10'), true);
  const b = 世界('2027-03-26', { cutoff: 25 });
  t('過了截止日，下個月就定稿', b.canTouchShift('u1', '2027-04-10'), false);
  t('但本月今天以後照樣排得動 —— 班還沒上，臨時調整本來就該自己來', b.canTouchShift('u1', '2027-03-31'), true);
  t('被擋下來時，訊息要講得出截止在哪一天', /已於 2027-03-25 截止/.test(b.touchErr('2027-04-10')), true);
  t('排到過去的日子，訊息不會講成「已截止」', b.touchErr('2027-03-01'), '過去的班不能再改，要異動請找秘書');
}

/* 二月沒有 31 號 */
{
  const w = 世界('2027-02-28', { cutoff: 31 });
  t('二月的截止日收到最後一天', w.shiftCutoffDate('2027-02'), '2027-02-28');
  t('設 31 號等於整個二月都能排三月', w.canTouchShift('u1', '2027-03-05'), true);
}

/* 跨年 */
{
  const w = 世界('2026-12-29', { cutoff: 31 });
  t('十二月的下個月是隔年一月', w.NEXT_MONTH, '2027-01');
  t('下個月是否開放，看的是本月的截止日', w.nextMonthOpen(), true);
}

/* 幹部不受限 */
{
  const w = 世界('2027-03-26', { cutoff: 25 }, { role: 'secretary', id: 'S001' });
  t('秘書可以代排任何人、任何月份', [w.canTouchShift('u1', '2027-04-10'), w.canTouchShift('u1', '2020-01-01')], [true, true]);
}

/* 設定壞掉也要有合理的預設，不可以整個鎖住 */
{
  for (const cfg of [{}, { cutoff: 0 }, { cutoff: 99 }, { cutoff: 'abc' }, { deadline: '壞掉的值' }]) {
    const w = 世界('2027-03-10', cfg);
    if (w.shiftCutoffDay() !== 31 || !w.canTouchShift('u1', '2027-04-01')) {
      bad++; console.log('❌ 設定是 ' + JSON.stringify(cfg) + ' 時應該退回「每月 31 號」而不是把人鎖住');
    }
  }
  t('設定缺漏或壞掉時退回每月 31 號，不會把所有人鎖在外面', true, true);
}

console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
process.exit(bad ? 1 : 0);
