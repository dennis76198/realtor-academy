/* 推送人員那一段，絕對不可以把「本機查不到的組」寫成空白。

   wantGid 本身早就守得好好的（tests/小組不會被推論刪除.js 在顧），
   毀掉資料的是它下游兩行的接縫：

       const gidNow = g === undefined ? (u._gid || null) : g;

   wantGid 才剛回了 undefined（本機查不到，不准動），`|| null` 就把它
   拆回 null。_gid 是上一次 pull 記下的雲端分組，那次 pull 要是剛好拉到
   已經被抹掉的狀態，_gid 就是 null —— 於是這台電腦把 null 再推上去，
   下一台再一次。2026-12-29 中午第一梯的分組就是這樣在雲端被抹掉第二次。

   所以這支測的不是某個函式，是那一段膠水本身 —— bug 就長在膠水上。 */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'sync.js'), 'utf8');

/* 從 sync.js 抽出「決定每個人 group_id」那整段，不另外抄一份 */
const m = src.match(/const prevById = new Map\(prev\.users[\s\S]*?const pushed = upd\.map\(x => x\.id\);/);
if (!m) { console.error('抽不出推送人員那一段'); process.exit(1); }
const BLOCK = m[0];
const mw = src.match(/const wantGid = u => \{[\s\S]*?\n    \};/);
if (!mw) { console.error('抽不出 wantGid'); process.exit(1); }

let pass = 0, fail = 0;
const 世界 = (名, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else fail++;
  console.log((ok ? '✓ ' : '✗ ') + 名 + '　→ ' + JSON.stringify(got) + '（應為 ' + JSON.stringify(want) + '）');
};

/* 跑一次推送，回傳「每個人被寫進去的 group_id」。
   cloud＝雲端 profiles 目前的 group_id，查不到的人不在這張表裡。 */
async function push(opt) {
  const users = opt.users, cloud = opt.cloud;
  const gid = new Map(Object.entries(opt.groups || { 'c1\u0000柏紅組': 'G-柏紅' }));
  let selected = null;
  const c = {
    from: function () {
      return {
        select: function () {
          return {
            in: function (col, ids) {
              selected = ids;
              const data = ids.filter(i => Object.prototype.hasOwnProperty.call(cloud, i)).map(i => ({ id: i, group_id: cloud[i] }));
              return Promise.resolve({ data: data, error: null });
            },
          };
        },
      };
    },
  };
  const env = {
    prev: { users: opt.prevUsers === undefined ? users.map(u => Object.assign({}, u)) : opt.prevUsers },
    now: { users: users },
    DB: { users: users },
    amAdmin: true, myUid: null, c: c, gid: gid,
    leaderGroupName: new Map(users.filter(u => u.isLeader && u.groupName).map(u => [u.id, u.groupName])),
  };
  const names = Object.keys(env);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const body = mw[0] + '\n' + BLOCK + '\n return { upd: upd, pushed: pushed };';
  const run = new AsyncFunction(...names, body);
  const out = await run(...names.map(k => env[k]));
  return {
    byNo: Object.fromEntries(out.upd.map(r => [r.student_no, r.group_id])),
    selected: selected,
    upd: out.upd,
  };
}

const U = o => Object.assign({ cohort: 'c1', _uuid: 'uuid-' + o.id }, o);

(async () => {
  console.log('\n分組不會被推成空白\n');

  /* ---- 1. 原本的災難：本機看不到組、_gid 也是空的 ---- */
  {
    // 1-001 在本機沒有 leaderId（這台的資料是舊的），_gid 空的，但雲端其實有組
    const u = U({ id: '1-001', name: '呂靜慧', role: 'student', _gid: null });
    const r = await push({ users: [u], prevUsers: [], cloud: { 'uuid-1-001': 'G-柏紅' } });
    世界('本機查不到組、_gid 空的，但雲端有 → 保留雲端的組', r.byNo['1-001'], 'G-柏紅');
    世界('  └ 有真的去雲端問過', r.selected, ['uuid-1-001']);
    世界('  └ _gid 跟著回正', u._gid, 'G-柏紅');
  }

  /* ---- 2. 雲端本來就沒有，那就是真的沒有 ---- */
  {
    const r = await push({ users: [U({ id: '2-001', name: '呂吟芳', role: 'student', _gid: null })], prevUsers: [], cloud: {} });
    世界('雲端本來就沒分組 → 維持空白', r.byNo['2-001'], null);
  }

  /* ---- 3. 本機看得到組，就照本機的寫（本機才是剛剛改過的那一份） ---- */
  {
    const users = [
      U({ id: '1-003', name: '李柏紅', role: 'student', isLeader: true, groupName: '柏紅組', leaderId: '1-003', _gid: null }),
      U({ id: '1-001', name: '呂靜慧', role: 'student', leaderId: '1-003', _gid: null }),
    ];
    const r = await push({ users: users, prevUsers: [], cloud: {} });
    世界('組長照本機寫', r.byNo['1-003'], 'G-柏紅');
    世界('組員照本機寫', r.byNo['1-001'], 'G-柏紅');
    世界('  └ 本機知道的人不必去問雲端', r.selected, null);
  }

  /* ---- 4. 院長真的把人設成未分組 → 這時候才准寫空白 ---- */
  {
    const r = await push({ users: [U({ id: '1-001', name: '呂靜慧', role: 'student', _ungroup: true, _gid: 'G-柏紅' })], prevUsers: [], cloud: { 'uuid-1-001': 'G-柏紅' } });
    世界('院長設成未分組 → 寫空白', r.byNo['1-001'], null);
  }

  /* ---- 5. 混在同一批裡：知道的照本機、不知道的保留雲端 ---- */
  {
    const users = [
      U({ id: '1-003', name: '李柏紅', role: 'student', isLeader: true, groupName: '柏紅組', leaderId: '1-003', _gid: null }),
      U({ id: '1-001', name: '呂靜慧', role: 'student', leaderId: '1-003', _gid: null }),   // 知道
      U({ id: '1-002', name: '吳佳紋', role: 'student', _gid: null }),                       // 不知道，雲端有
      U({ id: '1-004', name: '李秋敏', role: 'student', _ungroup: true, _gid: null }),       // 真的要清掉
    ];
    const r = await push({ users: users, prevUsers: [], cloud: { 'uuid-1-002': 'G-湘榆' } });
    世界('同一批混著也不會互相污染', r.byNo, { '1-003': 'G-柏紅', '1-001': 'G-柏紅', '1-002': 'G-湘榆', '1-004': null });
    世界('  └ 每一列都有 group_id 這個欄位（缺欄位 upsert 會炸）',
      r.upd.every(x => Object.prototype.hasOwnProperty.call(x, 'group_id')), true);
  }

  /* ---- 6. 本機沒有任何變動，就不該送 ---- */
  {
    const users = [U({ id: '1-001', name: '呂靜慧', role: 'student', _gid: 'G-柏紅', leaderId: '1-003' }),
      U({ id: '1-003', name: '李柏紅', role: 'student', isLeader: true, groupName: '柏紅組', leaderId: '1-003', _gid: 'G-柏紅' })];
    const r = await push({ users: users, cloud: {} });   // prevUsers 預設＝跟 now 一樣
    世界('沒改東西就不送', Object.keys(r.byNo), []);
  }

  /* ---- 7. 守門那行不可以再被 `|| null` 拆掉（看原始碼本身）----
     註解裡有引述那段舊寫法當案例，所以先把註解整個拿掉再看。 */
  {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    世界('程式碼裡沒有 `g === undefined ? (u._gid || null)` 這種寫法',
      /g === undefined \? \(u\._gid \|\| null\)/.test(code), false);
    世界('本機查不到組的時候，有去雲端讀現有的值',
      /from\('profiles'\)\s*\.select\('id, group_id'\)/.test(code), true);
  }

  console.log('\n' + pass + ' 項通過，' + fail + ' 項失敗\n');
  process.exit(fail ? 1 : 0);
})();
