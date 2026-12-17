/* ========== 實習護照（店內 22 天實習） ==========
 *
 * 內容（22 天任務、檢核、路線、徽章、鼓勵卡）原封不動搬自
 * reference/實習護照.html —— 那些文字是逐條定過的，不要改。
 *
 * 跟參考檔的三個差別：
 *   1. 身分沿用學院既有的：實習生＝學員、師父＝助教、店長＝院長與秘書，
 *      不另外開一套 program_role。
 *   2. 拿掉到班月曆與「應該到第幾天」的推算 —— 進度就看實際完成幾天。
 *      排班歸排班，在「排班登記」那邊，兩邊互不干涉。
 *   3. 動態與鼓勵收在護照頁裡面，不做成全院的分頁。
 *
 * ⚠️ 這個檔案裡所有識別字都加 ip / IP_ 前綴。build.py 會把所有 src/*.js
 *    併進同一個 IIFE，沒有模組邊界 —— DAYS、CHECKS、status、list 這種
 *    名字一撞上就是整個系統壞掉。
 */

const IP_NUMS = [['fam', '親友介紹'], ['rec', '同業募集'], ['crm', 'CRM 建檔'], ['walk', '派報或拜訪'], ['appt', '約看'], ['show', '帶看']];
const IP_WEEKS = { 1: ['第 1 週', '自我介紹與三個案件分析'], 2: ['第 2 週', 'CRM 系統與同業募集'], 3: ['第 3 週', '個別發展與創造帶看'], 4: ['第 4 週', '補強與持續陪同帶看'], 5: ['結訓', '最後 2 天'] };
const IP_ROUTES = {
  walk: ['商圈拜訪型', '商圈拜訪試做做起來比較順，想深耕一個商圈', '定點派報、店家與管理員拜訪、新成屋建檔、跑戶籍地與寄開發信', '商圈拜訪'],
  visit: ['積極拜訪型（同業踩線）', '同業募集做起來比較順，敢直接上門拜訪屋主', '建商圈資料庫、募集、寄三封開發信，到現址與戶籍地跑線', '同業踩線']
};
const IP_FOCUS = {
  rec: ['募集量不夠', '每天固定一段募集時間，師父陪前兩次', '募集量'],
  crm: ['資料或建檔不完整', '每天收尾師父抽查當天建檔，當場補齊', '資料與建檔'],
  walk: ['派報、拜訪量不夠', '師父同行一天示範，之後自己做，每天回報數量', '派報拜訪量'],
  appt: ['有接觸但約不到帶看', '整理名單溫度，練約看話術，用角色卡演練', '約看'],
  show: ['帶看時跟客戶互動卡住', '用第三週帶看檢討的真實狀況做角色卡，再陪同帶看', '帶看互動']
};
const IP_D = [
[1,'報到、自我介紹與認識商圈','自介',[['上午','參加開訓：店的定位、團隊介紹、店規'],['上午','跟團隊每個人輪流自我介紹'],['上午','寫自我介紹（我是誰、在哪裡服務、有人要買賣可以介紹給我），兩兩練習後對師父講一次'],['下午','跟師父走一圈店周邊商圈：主要社區、捷運站、學校、市場、生活機能、同業店頭'],['交出','自我介紹稿兩版（30 秒口說、LINE 訊息）與親友名單']]],
[1,'案件一：看屋到發廣告','案件一',[['上午','到案件一現場看屋、繞周邊'],['下午','用黃金十渠道或六象限完成案件一分析'],['下午','做 DM 和宣傳簡訊，師父確認後把廣告發出去'],['交出','案件一分析表、DM、宣傳簡訊（廣告已發出）']]],
[1,'案件二：看屋到發廣告','案件二',[['上午','到案件二現場看屋、繞周邊'],['下午','用黃金十渠道或六象限完成案件二分析'],['下午','做 DM 和宣傳簡訊，師父確認後把廣告發出去'],['交出','案件二分析表、DM、宣傳簡訊（廣告已發出）']]],
[1,'案件三：看屋到發廣告','案件三',[['上午','到案件三現場看屋、繞周邊'],['下午','用黃金十渠道或六象限完成案件三分析'],['下午','做 DM 和宣傳簡訊，師父確認後把廣告發出去'],['交出','案件三分析表、DM、宣傳簡訊（廣告已發出）']]],
[1,'廣告追蹤與檢核','追蹤',[['上午','整理三案廣告的回應（瀏覽、來電、詢問），依回應修正分析表與廣告'],['上午','把自我介紹傳給親友名單，記下有回應的人'],['下午','參加第一週檢核，依意見修改'],['交出','三案廣告回應紀錄、親友回應名單']]],
[2,'學系統：CRM、House AI、房地系統','系統',[['上午','跟師父學 CRM：登入、欄位、搜尋、必填規則，用親友回應名單練習建檔'],['下午','學 House AI 系統'],['下午','學房地系統'],['交出','三個系統都能自己登入操作，親友回應名單建檔完成']]],
[2,'募集與開發信','募集',[['上午','學怎麼把案子找出來、怎麼完成募集（師父示範）'],['下午','把募集到的案子 key in 建檔'],['下午','製作開發信'],['交出','募集紀錄、key in 完成的案件、開發信初稿']]],
[2,'募集 10 筆與試著拜訪','十筆',[['上午','針對要拜訪的部分持續募集，學怎麼找到更多資料，至少募集 10 筆'],['下午','把案件的開發信整理出來'],['下午','試著去拜訪客戶（師父陪同）'],['交出','募集 10 筆以上並 key in、開發信、拜訪紀錄']]],
[2,'商圈拜訪','商圈',[['上午','發傳單、派報'],['下午','拜訪社區管理員與店家'],['交出','派報與拜訪紀錄']]],
[2,'House AI 募集與商圈主力案','主力案',[['上午','用 House AI 做募集'],['下午','用 House AI 整理商圈主力案，參考四象限、四渠道或六象限判斷哪些是主力案'],['交出','House AI 募集紀錄、商圈主力案清單（附判斷理由）']]],
[3,'選路線','選路線',[['上午','回顧第二週同業募集與商圈拜訪試做的紀錄和感受，跟店長、師父決定路線，訂本週目標'],['交出','路線與本週個人目標']],{walk:['','',[['下午','跟師父走一圈店周邊商圈']]],visit:['','',[['下午','建立商圈資料庫：找出商圈標準品，設定在房地系統裡'],['下午','設定好就開始募集'],['交出','商圈資料庫（商圈標準品已設定在房地）']]]}],
[3,'','',[],{walk:['劃定商圈與新成屋清單','劃商圈',[['上午','跟師父選定責任商圈，列出商圈內的新成屋社區、派報定點與時段、要拜訪的店家'],['下午','第一次定點派報（師父同行），用三案 DM，記下每個來詢問的人'],['下午','順路拜訪店家和社區管理員'],['交出','商圈地圖（新成屋、定點、店家）、派報紀錄']]],visit:['募集 10 筆與三封開發信','開發信',[['上午','至少募集 10 筆'],['下午','製作開發信：第一次、第二次、第三次，共三封'],['下午','把早上和之前募集的名單寄出開發信'],['下午','話術互動練習：跟師父演練怎麼拜訪、怎麼跟屋主講，才有意義又有效'],['交出','募集名單（至少 10 筆）、三封開發信、寄送紀錄']]]}],
[3,'','',[],{walk:['新成屋建檔開發拜訪','新成屋',[['上午','到一個新成屋社區建檔：棟別、樓層、戶數、格局、坪數、車位、管理費、出售出租狀況'],['上午','拜訪管理員，留下聯絡方式'],['下午','建檔資料輸入 CRM，整理要寄開發信、跑戶籍地的屋主名單（資料來源依公司規範）'],['交出','新成屋建檔資料、寄信名單']]],visit:['走出去：現址與戶籍地拜訪','跑線',[['上午','排好行程，帶著名片和開發信，直接到現址跟戶籍地拜訪'],['下午','繼續跑線，一天大約跑 15 條'],['下午','每條線都用 CRM 記錄拜訪結果'],['交出','跑線紀錄（CRM）']]]}],
[3,'','',[],{walk:['社區買方代尋開發信與戶籍地拜訪','寄信',[['上午','寫社區買方代尋開發信，師父改稿後寄出'],['下午','繼續到新大樓屋主的戶籍地拜訪'],['交出','社區買方代尋開發信定稿、寄送與戶籍地拜訪紀錄']]],visit:['持續募集與跑線','跑線',[['上午','持續募集，排好行程後帶著名片和開發信出發拜訪'],['下午','繼續跑線，一天大約跑 15 條'],['下午','每條線都用 CRM 記錄拜訪結果'],['交出','募集紀錄、跑線紀錄（CRM）']]]}],
[3,'','',[],{walk:['綜合評估','評估',[['上午','定點派報，回訪開發信有回覆的屋主'],['下午','參加第三週綜合評估：看「派報與開發信→詢問與回覆→約看」的轉換，討論客戶互動方式，訂第四週加強項目'],['交出','評估結果與加強項目']]],visit:['檢討、調整話術與追蹤拜訪','檢討',[['上午','跟師父討論這幾天的執行效果與狀況，找出第四週要加強的地方'],['下午','調整互動話術，討論怎麼溝通最有效'],['下午','再跑 3、4 條，確認調整後的執行狀況'],['下午','針對追蹤線持續拜訪'],['交出','執行檢討、調整後的話術、追蹤線名單']]]}],
[4,'訂加強計畫','訂計畫',[['上午','選 1–2 個加強項目，跟師父訂做法和每天的量'],['下午','開始執行加強項目'],['交出','個人加強計畫']]],
[4,'加強實作','加強',[['上午','執行加強項目：{focus}'],['下午','{route}、募集建檔照常；有帶看師父陪同、當天檢討'],['交出','當天數字與帶看檢討']]],
[4,'加強實作','加強',[['上午','執行加強項目：{focus}'],['下午','{route}、募集建檔照常；有帶看師父陪同、當天檢討'],['交出','當天數字與帶看檢討']]],
[4,'加強實作','加強',[['上午','執行加強項目：{focus}'],['下午','{route}、募集建檔照常；有帶看師父陪同、當天檢討'],['交出','當天數字與帶看檢討']]],
[4,'第四週檢核','檢核',[['上午','執行加強項目：{focus}'],['下午','參加第四週檢核，準備結訓'],['交出','加強前後的數字比較']]],
[5,'整理與發表','發表',[['上午','從 CRM 和實習護照拉出四週數字，做 10 分鐘簡報'],['下午','店內發表、師父總評、跟店長談後續'],['交出','成果簡報']]],
[5,'交接','交接',[['上午','負責的客戶、帶看中的案子交回師父，刪除手機裡的客戶資料'],['下午','寫給下一梯實習生的一頁建議，領結訓證明'],['交出','交接清單']]]];

