/* ========== 檔案儲存（原型用瀏覽器 IndexedDB，容量比 localStorage 大很多） ========== */
const MEMF = new Map(), THUMB = new Map();
const FS = {
  db: null,
  open() {
    if (FS.db) return Promise.resolve(FS.db);
    return new Promise(res => {
      try { const r = indexedDB.open('shizhan-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => { FS.db = r.result; res(FS.db); }; r.onerror = () => res(null); } catch (e) { res(null); }
    });
  },
  async put(id, blob) {
    const db = await FS.open(); if (!db) { MEMF.set(id, blob); return; }
    await new Promise(res => { try { const t = db.transaction('f', 'readwrite'); t.objectStore('f').put(blob, id); t.oncomplete = res; t.onerror = () => { MEMF.set(id, blob); res(); }; } catch (e) { MEMF.set(id, blob); res(); } });
  },
  async get(id) {
    if (MEMF.has(id)) return MEMF.get(id);
    const db = await FS.open(); if (!db) return null;
    return new Promise(res => { try { const r = db.transaction('f').objectStore('f').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch (e) { res(null); } });
  },
  async del(id) { MEMF.delete(id); const db = await FS.open(); if (!db) return; try { db.transaction('f', 'readwrite').objectStore('f').delete(id); } catch (e) { /* */ } },
  async clear() { MEMF.clear(); const db = await FS.open(); if (!db) return; try { db.transaction('f', 'readwrite').objectStore('f').clear(); } catch (e) { /* */ } }
};

/* ── 雲端模式：檔案改放 Supabase Storage，IndexedDB 退居本機快取 ──
 * 原本教材存在各自瀏覽器的 IndexedDB，等於秘書上傳的講義學員看不到。
 * 這裡把 FS 的四個方法包一層：live 模式先走 Storage，失敗或非 live
 * 就退回原本的本機行為，離線也還能用。
 * 上層的 addFiles / fileBlob / thumbHTML 完全不用改。
 */
const BUCKET = 'materials';
const LOCALFS = { put: FS.put, get: FS.get, del: FS.del, clear: FS.clear };
const bucket = () => { const c = MODE === 'live' && SB.client(); return c ? c.storage.from(BUCKET) : null; };

FS.put = async (id, blob) => {
  await LOCALFS.put(id, blob);                       // 先寫本機，上傳失敗至少自己看得到
  const b = bucket(); if (!b) return;
  const { error } = await b.upload(id, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
  if (error) throw new Error(error.message || '雲端檔案空間拒絕這次上傳');
};

FS.get = async (id) => {
  const hit = await LOCALFS.get(id);
  if (hit) return hit;                               // 快取有就不用再抓
  const b = bucket(); if (!b) return null;
  const { data, error } = await b.download(id);
  if (error || !data) return null;
  try { await LOCALFS.put(id, data); } catch (e) { /* 快取失敗不影響這次讀取 */ }
  return data;
};

FS.del = async (id) => {
  await LOCALFS.del(id);
  const b = bucket(); if (!b) return;
  try { await b.remove([id]); } catch (e) { /* 雲端刪不掉就留著，不擋使用者 */ }
};

/* clear 只清本機快取 —— 雲端的教材是全院共用的，不該被某個人按一下清空 */
FS.clear = LOCALFS.clear;
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const mdISO = iso => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const LIB_CATS = ['講義', '表單範本', '法規', '市場資料', '圖片', '參考連結', '其他'];
/* 不綁梯次的課，每一梯的學員都看得到。資料庫那邊存 null（cohort_id 有
   外鍵，塞不進 'all' 這種假編號），同步時兩邊互轉。 */
const ALL_CO = 'all';
/* 課程不分梯次，全院一份課表。
   分梯的設計試過之後太囉嗦：同一堂課要嘛重複開好幾梯，要嘛得記得切到
   哪一梯才看得到。資料庫欄位留著（cohort_id 可以是 null），只是介面
   不再讓人選，新開的課一律算全體。 */
const coursesAll = () => DB.courses.slice().sort((a, b) => (a.no || 0) - (b.no || 0));
const LINK_KINDS = { video: '影片', web: '網頁', drive: '雲端資料夾', other: '其他' };
function thumbHTML(f) { const s = f.data || THUMB.get(f.id); return s ? `<img src="${esc(s)}" alt="">` : f.stored ? `<img data-fid="${esc(f.id)}" alt="">` : ico('img'); }
async function fileBlob(f, c) { if (f.data) return dataUrlBlob(f.data); if (f.stored) { const b = await FS.get(f.id); if (b) return b; throw new Error('missing'); } return demoFile(f, c); }
/* ⚠️ 這裡原本沒有接住 FS.put 的錯誤：雲端 Storage 一失敗就整個函式中斷，
   save / render / toast 全部沒跑到 —— 使用者按了上傳，畫面毫無反應，
   也不知道檔案去哪了。每個檔案各自接住，成功的照樣存檔，失敗的明確列出。 */
async function addFiles(files, target) {
  if (!can(ME, 'courseManage')) { modal('沒有上傳權限', `<p>只有院長與秘書可以上傳教材。你目前是 <b>${esc(roleName(ME))}</b>。</p><div class="foot"><button class="btn pri" data-act="closeModal">知道了</button></div>`); return; }
  /* 上傳是非同步的，中間任何一步出錯都容易變成「按了沒反應」。
     放一個看得見的進度條，至少知道有沒有開始、卡在第幾個檔案。 */
  const busy = document.createElement('div'); busy.className = 'toast busy';
  busy.textContent = `選到 ${files.length} 個檔案，開始處理…`;
  document.body.appendChild(busy);
  /* ⚠️ 只記課程編號，不要抓著課程物件不放。
     上傳是 await，中間隨時可能被同步重拉資料 —— pull() 會把 DB.courses
     整批換成新物件，手上那個就成了沒掛在畫面上的孤兒，檔案塞進去等於
     丟掉。而按上傳正好會觸發：選檔視窗打開時視窗失焦、關掉時重新取得
     焦點，剛好叫醒一次同步。所以每次都要用編號重新找。 */
  const cid = target.course ? target.course.id : null;
  SYNC.pause = true;                     // 上傳期間先別自動重拉
  let n = 0; const skip = [], fail = [];
  try {
  for (const file of files) {
    const isImg = file.type.startsWith('image/'), isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isImg && !isPdf) { skip.push(`${file.name}（只收圖檔或 PDF）`); continue; }
    if (file.size > 25 * 1048576) { skip.push(`${file.name}（超過 25 MB）`); continue; }
    const id = uid('d');
    busy.textContent = `上傳中… ${n + skip.length + fail.length + 1} / ${files.length}　${file.name}`;
    try { await FS.put(id, file); }
    catch (e) { fail.push(`${file.name}：${(e && e.message) || e}`); continue; }
    if (isImg) THUMB.set(id, URL.createObjectURL(file));
    const meta = { id, name: file.name, kind: isImg ? 'image' : 'pdf', size: fmtSize(file.size), stored: true, by: ME.id, at: new Date().toISOString() };
    const course = cid ? DB.courses.find(x => x.id === cid) : null;
    if (cid && !course) { fail.push(`${file.name}：這堂課的資料剛剛被重新載入，請再上傳一次`); continue; }
    if (course) course.files.push(meta);
    else DB.library.unshift({ ...meta, cat: target.cat || (isImg ? '圖片' : '講義'), note: '' });
    n++;
  }
  } finally { busy.remove(); SYNC.pause = false; }
  save(); render();
  if (fail.length || (!n && skip.length)) {
    return modal(n ? '有檔案沒有上傳成功' : '沒有檔案上傳成功', `
      ${fail.length ? `<div class="syncerr">${fail.map(esc).join('<br>')}</div>
      <p style="font-size:14px;margin-top:10px">最常見的原因是雲端的檔案空間還沒設定好（materials 這個 bucket 不存在，或沒有上傳權限）。</p>` : ''}
      ${skip.length ? `<p style="font-size:14px;margin-top:10px"><b>以下被略過</b><br>${skip.map(esc).join('<br>')}</p>
      <p class="mute" style="font-size:13px">目前只收圖檔（JPG、PNG…）與 PDF，單檔 25 MB 以內。Word、Excel、PPT 請先轉成 PDF。</p>` : ''}
      ${n ? `<p style="font-size:14px;margin-top:10px">另外 ${n} 個檔案上傳成功。</p>` : ''}
      <div class="foot"><button class="btn pri" data-act="closeModal">知道了</button></div>`);
  }
  toast(`已上傳 ${n} 個檔案`);
}
CHG.upFile = el => {
  const files = [...el.files]; if (!files.length) return;
  const c = el.dataset.c ? DB.courses.find(x => x.id === el.dataset.c) : null;
  // 非同步的錯誤一定要接住，不然失敗時畫面完全沒有反應
  addFiles(files, c ? { course: c } : { cat: UI.libCat && UI.libCat !== 'all' ? UI.libCat : null }).catch(showActErr);
  el.value = '';
};
{
  const zone = e => e.target.closest && e.target.closest('[data-drop]');
  document.addEventListener('dragover', e => { const z = zone(e); if (z && can(ME, 'courseManage')) { e.preventDefault(); z.classList.add('over'); } });
  document.addEventListener('dragleave', e => { const z = zone(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
  document.addEventListener('drop', e => {
    const z = zone(e); if (!z) return; e.preventDefault(); z.classList.remove('over');
    const files = [...(e.dataTransfer?.files || [])]; if (!files.length) return;
    const c = z.dataset.drop === 'lib' ? null : DB.courses.find(x => x.id === z.dataset.drop);
    addFiles(files, c ? { course: c } : { cat: UI.libCat && UI.libCat !== 'all' ? UI.libCat : null }).catch(showActErr);
  });
}
async function viewImg(f, c) {
  let src = f.data || THUMB.get(f.id);
  if (!src) { src = URL.createObjectURL(await fileBlob(f, c)); THUMB.set(f.id, src); }
  modal(esc(f.name), `<img src="${esc(src)}" alt="${esc(f.name)}" style="max-width:100%;max-height:70vh;display:block;margin:0 auto;border-radius:8px;border:1px solid var(--line)"><div class="foot"><button class="btn" data-act="closeModal">關閉</button><button class="btn pri" data-act="${c ? 'dlFile' : 'dlLib'}" data-c="${c ? c.id : ''}" data-f="${esc(f.id)}" data-id="${esc(f.id)}">${ico('down')}下載</button></div>`, { wide: true });
}
const linkBtn = (u, label = '開啟連結') => u ? `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener">${ico('link')}${label}</a>` : '';

/* ========== 課程與教材 ========== */
const ATT = { present: ['到', '出席', 'p'], absent: ['缺', '缺席', 'a'], leave: ['假', '請假', 'l'] };
function courseStatus(c) { if (c.date < TODAY_S) return ['已上課', 'tag']; if (c.date === TODAY_S) return ['今天上課', 'tag red']; const n = nextCourse(c.cohort); return n && n.id === c.id ? ['下次上課', 'tag red'] : ['尚未開始', 'tag']; }
function courseFile(c, f, mg) {
  const isImg = f.kind === 'image';
  return `<span class="lnk">${isImg ? `<button class="cthumb" data-act="viewFile" data-c="${c.id}" data-f="${esc(f.id)}" aria-label="預覽 ${esc(f.name)}">${thumbHTML(f)}</button>` : ico('doc')}<button class="lname sm" data-act="${isImg ? 'viewFile' : 'dlFile'}" data-c="${c.id}" data-f="${esc(f.id)}">${esc(f.name)}</button><span class="mute" style="font-size:13px">${esc(f.size || '')}</span><button class="x" data-act="dlFile" data-c="${c.id}" data-f="${esc(f.id)}" aria-label="下載 ${esc(f.name)}">${ico('down')}</button>${mg ? `<button class="x" data-act="delFile" data-c="${c.id}" data-f="${esc(f.id)}" aria-label="刪除 ${esc(f.name)}">×</button>` : ''}</span>`;
}
function courseHTML(c, stu, mg) {
  const [st, sc] = courseStatus(c);
  const my = stu ? DB.attend[c.id]?.[ME.id] : null, rv = (DB.reviewed[c.id] || []).includes(ME.id);
  const n = DB.attend[c.id] ? Object.values(DB.attend[c.id]).filter(v => v === 'present').length : 0;
  const total = DB.users.filter(isStu).length;
  const links = c.videos.map(v => { const u = safeUrl(v.url), k = v.kind || 'video'; return `<span class="lnk">${ico(k === 'video' ? 'play' : 'link')}${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(v.title)}</a>` : esc(v.title)}${k !== 'video' ? `<span class="mute" style="font-size:13px">${LINK_KINDS[k]}</span>` : ''}${mg ? `<button class="x" data-act="delVid" data-c="${c.id}" data-v="${esc(v.id)}" aria-label="刪除 ${esc(v.title)}">×</button>` : ''}</span>`; }).join('');
  return `<article class="course" id="c-${c.id}"${mg ? ` data-drop="${c.id}"` : ''}><div class="cno">${c.no}<small>第 ${c.no} 堂</small></div><div>
   <div class="row" style="gap:8px"><h3>${esc(c.title)}</h3><span class="${sc}">${st}</span>${stu && my ? `<span class="stamp ${my === 'present' ? 'ok' : my === 'absent' ? 'deal' : 'info'}">${ATT[my][1]}</span>` : ''}</div>
   <div class="meta">${mdw(c.date)} ${esc(c.time)}・${esc(c.teacher)}${!stu && DB.attend[c.id] ? `・出席 ${n}/${total}` : ''}</div>
   <div class="links">${links}${c.files.map(f => courseFile(c, f, mg)).join('')}${!c.videos.length && !c.files.length ? `<span class="mute" style="font-size:14px">還沒有連結或講義${mg && DB.library.length ? `。<b>注意</b>：從「教材資料庫」分頁上傳的檔案是全院共用的，不會掛在這堂課底下；要掛在這堂課，請用下面的「上傳圖檔或 PDF」，或把檔案直接拖到這張卡片上。` : ''}</span>` : ''}</div>
   ${mg ? `<div class="acts" style="margin-top:10px"><label class="btn sm" style="cursor:pointer">${ico('up')}上傳圖檔或 PDF<input type="file" class="sr" accept=".pdf,application/pdf,image/*" multiple data-chg="upFile" data-c="${c.id}"></label><button class="btn sm" data-act="addVid" data-c="${c.id}">${ico('link')}新增連結</button><button class="btn sm ghost" data-act="editCourse" data-c="${c.id}">編輯課程</button></div><p class="mute" style="font-size:13px;margin-top:6px">也可以直接把檔案拖到這堂課上。</p>` : ''}
   ${stu && c.date <= TODAY_S ? `<label class="ck" style="margin-top:6px"><input type="checkbox" data-chg="rvw" data-c="${c.id}"${rv ? ' checked' : ''}>我已複習這堂課</label>` : ''}
  </div></article>`;
}
function libView() {
  const mg = can(ME, 'courseManage');
  const cat = UI.libCat || 'all', q = (UI.libQ || '').trim();
  const all = DB.library.slice().sort((a, b) => b.at.localeCompare(a.at));
  const cats = LIB_CATS.filter(c => all.some(it => it.cat === c));
  let items = cat === 'all' ? all : all.filter(it => it.cat === cat);
  if (q) items = items.filter(it => it.name.includes(q) || (it.note || '').includes(q));
  const item = it => {
    const isLink = it.kind === 'link', isImg = it.kind === 'image', u = isLink ? safeUrl(it.url) : '';
    const name = isLink ? (u ? `<a class="lname" href="${esc(u)}" target="_blank" rel="noopener">${esc(it.name)}</a>` : `<span class="lname">${esc(it.name)}</span>`) : `<button class="lname" data-act="${isImg ? 'viewLib' : 'dlLib'}" data-id="${esc(it.id)}">${esc(it.name)}</button>`;
    const pic = isImg ? `<button class="lthumb" data-act="viewLib" data-id="${esc(it.id)}" aria-label="預覽 ${esc(it.name)}">${thumbHTML(it)}</button>` : `<span class="lic ${it.kind}">${ico(isLink ? 'link' : 'doc')}</span>`;
    return `<div class="lib">${pic}<div><div>${name}</div><div class="lmeta"><span class="tag">${esc(it.cat)}</span><span>${isLink ? esc(host(u)) : esc((it.kind === 'pdf' ? 'PDF' : '圖檔') + (it.size ? '・' + it.size : ''))}</span><span>${esc(uName(it.by))} 上傳・${mdISO(it.at)}</span></div>${it.note ? `<p class="lnote">${esc(it.note)}</p>` : ''}</div>
     <div class="lact">${isLink ? linkBtn(u) : `${isImg ? `<button class="btn sm" data-act="viewLib" data-id="${esc(it.id)}">預覽</button>` : ''}<button class="btn sm" data-act="dlLib" data-id="${esc(it.id)}">${ico('down')}下載</button>`}${mg ? `<button class="btn sm ghost" data-act="editLib" data-id="${esc(it.id)}">編輯</button><button class="btn sm ghost danger" data-act="delLib" data-id="${esc(it.id)}">刪除</button>` : ''}</div></div>`;
  };
  return (mg ? `<div class="drop" data-drop="lib"><span class="lic pdf">${ico('up')}</span><div style="flex:1 1 220px"><b>把圖檔或 PDF 拖到這裡上傳</b><p>也可以按右邊的按鈕選檔案。單檔 25 MB 以內，可以一次選多個。</p></div><label class="btn pri" style="cursor:pointer">${ico('up')}選擇檔案<input type="file" class="sr" accept=".pdf,application/pdf,image/*" multiple data-chg="upFile"></label><button class="btn" data-act="addLibLink">${ico('link')}新增連結</button></div>` : '')
    + `<div class="row" style="margin-top:16px;align-items:flex-start">${chips([['all', '全部', all.length], ...cats.map(c => [c, c, all.filter(it => it.cat === c).length])], cat, 'libCat')}<input id="libQ" type="search" placeholder="搜尋檔名或說明" value="${esc(q)}" data-inp="libq" aria-label="搜尋教材" style="margin-left:auto;flex:0 1 240px"></div>`
    + `<div class="libl">${items.map(item).join('') || `<div class="empty">${q || cat !== 'all' ? '沒有符合的教材' : mg ? '還沒有教材，把檔案拖進上面的框就能上傳。' : '還沒有教材'}</div>`}</div>`;
}
V.courses = () => {
  const stu = isStu(ME), mg = can(ME, 'courseManage');
  const tab = UI.crTab || 'list';
  const cs = coursesAll();
  const past = cs.filter(c => c.date <= TODAY_S);
  const tabs = [['list', '課程列表'], ['lib', `教材資料庫（${DB.library.length}）`], ...(stu ? [] : [['att', '出席總表']])];
  const tabH = `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="crTab" data-v="${k}">${l}</button>`).join('')}</div>`;
  let head;
  if (stu) {
    const att = past.map(c => DB.attend[c.id]?.[ME.id]);
    const p = att.filter(a => a === 'present').length, a = att.filter(a => a === 'absent').length, l = att.filter(a => a === 'leave').length;
    const rv = past.filter(c => (DB.reviewed[c.id] || []).includes(ME.id)).length;
    head = ph('課程與教材', `共 ${cs.length} 堂，已上 ${past.length} 堂：出席 ${p}、缺席 ${a}、請假 ${l}，已複習 ${rv} 堂。`)
      + `<div class="stampcard" aria-label="上課集章卡">${cs.map(c => { const s = DB.attend[c.id]?.[ME.id]; const k = s ? ATT[s][2] : 'n'; return `<a class="stc ${k}" href="#courses" data-act="jumpCourse" data-c="${c.id}" data-tip="第 ${c.no} 堂 ${esc(c.title)}\n${mdw(c.date)}・${s ? ATT[s][1] : c.date <= TODAY_S ? '未記錄' : '尚未上課'}"><span class="no">${c.no}</span><span class="mk">${s ? ATT[s][0] : c.date <= TODAY_S ? '—' : md(c.date)}</span>${s ? `<span class="dt">${md(c.date)}</span>` : ''}</a>`; }).join('')}</div>
      <div class="legend" style="margin:8px 0 18px"><span><i style="background:var(--red)"></i>到＝出席</span><span><i style="background:var(--redbg);outline:1px solid var(--red)"></i>缺＝缺席</span><span><i style="background:var(--warnbg);outline:1px solid var(--warm)"></i>假＝請假</span></div>`;
  } else {
    head = ph('課程與教材', `全院共 ${cs.length} 堂，已上 ${past.length} 堂。${mg ? '課程不分梯次，所有學員看到的是同一份。每堂課可以上傳圖檔、PDF 和連結；共用的資料放「教材資料庫」。' : '課程不分梯次，全院同一份。'}`, mg ? `<button class="btn sm pri" data-act="addCourse">＋ 新增課程</button>` : '');
  }
  const body = tab === 'lib' ? libView() : tab === 'att' && !stu ? attTable(cs) : (cs.map(c => courseHTML(c, stu, mg)).join('') || `<div class="empty">${mg ? '還沒有排課，按「新增課程」開始。' : '還沒有排課'}</div>`);
  return head + tabH + body;
};
AFTER.courses = () => {
  $$('img[data-fid]').forEach(async img => {
    const id = img.dataset.fid; img.removeAttribute('data-fid');
    const b = await FS.get(id); if (!b) return;
    const u = URL.createObjectURL(b); THUMB.set(id, u); img.src = u;
  });
};
function attTable(cs) {
  const ed = can(ME, 'attend');
  /* 課程不分梯了，出席也一次看全院，用梯次分段就好 */
  const groups = [];
  DB.cohorts.slice().sort((a, b) => a.start.localeCompare(b.start)).forEach(c => {
    const m = studentsOf({ cohort: c.id }); if (m.length) groups.push({ key: c.id, name: c.name, m });
  });
  const orphan = DB.users.filter(u => isStu(u) && !IX.c.get(u.cohort)); if (orphan.length) groups.push({ key: '__none', name: '沒有梯次', m: orphan });
  // 預設只展開最新一梯，35 個人全部攤開找不到人
  if (!UI.attOpen) { const c0 = DB.cohorts.slice().sort((a, b) => b.start.localeCompare(a.start))[0]; UI.attOpen = c0 ? { [c0.id]: true } : {}; }
  const past = cs.filter(c => c.date <= TODAY_S);
  const cell = (c, u) => { const s = DB.attend[c.id]?.[u.id]; const k = s ? ATT[s] : null; return `<td><button class="att ${k ? k[2] : ''}" data-act="att" data-c="${c.id}" data-u="${u.id}" aria-label="${esc(u.name)} 第 ${c.no} 堂：${k ? k[1] : '未記錄'}"${ed ? '' : ' disabled'}>${k ? k[0] : ''}</button></td>`; };
  const rate = u => { const n = past.filter(c => DB.attend[c.id]?.[u.id] === 'present').length, a = past.filter(c => DB.attend[c.id]?.[u.id] === 'absent').length; return `<td class="num"${a ? ' style="color:var(--red);font-weight:700"' : ''}>${past.length ? Math.round(n / past.length * 100) + '%' : '—'}${a ? `<br><span style="font-size:13px">缺 ${a}</span>` : ''}</td>`; };
  /* 日期沒照順序的話提醒一下 —— 課程是依「第幾堂」排，不是依日期 */
  const dates = cs.map(c => c.date || '');
  const outOfOrder = dates.some((d, i) => i && d && dates[i - 1] && d < dates[i - 1]);
  return `<p class="mute" style="font-size:14px;margin-bottom:10px">${ed ? '點格子切換：到 → 缺 → 假 → 清除。欄位上方的「全到」會把該堂還沒記錄的人設為出席。' : '只有院長、秘書、助教可以修改出席。'}${can(ME, 'courseManage') ? '點上面的堂數或日期可以直接修改那一堂。' : ''}</p>
   ${outOfOrder && can(ME, 'courseManage') ? '<p class="syncerr" style="margin-bottom:10px">⚠ 有課程的日期沒有照順序（課程是依「第幾堂」排列，不是依日期）。點上面的日期可以修正。</p>' : ''}
   <div class="scroll"><table class="tbl attt"><thead><tr><th>學員</th>${cs.map(c => `<th title="${esc(c.title)}${c.time ? '　' + esc(c.time) : ''}">${can(ME, 'courseManage')
      ? `<button class="lk" data-act="editCourse" data-c="${c.id}" title="改這一堂的日期與時間">${c.no}<small>${md(c.date)}</small></button>`
      : `${c.no}<small>${md(c.date)}</small>`}${ed ? `<button class="btn sm ghost" style="min-height:30px;padding:0 4px;font-size:13px" data-act="attAll" data-c="${c.id}">全到</button>` : ''}</th>`).join('')}<th class="num">出席率</th></tr></thead>
   <tbody>${groups.map(g => {
    const open = !!UI.attOpen[g.key];
    const done = g.m.filter(u => past.some(c => DB.attend[c.id]?.[u.id])).length;
    return `<tr class="grp"><td colspan="${cs.length + 2}"><button class="exp" data-act="attOpen" data-k="${esc(g.key)}" aria-expanded="${open}">${open ? '−' : '+'} <b>${esc(g.name)}</b></button><span class="mute" style="font-size:13px"> ${g.m.length} 人${past.length ? `・${done} 人有紀錄` : ''}</span></td></tr>`
      + (open ? g.m.map(u => `<tr><td class="nw">${esc(u.name)}</td>${cs.map(c => cell(c, u)).join('')}${rate(u)}</tr>`).join('') : '');
  }).join('')}</tbody>
   <tfoot><tr><td>出席人數</td>${cs.map(c => `<td>${DB.attend[c.id] ? Object.values(DB.attend[c.id]).filter(v => v === 'present').length : '—'}</td>`).join('')}<td></td></tr></tfoot></table></div>`;
}
ACT.attOpen = el => { const k = el.dataset.k; UI.attOpen[k] = !UI.attOpen[k]; render(); };
ACT.crTab = el => { UI.crTab = el.dataset.v; render(); };
ACT.libCat = el => { UI.libCat = el.dataset.v; render(); };
let libT = 0;
INP.libq = el => { UI.libQ = el.value; clearTimeout(libT); libT = setTimeout(rerender, 250); };
ACT.jumpCourse = (el, e) => { e.preventDefault(); UI.crTab = 'list'; if (!document.getElementById('c-' + el.dataset.c)) render(); document.getElementById('c-' + el.dataset.c)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
ACT.att = el => {
  const m = DB.attend[el.dataset.c] || (DB.attend[el.dataset.c] = {});
  const order = [undefined, 'present', 'absent', 'leave'];
  const nx = order[(order.indexOf(m[el.dataset.u]) + 1) % 4];
  if (nx) m[el.dataset.u] = nx; else delete m[el.dataset.u];
  save();
  const k = nx ? ATT[nx] : null;
  el.className = 'att ' + (k ? k[2] : ''); el.textContent = k ? k[0] : '';
  el.setAttribute('aria-label', el.getAttribute('aria-label').replace(/：.*$/, '：' + (k ? k[1] : '未記錄')));
};
ACT.attAll = el => { const c = DB.courses.find(x => x.id === el.dataset.c); const m = DB.attend[c.id] || (DB.attend[c.id] = {}); studentsOf({ cohort: c.cohort }).forEach(u => { if (!m[u.id]) m[u.id] = 'present'; }); save(); render(); toast(`第 ${c.no} 堂未記錄的人已設為出席`); };
CHG.rvw = el => { const a = DB.reviewed[el.dataset.c] || (DB.reviewed[el.dataset.c] = []); const i = a.indexOf(ME.id); if (el.checked && i < 0) a.push(ME.id); if (!el.checked && i >= 0) a.splice(i, 1); save(); toast(el.checked ? '已記錄複習' : '已取消'); };

/* 課堂連結 */
const linkKindSel = sel => `<label class="f">類型<select name="kind">${Object.entries(LINK_KINDS).map(([k, l]) => opt(k, l, sel)).join('')}</select></label>`;
ACT.addVid = el => modal('新增連結', `<form data-form="vid" style="display:grid;gap:12px"><input type="hidden" name="c" value="${el.dataset.c}"><div class="grid2"><label class="f">名稱<input name="title" id="vdT" required placeholder="例如：課程錄影（上）"></label>${linkKindSel('video')}<label class="f full">連結<span>YouTube、Google 雲端硬碟、網頁都可以，需以 https:// 開頭</span><input name="url" type="url" required placeholder="https://"></label></div><div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">加入</button></div></form>`);
FORMS.vid = f => { const u = safeUrl(f.url.value.trim()); if (!u) return toast('連結需以 https:// 開頭'); DB.courses.find(c => c.id === f.c.value).videos.push({ id: uid('v'), title: f.title.value.trim(), url: u, kind: f.kind.value }); save(); closeModal(); render(); toast('已加入連結'); };
ACT.delVid = async el => { const c = DB.courses.find(x => x.id === el.dataset.c); if (await askConfirm('移除這個連結？', '移除')) { c.videos = c.videos.filter(v => v.id !== el.dataset.v); save(); render(); } };

/* 課堂檔案 */
const cFile = el => { const c = DB.courses.find(x => x.id === el.dataset.c); return [c, c && c.files.find(x => x.id === el.dataset.f)]; };
ACT.delFile = async el => { const [c, f] = cFile(el); if (await askConfirm(`刪除「${esc(f.name)}」？學員將無法再下載。`, '刪除')) { c.files = c.files.filter(x => x !== f); if (f.stored) FS.del(f.id); save(); render(); } };
ACT.dlFile = el => { const [c, f] = cFile(el); if (f) runExport(async () => saveBlob(f.name, await fileBlob(f, c), f.kind === 'image' ? 'img' : 'pdf')); };
ACT.viewFile = el => { const [c, f] = cFile(el); if (f) runExport(() => viewImg(f, c), '開啟中…'); };

/* 教材資料庫 */
const libOf = el => DB.library.find(x => x.id === el.dataset.id);
ACT.dlLib = el => { const it = libOf(el); if (it) runExport(async () => saveBlob(it.name, await fileBlob(it, null), it.kind === 'image' ? 'img' : 'pdf')); };
ACT.viewLib = el => { const it = libOf(el); if (it) runExport(() => viewImg(it, null), '開啟中…'); };
function libForm(it, link) {
  const isLink = link || it?.kind === 'link';
  return `<form data-form="lib" style="display:grid;gap:12px"><input type="hidden" name="id" value="${esc(it?.id || '')}"><div class="grid2">
   <label class="f full">${isLink ? '名稱' : '檔名'}<input name="name" id="lbN" required value="${esc(it?.name || '')}"${isLink ? ' placeholder="例如：實價登錄查詢"' : ''}></label>
   ${isLink ? `<label class="f full">連結<span>需以 https:// 開頭</span><input name="url" type="url" required value="${esc(it?.url || '')}" placeholder="https://"></label>` : ''}
   <label class="f">分類<select name="cat">${LIB_CATS.map(c => opt(c, c, it?.cat || (isLink ? '參考連結' : '講義'))).join('')}</select></label>
   <label class="f full">說明<span>選填，例如什麼時候用、注意事項</span><textarea name="note" rows="3">${esc(it?.note || '')}</textarea></label></div>
   <div class="foot"><button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">${it ? '儲存' : '加入'}</button></div></form>`;
}
ACT.addLibLink = () => modal('新增連結', libForm(null, true));
ACT.editLib = el => modal('編輯教材', libForm(libOf(el)));
FORMS.lib = f => {
  const d = { name: f.name.value.trim(), cat: f.cat.value, note: f.note.value.trim() };
  if (f.url) { d.url = safeUrl(f.url.value.trim()); if (!d.url) return toast('連結需以 https:// 開頭'); }
  if (f.id.value) Object.assign(DB.library.find(x => x.id === f.id.value), d);
  else DB.library.unshift({ id: uid('lib'), kind: 'link', by: ME.id, at: new Date().toISOString(), ...d });
  save(); closeModal(); render(); toast('已儲存');
};
ACT.delLib = async el => { const it = libOf(el); if (await askConfirm(`刪除「${esc(it.name)}」？`, '刪除')) { DB.library = DB.library.filter(x => x !== it); if (it.stored) FS.del(it.id); save(); render(); toast('已刪除'); } };

/* 課程維護 */
/* 上課時間存成「19:00–21:30」一個字串（資料表就是一個文字欄位），
   介面改用兩個時間選單，不要讓人手打破折號。 */
function splitTime(t) {
  const m = String(t || '').match(/(\d{1,2}:\d{2})\s*[–\-~]\s*(\d{1,2}:\d{2})/);
  if (m) return [m[1].padStart(5, '0'), m[2].padStart(5, '0')];
  const one = String(t || '').match(/(\d{1,2}:\d{2})/);
  return [one ? one[1].padStart(5, '0') : '19:00', '21:30'];
}
function courseForm(c) {
  const nextNo = Math.max(0, ...coursesAll().map(x => x.no)) + 1;
  return `<form data-form="course" style="display:grid;gap:12px"><input type="hidden" name="id" value="${esc(c?.id || '')}"><div class="grid2">
   <label class="f full">第幾堂<input name="no" type="number" min="1" required value="${c?.no || nextNo}"></label>
   <label class="f full">課程名稱<input name="title" required value="${esc(c?.title || '')}"></label>
   <label class="f full">日期<input name="date" type="date" required value="${esc(c?.date || TODAY_S)}"></label>
   <label class="f">開始<input name="t1" type="time" value="${esc(splitTime(c?.time)[0])}"></label>
   <label class="f">結束<input name="t2" type="time" value="${esc(splitTime(c?.time)[1])}"></label>
   <label class="f full">講師<input name="teacher" value="${esc(c?.teacher || '')}"></label></div>
   <div class="foot">${c ? '<button type="button" class="btn ghost danger" style="margin-right:auto" data-act="delCourse" data-c="' + c.id + '">刪除課程</button>' : ''}<button type="button" class="btn" data-act="closeModal">取消</button><button class="btn pri">${c ? '儲存' : '新增'}</button></div></form>`;
}
ACT.addCourse = () => modal('新增課程', courseForm(null));
ACT.editCourse = el => modal('編輯課程', courseForm(DB.courses.find(c => c.id === el.dataset.c)));
ACT.delCourse = async el => { closeModal(); if (await askConfirm('刪除這堂課以及它的連結、檔案與出席紀錄？', '刪除')) { const c = DB.courses.find(x => x.id === el.dataset.c); c && c.files.forEach(f => f.stored && FS.del(f.id)); DB.courses = DB.courses.filter(x => x.id !== el.dataset.c); delete DB.attend[el.dataset.c]; save(); render(); } };
FORMS.course = f => {
  const t1 = f.t1.value, t2 = f.t2.value;
  if (t1 && t2 && t2 <= t1) return toast('結束時間要晚於開始時間');
  const d = { cohort: ALL_CO, no: Number(f.no.value), title: f.title.value.trim(), date: f.date.value, time: t1 && t2 ? `${t1}–${t2}` : (t1 || ''), teacher: f.teacher.value.trim() };
  if (f.id.value) Object.assign(DB.courses.find(c => c.id === f.id.value), d);
  else DB.courses.push({ id: uid('k'), videos: [], files: [], ...d });
  UI.crTab = 'list'; save(); closeModal(); render(); toast('已儲存課程');
};
