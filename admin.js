// 사진 Blob은 상품 레코드에 포함한다. 한 번의 트랜잭션으로 교체하거나 제거한다.
let editorCleanup, adminNotice=''
const photoBlobs=new Map()
function previewURL(blob){
 const url=URL.createObjectURL(blob)
 photoBlobs.set(url,blob)
 return url
}
function releasePhoto(url){
 if(photoBlobs.delete(url)) URL.revokeObjectURL(url)
}
async function commitProduct(item,remove=false){
 const index=items.findIndex(v=>v.id===item.id)
 const next=items.slice()
 if(remove)next.splice(index,1)
 else if(index===-1)next.unshift(item)
 else next[index]=item
 await saveCatalog(next,brands)
 for(const url of item.pics)releasePhoto(url)
}
function storageMessage(err){
 if(err.name==='QuotaExceededError')return '저장 공간이 부족합니다. 사진 수를 줄이거나 기기 공간을 확보한 뒤 다시 저장해 주세요.'
 return err.name==='Error'?err.message:'저장하지 못했습니다. 기존 자료는 유지됩니다. 기기 저장 공간과 브라우저 설정을 확인해 주세요.'
}
const localHint='저장한 상품은 고객 화면에 반영됩니다.'
let adminChanged=()=>false
function allowAdminLeave(){
 return !adminChanged()||confirm('저장하지 않은 내용이 사라집니다. 이동할까요?')
}
function admin(sold=false){
 const count=items.filter(x=>x.sold).length
 const rows=items.filter(x=>!!x.sold===sold)
 main.innerHTML=`<div class="wrap"><section class="catalog">
 <div class="catalog-actions"><h1>상품 관리</h1><a class="primary" href="#new">＋ 새 상품 등록</a></div>
 <div class="sale-tabs" role="navigation" aria-label="판매 상태">
  <a href="#admin" ${sold?'':'aria-current="page"'}>판매중 제품 <span>${items.length-count}</span></a>
  <a href="#admin-sold" ${sold?'aria-current="page"':''}>판매완료 제품 <span>${count}</span></a>
 </div>
 ${rows.length?'':`<p class="sale-empty">${sold?'판매완료':'판매중'} 제품이 없습니다.</p>`}
 <div role="status" class="notice-save">${esc(adminNotice)}</div>
 ${rows.map(x=>`<div class="catalog-row">
 <a class="catalog-product" href="#p${x.id}"><img src="${x.pics[0]}" alt=""><div>${certificationMark(x)}<strong>${esc(x.name)}</strong><div class="catalog-price">${money(x)} <span class="${x.sold?'done':''}">${x.sold?'판매완료':'판매중'}</span></div></div></a>
 <div class="catalog-controls"><a href="#e${x.id}">수정</a><button data-id="${x.id}" data-action="${x.sold?'relist':'complete'}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${x.sold?'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12h-3':'M3 12l6 6L21 5'}"/></svg>${x.sold?'다시 판매':'판매완료 처리'}</button></div>
 </div>`).join('')}</section></div>`
 adminNotice=''
 for(const btn of main.querySelectorAll('.catalog-controls button'))btn.onclick=async()=>{
  const x=items.find(v=>v.id===Number(btn.dataset.id))
  const controls=main.querySelectorAll(".catalog-controls button")
  controls.forEach(b=>b.disabled=true)
  try{
   await commitProduct({...x,sold:!x.sold})
   if(!btn.isConnected){
    // 저장을 기다리는 동안 다른 판매 탭을 연 경우 그 탭의 건수도 갱신한다.
    if(main.querySelector('.sale-tabs'))admin(location.hash==='#admin-sold')
    return
   }
   const y=scrollY
   adminNotice=x.name+(sold?' · 다시 판매를 시작했습니다.':' · 판매완료 처리했습니다.')
   const index=Array.from(controls).indexOf(btn)
   admin(sold);scrollTo(0,y)
   const remaining=main.querySelectorAll('.catalog-controls button')
   const next=remaining[Math.min(index,remaining.length-1)]||$('.sale-tabs [aria-current]')
   next.focus({preventScroll:true})
  }catch(e){controls.forEach(b=>b.disabled=false);modal('<h2>저장 오류</h2><p>'+esc(storageMessage(e))+'</p>')}
 }
}

