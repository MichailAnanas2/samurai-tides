'use strict';
/* Самураи прилива — vanilla JS, no dependencies. */
const W = 1280, H = 720, WATER = 278;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const lerp = (a,b,t)=>a+(b-a)*t;
const dist2 = (ax,ay,bx,by)=>{const dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;};
function hash(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
function fmtTime(s){s=Math.max(0,Math.floor(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}

/* ---------- safe storage ---------- */
const store={mem:{},get(k){try{return window.localStorage.getItem(k);}catch(e){return k in this.mem?this.mem[k]:null;}},set(k,v){try{window.localStorage.setItem(k,v);}catch(e){this.mem[k]=v;}}};
function loadJSON(k,fb){try{const v=store.get(k);return v?JSON.parse(v):fb;}catch(e){return fb;}}
const settings=Object.assign({volume:80,muted:false},loadJSON('samuraiTidesSettings',{}));
const bests=loadJSON('samuraiTidesBest',{})||{};
function saveSettings(){settings.volume=clamp(+settings.volume||0,0,100);settings.muted=!!settings.muted;store.set('samuraiTidesSettings',JSON.stringify(settings));applySettingsToAudio();}
function saveBests(){store.set('samuraiTidesBest',JSON.stringify(bests));}

/* ---------- data ---------- */
const HEROES={
  genzo:{name:'Гэндзо',maxHp:4,speed:368,response:4.6,cooldown:3.2,abilityLabel:'Рывок',img:'genzo',accent:'#31485e',trim:'#9db6c9'},
  aya:{name:'Ая',maxHp:3,speed:408,response:6.4,cooldown:6,abilityLabel:'Сонар',img:'aya',accent:'#275e57',trim:'#a8d3bd'},
  ren:{name:'Рэн',maxHp:3,speed:492,response:2.7,cooldown:2.4,abilityLabel:'Прыжок',img:'ren',accent:'#7a3b26',trim:'#f0b184'}
};
const ROUTE_META={
  village:{name:'Затопленная деревня',length:6400,seed:11,spacing:620,par:100,laneOff:0,
    pal:{sky1:'#ecca8f',sky2:'#bd9260',far:'#826647',mid:'#6e5136',water1:'#376a6d',water2:'#14343a',sunken:'#54402c',accent:'#e9a83a',wave:3},next:'reef'},
  reef:{name:'Риф фонарей',length:7200,seed:23,spacing:560,par:118,laneOff:1,
    pal:{sky1:'#dfc184',sky2:'#a17d52',far:'#71604a',mid:'#5c4832',water1:'#206066',water2:'#0d2f36',sunken:'#4a3a30',accent:'#d97b4f',wave:4},next:'storm'},
  storm:{name:'Штормовой пролив',length:7900,seed:37,spacing:600,par:138,laneOff:2,
    pal:{sky1:'#a8ab96',sky2:'#626a60',far:'#4c5047',mid:'#403931',water1:'#2c5056',water2:'#0e262c',sunken:'#38322b',accent:'#e9c46a',wave:7},next:null}
};
const ROUTE_ORDER=['village','reef','storm'];

/* ---------- underwater enemies (explicit deterministic patrol tables) ----------
   Scene hooks only: patrol centres here, collision is a modest circle at the
   enemy centre, separate from painted scenery and wall/barricade AABBs.
   No spawns in the first ~650px; every entry is >280px from a mandatory wall x
   and charge/pulse travel stays well short of the wall gaps. */
const ENEMY_TABLES={
  village:[ // gentle first route: 2 enemies
    {type:'eel',x:3400,y:WATER+230,amp:85,speed:0.9,phase:0.7,trigger:185},
    {type:'jelly',x:3950,y:WATER+190,amp:52,speed:0.75,phase:2.1,trigger:170}
  ],
  reef:[ // 4 enemies
    {type:'eel',x:1650,y:WATER+180,amp:75,speed:1.0,phase:1.3,trigger:195},
    {type:'jelly',x:2600,y:WATER+212,amp:58,speed:0.85,phase:3.4,trigger:180},
    {type:'eel',x:3800,y:WATER+140,amp:90,speed:1.05,phase:4.2,trigger:200},
    {type:'jelly',x:5000,y:WATER+200,amp:60,speed:0.9,phase:5.1,trigger:185}
  ],
  storm:[ // 5 enemies, faster charges/pulses
    {type:'eel',x:1580,y:WATER+280,amp:80,speed:1.1,phase:0.4,trigger:200},
    {type:'eel',x:2900,y:WATER+230,amp:70,speed:1.2,phase:2.8,trigger:200},
    {type:'jelly',x:3750,y:WATER+210,amp:62,speed:1.0,phase:1.9,trigger:195},
    {type:'eel',x:4900,y:WATER+150,amp:80,speed:1.25,phase:5.6,trigger:215},
    {type:'jelly',x:6200,y:WATER+200,amp:65,speed:1.05,phase:3.9,trigger:200}
  ]
};
const ENEMY_KINDS={
  eel:{radius:25,tele:0.45,chargeDur:0.42,chargeDist:115,returnDur:0.9,coolTime:2.6,boxW:124,boxH:54},
  jelly:{radius:23,tele:0.5,chargeDur:0.38,chargeDist:88,returnDur:1.0,coolTime:2.8,boxW:68,boxH:92}
};
function buildEnemies(id){
  return ENEMY_TABLES[id].map(src=>{
    const k=ENEMY_KINDS[src.type];
    return Object.assign({},src,{kind:k,radius:k.radius,mode:'patrol',timer:0,cool:0,
      cx:src.x,cy:src.y,anchorX:src.x,anchorY:src.y,fromX:src.x,fromY:src.y,dirX:1,dirY:0});
  });
}

/* ---------- images (hero cutouts preserved 4:1; v2 worlds/enemies/props with cache-busting query) ---------- */
const ASSET_V='?v=2';
const heroImgs={};
for(const k in HEROES){const im=new Image();im.decoding='async';im.src='assets/'+HEROES[k].img+'.webp';heroImgs[k]=im;}
// side_scroll_mode: scenery-only parallax plates (see drawWorldArt); collision stays in route data.
const worldImgs={};
ROUTE_ORDER.forEach(id=>{const im=new Image();im.decoding='async';im.src='assets/'+id+'-world.webp'+ASSET_V;worldImgs[id]=im;});
const enemyImgs={};
['eel','jelly'].forEach(k=>{const im=new Image();im.decoding='async';im.src='assets/'+k+'-enemy.webp'+ASSET_V;enemyImgs[k]=im;});
const propImgs={rock:new Image(),wood:new Image()};
propImgs.rock.decoding='async';propImgs.rock.src='assets/rock-prop.webp'+ASSET_V;
propImgs.wood.decoding='async';propImgs.wood.src='assets/wood-prop.webp'+ASSET_V;
function imgLoaded(im){return !!(im&&im.complete&&im.naturalWidth>0);}

/* ---------- audio (created only after first interaction; preloaded Audio elements) ---------- */
let sounds=null,music=null;
function ensureAudio(){
  if(sounds)return;
  sounds={};
  ['splash','dash','scan','pickup','bump','win','click'].forEach(n=>{
    const a=new Audio('assets/'+n+'.wav'+ASSET_V);a.preload='auto';a.volume=settings.muted?0:settings.volume/100;sounds[n]=a;
  });
  music=new Audio('assets/tides-score.mp3'+ASSET_V);music.preload='none';music.loop=true;music.volume=musicVolume();
}
function musicVolume(){return settings.muted?0:0.22*(settings.volume/100);}
function applySettingsToAudio(){if(!sounds)return;const v=settings.muted?0:settings.volume/100;for(const k in sounds)sounds[k].volume=v;if(music)music.volume=musicVolume();}
function playSound(n){if(!sounds)return;const a=sounds[n];if(!a)return;a.volume=settings.muted?0:settings.volume/100;if(settings.muted||settings.volume<=0)return;try{a.currentTime=0;const p=a.play();if(p&&p.catch)p.catch(()=>{});}catch(e){}}
function playMusic(){ensureAudio();if(!music)return;music.volume=musicVolume();if(settings.muted||settings.volume<=0||document.hidden)return;try{const p=music.play();if(p&&p.catch)p.catch(()=>{});}catch(e){}}
function pauseMusic(){if(!music)return;try{music.pause();}catch(e){}}
document.addEventListener('pointerdown',()=>ensureAudio(),{once:true});
document.addEventListener('keydown',()=>ensureAudio(),{once:true});

/* ---------- route building (authored, navigable patterns) ---------- */
function buildRoute(id){
  const meta=ROUTE_META[id];
  let s=(meta.seed*2654435761)>>>0;
  const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  const L=meta.length;
  const walls=[
    {x:Math.round(L*0.42),w:56,mainY:WATER+200,mainH:140,shortY:WATER+342,shortH:112,revealed:false},
    {x:Math.round(L*0.74),w:56,mainY:WATER+80,mainH:140,shortY:WATER+342,shortH:112,revealed:false}
  ];
  const barricades=[0.28,0.58].map(f=>({x:Math.round(L*f),y:WATER+122,w:38,h:196,broken:false}));
  const specials=walls.map(w=>w.x).concat(barricades.map(b=>b.x));
  const obstacles=[],talismans=[],debris=[],currents=[];
  const lanes=[WATER+80,WATER+200,WATER+320];
  const seq=[0,1,2,1,0,1,2,1];
  const guide=[{x:60,y:WATER+120}];
  const addTal=(x,y,cache)=>talismans.push({x:x,y:y,cache:!!cache,revealed:false,taken:false,phase:rnd()*6.28});
  // opening, forgiving
  for(let i=0;i<4;i++)addTal(430+i*120,WATER+105+Math.sin(i*1.2)*22,false);
  let idx=0;
  for(let x=1180;x<L-1050;x+=meta.spacing,idx++){
    const li=seq[(idx+meta.laneOff)%seq.length];
    const safeY=lanes[li];
    guide.push({x:x,y:safeY});
    if(specials.some(sx=>Math.abs(sx-x)<300))continue;
    const kind=id==='reef'?'coral':'rock';
    if(li>0){ // pillar down from the surface, ending well above the safe lane
      const endY=safeY-132;
      obstacles.push({x:x,y:WATER-52,w:58+rnd()*16,h:endY-(WATER-52),kind:kind});
    }else{    // rock up from the bottom, ending well below the safe lane
      const endY=safeY+132;
      obstacles.push({x:x,y:endY,w:58+rnd()*16,h:H-endY+24,kind:kind});
    }
    const farLane=li===0?2:(li===2?0:(idx%2?0:2));
    obstacles.push({x:x+205,y:lanes[farLane]-54,w:104,h:108,kind:kind});
    addTal(x-140,safeY,false);addTal(x+55,safeY-8,false);addTal(x+250,safeY+6,false);
    if(idx%3===1) debris.push({x:x+95,y:lanes[farLane],r:28,bob:10,phase:rnd()*6.28,moveAmp:id==='storm'?55:0,moveSpeed:0.7+rnd()*0.4,cx:0,cy:0});
    if(id==='storm'&&idx%2===0)currents.push({x:x-40,y:WATER+10,w:200,h:H-WATER-20,fx:0,fy:(idx%4===0?-135:150),kind:'column'});
  }
  // shortcut walls: guide passes through the ever-open main gap
  walls.forEach(w=>guide.push({x:w.x+28,y:w.mainY}));
  barricades.forEach(b=>{addTal(b.x-105,b.y+b.h/2,false);addTal(b.x+105,b.y+b.h/2,false);guide.push({x:b.x+19,y:b.y-52});});
  // Aya caches just beyond shortcut gaps + one mid-route cache
  walls.forEach(w=>addTal(w.x+150,w.shortY,true));
  addTal(Math.round(L*0.62),WATER+250,true);
  // currents by mood
  if(id==='village'){
    currents.push({x:1750,y:WATER,w:700,h:H-WATER,fx:58,fy:0,kind:'flow'});
    currents.push({x:3950,y:WATER,w:640,h:H-WATER,fx:66,fy:0,kind:'flow'});
    currents.push({x:4800,y:WATER+180,w:520,h:220,fx:-42,fy:0,kind:'slow'});
  }else if(id==='reef'){
    currents.push({x:walls[0].x-230,y:WATER,w:180,h:H-WATER,fx:0,fy:-150,kind:'column'});
    currents.push({x:walls[1].x-230,y:WATER,w:180,h:H-WATER,fx:0,fy:-150,kind:'column'});
    currents.push({x:2500,y:WATER,w:760,h:H-WATER,fx:78,fy:0,kind:'flow'});
    currents.push({x:5200,y:WATER+220,w:560,h:200,fx:-50,fy:0,kind:'slow'});
  }else{
    currents.push({x:2300,y:WATER,w:760,h:H-WATER,fx:92,fy:0,kind:'flow'});
    currents.push({x:5600,y:WATER,w:700,h:H-WATER,fx:104,fy:0,kind:'flow'});
    currents.push({x:1300,y:WATER+200,w:520,h:200,fx:-55,fy:0,kind:'slow'});
  }
  // final clear approach: talisman arc rising to the beacon
  for(let i=0;i<5;i++){const t=i/4;addTal(L-780+i*130,lerp(WATER+210,WATER+42,t)+Math.sin(t*3)*14,false);}
  guide.push({x:L-620,y:WATER+150},{x:L-320,y:WATER+70},{x:L-140,y:WATER+16});
  guide.sort((a,b)=>a.x-b.x);
  const checkpoints=[{x:Math.round(L*0.33),y:WATER+96,active:false},{x:Math.round(L*0.66),y:WATER+96,active:false}];
  return {id:id,meta:meta,length:L,obstacles:obstacles,talismans:talismans,debris:debris,currents:currents,
    barricades:barricades,walls:walls,checkpoints:checkpoints,guide:guide,enemies:buildEnemies(id),
    beacon:{x:L-138,y:WATER+14},total:talismans.length};
}

/* ---------- game state ---------- */
let screen='menu';
let heroId='genzo',routeId='village';
let route=buildRoute('village');
let player=null,particles=[],scanFx=null,shake=0,shakePitch=0;
let elapsed=0,camX=0,startToken=0,settingsReturn='menu',endMode='won',thudTimer=0,bubbleTimer=0,splashTimer=0,previewMode=true;
let respawn={x:150,y:WATER+120};
function resetPlayer(tx,ty){
  const h=HEROES[heroId];
  player={x:tx||150,y:ty||WATER+120,vx:0,vy:0,hp:h.maxHp,invuln:1.2,cooldown:0,dashTimer:0,scanTimer:0,
    pitch:0,airborne:false,collected:0,caches:0,breaks:0,thud:0,dead:false};
  particles=[];scanFx=null;shake=0;
}
resetPlayer();
function computeScore(){
  if(!player)return 0;
  const normals=player.collected-player.caches;
  let sc=normals*100+player.caches*250+player.breaks*150;
  if(screen==='won')sc+=Math.max(0,Math.round((route.meta.par-elapsed)*8))+player.hp*150;
  return sc;
}
function __tideState(){
  return {screen:screen,hero:heroId,route:routeId,x:player?Math.round(player.x):0,y:player?Math.round(player.y):0,
    hp:player?player.hp:0,collectibles:player?player.collected:0,elapsed:+elapsed.toFixed(2),
    enemies:route.enemies?route.enemies.length:0,
    cooldown:player?+Math.max(0,player.cooldown).toFixed(2):0,state:screen,
    viewWidth:Math.round(viewWidth),camX:Math.round(camX),scaleCss:+scaleCss.toFixed(3),
    fullscreen:!!(document.fullscreenElement||document.webkitFullscreenElement),
    best:bests[routeId]?Object.assign({},bests[routeId]):null};
}
window.__tideState=__tideState;

/* ---------- particles ---------- */
function spawnP(o){particles.push(Object.assign({x:0,y:0,vx:0,vy:0,life:0.6,max:0.6,size:3,color:'#ffe9b8',type:'spark'},o));if(particles.length>420)particles.splice(0,particles.length-420);}
function burst(x,y,n,color,type,spd){
  for(let i=0;i<n;i++){const a=Math.random()*6.283,v=(0.3+Math.random()*0.7)*(spd||160);
    spawnP({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-30,life:0.4+Math.random()*0.5,max:0.9,size:2+Math.random()*3,color:color,type:type||'spark'});}
}
function splashParticles(x,y,n,power){
  for(let i=0;i<n;i++)spawnP({x:x+(Math.random()-0.5)*70,y:y,vx:(Math.random()-0.5)*260,vy:-120-Math.random()*(power||260),life:0.45+Math.random()*0.4,max:0.85,size:2+Math.random()*3.4,color:Math.random()<0.5?'#dff3ee':'#ffe9b8',type:'drop'});
}
function updateParticles(dt){
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;if(p.life<=0){particles.splice(i,1);continue;}
    if(p.type==='drop')p.vy+=900*dt;
    else if(p.type==='bubble'){p.vy-=60*dt;p.vx+=Math.sin(p.life*9+p.x)*22*dt;}
    else if(p.type==='splinter'){p.vy+=260*dt;p.vx*=0.98;}
    else{p.vy-=20*dt;p.vx*=0.985;}
    p.x+=p.vx*dt;p.y+=p.vy*dt;}
}

/* ---------- input ---------- */
const keys=new Set();
let joyVec={x:0,y:0},joyId=null;
function clearInputs(){keys.clear();joyVec={x:0,y:0};joyId=null;const k=$('joystickKnob');if(k)k.style.transform='translate(-50%,-50%)';}
function focusedButton(e){
  let btn=(e&&e.target&&e.target.tagName==='BUTTON')?e.target:null;
  if(!btn&&document.activeElement&&document.activeElement.tagName==='BUTTON')btn=document.activeElement;
  if(!btn||btn.disabled)return null;
  let node=btn;
  while(node){if(node.classList&&node.classList.contains('hidden'))return null;node=node.parentNode||node.parentElement;}
  return btn;
}
window.addEventListener('keydown',e=>{
  ensureAudio();
  const tag=(e.target&&e.target.tagName)||'';
  if(e.code==='Escape'){
    if(screen==='settings'){backFromSettings();}
    else if(screen==='playing'){pauseGame();}
    else if(screen==='paused'){resumeGame();}
    return;
  }
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
  const kbBtn=focusedButton(e);
  if((e.code==='Enter'||e.key==='Enter')&&kbBtn){e.preventDefault();if(!e.repeat)kbBtn.click();return;}
  if(e.code==='Space'&&kbBtn&&screen!=='playing'){e.preventDefault();return;}
  if(screen!=='playing')return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.code==='Space'&&!e.repeat)triggerAbility();
  keys.add(e.code);
});
window.addEventListener('keyup',e=>{
  keys.delete(e.code);
  if(e.code==='Space'&&screen!=='playing'){
    const tag=(e.target&&e.target.tagName)||'';
    if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
    const btn=focusedButton(e);
    if(btn){e.preventDefault();btn.click();}
  }
});
window.addEventListener('blur',()=>{clearInputs();if(screen==='playing')pauseGame();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseMusic();if(screen==='playing')pauseGame();clearInputs();}});

