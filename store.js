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
async function saveCatalog(products,list){
 const version=catalogVersion
 const rows=await Promise.all(products.map(async x=>({...x,pics:await Promise.all(x.pics.map(encodePicture))})))
 applyCatalog(await api('catalog',{version,items:rows,brands:list}))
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
   main.insertAdjacentHTML('beforebegin',`
    <div class="owner-tools"><strong>미싱도사 관리</strong><a href="/">매장 보기</a><button id="logout">로그아웃</button></div>
    <div class="owner-nav" role="navigation" aria-label="관리 메뉴">
     <a href="#admin">판매</a><a href="#brand-admin">브랜드</a><a href="#settings">설정</a>
    </div>`)
   window.addEventListener('beforeunload',e=>{
    if(adminChanged()){e.preventDefault();e.returnValue=true}
   })
   $('#logout').onclick=async()=>{
    if(!allowAdminLeave())return
    try{await api('logout',{});adminChanged=()=>false;location.replace('/admin')}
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
