'use strict';
/* ========== 工具 ========== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const nf = n => Number(n || 0).toLocaleString('zh-TW');
const uid = (p = 'x') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const safeUrl = u => /^https:\/\//i.test(String(u || '')) ? String(u) : '';

function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseYmd(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d || 1); }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
const weekKey = d => ymd(mondayOf(d));
const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
const TODAY_S = ymd(TODAY);
const CUR_WEEK = weekKey(TODAY);
const wkAdd = (k, n) => ymd(addDays(parseYmd(k), 7 * n));
function weeksBack(n, end = CUR_WEEK) { const o = []; for (let i = n - 1; i >= 0; i--) o.push(wkAdd(end, -i)); return o; }
const wkDiff = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / (7 * 864e5));
function md(s) { const d = parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()}`; }
function mdw(s) { const d = parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`; }
function wkLabel(k) { return `${md(k)}–${md(ymd(addDays(parseYmd(k), 6)))}`; }
function wkNo(k) { const d = parseYmd(k); d.setDate(d.getDate() + 3); const y = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - y) / 864e5 - 3 + (y.getDay() + 6) % 7) / 7); }
function fmtAt(iso) { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）${pad(d.getHours())}:${pad(d.getMinutes())}`; }
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const CUR_MONTH = monthKey(TODAY);
/* 班是往前排的 —— 月底在排的是下個月。排班那幾頁的月份清單一定要帶上它，
   不然十二月底的學員只看得到十二月，一月連點都點不到。 */
const NEXT_MONTH = (() => { const [y, m] = CUR_MONTH.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; })();
function mLabel(mk) { const [y, m] = mk.split('-').map(Number); return `${y === TODAY.getFullYear() ? '' : y + ' 年 '}${m} 月`; }
function monthDays(mk) { const [y, m] = mk.split('-').map(Number); const o = []; for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d = addDays(d, 1)) o.push(ymd(d)); return o; }
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
const hm = t => t.endsWith(':00') ? String(Number(t.slice(0, 2))) : `${Number(t.slice(0, 2))}:${t.slice(3)}`;
const hrs = s => (toMin(s.end) - toMin(s.start)) / 60;

/* ========== 常數 ========== */
const ROLES = {
  dean: { n: '院長', s: '院' }, secretary: { n: '秘書', s: '秘' }, ta: { n: '助教', s: '助' },
  guardian: { n: '守護長', s: '守' }, legal: { n: '法務長', s: '法' }, student: { n: '學員', s: '學' }
};
const ROLE_ORDER = ['dean', 'secretary', 'ta', 'guardian', 'legal', 'student'];
const ZONES = [
  { k: 'dean', t: '院長專區', src: '放案源' },
  { k: 'secretary', t: '秘書專區' },
  { k: 'ta', t: '助教專區', src: '助教案源' },
  { k: 'guardian', t: '守護長專區' },
  { k: 'legal', t: '法務長專區' }
];
const CITIES = {
  '台北市': ['中正區', '大同區', '中山區', '松山區', '大安區', '萬華區', '信義區', '士林區', '北投區', '內湖區', '南港區', '文山區'],
  '新北市': ['板橋區', '三重區', '中和區', '永和區', '新莊區', '新店區', '土城區', '蘆洲區', '汐止區', '樹林區', '林口區', '淡水區', '三峽區', '鶯歌區', '五股區', '泰山區'],
  '桃園市': ['桃園區', '中壢區', '龜山區', '蘆竹區', '八德區', '平鎮區', '楊梅區', '大園區'],
  '基隆市': ['仁愛區', '信義區', '中正區', '安樂區', '七堵區', '暖暖區'],
  '新竹市': ['東區', '北區', '香山區'],
  '新竹縣': ['竹北市', '竹東鎮', '湖口鄉', '新豐鄉']
};
const TYPES = ['電梯大樓', '華廈', '公寓', '透天', '套房', '店面', '土地'];
const CHANNELS = ['591', '樂屋網', 'FB社團', 'IG', 'LINE社群', 'YouTube', '其他'];
const TEMPS = { hot: '熱', warm: '溫', cold: '冷' };
const CSTAT = { consider: '考慮中', compare: '比較中', offer: '斡旋中', deal: '已成交', drop: '不考慮' };
const METRICS = [['cases', '發案', '件'], ['posts', '發文', '則'], ['views', '瀏覽', '次'], ['buyers', '買方', '組'], ['shows', '帶看', '組'], ['hot', '熱', '位'], ['warm', '溫', '位'], ['cold', '冷', '位'], ['offers', '斡旋', '件'], ['deals', '成交', '件']];

