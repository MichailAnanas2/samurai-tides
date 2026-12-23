/* UI panels remain independent of combat; work with every entry in WEAPON_SHOP_ORDER. */
(function(){
  'use strict';
  let activeTab='map',helpPage=0;
  const helpCards=Array.from(document.querySelectorAll('#screen-help .help-grid > div'));
  function setTab(name){
    if(!['map','mission','crew','shop'].includes(name))return;
    activeTab=name;
    $('selectTitle').textContent=({map:'Карта кампании',mission:'Задание',crew:'Отряд самураев',shop:'Арсенал'})[name];
    document.querySelectorAll('[data-select-page]').forEach(el=>{el.hidden=el.dataset.selectPage!==name;el.classList.toggle('is-active',!el.hidden);});
    document.querySelectorAll('[data-select-tab]').forEach(el=>{el.setAttribute('aria-pressed',String(el.dataset.selectTab===name));});
    if(name==='crew')loadHeroCards();
    if(name==='shop')syncWeaponUI(false);
  }
  document.querySelectorAll('[data-select-tab]').forEach(el=>el.addEventListener('click',()=>{ensureAudio();playSound('click');setTab(el.dataset.selectTab);}));
  function showHelp(n){
    helpPage=clamp(n,0,helpCards.length-1);
    helpCards.forEach((card,i)=>card.hidden=i!==helpPage);
    $('helpPageCount').textContent=(helpPage+1)+' / '+helpCards.length;
    $('helpPrevBtn').disabled=helpPage===0;$('helpNextBtn').disabled=helpPage===helpCards.length-1;
  }
  clickBtn('helpPrevBtn',()=>showHelp(helpPage-1));clickBtn('helpNextBtn',()=>showHelp(helpPage+1));
  const oldShow=showScreen;
  showScreen=function(name){if(name==='select')setTab('map');if(name==='help')showHelp(0);oldShow(name);};
  let lastPreviewFrame=0;
  function renderPreview(now=performance.now()){
    const c=$('weaponPreview');if(!c)return;
    const p=c.getContext('2d');if(!p)return;
    const w=WEAPONS[pendingWeaponId]||WEAPONS[weaponId],id=w.id;
    const phase=(now%1550)/1550;
    p.clearRect(0,0,c.width,c.height);
    p.save();
    p.translate(30,c.height*.52);p.scale(1.66,1.66);
    paintWeaponArtifact(p,id,now/1000,w.chargeTime?Math.min(1,phase*2):0);
    if(phase>.45&&phase<.66)paintWeaponFlash(p,id,1-(phase-.45)/.21,now/1000);
    p.restore();
    if(phase>.45){
      p.save();p.translate(198+Math.min(174,(phase-.45)*320),c.height*.52);p.scale(1.24,1.24);
      paintWeaponProjectile(p,id,phase*2,w.radius);
      p.restore();
    }
  }
  function previewLoop(now){
    if(activeTab==='shop'&&screen==='select'&&now-lastPreviewFrame>32){renderPreview(now);lastPreviewFrame=now;}
    requestAnimationFrame(previewLoop);
  }
  requestAnimationFrame(previewLoop);
  const oldSync=syncWeaponUI;
  syncWeaponUI=function(resetPending){
    oldSync(resetPending);
    const index=WEAPON_SHOP_ORDER.indexOf(pendingWeaponId);
    $('weaponPagerCount').textContent=(index+1)+' / '+WEAPON_SHOP_ORDER.length;
    document.querySelectorAll('#weaponCatalog .weapon-item').forEach(el=>el.hidden=el.dataset.weapon!==pendingWeaponId);
    const btn=$('buyWeaponBtn');
    if(isWeaponOwned(pendingWeaponId)){
      btn.disabled=pendingWeaponId===weaponId||!shopAvailable();
      btn.textContent=pendingWeaponId===weaponId?'Экипировано':'Экипировать';
      btn.setAttribute('aria-disabled',String(btn.disabled));
      btn.setAttribute('aria-label',btn.textContent);
    }
    renderPreview();
    updateSelectSummary();
  };
  function pageWeapon(dir){
    let i=WEAPON_SHOP_ORDER.indexOf(pendingWeaponId);
    pendingWeaponId=WEAPON_SHOP_ORDER[(i+dir+WEAPON_SHOP_ORDER.length)%WEAPON_SHOP_ORDER.length];
    setWeaponShopMessage('');syncWeaponUI(false);
  }
  clickBtn('weaponPrevBtn',()=>pageWeapon(-1));clickBtn('weaponNextBtn',()=>pageWeapon(1));
  $('buyWeaponBtn').addEventListener('click',ev=>{
    if(!isWeaponOwned(pendingWeaponId))return;
    ev.stopImmediatePropagation();
    if(equipWeapon(pendingWeaponId)){ensureAudio();playSound('click');setWeaponShopMessage('Оружие экипировано.');syncWeaponUI(false);updateSelectSummary();}
  },true);
  const oldSummary=updateSelectSummary;
  updateSelectSummary=function(){oldSummary();const lv=levelByNum(selectedLevelNum);$('selectSummary').textContent=HEROES[heroId].name+' · '+lv.num+'. '+lv.name+' · '+currentWeapon().name;};
  showHelp(0);setTab('map');syncWeaponUI(false);updateSelectSummary();
})();
