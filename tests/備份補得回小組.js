/* 備份要救得回「分組」。
   2026-12-29 秘書分好一整梯的組之後，同步剛好是停掉的狀態，那批分組只留在
   他那台電腦；後台的「備份補回來」當時只涵蓋案件、排班、貼文、日誌、課程報名
   —— 分組完全不在範圍內。這份測試盯著它不要再掉出去。

   規則（這幾條都是血換來的，改壞任何一條都是在重演同一件事）：
     1. 只補「現在沒有組」的人
     2. 已經有組的不動 —— 拿舊備份去蓋，等於把後來的調動整批洗掉
     3. _ungroup（院長真的把人設成未分組）不可以被備份覆寫回去
     4. 示範資料的人不補（示範帳號的編號跟真人一模一樣，只能靠 _demo 認）
     5. 換過梯次的不補
     6. 先補組長、再補組員 —— 順序顛倒組員會掛到空的
     7. 組長已經離院或已經不是組長，那個組員就補不回去（不能掛空） */
const fs = require('fs'), path = require('path');
const SRC = p => fs.readFileSync(path.join(__dirname, '..', 'src', p), 'utf8');

/* 從原始碼抽出真正要測的那幾段，不另外抄一份 */
const admin = SRC('admin.js');
const grab = (re, what) => { const m = re.exec(admin); if (!m) throw new Error('抽不到：' + what); return m[0]; };
const fnBakInfo = grab(/function bakInfo\(\) \{[\s\S]*?\n\}/, 'bakInfo');
const fnBakOne = grab(/function bakOne\(key\) \{[\s\S]*?\n\}/, 'bakOne');
const fnRestore = grab(/ACT\.bakRestore = async \(\) => \{[\s\S]*?\n\};/, 'ACT.bakRestore');

let pass = 0, fail = 0;
const 世界 = (名, fn) => {
  try { fn(); console.log('  ✓ ' + 名); pass++; }
  catch (e) { console.log('  ✗ ' + 名 + '\n      ' + (e && e.message)); fail++; }
};
const eq = (got, want, what) => {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) throw new Error(`${what || ''} 期望 ${b}，得到 ${a}`);
};

/* ---- 替身：只給被測程式真正用到的那些東西 ---- */
function build(users, bakUsers) {
  const store = {};
  const DB = { users, listings: [], shifts: [], posts: [], lic: [], intern: { logs: {} } };
  const IX = { u: new Map(users.map(u => [u.id, u])) };
  const unplanned = [];
  const env = {
    DB, IX, localStorage: { getItem: k => store[k] || null },
    isStu: u => u && u.role === 'student',
    uName: id => (IX.u.get(id) || {}).name || id,
    unplan: (co, g) => unplanned.push(co + '/' + g),
    save: () => {}, render: () => {}, toast: () => {},
    askConfirm: async () => true,
    SYNC: { undrop: () => {} },
    ACT: {},
  };
  store['shizhan-bak-rich-v1'] = JSON.stringify({ at: '2026-12-28T10:00:00Z', why: '測試', db: { users: bakUsers } });
  const names = Object.keys(env);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = new AsyncFunction(...names, `
    ${fnBakInfo}
    ${fnBakOne}
    ${fnRestore}
    return { bakOne, bakRestore: ACT.bakRestore };
  `);
  return run(...names.map(k => env[k])).then(api => ({ ...api, DB, IX, unplanned, env }));
}
const stu = (id, name, extra) => Object.assign({ id, name, role: 'student', cohort: 'c1' }, extra || {});

