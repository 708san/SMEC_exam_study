import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const curriculum=read('data/curriculum.json'),lessons=Object.assign({},...['data/lessons.json','data/lessons-sme.json','data/lessons-second.json','data/lesson-enhancements.json'].map(read)),cases=read('data/cases.json'),requirements=read('.harness/learning-requirements.json'),project=read('.harness/project.json');
const topics=curriculum.subjects.flatMap(s=>s.topics),q=Object.values(lessons).flatMap(l=>l.questions),items=curriculum.subjects.filter(s=>s.stage===1).flatMap(s=>s.officialGroups.flatMap(g=>g.auditItems??[])),ev=items.flatMap(i=>i.evidence??[]);
assert.equal(requirements.baselineStatus,'proposed');assert.deepEqual(requirements.requirements.map(r=>r.id),Array.from({length:11},(_,i)=>'LR-'+String(i+1).padStart(2,'0')));for(const r of requirements.requirements){assert(r.requirement&&r.acceptance&&r.limitation);assert(['partial','unverified'].includes(r.status),'completion requires explicit evidence and review');assert(project.tasks.some(t=>t.req.includes(r.id)));}assert.equal(new Set(project.tasks.map(t=>t.id)).size,project.tasks.length);for(const t of project.tasks)assert(t.req.every(id=>requirements.requirements.some(r=>r.id===id)));
assert(topics.every(t=>lessons[t.id]?.workedExamples?.length>0),'all units must include a worked example');const contextPattern=/^上記|前述の|上の例/;assert(contextPattern.test('上記の数値'));assert(!contextPattern.test('売上記録'));assert(!q.some(x=>contextPattern.test(x.stem)),'standalone wording heuristic');
assert(cases.every(c=>c.questions.every(x=>x.guide?.paragraphs.length)));const stale=ev.filter(e=>e.revision!==lessons[e.topic]?.revision);for(const e of ev){assert(lessons[e.topic]);assert(e.revision<=lessons[e.topic].revision);assert(e.sections.every(h=>lessons[e.topic].sections.some(s=>s[0]===h)));}
console.log(JSON.stringify({structuralOnly:true,semanticAdequacy:'unverified',subjects:curriculum.subjects.map(s=>({id:s.id,units:s.topics.length,worked:s.topics.filter(t=>lessons[t.id].workedExamples?.length).length,questions:s.topics.reduce((n,t)=>n+lessons[t.id].questions.length,0)})),auditItems:items.length,evidenceReferences:ev.length,staleReferences:stale.length,staleTopics:[...new Set(stale.map(e=>e.topic))],caseGuides:cases.flatMap(c=>c.questions).length},null,2));

 // V2: draft inventory integrity only; no semantic completion certification
const inv=read('docs/rebuild/economics-inventory.json');
assert.equal(inv.status,'draft');
const econIds=new Set(curriculum.subjects.find(s=>s.id==='econ').topics.map(t=>t.id));
const v2Items=inv.groups.flatMap(g=>g.items);
assert.equal(new Set(v2Items.map(i=>i.id)).size,v2Items.length);
assert(inv.groups.every(g=>g.openOther===true));
assert(inv.openScopes.length>0);
assert(v2Items.every(i=>i.status==='candidate'&&i.outcome&&i.candidateTopics.length&&i.candidateTopics.every(t=>econIds.has(t))));
assert.equal(inv.proposedOrder.length,econIds.size);
assert.equal(new Set(inv.proposedOrder).size,econIds.size);
assert(inv.proposedOrder.every(t=>econIds.has(t)));
const v2Lesson=lessons['econ-01'];
assert(v2Lesson.questions.some(q=>q.id==='econ-01-q-v2-three'&&q.answer===1));
assert(v2Lesson.workedExamples.some(e=>e.id==='econ-01-ex-v2-three'));
assert.equal(400-100,180+20+100);
assert.equal(280+20,300);
console.log(JSON.stringify({v2InventoryCandidates:v2Items.length,semanticAdequacy:'unverified',chapterComplete:false}));