const ipMkT = (i, arr, p) => arr.map((t, j) => ({ id: i + '-' + (p || '') + j, slot: t[0], text: t[1] }));
const IP_DAYS = IP_D.map((x, i) => ({
  i, w: x[0], title: x[1], short: x[2], tasks: ipMkT(i, x[3]),
  routes: x[4] ? Object.fromEntries(Object.entries(x[4]).map(([k, v]) => [k, { title: v[0], short: v[1], tasks: ipMkT(i, v[2], k[0]) }])) : null
}));
IP_DAYS.forEach(d => { const same = IP_DAYS.filter(e => e.w === d.w); d.dn = same.indexOf(d) + 1; d.label = d.w === 5 ? `第 ${28 + d.dn} 天` : `第 ${d.dn} 天`; });

/* 依路線算出這一天實際要做的事。第 3 週第 1 天是「共同任務＋路線下午任務」。 */
function ipDayOf(i, pr) {
  const d = IP_DAYS[i];
  if (!d.routes) return d;
  const r = pr && pr.track && d.routes[pr.track];
  if (d.tasks.length) {
    const t = d.tasks, x = r ? r.tasks : [];
    return { ...d, tasks: t.filter(a => a.slot !== '交出').concat(x, t.filter(a => a.slot === '交出')) };
  }
  return r ? { ...d, ...r } : { ...d, title: '依路線安排', short: '依路線', tasks: [] };
}

const IP_CHECKS = {
  1: ['三個案件都到過現場，基本資料和店內資料一致', '每案都在看屋當天用黃金十渠道或六象限完成分析', '每案 DM、宣傳簡訊各一份，資訊正確、賣點清楚，廣告已發出'],
  2: ['募集量達到本週目標', '抽查 5 筆建檔：必填欄位齊全、資料有來源、沒有重複', '用 House AI 整理出商圈主力案，說得出判斷理由', '派報和社區管理員、店家拜訪都做過，有紀錄'],
  3: ['產生帶看機會', '每次帶看都有師父陪同和當天檢討紀錄', '寫下要調整的客戶互動方式', '定好第四週的加強項目'],
  4: ['加強項目跟第三週比有改善', '帶看都有陪同和檢討紀錄'],
  5: ['四週檢核都完成', '每日日誌齊全', '店內發表完成', '客戶資料交接完成']
};
const IP_CHECKS3 = {
  walk: ['商圈地圖與新成屋清單完成，每天依時段到定點派報', '至少一個新成屋社區建檔完成', '社區買方代尋開發信寄出，寄送與戶籍地拜訪都有紀錄'],
  visit: ['商圈資料庫建好，商圈標準品已設定在房地，募集至少 10 筆', '三封開發信完成，名單都已寄出', '第 3、4 天每天跑線約 15 條，每條都有 CRM 紀錄', '話術練習過，第 5 天依檢討調整，追蹤線持續拜訪']
};
const ipItems = (w, pr) => {
  const b = IP_CHECKS[w].map((t, k) => ({ k: 'i' + k, t }));
  return (w === 3 && pr && pr.track && IP_CHECKS3[pr.track])
    ? b.concat(IP_CHECKS3[pr.track].map((t, j) => ({ k: 'r' + pr.track + j, t }))) : b;
};

