// Local backend milestone. It uses a separate SQLite database and does not contact external systems.
const { createServer } = require('node:http');
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, scryptSync, timingSafeEqual, createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { phases } = require('./catalog.js');

const hash = value => createHash('sha256').update(value).digest('hex');
const assets = new Map([['/',['index.html','text/html']],['/style.css',['style.css','text/css']],['/app.js',['app.js','text/javascript']],['/catalog.js',['catalog.js','text/javascript']],['/locale.html',['locale.html','text/html']],['/locale.js',['locale.js','text/javascript']],['/supabase.html',['supabase.html','text/html']],['/area-structure.js',['area-structure.js','text/javascript']],['/private-area.css',['private-area.css','text/css']],['/demo.html',['demo.html','text/html']],['/supabase-config.js',['supabase-config.js','text/javascript']],['/supabase-api.js',['supabase-api.js','text/javascript']],['/supabase-dashboard.js',['supabase-dashboard.js','text/javascript']]]);
const failure = (status, message) => Object.assign(new Error(message), {status});
const reply = (res,status,value,headers={}) => {
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers});
  res.end(JSON.stringify(value));
};
async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw failure(415,'Richiesto JSON');
  let size=0;
  const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>8192) throw failure(413,'Richiesta troppo grande');
    chunks.push(chunk);
  }
  try {
    const data=JSON.parse(Buffer.concat(chunks));
    if(!data || Array.isArray(data) || typeof data!=='object') throw new Error();
    return data;
  } catch {throw failure(400,'JSON non valido');}
}
function createApp(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, salt TEXT NOT NULL, secret BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS companies (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS memberships (
      company INTEGER REFERENCES companies(id), email TEXT REFERENCES users(email),
      role TEXT NOT NULL CHECK(role IN ('admin','coach','client')), PRIMARY KEY(company,email)
    );
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY,email TEXT NOT NULL REFERENCES users(email),expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY,company INTEGER NOT NULL REFERENCES companies(id),name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS coaching (
      company INTEGER, email TEXT, phase INTEGER NOT NULL DEFAULT 0 CHECK(phase BETWEEN 0 AND 6),
      submitted INTEGER NOT NULL DEFAULT 0 CHECK(submitted IN (0,1)),
      PRIMARY KEY(company,email), FOREIGN KEY(company,email) REFERENCES memberships(company,email)
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, company INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
      subject TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const sql = (statement,...args) => db.prepare(statement).run(...args);
  const one = (statement,...args) => db.prepare(statement).get(...args);
  const all = (statement,...args) => db.prepare(statement).all(...args);
  function transaction(action) {
    db.exec('BEGIN IMMEDIATE');
    try {const result=action();db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function seed(email,password,role,company=1) {
    if(!['admin','coach','client'].includes(role) || !Number.isSafeInteger(company) || company<1 ||
      !/^[^\s@]+@example\.test$/.test(email) || password.length<12) throw new Error('Usa un indirizzo @example.test e almeno 12 caratteri');
    const salt=randomBytes(16).toString('hex');
    transaction(()=>{
      sql('INSERT OR IGNORE INTO companies VALUES (?,?)',company,'Società demo '+company);
      if(!one('SELECT 1 FROM users WHERE email=?',email)) sql('INSERT INTO users VALUES (?,?,?)',email,salt,scryptSync(password,salt,64));
      sql('INSERT INTO memberships VALUES (?,?,?)',company,email,role);
      if(role==='client') sql('INSERT INTO coaching(company,email) VALUES (?,?)',company,email);
    });
  }
  const attempts=new Map();
  const handle=async (req,res)=>{
    try {
      const path = new URL(req.url,'http://127.0.0.1').pathname;
      if(req.method==='GET' && assets.has(path)) {
        const [file,type]=assets.get(path);
        res.writeHead(200,{'content-type':type+'; charset=utf-8','content-security-policy':"default-src 'self'; connect-src 'self' https://bpnpqopqmlrjewwunonw.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'x-content-type-options':'nosniff'});
        return res.end(readFileSync(resolve(__dirname,file)));
      }
      if(!path.startsWith('/api/')) throw failure(404,'Pagina non trovata');
      const method=req.method;
      if(method!=='GET' && req.headers.origin && req.headers.origin!=='http://'+req.headers.host) throw failure(403,'Origine non autorizzata');
      const cookie=/(?:^|;\s*)nocanty=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
      if(path==='/api/login' && method==='POST'){
        const ip=req.socket.remoteAddress;
        const now=Date.now();
        const previous=attempts.get(ip);
        const rate=previous?.until>now?previous:{until:now+60000,count:0};
        attempts.set(ip,rate);
        if(++rate.count>8) throw failure(429,'Troppi tentativi');
        const input=await body(req);
        if(typeof input.email!=='string'||typeof input.password!=='string'||input.password.length>256) throw failure(400,'Credenziali non valide');
        const user=one('SELECT * FROM users WHERE email=?',input.email);
        const key=scryptSync(input.password,user?.salt??'local-placeholder',64);
        if(!timingSafeEqual(key,user ? Buffer.from(user.secret) : Buffer.alloc(64))||!user) throw failure(401,'Credenziali non valide');
        const token=randomBytes(32).toString('hex');
        sql('DELETE FROM sessions WHERE expires<=? OR token=?',now,cookie?hash(cookie):'');
        sql('INSERT INTO sessions VALUES (?,?,?)',hash(token),user.email,now+3600000);
        return reply(res,200,{email:user.email},{'set-cookie':'nocanty='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600'});
      }
      const session=cookie&&one('SELECT email FROM sessions WHERE token=? AND expires>?',hash(cookie),Date.now());
      if(!session) throw failure(401,'Sessione richiesta');
      if(path==='/api/logout' && method==='POST'){
        sql('DELETE FROM sessions WHERE token=?',hash(cookie));
        return reply(res,200,{ok:true},{'set-cookie':'nocanty=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'});
      }
      if(path==='/api/session' && method==='GET'){
        return reply(res,200,{email:session.email,companies:all('SELECT companies.id,name,role FROM memberships JOIN companies ON company=companies.id WHERE email=? ORDER BY id',session.email)});
      }
      const route=/^\/api\/companies\/(\d+)\/(contacts|coaching)(?:\/(submit|approve))?$/.exec(path);
      if(!route) throw failure(404,'Risorsa non trovata');
      const [,id,resource,action]=route;
      const company=Number(id);
      const membership=one('SELECT role FROM memberships WHERE company=? AND email=?',company,session.email);
      if(!membership) throw failure(404,'Risorsa non trovata');
      const admin=membership.role==='admin';
      if(resource==='contacts' && !action){
        if(!admin) throw failure(403,'Permesso richiesto');
        if(method==='GET') return reply(res,200,all('SELECT id,name FROM contacts WHERE company=? ORDER BY id',company));
        if(method==='POST'){
          const input=await body(req);
          const name=typeof input.name==='string'?input.name.trim():'';
          if(!name||name.length>120) throw failure(400,'Nome non valido');
          const contact=transaction(()=>{
            const {lastInsertRowid:id}=sql('INSERT INTO contacts(company,name) VALUES (?,?)',company,name);
            sql('INSERT INTO audit(company,actor,action,subject) VALUES (?,?,?,?)',company,session.email,'contact.create',String(id));
            return {id,name};
          });
          return reply(res,201,contact);
        }
      }
      if(resource==='coaching'){
        if(method==='GET'&&!action){
          const records=admin?all('SELECT email,phase,submitted FROM coaching WHERE company=?',company):
            all('SELECT email,phase,submitted FROM coaching WHERE company=? AND email=?',company,session.email);
          return reply(res,200,{phases,records});
        }
        if(method==='POST'&&action){
          const input=await body(req);
          if(!Number.isInteger(input.phase)||input.phase<0||input.phase>=phases.length) throw failure(400,'Fase non valida');
          if((action==='approve'&&!admin)||(action==='submit'&&membership.role!=='client')) throw failure(403,'Permesso richiesto');
          const email=action==='approve'?input.email:session.email;
          if(typeof email!=='string') throw failure(400,'Indirizzo richiesto');
          transaction(()=>{
            const approve=action==='approve';
            const result=sql('UPDATE coaching SET phase=phase+?, submitted=? WHERE company=? AND email=? AND phase=? AND submitted=?',approve?1:0,approve?0:1,company,email,input.phase,approve?1:0);
            if(!result.changes) throw failure(409,'Transizione non disponibile');
            sql('INSERT INTO audit(company,actor,action,subject) VALUES (?,?,?,?)',company,session.email,'coaching.'+action,email);
          });
          return reply(res,200,{ok:true});
        }
      }
      throw failure(405,'Metodo non consentito');
    } catch(error) {
      if(!res.headersSent) reply(res,error.status||500,{error:error.status?error.message:'Errore locale'});
      if(!error.status) console.error(error);
    }
  };
  const server=createServer(handle);
  server.on('close',()=>db.close());
  return {server,seed,handle,close:()=>db.close()};
}
if(require.main===module){
  const {server,seed}=createApp(process.env.NOCANTY_DB||'nocanty-demo.sqlite');
  if(process.argv[2]==='seed'){
    const [, , ,email,role,company] = process.argv;
    seed(email||'',readFileSync(0,'utf8').trimEnd(),role,Number(company||1));
  } else {
    const port=Number(process.env.NOCANTY_PORT||4173);
    server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
  }
}
module.exports={createApp};
