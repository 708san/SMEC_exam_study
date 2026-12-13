// Assemble only allowlisted public files. Never traverse the repository or user files.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const output=path.join(root,'.preview','SMEC_exam_study');
const publicFiles=['index.html','style.css','app.js','sw.js','manifest.webmanifest','data/cases.json','data/curriculum.json','data/lesson-enhancements.json','data/lessons-second.json','data/lessons-sme.json','data/lessons.json','reader/index.html','reader/reader.css','reader/reader.mjs'];
const vendor=path.join(root,'reader/vendor');
const version=JSON.parse(fs.readFileSync(path.join(vendor,'version.json'),'utf8'));
if(version.version!=='6.5.438'||version.integrity!=='sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==')throw Error('Run the pinned PDF.js setup first');
const allowedVendor=['pdf.mjs','pdf.worker.mjs','LICENSE','version.json','cmaps','standard_fonts','wasm'];
function copy(rel){const src=path.join(root,rel),dst=path.join(output,rel);const st=fs.lstatSync(src);if(st.isSymbolicLink())throw Error('Symlink not allowed: '+rel);if(st.isDirectory()){for(const name of fs.readdirSync(src))copy(path.join(rel,name));return;}if(!st.isFile()||/\.(pdf|zip|jsonl)$/i.test(rel))throw Error('Unexpected file: '+rel);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst);}
fs.rmSync(output,{recursive:true,force:true});for(const rel of publicFiles)copy(rel);for(const name of allowedVendor)copy('reader/vendor/'+name);
for(const name of fs.readdirSync(vendor))if(name.endsWith('.mjs')&&!allowedVendor.includes(name))copy('reader/vendor/'+name);
const index=path.join(output,'index.html');let html=fs.readFileSync(index,'utf8');if(!html.includes('</header>'))throw Error('App header missing');
html=html.replace('</header>','<a class="pdf-preview-link" href="./reader/">PDF学習室（試験公開候補）</a></header>');fs.writeFileSync(index,html);
fs.appendFileSync(path.join(output,'style.css'),'\n.pdf-preview-link{color:#fff;border:1px solid #c1d3dd;border-radius:9px;padding:8px 12px;text-decoration:none;font-size:14px;min-height:44px;display:inline-flex;align-items:center}\n');
fs.writeFileSync(path.join(output,'.nojekyll'),'');
console.log('Allowlisted preview built: '+output);