const IP_LEVELS = [[0, '見習生'], [150, '新秀'], [400, '開發手'], [750, '帶看手'], [1150, '準經紀人'], [1600, '結訓戰將']];
const IP_BADGES = [
['motto', '誓', '立下宣言', '寫下自己的實習宣言', 0, c => !!c.pr.motto],
['hi', '聲', '第一聲招呼', '完成第 1 天（任務全部勾完並交出日誌）', 0, c => c.stamped(0)],
['site', '勘', '踏勘三案', '第 2、3、4 天都完成（三個案件都跑完）', 0, c => c.stamped(1) && c.stamped(2) && c.stamped(3)],
['w1', '壹', '第一週通關', '通過第一週檢核', 0, c => c.passed(1)],
['crm', '檔', '建檔職人', 'CRM 建檔累計 20 筆', 0, c => c.sum.crm >= 20],
['rec', '募', '募集新星', '同業募集累計 10 筆', 0, c => c.sum.rec >= 10],
['w2', '貳', '第二週通關', '通過第二週檢核', 0, c => c.passed(2)],
['route', '路', '選定路線', '第三週選好自己的路線', 0, c => !!c.pr.track],
['show', '看', '第一次帶看', '帶看累計 1 次', 0, c => c.sum.show >= 1],
['w3', '參', '第三週通關', '通過第三週綜合評估', 0, c => c.passed(3)],
['focus', '強', '自我突破', '第四週選好加強項目', 0, c => (c.pr.focus || []).length > 0],
['w4', '肆', '第四週通關', '通過第四週檢核', 0, c => c.passed(4)],
['fire', '火', '火力全開', '連續 5 天收尾', 1, c => c.best >= 5],
['burn', '燃', '不熄的火', '連續 10 天收尾', 1, c => c.best >= 10],
['like', '讚', '人氣王', '收到 5 則鼓勵', 1, c => c.cheers.length >= 5],
['grad', '結', '結訓', '22 天全部蓋章並通過結訓檢核', 0, c => c.stampN === IP_DAYS.length && c.passed(5)]];
const IP_CARDS = [['鼓勵', '今天被拒絕的每一次，都在幫你把話說得更順。'], ['鼓勵', '你已經比第一天的自己，多會了好幾件事。'], ['鼓勵', '慢慢來比較快。今天做紮實，明天就輕鬆一點。'], ['鼓勵', '會累，代表你真的有在動。今晚早點休息。'], ['鼓勵', '師父看得到你的努力，數字會慢慢跟上。'], ['鼓勵', '不用每天都很厲害，只要每天都有出現。'], ['鼓勵', '今天的你，又往成交靠近了一步。'], ['心法', '客戶記得的不是你講了多少，而是你聽懂了多少。'], ['心法', '資料找得完整，客戶問什麼都不慌。'], ['心法', '帶看前多走一遍路線，現場就少一次尷尬。'], ['心法', '先講缺點的人，客戶比較願意相信他講的優點。'], ['心法', '每一筆建檔，都是未來的一通電話。'], ['心法', '熟悉案源，是你開口時的底氣。'], ['心法', '名單不會自己長大，回訪才會。'], ['小挑戰', '明天晨會導讀，多加一句你自己的看法。'], ['小挑戰', '明天主動跟一位還沒聊過的同事請教一件事。'], ['小挑戰', '明天回訪一位這週聯絡過的人，問他最近好嗎。'], ['小挑戰', '明天把自我介紹講給一位新朋友聽。'], ['小挑戰', '明天找一則你覺得寫得好的物件文案，記下它好在哪裡。'], ['小挑戰', '明天挑一間你最熟的案子，練習三分鐘講完它的賣點。']];
const IP_STICKERS = ['讚啦', '衝一波', '穩穩的', '有進步', '太強了', '辛苦了'];
/* 八角框架：當初設計每個機制的依據。畫面上只對院長顯示。 */
const IP_OCT = [['使命感', '實習宣言；從見習生一路升到結訓戰將的旅程'], ['成就感', '每天蓋章、經驗值與等級、每週通關徽章'], ['創意與回饋', '第二週兩種開發方式都試做，第三週自己選路線、每天的任務跟著路線走；第四週自己選加強項目'], ['所有權', '自己的護照、徽章牆、累積數字'], ['社交影響', '同梯進度、動態按讚、師父與同梯送鼓勵'], ['稀缺性', '完成本週才解鎖下一週'], ['未知與好奇', '每次收尾翻一張隨機鼓勵卡；三枚隱藏徽章'], ['損失與避免', '連續收尾的火焰；中斷就要重新累積']];

/* ---------- 資料層。沿用全域 DB ＋ save()，同步交給 sync.js ---------- */
const ipDB = () => (DB.intern || (DB.intern = { members: {}, progress: {}, checks: {}, logs: {}, feed: [], cheers: [], likes: {} }));
const ipPr = id => (ipDB().progress[id] || (ipDB().progress[id] = { tasks: {}, ann: {}, focus: [] }));
const ipCk = id => (ipDB().checks[id] || (ipDB().checks[id] = { items: {}, notes: {} }));
const ipLogs = id => (ipDB().logs[id] || (ipDB().logs[id] = {}));
/* 每位學員都有自己的護照，不用先被加進名冊。
   intern_members 現在只記一件事：誰帶他（師父在後台 → 人員與角色設定）。 */
const ipInterns = () => DB.users.filter(isStu).map(u => u.id).sort((a, b) => a.localeCompare(b));
const ipMentorOf = id => (ipDB().members[id] || {}).mentor || '';
/* 師父＝助教、店長＝院長與秘書。沒有另一套身分。 */
const ipStaff = () => can(ME, 'review');            // 院長、秘書、助教
const ipAdmin = () => can(ME, 'admin');             // 院長、秘書
/* 檢核與檢核意見：院長、秘書、助教都能按，跟畫面上其他幹部權限一致。
   原本限定「院長、秘書，或名冊上指定給他的師父」—— 實際運作時助教常要
   互相代班，指定的那位不在就卡住了。名冊上的師父仍然會顯示在護照上，
   只是不再當成按檢核的門檻。
   ⚠️ 資料庫那邊是 18_intern_ta_check.sql 把 intern_checks 的寫入改成
      is_staff()。兩邊要一致，不然助教按了會被 RLS 退回、整次同步失敗。 */
const ipCanCheck = id => ipStaff();
const ipJoined = u => isStu(u);
const ipLv = xp => { let n = 0; IP_LEVELS.forEach((l, i) => { if (xp >= l[0]) n = i; }); return { n: n + 1, title: IP_LEVELS[n][1], lo: IP_LEVELS[n][0], hi: (IP_LEVELS[n + 1] || [null])[0] }; };
const ipAgo = iso => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return '剛剛';
  if (s < 3600) return Math.floor(s / 60) + ' 分鐘前';
  if (s < 86400) return Math.floor(s / 3600) + ' 小時前';
  return md(ymd(new Date(iso)));
};
const ipFill = (t, pr) => t
  .replace('{route}', pr.track ? IP_ROUTES[pr.track][3] : '依路線開發')
  .replace('{focus}', (pr.focus || []).length ? pr.focus.filter(k => IP_FOCUS[k]).map(k => IP_FOCUS[k][2]).join('、') : '第三週評估定下的項目');

function ipCtx(id) {
  const db = ipDB(), mem = db.members[id] || {}, pr = db.progress[id] || {}, tasks = pr.tasks || {};
  const ck = db.checks[id] || {}, logs = db.logs[id] || {};
  const items = w => ipItems(w, pr), ok = (w, k) => !!((ck.items || {})['w' + w] || {})[k];
  const task = t => !!tasks[t];
  const dayT = i => ipDayOf(i, pr).tasks;
  const dayTasks = i => { const t = dayT(i); return t.length > 0 && t.every(x => tasks[x.id]); };
  const stamped = i => dayTasks(i) && !!logs[i];
  const passed = w => items(w).every(it => ok(w, it.k));
  const days = w => IP_DAYS.filter(d => d.w === w);
  /* 上一週每天都蓋章，或上一週檢核通過，就解鎖下一週。已經動過的那一週
     也視為解鎖 —— 不然資料對不上時人會整個卡死。 */
  const unlocked = w => w === 1 || days(w - 1).every(d => stamped(d.i)) || passed(w - 1)
    || days(w).some(d => logs[d.i] || dayT(d.i).some(t => tasks[t.id]));
  let cur = IP_DAYS.findIndex(d => !stamped(d.i) && unlocked(d.w));
  if (cur < 0) cur = stamped(IP_DAYS.length - 1) ? IP_DAYS.length - 1 : (IP_DAYS.filter(d => unlocked(d.w)).pop() || IP_DAYS[0]).i;

  const sum = {}, wsum = {};
  IP_NUMS.forEach(([k]) => sum[k] = 0);
  [1, 2, 3, 4, 5].forEach(w => { wsum[w] = {}; IP_NUMS.forEach(([k]) => wsum[w][k] = 0); });
  Object.entries(logs).forEach(([di, l]) => {
    const w = IP_DAYS[di] ? IP_DAYS[di].w : 1;
    IP_NUMS.forEach(([k]) => { const v = Number((l.nums || {})[k]) || 0; sum[k] += v; wsum[w][k] += v; });
  });
  const idx = Object.keys(logs).map(Number).sort((a, b) => a - b);
  let streak = 0; if (idx.length) { let i = idx[idx.length - 1]; while (logs[i]) { streak++; i--; } }
  let best = 0, run = 0;
  for (let i = 0; i < IP_DAYS.length; i++) { if (logs[i]) { run++; best = Math.max(best, run); } else run = 0; }
  const stampN = IP_DAYS.filter(d => stamped(d.i)).length;
  const cheers = ipDB().cheers.filter(x => x.to === id).sort((a, b) => String(b.at).localeCompare(String(a.at)));

  const c = { id, mem, pr, ck, logs, task, dayT, dayTasks, stamped, items, ok, passed, unlocked, cur, sum, wsum, streak, best, stampN, cheers };
  const nTask = Object.values(tasks).filter(Boolean).length;
  const nOk = [1, 2, 3, 4, 5].reduce((s, w) => s + items(w).filter(it => ok(w, it.k)).length, 0);
  c.badges = IP_BADGES.filter(b => b[5](c)).map(b => b[0]);
  c.xp = nTask * 10 + idx.length * 20 + nOk * 15 + [1, 2, 3, 4].filter(passed).length * 100 + (passed(5) ? 150 : 0) + c.badges.length * 30 + cheers.length * 5;
  c.lv = ipLv(c.xp);
  c.waitCheck = [1, 2, 3, 4, 5].filter(w => days(w).every(d => stamped(d.i)) && !passed(w));
  c.waitReply = Object.values(logs).filter(l => !l.reply).length;
  return c;
}