/* ========== 權限 ========== */
function can(u, act, arg) {
  if (!u) return false;
  const r = u.role, boss = r === 'dean' || r === 'secretary';
  switch (act) {
    case 'admin': return boss;
    /* 助教要看得到梯次、分組、人事檢核與報名狀況才幫得上忙，但不該改到
       人員角色與梯次設定。進得去、改不了 —— 寫入那關在 can('admin')。 */
    case 'adminView': return boss || r === 'ta';
    case 'post': return boss || r === arg;
    case 'editPost': return boss || (arg && arg.by === u.id);
    case 'review': return boss || r === 'ta';
    case 'reportsAll': return r !== 'student';
    case 'reportsGroup': return r === 'student' && !!u.isLeader;
    case 'board': return boss || r === 'ta';
    case 'attend': return boss || r === 'ta';
    case 'courseManage': return boss;
    case 'cases': return r === 'student';
    case 'shifts': return r === 'student';
    case 'editUser': return boss && (r === 'dean' || (arg && arg.role !== 'dean'));
    case 'setDean': return r === 'dean';
  }
  return false;
}
const PERM_TABLE = [
  ['首頁儀表板、各專區貼文', [1, 1, 1, 1, 1, 1, 1]],
  ['在自己的專區發布提醒與案源，並修改、刪除自己發的', [1, 1, 1, 1, 1, 0, 0]],
  ['修改、刪除別人發的貼文與案源', [1, 1, 0, 0, 0, 0, 0]],
  ['放案源（院長、助教專區）', [1, 1, 1, 0, 0, 0, 0]],
  ['我想接案源、回饋案源', [0, 0, 0, 0, 0, 1, 1]],
  ['貼案件、回報每週數據', [0, 0, 0, 0, 0, 1, 1]],
  ['給案件回饋、確認客戶狀況', [1, 1, 1, 0, 0, 0, 0]],
  ['看全院報表', [1, 1, 1, 1, 1, 0, 0]],
  ['看自己小組報表', [1, 1, 1, 1, 1, 1, 0]],
  ['週快報、DM 匯出', [1, 1, 1, 1, 1, 1, 1]],
  ['在排班大總表登記、修改、刪除自己的班', [0, 0, 0, 0, 0, 1, 1]],
  ['看排班大總表、匯出圖檔與 PDF', [1, 1, 1, 1, 1, 1, 1]],
  ['修改、刪除任何人的班', [1, 1, 0, 0, 0, 0, 0]],
  ['記錄出席', [1, 1, 1, 0, 0, 0, 0]],
  ['看課程、下載講義、開啟連結', [1, 1, 1, 1, 1, 1, 1]],
  ['新增課程、上傳圖檔與 PDF、新增連結', [1, 1, 0, 0, 0, 0, 0]],
  ['檢視後台管理（助教只能看，不能修改）', [1, 1, 1, 0, 0, 0, 0]],
  ['人員角色、組長、梯次與各梯小組名稱設定', [1, 1, 0, 0, 0, 0, 0]],
  ['用 Excel 匯入名單、自動建檔', [1, 1, 0, 0, 0, 0, 0]],
  ['設定院長身分', [1, 0, 0, 0, 0, 0, 0]]
];