async function toWebP(file){
 const image=new Image(),src=URL.createObjectURL(file)
 try{
  image.src=src
  await image.decode()
  // 브라우저가 EXIF 방향을 반영한 이미지와 자연 크기를 사용한다.
  const scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.88))
  canvas.width=canvas.height=0
  if(!blob||blob.type!=='image/webp')throw new Error('WebP 저장을 지원하지 않는 브라우저입니다.')
  return blob
 }finally{URL.revokeObjectURL(src);image.removeAttribute('src')}
}
function edit(x){
 const pics=[...x?.pics||[]],added=new Set(),removed=[]
 const templates={
  '수리 내역':'수리 내역\n· 수리한 부분: \n· 작동 확인: ',
  '제품 상태':'제품 상태\n· 외관과 사용감: \n· 참고할 점: ',
  '구성품':'구성품\n· 함께 드리는 물품: '
 }
 main.innerHTML=`<div class="wrap"><form class="editor" novalidate>
 <h1>${x?'상품 수정':'새 상품 등록'}</h1>
 <p class="local-hint">${localHint}</p>
 <fieldset>
 <label>상품 이름<input name="title" value="${esc(x?.name||'')}" placeholder="예) 싱거 4423" required></label>
 <label>판매 가격 (원)<input name="price" inputmode="numeric" autocomplete="off" value="${x?x.price.toLocaleString('ko-KR'):''}" placeholder="예) 150,000" required></label>
 <div class="brand-picker"><div><strong>브랜드</strong><button type="button" id="add-brand">＋ 브랜드 추가</button></div>
 <details><summary>브랜드 선택 · 여러 개 가능<span class="chosen-brands"></span></summary><div class="brand-options"></div></details></div>
 <label class="cert-option"><input type="checkbox" name="certified" ${x?.certified===true?'checked':''}>
 <span>미싱도사 인증<small>미싱도사가 직접 수리하고 검수한 상품만 선택하세요. 체크를 해제하고 저장하면 인증마크가 사라집니다.</small></span></label>
 <div class="photo-title"><strong>상품 사진 <span id="count"></span></strong></div>
 <p>여러 장을 한 번에 고를 수 있어요. 첫 사진이 대표입니다.</p>
 <input hidden id="files" type="file" accept="image/*" multiple>
 <button type="button" id="add-photo">＋ 사진 추가</button>
 <div id="progress" role="status"></div><div id="photo-error" role="alert"></div>
 <div id="photo-list"></div>
 <label for="description">상품 설명</label>
 <p>필요한 양식을 누르면 글 끝에 추가됩니다.</p>
 <div class="templates">${Object.keys(templates).map(key=>`<button type="button" data-template="${key}">＋ ${key}</button>`).join('')}</div>
 <textarea id="description" name="note" rows="7" placeholder="수리한 부분과 사용 상태를 편하게 적어 주세요." required>${esc(x?.note||'')}</textarea>
 ${x?'<button type="button" id="delete-product">이 상품 삭제</button>':''}
 </fieldset>
 <div class="save-bar"><button type="button" id="undo" hidden>사진 삭제 취소</button><div id="save-error" role="alert"></div><div><a href="#${x?.sold?'admin-sold':'admin'}">취소</a><button type="submit" class="primary">${x?'수정 저장':'상품 저장'}</button></div></div>
 </form></div>`
 const form=$('.editor'),get=s=>form.querySelector(s),files=get('#files'),price=form.elements.price,desc=form.elements.note,save=get('[type=submit]')
 const selectedBrands=brandPicker(form,x)
 let busy=false,saving=false,dirty=false
 adminChanged=()=>dirty||busy||saving
 form.addEventListener('input',()=>dirty=true)
 form.addEventListener('change',()=>dirty=true)
 form.addEventListener('click',e=>{
  if(e.target.closest('[data-move],[data-template],#undo'))dirty=true
 },true)
 function discardDraft(){
  for(const url of added)if(!items.some(item=>item.pics.includes(url)))releasePhoto(url)
 }
 editorCleanup=()=>{if(!saving)discardDraft()}
 const fail=(msg,el)=>{
  get('#save-error').textContent=msg
  if(el){el.focus();el.scrollIntoView({block:'center'})}
 }
 function drawPhotos(){
  get('#count').textContent=pics.length+'장'
  get('#undo').hidden=!removed.length
  get('#undo').textContent='↶ 사진 삭제 취소 ('+removed.length+'장)'
  get('#photo-list').innerHTML=pics.map((src,i)=>`<div class="photo-line">
  <img src="${src}" alt="상품 사진 ${i+1}">
  <div><div class="photo-top">${i===0?'<strong>대표 사진</strong>':'<button type="button" data-move="first">대표 지정</button>'}
  <button type="button" data-move="remove">삭제</button></div>
  <div class="photo-bottom"><button type="button" data-move="up" ${i?'':'disabled'}>↑ 위로</button><button type="button" data-move="down" ${i===pics.length-1?'disabled':''}>↓ 아래로</button></div></div></div>`).join('')
  get('#photo-list').querySelectorAll('.photo-line').forEach((row,i)=>{
   row.onclick=e=>{
    const op=e.target.dataset.move
    if(!op)return
    const [url]=pics.splice(i,1)
    if(op==='remove')removed.push({i,url})
    else pics.splice(op==='first'?0:i+(op==='up'?-1:1),0,url)
    drawPhotos()
   }
  })
 }
 drawPhotos()
 get('#undo').onclick=()=>{
  const {i,url}=removed.pop();pics.splice(i,0,url);drawPhotos()
 }
 get('#add-photo').onclick=()=>files.click()
 files.onchange=async()=>{
  const batch=Array.from(files.files)
  files.value=''
  if(!batch.length||busy)return
  busy=true;save.disabled=get('#add-photo').disabled=true
  if(x)get('#delete-product').disabled=true
  get('#photo-error').textContent=get('#save-error').textContent=''
  let ok=0
  for(const [i,file] of batch.entries()){
   get('#progress').textContent=`사진 변환 중… ${i+1} / ${batch.length}`
   try{
    const blob=await toWebP(file)
    if(!form.isConnected)return
    const url=previewURL(blob)
    added.add(url);pics.push(url);ok++;drawPhotos()
   }catch(e){
    if(!form.isConnected)return
    get('#photo-error').textContent+=file.name+' — '+(e.name==='Error'?e.message:'사진을 읽지 못했습니다. JPG 또는 PNG로 다시 선택해 주세요.')+' '
   }
  }
  busy=false;save.disabled=get('#add-photo').disabled=false
  if(x)get('#delete-product').disabled=false
  get('#progress').textContent=ok?ok+'장 추가 완료 · WebP':''
 }
 price.oninput=()=>{
  const raw=price.value,caret=price.selectionStart
  if(!/^[0-9,]*$/.test(raw))return
  const digits=raw.replaceAll(',',''),left=raw.slice(0,caret).replaceAll(',','').length
  price.value=digits.replace(/\B(?=(\d{3})+(?!\d))/g,',')
  let pos=0,count=0
  while(pos<price.value.length&&count<left)if(price.value[pos++]!==',')count++
  price.setSelectionRange(pos,pos)
 }
 for(const button of form.querySelectorAll('[data-template]'))button.onclick=()=>{
  const text=templates[button.dataset.template]
  desc.value+=(desc.value?'\n\n':'')+text
  desc.focus()
  const pos=desc.value.length-text.length+text.indexOf(': ')+2
  desc.setSelectionRange(pos,pos)
  desc.scrollTop=desc.scrollHeight
 }
 async function persist(data,remove=false){
  if(busy||saving)return
  saving=true
  get('#undo').disabled=save.disabled=get('fieldset').disabled=true
  save.textContent='저장 중…'
  get('#save-error').textContent=''
  try{
   await commitProduct(data,remove)
   saving=false
   if(!form.isConnected){discardDraft();return}
   adminNotice=remove?'상품을 삭제했습니다.':'상품을 저장했습니다.'
   dirty=false
   location.hash=x?.sold?'admin-sold':'admin'
  }catch(e){
   saving=false
   if(!form.isConnected){discardDraft();return}
   get('#undo').disabled=save.disabled=get('fieldset').disabled=false
   save.textContent=x?'수정 저장':'상품 저장'
   fail(storageMessage(e))
  }
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const name=form.elements.title.value.trim(),note=desc.value.trim(),raw=price.value.replaceAll(',',''),amount=Number(raw)
  if(!name)return fail('상품 이름을 입력해 주세요.',form.elements.title)
  if(!/^\d+$/.test(raw)||!Number.isSafeInteger(amount)||amount<=0)return fail('가격은 1원 이상, 숫자만 입력해 주세요.',price)
  if(busy)return fail('사진 변환이 끝날 때까지 기다려 주세요.')
  if(!pics.length)return fail('사진을 한 장 이상 추가해 주세요.',get('#add-photo'))
  if(!note)return fail('상품 설명을 입력해 주세요.',desc)
  persist({...x,id:x?.id??Date.now(),sold:x?.sold??false,certified:form.elements.certified.checked,name,price:amount,brandIds:[...selectedBrands],note,pics:[...pics]})
 }
 if(x)get('#delete-product').onclick=()=>{
  modal(`<h2>상품을 삭제할까요?</h2><p>${esc(x.name)}</p><p>상품과 저장된 사진을 복구할 수 없습니다.</p><button onclick="dialog.close()">취소</button><button id="confirm-delete">삭제하기</button>`)
  $('#confirm-delete').onclick=()=>{dialog.close();persist(x,true)}
 }
}