/* 動態是「算出來的」，不是「記下來的」。
 *
 * 原本的作法是達成時寫一則動態、並在 progress.ann 裡記住已經播報過。
 * 問題是只進不出：任務取消勾選、檢核按掉之後，人明明已經不符合條件，
 * 那幾則動態還掛在牆上，而且 ann 記著「播報過了」，再達成一次也不會重發。
 *
 * 改成每次資料有變就重算一次「這個人現在成立哪些事」，拿去跟牆上既有的
 * 比對：少的補上、多的撤掉。動態於是永遠等於當下的真實狀態。
 * 每一則的 kind 就是它主張的那件事（badge:w1、level:2、pass:3、stamp:5），
 * 比對靠它。沒有冒號的是舊版留下來的，對不上就會被清掉 —— 正好把先前
 * 誤寫到別人帳上的那幾則一併收乾淨。
 */
function ipFeedKeys(c) {
  const m = new Map();
  IP_DAYS.forEach(d => {
    if (!c.stamped(d.i)) return;
    const dd = ipDayOf(d.i, c.pr);
    m.set('stamp:' + d.i, `完成${dd.w === 5 ? '' : IP_WEEKS[dd.w][0] + ' '}${dd.label}「${dd.title}」`);
  });
  [1, 2, 3, 4, 5].forEach(w => { if (c.passed(w)) m.set('pass:' + w, `通過${w === 5 ? '結訓' : IP_WEEKS[w][0]}檢核`); });
  c.badges.forEach(b => { const def = IP_BADGES.find(x => x[0] === b); m.set('badge:' + b, `獲得徽章「${def[2]}」`); });
  for (let n = 2; n <= c.lv.n; n++) m.set('level:' + n, `升到 Lv${n}「${IP_LEVELS[n - 1][1]}」`);
  if (c.pr.track) m.set('route:' + c.pr.track, `選了第三週路線：${IP_ROUTES[c.pr.track][0]}`);
  return m;
}
function ipAnnounce(id) {
  const db = ipDB(), c = ipCtx(id), want = ipFeedKeys(c);
  const have = new Map();
  db.feed.forEach(f => { if (f.who === id && f.kind) have.set(f.kind, f); });

  const stale = db.feed.filter(f => f.who === id && !want.has(f.kind));
  if (stale.length) {
    const gone = new Set(stale.map(f => f.id));
    db.feed = db.feed.filter(f => !gone.has(f.id));
    gone.forEach(fid => { if (db.likes) delete db.likes[fid]; });
  }

  let said = 0;
  for (const [k, body] of want) {
    if (have.has(k)) continue;
    db.feed.unshift({ id: uid('if'), who: id, kind: k, body, at: new Date().toISOString() });
    // 只替徽章與升級跳提示，而且最多兩則 —— 第一次重算可能一口氣補上十幾則
    if (ME.id === id && said < 2 && (k.startsWith('badge:') || k.startsWith('level:'))) { toast(body + '！'); said++; }
  }
}
/* 手動補一則（目前只有蓋章當下用得到，內容之後會由 ipAnnounce 接手維護） */
const ipFeed = (who, kind, body) => { ipDB().feed.unshift({ id: uid('if'), who, kind, body, at: new Date().toISOString() }); };

/* ---------- 畫面 ---------- */
const ipSeal = (id, cls) => `<span class="ip-seal ${cls || ''}" aria-hidden="true">${esc((uName(id) || '？').slice(0, 1))}</span>`;
const IP_FLAME = `<svg viewBox="0 0 52 64" aria-hidden="true"><path d="M26 2c4 12 18 18 18 36a18 18 0 0 1-36 0c0-9 5-14 8-20 1 6 4 9 7 10-2-10 0-19 3-26z" fill="currentColor"/></svg>`;

const ipViewId = () => {
  if (UI.ipView && IX.u.get(UI.ipView) && isStu(IX.u.get(UI.ipView))) return UI.ipView;
  return isStu(ME) ? ME.id : null;        // 幹部要自己點，不預設任何人
};

V.intern = () => {
  const mine = ipJoined(ME);
  const id = ipViewId();
  const sub = mine ? '每天把任務勾完、交出收尾日誌，就蓋一枚章。22 天蓋滿就結訓。' : '看實習生的護照、確認每週檢核、回覆收尾日誌。';
  /* 幹部：護照直接展在名單那張卡片底下（ipRoster 裡處理），不要再在頁尾
     擺一份 —— 不然點完還要捲到最下面才看得到。 */
  let h = ipStaff() ? ipRoster(id) : (id ? ipPassport(id)
    : `<section class="card empty"><b>你還不是實習生</b><p class="mute" style="margin-top:6px">這一頁是給學員用的。</p></section>`);
  return ph('實習護照', sub) + `<div class="ip">${h}</div>`;
};

