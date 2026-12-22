// Work only with a single application form and unambiguous contact/resume fields.
(() => {
  'use strict';
  const aliases={
    firstname:'firstName',givenname:'firstName',lastname:'lastName',surname:'lastName',familyname:'lastName',
    name:'fullName',fullname:'fullName',email:'email',emailaddress:'email',
    phone:'phone',phonenumber:'phone',mobile:'phone',mobilephone:'phone',mobilephonenumber:'phone',
    linkedin:'linkedin',linkedinprofile:'linkedin',linkedinurl:'linkedin',linkedinprofileurl:'linkedin',
    website:'website',personalwebsite:'website',
    resume:'resume',resumecv:'resume',cvresume:'resume',resumefile:'resume',uploadresume:'resume',
    uploadcv:'resume',cv:'resume',attachresume:'resume',attachcv:'resume',curriculumvitae:'resume'
  };
  const risk=/cover.?letter|portfolio|referr|sponsor|immigra|citizen|visa|demograph|divers|veteran|equal.?opportun|disabil|ethnic|gender|sexual|orientat|race\b|consent|authori[sz]|salary|pronoun|ethnic|captcha|honey.?pot|voluntary|emergency|previous|supervisor|manager|reference|personal.?data|legal.?notice/i;
  const normal=value=>value.toLowerCase().replace(/^job_application\[([^\]]+)\]$/,'$1')
    .replace(/^_?systemfield[_-]/,'').replace(/\(?\b(?:required|optional)\b\)?$/,'')
    .replace(/é/g,'e').replace(/[\s/_.:*-]/g,'');
  const alias=value=>Object.hasOwn(aliases,normal(value))?aliases[normal(value)]:null;
  function recognise(input){
    const file=input.type==='file';
    if(!file&&!['text','email','tel','url'].includes(input.type))return null;
    if(input.disabled||input.readOnly||input.matches(':disabled')||input.closest('[inert]'))return null;
    if(!file&&(!input.getClientRects().length||input.closest('[hidden],[aria-hidden=true]')||
       getComputedStyle(input).visibility!=='visible'||getComputedStyle(input).opacity==='0'))return null;
    const labels=[...input.labels||[]].map(label=>label.textContent.trim());
    const aria=input.getAttribute('aria-label');
    if(aria)labels.push(aria);
    const linked=input.getAttribute('aria-labelledby')?.split(/\s+/)||[];
    for(const id of linked)labels.push(document.getElementById(id)?.textContent.trim()||'');
    const names=[input.name,input.id,...labels];
    if(names.some(s=>risk.test(s)))return null;
    for(let node=input.parentElement;node;node=node.parentElement){
      if(risk.test(node.id+' '+node.className+' '+(node.getAttribute('aria-label')||'')))return null;
      if(node.tagName==='FIELDSET'&&risk.test(node.querySelector('legend')?.textContent||''))return null;
      if(node.tagName==='FORM')break;
    }
    const keys=new Set(names.map(alias).filter(Boolean));
    if(keys.size!==1)return null;
    const [key]=keys;
    if((key==='resume')!==file)return null;
    if(file&&(input.multiple||input.accept&&!/pdf|\*\/\*/i.test(input.accept)))return null;
    if(!file&&labels.some(s=>s&&!alias(s)))return null;
    if(input.type==='tel'&&key!=='phone'||input.type==='email'&&key!=='email')return null;
    if(input.type==='url'&&key!=='linkedin'&&key!=='website')return null;
    return key;
  }
  function find(){
    const forms=[...document.forms];
    if(!forms.length)forms.push(...document.querySelectorAll('.ashby-application-form-container,.ashby-application-form,#application_form,#application-form'));
    const candidates=[];
    for(const root of forms){
      if(risk.test(root.id+' '+root.className)||root.closest('[inert],[hidden],[aria-hidden=true]'))continue;
      const action=root.getAttribute('action');
      if(action){
        try{if(new URL(action,location.href).origin!==location.origin)continue;}catch{continue;}
      }
      const found=new Map();
      for(const el of root.querySelectorAll('input')){
        if(el.form&&el.form!==root)continue;
        const key=recognise(el);
        if(key)found.set(key,found.has(key)?null:el);
      }
      if(!found.get('email')||!(found.get('fullName')||found.get('firstName')))continue;
      if(!found.get('resume')&&!/appl(?:ication|y)/i.test(root.id+' '+root.className))continue;
      candidates.push(found);
    }
    return candidates.length===1?candidates[0]:null;
  }
  function empty(el,key){
    return el?.isConnected&&recognise(el)===key&&!el.value&&!el.files?.length;
  }
  function notify(el){
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const shown=el=>!!el?.getClientRects().length&&!el.closest('[hidden],[inert],[aria-hidden=true]')&&
    el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
  // The "Country" adjacent to a Greenhouse phone number is a dial code.
  // Do not touch any other country field or a preselected dial code.
  function dialField(phone){
    const group=phone?.closest('fieldset.phone-input');
    if(!group||!/^phone$/i.test(group.querySelector('legend')?.textContent.trim()))return null;
    const picker=group.querySelector('.phone-input__country');
    const input=picker?.querySelector('input#country[role=combobox]');
    if(!input||group.querySelectorAll('input[role=combobox]').length!==1)return null;
    return {input,picker};
  }
  const hasDial=({input,picker})=>!!(input.value.trim()||picker.querySelector('.select__single-value,[role=option][aria-selected=true]')?.textContent.trim());
  async function selectDial(found,profile,stillHere){
    const phone=found?.get('phone');
    if(!/^\+44[1-9]\d{8,9}$/.test(profile.phone?.replace(/[\s().-]/g,''))||!empty(phone,'phone'))return;
    const dial=dialField(phone);
    if(!dial||hasDial(dial))return;
    const {input,picker}=dial;
    if(!shown(input)||input.disabled||input.readOnly||input.getAttribute('aria-expanded')==='true'||!stillHere())return;
    input.focus({preventScroll:true});
    if(input.getAttribute('aria-expanded')!=='true'){
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',code:'ArrowDown',bubbles:true}));
    }
    for(let tries=0;tries<6;tries++){
      await new Promise(resolve=>setTimeout(resolve,70));
      if(!stillHere()||!input.isConnected||!empty(phone,'phone')||hasDial(dial)||!shown(input))return;
      const control=input.getAttribute('aria-controls');
      const list=control?document.getElementById(control):picker.querySelector('[role=listbox]');
      if(!list||list.getAttribute('role')!=='listbox'||!shown(list))continue;
      const uk=[...list.querySelectorAll('[role=option]')].filter(el=>shown(el)&&
        el.getAttribute('aria-disabled')!=='true'&&/^United Kingdom\s*\(?\+44\)?$/i.test(el.innerText.trim()));
      if(uk.length===1)uk[0].click();
      break;
    }
    if(stillHere()&&document.activeElement===input)input.blur();
  }
  function attached(file){
    if(file?.isConnected&&file.files?.[0]?.name==='HerTech-CV.pdf')return true;
    // A JS upload may replace the input. Only accept the exact filename in
    // the resume component (never the nearby cover-letter component).
    const group=document.querySelector('#application-form [aria-labelledby="upload-label-resume"]');
    return shown(group)&&/\bHerTech-CV\.pdf\b/i.test(group.innerText)&&
      !/\b(error|failed|invalid|uploading|unsupported)\b/i.test(group.innerText);
  }
  function fill(found,profile,binary,stillHere){
    const fields=[];
    let uploaded=false;
    const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    const useFull=found.get('fullName')&&!found.has('firstName')&&!found.has('lastName');
    const names=useFull?['fullName']:['firstName','lastName'];
    for(const key of [...names,'email','phone','linkedin','website']){
      if(!stillHere())break;
      const el=found.get(key);
      const value=key==='fullName'?profile.firstName&&profile.lastName&&profile.firstName+' '+profile.lastName:profile[key];
      if(!value||!empty(el,key)||el.maxLength>=0&&value.length>el.maxLength||find()?.get(key)!==el)continue;
      setter.call(el,value);
      notify(el);
      if(el.value===value&&el.validity.valid)fields.push(...(key==='fullName'?['firstName','lastName']:[key]));
    }
    const file=found.get('resume');
    if(binary&&stillHere()&&empty(file,'resume')&&find()?.get('resume')===file){
      const data=new DataTransfer();
      const bytes=Uint8Array.from(atob(binary),c=>c.charCodeAt(0));
      data.items.add(new File([bytes],'HerTech-CV.pdf',{type:'application/pdf'}));
      file.files=data.files;
      notify(file);
      uploaded=attached(file);
    }
    const complete=['firstName','lastName','email','phone'].every(k=>fields.includes(k));
    return {fields,uploaded,complete};
  }
  globalThis.HTApplicationForm=Object.freeze({find,fill,selectDial,dialField,hasDial,attached});
})();
