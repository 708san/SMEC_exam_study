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

// Finance inventory/map: traceability, not adequacy certification.
const finInventory=read('docs/rebuild/finance-inventory.json'),finMapping=read('docs/rebuild/finance-mapping.json');
assert.equal(finInventory.status,'draft');assert.equal(finMapping.status,'draft');
assert.equal(new Set(finInventory.goals.map(g=>g.id)).size,finInventory.goals.length);
assert.deepEqual(finMapping.evidence.map(e=>e.id).sort(),finInventory.goals.map(g=>g.id).sort());
for(const e of finMapping.evidence){assert(['candidate','draft','gap'].includes(e.status));assert(e.evidence.length>0);for(const a of e.evidence){const l=lessons[a.topic];assert(l&&l.revision>=a.revision);assert(a.sections.every(h=>l.sections.some(s=>s[0]===h)&&l.readingPath.phases.some(p=>p.sections.includes(h))));if(a.question)assert(l.questions.some(q=>q.id===a.question&&q.options.length===q.explanations.length));if(a.example)assert(l.workedExamples.some(x=>x.id===a.example&&a.sections.includes(x.section)&&x.steps.length>=4));}}
assert.equal(90-90/3,60);assert.equal(90/3+15,45);assert.equal(100+40+10+30-15,165);assert.equal(250-(320-100),30);assert.equal(80-20-50-15,-5);assert.equal((180-30)/.12,1250);assert.equal(60/(.08-.02),1000);assert.equal(500+80-25-45,510);assert.equal(800-300-70-20,410);

// 2024 finance exam skill ledger; no claim of unseen-test performance.
const fin24=read('docs/rebuild/finance-2024-exam.json');
assert.equal(fin24.rows.length,25);assert.equal(new Set(fin24.rows.map(r=>r.id)).size,25);
for(const r of fin24.rows){const l=lessons[r.topic];assert(l&&r.revision<=l.revision);assert(['gap','candidate','draft'].includes(r.status));if(r.augmentation){const a=r.augmentation;assert.equal(a.topic,r.topic);assert(l.sections.some(s=>s[0]===a.section));assert(l.workedExamples.some(x=>x.id===a.example&&x.section===a.section));assert(l.questions.some(q=>q.id===a.question));assert(l.readingPath.phases.some(p=>p.sections.includes(a.section)));}}
assert(Math.abs((120-20)*.03-1.2-1.8)<1e-9);assert.equal(40-5-3,32);assert.equal(200+20,220);assert.equal((240-100)*.2,28);assert.equal(12+8+25+14,59);assert.equal(800000/(800-500-100),4000);assert.equal(1.5*8-.5*4-2,8);assert(Math.abs(21.2/(.10-.06)-530)<1e-9);

// Finance R6 arithmetic regression (not independent evaluation).
assert.equal(100+15+6-3+2-(10+25-8),93);assert.equal(200+400,100+20+100+80+300);assert.equal(300/600,.5);assert.equal(50*10000/1000,500);assert.equal(90/.12-600,150);assert.equal(90/600,.15);assert.equal(.25*(10-2),2);assert.equal(300/2,150);