/* 幹部：實習生一覽，依梯次收合 */
function ipRoster(sel) {
  const ids = ipInterns();
  const card = id => {
    const c = ipCtx(id), d = ipDayOf(c.cur, c.pr), mt = ipMentorOf(id);
    return `<article class="card" style="display:grid;gap:10px">
      <div class="row" style="gap:10px;align-items:center">${ipSeal(id)}<div style="flex:1">
        <b style="font-size:17px">${esc(uName(id))}</b> <span class="mute" style="font-size:13px">${esc(id)}</span>
        <div class="mute" style="font-size:13px">師父 ${esc(mt ? uName(mt) : '未指定')}・Lv${c.lv.n} ${esc(c.lv.title)}</div></div>
        <div style="text-align:center;min-width:52px"><b style="font:700 22px/1 'Noto Serif TC',serif;color:var(--red)">${c.streak}</b><div class="mute" style="font-size:11px">連續</div></div></div>
      <div class="ip-prog"><i style="width:${Math.round(c.stampN / IP_DAYS.length * 100)}%"></i></div>
      <div style="font-size:14px">目前：${c.cur === IP_DAYS.length - 1 && c.stampN === IP_DAYS.length ? '已結訓' : `${d.w === 5 ? '結訓' : IP_WEEKS[d.w][0]}${d.label}「${esc(d.title)}」`}・已蓋 ${c.stampN} / ${IP_DAYS.length} 枚</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${c.waitCheck.length ? `<span class="tag hot">待檢核：${c.waitCheck.map(w => w === 5 ? '結訓' : IP_WEEKS[w][0]).join('、')}</span>` : ''}${c.waitReply ? `<span class="tag">${c.waitReply} 篇日誌待回覆</span>` : ''}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm ${id === sel ? 'pri' : ''}" data-act="ipPick" data-id="${esc(id)}" aria-expanded="${id === sel}">${id === sel ? '收起護照' : '看護照'}</button>${ipAdmin() && (c.stampN || Object.keys(c.logs).length || Object.keys(c.pr.tasks || {}).length) ? `<button class="btn sm ghost danger" data-act="ipClear" data-id="${esc(id)}">清除紀錄</button>` : ''}</div>
    </article>`;
  };

  if (!UI.ipOpen) { const c0 = DB.cohorts.slice().sort((a, b) => b.start.localeCompare(a.start))[0]; UI.ipOpen = c0 ? { [c0.id]: true } : {}; }
  const cos = DB.cohorts.slice().sort((a, b) => b.start.localeCompare(a.start));
  const body = cos.map(co => {
    const list = ids.filter(id => (IX.u.get(id) || {}).cohort === co.id);
    if (!list.length) return '';
    const open = !!UI.ipOpen[co.id];
    const n = list.filter(id => ipCtx(id).stampN > 0).length;
    return `<div style="margin-top:10px"><button class="exp" data-act="ipOpenCo" data-k="${esc(co.id)}" aria-expanded="${open}">${open ? '−' : '+'} <b>${esc(co.name)}</b></button>
      <span class="mute" style="font-size:13px"> ${list.length} 位・${n} 位已開始</span>
      ${open ? `<div class="grid2" style="align-items:start;margin-top:8px">${list.map(id =>
        card(id) + (id === sel ? `<div class="ip-inline">${ipPassport(id)}</div>` : '')).join('')}</div>` : ''}</div>`;
  }).join('');

  return `<section style="margin-bottom:18px"><h3 class="h3">實習生 <span class="mute">${ids.length} 位</span></h3>
    <p class="mute" style="font-size:13.5px;margin:4px 0 0">每位學員都有自己的實習護照。展開梯次後按「看護照」，護照就展在那張卡片下面；再按一次收起來。<br>師父在「後台管理 → 人員與角色」的<b>實習師父</b>欄指定，只有院長與秘書能改。</p>
    ${body || '<p class="mute">還沒有學員。</p>'}</section>`;
}
ACT.ipOpenCo = el => { const k = el.dataset.k; UI.ipOpen[k] = !UI.ipOpen[k]; render(); };

function ipPassport(id) {
  const c = ipCtx(id), isMe = ME.id === id, canEdit = isMe || ipStaff();
  const i = (UI.ipDay != null && UI.ipDay >= 0 && UI.ipDay < IP_DAYS.length) ? UI.ipDay : c.cur;
  const d = ipDayOf(i, c.pr), un = c.unlocked(d.w);
  const lv = c.lv, pct = lv.hi ? Math.round((c.xp - lv.lo) / (lv.hi - lv.lo) * 100) : 100;
  const mt = c.mem.mentor;

  const motto = UI.ipMotto && isMe
    ? `<form data-form="ipMotto" class="row" style="gap:6px;margin-top:8px"><input name="motto" maxlength="60" value="${esc(c.pr.motto || '')}" placeholder="例如：成為客戶第一個想到的房仲" style="flex:1 1 16em"><button class="btn sm pri">儲存</button><button type="button" class="btn sm" data-act="ipMottoNo">取消</button></form>`
    : (c.pr.motto
      ? `<p class="ip-motto">實習宣言 <q>${esc(c.pr.motto)}</q>${isMe ? ' <button class="btn sm ghost" data-act="ipMottoGo">修改</button>' : ''}</p>`
      : (isMe ? `<p class="ip-motto"><button class="btn sm" data-act="ipMottoGo">寫下你的實習宣言</button> <span class="mute" style="font-size:13px">寫下為什麼來、想成為什麼樣的房仲</span></p>` : '<p class="mute">還沒寫實習宣言</p>'));

  const hero = `<section class="ip-hero">${ipSeal(id, 'big')}<div>
    <div class="ip-name"><h2>${esc(uName(id))}</h2><span class="ip-lv">Lv${lv.n} ${esc(lv.title)}</span></div>
    <div class="ip-xp"><div class="ip-bar"><i style="width:${pct}%"></i></div><span>${c.xp}${lv.hi ? ' / ' + lv.hi : ''} 經驗值</span></div>
    ${motto}
    <div class="ip-meta"><span>師父 ${esc(mt ? uName(mt) : '未指定')}</span>${c.mem.start ? `<span>開始日 ${esc(c.mem.start)}</span>` : ''}<span>已完成 ${c.stampN} / ${IP_DAYS.length} 天</span></div></div>
    <div class="ip-flame ${c.streak ? '' : 'cold'}">${IP_FLAME}<b>${c.streak}</b><span>次連續收尾</span></div></section>`;

  const rows = [1, 2, 3, 4, 5].map(w => {
    const ds = IP_DAYS.filter(x => x.w === w), opened = c.unlocked(w);
    const cells = ds.map(x0 => {
      const x = ipDayOf(x0.i, c.pr), s = c.stamped(x.i);
      const half = !s && (c.logs[x.i] || x.tasks.some(t => c.task(t.id)));
      const cls = ['ip-cell', s ? 'on' : '', half ? 'half' : '', x.i === c.cur && !s ? 'cur' : '', x.i === i ? 'sel' : '', opened ? '' : 'lock'].join(' ');
      return `<button class="${cls}" data-act="ipDayGo" data-i="${x.i}" aria-label="${IP_WEEKS[w][0]} ${x.label} ${esc(x.title)}${s ? ' 已蓋章' : ''}"><span class="n">${w === 5 ? 28 + x.dn : x.dn}</span><span class="t">${esc(x.short)}</span>${s ? '<span class="st">完成</span>' : ''}</button>`;
    }).join('') + (ds.length < 5 ? '<span class="ip-cell hide"></span>'.repeat(5 - ds.length) : '');
    return `<div class="ip-row"><div class="ip-wk"><b>${IP_WEEKS[w][0]}</b><span>${IP_WEEKS[w][1]}${opened ? '' : '・完成上一週解鎖，可先點開預覽'}</span></div>
      <div class="ip-cells">${cells}</div>
      <div class="ip-chk ${c.passed(w) ? 'ok' : ''}">${c.passed(w) ? '通過' : '檢核'}</div></div>`;
  }).join('');
  const pass = `<section class="ip-pass"><div class="row" style="justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:10px">
    <h3 style="font:700 20px/1.2 'Noto Serif TC',serif;margin:0">實習護照</h3>
    <span class="mute" style="font-size:13px">已蓋 <b class="t-hot">${c.stampN}</b> / ${IP_DAYS.length} 枚章・任務全部完成並交出收尾日誌才蓋章</span></div>${rows}</section>`;

  return hero + pass + ipToday(c, i, d, un, canEdit) + ipExtras(c, canEdit);
}

