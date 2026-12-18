import {parseGuidePack,matchingGuide,pageRanges,resolveReadings,outlineCandidates} from './pdf-guide.js';
import * as pdfjs from './vendor/pdfjs/pdf.min.mjs';
const $=id=>document.getElementById(id), base=new URL('./vendor/pdfjs/',import.meta.url);
pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.min.mjs',base).href;
const DB='smec-pdf-v1', SUBJECTS=[['econ','経済学・経済政策'],['fin','財務・会計'],['mgmt','企業経営理論'],['ops','運営管理'],['law','経営法務'],['it','経営情報システム'],['sme','中小企業経営・政策'],['case1','二次事例 I'],['case2','二次事例 II'],['case3','二次事例 III'],['case4','二次事例 IV'],['unassigned','未分類']];
let db, books=[], current=null, doc=null, pageLabels=null, observer=null, slots=[], generation=0, active=1, zoom=1, timer, searchToken=0, curriculum=[], lessons={}, guides=new Map(), rendering=0, pending=new Set(), visible=new Set();
const status=(msg,reading=false)=>$(reading?'reader-status':'status').textContent=msg;
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=()=>Promise.resolve().then(fn).catch(e=>status('操作できません：'+e.message,!!current));return b};
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,2);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains('books'))d.createObjectStore('books',{keyPath:'id'});if(!d.objectStoreNames.contains('files'))d.createObjectStore('files');if(!d.objectStoreNames.contains('guides'))d.createObjectStore('guides',{keyPath:'pdfSha256'})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function tx(stores,mode,fn){return new Promise((resolve,reject)=>{const t=db.transaction(stores,mode);let r;try{r=fn(t)}catch(e){t.abort();reject(e);return}t.oncomplete=()=>resolve(r?.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('保存が中断されました'))})}
const allGuides=()=>tx(['guides'],'readonly',t=>t.objectStore('guides').getAll());
const all=()=>tx(['books'],'readonly',t=>t.objectStore('books').getAll());
const fileOf=id=>tx(['files'],'readonly',t=>t.objectStore('files').get(id));
const save=b=>tx(['books'],'readwrite',t=>t.objectStore('books').put(structuredClone(b)));
const saveCurrent=async()=>{if(current)await save(current)};
function options(el,items){el.replaceChildren(...items.map(([v,t])=>{let o=node('option',t);o.value=v;return o}))}
function row(parent,text,...actions){let r=node('div',undefined,'pdf-entry');r.append(node('span',text),...actions);parent.append(r)}
async function loadPdf(blob){const data=new Uint8Array(await blob.arrayBuffer());const task=pdfjs.getDocument({data,cMapUrl:new URL('cmaps/',base).href,cMapPacked:true,standardFontDataUrl:new URL('standard_fonts/',base).href,wasmUrl:new URL('wasm/',base).href,iccUrl:new URL('iccs/',base).href,isEvalSupported:false,enableXfa:false});task.onPassword=(update)=>{const p=prompt('PDFのパスワードを入力してください。');if(p===null)task.destroy();else update(p)};try{return await task.promise}catch(e){await task.destroy().catch(()=>{});throw e}}
async function getOutline(pdf){const result=[];async function walk(items){for(const item of items||[]){try{let dest=typeof item.dest==='string'?await pdf.getDestination(item.dest):item.dest;if(dest?.length){let p=typeof dest[0]==='number'?dest[0]+1:(await pdf.getPageIndex(dest[0]))+1;if(p>=1&&p<=pdf.numPages)result.push({name:item.title,page:p})}}catch{}await walk(item.items)}}await walk(await pdf.getOutline());return result}
let availableIds=new Set(),opening=false;
const titleOf=b=>matchingGuide(b,guides)?.title??b.name;
const orderOf=b=>matchingGuide(b,guides)?.order??99999;
const orderedBooks=(subject,onlyAvailable=false)=>books.filter(b=>(!subject||b.subject===subject)&&(!onlyAvailable||availableIds.has(b.id))).sort((a,b)=>orderOf(a)-orderOf(b)||a.name.localeCompare(b.name,'ja',{numeric:true}));
const readTime=b=>b.lastOpenedAt??((b.page>1||b.offset>0||b.bookmarks.length||Object.keys(b.notes).length)?b.updated:0);
function preferred(subject){const ordered=orderedBooks(subject,true);return ordered.filter(b=>readTime(b)>0).sort((a,b)=>readTime(b)-readTime(a))[0]??ordered[0]}
function showSetup(){ $('setup').open=true;$('setup').scrollIntoView({block:'start'}); }
async function selectSubject(subject){if(importing||opening)return;const b=preferred(subject);if(b)return openBook(b.id);$('filter').value=subject;await refresh();showSetup();status('この科目のPDFは未登録です。Driveから取り込むか、PDFを登録してください。')}
function renderSubjects(){
 const area=$('subject-cards');area.replaceChildren();
 for(const [id,label] of SUBJECTS){const list=orderedBooks(id,true),b=preferred(id);if(id==='unassigned'&&!books.some(x=>x.subject===id))continue;
 const card=node('div',undefined,'subject-tile');const open=button('',()=>selectSubject(id));open.className='subject-open';open.setAttribute('aria-label',label+'を開く');open.append(node('strong',label),node('small',list.length?list.length+'冊 ｜ '+(readTime(b)?'続き '+b.page+' / '+b.pages+'p':'最初の教材から'):'未登録・教材を追加'));if(b)open.append(node('span',titleOf(b),'subject-book'));card.append(open);
 if(list.length){const browse=button('教材一覧',async()=>{$('filter').value=id;await refresh();$('books-heading').scrollIntoView({block:'start'})});browse.className='subject-list-button';card.append(browse)}area.append(card)
 }
 const recent=books.filter(b=>availableIds.has(b.id)&&readTime(b)>0).sort((a,b)=>readTime(b)-readTime(a))[0];$('resume-card').hidden=!recent;const resume=$('resume-content');resume.replaceChildren();
 if(recent){resume.append(node('strong',titleOf(recent)),node('p',SUBJECTS.find(s=>s[0]===recent.subject)?.[1]+' ｜ '+recent.page+' / '+recent.pages+'ページ'),button('前回の続きから読む',()=>openBook(recent.id)));resume.lastChild.className='primary'}
}
async function refresh(){
 books=await all();availableIds=new Set(await tx(['files'],'readonly',t=>t.objectStore('files').getAllKeys()));guides=new Map((await allGuides()).map(d=>[d.pdfSha256,d]));$('guide-count').textContent=guides.size+'冊分のガイドを登録済み';renderSubjects();const filter=$('filter').value,area=$('books');area.replaceChildren();
 for(const b of orderedBooks(filter)){
  const has=availableIds.has(b.id),g=matchingGuide(b,guides);const s=node('section',undefined,'book-card');s.append(node('h3',titleOf(b),'book-title'),node('p',(SUBJECTS.find(x=>x[0]===b.subject)?.[1]||b.subject)+' ｜ '+b.pages+'ページ ｜ 最終 '+b.page+'ページ ｜ '+(has?'登録済み':'原本の再登録が必要')+' ｜ '+(g?'補足ガイド対応':'ガイド未登録')));
  let controls=node('div',undefined,'book-actions');if(has){const read=button('続きを読む',()=>openBook(b.id));read.className='primary';controls.append(read)}
  const manage=node('details',undefined,'book-manage');manage.append(node('summary','教材の設定'));if(!g){const category=node('select');options(category,SUBJECTS);category.value=b.subject;category.setAttribute('aria-label','教材の科目');category.onchange=async()=>{b.subject=category.value;await save(b);await refresh()};manage.append(category)}
  if(has)manage.append(button('PDFのみ削除',async()=>{if(confirm('PDF原本の端末内コピーのみ削除しますか？ 記録は残ります。')){await tx(['files'],'readwrite',t=>t.objectStore('files').delete(b.id));await refresh()}}));manage.append(button('記録も削除',async()=>{if(confirm('この教材のPDF・すべての学習記録を削除しますか？')){await tx(['files','books'],'readwrite',t=>{t.objectStore('files').delete(b.id);t.objectStore('books').delete(b.id)});await refresh()}}));s.append(controls,manage);area.append(s)
 }
 if(!area.children.length)area.append(node('p','該当する教材はありません。PDFを登録してください。'))
}
function inferSubject(path){const s=String(path??'').normalize('NFKC');const patterns=[['econ',/経済学|経済政策/],['fin',/財務|会計/],['mgmt',/企業経営理論/],['ops',/運営管理/],['law',/経営法務/],['it',/経営情報システム/],['sme',/中小企業経営|中小企業政策/]];const hits=patterns.filter(([,re])=>re.test(s));return hits.length===1?hits[0][0]:'unassigned'}
async function importPdf(file,sourcePath=null){
 let pdf;
 try{
  const bytes=await file.arrayBuffer(),id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const old=books.find(b=>b.id===id);
  if(old&&await fileOf(id))return id;
  pdf=await loadPdf(file);const outline=old?.chapters??await getOutline(pdf);
  if(!outline.length)outline.push({name:'教材全体',page:1});
  const b=old??{id,name:file.name,subject:(guides.get(id)?.pageCount===pdf.numPages?guides.get(id).subject:sourcePath===null?$('subject').value:inferSubject(sourcePath)),pages:pdf.numPages,page:1,offset:0,zoom:1,bookmarks:[],notes:{},chapters:outline,round:1,completed:{},links:{},updated:Date.now()};
  if(guides.get(id)?.pageCount===pdf.numPages)b.subject=guides.get(id).subject;
  b.updated=Date.now();await tx(['books','files'],'readwrite',t=>{t.objectStore('books').put(b);t.objectStore('files').put(file,id)});books=await all();return id;
 }finally{await pdf?.destroy().catch(()=>{})}
}
let importing=false;
function setImportBusy(v){importing=v;for(const id of ['import','import-guides','drive-sync','save-drive-folder','clear-drive-folder','files','folder-files','guide-files','restore','subject','filter'])$(id).disabled=v;$('books').inert=v;$('subject-cards').inert=v;$('resume-card').inert=v}
$('import').onclick=async()=>{
 if(importing)return;const files=[...$('files').files,...($('folder-files').files??[])].filter(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
 if(!files.length)return status('ファイルを選択してください。');setImportBusy(true);let messages=[];
 try{for(const file of files){try{status('読み込み中：'+file.name);await importPdf(file);messages.push('登録済み：'+file.name)}catch(e){messages.push('登録失敗：'+file.name+'（'+e.message+'）')}}await refresh();status(messages.join('\n'))}finally{$('files').value='';$('folder-files').value='';setImportBusy(false)}
};
function scheduleSave(){clearTimeout(timer);const b=current;if(!b)return;b.page=active;b.zoom=zoom;b.updated=Date.now();const slot=slots[active-1];b.offset=slot?Math.min(.99,Math.max(0,($('pages').scrollTop-slot.offsetTop)/Math.max(1,slot.clientHeight))):0;timer=setTimeout(()=>save(b).catch(e=>status('読書位置を保存できません：'+e.message,true)),250)}
function pageInfo(){if(!current)return;$('page-number').value=active;$('reading-position').textContent=Math.round(active/current.pages*100)+'%位置';$('printed-page').textContent=pageLabels?.[active-1]&&pageLabels[active-1]!==String(active)?'印刷ラベル '+pageLabels[active-1]:'';$('bookmark').textContent=current.bookmarks.includes(active)?'しおり解除':'しおり';$('note').value=current.notes[active]?.text??'';$('review').checked=!!current.notes[active]?.review;$('topic').value=current.links[active]??'';$('range-start').value=active;$('range-end').value=active;$('clear-markers').hidden=!(current.markers?.[active]?.length);updateSupplement()}
function queue(){while(rendering<2&&pending.size){const n=pending.values().next().value;pending.delete(n);if(!visible.has(n))continue;const el=slots[n-1];if(!el||el.querySelector('canvas')||el.dataset.busy)continue;renderPage(n,el)}}
async function renderPage(n,el){const token=generation,pdf=doc;el.dataset.busy='1';rendering++;try{const page=await pdf.getPage(n);if(token!==generation||!el.isConnected)return;const natural=page.getViewport({scale:1});const scale=($('pages').clientWidth-18)/natural.width*zoom;const view=page.getViewport({scale});el.style.width=view.width+'px';el.style.height=view.height+'px';const pixel=Math.min(devicePixelRatio||1,2,Math.sqrt(8000000/(view.width*view.height)));const canvas=node('canvas');canvas.width=Math.ceil(view.width*pixel);canvas.height=Math.ceil(view.height*pixel);canvas.style.width=view.width+'px';canvas.style.height=view.height+'px';await page.render({canvas,viewport:view,transform:[pixel,0,0,pixel,0,0]}).promise;if(token===generation&&visible.has(n)&&el.isConnected)el.prepend(canvas);else{canvas.width=0;canvas.height=0}}catch(e){if(token===generation)status('ページ '+n+' の描画に失敗：'+e.message,true)}finally{delete el.dataset.busy;rendering--;queue()}}
async function buildPages(position=active,offset=0){const token=++generation;observer?.disconnect();pending.clear();visible.clear();const area=$('pages');area.replaceChildren();slots=[];const p=await doc.getPage(1);if(token!==generation)return;const size=p.getViewport({scale:1});const w=Math.max(100,area.clientWidth-18)*zoom;const fragment=document.createDocumentFragment();for(let n=1;n<=doc.numPages;n++){const el=node('div',undefined,'pdf-page');el.dataset.n=n;el.style.width=w+'px';el.style.height=w*size.height/size.width+'px';el.append(node('small','PDF '+n));drawMarkers(el,n);fragment.append(el);slots.push(el)}area.append(fragment);observer=new IntersectionObserver(entries=>{if(token!==generation)return;for(const entry of entries){const n=Number(entry.target.dataset.n);if(entry.isIntersecting){visible.add(n);pending.add(n)}else{visible.delete(n);pending.delete(n);const c=entry.target.querySelector('canvas');if(c){c.width=0;c.height=0;c.remove()}}}queue()},{root:area,rootMargin:'650px 0px'});slots.forEach(s=>observer.observe(s));jump(position,offset)}
function jump(n,offset=0){if(!doc)return;n=Math.max(1,Math.min(doc.numPages,Number(n)||1));const el=slots[n-1];if(!el)return;active=n;$('pages').scrollTop=el.offsetTop+Math.min(.99,Math.max(0,offset))*el.clientHeight;pageInfo();scheduleSave()}
$('pages').addEventListener('scroll',()=>{if(!current||!slots.length)return;const top=$('pages').scrollTop+16;let lo=0,hi=slots.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(slots[mid].offsetTop<=top)lo=mid;else hi=mid-1}const n=($('pages').scrollHeight>$('pages').clientHeight+2&&$('pages').scrollTop+$('pages').clientHeight>=$('pages').scrollHeight-3)?slots.length:lo+1;if(n!==active){active=n;pageInfo()}scheduleSave()},{passive:true});
async function openBook(id){if(opening||importing)return;opening=true;status('教材を開いています…');const book=books.find(b=>b.id===id),blob=await fileOf(id);if(!book||!blob){opening=false;return status('原本を再登録してください。')}try{doc=await loadPdf(blob);pageLabels=await doc.getPageLabels().catch(()=>null);current=book;book.lastOpenedAt=Date.now();await save(book);{const query=new URLSearchParams(location.search);query.delete('subject');history.replaceState(null,'',location.pathname+(query.size?'?'+query.toString():'')+'#book='+encodeURIComponent(id))};const guide=matchingGuide(book,guides);if(guide)book.subject=guide.subject;active=book.page;zoom=book.zoom;const offset=book.offset||0;$('library').hidden=true;$('reader').hidden=false;$('book-title').textContent=guide?.title??book.name;options($('book-select'),orderedBooks(book.subject,true).map(b=>[b.id,titleOf(b)]));$('book-select').value=id;$('range-start').max=doc.numPages;$('range-end').max=doc.numPages;$('total').textContent='/ '+doc.numPages;$('page-number').max=doc.numPages;options($('round'),Array.from({length:20},(_,i)=>[i+1,(i+1)+'周目']));$('round').value=book.round;const subjects=curriculum.filter(s=>s.id===book.subject);options($('topic'),[['','選択してください'],...(subjects.length?subjects:curriculum).flatMap(s=>s.topics.map(t=>[t.id,t.title]))]);await buildPages(active,offset);tools();renderManualRanges();updateSupplement(true);status('PDFページ番号（印刷ページと異なる場合があります）',true);window.scrollTo(0,0)}catch(e){status('PDFを開けません：'+e.message);await closeBook()}finally{opening=false}}
async function closeBook(){clearTimeout(timer);if(new URLSearchParams(location.hash.slice(1)).has('book'))history.replaceState(null,'',location.pathname+location.search);if(current)try{await saveCurrent()}catch(e){status('保存できません：'+e.message)}generation++;searchToken++;observer?.disconnect();pending.clear();visible.clear();const old=doc;doc=null;pageLabels=null;current=null;slots=[];setMarkerMode(false);$('supplement').hidden=true;$('reader-grid').classList.remove('with-supplement');$('toggle-supplement').setAttribute('aria-expanded','false');$('toggle-supplement').textContent='補足を表示';$('pages').replaceChildren();$('results').replaceChildren();$('reader').hidden=true;$('library').hidden=false;await old?.destroy().catch(()=>{});await refresh()}
$('back').onclick=closeBook;$('book-select').onchange=async()=>{const id=$('book-select').value;if(id===current?.id||opening)return;await closeBook();await openBook(id)};$('prev').onclick=()=>jump(active-1);$('next').onclick=()=>jump(active+1);$('page-number').onchange=()=>jump($('page-number').value);
async function changeZoom(z){zoom=Math.max(.65,Math.min(3,z));await buildPages(active,current.offset||0);status('拡大率 '+Math.round(zoom*100)+'%',true)}$('zoom-out').onclick=()=>changeZoom(zoom-.25);$('zoom-in').onclick=()=>changeZoom(zoom+.25);$('fit').onclick=()=>changeZoom(1);let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(current&&doc)buildPages(active,current.offset||0).catch(e=>status('表示サイズを更新できません：'+e.message,true))},160)});
$('bookmark').onclick=async()=>{const a=current.bookmarks;current.bookmarks=a.includes(active)?a.filter(n=>n!==active):[...a,active];await saveCurrent();pageInfo();tools()};
$('save-note').onclick=async()=>{const text=$('note').value,review=$('review').checked;if(text||review)current.notes[active]={text,review};else delete current.notes[active];await saveCurrent();tools();status('メモを保存しました。',true)};
$('round').onchange=async()=>{current.round=Number($('round').value);await saveCurrent();tools();updateSupplement(true)};
$('add-chapter').onclick=async()=>{const name=$('chapter-name').value.trim();if(!name)return status('章名を入力してください。',true);current.chapters.push({name,page:active});current.chapters.sort((a,b)=>a.page-b.page);$('chapter-name').value='';await saveCurrent();tools();updateSupplement(true)};
$('link-topic').onclick=async()=>{const v=$('topic').value;if(v)current.links[active]=v;else delete current.links[active];await saveCurrent();tools();updateSupplement(true)};
function tools(){if(!current)return;const b=current, ch=$('chapters');ch.replaceChildren();for(const c of b.chapters){const k=c.page+':'+c.name;const done=(b.completed[b.round]||[]).includes(k);row(ch,c.name+'（'+c.page+'p）',button('移動',()=>jump(c.page)),button(done?'読了取消':'読了',async()=>{const a=b.completed[b.round]||[];b.completed[b.round]=done?a.filter(x=>x!==k):[...a,k];await saveCurrent();tools()}))}const bm=$('bookmarks'),notes=$('notes'),links=$('links');bm.replaceChildren();notes.replaceChildren();links.replaceChildren();for(const n of [...b.bookmarks].sort((a,b)=>a-b))row(bm,n+'p',button('移動',()=>jump(n)));for(const [n,v] of Object.entries(b.notes))row(notes,n+'p '+(v.review?'【要復習】':'')+v.text,button('移動',()=>jump(+n)));for(const [n,id] of Object.entries(b.links)){const t=curriculum.flatMap(s=>s.topics).find(t=>t.id===id);if(!t)continue;const a=node('a','補足を読む');a.href='./?topic='+encodeURIComponent(id);a.onclick=async e=>{e.preventDefault();clearTimeout(timer);await saveCurrent();location.href=a.href+'#pdf='+encodeURIComponent(b.id)};row(links,n+'p '+t.title,button('移動',()=>jump(+n)),a)}}
$('search').onclick=async()=>{const term=$('query').value.trim().toLocaleLowerCase();if(!term)return;const token=++searchToken,pdf=doc,r=$('results');r.replaceChildren();let count=0,hasText=false;for(let n=1;n<=pdf.numPages;n++){if(token!==searchToken)return;try{const p=await pdf.getPage(n);const t=await p.getTextContent();if(token!==searchToken)return;const text=t.items.map(x=>x.str||'').join(' ');if(text.trim())hasText=true;if(text.toLocaleLowerCase().replace(/\s/g,'').includes(term.replace(/\s/g,''))){count++;row(r,n+'p',button('移動',()=>jump(n)))}status('検索中 '+n+'/'+pdf.numPages,true)}catch(e){if(token===searchToken)status('検索中断：'+e.message,true);return}}status(hasText?'検索結果 '+count+'ページ':'テキスト層がないため検索できません（OCR未対応）',true)};
$('export').onclick=async()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({schema:1,books:await all(),guides:await allGuides()},null,2)],{type:'application/json'}));const a=node('a');a.href=url;a.download='smec-pdf-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
function validBook(b){const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);const pg=n=>Number.isInteger(n)&&n>=1&&n<=b.pages;return obj(b)&&/^[a-f0-9]{64}$/.test(b.id)&&typeof b.name==='string'&&SUBJECTS.some(s=>s[0]===b.subject)&&Number.isInteger(b.pages)&&b.pages>0&&pg(b.page)&&Number.isFinite(b.zoom)&&b.zoom>=.65&&b.zoom<=3&&Number.isFinite(b.offset)&&b.offset>=0&&b.offset<=1&&Number.isFinite(b.updated)&&Number.isInteger(b.round)&&b.round>=1&&b.round<=20&&Array.isArray(b.bookmarks)&&b.bookmarks.every(pg)&&Array.isArray(b.chapters)&&b.chapters.every(c=>obj(c)&&typeof c.name==='string'&&pg(c.page))&&obj(b.notes)&&Object.entries(b.notes).every(([n,v])=>pg(+n)&&obj(v)&&typeof v.text==='string'&&typeof v.review==='boolean')&&obj(b.completed)&&Object.values(b.completed).every(x=>Array.isArray(x)&&x.every(y=>typeof y==='string'))&&obj(b.links)&&Object.entries(b.links).every(([n,v])=>pg(+n)&&typeof v==='string')&&(b.manualRanges===undefined||(Array.isArray(b.manualRanges)&&b.manualRanges.every(r=>r&&pg(r.start)&&pg(r.end)&&r.start<=r.end&&typeof r.title==='string'&&Array.isArray(r.readings)&&r.readings.every(x=>x&&typeof x.topic==='string'&&Array.isArray(x.sections)&&x.sections.every(s=>typeof s==='string')))))&&(b.markers===undefined||(obj(b.markers)&&Object.entries(b.markers).every(([n,rs])=>pg(+n)&&Array.isArray(rs)&&rs.length<=1000&&rs.every(r=>r&&['x','y','w','h'].every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<=1)&&r.x+r.w<=1.000001&&r.y+r.h<=1.000001))))}
$('restore').onchange=async()=>{try{const data=JSON.parse(await $('restore').files[0].text());if(data.schema!==1||!Array.isArray(data.books)||!data.books.every(validBook))throw Error('記録形式が不正です');if(!confirm('同じPDF版の記録を置き換えます。PDF本体は削除しません。復元しますか？'))return;const restoredGuides=data.guides===undefined?[]:(data.guides.length?parseGuidePack({schema:1,documents:data.guides}):[]);await tx(['books','guides'],'readwrite',t=>{data.books.forEach(b=>t.objectStore('books').put(b));restoredGuides.forEach(d=>t.objectStore('guides').put(d))});await refresh();status('記録を復元しました。原本未登録の場合は同じPDFを再登録してください。')}catch(e){status('復元できません：'+e.message)}finally{$('restore').value=''}};
$('filter').onchange=refresh;

