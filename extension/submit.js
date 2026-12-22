// Fail closed. A site can always leave the final step to the applicant.
(() => {
  'use strict';
  const finalText=/^(?:submit application|submit my application|send application)$/i;
  const notice=/^(?:your application (?:was |has been )?(?:successfully )?(?:submitted|received)(?: successfully)?|application (?:successfully )?(?:submitted|received)(?: successfully)?|we(?:['’]ve| have)? received your application|thank you for submitting your application|your application has been sent)[.!]?$/i;
  const challenge='[class*=captcha i],[id*=captcha i],[name*=captcha i],[data-sitekey],[class*=turnstile i],script[src*=captcha i],script[src*=turnstile i],iframe[src*=captcha i],iframe[src*=challenges i]';
  const clean=s=>s.replace(/\s+/g,' ').trim();
  const visible=node=>!!node.getClientRects().length&&!node.closest('[hidden],[inert],[aria-hidden="true"]')&&
    node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
  function confirmed(){
    return [...document.querySelectorAll('h1,h2,[role=status],.application-confirmation,[data-testid="application-success"]')]
      .some(node=>visible(node)&&notice.test(clean(node.innerText||'')));
  }
  function reasons(map,result){
    const root=map?.get('email')?.form;
    if(!root)return ['form'];
    const reasons=[];
    if(document.querySelector(challenge))reasons.push('verification');
    const form=globalThis.HTApplicationForm;
    const phone=map.get('phone'),dial=form.dialField(phone);
    const required=el=>el?.required||el?.getAttribute('aria-required')==='true';
    if(required(phone)&&!phone.value||required(dial?.input)&&!form.hasDial(dial))reasons.push('phone');
    if(!result.uploaded)reasons.push('attachment');
    if(root.querySelector('input[type=checkbox]:not(:checked),[role=checkbox][aria-checked=false]')||
       /\b(?:by (?:clicking|submitting)|i agree|i consent|consent to)\b/i.test(root.innerText))reasons.push('consent');
    const known=new Set(map.values());
    if([...root.querySelectorAll('input,textarea,select,[role=combobox]')].some(el=>
      !known.has(el)&&shownQuestion(el,required)&&el!==dial?.input))reasons.push('questions');
    if(root.querySelector('[aria-invalid=true]')||[...root.elements].some(el=>el.validity?.valid===false&&visible(el)))
      reasons.push('validation');
    return reasons.length?reasons:['review'];
  }
  function shownQuestion(el,required){
    if(!required(el)||!visible(el)||el.disabled||el.type==='checkbox')return false;
    return el.type==='radio'?!el.checked:!el.value;
  }
  function button(map,result,profile){
    if(!map||!result?.uploaded||!profile.firstName||!profile.lastName||!profile.email||
       !result.fields.includes('firstName')||!result.fields.includes('lastName')||!result.fields.includes('email')||
       document.visibilityState!=='visible'||confirmed())return null;
    const file=map.get('resume'),root=file?.form;
    if(!root||document.forms.length!==1||!file.files?.length||file.files[0].name!=='HerTech-CV.pdf'||
       !visible(root)||!root.matches(':valid')||root.noValidate||
       root.target&&root.target!=='_self'||root.hasAttribute('method')&&root.method!=='post')return null;
    const action=new URL(root.action);
    if(action.origin!==location.origin||action.pathname!==location.pathname)return null;
    // Only simple, unambiguous forms. Do not infer that host validations,
    // required questionnaires, consent or a human challenge were satisfied.
    if(document.querySelector('iframe,'+challenge)||
       root.querySelector('textarea,select,[role=checkbox],[role=radio],[role=combobox],[role=listbox],[role=switch],[aria-invalid=true],[aria-busy=true],[role=progressbar],progress,[contenteditable=true]'))return null;
    if(/\b(?:by (?:clicking|submitting)|i agree|i consent|consent to|sponsorship|require a visa|right to work|self.identification|demographic|uploading|processing|please wait|failed|incomplete|error)\b/i.test(root.innerText))return null;
    for(const el of root.elements){
      if(el.tagName==='FIELDSET')continue;
      if(el.tagName==='BUTTON')continue;
      if(el.tagName!=='INPUT')return null;
      if(el.type==='hidden'){
        if(/answer|consent|question|sponsor|visa|gender|ethnic|disab|demographic|diversity/i.test(el.name))return null;
        continue;
      }
      if(el.type==='submit')continue;
      if(el===file)continue;
      const key=[...map.keys()].find(k=>map.get(k)===el);
      const value=key==='fullName'?profile.firstName+' '+profile.lastName:profile[key];
      if(['phone','linkedin','website'].includes(key)&&!value&&!el.value&&!el.required&&el.getAttribute('aria-required')!=='true'&&el.validity.valid)continue;
      if(!key||!value||!el.value||el.value!==value||!el.validity.valid||key!=='fullName'&&!result.fields.includes(key))return null;
    }
    // Native multipart upload is part of the POST. For JavaScript uploaders
    // require an explicit attachment acknowledgement, not just input.files.
    if(!(root.method==='post'&&root.enctype==='multipart/form-data')&&
      ![...root.querySelectorAll('[role=status],.upload-success,[data-upload-status=complete]')]
        .some(n=>visible(n)&&/HerTech-CV\.pdf/i.test(n.innerText)&&/\b(?:attached|uploaded|complete)\b/i.test(n.innerText)))return null;
    const buttons=[...root.elements].filter(n=>n.type==='submit'||n.type==='image');
    if(buttons.length!==1)return null;
    const submit=buttons[0];
    if(!root.contains(submit)||!visible(submit)||submit.matches(':disabled')||submit.closest('[aria-disabled=true]')||
       submit.hasAttribute('formaction')||submit.hasAttribute('formtarget')||submit.hasAttribute('formmethod')||
       submit.hasAttribute('formenctype')||submit.formNoValidate||submit.type!=='submit'||
       !finalText.test(clean(submit.tagName==='BUTTON'?submit.innerText:submit.value)))return null;
    return submit;
  }
  globalThis.HTApplicationSubmit=Object.freeze({button,confirmed,reasons});
})();
