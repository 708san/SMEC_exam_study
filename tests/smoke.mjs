import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const curriculum=JSON.parse(read('data/curriculum.json')), baseLessons=JSON.parse(read('data/lessons.json')), smeLessons=JSON.parse(read('data/lessons-sme.json')), secondLessons=JSON.parse(read('data/lessons-second.json')), enhancements=JSON.parse(read('data/lesson-enhancements.json')), originalLessons={...baseLessons,...smeLessons,...secondLessons}, lessons={...originalLessons,...enhancements};
assert(!Object.keys(smeLessons).some(id=>Object.hasOwn(baseLessons,id)),'duplicate split lesson ID');
const cases=JSON.parse(read('data/cases.json'));
const topics=curriculum.subjects.flatMap(s=>s.topics), questions=Object.values(lessons).flatMap(l=>l.questions);
assert.equal(curriculum.subjects.filter(s=>s.stage===1).length,7);
assert.equal(curriculum.subjects.filter(s=>s.stage===2).length,4);
assert.equal(new Set(topics.map(t=>t.id)).size,topics.length);
assert.equal(new Set(questions.map(q=>q.id)).size,questions.length);
for(const [id,l] of Object.entries(lessons)){assert(topics.some(t=>t.id===id));assert(Number.isInteger(l.revision)&&l.revision>0);assert(l.sections.length&&l.questions.length);for(const q of l.questions){assert(q.answer>=0&&q.answer<q.options.length&&Number.isInteger(q.answer));assert.equal(q.options.length,q.explanations.length)}}
for(const [id,l] of Object.entries(lessons)){
assert(l.goals.length>=2,id+' objectives');
assert(l.sections.length>=6,id+' chapter depth');
assert(l.questions.length>=4,id+' question depth');
assert(l.questions.some(q=>q.level==='基礎')&&l.questions.some(q=>q.level==='応用'),id+' question levels');
assert(l.table.headers.length>1&&l.table.rows.every(r=>r.length===l.table.headers.length),id+' table');
for(const p of l.prerequisites)assert(p!==id&&topics.some(t=>t.id===p),id+' prerequisite '+p);
assert(l.takeaway.length>0,id+' summary');
}
for(const [id,l] of Object.entries(lessons))for(const source of l.sources??[]){assert(source.url.startsWith('https://'));assert(/^\d{4}-\d{2}-\d{2}$/.test(source.checked));assert(source.name.length>0)}
const visit=(id,path=[])=>{assert(!path.includes(id),'cyclic prerequisite '+[...path,id].join(' -> '));for(const p of lessons[id]?.prerequisites??[])if(lessons[p])visit(p,[...path,id])};
for(const id of Object.keys(lessons))visit(id);
assert(cases.length>=12);
assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
assert.equal(new Set(cases.flatMap(c=>c.questions.map(q=>q.id))).size,cases.reduce((n,c)=>n+c.questions.length,0));
assert.equal(new Set(cases.map(c=>c.subject)).size,4);
for(const c of cases){assert(curriculum.subjects.some(s=>s.id===c.subject&&s.stage===2));assert.equal(c.questions.reduce((n,q)=>n+q.points,0),100);for(const q of c.questions){assert(Array.from(q.model).length<=q.limit);assert.equal(q.rubric.reduce((n,r)=>n+r[1],0),q.points);assert(q.topics.every(id=>topics.some(t=>t.id===id)))}}
const dom={innerHTML:'',textContent:''}, store=new Map(), events={};
const context=vm.createContext({document:{querySelector:()=>dom,querySelectorAll:()=>[],addEventListener:(n,fn)=>events[n]=fn},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},navigator:{},window:{scrollTo(){}},fetch:async p=>({ok:true,json:async()=>p.includes('curriculum')?curriculum:p.includes('cases')?cases:p.includes('lessons-sme')?smeLessons:p.includes('lessons-second')?secondLessons:p.includes('lesson-enhancements')?enhancements:baseLessons}),alert:()=>{},console});
await vm.runInContext(read('app.js').replace(/init\(\);\s*$/,'init();'),context);
const run=s=>vm.runInContext(s,context);
assert(dom.innerHTML.includes('学習ダッシュボード'));
assert.equal(run('metrics(subject("fin")).read'),0);
assert.equal(run('metrics(subject("fin")).available'),Object.keys(lessons).filter(id=>id.startsWith('fin-')).length);
assert.equal(run('metrics(subject("fin")).total'),curriculum.subjects.find(s=>s.id==='fin').topics.length);
run('state.read["fin-cvp"]={date:day(),revision:lessons["fin-cvp"].revision}');
assert.equal(run('metrics(subject("fin")).read'),1);
run('state.read["fin-cvp"].revision=lessons["fin-cvp"].revision-1');
assert.equal(run('metrics(subject("fin")).read'),0);
run('delete state.read["fin-cvp"]');
run('state.attempts.push({q:"fin-cvp-q1",correct:false,date:day()})');
assert.equal(run('dueQuestions().length'),1);
run('state.attempts.push({q:"fin-cvp-q1",correct:true,date:day()})');
assert.equal(run('dueQuestions().length'),0);
run('state.attempts.push({q:"fin-cvp-q1",correct:true,date:day()})');
assert.equal(run('reviewInfo(questions.find(q=>q.id==="fin-cvp-q1")).due'),run('plusDays(day(),1)'));
run('state.attempts.pop()');
assert.equal(run('metrics(subject("fin")).attempted'),1);
assert.equal(run('metrics(subject("fin")).accuracy'),50);
run('state.attempts=[{q:"fin-cvp-q1",correct:true,date:plusDays(day(),-4)},{q:"fin-cvp-q1",correct:true,date:day()}]');
assert.equal(run('metrics(subject("fin")).retained'),1);
assert.throws(()=>run('validate({...blank(),weekly:-1})'));
assert.throws(()=>run('validate({...blank(),scores:[{score:101}]})'));
run('save()');
assert.equal(JSON.parse(store.get('smec-study-v1')).attempts.length,2);
assert.equal(run('learningStatus(topic("fin-cvp"))'),'未読・要再読');
run('state.read["fin-cvp"]={date:day(),revision:lessons["fin-cvp"].revision}');
assert.equal(run('learningStatus(topic("fin-cvp"))'),'未挑戦問題あり');
run('state.passes.fin=2026');
assert.equal(run('Boolean(eligible(subject("fin"),2027))'),true);
assert.equal(run('Boolean(eligible(subject("fin"),2026))'),false);
assert.equal(run('Boolean(eligible(subject("fin"),2029))'),false);
run('state.stagePass.first=2026');
assert.equal(run('Boolean(eligible(subject("fin"),2027))'),false);
assert.equal(run('validDate("2027-02-30")'),false);
assert.equal(run('officialFinance.labels.length'),25);
assert.equal(run('officialFinance.answers.length'),25);
assert.equal(run('gradeOfficial({}).reduce((n,x)=>n+x.points,0)'),0);
assert.equal(run('gradeOfficial(Object.fromEntries(officialFinance.answers.map((v,i)=>["q"+i,v]))).reduce((n,x)=>n+x.points,0)'),100);
assert.equal(run('gradeOfficial({q0:"エ"}).reduce((n,x)=>n+x.points,0)'),4);
assert.equal(run('orderedTopics(subject("fin"))[0].id'),'fin-bookkeeping');
assert(run('orderedTopics(subject("fin")).findIndex(t=>t.id==="fin-cost")<orderedTopics(subject("fin")).findIndex(t=>t.id==="fin-cvp")'));
assert.equal(run('new Set(orderedTopics(subject("fin")).map(t=>t.id)).size'),curriculum.subjects.find(s=>s.id==='fin').topics.length);
run('selected="fin-cvp";page="study";render()');
assert(dom.innerHTML.includes('この単元の学習目標'));
assert(dom.innerHTML.includes('前提知識'));
assert(dom.innerHTML.includes('整理・計算表'));
assert(dom.innerHTML.includes('安全余裕率'));
assert(dom.innerHTML.includes('応用'));
assert.equal(run('cvpValues(40,60).be'),100);
assert.equal(run('cvpValues(40,60).profit'),40);
assert.equal(run('marketValues(15).q'),30);
assert.equal(run('marketValues(15).pc'),35);
assert.equal(run('marketValues(15).pp'),20);
assert.equal(run('marketValues(15).loss'),75);
assert.equal(run('marketValues(15).revenue'),450);
assert(Math.abs(run('npvValues(10).npv')-4.1322314)<0.0001);
assert(run('npvValues(25).npv')<0);
assert(dom.innerHTML.includes('数値を動かして理解する'));
assert(dom.innerHTML.includes('損益分岐点：100万円'));
run('selected="fin-standards";page="study";render()');
assert(dom.innerHTML.includes('参照資料・年度確認'));
assert(dom.innerHTML.includes('2027年4月1日'));
assert.equal(run('metrics(subject("fin")).available'),curriculum.subjects.find(s=>s.id==='fin').topics.length);
run('state=blank()');
assert.equal(run('metrics(subject("fin")).mastered'),0);
assert.equal(run('metrics(subject("fin")).latestCorrect'),0);
assert(run('recommended().every(t=>(lessons[t.id].prerequisites??[]).every(p=>!lessons[p]||state.read[p]?.revision===lessons[p].revision))'));
assert.equal(run('officialExams.filter(e=>e.id.startsWith("2026-")).length'),7);assert.equal(run('officialExams.length'),14);
assert.equal(run('officialExams.filter(e=>e.id.startsWith("2026-")).reduce((n,e)=>n+e.labels.length,0)'),227);assert.equal(run('officialExams.reduce((n,e)=>n+e.labels.length,0)'),454);
for(const subjectId of ['econ','fin','mgmt','ops','law','it','sme']){
 const prefix='officialExams.find(e=>e.subject==='+JSON.stringify(subjectId)+')';
 assert.equal(run(prefix+'.weights.reduce((n,w)=>n+w,0)'),100);
 assert(run(prefix+'.answers.every(a=>["ア","イ","ウ","エ","オ"].includes(a))'));
 assert.equal(run('gradeOfficial({},'+prefix+').reduce((n,x)=>n+x.points,0)'),0);
 assert.equal(run('gradeOfficial(Object.fromEntries('+prefix+'.answers.map((v,i)=>["q"+i,v])),'+prefix+').reduce((n,x)=>n+x.points,0)'),100);
}
assert.equal(run('gradeOfficial({q0:"ア"},officialExams.find(e=>e.subject==="mgmt"))[0].points'),3);
assert.equal(run('gradeOfficial({q1:"エ"},officialExams.find(e=>e.subject==="ops"))[1].points'),2);
assert.equal(run('officialExams.find(e=>e.subject==="sme").labels.filter(x=>x.startsWith("27-")).length'),3);
assert.equal(run('charCount("あ\\n𠮷")'),2);
assert.equal(run('selfGrade(cases[0],{},["0-0"])'),0);
assert.equal(run('selfGrade(cases[0],{[cases[0].questions[0].id]:"回答"},["0-0"])'),8);
assert.equal(run('selfGrade(cases[0],{[cases[0].questions[0].id]:"字".repeat(61)},["0-0"])'),0);
run('state=blank();page="cases";activeCase=cases[0].id;caseResult=null;render()');
assert(dom.innerHTML.includes('答案を書く'));
assert(!dom.innerHTML.includes(cases[0].questions[0].model));
run('state.caseHistory.push({caseId:cases[0].id,date:day(),answers:{[cases[0].questions[0].id]:"<script>bad</script>"},score:null,checked:[]});caseResult=0;render()');
assert(dom.innerHTML.includes('解答例・自己採点'));
assert(dom.innerHTML.includes('&lt;script&gt;bad&lt;/script&gt;'));
assert(!dom.innerHTML.includes('<script>bad</script>'));
assert.throws(()=>run('validate({...blank(),caseHistory:[{caseId:"x",score:101}]})'));
assert.throws(()=>run('validate({...blank(),examDrafts:{x:{q0:"bad"}}})'));
assert.equal(run('Object.keys(validate((()=>{const s=blank();delete s.examDrafts;delete s.caseDrafts;delete s.caseHistory;return s})()).caseDrafts).length'),0);
assert.equal(curriculum.subjects.find(s=>s.id==='econ').officialGroups.length,9);
assert.equal(curriculum.subjects.find(s=>s.id==='fin').officialGroups.length,12);
assert.equal(curriculum.subjects.find(s=>s.id==='mgmt').officialGroups.length,29);
const mgmtTopics=curriculum.subjects.find(s=>s.id==='mgmt').topics;
assert(mgmtTopics.every(t=>lessons[t.id]),'management topic missing lesson');
const mgmtQs=mgmtTopics.flatMap(t=>lessons[t.id].questions);
const positions=[0,1,2,3].map(i=>mgmtQs.filter(q=>q.answer===i).length);
assert(Math.max(...positions)-Math.min(...positions)<=1,'management answers biased');
for(const t of mgmtTopics){const l=lessons[t.id];assert(l.sections.reduce((n,[h,p])=>n+p.length,0)>=600,t.id+' explanation depth floor');for(const q of l.questions){assert.equal(new Set(q.options).size,q.options.length,t.id+' duplicate option');assert(q.explanations.every(x=>typeof x==='string'&&x.trim().length>0),q.id+' empty rationale')}}
for(const id of ['mgmt-08','mgmt-labor-employment','mgmt-labor-care','mgmt-labor-safety'])assert(lessons[id].sources.length>=3,id+' primary sources');
for(const id of ['mgmt-learning','mgmt-03','mgmt-international','mgmt-11']){
 run('page="study";selected='+JSON.stringify(id)+';render()');
 assert(dom.innerHTML.includes('data-concept="'+id+'"'),id+' concept diagram missing')
}
run('page="study";selected="mgmt-pricing";render()');
assert(dom.innerHTML.includes('1,334個'));
assert(dom.innerHTML.includes('100,000円'));
assert(run('diagramContent("mgmt-pricing",0,1000)').includes('1,000個'));
assert(run('diagramContent("mgmt-pricing",200,2000)').includes('2,000個'));