/* ========== 示範資料 ========== */
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function seed() {
  const R = rng(20261129);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const pick = a => a[Math.floor(R() * a.length)];
  const ch = p => R() < p;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const at = (daysAgo, h = 10) => { const d = addDays(TODAY, -daysAgo); d.setHours(h, ri(0, 59)); return d.toISOString(); };
  const weeks = weeksBack(8);
  const db = { v: 1, cohorts: [], users: [], listings: [], posts: [], shifts: [], courses: [], attend: {}, reviewed: {}, settings: {} };

  const staff = [['A001', '周正宏', 'dean'], ['S001', '林雅婷', 'secretary'], ['T001', '張承翰', 'ta'], ['T002', '吳佩珊', 'ta'], ['G001', '黃立德', 'guardian'], ['L001', '許文蕙', 'legal']];
  staff.forEach(([id, name, role]) => db.users.push({ id, pw: '1234', name, role }));
  const used = new Set(staff.map(s => s[1]));
  const SUR = '陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何羅高'.split('');
  const GIV = '家怡冠宇佳雅承俊宗思品柏欣郁志建書文振明婉育子偉詩亭翔瑋庭豪婷穎傑安涵銘妤哲君瑜凱昀'.split('');
  const nm = () => { let n; do { n = pick(SUR) + pick(GIV) + pick(GIV); } while (used.has(n) || n[1] === n[2]); used.add(n); return n; };

  const c5 = parseYmd(weeks[0]);
  const CN = ['第一梯', '第二梯', '第三梯', '第四梯', '第五梯'];
  const GS = [[4, 4], [4, 5, 4], [4, 4], [5, 4, 5], [5, 5, 4]];
  const GN = shuffle(['衝鋒組', '開發組', '成交組', '火箭組', '獵豹組', '旭日組', '鐵人組', '領航組', '破浪組', '金牌組', '飛鷹組', '先鋒組', '北極星組']);
  const ACT = {};
  let gi = 0;
  CN.forEach((n, i) => {
    const st = addDays(c5, -(4 - i) * 84);
    const id = 'c' + (i + 1);
    db.cohorts.push({ id, name: n, start: ymd(st), end: ymd(addDays(st, 9 * 7 + 1)) });
    let seq = 1;
    const sid = () => `${i + 1}-${String(seq++).padStart(3, '0')}`;
    const act = () => i === 4 ? 0.85 + R() * 0.7 : i === 3 ? 0.6 + R() * 0.6 : 0.3 + R() * 0.6;
    GS[i].forEach(size => {
      const lid = sid();
      db.users.push({ id: lid, pw: '1234', name: nm(), role: 'student', cohort: id, isLeader: true, groupName: GN[gi++], leaderId: lid });
      ACT[lid] = act();
      for (let k = 1; k < size; k++) { const m = sid(); db.users.push({ id: m, pw: '1234', name: nm(), role: 'student', cohort: id, isLeader: false, leaderId: lid }); ACT[m] = act(); }
    });
    if (i === 4) for (let k = 0; k < 2; k++) { const m = sid(); db.users.push({ id: m, pw: '1234', name: nm(), role: 'student', cohort: id, isLeader: false, leaderId: null }); ACT[m] = 0; }
  });
  const students = db.users.filter(u => u.role === 'student');
  const c5s = students.filter(u => u.cohort === 'c5' && u.leaderId);

  /* 專區貼文 */
  const shiftMonth = monthKey(new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, 1));
  const deadline = ymd(new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, 0));
  const P = (zone, by, daysAgo, title, body, extra = {}) => { const p = { id: 'P' + (db.posts.length + 1), zone, kind: 'note', by, at: at(daysAgo, ri(8, 21)), title, body, cohort: 'all', pinned: false, replies: [], interest: [], ...extra }; db.posts.push(p); return p; };
  P('dean', 'A001', 40, '開訓提醒：先把三個發案平台建好', '591、FB 社團、IG 三個平台本週內完成註冊與大頭貼設定。帳號名稱統一用「姓名＋經紀人」，之後發案才好被記住。');
  P('dean', 'A001', 20, '放案源專區怎麼用', '我覺得條件不錯、適合練習的案子會放在右邊「放案源」。想接的按「我想接」，助教會協助媒合；接了之後按「轉成我的案件」就能直接開始記錄數據。');
  P('dean', 'A001', 9, '帶看後一定要寫客戶溫度', '每次帶看完請在案件裡更新客戶狀態：熱＝想再看第二次或開始談價，溫＝有興趣但還在比較，冷＝暫不考慮。我和助教會照溫度幫你判斷下一步。');
  P('dean', 'A001', 4, `${md(ymd(addDays(TODAY, 3)))} 晚上 7 點月底數據檢討`, '請組長先整理小組本月的發案、帶看與熱客戶數，當天每組報告 5 分鐘：做得好的一件事、卡住的一件事。', { cohort: 'c5' });
  P('dean', 'A001', 6, '週六下午開放教室練帶看', '週六 14:00–17:00 教室開放，兩兩一組演練帶看開場與回訪，助教會在場。');
  P('dean', 'A001', 3, '熱客戶 48 小時內約第二次', '標成「熱」的客戶，48 小時內一定要約第二次看屋或見面談，拖太久溫度就掉了。');
  P('dean', 'A001', 1, '本週目標：每人至少發 3 案', '發案量是買方量的源頭。這週每位學員至少發 3 個案件、每案至少 2 個平台，週日晚上前把瀏覽、買方、帶看回報到系統。', { pinned: true });

  const S = (zone, by, daysAgo, title, src, body) => P(zone, by, daysAgo, title, body, { kind: 'source', src });
  const srcs = [
    S('dean', 'A001', 18, '板橋新埔捷運三房平車', { city: '新北市', district: '板橋區', type: '電梯大樓', price: 2380, layout: '3房2廳2衛', size: 38.5, link: '' }, '屋主換屋，價格有彈性。屋況好、採光佳，適合首購小家庭。'),
    S('dean', 'A001', 11, '中壢青埔高鐵站兩房', { city: '桃園市', district: '中壢區', type: '電梯大樓', price: 1150, layout: '2房2廳1衛', size: 29.8, link: '' }, '青埔重劃區，近高鐵與 A18。適合推給在台北上班、想低總價入門的買方。'),
    S('dean', 'A001', 6, '內湖科學園區低總價套房', { city: '台北市', district: '內湖區', type: '套房', price: 980, layout: '1房1廳1衛', size: 14.2, link: '' }, '包租代管客群很適合，目前有租約。練習寫投資型文案的好案子。'),
    S('dean', 'A001', 2, '基隆安樂區景觀華廈', { city: '基隆市', district: '安樂區', type: '華廈', price: 760, layout: '3房2廳1衛', size: 33.1, link: '' }, '總價低、坪數大，適合預算有限但需要三房的家庭。屋主急售。'),
    S('ta', 'T001', 13, '竹北高鐵特區邊間三房', { city: '新竹縣', district: '竹北市', type: '電梯大樓', price: 2680, layout: '3房2廳2衛', size: 41.6, link: '' }, '科技業買方多，記得強調通勤與學區。'),
    S('ta', 'T002', 8, '三重捷運站公寓三樓', { city: '新北市', district: '三重區', type: '公寓', price: 1280, layout: '3房1廳1衛', size: 27.4, link: '' }, '老公寓但結構好，可以帶裝修預算一起規劃給買方看。'),
    S('ta', 'T001', 3, '林口 A9 景觀兩房', { city: '新北市', district: '林口區', type: '電梯大樓', price: 1320, layout: '2房2廳1衛', size: 32.0, link: '' }, '中古屋價格帶好，可練習跟新成屋做比較的說法。')
  ];
  srcs.forEach(p => {
    p.interest = shuffle(c5s).slice(0, ri(0, 4)).map(u => u.id);
    if (ch(0.7)) { const u = pick(c5s); p.replies.push({ id: uid('r'), by: u.id, at: at(ri(0, 2), 20), text: pick(['我手上有一組首購買方預算剛好，可以約看嗎？', '想接這個案子，請問屋主可以配合週末看屋嗎？', '這區我比較熟，可以幫忙做行情比較。']) }); }
  });

  P('secretary', 'S001', 30, '上課請記得簽到', '每堂課開始前 10 分鐘簽到。缺席或請假請提前告訴秘書，系統會記錄在出席總表。');
  P('secretary', 'S001', 15, '證照影本繳交', '還沒繳交經紀營業員證書影本的同學，請本週內交給秘書。');
  P('secretary', 'S001', 6, '下週上課改到 B 教室', '下週二的課改在 B 教室，時間不變，請互相轉告。');
  P('secretary', 'S001', 5, '第 7 堂「議價與斡旋」講義已上傳', '講義放在「課程教材」第 7 堂底下，可以直接下載。');
  P('secretary', 'S001', 2, `${mLabel(shiftMonth)}排班登記開放中，${md(deadline)} 截止`, `請到「排班登記」選好${mLabel(shiftMonth)}要到班的日期與時段，可以一次套用到每週同一天。截止後秘書會產出排班總表放到群組。`, { pinned: true });

  P('ta', 'T002', 25, '數據怎麼填', '瀏覽數看各平台後台的「瀏覽次數」；買方數是實際留下聯絡方式的人；帶看數是本週真的帶到現場的組數。');
  P('ta', 'T001', 12, '文案小技巧：標題先放距離與總價', '例：「板橋新埔站 3 分鐘｜三房平車 2380 萬」。買方滑手機時第一眼看的是位置和價錢。');
  P('ta', 'T001', 3, '週三晚上開放一對一問案', '19:00–21:00 在教室，帶著你最想成交的那個案子來，一起拆解卡在哪裡。');

  P('guardian', 'G001', 22, '組長請關心組員', '每週至少私訊組員一次，問問這週發案順不順、有沒有卡住的地方。');
  P('guardian', 'G001', 10, '出勤關懷', '連續兩週沒有到班的同學，守護長會主動聯繫。不是點名，是想知道你需要什麼協助。');
  P('guardian', 'G001', 2, '這週累了很正常', '發案量大、帶看被放鴿子都是常態。覺得卡住的時候找組長或直接找我聊，我們一起把節奏找回來。');

  P('legal', 'L001', 28, '刊登廣告要註明經紀業名稱', '依不動產經紀業管理條例，廣告內容要和事實相符，並註明經紀業名稱。坪數、屋齡、車位請以權狀與謄本為準。');
  P('legal', 'L001', 14, '收斡旋金前先告知「要約書」', '買方要出價時，除了斡旋金，也要告知可以選擇內政部版要約書，兩者的差別請照課堂講義說明。');
  P('legal', 'L001', 4, '不動產說明書要逐項解說', '簽約前要把不動產說明書交給買方、逐項解說並請買方簽章。看不懂的條目先問法務長，不要自己猜。');

  /* 案件 */
  const FEAT = ['捷運站旁', '學區', '景觀', '邊間', '近公園', '高樓層', '採光', '重劃區', '全新裝潢', '屋主誠售', '低總價', '市場商圈', '河岸', '雙衛'];
  const UNIT = { '台北市': [70, 105], '新北市': [40, 68], '桃園市': [25, 40], '基隆市': [20, 30], '新竹市': [35, 55], '新竹縣': [38, 62] };
  const CW = ['台北市', '新北市', '新北市', '新北市', '桃園市', '桃園市', '基隆市', '新竹市', '新竹縣'];
  const PITCH = ['採光好、通風佳，屋況可直接入住。', '步行到捷運站約 5 分鐘，生活機能完整。', '屋主誠意出售，價格有談空間。', '社區管理好，有警衛與垃圾代收。', '格局方正，無暗房。'];
  const FB = ['標題可以把「捷運站步行 5 分鐘」放前面，買方第一眼看距離。', '照片第一張換成客廳採光那張，點閱會更好。', '總價有競爭力，熱客戶這週盡快約第二次帶看。', '已確認屋主委託條件。斡旋前記得先跟屋主確認底價。', '這案瀏覽高但買方少，文案可以補上車位與管理費資訊。', '請補上委託書期限與屋況說明，下週再確認一次。', '帶看後 24 小時內回訪，問出卡在價格還是格局。', '客戶需求跟這案吻合度高，記得問貸款成數與自備款。'];
  const lastWeek = weeks[weeks.length - 1];
  let ln = 0;
  students.forEach(u => {
    const a = ACT[u.id]; if (!a) return;
    weeks.forEach((wk, wi) => {
      const n = Math.min(4, Math.round(a * R() * 3.1));
      for (let k = 0; k < n; k++) {
        const city = pick(CW), district = pick(CITIES[city]), type = pick(['電梯大樓', '電梯大樓', '電梯大樓', '華廈', '公寓', '透天', '套房', '店面']);
        const rooms = type === '套房' ? 1 : type === '店面' ? 0 : pick([2, 2, 3, 3, 3, 4]);
        const layout = rooms === 0 ? '店面' : rooms === 1 ? '1房1廳1衛' : `${rooms}房2廳${rooms > 2 ? 2 : 1}衛`;
        const size = Math.round((type === '套房' ? ri(10, 18) : type === '店面' ? ri(20, 55) : type === '透天' ? ri(45, 80) : rooms * 9 + ri(2, 14)) * 10 + ri(0, 9)) / 10;
        const [lo, hi] = UNIT[city];
        const price = Math.round(size * (lo + R() * (hi - lo)) / 10) * 10;
        const short = district.replace(/(區|市|鎮|鄉)$/, '');
        const title = `${short}${pick(FEAT)}${rooms ? rooms + '房' : '店面'}${type === '透天' ? '透天' : ''}`;
        const dayMax = wk === lastWeek ? (TODAY.getDay() + 6) % 7 : 6;
        const posted = ymd(addDays(parseYmd(wk), ri(0, dayMax)));
        const chs = [...new Set(shuffle(['591', 'FB社團', 'FB社團', 'IG', '樂屋網', 'LINE社群']).slice(0, ri(1, 4)))];
        const posts = chs.length + (chs.includes('FB社團') ? ri(2, 8) : 0);
        const l = {
          id: 'L' + (++ln), uid: u.id, cohort: u.cohort, week: wk, posted, title, city, district, type, layout, size, price,
          channels: chs, posts, url: chs.includes('591') ? 'https://sale.591.com.tw/' : '',
          text: `【${title}】\n${city}${district}｜${type}｜${layout}｜${size} 坪\n總價 ${nf(price)} 萬\n${pick(PITCH)}\n歡迎私訊預約看屋`,
          source: 'own', stats: {}, clients: [], deal: null, closed: null, feedback: [], review: null
        };
        if (u.cohort === 'c5' && wi >= 4 && ch(0.12)) { const sp = pick(srcs); l.source = sp.id; l.title = sp.title; Object.assign(l, { city: sp.src.city, district: sp.src.district, type: sp.src.type, layout: sp.src.layout, size: sp.src.size, price: sp.src.price }); }
        let budget = 8;
        for (let j = 0; j <= 3 && wi + j < weeks.length; j++) {
          const w2 = weeks[wi + j];
          const v = Math.round(a * ri(60, 520) / (1 + j * 0.7));
          const b = Math.max(0, Math.round(v * ri(3, 12) / 1000 + R() * 0.6 - 0.3));
          const s = Math.min(b, Math.round(b * (0.2 + R() * 0.5)));
          l.stats[w2] = { v, b, s };
          for (let c = 0; c < Math.min(b, budget); c++) {
            budget--;
            const tr = R(); const temp = tr < 0.22 ? 'hot' : tr < 0.6 ? 'warm' : 'cold';
            const status = temp === 'hot' ? pick(['consider', 'compare', 'offer', 'offer']) : temp === 'warm' ? pick(['consider', 'compare']) : pick(['consider', 'drop', 'drop']);
            l.clients.push({ id: uid('c'), name: pick(SUR) + pick(['先生', '小姐', '太太']), temp, status, note: '', week: w2 });
          }
        }
        const off = l.clients.find(c => c.status === 'offer');
        if (off && ch(0.14) && off.week <= lastWeek) { off.status = 'deal'; const dp = Math.round(l.price * (0.93 + R() * 0.05) / 10) * 10; l.deal = { week: off.week, price: dp, fee: Math.round(dp * 0.05 * 10) / 10, client: off.id }; }
        if ((u.cohort === 'c5' || u.cohort === 'c4') && wi >= 4) {
          const p = wk === lastWeek ? 0.3 : 0.8;
          if (ch(p)) {
            const by = pick(['A001', 'T001', 'T002', 'T001']);
            l.feedback.push({ id: uid('f'), by, at: at(Math.max(0, wkDiff(wk, CUR_WEEK) * 7 - ri(1, 3)), ri(19, 23)), text: pick(FB) });
            l.review = { state: ch(0.8) ? 'ok' : 'info', by, at: l.feedback[0].at };
          }
        }
        db.listings.push(l);
      }
    });
  });

  /* 排班 */
  const blocks = [['09:00', '12:00'], ['12:00', '15:00'], ['15:00', '18:00'], ['18:00', '21:00']];
  db.settings = { shift: { month: shiftMonth, deadline, blocks, from: '09:00', to: '21:00' } };
  const mkShifts = (mk, rate) => {
    const days = monthDays(mk);
    students.forEach(u => {
      if (!u.leaderId) return;
      const p = { c5: 0.85, c4: 0.7, c3: 0.5, c2: 0.4 }[u.cohort] ?? 0.3;
      if (!ch(p * rate)) return;
      const pat = shuffle([1, 2, 3, 4, 5, 6]).slice(0, ri(1, 2));
      const tm = pick([...blocks, ['13:00', '18:00'], ['10:00', '17:00'], ['09:00', '15:00'], ['14:00', '21:00']]);
      days.forEach(d => { if (pat.includes(parseYmd(d).getDay()) && ch(0.85)) db.shifts.push({ id: uid('s'), uid: u.id, date: d, start: tm[0], end: tm[1] }); });
      for (let x = ri(0, 2); x > 0; x--) { const d = pick(days); const b = pick(blocks); if (!db.shifts.some(s => s.uid === u.id && s.date === d)) db.shifts.push({ id: uid('s'), uid: u.id, date: d, start: b[0], end: b[1] }); }
    });
  };
  mkShifts(shiftMonth, 1); mkShifts(CUR_MONTH, 0.8);

  /* 課程 */
  const TOP = [['開訓：房仲心法與目標設定', '周院長'], ['開發：陌生開發與委託取得', '張助教'], ['物件拍攝與文案撰寫', '吳助教'], ['社群發案實戰：591、FB 社團、IG', '張助教'], ['買方開發與帶看流程', '周院長'], ['帶看後回訪與客戶溫度判讀', '吳助教'], ['議價與斡旋', '周院長'], ['不動產說明書與交易法規', '許法務長'], ['實價登錄與市場行情分析', '張助教'], ['結訓發表與成交經驗分享', '周院長']];
  const yt = t => 'https://www.youtube.com/results?search_query=' + encodeURIComponent('房仲 ' + t.replace(/[：、,，]/g, ' '));
  ['c4', 'c5'].forEach(co => {
    const start = parseYmd(db.cohorts.find(c => c.id === co).start);
    TOP.forEach(([title, teacher], i) => {
      const date = ymd(addDays(start, 7 * i + 1));
      const past = date <= TODAY_S;
      const c = { id: `k${co}-${i + 1}`, cohort: co, no: i + 1, title, teacher, date, time: '19:00–21:30', videos: [], files: [] };
      if (past) {
        c.videos.push({ id: uid('v'), title: '課程錄影', url: yt(title) });
        if (ch(0.5)) c.videos.push({ id: uid('v'), title: '補充示範影片', url: yt(title + ' 示範') });
      }
      if (past || i < 9) c.files.push({ id: uid('d'), name: `第${i + 1}堂講義.pdf`, kind: 'pdf', size: '約 1 MB', demo: true });
      if (i === 4 || i === 5) c.files.push({ id: uid('d'), name: i === 4 ? '帶看流程圖.png' : '客戶溫度判讀表.png', kind: 'image', size: '約 300 KB', demo: true });
      db.courses.push(c);
      if (past) {
        const att = db.attend[c.id] = {}; const rv = db.reviewed[c.id] = [];
        students.filter(u => u.cohort === co).forEach(u => {
          const r = R(); att[u.id] = r < 0.87 ? 'present' : r < 0.94 ? 'absent' : 'leave';
          if (ch(0.6)) rv.push(u.id);
        });
      }
    });
  });
  /* 示範資料全部蓋章。
     人員要蓋，是因為 pull 會保留「本機有、雲端沒有」的人（Excel 剛匯入、
     帳號還沒建好的不能被抹掉），沒有記號就會被當成待建帳號的真人。
     案件、貼文、排班、課程也要蓋 —— 登入雲端後的第一次推送會把本機
     所有東西送上去，示範的案源與提醒就這樣變成院長「沒寫過卻存在」的
     內容，而且作者是早就刪掉的假帳號，顯示成「（已移除）」。 */
  [db.users, db.listings, db.posts, db.shifts, db.courses, db.library]
    .forEach(arr => (arr || []).forEach(x => { x._demo = 1; }));
  return db;
}

