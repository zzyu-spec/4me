'use strict';
const{chromium}=require('playwright'),assert=require('node:assert/strict');const{seedAccount}=require('./firebase-fixture.cjs');
const BASE=process.env.TASTE_TEST_URL||'http://127.0.0.1:4194/taste-drawer/',URL_=BASE+'bucket.html',SHOTS=process.env.SHOTS;
const PATH='users/alice/arnit/current',alice={uid:'alice',email:'alice@example.com',emailVerified:true},now=new Date().toISOString();
const old={schemaVersion:3,revision:7,groups:[{id:'g1',type:'bucket',title:'옛 목록',description:'',memberIds:['old1'],palette:[],order:1,createdAt:now,updatedAt:now}],items:[{id:'old1',type:'goal',title:'옛 목표',note:'보존',tags:[],createdAt:now,updatedAt:now,done:false},{id:'t1',type:'taste',title:'옛 취향',note:'',tags:['가을'],createdAt:now,updatedAt:now}],categories:['기타'],tags:['가을'],layouts:{},migration:null};
const docs0={[PATH]:{revision:3,payload:JSON.stringify(old),assetIds:[],updated_at:now}};
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM,args:['--no-sandbox']}:{});const errors=[];try{
 const make=async(user,docs,opt={})=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,...opt});await seedAccount(c,user,docs);const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(URL_);return p};
 const docs=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('test-firebase-docs')));
 const put=(p,d)=>p.evaluate(d=>localStorage.setItem('test-firebase-docs',JSON.stringify(d)),d);
 const saved=p=>p.waitForFunction(()=>document.querySelector('#status').textContent==='계정에 저장됨');
 const names=p=>p.locator('#list .t').allTextContents();
 const settle=async p=>{await p.waitForTimeout(1500);await saved(p)};
 const lib0=async q=>JSON.parse((await docs(q))[PATH].payload);
 // 로그인
 const p=await make(null,docs0);await p.locator('#login-form').waitFor();assert.equal(await p.locator('#app').isVisible(),false);if(SHOTS)await p.screenshot({path:SHOTS+'/login.png'});
 const login=async pw=>{await p.fill('[name=email]','alice@example.com');await p.fill('[name=password]',pw);await p.click('.main >> nth=0')};
 await login('wrong');await p.waitForFunction(()=>document.querySelector('#login-status').textContent.includes('비밀번호'));
 await login('test-password');await saved(p);
 // 처음에는 비어 있음
 await p.getByText('버킷리스트 없음').waitFor();assert.equal(await p.locator('#list li').count(),0);assert.equal((await docs(p))[PATH].revision,3);
 const newList=async(q,t)=>{await q.click('#add');await q.fill('#g-name',t);await q.click('#gsave');await q.waitForFunction(t=>document.title===t,t)};
 const newItem=async(q,t)=>{const n=await q.locator('#list li').count();await q.click('#add');await q.fill('#f-name',t);await q.click('#save');await q.locator('#list li').nth(n).waitFor();await q.locator('#dlg').waitFor({state:'hidden'})};
 await p.click('#first');await p.fill('#g-name','2027 버킷리스트');await p.click('#gsave');await p.getByText('항목 없음').waitFor();
 for(const x of ['요가','운동','토익','학점'])await newItem(p,x);
 await p.click('#back');await newList(p,'여행');await newItem(p,'제주도');await p.click('#more');await p.fill('#g-name','여행지');await p.click('#gsave');await p.waitForFunction(()=>document.title==='여행지');
 await p.goBack();await p.waitForFunction(()=>document.title==='버킷리스트');assert.deepEqual(await names(p),['2027 버킷리스트','여행지']);assert.deepEqual(await p.locator('.s').allTextContents(),['0 / 4','0 / 1']);
 await newList(p,'임시');await p.click('#more');p.once('dialog',d=>d.accept());await p.click('#gdel');await p.waitForFunction(()=>document.title==='버킷리스트');assert.deepEqual(await names(p),['2027 버킷리스트','여행지']);
 await p.locator('.o').first().click();await p.waitForFunction(()=>document.title==='2027 버킷리스트');await settle(p);
 assert.deepEqual(await names(p),['요가','운동','토익','학점']);const GID=(await lib0(p)).groups.find(g=>g.title==='2027 버킷리스트').id;
 const lib=async q=>JSON.parse((await docs(q))[PATH].payload);
 const kept=l=>{for(const i of old.items)assert.deepEqual(l.items.find(x=>x.id===i.id),i);assert.deepEqual(l.groups.find(g=>g.id==='g1'),old.groups[0])};
 kept(await lib(p));
 // 달성, 편집, 추가, 삭제
 await p.locator('.c').first().click();await p.waitForFunction(()=>document.querySelector('#count').textContent==='1 / 4');assert.match(await p.locator('.s').first().textContent(),/^\d+월 \d+일$/);
 await p.locator('.o').nth(2).click();await p.fill('#f-sub','목표 점수');await p.selectOption('#f-when','6');await p.click('#save');await p.locator('#dlg').waitFor({state:'hidden'});assert.equal(await p.locator('.s').nth(2).textContent(),'목표 점수 · 6월');
 await p.click('#add');await p.fill('#f-name','<b>여행</b>');await p.click('#save');await p.locator('#dlg').waitFor({state:'hidden'});assert.equal((await names(p))[4],'<b>여행</b>');
 await p.locator('.o').nth(1).click();p.once('dialog',d=>d.accept());await p.click('#del');await p.locator('#dlg').waitFor({state:'hidden'});assert.deepEqual(await names(p),['요가','토익','학점','<b>여행</b>']);assert.deepEqual(await p.locator('.n').allTextContents(),['1','2','3','4']);
 await settle(p);kept(await lib(p));
 await p.reload();await p.locator('#list li').nth(3).waitFor();assert.equal((await names(p)).length,4);
 // 다른 기기(맥북)
 const q=await make(alice,await docs(p),{viewport:{width:1280,height:800},isMobile:false,hasTouch:false});await q.locator('#list li').nth(1).waitFor();await q.locator('.o').first().click();await q.locator('#list li').nth(3).waitFor();await saved(q);assert.deepEqual(await names(q),await names(p));assert.equal((await lib(q)).groups.filter(g=>g.view==='simple'&&!g.deletedAt).length,2);
 await q.click('#add');await q.fill('#f-name','맥북에서 추가');await q.click('#save');await q.locator('#list li').nth(4).waitFor();await settle(q);
 await put(p,await docs(q));await p.reload();await p.waitForFunction(()=>document.querySelectorAll('#list li').length===5);assert.equal((await names(p))[4],'맥북에서 추가');
 // 100개
 const many=await docs(q),l=JSON.parse(many[PATH].payload),g=l.groups.find(g=>g.id===GID);for(let n=6;n<=100;n++){l.items.push({...old.items[0],id:'m'+n,title:'항목 '+n,note:''});g.memberIds.push('m'+n)}many[PATH].payload=JSON.stringify(l);many[PATH].revision++;
 await put(p,many);await p.reload();await p.waitForFunction(()=>document.querySelector('#count').textContent==='1 / 100');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
 // 서버 저장 실패: 기기에는 남고 표시됨
 await settle(p);await p.evaluate(()=>window.testDenyCloud=true);await p.locator('.c').nth(1).click();await p.locator('#notice').waitFor();assert.equal(await p.locator('#count').textContent(),'2 / 100');await p.evaluate(()=>window.testDenyCloud=false);await p.click('#notice-action');await saved(p);
 // 충돌: 자동으로 덮어쓰지 않음
 await p.evaluate(k=>{const d=JSON.parse(localStorage.getItem('test-firebase-docs')),v=JSON.parse(d[k].payload);v.items.find(i=>i.title==='학점').title='학점 4.0';d[k].payload=JSON.stringify(v);d[k].revision++;localStorage.setItem('test-firebase-docs',JSON.stringify(d))},PATH);
 await p.locator('.c').nth(2).click();await p.locator('#conflict').waitFor();if(SHOTS)await p.screenshot({path:SHOTS+'/conflict.png'});await p.click('[data-use=remote]');await p.locator('#conflict').waitFor({state:'hidden'});assert.equal((await names(p))[2],'학점 4.0');
 // 아르닛에는 표시되지 않음, 계정 분리, 로그아웃
 await p.goto(BASE+'#buckets');await p.locator('#content').getByText('옛 목록').first().waitFor();assert.equal(await p.locator('#content').getByText('여행지').count(),0);await p.evaluate(()=>location.hash='#all-items');await p.waitForFunction(()=>document.querySelector('#content').dataset.route==='all-items');const shown=await p.locator('#content').textContent();assert(shown.includes('옛 목표')&&shown.includes('옛 취향')&&!shown.includes('요가')&&!shown.includes('항목 50'));await p.evaluate(()=>location.hash='#trash');await p.waitForFunction(()=>document.querySelector('#content').dataset.route==='trash');assert(!(await p.locator('#content').textContent()).includes('운동'));await p.goto(URL_+'#'+GID);await p.locator('#list li').nth(99).waitFor();
 await p.click('#back');p.once('dialog',d=>d.accept());await p.click('#logout');await p.locator('#login-form').waitFor();assert.equal(await p.locator('#list li').count(),0);
 await p.fill('[name=email]','bob@example.com');await p.fill('[name=password]','test-password');await p.click('.main >> nth=0');await saved(p);await p.getByText('버킷리스트 없음').waitFor();assert.equal(await p.locator('#list li').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS bucket');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
