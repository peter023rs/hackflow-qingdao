'use strict';
const $ = id => document.getElementById(id);
const samples = [
  'Maya Chen (record DEMO-481) visited Cedar Clinic on 8 March 2026. At the time of the follow-up visit two weeks later, she reported that the cough she had been experiencing had completely resolved.',
  "Contact nina@example.invalid or 202-555-0142. The patient's mother has asthma.",
  'Patient Ava Bell lives at 42 Example Lane. Follow-up in six weeks for shoulder pain.',
  '患者林小雨于2026年5月3日到青禾医院复诊，咳嗽已消失。',
  ''
];
let cloudTicket=null, cloudPending=false;
let choices=[], review=null, masked='', grant=null, generation=0, toOpen=null;
async function post(action,data){
  const res=await fetch('/local/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-RV':'local'},body:JSON.stringify(data)});
  const value=await res.json();
  if(!res.ok) throw new Error(value.error);
  return value;
}
function download(name,text){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}));
  a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function clearResult(){
  $('result').hidden=true; $('restored').textContent=''; $('error').textContent='';
}
function restoreButtons(){
  $('copy').disabled=$('share').disabled=!($('confirm').checked && review);
  $('share').disabled ||= !!grant;
  $('astudio').disabled=$('share').disabled;
  $('cloud').disabled=cloudPending || !$('confirm').checked || !review;
}
function detach(){
  grant=null; $('key').value=''; $('grant').hidden=true; restoreButtons();
}
function revoke(){
  if(!grant) return;
  const previous=grant;
  detach();
  post('revoke',previous).catch(()=>$('status').textContent='Could not confirm revocation. Stop the local service to clear grants.');
}
function reset(){
  generation++; revoke(); review=null;masked='';
  $('cloudStatus').hidden=true;$('editOrigin').textContent='';
  $('spans').replaceChildren();$('diff').hidden=true;
  if($('preview').open)$('preview').close();
  $('confirm').checked=false;$('controls').hidden=true;$('returnPane').hidden=true;
  $('masked').textContent='Scan a note to see the proposed text here.';
  $('issue').textContent='';$('notice').textContent=''; $('state').textContent='Preview';
  $('edit').value='';clearResult();restoreButtons();
}
function change(){
  reset(); choices=[];$('findings').hidden=true;$('manual').value='';
  $('list').replaceChildren(); $('scan').disabled=false;$('status').textContent='Ready for local scan';
}
function paint(){
  $('masked').replaceChildren();
  const tokens=masked.split(/(\[RV_[A-Z]+_[A-F0-9]{10}_\d+\])/);
  for(const [i,part] of tokens.entries()){
    if(i%2){const m=document.createElement('mark');m.textContent=part;$('masked').append(m);}
    else $('masked').append(document.createTextNode(part));
  }
}
async function preview(revision){
  reset();
  const seq=generation;
  const matches=choices.filter(c=>c.active).map(c=>c.match);
  $('count').textContent=matches.length+' selected';
  if(!matches.length){
    $('masked').textContent='Select an identifier or add the exact text to mask. An empty scan does not prove the text is safe.';
    return;
  }
  const request={note:$('source').value, matches,revision};
  try {
    const p=await post('prepare',request);
    if(seq!==generation)return;
    review={...request,revision:p.revision};masked=p.masked;
    paint(); $('controls').hidden=false;$('returnPane').hidden=false; restoreButtons();
  }catch{
    if(seq===generation)$('issue').textContent='Check for overlapping matches or reserved [RV_ tokens. Select only one of any overlapping pair.';
  }
}
function renderChoices(){
  $('findings').hidden=false;$('list').replaceChildren();
  for(const item of choices){
    const label=document.createElement('label');label.className='match';
    const cb=document.createElement('input'); cb.type='checkbox';cb.checked=item.active;
    cb.onchange=()=>{item.active=cb.checked;preview();};
    const val=document.createElement('span');val.textContent=item.match.text;
    const kind=document.createElement('code');kind.textContent=item.match.kind;
    label.append(cb,val,kind);$('list').append(label);
  }
}
async function scan(){
  change();const seq=generation;
  const note=$('source').value;
  if(!note.trim()){$('status').textContent='Enter a fictional note first.';return;}
  $('scan').disabled=true;$('status').textContent='Scanning on this device…';
  try{
    const data=await post('scan',{note});
    if(seq!==generation)return;
    choices=data.matches.map(match=>({match,active:true}));
    $('status').textContent='Spark + local rules · Check for misses';
    renderChoices();await preview();
  }catch(e){if(seq===generation)$('status').textContent=e.message;}
  finally{if($('source').value===note)$('scan').disabled=false;}
}
$('scan').onclick=scan;$('source').oninput=change;
$('sample').onchange=()=>{
  $('source').value=samples[$('sample').selectedIndex];change();
  if($('source').value)scan();else $('source').focus();
};
$('add').onclick=()=>{
  const text=$('manual').value.trim();
  if(!text || !$('source').value.includes(text) || choices.some(c=>c.match.text===text)){
    $('issue').textContent='Use an exact excerpt that is not already listed.';return;
  }
  choices.push({match:{kind:'OTHER',text},active:true});
  $('manual').value='';renderChoices();preview();
};
$('confirm').onchange=()=>{if(!$('confirm').checked)revoke();restoreButtons();};
$('copy').onclick=async()=>{
  if(!review||!$('confirm').checked)return;
  try{await navigator.clipboard.writeText(masked);$('notice').textContent='Masked text copied locally. Keep the private review file separate.';}
  catch{$('notice').textContent='Clipboard unavailable. Select the reviewed text above.';}
};
async function handoff(forStudio){
  if(!review||!$('confirm').checked||grant)return;
  if(forStudio && choices.some(c=>!c.active && masked.includes(c.match.text))){
    $('notice').textContent='Mask all detected identifiers before using AStudio.';
    return;
  }
  const seq=generation;
  $('astudio').disabled=$('share').disabled=true;
  try{
    const value=await post(forStudio?'approve-astudio':'approve',{review,masked,approved:true});
    if(seq!==generation||!$('confirm').checked||grant){await post('revoke',value);return;}
    grant=value;
    $('manualKey').hidden=forStudio;
    $('key').value=forStudio?'':grant.grant;
    $('grant').hidden=false;
    $('notice').textContent=forStudio
      ? 'In AStudio, choose @researchvault-privacy and ask it to edit the approved fictional note. Then check for the reply here.'
      : 'One local MCP exchange approved. No network upload.';
  }catch(e){$('notice').textContent=e.message;}
  finally{restoreButtons();}
}
$('astudio').onclick=()=>handoff(true);
$('share').onclick=()=>handoff(false);
$('revoke').onclick=()=>{revoke();$('notice').textContent='Access withdrawn.';};
$('collect').onclick=async()=>{
  const previous=grant;
  try{
    const value=await post('collect',previous);
    if(grant!==previous)return;
    if(value.edit===null){$('notice').textContent='No reply yet.';return;}
    detach();setEdit(value.edit,'MCP client');$('cloudStatus').hidden=true;$('notice').textContent='Edit received. Review it below.';
  }catch{if(grant===previous){detach();$('notice').textContent='Grant expired or unavailable.';}}
};
function cloudStatus(text,warning=false){
  $('cloudStatus').hidden=false;
  $('cloudStatus').classList.toggle('warning',warning);
  $('cloudStatus').textContent=text;
}
function setEdit(text,origin){
  $('diff').hidden=true;clearResult();$('edit').value=text;$('editOrigin').textContent=origin;
  $('edit').style.height='auto';
  $('edit').rows=Math.min(14,Math.max(4,Math.ceil(text.length/48)+1));
}
$('edit').oninput=()=>{$('diff').hidden=true;$('cloudStatus').hidden=true;clearResult();$('editOrigin').textContent='Manually edited';};
$('cloud').onclick=async()=>{
  if(!review || cloudPending || !$('confirm').checked)return;
  if(choices.some(c=>!c.active && masked.includes(c.match.text))){
    cloudStatus('Review the unchecked details. Mask all detected identifiers before a cloud edit.',true);
    return;
  }
  const seq=generation;
  cloudPending=true;restoreButtons();
  try{
    const preview=await post('cloud-preview',{review,masked});
    if(seq!==generation||!$('confirm').checked){
      await post('cloud-cancel',{ticket:preview.ticket});return;
    }
    cloudTicket=preview.ticket;
    $('destination').textContent=preview.provider+' · '+preview.model;
    $('outgoing').textContent=preview.prompt;
    $('preview').showModal();$('preview').scrollTop=0;
  }catch(e){if(seq===generation)cloudStatus(e.message,true);}
  finally{cloudPending=false;restoreButtons();}
};
$('cancelCloud').onclick=()=>$('preview').close();
$('preview').onclose=()=>{
  $('outgoing').textContent='';
  if(!cloudTicket)return;
  const ticket=cloudTicket;cloudTicket=null;
  post('cloud-cancel',{ticket}).catch(()=>{});
  cloudStatus('Cancelled. No cloud request was sent.');
};
$('sendCloud').onclick=async()=>{
  if(!cloudTicket||!$('confirm').checked||cloudPending||!review)return;
  const ticket=cloudTicket,seq=generation,previous=$('edit').value;
  cloudTicket=null;$('preview').close();
  cloudPending=true;restoreButtons();clearResult();
  $('notice').textContent='';$('diff').hidden=true;
  $('confirm').checked=false;restoreButtons();
  $('edit').readOnly=true;$('simulate').disabled=true;$('restore').disabled=true;
  cloudStatus('Sending the approved masked copy through MCP. Waiting for OpenAI…');
  try{
    const r=await post('cloud-send',{ticket,masked,approved:true});
    if(seq!==generation || previous!==$('edit').value)return;
    setEdit(r.edit,'Live · '+r.model);
    const spans=$('spans');
    spans.replaceChildren();
    for(const [kind,text] of r.changes){
      const tag=document.createElement(['ins','del'].includes(kind)?kind:'span');
      tag.textContent=text;spans.append(tag);
    }
    $('diff').hidden=r.edit===masked;
    cloudStatus('OpenAI replied in '+r.seconds+' s. '+(r.edit===masked?'No wording changed.':'Check the wording, then restore locally.'));
    $('cloudStatus').scrollIntoView({block:'start',behavior:'smooth'});
  }catch(e){if(seq===generation)cloudStatus(e.message,true);}
  finally{
    cloudPending=false;restoreButtons();
    $('edit').readOnly=false;$('simulate').disabled=false;$('restore').disabled=false;
  }
};
$('simulate').onclick=()=>{
  clearResult();
  $('cloudStatus').hidden=true;setEdit(masked.replace('visited','attended').replace('At the time of the follow-up visit two weeks later, she reported that the cough she had been experiencing had completely resolved.', 'At follow-up two weeks later, she reported that her cough had resolved.').replace('Contact ','Please contact ').replace('Follow-up in','Review in').replace('复诊，','复诊时，'),'Local simulation');
  $('notice').textContent='Local example only. No cloud service contacted.';
};
$('restore').onclick=async()=>{
  clearResult();const edit=$('edit').value,seq=generation;
  try{
    const r=await post('restore',{edit,review,masked});
    if(seq!==generation||edit!==$('edit').value)return;
    $('restored').textContent=r.text;$('result').hidden=false;
    $('result').scrollIntoView({block:'nearest',behavior:'smooth'});
  }catch{$('error').textContent='Restoration blocked. Check tokens, their order and lines, numbers and clinical wording against the masked copy.';}
};
$('download').onclick=()=>download('private-review.txt',$('restored').textContent);
function passDialog(blob){
  toOpen=blob;
  $('passlabel').textContent=blob?'Open encrypted review':'Save encrypted review';
  $('proceed').textContent=blob?'Open':'Save';
  $('passerr').textContent='';$('password').showModal();
}
$('save').onclick=()=>passDialog(null);
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];$('file').value='';
  if(!file)return;
  if(!file.size||file.size>400000){$('status').textContent='Invalid review file.';return;}
  passDialog(await file.text());
};
$('cancel').onclick=()=>$('password').close();
$('password').onclose=()=>{$('pass').value='';toOpen=null;};
$('passform').onsubmit=async e=>{
  e.preventDefault();$('proceed').disabled=true;
  const password=$('pass').value;
  try{
    if(toOpen){
      const opened=await post('unlock',{blob:toOpen,password});
      if(!$('password').open)return;
      change();$('source').value=opened.note;$('sample').selectedIndex=-1;
      choices=opened.matches.map(match=>({match,active:true}));
      $('status').textContent='Saved mapping · Check before sharing';renderChoices();await preview(opened.revision);
    }else{
      const sealed=await post('save',{review,masked,password});
      if(!$('password').open)return;
      download('private-'+review.revision+'.rvault',sealed.blob);
    }
    $('password').close();
  }catch{$('passerr').textContent='Check your passphrase and review file.';}
  finally{$('proceed').disabled=false;}
};
$('source').value=samples[0];scan();