document.addEventListener('visibilitychange',()=>{if(document.hidden&&current){clearTimeout(timer);saveCurrent().catch(()=>{})}});
let marking=false,dragMarker=null;
function setMarkerMode(value){marking=value;dragMarker=null;$('pages').classList.toggle('marking',value);$('marker-mode').setAttribute('aria-pressed',String(value));$('marker-mode').textContent=value?'マーカー終了':'マーカー'}
function drawMarkers(el,n){let layer=el.querySelector('.marker-layer');if(!layer){layer=node('div',undefined,'marker-layer');el.append(layer)}layer.replaceChildren();for(const r of current?.markers?.[n]??[]){const m=node('div',undefined,'pdf-marker');m.style.cssText='left:'+r.x*100+'%;top:'+r.y*100+'%;width:'+r.w*100+'%;height:'+r.h*100+'%';layer.append(m)}}
function rectFrom(start,end){return {x:Math.min(start.x,end.x),y:Math.min(start.y,end.y),w:Math.abs(start.x-end.x),h:Math.abs(start.y-end.y)}}
function point(event,el){const r=el.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(event.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(event.clientY-r.top)/r.height))}}
$('marker-mode').onclick=()=>{setMarkerMode(!marking);status(marking?'PDF上をドラッグして強調する範囲を選んでください。':'マーカー選択を終了しました。',true)};
$('pages').addEventListener('pointerdown',e=>{if(!marking||!current||e.button!==0)return;const el=e.target.closest('.pdf-page');if(!el)return;e.preventDefault();const n=Number(el.dataset.n),p=point(e,el);const preview=node('div',undefined,'pdf-marker preview');el.querySelector('.marker-layer').append(preview);dragMarker={el,n,p,preview};el.setPointerCapture(e.pointerId)});
$('pages').addEventListener('pointermove',e=>{if(!dragMarker)return;const d=dragMarker,r=rectFrom(d.p,point(e,d.el));d.preview.style.cssText='left:'+r.x*100+'%;top:'+r.y*100+'%;width:'+r.w*100+'%;height:'+r.h*100+'%'});
$('pages').addEventListener('pointerup',async e=>{if(!dragMarker||!current)return;const d=dragMarker;dragMarker=null;const r=rectFrom(d.p,point(e,d.el));d.preview.remove();if(r.w<.004||r.h<.004)return;(current.markers??={});(current.markers[d.n]??=[]).push(r);drawMarkers(d.el,d.n);$('clear-markers').hidden=!(current.markers?.[active]?.length);try{await saveCurrent();status('マーカーを保存しました。',true)}catch(err){status('マーカーを保存できません：'+err.message,true)}});
$('pages').addEventListener('pointercancel',()=>{dragMarker?.preview.remove();dragMarker=null});
$('clear-markers').onclick=async()=>{if(!current||!confirm('現在のPDFページのマーカーをすべて解除しますか？'))return;delete current.markers?.[active];drawMarkers(slots[active-1],active);$('clear-markers').hidden=true;await saveCurrent()};
const DRIVE_KEY='smec-pdf-drive-folder-v1';
function driveFolder(raw){try{const u=new URL(raw);if(u.origin==='https://drive.google.com'&&/^\/drive\/(?:u\/\d+\/)?folders\/[A-Za-z0-9_-]+\/?$/.test(u.pathname)){u.search='';u.hash='';return u.href}}catch{}return null}
function refreshDrive(){try{const v=driveFolder(localStorage.getItem(DRIVE_KEY));$('drive-folder').value=v??'';$('drive-link').href=v??'https://drive.google.com/';$('drive-link').textContent=v?'Driveで原本を確認（外部）':'Google Driveを確認（外部）'}catch{}}
$('save-drive-folder').onclick=()=>{const v=driveFolder($('drive-folder').value);if(!v)return status('Google DriveのフォルダURLを入力してください。');try{localStorage.setItem(DRIVE_KEY,v);refreshDrive();status('教材フォルダをこのブラウザに保存しました。')}catch(e){status('設定保存に失敗しました：'+e.message)}};
$('clear-drive-folder').onclick=()=>{try{localStorage.removeItem(DRIVE_KEY);refreshDrive();status('教材フォルダ設定を解除しました。')}catch(e){status('設定解除に失敗しました：'+e.message)}};
refreshDrive();
// OAuth client ID is public; no client secret or access token is stored.
const DRIVE_CLIENT_ID='386230433450-38mj426c5hlip5easmuq2njgbtvdt8dg.apps.googleusercontent.com';
const DRIVE_SCOPE='https://www.googleapis.com/auth/drive.readonly';
const DRIVE_CACHE='smec-pdf-drive-cache-v1';
let gisPromise,driveAbort;
function loadGIS(){
 if(window.google?.accounts?.oauth2)return Promise.resolve();
 if(!gisPromise)gisPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
  const timeout=setTimeout(()=>fail(),15000);
  const fail=()=>{clearTimeout(timeout);script.remove();gisPromise=null;reject(Error('Google認証を読み込めません。通信設定を確認して再試行してください。'))};
  script.onload=()=>{clearTimeout(timeout);if(window.google?.accounts?.oauth2)resolve();else fail()};script.onerror=fail;document.head.append(script);
 });return gisPromise;
}
function authorizeDrive(){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Google認証が時間切れになりました。再試行してください。')),120000);
  const finish=(fn,v)=>{clearTimeout(timer);fn(v)};
  const client=google.accounts.oauth2.initTokenClient({client_id:DRIVE_CLIENT_ID,scope:DRIVE_SCOPE,include_granted_scopes:false,callback:r=>{
   if(r.error||!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,DRIVE_SCOPE))finish(reject,Error('Driveの読み取り権限が許可されませんでした。'));
   else finish(resolve,r.access_token);
  },error_callback:()=>finish(reject,Error('Google認証画面を開けませんでした。ポップアップの許可を確認して再試行してください。'))});
  try{client.requestAccessToken({prompt:'select_account'})}catch(e){finish(reject,e)}
 });
}
async function driveRequest(path,token,signal,params={}){
 const url=new URL('https://www.googleapis.com/drive/v3/'+path);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const r=await fetch(url,{headers:{Authorization:'Bearer '+token},signal,cache:'no-store',redirect:'error'});
 if(!r.ok)throw Object.assign(Error(r.status===401?'認証期限が切れました。もう一度「Driveから取り込む」を押してください。':r.status===403?'アクセス権限またはダウンロード制限を確認してください。':r.status===404?'教材フォルダまたはファイルが見つかりません。':r.status===429?'利用制限に達しました。時間を置いて再試行してください。':'Drive取得エラー（HTTP '+r.status+'）'),{httpStatus:r.status});
 return r;
}
async function listDrivePdfs(folder,token,signal){
 const queue=[{id:folder,path:''}],visited=new Set(),files=new Map();
 while(queue.length){
  const item=queue.shift(),id=item.id;if(visited.has(id))continue;visited.add(id);
  let pageToken;
  do{
   const params={q:"'"+id+"' in parents and trashed = false and (mimeType = 'application/pdf' or mimeType = 'application/vnd.google-apps.folder')",fields:'nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime,capabilities(canDownload))',pageSize:'100',supportsAllDrives:'true',includeItemsFromAllDrives:'true'};
   if(pageToken)params.pageToken=pageToken;
   const data=await (await driveRequest('files',token,signal,params)).json();
   for(const f of data.files??[]){if(!/^[A-Za-z0-9_-]+$/.test(f.id))continue;if(f.mimeType==='application/vnd.google-apps.folder')queue.push({id:f.id,path:item.path+'/'+f.name});else if(f.mimeType==='application/pdf')files.set(f.id,{...f,path:item.path+'/'+f.name})}
   pageToken=data.nextPageToken;
  }while(pageToken);
 }return [...files.values()];
}
function readDriveCache(){try{return JSON.parse(localStorage.getItem(DRIVE_CACHE))||{}}catch{return {}}}
$('drive-cancel').onclick=()=>driveAbort?.abort();
$('drive-sync').onclick=async()=>{
 if(importing)return;const url=driveFolder($('drive-folder').value);if(!url)return status('教材フォルダのGoogle Drive URLを入力してください。');
 try{localStorage.setItem(DRIVE_KEY,url);refreshDrive()}catch(e){return status('フォルダ設定を保存できません：'+e.message)}
 setImportBusy(true);let token;let added=0,skipped=0,failed=[];const abort=new AbortController();driveAbort=abort;
 try{
  status('Google認証を準備しています…');await loadGIS();token=await authorizeDrive();
  $('drive-cancel').hidden=false;status('Driveの教材一覧を取得中…');
  const folder=new URL(url).pathname.split('/').filter(Boolean).at(-1);
  const meta=await (await driveRequest('files/'+folder,token,abort.signal,{fields:'id,mimeType',supportsAllDrives:'true'})).json();
  if(meta.mimeType!=='application/vnd.google-apps.folder')throw Error('指定したURLはフォルダではありません。');
  const files=await listDrivePdfs(folder,token,abort.signal),cache=readDriveCache();
  if(!files.length){status('指定したフォルダにPDFが見つかりませんでした。');return}
  for(const [i,f] of files.entries()){
   if(abort.signal.aborted)throw new DOMException('中止','AbortError');
   status('Drive取り込み '+(i+1)+' / '+files.length+'：'+f.name);
   try{
    const version=f.md5Checksum||f.modifiedTime,previous=Object.hasOwn(cache,f.id)?cache[f.id]:null;
    if(version&&previous?.version===version&&books.some(b=>b.id===previous.hash)&&await fileOf(previous.hash)){skipped++;continue}
    if(f.capabilities?.canDownload===false)throw Error('ダウンロードが許可されていません');
    const r=await driveRequest('files/'+f.id,token,abort.signal,{alt:'media',supportsAllDrives:'true'});
    const blob=await r.blob();if(abort.signal.aborted)throw new DOMException('中止','AbortError');
    const hash=await importPdf(new File([blob],f.name,{type:'application/pdf'}),f.path);
    if(version){Object.defineProperty(cache,f.id,{value:{version,hash},enumerable:true,writable:true,configurable:true});try{localStorage.setItem(DRIVE_CACHE,JSON.stringify(cache))}catch{}}
    added++;
   }catch(e){if(abort.signal.aborted||[401,429].includes(e.httpStatus))throw e;failed.push(f.name+'：'+e.message)}
  }
  status('Drive取り込み完了：'+added+'冊登録・'+skipped+'冊登録済み'+(failed.length?'・'+failed.length+'冊失敗\n'+failed.join('\n'):''));
 }catch(e){status((abort.signal.aborted?'取り込みを中止しました。':'Drive取り込みを完了できません：'+e.message)+'\n登録済み '+added+'冊・スキップ '+skipped+'冊。再試行できます。'+(failed.length?'\n'+failed.join('\n'):''))}
 finally{token=null;driveAbort=null;$('drive-cancel').hidden=true;try{await refresh()}finally{setImportBusy(false)}}
};
$('import-guides').onclick=async()=>{
 const files=[...$('guide-files').files];if(!files.length)return status('ガイドJSONを選択してください。');
 $('import-guides').disabled=true;let count=0,errors=[];
 for(const f of files){try{if(f.size>20*1024*1024)throw Error('ガイドが大きすぎます');const entries=parseGuidePack(JSON.parse(await f.text()));
 if(entries.some(d=>guides.has(d.pdfSha256))&&!confirm('同一PDFの登録済みガイドを更新しますか？ 学習記録は残ります。'))continue;
 await tx(['guides','books'],'readwrite',t=>{for(const d of entries){t.objectStore('guides').put(d);const b=books.find(b=>b.id===d.pdfSha256&&b.pages===d.pageCount);if(b){b.subject=d.subject;t.objectStore('books').put(b)}}});count+=entries.length;await refresh()
 }catch(e){errors.push(f.name+'：'+e.message)}}
 $('guide-files').value='';$('import-guides').disabled=false;status(count+'冊分のガイドを登録しました。'+(errors.length?'\n登録できなかったファイル：'+errors.join(' / '):''));
};
function fullLessonLink(topic,section){const a=node('a',section?'教科書の該当節を開く':'教科書の章全体・演習を開く');const h=new URLSearchParams({pdf:current.id});if(section)h.set('section',section);a.href='./?topic='+encodeURIComponent(topic)+'#'+h.toString();a.onclick=async e=>{e.preventDefault();try{clearTimeout(timer);await saveCurrent();location.href=a.href}catch(err){status('読書位置を保存できません：'+err.message,true)}};return a}
function appendFigure(parent,f){const box=node('div',undefined,'guide-figure');box.append(node('strong',f.title));if(f.nodes){for(const n of f.nodes)box.append(node('p',n.join(' → ')))}else if(f.headers&&f.rows){const outer=node('div',undefined,'table-scroll'),table=node('table'),head=node('tr');for(const h of f.headers)head.append(node('th',h));const thead=node('thead');thead.append(head);const tbody=node('tbody');for(const r of f.rows){const tr=node('tr');for(const v of r)tr.append(node('td',v));tbody.append(tr)}table.append(thead,tbody);outer.append(table);box.append(outer)}box.append(node('p',f.caption));parent.append(box)}
function appendExamples(parent,l,heading){for(const e of (l.workedExamples??[]).filter(e=>e.section===heading)){const b=node('details',undefined,'guide-example');b.append(node('summary','例題：'+e.title),node('p',e.prompt));for(const step of e.steps??[])b.append(node('p',step.join('：')));b.append(node('p','答え：'+e.answer));if(e.check)b.append(node('p','確認：'+e.check));if(e.mistake)b.append(node('p','注意：'+e.mistake));parent.append(b)}}
let lastSupplementKey='';
function updateSupplement(force=false){
 if(!current)return;const b=current,g=matchingGuide(b,guides),ranges=pageRanges(b,g,active);
 const manual=b.links[active];if(manual)ranges.unshift({title:'手動ページ対応',start:active,end:active,kind:'manual',goal:'',readings:[{topic:manual,sections:[]}]});
 const topicList=curriculum.find(s=>s.id===b.subject)?.topics??[];
 const candidates=ranges.length?[]:outlineCandidates(b,active,lessons,topicList);
 const mapped=ranges.length?resolveReadings(ranges,lessons):[];
 const key=JSON.stringify([b.id,ranges.map(r=>[r.start,r.end,r.title,r.readings]),candidates,b.round,b.completed?.[b.round],$('supplement').hidden]);
 $('guide-title').textContent=ranges.length?ranges.map(r=>r.title).join(' / '):g?'このページに対応範囲はありません':candidates.length?'目次から補足候補を検出':'補足教材：未対応';
 const count=mapped.reduce((n,m)=>n+m.available.length,0),missing=mapped.reduce((n,m)=>n+m.missing.length,0);
 $('guide-summary').textContent=ranges.length?('PDF '+ranges[0].start+'–'+ranges[0].end+'ページ ｜ '+(ranges.some(r=>r.kind==='guide')?'版一致の既存ガイド（内容の独立監査前）':'手動対応')+' ｜ '+count+'節'+(missing?'・未収録/見出し変更 '+missing+'件':'')):candidates.length?'目次の完全一致による候補。内容は未確認です。':g?'別のページへ移動するか手動対応を追加してください。':'ガイドJSONを登録するか、章範囲と単元を手動で関連付けてください。';
 const first=ranges.find(r=>r.kind==='guide');const rkey=first?'guide:'+first.start+':'+first.end+':'+first.title:null;const done=rkey&&(b.completed[b.round]??[]).includes(rkey);$('range-read').hidden=!first;$('range-read').textContent=done?'章の読了を取消':'章を読了';$('range-read').onclick=async()=>{if(!rkey)return;const a=b.completed[b.round]??[];b.completed[b.round]=done?a.filter(x=>x!==rkey):[...a,rkey];await saveCurrent();updateSupplement(true)};
 if(key===lastSupplementKey&&!force)return;lastSupplementKey=key;const body=$('supplement-body');body.replaceChildren();
 for(const r of ranges)if(r.goal)body.append(node('p','学習目標：'+r.goal));
 if(!ranges.length&&candidates.length){body.append(node('p','目次の一致から推定した候補です。確認して手動対応に登録してください。'));for(const c of candidates){const l=lessons[c.topic];row(body,l.title,button('この章の対応に採用',async()=>{const ch=[...b.chapters].filter(c=>c.page<=active).sort((a,b)=>b.page-a.page)[0];const start=ch.page;const end=Math.min(b.pages,Math.min(...b.chapters.filter(c=>c.page>start).map(c=>c.page-1),b.pages));(b.manualRanges??=[]).push({start,end,title:ch.name,goal:'',readings:[c]});await saveCurrent();updateSupplement(true);renderManualRanges()}))}}
 if(!ranges.length&&!candidates.length)body.append(node('p','該当する補足がありません。ガイドを登録するか、目次・検索・メモ・手動対応から対応する単元を選択してください。'));
 for(const m of mapped){const target=node('article',undefined,'guide-target');if(!m.lesson){target.append(node('p','教材ID '+m.topic+' は現行版にありません。','warning'));body.append(target);continue}
 target.append(node('h3',m.lesson.title),fullLessonLink(m.topic));for(const item of m.available){const d=node('details');d.open=true;d.append(node('summary',item.heading),node('p',item.body));for(const f of (m.lesson.sectionFigures??[]).filter(f=>f.section===item.heading))appendFigure(d,f);appendExamples(d,m.lesson,item.heading);d.append(fullLessonLink(m.topic,item.heading));target.append(d)}
 if(!m.available.length&&!m.missing.length){const d=node('details');d.append(node('summary','章全体の補足を読む'));for(const [h,p] of m.lesson.sections){d.append(node('h3',h),node('p',p));for(const f of (m.lesson.sectionFigures??[]).filter(f=>f.section===h))appendFigure(d,f);appendExamples(d,m.lesson,h)}target.append(d)}
 if(m.missing.length)target.append(node('p','ガイド指定の節が現行教材にありません（未収録または見出し変更・要確認）：'+m.missing.join('、'),'warning'));body.append(target)}
 const list=$('guide-ranges');list.replaceChildren();for(const r of g?.ranges??[]){const checked=(b.completed[b.round]??[]).includes('guide:'+r.start+':'+r.end+':'+r.title);row(list,(checked?'読了｜':'')+r.start+'–'+r.end+'p '+r.title,button('移動',()=>jump(r.start)))}
}
async function toggleSupplement(open){$('supplement').hidden=!open;$('reader-grid').classList.toggle('with-supplement',open);$('toggle-supplement').textContent=open?'補足を閉じる':'補足を表示';$('toggle-supplement').setAttribute('aria-expanded',String(open));updateSupplement(true);if(current&&doc)await buildPages(active,current.offset||0);if(open&&innerWidth<=760)$('supplement').scrollIntoView({block:'nearest'})}
$('toggle-supplement').onclick=()=>toggleSupplement($('supplement').hidden);$('close-supplement').onclick=()=>toggleSupplement(false);
function renderManualRanges(){const box=$('manual-ranges');box.replaceChildren();if(!current)return;for(const r of current.manualRanges??[])row(box,r.start+'–'+r.end+'p '+r.title,button('解除',async()=>{current.manualRanges=current.manualRanges.filter(x=>x!==r);await saveCurrent();renderManualRanges();updateSupplement(true)}))}
$('link-range').onclick=async()=>{const start=Number($('range-start').value),end=Number($('range-end').value),id=$('topic').value;if(!current||!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>current.pages||!Object.hasOwn(lessons,id))return status('正しいページ範囲と単元を指定してください。',true);(current.manualRanges??=[]).push({start,end,title:lessons[id].title,goal:'',readings:[{topic:id,sections:[]}]});await saveCurrent();renderManualRanges();updateSupplement(true);status('ページ範囲の補足を登録しました。',true)};
(async()=>{try{db=await openDB();options($('subject'),SUBJECTS);options($('filter'),[['','すべて'],...SUBJECTS]);const [c,...parts]=await Promise.all(['curriculum','lessons','lessons-sme','lessons-second','lesson-enhancements'].map(async n=>{const r=await fetch('./data/'+n+'.json');if(!r.ok)throw Error(n+' の取得失敗');return r.json()}));curriculum=c.subjects;lessons=Object.assign({},...parts);await refresh();$('setup').open=!availableIds.size;$('import').disabled=false;$('import-guides').disabled=false;$('drive-sync').disabled=false;const id=new URLSearchParams(location.hash.slice(1)).get('book');if(id)await openBook(id);else{const sub=new URLSearchParams(location.search).get('subject');if(SUBJECTS.some(s=>s[0]===sub))await selectSubject(sub)}if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{})}catch(e){status('端末保存または教材一覧を利用できません：'+e.message);$('import').disabled=true}})();