for(const sub of curriculum.subjects)for(const g of sub.officialGroups??[]){assert(g.topics.every(id=>sub.topics.some(t=>t.id===id)));assert(g.gaps.length>0);assert(g.sourcePage)}
run('state=blank();state.read["fin-cvp"]={date:day(),revision:lessons["fin-cvp"].revision};state.attempts=[{q:"fin-cvp-q1",correct:true,date:plusDays(day(),-5)},{q:"fin-cvp-q1",correct:false,date:day()}]');
assert.equal(run('learningStatus(topic("fin-cvp"))'),'理解不足');
run('state.attempts.push({q:"fin-cvp-q1",correct:true,date:day()})');
assert.equal(run('spacedRetention(questions.find(q=>q.id==="fin-cvp-q1"))'),false);
run('page="study";selected="fin";render()');
assert(dom.innerHTML.includes('公式出題項目との対応'));
assert(dom.innerHTML.includes('金融派生商品・リスク管理'));
assert(dom.innerHTML.includes('不足・要検証'));
run('state=blank();state.passes.fin=2026');
assert.equal(run('approvedExemption(subject("fin"))'),false);
run('state.exemptions["2027-fin"]="applied-prior"');
assert.equal(run('approvedExemption(subject("fin"))'),false);
run('state.exemptions["2027-fin"]="confirmed-prior"');
assert.equal(run('approvedExemption(subject("fin"))'),true);
assert.equal(run('approvedExemption(subject("fin"),2028)'),false);
run('state.stagePass.first=2026');
assert.equal(run('approvedExemption(subject("fin"))'),false);
run('state.exemptions["2027-it"]="confirmed-other"');
assert.equal(run('approvedExemption(subject("it"))'),true);
assert.throws(()=>run('validate({...blank(),exemptions:{"2027-fin":"bad"}})'));
assert.equal(run('Object.keys(validate((()=>{const s=blank();delete s.exemptions;return s})()).exemptions).length'),0);
const opsSubject=curriculum.subjects.find(s=>s.id==='ops');
assert.equal(opsSubject.officialGroups.length,11);
assert(opsSubject.topics.every(t=>lessons[t.id]),'missing operations lesson');
const opsQuestions=opsSubject.topics.flatMap(t=>lessons[t.id].questions);
const opsPositions=[0,1,2,3].map(i=>opsQuestions.filter(q=>q.answer===i).length);
assert(Math.max(...opsPositions)-Math.min(...opsPositions)<=1,'operations answer position bias');
for(const t of opsSubject.topics){const l=lessons[t.id];assert(l.sections.length>=8,t.id+' explanation depth');assert(l.questions.length>=6,t.id+' exercise depth');for(const q of l.questions){assert.equal(new Set(q.options).size,q.options.length,q.id+' duplicate options');assert(q.explanations.every(e=>e.trim()),q.id+' missing rationale')}}
for(const id of ['ops-retail-law','ops-logistics','ops-codes','ops-04'])assert(lessons[id].sources.length,id+' sources');
for(const [id,a,b,expected] of [['ops-04',1200,200,'経済的発注量（EOQ）：200個'],['ops-04',2400,400,'経済的発注量（EOQ）：400個'],['ops-forecast',0,0,'第6期の予測：100個'],['ops-forecast',100,0,'第6期の予測：130個'],['ops-pert',4,2,'最短工期：12日'],['ops-pert',4,4,'A–B–D と A–C–D'],['ops-pert',4,7,'最短工期：15日'],['ops-qc',54,2,'Cp：1.67｜Cpk：1'],['ops-qc',50,2,'Cp：1.67｜Cpk：1.67']]){
 assert(run('diagramContent('+JSON.stringify(id)+','+a+','+b+')').includes(expected),id+' '+expected);
}
run('state=blank();page="study";selected="ops";render()');
assert(dom.innerHTML.includes('公式出題項目との対応'));
assert(dom.innerHTML.includes('商品補充・物流'));
for(const id of ['ops-04','ops-forecast','ops-pert','ops-qc']){run('selected='+JSON.stringify(id)+';render()');assert(dom.innerHTML.includes('data-diagram="'+id+'"'))}
const lawSubject=curriculum.subjects.find(s=>s.id==='law');
assert.equal(lawSubject.officialGroups.length,6);
assert.equal(lawSubject.topics.length,18);
assert(lawSubject.topics.every(t=>lessons[t.id]),'missing law lesson');
const lawQuestions=lawSubject.topics.flatMap(t=>lessons[t.id].questions);
const lawPositions=[0,1,2,3].map(i=>lawQuestions.filter(q=>q.answer===i).length);
assert(Math.max(...lawPositions)-Math.min(...lawPositions)<=1,'law answer position bias');
for(const t of lawSubject.topics){const l=lessons[t.id];assert(l.sections.length>=8,t.id+' explanation depth');assert(l.questions.length>=6,t.id+' exercise depth');assert(l.sources.length>0,t.id+' reference missing');for(const q of l.questions){assert.equal(new Set(q.options).size,q.options.length,q.id+' duplicate options');assert(q.explanations.every(e=>e.trim()),q.id+' missing rationale')}}
for(const [id,a,b,expected] of [['law-03',60,67,'出席定足数：充足'],['law-03',50,100,'出席定足数：不足'],['law-03',60,67,'特別決議 40個'],['law-03',60,50,'普通決議の必要賛成数 31個'],['law-04',60,50,'増資後の創業者比率：40%'],['law-04',100,0,'増資後の創業者比率：100%'],['law-04',60,100,'増資後の創業者比率：30%']]){
 assert(run('diagramContent('+JSON.stringify(id)+','+a+','+b+')').includes(expected),id+' '+expected)
}
run('state=blank();page="study";selected="law";render()');
assert(dom.innerHTML.includes('資本市場へのアクセスと手続'));
for(const id of ['law-03','law-04']){run('selected='+JSON.stringify(id)+';render()');assert(dom.innerHTML.includes('data-diagram="'+id+'"'));assert(dom.innerHTML.includes('参照資料・年度確認'))}
const itSubject=curriculum.subjects.find(s=>s.id==='it');
assert.equal(itSubject.officialGroups.length,12);
assert.equal(itSubject.topics.length,16);
assert(itSubject.topics.every(t=>lessons[t.id]),'missing IT lesson');
const itQs=itSubject.topics.flatMap(t=>lessons[t.id].questions);
assert(itQs.length>=133);
const itPositions=[0,1,2,3].map(i=>itQs.filter(q=>q.answer===i).length);
assert(Math.max(...itPositions)-Math.min(...itPositions)<=1,'IT answer position bias');
for(const t of itSubject.topics){const l=lessons[t.id];assert(l.sections.length>=8,t.id+' depth');assert(l.questions.length>=6,t.id+' exercises');for(const q of l.questions){assert.equal(new Set(q.options).size,q.options.length,q.id+' duplicate options');assert(q.explanations.every(e=>e.trim()),q.id+' missing rationale')}}
for(const id of ['it-07','it-08'])assert(lessons[id].sources.length>0,id+' sources');
for(const [id,a,b,expected] of [['it-performance',90,90,'81%'],['it-performance',90,90,'99%'],['it-performance',0,100,'0%'],['it-performance',0,100,'100%'],['it-project',50,65,'-10万円'],['it-project',50,65,'-15万円'],['it-project',60,60,'0万円'],['it-07',30,10,'75%'],['it-07',30,10,'60%'],['it-07',0,0,'未定義'],['it-07',50,0,'100%']]){
 assert(run('diagramContent('+JSON.stringify(id)+','+a+','+b+')').includes(expected),id+' '+expected);
}
run('state=blank();page="study";selected="it";render()');
assert(dom.innerHTML.includes('意思決定支援'));
for(const id of ['it-performance','it-project','it-07']){run('selected='+JSON.stringify(id)+';render()');assert(dom.innerHTML.includes('data-diagram="'+id+'"'))}
console.log('PASS: curriculum, lesson links, question integrity, read revisions, review, unique attempts, retention, backup validation and persistence.');

