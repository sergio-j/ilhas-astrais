/* Ilhas Astrais: áudio 100% sintetizado (Web Audio). Música gerativa calma + efeitos.
   Nenhum arquivo de áudio e nenhum trecho de terceiros: tudo nasce de osciladores e ruído, então não há direitos autorais.
   A música nunca se repete igual: sorteia progressões, tons, arpejos e frases, e deixa compassos de respiro. */
const Snd=(()=>{
  const KEY='ilhas-astrais-snd';
  /* ajustes finos da música (mexer aqui muda o clima, sem tocar no resto do código) */
  const TUNE={bpm:72,                       // lento = calmo
    arpDensity:[.92,.42,.58,.38,.76,.38,.58,.32], // chance de tocar em cada colcheia do compasso
    leadChance:.5,leadCooldown:[2,4],       // frase de flauta: rara
    breath:.35,                             // chance de um compasso de respiro (só base) após cada progressão
    keys:[0,5,-2,7],                        // tons: Ré, Sol, Dó, Lá (maior)
    padLevel:.016,bassLevel:.13,pluckLevel:.085,leadLevel:.055};
  const DEF={music:true,mv:.6,sfx:true,sv:.7,combat:true};
  const COMBAT=new Set(['hit','crit','skill','kill','hurt','boss']);
  const MIN_GAP={hit:60,crit:60,hurt:120,kill:60,skill:90,click:30,equip:60}; // ms entre sons iguais (cascata de golpes não vira ruído)
  const clamp01=v=>Math.min(1,Math.max(0,Number.isFinite(+v)?+v:0));
  const cfg={...DEF};
  try{
    const o=JSON.parse((typeof storage!=='undefined'&&storage.flag(KEY))||'{}'); // preferência do aparelho: fica no storage.js, fora do save e da nuvem
    for(const k of['music','sfx','combat'])if(typeof o[k]==='boolean')cfg[k]=o[k];
    for(const k of['mv','sv'])if(o[k]!==undefined)cfg[k]=clamp01(o[k]);
  }catch(e){}
  const save=()=>{try{if(typeof storage!=='undefined')storage.setFlag(KEY,JSON.stringify(cfg))}catch(e){}};
  const mtof=m=>440*Math.pow(2,(m-69)/12);
  const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  let rnd=Math.random;
  const pick=a=>a[Math.floor(rnd()*a.length)];

  /* graus em tom maior: raiz (semitons acima da tônica), qualidade da tríade */
  const CH={I:{r:0,q:[0,4,7]},IV:{r:5,q:[0,4,7]},V:{r:7,q:[0,4,7]},vi:{r:9,q:[0,3,7]},ii:{r:2,q:[0,3,7]}};
  const PROGS=[['I','V','vi','IV'],['I','IV','I','V'],['vi','IV','I','V'],['I','vi','IV','V'],['I','IV','vi','V'],['IV','I','V','vi'],['I','V','IV','V'],['I','ii','IV','V']];
  const PENT=[0,2,4,7,9]; // pentatônica maior: não tem nota que bata com os acordes acima

  function build(ctx){
    const comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-16;comp.knee.value=22;comp.ratio.value=4;comp.attack.value=.01;comp.release.value=.3;
    comp.connect(ctx.destination);
    const len=Math.floor(ctx.sampleRate*2.6),ir=ctx.createBuffer(2,len,ctx.sampleRate);
    for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<len;i++)d[i]=(rnd()*2-1)*Math.pow(1-i/len,2.6)}
    const rev=ctx.createConvolver();rev.buffer=ir;
    const revOut=ctx.createGain();revOut.gain.value=.55;rev.connect(revOut);revOut.connect(comp);
    const mus=ctx.createGain();mus.gain.value=0;mus.connect(comp);
    const musSend=ctx.createGain();musSend.gain.value=.45;mus.connect(musSend);musSend.connect(rev);
    const sx=ctx.createGain();sx.gain.value=0;sx.connect(comp);
    const sxSend=ctx.createGain();sxSend.gain.value=.16;sx.connect(sxSend);sxSend.connect(rev);
    const nb=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),nd=nb.getChannelData(0);
    for(let i=0;i<nd.length;i++)nd[i]=rnd()*2-1;

    /* ---------- vozes da música ---------- */
    function pluck(t,m,vel,dur){
      const f=mtof(m),o=ctx.createOscillator(),o2=ctx.createOscillator(),g=ctx.createGain(),g2=ctx.createGain(),lp=ctx.createBiquadFilter();
      o.type='triangle';o.frequency.value=f;o2.type='sine';o2.frequency.value=f*2;g2.gain.value=.22;
      lp.type='lowpass';lp.frequency.value=Math.min(4200,f*7);lp.Q.value=.3;
      g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(TUNE.pluckLevel*vel,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
      o.connect(lp);o2.connect(g2);g2.connect(lp);lp.connect(g);g.connect(mus);
      o.start(t);o2.start(t);o.stop(t+dur+.05);o2.stop(t+dur+.05);
    }
    function pad(t,notes,len){
      for(const m of notes)for(const det of[-5,5]){
        const o=ctx.createOscillator(),g=ctx.createGain(),lp=ctx.createBiquadFilter(),pk=TUNE.padLevel;
        o.type='triangle';o.frequency.value=mtof(m);o.detune.value=det;
        lp.type='lowpass';lp.frequency.value=1100;
        g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(pk,t+1.1);g.gain.setValueAtTime(pk,t+len-.3);g.gain.linearRampToValueAtTime(0,t+len+1.3);
        o.connect(lp);lp.connect(g);g.connect(mus);o.start(t);o.stop(t+len+1.4);
      }
    }
    function bass(t,m,vel){
      const f=mtof(m),o=ctx.createOscillator(),o2=ctx.createOscillator(),g=ctx.createGain(),g2=ctx.createGain(),lp=ctx.createBiquadFilter();
      o.type='sine';o.frequency.value=f;o2.type='sine';o2.frequency.value=f*2;g2.gain.value=.35;
      lp.type='lowpass';lp.frequency.value=600;
      g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(TUNE.bassLevel*vel,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+2.6);
      o.connect(lp);o2.connect(g2);g2.connect(lp);lp.connect(g);g.connect(mus);
      o.start(t);o2.start(t);o.stop(t+2.7);o2.stop(t+2.7);
    }
    function lead(t,m,dur,vel){ // flauta suave com vibrato que entra devagar
      const f=mtof(m),o=ctx.createOscillator(),o2=ctx.createOscillator(),g=ctx.createGain(),g2=ctx.createGain(),lfo=ctx.createOscillator(),lg=ctx.createGain();
      o.type='sine';o.frequency.value=f;o2.type='triangle';o2.frequency.value=f;g2.gain.value=.12;
      lfo.frequency.value=5;lg.gain.setValueAtTime(0,t);lg.gain.linearRampToValueAtTime(5,t+.5);
      lfo.connect(lg);lg.connect(o.detune);lg.connect(o2.detune);
      const pk=TUNE.leadLevel*vel;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(pk,t+.09);g.gain.setValueAtTime(pk,t+Math.max(.1,dur-.05));g.gain.linearRampToValueAtTime(0,t+dur+.35);
      o.connect(g);o2.connect(g2);g2.connect(g);g.connect(mus);
      o.start(t);o2.start(t);lfo.start(t);o.stop(t+dur+.4);o2.stop(t+dur+.4);lfo.stop(t+dur+.4);
    }

    /* ---------- sequenciador: colcheias, 8 por compasso ---------- */
    const E=60/TUNE.bpm/2;
    let nextT=0,step=0,bar=0,progIdx=-1,prog=PROGS[0],key=0,quiet=0,leadCool=0,chord=null,pool=[],ai=0,ad=1,dens=1,isQuiet=false;
    function newProg(){
      let i;do{i=Math.floor(rnd()*PROGS.length)}while(i===progIdx&&PROGS.length>1);
      progIdx=i;prog=PROGS[i];
      if(bar>0&&bar%16===0)key=pick(TUNE.keys.filter(k=>k!==key)); // a cada 4 progressões muda de tom
    }
    function beginBar(t){
      if(bar%4===0){newProg();if(rnd()<.06)quiet=2}
      const ch=CH[prog[bar%4]];
      const b=38+key+ch.r;                              // baixo em torno de Ré2
      chord={b,ch};
      isQuiet=quiet>0;if(isQuiet)quiet--;
      const len=E*8,v=[b+12,b+12+ch.q[1],b+12+ch.q[2]];
      if(rnd()<.5)v.push(b+24);
      pad(t,v,len);
      bass(t,b,1);if(rnd()<.35)bass(t+E*4,b+7,.6);
      const m0=60+(((b-60)%12)+12)%12;                   // pool do arpejo: oitava 4-5
      pool=[m0+ch.q[0],m0+ch.q[1],m0+ch.q[2],m0+14,m0+12+ch.q[0],m0+12+ch.q[1],m0+12+ch.q[2],m0+26].filter(m=>m<=88).sort((a,c)=>a-c);
      ai=Math.floor(rnd()*Math.ceil(pool.length/2));ad=rnd()<.6?1:-1;dens=.8+rnd()*.35;
      if(!isQuiet&&leadCool<=0&&rnd()<TUNE.leadChance){phrase(t)}else leadCool--;
      if(bar%4===3&&rnd()<TUNE.breath)quiet=Math.max(quiet,1);
    }
    function phrase(t){
      const sc=[];for(let o=0;o<2;o++)for(const p of PENT)sc.push(74+key+o*12+p);
      let idx=2+Math.floor(rnd()*5),at=rnd()<.5?0:2,prev=-1;
      const n=3+Math.floor(rnd()*3);
      for(let i=0;i<n;i++){
        const dur=pick([2,3,4]);
        if(at+dur>10)break;
        if(idx===prev)idx=Math.min(sc.length-1,Math.max(0,idx+pick([-1,1])));
        lead(t+at*E,sc[idx],dur*E,.7+rnd()*.3);
        prev=idx;at+=dur;
        idx=Math.min(sc.length-1,Math.max(0,idx+pick([-2,-1,-1,1,1,2])));
      }
      leadCool=TUNE.leadCooldown[0]+Math.floor(rnd()*(TUNE.leadCooldown[1]-TUNE.leadCooldown[0]+1));
    }
    function stepAt(t,s){
      if(isQuiet){if(s===0&&rnd()<.4)pluck(t,pool[pool.length-1],.5,2.2);return}
      if(rnd()<TUNE.arpDensity[s]*dens){
        pluck(t,pool[ai],(s===0||s===4)?1:.55+rnd()*.35,1.7);
        ai+=ad;if(ai<0||ai>=pool.length){ad=-ad;ai+=2*ad}
        if(rnd()<.2)ai=Math.floor(rnd()*pool.length);
        ai=Math.min(pool.length-1,Math.max(0,ai));
      }
    }
    function start(t0){nextT=t0;step=0;bar=0;progIdx=-1;key=0;quiet=0;leadCool=0}
    function fill(limit){
      while(nextT<limit){
        if(step===0)beginBar(nextT);
        stepAt(nextT,step);
        nextT+=E;step++;if(step>=8){step=0;bar++}
      }
    }

    /* ---------- efeitos ---------- */
    function tone(t,type,f0,f1,dur,vol,att=.004){
      const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);
      if(f1!==f0)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
      g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
      o.connect(g);g.connect(sx);o.start(t);o.stop(t+dur+.03);
    }
    function noise(t,dur,vol,ft,freq,q){
      const s=ctx.createBufferSource();s.buffer=nb;const f=ctx.createBiquadFilter();f.type=ft;f.frequency.value=freq;f.Q.value=q||1;
      const g=ctx.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
      s.connect(f);f.connect(g);g.connect(sx);s.start(t,rnd()*.5);s.stop(t+dur+.02);
    }
    const bell=(t,m,vol,dur=.9)=>{const f=mtof(m);tone(t,'sine',f,f,dur,vol,.006);tone(t,'sine',f*2.01,f*2.01,dur*.6,vol*.3,.006)};
    const fx={
      hit(t){noise(t,.07,.2,'bandpass',1500+rnd()*600,1.1);tone(t,'sine',150*(.92+rnd()*.16),65,.09,.22)},
      crit(t){fx.hit(t);tone(t,'triangle',1100,1650,.14,.08);tone(t+.04,'triangle',1650,2200,.12,.05)},
      skill(t){tone(t,'sine',260,820,.24,.11,.03);[1318,1760,2093].forEach((f,i)=>tone(t+.05+i*.05,'triangle',f,f,.25,.045))},
      kill(t){tone(t,'sine',560,210,.16,.11);noise(t,.08,.06,'lowpass',2200)},
      boss(t){tone(t,'triangle',146,110,.9,.14,.03);[74,78,81,86].forEach((m,i)=>bell(t+.1+i*.1,m,.1,1.1))},
      hurt(t){tone(t,'sine',130,60,.13,.2);noise(t,.09,.09,'lowpass',600)},
      click(t){tone(t,'triangle',820,560,.035,.045)},
      claim(t){bell(t,76,.1,.7);bell(t+.09,83,.1,.9)},
      pull(t,r){const n=2+Math.min(5,Math.max(0,r|0)),vol=.07+.012*Math.min(5,Math.max(0,r|0)),sc=[74,76,78,81,83,86,88];
        for(let i=0;i<n;i++)bell(t+i*.075,sc[i%sc.length]+(i>=sc.length?12:0),vol,.8+i*.04);
        if((r|0)>=4)tone(t+n*.075,'triangle',2637,2637,.5,.04)},
      lvl(t){[74,78,81,86,88].forEach((m,i)=>bell(t+i*.08,m,.09,.9))},
      stage(t){[74,81,86].forEach((m,i)=>bell(t+i*.1,m,.09,.9))},
      equip(t){noise(t,.04,.1,'highpass',3500);tone(t,'triangle',1500,1100,.05,.07)}
    };
    return{mus,sx,start,fill,nextT:()=>nextT,sfx:(n,t,a)=>{if(fx[n])fx[n](t,a)},names:Object.keys(fx)};
  }

  /* ---------- controle em tempo de execução ---------- */
  let ctx=null,eng=null,timer=null,unlocked=false;
  const last={};
  function gains(){
    if(!eng)return;
    const t=ctx.currentTime;
    eng.mus.gain.setTargetAtTime(cfg.music?cfg.mv:0,t,.35);
    eng.sx.gain.setTargetAtTime(cfg.sfx?cfg.sv:0,t,.05);
    loop();
  }
  function loop(){
    const want=!!(eng&&cfg.music&&cfg.mv>0&&ctx.state==='running');
    if(want&&!timer){eng.start(ctx.currentTime+.25);timer=setInterval(()=>{if(eng.nextT()<ctx.currentTime-1)eng.start(ctx.currentTime+.1); // voltou de uma pausa longa: recomeça agora, sem "recuperar" compassos
      eng.fill(ctx.currentTime+.6)},150)}
    else if(!want&&timer){clearInterval(timer);timer=null}
  }
  function ensure(){
    if(ctx)return true;
    if(!unlocked)return false;
    try{ctx=new(window.AudioContext||window.webkitAudioContext)();eng=build(ctx);ctx.onstatechange=()=>{gains()};gains();return true}
    catch(e){ctx=null;eng=null;return false}
  }
  function unlock(){
    unlocked=true;
    if(!ensure())return;
    if(ctx.state==='suspended')ctx.resume().then(gains).catch(()=>{});
  }
  function set(k,v){
    if(!(k in DEF))return;
    cfg[k]=typeof DEF[k]==='boolean'?!!v:clamp01(v);
    save();gains();
  }
  function play(name,a){
    if(!ctx||ctx.state!=='running'||!cfg.sfx||cfg.sv<=0)return;
    if(COMBAT.has(name)&&!cfg.combat)return;
    const now=performance.now(),gap=MIN_GAP[name]||0;
    if(gap&&now-(last[name]||0)<gap)return;
    last[name]=now;
    eng.sfx(name,ctx.currentTime+.005,a);
  }
  async function renderMusic(sec,seed){ // para medir sem alto-falante
    const prev=rnd;rnd=mulberry(seed||1);
    const oc=new OfflineAudioContext(2,Math.floor(44100*sec),44100),e=build(oc);
    e.mus.gain.value=1;e.start(.05);e.fill(sec);
    rnd=prev;
    return oc.startRendering();
  }
  async function renderSfx(name,a){
    const prev=rnd;rnd=mulberry(7);
    const oc=new OfflineAudioContext(2,44100*2,44100),e=build(oc);
    e.sx.gain.value=1;e.sfx(name,.01,a);rnd=prev;
    return oc.startRendering();
  }
  if(typeof document!=='undefined'){
    const gesture=()=>{if(!ctx||ctx.state!=='running')unlock()};
    for(const ev of['pointerdown','keydown','touchend'])document.addEventListener(ev,gesture,{passive:true});
    document.addEventListener('visibilitychange',()=>{ // em segundo plano: silêncio e bateria
      if(!ctx)return;
      if(document.hidden)ctx.suspend().catch(()=>{});else if(unlocked)ctx.resume().catch(()=>{});
    });
    document.addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('button,[data-go],[data-tab]'))play('click')},true);
  }
  return{cfg,set,play,unlock,renderMusic,renderSfx,names:()=>eng?eng.names:[],isOn:()=>!!ctx&&ctx.state==='running'};
})();
