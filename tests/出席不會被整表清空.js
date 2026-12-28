/* 出席原本是「整表先刪光，再把本機這一份整批寫回去」。
   刪是先做的 —— 本機這一刻少看到什麼（編號對照表沒建好、拉雲端拉到一半失敗），
   刪已經生效，寫回去的卻是殘缺的那一份，全院出席一次歸零。
   這支測試把 sync.js 裡真正的那段抽出來跑，確認它只動真的改過的那幾格。 */
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'sync.js'), 'utf8');

const blk = src.match(/\n(    if \(amAdmin && JSON\.stringify\(prev\.attend\)[\s\S]*?\n    \}\n)/);
if (!blk) { console.error('抽不出出席那段程式'); process.exit(1); }

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

async function run({ prevAttend, nowAttend, known }) {
  const N2U = new Map(known.map(n => [n, 'u' + n]));
  const calls = { wiped: false, upsert: [], del: [] };
  const c = {
    from(t) {
      return {
        delete() {
          const f = { _eq: {}, eq(k, v) { this._eq[k] = v; return this; },
            neq() { calls.wiped = true; return Promise.resolve({ error: null }); },
            then(r) { calls.del.push(this._eq); return Promise.resolve({ error: null }).then(r); } };
          return f;
        },
        insert(rows) { calls.upsert.push(...rows); return Promise.resolve({ error: null }); },
        upsert(rows) { calls.upsert.push(...rows); return Promise.resolve({ error: null }); },
      };
    },
  };
  await new AsyncFunction('amAdmin', 'prev', 'now', 'N2U', 'c', blk[1])
    (true, { attend: prevAttend }, { attend: nowAttend }, N2U, c);
  return calls;
}

const S = o => JSON.stringify(o);

(async () => {
  const cases = [
    ['改了一個人的出席 → 只寫那一格，不刪別人',
      { prevAttend: { C1: { '1-001': 'ok', '1-005': 'ok' } },
        nowAttend:  { C1: { '1-001': 'late', '1-005': 'ok' } },
        known: ['1-001', '1-005'] },
      k => !k.wiped && k.del.length === 0 && S(k.upsert) === S([{ course_id: 'C1', user_id: 'u1-001', status: 'late' }])],

    ['真的把一格改成空白 → 只刪那一格',
      { prevAttend: { C1: { '1-001': 'ok', '1-005': 'ok' } },
        nowAttend:  { C1: { '1-005': 'ok' } },
        known: ['1-001', '1-005'] },
      k => !k.wiped && k.upsert.length === 0
        && S(k.del) === S([{ course_id: 'C1', user_id: 'u1-001' }])],

    // ↓ 這兩個是會把全院出席清掉的那一類
    ['本機整份出席都看不到 → 一格都不准刪',
      { prevAttend: { C1: { '1-001': 'ok', '1-005': 'ok' }, C2: { '1-007': 'ok' } },
        nowAttend:  {},
        known: [] },
      k => !k.wiped && k.del.length === 0 && k.upsert.length === 0],

    ['編號對照表還沒建好 → 不准刪那些對不出帳號的人',
      { prevAttend: { C1: { '1-001': 'ok', '1-005': 'ok' } },
        nowAttend:  { C1: { '1-005': 'ok' } },
        known: ['1-005'] },
      k => !k.wiped && k.del.length === 0 && k.upsert.length === 0],
  ];

  let bad = 0;
  for (const [name, input, ok] of cases) {
    const got = await run(input);
    const pass = ok(got);
    if (!pass) { bad++; }
    console.log(`${pass ? '✓' : '✗'} ${name}`);
    if (!pass) console.log('    拿到 ' + S(got));
  }
  console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
  process.exit(bad ? 1 : 0);
})();
