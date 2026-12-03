const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createNocantyApi}=require('./supabase-api');

test('La dashboard usa Auth e invia le operazioni con il token della sessione',async()=>{
 const expected=[
  ['/auth/v1/token?grant_type=password',{email:'client@example.test',password:'test'},undefined,{access_token:'test-token',user:{id:'client'}}],
  ['/rest/v1/rpc/nocanty_private_companies',{},'Bearer test-token',[{id:'a'}]],
  ['/rest/v1/rpc/nocanty_private_dashboard',{p_company:'a'},'Bearer test-token',{role:'client'}],
  ['/rest/v1/rpc/nocanty_private_add_contact',{p_company:'a',p_name:'Test'},'Bearer test-token','id'],
  ['/rest/v1/rpc/nocanty_private_advance',{p_company:'a',p_user:'client',p_stage:1,p_approve:false},'Bearer test-token',1],
  ['/auth/v1/logout?scope=local',{},'Bearer test-token',null]
 ];
 const api=createNocantyApi({url:'https://supabase.example.test',key:'public-key'},async(url, options)=>{
  const [path,body,auth,result]=expected.shift();
  assert.equal(url,'https://supabase.example.test'+path);
  assert.equal(options.headers.Authorization,auth);
  assert.equal(options.headers.apikey,'public-key');
  assert.deepEqual(JSON.parse(options.body),body);
  return {ok:true,json:async()=>result};
 });
 await assert.rejects(api.companies(),{status:401});
 assert.equal((await api.login('client@example.test','test')).id,'client');
 assert.equal((await api.companies())[0].id,'a');
 assert.equal((await api.dashboard('a')).role,'client');
 assert.equal(await api.addContact('a','Test'),'id');
 assert.equal(await api.advance('a',{user_id:'client',stage:1},false),1);
 await api.logout();
 await assert.rejects(api.companies(),{status:401});
 assert.equal(expected.length,0);
});