(async () => {
  console.log('\n備份補得回小組\n');

  /* --- 1. 最基本：雲端把人洗成未分組，備份補得回來 --- */
  {
    const w = await build(
      [stu('1-005', '張宏棋'), stu('1-006', '陳玟愷'), stu('1-008', '陳彥瑋')],
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-006', '陳玟愷', { leaderId: '1-005' }),
       stu('1-008', '陳彥瑋', { leaderId: '1-005' })]
    );
    const b = w.bakOne('shizhan-bak-rich-v1');
    世界('算得出有 3 個人沒有小組', () => eq(b.miss.groups.length, 3));
    世界('n 有把小組算進去', () => eq(b.n, 3));
    await w.bakRestore();
    世界('組長補回來了', () => eq([w.IX.u.get('1-005').isLeader, w.IX.u.get('1-005').groupName, w.IX.u.get('1-005').leaderId], [true, '宏棋組', '1-005']));
    世界('組員都掛回組長身上', () => eq([w.IX.u.get('1-006').leaderId, w.IX.u.get('1-008').leaderId], ['1-005', '1-005']));
    世界('組名從待建清單移除', () => eq(w.unplanned, ['c1/宏棋組']));
  }

  /* --- 2. 現在已經有組的人，不可以被舊備份蓋掉 --- */
  {
    const w = await build(
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-010', '陳湘榆', { isLeader: true, groupName: '湘榆組', leaderId: '1-010' }),
       stu('1-006', '陳玟愷', { leaderId: '1-010' })],            // 後來調到湘榆組
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-010', '陳湘榆', { isLeader: true, groupName: '湘榆組', leaderId: '1-010' }),
       stu('1-006', '陳玟愷', { leaderId: '1-005' })]             // 備份裡還在宏棋組
    );
    世界('每個人都有組，就沒有東西要補', () => eq(w.bakOne('shizhan-bak-rich-v1').miss.groups, []));
    await w.bakRestore();
    世界('後來的調動沒有被舊備份洗掉', () => eq(w.IX.u.get('1-006').leaderId, '1-010'));
  }

  /* --- 3. 院長刻意設成未分組，不可以被備份還原回去 --- */
  {
    const w = await build(
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-006', '陳玟愷', { leaderId: null, _ungroup: true })],
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-006', '陳玟愷', { leaderId: '1-005' })]
    );
    世界('有 _ungroup 旗標就不算「少了」', () => eq(w.bakOne('shizhan-bak-rich-v1').miss.groups, []));
    await w.bakRestore();
    世界('院長的決定還在', () => eq(w.IX.u.get('1-006').leaderId, null));
  }

  /* --- 4. 示範資料不補（示範帳號的編號跟真人一樣） --- */
  {
    const w = await build(
      [stu('1-006', '陳玟愷')],
      [stu('1-005', '假組長', { isLeader: true, groupName: '假組', leaderId: '1-005', _demo: 1 }),
       stu('1-006', '假的玟愷', { leaderId: '1-005', _demo: 1 })]
    );
    世界('示範資料一筆都不補', () => eq(w.bakOne('shizhan-bak-rich-v1').miss.groups, []));
  }

  /* --- 5. 換過梯次就不是同一組的事 --- */
  {
    const w = await build(
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-006', '陳玟愷', { cohort: 'c2' })],
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-006', '陳玟愷', { cohort: 'c1', leaderId: '1-005' })]
    );
    世界('換梯次的人不補', () => eq(w.bakOne('shizhan-bak-rich-v1').miss.groups.map(x => x.uid), []));
  }

  /* --- 6. 順序：組員排在組長前面也要掛得上 --- */
  {
    const w = await build(
      [stu('1-006', '陳玟愷'), stu('1-005', '張宏棋')],
      [stu('1-006', '陳玟愷', { leaderId: '1-005' }),                                   // 組員先出現
       stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' })]
    );
    await w.bakRestore();
    世界('組員還是掛到組長身上，沒有掛空', () => eq(w.IX.u.get('1-006').leaderId, '1-005'));
  }

  /* --- 7. 組長已經離院，組員補不回去（不能掛一個不存在的人） --- */
  {
    const w = await build(
      [stu('1-006', '陳玟愷')],
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-006', '陳玟愷', { leaderId: '1-005' })]
    );
    await w.bakRestore();
    世界('組長不在了就不掛空', () => eq(w.IX.u.get('1-006').leaderId, undefined));
  }

  /* --- 8. 組長還在但已經不是組長了，也不掛 --- */
  {
    const w = await build(
      [stu('1-005', '張宏棋', { isLeader: false, leaderId: '1-010' }),
       stu('1-010', '陳湘榆', { isLeader: true, groupName: '湘榆組', leaderId: '1-010' }),
       stu('1-006', '陳玟愷')],
      [stu('1-005', '張宏棋', { isLeader: true, groupName: '宏棋組', leaderId: '1-005' }),
       stu('1-006', '陳玟愷', { leaderId: '1-005' })]
    );
    await w.bakRestore();
    世界('卸任的組長身上不會被掛組員', () => eq(w.IX.u.get('1-006').leaderId, undefined));
  }

  /* --- 9. 幹部不是學員，不碰 --- */
  {
    const w = await build(
      [{ id: 'S001', name: '秘書', role: 'secretary' }],
      [{ id: 'S001', name: '秘書', role: 'secretary', leaderId: '1-005' }]
    );
    世界('幹部不算在分組裡', () => eq(w.bakOne('shizhan-bak-rich-v1').miss.groups, []));
  }

  console.log(`\n${pass} 項通過，${fail} 項失敗\n`);
  process.exit(fail ? 1 : 0);
})();