const sme=curriculum.subjects.find(s=>s.id==='sme');
assert.equal(sme.officialGroups.length,5);
assert(sme.topics.every(t=>lessons[t.id]));
assert(curriculum.subjects.filter(s=>s.stage===1).every(s=>s.topics.every(t=>lessons[t.id])));
const smeQs=sme.topics.flatMap(t=>lessons[t.id].questions);
assert(smeQs.length>=97);
const smePositions=[0,1,2,3].map(i=>smeQs.filter(q=>q.answer===i).length);assert(Math.max(...smePositions)-Math.min(...smePositions)<=1,'SME answer position bias');
assert(new Set(sme.topics.map(t=>lessons[t.id].questions.slice(0,4).map(q=>q.answer).join(','))).size>=8,'predictable correct positions');
for(const t of sme.topics){const l=lessons[t.id];assert(l.sections.length>=8);assert(l.sources.length>=1);assert(l.questions.length>=4);for(const q of l.questions){assert.equal(new Set(q.options).size,4);assert(q.explanations.every(e=>e.trim()))}}
run('state=blank();page="study";selected="sme";render()');
assert(dom.innerHTML.includes('公式出題項目との対応'));
assert.equal(run('metrics(subject("sme")).available'),17);
run('selected="sme-01";render()');
assert(dom.innerHTML.includes('参照資料・年度確認'));
console.log('PASS: all primary subject draft topics, SME sources, scope and split data integration');

assert(!Object.keys(secondLessons).some(id=>Object.hasOwn(baseLessons,id)||Object.hasOwn(smeLessons,id)));
for(const sub of curriculum.subjects.filter(s=>s.stage===2)){assert(sub.topics.every(t=>lessons[t.id]));const qs=sub.topics.flatMap(t=>lessons[t.id].questions);const distribution=[0,1,2,3].map(i=>qs.filter(q=>q.answer===i).length);assert(Math.max(...distribution)-Math.min(...distribution)<=1,sub.id+' answer position bias');for(const t of sub.topics){const l=lessons[t.id];assert(l.writtenDrill.prompt&&l.writtenDrill.model&&l.writtenDrill.review);assert(l.sources.length>=3);for(const q of l.questions)assert.equal(new Set(q.options).size,4);run('state=blank();page="study";selected='+JSON.stringify(t.id)+';render()');assert(dom.innerHTML.includes('記述ミニ演習'));assert(dom.innerHTML.includes('解答例と見直し観点'))}}
assert.equal(Object.keys(secondLessons).length,28);
assert(topics.every(t=>lessons[t.id]));
assert(questions.length>=1072);
assert(Object.values(lessons).reduce((n,l)=>n+l.sections.length,0)>=1453);
assert(Math.abs(-200+[1,2,3].reduce((s,t)=>s+80/1.05**t,0)-17.86)<0.01);
assert(Math.abs(-200+[1,2,3].reduce((s,t)=>s+65/1.05**t,0)+22.99)<0.01);
console.log('PASS: case I–IV curriculum and writing drills');

for(const c of cases.filter(c=>c.kind==='integrated')){assert.equal(c.minutes,80);assert.equal(c.questions.length,5);assert(c.passage.length>=800);for(const q of c.questions){assert(q.rationale);assert(q.alternatives.length>=1);assert(q.alternatives.every(m=>Array.from(m).length<=q.limit));assert(q.rubric.every(r=>r[1]>0));assert(q.topics.every(id=>lessons[id]));}run('state=blank();page="cases";activeCase='+JSON.stringify(c.id)+';caseResult=null;render()');assert(!dom.innerHTML.includes(c.questions[0].model));assert(!dom.innerHTML.includes(c.questions[0].alternatives[0]));const answers=Object.fromEntries(c.questions.map(q=>[q.id,q.model]));const checked=c.questions.flatMap((q,i)=>q.rubric.map((_,j)=>i+'-'+j));assert.equal(run('selfGrade(cases.find(c=>c.id==='+JSON.stringify(c.id)+'),'+JSON.stringify(answers)+','+JSON.stringify(checked)+')'),100);run('state.caseHistory.push({caseId:'+JSON.stringify(c.id)+',date:day(),answers:'+JSON.stringify(answers)+',score:null,checked:[]});caseResult=0;render()');assert(dom.innerHTML.includes('別解例 1'));assert(dom.innerHTML.includes('解答の考え方・注意点'));}
assert(cases.filter(c=>c.kind==='integrated').length>=8);
assert.equal((-850+270*(.952381+.907029+.863838)+320*.822702).toFixed(2),'148.54');
assert.equal(500+420-570-80-100-800-50,-680);
console.log('PASS: integrated cases, model limits, hidden alternatives, grading and finance checks');

assert.equal(curriculum.subjects.filter(s=>s.stage===1).reduce((n,s)=>n+s.officialGroups.length,0),84);
for(const [id,l] of Object.entries(enhancements)){assert(originalLessons[id]);assert(l.revision>originalLessons[id].revision);assert.deepEqual(l.questions.slice(0,originalLessons[id].questions.length),originalLessons[id].questions);const originalSections=originalLessons[id].sections;assert.deepEqual(l.sections.slice(0,originalSections.length).map(s=>s[0]),originalSections.map(s=>s[0]));if(l.textRevision){assert(l.textRevision.reason);for(const [i,[h,p]] of originalSections.entries())if(!l.textRevision.sections.includes(h))assert.equal(l.sections[i][1],p);}else assert.deepEqual(l.sections.slice(0,originalSections.length),originalSections);assert.equal(run('lessons['+JSON.stringify(id)+'].revision'),l.revision);}
for(const sub of curriculum.subjects.filter(s=>s.stage===1))for(const g of sub.officialGroups)for(const x of g.detailChecks??[]){assert(g.topics.includes(x.topic));assert(x.sections.every(h=>lessons[x.topic].sections.some(s=>s[0]===h)));assert(x.status.includes('独立監査待ち'));}
run('state=blank();page="study";selected="econ";render()');assert(dom.innerHTML.includes('今回の細目増補・対応根拠'));assert(dom.innerHTML.includes('判定対象外'));
run('selected="econ-02";render()');assert(dom.innerHTML.includes('価格変化を三つの消費点で理解する'));
assert.equal((2/98*365/20*100).toFixed(2),'37.24');assert.equal((0.04*0.2**2+0.01*0.8**2).toFixed(3),'0.008');assert.equal(0.5*10*10*2,100);
console.log('PASS: detail scope links, explicit open scope, revision overlay, prior IDs and calculations');

const scopeGroups=curriculum.subjects.filter(s=>s.stage===1).flatMap(s=>s.officialGroups);
assert.equal(scopeGroups.filter(g=>g.openScope).length,11);
const audit=scopeGroups.flatMap(g=>g.auditItems);
assert.equal(audit.length,296);assert.equal(audit.filter(x=>!x.topics.length).length,0);assert.equal(new Set(audit.map(x=>x.id)).size,audit.length);
for(const s of curriculum.subjects.filter(s=>s.stage===1))for(const g of s.officialGroups){assert(g.openScope||g.auditItems.length);for(const x of g.auditItems)assert(x.topics.every(id=>s.topics.some(t=>t.id===id)&&lessons[id]));}
run('state=blank();page="study";selected="econ";render()');assert(dom.innerHTML.includes('細目別チェックリスト'));assert(dom.innerHTML.includes('対応節を特定・本文の一次照合済み'));assert(dom.innerHTML.includes('開放範囲：'));
console.log('PASS: granular audit inventory and open-scope labels');

for(const [id,v,expected] of [['econ-trade',10,'関税収入 400、死荷重 100'],['econ-trade',0,'関税収入 0、死荷重 0'],['econ-trade',30,'関税収入 0、死荷重 900'],['econ-02',5,'代替効果（X）：2.49'],['econ-02',10,'代替効果（X）：0']])assert(run('diagramContent('+JSON.stringify(id)+','+v+')').includes(expected),id+' '+expected);
assert.equal(800*.15+200*.232,166.4);assert.equal((600-500)*.04,4);
console.log('PASS: previously unmapped candidate links and economic diagrams');

const partialAudit=audit.filter(x=>x.evidence?.length);assert(partialAudit.length>0);for(const x of partialAudit)for(const ev of x.evidence){assert(x.topics.includes(ev.topic));assert(ev.revision<=lessons[ev.topic].revision);assert(ev.sections.every(h=>lessons[ev.topic].sections.some(s=>s[0]===h)));assert(x.status.includes('独立監査待ち'));}
assert.equal(1000+130-50,1080);assert.equal(120-1080*.1,12);assert.equal((100*(1-1.05**-4)/.05-300).toFixed(2),'54.60');assert(Math.abs((1+.2)/(.2+.1)-4)<1e-9);assert.equal(1800+1800-1200,2400);assert.equal(100+100+80-120-60-20,80);assert.equal(80+120+100-130-60-70,40);
run('state=blank();page="study";selected="econ";render()');assert(dom.innerHTML.includes('点検・増補した節'));console.log('PASS: partial depth evidence and calculation checks');

assert.equal(4*25/25,4);assert.equal((.9**20*100).toFixed(1),'12.2');assert.equal(30*5+10*25,400);assert.equal((1200000-600000)/(3500-2000),400);assert.equal(21/(3*8),.875);console.log('PASS: management and operations examples');

assert.equal(partialAudit.length,296);assert.equal(8000*.5*.25,1000);assert.equal(35/(80-10),.5);assert(Math.abs(1/(1-.8)-1-4)<1e-9);assert.equal(1/(.2+.8/4),2.5);assert.equal(100+200-80,220);assert.equal(1000*.8,800);assert.equal(Math.min(300*10,2000),2000);assert.equal((162-150)/(120-100),.6);assert(Math.abs(120/(1-1/3)-180)<1e-9);console.log('PASS: legal boundaries, IT worked examples, SME policy examples');

const worked=Object.entries(lessons).flatMap(([id,l])=>(l.workedExamples??[]).map(ex=>({id,l,ex})));assert(worked.length>=222);assert.equal(new Set(worked.map(x=>x.ex.id)).size,worked.length);for(const {id,l,ex} of worked){assert(l.sections.some(s=>s[0]===ex.section));assert(ex.prompt&&ex.answer&&ex.check&&ex.mistake);assert(ex.steps.length>=4&&ex.steps.every(s=>s.length===2&&s.every(Boolean)));run('state=blank();page="study";selected='+JSON.stringify(id)+';render()');assert(dom.innerHTML.includes('data-example="'+ex.id+'"'));assert(dom.innerHTML.includes('途中式・考え方を確認する'));}assert.equal(Math.ceil(400000/300),1334);assert.equal(40-8,32);console.log('PASS: anchored worked examples and stepwise solution');

const rewritten=Object.entries(lessons).filter(([,l])=>l.readingPath);assert.equal(rewritten.length,173);for(const [id,l] of rewritten){const path=l.readingPath,heads=l.sections.map(s=>s[0]),ordered=path.phases.flatMap(g=>g.sections);assert.deepEqual([...ordered].sort(),[...heads].sort());assert.equal(new Set(ordered).size,heads.length);assert(l.textRevision.sections.every(h=>heads.includes(h)));assert(l.sections.every(s=>s[1].split('\n').length>=2));run('state=blank();page="study";selected='+JSON.stringify(id)+';render()');assert(dom.innerHTML.includes('この章の学び方'));for(let i=0;i<heads.length;i++)assert(dom.innerHTML.includes('id="section-'+i+'"'));}console.log('PASS: reading paths, explicit body revisions, stable headings and anchors');

