import {createTestHarness} from 'wrangler'
import {readFileSync} from 'node:fs'
import {randomBytes,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const password=randomBytes(32).toString('base64url')
const server=createTestHarness({workers:[{configPath:'./wrangler.local.jsonc',secrets:{MSD_OWNER:'tester:'+createHash('sha256').update(password).digest('hex')}}]})
try{
 const {url}=await server.listen()
 const {DB}=await server.getWorker().getEnv()
 for(const q of readFileSync('migrations/0001_store.sql','utf8').split(';'))if(q.trim())await DB.prepare(q).run()
 const get=path=>server.fetch(path)
 const auth={Origin:url.origin,'Content-Type':'application/json'}
 const post=(path,data={},headers={})=>server.fetch('/api/'+path,{method:'POST',headers:{...auth,...headers},body:data instanceof Buffer?data:JSON.stringify(data)})
 for(const path of ['/','/admin','/style.css','/app.js','/photos/0-0.jpg','/api/catalog','/api/session','/api/contact'])assert.equal((await get(path)).status,200,path)
 for(const path of ['/server.py','/README.md','/.dev.vars','/cloud/worker.mjs','/wrangler.jsonc','/screens/','/shop.sqlite3'])assert.equal((await get(path)).status,404,path)
 assert.equal((await post('catalog')).status,401)
 assert.equal((await post('upload')).status,401)
 const login=await post('login',{username:'tester',password})
 assert.equal(login.status,200)
 const cookie=login.headers.get('set-cookie')
 assert.ok(cookie.includes('HttpOnly')&&cookie.includes('Secure')&&cookie.includes('SameSite=Strict'))
 auth.Cookie=cookie.split(';')[0]
 assert.equal((await post('catalog')).status,403)
 auth['X-CSRF-Token']=(await login.json()).csrf
 assert.equal((await post('contact',{}, {Origin:'https://example.org'})).status,403)
 const photo=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64')
 const upload=await post('upload',photo,{'Content-Type':'image/webp'})
 assert.equal(upload.status,200)
 const {path}=await upload.json()
 assert.equal((await get(path)).status,404)
 const data={version:0,brands:[{id:'test',name:'검증'}],items:[{id:10,name:'시안',price:100,sold:false,certified:true,brandIds:['test'],pics:[path],note:'설명'}]}
 const saved=await post('catalog',data)
 assert.equal(saved.status,200)
 assert.equal((await post('catalog',data)).status,409)
 assert.equal((await post('import',data)).status,409)
 assert.deepEqual(await (await get('/api/catalog')).json(),{...data,version:1})
 assert.deepEqual(Buffer.from(await (await get(path)).arrayBuffer()),photo)
 assert.equal((await post('contact',{original:'',url:'https://example.org/'})).status,400)
 assert.equal((await post('contact',{original:'',url:'https://open.kakao.com/o/TestOnly'})).status,200)
 assert.equal((await post('catalog',{version:1,items:[],brands:[]})).status,200)
 assert.equal((await get(path)).status,404)
 assert.equal((await post('logout')).status,200)
 assert.equal((await post('catalog')).status,401)
 for(let i=0;i<5;i++)assert.equal((await post('login',{})).status,401)
 assert.equal((await post('login',{})).status,429)
 console.log('Worker static assets, API, D1, R2, auth, CSRF, version conflicts and rate limits passed')
}finally{await server.close()}

// Each test owns an ephemeral database and random verifier. No account is provisioned remotely.
for(const size of [5,6,128,129]){
 const value=String.fromCodePoint(0x1f600+randomBytes(1)[0]%50).repeat(size)
 const isolated=createTestHarness({workers:[{configPath:'./wrangler.local.jsonc',secrets:{MSD_OWNER:'tester:'+createHash('sha256').update(value).digest('hex')}}]})
 try{
  const {url}=await isolated.listen()
  const {DB}=await isolated.getWorker().getEnv()
  for(const q of readFileSync('migrations/0001_store.sql','utf8').split(';'))if(q.trim())await DB.prepare(q).run()
  const result=await isolated.fetch('/api/login',{method:'POST',headers:{Origin:url.origin,'Content-Type':'application/json'},body:JSON.stringify({username:'tester',password:value})})
  assert.equal(result.status,size>=6&&size<=128?200:401)
 }finally{await isolated.close()}
}
console.log('Unicode password boundaries passed')
