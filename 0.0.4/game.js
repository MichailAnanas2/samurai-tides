'use strict';
/* Самураи прилива — vanilla JS, no dependencies. */
const W = 1280, H = 720, WATER = 278;
const WALL_TOP = WATER-38;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const lerp = (a,b,t)=>a+(b-a)*t;
const dist2 = (ax,ay,bx,by)=>{const dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;};
function hash(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
function fmtTime(s){s=Math.max(0,Math.floor(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}

/* ---------- safe storage (combat-preview namespace, never production keys) ---------- */
const STORE_PREFIX='samuraiTidesReleaseV003:';
/* Explicit preview flag: unlocks the new expansion heroes only in showcase runs
   and keeps all showcase saves/progress in a separate namespace. */
const SHOWCASE=(function(){try{return new URLSearchParams(window.location.search).get('showcase')==='1';}catch(e){return false;}})();
/* Explicit draft-campaign flag: 50 authored routes only with ?campaign=1,
   kept in their own save namespace; otherwise the 3-level preview is unchanged. */
const CAMPAIGN=(function(){try{return new URLSearchParams(window.location.search).get('demo')!=='1';}catch(e){return false;}})();
const STORE_NS=CAMPAIGN?STORE_PREFIX+'campaignV1:':SHOWCASE?STORE_PREFIX+'showcaseV1:':STORE_PREFIX;
const SETTINGS_KEY=STORE_NS+'settings', BESTS_KEY=STORE_NS+'best', WEAPON_KEY=STORE_NS+'weapon';
const store={mem:{},get(k){try{return window.localStorage.getItem(k);}catch(e){return k in this.mem?this.mem[k]:null;}},set(k,v){try{window.localStorage.setItem(k,v);}catch(e){this.mem[k]=v;}}};
function loadJSON(k,fb){try{const v=store.get(k);return v?JSON.parse(v):fb;}catch(e){return fb;}}
const settings=Object.assign({volume:80,muted:false,menuMusic:true},loadJSON(SETTINGS_KEY,{}));
const bests=loadJSON(BESTS_KEY,{})||{};
function saveSettings(){settings.volume=clamp(+settings.volume||0,0,100);settings.muted=!!settings.muted;settings.menuMusic=settings.menuMusic!==false;try{delete settings.music;}catch(e){}store.set(SETTINGS_KEY,JSON.stringify(settings));applySettingsToAudio();}
function saveBests(){store.set(BESTS_KEY,JSON.stringify(bests));}

/* ---------- data: 3 art themes (acts) reused across 10 authored levels ---------- */
const HEROES={
  genzo:{name:'Гэндзо',maxHp:4,speed:368,response:4.6,cooldown:3.2,ability:'dash',abilityLabel:'Рывок',img:'genzo',accent:'#31485e',trim:'#9db6c9',unlockLevel:0},
  aya:{name:'Ая',maxHp:3,speed:408,response:6.4,cooldown:6,ability:'sonar',abilityLabel:'Сонар',img:'aya',accent:'#275e57',trim:'#a8d3bd',unlockLevel:0,unlockText:'Доступна в боевом срезе'},
  ren:{name:'Рэн',maxHp:3,speed:492,response:2.7,cooldown:2.4,ability:'jump',abilityLabel:'Прыжок',img:'ren',accent:'#7a3b26',trim:'#f0b184',unlockLevel:0,unlockText:'Доступна в боевом срезе'},
  mika:{name:'Мика',maxHp:3,speed:420,response:5.4,cooldown:3.2,ability:'dash',abilityLabel:'Рывок',img:'mika',portrait:'assets/expansion/heroes/mika.webp',sprite:'assets/expansion/heroes/mika-sprite.webp',accent:'#8a5a2b',trim:'#f1c27d',unlockLevel:9,showcaseUnlock:true,unlockText:'Откроется после уровня 9'},
  hana:{name:'Хана',maxHp:3,speed:392,response:5.8,cooldown:5.5,ability:'sonar',abilityLabel:'Сонар',img:'hana',portrait:'assets/expansion/heroes/hana.webp',sprite:'assets/expansion/heroes/hana-sprite.webp',accent:'#3f6f78',trim:'#b8e0dd',unlockLevel:15,showcaseUnlock:true,unlockText:'Откроется после уровня 15'},
  nami:{name:'Нами',maxHp:3,speed:470,response:3.4,cooldown:2.5,ability:'jump',abilityLabel:'Прыжок',img:'nami',portrait:'assets/expansion/heroes/nami.webp',sprite:'assets/expansion/heroes/nami-sprite.webp',accent:'#2f556d',trim:'#a8d4e8',unlockLevel:21,showcaseUnlock:true,unlockText:'Откроется после уровня 21'},
  tadao:{name:'Тадао',maxHp:4,speed:344,response:3.8,cooldown:3.4,ability:'dash',abilityLabel:'Рывок',img:'tadao',portrait:'assets/expansion/heroes/tadao.webp',sprite:'assets/expansion/heroes/tadao-sprite.webp',accent:'#4e6175',trim:'#cfdbe4',unlockLevel:30,showcaseUnlock:true,unlockText:'Откроется после уровня 30'},
  'kai-7':{name:'Кай-7',maxHp:3,speed:402,response:5.6,cooldown:5.2,ability:'sonar',abilityLabel:'Сонар',img:'kai-7',portrait:'assets/expansion/heroes/kai-7.webp',sprite:'assets/expansion/heroes/kai-7-sprite.webp',accent:'#593e66',trim:'#d9b8ee',unlockLevel:40,showcaseUnlock:true,unlockText:'Откроется после уровня 40'}
};
function heroArtPath(h,key){
  const val=(h&&(h[key]||h.img))||'';
  return /[\/.]/.test(val)?val:'assets/'+val+'.webp';
}
function heroPortraitSrc(h){return heroArtPath(h,'portrait');}
function heroSpriteSrc(h){return heroArtPath(h,'sprite');}
/* Optional fictional arcade weapons, bought/equipped on the route map between runs. */
const WEAPONS={
  repeater:{id:'repeater',name:'Янтарный повторитель',short:'Быстрый веер янтарных зарядов',desc:'Частые короткие выстрелы, 1 урон. Надёжно держит дистанцию.',cost:0,rate:0.16,speed:840,damage:1,life:0.8,radius:7,color:'#ffb347',core:'#fff3cf',pierce:0,shake:0},
  beam:{id:'beam',name:'Фонарный луч',short:'Заряжаемый пробивающий луч',desc:'Держите огонь до полной зарядки — луч пронзает цель насквозь, 3 урона.',cost:24,chargeTime:0.8,rate:0.28,speed:1120,damage:3,life:0.6,radius:12,color:'#8ff7e4',core:'#f4fffb',pierce:6},
  harpoon:{id:'harpoon',name:'Приливный гарпун',short:'Медленный пробивающий гарпун',desc:'Редкий тяжёлый выстрел, 2 урона и пробивает до трёх врагов.',cost:14,rate:0.95,speed:520,damage:2,life:1.7,radius:9,color:'#82cfff',core:'#eaf8ff',pierce:3}
};
const WEAPON_SHOP_ORDER=['repeater','harpoon','beam'];
const SHOP_KEY=STORE_NS+'shopV1';
const SHOP_VERSION=1;
const STARTING_WEAPON='repeater';
function isWeaponId(id){return typeof id==='string'&&Object.prototype.hasOwnProperty.call(WEAPONS,id);}
function weaponCost(id){return isWeaponId(id)?Math.max(0,WEAPONS[id].cost|0):0;}
function sanitizeShopBalance(v){
  if(typeof v!=='number'||!isFinite(v)||v<0)return 0;
  return Math.min(Math.floor(v),9007199254740991);
}
function sanitizeOwnedWeapons(list){
  const out=[STARTING_WEAPON];
  if(Array.isArray(list))list.forEach(id=>{if(isWeaponId(id)&&out.indexOf(id)<0)out.push(id);});
  return out;
}
function sanitizeBestCollected(map){
  const out={};
  if(map&&typeof map==='object'&&!Array.isArray(map)){
    Object.keys(map).forEach(k=>{
      if(k==='__proto__'||k==='constructor'||k==='prototype')return;
      const v=map[k];
      if(typeof v==='number'&&isFinite(v)&&v>0)out[k]=Math.min(Math.floor(v),1000000000);
    });
  }
  return out;
}
function loadShopState(){
  let data=null;
  try{const raw=store.get(SHOP_KEY);if(raw)data=JSON.parse(raw);}catch(e){data=null;}
  if(!data||typeof data!=='object'||Array.isArray(data))data={};
  const owned=sanitizeOwnedWeapons(data.owned);
  const equipped=typeof data.equipped==='string'&&owned.indexOf(data.equipped)>=0?data.equipped:STARTING_WEAPON;
  return {v:SHOP_VERSION,balance:sanitizeShopBalance(data.balance),owned:owned,equipped:equipped,bestCollected:sanitizeBestCollected(data.bestCollected)};
}
function saveShopState(){
  if(!shop||typeof shop!=='object')return;
  shop.balance=sanitizeShopBalance(shop.balance);
  shop.owned=sanitizeOwnedWeapons(shop.owned);
  if(shop.owned.indexOf(shop.equipped)<0)shop.equipped=STARTING_WEAPON;
  shop.bestCollected=sanitizeBestCollected(shop.bestCollected);
  try{store.set(SHOP_KEY,JSON.stringify({v:SHOP_VERSION,balance:shop.balance,owned:shop.owned,equipped:shop.equipped,bestCollected:shop.bestCollected}));}catch(e){}
}
/* One validated JSON blob holds wallet, arsenal, equipped weapon and per-route bests.
   Campaign progress lives in its own existing key and is never rewritten here. */
let shop=loadShopState();
let weaponId=shop.equipped;
let pendingWeaponId=weaponId;
let lastRunReward={credited:0,balance:shop.balance};
saveShopState();
function currentWeapon(){return WEAPONS[weaponId]||WEAPONS.repeater;}
function isWeaponOwned(id){return isWeaponId(id)&&shop.owned.indexOf(id)>=0;}
function shopAvailable(){return screen==='select'||screen==='menu';}
function emberWord(n){
  const a=Math.abs(n|0)%100,b=a%10;
  if(a>10&&a<20)return 'огоньков';
  if(b===1)return 'огонёк';
  if(b>=2&&b<=4)return 'огонька';
  return 'огоньков';
}
function formatEmbers(n){const v=sanitizeShopBalance(typeof n==='number'?n:Number(n));return v+' '+emberWord(v);}
function weaponCostLabel(id){const c=weaponCost(id);return c>0?formatEmbers(c):'бесплатно';}
function weaponStatusLabel(id){
  if(!isWeaponOwned(id))return 'не куплено';
  return id===weaponId?'в арсенале · экипировано':'в арсенале · куплено';
}
function buyWeapon(id){
  if(!isWeaponId(id))return {ok:false,reason:'unknown',weapon:id,balance:shop.balance};
  if(!shopAvailable())return {ok:false,reason:'unavailable',weapon:id,balance:shop.balance};
  if(isWeaponOwned(id))return {ok:false,reason:'owned',weapon:id,cost:0,balance:shop.balance};
  const cost=weaponCost(id);
  if(cost>0&&shop.balance<cost)return {ok:false,reason:'insufficient',weapon:id,cost:cost,balance:shop.balance};
  const wasFree=cost<=0;
  if(!wasFree)shop.balance=sanitizeShopBalance(shop.balance-cost);
  shop.owned=sanitizeOwnedWeapons(shop.owned.concat([id]));
  saveShopState();
  return {ok:true,reason:wasFree?'free':'bought',weapon:id,cost:cost,balance:shop.balance};
}
/* Equipping always re-checks ownership; the existing select change event calls this. */
function equipWeapon(id){
  if(!isWeaponId(id)||!isWeaponOwned(id)||!shopAvailable())return false;
  weaponId=id;shop.equipped=id;pendingWeaponId=id;saveShopState();
  return true;
}
/* Only a won run credits lights, and only the delta above that route's highest
   already-credited collection. Losses and repeats return zero and change nothing. */
function creditRunLights(won,collected,rid){
  const key=typeof rid==='string'&&rid?rid:routeId;
  const stored=shop.bestCollected&&typeof shop.bestCollected[key]==='number'?shop.bestCollected[key]:0;
  const previous=isFinite(stored)&&stored>0?Math.floor(stored):0;
  let credited=0,best=previous;
  const amount=Math.floor(Number(collected));
  if(won&&isFinite(amount)&&amount>previous){
    credited=amount-previous;best=amount;
    shop.bestCollected[key]=best;
    shop.balance=sanitizeShopBalance(Math.min(9007199254740991,shop.balance+credited));
    saveShopState();
  }
  return {credited:credited,balance:shop.balance,best:best};
}
function awardRunLights(won,collected,rid){return creditRunLights(won,collected,rid);}
function saveWeaponChoice(){shop.equipped=weaponId;saveShopState();}
const THEMES={
  village:{name:'Затопленная деревня',pal:{sky1:'#ecca8f',sky2:'#bd9260',far:'#826647',mid:'#6e5136',water1:'#376a6d',water2:'#14343a',sunken:'#54402c',accent:'#e9a83a',wave:3}},
  reef:{name:'Риф фонарей',pal:{sky1:'#dfc184',sky2:'#a17d52',far:'#71604a',mid:'#5c4832',water1:'#206066',water2:'#0d2f36',sunken:'#4a3a30',accent:'#d97b4f',wave:4}},
  storm:{name:'Штормовой пролив',pal:{sky1:'#a8ab96',sky2:'#626a60',far:'#4c5047',mid:'#403931',water1:'#2c5056',water2:'#0e262c',sunken:'#38322b',accent:'#e9c46a',wave:7}}
};
/* Authored campaign: laneSeq = safe-lane index (0 shallow,1 mid,2 deep) at each
   obstacle step; walls/bars = fractions of length; enemies = authored specs;
   map = campaign-map node position in %. Safe lane is always passable. */
const LEVEL_DATA=[
 {id:'l1',num:1,name:'Тихая пристань',theme:'village',length:3200,par:62,seed:11,startX:900,spacing:380,intensity:1,accent:'#e9a83a',waveDelta:0,kind:'rock',laneSeq:[1,0,1,1],farEvery:3,debrisEvery:0,debrisMove:0,currentStyle:'flow',
  walls:[{f:.55,main:1}],bars:[.34],cps:[.5],enemyPattern:'Мурена вдалеке, без спешки',brief:'Спокойная вода и широкие проходы. Научитесь держать курс, собирать талисманы и довезите фонарь до первого маяка.',
  enemies:[{t:'eel',f:.68,lane:2,a:70,s:.75,p:1.1,tr:170}],map:[6,68]},
 {id:'l2',num:2,name:'Затопленная деревня',theme:'village',length:3900,par:76,seed:17,startX:950,spacing:500,intensity:2,accent:'#e9a83a',waveDelta:0,kind:'rock',laneSeq:[0,2,1,2,0,1],farEvery:2,debrisEvery:4,debrisMove:0,currentStyle:'flow',
  walls:[{f:.5,main:0}],bars:[.3,.68],cps:[.38,.72],enemyPattern:'Мурена и медуза патрулируют проходы',brief:'Чередуйте крыши и глубокие улицы: безопасный путь то ныряет к самому дну, то поднимается к поверхности.',
  enemies:[{t:'eel',f:.42,lane:2,a:80,s:.9,p:.7,tr:185},{t:'jelly',f:.74,lane:0,a:55,s:.8,p:2.2,tr:170}],map:[16,36]},
 {id:'l3',num:3,name:'Ворота канала',theme:'village',length:4600,par:90,seed:29,startX:950,spacing:470,intensity:3,accent:'#f0b35e',waveDelta:1,kind:'rock',laneSeq:[1,2,1,2,1,0,1,2],farEvery:2,debrisEvery:4,debrisMove:0,currentStyle:'gates',
  walls:[{f:.38,main:1},{f:.72,main:0}],bars:[.22,.58],cps:[.55],enemyPattern:'Две мурены сторожат ворота',brief:'Глубокий коридор канала и заметные каменные ворота. Пройдите этот уровень — и откроется Ая с сонаром.',
  enemies:[{t:'eel',f:.3,lane:0,a:75,s:.95,p:1.4,tr:190},{t:'eel',f:.63,lane:2,a:80,s:1,p:3.6,tr:195}],map:[27,64]},
 {id:'l4',num:4,name:'Сад водорослей',theme:'reef',length:5000,par:98,seed:41,startX:1000,spacing:450,intensity:4,accent:'#d97b4f',waveDelta:0,kind:'coral',laneSeq:[2,1,2,0,1,2,1,2],farEvery:2,debrisEvery:5,debrisMove:12,currentStyle:'columnsUp',
  walls:[{f:.45,main:1},{f:.78,main:2}],bars:[.28,.62],cps:[.55],enemyPattern:'Крылатка (лев-рыба) учит читать предупреждения',brief:'Первый риф: учитесь читать течения и заросли. Крылатка медленно набирает пульс — отойдите в сторону при вспышке.',
  enemies:[{t:'lionfish',f:.4,lane:0,a:55,s:.75,p:.9,tr:175},{t:'jelly',f:.7,lane:2,a:58,s:.85,p:2.8,tr:180}],map:[38,32]},
 {id:'l5',num:5,name:'Риф фонарей',theme:'reef',length:5400,par:106,seed:53,startX:1000,spacing:430,intensity:5,accent:'#e88a4f',waveDelta:1,kind:'coral',laneSeq:[0,1,2,1,0,2,1,0,1],farEvery:1,debrisEvery:4,debrisMove:16,currentStyle:'mixed',
  walls:[{f:.4,main:2},{f:.74,main:1}],bars:[.24,.56,.86],cps:[.5,.78],enemyPattern:'Мурена, медуза и крылатка по очереди',brief:'Коралловые столбы чередуют коридоры сверху донизу. Держитесь за светящейся линией талисманов.',
  enemies:[{t:'eel',f:.3,lane:2,a:75,s:1,p:1.2,tr:195},{t:'jelly',f:.55,lane:0,a:60,s:.9,p:3.1,tr:185},{t:'lionfish',f:.8,lane:1,a:55,s:.85,p:5,tr:180}],map:[49,60]},
 {id:'l6',num:6,name:'Затонувший храм',theme:'reef',length:5800,par:114,seed:67,startX:1000,spacing:460,intensity:6,accent:'#7fd1c0',waveDelta:1,kind:'coral',laneSeq:[0,1,2,2,1,0,0,1,2],farEvery:1,debrisEvery:4,debrisMove:18,currentStyle:'flow',
  walls:[{f:.36,main:1},{f:.68,main:0}],bars:[.2,.52,.82],cps:[.45,.75],enemyPattern:'Две крылатки охраняют тайники храма',brief:'Путь спускается в храм и снова поднимается. Тайники за зарослями открывает сонар Ая, а после победы — Рэн.',
  enemies:[{t:'lionfish',f:.32,lane:2,a:58,s:.85,p:1,tr:180},{t:'eel',f:.58,lane:0,a:85,s:1.05,p:3.4,tr:200},{t:'lionfish',f:.82,lane:2,a:55,s:.9,p:5.2,tr:185}],map:[60,30]},
 {id:'l7',num:7,name:'Охотничий пролив',theme:'storm',length:6200,par:120,seed:71,startX:1050,spacing:560,intensity:7,accent:'#e9c46a',waveDelta:0,kind:'rock',laneSeq:[1,0,1,1,2,1,0,1],farEvery:3,debrisEvery:4,debrisMove:24,currentStyle:'flow',
  walls:[{f:.52,main:1}],bars:[.3,.74],cps:[.42,.8],enemyPattern:'Барракуда: вспышка — и быстрый бросок',brief:'Открытая вода: барракуда предупреждает вспышкой, затем бросается вперёд. Уклоняйтесь вверх или вниз.',
  enemies:[{t:'barracuda',f:.36,lane:1,a:95,s:.8,p:.8,tr:205},{t:'eel',f:.62,lane:2,a:80,s:1.1,p:2.6,tr:200},{t:'barracuda',f:.84,lane:0,a:95,s:.9,p:4.4,tr:210}],map:[71,58]},
 {id:'l8',num:8,name:'Поле обломков',theme:'storm',length:6500,par:126,seed:83,startX:1000,spacing:500,intensity:8,accent:'#e9c46a',waveDelta:1,kind:'rock',laneSeq:[2,0,1,2,0,2,1,0,2],farEvery:2,debrisEvery:2,debrisMove:55,currentStyle:'mixed',
  walls:[{f:.42,main:0},{f:.76,main:1}],bars:[.26,.6],cps:[.5,.83],enemyPattern:'Барракуда среди качающихся обломков',brief:'Шторм качает обломки, но безопасные проходы шире обычного. Следите за брёвнами и не задерживайтесь на их пути.',
  enemies:[{t:'jelly',f:.34,lane:0,a:60,s:.95,p:1.6,tr:190},{t:'barracuda',f:.58,lane:2,a:95,s:.95,p:3,tr:205},{t:'eel',f:.82,lane:1,a:80,s:1.15,p:5,tr:200}],map:[81,34]},
 {id:'l9',num:9,name:'Водоворот',theme:'storm',length:6800,par:132,seed:97,startX:1000,spacing:480,intensity:9,accent:'#9fd8e8',waveDelta:2,kind:'rock',laneSeq:[1,2,1,0,2,1,2,1,0,1],farEvery:2,debrisEvery:4,debrisMove:30,currentStyle:'whirlpool',
  walls:[{f:.4,main:1},{f:.72,main:2}],bars:[.24,.56,.85],cps:[.48,.8],enemyPattern:'Медузы в потоках и крылатка у выхода',brief:'Встречные течения предсказуемо сменяют друг друга. Двигайтесь вместе с потоком и держитесь подальше от его краёв.',
  enemies:[{t:'jelly',f:.3,lane:2,a:62,s:.95,p:.6,tr:190},{t:'jelly',f:.57,lane:0,a:62,s:1,p:2.9,tr:190},{t:'lionfish',f:.83,lane:1,a:58,s:.95,p:4.8,tr:185}],map:[89,60]},
 {id:'l10',num:10,name:'Последний маяк',theme:'storm',length:7100,par:138,seed:103,startX:1000,spacing:460,intensity:10,accent:'#ffd166',waveDelta:2,kind:'mixed',laneSeq:[0,1,2,1,2,0,1,2,1,0,1],farEvery:1,debrisEvery:3,debrisMove:38,currentStyle:'mixed',
  walls:[{f:.32,main:1},{f:.58,main:0},{f:.82,main:2}],bars:[.2,.44,.7],cps:[.45,.75],enemyPattern:'Все хищники: барракуда, крылатка, мурена и медуза',brief:'Смешанный финал: кораллы и скалы, ворота, течения и хищники. Прочитайте воду — и последний маяк зажжётся.',
  enemies:[{t:'barracuda',f:.28,lane:1,a:95,s:.9,p:.5,tr:210},{t:'lionfish',f:.48,lane:0,a:58,s:.9,p:2.2,tr:185},{t:'eel',f:.66,lane:2,a:85,s:1.15,p:3.8,tr:205},{t:'jelly',f:.84,lane:1,a:62,s:1,p:5.4,tr:195}],map:[93,26]}
];
/* Preview campaign: 3 sequential authored levels. Route lengths are calibrated
   from the current base swim speed so a clean run targets ~30–34 seconds. */
const PREVIEW_LEVEL_COUNT=3;
const PREVIEW_TARGET_SECONDS=[30,31,34];
const PREVIEW_SWIM_SPEED=HEROES.genzo.speed;
const PREVIEW_MAP_POS=[[14,68],[48,40],[84,62]];
const PREVIEW_TEMPLATE_INDEXES=[0,4,6];
const PREVIEW_LEVEL_META=[
  {id:'l1',num:1,name:'Тихая пристань'},
  {id:'l2',num:2,name:'Риф фонарей'},
  {id:'l3',num:3,name:'Штормовой пролив'}
];
const PREVIEW_ENEMIES=[
  [{t:'eel',f:.34,lane:0,a:70,s:.85,p:1.1,tr:170,rush:true},
   {t:'crab',f:.78,lane:2,a:42,s:.7,p:2.2,tr:190}],
  [{t:'lanternfish',f:.22,lane:0,a:48,s:.7,p:.9,tr:175},
   {t:'lanternfish',f:.55,lane:1,a:48,s:.72,p:3.4,tr:185},
   {t:'crab',f:.58,lane:2,a:45,s:.7,p:2.6,tr:195}],
  [{t:'lanternfish',f:.28,lane:0,a:48,s:.7,p:.8,tr:175},
   {t:'lanternfish',f:.64,lane:2,a:48,s:.74,p:3.7,tr:185},
   {t:'eel',f:.84,lane:1,a:80,s:.95,p:2.4,tr:195,rush:true}]
];
const PREVIEW_LEVELS=PREVIEW_TEMPLATE_INDEXES.map((ti,i)=>Object.assign({},LEVEL_DATA[ti],PREVIEW_LEVEL_META[i],{
  length:Math.round(PREVIEW_TARGET_SECONDS[i]*PREVIEW_SWIM_SPEED),
  par:39,
  enemies:PREVIEW_ENEMIES[i],
  map:PREVIEW_MAP_POS[i]
}));
/* Draft 50-route campaign tuple:
   [title, chapter, base template 1-10, seed, targetSeconds, laneSeq, enemyStyle, gateStyle].
   Base template supplies valid walls/bars/cps/enemies geometry; campaign length
   applies its own 0.90 tuning factor while the 3-level preview stays unchanged. */
const CAMPAIGN_LENGTH_FACTOR=0.90;
const CAMPAIGN_CLEAR_LEVELS={25:true,26:true,44:true};
const CAMPAIGN_SPACED_ENEMY_LEVELS={1:true,3:true,8:true,16:true,31:true,37:true,45:true};
function buildCampaignLevels(){
  const rows=Array.isArray(window.SAMURAI_CAMPAIGN_DRAFT)?window.SAMURAI_CAMPAIGN_DRAFT:[];
  return rows.map((row,i)=>{
    const [name,chapter,base,seed,targetSeconds,laneSeq,enemyStyle,gateStyle]=row;
    const num=i+1, local=(num-1)%10;
    const templateIndex=clamp((base|0)-1,0,LEVEL_DATA.length-1);
    const mapPos=local<5?[10+local*20,38]:[90-(local-5)*20,78];
    const lv=Object.assign({},LEVEL_DATA[templateIndex],{
      id:'l'+num,num:num,name:name,chapter:chapter,seed:seed,laneSeq:laneSeq,
      length:Math.round(targetSeconds*PREVIEW_SWIM_SPEED*CAMPAIGN_LENGTH_FACTOR),
      par:40,map:mapPos,enemyStyle:enemyStyle,gateStyle:gateStyle
    });
    if(CAMPAIGN_CLEAR_LEVELS[num]){lv.walls=[];lv.debrisEvery=0;lv.debrisMove=0;}
    if(CAMPAIGN_SPACED_ENEMY_LEVELS[num]){
      const foes=(lv.enemies||[]).slice(0,2).map(e=>Object.assign({},e));
      if(foes.length===2&&foes[1].f-foes[0].f<0.32){
        const mid=(foes[0].f+foes[1].f)/2;
        foes[0].f=Math.max(0.24,mid-0.18);foes[1].f=Math.min(0.66,mid+0.18);
      }
      lv.enemies=foes.map(e=>Object.assign({},e,{
        a:Math.max(30,Math.round(e.a*0.75)),
        s:Math.max(0.55,Math.round(e.s*0.85*100)/100),
        tr:Math.max(120,Math.round(e.tr*0.88))
      }));
    }
    if([5,8,23].includes(num)){
      const retained=(lv.walls||[])[0];
      lv.walls=retained?[Object.assign({},retained,{main:1})]:[];
      lv.debrisMove=Math.min(14,lv.debrisMove||0);lv.debrisEvery=6;
      lv.farEvery=2;
    }
    if([1,6,9,16,26,28,35,44,48,50].includes(num)){
      lv.farEvery=2;
      lv.debrisMove=Math.min(15,lv.debrisMove||0);
      lv.enemies=(lv.enemies||[]).map((e,j)=>Object.assign({},e,{
        tr:Math.min(140,e.tr),s:e.s*.84,a:e.a*.64,
        lane:(j%2===0?2:0)
      }));
    }
    if(num===9)lv.currentStyle='flow';
    if(num===26||num===35||num===48){
      lv.laneSeq=[1,1,2,1,1,0,1,1];lv.currentStyle='flow';
      if(num===35||num===48)lv.walls=(lv.walls||[]).slice(0,1).map(w=>Object.assign({},w,{main:1}));
    }
    return lv;
  });
}
const LEVELS=CAMPAIGN?buildCampaignLevels():PREVIEW_LEVELS;
const LEVEL_BY_ID={};LEVELS.forEach(lv=>{LEVEL_BY_ID[lv.id]=lv;});
const LEVEL_ORDER=LEVELS.map(lv=>lv.id);
function levelMeta(lv){
  const th=THEMES[lv.theme];
  const pal=Object.assign({},th.pal,{accent:lv.accent,wave:Math.max(1,th.pal.wave+(lv.waveDelta||0))});
  return {name:lv.name,length:lv.length,seed:lv.seed,spacing:lv.spacing,par:lv.par,theme:lv.theme,pal:pal,
    next:lv.num<LEVELS.length?LEVELS[lv.num].id:null,num:lv.num,brief:lv.brief,enemyPattern:lv.enemyPattern,intensity:lv.intensity};
}
const ROUTE_META={};LEVELS.forEach(lv=>{ROUTE_META[lv.id]=levelMeta(lv);});
const ROUTE_ORDER=LEVEL_ORDER;
/* ---------- campaign progress (v1, local only; legacy bests are never migrated) ---------- */
const CAMPAIGN_KEY=STORE_NS+'campaignV1';
function loadCampaign(){
  let c=0;
  try{const raw=store.get(CAMPAIGN_KEY);const o=raw?JSON.parse(raw):null;
    if(o&&typeof o==='object'&&o.v===1&&isFinite(o.completed))c=clamp(Math.floor(o.completed),0,LEVELS.length);
  }catch(e){c=0;}
  return {v:1,completed:c};
}
const campaign=loadCampaign();
function saveCampaign(){store.set(CAMPAIGN_KEY,JSON.stringify({v:1,completed:campaign.completed}));}
function isLevelUnlocked(num){return num>=1&&num<=campaign.completed+1;}
function isHeroUnlocked(id){const h=HEROES[id];return !!h&&((SHOWCASE&&h.showcaseUnlock)||campaign.completed>=h.unlockLevel);}
function unlockedHeroIds(){return Object.keys(HEROES).filter(isHeroUnlocked);}
function currentLevelNum(){return clamp(campaign.completed+1,1,LEVELS.length);}

/* ---------- underwater enemies (authored per level in LEVELS[].enemies) ----------
   Scene hooks only: patrol centres here, collision is a modest circle at the
   enemy centre, separate from painted scenery and wall/barricade AABBs.
   Barracuda telegraphs then dashes fast and straight; lionfish telegraphs
   longer, then makes a slower short pulse. Charge travel stays well short of
   the mandatory wall gaps (spawn x is nudged >=380px away from every wall). */
const ENEMY_KINDS={
  eel:{radius:25,tele:0.45,chargeDur:0.42,chargeDist:115,returnDur:0.9,coolTime:2.6,boxW:124,boxH:54,label:'Мурена',hp:2},
  jelly:{radius:23,tele:0.5,chargeDur:0.38,chargeDist:88,returnDur:1.0,coolTime:2.8,boxW:68,boxH:92,label:'Медуза',hp:2},
  barracuda:{radius:26,tele:0.55,chargeDur:0.32,chargeDist:240,returnDur:1.1,coolTime:3.0,boxW:152,boxH:52,label:'Барракуда',hp:2},
  lionfish:{radius:28,tele:0.65,chargeDur:0.55,chargeDist:118,returnDur:1.2,coolTime:3.2,boxW:100,boxH:88,label:'Крылатка',hp:3},
  lanternfish:{radius:27,tele:0.85,chargeDur:0.12,chargeDist:0,returnDur:1.0,coolTime:2.8,boxW:112,boxH:76,label:'Фонарная рыба',hp:3,projectile:true,shotSpeed:185},
  crab:{radius:42,tele:0.6,chargeDur:0.28,chargeDist:52,returnDur:1.0,coolTime:2.5,boxW:146,boxH:92,label:'Краб-страж',hp:5}
};
const ENEMY_NAMES_RU={eel:'Мурена',jelly:'Медуза',barracuda:'Барракуда',lionfish:'Крылатка',lanternfish:'Фонарная рыба',crab:'Краб-страж'};
function buildEnemies(lv){
  const lanes=[WATER+80,WATER+200,WATER+320];
  const wallXs=(lv.walls||[]).map(w=>Math.round(lv.length*w.f));
  return (lv.enemies||[]).map((src,idx)=>{
    const base=ENEMY_KINDS[src.t];
    const k=src.rush?Object.assign({},base,{tele:0.42,chargeDur:0.38,chargeDist:290,returnDur:1.0,coolTime:2.3}):base;
    let x=Math.round(lv.length*src.f);
    wallXs.forEach(wx=>{
      if(Math.abs(x-wx)<380)x+=x<wx?-420:420; // keep dashes out of mandatory wall gaps
    });
    x=clamp(x,700,lv.length-700);
    const y=lanes[clamp(src.lane|0,0,2)]+(src.dy||0);
    return {uid:idx,type:src.t,x:x,y:y,amp:src.a,speed:src.s,phase:src.p,trigger:src.tr,
      kind:k,radius:k.radius,hp:k.hp||2,maxHp:k.hp||2,dead:false,deathT:0,hitFlash:0,hitDir:1,
      mode:'patrol',timer:0,cool:0,rush:!!src.rush,
      cx:x,cy:y,anchorX:x,anchorY:y,fromX:x,fromY:y,dirX:1,dirY:0,
      facing:1,pitch:0,sampleX:null,sampleY:null,faceVX:0,faceVY:0};
  });
}

/* ---------- images (hero cutouts preserved 4:1; v2 worlds/enemies/props with cache-busting query) ---------- */
const ASSET_V='?v=2';
/* Art stays WebP by default. A compact JPEG/PNG copy is fetched as a script
   only if a separate image request stalls/fails, or on ?art=compat. */
const ART_PACK={"assets/anchovy-ambient.webp":1,"assets/aya.webp":1,"assets/barracuda-enemy.webp":1,"assets/campaign-chart-mobile.webp":1,"assets/campaign-chart.webp":1,"assets/eel-enemy.webp":1,"assets/ember-frames.webp":1,"assets/expansion/covers/cover-arch.webp":1,"assets/expansion/covers/cover-grass.webp":2,"assets/expansion/covers/cover-harbor-dawn.webp":2,"assets/expansion/covers/cover-lighthouse.webp":2,"assets/expansion/covers/cover-market.webp":2,"assets/expansion/covers/cover-moon.webp":3,"assets/expansion/covers/cover-reef.webp":3,"assets/expansion/covers/cover-snow.webp":3,"assets/expansion/covers/cover-storm.webp":3,"assets/expansion/covers/cover-volcano.webp":3,"assets/expansion/covers/portrait-arch.webp":4,"assets/expansion/covers/portrait-grass.webp":4,"assets/expansion/covers/portrait-harbor-dawn.webp":4,"assets/expansion/covers/portrait-lighthouse.webp":4,"assets/expansion/covers/portrait-market.webp":4,"assets/expansion/covers/portrait-moon.webp":5,"assets/expansion/covers/portrait-reef.webp":5,"assets/expansion/covers/portrait-snow.webp":5,"assets/expansion/covers/portrait-storm.webp":5,"assets/expansion/covers/portrait-volcano.webp":5,"assets/expansion/heroes/hana-sprite.webp":22,"assets/expansion/heroes/hana.webp":22,"assets/expansion/heroes/kai-7-sprite.webp":25,"assets/expansion/heroes/kai-7.webp":25,"assets/expansion/heroes/mika-sprite.webp":21,"assets/expansion/heroes/mika.webp":21,"assets/expansion/heroes/nami-sprite.webp":23,"assets/expansion/heroes/nami.webp":23,"assets/expansion/heroes/tadao-sprite.webp":24,"assets/expansion/heroes/tadao.webp":24,"assets/geisha-cover.webp":7,"assets/geisha-portrait.webp":7,"assets/genzo.webp":7,"assets/jelly-enemy.webp":7,"assets/koi-ambient.webp":7,"assets/lantern-prop.webp":7,"assets/lionfish-enemy.webp":7,"assets/reef-world.webp":8,"assets/ren.webp":8,"assets/storm-world.webp":8,"assets/village-world.webp":8};
const artPacks=new Map();
const forceCompatArt=new URLSearchParams(location.search).get('art')==='compat';
function embeddedArt(path){
  const n=ART_PACK[path];
  if(!n)return Promise.resolve(null);
  if(!artPacks.has(n)){
    const loaded=new Promise(resolve=>{
      const tag=document.createElement('script');
      const finish=()=>{clearTimeout(timer);resolve(window.tideArtPack||{});};
      const timer=setTimeout(finish,7000);
      tag.src='art-pack-'+n+'.js?v=1';
      tag.onload=tag.onerror=finish;
      document.head.appendChild(tag);
    });
    artPacks.set(n,loaded);
  }
  return artPacks.get(n).then(pack=>pack[path]||null);
}
const START_ART=new Set(["assets/expansion/covers/portrait-harbor-dawn.webp","assets/campaign-chart-mobile.webp","assets/village-world.webp","assets/genzo.webp","assets/eel-enemy.webp","assets/ember-frames.webp"]);
const viewportArt=window.matchMedia('(orientation:portrait) and (max-width:640px)');
const smallArt=()=>window.matchMedia('(max-width:900px), (pointer:coarse)').matches;
const startPacks={};
function startPack(kind){
  if(!startPacks[kind])startPacks[kind]=new Promise(resolve=>{
    const tag=document.createElement('script');
    const finish=()=>{clearTimeout(timer);const data=window['tideStart_'+kind];if(!data)delete startPacks[kind];resolve(data||{});};
    const timer=setTimeout(()=>{tag.remove();finish();},6500);
    tag.src='art-start-'+kind+'.js?v=2';tag.onload=tag.onerror=finish;
    document.head.appendChild(tag);
  });
  return startPacks[kind];
}
const activeArt=new WeakMap(), artCache=new Map();
function setArt(im,src){
  const path=src.split('?')[0];
  const normal=path+'?art=2';
  const compact=START_ART.has(path)&&(forceCompatArt||smallArt());
  const paths=compact?
    (forceCompatArt?[()=>startPack('safe').then(m=>m[path]),()=>normal]:[()=>startPack('webp').then(m=>m[path]),()=>startPack('safe').then(m=>m[path]),()=>normal]):
    (forceCompatArt?[()=>embeddedArt(path),()=>normal]:[()=>normal,()=>embeddedArt(path)]);
  const load=(url)=>new Promise(resolve=>{
    if(!url){resolve(false);return;}
    let occupied=true;
    const finish=result=>{if(!occupied)return;occupied=false;clearTimeout(timer);im.onload=im.onerror=null;resolve(result);};
    const timer=setTimeout(()=>finish(false),url.startsWith('data:')?5000:2700);
    im.onload=()=>finish(im.naturalWidth>0);im.onerror=()=>finish(false);
    im.src=url;
    if(im.complete&&im.naturalWidth)finish(true);
  });
  const result=(async()=>{
    for(const get of paths){
      try{if(await load(await get()))return im.src;}catch(e){}
    }
    activeArt.delete(im);
    return null;
  })();
  activeArt.set(im,result);
  return im;
}
function makeArt(src,onReady){
  const path=src.split('?')[0];
  let im=artCache.get(path);
  if(!im){im=new Image();im.decoding='async';artCache.set(path,im);}
  if(!activeArt.has(im)&&!imgLoaded(im))setArt(im,path);
  if(onReady)readyArt(im).then(url=>{if(url)onReady(url);});
  return im;
}
function readyArt(im){return activeArt.get(im)||Promise.resolve(imgLoaded(im)?im.src:null);}
const heroImgs={},worldImgs={},enemyImgs={},ambientImgs={};
let emberImg=null;
function prepareRouteArt(lv,id){
  const hero=heroImgs[id]=makeArt(heroSpriteSrc(HEROES[id]));
  const world=worldImgs[lv.theme]=makeArt('assets/'+lv.theme+'-world.webp');
  const kinds=new Set((lv.enemies||[]).map(e=>e.t));
  kinds.forEach(k=>{if(['eel','jelly','barracuda','lionfish'].includes(k))enemyImgs[k]=makeArt('assets/'+k+'-enemy.webp');});
  emberImg=makeArt('assets/ember-frames.webp');
  return [hero,world,emberImg,...[...kinds].map(k=>enemyImgs[k]).filter(Boolean)];
}
function loadAmbientArt(){
  ['koi','anchovy'].forEach(k=>ambientImgs[k]=makeArt('assets/'+k+'-ambient.webp'));
}
function imgLoaded(im){return !!(im&&im.complete&&im.naturalWidth>0);}
// v6: rock/wood raster props are intentionally not used — obstacles, walls and
// barricades are drawn as single painted silhouettes (see stonePoints below),
// so no tiled/stacked sprite can ever read as a debug overlay.

/* ---------- audio (created only after first interaction; preloaded Audio elements) ---------- */
let sounds=null,music=null,menuMusic=null;
let musicBag=[],musicLastFile='',musicCurrentFile='',musicFailStreak=0;
const MUSIC_BASE='assets/expansion/music/';
const MENU_MUSIC_SRC=MUSIC_BASE+'menu-first-light.mp3';
/* Game soundtrack: Fisher-Yates bag of the 10 expansion vocal tracks only. */
const MUSIC_FILES=['harbor-lantern.mp3','reef-shadow.mp3','Storm-Voice.mp3','distant-lighthouse.mp3','azure-fang.mp3','night-tide.mp3','sea-bloom.mp3','star-guest.mp3','returning-shore-loop.mp3','cut-the-moon-loop.mp3'];
function shuffledMusicBag(){
  const a=MUSIC_FILES.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=a[i];a[i]=a[j];a[j]=t;}
  return a;
}
function nextGameMusicFile(){
  if(!musicBag.length){
    musicBag=shuffledMusicBag();
    if(musicBag.length>1&&musicBag[0]===musicLastFile){
      const j=1+Math.floor(Math.random()*(musicBag.length-1));
      const t=musicBag[0];musicBag[0]=musicBag[j];musicBag[j]=t;
    }
  }
  let file=musicBag.shift();
  if(file===musicLastFile&&musicBag.length){
    const t=musicBag.shift();musicBag.push(file);file=t;
  }
  musicLastFile=file;
  return file;
}
function safePause(a){if(!a)return;try{a.pause();}catch(e){}}
function safePlay(a){if(!a)return;try{const p=a.play();if(p&&typeof p.catch==='function')p.catch(()=>{});}catch(e){}}
function musicVolume(){return settings.muted?0:0.22*(settings.volume/100);}
function menuMusicVolume(){return settings.muted?0:0.12*(settings.volume/100);}
function inMenuMusicScope(){
  return screen==='menu'||screen==='select'||(screen==='settings'&&settingsReturn==='menu');
}
function shouldPlayMenuMusic(){
  return !!menuMusic&&settings.menuMusic!==false&&inMenuMusicScope()&&!document.hidden&&!settings.muted&&settings.volume>0;
}
function shouldPlayGameMusic(){
  return !!music&&screen==='playing'&&!document.hidden&&!settings.muted&&settings.volume>0;
}
function loadGameTrack(file){
  musicCurrentFile=file;
  safePause(music);
  try{music.src=MUSIC_BASE+file;}catch(e){}
  try{music.load();}catch(e){}
}
function advanceGameTrack(){
  if(!music)return;
  loadGameTrack(nextGameMusicFile());
  music.volume=musicVolume();
  if(shouldPlayGameMusic())safePlay(music);else safePause(music);
}
function ensureAudio(){
  if(sounds)return;
  sounds={};
  ['splash','dash','scan','pickup','bump','win','click'].forEach(n=>{
    const a=new Audio('assets/'+n+'.wav'+ASSET_V);a.preload='auto';a.volume=settings.muted?0:settings.volume/100;sounds[n]=a;
  });
  music=new Audio();music.preload='none';music.loop=false;music.volume=musicVolume();
  music.addEventListener('playing',()=>{musicFailStreak=0;});
  music.addEventListener('ended',()=>{
    if(!music||screen!=='playing')return;
    musicFailStreak=0;
    advanceGameTrack();
  });
  music.addEventListener('error',()=>{
    if(!music||!musicCurrentFile||!shouldPlayGameMusic())return;
    /* Bounded skip: at most one full pass over the 10 tracks, never an endless loop. */
    if(musicFailStreak>=MUSIC_FILES.length-1){safePause(music);return;}
    musicFailStreak++;
    advanceGameTrack();
  });
  menuMusic=new Audio(MENU_MUSIC_SRC);
  menuMusic.preload='auto';menuMusic.loop=true;menuMusic.volume=menuMusicVolume();
}
function applySettingsToAudio(){
  if(!sounds)return;
  const v=settings.muted?0:settings.volume/100;
  for(const k in sounds)sounds[k].volume=v;
  if(music)music.volume=musicVolume();
  if(menuMusic)menuMusic.volume=menuMusicVolume();
  if(settings.muted||settings.volume<=0){pauseMusic();pauseMenuMusic();}
  else{syncMusicForState();}
}
function playSound(n){if(!sounds)return;const a=sounds[n];if(!a)return;a.volume=settings.muted?0:settings.volume/100;if(settings.muted||settings.volume<=0)return;try{a.currentTime=0;const p=a.play();if(p&&p.catch)p.catch(()=>{});}catch(e){}}
function syncMenuMusic(){
  if(!menuMusic)return;
  menuMusic.volume=menuMusicVolume();
  if(shouldPlayMenuMusic())safePlay(menuMusic);else safePause(menuMusic);
}
function playMusic(){
  ensureAudio();if(!music)return;
  music.volume=musicVolume();
  if(!shouldPlayGameMusic()){safePause(music);return;}
  if(!musicCurrentFile||!music.getAttribute('src')){advanceGameTrack();return;}
  safePlay(music);
}
function pauseMusic(){safePause(music);}
function pauseMenuMusic(){safePause(menuMusic);}
function syncMusicForState(){
  if(!sounds)return;
  if(shouldPlayGameMusic())playMusic();else pauseMusic();
  syncMenuMusic();
}
document.addEventListener('pointerdown',()=>{ensureAudio();syncMusicForState();});
document.addEventListener('keydown',()=>{ensureAudio();syncMusicForState();});

/* ---------- route building (authored, navigable patterns) ---------- */
function buildRoute(id){
  const lv=LEVEL_BY_ID[id]||LEVELS[0];
  const meta=levelMeta(lv);
  let s=(meta.seed*2654435761)>>>0;
  const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  const L=meta.length;
  const lanes=[WATER+80,WATER+200,WATER+320];
  /* Walls: ever-open main gap at the authored lane; Aya's kelp-covered short
     gap on the opposite side (deep below shallow/mid mains, shallow above a
     deep main) so both gaps always stay separate rock-separated openings. */
  const walls=(lv.walls||[]).map(wd=>{
    const mainY=lanes[clamp(wd.main|0,0,2)];
    const shortY=wd.main===2?WATER+80:WATER+342;
    return {x:Math.round(L*wd.f),w:56,mainY:mainY,mainH:140,shortY:shortY,shortH:112,revealed:false};
  });
  const barricades=(lv.bars||[]).map(f=>({x:Math.round(L*f),y:WATER+122,w:38,h:196,broken:false}));
  const specials=walls.map(w=>w.x).concat(barricades.map(b=>b.x));
  const specialRects=walls.map(w=>({x:w.x,w:w.w})).concat(barricades.map(b=>({x:b.x,w:b.w})));
  const obstacles=[],talismans=[],debris=[],currents=[];
  const seq=lv.laneSeq&&lv.laneSeq.length?lv.laneSeq:[1,0,1,2];
  const guide=[{x:60,y:WATER+120}];
  const addTal=(x,y,cache)=>talismans.push({x:x,y:y,cache:!!cache,revealed:false,taken:false,phase:rnd()*6.28});
  // opening, forgiving
  for(let i=0;i<4;i++)addTal(430+i*120,WATER+105+Math.sin(i*1.2)*22,false);
  let idx=0;
  for(let x=lv.startX||950;x<L-1050;x+=meta.spacing,idx++){
    const li=seq[idx%seq.length];
    const safeY=lanes[li];
    guide.push({x:x,y:safeY});
    /* skip this step only if the primary or far pillar would actually come
       within 48px of a wall/barricade rect (precise intervals, so short
       levels keep their authored groups; safe lane geometry unchanged) */
    const nearSpecial=(px,pw)=>specialRects.some(sr=>px<sr.x+sr.w+48&&px+pw>sr.x-48);
    if(nearSpecial(x,74)||nearSpecial(x+205,104))continue;
    const kind=lv.kind==='mixed'?(idx%2?'coral':'rock'):(lv.kind==='coral'?'coral':'rock');
    if(li>0){ // pillar down from the surface, ending well above the safe lane
      const endY=safeY-132;
      obstacles.push({x:x,y:WATER-52,w:58+rnd()*16,h:endY-(WATER-52),kind:kind});
    }else{    // rock up from the bottom, ending well below the safe lane
      const endY=safeY+132;
      obstacles.push({x:x,y:endY,w:58+rnd()*16,h:H-endY+24,kind:kind});
    }
    const farLane=li===0?2:(li===2?0:(idx%2?0:2));
    const skipFar=lv.farEvery>1&&(idx%lv.farEvery===lv.farEvery-1);
    if(!skipFar){
      if(farLane===2){ // seabed-grounded: rises from H+18, top edge unchanged so the safe lane stays open
        const fy=lanes[farLane]-54;
        obstacles.push({x:x+205,y:fy,w:104,h:(H+18)-fy,kind:kind});
      }else{ // surface-attached: starts at WATER-22, near edge (lanes[farLane]+54) unchanged
        const fy=WATER-22;
        obstacles.push({x:x+205,y:fy,w:104,h:(lanes[farLane]+54)-fy,kind:kind});
      }
    }
    addTal(x-140,safeY,false);addTal(x+55,safeY-8,false);addTal(x+250,safeY+6,false);
    if(lv.debrisEvery>0&&idx%lv.debrisEvery===1) debris.push({x:x+95,y:lanes[farLane],r:28,bob:10,phase:rnd()*6.28,moveAmp:lv.debrisMove||0,moveSpeed:0.7+rnd()*0.4,cx:0,cy:0});
    if(lv.currentStyle==='mixed'&&idx%3===0)currents.push({x:x-40,y:WATER+10,w:200,h:H-WATER-20,fx:0,fy:(idx%6===0?-135:150),kind:'column'});
  }
  // shortcut walls: guide passes through the ever-open main gap
  walls.forEach(w=>guide.push({x:w.x+28,y:w.mainY}));
  barricades.forEach(b=>{addTal(b.x-105,b.y+b.h/2,false);addTal(b.x+105,b.y+b.h/2,false);guide.push({x:b.x+19,y:b.y-52});});
  // Aya caches just beyond shortcut gaps + one mid-route cache
  walls.forEach(w=>addTal(w.x+150,w.shortY,true));
  addTal(Math.round(L*0.62),WATER+250,true);
  // currents by authored style (they only push; the safe lane always stays passable)
  const flowAt=(f,w,fx)=>currents.push({x:Math.round(L*f),y:WATER,w:w,h:H-WATER,fx:fx,fy:0,kind:'flow'});
  const colAt=(f,fy)=>currents.push({x:Math.round(L*f),y:WATER,w:180,h:H-WATER,fx:0,fy:fy,kind:'column'});
  if(lv.currentStyle==='flow'){
    flowAt(.28,Math.min(700,L*.2),58);flowAt(.62,640,72+lv.intensity*3);
    currents.push({x:Math.round(L*.8),y:WATER+180,w:520,h:220,fx:-42,fy:0,kind:'slow'});
  }else if(lv.currentStyle==='gates'){
    walls.forEach(w=>currents.push({x:w.x-230,y:WATER,w:180,h:H-WATER,fx:0,fy:-150,kind:'column'}));
    flowAt(.5,700,80);
  }else if(lv.currentStyle==='columnsUp'){
    walls.forEach(w=>currents.push({x:w.x-240,y:WATER,w:200,h:H-WATER,fx:0,fy:-150,kind:'column'}));
    flowAt(.55,760,66);
    currents.push({x:Math.round(L*.82),y:WATER+200,w:540,h:210,fx:-48,fy:0,kind:'slow'});
  }else if(lv.currentStyle==='whirlpool'){
    [0.18,0.38,0.58,0.78].forEach((f,i)=>currents.push({x:Math.round(L*f),y:WATER,w:210,h:H-WATER,fx:0,fy:i%2?-150:150,kind:'column'}));
    flowAt(.68,560,84);
  }else{ // mixed
    flowAt(.3,720,84);flowAt(.66,660,96);
    currents.push({x:Math.round(L*.16),y:WATER+200,w:520,h:200,fx:-52,fy:0,kind:'slow'});
    colAt(.48,148);
  }
  // final clear approach: talisman arc rising to the beacon
  for(let i=0;i<5;i++){const t=i/4;addTal(L-780+i*130,lerp(WATER+210,WATER+42,t)+Math.sin(t*3)*14,false);}
  guide.push({x:L-620,y:WATER+150},{x:L-320,y:WATER+70},{x:L-140,y:WATER+16});
  guide.sort((a,b)=>a.x-b.x);
  /* v6 prop clearance: independent props must never physically stack. Static
     obstacles are nudged deterministically in x only (lanes unchanged, so the
     safe lane / Aya gaps / Genzo & Ren lines are preserved); each debris log
     is validated by its full swept envelope (move amplitude + bob + radius)
     against statics and already-placed debris, falling back to deterministic
     offsets. Debris count is always preserved. */
  const wallRects=[];
  walls.forEach(w=>{
    const gaps=[[w.mainY-w.mainH/2,w.mainY+w.mainH/2],[w.shortY-w.shortH/2,w.shortY+w.shortH/2]].sort((a,b)=>a[0]-b[0]);
    let cur=WALL_TOP;
    gaps.forEach(g=>{if(g[0]>cur)wallRects.push({x:w.x,y:cur,w:w.w,h:g[0]-cur});cur=Math.max(cur,g[1]);});
    if(cur<H+10)wallRects.push({x:w.x,y:cur,w:w.w,h:(H+10)-cur});
  });
  const rectHit=(a,b,m)=>a.x-m<b.x+b.w&&a.x+a.w+m>b.x&&a.y-m<b.y+b.h&&a.y+a.h+m>b.y;
  obstacles.forEach((o,i)=>{
    const others=barricades.concat(wallRects,obstacles.slice(0,i));
    if(!others.some(s=>rectHit(o,s,10)))return;
    const ox=o.x;let fixed=false;
    for(const dx of [36,-36,72,-72,108,-108,144,-144]){
      o.x=ox+dx;
      if(o.x<80||o.x+o.w>L-200)continue;
      if(!others.some(s=>rectHit(o,s,10))&&!obstacles.slice(i+1).some(s=>rectHit(o,s,4))){fixed=true;break;}
    }
    if(!fixed)o.x=ox;
  });
  const statics=obstacles.concat(barricades,wallRects);
  const placedDebris=[];
  const debrisEnv=d=>({x:d.x-(d.moveAmp||0)-d.r,y:d.y-(d.bob||8)-d.r,w:2*((d.moveAmp||0)+d.r),h:2*((d.bob||8)+d.r)});
  debris.forEach(d=>{
    const clear=e=>!statics.some(s=>rectHit(e,s,8))&&!placedDebris.some(s=>rectHit(e,s,6));
    if(!clear(debrisEnv(d))){
      const ox=d.x,oy=d.y;let fixed=false;
      for(const off of [[70,0],[-70,0],[95,0],[-95,0],[0,-75],[0,75],[80,-75],[-80,75],[60,-110],[-60,110],[0,-120],[0,120],[130,0],[-130,0]]){
        d.x=ox+off[0];d.y=oy+off[1];
        if(d.x<180||d.x>L-260||d.y<WATER+56||d.y>H-70)continue;
        if(clear(debrisEnv(d))){fixed=true;break;}
      }
      if(!fixed){d.x=ox;d.y=oy;}
    }
    placedDebris.push(debrisEnv(d));
  });
  /* Checkpoints snap to the nearest clear guide point, so a respawn can never
     be lodged inside an obstacle, wall segment, barricade or debris envelope. */
  const guideYAt=x=>{
    let y=WATER+120;
    for(let i=0;i<guide.length-1;i++){
      const a=guide[i],b=guide[i+1];
      if(x>=a.x&&x<=b.x){y=b.x>a.x?lerp(a.y,b.y,(x-a.x)/(b.x-a.x)):a.y;break;}
      if(x<a.x){y=a.y;break;}
      y=b.y;
    }
    return clamp(y,WATER+64,H-64);
  };
  const spawnClear=(sx,sy)=>{
    const box={x:sx-78,y:sy-78,w:156,h:156};
    if(statics.some(s2=>rectHit(box,s2,0)))return false;
    if(placedDebris.some(e=>rectHit(box,e,0)))return false;
    return true;
  };
  const checkpoints=(lv.cps||[.4,.7]).map(f=>{
    const x0=Math.round(L*f);
    for(const dx of [0,-90,90,-180,180,-270,270,-360,360,-450,450]){
      const sx=clamp(x0+dx,300,L-400),sy=guideYAt(sx);
      if(spawnClear(sx-30,sy))return {x:sx,y:sy,spawnX:sx-30,spawnY:sy,active:false};
    }
    return {x:x0,y:WATER+96,spawnX:x0-30,spawnY:WATER+130,active:false};
  });
  /* Harmless ambient fish: deterministic anchors + precomputed school offsets.
     Drawn behind obstacles/hero, culled by viewport, no collision or damage. */
  const ambient=[];
  const koiN=lv.theme==='village'?9:(lv.theme==='reef'?7:6);
  for(let i=0;i<koiN;i++){
    ambient.push({type:'koi',x:600+rnd()*(L-1400),y:WATER+90+rnd()*(H-WATER-170),
      phase:rnd()*6.28,speed:16+rnd()*18,amp:50+rnd()*90,scale:.75+rnd()*.45});
  }
  for(let sIdx=0;sIdx<3;sIdx++){
    const school={type:'anchovy',x:800+rnd()*(L-1800),y:WATER+110+rnd()*(H-WATER-200),
      phase:rnd()*6.28,speed:22+rnd()*16,amp:70+rnd()*80,offsets:[]};
    for(let i=0;i<7;i++)school.offsets.push({dx:(rnd()-.5)*150,dy:(rnd()-.5)*56,scale:.7+rnd()*.6,phase:rnd()*6.28});
    ambient.push(school);
  }
  return {id:lv.id,theme:lv.theme,levelNum:lv.num,meta:meta,length:L,obstacles:obstacles,talismans:talismans,debris:debris,currents:currents,
    barricades:barricades,walls:walls,checkpoints:checkpoints,guide:guide,ambient:ambient,enemies:buildEnemies(lv),
    beacon:{x:L-138,y:WATER+14},total:talismans.length};
}

/* ---------- game state ---------- */
let screen='menu';
const EQUIPPED_HERO_KEY=STORE_NS+'equippedHeroV1';
const savedHero=store.get(EQUIPPED_HERO_KEY);
let heroId=savedHero&&Object.prototype.hasOwnProperty.call(HEROES,savedHero)&&isHeroUnlocked(savedHero)?savedHero:'genzo',routeId='l1';
const MAP_PAGE_SIZE=10;
let selectedLevelNum=currentLevelNum(); /* briefing selection on the map (may be locked) */
let mapChapter=clamp(Math.ceil(selectedLevelNum/MAP_PAGE_SIZE),1,Math.max(1,Math.ceil(LEVELS.length/MAP_PAGE_SIZE)));
let route=buildRoute('l1');
let player=null,particles=[],scanFx=null,shake=0,shakePitch=0;
let playerShots=[],enemyShots=[];
let elapsed=0,camX=0,startToken=0,settingsReturn='menu',endMode='won',thudTimer=0,bubbleTimer=0,splashTimer=0,previewMode=true;
let lastTs=0; /* frame clock; reset when play (re)starts so pauses never turn into catch-up time */
let respawn={x:150,y:WATER+120};
function resetPlayer(tx,ty){
  if(!isHeroUnlocked(heroId))heroId='genzo'; /* locked heroes can be viewed, never equipped */
  const h=HEROES[heroId];
  player={x:tx||150,y:ty||WATER+120,vx:0,vy:0,hp:h.maxHp,invuln:1.2,cooldown:0,dashTimer:0,scanTimer:0,
    pitch:0,facing:1,swimPhase:0,airborne:false,collected:0,caches:0,breaks:0,thud:0,dead:false,
    fireCooldown:0,shootAnim:0,shootDir:1,charge:0,chargeHeld:false};
  particles=[];scanFx=null;shake=0;playerShots=[];enemyShots=[];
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
  const lv=LEVEL_BY_ID[routeId];
  return {screen:screen,hero:heroId,route:routeId,x:player?Math.round(player.x):0,y:player?Math.round(player.y):0,
    hp:player?player.hp:0,collectibles:player?player.collected:0,elapsed:+elapsed.toFixed(2),
    enemies:route.enemies?route.enemies.length:0,
    cooldown:player?+Math.max(0,player.cooldown).toFixed(2):0,state:screen,
    viewWidth:Math.round(viewWidth),camX:Math.round(camX),scaleCss:+scaleCss.toFixed(3),
    fullscreen:!!(document.fullscreenElement||document.webkitFullscreenElement),
    level:lv?lv.num:0,levelNum:lv?lv.num:0,levelsTotal:LEVELS.length,levelName:lv?lv.name:'',
    selectedLevel:selectedLevelNum,completed:campaign.completed,campaignCompleted:campaign.completed,
    unlockedLevels:campaign.completed+1>LEVELS.length?LEVELS.length:campaign.completed+1,
    weapon:weaponId,weaponId:weaponId,weaponEquipped:shop.equipped,balance:shop.balance,embers:shop.balance,
    ownedWeapons:shop.owned.slice(),weaponShop:{balance:shop.balance,owned:shop.owned.slice(),equipped:shop.equipped,lastReward:{credited:lastRunReward.credited,balance:lastRunReward.balance}},
    playerShots:playerShots.length,enemyShots:enemyShots.length,
    calibration:{targetSeconds:PREVIEW_TARGET_SECONDS.slice(),baseSwimSpeed:PREVIEW_SWIM_SPEED,levelLengths:LEVELS.map(l=>l.length)},
    heroesUnlocked:unlockedHeroIds(),
    heroUnlocked:(function(){const o={};for(const k in HEROES)o[k]=isHeroUnlocked(k);return o;})(),
    showcase:SHOWCASE,
    facing:player?(player.facing<0?-1:1):1,playerFacing:player?(player.facing<0?-1:1):1,
    enemyFacing:route.enemies?route.enemies.map(e=>e.facing<0?-1:1):[],
    enemyJaw:route.enemies?route.enemies.map(e=>e.type==='barracuda'?+barracudaJawOpen(e,fxClock(performance.now()/1000)).toFixed(3):0):[],
    theme:route.theme||null,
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
/* Touch/pen joystick (v8): the pad centre is cached once per gesture, so a
   mid-gesture reflow cannot move the origin. A touch/pen grab inside the knob
   keeps a fixed grab offset (no pointerdown jump); a far-off-centre touch
   still steers from the pad centre at once, as before. Logical touch/pen
   input uses a slightly larger dead zone, a smoothstep near-centre curve
   (midpoint and saturation preserved) and a short 48 ms exponential low pass
   advanced with dt in updatePlayer. Mouse and keyboard keep the old map.
   The active pointer's type is stored from pointerdown until release, and a
   second pointer can never steal the stick. */
const JOY_TOUCH_SATURATE=0.73;
const JOY_TOUCH_DEADZONE=0.16;
const JOY_TOUCH_TAU=0.048;
/* Touch release uses a slower, progressively ramped time constant; reversal keeps press speed. */
const JOY_TOUCH_RELEASE_TAU=0.085;
const JOY_TOUCH_RELEASE_RAMP_TAU=0.17;
const JOY_TOUCH_RELEASE_RAMP_TIME=0.45;
/* Keyboard intent is a short dt-based filter: quick attack, quicker reversal, short release. */
const KEYBOARD_INTENT_TAU=0.055;
const KEYBOARD_REVERSE_TAU=0.035;
const KEYBOARD_RELEASE_TAU=0.06;
const TOUCH_SWIM_SPEED_FACTOR=1.12;
const TOUCH_SWIM_RESPONSE_FACTOR=1.25;
let joyVec={x:0,y:0},joyTarget={x:0,y:0},joyId=null,joyMode=null,joyOrigin=null,joyGrab={x:0,y:0};
let joyFilterMode=null,joyReleaseAge=0,keyIntent={x:0,y:0};
let fireKey=false,firePointerId=null;
function bodyIsTouch(){try{return !!(document.body&&document.body.classList&&document.body.classList.contains&&document.body.classList.contains('touch'));}catch(e){return false;}}
function touchSteeringActive(){
  if(joyId!==null&&(joyMode==='touch'||joyMode==='pen'))return true;
  return (joyFilterMode==='touch'||joyFilterMode==='pen')&&Math.hypot(joyVec.x,joyVec.y)>0.001;
}
function fireInputActive(){return fireKey||firePointerId!==null;}
function clearFireInput(){fireKey=false;firePointerId=null;if(player){player.charge=0;player.chargeHeld=false;}}
function clearInputs(){
  keys.clear();keyIntent={x:0,y:0};
  joyVec={x:0,y:0};joyTarget={x:0,y:0};joyId=null;joyMode=null;joyFilterMode=null;joyReleaseAge=0;joyOrigin=null;joyGrab={x:0,y:0};
  clearFireInput();const k=$('joystickKnob');if(k)k.style.transform='translate(-50%,-50%)';
}
function rawKeyboardIntent(){
  let x=0,y=0;
  if(keys.has('KeyA')||keys.has('ArrowLeft'))x-=1;
  if(keys.has('KeyD')||keys.has('ArrowRight'))x+=1;
  if(keys.has('KeyW')||keys.has('ArrowUp'))y-=1;
  if(keys.has('KeyS')||keys.has('ArrowDown'))y+=1;
  const m=Math.hypot(x,y);if(m>1){x/=m;y/=m;}
  return {x:x,y:y};
}
function advanceKeyboardFilter(dt){
  if(!(dt>0))return;
  const target=rawKeyboardIntent();
  ['x','y'].forEach(axis=>{
    const cur=Number.isFinite(keyIntent[axis])?keyIntent[axis]:0;
    const tv=target[axis];
    let tau=KEYBOARD_INTENT_TAU;
    if(Math.abs(tv)<1e-4)tau=KEYBOARD_RELEASE_TAU;
    else if(Math.abs(cur)>0.01&&cur*tv<0)tau=KEYBOARD_REVERSE_TAU;
    const k=1-Math.exp(-dt/tau);
    let nv=cur+(tv-cur)*k;
    if(Math.abs(tv-nv)<0.0015)nv=tv;
    keyIntent[axis]=isFinite(nv)?nv:tv;
  });
}
function advanceJoyFilter(dt){
  if(!(dt>0)||!(joyFilterMode==='touch'||joyFilterMode==='pen'))return;
  const tx=Number.isFinite(joyTarget.x)?joyTarget.x:0,ty=Number.isFinite(joyTarget.y)?joyTarget.y:0;
  const curMag=Math.hypot(joyVec.x,joyVec.y),targetMag=Math.hypot(tx,ty);
  const released=joyId===null||targetMag<=1e-4;
  let tau=JOY_TOUCH_TAU;
  if(released){
    joyReleaseAge+=dt;
    const ramp=clamp(joyReleaseAge/JOY_TOUCH_RELEASE_RAMP_TIME,0,1);
    tau=JOY_TOUCH_RELEASE_TAU+(JOY_TOUCH_RELEASE_RAMP_TAU-JOY_TOUCH_RELEASE_TAU)*ramp;
  }else{
    joyReleaseAge=0;
    const dot=tx*joyVec.x+ty*joyVec.y;
    if(curMag>1e-4&&dot<0)tau=JOY_TOUCH_TAU; /* reversal stays quick */
    else if(targetMag<curMag)tau=JOY_TOUCH_RELEASE_TAU; /* easing back while held */
  }
  const k=1-Math.exp(-dt/tau);
  let nx=joyVec.x+(tx-joyVec.x)*k,ny=joyVec.y+(ty-joyVec.y)*k;
  if(Math.hypot(tx-nx,ty-ny)<0.002){nx=tx;ny=ty;}
  if(!isFinite(nx)||!isFinite(ny)){nx=0;ny=0;}
  joyVec={x:nx,y:ny};
  if(released&&joyId===null&&Math.hypot(nx,ny)<=0.001){joyVec={x:0,y:0};joyFilterMode=null;joyReleaseAge=0;}
}
function advanceInputFilters(dt){advanceKeyboardFilter(dt);advanceJoyFilter(dt);}
function focusedButton(e){
  let btn=(e&&e.target&&e.target.tagName==='BUTTON')?e.target:null;
  if(!btn&&document.activeElement&&document.activeElement.tagName==='BUTTON')btn=document.activeElement;
  if(!btn||btn.disabled)return null;
  let node=btn;
  while(node){if(node.classList&&node.classList.contains('hidden'))return null;node=node.parentNode||node.parentElement;}
  return btn;
}
window.addEventListener('keydown',e=>{
  ensureAudio();syncMusicForState();
  const tag=(e.target&&e.target.tagName)||'';
  if(e.code==='Escape'){
    if($('heroOffer')?.open){e.preventDefault();respondHeroOffer(false);}
    else if(screen==='settings'){backFromSettings();}
    else if(screen==='playing'){pauseGame();}
    else if(screen==='paused'){resumeGame();}
    return;
  }
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
  if(screen==='menu'&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){
    if(!e.repeat)cycleSplash(e.code==='ArrowLeft'?-1:1);
    e.preventDefault();return;
  }
  const kbBtn=focusedButton(e);
  if((e.code==='Enter'||e.key==='Enter')&&kbBtn){e.preventDefault();if(!e.repeat)kbBtn.click();return;}
  if(e.code==='Space'&&kbBtn&&screen!=='playing'){e.preventDefault();return;}
  if(screen!=='playing')return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.code==='Space'&&!e.repeat)triggerAbility();
  if(e.code==='KeyJ'){fireKey=true;e.preventDefault();}
  keys.add(e.code);
});
window.addEventListener('keyup',e=>{
  keys.delete(e.code);
  if(e.code==='KeyJ')fireKey=false;
  if(e.code==='Space'&&screen!=='playing'){
    const tag=(e.target&&e.target.tagName)||'';
    if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
    const btn=focusedButton(e);
    if(btn){e.preventDefault();btn.click();}
  }
});
window.addEventListener('blur',()=>{clearInputs();if(screen==='playing')pauseGame();});
document.addEventListener('visibilitychange',()=>{
  lastTs=performance.now();
  if(document.hidden){pauseMusic();pauseMenuMusic();if(screen==='playing')pauseGame();clearInputs();}
  else{syncMusicForState();}
  syncHomeRotation();
});

const joyEl=$('joystick'),knobEl=$('joystickKnob');
function joyUpdate(e){
  let o=joyOrigin;
  if(!o){
    const r=joyEl.getBoundingClientRect();
    o={cx:r.left+r.width/2,cy:r.top+r.height/2,halfW:r.width/2||1,halfH:r.height/2||1,travel:Math.max(10,(r.width-knobEl.offsetWidth)/2-2)};
  }
  const dx=((e.clientX-joyGrab.x)-o.cx)/o.halfW,dy=((e.clientY-joyGrab.y)-o.cy)/o.halfH;
  const rawM=Math.hypot(dx,dy);
  // visual knob position: unchanged, clamped to the old full travel in every mode
  let vx=dx,vy=dy;if(rawM>1){vx/=rawM;vy/=rawM;}
  const mode=joyMode||e.pointerType||'';
  if(mode==='touch'||mode==='pen'){
    if(rawM<=JOY_TOUCH_DEADZONE){joyTarget={x:0,y:0};}
    else{
      const scaled=clamp((rawM-JOY_TOUCH_DEADZONE)/(JOY_TOUCH_SATURATE-JOY_TOUCH_DEADZONE),0,1);
      const shaped=scaled*scaled*(3-2*scaled);
      joyTarget={x:dx/rawM*shaped,y:dy/rawM*shaped};
    }
  }else{
    joyTarget={x:vx,y:vy};joyVec={x:vx,y:vy};
  }
  knobEl.style.transform='translate(-50%,-50%) translate('+(vx*o.travel)+'px,'+(vy*o.travel)+'px)';
}
joyEl.addEventListener('pointerdown',e=>{
  ensureAudio();if(e.pointerType!=='mouse')document.body.classList.add('touch');
  if(joyId!==null&&joyId!==undefined){e.preventDefault();return;}
  joyId=e.pointerId;joyMode=e.pointerType||'mouse'; /* real pointer events always carry a type; touch/pen scaling applies only to those */
  joyFilterMode=(joyMode==='touch'||joyMode==='pen')?joyMode:null;joyReleaseAge=0;
  try{joyEl.setPointerCapture(e.pointerId);}catch(err){}
  const r=joyEl.getBoundingClientRect(),knobW=knobEl.offsetWidth||56;
  joyOrigin={cx:r.left+r.width/2,cy:r.top+r.height/2,halfW:r.width/2||1,halfH:r.height/2||1,travel:Math.max(10,(r.width-knobW)/2-2),knobR:knobW/2};
  joyGrab={x:0,y:0};joyVec={x:0,y:0};joyTarget={x:0,y:0};
  if((e.pointerType==='touch'||e.pointerType==='pen')&&typeof e.clientX==='number'&&typeof e.clientY==='number'){
    const gx=e.clientX-joyOrigin.cx,gy=e.clientY-joyOrigin.cy;
    if(Math.hypot(gx,gy)<=joyOrigin.knobR)joyGrab={x:gx,y:gy};
  }
  joyUpdate(e);e.preventDefault();
});
joyEl.addEventListener('pointermove',e=>{if(e.pointerId===joyId)joyUpdate(e);});
function joyEnd(e){
  if(!e||e.pointerId===undefined||e.pointerId===joyId){
    const wasTouch=joyMode==='touch'||joyMode==='pen'||joyFilterMode==='touch'||joyFilterMode==='pen';
    joyId=null;joyMode=null;joyOrigin=null;joyGrab={x:0,y:0};
    joyTarget={x:0,y:0};joyReleaseAge=0;
    if(wasTouch){
      if(Math.hypot(joyVec.x,joyVec.y)<=0.001){joyVec={x:0,y:0};joyFilterMode=null;}
      /* otherwise keep joyFilterMode so the touch release ramps out in advanceJoyFilter */
    }else{joyVec={x:0,y:0};joyFilterMode=null;}
    knobEl.style.transform='translate(-50%,-50%)';
  }
}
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
/* Mobile Fire: tracks its own pointer id, completely independent of the
   joystick pointer and the ability button pointer. Release/cancel/capture loss
   all clear the same id, and clearInputs() drops it on pause/blur/rotation. */
(function bindFire(){
  const el=$('fireBtn');if(!el)return;
  const end=e=>{if(!e||e.pointerId===undefined||e.pointerId===firePointerId)firePointerId=null;};
  el.addEventListener('pointerdown',e=>{
    ensureAudio();
    document.body.classList.add('touch');
    if(firePointerId!==null&&firePointerId!==e.pointerId){e.preventDefault();return;}
    firePointerId=e.pointerId;
    try{el.setPointerCapture(e.pointerId);}catch(err){}
    e.preventDefault();
  });
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);el.addEventListener('lostpointercapture',end);
  el.addEventListener('click',e=>{if(e.detail)return;fireKey=true;setTimeout(()=>{fireKey=false;},90);});
  el.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
})();
if(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches)document.body.classList.add('touch');

function inputVec(){
  let x=keyIntent.x,y=keyIntent.y;
  if(joyFilterMode==='touch'||joyFilterMode==='pen'){
    // filtered touch/pen intent, including the ramped release after the finger lifts
    x=joyVec.x;y=joyVec.y;
  }else if(Math.abs(joyVec.x)>0.14||Math.abs(joyVec.y)>0.14){x=joyVec.x;y=joyVec.y;}
  const m=Math.hypot(x,y);if(m>1){x/=m;y/=m;}
  if(!isFinite(x))x=0;if(!isFinite(y))y=0;
  return {x:x,y:y};
}

/* ---------- ability ---------- */
function announce(txt){$('announcer').textContent=txt;}
function triggerAbility(){
  if(screen!=='playing'||!player||player.cooldown>0)return;
  ensureAudio();
  const h=HEROES[heroId],inp=inputVec();
  const ability=h.ability||(heroId==='genzo'?'dash':heroId==='aya'?'sonar':'jump');
  if(ability==='dash'){
    player.dashTimer=0.48;player.cooldown=h.cooldown;
    const dir=inp.x<-0.15?-1:1;
    player.vx=dir*920;player.vy=(Math.abs(inp.y)>0.15?inp.y*520:player.vy*0.25);
    playSound('dash');burst(player.x-dir*40,player.y,10,'#cfe6ef','drop',220);
    announce(heroId==='genzo'?'Рывок Гэндзо':('Рывок — '+h.name));
  }else if(ability==='sonar'){
    player.cooldown=h.cooldown;player.scanTimer=7;
    scanFx={x:player.x,y:player.y,t:0};
    playSound('scan');
    let found=0;
    route.talismans.forEach(t=>{if(t.cache&&!t.revealed&&dist2(player.x,player.y,t.x,t.y)<950*950){t.revealed=true;found++;burst(t.x,t.y,12,'#9fe8d8','spark',170);}});
    route.walls.forEach(w=>{if(!w.revealed&&Math.abs(w.x-player.x)<950){w.revealed=true;found++;burst(w.x+28,w.shortY,12,'#9fe8d8','spark',170);}});
    announce(found?('Сонар открыл ' +found+' секрет(а)'):'Сонар: рядом секретов нет — плывите дальше');
  }else{ // jump prototype (Ren and other jump-tuned heroes)
    player.cooldown=h.cooldown;
    const nearSurf=player.y<WATER+95;
    if(nearSurf){player.vy=-810;player.vx=Math.max(player.vx,540);splashParticles(player.x,WATER,26,380);playSound('splash');setTimeout(()=>playSound('dash'),30);}
    else{player.vy=-540;player.vx=Math.max(player.vx,580);burst(player.x,player.y,16,'#dff3ee','bubble',240);playSound('dash');}
    announce(heroId==='ren'?'Прыжок Рэна':('Прыжок — '+h.name));
  }
}

/* ---------- combat: held fire, bounded shots, enemy health/deaths ---------- */
const MAX_PLAYER_SHOTS=64, MAX_ENEMY_SHOTS=32;
/* Shared local mount geometry (shark-nose = +x, down = +y, origin = player centre).
   drawWeaponMount draws in this space; weaponAnchorWorld maps the same anchor
   through world pitch, facing mirror and viewport-mobile scale for projectiles. */
const WEAPON_MOUNTS={
  repeater:{x:31,y:14,muzzleX:64,muzzleY:7,kick:5},
  beam:{x:27,y:15,muzzleX:66,muzzleY:4,kick:6},
  harpoon:{x:25,y:16,muzzleX:67,muzzleY:9,kick:7}
};
/* Shared compact saddle-flank placement for every weapon mount. Raw mount
   coordinates remain authored as before; this single transform is applied to
   both the canvas silhouette (drawWeaponMount) and anchor mapping. */
const MOUNT_VISUAL_SCALE=0.62, MOUNT_VISUAL_OFFSET_X=-14, MOUNT_VISUAL_OFFSET_Y=6;
function weaponRecoilAmount(id){
  if(!player)return 0;
  const dur=id==='beam'?0.34:(id==='harpoon'?0.24:0.16);
  const anim=Number.isFinite(player.shootAnim)?player.shootAnim:0;
  return clamp(anim/dur,0,1);
}
function weaponAnchorLocal(id,recoil){
  const m=WEAPON_MOUNTS[id]||WEAPON_MOUNTS.repeater;
  const r=clamp(typeof recoil==='number'&&isFinite(recoil)?recoil:0,0,1);
  const kick=(m.kick||0)*r;
  return {x:m.x-kick,y:m.y,muzzleX:m.muzzleX-kick,muzzleY:m.muzzleY,kick:kick,recoil:r,
    baseX:m.x,baseY:m.y,baseMuzzleX:m.muzzleX,baseMuzzleY:m.muzzleY};
}
function weaponAnchorWorld(id,opts){
  opts=opts||{};
  const p=opts.player||player;
  const wid=isWeaponId(id)?id:weaponId;
  const local=weaponAnchorLocal(wid,opts.recoil||0);
  const px=p&&Number.isFinite(p.x)?p.x:0,py=p&&Number.isFinite(p.y)?p.y:0;
  const face=p&&p.facing<0?-1:1;
  const pitch=p&&Number.isFinite(p.pitch)?p.pitch:0;
  const scale=isViewportMobile()?1.20:1;
  const theta=face*pitch,cs=Math.cos(theta),sn=Math.sin(theta);
  const mount=opts.point==='mount';
  const rawLX=mount?local.x:local.muzzleX,rawLY=mount?local.y:local.muzzleY;
  /* Mirror the compact saddle transform used by drawWeaponMount before the
     existing player facing/pitch/mobile transform. */
  const lx=rawLX*MOUNT_VISUAL_SCALE+MOUNT_VISUAL_OFFSET_X;
  const ly=rawLY*MOUNT_VISUAL_SCALE+MOUNT_VISUAL_OFFSET_Y;
  const sx=face*scale,sy=scale,rx=sx*lx,ry=sy*ly;
  return {x:px+cs*rx-sn*ry,y:py+sn*rx+cs*ry,localX:lx,localY:ly,
    rawLocalX:rawLX,rawLocalY:rawLY,
    fx:face*cs,fy:face*sn,angle:theta,scaleX:sx,scaleY:sy,facing:face,pitch:pitch,recoil:local.recoil,anchor:local};
}
function weaponMuzzleWorld(id,opts){return weaponAnchorWorld(id,opts);}
function spawnPlayerShot(){
  if(!player||playerShots.length>=MAX_PLAYER_SHOTS)return;
  const w=currentWeapon(),dir=player.facing<0?-1:1;
  const glow=weaponId==='beam';
  /* Select the firing recoil before the sprite draw, then derive both the
     rendered muzzle and projectile origin from that same recoil state. */
  player.shootAnim=glow?0.34:(weaponId==='harpoon'?0.24:0.16);
  player.shootDir=dir;
  const recoil=weaponRecoilAmount(weaponId);
  const muzzle=weaponAnchorWorld(weaponId,{player:player,recoil:recoil,point:'muzzle'});
  const x=muzzle.x,y=muzzle.y;
  playerShots.push({weapon:weaponId,x:x,y:y,px:x,py:y,vx:w.speed*muzzle.fx,vy:w.speed*muzzle.fy,dir:dir,
    damage:w.damage,life:w.life,maxLife:w.life,radius:w.radius,pierce:w.pierce,hit:new Set(),age:0,
    color:w.color,core:w.core});
  if(playerShots.length>MAX_PLAYER_SHOTS)playerShots.splice(0,playerShots.length-MAX_PLAYER_SHOTS);
  const n=glow?5:(weaponId==='harpoon'?3:2);
  for(let i=0;i<n;i++)spawnP({x:x+dir*4,y:y+(Math.random()-0.5)*10,vx:dir*(60+Math.random()*170),vy:(Math.random()-0.5)*90,
    life:0.16+Math.random()*0.16,max:0.32,size:1.6+Math.random()*2.2,color:w.color,type:'spark'});
}
function fireEnemyShot(e){
  if(enemyShots.length>=MAX_ENEMY_SHOTS)return;
  const k=e.kind,spd=k.shotSpeed||185;
  enemyShots.push({x:e.cx+e.dirX*(e.radius+12),y:e.cy+e.dirY*(e.radius+12),
    vx:e.dirX*spd,vy:e.dirY*spd,radius:13,life:4.4,maxLife:4.4,age:0,
    color:'#ffd166',core:'#fff7d6',source:e.uid});
}
function shotBlocked(x,y){
  for(const o of route.obstacles){if(x>o.x&&x<o.x+o.w&&y>o.y&&y<o.y+o.h)return true;}
  for(const b of route.barricades){if(!b.broken&&x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h)return true;}
  for(const w of route.walls){
    if(x<w.x||x>w.x+w.w)continue;
    for(const s of wallSegments(w)){if(y>s.y&&y<s.y+s.h)return true;}
  }
  return false;
}
const ENEMY_FLEE_TIME=1.5;
const ENEMY_STUN_BY_WEAPON={repeater:0.55,harpoon:0.85,beam:0.70};
function enemyStunDuration(arg){
  if(typeof arg==='number'&&Number.isFinite(arg)&&arg>0)return arg;
  if(arg&&typeof arg==='object'){
    if(typeof arg.stun==='number'&&Number.isFinite(arg.stun)&&arg.stun>0)return arg.stun;
    if(typeof arg.duration==='number'&&Number.isFinite(arg.duration)&&arg.duration>0)return arg.duration;
    if(typeof arg.weapon==='string')return ENEMY_STUN_BY_WEAPON[arg.weapon]||ENEMY_STUN_BY_WEAPON.repeater;
  }
  if(typeof arg==='string')return ENEMY_STUN_BY_WEAPON[arg]||ENEMY_STUN_BY_WEAPON.repeater;
  return ENEMY_STUN_BY_WEAPON.repeater;
}
function enemyCurrentCenter(e){
  if(!e)return {x:0,y:0};
  const x=Number.isFinite(e.cx)?e.cx:(Number.isFinite(e.x)?e.x:0);
  const y=Number.isFinite(e.cy)?e.cy:(Number.isFinite(e.y)?e.y:0);
  return {x:x,y:y};
}
function stunEnemy(e,duration){
  if(!e||e.dead||e.neutralized||e.retired)return;
  if(!(e.stun>0)){
    const c=enemyCurrentCenter(e);
    e.stunX=c.x;e.stunY=c.y;e.stunAge=0;
    e.stunClock=Number.isFinite(e.phase)?e.phase:0;
    e.cx=c.x;e.cy=c.y;e.faceVX=0;e.faceVY=0;e.sampleX=c.x;e.sampleY=c.y;
  }
  const dur=Math.max(0.02,enemyStunDuration(duration));
  e.stun=Math.max(e.stun||0,dur);
  e.stunMax=Math.max(e.stunMax||0,e.stun);
  e.stunDuration=e.stunMax;
  e.mode='stun';e.timer=e.stun;
}
function killEnemy(e,dir,weapon){
  if(!e||e.dead||e.neutralized)return;
  const c=enemyCurrentCenter(e);
  e.dead=true;e.neutralized=true;e.retired=false;e.hidden=false;e.visible=true;
  e.hp=0;e.deathT=ENEMY_FLEE_TIME;e.fleeT=ENEMY_FLEE_TIME;e.fleeAge=0;
  e.deathDir=dir||1;e.mode='dead';e.timer=0;
  e.stun=0;e.stunMax=0;e.stunX=undefined;e.stunY=undefined;
  e.cx=c.x;e.cy=c.y;e.fleeStartX=c.x;e.fleeStartY=c.y;
  const px=player&&Number.isFinite(player.x)?player.x:null;
  let away;
  if(px!==null&&Math.abs(c.x-px)>0.01)away=c.x<px?-1:1;
  else away=dir<0?-1:(dir>0?1:(e.facing<0?-1:1));
  e.fleeDir=away;e.facing=away;
  if(!Number.isFinite(e.pitch))e.pitch=0;
  if(e.uid!==undefined&&e.uid!==null&&typeof enemyShots!=='undefined'&&Array.isArray(enemyShots)){
    for(let i=enemyShots.length-1;i>=0;i--){
      const shot=enemyShots[i];
      if(shot&&shot.source===e.uid)enemyShots.splice(i,1);
    }
  }
  /* Nonlethal neutralisation: only a few retiring bubbles, never shatter FX. */
  burst(c.x,c.y,6,'#cdeee8','bubble',105);
  announce('Враг повержен: '+((e.kind&&e.kind.label)||'враг'));
}
function neutralizeEnemy(e,dir,weapon){killEnemy(e,dir,weapon);}
function damageEnemy(e,dmg,dir,hx,hy,color,weapon){
  if(!e||e.dead||e.neutralized||e.retired)return;
  const amount=Number.isFinite(dmg)?dmg:0;
  const hp=Number.isFinite(e.hp)?e.hp:(Number.isFinite(e.maxHp)?e.maxHp:1);
  e.hp=Math.max(0,hp-amount);e.hitFlash=0.2;e.hitDir=dir||1;
  const c=enemyCurrentCenter(e);
  const fx=Number.isFinite(hx)?hx:c.x,fy=Number.isFinite(hy)?hy:c.y;
  burst(fx,fy,3,'#cdeee8','bubble',78);
  if(e.hp<=0){killEnemy(e,dir,weapon);return;}
  stunEnemy(e,enemyStunDuration(weapon));
}
const BARRICADE_MAX_HP=4;
const SHOT_BARRICADE_DAMAGE={repeater:1,harpoon:2,beam:3};
function ensureBarricadeHp(b){
  if(!b)return 0;
  if(!Number.isFinite(b.maxHp)||b.maxHp<=0)b.maxHp=BARRICADE_MAX_HP;
  if(!Number.isFinite(b.hp))b.hp=b.broken?0:b.maxHp;
  if(b.hp<0)b.hp=0;
  return b.hp;
}
function shotBarricadeDamage(s){
  const w=s&&typeof s.weapon==='string'?s.weapon:'repeater';
  return SHOT_BARRICADE_DAMAGE[w]||SHOT_BARRICADE_DAMAGE.repeater;
}
function spawnWoodSplinters(x,y,n){
  for(let i=0;i<n;i++)spawnP({x:x+(Math.random()-0.5)*14,y:y+(Math.random()-0.5)*22,
    vx:(Math.random()-0.5)*210,vy:-70+Math.random()*160,life:0.34+Math.random()*0.28,max:0.62,
    size:1.8+Math.random()*2.2,color:Math.random()<0.5?'#a97c46':'#7c572e',type:'splinter'});
}
function shatterBarricade(b,hitX,hitY){
  if(!b||b.broken)return false;
  ensureBarricadeHp(b);
  b.broken=true;b.hp=0;
  if(player)player.breaks=(player.breaks||0)+1;
  const cx=Number.isFinite(hitX)?hitX:b.x+b.w/2;
  for(let i=0;i<16;i++)spawnP({x:cx+(Math.random()-0.5)*b.w,y:b.y+Math.random()*b.h,
    vx:80+Math.random()*260,vy:(Math.random()-0.5)*320,life:0.7,max:0.7,size:3+Math.random()*4,
    color:Math.random()<0.5?'#a97c46':'#7c572e',type:'splinter'});
  playSound('bump');announce('Баррикада сломана');
  return true;
}
function damageBarricade(b,amount,hitX,hitY){
  if(!b||b.broken)return false;
  ensureBarricadeHp(b);
  if(b.hp<=0){shatterBarricade(b,hitX,hitY);return true;}
  b.hp=Math.max(0,b.hp-(Number.isFinite(amount)?amount:1));
  if(b.hp<=0){shatterBarricade(b,hitX,hitY);return true;}
  spawnWoodSplinters(Number.isFinite(hitX)?hitX:b.x+b.w/2,Number.isFinite(hitY)?hitY:b.y+b.h/2,5);
  return true;
}
function segmentRectFraction(x0,y0,x1,y1,r){
  if(!r)return null;
  const minX=r.x,maxX=r.x+r.w,minY=r.y,maxY=r.y+r.h;
  const dx=x1-x0,dy=y1-y0;
  let tmin=0,tmax=1;
  if(Math.abs(dx)<1e-9){
    if(x0<minX||x0>maxX)return null;
  }else{
    let t1=(minX-x0)/dx,t2=(maxX-x0)/dx;
    if(t1>t2){const tmp=t1;t1=t2;t2=tmp;}
    if(t1>tmin)tmin=t1;
    if(t2<tmax)tmax=t2;
    if(tmin>tmax)return null;
  }
  if(Math.abs(dy)<1e-9){
    if(y0<minY||y0>maxY)return null;
  }else{
    let t1=(minY-y0)/dy,t2=(maxY-y0)/dy;
    if(t1>t2){const tmp=t1;t1=t2;t2=tmp;}
    if(t1>tmin)tmin=t1;
    if(t2<tmax)tmax=t2;
    if(tmin>tmax)return null;
  }
  if(tmin<0||tmin>1)return null;
  return tmin;
}
function segmentCircleFraction(x0,y0,x1,y1,cx,cy,r){
  const dx=x1-x0,dy=y1-y0,fx=x0-cx,fy=y0-cy;
  const a=dx*dx+dy*dy,c=fx*fx+fy*fy-r*r;
  if(c<=0)return 0;
  if(a<1e-12)return null;
  const b=2*(fx*dx+fy*dy),disc=b*b-4*a*c;
  if(disc<0)return null;
  const sq=Math.sqrt(disc),t=(-b-sq)/(2*a);
  return t>=0&&t<=1?t:null;
}
function playerShotSweep(x0,y0,x1,y1){
  let best=null;
  const consider=(kind,obj,t)=>{
    if(t===null||t===undefined||t<0||t>1)return;
    if(!best||t<best.t-1e-9){
      best={kind:kind,obj:obj,t:t,x:x0+(x1-x0)*t,y:y0+(y1-y0)*t};
    }
  };
  if(route){
    if(route.walls){
      for(const w of route.walls){
        const segs=wallSegments(w);
        for(const seg of segs)consider('solid',seg,segmentRectFraction(x0,y0,x1,y1,seg));
      }
    }
    if(route.obstacles){
      for(const o of route.obstacles)consider('solid',o,segmentRectFraction(x0,y0,x1,y1,o));
    }
    if(route.barricades){
      for(const b of route.barricades){
        if(!b||b.broken)continue;
        if(ensureBarricadeHp(b)<=0)continue;
        consider('wood',b,segmentRectFraction(x0,y0,x1,y1,b));
      }
    }
  }
  return best;
}
function updateCombat(dt,t){
  if(!player)return;
  player.fireCooldown=Math.max(0,(player.fireCooldown||0)-dt);
  player.shootAnim=Math.max(0,(player.shootAnim||0)-dt);
  const held=fireInputActive()&&screen==='playing',w=currentWeapon();
  if(!held)clearFireCharge();
  if(w.chargeTime){
    if(held){
      if(!player.chargeHeld){player.charge=0;}
      player.chargeHeld=true;
      player.charge=clamp((player.charge||0)+dt/w.chargeTime,0,1);
      if(Math.random()<dt*22){
        const dir=player.facing<0?-1:1,mz=weaponAnchorWorld('beam',{player:player,recoil:weaponRecoilAmount('beam')});
        spawnP({x:mz.x,y:mz.y,vx:-dir*(20+Math.random()*40)+(Math.random()-0.5)*30,vy:(Math.random()-0.5)*50,
          life:0.22,max:0.22,size:1.5+Math.random()*1.8,color:'#8ff7e4',type:'spark'});
      }
      if(player.charge>=1&&player.fireCooldown<=0){
        spawnPlayerShot();player.charge=0;player.fireCooldown=w.rate;
      }
    }
  }else{
    player.charge=0;player.chargeHeld=false;
    if(held&&player.fireCooldown<=0){spawnPlayerShot();player.fireCooldown=w.rate;}
  }
  // player shots: swept along prev->next; nearest solid/wood wins, then enemies in front
  for(let i=playerShots.length-1;i>=0;i--){
    const s=playerShots[i];
    if(!(s.hit instanceof Set))s.hit=new Set();
    s.age+=dt;s.life-=dt;s.px=s.x;s.py=s.y;s.x+=s.vx*dt;s.y+=s.vy*dt;
    if(s.y<WATER-8){s.y=WATER-8;}
    let remove=s.life<=0||s.x<camX-380||s.x>camX+viewWidth+380||s.x<20||s.x>route.length-20;
    if(!remove){
      const x0=s.px,y0=s.py,x1=s.x,y1=s.y;
      const block=playerShotSweep(x0,y0,x1,y1);
      const shotDir=Number.isFinite(s.dir)?s.dir:(s.vx<0?-1:1);
      if(route.enemies){
        const hits=[];
        for(const e of route.enemies){
          if(!e||e.dead||e.neutralized||e.retired||s.hit.has(e.uid))continue;
          const rr=s.radius+e.radius+5;
          const te=segmentCircleFraction(x0,y0,x1,y1,e.cx,e.cy,rr);
          if(te===null||te<0||te>1)continue;
          /* first encountered wood shutter or solid wall/rock shields enemies behind it */
          if(block&&te>=block.t-1e-9)continue;
          hits.push({e:e,t:te});
        }
        hits.sort((a,b)=>a.t-b.t);
        for(const h of hits){
          const e=h.e;
          if(e.dead||e.neutralized||s.hit.has(e.uid))continue;
          const hx=x0+(x1-x0)*h.t,hy=y0+(y1-y0)*h.t;
          s.hit.add(e.uid);
          damageEnemy(e,s.damage,shotDir,hx,hy,s.color,s.weapon);
          if(s.hit.size>s.pierce){remove=true;break;}
        }
      }
      if(!remove&&block){
        if(block.kind==='wood'){
          /* One wood contact per shot, even for piercing weapons. */
          damageBarricade(block.obj,shotBarricadeDamage(s),block.x,block.y);
          remove=true;
        }else{
          /* Solid rock/wall stops the shot without taking damage. */
          burst(block.x,block.y,3,'#b8c4c8','bubble',75);
          remove=true;
        }
      }
    }
    if(remove){playerShots.splice(i,1);}
  }
  // enemy projectiles: slow, dodgeable, bounded, blocked by solid scenery
  for(let i=enemyShots.length-1;i>=0;i--){
    const s=enemyShots[i];
    s.age+=dt;s.life-=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
    let remove=s.life<=0||s.x<camX-320||s.x>camX+viewWidth+320||s.y<WATER-20||s.y>H-10;
    if(!remove&&shotBlocked(s.x,s.y)){
      burst(s.x,s.y,5,'#ffd166','spark',130);remove=true;
    }
    if(!remove&&dist2(s.x,s.y,player.x,player.y)<(s.radius+24)*(s.radius+24)){
      remove=true;takeDamage(s.x,s.y);
    }
    if(remove)enemyShots.splice(i,1);
  }
}
function clearFireCharge(){if(player){player.charge=0;player.chargeHeld=false;}}

/* ---------- collisions ----------
   v6: ONE shared silhouette source for renderer + collision. Normalized
   polygon points are generated deterministically from a rect's own
   coordinates (same points whether built for drawing or for collision,
   cached in a single slot on persistent rects), and every point lies inside
   the rect's original AABB — silhouettes may be narrower than the old boxes,
   never bigger, so safe lanes can only stay the same or open up. */
function stoneSeed(rect){return Math.round(rect.x*0.731+rect.y*1.317+rect.w*0.37+rect.h*0.19);}
function makeStonePoints(mode,seed){
  const j=(i,amp)=>(hash(seed*0.913+i*2.17)-0.5)*amp;
  const c=(v,a,b)=>clamp(v,a,b);
  if(mode==='down'){ // anchored at the top, broad mass tapering to a broken tip at the bottom
    return [
      [c(0.10+j(1,0.10),0.02,0.28),0],[c(0.90+j(2,0.10),0.72,0.98),0],
      [c(0.97+j(3,0.08),0.82,1),0.16],[c(0.88+j(4,0.10),0.72,0.99),0.34],
      [c(0.94+j(5,0.08),0.78,1),0.52],[c(0.81+j(6,0.10),0.66,0.95),0.70],
      [c(0.69+j(7,0.08),0.55,0.85),0.86],[c(0.64+j(8,0.08),0.50,0.80),1],
      [c(0.50+j(9,0.06),0.40,0.62),0.93],
      [c(0.37+j(10,0.08),0.22,0.50),1],[c(0.26+j(11,0.08),0.12,0.42),0.86],
      [c(0.15+j(12,0.10),0.02,0.34),0.70],[c(0.06+j(13,0.08),0,0.24),0.52],
      [c(0.14+j(14,0.10),0.02,0.36),0.34],[c(0.03+j(15,0.08),0,0.22),0.16]
    ];
  }
  if(mode==='up'){ // anchored at the bottom, broad mass tapering to a broken tip at the top
    return [
      [c(0.37+j(10,0.08),0.22,0.50),0],[c(0.50+j(9,0.06),0.40,0.62),0.07],
      [c(0.64+j(8,0.08),0.50,0.80),0],[c(0.69+j(7,0.08),0.55,0.85),0.14],
      [c(0.81+j(6,0.10),0.66,0.95),0.30],[c(0.94+j(5,0.08),0.78,1),0.48],
      [c(0.88+j(4,0.10),0.72,0.99),0.66],[c(0.97+j(3,0.08),0.82,1),0.84],
      [c(0.90+j(2,0.10),0.72,0.98),1],[c(0.10+j(1,0.10),0.02,0.28),1],
      [c(0.03+j(15,0.08),0,0.22),0.84],[c(0.14+j(14,0.10),0.02,0.36),0.66],
      [c(0.06+j(13,0.08),0,0.24),0.48],[c(0.15+j(12,0.10),0.02,0.34),0.30],
      [c(0.26+j(11,0.08),0.12,0.42),0.14]
    ];
  }
  if(mode==='both'){ // a wall piece between two gaps: tapered broken tips at both ends
    return [
      [c(0.38+j(1,0.08),0.24,0.52),0],[c(0.52+j(2,0.06),0.42,0.64),0.07],
      [c(0.63+j(3,0.08),0.50,0.78),0],[c(0.80+j(4,0.10),0.64,0.94),0.18],
      [c(0.95+j(5,0.08),0.80,1),0.42],[c(0.88+j(6,0.10),0.72,0.99),0.62],
      [c(0.78+j(7,0.08),0.62,0.92),0.82],[c(0.64+j(8,0.08),0.50,0.80),1],
      [c(0.50+j(9,0.06),0.40,0.62),0.93],[c(0.37+j(10,0.08),0.22,0.50),1],
      [c(0.20+j(11,0.08),0.06,0.36),0.84],[c(0.06+j(12,0.08),0,0.24),0.62],
      [c(0.12+j(13,0.08),0.02,0.30),0.40],[c(0.22+j(14,0.08),0.08,0.38),0.18]
    ];
  }
  // 'float': a short standalone boulder — apex top, broad middle, flattened base
  return [
    [c(0.24+j(1,0.08),0.10,0.38),0.03],[c(0.44+j(2,0.08),0.30,0.58),0],
    [c(0.68+j(3,0.08),0.54,0.82),0.05],[c(0.92+j(4,0.08),0.78,1),0.26],
    [c(0.99+j(5,0.05),0.88,1),0.50],[c(0.88+j(6,0.08),0.72,0.99),0.74],
    [c(0.74+j(7,0.08),0.58,0.88),1],[c(0.50+j(8,0.06),0.38,0.62),0.96],
    [c(0.26+j(9,0.08),0.12,0.42),1],[c(0.12+j(10,0.08),0.01,0.28),0.74],
    [c(0.01+j(11,0.05),0,0.14),0.50],[c(0.08+j(12,0.08),0,0.24),0.26]
  ];
}
function stonePoints(rect,mode,seed){
  const key=rect.x+'|'+rect.y+'|'+rect.w+'|'+rect.h+'|'+mode+'|'+seed;
  if(rect._stoneKey===key&&rect._stonePts)return rect._stonePts;
  const pts=makeStonePoints(mode,seed);
  rect._stoneKey=key;rect._stonePts=pts;return pts;
}
function obstacleMode(o){
  if(o.y+o.h>=H-8)return 'up';
  if(o.y<WATER-8)return 'down';
  return 'float';
}
function wallMode(s){
  if(s.y<=WALL_TOP)return 'down';
  if(s.y+s.h>=H+5)return 'up';
  return 'both';
}
/* Barricades share the same treatment: one irregular broken-plank outline,
   used identically by the painter and by collision. */
function barricadePoints(b){
  const key='plank|'+b.x+'|'+b.y+'|'+b.w+'|'+b.h;
  if(b._stoneKey===key&&b._stonePts)return b._stonePts;
  const seed=Math.round(b.x*0.731+b.y*1.317);
  const j=(i,amp)=>(hash(seed*0.913+i*2.17)-0.5)*amp;
  const c=(v,a,bb)=>clamp(v,a,bb);
  const pts=[
    [c(0.10+j(1,0.06),0.02,0.22),0.07],[c(0.26+j(2,0.06),0.16,0.38),0.01],
    [c(0.40+j(3,0.06),0.30,0.52),0.09],[c(0.56+j(4,0.06),0.46,0.68),0.03],
    [c(0.70+j(5,0.06),0.60,0.82),0.10],[c(0.86+j(6,0.06),0.76,0.96),0.02],
    [c(0.96+j(7,0.05),0.86,1),0.08],[c(0.99+j(8,0.05),0.88,1),0.30],
    [c(0.93+j(9,0.06),0.80,1),0.55],[c(1.00+j(10,0.04),0.90,1),0.80],
    [c(0.92+j(11,0.06),0.80,1),1],[c(0.12+j(12,0.06),0.02,0.24),1],
    [c(0.01+j(13,0.05),0,0.14),0.80],[c(0.07+j(14,0.06),0,0.20),0.52],
    [c(0.01+j(15,0.05),0,0.14),0.28]
  ];
  b._stoneKey=key;b._stonePts=pts;return pts;
}
function pointInPolygon(px,py,pts){
  let inside=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const xi=pts[i].x,yi=pts[i].y,xj=pts[j].x,yj=pts[j].y;
    if(((yi>py)!==(yj>py))&&(px<(xj-xi)*(py-yi)/(yj-yi)+xi))inside=!inside;
  }
  return inside;
}
/* Fast AABB early-out first (rect bounds expanded by r); only then build the
   shared polygon and test circle vs polygon: nearest edge for outside hits,
   ray-cast inside test with the nearest edge's outward normal for hits from
   within. Polygon winding is clockwise on screen, so (dy,-dx) points outward. */
function circlePolyPush(px,py,r,rect,ptsSource){
  if(px<rect.x-r||px>rect.x+rect.w+r||py<rect.y-r||py>rect.y+rect.h+r)return null;
  const norm=typeof ptsSource==='function'?ptsSource():ptsSource;
  const pts=norm.map(p=>({x:rect.x+p[0]*rect.w,y:rect.y+p[1]*rect.h}));
  let bestD2=Infinity,bestX=0,bestY=0,bestNx=0,bestNy=1;
  for(let i=0;i<pts.length;i++){
    const a=pts[i],b=pts[(i+1)%pts.length];
    const ex=b.x-a.x,ey=b.y-a.y,len2=ex*ex+ey*ey;
    const tt=len2>0?clamp(((px-a.x)*ex+(py-a.y)*ey)/len2,0,1):0;
    const cx=a.x+ex*tt,cy=a.y+ey*tt;
    const d2=dist2(px,py,cx,cy);
    if(d2<bestD2){
      bestD2=d2;bestX=cx;bestY=cy;
      const len=Math.sqrt(len2)||1;bestNx=ey/len;bestNy=-ex/len;
    }
  }
  const d=Math.sqrt(bestD2);
  if(pointInPolygon(px,py,pts))return{x:bestNx,y:bestNy,depth:d+r,trueD:true};
  if(d>=r)return null;
  if(d>0.0001)return{x:(px-bestX)/d,y:(py-bestY)/d,depth:r-d};
  return{x:bestNx,y:bestNy,depth:r};
}
function wallSegments(w){
  const segs=[];const top=WALL_TOP,bottom=H+10;
  const gaps=[[w.mainY-w.mainH/2,w.mainY+w.mainH/2]];
  if(w.revealed)gaps.push([w.shortY-w.shortH/2,w.shortY+w.shortH/2]);
  gaps.sort((a,b)=>a[0]-b[0]);
  let cur=top;
  gaps.forEach(g=>{if(g[0]>cur)segs.push({x:w.x,y:cur,w:w.w,h:g[0]-cur});cur=Math.max(cur,g[1]);});
  if(cur<bottom)segs.push({x:w.x,y:cur,w:w.w,h:bottom-cur});
  return segs;
}
function isViewportMobile(){
  return !!(lastCssW<=640&&lastCssW<lastCssH||(lastCssH<=500&&lastCssW>lastCssH&&document.body&&document.body.classList&&document.body.classList.contains('in-game')));
}
function isMobileVisual(){return !!(isViewportMobile()||bodyIsTouch());}
function shakeSuppressed(){
  try{if(prefersReducedMotion())return true;}catch(e){}
  return isMobileVisual();
}
function slideOffSurface(p){
  if(player.dashTimer>0||!(bodyIsTouch()||touchSteeringActive()))return;
  const vn=player.vx*p.x+player.vy*p.y;
  if(vn<0){player.vx-=vn*p.x;player.vy-=vn*p.y;}
}
function takeDamage(hx,hy){
  if(player.invuln>0||player.dashTimer>0||screen!=='playing')return;
  player.hp-=1;player.invuln=1.5;player.vx=-330;
  player.vy+=(player.y<hy?-190:190);
  shake=shakeSuppressed()?0:9;playSound('bump');burst(player.x,player.y,14,'#e8a06a','spark',220);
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
    const mode=obstacleMode(o);
    const p=circlePolyPush(player.x,player.y,r,o,()=>stonePoints(o,mode,stoneSeed(o)));
    if(!p)return;
    player.x+=p.x*p.depth;player.y+=p.y*p.depth;
    slideOffSurface(p);
    takeDamage(o.x+o.w/2,o.y+o.h/2);
  });
  route.walls.forEach(w=>{
    wallSegments(w).forEach(s=>{
      const mode=wallMode(s);
      const p=circlePolyPush(player.x,player.y,r,s,()=>stonePoints(s,mode,stoneSeed(s)));
      if(!p)return;
      player.x+=p.x*p.depth;player.y+=p.y*p.depth;
      slideOffSurface(p);
      takeDamage(s.x+s.w/2,s.y+s.h/2);
    });
  });
  route.barricades.forEach(b=>{
    if(b.broken)return;
    const p=circlePolyPush(player.x,player.y,r,b,()=>barricadePoints(b));
    if(!p)return;
    if(player.dashTimer>0){
      shatterBarricade(b);return;
    }
    player.x+=p.x*p.depth;player.y+=p.y*p.depth;
    if(bodyIsTouch()||touchSteeringActive()){
      slideOffSurface(p);
      if(player.thud<=0){playSound('bump');player.thud=0.5;}
    }else if(Math.abs(p.x)>0.7){player.vx=p.x<0?Math.min(player.vx,-60):Math.max(player.vx,60);if(player.thud<=0){playSound('bump');player.thud=0.5;shake=Math.max(shake,3);}}
  });
  route.debris.forEach(d=>{
    debrisPos(d,t);
    // driftwood log: capsule collision matching the drawn log (same angle/length/thickness as drawDebris)
    const ang=Math.sin(d.phase)*0.22,halfLen=d.r*0.95,logR=11;
    const ux=Math.cos(ang),uy=Math.sin(ang);
    const ax=d.cx-ux*halfLen,ay=d.cy-uy*halfLen,bx=d.cx+ux*halfLen,by=d.cy+uy*halfLen;
    const ex=bx-ax,ey=by-ay,len2=ex*ex+ey*ey;
    const tt=len2>0?clamp(((player.x-ax)*ex+(player.y-ay)*ey)/len2,0,1):0;
    const cx=ax+ex*tt,cy=ay+ey*tt;
    let dx=player.x-cx,dy=player.y-cy;const dd=Math.hypot(dx,dy);
    if(dd<r+logR){
      if(dd<0.01){dx=-uy;dy=ux;}
      else{dx/=dd;dy/=dd;}
      const push=r+logR-dd;
      player.x+=dx*push;player.y+=dy*push;
      slideOffSurface({x:dx,y:dy});
      takeDamage(d.cx,d.cy);
    }
  });
}