async function contactSettings(){
 main.innerHTML=`<div class="wrap"><section class="catalog">
  <h1>카카오톡 상담 주소</h1>
  <form class="contact-form">
   <label>오픈채팅 초대 링크<input type="url" maxlength="512" autocomplete="off" placeholder="https://open.kakao.com/o/…" disabled></label>
   <p>주소를 비워 저장하면 카카오톡 공식 소개 페이지로 연결됩니다.</p>
   <div role="alert"></div><div role="status" class="notice-save"></div>
   <button class="primary" disabled>저장</button>
  </form></section></div>`
 const form=$('.contact-form'),input=form.querySelector('input'),submit=form.querySelector('button')
 const error=form.querySelector('[role=alert]'),status=form.querySelector('[role=status]')
 try{
  let {url}=await api('contact')
  if(!form.isConnected)return
  input.value=url
  input.disabled=submit.disabled=false
  adminChanged=()=>input.value!==url
  input.oninput=()=>{status.textContent=error.textContent=''}
  form.onsubmit=async e=>{
   e.preventDefault()
   const next=input.value.trim()
   submit.disabled=input.disabled=true
   error.textContent=status.textContent=''
   try{
    await api('contact',{original:url,url:next})
    url=input.value=next
    status.textContent='상담 주소를 저장했습니다.'
   }catch(err){error.textContent=err.message}
   finally{submit.disabled=input.disabled=false}
  }
 }catch(err){error.textContent=err.message}
}