assert.equal(100-30-5,65);assert.equal(65+18+20,100+(20-12-5));assert.equal(20-12-5-20-18,-35);assert.equal(100+(-35),65);assert.equal(100+20-(30+10-5)-20,65);assert.equal(80+20-40-10,50);console.log('PASS: bookkeeping to financial statements and cash flow reconciliation');

assert.equal(800*900-400000,320000);assert.equal(1000*1200-600000,600000);assert.equal((600000-400000)/(1000-800),1000);assert.equal((-1100+450/1.1+450/1.1**2+620/1.1**3).toFixed(2),'146.81');assert.equal(1250*2-(800*2+800),100);assert.equal(2*40/20,4);console.log('PASS: CVP, investment timing and market surplus examples');

// 第5回本文改稿の独自計算例を検算。
assert.equal(80/400,0.2);assert.equal(96/600,0.16);assert.equal((80/1000)*(1000/400),0.2);assert.equal(90/100,0.9);assert.equal(900/(600+400),0.9);
assert.equal(15*6+30*3,180);assert.equal(3/6,15/30);assert(Math.abs((Math.sqrt(72)-6)+(12-Math.sqrt(72))-6)<1e-9);
assert.equal((24-8)/2,8);assert.equal(24*8-(144+8*8+8**2),-80);assert.equal(-80-(-144),64);assert.equal(Math.sqrt(24*6),12);assert.equal(2*24+8*6,96);
console.log('PASS: financial ratios, consumer optimum, short-run production and cost minimization examples');

// 第6回本文再構成の数値例：独占、寡占、財政乗数、製品原価。
assert.equal((80-20)/2,30);assert.equal((60-30)*(50-20)/2,450);assert.equal(1800-(450+900),450);assert(Math.abs((100-2*(80/3)-20)-(80/3))<1e-9);assert.equal((50-20)*30,900);
for(const q of [(90+Math.sqrt(6500))/2,(90-Math.sqrt(6500))/2])assert(Math.abs((100-q)-(400/q+10))<1e-8);
assert(Math.abs(1-.75*(1-.2)+.1-.5)<1e-9);assert(Math.abs(20/(1-.75*(1-.2)+.1)-40)<1e-9);assert(Math.abs(.75*20/(1-.75*(1-.2)+.1)-30)<1e-9);
assert.equal(100*1+100*.5,150);assert.equal(40*1+20*.5,50);assert.equal(150+50,140+60);assert.equal(160000-80*1500,40000);assert.equal(160000-80*1000-50000,30000);assert.equal(40000-30000,20*500);
console.log('PASS: monopoly welfare, Cournot equilibrium, fiscal multipliers, equivalent units and absorption costing');

// 第7回本文再構成：資本コスト、分散投資、企業価値。
const near7=(a,b)=>assert(Math.abs(a-b)<1e-8);
near7(.3*.06*(1-.25)+.7*.1,.0835);near7(110/1.0835-100,1.522842639593918);near7(5/(.1-.02),62.5);
near7(.25*.2**2+.25*.1**2,.0125);near7(Math.sqrt(.0125+.5*.2*.1),.15);near7(.04*.2**2+.01*.8**2,.008);
near7(.8*.3*.2/.2**2,1.2);near7(.02+1.2*(.07-.02),.08);
near7(100*(1-.3)+20-30-10,50);near7(60/(.08-.02),1000);near7(50/1.08+1055/1.08**2,950.7887517146776);near7(50/1.08+1055/1.08**2-200+30,780.7887517146776);
console.log('PASS: capital costs, portfolio variance, beta, discounted cash flows and equity bridge');

// 第8回本文改稿の計算例を検査。
const near8=(a,b)=>assert(Math.abs(a-b)<1e-8);
assert.equal(600+50-20-40-5,585);near8((1+.25)/(.25+.15),3.125);assert.equal(80/(.25+.15),200);
assert.equal((300+20*5)/2,200);assert.equal((300+20*7)/2,220);near8(.05*220-7,4);assert.equal(3-.5*(6-4)+1,3);
assert.equal(190*430-200*400,1700);assert.equal((430-400)*190+(190-200)*400,1700);
assert.equal((850-600)*100-(1000-600)*50,5000);let max8=0;for(let a=0;a<=33;a++)for(let b=0;b<=60;b++)if(3*a+b<=100)max8=Math.max(max8,900*a+600*b);assert.equal(max8,47700);
assert.equal(50*.8+250+100*.3,320);assert.equal(18000+60*200+700*300,240000);assert.equal(240000+40000,18000+90000+172000);
assert.equal(60+70+90-150,70);assert.equal(80+90+110-200,80);assert.equal(60+10+360-350,80);
console.log('PASS: national income, monetary multiplier, IS-LM, inflation, cost variance, constraints, equivalent units, cash budgets');

// 第9回：経済学全単元の学習順序と新規計算例。
assert(curriculum.subjects.find(s=>s.id==='econ').topics.every(t=>lessons[t.id].readingPath));
const near9=(a,b)=>assert(Math.abs(a-b)<1e-8);
assert.equal((80-10)/2,35);assert.equal((40-35)*10/2,25);
const payoff9=[[[4,3],[0,0]],[[0,0],[2,5]]];assert.deepEqual([0,1].flatMap(a=>[0,1].filter(b=>payoff9[a][b][0]>=payoff9[1-a][b][0]&&payoff9[a][b][1]>=payoff9[a][1-b][1]).map(b=>[a,b])),[[0,0],[1,1]]);
assert.equal(900-(312.5+312.5+250),25);assert.equal(337.5-62.5-250,25);assert.equal(15-2-14+1,0);near9((.2/.1)**2,4);near9(.2*Math.sqrt(4),.1*4);near9(1-2*.25,.5);near9(1-2*.375,.25);
near9((120*2+220*3)/(100*2+200*3)*100,112.5);near9((120*3+220*2)/(100*3+200*2)*100,114.28571428571429);
console.log('PASS: economics reading paths and worked example calculations');

// 第10回：決算・資産評価・投資評価・資本構成・リスク・企業評価・生産性・調達。
const near10=(a,b)=>assert(Math.abs(a-b)<1e-8);
assert.equal(90+12-7-15+4,84);assert.equal(20*80+15*120,3400);assert.equal(5200/50*35,3640);assert.equal(3640+1560,5200);
near10(-100+230/1.1-132/1.1**2,0);near10(-100+230/1.2-132/1.2**2,0);near10(6+4*12/16,9);
near10((20-4)/120,2/15);near10((6-4)/120,1/60);near10(10/200,(10-4)/120);
near10(.2*90+.5*20-.3*40,16);near10(500+20/1.1+11/1.1**2,527.2727272727273);
near10(360/20,18);near10(216/360,.6);near10(3/97*365/30,0.37628865979381443);
console.log('PASS: closing, inventory, IRR, leverage, scenario risk, residual income, productivity and credit terms');

// 第11回：財務・会計全単元の再構成と計算例。
assert(curriculum.subjects.find(s=>s.id==='fin').topics.every(t=>lessons[t.id].readingPath));
const near11=(a,b)=>assert(Math.abs(a-b)<1e-8);
near11(120*100/150+3*(120*50/150)/12,90);const lease11=105/1.05+105/1.05**2;near11(lease11*1.05-105,100);
assert.equal((200+10+30)*.3,72);assert.equal(72-30*.3,63);near11(800*.15+200*.232,166.4);assert.equal((600-500)*.04,4);
assert.equal(180-200*.75,30);assert.equal(200*.25+40*.25,60);
assert.equal((Math.min(160,145)+3)*10,1480);assert.equal((Math.min(130,145)+3)*10,1330);assert.equal(5*145+5*160,1525);
near11(80/1000,.08);near11(80/800,.1);assert.equal(150-Math.max(105,110),40);
console.log('PASS: all finance chapters rewritten; leases, tax effects, consolidation, derivatives, disclosure and impairment');

// 第12回：経営戦略・組織理論の事例教材と数値例。
const near12=(a,b)=>assert(Math.abs(a-b)<1e-8);
near12(20/30,2/3);near12(100*.8**2,64);near12(200*.75**2,112.5);
for(const id of ["mgmt-03","mgmt-international","mgmt-csr","mgmt-family","mgmt-network","mgmt-06","mgmt-leadership","mgmt-learning"]){const l=lessons[id];assert(l.readingPath&&l.workedExamples.some(x=>x.id===id+'-ex1'));assert(l.sections.every(([h,b])=>b.split('\n').length>=2));}
console.log('PASS: eight management theory chapters and their guided case examples');

// 第13回：マーケティング論の学習順序、例題、数値検算。
const near13=(a,b)=>assert(Math.abs(a-b)<1e-8);
assert.equal(1000*.2*2000,400000);near13(4400/1.1+2200/1.1**2-1000,4818.181818181818);
near13(4*(36-30)**2/30,4.8);assert.equal(1000*.3-400*.4-100,40);
assert.equal((1500-900)*500-100000,200000);assert.equal((1200-900)*800-100000,140000);
near13(40*5000/60000,10/3);assert.equal((40-10)*1500-60000,-15000);assert.equal(250*900-20000-(400*500-60000),65000);
for(const id of ["mgmt-09","mgmt-10","mgmt-11","mgmt-research","mgmt-brand","mgmt-pricing","mgmt-communication","mgmt-channel"]){const l=lessons[id];assert(l.readingPath&&l.workedExamples.some(x=>x.id===id+ (id==='mgmt-pricing'?'-ex2':'-ex1')));assert(l.sections.every(([h,b])=>b.split('\n').length>=2));}
console.log('PASS: eight marketing chapters, case examples, LTV, chi-square, pricing, advertising and channel economics');

// 第14回：企業経営理論の全面再構成と労働法規の例題。
assert(curriculum.subjects.find(s=>s.id==='mgmt').topics.every(t=>lessons[t.id].readingPath));
assert.equal(2000*1.25+2*2000*1.5,8500);
assert(lessons['mgmt-labor-safety'].sections.some(([h,b])=>b.includes('2028年4月1日施行')));
console.log('PASS: all management theory chapters rewritten; labor law examples and dated rules');

// 第15回：生産管理基礎の計算例。
const near15=(a,b)=>assert(Math.abs(a-b)<1e-8);
near15(152/32,4.75);near15(144/32,4.5);assert.equal(Math.min(100,90,80),80);
near15((2+5+10)/3,17/3);assert.equal(Math.max(3-4,8-6,10-7),3);
near15(Math.sqrt(2*1800*100/20),Math.sqrt(18000));assert.equal(6*(6+4)+12-(30+10-5),37);
near15((900-700)/900,2/9);assert.equal(8+2-15-12,-17);
for(const id of ["ops-01","ops-02","ops-03","ops-04","ops-05","ops-06"])assert(lessons[id].readingPath&&lessons[id].workedExamples.some(x=>x.id===id+'-ex1'));
console.log('PASS: six production management chapters and calculations');