const joyEl=$('joystick'),knobEl=$('joystickKnob');
function joyUpdate(e){
  const r=joyEl.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  let dx=(e.clientX-cx)/(r.width/2),dy=(e.clientY-cy)/(r.height/2);
  const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}
  joyVec={x:dx,y:dy};
  const travel=Math.max(10,(r.width-knobEl.offsetWidth)/2-2);
  knobEl.style.transform='translate(-50%,-50%) translate('+(dx*travel)+'px,'+(dy*travel)+'px)';
}
joyEl.addEventListener('pointerdown',e=>{ensureAudio();if(e.pointerType!=='mouse')document.body.classList.add('touch');joyId=e.pointerId;try{joyEl.setPointerCapture(e.pointerId);}catch(err){}joyUpdate(e);e.preventDefault();});
joyEl.addEventListener('pointermove',e=>{if(e.pointerId===joyId)joyUpdate(e);});
function joyEnd(e){if(!e||e.pointerId===undefined||e.pointerId===joyId){joyId=null;joyVec={x:0,y:0};knobEl.style.transform='translate(-50%,-50%)';}}
joyEl.addEventListener('pointerup',joyEnd);joyEl.addEventListener('pointercancel',joyEnd);joyEl.addEventListener('lostpointercapture',joyEnd);
joyEl.addEventListener('contextmenu',e=>e.preventDefault());

function bindAbility(el,touchButton){
  el.addEventListener('pointerdown',e=>{
    ensureAudio();
    if(touchButton||e.pointerType==='touch'||e.pointerType==='pen')document.body.classList.add('touch');
    try{el.setPointerCapture(e.pointerId);}catch(err){}
    e.preventDefault();triggerAbility();
  });
  // Keyboard/AT activation arrives as a click with detail 0; a mouse/touch tap already fired on pointerdown (detail 1), so ignore that companion click.
  el.addEventListener('click',e=>{if(e.detail)return;triggerAbility();});
  el.addEventListener('lostpointercapture',()=>{});
  el.addEventListener('contextmenu',e=>e.preventDefault());
}
bindAbility($('abilityBtn'),true);bindAbility($('abilityBtnDesktop'),false);
if(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches)document.body.classList.add('touch');

function inputVec(){
  let x=0,y=0;
  if(keys.has('KeyA')||keys.has('ArrowLeft'))x-=1;
  if(keys.has('KeyD')||keys.has('ArrowRight'))x+=1;
  if(keys.has('KeyW')||keys.has('ArrowUp'))y-=1;
  if(keys.has('KeyS')||keys.has('ArrowDown'))y+=1;
  if(Math.abs(joyVec.x)>0.14||Math.abs(joyVec.y)>0.14){x=joyVec.x;y=joyVec.y;}
  const m=Math.hypot(x,y);if(m>1){x/=m;y/=m;}
  return {x:x,y:y};
}

/* ---------- ability ---------- */
function announce(txt){$('announcer').textContent=txt;}
function triggerAbility(){
  if(screen!=='playing'||!player||player.cooldown>0)return;
  ensureAudio();
  const h=HEROES[heroId],inp=inputVec();
  if(heroId==='genzo'){
    player.dashTimer=0.48;player.cooldown=h.cooldown;
    const dir=inp.x<-0.15?-1:1;
    player.vx=dir*920;player.vy=(Math.abs(inp.y)>0.15?inp.y*520:player.vy*0.25);
    playSound('dash');burst(player.x-40,player.y,10,'#cfe6ef','drop',220);
    announce('Рывок Гэндзо');
  }else if(heroId==='aya'){
    player.cooldown=h.cooldown;player.scanTimer=7;
    scanFx={x:player.x,y:player.y,t:0};
    playSound('scan');
    let found=0;
    route.talismans.forEach(t=>{if(t.cache&&!t.revealed&&dist2(player.x,player.y,t.x,t.y)<950*950){t.revealed=true;found++;burst(t.x,t.y,12,'#9fe8d8','spark',170);}});
    route.walls.forEach(w=>{if(!w.revealed&&Math.abs(w.x-player.x)<950){w.revealed=true;found++;burst(w.x+28,w.shortY,12,'#9fe8d8','spark',170);}});
    announce(found?('Сонар открыл ' +found+' секрет(а)'):'Сонар: рядом секретов нет — плывите дальше');
  }else{ // ren
    player.cooldown=h.cooldown;
    const nearSurf=player.y<WATER+95;
    if(nearSurf){player.vy=-810;player.vx=Math.max(player.vx,540);splashParticles(player.x,WATER,26,380);playSound('splash');setTimeout(()=>playSound('dash'),30);}
    else{player.vy=-540;player.vx=Math.max(player.vx,580);burst(player.x,player.y,16,'#dff3ee','bubble',240);playSound('dash');}
    announce('Прыжок Рэна');
  }
}

