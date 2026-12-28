/* 營業員課程的報名名單一次整批消失（2026-12-28）。
   原因：推送時用「上次快照有、現在沒有」推論成取消報名，然後真的去刪雲端那一列。
   本機看不到報名有太多無辜的原因（拉雲端失敗、編號對照表還沒建好、profiles 沒讀到），
   每一個都會害整場的報名被刪掉。
   這支測試把 sync.js 裡真正的那段程式抽出來跑，不另外抄一份。 */
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'sync.js'), 'utf8');

const sgOfM = src.match(/^ *const sgOf = k => .*$/m);
const blk = src.match(/\n(    for \(const s of now\.lic\) \{[\s\S]*?const removed = kicked[^\n]*\n)/);
if (!sgOfM || !blk) { console.error('抽不出報名那段程式'); process.exit(1); }

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

/* 跑一次真正的那段程式，回報它打算對雲端做什麼 */
async function run({ prevSignups, nowSignups, gone, role }) {
  const SYNC = { gone: { signups: new Set(gone) }, saveGone() {} };
  const N2U = new Map([['1-001', 'u1'], ['1-005', 'u5'], ['1-007', 'u7']]);
  const amAdmin = role !== 'student';
  const myId = role === 'student' ? '1-001' : 'A001';
  const prev = { lic: [{ id: 'S1', signups: prevSignups }] };
  const now  = { lic: [{ id: 'S1', signups: nowSignups }] };
  const out = { added: [], removed: [] };
  const body = sgOfM[0] + '\n' + blk[1] + 'out.added = added; out.removed = removed;\n}';
  await new AsyncFunction('SYNC', 'N2U', 'amAdmin', 'myId', 'prev', 'now', 'out', body)
    (SYNC, N2U, amAdmin, myId, prev, now, out);
  return out;
}

const K = (sid, n) => sid + '\u0000' + n;
const eq = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());

(async () => {
  const cases = [
    ['報名名單完全沒動 → 什麼都不做',
      { prevSignups: ['1-001', '1-005'], nowSignups: ['1-001', '1-005'], gone: [], role: 'dean' },
      { added: [], removed: [] }],

    ['秘書按了取消報名 → 真的刪掉那一列',
      { prevSignups: ['1-001', '1-005'], nowSignups: ['1-005'], gone: [K('S1', '1-001')], role: 'dean' },
      { added: [], removed: ['u1'] }],

    ['有人新報名 → 推上去',
      { prevSignups: ['1-005'], nowSignups: ['1-005', '1-007'], gone: [], role: 'dean' },
      { added: ['u7'], removed: [] }],

    // ↓ 下面這五個就是毀掉名單的那一類：本機看不到，但沒有人按過取消
    ['本機整批看不到報名（拉雲端失敗）→ 一個都不准刪',
      { prevSignups: ['1-001', '1-005', '1-007'], nowSignups: [], gone: [], role: 'dean' },
      { added: [], removed: [] }],

    ['對照表沒建好，少掉一個人 → 不准刪',
      { prevSignups: ['1-001', '1-005'], nowSignups: ['1-005'], gone: [], role: 'dean' },
      { added: [], removed: [] }],

    ['學員自己的那一列本機掉了 → 不准刪',
      { prevSignups: ['1-001', '1-005'], nowSignups: ['1-005'], gone: [], role: 'student' },
      { added: [], removed: [] }],

    ['取消過又重新報名 → 名單裡有他，就不要刪',
      { prevSignups: ['1-001'], nowSignups: ['1-001'], gone: [K('S1', '1-001')], role: 'dean' },
      { added: [], removed: [] }],

    ['別場的取消意圖不可以殺到這一場',
      { prevSignups: ['1-001', '1-005'], nowSignups: ['1-001', '1-005'], gone: [K('S9', '1-001')], role: 'dean' },
      { added: [], removed: [] }],

    ['學員不可以幫別人取消（RLS 會擋，整次同步陪葬）',
      { prevSignups: ['1-005'], nowSignups: [], gone: [K('S1', '1-005')], role: 'student' },
      { added: [], removed: [] }],
  ];

  let bad = 0;
  for (const [name, input, want] of cases) {
    const got = await run(input);
    const ok = eq(got.added, want.added) && eq(got.removed, want.removed);
    if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${name}`);
    if (!ok) console.log(`    要 ${JSON.stringify(want)}　拿到 ${JSON.stringify(got)}`);
  }
  console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
  process.exit(bad ? 1 : 0);
})();
