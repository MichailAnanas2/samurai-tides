'use strict';
(async()=>{
  const showError=(message)=>{const el=document.createElement('p');el.id='startup-error';el.textContent=message;document.body.append(el);};
  try{
    const b=window.bridge;
    if(!b)throw Error('Playgama Bridge unavailable');
    await b.initialize();
    const ns='samuraiTidesReleaseV006:campaignV1:';
    const keys=['settings','best','weapon','shopV1','campaignV1','equippedHeroV1'].map(s=>ns+s);
    const values=await b.storage.get(keys);
    // Some Bridge backends automatically decode JSON-looking strings to objects.
    // Keep the game-facing cache consistently string-typed (or null).
    const mem=Object.fromEntries(keys.map((k,i)=>{
      const v=values[i];
      return [k,v==null?null:(typeof v==='string'?v:JSON.stringify(v))];
    }));
    let dirty=new Map(),scheduled=false,write=Promise.resolve();
    const flush=()=>{
      scheduled=false;if(!dirty.size)return write;
      const batch=Array.from(dirty.entries());dirty.clear();
      write=write.then(()=>b.storage.set(batch.map(x=>x[0]),batch.map(x=>x[1]))).catch(err=>{
        console.warn('Bridge save failed',err);
        for(const [k,v] of batch)if(mem[k]===v&&!dirty.has(k))dirty.set(k,v);
      });
      return write;
    };
    let paused=b.platform.isPaused===true,enabled=b.platform.isAudioEnabled!==false,ad=false,ready=false;
    const api={
      lang:b.platform.language==='ru'?'ru':'en',
      touch:['mobile','tablet'].includes(b.device.type),
      store:{get(k){return mem[k]??null;},set(k,v){if(mem[k]===v)return;mem[k]=v;dirty.set(k,v);if(!scheduled){scheduled=true;queueMicrotask(flush);}},flush},
      paused:()=>paused||ad,
      silent:()=>paused||ad||!enabled||document.hidden,
      progress(percent){if(!ready)b.setGameLoadingProgress(percent);},
      ready(){if(!ready){ready=true;b.setGameLoadingProgress(100);b.platform.sendMessage('game_ready');}},
      message(name){b.platform.sendMessage(name);},
      event(name,data){try{b.analytics.send(name,data);}catch(e){console.warn('Analytics',e);}},
      interstitial(placement){if(b.advertisement.isInterstitialSupported){try{b.advertisement.showInterstitial(placement);}catch(e){console.warn('Interstitial',e);}}},
      onStateChange:null
    };
    const changed=()=>{
      document.body.classList.toggle('host-paused',api.paused());
      if(api.onStateChange)api.onStateChange();
    };
    b.platform.on(b.EVENT_NAME.PAUSE_STATE_CHANGED,v=>{paused=v;changed();});
    b.platform.on(b.EVENT_NAME.AUDIO_STATE_CHANGED,v=>{enabled=v;changed();});
    b.advertisement.on(b.EVENT_NAME.INTERSTITIAL_STATE_CHANGED,v=>{ad=v==='loading'||v==='opened';changed();});
    window.SamuraiPlatform=api;
    document.documentElement.lang=api.lang;
    document.body.classList.toggle('touch',api.touch);
    // Game resources are not requested or attached until SDK initialization completes.
    await Promise.all(['style.css','ui-v5.css'].map(src=>new Promise((resolve,reject)=>{const l=document.createElement('link');l.rel='stylesheet';l.href=src;l.onload=resolve;l.onerror=reject;document.head.append(l);})));
    document.body.append(document.getElementById('game-template-'+api.lang).content.cloneNode(true));
    document.getElementById('game-template-en').remove();document.getElementById('game-template-ru').remove();
    for(const src of [api.lang==='en'?'campaign-data-en.js':'campaign-data.js','weapon-art.js',api.lang==='en'?'game-en.js':'game.js',api.lang==='en'?'ui-v5-en.js':'ui-v5.js']){
      await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.body.append(s);});
    }
    changed();
    window.addEventListener('pagehide',()=>flush());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
    document.addEventListener('contextmenu',e=>{if(e.target.closest?.('#stage'))e.preventDefault();});
    for(const ev of ['pointerdown','click','keydown'])document.addEventListener(ev,e=>{if(api.paused()&&e.target.closest?.('#stage,#heroOffer')){e.preventDefault();e.stopImmediatePropagation();}},true);
  }catch(e){console.error('Samurai startup:',e);showError('Unable to start the game. Please reload. / Не удалось запустить игру. Обновите страницу.');}
})();