// V2 R2: references, dependency order and calculation regression (not semantic validation)
const map2=read('docs/rebuild/economics-mapping.json'),exam24=read('docs/rebuild/economics-2024-exam.json');
assert.equal(map2.evidence.length,v2Items.length);
assert.deepEqual(map2.evidence.map(e=>e.id).sort(),v2Items.map(i=>i.id).sort());
for(const e of map2.evidence){const l=lessons[e.topic];assert(l&&e.revision<=l.revision);assert(e.sections.every(h=>l.sections.some(s=>s[0]===h)));if(e.newQuestion)assert(l.questions.some(q=>q.id===e.newQuestion));if(e.newExample)assert(l.workedExamples.some(x=>x.id===e.newExample));}
for(const x of map2.dependencies){assert(map2.order.includes(x.id));assert(x.prerequisites.every(p=>map2.order.indexOf(p)>=0&&map2.order.indexOf(p)<map2.order.indexOf(x.id)));assert(lessons[x.id].prerequisites.every(p=>x.prerequisites.includes(p)));}
assert.equal(exam24.rows.length,25);assert.equal(new Set(exam24.rows.map(r=>r.id)).size,25);
assert(exam24.rows.every(r=>econIds.has(r.topic)&&v2Items.some(i=>i.id===r.outcome)));
assert.equal(500+30-40-(25-5),470);assert.equal(600e9/2e8/100,30);assert.equal(-12/(1-.75*(2/3)),-24);assert.equal((140+80)/2,110);assert.equal((140-100)/10,4);assert.equal(.8*150+24,144);assert.equal((40-30)*20/2,100);

// Explicit history-compatible wording corrections: old question options and answers are unchanged.
const wording=read('docs/rebuild/economics-wording-revisions.json');
for(const x of wording.changes){const q=lessons[x.topic].questions.find(q=>q.id===x.id);assert(q&&q.stem===x.next&&x.old!==x.next);assert.deepEqual(q.options,x.options);assert.equal(q.answer,x.answer);}

// V2 R3: six targeted supplements and actual chapter order
const curE=curriculum.subjects.find(s=>s.id==='econ');
assert.deepEqual(curE.topics.map(t=>t.id),map2.order);
for(const d of map2.dependencies)assert.deepEqual(lessons[d.id].prerequisites,d.prerequisites);
const augmented=exam24.rows.filter(r=>r.previousStatus==='gap');
assert.equal(augmented.length,6);
for(const r of augmented){assert.equal(r.status,'draft');const l=lessons[r.topic],a=r.augmentation;assert(r.revision<=l.revision&&l.sections.some(s=>s[0]===a.section)&&l.questions.some(q=>q.id===a.question)&&l.workedExamples.some(e=>e.id===a.example&&e.section===a.section));assert(l.readingPath.phases.some(p=>p.sections.includes(a.section)));}
assert.equal((634.2*.278).toFixed(1),'176.3');assert.equal((18.5/27.8*100).toFixed(1),'66.5');assert.equal(((113/110.7-1)*100).toFixed(1),'2.1');assert.equal(120-20-(80-30),50);assert.equal(2*10/80,.25);assert.equal(2*40/20,4);assert.equal(22*8-(6*8+8**2),64);assert.equal(64-120,-56);assert.equal(120/4,30);

// V2 R4: older exam requirement ledgers and inserted explanations
for(const year of [2022,2023]){
 const e=read('docs/rebuild/economics-'+year+'-exam.json');
 assert.equal(e.rows.length,25);
 assert.equal(new Set(e.rows.map(r=>r.id)).size,25);
 for(const r of e.rows){const l=lessons[r.topic];assert(l&&r.revision<=l.revision);assert(['candidate','gap','draft'].includes(r.status));if(r.augmentation){const a=r.augmentation;assert(a.topic===r.topic);assert(l.sections.some(s=>s[0]===a.section));assert(l.questions.some(q=>q.id===a.question));assert(l.workedExamples.some(x=>x.id===a.example&&x.section===a.section));assert(l.readingPath.phases.some(p=>p.sections.includes(a.section)));}}
}
assert.equal((100/(1-.75)),400);assert.equal((480-400)*.25,20);assert.equal(16+10*2-4*2**2+2**3,28);assert.equal(10-8*2+3*2**2,6);assert.equal(Math.sqrt(2*8),4);assert.equal(Math.sqrt(5*5),5);assert(Math.abs((23-20)/20/((220-200)/200)-1.5)<1e-9);assert.equal((70-10)/3,20);assert.equal((30-20)*(50-30)/2,100);assert(Math.abs(110/1.1-100)<1e-9);assert.equal((80-40)*20/2,400);