// 第16回：生産技術・計画・保全の例題検算。
const near16=(a,b)=>assert(Math.abs(a-b)<1e-8);
near16(95/100,.95);assert.equal(Math.ceil(120*1.25/20),8);assert.equal(Math.ceil(120*.5*1.25/20),4);
assert.equal((80+100+120)/3,100);assert.equal(.5*120+.5*90,105);assert.equal((10+0+20)/3,10);
assert.equal(2+Math.max(6,4)+3,11);assert.equal(2+Math.max(3,4)+3,9);
near16(45*1.2*1.1,59.4);near16(45*1.2/(1-.1),60);near16(.8*.9*.9,.648);
for(const id of ["ops-design","ops-jit","ops-forecast","ops-pert","ops-ie","ops-maintenance"])assert(lessons[id].readingPath&&lessons[id].workedExamples.some(x=>x.id===id+'-ex1'));
console.log('PASS: six advanced production chapters and calculations');

// 第17回：運営管理全単元と店舗・物流の計算。
assert(curriculum.subjects.find(s=>s.id==='ops').topics.every(t=>lessons[t.id].readingPath));
const near17=(a,b)=>assert(Math.abs(a-b)<1e-8);
near17((1200/2**2)/(1200/2**2+600),1/3);near17((240-168)/60,1.2);near17((240-168)/42,12/7);
near17(2*Math.sqrt(400+400+2*.5*20*20),2*Math.sqrt(1200));near17((36/60)/(80/200),1.5);
near17(1100/2000,.55);near17(2500/2000,1.25);near17((600-450)/600,.25);assert.equal((750-450)*100/(600-450),200);
near17((3*150+2*150)/(4*300),.625);assert.equal((10-[...'490000000001'].reduce((a,v,i)=>a+Number(v)*(i%2?3:1),0)%10)%10,6);
console.log('PASS: all operations chapters rewritten; retail and logistics calculations');

// 第18回：情報システム基礎8単元と計算例。
const near18=(a,b)=>assert(Math.abs(a-b)<1e-8);
near18(6e8*3/3e9,.6);assert.equal(800*600*24/8,1440000);assert.equal(2**(32-27)-2,30);assert.equal(25*8/20,10);
near18((1-.05**2)*.98,.97755);near18(1/(.4+.6/3),5/3);near18(.009/(.009+.0297),10/43);assert.equal(12/Math.sqrt(36),2);assert.equal(500*.08-(500*.03+12),13);
for(const id of ["it-01","it-02","it-03","it-architecture","it-performance","it-algorithm","it-statistics","it-04"]){assert(lessons[id].readingPath);assert(lessons[id].workedExamples.some(x=>x.id===id+(id==='it-performance'?'-ex2':'-ex1')));}
console.log('PASS: information technology fundamentals, examples and computations');

// 第19回：経営情報システム全単元の補強と数値検証。
assert(curriculum.subjects.find(s=>s.id==='it').topics.every(t=>lessons[t.id].readingPath));
const near19=(a,b)=>assert(Math.abs(a-b)<1e-8);
assert.equal(100*.5*.3-8,7);near19(40/70,4/7);near19(40/50,.8);near19(80/120,2/3);near19(960/1000,.96);
assert.equal(150-180,-30);assert.equal(150-200,-50);assert.equal(300/(150/200),400);assert.equal(200+300-150,350);
near19(35/1.1+35/1.1**2+35/1.1**3-90,-2.960180315552222);
for(const id of ["it-05","it-06","it-07","it-08","it-governance","it-project","it-business-systems","it-procurement"])assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex1'));
console.log('PASS: all information systems chapters with structured lessons and examples');
// 第20回：経営法務全単元の再構成と計算例。
assert(curriculum.subjects.find(s=>s.id==='law').topics.every(t=>lessons[t.id].readingPath));
for(const id of ["law-01","law-02","law-03","law-04","law-06","law-07","law-license","law-05","law-international-ip","law-08","law-startup","law-consumer","law-09","law-insolvency","law-succession","law-securities","law-property","law-international-contract"])assert(lessons[id].workedExamples.length>=1);
assert(90>120/2);assert(59>90/2);assert(59<90*2/3);assert.equal(80/160,.5);assert.equal(Math.max(300*.05,20),20);assert.equal(100+220-400,-80);assert.equal(9000*.5*.5,2250);assert.equal(9000/6*.5,750);assert.equal(700-500,200);assert.equal(500+200,700);
console.log('PASS: all law chapters restructured; voting, dilution, royalties, liquidity, inheritance and collateral calculations');

// 第21回：一次全科目の学習順序と中小企業経営・政策の計算例。
assert(curriculum.subjects.filter(s=>s.stage===1).every(s=>s.topics.every(t=>lessons[t.id].readingPath)));
assert.equal(curriculum.subjects.filter(s=>s.stage===1).flatMap(s=>s.topics).length,145);
assert.equal(360/400,.9);assert.equal(285/300,.95);assert.equal((250-200)/200,.25);assert(Math.abs(200*2.2*1500-200*2*1500-60000)<1e-8);assert.equal(500*.8,400);assert.equal(500-300-120,80);assert.equal(120/30,4);assert.equal(Math.min(300*2/3,150),150);assert.equal((1000-750)/1000,.25);assert.equal(12/20,.6);assert.equal(100*150-100*140,1000);assert.equal((130-120)/(100-80),.5);assert.equal(45-30,15);
console.log('PASS: all primary chapters with reading paths; SME worked examples');

// 第22回：二次全事例の学習順序と既存記述演習の保存。
assert(curriculum.subjects.every(s=>s.topics.every(t=>lessons[t.id].readingPath)));
for(const [id,l] of Object.entries(secondLessons)){assert.deepEqual(lessons[id].writtenDrill,l.writtenDrill);assert(lessons[id].workedExamples.length>=1);}
assert.equal(100*(800-500)-20000,10000);assert(Math.abs(50*(.8-.6)*4000-20000-20000)<1e-8);assert.equal(Math.min(80,85,90),80);assert.equal((30-20)*6,60);assert.equal((100*3+50*6)/480,1.25);assert.equal(25/500,.05);assert.equal(12/400,.03);assert.equal(50*3+10-40-20,100);assert.equal(300/5000,.06);assert.equal(3000000/1000,3000);assert.equal(4000*1000-3000000,1000000);assert.equal((-100+60/1.1+60/1.1**2).toFixed(2),'4.13');assert.equal(50+120-100-30-20,20);assert.equal(300*.4-100*.6,60);assert.equal(Math.ceil(1000000/300),3334);assert.equal(3333*300-1000000,-100);assert.equal(3334*300-1000000,200);
console.log('PASS: all primary and secondary reading paths, preserved writing drills and second-stage example calculations');

// 第23回：経済・財務の対応節と発展例題。
const audited23=curriculum.subjects.filter(s=>['econ','fin'].includes(s.id)).flatMap(s=>s.officialGroups).flatMap(g=>g.auditItems);assert.equal(audited23.length,82);assert(audited23.every(x=>x.evidence?.length&&x.auditNote&&x.status.includes('独立監査待ち')));
const near23=(a,b)=>assert(Math.abs(a-b)<1e-8);near23((155+5)/.5,320);near23((.4*320-110)/20,.9);near23((60+50+20*1.4)/.4,345);near23(.5*345-5,167.5);assert.equal((100-30)/2,35);near23(2*.7-1,.4);assert.equal(120000-(60000+200*280),4000);assert.equal(200*(280-260),4000);assert.equal(200*(300-260),8000);assert.equal(120000-400*260,16000);assert.equal(800*200+100*200,180000);assert.equal(100*100+50*100,15000);assert.equal(180000+15000,195000);assert.equal(-30+30*.3,-21);assert.equal(100+50+25+75+35+60+10,355);assert.equal(40+100+200+10+5,355);assert.equal(200-75-35-10,80);near23((.11-.02)/(.08-.02),1.5);near23(.12*1.5,.18);
run('state=blank();page="study";selected="fin";render()');assert(dom.innerHTML.includes('対応節を特定'));assert(dom.innerHTML.includes('精算表全体を数値で補強'));
console.log('PASS: economics and finance scope evidence and advanced calculations');

// 新規発展問題は単独出題でも解答条件を含む。
for(const q of questions.filter(q=>q.id.includes('-audit-20261203-q1'))){assert(q.stem.length>=50,q.id+' standalone question is unexpectedly short');assert(!/^(上記|このゲーム|上の例)/.test(q.stem));}

// 第24回：運営管理の対応節と発展計算。
const audited24=curriculum.subjects.find(s=>s.id==='ops').officialGroups.flatMap(g=>g.auditItems);assert.equal(audited24.length,47);assert(audited24.every(x=>x.evidence?.length&&x.auditNote&&x.status.includes('独立監査待ち')));
assert.equal(10*2+8*3,44);assert.equal(Math.ceil((44+2-10-4)/10)*10,40);assert.equal(10+4+40-44,10);assert(Math.abs(50+.577*4-52.308)<1e-8);assert(Math.abs(2.114*4-8.456)<1e-8);assert.equal((450-360)*300/450,60);assert.equal(300-60,240);assert.equal(360-240,120);assert.equal(2*(2000+80*100)-(2000+100*100+1000),7000);
run('state=blank();page="study";selected="ops";render()');assert(dom.innerHTML.includes('共通部品の集約・ロット制約を追加'));
console.log('PASS: operations scope evidence and advanced calculations');

