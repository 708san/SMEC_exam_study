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