/* ---------- collisions ---------- */
function circleRectPush(px,py,r,rc){
  const cx=clamp(px,rc.x,rc.x+rc.w),cy=clamp(py,rc.y,rc.y+rc.h);
  let dx=px-cx,dy=py-cy;const d2=dx*dx+dy*dy;
  if(d2>=r*r)return null;
  if(d2<0.0001){ // centre inside: push out along smallest penetration side
    const left=px-rc.x,right=rc.x+rc.w-px,top=py-rc.y,bottom=rc.y+rc.h-py;
    const m=Math.min(left,right,top,bottom);
    if(m===left)return{x:-1,y:0,depth:left+r,trueD:true};
    if(m===right)return{x:1,y:0,depth:right+r,trueD:true};
    if(m===top)return{x:0,y:-1,depth:top+r,trueD:true};
    return{x:0,y:1,depth:bottom+r,trueD:true};
  }
  const d=Math.sqrt(d2);return{x:dx/d,y:dy/d,depth:r-d};
}
function wallSegments(w){
  const segs=[];const top=36,bottom=H+10;
  const gaps=[[w.mainY-w.mainH/2,w.mainY+w.mainH/2]];
  if(w.revealed)gaps.push([w.shortY-w.shortH/2,w.shortY+w.shortH/2]);
  gaps.sort((a,b)=>a[0]-b[0]);
  let cur=top;
  gaps.forEach(g=>{if(g[0]>cur)segs.push({x:w.x,y:cur,w:w.w,h:g[0]-cur});cur=Math.max(cur,g[1]);});
  if(cur<bottom)segs.push({x:w.x,y:cur,w:w.w,h:bottom-cur});
  return segs;
}
function takeDamage(hx,hy){
  if(player.invuln>0||player.dashTimer>0||screen!=='playing')return;
  player.hp-=1;player.invuln=1.5;player.vx=-330;
  player.vy+=(player.y<hy?-190:190);
  shake=9;playSound('bump');burst(player.x,player.y,14,'#e8a06a','spark',220);
  announce('Столкновение. Осталось сердец: '+player.hp);
  updateHUD(true);
  if(player.hp<=0)defeat();
}
function debrisPos(d,t){
  d.cx=d.x+(d.moveAmp?Math.sin(t*d.moveSpeed+d.phase)*d.moveAmp:0);
  d.cy=d.y+Math.sin(t*1.25+d.phase)*(d.bob||8);
}
function resolveCollisions(t){
  const r=30;
  route.obstacles.forEach(o=>{
    const p=circleRectPush(player.x,player.y,r,o);
    if(!p)return;
    player.x+=p.x*p.depth;player.y+=p.y*p.depth;
    takeDamage(o.x+o.w/2,o.y+o.h/2);
  });
  route.walls.forEach(w=>{
    wallSegments(w).forEach(s=>{
      const p=circleRectPush(player.x,player.y,r,s);
      if(!p)return;
      player.x+=p.x*p.depth;player.y+=p.y*p.depth;
      takeDamage(s.x+s.w/2,s.y+s.h/2);
    });
  });
  route.barricades.forEach(b=>{
    if(b.broken)return;
    const p=circleRectPush(player.x,player.y,r,b);
    if(!p)return;
    if(player.dashTimer>0){
      b.broken=true;player.breaks++;
      for(let i=0;i<16;i++)spawnP({x:b.x+19,y:b.y+Math.random()*b.h,vx:80+Math.random()*260,vy:(Math.random()-0.5)*320,life:0.7,max:0.7,size:3+Math.random()*4,color:Math.random()<0.5?'#a97c46':'#7c572e',type:'splinter'});
      playSound('bump');announce('Баррикада сломана');return;
    }
    player.x+=p.x*p.depth;player.y+=p.y*p.depth;
    if(Math.abs(p.x)>0.7){player.vx=p.x<0?Math.min(player.vx,-60):Math.max(player.vx,60);if(player.thud<=0){playSound('bump');player.thud=0.5;shake=Math.max(shake,3);}}
  });
  route.debris.forEach(d=>{
    debrisPos(d,t);
    const dd=Math.hypot(player.x-d.cx,player.y-d.cy);
    if(dd<r+d.r&&dd>0.01){
      const push=(r+d.r-dd),nx=(player.x-d.cx)/dd,ny=(player.y-d.cy)/dd;
      player.x+=nx*push;player.y+=ny*push;
      takeDamage(d.cx,d.cy);
    }
  });
}

/* ---------- underwater enemies ---------- */
function enemyPatrolCenter(e,t){
  if(e.type==='eel')return {x:e.x+Math.sin(t*e.speed+e.phase)*e.amp,y:e.y+Math.sin(t*e.speed*2.6+e.phase*1.7)*9};
  return {x:e.x+Math.sin(t*e.speed*0.7+e.phase)*16,y:e.y+Math.sin(t*e.speed+e.phase)*e.amp};
}
function enemyCenter(e,t){
  if(e.mode==='patrol'){const c=enemyPatrolCenter(e,t);e.cx=c.x;e.cy=c.y;return c;}
  return {x:e.cx,y:e.cy};
}
function updateEnemies(dt,t){
  if(!player||!route.enemies)return;
  route.enemies.forEach(e=>{
    e.cool=Math.max(0,e.cool-dt);
    if(e.mode==='patrol'){
      const c=enemyCenter(e,t);
      const dx=player.x-c.x,dy=player.y-c.y,d=Math.hypot(dx,dy);
      if(d<e.trigger&&d>0.01&&e.cool<=0){
        e.mode='tele';e.timer=e.kind.tele;e.anchorX=c.x;e.anchorY=c.y;e.cx=c.x;e.cy=c.y;
        e.dirX=dx/d;e.dirY=dy/d; // locked at telegraph start: charge is straight, evade above/below
      }
    }else if(e.mode==='tele'){
      e.timer-=dt;
      if(e.timer<=0){e.mode='charge';e.timer=e.kind.chargeDur;}
    }else if(e.mode==='charge'){
      e.timer-=dt;
      const p=clamp(1-e.timer/e.kind.chargeDur,0,1),ease=1-Math.pow(1-p,2);
      e.cx=e.anchorX+e.dirX*e.kind.chargeDist*ease;
      e.cy=e.anchorY+e.dirY*e.kind.chargeDist*ease;
      if(e.timer<=0){e.mode='return';e.timer=e.kind.returnDur;e.fromX=e.cx;e.fromY=e.cy;}
    }else if(e.mode==='return'){
      e.timer-=dt;
      const p=clamp(1-e.timer/e.kind.returnDur,0,1),sm=p*p*(3-2*p),c=enemyPatrolCenter(e,t);
      e.cx=lerp(e.fromX,c.x,sm);e.cy=lerp(e.fromY,c.y,sm);
      if(e.timer<=0){e.mode='patrol';e.cool=e.kind.coolTime;}
    }
    const c=enemyCenter(e,t);
    const rr=30+e.radius; // modest contact circle; takeDamage/invulnerability handles the single hit
    if(dist2(player.x,player.y,c.x,c.y)<rr*rr)takeDamage(c.x,c.y);
  });
}

/* ---------- update ---------- */
function updatePlayer(dt,t){
  const h=HEROES[heroId],inp=inputVec();
  player.cooldown=Math.max(0,player.cooldown-dt);
  player.invuln=Math.max(0,player.invuln-dt);
  player.dashTimer=Math.max(0,player.dashTimer-dt);
  player.scanTimer=Math.max(0,(player.scanTimer||0)-dt);
  player.thud=Math.max(0,(player.thud||0)-dt);
  elapsed+=dt;
  const wasAir=player.airborne;
  player.airborne=player.y<WATER-16;
  if(player.dashTimer<=0){
    if(player.airborne){
      player.vy+=1380*dt;
      const tvx=inp.x*h.speed*0.78;
      player.vx+=(tvx-player.vx)*(1-Math.exp(-2.2*dt));
      if(inp.y>0.3)player.vy+=500*dt;
    }else{
      const k=1-Math.exp(-h.response*dt);
      player.vx+=(inp.x*h.speed-player.vx)*k;
      player.vy+=(inp.y*h.speed*0.95-player.vy)*k;
    }
  }
  // currents
  if(!player.airborne){
    route.currents.forEach(c=>{
      if(player.x>c.x&&player.x<c.x+c.w&&player.y>c.y&&player.y<c.y+c.h){
        player.vx+=c.fx*dt*1.35;player.vy+=c.fy*dt*1.5;
      }
    });
  }
  const prevY=player.y,prevAir=player.airborne;
  player.x+=player.vx*dt;player.y+=player.vy*dt;
  player.x=clamp(player.x,36,route.length-64);
  player.y=clamp(player.y,84,H-36);
  const nowAir=player.y<WATER-16;
  if(prevY>=WATER&&player.y<WATER&&Math.abs(player.vy)>160){splashParticles(player.x,WATER,16,300);playSound('splash');}
  if(prevAir&&!nowAir&&player.vy>200){splashParticles(player.x,WATER,22,340);playSound('splash');}
  player.airborne=nowAir;
  resolveCollisions(t);
  updateEnemies(dt,t);
  if(screen!=='playing')return;
  // bubbles / wake / surface foam
  bubbleTimer-=dt;splashTimer-=dt;
  const spd=Math.hypot(player.vx,player.vy);
  if(!player.airborne&&player.y>WATER+24&&bubbleTimer<=0&&spd>90){
    bubbleTimer=0.09;
    spawnP({x:player.x-58,y:player.y+(Math.random()-0.5)*16,vx:-70-Math.random()*60,vy:-24-Math.random()*36,life:0.8,max:0.8,size:1.6+Math.random()*2.6,color:'#cfeee8',type:'bubble'});
  }
  if(Math.abs(player.y-WATER)<46&&spd>140&&splashTimer<=0){
    splashTimer=0.14;
    spawnP({x:player.x-52,y:WATER+3,vx:-90-Math.random()*80,vy:-20-Math.random()*40,life:0.55,max:0.55,size:2+Math.random()*2.4,color:'#e6f4ec',type:'drop'});
  }
  if(player.dashTimer>0)spawnP({x:player.x-60,y:player.y+(Math.random()-0.5)*26,vx:-260,vy:(Math.random()-0.5)*60,life:0.34,max:0.34,size:3.4,color:'#ffe2ae',type:'spark'});
  // talismans
  route.talismans.forEach(tl=>{
    if(tl.taken)return;
    if(tl.cache&&!tl.revealed)return;
    if(dist2(player.x,player.y,tl.x,tl.y)<56*56){
      tl.taken=true;player.collected++;if(tl.cache)player.caches++;
      burst(tl.x,tl.y,tl.cache?20:12,tl.cache?'#9fe8d8':'#ffd166','spark',190);
      playSound('pickup');updateHUD(true);
      announce(tl.cache?'Тайник открыт':'Талисман собран');
    }
  });
  // checkpoints
  route.checkpoints.forEach(cp=>{
    if(!cp.active&&player.x>=cp.x){
      cp.active=true;respawn={x:cp.x-30,y:WATER+130};
      burst(cp.x,cp.y,16,'#ffd98f','spark',180);playSound('pickup');announce('Контрольный фонарь зажжён');
    }
  });
  // beacon
  const b=route.beacon;
  if(dist2(player.x,player.y,b.x,b.y)<88*88)finishGame();
}
function updateParticlesAndFx(dt){
  updateParticles(dt);
  if(scanFx){scanFx.t+=dt*1.15;if(scanFx.t>1.4)scanFx=null;}
  shake*=Math.pow(0.001,dt*0.9);if(shake<0.05)shake=0;
}

