const $=s=>document.querySelector(s), main=$('main'), dialog=$('dialog')
const cats={all:'전체 미싱',sale:'판매중',sold:'판매완료',brands:'브랜드 제품'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
let items=[
['HD500 클래식 블랙',32,'heavy','30248','바늘대 높이를 맞추고 북집의 실밥을 제거했습니다. 두꺼운 면을 겹쳐 박아 윗실과 밑실의 균형을 확인했습니다.'],
['4452 로즈워터 핑크',28,'heavy','34259','노루발 압력을 조정하고 지그재그 땀 폭을 확인했습니다.'],
['4423 헤비듀티 그레이',19,'heavy','106','밑실 감기 고무를 교체하고 페달 속도를 점검했습니다.'],
['4423 멜트워터 블루',23,'heavy','41378','실 장력 장치를 청소하고 얇은 원단에서 주름이 생기지 않도록 조정했습니다.'],
['S0080 4실 오버록',25,'over','14058','절단 칼날을 교체하고 네 가닥 실의 장력을 맞췄습니다.'],
['9960 퀀텀 스타일리스트',39,'quilt','107','자동 실 끼우기 장치와 장식 스티치를 점검했습니다.'],
['M3300 민트',14,'home','10423','톱니 높이를 조정해 원단이 고르게 움직이도록 했습니다.'],
['4432 블랙 에디션',24,'heavy','35406','모터 벨트 장력을 맞추고 직선 박음질을 확인했습니다.'],
['7285Q 패치워크',31,'quilt','1780','확장 테이블과 바늘 위치를 점검했습니다.']
].map(([name,price,cat,seq,note],id)=>({id,brandIds:['singer'],name:'싱거 '+name,price:price*10000,cat,note,sold:id>5,pics:[...seq].map(j=>'photos/'+id+'-'+j+'.jpg')}))
const money=x=>Number(x.price).toLocaleString('ko-KR')+'원',link=k=>'<a href="#'+k+'">'+cats[k]+'</a>'
function certificationMark(x){
 return x.certified===true?'<img class="cert-mark" src="brand/mising-dosa-mark.png" alt="미싱도사 인증">':''
}
function cards(list){return '<div class="grid">'+list.map(x=>`<a class="card" href="#p${x.id}"><div class="cover ${x.sold?'sold':''}"><img class="product-photo" src="${x.pics[0]}" alt="${esc(x.name)}">${x.certified===true?'<span class="card-seal">'+certificationMark(x)+'</span>':''}${x.sold?'<small>판매완료</small>':''}</div><span class="category">${brandText(x)} · 점검 완료</span><strong>${esc(x.name)}</strong><b>${money(x)}</b></a>`).join('')+'</div>'+(list.length?'':'해당 상품이 없습니다.')}
const slides=[
 {photo:'vintage',title:'20년의 손길로 <br>다시 달리는 미싱',cta:'판매중 미싱 보기',route:'sale',alt:'나무 작업대 위의 검정 빈티지 미싱'},
 {photo:'ivory',title:'내 손에 맞는 <br>한 대를 찾아보세요',cta:'전체 미싱 보기',route:'all',alt:'파란 천을 끼운 아이보리 가정용 미싱'},
 {photo:'craft',title:'한 땀씩 살피는 <br>미싱도사의 손길',cta:'미싱도사 소개',route:'story',alt:'양손으로 흰 천을 노루발 아래로 이끄는 모습'}
]
let page=0,requestId=0
let rotationTimer=null
function stopRotation(){
 clearTimeout(rotationTimer)
 rotationTimer=null
}
function scheduleRotation(){
 stopRotation()
 if(!document.hidden && !dialog.open && $('.hero')){
   rotationTimer=setTimeout(()=>slide(1),2000)
 }
}
document.addEventListener('visibilitychange',scheduleRotation)
window.addEventListener('pagehide',stopRotation)
window.addEventListener('pageshow',scheduleRotation)
dialog.addEventListener('close',scheduleRotation)
function heroMarkup(){
 const frames=slides.map(({photo,title,cta,route,alt},i)=>{
   const file=device=>'banners/documentary/'+photo+'-'+device+'.jpg'
   return `<a data-photo="${photo}" class="hero-frame ${i===page?'active':''}" href="#${route}" ${i===page?'':'inert'}>
     <picture><source media="(max-width:720px)" srcset="${file('mobile')}">
     <img src="${file('pc')}" alt="${alt}" fetchpriority="${i===page?'high':'auto'}"></picture>
     ${title?`<div class="hero-copy"><i>MISING DOSA</i><h1>${title}</h1><span>${cta}　→</span></div>`:''}
   </a>`
 }).join('')
 return `<section class="hero" aria-label="추천 배너">${frames}
   <button class="prev" aria-label="이전" onclick="slide(-1)">‹</button>
   <button class="next" aria-label="다음" onclick="slide(1)">›</button>
</section>`
}
async function slide(step){
 scheduleRotation()
 const hero=$('.hero'),id=++requestId
 page=(page+step+slides.length)%slides.length
 const next=hero.querySelectorAll('.hero-frame')[page]
 try{await next.querySelector('img').decode()}catch{if(id===requestId)page=[...hero.querySelectorAll('.hero-frame')].indexOf(hero.querySelector('.active'));return}
 if(id!==requestId||!hero.isConnected||next.classList.contains('active'))return
 const old=hero.querySelector('.active')
 hero.querySelector('.previous')?.classList.remove('previous')
 old.classList.replace('active','previous')
 old.inert=true
 next.inert=false
 next.classList.add('active')
}
function modal(html){stopRotation();$('article').innerHTML=html;dialog.showModal()}
function detail(x){main.innerHTML=`<div class="wrap"><div class="crumb"><a href="#">Home</a>　/　${link('brands')}</div><div class="product"><div class="gallery"><img id="big" src="${x.pics[0]}" alt="${esc(x.name)}"><div class="thumbs">${x.pics.map((src,i)=>`<button class="${i?'':'selected'}" onclick="photo(this)"><img alt="사진 ${i+1}" src="${src}"></button>`).join('')}</div></div><div class="info">${certificationMark(x)}${brandLinks(x)}　<span class="tag ${x.sold?'ended':''}">${x.sold?'판매완료':'판매중'}</span><h1>${esc(x.name)}</h1><b>${money(x)}</b><p><b>상품 설명 및 수리 내역</b><br>${esc(x.note)}</p>20년 경력의 미싱도사가 직접 점검합니다.<div class="actions"><a class="primary" href="#repair">${x.sold?'비슷한 제품 문의':'이 제품 문의하기'}</a><a href="#all">목록 보기</a></div></div></div><div class="tabs"><a href="#photos" onclick="event.preventDefault();$('.story').scrollIntoView()">상세 사진</a></div><div class="story"><h2>${esc(x.name)}</h2>${x.pics.map((src,i)=>`<img src="${src}" alt="상세 사진 ${i+1}">${i===0?'<p>'+esc(x.note)+'</p>':''}`).join('')}<a class="primary" href="#repair">제품 문의하기</a></div></div>`}
function photo(el){$('#big').src=el.firstChild.src;$('.selected').className='';el.className='selected'}
function shortcuts(){
 const links=[
  ['sale','판매중','photos/0-0.jpg',''],
  ['sold','판매완료','photos/1-6.jpg',`<svg class="tile-sign" viewBox="0 0 36 36">
    <path d="M10 11C6 6 6 2 12 2c4 0 7 3 7 7" fill="none"/>
    <path d="M5 8l14-1 15 14-13 13L6 20Z" fill="#fcdf9f"/>
    <circle cx="11" cy="13" r="1.6" fill="#674122"/>
    <path d="m14 21 4 4 9-10" fill="none" stroke-width="3"/>
   </svg>`],
  ['repair','수리 상담','photos/3-7.jpg',`<svg class="tile-sign" viewBox="0 0 36 36">
    <path fill="#fff4d8" d="M6 3l6 3 1 4 18 17-4 4-17-18-4-1-3-6Z"/>
    <path fill="#edc67f" d="M32 9a9 9 0 0 1-11 12L10 33a5 5 0 0 1-7-7l12-11A9 9 0 0 1 27 4l-6 6 5 5Z"/>
    <circle cx="7" cy="29" r="1" fill="#674122"/>
   </svg>`],
  ['story','미싱도사 소개','brand/mising-dosa-character.png','']
 ]
 return `<div class="tiles">${links.map(([route,label,image,sign])=>`
   <a href="#${route}">
    <span class="tile-art" aria-hidden="true"><span class="tile-photo"><img src="${image}" alt=""></span>${sign}</span>
    <span>${label}</span>
    <svg class="tile-arrow" aria-hidden="true" viewBox="0 0 12 20"><path d="m2 2 8 8-8 8"/></svg>
   </a>`).join('')}</div>`
}
const kakaoInfo='https://www.kakaocorp.com/page/service/service/KakaoTalk'
async function repairPage(){
 main.innerHTML=`<div class="repair-page wrap">
  <h1>구매 문의·수리 상담</h1>
  <p>전화나 카카오톡으로 편하게 문의해 주세요.</p>
  <div class="repair-guide">
   <h2>문의할 때 알려 주세요</h2>
   <ul>
    <li><strong>구매 문의</strong><span>관심 있는 상품명을 알려 주세요.</span></li>
    <li><strong>수리 상담</strong><span>미싱 모델명과 고장 증상을 알려 주세요. 사진이나 영상이 있으면 상담에 도움이 됩니다.</span></li>
   </ul>
  </div>
  <div class="repair-links">
   <a href="tel:01099643388" aria-label="전화 문의 010-9964-3388"><span>전화 문의</span>010-9964-3388</a>
   <a class="repair-chat" target="_blank" rel="noopener noreferrer" href="${kakaoInfo}">
    <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C6 2 1 6 1 11c0 3 2 5.8 5.5 7.4L5 23l5.6-3.1L12 20c6 0 11-4 11-9s-5-9-11-9Z"/></svg>
    카카오톡 문의하기
   </a>
  </div>
 </div>`
 const chat=$('.repair-chat')
 try{
  const {url}=await api('contact')
  if(url&&url.startsWith('https://open.kakao.com/o/'))chat.href=url
 }catch{
  // 서버에서 주소를 불러오지 못하면 공식 소개 페이지를 유지한다.
 }
}
function render(){
if(adminPage&&!allowAdminLeave()){
 history.replaceState(null,'',location.pathname+(main.dataset.route||''))
 return
}
adminChanged=()=>false
dialog.close();let k=location.hash.slice(1),x=items.find(a=>a.id===Number(k.slice(1)))
const privateRoute=['admin','admin-sold','settings','new','brand-admin'].includes(k)||/^e\d+$/.test(k)
if(privateRoute&&!adminPage)return location.replace('/admin')
if(adminPage){
 if(!csrfToken)return
 if(!k)k='admin'
 else if(!privateRoute)return location.assign('/#'+encodeURIComponent(k))
 const section=['settings','brand-admin'].includes(k)?k:'admin'
 for(const a of document.querySelectorAll('.owner-nav a')){
  if(a.hash==='#'+section)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
}
if(['menu','search'].includes(k)){history.replaceState(null,'',location.pathname+(main.dataset.route||''));if(!main.innerHTML)render();if(k==='menu')return modal('<h2>메뉴</h2>'+$('nav').innerHTML);modal('<h2>미싱 검색</h2><input placeholder="모델명 입력"><div id="results"></div>');$('article input').oninput=e=>$('#results').innerHTML=items.filter(a=>a.name.toLowerCase().includes(e.target.value.toLowerCase())).map(a=>'<a href="#p'+a.id+'">'+esc(a.name)+'</a>').join('');return}
editorCleanup?.();editorCleanup=null;stopRotation();requestId++;main.dataset.route=location.hash;
document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('current',a.hash===location.hash));scrollTo(0,0)
if(k==='repair')return repairPage()
if(k==='admin'||k==='admin-sold')return admin(k==='admin-sold')
if(k==='settings')return contactSettings()
if(k==='brand-admin')return brandAdmin()
if(k==='brands'||k.startsWith('brand-')||['home','heavy','over','quilt'].includes(k)){
 $('nav a[href="#brands"]').classList.add('current')
 return brandList(k.startsWith('brand-')?k:'brands')
}
if(k==='new')return edit()
if(/^e\d+$/.test(k))return x?edit(x):admin()
if(/^p\d+$/.test(k)&&x)return detail(x)
if(k==='story'){
 main.innerHTML=`<picture class="story-banner">
   <source media="(max-width:720px)" srcset="brand/banner-mobile.png" width="1254" height="1254">
   <img src="brand/banner-pc.png" width="1942" height="809" alt="중고 미싱, 아직도 가격만 보고 구매하시나요? 구매하자마자 고장 난 미싱, 경험해 보셨나요? 이제 아무 미싱이나 구매하지 마세요. 20년 경력의 미싱도사가 직접 수리하고 검수한 인증 미싱을 만나보세요.">
 </picture>
 <div class="artisan wrap">
   <section class="artisan-intro">
     <div><span>미싱도사 소개</span>
       <h1>20년, 미싱을 고쳐 온 시간</h1>
       <p>안녕하세요. 미싱 수리 장인 미싱도사입니다.<br>지난 20년 동안 서비스센터에서도 수리가 어렵다고 한 미싱까지 한 대씩 고쳐 왔습니다.</p>
       <p>지금은 당근 회원 1,000명과 함께하고 있습니다.</p>
     </div>
   </section>
   <section class="artisan-mark" aria-labelledby="mark-title">
     <img src="brand/mising-dosa-mark.png" width="1254" height="1254" alt="미싱도사 인증 · 직접 수리 및 검수 완료 마크">
     <div><h2 id="mark-title">미싱도사 인증마크란?</h2>
     <p>미싱도사가 <strong>직접 수리하고 정상 작동을 확인한 제품</strong>에만 붙이는<br class="wide-break"> 미싱도사 브랜드 자체 인증마크입니다.</p></div>
   </section>
   <button class="primary" onclick="location.hash='repair'">수리 상담하기</button>
 </div>`
 return
}
if(Object.hasOwn(cats,k)){let list=items.filter(a=>k==='all'||k===(a.sold?'sold':'sale'));main.innerHTML=`<div class="wrap product-list"><h2>${cats[k]}</h2><div class="filters">${Object.keys(cats).map(id=>id===k?'<b>'+cats[id]+'</b>':link(id)).join('')}</div><div class="row"><b>총 ${list.length}개</b><select aria-label="정렬"><option>등록순</option><option>낮은 가격순</option><option>높은 가격순</option></select></div><div id="list">${cards(list)}</div></div>`;$('select').onchange=e=>{let i=e.target.selectedIndex;$('#list').innerHTML=cards([...list].sort((a,b)=>i?(a.price-b.price)*(i===1?1:-1):0))};return}
main.innerHTML=`${heroMarkup()}<div class="wrap">${shortcuts()}<h2>추천상품</h2><p class="recommend-subtitle">미싱도사가 추천하는 제품들</p>${cards(items.filter(x=>!x.sold))}</div><div class="about"><h2>20년 경력의 미싱 수리 장인</h2>AS센터에서 수리를 포기한 미싱도 살립니다.<br>당근 회원 1,000명과 함께하는 미싱도사<br><a href="#repair">수리 상담하기　→</a></div>`;scheduleRotation()}
dialog.onclick=e=>{if(e.target.tagName==='A')dialog.close()}
startStore()
