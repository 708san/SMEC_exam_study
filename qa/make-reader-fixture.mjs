// Synthetic three-page PDF with outline, no third-party content.
import {writeFileSync} from 'node:fs';
const target=process.argv[2]||'qa/synthetic-reader.pdf';
const objs=[
 '<< /Type /Catalog /Pages 2 0 R /Outlines 9 0 R >>',
 '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << >> /Contents 6 0 R >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << >> /Contents 7 0 R >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << >> /Contents 8 0 R >>',
 ...['1 0 0 rg 30 50 120 200 re f','0 0 1 rg 50 200 100 100 re f','0 1 0 rg 100 300 100 100 re f'].map(s=>'<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream'),
 '<< /Type /Outlines /First 10 0 R /Last 11 0 R /Count 2 >>',
 '<< /Title (Chapter 1) /Parent 9 0 R /Dest [3 0 R /Fit] /Next 11 0 R >>',
 '<< /Title (Chapter 2) /Parent 9 0 R /Dest [5 0 R /Fit] /Prev 10 0 R >>'
];
let pdf='%PDF-1.4\n';const offsets=[0];for(let i=0;i<objs.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n'}
const start=Buffer.byteLength(pdf);pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';writeFileSync(target,pdf);