function seedLibrary() {
  const at = n => { const d = addDays(TODAY, -n); d.setHours(10, 0); return d.toISOString(); };
  return [
    { id: 'lib1', kind: 'pdf', name: '專任委託書範本.pdf', cat: '表單範本', size: '約 400 KB', by: 'S001', at: at(30), demo: true, note: '取得委託時使用，填寫前先核對權狀資料。' },
    { id: 'lib5', kind: 'link', name: '內政部不動產交易實價查詢服務網', url: 'https://lvr.land.moi.gov.tw/', cat: '市場資料', by: 'A001', at: at(25), note: '查實價登錄成交行情，帶看前先準備。' },
    { id: 'lib6', kind: 'link', name: '全國法規資料庫', url: 'https://law.moj.gov.tw/', cat: '法規', by: 'S001', at: at(20), note: '搜尋「不動產經紀業管理條例」可以看到全文。' },
    { id: 'lib2', kind: 'pdf', name: '不動產說明書檢核表.pdf', cat: '法規', size: '約 600 KB', by: 'S001', at: at(18), demo: true, note: '簽約前逐項核對。' },
    { id: 'lib3', kind: 'image', name: '帶看流程圖.png', cat: '圖片', size: '約 300 KB', by: 'A001', at: at(12), demo: true, note: '' },
    { id: 'lib4', kind: 'pdf', name: '發案文案範例集.pdf', cat: '講義', size: '約 1 MB', by: 'A001', at: at(7), demo: true, note: '標題寫法與照片順序的範例。' },
    { id: 'lib7', kind: 'link', name: '591 房屋交易網', url: 'https://www.591.com.tw/', cat: '參考連結', by: 'S001', at: at(5), note: '發案平台之一。' }
  ];
}
function migrate(d) {
  if (!d.library) d.library = seedLibrary();
  if (!d.groupPlan) d.groupPlan = {};
  if (!d.lic) d.lic = [];
  if (!d.intern) d.intern = { members: {}, progress: {}, checks: {}, logs: {}, feed: [], cheers: [], likes: {} };
  if (!d.settings) d.settings = {};
  /* 補回缺的排班設定。少任何一個欄位都會讓首頁畫不出來。 */
  d.settings.shift = { ...DEFAULT_SHIFT(), ...(d.settings.shift || {}) };
  d.settings.exam = { ...DEFAULT_EXAM(), ...(d.settings.exam || {}) };
  if (!d.settings.shift.closed) d.settings.shift.closed = [];
  if (!(d.settings.shift.blocks || []).length) d.settings.shift.blocks = DEFAULT_SHIFT().blocks;
  return d;
}

