// 브랜드 이름과 상품 연결을 분리해 이름이 바뀌어도 연결을 유지한다.
const defaultBrands=[
 ['brother','브라더 (Brother)'],['singer','싱거 (SINGER)'],['janome','자노메 (JANOME)'],
 ['juki','주키 (JUKI)'],['bernina','베르니나 (BERNINA)'],['elna','엘나 (Elna)'],
 ['pfaff','파프 (PFAFF)'],['husqvarna','허스크바나 바이킹 (HUSQVARNA VIKING)'],
 ['babylock','베이비록 (Baby Lock)'],['jaguar','재규어 (JAGUAR)']
].map(([id,name])=>({id,name}))
let brands=defaultBrands
const brandNames=x=>brands.filter(b=>x.brandIds?.includes(b.id))
const brandText=x=>brandNames(x).map(b=>esc(b.name)).join(' · ')||'미분류'
const brandLinks=x=>brandNames(x).map(b=>`<a href="#brand-${b.id}">${esc(b.name)}</a>`).join(' · ')||'<a href="#brand-none">미분류</a>'
function brandList(key){
 const id=key.slice(6),brand=brands.find(b=>b.id===id)
 const title=key==='brands'?'브랜드 제품':id==='none'?'미분류':brand?esc(brand.name):'삭제된 브랜드'
 const list=items.filter(x=>key==='brands'||(id==='none'?!brandNames(x).length:brand&&x.brandIds.includes(id)))
 const choices=[{id:'',name:'전체 보기'},...brands,{id:'none',name:'미분류'}]
 main.innerHTML=`<div class="wrap brand-page product-list"><h2>${title}</h2><div class="brand-filter">${choices.map(b=>
  `<a href="#${b.id?'brand-'+b.id:'brands'}" ${id===b.id?'aria-current="page"':''}>${esc(b.name)}</a>`).join('')}</div>
  <div class="row"><b>총 ${list.length}개</b><select aria-label="정렬"><option>등록순</option><option>낮은 가격순</option><option>높은 가격순</option></select></div>
  <div id="list">${list.length?cards(list):'<div class="brand-empty">아직 등록된 상품이 없습니다.<a href="#brands">전체 제품 보기</a></div>'}</div></div>`
 $('.row select').onchange=e=>{
  const i=e.target.selectedIndex
  if(list.length)$('#list').innerHTML=cards([...list].sort((a,b)=>i?(a.price-b.price)*(i===1?1:-1):0))
 }
}
function brandKeys(name){
 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\u200B-\u200D\uFEFF]/gu,'').replaceAll('부라더','브라더')
 return [name,...name.split(/[()（）]/)].map(norm).filter(Boolean)
}
async function saveBrands(next,removed){
 const updated=removed?items.map(x=>({...x,brandIds:x.brandIds.filter(id=>id!==removed)})):items
 await saveCatalog(updated,next)
}
function brandDialog(brand,remove=false,after=brandAdmin){
 const count=brand?items.filter(x=>x.brandIds.includes(brand.id)).length:0
 const title=remove?'브랜드 삭제':brand?'이름 변경':'브랜드 추가'
 modal(`<h2>${title}</h2><form class="brand-form">
 ${remove?`<strong>${esc(brand.name)}</strong><p>연결된 상품 ${count}개</p><p>이 브랜드만 삭제합니다. 상품과 사진은 남고 다른 브랜드가 없는 상품은 미분류로 표시됩니다.</p>`:
 `<label>브랜드 이름<input maxlength="60" autocomplete="off" value="${esc(brand?.name||'')}" placeholder="예) 리카 (Riccar)"></label>`}
 <div role="alert"></div><button class="${remove?'danger':'primary'}">${remove?'브랜드 삭제하기':'저장'}</button><button type="button" onclick="dialog.close()">취소</button></form>`)
 const form=$('.brand-form'),input=form.querySelector('input')
 input?.focus()
 form.onsubmit=async e=>{
  e.preventDefault()
  const error=form.querySelector('[role=alert]')
  const name=input?.value.trim().replace(/\s+/g,' ')
  if(!remove){
   const keys=brandKeys(name)
   if(!keys.length){error.textContent='브랜드 이름을 입력해 주세요.';return}
   if([...brands,{id:'none',name:'미분류'},{id:'all',name:'전체 보기'}].some(b=>b.id!==brand?.id&&brandKeys(b.name).some(k=>keys.includes(k)))){
    error.textContent='이미 사용 중인 브랜드 이름입니다.';return
   }
  }
  const id=brand?.id||crypto.randomUUID()
  const next=remove?brands.filter(b=>b.id!==id):brand?brands.map(b=>b.id===id?{id,name}:b):[...brands,{id,name}]
  const submit=form.querySelector('button')
  submit.disabled=true
  try{
   await saveBrands(next,remove?id:null)
   if(!form.isConnected||!dialog.open)return
   dialog.close();after(id)
  }catch(err){error.textContent=storageMessage(err);submit.disabled=false}
 }
}
function brandAdmin(){
 main.innerHTML=`<div class="wrap"><section class="catalog brand-admin">
 <h1>브랜드 관리</h1><p class="local-hint">여러 브랜드에 같은 상품을 등록할 수 있어요.</p>
 <div class="catalog-actions"><button class="primary" id="create-brand">＋ 브랜드 추가</button></div>
 ${brands.map(b=>`<div class="brand-row"><a href="#brand-${b.id}">${esc(b.name)}<small>상품 ${items.filter(x=>x.brandIds.includes(b.id)).length}개</small></a>
 <button data-edit="${b.id}">이름 변경</button><button data-delete="${b.id}">삭제</button></div>`).join('')}
 <a class="brand-none" href="#brand-none">미분류 상품 ${items.filter(x=>!brandNames(x).length).length}개 보기 →</a></section></div>`
 $('#create-brand').onclick=()=>brandDialog()
 for(const el of main.querySelectorAll('.brand-row button'))el.onclick=()=>brandDialog(brands.find(b=>b.id===(el.dataset.edit||el.dataset.delete)),!!el.dataset.delete)
}
function brandPicker(form,item){
 const chosen=new Set(item?.brandIds||[])
 const list=form.querySelector('.brand-options')
 function draw(){
  list.innerHTML=brands.map(b=>`<label><input type="checkbox" value="${b.id}" ${chosen.has(b.id)?'checked':''}>${esc(b.name)}</label>`).join('')
  form.querySelector('.chosen-brands').textContent=brands.filter(b=>chosen.has(b.id)).map(b=>b.name).join(', ')||'미분류'
 }
 draw()
 list.onchange=e=>{
  const box=e.target
  if(box.checked)chosen.add(box.value);else chosen.delete(box.value)
  form.querySelector('.chosen-brands').textContent=brands.filter(b=>chosen.has(b.id)).map(b=>b.name).join(', ')||'미분류'
 }
 form.querySelector('#add-brand').onclick=()=>brandDialog(null,false,id=>{
  if(form.isConnected){chosen.add(id);draw();form.dispatchEvent(new Event('change'))}
 })
 return chosen
}
