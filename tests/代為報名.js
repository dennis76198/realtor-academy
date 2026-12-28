/* 秘書代為報名。報名名單被同步刪光之後，至少要能把「誰報了哪一場」填回去。
   這支測試把 hr.js 裡真正的 FORMS.licAddPpl 抽出來跑。 */
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'hr.js'), 'utf8');

const m = src.match(/FORMS\.licAddPpl = f => \{[\s\S]*?\n\};/);
if (!m) { console.error('抽不出 FORMS.licAddPpl'); process.exit(1); }

const rows = [];
const t = (name, ok, extra) => { rows.push([name, ok, extra]); };

function run({ signups, cap, checked }) {
  const DB = { lic: [{ id: 'S1', title: '桃園場', signups: signups.slice(), cap, dates: ['2027-01-05'] }] };
  const undropped = [];
  const toasts = [];
  const env = {
    DB,
    FORMS: {},
    studentsOf: () => ['1-001', '1-005', '1-007'].map(id => ({ id, name: '學員' + id })),
    SYNC: { undrop: (k, id) => undropped.push(k + ':' + id) },
    save() {}, closeModal() {}, render() {},
    toast: s => toasts.push(s),
    licDays: () => '1/5',
  };
  // eslint-disable-next-line no-new-func
  new Function(...Object.keys(env), m[0] + '\nreturn FORMS;')(...Object.values(env));
  const f = { id: { value: 'S1' } };
  checked.forEach(id => { f['u-' + id] = { checked: true }; });
  env.FORMS.licAddPpl(f);
  return { signups: DB.lic[0].signups, undropped, toasts };
}

const S = o => JSON.stringify(o);

let r = run({ signups: [], cap: 0, checked: ['1-001', '1-007'] });
t('勾兩個人 → 兩個都進名單', S(r.signups) === S(['1-001', '1-007']), S(r.signups));
t('同時作廢舊的取消意圖',
  S(r.undropped) === S(['signups:S1\u00001-001', 'signups:S1\u00001-007']), S(r.undropped));

r = run({ signups: ['1-005'], cap: 0, checked: ['1-005', '1-001'] });
t('已經在名單上的人不會重複', S(r.signups) === S(['1-005', '1-001']), S(r.signups));

r = run({ signups: [], cap: 0, checked: [] });
t('一個都沒勾 → 不動名單，給提示',
  S(r.signups) === S([]) && r.toasts.some(x => x.includes('還沒有勾選')), S(r.toasts));

r = run({ signups: ['1-005'], cap: 2, checked: ['1-001', '1-007'] });
t('超過名額 → 照樣加進去，但要出聲',
  S(r.signups) === S(['1-005', '1-001', '1-007']) && r.toasts.some(x => x.includes('超過名額')),
  S(r.toasts));

let bad = 0;
rows.forEach(([n, ok, extra]) => {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${n}`);
  if (!ok) console.log('    拿到 ' + extra);
});
console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
process.exit(bad ? 1 : 0);