// 第25・26回：追加教材と監査台帳の回帰検査。
const mgmtAudit26=curriculum.subjects.find(s=>s.id==='mgmt').officialGroups.flatMap(g=>g.auditItems);
assert.equal(mgmtAudit26.length,82);assert(mgmtAudit26.every(x=>x.evidence?.length&&x.auditNote));
for(const id of ['mgmt-05','mgmt-06','mgmt-11','mgmt-communication']){assert(lessons[id].questions.some(q=>q.id===id+'-q-r25'));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r25'&&x.steps.length>=4));}
for(const id of ['mgmt-leadership','mgmt-brand','mgmt-pricing']){assert(lessons[id].questions.some(q=>q.id===id+'-q-r26'));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r26'&&x.steps.length>=4));}
assert(Math.abs(.8*.9-.72)<1e-9);assert(Math.abs(.4*5+.6*2-3.2)<1e-9);assert(Math.abs(.4*3+.6*4-3.6)<1e-9);assert.equal((150+80-200)*500-20000,-5000);assert.equal(1000+500-1300,200);
console.log('PASS: management theory audit coverage, new lessons and worked examples');

// 第27回：全一次細目の対応先・証拠・監査注記を検証する。
assert(audit.every(x=>x.evidence?.length&&x.auditNote&&x.status.includes('独立監査待ち')));
for(const [id,count] of [['law',28],['it',34],['sme',23]]){const items=curriculum.subjects.find(s=>s.id===id).officialGroups.flatMap(g=>g.auditItems);assert.equal(items.length,count);assert(items.every(x=>x.evidence?.length));}
console.log('PASS: all 296 primary audit items have candidate lesson evidence and audit notes');

// 第29回：契約・知財・情報システムの応用教材。
for(const id of ['law-international-contract','law-license','it-03','it-business-systems']){const l=lessons[id];assert(l.questions.some(q=>q.id===id+'-q-r28'));assert(l.workedExamples.some(x=>x.id===id+'-ex-r28'&&x.steps.length>=4));}
assert.equal((20+30)/(100+300),.125);assert.notEqual((20+10)/2,12.5);
console.log('PASS: contract, licensing, isolation and analytical aggregation examples');

// 第30回：統計の読解と情報投資の複合計算。
for(const id of ['sme-02','sme-03','sme-environment','sme-07','it-performance','it-procurement']){const l=lessons[id];assert(l.questions.some(q=>q.id===id+'-q-r30'));assert(l.workedExamples.some(x=>x.id===id+'-ex-r30'&&x.steps.length>=4));}
assert.equal(200/800*100-200/1000*100,5);assert.equal((30-20)/500,.02);assert.equal(30000/(1050-800),120);assert.equal(((440/1800)/(400/2000)-1).toFixed(3),'0.222');assert.equal(((1-.01**2)*.98).toFixed(6),'0.979902');assert.equal((8760*(1-.979902)).toFixed(2),'176.06');const ann30=[1,2,3].reduce((a,n)=>a+1/1.1**n,0);assert.equal((200+60*ann30).toFixed(2),'349.21');assert.equal((50+120*ann30).toFixed(2),'348.42');console.log('PASS: SME ratios, productivity, availability and discounted lifecycle cost');

// 第31回：複数条件を組み合わせる経済・財務演習。
for(const id of ['econ-06','econ-09','fin-cvp','fin-working-capital','fin-investment']){const l=lessons[id];assert(l.questions.some(q=>q.id===id+'-q-r31'));assert(l.workedExamples.some(x=>x.id===id+'-ex-r31'&&x.steps.length>=4));}
assert.equal((100+40)/2,70);assert.equal((340+20*7)/(1+20*.05),240);assert.equal(.05*240-7,5);assert.equal((81/(.8*.4+.2*.7)).toFixed(2),'176.09');assert.equal((100+80-60)*.25,30);const ann31=[1,2,3].reduce((a,n)=>a+1/1.1**n,0);assert.equal(((330-30/1.1**3)/ann31).toFixed(2),'123.63');console.log('PASS: adverse selection, policy mix, sales mix, working capital and investment break-even');

for(const id of ["case1-03","case2-channel","case3-flow","case4-cash"]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r32'));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r32'));}assert.equal(60-36-10-8,6);assert.equal(Math.min(12,14,10),10);assert.equal(50+30+20-80-30,-10);

assert.equal(Math.min(420*10,(420-60)*8,420*12),2880);assert.equal(Math.min(420*10,(420-30)*8,420*12),3120);assert.equal(3200-3120,80);

// R34: independently enumerate feasible integer product mixes for both order conditions.
for(const [extra,expected] of [[0,500],[100,430]]){let best=-Infinity;for(let a=0;a<=300;a++)for(let b=0;b<=180;b++)if(2*a+4*b+2*extra<=1000)best=Math.max(best,3*a+5*b+1.8*extra-900);assert.equal(best,expected);}
assert.equal(0.6*240-0.4*60,120);assert.equal(Math.sqrt(0.6*120**2+0.4*180**2).toFixed(2),'146.97');assert.equal((-640+242/1.1+242/1.1**2+324/1.1**3).toFixed(2),'23.43');assert.equal(60+60-45,75);assert.equal(45+50-45,50);assert.equal((3600/360*15+2400/360*10).toFixed(2),'216.67');

// R35: balanced integrated practice and incremental profit.
for(const subject of ['case1','case2','case3','case4'])assert(cases.filter(c=>c.kind==='integrated'&&c.subject===subject).length>=2);
assert.equal(18-7-3-2,6);

// R36: applied concepts and quantitative cross-checks.
for(const id of ["fin-irr","fin-mix","mgmt-research","ops-pert","ops-ie","it-03","econ-05"]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r36'));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r36'));}
assert.equal((210/(1/1.1+1/1.1**2)).toFixed(2),'121.00');assert.equal((300/(1/1.1+1/1.1**2+1/1.1**3)).toFixed(2),'120.63');let r36best=-Infinity;for(let a=0;a<=7;a++)for(let b=0;b<=7;b++)if(2*a+b<=7&&a+2*b<=7)r36best=Math.max(r36best,5*a+4*b);assert.equal(r36best,19);assert.equal(Math.max(4+6,5+5),10);assert.equal(Math.max(3+6,4+5),9);assert.equal((3/9*100).toFixed(1),'33.3');assert.equal((6/9*100).toFixed(1),'66.7');assert.equal(100-40-20,40);assert.equal((40-20)*40,800);

assert.equal(Math.min(300*2/3,150),150);

// R38: immutable inventory of previously published IDs and headings; additions do not require changing counts.
const baseline=JSON.parse(read('tests/content-baseline.json'));
for(const [id,old] of Object.entries(baseline.lessons)){const l=lessons[id];assert(l,'removed lesson '+id);for(const q of old.questions)assert(l.questions.some(x=>x.id===q),'removed question '+q);for(const h of old.sections)assert(l.sections.some(x=>x[0]===h),'removed section '+id+': '+h);for(const e of old.examples)assert(l.workedExamples.some(x=>x.id===e),'removed example '+e);}
for(const [id,old] of Object.entries(baseline.cases)){const c=cases.find(x=>x.id===id);assert(c,'removed case '+id);for(const q of old)assert(c.questions.some(x=>x.id===q),'removed case question '+q);}
for(const id of ["ops-qc","fin-portfolio","it-03","econ-04"]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r38'));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r38'));}assert.equal((.9**5).toFixed(5),'0.59049');assert.equal(Math.sqrt(.04*.2**2+.01*.8**2).toFixed(4),'0.0894');assert.equal(2*(100+200),600);assert.equal(100-2*30,2*20);assert.equal(10*(50-40)/2,50);

// R39: official question index, post-grading review, old scores and unmapped subjects.
assert.equal(run('Object.keys(officialTopicIndex["2026-fin"]).length'),25);assert(run('officialFinance.labels.every(l=>officialTopicIndex["2026-fin"][l]?.topics.every(id=>lessons[id]))'));assert.equal(run('officialFinance.answers.join("")'),'エウイイイアウウエイイイイエエウイイイアイアイウイ');assert.equal(run('officialFinance.weights.reduce((a,b)=>a+b,0)'),100);run('state=blank();activeExam="2026-fin"');assert(!run('pastPanel()').includes('過去問からの復習'));run('state.scores.push({subject:"fin",date:day(),score:0,kind:"past",exam:officialFinance.title,detail:gradeOfficial({},officialFinance)})');assert(run('pastPanel()').includes('論点対応 25 / 25'));assert(run('pastPanel()').includes('data-topic="fin-tax"'));assert(run('pastPanel()').includes('未対応の誤答 0件'));assert(run('officialReview(officialExams.find(e=>e.subject==="econ"),gradeOfficial({},officialExams.find(e=>e.subject==="econ")))').includes('未対応の誤答 0件'));assert.equal(8000-5000,3000);assert.equal(120-45,75);

// R40: economics index and revision examples.
assert.equal(run('Object.keys(officialTopicIndex["2026-econ"]).length'),25);assert(run('officialExams.find(e=>e.subject==="econ").labels.every(l=>officialTopicIndex["2026-econ"][l]?.topics.every(id=>lessons[id]))'));assert(run('officialReview(officialExams.find(e=>e.subject==="econ"),gradeOfficial({},officialExams.find(e=>e.subject==="econ")))').includes('論点対応 25 / 25'));assert.equal((100-20)/4,20);assert.equal(100-2*25-(20+2*25),-20);assert.equal((120-80)*1.1,44);assert.equal((3-6*.8).toFixed(1),'-1.8');

// R41: IT official index, key and calculations.
assert.equal(run('Object.keys(officialTopicIndex["2026-it"]).length'),25);assert(run('officialExams.find(e=>e.subject==="it").labels.every(l=>officialTopicIndex["2026-it"][l]?.topics.every(id=>lessons[id]))'));assert.equal(run('officialExams.find(e=>e.subject==="it").answers.join("")'),'アオエオウアオエイウイウアイイエエエイエイアウイエ');assert(run('officialExams.find(e=>e.subject==="it").weights.every(w=>w===4)'));assert(run('officialReview(officialExams.find(e=>e.subject==="it"),gradeOfficial({},officialExams.find(e=>e.subject==="it")))').includes('論点対応 25 / 25'));assert.equal(900/(360/450),1125);assert.equal(400+12*33,796);assert.equal(400+12*34,808);assert.equal((2*.75*.6/(.75+.6)).toFixed(3),'0.667');

// R42/R45: full management mapping after completing the partial index.
assert.equal(run('Object.keys(officialTopicIndex["2026-mgmt"]).length'),41);assert(run('Object.values(officialTopicIndex["2026-mgmt"]).every(m=>m.topics.every(id=>lessons[id]))'));assert(run('officialReview(officialExams.find(e=>e.subject==="mgmt"),gradeOfficial({},officialExams.find(e=>e.subject==="mgmt")))').includes('未対応の誤答 0件'));assert.equal(80-20-35,25);

// R43: operations index, official key and calculation checks.
assert.equal(run('Object.keys(officialTopicIndex["2026-ops"]).length'),44);assert(run('officialExams.find(e=>e.subject==="ops").labels.every(l=>officialTopicIndex["2026-ops"][l]?.topics.every(id=>lessons[id]))'));assert.equal(run('officialExams.find(e=>e.subject==="ops").answers.join("")'),"エエウウアイオエエイアウエアウオエウエエエエイイアエエイエオアイエエオイアウオウウアアイ");assert.deepEqual(JSON.parse(run('JSON.stringify(officialExams.find(e=>e.subject==="ops").weights)')),[3,2,3,2,2,2,2,3,2,2,2,3,2,2,2,2,3,2,2,2,3,2,2,2,3,2,2,3,2,2,2,2,3,2,3,2,2,2,2,2,2,2,3,3]);assert(run('officialReview(officialExams.find(e=>e.subject==="ops"),gradeOfficial({},officialExams.find(e=>e.subject==="ops")))').includes('未対応の誤答 0件'));assert.equal((180/120*.8/.75).toFixed(2),'1.60');assert.equal((40+35+20)/500,.19);assert.equal(40*5000*.3-80000,-20000);for(const id of ['ops-ie','ops-08','ops-10']){assert(lessons[id].questions.some(q=>q.id===id+'-q-r43'));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r43'));}

// R44: legal exam index and revision of legal explanations.
assert.equal(run('Object.keys(officialTopicIndex["2026-law"]).length'),25);assert(run('officialExams.find(e=>e.subject==="law").labels.every(l=>officialTopicIndex["2026-law"][l]?.topics.every(id=>lessons[id]))'));assert.equal(run('officialExams.find(e=>e.subject==="law").answers.join("")'),"ウアイウウウウアウウウウアイウアウイウアイエイアエ");assert(run('officialExams.find(e=>e.subject==="law").weights.every(w=>w===4)'));assert(run('officialReview(officialExams.find(e=>e.subject==="law"),gradeOfficial({},officialExams.find(e=>e.subject==="law")))').includes('未対応の誤答 0件'));for(const [id,tag] of [['law-03','whistle'],['law-06','utility'],['law-01','restitution'],['law-01','tort']]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r44-'+tag));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r44-'+tag));}assert(lessons['law-03'].sections.some(([h,b])=>h.includes('公益通報')&&b.includes('2026年12月1日')&&b.includes('300人')));

