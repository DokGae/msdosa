const adminPage=location.pathname==='/admin'
let csrfToken='',catalogVersion=0,remotePhotos=false
const originalItems=[]
async function api(path,body){
 const options=body?{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrfToken},body:JSON.stringify(body)}:{}
 const response=await fetch('/api/'+path,options)
 const data=await response.json()
 if(!response.ok){
  if(response.status===401&&path!=='login')location.replace('/admin')
  throw new Error(data.error||'요청을 처리하지 못했습니다.')
 }
 return data
}
function applyCatalog(data){
 catalogVersion=data.version
 items=data.items??originalItems.slice()
 brands=data.brands??defaultBrands
}
async function encodePicture(src){
 const blob=photoBlobs.get(src)||src
 if(!(blob instanceof Blob))return src
 if(remotePhotos){
  const response=await fetch('/api/upload',{method:'POST',body:blob,headers:{'Content-Type':'image/webp','X-CSRF-Token':csrfToken}})
  if(response.status===401)location.replace('/admin')
  if(!response.ok)throw new Error('사진을 저장하지 못했습니다. WebP 사진 한 장은 8MB 이하여야 합니다.')
  return (await response.json()).path
 }
 return new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result)
  reader.onerror=()=>reject(new Error('사진을 읽지 못했습니다.'))
  reader.readAsDataURL(blob)
 })
}
async function saveCatalog(products,list,importing=false){
 const version=catalogVersion
 const rows=await Promise.all(products.map(async x=>({...x,pics:await Promise.all(x.pics.map(encodePicture))})))
 applyCatalog(await api(importing?'import':'catalog',{version,items:rows,brands:list}))
}

// 기존 데이터베이스를 업그레이드하거나 쓰지 않고 원본 Blob을 읽는다.
function legacyCatalog(){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('mising-dosa-catalog')
  open.onupgradeneeded=()=>open.transaction.abort()
  open.onerror=()=>reject(new Error('현재 브라우저에 가져올 자료가 없습니다.'))
  open.onsuccess=()=>{
   const db=open.result
   const stores=['products']
   if(db.objectStoreNames.contains('settings'))stores.push('settings')
   const tx=db.transaction(stores,'readonly')
   const rows=tx.objectStore('products').getAll()
   const settings=stores.length>1?tx.objectStore('settings').get('brands'):null
   tx.onabort=()=>{db.close();reject(new Error('기존 자료를 읽지 못했습니다.'))}
   tx.oncomplete=()=>{
    db.close()
    const list=settings?.result?.list??defaultBrands
    const merged=new Map(originalItems.map(x=>[x.id,x]))
    for(const row of rows.result){
     if(row.deleted)merged.delete(row.id)
     else merged.set(row.id,row)
    }
    const products=[...merged.values()].sort((a,b)=>a.id<9&&b.id<9?a.id-b.id:b.id-a.id).map(x=>({
     ...x,brandIds:(x.brandIds??(x.id<9?['singer']:[])).filter(id=>list.some(b=>b.id===id))
    }))
    if(!rows.result.length&&JSON.stringify(list)===JSON.stringify(defaultBrands))return reject(new Error('가져올 변경 사항이 없습니다.'))
    resolve({products,list})
   }
  }
 })
}
async function importLocal(){
 const status=$('.notice-save')
 try{
  const {products,list}=await legacyCatalog()
  modal(`<h2>기존 자료 가져오기</h2><p>기본 상품을 포함해 상품 ${products.length}개와 브랜드 ${list.length}개를 현재 사이트에 저장합니다. 삭제한 예시 상품도 반영됩니다.</p><p>브라우저 원본은 그대로 남습니다. 서버에 처음 저장하기 전에 한 번만 가능합니다.</p><button id="import-confirm" class="primary">가져오기</button><button onclick="dialog.close()">취소</button>`)
  $('#import-confirm').onclick=async e=>{
   e.target.disabled=true
   try{
    await saveCatalog(products,list,true)
    dialog.close()
    adminNotice='기존 자료를 가져왔습니다.'
    admin()
   }catch(err){dialog.close();status.textContent=storageMessage(err)}
  }
 }catch(err){status.textContent=storageMessage(err)}
}
function login(ready){
 main.innerHTML=`<form class="owner-login">
 <img src="/brand/mising-dosa-character.png" alt="미싱도사">
 <h1>관리자 로그인</h1>
 <label>아이디<input name="username" autocomplete="username" autocapitalize="none" required></label>
 <label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
 <div role="alert">${ready?'':'관리자 설정이 필요합니다.'}</div>
 <button class="primary" ${ready?'':'disabled'}>로그인</button>
 <a href="/">매장으로 돌아가기</a></form>`
 const form=$('.owner-login')
 form.onsubmit=async e=>{
  e.preventDefault()
  const button=form.querySelector('button')
  button.disabled=true
  try{
   await api('login',Object.fromEntries(new FormData(form)))
   location.replace('/admin')
  }catch(err){
   form.elements.password.value=''
   form.querySelector('[role=alert]').textContent=err.message
   button.disabled=false
  }
 }
}
async function startStore(){
 originalItems.push(...items)
 try{
  if(adminPage){
   for(const el of document.querySelectorAll('header,nav,.notice'))el.remove()
   document.title='미싱도사 | 관리자'
   const session=await api('session')
   remotePhotos=session.storage==='r2'
   if(!session.csrf)return login(session.ready)
   csrfToken=session.csrf
   main.insertAdjacentHTML('beforebegin','<div class="owner-tools"><a href="#admin">상품 관리</a><a href="/">매장 보기</a><button id="logout">로그아웃</button></div>')
   $('#logout').onclick=async()=>{
    try{await api('logout',{});location.replace('/admin')}
    catch(err){modal('<p>'+esc(err.message)+'</p>')}
   }
   window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
   window.addEventListener('focus',async()=>{
    try{if((await api('session')).csrf!==csrfToken)location.replace('/admin')}catch{}
   })
  }
  applyCatalog(await api('catalog'))
  onhashchange=render
  render()
 }catch(err){
  main.innerHTML='<div class="wrap"><h2>상품 정보를 불러오지 못했습니다.</h2><button class="primary" onclick="location.reload()">다시 시도</button></div>'
 }
}