/* 今天這一頁：任務、收尾日誌、本週檢核 */
function ipToday(c, i, d, un, canEdit) {
  const id = c.id, isMe = ME.id === id, s = c.stamped(i);
  const mayTick = canEdit && un;

  let extra = '';
  if (d.w === 3 && c.pr.track && d.dn > 1 && !UI.ipRoute) {
    extra = `<div class="ip-panel row" style="gap:8px 14px;align-items:center"><span>你的路線：<b>${esc(IP_ROUTES[c.pr.track][0])}</b></span><span class="mute" style="font-size:13px">每天做：${esc(IP_ROUTES[c.pr.track][2])}</span>${mayTick ? '<button class="btn sm" data-act="ipRouteGo">改路線</button>' : ''}</div>`;
  } else if (d.w === 3) {
    extra = `<div class="ip-panel"><b>選你的第三週路線</b><p class="mute" style="font-size:13px;margin:4px 0 10px">先回顧第二週同業募集和商圈拜訪試做的感受，跟店長、師父討論後自己選。選好後，第 1 天下午和第 2–5 天會出現這條路線的任務和檢核。</p>
      <div class="grid2">${Object.entries(IP_ROUTES).map(([k, r]) => `<button class="ip-opt ${c.pr.track === k ? 'on' : ''}" data-act="ipRoute" data-v="${k}"${mayTick ? '' : ' disabled'}><b>${esc(r[0])}</b><span>適合：${esc(r[1])}</span><span>每天做：${esc(r[2])}</span></button>`).join('')}</div></div>`;
  }
  if (d.w === 4) {
    const f = c.pr.focus || [];
    extra = `<div class="ip-panel"><b>選 1–2 個加強項目</b><p class="mute" style="font-size:13px;margin:4px 0 10px">依第三週評估，挑出比較不足的地方。</p>
      <div class="grid2">${Object.entries(IP_FOCUS).map(([k, r]) => `<button class="ip-opt ${f.includes(k) ? 'on' : ''}" data-act="ipFocus" data-v="${k}"${mayTick ? '' : ' disabled'}><b>${esc(r[0])}</b><span>加強方式：${esc(r[1])}</span></button>`).join('')}</div></div>`;
  }

  const groups = ['上午', '下午', '交出'].map(slot => {
    const ts = d.tasks.filter(t => t.slot === slot);
    if (!ts.length) return '';
    return `<p class="ip-slot">${slot}</p>` + ts.map(t => {
      const done = c.task(t.id), by = done && c.pr.tasks[t.id].by;
      return `<button class="ip-task ${done ? 'done' : ''}" role="checkbox" aria-checked="${done}" data-act="ipTask" data-t="${esc(t.id)}" data-i="${i}"${mayTick ? '' : ' disabled'}><span class="box"></span><span>${esc(ipFill(t.text, c.pr))}${by && by !== id ? `<small>${esc(uName(by))} 代勾</small>` : ''}</span></button>`;
    }).join('');
  }).join('');
  const noRoute = d.routes && !c.pr.track ? `<p class="mute" style="font-size:13px">${IP_DAYS[i].tasks.length ? '選好路線後，下午會出現這條路線要做的事。' : '這一天的任務照路線安排，請先在上面選好第三週路線。'}</p>` : '';

  const l = c.logs[i] || {};
  const nums = IP_NUMS.map(([k, n]) => `<div class="ip-num"><span>${n}</span><div class="ip-stp"><button type="button" data-act="ipStep" data-v="-1" aria-label="${n}減一"${mayTick ? '' : ' disabled'}>−</button><input name="n_${k}" inputmode="numeric" aria-label="${n}" value="${esc(String((l.nums || {})[k] ?? 0))}"${mayTick ? '' : ' disabled'}><button type="button" data-act="ipStep" data-v="1" aria-label="${n}加一"${mayTick ? '' : ' disabled'}>+</button></div></div>`).join('');
  const reply = l.reply ? `<div class="ip-reply"><b>${esc(uName(l.reply.by))} 回覆</b> <span class="mute" style="font-size:13px">${ipAgo(l.reply.at)}</span><br>${esc(l.reply.text)}</div>` : '';
  const replyBox = (l.at && ipStaff() && !isMe) ? `<form data-form="ipReply" style="margin-top:10px"><input type="hidden" name="i" value="${i}"><label class="f">${l.reply ? '修改回覆' : '回覆這篇日誌'}<textarea name="text" rows="2" placeholder="給一句具體的回饋或鼓勵">${esc(l.reply ? l.reply.text : '')}</textarea></label><button class="btn sm" style="margin-top:8px">送出回覆</button></form>` : '';
  const log = `<form class="ip-panel" data-form="ipLog"><input type="hidden" name="i" value="${i}">
    <b>收尾日誌</b><p class="mute" style="font-size:13px;margin:4px 0 0">${l.at ? `已在 ${ipAgo(l.at)} 交出${l.by && l.by !== id ? `（${esc(uName(l.by))} 代填）` : ''}，可以再修改。` : '今天的數字，沒有就填 0。'}</p>
    <div class="ip-nums">${nums}</div>
    <label class="f">今天做了什麼<textarea name="did" rows="2"${mayTick ? '' : ' disabled'}>${esc(l.did || '')}</textarea></label>
    <label class="f">卡在哪裡<textarea name="stuck" rows="2"${mayTick ? '' : ' disabled'}>${esc(l.stuck || '')}</textarea></label>
    <label class="f">明天要改什麼<textarea name="nxt" rows="2"${mayTick ? '' : ' disabled'}>${esc(l.nxt || '')}</textarea></label>
    <div class="row" style="gap:8px;margin-top:12px">${l.at && mayTick ? `<button type="button" class="btn ghost danger" data-act="ipLogDel" data-i="${i}">刪除這篇</button>` : ''}
      <button class="btn pri" style="flex:1"${mayTick ? '' : ' disabled'}>${l.at ? '更新日誌' : '交出日誌'}</button></div>${reply}${replyBox}</form>`;

  const w = d.w, wk = c.wsum[w], mayChk = ipCanCheck(id) && !isMe;
  const hint = k => w === 2 && k === 'i0' ? `本週記錄募集 ${wk.rec} 筆` : w === 3 && k === 'i0' ? `本週約看 ${wk.appt} 組、帶看 ${wk.show} 次` : w === 5 && k === 'i1' ? `已交 ${Object.keys(c.logs).length} / ${IP_DAYS.length} 篇日誌` : '';
  const note = (c.ck.notes || {})['w' + w] || '';
  const chk = `<div class="card"><div class="row" style="gap:10px;align-items:baseline;flex-wrap:wrap">
    <b style="font:700 18px/1.2 'Noto Serif TC',serif">${w === 5 ? '結訓' : IP_WEEKS[w][0]}檢核</b>
    <span class="tag ${c.passed(w) ? 'ok' : ''}">${c.passed(w) ? '已通過' : `${c.items(w).filter(it => c.ok(w, it.k)).length} / ${c.items(w).length} 項`}</span>
    <span class="mute" style="font-size:13px">${mayChk ? '確認後按「確認」，全部確認就通過' : '由店長或助教確認'}</span></div>
    ${w === 3 && !c.pr.track ? '<p class="mute" style="font-size:13px;margin:8px 0 0">選好路線後，會再多出這條路線自己的檢核項目。</p>' : ''}
    <ul class="ip-list">${c.items(w).map(({ k, t }) => {
    const o = c.ok(w, k), it = o ? c.ck.items['w' + w][k] : null, h = hint(k);
    return `<li><span class="ip-mk ${o ? 'ok' : ''}">${o ? '✓' : ''}</span><div style="flex:1">${esc(t)}${h ? `<div class="mute" style="font-size:13px">${h}</div>` : ''}${it ? `<div class="mute" style="font-size:13px">${esc(uName(it.by))} 確認・${ipAgo(it.at)}</div>` : ''}</div>${mayChk ? `<button class="btn sm" data-act="ipChk" data-w="${w}" data-k="${esc(k)}">${o ? '取消' : '確認'}</button>` : ''}</li>`;
  }).join('')}</ul>
    ${mayChk ? `<form data-form="ipNote" style="margin-top:10px"><input type="hidden" name="w" value="${w}"><label class="f">檢核意見<textarea name="text" rows="2">${esc(note)}</textarea></label><button class="btn sm" style="margin-top:8px">儲存意見</button></form>` : (note ? `<div class="ip-reply"><b>檢核意見</b><br>${esc(note)}</div>` : '')}</div>`;

  return `<section class="ip-today"><div class="row" style="gap:10px;align-items:center;flex-wrap:wrap">
    <button class="ip-arrow" data-act="ipStepDay" data-v="-1" aria-label="前一天"${i > 0 ? '' : ' disabled'}>‹</button>
    <div><span class="mute" style="font-size:13px;font-weight:700">${d.w === 5 ? '結訓' : IP_WEEKS[d.w][0]}・${d.label}</span><h3 style="font:700 24px/1.2 'Noto Serif TC',serif;margin:0">${esc(d.title)}</h3></div>
    <button class="ip-arrow" data-act="ipStepDay" data-v="1" aria-label="後一天"${i < IP_DAYS.length - 1 ? '' : ' disabled'}>›</button>
    <span class="tag ${s ? 'hot' : ''}">${s ? '已蓋章' : un ? (i === c.cur ? '進行中' : '可以補做') : '尚未解鎖・預覽'}</span>
    ${i !== c.cur ? '<button class="btn sm" data-act="ipToday">回到今天</button>' : ''}</div>
    ${extra}
    <div class="ip-grid"><div>${noRoute}${groups}${un ? '' : '<p class="mute" style="font-size:13px">這一週還沒解鎖，先讓你看內容；上一週每天都蓋章，或通過上一週檢核，就能開始做。</p>'}</div><div>${log}</div><div class="ip-wide">${chk}</div></div></section>`;
}

