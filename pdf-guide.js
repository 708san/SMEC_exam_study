// No PDF or guide data is bundled. Guide documents are imported locally.
export const SUBJECTS=['econ','fin','mgmt','ops','law','it','sme','case1','case2','case3','case4'];
const string=(x,n=300)=>typeof x==='string'&&x.length<=n;
const integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
export function parseGuidePack(raw){
  if(raw?.schema!==1||!Array.isArray(raw.documents)||!raw.documents.length||raw.documents.length>1000)throw Error('ガイドの形式が不正です（schema: 1, documents が必要）');
  const seen=new Set();
  return raw.documents.map(d=>{
    if(!d||!/^([a-f0-9]{64})$/.test(d.pdfSha256)||seen.has(d.pdfSha256)||!integer(d.pageCount,1,50000)||!SUBJECTS.includes(d.subject)||!string(d.title)||!Array.isArray(d.ranges)||d.ranges.length>5000)throw Error('教材の識別情報または範囲が不正です');
    seen.add(d.pdfSha256);
    const ranges=d.ranges.map(r=>{
      if(!r||!integer(r.start,1,d.pageCount)||!integer(r.end,r.start,d.pageCount)||!string(r.title)||!string(r.goal??'',2000)||!Array.isArray(r.readings)||r.readings.length>100)throw Error('ページ範囲が不正です');
      const readings=r.readings.map(x=>{
        if(!x||!string(x.topic,100)||!Array.isArray(x.sections)||x.sections.length>100||!x.sections.every(s=>string(s)))throw Error('補足参照の形式が不正です');
        return {topic:x.topic,sections:[...new Set(x.sections)]};
      });
      return {start:r.start,end:r.end,title:r.title,goal:r.goal??'',readings};
    }).sort((a,b)=>a.start-b.start||a.end-b.end);
    return {pdfSha256:d.pdfSha256,pageCount:d.pageCount,subject:d.subject,title:d.title,order:integer(d.order,1,10000)?d.order:null,ranges};
  });
}
export function matchingGuide(book,guides){
  const d=guides.get(book.id);
  return d?.pageCount===book.pages?d:null;
}
export function pageRanges(book,guide,page){
  const manual=(book.manualRanges??[]).filter(r=>page>=r.start&&page<=r.end);
  const mapped=(guide?.ranges??[]).filter(r=>page>=r.start&&page<=r.end);
  return [...manual.map(r=>({...r,kind:'manual'})),...mapped.map(r=>({...r,kind:'guide'}))];
}
export function resolveReadings(ranges,lessons){
  const targets=new Map();
  for(const r of ranges)for(const reading of r.readings){
    if(!targets.has(reading.topic))targets.set(reading.topic,new Set());
    for(const heading of reading.sections)targets.get(reading.topic).add(heading);
  }
  return [...targets].map(([topic,headings])=>{
    const lesson=Object.hasOwn(lessons,topic)?lessons[topic]:null;
    const available=[],missing=[];
    for(const heading of headings){
      const index=lesson?.sections.findIndex(s=>s[0]===heading)??-1;
      if(index>=0)available.push({index,heading,body:lesson.sections[index][1]});
      else missing.push(heading);
    }
    return {topic,lesson,available,missing};
  });
}
const normalize=s=>String(s??'').normalize('NFKC').replace(/^(第?\s*\d+\s*[章節.]\s*)/,'').replace(/[\s・:：、。()（）]/g,'').toLowerCase();
export function outlineCandidates(book,page,lessons,subjectTopics){
  const chapter=[...(book.chapters??[])].filter(c=>c.page<=page).sort((a,b)=>b.page-a.page)[0];
  if(!chapter)return [];
  const name=normalize(chapter.name);if(name.length<4||name==='教材全体')return [];
  const result=[];
  for(const t of subjectTopics){const lesson=lessons[t.id];if(!lesson)continue;const title=normalize(t.title);
    const sections=lesson.sections.filter(s=>normalize(s[0])===name).map(s=>s[0]);
    if(sections.length||title===name||normalize(lesson.title)===name)result.push({topic:t.id,sections});
  }
  return result;
}
