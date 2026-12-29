/* 雲端拉失敗時，同步會被關掉（避免拿半份資料去蓋雲端）。
   關掉之後如果什麼都不做，使用者接下來做的每一件事都只留在本機，
   下一次重新整理就被雲端那份蓋掉 —— 秘書的分組就是這樣消失的。
   這支測試盯住重連的順序與「擋下來講清楚」這兩件事。
   程式碼直接從 src/sync.js 抽出來跑。 */
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../src/sync.js'), 'utf8');
const grab = re => { const m = src.match(re); if (!m) throw new Error('抽不到：' + re); return m[0]; };

const code = [
  grab(/^SYNC\.schedule = function \(\) \{[\s\S]*?^\};$/m),
  grab(/^SYNC\.reconnect = async function \(\) \{[\s\S]*?^\};$/m),
  grab(/^SYNC\.armRetry = function \(\) \{[\s\S]*?^\};$/m),
  grab(/^SYNC\.warnOffline = function \(\) \{[\s\S]*?^\};$/m),
].join('\n');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

/* 做一個替身 SYNC，把真的那四個方法裝上去 */
function mk(opts) {
  const log = [];
  const SYNC = {
    on: opts.on, state: opts.state || 'ok', msg: opts.msg || '連不上雲端',
    _warned: false, _retryN: 0, _retryT: null,
    hasUnsynced: () => !!opts.unsynced,
    push: async function () { log.push('push'); this.state = opts.pushOk ? 'ok' : 'error'; },
    pull: async function () { log.push('pull'); if (opts.pullOk) { this.on = true; this.state = 'ok'; } return !!opts.pullOk; },
  };
  const env = {
    SYNC, MODE: 'live', SB: { client: () => ({}) },
    toast: m => log.push('toast:' + m),
    modal: (t) => log.push('modal:' + t),
    esc: s => String(s),
    setTimeout: (fn, ms) => { log.push('retry in ' + ms + 'ms'); return 1; },
    clearTimeout: () => {},
  };
  const names = Object.keys(env);
  new AsyncFunction(...names, code)(...names.map(k => env[k]));
  return { SYNC, log };
}

let bad = 0;
const t = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log((ok ? '✅' : '❌') + ' ' + name + (ok ? '' : `\n   得到 ${JSON.stringify(got)}\n   應該 ${JSON.stringify(want)}`));
};

/* 1. 本機有沒送出去的改動：一定要先推再拉，不可以顛倒 */
{
  const { SYNC, log } = mk({ on: false, unsynced: true, pushOk: true, pullOk: true });
  SYNC.reconnect().then(() => {
    t('先推再拉，不會拿雲端那份蓋掉本機還沒送出去的改動', log.filter(x => x === 'push' || x === 'pull'), ['push', 'pull']);
    t('接回來之後要告訴使用者', log.some(x => x.startsWith('toast:')), true);
    next2();
  });
}

function next2() {
  /* 2. 推不上去：絕對不准拉 */
  const { SYNC, log } = mk({ on: false, unsynced: true, pushOk: false, pullOk: true });
  SYNC.reconnect().then(ok => {
    t('推不上去就不准拉 —— 拉了就是把本機的改動丟掉', log.filter(x => x === 'pull'), []);
    t('推不上去時同步維持關閉', [ok, SYNC.on], [false, false]);
    t('並且排好下一次重試', log.some(x => x.startsWith('retry in')), true);
    next3();
  });
}

function next3() {
  /* 3. 沒有未同步的改動：直接拉就好 */
  const { SYNC, log } = mk({ on: false, unsynced: false, pullOk: true });
  SYNC.reconnect().then(() => {
    t('本機沒有待送的東西就直接拉', log.filter(x => x === 'push' || x === 'pull'), ['pull']);
    next4();
  });
}

function next4() {
  /* 4. 拉也失敗：維持關閉、繼續重試 */
  const { SYNC, log } = mk({ on: false, unsynced: false, pullOk: false });
  SYNC.reconnect().then(ok => {
    t('拉失敗時同步維持關閉並繼續重試', [ok, SYNC.on, log.some(x => x.startsWith('retry in'))], [false, false, true]);
    next5();
  });
}

function next5() {
  /* 5. 已經連著的時候不要重複動作 */
  const { SYNC, log } = mk({ on: true, unsynced: true, pushOk: true, pullOk: true });
  SYNC.reconnect().then(ok => {
    t('已經連上就不要再重連一次', [ok, log], [false, []]);
    next6();
  });
}

function next6() {
  /* 6. 同步關著的時候改資料：要擋下來講清楚，而且只講一次 */
  const { SYNC, log } = mk({ on: false, state: 'error', unsynced: true, pushOk: false });
  SYNC.schedule(); SYNC.schedule(); SYNC.schedule();
  setTimeout(() => {
    t('同步停掉時改資料，會跳出來講清楚', log.filter(x => x.startsWith('modal:')).length, 1);
    t('重複操作不會一直跳 —— 一次斷線只講一次', log.filter(x => x.startsWith('modal:')), ['modal:⚠ 雲端同步已經停止']);
    t('同時自己試著把連線接回來', log.includes('push'), true);
    next7();
  }, 0);
}

function next7() {
  /* 7. 退避：第一次 5 秒，接著加倍，上限一分鐘 */
  const { SYNC, log } = mk({ on: false });
  for (let i = 0; i < 6; i++) { SYNC._retryT = null; SYNC.armRetry(); }
  t('重試間隔退避，最多一分鐘一次', log, ['retry in 5000ms', 'retry in 10000ms', 'retry in 20000ms', 'retry in 40000ms', 'retry in 60000ms', 'retry in 60000ms']);

  /* 8. 已經排好一次重試就不要再排 */
  const b = mk({ on: false });
  b.SYNC.armRetry(); b.SYNC.armRetry(); b.SYNC.armRetry();
  t('已經排好重試就不會重複排', b.log.length, 1);

  console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
  process.exit(bad ? 1 : 0);
}
