// Build an explicit public-site allowlist. Private PDFs, guides, histories, docs and tests never enter the artifact.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const build=path.join(root,'build');
const dest=path.join(build,'SMEC_exam_study');
const files=['.nojekyll','index.html','app.js','style.css','sw.js','manifest.webmanifest',
 'data/curriculum.json','data/lessons.json','data/lessons-sme.json','data/lessons-second.json','data/lesson-enhancements.json','data/cases.json',
 'reader/index.html','reader/reader.css','reader/reader.mjs'];
const vendor=path.join(root,'reader/vendor');
const meta=JSON.parse(fs.readFileSync(path.join(vendor,'version.json'),'utf8'));
if(meta.version!=='6.5.438'||meta.integrity!=='sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==')throw Error('Unverified PDF.js: run setup-pdfjs first');
for(const name of ['pdf.mjs','pdf.worker.mjs','LICENSE','cmaps','standard_fonts','wasm'])fs.accessSync(path.join(vendor,name));
fs.mkdirSync(build,{recursive:true});
if(fs.existsSync(dest))throw Error('Build destination already exists; remove only the generated build directory before rebuilding');
const staging=fs.mkdtempSync(path.join(build,'.staging-'));
try{
 for(const file of files){const from=path.join(root,file),to=path.join(staging,file);if(!fs.lstatSync(from).isFile())throw Error('Expected regular file: '+file);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to)}
 function checkVendor(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,entry.name);if(entry.isDirectory())checkVendor(full);else if(!entry.isFile()||/\.pdf$/i.test(entry.name))throw Error('Unexpected vendor entry: '+entry.name)}}
 checkVendor(vendor);
 fs.cpSync(vendor,path.join(staging,'reader/vendor'),{recursive:true});
 fs.renameSync(staging,dest);
 console.log('Public-site staging complete: '+dest);
}finally{if(fs.existsSync(staging))fs.rmSync(staging,{recursive:true,force:true})}
