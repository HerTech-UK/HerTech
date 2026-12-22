// Fail closed. A site can always leave the final step to the applicant.
(() => {
  'use strict';
  const finalText=/^(?:submit application|submit my application|send application)$/i;
  const notice=/^(?:your application (?:was |has been )?(?:successfully )?(?:submitted|received)(?: successfully)?|application (?:successfully )?(?:submitted|received)(?: successfully)?|we (?:have )?received your application|thank you for submitting your application)[.!]?$/i;
  const clean=s=>s.replace(/\s+/g,' ').trim();
  const visible=node=>!!node.getClientRects().length&&!node.closest('[hidden],[inert],[aria-hidden="true"]')&&
    node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
  function confirmed(){
    return [...document.querySelectorAll('h1,h2,[role=status],.application-confirmation,[data-testid="application-success"]')]
      .some(node=>visible(node)&&notice.test(clean(node.innerText||'')));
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
    if(document.querySelector('iframe,[class*=captcha i],[id*=captcha i],[name*=captcha i],[data-sitekey],[class*=turnstile i],script[src*=captcha i],script[src*=turnstile i]')||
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
      if(key==='phone'&&!value&&!el.value&&!el.required&&el.getAttribute('aria-required')!=='true'&&el.validity.valid)continue;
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
  globalThis.HTApplicationSubmit=Object.freeze({button,confirmed});
})();