// V2 R5: multi-source expansion; structural and arithmetic checks only.
const sourceAudit=read('docs/rebuild/economics-source-audit.json');
assert.equal(sourceAudit.status,'draft');assert.equal(sourceAudit.evidence.length,8);
for(const e of sourceAudit.evidence){const l=lessons[e.topic];assert(e.revision<=l.revision);assert(l.sections.some(s=>s[0]===e.section));assert(l.questions.some(q=>q.id===e.question&&q.options.length===q.explanations.length));assert(l.workedExamples.some(x=>x.id===e.example&&x.section===e.section));assert(l.readingPath.phases.some(p=>p.sections.includes(e.section)));}
assert.equal(Math.max(12-9,0)+Math.max(8-9,0),3);assert.equal(3*8/8,3);assert.equal(900-550-120-280,-50);assert(Math.abs(100-1.25*(400/9)-400/9)<1e-9);assert.equal(80*40-90*30,500);assert.equal((150-100)*.4+5,25);assert.equal(5/.05,100);assert.equal(1500*5-1000*6,1500);

 // PDF supplemental operations: preserve stable IDs and verify the new calculation examples.
for(const [topic,tag,heading] of [
 ['ops-04','discount','数量割引があるときの発注量'],
 ['ops-forecast','bias','予測の偏りを累積誤差から見つける'],
 ['ops-jit','takt','タクトタイムと実際のサイクルタイム'],
 ['ops-08','markdown','値下げ・在庫ロスを含む売価ベースの仕入計画']
]){
 const l=lessons[topic],q=l.questions.find(x=>x.id===topic+'-q-pdf-r1-'+tag),ex=l.workedExamples.find(x=>x.id===topic+'-ex-pdf-r1-'+tag);
 assert(l.sections.some(s=>s[0]===heading));
 assert(l.readingPath.phases.some(p=>p.sections.includes(heading)));
 assert(q&&q.options.length===4&&q.explanations.length===4);
 assert(ex&&ex.section===heading&&ex.steps.length>=4);
}
const annualCost=(D,S,H,p,Q)=>D*p+D*S/Q+H*Q/2;
assert.equal(annualCost(1000,100,20,100,100),102000);
assert.equal(annualCost(1000,100,20,98,200),100500);
assert(annualCost(1600,100,20,50,126)<annualCost(1600,100,20,50,127));
assert.equal(annualCost(1600,100,20,49,200),81200);
assert.equal([10,20,-10,20].reduce((a,b)=>a+b,0),40);
assert.equal([10,20,-10,20].reduce((a,b)=>a+Math.abs(b),0)/4,15);
assert.equal(480/240,2);assert.equal(480/3,160);assert.equal(360/5,72);
assert.equal(100+345-300-20-5,120);
assert.equal(80+280-240-15-5,100);
console.log('PASS: operations supplemental anchors and calculations (not semantic certification)');

// Operations PDF supplement round 2: check exact anchors and representative arithmetic.
for(const [topic,tag,heading] of [
 ['ops-04','bins','ダブルビン方式と補充点方式'],
 ['ops-ie','analysis','工程分析と運搬分析で改善箇所を特定する'],
 ['ops-merch','display','陳列・棚割り・カテゴリーマネジメント'],
 ['ops-07','saturation','商圏の需要と既存売場から飽和度を考える']
]){
 const l=lessons[topic],q=l.questions.find(x=>x.id===topic+'-q-pdf-r2-'+tag),ex=l.workedExamples.find(x=>x.id===topic+'-ex-pdf-r2-'+tag);
 assert(l.sections.some(s=>s[0]===heading));
 assert(l.readingPath.phases.some(p=>p.sections.includes(heading)));
 assert(q&&q.options.length===4&&q.explanations.length===4);
 assert(ex&&ex.section===heading&&ex.steps.length>=4);
}
assert.equal(12*3+6,42);assert.equal(8*5+12,52);
assert.equal((30*8+10*12)-(30*4+10*12),120);
assert.equal(6*10+4*15,120);assert.equal(5*4,20);
assert.equal(4000*30000/1200,100000);assert.equal(2500*40000/500,200000);
assert.equal(3000*40000/1000,120000);
console.log('PASS: operations replenishment, work analysis, merchandising and trade-area arithmetic');

