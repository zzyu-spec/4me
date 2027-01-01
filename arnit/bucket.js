// 버킷리스트: 아르닛의 계정 보관함(목표·버킷리스트)을 그대로 사용하는 단순 목록 화면
import {LibraryStore,makeGroup,makeItem,stamp} from './data.js?v=sections-1';
import {AccountCloud} from './cloud.js?v=sections-1';
// 이 화면에서 만든 버킷리스트에는 view:'simple'을 기록한다. 아르닛에서 만든 기존 버킷리스트는 아르닛 화면에서만 다룬다.
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
let store=null,cloud,epoch=0,edit=null,current=null,failure='',drag=null;

const lists=s=>s.groups.filter(g=>g.type==='bucket'&&g.view==='simple'&&!g.deletedAt&&!g.archivedAt).sort((a,b)=>a.order-b.order);
const find=(s,id)=>lists(s).find(g=>g.id===id);
const items=(s,g)=>{const map=new Map(s.items.map(i=>[i.id,i]));return g.memberIds.map(id=>map.get(id)).filter(i=>i&&!i.deletedAt&&!i.archivedAt)};
const ratio=list=>list.filter(i=>i.done).length+' / '+list.length;
// 이름 맨 앞의 연도만 강조색으로 표시
const named=(node,title)=>{const m=/^(\d{4})(?!\d)(.*)$/s.exec(title);node.replaceChildren(...(m?[el('span','',m[1]),m[2]]:[title]))};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const korean=date=>{const m=/^\d{4}-(\d\d)-(\d\d)/.exec(date||'');return m?Number(m[1])+'월 '+Number(m[2])+'일':'달성'};
async function change(fn){
  const target=store;
  for(let n=0;target.busy&&n<50;n++)await new Promise(r=>setTimeout(r,100));
  try{await target.mutate(fn);if(target!==store)return false;failure='';draw();cloud.changed();return true}
  catch(error){if(target===store){failure=error.message||'저장하지 못했습니다.';await target.reload().catch(()=>{});draw();notice()}return false}
}
const go=id=>{location.hash=id?'#'+encodeURIComponent(id):''};
function route(){const id=decodeURIComponent(location.hash.slice(1))||null;if(id!==current){current=id;scrollTo(0,0)}draw()}
addEventListener('hashchange',()=>{drop(false);if(store){for(const d of document.querySelectorAll('#dlg[open],#gdlg[open]'))d.close();route()}});
for(let m=1;m<13;m++)$('f-when').append(new Option(m+'월',m));
function draw(){
  if(drag){drag.redraw=true;return}
  if(!store?.state)return;
  const s=store.state,g=current&&find(s,current);
  if(current&&!g){if(['connecting','syncing'].includes(cloud.phase)){$('list').replaceChildren();$('empty').hidden=true;return}current=null;history.replaceState(null,'',location.pathname);for(const d of document.querySelectorAll('#dlg[open],#gdlg[open]'))d.close()}
  const home=!g,list=home?lists(s):items(s,g),waiting=home&&!list.length&&['checking','connecting','syncing'].includes(cloud.phase);
  $('app').classList.toggle('home',home);
  for(const id of ['back','more','count'])$(id).hidden=home;
  $('logout').hidden=!home;
  $('add').setAttribute('aria-label',home?'버킷리스트 추가':'항목 추가');
  named($('title'),home?'버킷리스트':g.title);document.title=home?'버킷리스트':g.title;
  $('count').textContent=home?'':ratio(list);
  $('empty').hidden=list.length>0||waiting;$('empty-text').textContent=home?'버킷리스트 없음':'항목 없음';$('first').hidden=!home;
  if(home){
    $('list').replaceChildren(...list.map(x=>{const li=el('li'),open=el('button','o'),title=el('span','t');open.type='button';named(title,x.title);open.append(title,el('span','s',ratio(items(s,x))));li.dataset.id=x.id;open.onclick=()=>go(x.id);li.append(open);return li}));
    return;
  }
  $('list').replaceChildren(...list.map((i,index)=>{
    const li=el('li',i.done?'done':''),open=el('button','o'),check=el('button','i c');
    li.dataset.id=i.id;open.type=check.type='button';
    const when=i.targetMonth?i.targetMonth+'월':'';
    open.append(el('span','n',index+1),el('span','t',i.title),el('span','s',i.done?korean(i.completedAt):[i.note,when].filter(Boolean).join(' · ')));
    open.onclick=()=>openEditor(i);
    check.setAttribute('aria-label',i.title+(i.done?' 달성 취소':' 달성 표시'));
    if(i.done)check.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" stroke-width="1.6" aria-hidden="true"><path d="M5.5 12.5l4.5 4.5 9-10"/></svg>';else check.append(el('i'));
    check.onclick=async()=>{await change(s=>{const t=s.items.find(x=>x.id===i.id);if(!t)return;t.done=!i.done;t.completedAt=t.done?today():null;t.updatedAt=stamp()});$('list').querySelector(`[data-id="${CSS.escape(i.id)}"] .c`)?.focus({preventScroll:true})};
    li.append(open,check);return li;
  }));
}
// 순서 변경: 마우스는 바로 끌고, 터치는 길게 누른 뒤 끈다. 짧게 쓸어 넘기면 평소처럼 스크롤된다.
async function reorder(ids,id){
  const home=!current,target=current;
  await change(s=>{
    if(home){const all=lists(s),rank=new Map(ids.map((x,n)=>[x,n]));all.sort((a,b)=>(rank.get(a.id)??ids.length)-(rank.get(b.id)??ids.length)).forEach((g,n)=>{g.order=n});return}
    const g=find(s,target);if(!g||!g.memberIds.includes(id))return;
    const rest=g.memberIds.filter(x=>x!==id),at=ids.indexOf(id),next=ids.slice(at+1).find(x=>rest.includes(x)),previous=ids.slice(0,at).reverse().find(x=>rest.includes(x));
    rest.splice(next?rest.indexOf(next):previous?rest.indexOf(previous)+1:0,0,id);g.memberIds=rest;g.updatedAt=stamp();
  });
}
function lift(li,y){
  const rows=[...$('list').children],from=rows.indexOf(li);if(from<0)return;
  const top=scrollY;drag={li,rows,from,to:from,y,start:y+top,boxes:rows.map(r=>{const b=r.getBoundingClientRect();return {top:b.top+top,height:b.height}}),redraw:false};
  li.classList.add('lift');$('list').classList.add('sorting');
  const edge=()=>{if(!drag)return;const over=drag.y<110?drag.y-110:drag.y>innerHeight-90?drag.y-innerHeight+90:0;if(over){scrollBy(0,Math.max(-14,Math.min(14,over/5)));place()}drag.frame=requestAnimationFrame(edge)};
  drag.frame=requestAnimationFrame(edge);
}
function place(){
  const {rows,from,boxes,li}=drag,own=boxes[from],last=boxes.at(-1);
  const move=Math.max(boxes[0].top-own.top,Math.min(last.top+last.height-own.top-own.height,drag.y+scrollY-drag.start)),a=own.top+move,b=a+own.height;
  let to=from;
  for(let n=from+1;n<rows.length&&b>boxes[n].top+boxes[n].height/2;n++)to=n;
  for(let n=from-1;n>=0&&a<boxes[n].top+boxes[n].height/2;n--)to=n;
  li.style.transform=`translateY(${move}px)`;
  rows.forEach((r,n)=>{const shift=n>from&&n<=to?-1:n<from&&n>=to?1:0;if(r!==li)r.style.transform=shift?`translateY(${shift*own.height}px)`:'';const number=r.querySelector('.n');if(number)number.textContent=(r===li?to:n+shift)+1});
  drag.to=to;
}
function drop(keep){
  if(!drag)return;
  const {rows,from,to,frame}=drag;cancelAnimationFrame(frame);drag=null;$('list').classList.remove('sorting');
  const ids=rows.map(r=>r.dataset.id),id=ids[from];
  if(keep&&to!==from){ids.splice(to,0,ids.splice(from,1)[0]);reorder(ids,id)}else draw();
}
{
  const list=$('list');let hold=0,press=null;
  const clear=()=>{clearTimeout(hold);press=null};
  list.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){const li=e.target.closest('li');if(li)press={li,x:e.clientX,y:e.clientY}}});
  addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;if(press&&!drag&&Math.abs(e.clientY-press.y)>5)lift(press.li,press.y);if(drag){drag.y=e.clientY;place()}});
  addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')return;clear();if(drag){addEventListener('click',stop,true);setTimeout(()=>removeEventListener('click',stop,true));drop(true)}});
  const stop=e=>{e.stopPropagation();e.preventDefault()};
  list.addEventListener('touchstart',e=>{clear();if(drag){drop(false);return}if(e.touches.length>1)return;const li=e.target.closest('li'),t=e.touches[0];if(!li)return;press={li,x:t.clientX,y:t.clientY};hold=setTimeout(()=>{if(press)lift(press.li,press.y)},350)},{passive:true});
  addEventListener('touchmove',e=>{const t=e.touches[0];if(drag){if(e.cancelable)e.preventDefault();drag.y=t.clientY;place()}else if(press&&Math.hypot(t.clientX-press.x,t.clientY-press.y)>8)clear()},{passive:false});
  addEventListener('touchend',e=>{clear();if(drag){if(e.cancelable)e.preventDefault();drop(true)}},{passive:false});
  addEventListener('touchcancel',()=>{clear();drop(false)});
  list.addEventListener('contextmenu',e=>{if(drag||press)e.preventDefault()});
  addEventListener('blur',()=>{clear();drop(false)});
  addEventListener('keydown',async e=>{
    if(drag&&e.key==='Escape'){clear();drop(false);return}
    const li=document.activeElement?.closest?.('#list li');if(!li||!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();const ids=[...list.children].map(r=>r.dataset.id),n=ids.indexOf(li.dataset.id),to=n+(e.key==='ArrowUp'?-1:1);if(to<0||to>=ids.length)return;
    ids.splice(to,0,ids.splice(n,1)[0]);await reorder(ids,li.dataset.id);list.children[to]?.querySelector('.o').focus();
  });
}
function openEditor(i){
  edit=i?i.id:null;
  $('dt').textContent=i?'항목 편집':'항목 추가';$('del').hidden=!i;
  $('f-name').value=i?.title||'';$('f-sub').value=i?.note||'';$('f-when').value=i?.targetMonth||'';
  $('dlg').showModal();if(!i)$('f-name').focus();
}
$('add').onclick=()=>current?openEditor():openGroup();
$('first').onclick=()=>openGroup();
$('back').onclick=()=>{location.hash=''};
$('more').onclick=()=>{const g=find(store.state,current);if(g)openGroup(g)};
$('close').onclick=()=>$('dlg').close();
$('dlg').onclick=e=>{if(e.target===$('dlg'))$('dlg').close()};
$('del').onclick=async()=>{const id=edit;if(!confirm('이 항목을 삭제하시겠습니까? 복원할 수 없습니다.'))return;if(await change(s=>{const t=s.items.find(x=>x.id===id);if(t){t.deletedAt=stamp();t.updatedAt=stamp()}}))$('dlg').close()};
$('form').onsubmit=async e=>{
  e.preventDefault();
  const title=$('f-name').value.trim(),note=$('f-sub').value.trim(),targetMonth=Number($('f-when').value)||null,id=edit,target=current;
  if(!title){$('f-name').focus();return}
  $('save').disabled=true;
  let added=false;
  const ok=await change(s=>{
    const g=find(s,target);if(!g)throw Error('버킷리스트를 찾지 못했습니다.');
    const t=id&&s.items.find(x=>x.id===id);
    if(t){Object.assign(t,{title,note,targetMonth,deletedAt:null,updatedAt:stamp()});return}
    const i=makeItem('goal',title,{note,targetMonth,done:false});s.items.push(i);g.memberIds.push(i.id);added=true;
  });
  $('save').disabled=false;
  if(!ok)return;
  $('dlg').close();
  if(added)$('list').lastChild?.scrollIntoView({block:'center'});
};

