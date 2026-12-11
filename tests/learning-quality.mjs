import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const curriculum=read('data/curriculum.json'),lessons=Object.assign({},...['data/lessons.json','data/lessons-sme.json','data/lessons-second.json','data/lesson-enhancements.json'].map(read)),cases=read('data/cases.json'),requirements=read('.harness/learning-requirements.json'),project=read('.harness/project.json');
const topics=curriculum.subjects.flatMap(s=>s.topics),q=Object.values(lessons).flatMap(l=>l.questions),items=curriculum.subjects.filter(s=>s.stage===1).flatMap(s=>s.officialGroups.flatMap(g=>g.auditItems??[])),ev=items.flatMap(i=>i.evidence??[]);
assert.equal(requirements.baselineStatus,'proposed');assert.deepEqual(requirements.requirements.map(r=>r.id),Array.from({length:11},(_,i)=>'LR-'+String(i+1).padStart(2,'0')));for(const r of requirements.requirements){assert(r.requirement&&r.acceptance&&r.limitation);assert(['partial','unverified'].includes(r.status),'completion requires explicit evidence and review');assert(project.tasks.some(t=>t.req.includes(r.id)));}assert.equal(new Set(project.tasks.map(t=>t.id)).size,project.tasks.length);for(const t of project.tasks)assert(t.req.every(id=>requirements.requirements.some(r=>r.id===id)));
assert(topics.every(t=>lessons[t.id]?.workedExamples?.length>0),'all units must include a worked example');const contextPattern=/^上記|前述の|上の例/;assert(contextPattern.test('上記の数値'));assert(!contextPattern.test('売上記録'));assert(!q.some(x=>contextPattern.test(x.stem)),'standalone wording heuristic');
assert(cases.every(c=>c.questions.every(x=>x.guide?.paragraphs.length)));const stale=ev.filter(e=>e.revision!==lessons[e.topic]?.revision);for(const e of ev){assert(lessons[e.topic]);assert(e.revision<=lessons[e.topic].revision);assert(e.sections.every(h=>lessons[e.topic].sections.some(s=>s[0]===h)));}
console.log(JSON.stringify({structuralOnly:true,semanticAdequacy:'unverified',subjects:curriculum.subjects.map(s=>({id:s.id,units:s.topics.length,worked:s.topics.filter(t=>lessons[t.id].workedExamples?.length).length,questions:s.topics.reduce((n,t)=>n+lessons[t.id].questions.length,0)})),auditItems:items.length,evidenceReferences:ev.length,staleReferences:stale.length,staleTopics:[...new Set(stale.map(e=>e.topic))],caseGuides:cases.flatMap(c=>c.questions).length},null,2));


// Economics cross-unit editorial safeguards; these check structure, not correctness.
const econ=curriculum.subjects.find(s=>s.id==='econ'), econIds=new Set(econ.topics.map(t=>t.id));
const visited=new Set(), visiting=new Set(), econOrder=[];
function visitEcon(id){
  assert(econIds.has(id),'unknown economics prerequisite: '+id);
  assert(!visiting.has(id),'cyclic economics prerequisite: '+id);
  if(visited.has(id))return;
  visiting.add(id);
  for(const p of lessons[id].prerequisites??[])visitEcon(p);
  visiting.delete(id);visited.add(id);econOrder.push(id);
}
for(const id of econIds)visitEcon(id);
for(const [before,after] of [['econ-04','econ-welfare'],['econ-welfare','econ-05'],['econ-welfare','econ-06'],['econ-09','econ-10'],['econ-09','econ-11'],['econ-trade','econ-11']]){
  assert(econOrder.indexOf(before)<econOrder.indexOf(after),before+' must precede '+after);
}
const dependentStem=/^(?:前問|同市場|同じ(?:例|条件)|同条件|先の例|前の問題)/;
assert(dependentStem.test('同市場の価格上限は？'));
assert(!dependentStem.test('需要P=100−Q、供給P=Qの市場では？'));
for(const id of econIds){
  const l=lessons[id], headings=l.sections.map(s=>s[0]), path=l.readingPath.phases.flatMap(p=>p.sections);
  assert.deepEqual([...path].sort(),[...headings].sort(),id+' reading path must cover every heading exactly once');
  for(const question of l.questions)assert(!dependentStem.test(question.stem),question.id+' requires prior question context');
}
console.log(JSON.stringify({economicsOrder:econOrder,economicsStandaloneStemHeuristic:'pass',economicsReadingPathCoverage:'pass'}));