/* ========== 資料存取 ========== */
const KEY = 'shizhan-proto-v1';
let DB = null, ME = null, IX = null, storeOk = true;
function reindex() {
  // 任何一個集合混進 undefined / 沒有 id 的項目，下面建索引時就會丟出
  // 「Cannot read properties of undefined (reading 'id')」—— 先清掉，
  // 壞一筆資料不該讓整個畫面打不開。
  DB.users = (DB.users || []).filter(u => u && u.id);
  DB.cohorts = (DB.cohorts || []).filter(c => c && c.id);
  DB.posts = (DB.posts || []).filter(p => p && p.id);
  DB.listings = (DB.listings || []).filter(l => l && l.id);
  IX = { u: new Map(DB.users.map(u => [u.id, u])), c: new Map(DB.cohorts.map(c => [c.id, c])), p: new Map(DB.posts.map(p => [p.id, p])), l: new Map(DB.listings.map(l => [l.id, l])), byUser: new Map() };
  for (const l of DB.listings) { if (!IX.byUser.has(l.uid)) IX.byUser.set(l.uid, []); IX.byUser.get(l.uid).push(l); }
}
/* ⚠️ settings.shift 一定要有值。首頁、排班、總表都直接讀 DB.settings.shift，
   少了它整個 render 會丟 TypeError —— 畫面換不掉，看起來就是「登入按了沒反應」。
   以前是示範資料順便建起來的，停掉示範資料之後就沒人建了，於是任何一台
   全新的裝置（或清過資料的手機）登入就當掉。真正的值等 pull 從雲端蓋過來。 */