function openGroup(g){
  $('gdlg').dataset.id=g?.id||'';$('gt').textContent=g?'버킷리스트 편집':'버킷리스트 추가';$('gdel').hidden=!g;$('g-name').value=g?.title||'';
  $('gdlg').showModal();if(!g)$('g-name').focus();
}
$('gclose').onclick=()=>$('gdlg').close();
$('gdlg').onclick=e=>{if(e.target===$('gdlg'))$('gdlg').close()};
$('gform').onsubmit=async e=>{
  e.preventDefault();const title=$('g-name').value.trim(),id=$('gdlg').dataset.id;if(!title){$('g-name').focus();return}
  $('gsave').disabled=true;let made=null;
  const ok=await change(s=>{const g=id&&s.groups.find(x=>x.id===id);if(g){Object.assign(g,{title,deletedAt:null,updatedAt:stamp()});return}made=makeGroup('bucket',title,{view:'simple'});s.groups.push(made)});
  $('gsave').disabled=false;if(!ok)return;$('gdlg').close();if(made)go(made.id);
};
$('gdel').onclick=async()=>{
  const id=$('gdlg').dataset.id,g=find(store.state,id);if(!g||!confirm(`'${g.title}' 버킷리스트를 삭제하시겠습니까? 항목 ${items(store.state,g).length}개도 함께 삭제되며 복원할 수 없습니다.`))return;
  if(await change(s=>{const t=s.groups.find(x=>x.id===id);if(t){t.deletedAt=stamp();t.updatedAt=stamp()}}))$('gdlg').close();
};