/* ---------- underwater enemies ---------- */
function enemyPatrolCenter(e,t){
  if(e.type==='eel')return {x:e.x+Math.sin(t*e.speed+e.phase)*e.amp,y:e.y+Math.sin(t*e.speed*2.6+e.phase*1.7)*9};
  if(e.type==='barracuda')return {x:e.x+Math.sin(t*e.speed+e.phase)*e.amp,y:e.y+Math.sin(t*e.speed*2.2+e.phase*1.3)*10};
  if(e.type==='lionfish')return {x:e.x+Math.sin(t*e.speed*0.6+e.phase)*18,y:e.y+Math.sin(t*e.speed+e.phase)*e.amp};
  return {x:e.x+Math.sin(t*e.speed*0.7+e.phase)*16,y:e.y+Math.sin(t*e.speed+e.phase)*e.amp};
}
/* Freeze-safe FX clock: game elapsed while in a run (frozen on pause/end),
   wall time only for the menu preview, where the sim does not advance. */
function fxClock(t){return previewMode?t:elapsed;}
const ENEMY_FACE_V_MIN=2; /* px/s: hysteresis keeps the last facing near turnarounds */
function enemyPitchMax(e){return e.type==='lionfish'?0.20:0.38;}
function enemyPatrolVelocity(e,t){
  if(e.type==='eel')return {x:e.amp*e.speed*Math.cos(t*e.speed+e.phase),y:9*e.speed*2.6*Math.cos(t*e.speed*2.6+e.phase*1.7)};
  if(e.type==='barracuda')return {x:e.amp*e.speed*Math.cos(t*e.speed+e.phase),y:10*e.speed*2.2*Math.cos(t*e.speed*2.2+e.phase*1.3)};
  if(e.type==='lionfish')return {x:18*e.speed*0.6*Math.cos(t*e.speed*0.6+e.phase),y:e.amp*e.speed*Math.cos(t*e.speed+e.phase)};
  return {x:16*e.speed*0.7*Math.cos(t*e.speed*0.7+e.phase),y:e.amp*e.speed*Math.cos(t*e.speed+e.phase)};
}
/* Barracuda jaw articulation 0 (as authored) .. 1 (wide open). Patrol: a soft
   regular cycle; telegraph: ramps wider; charge: snaps wide; return: settles
   back into the patrol cycle (continuous at both ends). */
