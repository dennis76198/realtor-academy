/* 選了案源，案件表單要自己把那間房子的資料帶進來。
   程式碼直接從 src/cases.js 抽出來跑，不另外抄一份。 */
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../src/cases.js'), 'utf8');

const grab = re => { const m = src.match(re); if (!m) throw new Error('抽不到：' + re); return m[0]; };
const code = grab(/^function srcHintHTML\(id\) \{[\s\S]*?^\}$/m) + '\n'
  + grab(/^CHG\.caseSrc = el => \{[\s\S]*?^\};$/m);

/* ---- 最小替身 ---- */
function mkForm(vals) {
  /* 真的 <input> 不管塞什麼進 value 都會變成字串，替身也要一樣，
     不然「帶入數字」這件事在測試裡會看起來像數字、在瀏覽器裡是字串。 */
  const el = (v, options) => {
    const o = { options: (options || []).map(x => ({ value: x })) };
    let cur = v == null ? '' : String(v);
    Object.defineProperty(o, 'value', { get: () => cur, set: x => { cur = x == null ? '' : String(x); }, enumerable: true });
    return o;
  };
  const CITY_OPT = ['台北市', '新北市'], DIST_OPT = { '台北市': ['信義區', '大安區'], '新北市': ['板橋區', '中和區'] };
  const f = {
    elements: {
      title: el(vals.title), price: el(vals.price), layout: el(vals.layout), size: el(vals.size),
      city: el(vals.city || '新北市', CITY_OPT),
      district: el(vals.district || '板橋區', DIST_OPT[vals.city || '新北市']),
      type: el(vals.type || '電梯大樓', ['電梯大樓', '公寓', '透天厝'])
    },
    _DIST_OPT: DIST_OPT
  };
  return f;
}

let toasts = [], hint = { innerHTML: '' };
const ctx = {
  IX: { p: new Map() },
  CHG: { city: el => { const f = ctx._f; f.elements.district.options = f._DIST_OPT[el.value].map(o => ({ value: o })); f.elements.district.value = ''; } },
  safeUrl: u => (u && /^https:\/\//.test(u) ? u : ''),
  esc: s => String(s),
  toast: m => toasts.push(m),
  document: { getElementById: id => (id === 'cfSrcHint' ? hint : null) },
  _f: null
};
new Function('IX', 'CHG', 'safeUrl', 'esc', 'toast', 'document', 'ctx', code + '\nctx.srcHintHTML = srcHintHTML;')(
  ctx.IX, ctx.CHG, ctx.safeUrl, ctx.esc, ctx.toast, ctx.document, ctx);

const SRC = {
  id: 'P1', title: '信義大安高樓景觀宅', zone: 'dean',
  src: { city: '台北市', district: '信義區', type: '電梯大樓', price: 2680, layout: '3房2廳2衛', size: 42.5, link: 'https://example.com/a' }
};
ctx.IX.p.set('P1', SRC);
ctx.IX.p.set('P2', { id: 'P2', title: '沒有連結的案源', src: { city: '新北市', district: '中和區', type: '公寓', price: 0, layout: '', size: 0, link: '' } });

const fire = (f, value) => { ctx._f = f; toasts = []; ctx.CHG.caseSrc({ value, closest: () => f }); return f.elements; };
const vals = e => ({ title: e.title.value, city: e.city.value, district: e.district.value, type: e.type.value, price: e.price.value, layout: e.layout.value, size: e.size.value });

let bad = 0;
const t = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log((ok ? '✅' : '❌') + ' ' + name + (ok ? '' : `\n   得到 ${JSON.stringify(got)}\n   應該 ${JSON.stringify(want)}`));
};

/* 1. 全空的表單：六欄加案名全部帶進來 */
t('全空表單會把案源的資料整組帶進來', vals(fire(mkForm({}), 'P1')),
  { title: '信義大安高樓景觀宅', city: '台北市', district: '信義區', type: '電梯大樓', price: '2680', layout: '3房2廳2衛', size: '42.5' });

/* 2. 縣市換了，區域選項要跟著換，不會停在板橋區 */
t('區域不會停在舊縣市的選項', fire(mkForm({}), 'P1').district.value, '信義區');

/* 3. 已經打過字的欄位不被蓋掉 */
{
  const e = fire(mkForm({ title: '我自己取的案名', price: 3000 }), 'P1');
  t('已經填過的案名與總價不被蓋掉', { title: e.title.value, price: e.price.value, layout: e.layout.value },
    { title: '我自己取的案名', price: '3000', layout: '3房2廳2衛' });
  t('提示會點名哪幾欄沒有動', /案名、總價你已經填過，沒有動/.test(toasts[0]), true);
}

/* 4. 選回「自己開發」：什麼都不動，也不報錯 */
{
  const f = mkForm({ title: '我自己開發的案子', price: 1200 });
  const e = fire(f, 'own');
  t('選回自己開發不會動到任何欄位', { title: e.title.value, price: e.price.value, toasts: toasts.length },
    { title: '我自己開發的案子', price: '1200', toasts: 0 });
  t('選回自己開發會收掉物件連結', hint.innerHTML, '');
}

/* 5. 案源有連結就顯示「看物件資料」 */
{
  fire(mkForm({}), 'P1');
  t('有連結會顯示看物件資料', hint.innerHTML, '<a href="https://example.com/a" target="_blank" rel="noopener">看物件資料</a>');
  fire(mkForm({}), 'P2');
  t('沒有連結就不顯示', hint.innerHTML, '');
}

/* 6. 案源自己沒填的欄位（總價 0、格局空白）不會把表單填成 0 或空字串 */
{
  const e = fire(mkForm({}), 'P2');
  t('案源沒填的欄位不會被帶成 0 或空白', { price: e.price.value, layout: e.layout.value, size: e.size.value, city: e.city.value, district: e.district.value, type: e.type.value },
    { price: '', layout: '', size: '', city: '新北市', district: '中和區', type: '公寓' });
}

/* 7. 不存在的案源 id（貼文被刪掉了）不會炸掉 */
{
  const e = fire(mkForm({ title: '原本的' }), 'P9');
  t('案源貼文被刪掉了也不會出錯', { title: e.title.value, hint: hint.innerHTML }, { title: '原本的', hint: '' });
}

/* 8. 連結不是 https 就不顯示（safeUrl 擋掉 javascript:） */
{
  ctx.IX.p.set('P3', { id: 'P3', title: '壞連結', src: { city: '新北市', district: '板橋區', type: '公寓', price: 1, layout: '', size: 0, link: 'javascript:alert(1)' } });
  fire(mkForm({}), 'P3');
  t('不安全的連結不會被顯示', hint.innerHTML, '');
}

console.log(bad ? `\n${bad} 項不符` : '\n全部符合');
process.exit(bad ? 1 : 0);
