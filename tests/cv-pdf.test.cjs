'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {create}=require('../cv-pdf.js');

// Exercise the same offline text extractor as HerTech's browser uploader.
// No canvas is needed for text extraction, only the PDF.js module initializer.
async function read(data){
  globalThis.DOMMatrix??=class {};
  const pdf=await import('../vendor/cv/pdf-5.6.205.min.js');
  pdf.GlobalWorkerOptions.workerSrc=pathToFileURL(path.resolve(__dirname,'../vendor/cv/pdf.worker-5.6.205.min.js')).href;
  const task=pdf.getDocument({data,disableFontFace:true,isEvalSupported:false,useWorkerFetch:false,useWasm:false,verbosity:0});
  const lines=[];
  try{
    const doc=await task.promise;
    for(let n=1;n<=doc.numPages;n++){
      const page=await doc.getPage(n);
      assert.deepEqual(page.view,[0,0,595,842]);
      const {items}=await page.getTextContent();
      lines.push(items.filter(x=>x.str).map(x=>{
        const [x0,y]=x.transform.slice(-2);
        assert.ok(x0>=49&&x0+x.width<=546&&y>=45&&y<=790,'All text stays within margins');
        return x.str;
      }).join('\n'));
      assert.equal((await page.getAnnotations()).length,0);
    }
    return lines;
  }finally{await task.destroy();}
}
const words=s=>s.replace(/\s+/gu,' ').trim();

test('A4 CV preserves reviewed WinAnsi text and does not insert other data',async()=>{
  const text='Zoë García\r\nLondon · zoe@example.invalid\r\nPROJECTS\r\nAutomation | 2021 – 2025\r\n'+
    '• Tested a Python tool that saved £1,200 (€1,400).\r\n• Increased “first pass” rate by 4% — team’s goal.\r\n'+
    'C:\\folder\\(draft) > /Filter << >> endstream /OpenAction';
  const bytes=create(text);
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(Buffer.from(bytes.slice(0,8)).toString(),'%PDF-1.4');
  const result=await read(bytes);
  assert.equal(result.length,1);
  assert.equal(words(result[0]),words(text));
});

test('wrapped names, long URLs, large bullets and page breaks retain every character',async()=>{
  const text='Williams '.repeat(9)+'\nhttps://example.invalid/'+('W123_'.repeat(80))+
    '\nWORK EXPERIENCE\n'+Array.from({length:48},(_,i)=>
      'Experience '+i+' | Example Project | 2024 – 2025\n• Reviewed 14 records for the application under test.').join('\n')+
    '\nEDUCATION\n'+('Academic projects and research. '.repeat(200))+'\nCompleted.';
  const pages=await read(create(text));
  assert.ok(pages.length>=3);
  assert.equal(pages.join('').replace(/\s/g,''),text.replace(/\s/g,''));
  for(const page of pages)assert.doesNotMatch(page.trim(),/WORK EXPERIENCE$|EDUCATION$|2024 – 2025$/);
});

test('unsupported characters and excessive or blank text signal a fallback without truncation',()=>{
  for(const text of ['中文履历','Résumé 🚀','ignored\0suffix','London\u202eexample'])
    assert.throws(()=>create(text),/charset/);
  for(const text of ['','\r\n  ',null,'x'.repeat(40001),'abc\n'.repeat(4000)])
    assert.throws(()=>create(text),/length/);
});