/* ---------- drawing helpers ---------- */
function drawSeaweed(x,baseY,scale,phase,color){
  ctx.strokeStyle=color;ctx.lineWidth=5*scale;ctx.lineCap='round';
  for(let i=-1;i<=1;i++){
    const bx=x+i*13*scale,top=baseY-(52+((i+1)*17)%34)*scale;
    const sway=Math.sin(performance.now()/900+phase+i*1.3)*12*scale;
    ctx.beginPath();ctx.moveTo(bx,baseY);
    ctx.quadraticCurveTo(bx+sway*0.4,baseY-(baseY-top)*0.5,bx+sway,top);ctx.stroke();
  }
}
function drawMountains(par,seedOff,pal,cam,t){
  const seg=250,start=Math.floor(cam*par/seg)-1,end=start+Math.ceil(viewWidth/seg)+3;
  ctx.fillStyle=pal.far;ctx.beginPath();ctx.moveTo(-40,WATER+34);
  for(let i=start;i<=end;i++){
    const x=i*seg-cam*par;
    const h1=90+hash(i*1.7+seedOff)*130,h2=70+hash(i*2.9+seedOff)*100;
    ctx.lineTo(x+seg*0.32,WATER+30-h1);ctx.lineTo(x+seg*0.58,WATER+24-h2);ctx.lineTo(x+seg,WATER+34);
  }
  ctx.lineTo(viewWidth+40,WATER+34);ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(29,26,20,.5)';ctx.lineWidth=2;ctx.stroke();
}
function drawHouses(par,baseY,seedOff,underwater,cam){
  const seg=196,start=Math.floor(cam*par/seg)-1,end=start+Math.ceil(viewWidth/seg)+3;
  const pal=route.meta.pal;
  for(let i=start;i<=end;i++){
    const r1=hash(i*3.1+seedOff),r2=hash(i*5.7+seedOff+9),r3=hash(i*8.3+seedOff+21);
    const x=i*seg-cam*par+r1*26;
    const w=118+r2*52,h=underwater?86+r2*70:108+r3*96;
    const top=baseY-h;
    const wallC=underwater?shade(pal.sunken,-14):(r3>0.5?'#8a6a44':'#77572f');
    const roofC=underwater?'#40342a':'#4c3823';
    ctx.fillStyle=wallC;ctx.strokeStyle='rgba(20,16,10,.85)';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.rect(x,top,w,h);ctx.fill();ctx.stroke();
    // tiled hip roof
    ctx.fillStyle=roofC;
    ctx.beginPath();ctx.moveTo(x-12,top);ctx.lineTo(x+w*0.22,top-30-r1*16);ctx.lineTo(x+w*0.78,top-30-r1*16);ctx.lineTo(x+w+12,top);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(x+w*0.22,top-30-r1*16);ctx.lineTo(x+w*0.78,top-30-r1*16);ctx.stroke();
    // windows
    ctx.fillStyle=underwater?'rgba(255,196,96,.20)':'rgba(255,205,110,.92)';
    for(let wy=0;wy<2;wy++)for(let wx=0;wx<3;wx++){
      if(hash(i*13+wx*7+wy*31+seedOff)>0.45){ctx.fillStyle=underwater?'rgba(255,196,96,.16)':'rgba(255,205,110,.92)';}
      else ctx.fillStyle='rgba(25,20,14,.75)';
      ctx.fillRect(x+14+wx*(w/3),top+22+wy*38,17,22);
    }
    ctx.fillStyle='rgba(45,32,18,.9)';ctx.fillRect(x+w/2-11,baseY-34,22,34);
    if(!underwater&&r1>0.72){ // warm lantern glow on a corner post
      const lx=x+w+4,ly=top+44+r2*50;
      const g=ctx.createRadialGradient(lx,ly,1,lx,ly,26);g.addColorStop(0,'rgba(255,214,130,.85)');g.addColorStop(1,'rgba(255,190,90,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(lx,ly,26,0,6.29);ctx.fill();
      ctx.fillStyle='#ffdf9e';ctx.fillRect(lx-4,ly-6,8,12);
    }
  }
}
function shade(hex,amt){
  const n=parseInt(hex.slice(1),16);
  let r=(n>>16)+amt,g=((n>>8)&255)+amt,b=(n&255)+amt;
  r=clamp(r,0,255);g=clamp(g,0,255);b=clamp(b,0,255);
  return '#'+((r<<16)|(g<<8)|b).toString(16).padStart(6,'0');
}
function drawBranch(x,y,len,flip,phase){
  ctx.strokeStyle='rgba(28,30,22,.85)';ctx.lineWidth=4;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x,y);
  ctx.quadraticCurveTo(x+flip*len*0.5,y+8,x+flip*len,y+22+Math.sin(phase)*3);ctx.stroke();
  ctx.lineWidth=2;
  for(let i=1;i<5;i++){const bx=x+flip*len*i/5,by=y+22*i/5;
    ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx+flip*16,by-13);ctx.stroke();
    ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx-flip*10,by-12);ctx.stroke();}
}
/* ---------- v2 painted worlds (parallax_layers, scenery only) ----------
   Assets are 1920x1080 (16:9) cross-sections split in-file at y=278/720.
   Each band is drawn full-width at tileW=W (same 16:9, no squash) and tiled
   with LEFT-RIGHT reflected repeat; the in-file split lands exactly on WATER.
   Ground art is non-collision: collision remains the separate route rectangles. */
