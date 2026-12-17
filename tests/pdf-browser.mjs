import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm'};
const server=http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname.replace(/^\/SMEC_exam_study\//,'');const file=path.resolve(root,p||'index.html');if(!file.startsWith(root+path.sep))throw Error();const body=await readFile(file);res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(body)}catch{res.writeHead(404).end()}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port+'/SMEC_exam_study/';
function fixture(){const stream=s=>'<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 7 0 R >> >> /Contents 5 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',stream('BT /F1 22 Tf 50 500 Td (Synthetic first) Tj ET'),stream('BT /F1 22 Tf 50 500 Td (Synthetic second) Tj ET'),'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];let pdf='%PDF-1.4\n',offs=[0];for(let i=0;i<objects.length;i++){offs.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}const xref=pdf.length;pdf+='xref\n0 '+offs.length+'\n0000000000 65535 f \n'+offs.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(pdf)}
let browser;try{
browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
const page=await ctx.newPage();const errors=[],outbound=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))outbound.push(r.url())});page.on('dialog',d=>d.accept());
await page.goto(base);await page.getByRole('heading',{name:'学習ダッシュボード'}).waitFor();await page.getByRole('link',{name:'PDF教材'}).click();
await page.locator('#files').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:fixture()});await page.locator('#import').click();await page.getByText('登録済み：synthetic.pdf').waitFor();await page.getByRole('button',{name:'続きを読む'}).click();await page.locator('.pdf-page canvas').first().waitFor();assert.equal(await page.locator('.pdf-page').count(),2);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
await page.locator('#next').click();await page.waitForFunction(()=>document.querySelector('#page-number').value==='2');await page.locator('#bookmark').click();await page.locator('#reading-tools summary').click();await page.locator('#note').fill('Private note');await page.locator('#review').check();await page.locator('#save-note').click();await page.locator('#reader-status').getByText('メモを保存しました。').waitFor();
await page.locator('#round').selectOption('2');await page.getByRole('button',{name:'読了',exact:true}).click();await page.getByRole('button',{name:'読了取消'}).waitFor();await page.locator('#topic').selectOption('econ-01');await page.locator('#link-topic').click();await page.getByRole('link',{name:'補足を読む'}).waitFor();
await page.locator('#query').fill('second');await page.locator('#search').click();await page.locator('#reader-status').getByText('検索結果 1ページ').waitFor();
await page.locator('#back').click();await page.reload();await page.getByRole('button',{name:'続きを読む'}).click();await page.waitForFunction(()=>document.querySelector('#page-number').value==='2');await page.locator('#reading-tools summary').click();assert.equal(await page.locator('#note').inputValue(),'Private note');assert.equal(await page.locator('#review').isChecked(),true);assert.equal(await page.locator('#round').inputValue(),'2');await page.getByRole('button',{name:'読了取消'}).waitFor();await page.getByRole('link',{name:'補足を読む'}).click();await page.locator('a').filter({hasText:'PDF教材へ戻る'}).click();await page.waitForFunction(()=>document.querySelector('#page-number').value==='2');await page.locator('#back').click();
await page.getByRole('button',{name:'PDFのみ削除'}).click();await page.getByText('原本の再登録が必要',{exact:false}).waitFor();await page.locator('#files').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:fixture()});await page.locator('#import').click();await page.getByRole('button',{name:'続きを読む'}).click();await page.waitForFunction(()=>document.querySelector('#page-number').value==='2');assert.equal(await page.locator('#note').inputValue(),'Private note');
await page.locator('#back').click();
const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise;const backup=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(backup.schema,1);assert.equal(backup.books.length,1);assert.equal(backup.books[0].notes[2].text,'Private note');assert.equal(Object.hasOwn(backup.books[0],'blob'),false);
await page.getByRole('button',{name:'記録も削除'}).click();await page.getByText('該当する教材はありません。',{exact:false}).waitFor();
await page.locator('#restore').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await page.getByText('原本の再登録が必要',{exact:false}).waitFor();
await page.locator('#files').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:fixture()});await page.locator('#import').click();await page.getByRole('button',{name:'続きを読む'}).waitFor();
await page.locator('#files').setInputFiles({name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('bad data')});await page.locator('#import').click();await page.getByText('登録失敗：bad.pdf',{exact:false}).waitFor();
await page.evaluate(async()=>{await navigator.serviceWorker.ready});await ctx.setOffline(true);await page.reload();await page.getByRole('button',{name:'続きを読む'}).click();await page.locator('.pdf-page canvas').first().waitFor();assert.equal(await page.locator('#note').inputValue(),'Private note');await ctx.setOffline(false);
await page.locator('#back').click();
const pdfSha256=createHash('sha256').update(fixture()).digest('hex');
const guide={schema:1,documents:[{pdfSha256,pageCount:2,subject:'econ',title:'Synthetic mapped book',ranges:[{start:1,end:1,title:'Range 1',goal:'First goal',readings:[{topic:'econ-01',sections:['GDP（国内総生産）']}]},{start:2,end:2,title:'Range 2',goal:'Second goal',readings:[{topic:'econ-01',sections:['三面等価','Missing heading']}]}]}]};
await page.locator('#guide-files').setInputFiles({name:'guide.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(guide))});await page.locator('#import-guides').click();await page.getByText('1冊分のガイドを登録しました。').waitFor();await page.getByRole('button',{name:'続きを読む'}).click();
await page.locator('#guide-title').getByText('Range 2',{exact:false}).waitFor();await page.locator('#toggle-supplement').click();await page.locator('#supplement').getByText('三面等価',{exact:true}).waitFor();await page.locator('#supplement').getByText(/Missing heading/).waitFor();assert.equal(await page.locator('#supplement').getByText('Second goal',{exact:false}).count(),1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
await page.locator('#prev').click();await page.locator('#guide-title').getByText('Range 1',{exact:false}).waitFor();await page.locator('#supplement').getByText('GDP（国内総生産）',{exact:true}).waitFor();
await page.locator('#range-read').click();await page.getByRole('button',{name:'章の読了を取消'}).waitFor();
await page.locator('#supplement').getByRole('link',{name:'教科書の該当節を開く'}).click();await page.locator('#section-1').getByText('GDP（国内総生産）',{exact:true}).waitFor();await page.locator('a').filter({hasText:'PDF教材へ戻る'}).click();await page.locator('#guide-title').getByText('Range 1',{exact:false}).waitFor();await page.getByRole('button',{name:'章の読了を取消'}).waitFor();
await page.locator('#marker-mode').click();await page.locator('.pdf-page canvas').first().waitFor();const box=await page.locator('.pdf-page').first().boundingBox();const container=await page.locator('#pages').boundingBox();const y=Math.max(box.y,container.y)+25;await page.mouse.move(box.x+40,y);await page.mouse.down();await page.mouse.move(box.x+130,y+30,{steps:5});await page.mouse.up();await page.locator('.pdf-marker').waitFor();await page.locator('#marker-mode').click();
await page.locator('#back').click();await page.reload();await page.getByRole('button',{name:'続きを読む'}).click();await page.locator('.pdf-marker').waitFor();assert.equal(await page.locator('.pdf-marker').count(),1);
await page.locator('#back').click();const guideDownload=page.waitForEvent('download');await page.locator('#export').click();const gd=await guideDownload;const gb=JSON.parse(await readFile(await gd.path(),'utf8'));assert.equal(gb.guides[0].pdfSha256,pdfSha256);assert.equal(gb.books[0].markers[1].length,1);
await page.locator('#restore').setInputFiles({name:'guide-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(gb))});await page.getByText(/記録を復元しました/).waitFor();
assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
const sync=await ctx.newPage();let fetched=0,authRequests=0,listCalls=0;
sync.on('pageerror',e=>errors.push(e.message));
await sync.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'text/javascript',body:`window.google={accounts:{oauth2:{initTokenClient:config=>({requestAccessToken:()=>config.callback({access_token:'mock-token',scope:config.scope})}),hasGrantedAllScopes:()=>true}}}`}));
await sync.route('https://www.googleapis.com/drive/v3/**',async route=>{
 const u=new URL(route.request().url());assert.equal(route.request().headers().authorization,'Bearer mock-token');authRequests++;
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization','access-control-allow-methods':'GET, OPTIONS'};
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
 if(u.pathname.endsWith('/files/rootfolder'))return route.fulfill({headers,json:{id:'rootfolder',mimeType:'application/vnd.google-apps.folder'}});
 if(u.pathname.endsWith('/files')){listCalls++;const q=u.searchParams.get('q');assert.match(q,/trashed = false/);
 const folder=q.includes("'rootfolder'");const page2=u.searchParams.get('pageToken');
 const data=folder&&!page2?{files:[{id:'nestedfolder',name:'sub',mimeType:'application/vnd.google-apps.folder'}],nextPageToken:'next'}:folder?{files:[{id:'downloadable',name:'drive.pdf',mimeType:'application/pdf',md5Checksum:'version1'}]}:{files:[{id:'blocked',name:'blocked.pdf',mimeType:'application/pdf',capabilities:{canDownload:false}}]};
 return route.fulfill({headers,json:data})}
 if(u.pathname.endsWith('/files/downloadable')){fetched++;return route.fulfill({headers,contentType:'application/pdf',body:fixture()})}
 throw Error('unexpected Drive route '+u.pathname);
});
await sync.goto(base+'pdf.html');await sync.locator('#drive-folder').fill('https://drive.google.com/drive/u/2/folders/rootfolder');await sync.locator('#drive-sync').click();
await sync.locator('#status').getByText(/1冊登録・0冊登録済み・1冊失敗/).waitFor();assert.equal(fetched,1);assert.equal(listCalls,3);assert.ok(authRequests>=5);
await sync.getByRole('button',{name:'続きを読む'}).click();await sync.locator('#guide-title').getByText('Range 1',{exact:false}).waitFor();await sync.locator('.pdf-marker').waitFor();await sync.locator('#back').click();
await sync.locator('#drive-sync').click();await sync.locator('#status').getByText(/0冊登録・1冊登録済み・1冊失敗/).waitFor();assert.equal(fetched,1);
assert.equal(await sync.evaluate(()=>Object.values(localStorage).some(v=>v.includes('mock-token'))),false);
sync.on('dialog',d=>d.accept());await sync.getByRole('button',{name:'PDFのみ削除'}).click();await sync.getByText('原本の再登録が必要',{exact:false}).waitFor();await sync.locator('#drive-sync').click();await sync.locator('#status').getByText(/1冊登録・0冊登録済み・1冊失敗/).waitFor();assert.equal(fetched,2);assert.deepEqual(errors,[]);console.log('PASS: mocked Drive OAuth, nested/paginated listing, denied download, guide mapping and record preservation, incremental reimport and deletion recovery, no persisted token');
console.log('PASS: PDF upload/render, scroll navigation, bookmark, note, round, search, reload, supplement round trip, deletion/reimport, backup/restore, malformed PDF rejection, offline, guide version/range mapping, missing heading warnings, exact section round trip, chapter progress, marker persistence, no outgoing requests');
}finally{await browser?.close();server.close()}
