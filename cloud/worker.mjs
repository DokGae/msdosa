import samples from './photos.txt'

const sampleFiles = new Set(samples.trim().split(/\r?\n/))
const encoder = new TextEncoder()
const sessionLife = 14400
const mediaPath = /^\/media\/[0-9a-f]{64}\.webp$/
const hex = bytes => [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)))
const hash = async data => hex(await crypto.subtle.digest('SHA-256',typeof data==='string'?encoder.encode(data):data))
const equal = (a,b) => typeof a==='string' && /^[a-f0-9]{64}$/.test(a) && crypto.subtle.timingSafeEqual(encoder.encode(a),encoder.encode(b))
const headers = {
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer',
  'Cache-Control':'no-store',
  'Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"
}
const json = (data,status=200,extra={}) => Response.json(data,{status,headers:{...headers,...extra}})
function check(ok,status=400,message='입력 자료를 확인해 주세요.'){
  if(!ok)throw json({error:message},status)
}
function sql(env,text,...params){
  return env.DB.prepare(text).bind(...params)
}
async function payload(req,limit){
  const len=Number(req.headers.get('Content-Length'))
  check(Number.isSafeInteger(len)&&len>0&&len<=limit,413,'파일 또는 요청 용량을 확인해 주세요.')
  const data=await req.arrayBuffer()
  check(data.byteLength===len,400)
  return data
}
async function body(req,limit){
  try{return JSON.parse(new TextDecoder().decode(await payload(req,limit)))}
  catch(error){if(error instanceof Response)throw error;throw json({error:'잘못된 JSON입니다.'},400)}
}
function credential(env){
  // The Worker secret contains a password verifier, not the plaintext password.
  const value=env.MSD_OWNER
  if(!value||!/^[a-zA-Z0-9_.-]{3,64}:[a-f0-9]{64}$/.test(value))return null
  const [user,digest]=value.split(':')
  return {user,digest}
}
function cookie(token,age){
  return {'Set-Cookie':'__Host-msd='+token+'; Max-Age='+age+'; Path=/; HttpOnly; Secure; SameSite=Strict'}
}
async function session(req,env){
  const owner=credential(env)
  const token=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-msd=([a-f0-9]{64})(?:;|$)/)?.[1]
  if(!owner||!token)return null
  return sql(env,'SELECT id,csrf FROM msd_sessions WHERE id=? AND expires>unixepoch() AND credential=?',
    await hash(token),await hash(env.MSD_OWNER)).first()
}
async function login(req,env,data){
  const owner=credential(env)
  check(owner,403,'관리자 설정이 필요합니다.')
  const ip=await hash(req.headers.get('CF-Connecting-IP')||'local')
  const attempt=await sql(env,`INSERT INTO msd_attempts(id,attempts,expires) VALUES(?,1,unixepoch()+300)
    ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN expires<=unixepoch() THEN 1 ELSE attempts+1 END,
    expires=CASE WHEN expires<=unixepoch() THEN unixepoch()+300 ELSE expires END RETURNING attempts`,ip).first()
  check(attempt.attempts<=5,429,'로그인 시도가 많습니다. 5분 후 다시 시도하세요.')
  const password=typeof data.password==='string'?data.password:''
  const digest=await hash(password)
  const length=Array.from(password).length
  check(length>=6&&length<=128&&equal(digest,owner.digest)&&data.username===owner.user,401,'아이디와 비밀번호를 확인하세요.')
  const id=random(),csrf=random()
  await env.DB.batch([
    sql(env,'DELETE FROM msd_attempts WHERE id=? OR expires<=unixepoch()',ip),
    sql(env,'DELETE FROM msd_sessions WHERE expires<=unixepoch()'),
    sql(env,'INSERT INTO msd_sessions VALUES(?,?,unixepoch()+?,?)',await hash(id),csrf,sessionLife,await hash(env.MSD_OWNER))
  ])
  return json({csrf},200,cookie(id,sessionLife))
}
async function upload(req,env){
  check(req.headers.get('Content-Type')==='image/webp',415)
  const bytes=await payload(req,8*1024*1024)
  const data=new DataView(bytes)
  const tag=i=>String.fromCharCode(...new Uint8Array(bytes,i,4))
  check(bytes.byteLength>=20 && tag(0)==='RIFF' && data.getUint32(4,true)===bytes.byteLength-8 &&
    tag(8)==='WEBP' && ['VP8 ','VP8L','VP8X'].includes(tag(12)),400,'WebP 사진을 확인해 주세요.')
  const path='/media/'+await hash(bytes)+'.webp'
  await env.PHOTOS.put(path.slice(1),bytes,{httpMetadata:{contentType:'image/webp'}})
  return json({path})
}
async function save(env,input,importing){
  const {version,items,brands}=input
  check(Number.isSafeInteger(version)&&version>=0&&(!importing||version===0),409,'가져오기는 최초 한 번만 가능합니다.')
  check(Array.isArray(brands)&&Array.isArray(items))
  const keys=new Set(),ids=new Set(),files=new Set()
  const validText=(s,limit)=>typeof s==='string'&&s.trim()&&s.length<=limit
  const list=brands.map(b=>{
    check(b&&typeof b.id==='string'&&/^[a-z0-9-]{1,80}$/.test(b.id)&&!keys.has(b.id)&&validText(b.name,60))
    keys.add(b.id)
    return {id:b.id,name:b.name}
  })
  const rows=items.map(x=>{
    check(x&&Number.isSafeInteger(x.id)&&x.id>=0&&!ids.has(x.id)&&Number.isSafeInteger(x.price)&&x.price>0)
    ids.add(x.id)
    check(validText(x.name,300)&&validText(x.note,50000)&&typeof x.sold==='boolean'&&
      (x.certified===undefined||typeof x.certified==='boolean'))
    check(Array.isArray(x.brandIds)&&x.brandIds.every(id=>keys.has(id)))
    check(Array.isArray(x.pics)&&x.pics.length>0)
    for(const src of x.pics){
      if(sampleFiles.has(src))continue
      check(typeof src==='string'&&mediaPath.test(src))
      files.add(src)
    }
    return {id:x.id,name:x.name,price:x.price,note:x.note,sold:x.sold,certified:!!x.certified,
      brandIds:x.brandIds,pics:x.pics,...(typeof x.cat==='string'?{cat:x.cat}:{})}
  })
  const previous=await sql(env,'SELECT version,data FROM msd_catalog WHERE id=1').first()
  const stale='다른 창에서 자료를 변경했습니다. 새로고침해 주세요.'
  check(previous.version===version,409,stale)
  const old=new Set((JSON.parse(previous.data).items||[]).flatMap(x=>x.pics))
  for(const path of files){
    if(!old.has(path))check(await env.PHOTOS.head(path.slice(1)),400,'저장할 사진을 찾지 못했습니다.')
  }
  const result={items:rows,brands:list}
  const serialized=JSON.stringify(result)
  check(encoder.encode(serialized).length<=1500000,413,'상품 정보의 저장 한도를 초과했습니다.')
  const update=await sql(env,'UPDATE msd_catalog SET version=version+1,data=? WHERE id=1 AND version=?',serialized,version).run()
  check(update.meta.changes===1,409,stale)
  return json({...result,version:version+1})
}
async function api(req,env,url){
  const path=url.pathname
  if(req.method==='GET'){
    if(path==='/api/catalog'){
      const row=await sql(env,'SELECT version,data FROM msd_catalog WHERE id=1').first()
      return json({version:row.version,...JSON.parse(row.data)})
    }
    if(path==='/api/contact')return json(await sql(env,'SELECT url FROM msd_contact WHERE id=1').first())
    if(path==='/api/session')return json({ready:!!credential(env),csrf:(await session(req,env))?.csrf||null,storage:'r2'})
    check(false,404,'경로 없음')
  }
  check(req.method==='POST',405)
  check(req.headers.get('Origin')===url.origin,403,'요청 출처를 확인해 주세요.')
  if(path!=='/api/upload')check(req.headers.get('Content-Type')==='application/json',415)
  if(path==='/api/login')return login(req,env,await body(req,4096)||{})
  const user=await session(req,env)
  check(user,401,'다시 로그인해 주세요.')
  check(equal(req.headers.get('X-CSRF-Token'),user.csrf),403,'새로고침 후 다시 시도해 주세요.')
  if(path==='/api/logout'){
    await sql(env,'DELETE FROM msd_sessions WHERE id=?',user.id).run()
    return json({},200,cookie('',0))
  }
  if(path==='/api/upload')return upload(req,env)
  const data=await body(req,1600000)
  check(data&&typeof data==='object')
  if(path==='/api/contact'){
    check(typeof data.url==='string'&&typeof data.original==='string'&&data.url.length<=512&&
      (!data.url||/^https:\/\/open\.kakao\.com\/o\/[A-Za-z0-9_-]+\/?(?:[?][A-Za-z0-9&=_%.+-]+)?$/.test(data.url)),
      400,'카카오톡 오픈채팅 초대 주소를 확인해 주세요.')
    const updated=await sql(env,'UPDATE msd_contact SET url=? WHERE id=1 AND url=?',data.url,data.original).run()
    check(updated.meta.changes===1,409,'다른 창에서 주소가 변경되었습니다.')
    return json({url:data.url})
  }
  if(path==='/api/catalog'||path==='/api/import')return save(env,data,path==='/api/import')
  check(false,404,'경로 없음')
}
export default {
  async fetch(req,env){
    try{
      const url=new URL(req.url)
      if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname)){
        url.protocol='https:'
        return Response.redirect(url.href,308)
      }
      if(url.pathname.startsWith('/api/'))return await api(req,env,url)
      check(['GET','HEAD'].includes(req.method),405)
      if(mediaPath.test(url.pathname)){
        const row=await sql(env,'SELECT 1 AS published FROM msd_catalog WHERE id=1 AND instr(data,?)>0',JSON.stringify(url.pathname)).first()
        check(row,404,'사진 없음')
        const photo=await env.PHOTOS.get(url.pathname.slice(1))
        check(photo,404,'사진 없음')
        return new Response(req.method==='HEAD'?null:photo.body,{headers:{...headers,'Content-Type':'image/webp'}})
      }
      if(url.pathname==='/admin'||url.pathname==='/')url.pathname='/index.html'
      const asset=await env.ASSETS.fetch(new Request(url,req))
      const response=new Response(asset.body,asset)
      for(const [key,value] of Object.entries(headers))response.headers.set(key,value)
      if(url.pathname!=='/index.html')response.headers.set('Cache-Control',/\.(js|css)$/.test(url.pathname)?'no-cache':'public,max-age=3600')
      return response
    }catch(error){
      if(error instanceof Response)return error
      return json({error:'서버에서 요청을 처리하지 못했습니다.'},500)
    }
  }
}