// R45: full management exam index and calculation checks.
assert(run('officialExams.find(e=>e.subject==="mgmt").labels.every(l=>officialTopicIndex["2026-mgmt"][l]?.topics.every(id=>lessons[id]))'));assert.equal(run('officialExams.find(e=>e.subject==="mgmt").answers.join("")'),"アオウイオウアアウイアウイアアエアアエオイエオエウアイアエイウイエオアイエエウイエ");assert.deepEqual(JSON.parse(run('JSON.stringify(officialExams.find(e=>e.subject==="mgmt").weights)')),[3,3,3,3,2,2,3,2,2,3,3,2,2,2,3,3,2,3,3,3,2,3,2,2,2,2,2,2,2,2,2,3,3,2,3,2,3,2,2,3,2]);assert.equal(12-(12+61-65)/2,8);assert.equal(1500*8*.35,4200);for(const [id,tag] of [["mgmt-labor-safety","pension"],["mgmt-08","deemed"],["mgmt-08","wage"],["mgmt-05","premise"],["mgmt-culture","od"],["mgmt-brand","identity"],["mgmt-communication","advertising"]]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r45-'+tag));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r45-'+tag));}

// R46: SME official key and complete 2026 index.
assert.equal(run('Object.keys(officialTopicIndex["2026-sme"]).length'),42);assert.deepEqual(JSON.parse(run('JSON.stringify(officialExams.find(e=>e.subject==="sme").labels.map((l,i)=>officialExams.find(e=>e.subject==="sme").answers[i]+officialExams.find(e=>e.subject==="sme").weights[i]))')),["ウ3","オ2","ア3","イ2","イ3","ウ2","ウ3","ア2","ア2","イ3","ウ2","ア2","ウ2","オ2","イ3","オ3","ア2","エ2","ウ3","オ2","イ2","ウ3","ア2","エ2","イ2","イ2","エ3","ア2","ウ2","オ2","ア3","エ2","ウ2","エ3","ウ3","オ3","ア2","ウ3","エ2","ア2","ウ3","ウ2"]);assert(run('officialExams.every(e=>e.labels.length===Object.keys(officialTopicIndex[e.id]).length&&e.labels.every(l=>officialTopicIndex[e.id][l].topics.every(id=>lessons[id])&&officialTopicIndex[e.id][l].p>0))'));assert.equal(run('officialExams.filter(e=>e.id.startsWith("2026-")).reduce((n,e)=>n+Object.keys(officialTopicIndex[e.id]).length,0)'),227);assert.equal(run('officialExams.reduce((n,e)=>n+Object.keys(officialTopicIndex[e.id]).length,0)'),454);assert(run('officialReview(officialExams.find(e=>e.subject==="sme"),gradeOfficial({},officialExams.find(e=>e.subject==="sme")))').includes('未対応の誤答 0件'));assert.equal((.56/.7).toFixed(2),'0.80');assert.equal(40/200,50/250);assert.equal(Math.min(12000/2,5000)*12,60000);assert.equal(4000*3-9750,2250);for(const [id,tag] of [["sme-01","share"],["sme-02","assets"],["sme-07","digital"],["sme-08","retirement"],["sme-05","safety"],["sme-innovation","gotech"],["sme-06","growth"]]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r46-'+tag));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r46-'+tag));}

// R47: year separation, official keys, complete index and draft/score isolation.
for(const [id,answers] of [["2025-econ","イオウオオウウオアエウアウイオウアオエイウオイウウ"],["2025-fin","イエアイイエイウウエイエアウイイイエウエアウイアエ"]]){const e='officialExams.find(e=>e.id==='+JSON.stringify(id)+')';assert.equal(run(e+'.answers.join("")'),answers);assert.equal(run(e+'.labels.length'),25);assert(run(e+'.weights.every(w=>w===4)'));assert.equal(run('gradeOfficial(Object.fromEntries('+e+'.answers.map((a,i)=>["q"+i,a])),'+e+').reduce((n,x)=>n+x.points,0)'),100);assert(run('officialReview('+e+',gradeOfficial({},'+e+'))').includes('未対応の誤答 0件'));}assert.equal(run('officialFinance.id'),'2026-fin');run('state=blank();state.examDrafts["2025-fin"]={q0:"イ"};state.examDrafts["2026-fin"]={q0:"エ"};activeExam="2025-fin"');assert(run('pastPanel()').includes('令和7年度 財務・会計'));assert(run('pastPanel()').includes('B1JI2025.pdf'));assert.equal(run('state.examDrafts["2026-fin"].q0'),'エ');assert.equal(2*(110-100),20);assert.equal(2*(115-110),10);assert.equal((500-100)*.2/500,.16);assert.equal(100*80+150*120-250*100,1000);assert.equal((600-200+50)/(40+10),9);

// R48: corrected official keys; an invalidated question receives full credit and is not a weakness.
for(const [id,key,label] of [["2025-ops",["イ2","ア2","イ3","ウ2","イ2","エ2","ウ3","オ2","ア2","エ2","エ2","ア3","オ2","ウ2","イ2","イ3","エ3","ア2","ウ2","エ3","イ2","ウ2","ウ2","ウ2","イ3","ア2","イ3","エ2","ウ3","ア2","エ2","ウ3","オ2","ウ2","全2","ア2","エ2","オ3","イ2","オ2","ウ2","オ2","オ3","イ2"],"33"],["2025-it",["ウ4","エ4","ア4","オ4","エ4","ウ4","オ4","ウ4","オ4","イ4","イ4","全4","オ4","エ4","イ4","ア4","オ4","エ4","オ4","ウ4","ウ4","ア4","オ4","エ4","イ4"],"12"]]){const e='officialExams.find(e=>e.id==='+JSON.stringify(id)+')';assert.deepEqual(JSON.parse(run('JSON.stringify('+e+'.answers.map((a,i)=>(a==="全員正解"?"全":a)+'+e+'.weights[i]))')),key);assert.equal(run(e+'.weights.reduce((a,b)=>a+b,0)'),100);assert.equal(run('gradeOfficial({},'+e+').find(x=>x.label==='+JSON.stringify(label)+').points'),id==="2025-ops"?2:4);assert.equal(run('gradeOfficial(Object.fromEntries('+e+'.answers.map((a,i)=>["q"+i,a==="全員正解"?"":a])),'+e+').reduce((n,x)=>n+x.points,0)'),100);for(const choice of ['','ア','イ','ウ','エ','オ'])assert.equal(run('gradeOfficial({["q"+'+e+'.labels.indexOf('+JSON.stringify(label)+')]:'+JSON.stringify(choice)+'},'+e+').find(x=>x.label==='+JSON.stringify(label)+').points'),id==="2025-ops"?2:4);assert(!run('officialReview('+e+',gradeOfficial({},'+e+'))').includes('第'+label+'問：'));assert(run('officialReview('+e+',gradeOfficial({},'+e+'))').includes('未対応の誤答 0件'));}run('state=blank();activeExam="2025-it";state.scores.push({subject:"it",date:day(),score:4,kind:"past",exam:officialExams.find(e=>e.id==="2025-it").title,detail:gradeOfficial({},officialExams.find(e=>e.id==="2025-it"))})');assert(run('pastPanel()').includes('全員正解'));assert.equal(run('validate(JSON.parse(JSON.stringify(state))).scores[0].detail[11].correct'),'全員正解');assert.equal(2*12-21,3);assert.equal(100/125,.8);assert.equal((4+0+16)/3,20/3);

// 第49回：2025年度企業経営理論の公式配点と復習索引
{const e='officialExams.find(e=>e.id==="2025-mgmt")';assert.deepEqual(JSON.parse(run('JSON.stringify('+e+'.answers.map((a,i)=>a+'+e+'.weights[i]))')),["エ2","オ3","イ2","オ2","エ2","オ2","ア2","ア3","エ3","エ3","イ3","ア3","ウ3","オ2","ア3","ウ2","エ2","ウ3","イ3","エ3","エ3","オ3","ア2","ア2","ア2","ア2","イ2","オ2","エ2","エ3","ア2","ア3","エ2","イ2","オ2","ア3","ア3","エ2","オ2","イ3","エ2"]);assert.equal(run(e+'.labels.length'),41);assert.equal(run(e+'.weights.reduce((a,b)=>a+b,0)'),100);assert.equal(run('gradeOfficial(Object.fromEntries('+e+'.answers.map((a,i)=>["q"+i,a])),'+e+').reduce((n,x)=>n+x.points,0)'),100);assert.equal(run('gradeOfficial({},'+e+').reduce((n,x)=>n+x.points,0)'),0);assert(run('officialReview('+e+',gradeOfficial({},'+e+'))').includes('未対応の誤答 0件'));assert(run('officialReview('+e+',gradeOfficial({},'+e+'))').includes('C1JI2025.pdf#page=34'));}

// 第50回：経営法務の公式採点と補強教材
{const e='officialExams.find(e=>e.id==="2025-law")';assert.equal(run(e+'.answers.join("")'),"エイエイウアウウウアウアアウイアウエエエアアアアイ");assert.equal(run(e+'.labels.length'),25);assert(run(e+'.weights.every(w=>w===4)'));assert.equal(run('gradeOfficial(Object.fromEntries('+e+'.answers.map((a,i)=>["q"+i,a])),'+e+').reduce((n,x)=>n+x.points,0)'),100);assert(run('officialReview('+e+',gradeOfficial({},'+e+'))').includes('未対応の誤答 0件'));for(const [id,tag] of [["law-03","board"],["law-06","compensation"],["law-06","trademark"],["law-06","copyright"]]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r50-'+tag));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r50-'+tag));}assert.equal(Math.floor((7-1)/2)+1,4);assert.equal(Math.floor(4/2)+1,3);}

// 第51回：2025年度中小企業経営・政策と補強教材
{const e='officialExams.find(e=>e.id==="2025-sme")';assert.deepEqual(JSON.parse(run('JSON.stringify('+e+'.answers.map((a,i)=>a+'+e+'.weights[i]))')),["オ2","イ2","ア2","ウ3","ア2","ウ2","オ3","ア2","ア3","ア2","エ2","ウ2","エ3","ウ3","ア3","エ2","イ3","ア2","ウ2","エ3","ウ2","ウ2","イ2","ア2","ア3","エ2","エ3","エ2","ア3","ウ2","ウ3","エ2","イ3","ウ2","ウ2","イ2","イ2","ウ3","ア2","エ3","ウ2","イ3"]);assert.equal(run(e+'.labels.length'),42);assert.equal(run(e+'.weights.reduce((a,b)=>a+b,0)'),100);assert.equal(run('gradeOfficial(Object.fromEntries('+e+'.answers.map((a,i)=>["q"+i,a])),'+e+').reduce((n,x)=>n+x.points,0)'),100);assert.equal(run('gradeOfficial({},'+e+').reduce((n,x)=>n+x.points,0)'),0);assert(run('officialReview('+e+',gradeOfficial({},'+e+'))').includes('未対応の誤答 0件'));assert.equal(run('officialExams.filter(e=>e.id.startsWith("2025-")).length'),7);for(const [id,tag] of [["sme-02","ratio"],["sme-07","locaben"],["sme-08","safetyloan"],["sme-environment","wagegap"]]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r51-'+tag));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r51-'+tag));}assert.equal((120-100)/100,.2);assert.equal((15-10)/10,.5);assert.equal(55/1100,.05);assert.equal(Math.min(2200,300*10,8000)/10,220);assert.equal(24/30*100,80);assert.equal(28/40*100,70);}