/* 用 function 宣告而不是 const：它會被提升到整包程式的最前面。
   migrate() 寫在它上面，用 const 的話順序一變就是 TDZ 錯誤。 */
function DEFAULT_SHIFT() {
  return {
    /* 下個月班表的截止日，存「每月幾號」。
       ⚠️ 2026-12-29。舊版存的是「開放登記的月份」＋一個固定的截止日期，
          兩個都會過期，而且從建置那天起就沒有人進後台改過 —— 結果是
          十二月底的學員只排得到十二月，一月連選都選不到。
          改成每月滾動的規則，沒有人需要每個月去按一次。 */
    cutoff: 31,
    blocks: [['09:00', '12:00'], ['12:00', '15:00'], ['15:00', '18:00'], ['18:00', '21:00']],
    from: '09:00', to: '21:00', closed: []
  };
}
/* 考核。標準是「考核期間內，每一週要發幾件案、帶看幾組」。
   數字不另外記一份 —— 直接取學員「我的案件」算出來的當週統計，
   學員在案件裡填什麼，考核就跟著動。 */
function DEFAULT_EXAM() {
  return { on: false, from: '', to: '', cases: 3, shows: 2 };
}
const EMPTY_DB = () => ({ v: 1, cohorts: [], users: [], listings: [], posts: [], shifts: [], courses: [], attend: {}, reviewed: {}, settings: { shift: DEFAULT_SHIFT(), exam: DEFAULT_EXAM() }, library: [], groupPlan: {} });
/* 全新的瀏覽器一律從空的開始，不再先灌一份示範資料。
   以前會灌，是為了讓公開網址能直接試玩；但示範登入早就停用了，沒有人
   看得到那份資料，它唯一的作用反而是在第一次登入時被推上雲端，變成
   「院長沒寫過卻存在」的案源與提醒。要看示範資料的話，後台有按鈕。 */