function barracudaJawOpen(e,clock){
  const patrol=clamp(0.17+0.13*Math.sin(clock*3.0+e.phase*2.1),0.03,0.32);
  if(e.mode==='charge')return 1;
  if(e.mode==='tele'){const p=clamp(1-e.timer/e.kind.tele,0,1);return clamp(lerp(0.28,0.82,p)+Math.sin(clock*26+e.phase)*0.03*p,0,1);}
  if(e.mode==='return'){const p=clamp(1-e.timer/e.kind.returnDur,0,1),sm=p*p*(3-2*p);return lerp(0.95,patrol,sm);}
  return patrol;
}
function enemyCenter(e,t){
  if(e.mode==='patrol'){const c=enemyPatrolCenter(e,t);e.cx=c.x;e.cy=c.y;return c;}
  return {x:e.cx,y:e.cy};
}
function updateStunnedEnemy(e,dt,t){
  e.stunAge=(Number.isFinite(e.stunAge)?e.stunAge:0)+dt;
  e.stun=Math.max(0,(Number.isFinite(e.stun)?e.stun:0)-dt);
  const c=enemyCurrentCenter(e);
  if(!Number.isFinite(e.stunX)||!Number.isFinite(e.stunY)){e.stunX=c.x;e.stunY=c.y;}
  const clock=Number.isFinite(e.stunClock)?e.stunClock:(Number.isFinite(e.phase)?e.phase:0);
  const bob=Math.min(1,e.stunAge*5);
  e.cx=e.stunX+Math.sin(t*7.2+clock)*2.2*bob;
  e.cy=e.stunY+Math.cos(t*6.4+clock)*1.6*bob;
  e.timer=e.stun;
  const p0=Number.isFinite(e.pitch)?e.pitch:0;
  e.pitch=p0+(Math.sin(t*5.5+clock)*0.05-p0)*(1-Math.exp(-5*Math.max(dt,0.001)));
  e.faceVX=0;e.faceVY=0;e.sampleX=e.cx;e.sampleY=e.cy;
  if(e.stun<=0){
    const kind=e.kind||{};
    const returnDur=Number.isFinite(kind.returnDur)?kind.returnDur:0.5;
    const coolTime=Number.isFinite(kind.coolTime)?kind.coolTime:0.55;
    e.mode='return';e.timer=returnDur;e.fromX=e.cx;e.fromY=e.cy;
    e.cool=Math.max(coolTime,0.45);
    e.stunX=undefined;e.stunY=undefined;e.stunMax=0;
  }
}
function updateNeutralizedEnemy(e,dt,t){
  if(!e.neutralized){
    e.neutralized=true;e.deathT=ENEMY_FLEE_TIME;e.fleeT=ENEMY_FLEE_TIME;e.fleeAge=0;
    if(!Number.isFinite(e.fleeDir))e.fleeDir=(e.deathDir||e.facing||1)<0?-1:1;
    if(!Number.isFinite(e.pitch))e.pitch=0;
  }
  if(e.retired||e.hidden){e.visible=false;return;}
  let remain=Number.isFinite(e.fleeT)?e.fleeT:(Number.isFinite(e.deathT)?e.deathT:ENEMY_FLEE_TIME);
  remain=Math.max(0,remain-dt);
  e.fleeT=remain;e.deathT=remain;
  const age=Math.max(0,ENEMY_FLEE_TIME-remain);
  e.fleeAge=age;
  const dir=e.fleeDir<0?-1:1;
  const p=clamp(age/ENEMY_FLEE_TIME,0,1);
  const speed=120+210*p;
  e.cx=(Number.isFinite(e.cx)?e.cx:e.fleeStartX||0)+dir*speed*dt;
  const y0=Number.isFinite(e.cy)?e.cy:(e.fleeStartY||0);
  e.cy=y0+Math.sin(age*4.6+(e.phase||0))*16*dt;
  if(typeof H==='number')e.cy=clamp(e.cy,64,H-54);
  e.facing=dir;
  const tp=Math.sin(age*3.4+(e.phase||0))*0.22;
  const p0=Number.isFinite(e.pitch)?e.pitch:0;
  e.pitch=p0+(tp-p0)*(1-Math.exp(-5.5*Math.max(dt,0.001)));
  e.faceVX=dir*speed;e.faceVY=0;e.sampleX=e.cx;e.sampleY=e.cy;
  if(remain<=0){
    e.fleeT=0;e.deathT=0;e.retired=true;e.hidden=true;e.visible=false;
  }
}
function updateEnemies(dt,t){
  if(!player||!route.enemies)return;
  route.enemies.forEach(e=>{
    e.cool=Math.max(0,(Number.isFinite(e.cool)?e.cool:0)-dt);
    /* Stunned and neutralised enemies never run attack patterns or hurt the player. */
    if(e.dead||e.neutralized||e.retired){
      updateNeutralizedEnemy(e,dt,t);
      return;
    }
    if(e.stun>0||e.mode==='stun'){
      updateStunnedEnemy(e,dt,t);
      return;
    }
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
    /* Committed facing/pitch from the ACTUAL centre movement this update.
       sampleX/sampleY are snapshots written only here, so render-time
       enemyCenter() calls (which mutate cx/cy in patrol) can never skew
       the sample. Telegraph/charge pre-face/use the locked direction;
       return uses its real movement (patrol-target heading when the
       smoothstep speed is still near zero at the ends). */
    if(e.mode==='tele'||e.mode==='charge'){
      if(Math.abs(e.dirX)>0.08)e.facing=e.dirX<0?-1:1;
      const tp=clamp(Math.atan2(e.dirY,Math.abs(e.dirX)+0.35),-enemyPitchMax(e),enemyPitchMax(e));
      e.pitch+=(tp-e.pitch)*(1-Math.exp(-14*Math.max(dt,0.001)));
      e.faceVX=e.dirX;e.faceVY=e.dirY;
    }else if(e.sampleX!==null&&e.sampleX!==undefined&&dt>0){
      const vx=(c.x-e.sampleX)/dt,vy=(c.y-e.sampleY)/dt;
      e.faceVX=vx;e.faceVY=vy;
      if(Math.abs(vx)>ENEMY_FACE_V_MIN)e.facing=vx<0?-1:1;
      else if(e.mode==='return'){
        const tc=enemyPatrolCenter(e,t);
        if(Math.abs(tc.x-c.x)>6)e.facing=tc.x<c.x?-1:1;
      }
      const tp=clamp(Math.atan2(vy,Math.abs(vx)+30),-enemyPitchMax(e),enemyPitchMax(e));
      e.pitch+=(tp-e.pitch)*(1-Math.exp(-10*Math.max(dt,0.001)));
    }
    e.sampleX=c.x;e.sampleY=c.y;
    const rr=30+e.radius; // modest contact circle; takeDamage/invulnerability handles the single hit
    if(dist2(player.x,player.y,c.x,c.y)<rr*rr)takeDamage(c.x,c.y);
  });
}