// 第52回：本文再構成の保全と理解確認
for(const [id,tag,h] of [["it-03","key","キーとER図"],["it-algorithm","trace","制御構造とトレース"],["it-statistics","bayes","確率と条件付き確率"],["it-performance","queue","待ち行列の直感"]]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r52-'+tag));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r52-'+tag&&x.section===h));assert(lessons[id].textRevision.sections.includes(h));}
assert(lessons['it-03'].sections.find(s=>s[0]==='キーとER図')[1].includes('極小のスーパーキー'));assert.equal(Math.max(...[6,1,8,3]),8);assert.equal([6,1,8,3].length-1,3);assert.equal((80/(80+198)*100).toFixed(1),'28.8');assert.equal(1/(1-.75)-1,3);assert.equal(100*99/2,4950);assert.equal(1000*999/2,499500);

// R53: cross-statement reconciliation and incremental cash flow
for(const [id,tag,h] of [["fin-bookkeeping","accrual","仕訳から残高へ：小さな店舗の1か月"],["fin-statements","three","三表をつなぐ例"],["fin-cashflow","direct","間接法の考え方"],["fin-investment","increment","利益とキャッシュフローの違い"]]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r53-'+tag&&q.answer===3));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r53-'+tag&&x.section===h));assert(lessons[id].textRevision.sections.includes(h));}
{const cash=65+20-50+20,assets=cash+18+(50-10),debt=20,equity=103-10,ocf=-10+10+20;assert.equal(cash,55);assert.equal(assets,113);assert.equal(assets,debt+equity);assert.equal(ocf,20);assert.equal(65+ocf-50+20,cash);assert.equal((80-30-10-20)*.7+20,34);assert.equal(40-(40-20)*.3,34);}

// R54: choice order independent from stored option IDs; feedback holds the same order.
for(const q of questions){const orders=[0,1,2,3].map(a=>JSON.parse(run('JSON.stringify(choiceOrder('+JSON.stringify(q)+','+a+'))')));for(const order of orders)assert.deepEqual([...order].sort((a,b)=>a-b),q.options.map((_,i)=>i));if(q.options.length===4)assert.equal(new Set(orders.map(o=>o.indexOf(q.answer))).size,4);}
{const q=questions.find(q=>q.id==='fin-cvp-q1');run('state=blank();feedback=null');const card=run('questionCard(questions.find(q=>q.id==="fin-cvp-q1"))');const order=JSON.parse(run('JSON.stringify(displayedChoices(questions.find(q=>q.id==="fin-cvp-q1"),null))'));assert.deepEqual([...card.matchAll(/data-option="(\d+)"/g)].map(m=>Number(m[1])),order);run('state.attempts.push({q:"fin-cvp-q1",correct:true,date:day()});feedback={id:"fin-cvp-q1",chosen:'+q.answer+'}');const answered=run('questionCard(questions.find(q=>q.id==="fin-cvp-q1"))');assert.deepEqual([...answered.matchAll(/data-option="(\d+)"/g)].map(m=>Number(m[1])),order);assert(answered.includes('正解'));assert(answered.includes('data-option="'+q.answer+'" disabled class="correct"'));run('feedback=null');const retry=run('questionCard(questions.find(q=>q.id==="fin-cvp-q1"))');assert.notDeepEqual([...retry.matchAll(/data-option="(\d+)"/g)].map(m=>Number(m[1])),order);}
for(const [id,tag,h] of [["econ-04","cap","余剰と価格規制"],["econ-06","external","負の外部性"],["econ-07","leak","比例税・輸入を含む乗数を導く"],["econ-09","policy","財政・金融政策"]]){assert(lessons[id].questions.some(q=>q.id===id+'-q-r54-'+tag));assert(lessons[id].workedExamples.some(x=>x.id===id+'-ex-r54-'+tag&&x.section===h));}
assert.equal((100-2*20)-(10+20),30);assert.equal((50-40)*20/2,100);assert.equal((10-8)/.5,4);assert.equal((750/2.25).toFixed(2),'333.33');assert.equal((.05*750/2.25-12).toFixed(2),'4.67');

// R55: reasoning guides and saved criterion-level feedback
{const guided=cases.flatMap(c=>c.questions.filter(q=>q.guide).map(q=>({c,q})));assert.equal(guided.length,52);for(const {c,q} of guided){assert(q.guide.paragraphs.every(p=>Number.isInteger(p)&&p>=1&&p<=c.passage.split(/\n+/).length));assert(q.guide.request&&q.guide.reasoning&&q.guide.composition);run('state=blank();page="cases";activeCase='+JSON.stringify(c.id)+';caseResult=null;render()');assert(!dom.innerHTML.includes(q.guide.reasoning));assert(!dom.innerHTML.includes('与件から答案を作る手順'));const a=Object.fromEntries(c.questions.map(x=>[x.id,x.model]));const checked=c.questions.flatMap((x,i)=>x.rubric.map((_,j)=>i+'-'+j));const ix=c.questions.indexOf(q);const grade=JSON.parse(run('JSON.stringify(questionGrade('+JSON.stringify(q)+','+ix+','+JSON.stringify(q.model)+','+JSON.stringify(checked)+'))'));assert.equal(grade.earned,q.points);assert.equal(grade.missing.length,0);const empty=JSON.parse(run('JSON.stringify(questionGrade('+JSON.stringify(q)+','+ix+',"",'+JSON.stringify(checked)+'))'));assert.equal(empty.earned,0);assert.equal(empty.missing.length,q.rubric.length);run('state.caseHistory.push('+JSON.stringify({caseId:c.id,date:"2026-12-11",answers:a,score:0,checked:[]})+');caseResult=0;render()');assert(dom.innerHTML.includes('与件から答案を作る手順'));assert(dom.innerHTML.includes('保存済みの設問別自己採点'));assert(dom.innerHTML.includes('href="#case-paragraph-'+q.guide.paragraphs[0]+'"'));assert(dom.innerHTML.includes('id="case-paragraph-'+q.guide.paragraphs[0]+'"'));}}
assert.equal(((-640+242/1.1+242/1.1**2+324/1.1**3)).toFixed(2),'23.43');assert.equal(Math.sqrt(.6*120**2+.4*180**2).toFixed(2),'146.97');assert.equal(18-7-3-2,6);assert.equal((420-30)*8,3120);

// R56: all cases have guides, original grading is preserved; numerical cross-checks.
assert(cases.every(c=>c.questions.every(q=>q.guide)));assert.equal((-300+120/1.1+120/1.1**2+140/1.1**3).toFixed(2),'13.45');assert.equal((-850+270*(.952381+.907029+.863838)+320*.822702).toFixed(2),'148.54');assert.equal(4000000/800,5000);assert.equal((5000000-4000000)/(1000-800),5000);assert.equal(1600*630-1500*600,108000);assert.equal(Math.min(120,80+(20-5)*4/6,100,110),90);assert.equal(400*1500-300000,300000);assert.equal(500+420-570-80-100-850,-680);

// R57: structural quality audit, not learning-outcome certification
await import('./learning-quality.mjs');

/* Independent reading/practice in repeated course rounds; old saves remain readable. */
run('state=blank();page="study";selected="fin-cvp";feedback=null;state.read["fin-cvp"]={date:day(),revision:lessons["fin-cvp"].revision};state.attempts=[{q:"fin-cvp-q1",correct:true,date:day()}]');
assert.equal(run('roundTopic(topic("fin-cvp"),1).read'),true);
assert.equal(run('roundTopic(topic("fin-cvp"),1).attempted'),1);
assert.equal(run('switchRound(subject("fin"),1)'),true);
assert.equal(run('courseRound(subject("fin")).active'),2);
assert.equal(run('courseRound(subject("econ")).active'),1);
assert.equal(run('roundTopic(topic("fin-cvp"),2).read'),false);
assert.equal(run('roundTopic(topic("fin-cvp"),2).attempted'),0);
run('recordRoundRead(topic("fin-cvp"))');
assert.equal(run('roundTopic(topic("fin-cvp"),1).read'),true);
assert.equal(run('roundTopic(topic("fin-cvp"),2).read'),true);
run('state.attempts.push(...lessons["fin-cvp"].questions.map(q=>({q:q.id,correct:false,date:day(),round:2})))');
assert.equal(run('roundTopic(topic("fin-cvp"),2).practice'),true);
assert.equal(run('roundTopic(topic("fin-cvp"),2).correct'),0);
assert.equal(run('roundTopic(topic("fin-cvp"),1).attempted'),1);
run('state.attempts.push({q:"fin-cvp-q1",correct:true,date:day(),round:0})');
assert.equal(run('roundTopic(topic("fin-cvp"),2).correct'),0);
run('switchRound(subject("fin"),-1);save();state=validate(JSON.parse(localStorage.getItem(key)))');
assert.equal(run('courseRound(subject("fin")).active'),1);
assert.equal(run('courseRound(subject("fin")).max'),2);
assert.equal(run('roundTopic(topic("fin-cvp"),2).practice'),true);
run('switchRound(subject("fin"),1);switchRound(subject("fin"),1);recordRoundRead(topic("fin-cost"))');
assert.equal(run('roundTopic(topic("fin-cost"),1).read'),false);
assert.equal(run('roundTopic(topic("fin-cost"),3).read'),true);
run('state.roundReads["fin-cvp"][2].revision=lessons["fin-cvp"].revision-1');
assert.equal(run('roundTopic(topic("fin-cvp"),2).oldRead'),true);
assert.equal(run('roundTopic(topic("fin-cvp"),2).read'),false);
assert.throws(()=>run('validate({...blank(),rounds:{fin:{active:3,max:2}}})'));
assert.throws(()=>run('validate({...blank(),roundReads:{fin:{"0":{date:day(),revision:1}}}})'));
assert.throws(()=>run('validate({...blank(),attempts:[{q:"q",correct:true,date:day(),round:-1}]})'));
run('state=blank();delete state.rounds;delete state.roundReads;state=validate(state);page="study";selected="fin";render()');
assert(dom.innerHTML.includes('第1周の進捗'));
assert(dom.innerHTML.includes('次の周回を開始'));
console.log('PASS: independent course rounds, legacy migration, revision checks, completion and backup');

run('state=blank();page="study";selected="fin";topicFilter="all";const t1=orderedTopics(subject("fin"))[0];recordRoundRead(topic(t1.id));render()');
assert(dom.innerHTML.includes('単元一覧'));
assert(dom.innerHTML.includes('data-jump="practice"'));
run('topicFilter="done";render()');assert(dom.innerHTML.includes('該当する単元はありません'));
run('topicFilter="practice";render()');assert(dom.innerHTML.includes('演習未完了'));
console.log('PASS: next incomplete unit and topic filters');