function load() {
  try { const s = localStorage.getItem(KEY); if (s) { const d = JSON.parse(s); if (d && d.v === 1) { DB = migrate(d); reindex(); return; } } } catch (e) { /* 無法讀取 */ }
  DB = migrate(EMPTY_DB()); reindex();
}
let saveT = 0;
function save() {
  reindex();
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(DB)); storeOk = true; }
    catch (e) { if (storeOk) toast('這台瀏覽器的空間不足，這次修改只保留到關閉頁面'); storeOk = false; }
    // 雲端模式下，本機只是快取，真正的來源是 Supabase
    try { SYNC.schedule(); } catch (e) { /* 離線就只留本機 */ }
  }, 200);
}
/* 雲端模式下不該留著任何示範資料 —— 它們會被推上去變成真的。 */
function dropDemo() {
  let n = 0;
  ['users', 'listings', 'posts', 'shifts', 'courses', 'library'].forEach(k => {
    const before = (DB[k] || []).length;
    DB[k] = (DB[k] || []).filter(x => !x._demo);
    n += before - DB[k].length;
  });
  if (n) reindex();
  return n;
}
function resetDemo() { try { localStorage.removeItem(KEY); } catch (e) { /* */ } try { FS.clear(); THUMB.clear(); } catch (e) { /* */ } DB = migrate(seed()); reindex(); }
/* 清空示範資料。注意不能只是 removeItem —— load() 讀不到東西就會重跑 seed()，
   示範名單會原封不動長回來。要寫入一份空的但合法（v:1）的資料才擋得住。
   settings 是院長設定的排班時段等組態，不是假資料，所以保留。 */
