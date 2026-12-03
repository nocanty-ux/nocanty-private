const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { createApp } = require('./server');
const { modules, phases, clientModules } = require('./catalog');

test('Catalogo, percorso e accessi del prototipo', () => {
 assert.equal(new Set(modules.map(item=>item[0])).size,modules.length);
 for (const id of ['dashboard','iscritti','coaching','academy','contabilita','marketing','ia','corsi','meeting']) assert.ok(modules.some(item=>item[0]===id), id);
 assert.deepEqual(phases,['Il mercato ricco','La micronicchia','La soluzione','La struttura','Il metodo commerciale','La mentalità in azione']);
 assert.equal(clientModules.has('permessi'),false);
});

test('Sessioni, isolamento societario, CRM e sei approvazioni',async t=>{
 const {handle,seed,close}=createApp(':memory:');
 const password='solo-per-collaudo-123';
 for(const [email,role,company] of [
  ['admin@example.test','admin',1],['admin@example.test','admin',2],
  ['cliente@example.test','client',1],['altro@example.test','admin',2]
 ])seed(email,password,role,company);
 t.after(close);
 async function request(path, {cookie,data,origin,status=200}={}) {
  const req=Object.assign(Readable.from(data===undefined?[]:[Buffer.from(JSON.stringify(data))]),{
   url:path,method:data===undefined?'GET':'POST',socket:{remoteAddress:'127.0.0.1'},
   headers:{host:'127.0.0.1',cookie,origin,...(data!==undefined&&{'content-type':'application/json'})}
  });
  const res={
   writeHead(code,headers){this.headersSent=true;this.status=code;this.headers={get:key=>headers[key]};},
   end(value){this.value=value;},
   json(){return JSON.parse(this.value);}
  };
  await handle(req,res);
  assert.equal(res.status,status,path);
  return res;
 }
 async function login(email) {
  const res=await request('/api/login',{data:{email,password}});
  const cookie=res.headers.get('set-cookie');
  assert.match(cookie,/HttpOnly; SameSite=Strict/);
  return cookie.split(';')[0];
 }
 for(const page of ['/','/locale.html','/style.css','/app.js','/locale.js','/catalog.js'])await request(page);
 await request('/server.js',{status:404});
 await request('/api/session',{status:401});
 await request('/api/login',{data:{email:'admin@example.test',password:'errata'},status:401});
 const admin=await login('admin@example.test');
 const client=await login('cliente@example.test');
 const other=await login('altro@example.test');
 const root='/api/companies/1/';
 const journey=root+'coaching';
 const contact=root+'contacts';
 const email='cliente@example.test';
 const move=(operation,cookie,phase,status=200)=>request(journey+'/'+operation,{cookie,data:{email,phase},status});
 const current=async cookie=>(await (await request(journey,{cookie})).json()).records[0].phase;
 const companies=await (await request('/api/session',{cookie:admin})).json();
 assert.deepEqual(companies.companies.map(item=>item.id),[1,2]);
 await request(contact,{cookie:other,status:404});
 await request(contact,{cookie:client,status:403});
 await request('/api/companies/2/coaching',{cookie:client,status:404});
 await request(contact,{cookie:admin,data:{name:'Solo società uno'},origin:'https://example.test',status:403});
 await request(contact,{cookie:admin,data:{name:'Solo società uno'},status:201});
 assert.deepEqual(await (await request('/api/companies/2/contacts',{cookie:admin})).json(),[]);
 assert.equal((await (await request(contact,{cookie:admin})).json())[0].name,'Solo società uno');
 await move('approve',client,0,403);
 await move('approve',admin,0,409);
 await move('submit',client,1,409);
 for(let phase=0;phase<6;phase++){
  assert.equal(await current(client),phase);
  await move('submit',client,phase);
  await move('submit',client,phase,409);
  await move('approve',admin,phase);
  await move('approve',admin,phase,409);
 }
 assert.equal(await current(client),6);
 await move('submit',client,6,400);
 await request('/api/logout',{cookie:client,data:{}});
 await request('/api/session',{cookie:client,status:401});
});