// 정상 저장 중에는 아무것도 표시하지 않고, 확인이 필요한 상태만 표시한다.
const LABEL={offline:'오프라인, 이 기기에 저장됨',error:'계정 저장 확인 필요',conflict:'저장 내용 충돌'};
function notice(){
  const phase=cloud.phase,show=failure||phase==='error'||phase==='conflict';
  $('notice').hidden=!show;
  $('notice-text').textContent=failure||(phase==='conflict'?'다른 기기의 기록과 내용이 다릅니다.':cloud.message);
  $('notice-action').textContent=phase==='conflict'?'선택':'재시도';
}
function onStatus(phase){$('status').textContent=LABEL[phase]||'';$('app').dataset.phase=phase;notice();if(store&&!current)draw()}
$('notice-action').onclick=()=>{failure='';if(cloud.phase==='conflict')showConflict();else cloud.sync();notice()};
function showConflict(){
  if(!cloud.conflict)return;
  const sum=s=>{const g=s?lists(s):[];return `버킷리스트 ${g.length}개, 항목 ${g.reduce((n,x)=>n+items(s,x).length,0)}개`};
  $('ctext').textContent=`계정: ${sum(cloud.conflict.library)}. 이 기기: ${sum(store.state)}. 같은 계정의 Arnit 기록에도 함께 적용됩니다.`;
  if(!$('conflict').open)$('conflict').showModal();
}
$('conflict').onclick=async e=>{
  const which=e.target.dataset?.use;if(!which)return;
  const buttons=$('conflict').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  try{await cloud.resolve(which);failure=''}catch(error){failure=cloud.friendly(error)}
  buttons.forEach(b=>b.disabled=false);$('conflict').close();draw();notice();
};