function clearAll(keepUsers) {
  const keep = DB.settings || {};
  try { FS.clear(); THUMB.clear(); } catch (e) { /* */ }
  DB = migrate({ v: 1, cohorts: [], users: (keepUsers || []).slice(), listings: [], posts: [], shifts: [], courses: [], attend: {}, reviewed: {}, settings: keep, library: [], groupPlan: {} });
  reindex();
  try { localStorage.setItem(KEY, JSON.stringify(DB)); localStorage.removeItem(KEY + '-me'); } catch (e) { /* */ }
}

/* ========== 統計 ========== */
function blank() { return { cases: 0, posts: 0, views: 0, buyers: 0, shows: 0, hot: 0, warm: 0, cold: 0, offers: 0, deals: 0, dealAmt: 0 }; }
function addL(t, l, wk) {
  if (l.week === wk) { t.cases++; t.posts += l.posts || 0; }
  const s = l.stats[wk]; if (s) { t.views += s.v || 0; t.buyers += s.b || 0; t.shows += s.s || 0; }
  for (const c of l.clients) if (c.week === wk) { t[c.temp]++; if (c.status === 'offer' || c.status === 'deal') t.offers++; }
  if (l.deal && l.deal.week === wk) { t.deals++; t.dealAmt += l.deal.price || 0; }
}
function aggr(ls, wk) { const t = blank(); for (const l of ls) addL(t, l, wk); return t; }
function sumT(a, b) { const t = blank(); for (const k in t) t[k] = (a[k] || 0) + (b[k] || 0); return t; }
const isStu = u => u && u.role === 'student';
function studentsOf({ cohort, leader } = {}) { return DB.users.filter(u => isStu(u) && (!cohort || u.cohort === cohort) && (!leader || u.leaderId === leader)); }
function leadersOf(cohort) { return DB.users.filter(u => isStu(u) && u.isLeader && (!cohort || u.cohort === cohort)); }
function lsOf(users) { const o = []; for (const u of users) { const a = IX.byUser.get(u.id); if (a) o.push(...a); } return o; }
function isActive(l, wk) { return l.week <= wk && wkDiff(l.week, wk) <= 3 && !(l.closed && l.closed < wk) && !(l.deal && l.deal.week < wk); }
function pendingReview(l) { return !l.review; }

/* ========== 考核 ========== */
const examSet = () => (DB.settings && DB.settings.exam) || DEFAULT_EXAM();
const examOn = () => { const E = examSet(); return !!(E.on && E.from && E.to); };
/* 考核期間涵蓋哪幾週（一律以週一為界，跟其他統計同一套） */
function examWeeks(E = examSet()) {
  if (!E.from || !E.to) return [];
  const a = weekKey(parseYmd(E.from)), b = weekKey(parseYmd(E.to));
  if (b < a) return [];
  const o = [];
  for (let w = a; w <= b && o.length < 104; w = wkAdd(w, 1)) o.push(w);
  return o;
}
/* 已經過完的週次。期間還沒走完時，用這個算「到目前為止應該要有多少」，
   不然第一天就顯示差一大截，看不出誰真的落後。 */
const examWeeksDone = (ws = examWeeks()) => ws.filter(w => w <= CUR_WEEK);
/* 一位學員的考核達成狀況。ls 可以外部傳進來，批次算的時候省一次查表。 */
function examStat(uid, E = examSet(), ws = examWeeks(E)) {
  const ls = IX.byUser.get(uid) || [];
  const done = examWeeksDone(ws);
  let cases = 0, shows = 0;
  const miss = [];
  for (const w of ws) {
    const t = aggr(ls, w);
    cases += t.cases; shows += t.shows;
    if (w <= CUR_WEEK && (t.cases < E.cases || t.shows < E.shows)) miss.push(w);
  }
  const needC = ws.length * (E.cases || 0), needS = ws.length * (E.shows || 0);
  const dueC = done.length * (E.cases || 0), dueS = done.length * (E.shows || 0);
  return {
    weeks: ws.length, done: done.length, cases, shows,
    needC, needS, dueC, dueS,
    gapC: Math.max(0, needC - cases), gapS: Math.max(0, needS - shows),
    lateC: Math.max(0, dueC - cases), lateS: Math.max(0, dueS - shows),
    miss, ok: cases >= needC && shows >= needS
  };
}