// Legal-update supplement round 1: structural anchors and preservation of independent source references.
for(const [topic,tag,heading,url] of [
 ['law-06','consent','商標のコンセント制度：同意と混同のおそれ','https://www.jpo.go.jp/system/trademark/gaiyo/consent/index.html'],
 ['law-07','digital','デジタル商品と不正競争防止法の形態模倣','https://www.meti.go.jp/policy/economy/chizai/chiteki/kaisei_recent.html'],
 ['law-succession','registration','相続登記の義務と期限：株式承継との区別','https://www.moj.go.jp/MINJI/minji05_00599'],
 ['law-08','payment','取適法の施行日と支払方法を事例で判断する','https://www.jftc.go.jp/toriteki/toriteki_ryuijiko/']
]){
 const l=lessons[topic],q=l.questions.find(x=>x.id===topic+'-q-pdf-law1-'+tag),ex=l.workedExamples.find(x=>x.id===topic+'-ex-pdf-law1-'+tag);
 assert(l.sections.some(s=>s[0]===heading));assert(l.readingPath.phases.some(p=>p.sections.includes(heading)));
 assert(q&&q.options.length===4&&q.explanations.length===4);
 assert(ex&&ex.section===heading&&ex.steps.length>=4);
 assert(l.sources.some(s=>s.url===url));
}
console.log('PASS: legal update supplements and source anchors (not statutory completeness certification)');

// IT PDF supplement round 1: exact anchors, examples, explanations and calculation checks.
for(const [topic,tag,heading,correct] of [
 ['it-01','encoding','文字コード・ファイル形式・容量の違い',0],
 ['it-algorithm','translator','ソースコードから実行まで：コンパイラとインタプリタ',1],
 ['it-architecture','webstate','Web画面からデータ更新まで：HTML・HTTP・API・セッション',2],
 ['it-02','effective','実効通信速度と転送時間：単位・効率・遅延',3],
 ['it-business-systems','history','EDPS・MIS・DSS・SISを経営目的で区別する',0],
 ['it-statistics','clean','データの欠測・重複・可視化から誤判断を防ぐ',1],
 ['it-project','estimate','工数・期間・費用とファンクションポイント法',2],
 ['it-05','model','モデル図を具体的な受注処理から使い分ける',3]
]){
 const l=lessons[topic],q=l.questions.find(x=>x.id===topic+'-q-pdf-it1-'+tag),ex=l.workedExamples.find(x=>x.id===topic+'-ex-pdf-it1-'+tag);
 assert(l.sections.some(s=>s[0]===heading));assert(l.readingPath.phases.some(p=>p.sections.includes(heading)));
 assert(q&&q.answer===correct&&q.options.length===4&&q.explanations.length===4);
 assert(ex&&ex.section===heading&&ex.steps.length>=4);
}
assert.equal(10+5*3,25);assert.equal(20+10*3,50);assert.equal(90*8/(50*.6),24);assert.equal(100*8/(40*.5),40);
assert.equal((100+200+300)/3,200);assert.equal((100+200+300)/4,150);
assert.equal(180/15*90+120,1200);assert.equal(240/20*75+100,1000);
console.log('PASS: IT PDF supplement anchors and numerical examples (not full syllabus certification)');

// SME PDF supplement round 1: anchor and original example checks, dated sources not certified as exhaustive.
for(const [topic,tag,heading,correct] of [
 ['sme-05','abl','売掛債権・棚卸資産を担保とする資金調達（ABL）',0],
 ['sme-06','marukei','マル経融資：経営指導・推薦・融資審査',1],
 ['sme-07','plans','経営革新計画と経営力向上計画を目的から選ぶ',2],
 ['sme-08','bcp','BCPと事業継続力強化計画：止まる事業を想定する',3]
]){
 const l=lessons[topic],q=l.questions.find(x=>x.id===topic+'-q-pdf-sme1-'+tag),ex=l.workedExamples.find(x=>x.id===topic+'-ex-pdf-sme1-'+tag);
 assert(l.sections.some(s=>s[0]===heading));assert(l.readingPath.phases.some(p=>p.sections.includes(heading)));
 assert(q&&q.answer===correct&&q.options.length===4&&q.explanations.length===4);
 assert(ex&&ex.section===heading&&ex.steps.length>=4);
}
assert.equal(1500*.7,1050);assert.equal(1050*.8,840);assert.equal(1000*.3*.8,240);
console.log('PASS: SME PDF supplement anchors and arithmetic');
