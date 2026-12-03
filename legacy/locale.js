const $ = selector => document.querySelector(selector);
const company = $('#company');
const content = $('#content');
const message = $('#message');
let session;
let renderVersion=0;
async function api(path, data) {
 const response=await fetch('/api/'+path,data===undefined?undefined:{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
 });
 const result=await response.json();
 if(!response.ok)throw Object.assign(new Error(result.error),{status:response.status});
 return result;
}
function element(tag,text) {
 const result=document.createElement(tag);
 result.textContent=text;
 return result;
}
function card(title) {
 const result=element('section','');
 result.className='card';
 result.append(element('h2',title));
 return result;
}
async function execute(action) {
 message.textContent='';
 try{await action();}
 catch(error){message.textContent=error.message;}
}
async function load() {
 const version=++renderVersion;
 const id=company.value;
 const member=session?.companies.find(value=>String(value.id)===id);
 content.replaceChildren();
 if(!member)return;
 const path='companies/'+id+'/';
 const admin=member.role==='admin';
 const [journey,contacts]=await Promise.all([api(path+'coaching'),admin?api(path+'contacts'):[]]);
 if(version!==renderVersion)return;
 const coaching=card('Business Coaching');
 if(!journey.records.length)coaching.append(element('p','Nessun percorso assegnato.'));
 for(const item of journey.records){
  const row=element('div','');row.className='row';
  row.append(element('span',item.email+' · '+(journey.phases[item.phase]??'Percorso completato')+
   (item.submitted?' · In attesa di approvazione':'')));
  if(item.phase<journey.phases.length && (admin ? item.submitted : member.role==='client'&&!item.submitted)){
   const button=element('button',admin?'Approva fase':'Invia in revisione');
   button.addEventListener('click',()=>execute(async()=>{
    await api(path+'coaching/'+(admin?'approve':'submit'),{email:item.email,phase:item.phase});
    await load();
   }));
   row.append(button);
  }
  coaching.append(row);
 }
 content.append(coaching);
 if(admin){
  const crm=card('Contatti CRM');
  for(const contact of contacts)crm.append(element('p',contact.name));
  const form=element('form','');
  const name=element('input','');name.required=true;name.maxLength=120;name.placeholder='Nome contatto demo';name.setAttribute('aria-label','Nome contatto demo');
  form.append(name,element('button','Aggiungi'));
  form.addEventListener('submit',event=>{
   event.preventDefault();
   execute(async()=>{await api(path+'contacts',{name:name.value});await load();});
  });
  crm.append(form);content.append(crm);
 }
}
async function refresh() {
 try{session=await api('session');}catch(error){if(error.status!==401)throw error;session=null;}
 $('#operations').hidden=!session;
 $('#login-panel').hidden=!!session;
 company.replaceChildren();
 for(const item of session?.companies??[]){
  const option=element('option',item.name+' · '+item.role);
  option.value=item.id;company.append(option);
 }
 await load();
}
$('#login').addEventListener('submit',event=>{
 event.preventDefault();
 execute(async()=>{
  await api('login',Object.fromEntries(new FormData(event.target)));
  event.target.reset();
  await refresh();
 });
});
$('#logout').addEventListener('click',()=>execute(async()=>{await api('logout',{});await refresh();}));
company.addEventListener('change',()=>execute(load));
execute(refresh);
