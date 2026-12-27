const fs = require('fs');
const FILE = process.argv[2] || require('path').join(__dirname, '..', 'src', 'sync.js');
const src = fs.readFileSync(FILE, 'utf8');

// 抽出 push 裡「改名 → 作廢過期刪除 → 真的刪除」那一整段真正的程式碼
const start = src.indexOf('      const curMap = new Map(cur.data.map');
const renameStart = src.indexOf('      /* 〇、先把登記過的改名套下去');
const endMark = "      if (SYNC.gone.groups.size) { SYNC.gone.groups.clear(); SYNC.saveGone(); }";
const end = src.indexOf(endMark);
if (start < 0 || end < 0) { console.error('抽不出小組刪除區塊'); process.exit(1); }
const block = src.slice(renameStart >= 0 ? renameStart : start, end + endMark.length);

async function run(scenario) {
  // 雲端現況：第一梯有「柏紅組」，底下掛著組員
  const server = [{ id: 'G1', cohort_id: '1', name: '柏紅組', leader_id: 'L-003' }];
  const deleted = [], renamed = [];
  const c = {
    from: () => ({
      update: v => ({ eq: (_, id) => { const g = server.find(x => x.id === id); if (g) { Object.assign(g, v); renamed.push(id); } return { error: null }; } }),
      delete: () => ({ eq: (_, id) => { const i = server.findIndex(x => x.id === id); if (i >= 0) { server.splice(i, 1); deleted.push(id); } return { error: null }; } }),
    }),
  };
  const key = g => g.cohort_id + '\u0000' + g.name;
  const cur = { data: server.map(g => ({ ...g })) };
  const SYNC = {
    gone: { groups: new Set(scenario.gone) },
    renames: scenario.renames || [],
    saveGone() {}, saveRenames() {},
  };
  const want = scenario.want;
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const fn = new AsyncFunction('c', 'key', 'cur', 'SYNC', 'want', block);
  await fn(c, key, cur, SYNC, want);
  return { server, deleted, renamed };
}

(async () => {
  const rows = [];

  // 情境 A：院長刪過「柏紅組」，登記簿還留著；現在又建了一個同名的回來。
  let r = await run({ gone: ['1\u0000柏紅組'], want: [{ cohort_id: '1', name: '柏紅組', leader: 'L-003' }] });
  rows.push(['重建同名的組，不該被舊的刪除意圖殺掉', r.deleted.length, 0]);
  rows.push(['  └ 雲端那一列還在', r.server.length, 1]);

  // 情境 B：院長真的要刪，現在的名冊也沒有這一組 → 該刪
  r = await run({ gone: ['1\u0000柏紅組'], want: [] });
  rows.push(['真的要刪的組，還是刪得掉', r.deleted.length, 1]);

  // 情境 C：沒有組長的組改名 → 要用 update，絕不能刪
  r = await run({ gone: [], renames: [{ co: '1', from: '柏紅組', to: '第一組' }], want: [{ cohort_id: '1', name: '第一組', leader: null }] });
  rows.push(['改名走 update，不刪除', r.deleted.length, 0]);
  rows.push(['  └ 名字真的改了', r.server[0] && r.server[0].name === '第一組' ? 1 : 0, 1]);
  rows.push(['  └ 還是同一列（組員的 group_id 不會斷）', r.server[0] && r.server[0].id === 'G1' ? 1 : 0, 1]);

  let bad = 0;
  rows.forEach(x => { const ok = x[1] === x[2]; if (!ok) bad++; console.log((ok ? '✓ ' : '✗ ') + x[0] + '　→ ' + x[1] + '（應為 ' + x[2] + '）'); });
  console.log(bad ? '\n' + bad + ' 項不符' : '\n全部符合');
  process.exit(bad ? 1 : 0);
})();
