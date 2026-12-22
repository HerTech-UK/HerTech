'use strict';
// Synthetic DOM fixtures in a network-blocked browser. No application is submitted.
const {chromium}=require('playwright');
const path=require('node:path');
const assert=require('node:assert/strict');
const fields={firstName:'Casey',lastName:'Example',email:'casey@example.test',phone:'020 0000 0000'};
const file=Buffer.from('%PDF-1.4 demo').toString('base64');
async function exercise(page,body,stopEarly=false){
  await page.setContent('<form id="application-form">'+body+'<button type="submit">Send</button></form>');
  return page.evaluate(({fields,file,stopEarly})=>{
    const helper=globalThis.HTApplicationForm;
    const form=document.querySelector('form');
    const events=[];
    for(const name of ['input','change','submit','click'])form.addEventListener(name,e=>{
      e.preventDefault();
      events.push(e.type+' '+e.target.id);
    });
    const found=helper.find();
    const answer=found?helper.fill(found,fields,file,()=>!stopEarly||!events.length):null;
    return {answer,events,values:Object.fromEntries([...form.querySelectorAll('input')].map(el=>[
      el.id,el.type==='file'?el.files[0]?.name||'':el.value
    ]))};
  },{fields,file,stopEarly});
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({serviceWorkers:'block'});
    const traffic=[];
    await page.route('**/*',r=>{traffic.push(r.request().url());return r.abort();});
    await page.addScriptTag({path:path.join(__dirname,'../extension/form.js')});
    const green='<input id="first_name"><input id="last_name"><input id="email" type="email">'+
      '<input id="phone" type="tel"><input type="file" id="resume" accept=".pdf,.docx" hidden>';
    const lever='<input id="full" name="name"><input id="mail" name="email" type="email">'+
      '<input id="mobile" name="phone" type="tel"><input type="file" id="upload" name="resume">';
    const ashby='<input id="_systemfield_name"><input id="_systemfield_email" type="email">'+
      '<label for="id4">Phone number *</label><input type="tel" id="id4">'+
      '<input type="file" id="_systemfield_resume">';
    for(const [name,html] of Object.entries({green,lever,ashby})){
      const result=await exercise(page,html+'<input type="checkbox" id="consent"><input type="file" id="cover_letter">'+
        '<input id="visa"><input id="ethnicity"><input name="email" id="emergency">'+
        '<fieldset><legend>Demographic survey</legend><input name="phone" id="private"></fieldset>');
      assert.deepEqual(result.answer,{fields:Object.keys(fields),complete:true,uploaded:true},name);
      assert.ok(Object.values(result.values).includes('HerTech-CV.pdf'));
      assert.ok(Object.values(result.values).includes(fields.email));
      assert.equal(result.values.cover_letter,'');
      assert.equal(result.values.visa,'');
      assert.equal(result.values.private,'');
      assert.ok(result.events.every(s=>/^(input|change) /.test(s)));
      const repeat=await page.evaluate(({fields,file})=>{
        const helper=globalThis.HTApplicationForm;
        return helper.fill(helper.find(),fields,file,()=>true);
      },{fields,file});
      assert.deepEqual(repeat,{fields:[],complete:false,uploaded:false});
      console.log('PASS',name,'synthetic DOM, no overwritten fields, consents, sensitive answers or submission');
    }
    const blocked=await exercise(page,green,true);
    assert.equal(blocked.answer.uploaded,false);
    assert.deepEqual(blocked.answer.fields,['firstName']);
    const existing=await exercise(page,green.replace('id="first_name"','id="first_name" value="Already entered"')
      .replace('accept=".pdf,.docx"','accept=".docx"'));
    assert.equal(existing.values.first_name,'Already entered');
    assert.equal(existing.answer.uploaded,false);
    assert.equal(existing.answer.complete,false);
    const unsafe=await exercise(page,'<input id="name"><input id="email" aria-label="Referrer email"><input type="file" id="resume">');
    assert.equal(unsafe.answer,null);
    assert.deepEqual(traffic,[]);
    console.log('PASS navigation, unsupported file type, unrelated labels and no network');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