/* 徽章、累積、鼓勵、動態 */
function ipExtras(c, canEdit) {
  const id = c.id, isMe = ME.id === id;
  const bdg = `<div class="card"><b>徽章牆 <span class="mute" style="font-weight:400">${c.badges.length} / ${IP_BADGES.length}</span></b>
    <div class="ip-badges">${IP_BADGES.map(b => { const has = c.badges.includes(b[0]), show = has || !b[4];
      return `<div class="ip-badge ${has ? '' : 'no'}" title="${esc(b[3])}"><span class="ip-seal gold">${show ? b[1] : '？'}</span><b>${show ? esc(b[2]) : '隱藏徽章'}</b><span>${show ? esc(b[3]) : '繼續努力就會出現'}</span></div>`; }).join('')}</div></div>`;
  const tot = `<div class="card"><b>累積數字</b><div class="ip-tot">${IP_NUMS.map(([k, n]) => `<div><b>${c.sum[k]}</b><span>${n}</span></div>`).join('')}</div></div>`;
  const send = !isMe && canEdit ? `<form data-form="ipCheer" style="margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
    <input type="hidden" name="to" value="${esc(id)}">
    <b style="font-size:14px">送 ${esc(uName(id))} 一個鼓勵</b>
    <div class="ip-stks">${IP_STICKERS.map((x, k) => `<label class="ip-stk"><input type="radio" name="sticker" value="${esc(x)}"${k === 0 ? ' checked' : ''}><span>${x}</span></label>`).join('')}</div>
    <input name="text" maxlength="80" placeholder="想說的話（可留空）" style="margin-top:8px">
    <button class="btn sm pri" style="margin-top:8px">送出</button></form>` : '';
  const ch = `<div class="card"><b>收到的鼓勵 <span class="mute" style="font-weight:400">${c.cheers.length}</span></b>
    ${c.cheers.slice(0, 8).map(x => `<div class="ip-cheer">${ipSeal(x.from, 'sm')}<div style="flex:1"><span class="ip-tag">${esc(x.sticker)}</span> <b>${esc(uName(x.from))}</b> <span class="mute" style="font-size:13px">${ipAgo(x.at)}</span>${x.body ? `<p style="margin:2px 0 0">${esc(x.body)}</p>` : ''}</div>${(x.from === ME.id || ipAdmin()) ? `<button class="btn sm ghost danger" data-act="ipCheerDel" data-id="${esc(x.id)}" title="收回這個鼓勵">收回</button>` : ''}</div>`).join('') || '<p class="mute" style="font-size:14px;margin-top:8px">還沒有，表現好的時候師父和同梯會送來。</p>'}${send}</div>`;

  const likes = ipDB().likes || {};
  const items = ipDB().feed.slice(0, 40);
  const feed = `<div class="card ip-wide"><b>實習動態</b>
    ${items.length ? `<ul class="ip-list">${items.map(f => { const lk = likes[f.id] || [], on = lk.includes(ME.id);
      return `<li>${ipSeal(f.who, 'sm')}<div style="flex:1"><b>${esc(uName(f.who))}</b> ${esc(f.body)}<div class="mute" style="font-size:13px">${ipAgo(f.at)}</div></div><button class="btn sm ${on ? 'pri' : 'ghost'}" data-act="ipLike" data-id="${esc(f.id)}" aria-pressed="${on}">讚 ${lk.length || ''}</button>${ipAdmin() ? `<button class="btn sm ghost danger" data-act="ipFeedDel" data-id="${esc(f.id)}" title="刪掉這一則">刪</button>` : ''}</li>`; }).join('')}</ul>`
      : '<p class="mute" style="font-size:14px;margin-top:8px">還沒有動態。第一個蓋章的人會出現在這裡。</p>'}</div>`;

  /* 八角框架：設計依據，只有院長看得到。秘書、助教、學員打開護照要看的是
     進度，不是設計說明。can(ME,'setDean') 是現成的「只有院長」判斷。 */
  const oct = can(ME, 'setDean') ? `<div class="card ip-wide"><b>八角框架怎麼用在這裡</b>
    <p class="mute" style="font-size:13px;margin:4px 0 8px">這段只有院長看得到。前四項讓人有動力又感覺好，是主軸；後面幾項製造緊張感，只輕量使用。</p>
    <div class="scroll"><table class="tbl"><tbody>${IP_OCT.map(o => `<tr><td class="nw"><b>${esc(o[0])}</b></td><td>${esc(o[1])}</td></tr>`).join('')}</tbody></table></div></div>` : '';

  return `<section class="ip-cols">${bdg}${tot}${ch}${feed}${oct}</section>`;
}

/* ---------- 動作 ---------- */
const ipTargetId = () => ipViewId();
const ipDayNow = c => (UI.ipDay != null && UI.ipDay >= 0 && UI.ipDay < IP_DAYS.length) ? UI.ipDay : c.cur;
/* 任務全勾完又交了日誌，才算蓋章 */
function ipStampCheck(id, i, was) {
  const c = ipCtx(id);
  if (was || !c.stamped(i)) return;
  const d = ipDayOf(i, c.pr);
  if (ME.id === id) { toast(`蓋章！${d.label}完成`); ipFlip(id, i); }
}
function ipFlip(id, i) {
  const l = (ipDB().logs[id] || {})[i]; if (!l) return;
  const card = IP_CARDS[(l.card ?? 0) % IP_CARDS.length];
  modal('收尾完成', `<div class="ip-card"><div class="k">${esc(card[0])}</div><div class="msg">${esc(card[1])}</div></div><div class="foot"><button class="btn pri" data-act="closeModal">收下</button></div>`);
}

ACT.ipPick = el => {
  const id = el.dataset.id;
  UI.ipView = UI.ipView === id ? null : id;   // 再按一次＝收起來
  UI.ipDay = null; render();
};
ACT.ipDayGo = el => { UI.ipDay = Number(el.dataset.i); render(); };
ACT.ipToday = () => { UI.ipDay = null; render(); };
ACT.ipStepDay = el => {
  const c = ipCtx(ipTargetId());
  UI.ipDay = Math.max(0, Math.min(IP_DAYS.length - 1, ipDayNow(c) + Number(el.dataset.v)));
  render();
};
/* 加減只動畫面上那一格，不重繪 —— 日誌其他欄位打到一半會被清掉 */
ACT.ipStep = el => {
  const inp = el.parentElement.querySelector('input'); if (!inp) return;
  inp.value = Math.max(0, (Number(inp.value) || 0) + Number(el.dataset.v));
};
ACT.ipTask = el => {
  const id = ipTargetId(), i = Number(el.dataset.i), t = el.dataset.t;
  const c = ipCtx(id), was = c.stamped(i), pr = ipPr(id);
  pr.tasks = pr.tasks || {};
  if (pr.tasks[t]) delete pr.tasks[t]; else pr.tasks[t] = { at: new Date().toISOString(), by: ME.id };
  ipStampCheck(id, i, was); ipAnnounce(id); save(); render();
};
ACT.ipRouteGo = () => { UI.ipRoute = true; render(); };
ACT.ipRoute = el => {
  const id = ipTargetId(), pr = ipPr(id), had = pr.track;
  pr.track = el.dataset.v; UI.ipRoute = false;
  ipAnnounce(id); save(); render();
};
ACT.ipFocus = el => {
  const id = ipTargetId(), pr = ipPr(id), v = el.dataset.v;
  const f = (pr.focus || []).slice();
  pr.focus = f.includes(v) ? f.filter(x => x !== v) : f.concat(v).slice(-2);
  ipAnnounce(id); save(); render();
};
ACT.ipMottoGo = () => { UI.ipMotto = true; render(); };
ACT.ipMottoNo = () => { UI.ipMotto = false; render(); };
FORMS.ipMotto = f => { ipPr(ME.id).motto = f.motto.value.trim().slice(0, 60); UI.ipMotto = false; ipAnnounce(ME.id); save(); render(); toast('已存實習宣言'); };

