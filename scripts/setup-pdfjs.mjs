// Acquire the exact public dependency at build time, not in the user's browser.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const version='6.5.438';
const expectedIntegrity='sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'smec-pdfjs-'));
const vendor=path.join(root,'reader/vendor');
try{
 const result=JSON.parse(execFileSync('npm',['pack','pdfjs-dist@'+version,'--ignore-scripts','--json','--pack-destination',tmp],{encoding:'utf8'}))[0];
 if(result.version!==version||!result.integrity)throw Error('Unexpected package metadata');
 const tar=path.join(tmp,result.filename);
 const actual='sha512-'+createHash('sha512').update(fs.readFileSync(tar)).digest('base64');
 if(actual!==result.integrity||actual!==expectedIntegrity)throw Error('Package integrity mismatch');
 execFileSync('tar',['-xzf',tar,'-C',tmp]);
 const src=path.join(tmp,'package');
 if(JSON.parse(fs.readFileSync(path.join(src,'package.json'),'utf8')).version!==version)throw Error('Unexpected package version');
 const stage=path.join(tmp,'vendor');fs.mkdirSync(stage);
 for(const name of ['pdf.mjs','pdf.worker.mjs'])fs.copyFileSync(path.join(src,'legacy/build',name),path.join(stage,name));
 for(const name of ['cmaps','standard_fonts','wasm','LICENSE'])fs.cpSync(path.join(src,name),path.join(stage,name),{recursive:true});
 // Include all modules referenced by the legacy build (if present).
 for(const name of fs.readdirSync(path.join(src,'legacy/build')))if(name.endsWith('.mjs')&&!fs.existsSync(path.join(stage,name)))fs.copyFileSync(path.join(src,'legacy/build',name),path.join(stage,name));
 fs.writeFileSync(path.join(stage,'version.json'),JSON.stringify({version,integrity:actual},null,2));
 fs.rmSync(vendor,{recursive:true,force:true});fs.cpSync(stage,vendor,{recursive:true});
 console.log('Prepared PDF.js '+version+' '+actual);
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