/* ---------- update ---------- */
function updatePlayerVisual(dt){
  if(!player||!(dt>0)||document.hidden)return;
  if(typeof player.swimPhase!=='number'||!isFinite(player.swimPhase))player.swimPhase=0;
  const spdF=clamp(Math.hypot(player.vx,player.vy)/360,0.4,2.2);
  player.swimPhase=(player.swimPhase+dt*9*spdF)%(Math.PI*2);
  /* facing: signed vx past a dead-zone decides; slow/vertical drift keeps it */
  if(player.vx>24)player.facing=1;
  else if(player.vx<-24)player.facing=-1;
  else if(player.facing!==1&&player.facing!==-1)player.facing=1;
  const mobile=isMobileVisual();
  let targetPitch=player.vy*0.00055+(player.airborne?-player.vx*0.00004:0);
  targetPitch=clamp(targetPitch,mobile?-0.18:-0.36,mobile?0.22:0.42);
  if(typeof player.pitch!=='number'||!isFinite(player.pitch))player.pitch=0;
  player.pitch+=(targetPitch-player.pitch)*(1-Math.exp(-9*dt));
  player.pitch=clamp(player.pitch,mobile?-0.20:-0.36,mobile?0.24:0.42);
  if(!isFinite(player.pitch))player.pitch=0;
}
function updatePlayer(dt,t){
  advanceInputFilters(dt);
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
      // touch steering in water: +12% top speed, +25% response (both axes alike,
      // hero order and the 0.95 vertical ratio preserved); keyboard/mouse unchanged
      const touchSteer=touchSteeringActive();
      const swimSpeed=h.speed*(touchSteer?TOUCH_SWIM_SPEED_FACTOR:1);
      const swimResponse=h.response*(touchSteer?TOUCH_SWIM_RESPONSE_FACTOR:1);
      const k=1-Math.exp(-swimResponse*dt);
      player.vx+=(inp.x*swimSpeed-player.vx)*k;
      player.vy+=(inp.y*swimSpeed*0.95-player.vy)*k;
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
  updatePlayerVisual(dt);
  if(screen!=='playing')return;
  updateCombat(dt,t);
  if(screen!=='playing')return;
  // bubbles / wake / surface foam
  bubbleTimer-=dt;splashTimer-=dt;
  const spd=Math.hypot(player.vx,player.vy);
  const pFace=player.facing<0?-1:1; /* wake/bubbles trail behind the nose */
  if(!player.airborne&&player.y>WATER+24&&bubbleTimer<=0&&spd>90){
    bubbleTimer=0.09;
    spawnP({x:player.x-pFace*58,y:player.y+(Math.random()-0.5)*16,vx:-pFace*(70+Math.random()*60),vy:-24-Math.random()*36,life:0.8,max:0.8,size:1.6+Math.random()*2.6,color:'#cfeee8',type:'bubble'});
  }
  if(Math.abs(player.y-WATER)<46&&spd>140&&splashTimer<=0){
    splashTimer=0.14;
    spawnP({x:player.x-pFace*52,y:WATER+3,vx:-pFace*(90+Math.random()*80),vy:-20-Math.random()*40,life:0.55,max:0.55,size:2+Math.random()*2.4,color:'#e6f4ec',type:'drop'});
  }
  if(player.dashTimer>0)spawnP({x:player.x-pFace*60,y:player.y+(Math.random()-0.5)*26,vx:-pFace*260,vy:(Math.random()-0.5)*60,life:0.34,max:0.34,size:3.4,color:'#ffe2ae',type:'spark'});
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
      cp.active=true;respawn={x:(typeof cp.spawnX==='number'?cp.spawnX:cp.x-30),y:(typeof cp.spawnY==='number'?cp.spawnY:WATER+130)};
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
   Ground art is non-collision scenery; obstacles/walls/barricades collide as
   the very stone/plank silhouettes painted over it (stonePoints/barricadePoints). */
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
/* v6: no guide line and no current arrows/boundaries in normal play. Currents
   still push the player; visually they are only faint suspended motes and
   tiny bubbles drifting with the flow. */
function drawCurrents(cam,t){
  const wrap=(v,span)=>((v%span)+span)%span;
  route.currents.forEach(c=>{
    const x=c.x-cam;if(x+c.w<0||x>viewWidth)return;
    ctx.save();
    const vertical=c.fy!==0;
    const dirx=vertical?0:(c.fx<0?-1:1),diry=vertical?(c.fy<0?-1:1):0;
    ctx.fillStyle=c.fx<0||c.fy<0?'#bfe8dc':'#ffe3b0';
    for(let i=0;i<16;i++){
      const s1=hash(c.x*0.37+i*7.91),s2=hash(c.y*1.13+i*3.77);
      let px,py;
      if(vertical){
        py=c.y+wrap(i*(c.h/16)+t*46*diry,c.h+40)-20;
        px=x+18+s1*Math.max(10,c.w-36);
      }else{
        px=x+wrap(i*173+t*58*dirx,c.w+60)-30;
        py=c.y+12+s2*Math.max(10,c.h-24);
      }
      const a=0.10+0.16*hash(i*5.3+c.x);
      ctx.globalAlpha=a;
      ctx.beginPath();ctx.arc(px,py,1.1+s2*1.6,0,6.29);ctx.fill();
      if(i%5===0){
        ctx.globalAlpha=a*0.85;ctx.strokeStyle='#dff6ee';ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(px+6,py-4,2.6,0,6.29);ctx.stroke();
      }
    }
    ctx.restore();
  });
}
function tracePolyPath(x,y,w,h,pts){
  ctx.beginPath();
  for(let i=0;i<pts.length;i++){
    const px=x+pts[i][0]*w,py=y+pts[i][1]*h;
    if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  ctx.closePath();
}
function safeGradient(x0,y0,x1,y1){
  if(!ctx.createLinearGradient)return null;
  try{const g=ctx.createLinearGradient(x0,y0,x1,y1);return g&&g.addColorStop?g:null;}catch(e){return null;}
}
function stoneGradient(x,y,w,h,kind){
  const above=kind==='coral'?'#9a7a5c':'#857763';
  const mid=kind==='coral'?'#77604e':'#6f6a5a';
  const below=kind==='coral'?'#5f4f45':'#4e554f';
  const g=safeGradient(x,y,x+w*0.15,y+h);
  if(!g)return y<WATER?above:below;
  if(y<WATER&&y+h>WATER){
    const f=clamp((WATER-y)/h,0,1);
    g.addColorStop(0,above);g.addColorStop(Math.max(0,f-0.04),mid);
    g.addColorStop(Math.min(1,f+0.05),below);g.addColorStop(1,below);
  }else if(y+h<=WATER){
    g.addColorStop(0,above);g.addColorStop(1,mid);
  }else{
    g.addColorStop(0,mid);g.addColorStop(1,below);
  }
  return g;
}
/* One connected painted stone piece: gradient mass, coherent vertical facets
   and strata seams, moss/coral merged into the rock, depth tint below the
   waterline — all clipped to the exact collision silhouette. Head pieces
   that hang in the air carry a broken timber frame inside the same outline
   so they read as ruined structures grown into the scene, not floating boxes. */
function drawStoneAt(sx,rect,mode,kind,timber){
  const pts=stonePoints(rect,mode,stoneSeed(rect));
  const x=sx,y=rect.y,w=rect.w,h=rect.h,seed=stoneSeed(rect);
  if(timber&&mode==='down'){
    // Background-only wreck dressing behind the pillar head: a ripped rail and
    // short ribs peeking out near the waterline, total span ~1.6w. Painted
    // before the foreground silhouette, stroke-only and low-contrast, so the
    // pillar reads as part of a half-sunk craft with no extra collision shape.
    const cx=x+w/2,railY=clamp(WATER-6,y+10,y+h-12),span=w*0.8;
    ctx.save();ctx.lineCap='round';
    ctx.strokeStyle='rgba(236,248,240,.28)';ctx.lineWidth=1.6;
    ctx.beginPath();ctx.ellipse(cx,WATER+3,span,5,0,0.15,Math.PI-0.15);ctx.stroke();
    ctx.beginPath();ctx.ellipse(cx,WATER+8,span*0.82,4,0,0.25,Math.PI-0.25);ctx.stroke();
    ctx.strokeStyle='rgba(116,80,42,.32)';ctx.lineWidth=3.5;
    [-0.68,-0.38,0.38,0.68].forEach((fo,i)=>{
      const rx=cx+w*fo,ry=railY+2+(hash(seed+71+i*3.7)-0.5)*4,len=15+hash(seed+83+i*5.1)*8;
      ctx.beginPath();ctx.moveTo(rx,ry);
      ctx.quadraticCurveTo(rx+fo*w*0.08,ry+len*0.55,rx+fo*w*0.14,ry+len);ctx.stroke();
    });
    ctx.strokeStyle='rgba(132,92,48,.48)';ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(cx-span,railY+(hash(seed+97)-0.5)*5);
    ctx.lineTo(cx-w*0.30,railY+3);ctx.stroke();
    ctx.beginPath();ctx.moveTo(cx+w*0.30,railY+3);
    ctx.lineTo(cx+span,railY+(hash(seed+103)-0.5)*5);ctx.stroke();
    ctx.lineWidth=2.5;
    ctx.beginPath();ctx.moveTo(cx-span,railY);ctx.lineTo(cx-span,railY-7-hash(seed+109)*4);ctx.stroke();
    ctx.beginPath();ctx.moveTo(cx+span,railY);ctx.lineTo(cx+span,railY-6-hash(seed+113)*4);ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  tracePolyPath(x,y,w,h,pts);
  ctx.fillStyle=stoneGradient(x,y,w,h,kind);ctx.fill();
  ctx.save();tracePolyPath(x,y,w,h,pts);ctx.clip();
  const facet=(list,fill)=>{ctx.fillStyle=fill;ctx.beginPath();list.forEach((p,i)=>{const px=x+p[0]*w,py=y+p[1]*h;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});ctx.closePath();ctx.fill();};
  facet([[0,0],[0.40,0],[0.31,0.42],[0.43,0.72],[0.30,1],[0,1]],'rgba(255,240,200,.13)');
  facet([[1,0],[0.68,0],[0.76,0.38],[0.66,0.70],[0.78,1],[1,1]],'rgba(10,14,12,.20)');
  ctx.strokeStyle='rgba(20,18,14,.26)';ctx.lineWidth=2;ctx.lineCap='round';
  [0.36,0.63].forEach((fx,fi)=>{
    ctx.beginPath();
    for(let k=0;k<=5;k++){
      const vx=x+w*(fx+(hash(seed+fi*31+k*7.3)-0.5)*0.14),vy=y+h*(k/5);
      if(k===0)ctx.moveTo(vx,vy);else ctx.lineTo(vx,vy);
    }
    ctx.stroke();
  });
  ctx.strokeStyle='rgba(20,18,14,.16)';ctx.lineWidth=1.6;
  for(let i=0;i<3;i++){
    const vy=y+h*(0.24+i*0.26+hash(seed+i*3.3)*0.08),vx=x+w*(0.36+(hash(seed+i*9.1)-0.5)*0.1);
    ctx.beginPath();ctx.moveTo(vx,vy);ctx.lineTo(vx+w*(0.16+hash(seed+i*5.7)*0.1),vy+(hash(seed+i*4.9)-0.5)*10);ctx.stroke();
  }
  if(kind==='coral'){
    ctx.strokeStyle='rgba(207,138,95,.75)';ctx.lineWidth=4;ctx.lineCap='round';
    for(let i=0;i<3;i++){
      const bx=x+w*(0.66+hash(seed+21+i*3.1)*0.2),by=y+h*(0.32+i*0.24);
      ctx.beginPath();ctx.moveTo(bx,by);
      ctx.quadraticCurveTo(bx+w*0.10,by-h*0.07,bx+w*0.16,by-h*0.13);ctx.stroke();
    }
  }
  ctx.fillStyle=kind==='coral'?'rgba(207,138,95,.38)':'rgba(90,130,92,.42)';
  for(let i=0;i<4;i++){
    const mx=x+w*(0.14+hash(seed+31+i*6.7)*0.72),my=y+h*(0.55+hash(seed+41+i*5.9)*0.38);
    ctx.beginPath();ctx.ellipse(mx,my,5+hash(seed+i*3.9)*8,3+hash(seed+i*8.3)*4,hash(seed+i)*0.6,0,6.29);ctx.fill();
  }
  if(y+h>WATER){
    const top=Math.max(y,WATER);
    const tg=safeGradient(x,top,x,y+h);
    if(tg){tg.addColorStop(0,'rgba(8,30,36,0)');tg.addColorStop(1,'rgba(8,30,36,.34)');ctx.fillStyle=tg;}
    else ctx.fillStyle='rgba(8,30,36,.22)';
    ctx.fillRect(x,top,w,y+h-top);
  }
  if(timber){
    ctx.strokeStyle='rgba(74,52,28,.92)';ctx.lineCap='round';
    const beams=[[0.07,7,[[0.04,0.46],[0.56,0.96]]],[0.16,6,[[0.18,0.82]]]];
    beams.forEach((bm,bi)=>{
      ctx.lineWidth=bm[1];
      bm[2].forEach(sg=>{
        ctx.beginPath();ctx.moveTo(x+w*sg[0],y+h*bm[0]);
        ctx.lineTo(x+w*sg[1],y+h*bm[0]+(hash(seed+bi*7+sg[0]*10)-0.5)*6);ctx.stroke();
      });
    });
    ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(x+w*0.10,y+h*0.04);ctx.lineTo(x+w*0.52,y+h*0.20);ctx.stroke();
    ctx.lineWidth=3;
    for(let i=0;i<3;i++){
      const sx2=x+w*(0.46+i*0.18),sy2=y+h*0.07;
      ctx.beginPath();ctx.moveTo(sx2,sy2);ctx.lineTo(sx2+w*0.04,sy2-h*0.035);ctx.stroke();
    }
  }
  ctx.restore();
  tracePolyPath(x,y,w,h,pts);
  ctx.strokeStyle='rgba(18,16,12,.55)';ctx.lineWidth=2;ctx.stroke();
  ctx.restore();
}
function drawObstacle(o,screenX){
  const mode=obstacleMode(o);
  drawStoneAt(screenX,o,mode,o.kind||'rock',mode==='down');
}
function drawBarricade(b,cam){
  if(b.broken)return;
  ensureBarricadeHp(b);
  const x=b.x-cam;if(x<-80||x>viewWidth+80 /*off*/)return;
  const pts=barricadePoints(b),y=b.y,w=b.w,h=b.h,seed=Math.round(b.x*0.731+b.y*1.317);
  ctx.save();
  tracePolyPath(x,y,w,h,pts);
  const wg=safeGradient(x,y,x+w,y);
  if(wg){wg.addColorStop(0,'#8a653a');wg.addColorStop(0.55,'#755232');wg.addColorStop(1,'#6b4a29');ctx.fillStyle=wg;}
  else ctx.fillStyle='#7c5a33';
  ctx.fill();
  ctx.save();tracePolyPath(x,y,w,h,pts);ctx.clip();
  ctx.strokeStyle='rgba(42,28,14,.55)';ctx.lineWidth=2;
  [0.33,0.66].forEach((fx,fi)=>{
    ctx.beginPath();
    for(let k=0;k<=5;k++){
      const vx=x+w*(fx+(hash(seed+fi*17+k*4.3)-0.5)*0.06),vy=y+h*(k/5);
      if(k===0)ctx.moveTo(vx,vy);else ctx.lineTo(vx,vy);
    }
    ctx.stroke();
  });
  ctx.fillStyle='rgba(60,40,20,.55)';
  ctx.fillRect(x,y+h*0.28,w,h*0.10);ctx.fillRect(x,y+h*0.62,w,h*0.10);
  ctx.fillStyle='rgba(255,230,180,.18)';
  ctx.fillRect(x,y+h*0.28,w,2);ctx.fillRect(x,y+h*0.62,w,2);
  ctx.strokeStyle='rgba(46,30,14,.35)';ctx.lineWidth=1.4;
  for(let i=0;i<6;i++){
    const gx=x+w*(0.12+hash(seed+i*7.7)*0.7),gy=y+h*(0.1+hash(seed+i*3.9)*0.82);
    ctx.beginPath();ctx.moveTo(gx,gy);ctx.lineTo(gx+6+hash(seed+i*5.1)*10,gy+(hash(seed+i*2.3)-0.5)*5);ctx.stroke();
  }
  ctx.fillStyle='rgba(24,16,8,.8)';
  [0.33,0.67].forEach(fy=>{[0.16,0.5,0.84].forEach(fx=>{ctx.beginPath();ctx.arc(x+w*fx,y+h*fy,2,0,6.29);ctx.fill();});});
  /* Persistent subtle cracks: deterministic, shown while the barricade lives. */
  const hp=ensureBarricadeHp(b);
  if(hp>0&&b.maxHp>0){
    const missing=clamp(Math.ceil((1-hp/b.maxHp)*b.maxHp-1e-6),0,3);
    if(missing>0){
      ctx.strokeStyle='rgba(36,23,12,.5)';ctx.lineWidth=1.25;ctx.lineCap='round';
      for(let c=0;c<missing;c++){
        let cx=x+w*(0.18+hash(seed+91+c*17.3)*0.64);
        let cy=y+h*(0.10+hash(seed+53+c*11.7)*0.76);
        ctx.beginPath();ctx.moveTo(cx,cy);
        for(let k=0;k<4;k++){
          cx+=(hash(seed+37+c*23+k*7.1)-0.5)*15;
          cy+=6+hash(seed+71+c*13+k*3.3)*11;
          ctx.lineTo(cx,cy);
        }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  tracePolyPath(x,y,w,h,pts);
  ctx.strokeStyle='rgba(32,20,10,.7)';ctx.lineWidth=2;ctx.stroke();
  ctx.restore();
}
/* Kelp curtain (v9): one unified organic mass filling the shortcut gap.
   Closed: wallSegments() contains the short gap inside the rock segment below
   or above the main gap, so collision is the FULL segment polygon. The curtain
   paints dense overlapping leaf blades clipped to that exact segment polygon
   over the gap band only — the blocked silhouette matches collision everywhere.
   Revealed: wallSegments() splits there, no stone is painted in the band, and
   only a small far-side leaf tuft + soft glow remain beside the clear opening. */
function drawWall(w,cam,t){
  const x=w.x-cam;if(x<-120||x>viewWidth+120)return;
  const kind=(route.theme==='reef'||(route.meta&&route.meta.theme==='reef'))?'coral':'rock';
  const segs=wallSegments(w);
  segs.forEach(s=>{
    const mode=wallMode(s);
    drawStoneAt(x,s,mode,kind,mode==='down');
  });
  const gy=w.shortY-w.shortH/2,gx=x+w.w/2;
  const seed=Math.round(w.x*0.731+w.shortY*1.317);
  if(!w.revealed){
    const seg=segs.find(s=>s.y<gy+w.shortH&&s.y+s.h>gy);
    ctx.save();
    if(seg){ // clip to the exact collision polygon of the covering segment
      tracePolyPath(x,seg.y,seg.w,seg.h,stonePoints(seg,wallMode(seg),stoneSeed(seg)));
      ctx.clip();
    }
    // opaque tangled base mass over the whole gap band (never see-through lines)
    ctx.fillStyle='rgba(16,46,32,.96)';
    ctx.fillRect(x-8,gy-6,w.w+16,w.shortH+12);
    // overlapping wavy leaf blades: filled tapered shapes, dark seaweed + teal edges
    for(let i=0;i<14;i++){
      const fx=x-4+(i%5)*(w.w/4)+((hash(seed+i*3.7)-.5)*8);
      const fy=gy-8+hash(seed+i*7.1)*(w.shortH+16);
      const len=34+hash(seed+i*5.3)*44,wid=11+hash(seed+i*9.7)*10;
      const sway=Math.sin(t*1.6+i*1.35+seed)*4;
      const ang=(hash(seed+i*4.9)-.5)*1.5;
      ctx.save();ctx.translate(fx,fy);ctx.rotate(ang+Math.PI/2);
      ctx.beginPath();
      ctx.moveTo(0,-len/2);
      ctx.quadraticCurveTo(wid*0.7,-len*0.1+sway,0,len/2);
      ctx.quadraticCurveTo(-wid*0.7,len*0.1+sway,0,-len/2);
      ctx.closePath();
      ctx.fillStyle=i%3?'rgba(22,66,40,.95)':'rgba(30,84,50,.95)';
      ctx.fill();
      ctx.strokeStyle='rgba(94,178,150,.55)';ctx.lineWidth=1.6;ctx.stroke();
      ctx.restore();
    }
    // anchored knot clumps where the curtain meets the rock above and below
    [gy-4,gy+w.shortH+4].forEach((ay,ai)=>{
      for(let i=0;i<5;i++){
        const kx=x+6+i*(w.w-12)/4+((hash(seed+ai*31+i*6.1)-.5)*6);
        ctx.fillStyle=ai?'rgba(18,52,34,.98)':'rgba(24,60,38,.98)';
        ctx.beginPath();ctx.ellipse(kx,ay,12+hash(seed+i*8.3)*7,8+hash(seed+i*3.9)*4,(hash(seed+i)-.5)*.8,0,6.29);ctx.fill();
      }
    });
    ctx.restore();
    // brief label when the player can actually reach this curtain
    if(screen==='playing'&&player&&Math.abs(player.x-(w.x+w.w/2))<900&&x>-60&&x<viewWidth+60){
      ctx.save();
      ctx.font='700 12px system-ui';ctx.textAlign='center';
      const label='Заросли';
      const tw=ctx.measureText?ctx.measureText(label).width:52;
      ctx.fillStyle='rgba(10,34,24,.82)';
      ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(gx-tw/2-9,gy-24,tw+18,19,9);else ctx.rect(gx-tw/2-9,gy-24,tw+18,19);
      ctx.fill();
      ctx.fillStyle='#cfe8c8';ctx.fillText(label,gx,gy-10);
      ctx.restore();
    }
  }else{
    // opened: a small unobtrusive far-side leaf tuft and glow; the passage stays visibly clear
    ctx.save();
    ctx.strokeStyle='rgba(80,150,110,.75)';ctx.lineWidth=3.4;ctx.lineCap='round';
    for(let i=0;i<3;i++){
      const bx=x+w.w+7,by=gy+w.shortH-10-i*4;
      ctx.beginPath();ctx.moveTo(bx,by);
      ctx.quadraticCurveTo(bx+9,by-8,bx+16,by-14-i*3);ctx.stroke();
    }
    ctx.fillStyle='rgba(140,220,190,.28)';
    ctx.beginPath();ctx.ellipse(gx,w.shortY,20,34,0,0,6.29);ctx.fill();
    ctx.restore();
  }
}
function drawDebris(d,cam){
  const x=d.cx-cam,y=d.cy;
  const ang=Math.sin(d.phase)*0.22,len=d.r*1.95,th=10.5;
  ctx.save();ctx.translate(x,y);ctx.rotate(ang);
  // soft contact shadow grounds the log on the water
  ctx.fillStyle='rgba(8,20,20,.22)';
  ctx.beginPath();ctx.ellipse(0,13,len*0.42,5,0,0,6.29);ctx.fill();
  // tapered driftwood body (collision capsule uses this same angle/length/thickness)
  ctx.beginPath();
  ctx.moveTo(-len/2,-3);ctx.lineTo(-len*0.44,-th);ctx.lineTo(len*0.30,-th-1);
  ctx.lineTo(len/2,-2);ctx.lineTo(len*0.46,3);ctx.lineTo(len*0.32,th);
  ctx.lineTo(-len*0.34,th+1);ctx.lineTo(-len*0.48,2);ctx.closePath();
  ctx.fillStyle='#7d5c35';ctx.strokeStyle='rgba(30,20,10,.8)';ctx.lineWidth=2;ctx.fill();ctx.stroke();
  ctx.strokeStyle='rgba(46,30,14,.5)';ctx.lineWidth=1.6;
  [-5,0,5].forEach(oy=>{
    ctx.beginPath();ctx.moveTo(-len*0.40,oy);ctx.lineTo(len*0.36,oy+(hash(d.x+oy)-0.5)*3);ctx.stroke();
  });
  // broken branch stub + pale worn end grain
  ctx.fillStyle='#6e4f2a';ctx.strokeStyle='rgba(30,20,10,.8)';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(len*0.14,-th);ctx.lineTo(len*0.24,-th-8);ctx.lineTo(len*0.30,-th+1);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='rgba(196,158,102,.9)';
  ctx.beginPath();ctx.ellipse(-len*0.44,0,3.4,7,0,0,6.29);ctx.fill();
  ctx.fillStyle='rgba(90,130,92,.45)';
  ctx.beginPath();ctx.ellipse(len*0.08,th-2,9,3.4,0.2,0,6.29);ctx.fill();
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
function drawFallbackBarracuda(e,t){
  /* sleek silver dart, pointed snout, forked tail, dark lateral stripe */
  ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(76,0);ctx.lineTo(38,-9);ctx.quadraticCurveTo(-18,-13,-58,-8);
  ctx.lineTo(-74,-17);ctx.lineTo(-66,0);ctx.lineTo(-74,17);ctx.lineTo(-58,8);
  ctx.quadraticCurveTo(-18,13,38,9);ctx.closePath();
  const g=safeGradient(-74,-14,76,14);
  if(g){g.addColorStop(0,'#6d8894');g.addColorStop(.5,'#b9cdd2');g.addColorStop(1,'#8fa8ac');ctx.fillStyle=g;}
  else ctx.fillStyle='#9fb8bc';
  ctx.fill();ctx.strokeStyle='#24343a';ctx.lineWidth=2.4;ctx.stroke();
  ctx.fillStyle='#3d5a66';
  ctx.beginPath();ctx.moveTo(-6,-10);ctx.lineTo(10,-24);ctx.lineTo(22,-9);ctx.closePath();ctx.fill(); // dorsal
  ctx.beginPath();ctx.moveTo(-52,-8);ctx.lineTo(-62,-18);ctx.lineTo(-38,-9);ctx.closePath();ctx.fill(); // rear fin
  ctx.fillStyle='rgba(36,52,58,.8)';ctx.fillRect(-52,-3,108,4); // lateral stripe
  ctx.fillStyle='#eef6f2';ctx.beginPath();ctx.arc(56,-3,4.6,0,6.29);ctx.fill();
  ctx.fillStyle='#10181c';ctx.beginPath();ctx.arc(57,-3,2.3,0,6.29);ctx.fill();
  /* articulated lower jaw (same clock/angles as the raster): dark mouth
     wedge, static upper teeth, jaw rotated about its rear hinge */
  const jOpen=barracudaJawOpen(e,fxClock(t)),jAng=jOpen*0.42;
  const hx=48,hy=4,jCs=Math.cos(jAng),jSn=Math.sin(jAng);
  const rp=(x,y)=>({x:hx+(x-hx)*jCs-(y-hy)*jSn,y:hy+(x-hx)*jSn+(y-hy)*jCs});
  const jTip=rp(75,4),jMidB=rp(64,11),jBase=rp(49,10),jMidT=rp(62,6);
  ctx.fillStyle='#2a0f0a';ctx.beginPath();
  ctx.moveTo(hx,hy-2);ctx.lineTo(76,0);ctx.lineTo(jTip.x,jTip.y);ctx.lineTo(jMidT.x,jMidT.y);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#f2ead2';ctx.lineWidth=1.6;ctx.lineCap='round';
  for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(60+i*5,2-i*0.4);ctx.lineTo(61+i*5,6-i*0.4);ctx.stroke();}
  ctx.beginPath();ctx.moveTo(hx,hy);ctx.lineTo(jTip.x,jTip.y);ctx.lineTo(jMidB.x,jMidB.y);ctx.lineTo(jBase.x,jBase.y);ctx.closePath();
  ctx.fillStyle='#8fa8ac';ctx.fill();ctx.strokeStyle='#24343a';ctx.lineWidth=2;ctx.stroke();
}
function drawFallbackLionfish(e,t){
  /* banded spines and fan fins: slower, unmistakably venomous silhouette */
  const flare=e.mode==='tele'?1.22:1;
  ctx.lineCap='round';
  // tail fan
  ctx.strokeStyle='rgba(232,139,74,.9)';ctx.lineWidth=3.4;
  for(let i=-2;i<=2;i++){
    ctx.beginPath();ctx.moveTo(-24,2);
    ctx.quadraticCurveTo(-38,i*7,-52*flare,i*11*flare+Math.sin(t*3+i+e.phase)*2);ctx.stroke();
  }
  // dorsal spines
  ctx.strokeStyle='#e8d9b8';ctx.lineWidth=2.6;
  for(let i=0;i<7;i++){
    const bx=-20+i*8,by=-10-i*1.4,len=(16+((i*5)%9))*flare;
    ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx-4,by-len);ctx.stroke();
    ctx.fillStyle='#e88b4a';ctx.beginPath();ctx.arc(bx-4,by-len,2,0,6.29);ctx.fill();
  }
  // body
  ctx.beginPath();ctx.ellipse(0,0,32,20,0,0,6.29);
  ctx.fillStyle='#c96f3a';ctx.strokeStyle='#5e2f14';ctx.lineWidth=2.4;ctx.fill();ctx.stroke();
  ctx.save();ctx.beginPath();ctx.ellipse(0,0,32,20,0,0,6.29);ctx.clip();
  ctx.fillStyle='#f0dcb8';
  [-18,-6,6,18].forEach(bx=>{ctx.beginPath();ctx.ellipse(bx,-2,6,21,0.25,0,6.29);ctx.fill();});
  ctx.fillStyle='rgba(120,52,20,.55)';ctx.fillRect(-32,8,64,9);
  ctx.restore();
  // pectoral fan
  ctx.strokeStyle='rgba(240,190,120,.95)';ctx.lineWidth=2.6;
  for(let i=-2;i<=2;i++){
    ctx.beginPath();ctx.moveTo(10,8);
    ctx.quadraticCurveTo(24,14+i*4,34*flare,20+i*9*flare);ctx.stroke();
  }
  ctx.fillStyle='#fff3d8';ctx.beginPath();ctx.arc(20,-5,4.4,0,6.29);ctx.fill();
  ctx.fillStyle='#241408';ctx.beginPath();ctx.arc(21,-5,2.2,0,6.29);ctx.fill();
  if(e.mode==='tele'){ctx.fillStyle='#8a3524';ctx.beginPath();ctx.arc(30,4,4+Math.sin(t*18)*1.2,0,6.29);ctx.fill();}
}
function drawFitted(img,boxW,boxH,fitBy){
  let dw,dh;
  if(fitBy==='w'){dw=boxW;dh=boxW*img.naturalHeight/img.naturalWidth;}
  else if(fitBy==='h'){dh=boxH;dw=boxH*img.naturalWidth/img.naturalHeight;}
  else{const s=Math.min(boxW/img.naturalWidth,boxH/img.naturalHeight);dw=img.naturalWidth*s;dh=img.naturalHeight*s;}
  ctx.drawImage(img,-dw/2,-dh/2,dw,dh);
}
/* Raster barracuda (316x117, nose right): the body is drawn with a jaw-only
   even-odd clip cutout, the dark mouth wedge fills the gap the rotation
   opens, then the lower jaw is drawn again clipped to its own polygon and
   rotated about the rear hinge (0.78,0.70) — overlapping the cheek a little
   so no transparent crack shows at the hinge. All of this runs inside the
   facing transform, so the whole fish (jaw included) mirrors together. */
function drawBarracudaRaster(e,clock,img){
  const dw=e.kind.boxW,dh=dw*img.naturalHeight/img.naturalWidth;
  const X=nx=>(nx-0.5)*dw,Y=ny=>(ny-0.5)*dh;
  const hinge={x:X(0.78),y:Y(0.70)};
  const cut=[[0.778,0.698],[0.855,0.732],[0.975,0.770],[0.960,0.812],[0.885,0.852],[0.800,0.832],[0.762,0.762]];
  const jaw=[[0.735,0.665],[0.780,0.700],[0.855,0.732],[0.980,0.772],[0.965,0.820],[0.880,0.860],[0.795,0.840],[0.740,0.785],[0.725,0.720]];
  const ang=barracudaJawOpen(e,clock)*0.42;
  const rotPt=(nx,ny)=>{const px=X(nx)-hinge.x,py=Y(ny)-hinge.y,cs=Math.cos(ang),sn=Math.sin(ang);return {x:hinge.x+px*cs-py*sn,y:hinge.y+px*sn+py*cs};};
  ctx.save();
  ctx.beginPath();ctx.rect(-dw/2,-dh/2,dw,dh);
  cut.forEach((p,i)=>{const px=X(p[0]),py=Y(p[1]);if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
  ctx.closePath();
  if(ctx.clip)ctx.clip('evenodd');
  ctx.drawImage(img,-dw/2,-dh/2,dw,dh);
  ctx.restore();
  if(ang>0.01){
    const top=[[0.74,0.695],[0.855,0.732],[0.980,0.772]];
    ctx.save();ctx.beginPath();
    top.forEach((p,i)=>{const px=X(p[0]),py=Y(p[1]);if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
    for(let i=top.length-1;i>=0;i--){const q=rotPt(top[i][0],top[i][1]);ctx.lineTo(q.x,q.y);}
    ctx.closePath();ctx.fillStyle='#230d08';ctx.fill();
    ctx.restore();
  }
  ctx.save();ctx.translate(hinge.x,hinge.y);ctx.rotate(ang);
  ctx.beginPath();
  jaw.forEach((p,i)=>{const px=X(p[0])-hinge.x,py=Y(p[1])-hinge.y;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
  ctx.closePath();ctx.clip();
  ctx.drawImage(img,-dw/2-hinge.x,-dh/2-hinge.y,dw,dh);
  ctx.restore();
}
function drawEnemyStunFx(e,c,cam,t){
  const sx=c.x-cam,sy=c.y,rad=Math.max(22,(e.radius||24)*0.78);
  ctx.save();
  for(let i=0;i<3;i++){
    const ang=t*2.6+(e.phase||0)+i*2.094;
    const ox=sx+Math.cos(ang)*rad,oy=sy-Math.max(26,(e.radius||24)*0.66)+Math.sin(ang)*rad*0.32;
    ctx.globalAlpha=0.55+0.18*Math.sin(ang*2+i);
    ctx.fillStyle=i===1?'#ffe9a8':'#cdeee8';
    ctx.beginPath();ctx.arc(ox,oy,1.8+0.45*i,0,6.29);ctx.fill();
    ctx.strokeStyle='rgba(255,233,168,.5)';ctx.lineWidth=1;
    ctx.beginPath();ctx.arc(ox,oy,3.2,0,6.29);ctx.stroke();
  }
  const rem=Math.max(0,e.stun||0),label='Оглушён '+rem.toFixed(1)+'с';
  ctx.globalAlpha=1;ctx.font='600 10px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const tw=ctx.measureText?ctx.measureText(label).width:label.length*6;
  const lx=clamp(sx,tw/2+8,Math.max(tw/2+8,viewWidth-tw/2-8));
  const ly=sy-Math.max(34,(e.radius||24)*0.95)-16;
  ctx.fillStyle='rgba(12,30,36,.72)';
  ctx.beginPath();
  if(ctx.roundRect)ctx.roundRect(lx-tw/2-6,ly-8,tw+12,16,8);else ctx.rect(lx-tw/2-6,ly-8,tw+12,16);
  ctx.fill();
  ctx.fillStyle='#e8f6ee';ctx.fillText(label,lx,ly+0.5);
  ctx.restore();
}
function drawEnemy(e,cam,t){
  if(!e||e.retired||e.hidden||e.visible===false)return;
  const c=enemyCenter(e,t),x=c.x-cam,y=c.y;
  if(x<-170||x>viewWidth+170)return;
  if(e.stun>0)drawEnemyStunFx(e,c,cam,t);
  drawEnemyTelegraph(e,x,y,t);
  const k=e.kind;
  /* Desired nose direction + right-oriented pitch. During play these are the
     committed fields from updateEnemies (actual centre movement); only the
     menu preview — where the sim never advances — falls back to the exact
     patrol derivative at the render timestamp. Either way the transform is
     world-rotate then mirror, so vertical pitch stays correct both ways. */
  let dir=e.facing<0?-1:1;
  let pitchR=(typeof e.pitch==='number'&&isFinite(e.pitch))?e.pitch:0;
  if(e.mode==='tele'||e.mode==='charge'){
    if(Math.abs(e.dirX)>0.08)dir=e.dirX<0?-1:1;
    pitchR=clamp(Math.atan2(e.dirY,Math.abs(e.dirX)+0.35),-enemyPitchMax(e),enemyPitchMax(e));
  }else if(e.mode==='patrol'&&previewMode){
    const v=enemyPatrolVelocity(e,t);
    if(Math.abs(v.x)>ENEMY_FACE_V_MIN)dir=v.x<0?-1:1;
    pitchR=clamp(Math.atan2(v.y,Math.abs(v.x)+30),-enemyPitchMax(e),enemyPitchMax(e));
  }
  ctx.save();ctx.translate(x,y);
  if(e.mode==='tele'){ctx.translate(Math.sin(t*42+e.phase)*2,Math.cos(t*37+e.phase)*1.4);}
  if(e.type==='eel'){
    const loaded=imgLoaded(enemyImgs.eel);
    const sourceDir=loaded?-1:1; /* raster nose LEFT; procedural fallback nose RIGHT */
    ctx.rotate(dir*pitchR);ctx.scale(dir*sourceDir,1);
    if(loaded)drawFitted(enemyImgs.eel,k.boxW,k.boxH,'w');
    else drawFallbackEel(e,t);
  }else if(e.type==='barracuda'){
    const loaded=imgLoaded(enemyImgs.barracuda);
    ctx.rotate(dir*pitchR);ctx.scale(dir,1); /* raster + fallback both nose RIGHT */
    if(loaded)drawBarracudaRaster(e,fxClock(t),enemyImgs.barracuda);
    else drawFallbackBarracuda(e,t);
  }else if(e.type==='lionfish'){
    const inflate=e.mode==='tele'?1+Math.sin(t*13+e.phase)*0.09:(e.mode==='charge'?1.12:1+Math.sin(t*2+e.phase)*0.03);
    ctx.rotate(dir*pitchR);ctx.scale(dir*inflate,1-(inflate-1)*0.4); /* raster + fallback both nose RIGHT */
    if(imgLoaded(enemyImgs.lionfish))drawFitted(enemyImgs.lionfish,k.boxW,k.boxH,'fit');
    else drawFallbackLionfish(e,t);
  }else{
    const inflate=e.mode==='tele'?1+Math.sin(t*16+e.phase)*0.1:(e.mode==='charge'?0.9:1+Math.sin(t*2.2+e.phase)*0.04);
    const tilt=(e.mode==='tele'||e.mode==='charge')?clamp(e.dirX*0.16,-0.16,0.16):Math.sin(t*e.speed+e.phase)*0.06;
    ctx.rotate(tilt);ctx.scale(inflate,1-(inflate-1)*0.55);
    if(imgLoaded(enemyImgs.jelly))drawFitted(enemyImgs.jelly,k.boxW,k.boxH,'h');
    else drawFallbackJelly(e,t);
  }
  ctx.restore();
}
function drawAmbientFish(cam,t){
  if(!route.ambient)return;
  const koiImg=ambientImgs.koi,anchImg=ambientImgs.anchovy;
  const koiLoaded=imgLoaded(koiImg),anchLoaded=imgLoaded(anchImg);
  ctx.save();
  for(const a of route.ambient){
    const ax=a.x+Math.sin(t*a.speed*0.02+a.phase)*a.amp;
    const sx=ax-cam;
    if(a.type==='koi'){
      if(sx<-110||sx>viewWidth+110)continue; // viewport culling
      const dir=Math.cos(t*a.speed*0.02+a.phase)>=0?1:-1;
      const y=a.y+Math.sin(t*0.9+a.phase)*7;
      ctx.save();ctx.translate(sx,y);ctx.scale(dir*a.scale,a.scale);
      ctx.globalAlpha=0.62;
      if(koiLoaded){
        const bw=86,bh=bw*koiImg.naturalHeight/koiImg.naturalWidth;
        ctx.drawImage(koiImg,-bw/2,-bh/2,bw,bh);
      }else{
        const wag=Math.sin(t*4+a.phase)*4;
        ctx.beginPath(); // tail
        ctx.moveTo(-26,0);ctx.lineTo(-44,-13+wag);ctx.lineTo(-40,0);ctx.lineTo(-44,13+wag);ctx.closePath();
        ctx.fillStyle='rgba(232,120,52,.85)';ctx.fill();
        ctx.beginPath(); // body
        ctx.ellipse(0,0,32,13,0,0,6.29);
        ctx.fillStyle='rgba(240,130,60,.9)';ctx.fill();ctx.strokeStyle='rgba(120,50,16,.6)';ctx.lineWidth=1.6;ctx.stroke();
        ctx.fillStyle='rgba(250,240,220,.85)';
        ctx.beginPath();ctx.ellipse(6,-3,10,6,0.4,0,6.29);ctx.fill();
        ctx.beginPath();ctx.ellipse(-12,4,8,5,-0.3,0,6.29);ctx.fill();
        ctx.fillStyle='rgba(30,18,8,.9)';ctx.beginPath();ctx.arc(24,-2,2.2,0,6.29);ctx.fill();
      }
      ctx.restore();
    }else{ // anchovy school: tiny subdued silhouettes, precomputed offsets
      if(sx<-220||sx>viewWidth+220)continue;
      const dir=Math.cos(t*a.speed*0.02+a.phase)>=0?1:-1;
      ctx.globalAlpha=0.5;
      for(const o of a.offsets){
        const fx=sx+o.dx*dir,fy=a.y+o.dy+Math.sin(t*2.2+o.phase+a.phase)*3;
        if(fx<-40||fx>viewWidth+40)continue;
        ctx.save();ctx.translate(fx,fy);ctx.scale(dir*o.scale,o.scale);
        if(anchLoaded){
          const bw=34,bh=bw*anchImg.naturalHeight/anchImg.naturalWidth;
          ctx.drawImage(anchImg,-bw/2,-bh/2,bw,bh);
        }else{
          ctx.beginPath();
          ctx.moveTo(13,0);ctx.quadraticCurveTo(2,-4.5,-9,-2);ctx.lineTo(-14,-6);ctx.lineTo(-12,0);ctx.lineTo(-14,6);ctx.lineTo(-9,2);
          ctx.quadraticCurveTo(2,4.5,13,0);ctx.closePath();
          ctx.fillStyle='rgba(165,195,205,.85)';ctx.fill();
          ctx.fillStyle='rgba(40,60,66,.9)';ctx.beginPath();ctx.arc(8,-1,1.4,0,6.29);ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha=1;
    }
  }
  ctx.restore();
}
/* Procedural flame fallback (used only if the ember atlas fails to decode):
   a shaped Bezier-tapered wisp with a flickering tip — never a diamond. */
function drawFallbackFlame(ct,phase,cache){
  const tipX=Math.sin(ct*11+phase*3)*3.2,tipY=-18+Math.sin(ct*15+phase*5)*2.2;
  const sway=Math.sin(ct*9+phase*2)*1.4;
  ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(0,14);
  ctx.quadraticCurveTo(-11,6,-6+sway,-2);
  ctx.quadraticCurveTo(-2+sway*0.5,-9,tipX,tipY);
  ctx.quadraticCurveTo(2+tipX*0.5,-8,5+sway,-3);
  ctx.quadraticCurveTo(10,4,6,11);
  ctx.quadraticCurveTo(3,15,0,14);
  ctx.closePath();
  ctx.fillStyle=cache?'#2fae97':'#e86a1e';ctx.strokeStyle='#4a2c08';ctx.lineWidth=2;ctx.fill();ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sway*0.4,12);
  ctx.quadraticCurveTo(-6+sway*0.5,6,-3+sway*0.6,-1);
  ctx.quadraticCurveTo(tipX*0.3,-5,tipX*0.5,tipY+7);
  ctx.quadraticCurveTo(3+sway*0.3,-2,4,5);
  ctx.quadraticCurveTo(2,12,sway*0.4,12);
  ctx.closePath();
  ctx.fillStyle=cache?'#9fe8d8':'#f49a2e';ctx.fill();
  ctx.fillStyle=cache?'#e2fff6':'#ffe3a1';
  ctx.beginPath();ctx.ellipse(sway*0.3,7,2.8,4.6,0,0,6.29);ctx.fill();
}
function drawTalisman(tl,cam,t){
  if(tl.taken)return;
  const ct=fxClock(t); /* freeze-safe: flames stop on pause, animate in preview */
  const x=tl.x-cam,y=tl.y+Math.sin(ct*2.2+tl.phase)*5;
  if(x<-60||x>viewWidth+60)return; /* offscreen culling before any gradient/atlas work */
  ctx.save();ctx.translate(x,y);
  if(tl.cache&&!tl.revealed){
    ctx.globalAlpha=0.34;
    ctx.fillStyle='#4a5a4a';ctx.strokeStyle='rgba(20,30,24,.8)';ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,8,20,12,0,0,6.29);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(-14,4);ctx.quadraticCurveTo(-8,-14,2,-4);ctx.quadraticCurveTo(10,-16,15,3);ctx.stroke();
    ctx.restore();return;
  }
  if(tl.cache){
    const pu=1+Math.sin(ct*4+tl.phase)*0.08;
    ctx.strokeStyle='rgba(159,232,216,.85)';ctx.lineWidth=2.4;ctx.setLineDash([6,6]);
    ctx.beginPath();ctx.arc(0,0,27*pu,ct*1.5,ct*1.5+5.2);ctx.stroke();ctx.setLineDash([]);
  }
  /* small warm glow with a continuous light pulse (teal for a revealed cache) */
  const pulse=0.9+0.12*Math.sin(ct*9+tl.phase*4)+0.06*Math.sin(ct*23+tl.phase);
  const gr=ctx.createRadialGradient(0,0,2,0,0,26*pulse);
  if(tl.cache){gr.addColorStop(0,'rgba(159,232,216,.55)');gr.addColorStop(1,'rgba(120,220,200,0)');}
  else{gr.addColorStop(0,'rgba(255,220,140,.75)');gr.addColorStop(1,'rgba(255,200,90,0)');}
  ctx.fillStyle=gr;ctx.beginPath();ctx.arc(0,0,26*pulse,0,6.29);ctx.fill();
  ctx.rotate(Math.sin(ct*1.8+tl.phase)*0.08);
  if(imgLoaded(emberImg)){
    const iw=emberImg.naturalWidth,ih=emberImg.naturalHeight;
    const cellW=iw/4,cellH=ih; /* 96x112 cells when the strip is 384x112 */
    let frame=Math.floor(ct*10+tl.phase*(4/(Math.PI*2)))%4;if(frame<0)frame+=4;
    const destH=38*(1+0.05*Math.sin(ct*13+tl.phase*2)+0.03*Math.sin(ct*21+tl.phase*5));
    const destW=destH*cellW/cellH;
    /* base/core anchored: the cell bottom stays at y+15 in every frame */
    ctx.drawImage(emberImg,frame*cellW,0,cellW,cellH,-destW/2,15-destH,destW,destH);
  }else{
    drawFallbackFlame(ct,tl.phase,!!tl.cache);
  }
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
  const x=20-cam;if(x<-280||x>viewWidth+40)return;
  ctx.save();
  // soft shadow settling the dock into the painted water
  ctx.fillStyle='rgba(8,18,18,.20)';
  ctx.beginPath();ctx.ellipse(x+108,WATER+44,118,10,0,0,6.29);ctx.fill();
  // two tapered piles, partly submerged (darker below the waterline)
  [x+34,x+168].forEach(px=>{
    ctx.beginPath();
    ctx.moveTo(px-8,WATER-12);ctx.lineTo(px+8,WATER-12);
    ctx.lineTo(px+5,WATER+48);ctx.lineTo(px-5,WATER+48);ctx.closePath();
    ctx.fillStyle='#5d4226';ctx.fill();
    ctx.save();ctx.clip();
    ctx.fillStyle='rgba(12,40,42,.45)';ctx.fillRect(px-10,WATER,20,52);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(px-8,WATER-12);ctx.lineTo(px+8,WATER-12);
    ctx.lineTo(px+5,WATER+48);ctx.lineTo(px-5,WATER+48);ctx.closePath();
    ctx.strokeStyle='rgba(32,20,10,.75)';ctx.lineWidth=2;ctx.stroke();
  });
  ctx.strokeStyle='rgba(60,40,20,.6)';ctx.lineWidth=5;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x+42,WATER+6);ctx.lineTo(x+160,WATER+30);ctx.stroke();
  // thin deck at the waterline with a clean top plank
  ctx.beginPath();
  ctx.moveTo(x-6,WATER-16);ctx.lineTo(x+224,WATER-18);ctx.lineTo(x+230,WATER-6);
  ctx.lineTo(x+216,WATER+1);ctx.lineTo(x+8,WATER+2);ctx.lineTo(x-2,WATER-5);ctx.closePath();
  const dg=safeGradient(x,WATER-18,x,WATER+2);
  if(dg){dg.addColorStop(0,'#9a7140');dg.addColorStop(1,'#6e4f2c');ctx.fillStyle=dg;}
  else ctx.fillStyle='#8a6538';
  ctx.fill();
  ctx.strokeStyle='rgba(32,20,10,.75)';ctx.lineWidth=2;ctx.stroke();
  ctx.strokeStyle='rgba(255,230,180,.55)';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(x-4,WATER-15);ctx.lineTo(x+222,WATER-17);ctx.stroke();
  ctx.strokeStyle='rgba(46,30,14,.5)';ctx.lineWidth=1.6;
  for(let i=1;i<6;i++){
    const px=x+18+i*36;
    ctx.beginPath();ctx.moveTo(px,WATER-16);ctx.lineTo(px+2,WATER-2);ctx.stroke();
  }
  // lantern post with its original glowing lantern
  ctx.strokeStyle='#4a3419';ctx.lineWidth=6;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x+204,WATER-14);ctx.lineTo(x+204,WATER-88);ctx.stroke();
  ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(x+204,WATER-88);ctx.lineTo(x+186,WATER-88);ctx.stroke();
  ctx.beginPath();ctx.moveTo(x+204,WATER-30);ctx.lineTo(x+186,WATER-14);ctx.stroke();
  let lg=null;
  if(ctx.createRadialGradient){try{lg=ctx.createRadialGradient(x+196,WATER-78,1,x+196,WATER-78,30);}catch(e){lg=null;}}
  if(lg&&lg.addColorStop){
    lg.addColorStop(0,'rgba(255,220,140,.9)');lg.addColorStop(1,'rgba(255,190,90,0)');
    ctx.fillStyle=lg;
  }else ctx.fillStyle='rgba(255,220,140,.55)';
  ctx.beginPath();ctx.arc(x+196,WATER-78,30,0,6.29);ctx.fill();
  ctx.fillStyle='#ffdf9e';ctx.strokeStyle='#4a2c08';ctx.lineWidth=2;
  ctx.fillRect(x+188,WATER-86,15,16);ctx.strokeRect(x+188,WATER-86,15,16);
  ctx.beginPath();ctx.moveTo(x+186,WATER-86);ctx.lineTo(x+195,WATER-94);ctx.lineTo(x+205,WATER-86);ctx.closePath();ctx.stroke();
  ctx.restore();
}
function drawFallbackShark(h,t,mobile){
  const bw=158,bh=42;
  ctx.fillStyle=h.accent;ctx.strokeStyle='#14110c';ctx.lineWidth=2.6;
  const wag=Math.sin((player&&typeof player.swimPhase==='number'?player.swimPhase:0))*(mobile?5:10);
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
/* ---------- shark-mounted fictional weapons (plain Canvas, player-local space) ---------- */
function drawRepeaterMount(a,recoil,t){
  const bx=a.x,by=a.y,mx=a.muzzleX,my=a.muzzleY;
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  // bronze-flake flank strap
  ctx.strokeStyle='#25190e';ctx.lineWidth=5.2;
  ctx.beginPath();ctx.moveTo(bx-7,by-6);ctx.quadraticCurveTo(bx-2,by+13,bx+10,by+10);ctx.stroke();
  ctx.strokeStyle='#b6742e';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(bx-7,by-6);ctx.quadraticCurveTo(bx-2,by+13,bx+10,by+10);ctx.stroke();
  // compact amber-bronze receiver
  const gBody=ctx.createLinearGradient(0,by-12,0,by+12);
  gBody.addColorStop(0,'#ffd27a');gBody.addColorStop(.32,'#e39a36');gBody.addColorStop(.7,'#b9691d');gBody.addColorStop(1,'#743c12');
  ctx.fillStyle=gBody;ctx.strokeStyle='#1a130c';ctx.lineWidth=2.4;
  ctx.beginPath();
  ctx.moveTo(bx-9,by-3);ctx.lineTo(bx-5,by-7);ctx.lineTo(bx+1,by-8);
  ctx.lineTo(bx+15,by-10);ctx.quadraticCurveTo(bx+21,by-9,bx+22,by-4);
  ctx.lineTo(bx+22,by+4);ctx.quadraticCurveTo(bx+20,by+9,bx+13,by+9);
  ctx.lineTo(bx+2,by+8);ctx.lineTo(bx-5,by+6);ctx.closePath();ctx.fill();ctx.stroke();
  // cardamom drum
  ctx.fillStyle='#c97c24';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.arc(bx+8,by+6,6.4,0,6.29);ctx.fill();ctx.stroke();
  ctx.fillStyle='#ffdf9a';ctx.beginPath();ctx.arc(bx+8,by+6,2.3,0,6.29);ctx.fill();
  ctx.strokeStyle='rgba(40,22,8,.7)';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(bx+8,by+6,4.2,0.4,2.3);ctx.stroke();
  // brushed highlights
  ctx.strokeStyle='rgba(255,239,190,.82)';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(bx-3,by-5);ctx.quadraticCurveTo(bx+9,by-8,bx+18,by-6);ctx.stroke();
  ctx.strokeStyle='rgba(255,214,140,.45)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(bx+1,by+2);ctx.lineTo(bx+15,by+1);ctx.stroke();
  ctx.fillStyle='#3a2410';
  [[bx-2,by+1],[bx+17,by-2]].forEach(p=>{ctx.beginPath();ctx.arc(p[0],p[1],1.3,0,6.29);ctx.fill();});
  // three short barrels ending in three visibly emitting amber ports
  const ports=[my-6,my,my+6];
  ports.forEach((py,i)=>{
    const x0=bx+14,x1=mx-(i===1?0:2);
    const g=ctx.createLinearGradient(0,py-3,0,py+3);
    g.addColorStop(0,'#ffe2a1');g.addColorStop(.45,'#d48a2c');g.addColorStop(1,'#7f4414');
    ctx.fillStyle=g;ctx.strokeStyle='#1a130c';ctx.lineWidth=1.9;
    ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(x0,py-2.9,x1-x0,5.8,2.6);
    else ctx.rect(x0,py-2.9,x1-x0,5.8);
    ctx.fill();ctx.stroke();
    ctx.strokeStyle='#5a3210';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(x1-3.2,py-3);ctx.lineTo(x1-3.2,py+3);ctx.stroke();
    const pulse=.72+.28*Math.sin(t*6+i*2.1);
    const halo=ctx.createRadialGradient(x1,py,0,x1,py,7.5);
    halo.addColorStop(0,'rgba(255,244,196,'+(.95*pulse)+')');
    halo.addColorStop(.42,'rgba(255,178,64,'+(.72*pulse)+')');
    halo.addColorStop(1,'rgba(255,140,30,0)');
    ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x1,py,7.5,0,6.29);ctx.fill();
    ctx.fillStyle='#fff4cc';ctx.strokeStyle='#3a1e08';ctx.lineWidth=1;
    ctx.beginPath();ctx.ellipse(x1,py,1.7,2.4,0,0,6.29);ctx.fill();ctx.stroke();
  });
  ctx.restore();
}
function drawBeamMount(a,recoil,charge,t){
  const bx=a.x,by=a.y,ang=Math.atan2(a.muzzleY-by,a.muzzleX-bx),len=Math.hypot(a.muzzleX-bx,a.muzzleY-by);
  const ch=clamp(Number.isFinite(charge)?charge:0,0,1);
  ctx.save();ctx.translate(bx,by);ctx.rotate(ang);ctx.lineJoin='round';ctx.lineCap='round';
  // teal flank strap
  ctx.strokeStyle='#14201e';ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(7,4);ctx.quadraticCurveTo(10,11,2,13);ctx.stroke();
  ctx.strokeStyle='#4b8b83';ctx.lineWidth=1.8;
  ctx.beginPath();ctx.moveTo(7,4);ctx.quadraticCurveTo(10,11,2,13);ctx.stroke();
  // teal charge aura
  const aura=ctx.createRadialGradient(len*.52,0,1,len*.52,0,20+8*ch);
  aura.addColorStop(0,'rgba(120,246,229,'+(0.24+0.34*ch+0.06*Math.sin(t*5))+')');
  aura.addColorStop(1,'rgba(64,210,200,0)');
  ctx.fillStyle=aura;ctx.beginPath();ctx.arc(len*.52,0,28,0,6.29);ctx.fill();
  // slender lacquered teal shaft
  const g=ctx.createLinearGradient(0,-5.5,0,5.5);
  g.addColorStop(0,'#6fd6c8');g.addColorStop(.28,'#2b8a86');g.addColorStop(.62,'#175157');g.addColorStop(1,'#0b2b33');
  ctx.fillStyle=g;ctx.strokeStyle='#141a18';ctx.lineWidth=2.3;
  ctx.beginPath();
  ctx.moveTo(-7,-2.6);ctx.quadraticCurveTo(-8,0,-7,2.6);
  ctx.lineTo(4,4);ctx.lineTo(len-12,4);ctx.lineTo(len-5,2.2);ctx.lineTo(len-5,-2.2);ctx.lineTo(len-12,-4);ctx.lineTo(4,-4);ctx.closePath();
  ctx.fill();ctx.stroke();
  // brass collars + brushed highlight
  ctx.strokeStyle='#d9b36a';ctx.lineWidth=2;
  [2,len-14].forEach(x=>{ctx.beginPath();ctx.moveTo(x,-4);ctx.lineTo(x,4);ctx.stroke();});
  ctx.strokeStyle='rgba(232,255,247,.72)';ctx.lineWidth=1.1;
  ctx.beginPath();ctx.moveTo(5,-2.7);ctx.lineTo(len-13,-2.7);ctx.stroke();
  // glowing rune glyphs
  ctx.strokeStyle='rgba(157,255,240,'+(0.62+0.3*ch)+')';ctx.lineWidth=1.25;
  [10,len-22].forEach(x=>{
    ctx.beginPath();ctx.moveTo(x,2.2);ctx.lineTo(x+2.4,0);ctx.lineTo(x,-2.2);ctx.moveTo(x+3.4,2.2);ctx.lineTo(x+5.2,0);ctx.stroke();
  });
  // rune prism chamber: rotating charge rings + faceted prismatic crystal
  const cx=len*.5;
  for(let i=0;i<3;i++){
    const rr=7.2+i*1.8+ch*1.4;
    ctx.strokeStyle='rgba(142,247,228,'+(0.25+0.35*ch)+')';ctx.lineWidth=1;
    ctx.beginPath();ctx.ellipse(cx,0,rr,rr*(.55+.12*i),t*1.2*(i%2?-1:1)+i*1.1,0,6.29);ctx.stroke();
  }
  const cr=6.8+ch*1.1;
  const cg=ctx.createLinearGradient(cx-cr,-cr,cx+cr,cr);
  cg.addColorStop(0,'#eafff9');cg.addColorStop(.28,'#8ff7e4');cg.addColorStop(.58,'#3ccfc4');cg.addColorStop(.82,'#d4b8ff');cg.addColorStop(1,'#ffd6ea');
  ctx.fillStyle=cg;ctx.strokeStyle='#12201d';ctx.lineWidth=2.1;
  ctx.beginPath();ctx.moveTo(cx,-cr);ctx.lineTo(cx+cr*.74,0);ctx.lineTo(cx,cr);ctx.lineTo(cx-cr*.74,0);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.72)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(cx,-cr);ctx.lineTo(cx,cr);ctx.moveTo(cx-cr*.74,0);ctx.lineTo(cx+cr*.74,0);ctx.moveTo(cx-cr*.4,-cr*.45);ctx.lineTo(cx+cr*.38,cr*.25);ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,'+(0.55+0.35*ch)+')';
  ctx.beginPath();ctx.moveTo(cx-1,-cr+1.6);ctx.lineTo(cx+2.8,-cr*.25);ctx.lineTo(cx-.4,0);ctx.closePath();ctx.fill();
  // forked muzzle and emitter
  ctx.fillStyle='#1d5c5c';ctx.strokeStyle='#141a18';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(len-7,-4.2);ctx.lineTo(len+1,-7.2);ctx.lineTo(len+3.2,-2.4);ctx.lineTo(len-3,-1.2);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(len-7,4.2);ctx.lineTo(len+1,7.2);ctx.lineTo(len+3.2,2.4);ctx.lineTo(len-3,1.2);ctx.closePath();ctx.fill();ctx.stroke();
  const og=ctx.createRadialGradient(len,0,0,len,0,9+5*ch);
  og.addColorStop(0,'rgba(244,255,251,.96)');og.addColorStop(.4,'rgba(143,247,228,'+(0.75+0.2*ch)+')');og.addColorStop(1,'rgba(143,247,228,0)');
  ctx.fillStyle=og;ctx.beginPath();ctx.arc(len,0,12+4*ch,0,6.29);ctx.fill();
  ctx.fillStyle='#f4fffb';ctx.strokeStyle='#173531';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.arc(len,0,2.2+0.8*ch,0,6.29);ctx.fill();ctx.stroke();
  ctx.restore();
}
function drawHarpoonMount(a,recoil,t){
  const bx=a.x,by=a.y,ang=Math.atan2(a.muzzleY-by,a.muzzleX-bx),len=Math.hypot(a.muzzleX-bx,a.muzzleY-by);
  ctx.save();ctx.translate(bx,by);ctx.rotate(ang);ctx.lineJoin='round';ctx.lineCap='round';
  // flank brace
  ctx.strokeStyle='#131a22';ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(5,5);ctx.lineTo(12,13);ctx.stroke();
  ctx.strokeStyle='#4d8ecb';ctx.lineWidth=1.7;
  ctx.beginPath();ctx.moveTo(5,5);ctx.lineTo(12,13);ctx.stroke();
  // angular lower grip fin
  const gf=ctx.createLinearGradient(0,2,0,14);
  gf.addColorStop(0,'#2b67ae');gf.addColorStop(1,'#102b58');
  ctx.fillStyle=gf;ctx.strokeStyle='#13151a';ctx.lineWidth=2.4;
  ctx.beginPath();ctx.moveTo(2,3);ctx.lineTo(7,13);ctx.lineTo(17,12);ctx.lineTo(22,3);ctx.closePath();ctx.fill();ctx.stroke();
  // blue lacquer angular body
  const bg=ctx.createLinearGradient(0,-9,0,9);
  bg.addColorStop(0,'#8dc9ff');bg.addColorStop(.28,'#3f8fe0');bg.addColorStop(.62,'#1d4f9c');bg.addColorStop(1,'#0e2854');
  ctx.fillStyle=bg;ctx.strokeStyle='#12151b';ctx.lineWidth=2.5;
  ctx.beginPath();
  ctx.moveTo(-8,-3.4);ctx.lineTo(-1,-8.4);ctx.lineTo(len-13,-6.8);ctx.lineTo(len-4,-2.6);
  ctx.lineTo(len-5,3.4);ctx.lineTo(len-14,6.4);ctx.lineTo(3,8.4);ctx.lineTo(-6,4.2);ctx.closePath();ctx.fill();ctx.stroke();
  // lacquer ridge glint + brushed highlight
  ctx.fillStyle='rgba(196,229,255,.75)';
  ctx.beginPath();ctx.moveTo(-1,-6.4);ctx.lineTo(len-14,-5.2);ctx.lineTo(len-8,-3.2);ctx.lineTo(2,-4);ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.72)';ctx.lineWidth=1.15;
  ctx.beginPath();ctx.moveTo(1,-6);ctx.lineTo(len-16,-4.8);ctx.stroke();
  // dark seam + angular wave emblem
  ctx.strokeStyle='rgba(9,24,48,.85)';ctx.lineWidth=1.4;
  ctx.beginPath();ctx.moveTo(-2,1.2);ctx.lineTo(len-16,2.6);ctx.stroke();
  ctx.strokeStyle='rgba(158,225,255,.9)';ctx.lineWidth=1.4;
  const ex=len*.36;
  ctx.beginPath();ctx.moveTo(ex-4,3.4);ctx.lineTo(ex-1,0);ctx.lineTo(ex+2,3.4);ctx.lineTo(ex+5,0);ctx.stroke();
  // angular muzzle block
  ctx.fillStyle='#143a76';ctx.strokeStyle='#12151b';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(len-11,-5.4);ctx.lineTo(len-3,-4);ctx.lineTo(len-3,4);ctx.lineTo(len-11,5.4);ctx.lineTo(len-8,0);ctx.closePath();ctx.fill();ctx.stroke();
  // loaded harpoon on open rail: shaft + barbed angular head
  ctx.strokeStyle='#12151b';ctx.lineWidth=4.6;
  ctx.beginPath();ctx.moveTo(len-22,0);ctx.lineTo(len-1,0);ctx.stroke();
  ctx.strokeStyle='#cfeaff';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(len-22,0);ctx.lineTo(len-1,0);ctx.stroke();
  const hg=ctx.createLinearGradient(0,-5,0,5);
  hg.addColorStop(0,'#ffffff');hg.addColorStop(.5,'#a9dcff');hg.addColorStop(1,'#4d93d8');
  ctx.fillStyle=hg;ctx.strokeStyle='#12151b';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(len+3,0);ctx.lineTo(len-6,-5.2);ctx.lineTo(len-9,-1);ctx.lineTo(len-5,0);ctx.lineTo(len-9,1);ctx.lineTo(len-6,5.2);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='rgba(190,236,255,.9)';ctx.beginPath();ctx.arc(len-18,2.6,1.2,0,6.29);ctx.fill();
  ctx.restore();
}
function drawWeaponMuzzleFx(a,recoil,id,t){
  const r=clamp(recoil,0,1);
  if(r<=0.02)return;
  const flash=clamp(r*1.55,0,1);
  ctx.save();ctx.translate(a.muzzleX,a.muzzleY);ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
  if(id==='beam'){
    const cols=['rgba(143,247,228,.95)','rgba(244,255,251,.95)','rgba(214,184,255,.75)','rgba(255,214,234,.7)'];
    for(let i=0;i<4;i++){
      ctx.strokeStyle=cols[i];ctx.lineWidth=(i<2?3.6:1.8)*flash;
      const len=(i===0?34:i===1?25:18)*(0.65+0.35*flash),ang=(i-1.5)*0.16;
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(ang)*len,Math.sin(ang)*len);ctx.stroke();
    }
    ctx.fillStyle='rgba(244,255,251,'+(0.85*flash)+')';
    ctx.beginPath();ctx.moveTo(9+8*flash,0);ctx.lineTo(1,-5*flash);ctx.lineTo(3,0);ctx.lineTo(1,5*flash);ctx.closePath();ctx.fill();
  }else if(id==='harpoon'){
    const len=20+14*flash;
    ctx.fillStyle='rgba(154,219,255,'+(0.85*flash)+')';
    ctx.beginPath();ctx.moveTo(len,0);ctx.lineTo(2,-7*flash);ctx.lineTo(7,0);ctx.lineTo(2,7*flash);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(232,248,255,'+(0.85*flash)+')';ctx.lineWidth=2.2;
    ctx.beginPath();ctx.moveTo(3,-9*flash);ctx.lineTo(13,0);ctx.lineTo(3,9*flash);ctx.stroke();
  }else{
    for(let k=-1;k<=1;k++){
      const ang=k*0.33,len=(15+(k===0?7:0))*flash+5;
      ctx.strokeStyle='rgba(255,196,96,'+(0.9*flash)+')';ctx.lineWidth=3.2;
      ctx.beginPath();ctx.moveTo(1,0);ctx.lineTo(Math.cos(ang)*len,Math.sin(ang)*len);ctx.stroke();
      ctx.fillStyle='rgba(255,246,214,'+(0.95*flash)+')';
      ctx.beginPath();ctx.arc(Math.cos(ang)*len*0.72,Math.sin(ang)*len*0.72,2.1*flash,0,6.29);ctx.fill();
    }
  }
  ctx.restore();
}
function drawWeaponMount(t,charge){
  if(!player)return;
  const id=isWeaponId(weaponId)?weaponId:'repeater';
  const recoil=weaponRecoilAmount(id);
  const a=weaponAnchorLocal(id,recoil);
  ctx.save();
  /* Compact saddle-flank transform shared with weaponAnchorWorld. */
  ctx.translate(MOUNT_VISUAL_OFFSET_X,MOUNT_VISUAL_OFFSET_Y);
  ctx.scale(MOUNT_VISUAL_SCALE,MOUNT_VISUAL_SCALE);
  if(id==='beam')drawBeamMount(a,recoil,charge,t);
  else if(id==='harpoon')drawHarpoonMount(a,recoil,t);
  else drawRepeaterMount(a,recoil,t);
  drawWeaponMuzzleFx(a,recoil,id,t);
  ctx.restore();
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
  const mobile=isMobileVisual();
  const vpMobile=isViewportMobile();
  ctx.save();
  /* world pitch first, then mirror: moving down-left aims the nose down-left */
  const pFace=player.facing<0?-1:1;
  ctx.translate(x,y);ctx.rotate(pFace*(player.pitch||0));
  ctx.scale(pFace*(vpMobile?1.20:1),vpMobile?1.20:1);
  const blink=player.invuln>0&&player.dashTimer<=0&&Math.floor(t*13)%2===0;
  ctx.globalAlpha=vpMobile&&typeof elapsed!=='undefined'&&elapsed<1.2?1:(blink?(vpMobile?0.75:0.42):1);
  if(loaded){
    const n=14,iw=img.naturalWidth,ih=img.naturalHeight,sw=iw/n,dw=boxW/n+1.6;
    const phase=typeof player.swimPhase==='number'?player.swimPhase:0;
    for(let i=0;i<n;i++){
      const u=i/(n-1); // 0 = tail (left), 1 = head (right)
      const amp=(1-u)*(1-u);
      const oy=Math.sin(phase-u*4.4)*((mobile?0.6:1.5)+(mobile?4.2:8)*amp)*spdF;
      ctx.drawImage(img,i*sw,0,sw+1,ih,-boxW/2+i*(boxW/n),-boxH/2+oy,dw,boxH);
    }
  }else{
    drawFallbackShark(h,t,mobile);
  }
  drawWeaponMount(t,player.charge||0);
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
function drawShots(cam,t){
  const pulse=0.5+0.5*Math.sin(t*18);
  for(const s of playerShots){
    const x=s.x-cam,y=s.y;
    if(x<-140||x>viewWidth+140)continue;
    const dir=s.dir||1,w=s.weapon||'repeater',r=s.radius||7;
    const spd=Math.hypot(s.vx||0,s.vy||0)||1,ux=(s.vx||0)/spd||dir,uy=(s.vy||0)/spd,shotAng=Math.atan2(uy,ux);
    ctx.save();
    if(w==='beam'){
      const len=54*r/12;
      ctx.translate(x,y);ctx.rotate(shotAng);
      ctx.globalCompositeOperation='lighter';
      const g=ctx.createLinearGradient(-len,0,10,0);
      g.addColorStop(0,'rgba(143,247,228,0)');g.addColorStop(.55,s.color||'#8ff7e4');g.addColorStop(1,s.core||'#f4fffb');
      ctx.strokeStyle=g;ctx.lineWidth=r*1.4;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(-len,0);ctx.lineTo(0,0);ctx.stroke();
      ctx.strokeStyle=s.core||'#f4fffb';ctx.lineWidth=Math.max(2,r*0.45);
      ctx.beginPath();ctx.moveTo(-len*0.65,0);ctx.lineTo(0,0);ctx.stroke();
      const glow=ctx.createRadialGradient(0,0,0,0,0,r*1.8);
      glow.addColorStop(0,'rgba(244,255,251,.95)');glow.addColorStop(.4,s.color||'#8ff7e4');glow.addColorStop(1,'rgba(143,247,228,0)');
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,r*1.8,0,6.29);ctx.fill();
    }else if(w==='harpoon'){
      const len=44;
      ctx.translate(x,y);ctx.rotate(shotAng);
      ctx.strokeStyle='rgba(130,207,255,.45)';ctx.lineWidth=r*1.4;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(-len-14,0);ctx.lineTo(6,0);ctx.stroke();
      ctx.strokeStyle=s.color||'#82cfff';ctx.lineWidth=Math.max(3,r*0.55);
      ctx.beginPath();ctx.moveTo(-len,0);ctx.lineTo(8,0);ctx.stroke();
      ctx.fillStyle=s.core||'#eaf8ff';ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(4,-r*0.8);ctx.lineTo(4,r*0.8);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(234,248,255,.9)';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(-len,0);ctx.lineTo(-len-10,-8);ctx.moveTo(-len,0);ctx.lineTo(-len-10,8);ctx.stroke();
    }else{
      ctx.globalCompositeOperation='lighter';
      ctx.strokeStyle='rgba(255,179,71,.4)';ctx.lineWidth=r*0.9;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(x-ux*26,y-uy*26);ctx.lineTo(x-ux*4,y-uy*4);ctx.stroke();
      const g=ctx.createRadialGradient(x,y,0,x,y,r*2.1);
      g.addColorStop(0,s.core||'#fff3cf');g.addColorStop(.42,s.color||'#ffb347');g.addColorStop(1,'rgba(255,179,71,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r*2.1,0,6.29);ctx.fill();
      ctx.save();ctx.translate(x,y);ctx.rotate(shotAng);
      ctx.fillStyle='rgba(255,255,245,.95)';ctx.beginPath();ctx.ellipse(0,0,r*0.55,r*0.95,0,0,6.29);ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  for(const s of enemyShots){
    const x=s.x-cam,y=s.y;
    if(x<-100||x>viewWidth+100)continue;
    const r=s.radius||13;
    ctx.save();ctx.globalCompositeOperation='lighter';
    const g=ctx.createRadialGradient(x,y,0,x,y,r*1.7);
    g.addColorStop(0,s.core||'#fff7d6');g.addColorStop(.35,s.color||'#ffd166');g.addColorStop(.7,'rgba(255,209,102,.45)');g.addColorStop(1,'rgba(255,209,102,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r*1.7,0,6.29);ctx.fill();
    ctx.strokeStyle='rgba(255,247,214,'+(0.55+0.35*pulse)+')';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(x,y,r*(0.85+0.18*pulse),0,6.29);ctx.stroke();
    ctx.fillStyle=s.core||'#fff7d6';ctx.beginPath();ctx.arc(x,y,r*0.48,0,6.29);ctx.fill();
    ctx.restore();
  }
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
  const noShake=shakeSuppressed();
  const shx=!noShake&&shake?(Math.random()-0.5)*shake:0,shy=!noShake&&shake?(Math.random()-0.5)*shake:0;
  ctx.translate(shx,shy);
  const worldImg=worldImgs[route.theme||route.meta.theme];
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
  drawCurrents(camX,t);
  drawAmbientFish(camX,t); // harmless koi/anchovies behind obstacles and hero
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
  drawShots(camX,t);
  drawScanFx(camX,t);
  if(!worldLoaded){ // procedural pine/seaweed foreground only in fallback; painted worlds carry their own depth
    const bSeg=620,b0=Math.floor(camX*1.18/bSeg)-1,bN=Math.ceil(viewWidth/bSeg)+3;
    for(let i=b0;i<b0+bN;i++){const x=i*bSeg-camX*1.18+hash(i*9.1)*220;if(x>-380&&x<viewWidth+80&&hash(i*3.7)>0.35)drawBranch(x,-16,150+hash(i*2)*90,1,i*2.2);}
    const fSeg=470,f0=Math.floor(camX*1.12/fSeg)-1,fN=Math.ceil(viewWidth/fSeg)+3;
    for(let i=f0;i<f0+fN;i++){const x=i*fSeg-camX*1.12+hash(i*6.3)*260;if(x>-50&&x<viewWidth+50&&hash(i*8.9)>0.45)drawSeaweed(x,H+4,1.5,i*2.9,'rgba(24,52,44,.75)');}
  }
  // storm rain
  if(route.theme==='storm'){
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
/* ---------- campaign map UI ---------- */
function levelByNum(n){return LEVELS[clamp(n|0,1,LEVELS.length)-1];}
function mapChapterCount(){return Math.max(1,Math.ceil(LEVELS.length/MAP_PAGE_SIZE));}
function updateMapPager(){
  const pager=$('mapPager');if(!pager)return;
  if(!CAMPAIGN){pager.hidden=true;pager.style.display='none';return;}
  mapChapter=clamp(mapChapter,1,mapChapterCount());
  pager.hidden=false;pager.style.display='flex';
  const from=(mapChapter-1)*MAP_PAGE_SIZE+1,to=Math.min(LEVELS.length,mapChapter*MAP_PAGE_SIZE);
  const label=$('mapChapterLabel');if(label)label.textContent='Глава '+mapChapter+' из '+mapChapterCount()+' · уровни '+from+'–'+to;
  const prev=$('mapPrevBtn'),next=$('mapNextBtn');
  if(prev){prev.disabled=mapChapter<=1;prev.setAttribute('aria-disabled',prev.disabled?'true':'false');}
  if(next){next.disabled=mapChapter>=mapChapterCount();next.setAttribute('aria-disabled',next.disabled?'true':'false');}
  const map=$('campaignMap');
  if(map){
    map.setAttribute('aria-label','Уровни кампании: '+LEVELS.length+' уровней, глава '+mapChapter+' из '+mapChapterCount()+', уровни '+from+'–'+to);
    const points=LEVELS.slice(from-1,to).map(lv=>[lv.map[0]*10,lv.map[1]*2.8]);
    const d=points.map(([x,y],i)=>{
      if(i===0)return 'M'+x+','+y;
      const [px,py]=points[i-1],mx=(px+x)/2,my=(py+y)/2;
      if(px===x){const bend=px+58;return 'C'+bend+','+py+' '+bend+','+y+' '+x+','+y;}
      return 'C'+mx+','+py+' '+mx+','+y+' '+x+','+y;
    }).join(' ');
    map.querySelectorAll('.map-chart path').forEach(path=>path.setAttribute('d',d));
    const acts=map.querySelector('.map-acts');
    if(acts)acts.classList.add('hidden');
  }
}
function setMapChapter(n){mapChapter=clamp(n|0,1,mapChapterCount());updateCampaignUI();}
function renderMapNodes(){
  const map=$('campaignMap');if(!map)return;
  document.querySelectorAll('.camp-node').forEach(node=>{
    const n=+node.getAttribute('data-level');
    node.style.display=Math.ceil(n/MAP_PAGE_SIZE)===mapChapter?'':'none';
    const unlocked=isLevelUnlocked(n);
    const done=campaign.completed>=n;
    const current=n===currentLevelNum()&&campaign.completed<LEVELS.length;
    node.classList.toggle('completed',done);
    node.classList.toggle('current',current);
    node.classList.toggle('locked',!unlocked);
    node.classList.toggle('selected',n===selectedLevelNum);
    node.setAttribute('aria-disabled',unlocked?'false':'true');
    const lv=levelByNum(n);
    node.setAttribute('aria-label',unlocked?
      ('Уровень '+n+': '+lv.name+(done?', пройден':current?', текущий':'')):
      ('Уровень '+n+': '+lv.name+', закрыт. Сначала пройдите уровень '+(n-1)+'.'));
    const st=node.querySelector('.node-state');
    if(st)st.textContent=done?'✓':(!unlocked?'🔒':'●');
  });
  updateMapPager();
}
function updateCampaignUI(){
  const prog=$('campaignProgress');
  if(prog)prog.textContent=campaign.completed>=LEVELS.length?
    'Кампания завершена: все '+LEVELS.length+' уровня пройдены.':
    'Пройдено уровней: '+campaign.completed+' из '+LEVELS.length+' · открыт уровень '+currentLevelNum();
  const lv=levelByNum(selectedLevelNum);
  const locked=!isLevelUnlocked(lv.num);
  const tt=$('levelBriefTitle');if(tt)tt.textContent='Уровень '+lv.num+': '+lv.name;
  const bt=$('levelBriefText');
  if(bt)bt.textContent=locked?
    ('🔒 Закрыто. Сначала пройдите уровень '+(lv.num-1)+' «'+LEVELS[lv.num-2].name+'». '+lv.brief):lv.brief;
  const bm=$('levelBriefMeta');
  if(bm)bm.textContent=THEMES[lv.theme].name+' · длина пути '+lv.length+' · враги: '+lv.enemyPattern;
  const bb=$('levelBest');
  if(bb){const b=bests[lv.id];bb.textContent=b?('Рекорд уровня: '+b.score+' очков · '+fmtTime(b.time)+' · '+b.talismans+' талисманов'):'Рекорд уровня: —';}
  const start=$('startBtn');
  if(start){
    start.disabled=locked;
    start.textContent=locked?'Уровень закрыт':'В путь — к маяку';
    start.setAttribute('aria-disabled',locked?'true':'false');
  }
  renderMapNodes();
}
function refreshBestLabels(){updateCampaignUI();} /* legacy name kept for internal callers */
function selectLevel(num){
  selectedLevelNum=clamp(num|0,1,LEVELS.length);
  const lv=levelByNum(selectedLevelNum);
  if(isLevelUnlocked(lv.num)){
    routeId=lv.id;
    buildPreview();
  }
  syncCards();
  if(!isLevelUnlocked(lv.num))announce('Уровень '+lv.num+' закрыт. Сначала пройдите уровень '+(lv.num-1)+'.');
  else announce('Выбран уровень '+lv.num+': '+lv.name);
}
function equipHero(id){
  if(!isHeroUnlocked(id)){
    const h=HEROES[id];
    const note=$('heroLockNote');
    if(note&&h)note.textContent='🔒 '+h.name+': '+h.unlockText+'. Пока героя можно только посмотреть.';
    if(h)announce(h.name+' пока закрыт: '+h.unlockText);
    return false;
  }
  heroId=id;store.set(EQUIPPED_HERO_KEY,id);
  const note=$('heroLockNote');if(note)note.textContent='';
  if(screen==='menu'||screen==='select')resetPlayer();
  return true;
}
function updateSelectSummary(){
  const lv=levelByNum(selectedLevelNum);
  const locked=!isLevelUnlocked(lv.num);
  const sel=$('selectSummary');if(!sel)return;
  sel.textContent=locked?
    (HEROES[heroId].name+' · уровень '+lv.num+' закрыт'):
    (HEROES[heroId].name+' · уровень '+lv.num+' «'+lv.name+'»');
  $('abilityLabel').textContent=HEROES[heroId].abilityLabel;
  $('abilityLabelDesktop').textContent=HEROES[heroId].abilityLabel;
  const b=locked?null:bests[lv.id];
  sel.textContent+=b?(' · рекорд '+b.score):' · рекорд пока пуст';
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
  if(name==='playing')pauseMenuMusic();
  else{pauseMusic();syncMenuMusic();}
  syncHomeRotation();
  if(name==='select'){loadHeroCards();resetWeaponShopSelection();}
  if(name==='playing'){lastTs=performance.now();updateHUD(true);}
  if(name==='won'||name==='lost')clearInputs();
  if(name!=='playing'&&screens[name]){
    const firstFocus={menu:'playBtn',select:'startBtn',settings:'volumeRange',paused:'resumeBtn',won:'nextBtn',lost:'nextBtn'};
    let target=firstFocus[name]?$(firstFocus[name]):null;
    const scrEl=$(screens[name]);
    if(scrEl&&(!target||target.classList.contains('hidden')||target.disabled)){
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
let pendingUnlockMsgs=[];
let offeredHeroes=[],currentHeroOffer=null;
function showNextHeroOffer(){
  const dialog=$('heroOffer'),id=offeredHeroes.shift();
  if(!id||!dialog||typeof dialog.showModal!=='function')return;
  currentHeroOffer=id;
  const h=HEROES[id];
  $('offerHeroName').textContent=h.name;
  $('offerHeroAbility').textContent=h.abilityLabel;
  $('offerHeroKeep').textContent='Оставить: '+HEROES[heroId].name;
  const image=$('offerHeroImage');
  image.hidden=true;image.removeAttribute('src');
  readyArt(makeArt(heroPortraitSrc(h))).then(src=>{
    if(currentHeroOffer===id&&src){image.src=src;image.hidden=false;}
  });
  clearInputs();
  if(!dialog.open)dialog.showModal();
  $('offerHeroSelect').focus();
}
function respondHeroOffer(accept){
  const dialog=$('heroOffer'),id=currentHeroOffer;
  if(!dialog?.open||!id)return;
  if(accept&&equipHero(id)){
    heroPage=Object.keys(HEROES).indexOf(id);
    syncCards();
    announce('Теперь выбран воин '+HEROES[id].name+'.');
  }
  playSound('click');
  if(offeredHeroes.length){showNextHeroOffer();return;}
  currentHeroOffer=null;dialog.close();$('nextBtn')?.focus();
}
$('offerHeroSelect')?.addEventListener('click',()=>respondHeroOffer(true));
$('offerHeroKeep')?.addEventListener('click',()=>respondHeroOffer(false));
$('heroOffer')?.addEventListener('cancel',e=>{e.preventDefault();respondHeroOffer(false);});
function startGame(){
  /* On the campaign map, start must follow the SELECTED level: reject a locked
     selection even if the (disabled) start button is activated programmatically,
     instead of falling through to the previously allowed routeId. */
  if(screen==='select'){
    const selLv=levelByNum(selectedLevelNum);
    if(!selLv||!isLevelUnlocked(selLv.num)){announce('Уровень '+selLv.num+' закрыт. Сначала пройдите уровень '+(selLv.num-1)+'.');updateCampaignUI();return;}
    routeId=selLv.id;
  }
  const lv=LEVEL_BY_ID[routeId];
  if(!lv||!isLevelUnlocked(lv.num)){announce('Уровень закрыт. Сначала пройдите предыдущий уровень.');updateCampaignUI();return;}
  if(!isHeroUnlocked(heroId)){heroId='genzo';}
  const view=prepareRouteArt(lv,heroId);
  if(!imgLoaded(view[0])||!imgLoaded(view[1])){
    if(bootLoading)return;
    const before=screen;
    loadArtGate(view,'Загружаем уровень',()=>{if(screen===before)startGame();});
    return;
  }
  loadAmbientArt();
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
  /* Campaign advances ONLY on an actual win, only forward, never on replay. */
  pendingUnlockMsgs=[];offeredHeroes=[];
  const wonNum=LEVEL_BY_ID[routeId].num;
  if(wonNum===campaign.completed+1){ /* strictly the next level; replays never advance */
    const before=campaign.completed;
    campaign.completed=wonNum;
    saveCampaign();
    offeredHeroes=Object.keys(HEROES).filter(id=>{
      const h=HEROES[id];
      return h.unlockLevel>before&&h.unlockLevel<=campaign.completed&&!(SHOWCASE&&h.showcaseUnlock);
    });
    if(offeredHeroes.length)pendingUnlockMsgs.push('Новые воины: '+offeredHeroes.map(id=>HEROES[id].name).join(', ')+'.');
    if(campaign.completed>=LEVELS.length)pendingUnlockMsgs.push(CAMPAIGN?'Кампания завершена: все '+LEVELS.length+' маяков зажжены!':'Кампания завершена: все три маяка зажжены!');
  }
  /* Successful run: credit only the newly improved collection delta for this route. */
  const reward=creditRunLights(true,player.collected,routeId);
  lastRunReward={credited:reward.credited,balance:reward.balance};
  burst(route.beacon.x,route.beacon.y,42,'#ffd166','spark',320);
  burst(player.x,player.y,30,'#9fe8d8','spark',240);
  populateEnd(true,sc);
  showScreen('won');
  refreshBestLabels();
  announce('Маяк зажжён. Победа.'+(pendingUnlockMsgs.length?' '+pendingUnlockMsgs.join(' '):''));
  if(offeredHeroes.length)showNextHeroOffer();
}
function computeScoreWithFinish(){
  const sc=computeScore(); // screen still 'playing' here; add finish/time bonus directly
  const normals=player.collected-player.caches;
  return normals*100+player.caches*250+player.breaks*150+Math.max(0,Math.round((route.meta.par-elapsed)*8))+player.hp*150;
}
function defeat(){
  if(screen!=='playing')return;
  /* A lost run never credits lights or raises the route's collected best. */
  const noReward=creditRunLights(false,player.collected,routeId);
  lastRunReward={credited:0,balance:noReward.balance};
  populateEnd(false,computeScore());
  showScreen('lost');
  announce('Не удалось довезти фонарь. Можно продолжить с контрольного фонаря.');
}
function populateEnd(won,sc){
  endMode=won?'won':'lost';
  const isFinal=won&&LEVEL_BY_ID[routeId]&&LEVEL_BY_ID[routeId].num>=LEVELS.length;
  $('endEyebrow').textContent=isFinal?'Кампания завершена':(won?'Маяк зажжён':'Путь прерван');
  $('endTitle').textContent=isFinal?'Все маяки зажжены':(won?'Сигнал дошёл':'Не удалось в этот раз');
  let endTxt=won?
    'Вы довезли сигнальный фонарь до маяка по уровню «'+route.meta.name+'».':
    'Акула устала, но контрольные фонари помнят путь. Продолжите с последнего зажжённого фонаря.';
  if(won&&pendingUnlockMsgs.length)endTxt+=' '+pendingUnlockMsgs.join(' ');
  if(isFinal)endTxt+=' Путь от Тихой пристани до Последнего маяка пройден целиком!';
  const credited=won?Math.max(0,lastRunReward.credited|0):0;
  const balance=shop.balance;
  if(won)endTxt+=' Начислено огоньков: '+credited+'. Баланс: '+formatEmbers(balance)+'.';
  $('endText').textContent=endTxt;
  $('resTime').textContent=fmtTime(elapsed);
  $('resTalismans').textContent=player.collected+' / '+route.total;
  $('resScore').textContent=sc;
  const creditedEl=$('resCredited');if(creditedEl)creditedEl.textContent=(won?'+':'')+credited;
  const balanceEl=$('resBalance');if(balanceEl)balanceEl.textContent=String(balance);
  const b=bests[routeId];
  $('resBest').textContent=b?(b.score+' · '+fmtTime(b.time)):'—';
  const next=$('nextBtn');
  if(won){
    next.textContent=isFinal?'К карте кампании':(route.meta.next?'Следующий уровень':'К карте кампании');
  }else{
    next.textContent='Продолжить с фонаря';
  }
  next.classList.remove('hidden');
}
function respawnAtCheckpoint(){
  player.hp=HEROES[heroId].maxHp;
  player.x=respawn.x;player.y=respawn.y;
  player.vx=120;player.vy=0;player.facing=1;player.invuln=1.6;player.dashTimer=0;player.cooldown=0;player.airborne=false;
  snapCamera();
  showScreen('playing');playMusic();playSound('click');updateHUD(true);
}

/* ---------- home splash rotation (known cover/portrait pairs only) ---------- */
const SPLASHES=['harbor-dawn','lighthouse','storm','market','volcano','reef','arch','grass','moon','snow'];
let splashIndex=0,splashToken=0;
const SPLASH_INTERVAL_MS=7000;
let homeRotateTimer=null;
function stopHomeRotation(){if(homeRotateTimer!==null){clearTimeout(homeRotateTimer);homeRotateTimer=null;}}
function scheduleHomeRotation(){
  stopHomeRotation();
  if(screen!=='menu'||document.hidden||bootLoading)return;
  homeRotateTimer=setTimeout(()=>{
    homeRotateTimer=null;
    if(screen!=='menu'||document.hidden||bootLoading)return;
    applySplash(splashIndex+1,true);
    scheduleHomeRotation();
  },SPLASH_INTERVAL_MS);
}
function syncHomeRotation(){
  if(screen==='menu'&&!document.hidden)scheduleHomeRotation();
  else stopHomeRotation();
}
function applySplash(idx,silent){
  const home=$('screen-home');if(!home)return;
  splashIndex=((idx%SPLASHES.length)+SPLASHES.length)%SPLASHES.length;
  const id=SPLASHES[splashIndex];
  const cover='assets/expansion/covers/cover-'+id+'.webp';
  const portrait='assets/expansion/covers/portrait-'+id+'.webp';
  const cnt=$('splashCount');if(cnt)cnt.textContent=(splashIndex+1)+' / '+SPLASHES.length;
  const token=++splashToken;
  const setVar=(name,val)=>{try{if(home.style&&home.style.setProperty)home.style.setProperty(name,'url("'+val+'")');}catch(e){}};
  const [name,src]=viewportArt.matches?['--splash-portrait',portrait]:['--splash-cover',cover];
  const im=makeArt(src,url=>{if(token===splashToken)setVar(name,url);});
  if(!silent)announce('Фон меню '+(splashIndex+1)+' из '+SPLASHES.length);
  return im;
}
function cycleSplash(dir){applySplash(splashIndex+dir);scheduleHomeRotation();}

/* ---------- wiring ---------- */
function clickBtn(id,fn){$(id).addEventListener('click',()=>{ensureAudio();playSound('click');fn();});}
if($('splashPrevBtn'))clickBtn('splashPrevBtn',()=>cycleSplash(-1));
if($('splashNextBtn'))clickBtn('splashNextBtn',()=>cycleSplash(1));
clickBtn('startBtn',()=>startGame());
clickBtn('playBtn',()=>{selectedLevelNum=isLevelUnlocked(selectedLevelNum)?selectedLevelNum:currentLevelNum();routeId=levelByNum(selectedLevelNum).id;mapChapter=Math.ceil(selectedLevelNum/MAP_PAGE_SIZE);syncCards();buildPreview();showScreen('select');});
if($('mapPrevBtn'))clickBtn('mapPrevBtn',()=>setMapChapter(mapChapter-1));
if($('mapNextBtn'))clickBtn('mapNextBtn',()=>setMapChapter(mapChapter+1));
/* campaign map nodes: built once, keyboard-accessible buttons */
(function buildMapNodes(){
  const map=$('campaignMap');if(!map)return;
  LEVELS.forEach(lv=>{
    const b=document.createElement('button');
    b.type='button';b.className='camp-node';b.setAttribute('data-level',String(lv.num));
    /* Node centers sit inside the chart's inner margin (--map-inset-x: 14px wide,
       17px portrait) so edge nodes never clip; fractions match the SVG path
       points (60/1000 .. 930/1000), which is inset by the same margin. */
    b.style.left='calc(var(--map-inset-x, 14px) + (100% - 2 * var(--map-inset-x, 14px)) * '+(lv.map[0]/100)+')';
    b.style.top=lv.map[1]+'%';
    b.innerHTML='<span class="node-num">'+lv.num+'</span><span class="node-state">●</span>';
    b.addEventListener('click',()=>{
      ensureAudio();playSound('click');
      selectLevel(lv.num);
    });
    map.appendChild(b);
  });
})();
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
  if(route.meta.next&&isLevelUnlocked(LEVEL_BY_ID[route.meta.next].num)){
    routeId=route.meta.next;selectedLevelNum=LEVEL_BY_ID[routeId].num;syncCards();startGame();
  }else{
    selectedLevelNum=LEVEL_BY_ID[routeId].num;mapChapter=Math.ceil(selectedLevelNum/MAP_PAGE_SIZE);buildPreview();syncCards();showScreen('select');
  }
});
document.querySelectorAll('[data-back]').forEach(el=>el.addEventListener('click',()=>{ensureAudio();playSound('click');goHome();}));
function backFromSettings(){
  playSound('click');
  if(settingsReturn==='paused'){showScreen('paused');}
  else goHome();
}
function syncCards(){
  if(!isHeroUnlocked(heroId))heroId='genzo';
  document.querySelectorAll('.hero-card').forEach((c,i)=>{
    const id=c.getAttribute('data-hero');
    const unlocked=isHeroUnlocked(id);
    const on=unlocked&&id===heroId;
    c.classList.toggle('selected',on);c.setAttribute('aria-pressed',on?'true':'false');
    c.classList.toggle('locked',!unlocked);
    c.setAttribute('aria-disabled',unlocked?'false':'true');
    if(!unlocked)c.setAttribute('aria-label',HEROES[id].name+', закрыт: '+HEROES[id].unlockText);
    else c.removeAttribute('aria-label');
    if(i===heroPage)c.classList.add('pager-active');
  });
  pagerApply();
  if(screen==='select')loadHeroCards();
  updateCampaignUI();
  updateSelectSummary();
}
document.querySelectorAll('.hero-card').forEach((c,i)=>c.addEventListener('click',()=>{
  ensureAudio();playSound('click');
  const id=c.getAttribute('data-hero');
  heroPage=i; /* viewing a locked page is allowed; equipping is not */
  if(equipHero(id)){syncCards();}
  else{syncCards();}
}));
/* ---------- phone portrait hero pager (desktop keeps the 3-up crew row) ----------
   Turning pages may VIEW a locked hero, but only an unlocked hero is equipped. */
let heroPage=Object.keys(HEROES).indexOf(heroId);
const pagerSuppress={hero:0};
function prefersReducedMotion(){try{return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}catch(e){return false;}}
function pagerApply(){
  document.querySelectorAll('.hero-card').forEach((c,i)=>c.classList.toggle('pager-active',i===heroPage));
  const hc=$('heroPagerCount');if(hc)hc.textContent=(heroPage+1)+' / '+(document.querySelectorAll('.hero-card').length||Object.keys(HEROES).length);
}
const heroBook=()=>document.querySelector('.cards.heroes');
let foldState=null;
function disposeFold(){
  if(!foldState)return;
  foldState.el.remove();foldState.under.remove();foldState=null;
}
function drawPageFold(dir,amount){
  const box=heroBook();
  if(!box||!viewportArt.matches||prefersReducedMotion())return null;
  if(foldState?.dir!==dir)disposeFold();
  if(!foldState){
    const from=box.querySelector('.hero-card.pager-active');
    if(!from)return null;
    const sheet=document.createElement('span');
    sheet.className='folio-leaf';
    sheet.setAttribute('aria-hidden','true');
    sheet.inert=true;
    sheet.classList.toggle('folio-backward',dir<0);
    const front=from.cloneNode(true);
    front.classList.remove('hero-card','pager-active');
    front.classList.add('folio-front');
    front.tabIndex=-1;
    const back=document.createElement('span');back.className='folio-verso';
    back.textContent='Прилив · свиток путника';
    const cards=[...box.querySelectorAll('.hero-card')];
    const to=cards[(heroPage+dir+cards.length)%cards.length];
    const under=to.cloneNode(true);
    under.classList.remove('hero-card','pager-active');
    under.classList.add('folio-under');
    under.setAttribute('aria-hidden','true');under.tabIndex=-1;under.inert=true;
    const art=under.querySelector('img[data-art]');
    if(art&&!art.src)readyArt(makeArt(art.getAttribute('data-art'))).then(url=>{if(url)art.src=url;});
    sheet.append(front,back);box.append(under,sheet);
    foldState={el:sheet,under,dir,amount:0};
  }
  foldState.amount=amount;
  foldState.el.style.setProperty('--fold-angle',(-dir*amount*164)+'deg');
  foldState.el.style.setProperty('--fold-light',String(Math.sin(Math.PI*amount)));
  return foldState;
}
function turnPage(kind,dir){
  if(kind!=='hero'||foldState?.settling)return;
  const order=Object.keys(HEROES);
  const old=heroBook()?.querySelector('.hero-card.pager-active');
  const restoreFocus=old===document.activeElement;
  const page=drawPageFold(dir,foldState?.dir===dir?foldState.amount:0);
  heroPage=(heroPage+dir+order.length)%order.length;
  if(isHeroUnlocked(order[heroPage]))equipHero(order[heroPage]);
  syncCards();
  if(restoreFocus)heroBook()?.querySelector('.hero-card.pager-active')?.focus({preventScroll:true});
  if(page){
    page.settling=true;
    page.under.hidden=true;
    page.el.classList.add('folio-settle');
    void page.el.offsetWidth;
    drawPageFold(dir,1);
    setTimeout(()=>{if(foldState===page)disposeFold();},410);
  }
}

function bindPagerButton(id,kind,dir){
  const b=$(id);if(!b||!b.addEventListener)return;
  b.addEventListener('click',()=>{ensureAudio();playSound('click');turnPage(kind,dir);});
}
bindPagerButton('heroPrevBtn','hero',-1);
bindPagerButton('heroNextBtn','hero',1);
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
    if(horiz&&!foldState?.settling)drawPageFold(dx<0?1:-1,Math.min(.33,Math.abs(dx)/Math.max(1,box.clientWidth)));
  });
  function swipeEnd(e){
    if(pid===null||pid===undefined||!e||e.pointerId!==pid)return;
    const dx=typeof e.clientX==='number'?e.clientX-sx:0;
    const dy=typeof e.clientY==='number'?e.clientY-sy:0;
    const fire=horiz&&Math.abs(dx)>=44&&Math.abs(dx)>Math.abs(dy)*1.2;
    pid=null;horiz=false;
    if(fire){pagerSuppress[kind]=Date.now()+450;turnPage(kind,dx<0?1:-1);}
    else if(!foldState?.settling)disposeFold();
  }
  box.addEventListener('pointerup',swipeEnd);
  box.addEventListener('pointercancel',()=>{pid=null;horiz=false;if(!foldState?.settling)disposeFold();});
  box.addEventListener('click',e=>{
    if(pagerSuppress[kind]&&Date.now()<pagerSuppress[kind]){
      pagerSuppress[kind]=0;
      if(e){if(e.preventDefault)e.preventDefault();if(e.stopPropagation)e.stopPropagation();}
    }
  },true);
}
bindPagerSwipe(heroBook(),'hero');
const heroKeys=e=>{
  if(!viewportArt.matches||(e.key!=='ArrowLeft'&&e.key!=='ArrowRight'))return;
  e.preventDefault();e.stopPropagation();
  turnPage('hero',e.key==='ArrowRight'?1:-1);
};
heroBook()?.addEventListener('keydown',heroKeys);
$('heroPrevBtn')?.parentElement?.addEventListener('keydown',heroKeys);


/* pre-game weapon shop: selector, wallet, catalog and explicit purchase button */
function weaponOptionLabel(id){
  const w=WEAPONS[id];
  return w.name+' — '+weaponCostLabel(id)+' · '+weaponStatusLabel(id);
}
function syncWeaponCatalog(){
  const list=$('weaponCatalog');if(!list)return;
  WEAPON_SHOP_ORDER.forEach((id,i)=>{
    let li=list.children[i];
    if(!li||li.getAttribute('data-weapon')!==id){li=document.createElement('li');li.className='weapon-item';li.setAttribute('data-weapon',id);li.innerHTML='<span class="weapon-item-name"></span><span class="weapon-item-cost"></span><span class="weapon-item-state"></span>';list.appendChild(li);}
    const w=WEAPONS[id],owned=isWeaponOwned(id),equipped=owned&&id===weaponId;
    const nameEl=li.querySelector('.weapon-item-name'),costEl=li.querySelector('.weapon-item-cost'),stateEl=li.querySelector('.weapon-item-state');
    if(nameEl)nameEl.textContent=w.name;
    if(costEl)costEl.textContent=weaponCostLabel(id);
    if(stateEl)stateEl.textContent=equipped?'экипировано':(owned?'куплено':'не куплено');
    li.classList.toggle('owned',owned);li.classList.toggle('equipped',equipped);
    li.classList.toggle('pending',id===pendingWeaponId&&!equipped);
    li.setAttribute('aria-label',w.name+': '+weaponCostLabel(id)+', '+(equipped?'экипировано':(owned?'куплено':'не куплено')));
  });
}
function setWeaponShopMessage(text){const el=$('weaponShopMsg');if(el)el.textContent=text||'';}
function syncWeaponUI(resetPending){
  const sel=$('weaponSelect');if(!sel)return;
  if(resetPending===true||!isWeaponId(pendingWeaponId))pendingWeaponId=weaponId;
  Array.prototype.forEach.call(sel.options,opt=>{if(isWeaponId(opt.value))opt.textContent=weaponOptionLabel(opt.value);});
  if(sel.value!==pendingWeaponId)sel.value=pendingWeaponId;
  const w=WEAPONS[pendingWeaponId]||WEAPONS.repeater;
  const desc=$('weaponDesc');
  if(desc)desc.textContent=w.short+'. '+w.desc+' Цена: '+weaponCostLabel(pendingWeaponId)+'. '+weaponStatusLabel(pendingWeaponId)+'.';
  const bal=$('walletBalance');if(bal)bal.textContent=String(shop.balance);
  const wallet=$('weaponWallet');if(wallet)wallet.setAttribute('aria-label','Огоньки: '+formatEmbers(shop.balance));
  const btn=$('buyWeaponBtn');
  if(btn){
    const owned=isWeaponOwned(pendingWeaponId),available=shopAvailable();
    const cost=weaponCost(pendingWeaponId),canAfford=shop.balance>=cost;
    btn.disabled=!available||owned;
    btn.textContent=owned?(pendingWeaponId===weaponId?'В арсенале · экипировано':'Уже в арсенале'):('Купить «'+w.name+'» · '+formatEmbers(cost));
    btn.setAttribute('aria-disabled',btn.disabled?'true':'false');
    btn.setAttribute('aria-label',owned?('«'+w.name+'» уже в арсенале'):('Купить «'+w.name+'» за '+formatEmbers(cost)+(canAfford?'':' — недостаточно огоньков')));
    btn.classList.toggle('insufficient',!owned&&!canAfford&&available);
  }
  syncWeaponCatalog();
}
function resetWeaponShopSelection(){
  pendingWeaponId=weaponId;setWeaponShopMessage('');
  syncWeaponUI(false);
}
function onWeaponSelectChange(){
  const sel=$('weaponSelect');if(!sel)return;
  const id=sel.value;
  if(!isWeaponId(id)){sel.value=weaponId;pendingWeaponId=weaponId;syncWeaponUI(false);return;}
  if(!shopAvailable()){sel.value=weaponId;pendingWeaponId=weaponId;syncWeaponUI(false);return;}
  if(isWeaponOwned(id)){
    pendingWeaponId=id;
    if(equipWeapon(id)){
      setWeaponShopMessage('Экипировано: «'+WEAPONS[id].name+'».');
      syncWeaponUI(false);
      ensureAudio();playSound('click');
      announce('Оружие: '+WEAPONS[id].name+'. '+WEAPONS[id].short);
    }else{sel.value=weaponId;pendingWeaponId=weaponId;syncWeaponUI(false);}
  }else{
    /* Unowned selection is only the shop target; equipped weapon never changes here. */
    pendingWeaponId=id;
    const cost=weaponCost(id);
    setWeaponShopMessage(shop.balance>=cost?
      ('«'+WEAPONS[id].name+'» не куплено. Нажмите «Купить» — '+formatEmbers(cost)+'.'):
      ('«'+WEAPONS[id].name+'» не куплено: нужно '+formatEmbers(cost)+', в кошельке '+formatEmbers(shop.balance)+'.'));
    syncWeaponUI(false);
    announce(WEAPONS[id].name+' не куплено. Цена: '+formatEmbers(cost)+'. Экипировано: '+currentWeapon().name+'.');
  }
}
function buySelectedWeapon(){
  const sel=$('weaponSelect');
  const id=sel&&isWeaponId(sel.value)?sel.value:pendingWeaponId;
  if(!isWeaponId(id))return {ok:false,reason:'unknown',weapon:id,balance:shop.balance};
  const res=buyWeapon(id);
  if(!res.ok){
    if(res.reason==='insufficient'){
      setWeaponShopMessage('Недостаточно огоньков: «'+WEAPONS[id].name+'» стоит '+formatEmbers(res.cost)+', в кошельке '+formatEmbers(shop.balance)+'.');
      announce('Недостаточно огоньков. Нужно '+formatEmbers(res.cost)+'.');
    }else if(res.reason==='owned'){setWeaponShopMessage('«'+WEAPONS[id].name+'» уже в арсенале.');}
    else if(res.reason==='unavailable'){setWeaponShopMessage('Лавка доступна только между уровнями.');}
    syncWeaponUI(false);
    return res;
  }
  pendingWeaponId=id;
  /* Equip strictly through the existing select change event after purchase succeeded. */
  if(sel){sel.value=id;sel.dispatchEvent(new Event('change',{bubbles:true}));}
  const w=WEAPONS[id];
  setWeaponShopMessage('Куплено: «'+w.name+'» за '+formatEmbers(res.cost)+'. Экипировано. Баланс: '+formatEmbers(shop.balance)+'.');
  syncWeaponUI(false);
  ensureAudio();playSound('click');
  announce('Куплено и экипировано: '+w.name+'. Потрачено '+formatEmbers(res.cost)+'. Баланс: '+formatEmbers(shop.balance)+'.');
  return res;
}
function buyWeaponById(id){
  const sel=$('weaponSelect');
  if(sel&&isWeaponId(id)){sel.value=id;pendingWeaponId=id;syncWeaponUI(false);}
  return buySelectedWeapon();
}
function initWeaponShop(){
  const sel=$('weaponSelect');if(!sel)return;
  sel.innerHTML='';
  WEAPON_SHOP_ORDER.forEach(id=>{const o=document.createElement('option');o.value=id;o.textContent=weaponOptionLabel(id);sel.appendChild(o);});
  const cat=$('weaponCatalog');if(cat)cat.innerHTML='';
  syncWeaponCatalog();
  sel.addEventListener('change',onWeaponSelectChange);
  const buy=$('buyWeaponBtn');if(buy)buy.addEventListener('click',()=>{ensureAudio();playSound('click');buySelectedWeapon();});
  syncWeaponUI(false);
}
initWeaponShop();

/* settings UI */
function syncSettingsUI(){
  $('volumeRange').value=settings.volume;
  $('volumeValue').textContent=settings.volume+'%';
  $('muteCheck').checked=settings.muted;
  const mm=$('menuMusicCheck');if(mm)mm.checked=settings.menuMusic!==false;
}
$('volumeRange').addEventListener('input',e=>{ensureAudio();settings.volume=+e.target.value;settings.muted=false;$('muteCheck').checked=false;saveSettings();syncSettingsUI();});
$('muteCheck').addEventListener('change',e=>{ensureAudio();settings.muted=e.target.checked;saveSettings();syncSettingsUI();});
if($('menuMusicCheck'))$('menuMusicCheck').addEventListener('change',e=>{ensureAudio();settings.menuMusic=!!e.target.checked;saveSettings();syncSettingsUI();syncMusicForState();});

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
  const dprCap=bodyIsTouch()?1.6:2; /* touch GPUs render at most 1.6x; desktop stays 2x */
  const dpr=clamp(window.devicePixelRatio||1,1,dprCap);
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
const MAX_FRAME_DT=0.08; /* cap real catch-up per animation frame on slow devices */
const MAX_PHYSICS_STEP=1/30; /* larger frames are subdivided so physics/collision never tunnel */
lastTs=performance.now();
function frame(ts){
  requestAnimationFrame(frame);
  const t=ts/1000;
  let dt=(ts-lastTs)/1000;lastTs=ts;
  if(document.hidden)dt=0; /* never advance while hidden; resume resets the clock too */
  dt=clamp(dt,0,MAX_FRAME_DT);
  if(screen==='playing'&&player){
    let remaining=dt,stepT=t-dt;
    while(remaining>1e-9){
      const step=Math.min(remaining,MAX_PHYSICS_STEP);
      stepT+=step;
      updatePlayer(step,stepT);
      updateParticlesAndFx(step);
      if(screen!=='playing')break;
      remaining-=step;
    }
    camX=clamp(lerp(camX,player.x-viewWidth*camFrac(),1-Math.exp(-5*dt)),0,maxCamX());
    updateHUD(false);
  }else if(screen==='paused'||screen==='won'||screen==='lost'||!previewMode){
    // frozen world behind pause/settings/end sheets; keep rendering (won/lost stay read-only, no attract drift)
  }else{
    // menu attract drift over the preview route
    const span=Math.max(1,route.length-viewWidth);
    camX=(Math.sin(t*0.045)*0.5+0.5)*span*0.85;
    if(player){player.x=camX+clamp(viewWidth*0.30,120,330);player.y=WATER+128+Math.sin(t*1.3)*16;player.vx=140;player.vy=Math.cos(t*1.3)*40;updatePlayerVisual(dt);}
    updateParticles(dt*0.4);
  }
  render(t);
}
let painterPromise=null;
function preparePaintedLoader(){
  const gate=$('assetLoading'),art=gate?.querySelector('.painted-dive');
  if(!art||!('clientWidth' in art))return Promise.resolve(false);
  if(painterPromise)return painterPromise;
  const targets=[
    ['loaderWater','loader-water','jpg'],
    ['loaderSharkClosed','loader-shark-closed','png'],
    ['loaderSharkOpen','loader-shark-open','png']
  ];
  let safePack=null;
  function fallbackArt(name){
    if(!safePack)safePack=new Promise(resolve=>{
      const tag=document.createElement('script');
      const finish=()=>{clearTimeout(timer);resolve(window.tidePaintedLoader||{});};
      const timer=setTimeout(()=>{tag.remove();finish();},4000);
      tag.src='loader-art-safe.js?v=004';tag.onload=tag.onerror=finish;
      document.head.appendChild(tag);
    });
    return safePack.then(pack=>pack[name]||'');
  }
  function load(el,src,max){
    if(!el||!src)return Promise.resolve(false);
    return new Promise(resolve=>{
      let done=false;
      const finish=ok=>{if(done)return;done=true;clearTimeout(timer);el.onload=el.onerror=null;resolve(ok);};
      const timer=setTimeout(()=>finish(false),max);
      el.onload=()=>finish(el.naturalWidth>0);el.onerror=()=>finish(false);
      el.src=src;
      if(el.complete&&el.naturalWidth)finish(true);
    });
  }
  const task=Promise.all(targets.map(async ([id,file,ext])=>{
    const el=$(id);
    if(forceCompatArt){
      return await load(el,await fallbackArt(file),2400)
        || await load(el,'assets/loader/'+file+'.webp',1800);
    }
    return await load(el,'assets/loader/'+file+'.webp',1800)
      || await load(el,await fallbackArt(file),2200);
  })).then(painted=>{
    if(painted[0])art.classList.add('painted-water-ready');
    if(painted[1])art.classList.add('painted-subject-ready');
    if(painted[2])art.classList.add('painted-mouth-ready');
    if(!painted.every(Boolean))painterPromise=null;
    return painted[1]&&painted[2];
  });
  painterPromise=task;return task;
}
let bootLoading=false;
function loadHeroCards(){
  document.querySelectorAll(viewportArt.matches?'.hero-card.pager-active img[data-art]':'img[data-art]').forEach(card=>{
    if(!card.src){
      const im=makeArt(card.getAttribute('data-art'));
      readyArt(im).then(url=>{if(url)card.src=url;});
    }
  });
}
function loadMapArt(){
  const target=$('campaignMap');
  const [key,src]=viewportArt.matches?['--map-art-mobile','assets/campaign-chart-mobile.webp']:['--map-art','assets/campaign-chart.webp'];
  return makeArt(src,url=>target.style.setProperty(key,'url("'+url+'")'));
}
async function loadArtGate(images,title,onReady,retry){
  if(bootLoading)return;
  bootLoading=true;
  const renderStarted=performance.now();
  const painted=preparePaintedLoader();
  const gate=$('assetLoading'),meter=$('assetProgress'),count=$('assetProgressText'),message=$('assetLoadNote'),retryBtn=$('assetRetry');
  gate.hidden=false; $('stage').inert=true;
  gate.classList.remove('tide-ready','tide-error');
  void gate.offsetWidth;
  $('assetLoadTitle').textContent=title;
  retryBtn.hidden=true;message.textContent='Готовим иллюстрации для игры…'; 
  let done=0; const total=images.length;
  meter.max=total;meter.value=0;count.textContent='0 / '+total;
  const results=await Promise.all(images.map(im=>readyArt(im).then(url=>{
    if(url){meter.value=++done;count.textContent=done+' / '+total;}
    return !!url;
  })));
  if(!results.every(Boolean)){
    bootLoading=false;
    gate.classList.add('tide-error');
    message.textContent='Не все картинки загрузились. Проверьте соединение и попробуйте ещё раз.';
    retryBtn.hidden=false;retryBtn.onclick=retry||(()=>startGame());retryBtn.focus();return;
  }
  // Only a short finish after verified completion, not a fake loading timer.
  if(!prefersReducedMotion()&&!document.hidden){
    if(retry===bootArt){
      const timeLeft=Math.max(0,900-(performance.now()-renderStarted));
      if(timeLeft)await new Promise(resolve=>setTimeout(resolve,timeLeft));
      await Promise.race([painted,new Promise(resolve=>setTimeout(resolve,300))]);
    }
    const shark=gate.querySelector('.tide-approach');
    if(shark)gate.style.setProperty('--tide-start-transform',getComputedStyle(shark).transform);
    gate.classList.add('tide-ready');
    await new Promise(resolve=>setTimeout(resolve,370));
  }
  bootLoading=false;
  gate.hidden=true;$('stage').inert=false;onReady();syncHomeRotation();
}
function bootArt(){
  const cover=applySplash(0,true);
  const map=loadMapArt();
  const needed=prepareRouteArt(LEVEL_BY_ID.l1,'genzo');
  loadArtGate([cover,map,...needed],'Погружение',()=>{
    $('playBtn').focus({preventScroll:true});
  },bootArt);
}
viewportArt.addEventListener('change',()=>{if(!bootLoading){loadMapArt();if(screen==='menu')applySplash(splashIndex,true);}});
resize();
syncSettingsUI();
syncCards();
refreshBestLabels();
goHome();
bootArt();
requestAnimationFrame(frame);