FORMS.ipLog = f => {
  const id = ipTargetId(), i = Number(f.i.value), c = ipCtx(id), was = c.stamped(i);
  const logs = ipLogs(id), old = logs[i];
  const nums = {}; IP_NUMS.forEach(([k]) => nums[k] = Math.max(0, Number(f['n_' + k].value) || 0));
  logs[i] = {
    nums, did: f.did.value.trim(), stuck: f.stuck.value.trim(), nxt: f.nxt.value.trim(),
    card: old && old.card != null ? old.card : Math.floor(Math.random() * IP_CARDS.length),
    reply: old ? old.reply : undefined, at: new Date().toISOString(), by: ME.id
  };
  ipStampCheck(id, i, was); ipAnnounce(id); save(); render();
  toast(old ? '日誌已更新' : (ME.id === id ? '已交出日誌' : '已代填日誌'));
};
/* 刪掉一篇日誌。這一天的章會跟著掉（蓋章要任務全勾完「而且」有日誌），
   連續收尾的火焰也會重算 —— 日誌本來就是收尾的唯一依據。 */
ACT.ipLogDel = async el => {
  const id = ipTargetId(), i = Number(el.dataset.i);
  const logs = ipLogs(id); if (!logs[i]) return;
  const d = ipDayOf(i, ipPr(id));
  if (!(await askConfirm(`刪除 <b>${esc(uName(id))}</b> 的${d.w === 5 ? '結訓' : IP_WEEKS[d.w][0]}${d.label}收尾日誌？<br>這一天的章會收回，連續收尾的天數也會重算。`, '刪除日誌'))) return;
  delete logs[i];
  ipAnnounce(id); save(); render(); toast('已刪除這篇日誌');
};

FORMS.ipReply = f => {
  const id = ipTargetId(), i = Number(f.i.value), t = f.text.value.trim();
  if (!t) return toast('先寫回覆內容');
  const l = ipLogs(id)[i]; if (!l) return toast('還沒有這篇日誌');
  l.reply = { text: t, by: ME.id, at: new Date().toISOString() };
  save(); render(); toast('已回覆日誌');
};
ACT.ipChk = el => {
  const id = ipTargetId(), w = Number(el.dataset.w), k = el.dataset.k;
  if (!ipCanCheck(id)) return toast('只有店長與助教能確認');
  const c = ipCtx(id), was = c.passed(w), ck = ipCk(id);
  ck.items = ck.items || {}; ck.items['w' + w] = ck.items['w' + w] || {};
  if (ck.items['w' + w][k]) delete ck.items['w' + w][k];
  else ck.items['w' + w][k] = { by: ME.id, at: new Date().toISOString() };
  if (!was && ipCtx(id).passed(w)) toast(`${uName(id)} 通過${w === 5 ? '結訓' : IP_WEEKS[w][0]}檢核！`);
  ipAnnounce(id); save(); render();
};
FORMS.ipNote = f => {
  const id = ipTargetId();
  /* 跟 ipChk 一樣擋一次。只靠「表單沒畫出來」不算擋住，而且存進本機卻
     推不上雲端的列，之後只會變成對不起來的資料。
     擋在 ipCk() 之前 —— 那個函式會順手把空白的檢核列建出來。 */
  if (!ipCanCheck(id)) return toast('只有店長與助教能寫檢核意見');
  const ck = ipCk(id);
  ck.notes = ck.notes || {}; ck.notes['w' + f.w.value] = f.text.value.trim();
  save(); render(); toast('已存檢核意見');
};
FORMS.ipCheer = f => {
  const to = f.to.value, st = (f.sticker.value || '').trim();
  if (!st) return toast('先選一個鼓勵貼紙');
  ipDB().cheers.push({ id: uid('ic'), to, from: ME.id, sticker: st, body: f.text.value.trim().slice(0, 80), at: new Date().toISOString() });
  ipAnnounce(to); save(); render(); toast(`已送出鼓勵給 ${uName(to)}`);
};
/* 送錯人、或講錯話，要收得回來。只能收自己送的（院長秘書可以收任何一則）。 */
ACT.ipCheerDel = el => {
  const db = ipDB(), x = db.cheers.find(c => c.id === el.dataset.id);
  if (!x) return;
  if (x.from !== ME.id && !ipAdmin()) return toast('只能收回自己送的鼓勵');
  db.cheers = db.cheers.filter(c => c.id !== x.id);
  save(); render(); toast('已收回');
};

/* 手動刪一則動態。注意：如果那件事現在仍然成立，下次重算會再長回來 ——
   要真的消失，得先把對應的任務或檢核取消掉。 */
ACT.ipFeedDel = el => {
  if (!ipAdmin()) return toast('只有院長與秘書可以刪動態');
  const db = ipDB(), id = el.dataset.id;
  db.feed = db.feed.filter(f => f.id !== id);
  if (db.likes) delete db.likes[id];
  save(); render(); toast('已刪除');
};

ACT.ipLike = el => {
  const fid = el.dataset.id, L = (ipDB().likes || (ipDB().likes = {}));
  const a = L[fid] || [];
  L[fid] = a.includes(ME.id) ? a.filter(x => x !== ME.id) : a.concat(ME.id);
  save(); render();
};
/* 師父在後台 → 人員與角色那一欄指定。名冊那一列沒有就補一列。 */
/* 誤寫進別人帳上的紀錄要清得掉。
   起因是舊版的預設行為：幹部一進這一頁，系統自作主張打開名單第一位的
   護照，在上面點的東西就寫到那個人身上。那個行為已經修掉，但先前寫進去
   的資料還在。 */
ACT.ipClear = async el => {
  const id = el.dataset.id;
  if (!ipAdmin()) return toast('只有院長與秘書可以清除');
  const c = ipCtx(id);
  if (!(await askConfirm(`清除 <b>${esc(uName(id))}</b> 的實習紀錄？<br>已蓋 ${c.stampN} 枚章、${Object.keys(c.logs).length} 篇日誌、檢核與他名下的動態都會刪除。<br>師父設定會保留。這個動作無法復原。`, '清除紀錄'))) return;
  const db = ipDB();
  delete db.progress[id]; delete db.checks[id]; delete db.logs[id];
  db.feed = db.feed.filter(x => x.who !== id);
  db.cheers = db.cheers.filter(x => x.to !== id);
  if (UI.ipView === id) UI.ipView = null;
  save(); render(); toast(`已清除 ${uName(id)} 的實習紀錄`);
};

CHG.ipMentor = el => {
  const id = el.dataset.id, db = ipDB();
  const m = db.members[id] || (db.members[id] = { mentor: '', start: '', status: 'active' });
  m.mentor = el.value;
  save(); toast(el.value ? `師父已設為 ${uName(el.value)}` : '已取消師父');
};