function drawPropTexture(img,x,y,w,h){
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  const tileH=Math.max(8,w*img.naturalHeight/img.naturalWidth);
  for(let ty=y;ty<y+h;ty+=tileH)ctx.drawImage(img,x,ty,w,tileH);
  ctx.restore();
}
function drawParallaxBand(img,cam,factor,destY,srcY,srcH,destH){
  const tileW=W,shifted=cam*factor,tile0=Math.floor(shifted/tileW),off=shifted-tile0*tileW;
  const tiles=Math.ceil(viewWidth/tileW)+2;
  for(let j=-1;j<tiles;j++){
    const x=-off+j*tileW;if(x>=viewWidth+tileW||x+tileW<=-tileW)continue;
    const mirrored=((tile0+j)%2!==0);
    ctx.save();
    if(mirrored){ctx.translate(x+tileW,0);ctx.scale(-1,1);ctx.drawImage(img,0,srcY,img.naturalWidth,srcH,0,destY,tileW,destH);}
    else ctx.drawImage(img,0,srcY,img.naturalWidth,srcH,x,destY,tileW,destH);
    ctx.restore();
  }
}
function drawWorldArt(img,cam){
  const splitY=Math.round(img.naturalHeight*WATER/H); // 417 of 1080
  drawParallaxBand(img,cam,0.22,0,0,splitY,WATER);
  drawParallaxBand(img,cam,0.55,WATER,splitY,img.naturalHeight-splitY,H-WATER);
}
function drawWater(t,cam,overArt){
  const pal=route.meta.pal;
  if(!overArt){ // fallback only: opaque water block is never drawn over a loaded painting
    const g=ctx.createLinearGradient(0,WATER,0,H);
    g.addColorStop(0,pal.water1);g.addColorStop(1,pal.water2);
    ctx.fillStyle=g;ctx.fillRect(0,WATER,viewWidth,H-WATER+40);
  }
  // god rays (very subtle over painted art, preserving its lighting)
  ctx.save();ctx.globalAlpha=overArt?0.035:0.07;ctx.fillStyle='#ffeec2';
  for(let i=0;i<5;i++){const rx=((i*300+((t*14)%300))- (cam*0.3%300)+viewWidth)%(viewWidth+200)-100;
    ctx.beginPath();ctx.moveTo(rx,WATER);ctx.lineTo(rx+42,WATER);ctx.lineTo(rx+150,H);ctx.lineTo(rx+80,H);ctx.closePath();ctx.fill();}
  ctx.restore();
  // subtle real surface line at WATER (also the painted split, when art is loaded)
  ctx.strokeStyle=overArt?'rgba(236,248,240,.65)':'rgba(236,248,240,.85)';ctx.lineWidth=2.6;ctx.beginPath();
  for(let x=0;x<=viewWidth;x+=16){const y=WATER+Math.sin(x*0.028+t*2.2+cam*0.012)*pal.wave+Math.sin(x*0.006-t*1.1)*2;
    if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
  ctx.stroke();
  ctx.strokeStyle=overArt?'rgba(255,233,184,.22)':'rgba(255,233,184,.35)';ctx.lineWidth=1.4;ctx.beginPath();
  for(let x=0;x<=viewWidth;x+=22){const y=WATER+7+Math.sin(x*0.04-t*2.8)*pal.wave;
    if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
  ctx.stroke();
}
function drawGuide(cam){
  ctx.save();ctx.strokeStyle='rgba(255,232,170,.20)';ctx.lineWidth=2;ctx.setLineDash([9,15]);
  ctx.beginPath();
  route.guide.forEach((p,i)=>{const x=p.x-cam,y=p.y;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
  ctx.stroke();ctx.restore();
}
function drawCurrents(cam,t){
  route.currents.forEach(c=>{
    const x=c.x-cam;if(x+c.w<0||x>viewWidth)return;
    ctx.save();
    ctx.strokeStyle=c.fx<0?'rgba(150,210,180,.30)':(c.fy<0?'rgba(190,235,225,.34)':'rgba(255,205,140,.30)');
    ctx.lineWidth=1.7;
    for(let i=0;i<5;i++){
      const yy=c.y+((i*(c.h/5)+((t*46)%(c.h/5)))%c.h);
      ctx.beginPath();
      if(c.fy!==0){const xx=x+((i*167)%Math.max(40,c.w));const dir=c.fy>0?1:-1;
        ctx.moveTo(xx,yy);ctx.lineTo(xx-10,yy-dir*16);ctx.moveTo(xx,yy);ctx.lineTo(xx+10,yy-dir*16);}
      else{const dir=c.fx>0?1:-1;const xx=x+(((t*60*(dir>0?1:-1)+i*173)%(c.w+60))+c.w+60)%(c.w+60)-30;
        ctx.moveTo(xx,yy+14);ctx.lineTo(xx+dir*16,yy+22);ctx.moveTo(xx,yy+14);ctx.lineTo(xx+dir*16,yy+6);}
      ctx.stroke();
    }
    if(c.kind==='slow'){for(let i=0;i<3;i++)drawSeaweed(x+60+i*(c.w/3),c.y+c.h-6,0.9,i*2.1,'rgba(74,132,98,.5)');}
    ctx.restore();
  });
}
function drawObstacle(o,screenX){
  const x=screenX;
  ctx.save();
  if(imgLoaded(propImgs.rock)){ // texture the exact collision AABB, nothing drawn outside it
    drawPropTexture(propImgs.rock,x,o.y,o.w,o.h);
    ctx.strokeStyle='rgba(18,15,10,.9)';ctx.lineWidth=2.6;ctx.strokeRect(x,o.y,o.w,o.h);
    ctx.restore();return;
  }
  ctx.fillStyle=o.kind==='coral'?'#6d4a38':'#5b5348';
  ctx.strokeStyle='rgba(18,15,10,.9)';ctx.lineWidth=2.6;
  const jag=Math.floor(o.h/46);
  ctx.beginPath();
  ctx.moveTo(x,o.y);
  for(let i=0;i<=jag;i++)ctx.lineTo(x+((i%2)?o.w+7:-4),o.y+o.h*i/Math.max(1,jag));
  ctx.lineTo(x+o.w,o.y+o.h);ctx.lineTo(x,o.y+o.h);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='rgba(255,240,200,.16)';
  for(let i=0;i<Math.min(7,jag+1);i++){ctx.beginPath();ctx.arc(x+10+hash(o.x+i*3.3)* (o.w-16),o.y+16+i*(o.h/Math.max(1,jag||1))*0.8,3.2,0,6.29);ctx.fill();}
  if(o.kind==='coral'){
    ctx.strokeStyle='#d97b4f';ctx.lineWidth=5;ctx.lineCap='round';
    for(let i=0;i<3;i++){const cy2=o.y+o.h*(0.35+i*0.25);ctx.beginPath();ctx.moveTo(x+o.w-4,cy2);ctx.lineTo(x+o.w+16,cy2-18);ctx.lineTo(x+o.w+24,cy2-4);ctx.stroke();}
  }
  if(o.y<H-70)drawSeaweed(x+o.w/2,o.y+o.h+(o.y+o.h<H-10?4:0),0.8,o.x,route.id==='reef'?'rgba(90,150,110,.8)':'rgba(70,120,95,.75)');
  ctx.restore();
}
function drawBarricade(b,cam){
  if(b.broken)return;
  const x=b.x-cam;if(x<-80||x>viewWidth+80 /*off*/)return;
  ctx.save();
  if(imgLoaded(propImgs.wood)){ // wood texture clipped to the exact barricade AABB
    drawPropTexture(propImgs.wood,x,b.y,b.w,b.h);
    ctx.strokeStyle='rgba(42,28,14,.55)';ctx.lineWidth=2;
    for(let y=b.y+6;y<b.y+b.h-8;y+=32){ctx.beginPath();ctx.moveTo(x,y+22);ctx.lineTo(x+b.w,y+22);ctx.stroke();}
    ctx.strokeStyle='#2a1c0e';ctx.lineWidth=2.4;ctx.strokeRect(x,b.y,b.w,b.h);
    ctx.restore();return;
  }
  ctx.fillStyle='#7c5a33';ctx.strokeStyle='#2a1c0e';ctx.lineWidth=2.4;
  for(let y=b.y+6;y<b.y+b.h-8;y+=32){ctx.fillRect(x,y,b.w,24);ctx.strokeRect(x,y,b.w,24);}
  ctx.strokeStyle='#543a1e';ctx.lineWidth=7;
  ctx.beginPath();ctx.moveTo(x+3,b.y+10);ctx.lineTo(x+b.w-3,b.y+b.h-10);
  ctx.moveTo(x+b.w-3,b.y+10);ctx.lineTo(x+3,b.y+b.h-10);ctx.stroke();
  ctx.fillStyle='#3a2812';ctx.fillRect(x-5,b.y-8,9,b.h+16);ctx.fillRect(x+b.w-4,b.y-8,9,b.h+16);
  ctx.restore();
}
function drawWall(w,cam,t){
  const x=w.x-cam;if(x<-120||x>viewWidth+120)return;
  wallSegments(w).forEach(s=>{
    if(imgLoaded(propImgs.rock)){ // rock texture clipped to each segment AABB (gaps stay open)
      drawPropTexture(propImgs.rock,x,s.y,w.w,s.h);
      ctx.strokeStyle='rgba(18,15,10,.9)';ctx.lineWidth=2.4;ctx.strokeRect(x,s.y,w.w,s.h);
    }else{
      ctx.fillStyle='#5d5244';ctx.strokeStyle='rgba(18,15,10,.9)';ctx.lineWidth=2.4;
      ctx.fillRect(x,s.y,w.w,s.h);ctx.strokeRect(x,s.y,w.w,s.h);
      ctx.strokeStyle='rgba(25,20,14,.45)';ctx.lineWidth=1.6;
      for(let yy=s.y+26;yy<s.y+s.h-8;yy+=30){ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(x+w.w,yy);ctx.stroke();}
    }
  });
  // kelp curtain on the shortcut gap
  const gy=w.shortY-w.shortH/2,gx=x+w.w/2;
  ctx.save();ctx.strokeStyle=w.revealed?'rgba(120,170,140,.35)':'rgba(70,140,100,.9)';ctx.lineWidth=4;ctx.lineCap='round';
  for(let i=0;i<5;i++){
    const kx=gx-20+i*10,sway=Math.sin(t*2+i*1.4)*7;
    ctx.beginPath();ctx.moveTo(kx,gy);ctx.quadraticCurveTo(kx+sway,gy+w.shortH/2,kx-sway,gy+w.shortH);ctx.stroke();
  }
  ctx.restore();
  if(screen==='playing'&&heroId==='aya'&&!w.revealed){
    ctx.fillStyle='rgba(255,244,200,.75)';ctx.font='700 12px system-ui';ctx.textAlign='center';
    ctx.fillText('?',gx,w.shortY+4);
  }
}
function drawDebris(d,cam){
  const x=d.cx-cam,y=d.cy;
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(d.phase)*0.22);
  ctx.fillStyle='#8a6438';ctx.strokeStyle='#2a1c0e';ctx.lineWidth=2.4;
  ctx.beginPath();ctx.arc(0,0,d.r,0,6.29);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#543a1e';ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(-d.r+3,-8);ctx.lineTo(d.r-3,-8);ctx.moveTo(-d.r+3,8);ctx.lineTo(d.r-3,8);ctx.stroke();
  ctx.fillStyle='#b98c52';ctx.fillRect(-7,-7,14,14);
  ctx.restore();
}
function drawEnemyTelegraph(e,x,y,t){
  if(e.mode!=='tele')return;
  const pulse=1+Math.sin(t*10+e.phase)*0.12;
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle='rgba(255,190,95,.9)';ctx.lineWidth=3;ctx.setLineDash([8,7]);ctx.lineDashOffset=-t*30;
  ctx.beginPath();ctx.arc(0,0,(e.radius+17)*pulse,0,6.29);ctx.stroke();ctx.setLineDash([]);
  ctx.rotate(Math.atan2(e.dirY,e.dirX)); // chevrons point along the locked charge/pulse
  ctx.strokeStyle='rgba(255,214,130,.95)';ctx.lineWidth=4;ctx.lineCap='round';
  for(let i=0;i<2;i++){const cx0=e.radius+10+i*16;ctx.beginPath();ctx.moveTo(cx0-6,-9);ctx.lineTo(cx0+5,0);ctx.lineTo(cx0-6,9);ctx.stroke();}
  ctx.restore();
}
function drawFallbackEel(e,t){
  const wave=t*8+e.phase*3,pts=[];
  for(let i=0;i<=12;i++){const u=i/12;pts.push({x:-64+118*u,y:Math.sin(u*6-wave)*(1-u*0.55)*6,r:4+11*Math.sin(Math.PI*(0.18+0.62*u))});}
  ctx.beginPath();
  pts.forEach((p,i)=>{if(i===0)ctx.moveTo(p.x,p.y-p.r);else ctx.lineTo(p.x,p.y-p.r);});
  for(let i=12;i>=0;i--)ctx.lineTo(pts[i].x,pts[i].y+pts[i].r);
  ctx.closePath();
  ctx.fillStyle='#356f60';ctx.strokeStyle='#17362f';ctx.lineWidth=2.5;ctx.fill();ctx.stroke();
  ctx.strokeStyle='rgba(190,230,205,.55)';ctx.lineWidth=3;ctx.beginPath();
  pts.forEach((p,i)=>{if(i===0)ctx.moveTo(p.x,p.y+2);else ctx.lineTo(p.x,p.y+2);});ctx.stroke();
  ctx.fillStyle='rgba(220,240,210,.65)';
  for(let i=2;i<11;i+=2){const p=pts[i];ctx.beginPath();ctx.arc(p.x,p.y-p.r*0.35,2.6,0,6.29);ctx.fill();}
  ctx.strokeStyle='#244f45';ctx.lineWidth=3;ctx.lineCap='round';
  for(let i=3;i<11;i+=2){const p=pts[i];ctx.beginPath();ctx.moveTo(p.x,p.y-p.r);ctx.lineTo(p.x-5,p.y-p.r-8);ctx.stroke();}
  ctx.fillStyle='#2a5d50';ctx.beginPath();ctx.moveTo(-64,pts[0].y);ctx.lineTo(-80,pts[0].y-11);ctx.lineTo(-78,pts[0].y+11);ctx.closePath();ctx.fill();
  ctx.fillStyle='#eef6df';ctx.beginPath();ctx.arc(40,-4,4.5,0,6.29);ctx.fill();
  ctx.fillStyle='#14231f';ctx.beginPath();ctx.arc(41,-4,2.2,0,6.29);ctx.fill();
  if(e.mode==='tele'){ctx.fillStyle='#e9a83a';ctx.beginPath();ctx.moveTo(48,2);ctx.lineTo(62,7+Math.sin(t*20)*2);ctx.lineTo(48,11);ctx.closePath();ctx.fill();}
}
function drawFallbackJelly(e,t){
  const spread=e.mode==='tele'?1.18:1;
  ctx.lineCap='round';
  ctx.strokeStyle='rgba(240,170,212,.9)';ctx.lineWidth=3;
  for(let i=0;i<7;i++){
    const bx=-21+i*7,sw=Math.sin(t*3.2+e.phase+i*1.3)*5*spread,len=(34+Math.sin(t*2.4+i)*5)*(e.mode==='tele'?1.22:1);
    ctx.beginPath();ctx.moveTo(bx,6);ctx.quadraticCurveTo(bx+sw,6+len*0.55,bx-sw*0.6,6+len);ctx.stroke();
  }
  ctx.fillStyle='rgba(214,120,180,.92)';ctx.strokeStyle='#7a3a63';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.arc(0,10,27,Math.PI,0);ctx.lineTo(27,10);ctx.quadraticCurveTo(0,20,-27,10);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='rgba(246,190,222,.75)';
  ctx.beginPath();ctx.arc(-8,-8,11,Math.PI,0);ctx.lineTo(3,-8);ctx.quadraticCurveTo(-2,-1,-8,-8);ctx.closePath();ctx.fill();
  ctx.fillStyle='#ffe3f0';
  [[-14,-13],[9,-17],[16,-6]].forEach(p=>{ctx.beginPath();ctx.arc(p[0],p[1],2.4,0,6.29);ctx.fill();});
  ctx.strokeStyle='rgba(190,90,150,.9)';ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(-6,10);ctx.quadraticCurveTo(-10,22,-4,30);ctx.moveTo(6,10);ctx.quadraticCurveTo(10,22,4,30);ctx.stroke();
}
function drawFitted(img,boxW,boxH,fitBy){
  let dw,dh;
  if(fitBy==='w'){dw=boxW;dh=boxW*img.naturalHeight/img.naturalWidth;}
  else if(fitBy==='h'){dh=boxH;dw=boxH*img.naturalWidth/img.naturalHeight;}
  else{const s=Math.min(boxW/img.naturalWidth,boxH/img.naturalHeight);dw=img.naturalWidth*s;dh=img.naturalHeight*s;}
  ctx.drawImage(img,-dw/2,-dh/2,dw,dh);
}
function drawEnemy(e,cam,t){
  const c=enemyCenter(e,t),x=c.x-cam,y=c.y;
  if(x<-170||x>viewWidth+170)return;
  drawEnemyTelegraph(e,x,y,t);
  const k=e.kind;
  ctx.save();ctx.translate(x,y);
  if(e.mode==='tele'){ctx.translate(Math.sin(t*42+e.phase)*2,Math.cos(t*37+e.phase)*1.4);}
  if(e.type==='eel'){
    let flip=1,tilt=0;
    if(e.mode==='tele'||e.mode==='charge'){flip=e.dirX<0?-1:1;tilt=clamp(e.dirY*(flip>0?0.3:-0.3),-0.3,0.3);}
    else{const vx=Math.cos(t*e.speed+e.phase);flip=vx<0?-1:1;tilt=Math.sin(t*e.speed*2.6+e.phase*1.7)*0.06;}
    ctx.scale(flip,1);ctx.rotate(tilt);
    if(imgLoaded(enemyImgs.eel))drawFitted(enemyImgs.eel,k.boxW,k.boxH,'w');
    else drawFallbackEel(e,t);
  }else{
    const inflate=e.mode==='tele'?1+Math.sin(t*16+e.phase)*0.1:(e.mode==='charge'?0.9:1+Math.sin(t*2.2+e.phase)*0.04);
    const tilt=(e.mode==='tele'||e.mode==='charge')?clamp(e.dirX*0.16,-0.16,0.16):Math.sin(t*e.speed+e.phase)*0.06;
    ctx.rotate(tilt);ctx.scale(inflate,1-(inflate-1)*0.55);
    if(imgLoaded(enemyImgs.jelly))drawFitted(enemyImgs.jelly,k.boxW,k.boxH,'h');
    else drawFallbackJelly(e,t);
  }
  ctx.restore();
}
function drawTalisman(tl,cam,t){
  if(tl.taken)return;
  const x=tl.x-cam,y=tl.y+Math.sin(t*2.2+tl.phase)*5;
  if(x<-60||x>viewWidth+60)return;
  ctx.save();ctx.translate(x,y);
  if(tl.cache){
    if(!tl.revealed){
      ctx.globalAlpha=0.34;
      ctx.fillStyle='#4a5a4a';ctx.strokeStyle='rgba(20,30,24,.8)';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(0,8,20,12,0,0,6.29);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-14,4);ctx.quadraticCurveTo(-8,-14,2,-4);ctx.quadraticCurveTo(10,-16,15,3);ctx.stroke();
      ctx.restore();return;
    }
    const pu=1+Math.sin(t*4+tl.phase)*0.08;
    ctx.strokeStyle='rgba(159,232,216,.85)';ctx.lineWidth=2.4;ctx.setLineDash([6,6]);
    ctx.beginPath();ctx.arc(0,0,27*pu,t*1.5,t*1.5+5.2);ctx.stroke();ctx.setLineDash([]);
  }else{
    const g=ctx.createRadialGradient(0,0,2,0,0,26);
    g.addColorStop(0,'rgba(255,220,140,.75)');g.addColorStop(1,'rgba(255,200,90,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,26,0,6.29);ctx.fill();
  }
  ctx.rotate(Math.sin(t*1.8+tl.phase)*0.25);
  ctx.fillStyle=tl.cache?'#8fe3cf':'#e9a83a';ctx.strokeStyle='#4a2c08';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(12,0);ctx.lineTo(0,17);ctx.lineTo(-12,0);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#fff3cf';ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,0);ctx.lineTo(0,9);ctx.lineTo(-6,0);ctx.closePath();ctx.fill();
  ctx.restore();
}
function drawCheckpoint(cp,cam,t){
  const x=cp.x-cam;if(x<-90||x>viewWidth+90)return;
  ctx.save();ctx.translate(x,cp.y);
  ctx.strokeStyle='#3a2a18';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,16);ctx.lineTo(0,H-cp.y+30);ctx.stroke();
  if(cp.active){
    const g=ctx.createRadialGradient(0,0,2,0,0,44);g.addColorStop(0,'rgba(255,220,140,.9)');g.addColorStop(1,'rgba(255,190,90,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,44+Math.sin(t*3)*4,0,6.29);ctx.fill();
    ctx.fillStyle='#ffdf9e';ctx.strokeStyle='#4a2c08';ctx.lineWidth=2;
    ctx.fillRect(-13,-16,26,32);ctx.strokeRect(-13,-16,26,32);
    ctx.fillStyle='#ff9d2e';ctx.beginPath();ctx.ellipse(0,-2,7,11+Math.sin(t*9)*2,0,0,6.29);ctx.fill();
  }else{
    ctx.fillStyle='rgba(120,105,80,.85)';ctx.strokeStyle='#33261a';ctx.lineWidth=2;
    ctx.fillRect(-13,-16,26,32);ctx.strokeRect(-13,-16,26,32);
  }
  ctx.restore();
}
function drawLighthouse(cam,t){
  const lx=route.length-205-cam;
  if(lx<-260||lx>viewWidth+120)return;
  const baseY=WATER+210,topY=WATER-178;
  ctx.save();
  ctx.fillStyle='#4c4438';ctx.strokeStyle='rgba(18,15,10,.9)';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.ellipse(lx+70,baseY+26,120,26,0,0,6.29);ctx.fill();ctx.stroke();
  // tower
  ctx.beginPath();
  ctx.moveTo(lx-42,baseY);ctx.lineTo(lx-26,topY+34);ctx.lineTo(lx+26,topY+34);ctx.lineTo(lx+42,baseY);ctx.closePath();
  ctx.fillStyle='#e6d3a8';ctx.fill();ctx.stroke();
  ctx.save();ctx.clip();
  ctx.fillStyle='#8a4a2c';
  for(let i=0;i<4;i++)ctx.fillRect(lx-46,baseY-46-i*62,92,26);
  ctx.restore();
  ctx.strokeStyle='rgba(29,26,20,.9)';ctx.lineWidth=2.4;
  ctx.beginPath();ctx.moveTo(lx-42,baseY);ctx.lineTo(lx-26,topY+34);ctx.lineTo(lx+26,topY+34);ctx.lineTo(lx+42,baseY);ctx.stroke();
  ctx.fillStyle='#3a2c1c';ctx.fillRect(lx-34,topY+22,68,12);
  // lamp + beam when near
  const lampY=topY+8;
  const near=player&&Math.abs(player.x-route.beacon.x)<760;
  if(near){
    ctx.save();ctx.globalAlpha=0.20+Math.sin(t*2)*0.04;ctx.fillStyle='#ffdf9e';
    const ang=Math.sin(t*0.6)*0.22;
    ctx.beginPath();ctx.moveTo(lx+20,lampY);
    ctx.lineTo(lx+560,lampY-70+Math.tan(ang)*330);ctx.lineTo(lx+560,lampY+120+Math.tan(ang)*330);ctx.closePath();ctx.fill();
    ctx.restore();
  }
  const g=ctx.createRadialGradient(lx,lampY,2,lx,lampY,80);
  g.addColorStop(0,'rgba(255,226,160,.95)');g.addColorStop(1,'rgba(255,200,90,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(lx,lampY,80,0,6.29);ctx.fill();
  ctx.fillStyle='#fff0bd';ctx.strokeStyle='#4a2c08';ctx.lineWidth=2;
  ctx.fillRect(lx-15,lampY-13,30,26);ctx.strokeRect(lx-15,lampY-13,30,26);
  ctx.fillStyle='#54402a';ctx.beginPath();ctx.moveTo(lx-24,lampY-13);ctx.lineTo(lx,lampY-34);ctx.lineTo(lx+24,lampY-13);ctx.closePath();ctx.fill();ctx.stroke();
  // beacon ring on the water
  const b=route.beacon,bx=b.x-cam,by=b.y;
  ctx.strokeStyle='#ffd98f';ctx.lineWidth=3;ctx.setLineDash([12,9]);ctx.lineDashOffset=-t*36;
  ctx.beginPath();ctx.arc(bx,by,62+Math.sin(t*2.4)*4,0,6.29);ctx.stroke();ctx.setLineDash([]);
  ctx.globalAlpha=0.20;ctx.fillStyle='#ffca55';ctx.beginPath();ctx.arc(bx,by,58,0,6.29);ctx.fill();ctx.globalAlpha=1;
  ctx.restore();
}
function drawStartDock(cam){
  const x=20-cam;if(x<-260||x>viewWidth)return;
  ctx.save();
  ctx.fillStyle='#6e4f2c';ctx.strokeStyle='#2a1c0e';ctx.lineWidth=2.4;
  ctx.fillRect(x,WATER-26,240,120);ctx.strokeRect(x,WATER-26,240,120);
  ctx.fillStyle='#543a1e';for(let i=0;i<5;i++)ctx.fillRect(x+18+i*48,WATER-26,4,120);
  ctx.fillStyle='#3a2812';ctx.fillRect(x+200,WATER-88,8,64);
  const g=ctx.createRadialGradient(x+204,WATER-98,1,x+204,WATER-98,30);
  g.addColorStop(0,'rgba(255,220,140,.9)');g.addColorStop(1,'rgba(255,190,90,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x+204,WATER-98,30,0,6.29);ctx.fill();
  ctx.fillStyle='#ffdf9e';ctx.fillRect(x+197,WATER-105,15,15);
  ctx.restore();
}
function drawFallbackShark(h,t){
  const bw=158,bh=42;
  ctx.fillStyle=h.accent;ctx.strokeStyle='#14110c';ctx.lineWidth=2.6;
  const wag=Math.sin(t*9)*10;
  ctx.beginPath();
  ctx.moveTo(bw/2,0);
  ctx.bezierCurveTo(bw*0.28,-bh*0.52,-bw*0.22,-bh*0.58,-bw*0.34,-bh*0.18+wag*0.3);
  ctx.lineTo(-bw/2,-bh*0.62+wag);ctx.lineTo(-bw/2+16,wag*0.4);ctx.lineTo(-bw/2,bh*0.55+wag);
  ctx.bezierCurveTo(-bw*0.2,bh*0.58,bw*0.3,bh*0.5,bw/2,0);
  ctx.fill();ctx.stroke();
  ctx.fillStyle=h.trim;ctx.beginPath();
  ctx.bezierCurveTo(bw*0.2,bh*0.18,-bw*0.15,bh*0.42,-bw*0.3,bh*0.16);ctx.lineTo(bw*0.05,bh*0.34);ctx.closePath();ctx.fill();
  // dorsal + pectoral fins
  ctx.fillStyle=h.accent;
  ctx.beginPath();ctx.moveTo(-6,-bh*0.42);ctx.lineTo(16,-bh*0.95);ctx.lineTo(30,-bh*0.36);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(18,bh*0.34);ctx.lineTo(34,bh*0.86);ctx.lineTo(44,bh*0.3);ctx.closePath();ctx.fill();ctx.stroke();
  // rider silhouette
  ctx.strokeStyle='#1d1a14';ctx.lineWidth=5;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-4,-bh*0.42);ctx.lineTo(2,-bh*0.95);ctx.stroke(); // torso
  ctx.fillStyle='#e8c9a0';ctx.strokeStyle='#1d1a14';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(6,-bh*1.06,8,0,6.29);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#1d1a14';ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(2,-bh*0.92);ctx.lineTo(-16,-bh*0.5);ctx.stroke(); // leg back
  ctx.beginPath();ctx.moveTo(4,-bh*0.9);ctx.lineTo(20,-bh*0.55);ctx.stroke();
  ctx.beginPath();ctx.moveTo(4,-bh*0.9);ctx.lineTo(26,-bh*1.02);ctx.stroke(); // arm forward
  ctx.strokeStyle=h.trim;ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(3,-bh*0.98);ctx.lineTo(1,-bh*0.7);ctx.stroke();
}
function drawPlayer(t,cam){
  if(!player)return;
  const h=HEROES[heroId];
  const x=player.x-cam,y=player.y;
  const img=heroImgs[heroId];
  const loaded=img&&img.complete&&img.naturalWidth>0;
  const boxW=heroId==='ren'?164:156;
  const boxH=loaded?boxW*img.naturalHeight/img.naturalWidth:44;
  const spdF=clamp(Math.hypot(player.vx,player.vy)/360,0.4,2.2);
  const targetPitch=clamp(player.vy*0.00055,-0.36,0.42)+(player.airborne?-player.vx*0.00004:0);
  player.pitch+=(targetPitch-player.pitch)*0.12;
  const mobile=typeof lastCssW!=='undefined'&&typeof lastCssH!=='undefined'&&((lastCssW<=640&&lastCssW<lastCssH)||(lastCssH<=500&&lastCssW>lastCssH&&typeof document!=='undefined'&&document.body&&document.body.classList&&document.body.classList.contains('in-game')));
  ctx.save();
  ctx.translate(x,y);ctx.rotate(player.pitch);
  ctx.scale(mobile?1.20:1,mobile?1.20:1);
  const blink=player.invuln>0&&player.dashTimer<=0&&Math.floor(t*13)%2===0;
  ctx.globalAlpha=mobile&&typeof elapsed!=='undefined'&&elapsed<1.2?1:(blink?(mobile?0.75:0.42):1);
  if(loaded){
    const n=14,iw=img.naturalWidth,ih=img.naturalHeight,sw=iw/n,dw=boxW/n+1.6;
    const tNow=t*9*spdF;
    for(let i=0;i<n;i++){
      const u=i/(n-1); // 0 = tail (left), 1 = head (right)
      const amp=(1-u)*(1-u);
      const oy=Math.sin(tNow-u*4.4)*(1.5+8*amp)*spdF;
      ctx.drawImage(img,i*sw,0,sw+1,ih,-boxW/2+i*(boxW/n),-boxH/2+oy,dw,boxH);
    }
  }else{
    drawFallbackShark(h,t);
  }
  ctx.restore();
}
function drawParticles(cam){
  particles.forEach(p=>{
    const a=clamp(p.life/p.max,0,1);
    ctx.save();ctx.globalAlpha=a*(p.type==='bubble'?0.75:1);
    ctx.fillStyle=p.color;ctx.strokeStyle=p.type==='bubble'?'rgba(230,248,244,.8)':'rgba(0,0,0,0)';
    const x=p.x-cam;
    if(p.type==='splinter'){ctx.translate(x,p.y);ctx.rotate(p.life*7);ctx.fillRect(-p.size,-1.4,p.size*2,2.8);}
    else{ctx.beginPath();ctx.arc(x,p.y,p.size,0,6.29);ctx.fill();if(p.type==='bubble')ctx.stroke();}
    ctx.restore();
  });
}
function drawScanFx(cam,t){
  if(!scanFx)return;
  const r=scanFx.t*620;
  ctx.save();ctx.translate(scanFx.x-cam,scanFx.y);
  ctx.strokeStyle='rgba(159,232,216,'+clamp(1-scanFx.t/1.4,0,1)*0.9+')';ctx.lineWidth=3;
  ctx.beginPath();ctx.arc(0,0,r,0,6.29);ctx.stroke();
  ctx.strokeStyle='rgba(159,232,216,.5)';ctx.beginPath();ctx.arc(0,0,r*0.62,0,6.29);ctx.stroke();
  ctx.restore();
}
function render(t){
  ctx.setTransform(renderScale,0,0,renderScale,0,0);
  const pal=route.meta.pal;
  const shx=shake?(Math.random()-0.5)*shake:0,shy=shake?(Math.random()-0.5)*shake:0;
  ctx.translate(shx,shy);
  const worldImg=worldImgs[route.id];
  const worldLoaded=imgLoaded(worldImg);
  if(worldLoaded){
    // Underfill only covers shake overscan; the painted parallax bands are the visible art.
    const ug=ctx.createLinearGradient(0,0,0,WATER);ug.addColorStop(0,pal.sky1);ug.addColorStop(1,pal.sky2);
    ctx.fillStyle=ug;ctx.fillRect(-30,-30,viewWidth+60,WATER+30);
    const uw=ctx.createLinearGradient(0,WATER,0,H);uw.addColorStop(0,pal.water1);uw.addColorStop(1,pal.water2);
    ctx.fillStyle=uw;ctx.fillRect(-30,WATER,viewWidth+60,H-WATER+40);
    drawWorldArt(worldImg,camX);
    drawWater(t,camX,true); // subtle surface line + light only, no opaque block over the painting
  }else{
    // fallback procedural scenery, only until a painted world image loads
    const sg=ctx.createLinearGradient(0,0,0,WATER);
    sg.addColorStop(0,pal.sky1);sg.addColorStop(1,pal.sky2);
    ctx.fillStyle=sg;ctx.fillRect(-30,-30,viewWidth+60,WATER+34);
    // sun + clouds
    ctx.fillStyle='rgba(255,238,190,.9)';ctx.beginPath();ctx.arc(1010-(camX*0.05%1600)+camX*0.05,WATER-150,34,0,6.29);ctx.fill();
    ctx.fillStyle='rgba(255,244,210,.5)';
    for(let i=0;i<4;i++){const cx=((i*430+camX*0.06*0+ ((t*6+i*90)%1600)))-camX*0.06%1600;const x=((i*430 - camX*0.08 + t*5)%(viewWidth+300)+viewWidth+300)%(viewWidth+300)-150;
      ctx.beginPath();ctx.ellipse(x,58+i*22,74,15,0,0,6.29);ctx.fill();}
    drawMountains(0.16,route.meta.seed,pal,camX,t);
    drawHouses(0.42,WATER+64,route.meta.seed*3+5,false,camX);
    drawWater(t,camX,false);
    // sunken town beneath the surface
    drawHouses(0.66,H+16,route.meta.seed*7+11,true,camX);
    // back seaweed
    const swSeg=150,s0=Math.floor(camX*0.8/swSeg)-1,swN=Math.ceil(viewWidth/swSeg)+3;
    for(let i=s0;i<s0+swN;i++){const x=i*swSeg-camX*0.8+hash(i*4.4)*70;if(x>-40&&x<viewWidth+40)drawSeaweed(x,H-12,1+hash(i)*0.5,i*1.7,'rgba(52,102,84,.55)');}
  }
  drawGuide(camX);
  drawCurrents(camX,t);
  drawStartDock(camX);
  route.checkpoints.forEach(cp=>drawCheckpoint(cp,camX,t));
  drawLighthouse(camX,t);
  route.walls.forEach(w=>drawWall(w,camX,t));
  route.obstacles.forEach(o=>{const x=o.x-camX;if(x>-160&&x<viewWidth+160)drawObstacle(o,x);});
  route.barricades.forEach(b=>drawBarricade(b,camX));
  route.debris.forEach(d=>{debrisPos(d,t);if(d.cx-camX>-70&&d.cx-camX<viewWidth+70)drawDebris(d,camX);});
  if(route.enemies)route.enemies.forEach(e=>drawEnemy(e,camX,t));
  route.talismans.forEach(tl=>drawTalisman(tl,camX,t));
  drawParticles(camX);
  drawPlayer(t,camX);
  drawScanFx(camX,t);
  if(!worldLoaded){ // procedural pine/seaweed foreground only in fallback; painted worlds carry their own depth
    const bSeg=620,b0=Math.floor(camX*1.18/bSeg)-1,bN=Math.ceil(viewWidth/bSeg)+3;
    for(let i=b0;i<b0+bN;i++){const x=i*bSeg-camX*1.18+hash(i*9.1)*220;if(x>-380&&x<viewWidth+80&&hash(i*3.7)>0.35)drawBranch(x,-16,150+hash(i*2)*90,1,i*2.2);}
    const fSeg=470,f0=Math.floor(camX*1.12/fSeg)-1,fN=Math.ceil(viewWidth/fSeg)+3;
    for(let i=f0;i<f0+fN;i++){const x=i*fSeg-camX*1.12+hash(i*6.3)*260;if(x>-50&&x<viewWidth+50&&hash(i*8.9)>0.45)drawSeaweed(x,H+4,1.5,i*2.9,'rgba(24,52,44,.75)');}
  }
  // storm rain
  if(route.id==='storm'){
    ctx.save();ctx.strokeStyle='rgba(220,232,228,.4)';ctx.lineWidth=1.6;
    for(let i=0;i<42;i++){const rx=(hash(i*11.3)*viewWidth + t*260*(0.5+hash(i*3)))%(viewWidth+80)-40;
      const ry=(hash(i*7.7)*H + t*620)%H;
      ctx.beginPath();ctx.moveTo(rx,ry);ctx.lineTo(rx-7,ry+20);ctx.stroke();}
    ctx.restore();
    if(Math.sin(t*0.7)>0.985){ctx.fillStyle='rgba(240,244,230,.16)';ctx.fillRect(0,0,viewWidth,H);}
  }
  // soft vignette for crafted depth
  const vg=ctx.createRadialGradient(viewWidth/2,H/2,H*0.42,viewWidth/2,H/2,H*0.85);
  vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(6,10,8,.30)');
  ctx.fillStyle=vg;ctx.fillRect(0,0,viewWidth,H);
}

/* ---------- HUD ---------- */
const heartsEl=$('hearts');
let hudCache={};
function updateHUD(force){
  const tNow=Math.floor(elapsed);
  if(force||hudCache.t!==tNow){hudCache.t=tNow;$('timerText').textContent=fmtTime(elapsed);}
  const tal=player.collected+' / '+route.total;
  if(force||hudCache.tal!==tal){hudCache.tal=tal;$('talismanCount').textContent=tal;}
  const hp=player.hp+'/'+HEROES[heroId].maxHp;
  if(force||hudCache.hp!==hp){hudCache.hp=hp;
    Array.prototype.forEach.call(heartsEl.querySelectorAll('.heart'),(el,i)=>{el.classList.toggle('lost',i>=player.hp);});
    $('heart4').style.display=HEROES[heroId].maxHp>=4?'':'none';
  }
  const pct=clamp(player.x/route.length*100,0,100);
  $('progressFill').style.width=pct+'%';
  const h=HEROES[heroId];
  $('hudHero').textContent=h.name;
  $('routeNameHud').textContent=route.meta.name;
  // cooldown visuals
  const frac=h.cooldown>0?clamp(player.cooldown/h.cooldown,0,1):0;
  $('abilityCooldown').style.height=(frac*100)+'%';
  $('abilityCooldownDesktop').style.transform='scaleX('+(1-frac)+')';
  const ready=player.cooldown<=0;
  $('abilityBtn').classList.toggle('ready',ready);
  $('abilityBtnDesktop').classList.toggle('ready',ready);
  // near the end, remind about the surface ring
  const nearEnd=player.x>route.length-420;
  const deep=player.y>WATER+130;
  if(screen==='playing'&&nearEnd&&deep){
    if(!hudCache.nearShown){hudCache.nearShown=true;const g=$('goalToast');g.textContent='Поднимитесь к кольцу маяка у поверхности';g.classList.remove('hidden');}
  }else if(hudCache.nearShown&&screen==='playing'){
    hudCache.nearShown=false;$('goalToast').classList.add('hidden');
  }
}
function refreshBestLabels(){
  ROUTE_ORDER.forEach(id=>{
    const b=bests[id];
    $('best-'+id).textContent=b?('Рекорд: '+b.score+' очков · '+fmtTime(b.time)+' · '+b.talismans+' талисманов'):'Рекорд: —';
  });
}
function updateSelectSummary(){
  $('selectSummary').textContent=HEROES[heroId].name+' · '+ROUTE_META[routeId].name;
  $('abilityLabel').textContent=HEROES[heroId].abilityLabel;
  $('abilityLabelDesktop').textContent=HEROES[heroId].abilityLabel;
  const b=bests[routeId];
  $('selectSummary').textContent+=b?(' · рекорд '+b.score):' · рекорд пока пуст';
}

/* ---------- screens ---------- */
const screens={menu:'screen-home',select:'screen-select',help:'screen-help',settings:'screen-settings',paused:'screen-pause',won:'screen-end',lost:'screen-end'};
function setControlsVisible(v){
  const coarse=window.matchMedia&&window.matchMedia('(pointer:coarse)').matches;
  const fine=window.matchMedia&&window.matchMedia('(pointer:fine)').matches;
  const touchCapable=('ontouchstart' in window)||((navigator.maxTouchPoints||0)>0);
  const useTouch=coarse||(touchCapable&&!fine);
  if(v&&useTouch){
    document.body.classList.add('touch');
    $('touchControls').classList.remove('hidden');$('abilityBtnDesktop').classList.add('hidden');
  }else if(v){
    $('touchControls').classList.add('hidden');$('abilityBtnDesktop').classList.remove('hidden');
  }else{
    $('touchControls').classList.add('hidden');$('abilityBtnDesktop').classList.add('hidden');
  }
}
function showScreen(name){
  screen=name;
  for(const k in screens)$(screens[k]).classList.add('hidden');
  if(screens[name])$(screens[name]).classList.remove('hidden');
  const inGame=(name==='playing'||name==='paused'||name==='won'||name==='lost'||(name==='settings'&&settingsReturn==='paused'));
  $('hud').classList.toggle('hidden',!inGame);
  document.body.classList.toggle('playing',name==='playing');
  document.body.classList.toggle('in-game',inGame);
  resize();
  setControlsVisible(name==='playing');
  if(name!=='playing')pauseMusic();
  if(name==='playing')updateHUD(true);
  if(name==='won'||name==='lost')clearInputs();
  if(name!=='playing'&&screens[name]){
    const firstFocus={menu:'playBtn',select:'startBtn',settings:'volumeRange',paused:'resumeBtn',won:'nextBtn',lost:'nextBtn'};
    let target=firstFocus[name]?$(firstFocus[name]):null;
    const scrEl=$(screens[name]);
    if(scrEl&&(!target||target.classList.contains('hidden'))){
      target=Array.from(scrEl.querySelectorAll('button,input')).find(el=>!el.disabled&&!el.classList.contains('hidden'))||target;
    }
    if(target&&target.focus){try{target.focus({preventScroll:true});}catch(err){target.focus();}}
  }
}
function goHome(){
  previewMode=true;
  route=buildRoute(routeId);respawn={x:150,y:WATER+120};
  route.checkpoints.forEach(c=>c.active=false);
  elapsed=0;resetPlayer();clearInputs();
  showScreen('menu');refreshBestLabels();
  $('goalToast').classList.add('hidden');$('hintToast').classList.add('hidden');
}
function startGame(){
  ensureAudio();previewMode=false;
  route=buildRoute(routeId);
  respawn={x:150,y:WATER+120};
  resetPlayer();snapCamera();elapsed=0;clearInputs();
  showScreen('playing');playMusic();
  const tok=++startToken;
  const hint=$('hintToast'),goal=$('goalToast');
  goal.textContent='Довезите сигнальный фонарь до маяка справа';goal.classList.remove('hidden');
  hint.classList.remove('fade');hint.classList.remove('hidden');
  setTimeout(()=>{if(tok===startToken)goal.classList.add('hidden');},5200);
  setTimeout(()=>{if(tok===startToken)hint.classList.add('fade');},6800);
  setTimeout(()=>{if(tok===startToken)hint.classList.add('hidden');},7800);
  announce(route.meta.name+'. Довезите сигнальный фонарь до маяка.');
  updateHUD(true);
}
function pauseGame(){
  if(screen!=='playing')return;
  clearInputs();
  $('pauseInfo').textContent=route.meta.name+' · '+fmtTime(elapsed)+' · талисманов: '+player.collected;
  showScreen('paused');playSound('click');
}
function resumeGame(){if(screen!=='paused')return;showScreen('playing');playMusic();playSound('click');}
function finishGame(){
  if(screen!=='playing')return;
  playSound('win');
  const sc=computeScoreWithFinish();
  const prev=bests[routeId];
  if(!prev||sc>prev.score){bests[routeId]={score:sc,time:Math.round(elapsed),talismans:player.collected};saveBests();}
  burst(route.beacon.x,route.beacon.y,42,'#ffd166','spark',320);
  burst(player.x,player.y,30,'#9fe8d8','spark',240);
  populateEnd(true,sc);
  showScreen('won');
  refreshBestLabels();
  announce('Маяк зажжён. Победа.');
}
function computeScoreWithFinish(){
  const sc=computeScore(); // screen still 'playing' here; add finish/time bonus directly
  const normals=player.collected-player.caches;
  return normals*100+player.caches*250+player.breaks*150+Math.max(0,Math.round((route.meta.par-elapsed)*8))+player.hp*150;
}
function defeat(){
  if(screen!=='playing')return;
  populateEnd(false,computeScore());
  showScreen('lost');
  announce('Не удалось довезти фонарь. Можно продолжить с контрольного фонаря.');
}
function populateEnd(won,sc){
  endMode=won?'won':'lost';
  $('endEyebrow').textContent=won?'Маяк зажжён':'Путь прерван';
  $('endTitle').textContent=won?'Сигнал дошёл':'Не удалось в этот раз';
  $('endText').textContent=won?
    'Вы довезли сигнальный фонарь до маяка по маршруту «'+route.meta.name+'».':
    'Акула устала, но контрольные фонари помнят путь. Продолжите с последнего зажжённого фонаря.';
  $('resTime').textContent=fmtTime(elapsed);
  $('resTalismans').textContent=player.collected+' / '+route.total;
  $('resScore').textContent=sc;
  const b=bests[routeId];
  $('resBest').textContent=b?(b.score+' · '+fmtTime(b.time)):'—';
  const next=$('nextBtn');
  if(won){
    next.textContent=route.meta.next?'Следующий маршрут':'К выбору маршрутов';
  }else{
    next.textContent='Продолжить с фонаря';
  }
  next.classList.remove('hidden');
}
function respawnAtCheckpoint(){
  player.hp=HEROES[heroId].maxHp;
  player.x=respawn.x;player.y=respawn.y;
  player.vx=120;player.vy=0;player.invuln=1.6;player.dashTimer=0;player.cooldown=0;player.airborne=false;
  snapCamera();
  showScreen('playing');playMusic();playSound('click');updateHUD(true);
}

/* ---------- wiring ---------- */
function clickBtn(id,fn){$(id).addEventListener('click',()=>{ensureAudio();playSound('click');fn();});}
clickBtn('startBtn',()=>startGame());
clickBtn('playBtn',()=>{buildPreview();showScreen('select');});
function buildPreview(){previewMode=true;route=buildRoute(routeId);respawn={x:150,y:WATER+120};resetPlayer();elapsed=0;}
clickBtn('helpBtn',()=>showScreen('help'));
clickBtn('settingsBtn',()=>{settingsReturn='menu';showScreen('settings');syncSettingsUI();});
clickBtn('selectBackBtn',()=>goHome());
clickBtn('settingsBackBtn',()=>backFromSettings());
clickBtn('pauseBtn',()=>pauseGame());
clickBtn('resumeBtn',()=>resumeGame());
clickBtn('restartBtn',()=>startGame());
clickBtn('pauseSettingsBtn',()=>{settingsReturn='paused';showScreen('settings');syncSettingsUI();});
clickBtn('pauseMenuBtn',()=>goHome());
clickBtn('replayBtn',()=>startGame());
clickBtn('endMenuBtn',()=>goHome());
$('nextBtn').addEventListener('click',()=>{
  ensureAudio();playSound('click');
  if(endMode==='lost'){respawnAtCheckpoint();return;}
  if(route.meta.next){routeId=route.meta.next;syncCards();startGame();}
  else{buildPreview();showScreen('select');}
});
document.querySelectorAll('[data-back]').forEach(el=>el.addEventListener('click',()=>{ensureAudio();playSound('click');goHome();}));
function backFromSettings(){
  playSound('click');
  if(settingsReturn==='paused'){showScreen('paused');}
  else goHome();
}
function syncCards(){
  document.querySelectorAll('.hero-card').forEach(c=>{
    const on=c.getAttribute('data-hero')===heroId;
    c.classList.toggle('selected',on);c.setAttribute('aria-pressed',on?'true':'false');
  });
  document.querySelectorAll('.route-card').forEach(c=>{
    const on=c.getAttribute('data-route')===routeId;
    c.classList.toggle('selected',on);c.setAttribute('aria-pressed',on?'true':'false');
  });
  heroPage=Math.max(0,Object.keys(HEROES).indexOf(heroId));
  routePage=Math.max(0,ROUTE_ORDER.indexOf(routeId));
  pagerApply();
  updateSelectSummary();
}
document.querySelectorAll('.hero-card').forEach(c=>c.addEventListener('click',()=>{
  ensureAudio();playSound('click');heroId=c.getAttribute('data-hero');syncCards();
  if(screen==='menu'||screen==='select')resetPlayer();
}));
document.querySelectorAll('.route-card').forEach(c=>c.addEventListener('click',()=>{
  ensureAudio();playSound('click');routeId=c.getAttribute('data-route');syncCards();buildPreview();
}));
/* ---------- phone portrait pagers (desktop keeps the 3-up rows) ---------- */
let heroPage=0,routePage=0;
const pagerSuppress={hero:0,route:0};
function prefersReducedMotion(){try{return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}catch(e){return false;}}
function pagerApply(){
  document.querySelectorAll('.hero-card').forEach((c,i)=>c.classList.toggle('pager-active',i===heroPage));
  document.querySelectorAll('.route-card').forEach((c,i)=>c.classList.toggle('pager-active',i===routePage));
  const hc=$('heroPagerCount');if(hc)hc.textContent=(heroPage+1)+' / 3';
  const rc=$('routePagerCount');if(rc)rc.textContent=(routePage+1)+' / 3';
}
function turnPage(kind,dir){
  const order=kind==='hero'?Object.keys(HEROES):ROUTE_ORDER;
  let idx=(kind==='hero'?heroPage:routePage)+dir;
  idx=((idx%order.length)+order.length)%order.length;
  if(kind==='hero'){heroPage=idx;heroId=order[idx];}
  else{routePage=idx;routeId=order[idx];}
  syncCards();
  if(kind==='route')buildPreview();
  else if(screen==='menu'||screen==='select')resetPlayer();
  const box=document.querySelector(kind==='hero'?'.cards.heroes':'.cards.routes');
  if(box&&box.classList&&!prefersReducedMotion()){
    box.classList.remove('turn-next','turn-prev');
    void box.offsetWidth;
    box.classList.add(dir>0?'turn-next':'turn-prev');
    setTimeout(()=>{if(box.classList)box.classList.remove('turn-next','turn-prev');},420);
  }
}
function bindPagerButton(id,kind,dir){
  const b=$(id);if(!b||!b.addEventListener)return;
  b.addEventListener('click',()=>{ensureAudio();playSound('click');turnPage(kind,dir);});
}
bindPagerButton('heroPrevBtn','hero',-1);
bindPagerButton('heroNextBtn','hero',1);
bindPagerButton('routePrevBtn','route',-1);
bindPagerButton('routeNextBtn','route',1);
function bindPagerSwipe(box,kind){
  if(!box||!box.addEventListener)return;
  let sx=0,sy=0,pid=null,horiz=false;
  box.addEventListener('pointerdown',e=>{
    if(!e||(e.pointerType!=='touch'&&e.pointerType!=='pen')||typeof e.clientX!=='number'||typeof e.clientY!=='number')return;
    if(!window.matchMedia||!window.matchMedia('(orientation:portrait) and (max-width:640px)').matches)return;
    sx=e.clientX;sy=e.clientY;pid=e.pointerId;horiz=false;
  });
  box.addEventListener('pointermove',e=>{
    if(pid===null||pid===undefined||!e||e.pointerId!==pid||typeof e.clientX!=='number')return;
    const dx=e.clientX-sx,dy=e.clientY-sy;
    if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.3)horiz=true;
  });
  function swipeEnd(e){
    if(pid===null||pid===undefined||!e||e.pointerId!==pid)return;
    const dx=typeof e.clientX==='number'?e.clientX-sx:0;
    const dy=typeof e.clientY==='number'?e.clientY-sy:0;
    const fire=horiz&&Math.abs(dx)>=44&&Math.abs(dx)>Math.abs(dy)*1.2;
    pid=null;horiz=false;
    if(fire){pagerSuppress[kind]=Date.now()+450;turnPage(kind,dx<0?1:-1);}
  }
  box.addEventListener('pointerup',swipeEnd);
  box.addEventListener('pointercancel',()=>{pid=null;horiz=false;});
  box.addEventListener('click',e=>{
    if(pagerSuppress[kind]&&Date.now()<pagerSuppress[kind]){
      pagerSuppress[kind]=0;
      if(e){if(e.preventDefault)e.preventDefault();if(e.stopPropagation)e.stopPropagation();}
    }
  },true);
}
bindPagerSwipe(document.querySelector('.cards.heroes'),'hero');
bindPagerSwipe(document.querySelector('.cards.routes'),'route');

/* settings UI */
function syncSettingsUI(){
  $('volumeRange').value=settings.volume;
  $('volumeValue').textContent=settings.volume+'%';
  $('muteCheck').checked=settings.muted;
}
$('volumeRange').addEventListener('input',e=>{ensureAudio();settings.volume=+e.target.value;settings.muted=false;$('muteCheck').checked=false;saveSettings();syncSettingsUI();});
$('muteCheck').addEventListener('change',e=>{ensureAudio();settings.muted=e.target.checked;saveSettings();syncSettingsUI();});

/* ---------- fullscreen (menu + in-game buttons; no lock, rotation stays free) ---------- */
function fsActive(){return !!(document.fullscreenElement||document.webkitFullscreenElement);}
let fsNoticeTimer=0;
function showFsNotice(){
  const n=$('fsNotice');if(!n)return;
  n.classList.remove('hidden');
  if(fsNoticeTimer)clearTimeout(fsNoticeTimer);
  fsNoticeTimer=setTimeout(()=>n.classList.add('hidden'),4200);
}
function syncFsButtons(){
  const on=fsActive();
  ['fullscreenBtn','fullscreenBtnGame'].forEach(id=>{const b=$(id);if(b&&b.setAttribute)b.setAttribute('aria-pressed',on?'true':'false');});
  const mb=$('fullscreenBtn');if(mb)mb.textContent=on?'Выйти из полноэкранного режима':'Во весь экран';
}
function toggleFullscreen(){
  try{
    if(fsActive()){
      const ex=document.exitFullscreen||document.webkitExitFullscreen;
      if(!ex){showFsNotice();return;}
      const p=ex.call(document);
      if(p&&p.catch)p.catch(()=>showFsNotice());
    }else{
      const el=document.documentElement;
      const req=el&&(el.requestFullscreen||el.webkitRequestFullscreen);
      if(!req){showFsNotice();return;}
      const p=req.call(el);
      if(p&&p.catch)p.catch(()=>showFsNotice());
    }
  }catch(e){showFsNotice();}
}
['fullscreenBtn','fullscreenBtnGame'].forEach(id=>{
  const b=$(id);if(b&&b.addEventListener)b.addEventListener('click',()=>{ensureAudio();toggleFullscreen();});
});
if(document.addEventListener){
  document.addEventListener('fullscreenchange',()=>{syncFsButtons();resize();});
  document.addEventListener('webkitfullscreenchange',()=>{syncFsButtons();resize();});
}
syncFsButtons();

/* ---------- resize / view metrics ----------
   W stays the design/art tile width; viewWidth is the visible world extent.
   One uniform scale from the measured canvas height (scaleCss = cssH/H),
   so portrait fills vertically and wide landscape shows more world, never a stripe. */
let viewWidth=W,scaleCss=1,renderScale=1,lastCssW=0,lastCssH=0,lastOrientation='';
function camFrac(){
  const a=lastCssW>0&&lastCssH>0?lastCssW/lastCssH:16/9;
  if(a<1)return 0.30;              // portrait phone: hero near 30% from the left
  if(a>16/9+0.03)return 0.34;      // wide phone landscape
  return 0.38;                     // desktop 16:9, unchanged
}
function maxCamX(){return Math.max(0,route.length-viewWidth+140);}
function snapCamera(){
  if(!player)return;
  camX=clamp(player.x-viewWidth*camFrac(),0,maxCamX());
}
function resize(){
  let r=null;
  try{r=canvas.getBoundingClientRect();}catch(e){r=null;}
  if(!r||r.width<16||r.height<16){
    let s=null;
    try{s=stage.getBoundingClientRect();}catch(e){}
    if(s&&s.width>=16&&s.height>=16)r={width:s.width,height:s.height};
    else r={width:window.innerWidth||1280,height:window.innerHeight||720};
  }
  const cssW=r.width,cssH=r.height;
  const dpr=clamp(window.devicePixelRatio||1,1,2);
  const bw=Math.max(2,Math.round(cssW*dpr)),bh=Math.max(2,Math.round(cssH*dpr));
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
  renderScale=canvas.height/H;
  viewWidth=clamp(canvas.width/renderScale,240,4096);
  scaleCss=renderScale/dpr;
  const orient=(window.innerWidth||cssW)>=(window.innerHeight||cssH)?'landscape':'portrait';
  const orientChanged=lastOrientation!==''&&orient!==lastOrientation;
  const dimsChanged=lastCssW===0||Math.abs(cssW-lastCssW)>2||Math.abs(cssH-lastCssH)>2;
  lastOrientation=orient;lastCssW=cssW;lastCssH=cssH;
  if(orientChanged)clearInputs();
  if(dimsChanged||orientChanged)snapCamera();
}
window.addEventListener('resize',resize);
window.addEventListener('orientationchange',()=>requestAnimationFrame(resize));
if(typeof ResizeObserver==='function'){
  try{
    const ro=new ResizeObserver(()=>resize());
    if(canvas&&ro.observe)ro.observe(canvas);
    if(stage&&ro.observe&&stage!==canvas)ro.observe(stage);
  }catch(e){}
}

/* ---------- main loop ---------- */
let lastTs=performance.now();
function frame(ts){
  requestAnimationFrame(frame);
  const t=ts/1000;
  let dt=(ts-lastTs)/1000;lastTs=ts;
  dt=clamp(dt,0,0.033);
  if(screen==='playing'&&player){
    updatePlayer(dt,t);
    updateParticlesAndFx(dt);
    camX=clamp(lerp(camX,player.x-viewWidth*camFrac(),1-Math.exp(-5*dt)),0,maxCamX());
    updateHUD(false);
  }else if(screen==='paused'||screen==='won'||screen==='lost'||!previewMode){
    // frozen world behind pause/settings/end sheets; keep rendering (won/lost stay read-only, no attract drift)
  }else{
    // menu attract drift over the preview route
    const span=Math.max(1,route.length-viewWidth);
    camX=(Math.sin(t*0.045)*0.5+0.5)*span*0.85;
    if(player){player.x=camX+clamp(viewWidth*0.30,120,330);player.y=WATER+128+Math.sin(t*1.3)*16;player.vx=140;player.vy=Math.cos(t*1.3)*40;player.pitch=Math.cos(t*1.3)*0.06;}
    updateParticles(dt*0.4);
  }
  render(t);
}
/* init */
resize();
syncSettingsUI();
syncCards();
refreshBestLabels();
goHome();
requestAnimationFrame(frame);
