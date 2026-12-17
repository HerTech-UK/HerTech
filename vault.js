// A device archive exists only after a user opts in. No personal data is sent
// over the network by the automatic save path. Cloud copies are manual.
(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const key=uid=>'hertech:studio:v2:'+(uid?'member:'+uid:'guest');
  const read=uid=>{
    try {return localStorage.getItem(key(uid));}
    catch {return undefined;}
  };
  function write(uid,data,last) {
    const before=read(uid);
    if(before===undefined)throw Error('device');
    if(before!==last)throw Error('conflict');
    try {
      const text=JSON.stringify(data);
      localStorage.setItem(key(uid),text);
      return text;
    }catch{throw Error('device');}
  }
  function remove(uid){
    try{localStorage.removeItem(key(uid));return read(uid)===null;}catch{return false;}
  }
  const askLocal=()=>confirm(t(
    'Save career drafts and interview notes in this browser? These copies are not encrypted. Anyone with access to this browser profile may be able to read them. Use only your private device. You can delete them in the studio.',
    '将职业经历、岗位材料和面试笔记保存在此浏览器？本机副本未加密，能访问此浏览器的人可能看到内容。请只在个人设备启用，可随时在工作台删除。'
  ));
  const table='studio_backups';
  const formatTime=value=>new Date(value).toLocaleString(lang==='zh'?'zh-CN':'en-GB',{dateStyle:'medium',timeStyle:'short'});
  async function cloud(op,doc,uid,valid) {
    if(!uid||!valid()||!sb)return;
    const prompt={
      push:t('Back up all roles, written documents and interview notes to your HerTech account? Nothing is shared with the community or employers.','将全部岗位、材料和面试笔记备份至你的 HerTech 账号？不会发布至社区或分享给雇主。'),
      pull:t('Check your HerTech account for a private copy?','查询此账号的私人云端备份？'),
      erase:t('Check your account for a backup to delete?','查询此账号的云端备份以便删除？')
    };
    if(!Object.hasOwn(prompt,op)||!confirm(prompt[op])||!valid())return;
    const result=await sb.from(table).select(op==='pull'?'snapshot,updated_at':'updated_at').eq('member_id',uid).maybeSingle();
    if(!valid())return;
    if(result.error)throw Error('cloud');
    const old=result.data;
    if(!old&&op!=='push')return {message:t('No cloud backup for this account.','此账号尚无云端备份。')};
    const stamp=old?formatTime(old.updated_at):'';
    if(op==='pull'){
      if(!confirm(t(`Replace open drafts, including any enabled device copy, with the backup from ${stamp}? Download current drafts first to keep them.`,
        `用 ${stamp} 的云端备份替换当前草稿和已开启的本机副本？如需保留，请先下载目前的草稿。`)))return;
      return {doc:old.snapshot,message:t('Cloud backup opened.','已取回云端备份。')};
    }
    if(old&&!confirm(op==='erase'
      ?t(`Delete the backup from ${stamp}? This does not clear local drafts.`,`删除 ${stamp} 的云端备份？本机内容会保留。`)
      :t(`Replace the existing backup from ${stamp}?`,`覆盖 ${stamp} 的旧备份？`)))return;
    if(!valid())return;
    const client=sb.from(table);
    const query=!old ? client.insert({member_id:uid,snapshot:doc})
      : (op==='erase'?client.delete():client.update({snapshot:doc})).eq('member_id',uid).eq('updated_at',old.updated_at);
    const res=await query.select('updated_at').maybeSingle();
    if(!valid())return;
    if(res.error||!res.data)throw Error('cloud');
    return {message:op==='erase'?t('Cloud copy deleted.','已删除云端副本。'):t('Backed up. Upload again after further edits.','云端备份成功。后续更改请再次备份。')};
  }
  const feedback=reason=>({
    cloud:t('Cloud backup unavailable or changed. Check the service and try again. Local edits are untouched.','云端功能未启用、连接失败或备份已变更。请稍后重试，本机内容不受影响。'),
    device:t('Not saved. Check browser storage or download a backup.','未保存，请检查浏览器存储空间或下载备份。'),
    invalid:t('This copy could not be opened. Existing data has not been overwritten.','无法读取此副本，已有内容未被覆盖。'),
    conflict:t('Another tab changed this copy. Save a file before reloading.','其他标签页已更新或删除本机副本。请下载备份后刷新。')
  })[reason];
  function ribbon({on,problem,old,time,uid},button,icon){
    const stamp=time?formatTime(time):'';
    const title=on?t('Saved in this browser','本机已保存'):t('This session only','仅本次使用');
    return `<aside class="hv-bar" aria-label="${t('Private storage','私人存储')}">
      <div>${icon('lock',16)} <b>${title}</b>
        <span id="hv-info" role="status" class="${problem?'hv-error':''}">${problem?feedback(problem):on?esc(stamp):t('Refreshing clears your work.','刷新将清空草稿。')}</span>
      </div>
      <div class="ht-row">
        ${on?button('device-off',t('Stop & delete device copy','停用并删除本机副本'),'ht-text'):
          problem==='conflict'?button('device-reload',t('Reload copy','重读本机副本'),'ht-text'):
          button('device-on',t('Save on this device','本机自动保存'))}
        ${!on&&old&&problem!=='conflict'?button('device-off',t('Delete old copy','删除旧副本'),'ht-text'):''}
        ${uid?button('cloud-menu',t('Cloud backup','云端备份'),'ht-text'):''}
      </div>
    </aside>`;
  }
  function cloudPanel(button){
    return `<section class="hv-cloud" id="hv-cloud" hidden>
      <p>${t('One private copy per account. Back up and restore manually across devices. Restore replaces open drafts.','每个账号保留一份私人备份。请手动备份，在另一台设备登录取回。取回会替换当前草稿。')}</p>
      <div class="ht-row">${button('cloud-push',t('Back up now','立即备份'))}${button('cloud-pull',t('Restore copy','取回备份'))}${button('cloud-erase',t('Delete cloud copy','删除云端备份'),'ht-text')}</div>
    </section>`;
  }
  window.HTVault=Object.freeze({key,read,write,remove,askLocal,cloud,feedback,ribbon,cloudPanel,formatTime});
})();