function gate(message,ready){$('app').hidden=true;$('login').hidden=false;$('login-form').hidden=!ready;$('login-status').textContent=message}
$('login-form').onsubmit=async e=>{
  e.preventDefault();const f=e.target,button=f.querySelector('button');button.disabled=true;$('login-status').textContent='로그인 중';
  try{await cloud.login(f.elements.email.value.trim(),f.elements.password.value);f.reset()}catch(error){$('login-status').textContent=cloud.friendly(error)}finally{button.disabled=false}
};
$('logout').onclick=async()=>{if(confirm('로그아웃하시겠습니까? 같은 브라우저에서 하루결 계정을 쓰는 다른 사이트도 로그아웃됩니다.'))await cloud.logout()};

async function onAuth(user,message){
  drop(false);const turn=++epoch,previous=store;store=null;failure='';
  for(const d of document.querySelectorAll('dialog[open]'))d.close();
  $('list').replaceChildren();await previous?.close();
  if(turn!==epoch)return;
  if(!user){gate(message||'하루결 계정으로 로그인',!!cloud.auth);return}
  const target=new LibraryStore({owner:user.uid});
  try{
    await target.open();
    if(turn!==epoch){target.close();return}
    store=target;
    target.onExternal=async()=>{if(target!==store)return;await target.reload();draw();cloud.changed()};
    $('login').hidden=true;$('app').hidden=false;current=null;route();
    await cloud.connect(target);
  }catch(error){if(turn===epoch){if(store)throw error;gate(error.message,false)}}
}
cloud=new AccountCloud({onAuth,onStatus,onRemote:draw,onConflict:showConflict,isEditing:()=>false});
cloud.start();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
