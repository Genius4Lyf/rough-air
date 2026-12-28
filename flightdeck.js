// Rough Air simulator: starting a flight, controls, co-pilot prompts and signals, call-outs, warnings and the dashboard around the flight model in jet.js
// and the cockpit in cockpit.js. game.js hands over what it needs through RA.makeSim.
(function(){
const RA=window.RA,{clamp,lerp,smooth,angDiff,DEG,School,PLACES,WEATHER,BEGIN,AC}=RA,NM2=926; // map units in a nautical mile
RA.makeSim=function(X){
  const{$,S,snd,save,esc,coarse,inp}=X,fmt=n=>Math.round(n).toLocaleString('en-US'),touchy=()=>document.body.classList.contains('touch');
  const C=Object.assign({level:'new',begin:'full',place:'lagos',weather:'calm',weight:'mid',fail:'none'},S.sim||{});
  const WEIGHT={light:[54000,'Light'],mid:[63000,'Medium'],heavy:[74000,'Heavy']},FAIL={none:'Nothing',v1:'Engine quits on the runway',climb:'Engine quits in the climb',both:'Both engines quit'};
  let s=null,crew=null,keys={},T0={},said={},tip=null,drag=null,holds={},banner='',lastTask='',alertsOff=0,tour=0,tourT=0,helpOn=true,over=0,ex=null,watch=false,F={},run=null,sig=null,sigT=0,sigL=0,hands=null,ended=false,flown=0,pad={x:0,y:0,id:null,t:null},hand=false,spOn=false; // hand: the mouse was last on the hand controls, so the co-pilot words things for it
  // ex: the exercise being flown, null for a free flight. F: the settings of this flight
  const guided=()=>C.level==='new',back=()=>S.back==null?(guided()?!!S.inv:true):!!S.back; // back: pulling (arrow down) raises the nose
  const small=()=>!!(RA.Phone&&RA.Phone.on); // a phone: shorter words where a computer has room for long ones
  const keep=()=>{S.sim={...C};save()};
  const pit=()=>X.view().pit;
  // ---------------------------------------------------------------- put me back, change the wind, break something: the pause screen's instructor panel
  function reposition(nm){put=nm?{begin:'final',nm}:{begin:F.begin==='circuit'?'circuit':'full',nm:null};X.start()}
  function instructor(){const el=$('pS');el.hidden=false;const row=(t,l)=>`<div><h3>${t}</h3><div class="pk">${l.map(b=>`<button type="button" data-k="${b[0]}">${b[1]}</button>`).join('')}</div></div>`;
    el.innerHTML=row('Put me',[['p8','8 miles out'],['p4','4 miles out'],['p0','On the runway']])+row('Wind',[['w0','None'],['w12','12 knots across'],['w28','28 knots across'],['wt','Tailwind']])+(guided()?'':row('Break something',[['e0','Engine 1'],['e1','Engine 2'],['ef','Fix it all']]))+row('Settings',[['sk',small()?back()?'Drag down for nose up':'Drag up for nose up':back()?'Down arrow raises the nose':'Up arrow raises the nose'],['ss',S.snd?'Sound on':'Sound off'],['sv',S.voice?'Voices on':'Voices off'],['sh',S.still?'No shaking':'Cockpit shakes'],['kb','List of controls']]).replace(/<\/div><\/div>$/,X.tiltRow()+'</div></div>');$('pause').classList.add('two');
    el.onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;if(k==='kb'){keysOn();return}if(k==='tl'){X.tiltPick();return}if(k==='tp'){X.tiltPow();return}if(k[0]==='s'){({sk:()=>{S.back=back()?0:1;save()},ss:X.sound,sv:()=>{S.voice^=1;snd.talk.stop();save()},sh:()=>{S.still=S.still?0:1;RA.still=S.still;save()}})[k]();chips();instructor();return}if(k[0]==='p'){reposition(+k.slice(1));return}
      if(k[0]==='w'){const h=s.nav.h/DEG;s.cfg.wind=k==='w0'?{dir:0,kt:0,gust:0}:k==='wt'?{dir:Math.round(h+540)%360,kt:10,gust:0}:{dir:Math.round(h+450)%360,kt:+k.slice(1),gust:+k.slice(1)>20?6:2};s.cfg.turb=k==='w28'?.3:k==='w0'?.01:.1;b.setAttribute('aria-pressed','true');[...b.parentNode.children].forEach(c=>c!==b&&c.setAttribute('aria-pressed','false'))}
      if(k==='e0'||k==='e1'){s.failEngine(+k[1],'flameout');b.setAttribute('aria-pressed','true')}if(k==='ef'){s.eng.forEach(q=>{q.run=true;q.n1=Math.max(q.n1,25)});s.failures={};[...b.parentNode.children].forEach(c=>c.setAttribute('aria-pressed','false'))}}}
  // ---------------------------------------------------------------- choosing a flight
  const pick=(id,list,cur,set,sub)=>{$(id).innerHTML=list.map(o=>`<button type="button" data-v="${o.id}" aria-pressed="${o.id===cur}"><b>${esc(o.name)}</b>${sub?`<span>${esc(o.note)}</span>`:''}</button>`).join('');[...$(id).children].forEach(b=>b.onclick=()=>{set(b.dataset.v);keep();setup()})};
  const setup=()=>freePage();
  function freePage(){
    if(!guided()&&C.begin==='basics')C.begin='full';pick('sB',BEGIN.filter(b=>guided()||!b.lesson),C.begin,v=>C.begin=v,1);pick('sP',PLACES,C.place,v=>C.place=v);pick('sW',WEATHER,C.weather,v=>C.weather=v);
    pick('sM',Object.keys(WEIGHT).map(k=>({id:k,name:WEIGHT[k][1]})),C.weight,v=>C.weight=v);pick('sF',Object.keys(FAIL).filter(k=>C.begin!=='final'||k==='none'||k==='climb'||k==='both').map(k=>({id:k,name:FAIL[k]})),C.fail,v=>C.fail=v);
    $('sPx').hidden=guided();const p=PLACES.find(a=>a.id===C.place),w=WEATHER.find(a=>a.id===C.weather);$('sPn').textContent=p.note;$('sWn').textContent=w.note}
  const freeCfg=()=>({...C,assist:guided(),fail:guided()?'none':C.begin==='final'&&C.fail==='v1'?'none':C.fail,mass:guided()?63000:WEIGHT[C.weight][0],crossSide:1});
  const exCfg=e=>({level:C.level,place:e.place,weather:e.weather,begin:e.begin,nm:e.nm,fail:e.fail||'none',mass:e.mass||63000,assist:guided(),crossSide:1}),cfg=()=>ex?exCfg(ex):freeCfg();
  let pvT=0;const go=(e,w)=>{clearTimeout(pvT);ex=e;watch=!!w;put=null;X.brief({kind:'S',n:0,cfg:cfg()},1)};
  const klass=RA.makeClass(X,{C,guided,keep,freePage,back,flipBack(){S.back=back()?0:1;save()},enter(){demo=true;snd.talk.stop();put=null;document.body.classList.remove('simu','guided','nohelp');for(const k of['coach','tip','warn','spc'])$(k).hidden=true;views(false);document.body.style.cursor='';if(X.view())pit().hint(null);hands=hands||new RA.Hands;X.school();setInset();api.onOpen&&api.onOpen()},home:X.home,start:go,again:()=>X.start(),free:()=>go(null,false),
    // the place behind the panel follows the exercise being read, a moment later so that browsing stays quick
    preview(e){clearTimeout(pvT);pvT=setTimeout(()=>{ex=e;watch=true;put=null;X.preview({kind:'S',n:0,cfg:cfg()})},e?260:60)}});
  let demo=false; // true while the co-pilot flies behind the panel
  const setInset=()=>{const V=X.view();if(!V)return;const w=innerWidth,h=innerHeight,on=document.body.classList.contains('simu');if(on){const d=helpOn?$('xd').offsetHeight||dashH():0;V.inset(0,d)}else if(demo||X.cur()==='simres'){if(w<=700)V.inset(0,Math.round(h*.7));else V.inset(Math.min(h<=480?480:540,h<=480?w*.62:w),0)}else V.inset(0,0);V.rects=null};
  const dashH=()=>innerWidth<=620?352:innerHeight<=480?138:innerWidth<=940?150:178;
  // one step of the flight behind the panel
  function idle(dt){if(!s)return;crew.auto=true;const c={x:0,y:0,r:0,key:true,lever:null};if(s.begin==='basics'){if(!s.ap)s.engage(true)}for(let i=0,n=Math.max(1,Math.round(dt*60));i<n&&!s.over;i++){c.y=s.ground&&s.phase==='roll'&&s.ias>s.speeds.vr||!s.ap&&!s.ground?.7:0;run.fly();if(run.stop){c.lever=0;c.brake=1}crew.step(1/60);s.step(c,1/60);run.step(1/60);s.events.length=0}return s.over||s.t>420}
  // ---------------------------------------------------------------- starting
  let put=null; // set when the player asks to be put back on the approach
  function fresh(){const c={...cfg(),...put};if(put&&put.nm&&/v1|early/.test(c.fail))c.fail='now';F=c;const L=X.land(),k=RA.simSetup(L,c);if(put&&s){k.wind=s.cfg.wind;k.turb=s.cfg.turb}const moved=!!put;put=null;s=new RA.Jet(L,k);s.tune(k.rw);s.begin=c.begin;crew=new RA.Crew(s,{begin:c.begin});if(!k.start.ground&&k.dead){s.mcp.spd=Math.round(s.speeds.up)}else if(!k.start.ground){s.setAT(true);s.mcp.spd=Math.round(s.speeds.f5);if(guided()){s.fd=true;if(c.begin==='basics')s.mcp.alt=Math.round(s.alt/100)*100}else{s.lat='HDG';s.mcp.hdg=Math.round((s.h/DEG+360)%360);s.ver='ALT';s.altHold=s.alt;s.mcp.alt=Math.round(s.alt/100)*100;s.locArm=s.gsArm=true}}else{s.mcp.hdg=Math.round((s.h/DEG+360)%360)||360;s.mcp.alt=c.begin==='circuit'?Math.round((s.nav.elev*3.281+1500)/100)*100:Math.round((s.nav.elev*3.281+3000)/100)*100;s.autobrake=-1;if(guided())s.park=true}
    const e=moved||!ex?{id:'free',name:'Free flight',goal:c.begin==='basics'?'lesson':'land'}:ex;run=new School.Run(s,crew,e,{auto:watch,ease:guided(),say:told});run.moved=moved;crew.auto=watch;if(watch)s.L.loose=true;ended=false;flown=0;return s}
  // the moment an exercise turns: somebody is on the runway, or an engine has gone before the speed to go
  function told(){run.note(run.ex.goal==='stop'?'Engine failed':'Told to go around',false);if(run.ex.goal==='around'){say('Tower: go around, I say again, go around. The runway is blocked.',6,'around');snd.tone(988,.2,.14,'sine',0,1);snd.tone(740,.3,.14,'sine',.2,1)}}
  function begin(){
    for(const k in keys)keys[k]=0;holds={};said={};T0={};banner='';lastTask='';tour=0;tourT=0;alertsOff=0;drag=null;over=0;sig=null;sigT=sigL=0;demo=false;pad.id=pad.t=null;pad.x=pad.y=0;helpOn=true;shown='';inp.thr=s.lever[0];inp.key=true;inp.x=inp.y=0;
    document.body.classList.add('simu');document.body.classList.toggle('guided',guided());const P=pit();P.view_('main');P.hint(null);P.o.range=10;P.o.fire=P.o.caution=false;P.o.mins=200;P.o.fpv=S.fpv==null?guided():!!S.fpv;hands=hands||new RA.Hands;if(RA.Hands)X.view().hands=hands;$('pause').classList.add('two');document.body.classList.remove('nohelp');$('xN').textContent=ex?ex.name:'Free flight';if(watch)$('xN').textContent+=', shown';spOn=!!spOn;chips();setInset();bas=0;basT=0;basS=null;P.onAct=act;P.showYoke=true;tipOff();
    snd.music(false);snd.chime();if(s.begin==='basics')say('You’re at '+fmt(Math.round(s.ralt/100)*100)+' feet. The plane is flying itself steadily, and it’s all yours.',5);const st=X.land().st,w=s.cfg.wind;if(s.begin!=='basics')say(`${st.from==='Lagos'?'Lagos':st.from} tower: wind ${String(Math.round(w.dir/10)*10||360).padStart(3,'0')} at ${w.kt}${w.gust?', gusting '+(w.kt+w.gust):''}. ${s.ground?`Cleared for take-off, runway ${s.nav.num==='36'||F.begin!=='full'?s.nav.num:RA.rwNum(X.land().start.h)}.`:`Cleared to land, runway ${s.nav.num}.`}`,6);keysOff();
    ord={k:'',t:0,n:0,last:-99,id:'',good:-99};if(s.ground&&!hello){hello=true;snd.say('ready')}if(s.begin!=='basics')tower((s.ground?'to':'ld')+(s.ground&&F.begin!=='circuit'?st.rwy?st.rwy[0][1]:'':s.nav.num),s.ground?'to':'ld')}
  // the tower only speaks when it has a recorded voice of its own: read out by the browser it sounded like a second robot
  let hello=false;const tower=(id,plain)=>{const t=snd.talk;if(!t.has(plain))return;snd.say(t.has(id)?id:plain,1,6)};
  // ---------------------------------------------------------------- the co-pilot teaching out loud
  // A learner hears each new step once and gets one reminder. Hand signals are spoken only when they have settled, never over anything else,
  // and further apart as the flight goes on. Once the learner has the idea, only signals they aren't already following. The signs on screen carry everything, so nothing is lost by saying less
  const CARD={'Ready to go':'power','Wheels up':'wup','Wheels down':'wdn','Small moves only':'small','You’re down':'brake','We’ve missed the runway':'missed','Go around':'full','Stop':'close'};let ord={};
  function teach(l,dt){if(!guided()||crew.auto||s.over){ord.t=0;return}const o=ord,T=snd.talk;let k=l[0],id=CARD[k]||null;
    if(s.begin==='basics'){k=id='b'+bas;if(bas>9)return}else if(crew.task==='flapup'&&l[2]==='flap'){k='fin';id='fin'}else if(crew.task==='flapdown'&&l[2]==='flap'){k='fout';id='fout'}else if(/knots$/.test(k)){k='centre';id=s.ias>25&&s.ias<65?'centre':null}
    if(id){if(k!==o.k){o.k=k;o.t=0;o.said=0}o.t+=dt;const c=o.c||(o.c={}),again=k==='fin'||k==='fout',first=k==='close'?1.6:again&&c[k]?5:.4;
      if((!o.said&&o.t>first||o.said===1&&o.t>first+14&&s.begin!=='basics'&&!/centre|small|brake|missed/.test(id))&&!(id==='small'&&(c[k]||s.ralt<220))&&!(k==='centre'&&c[k])&&!T.busy()&&snd.say(id)){o.said=(o.said||0)+1;c[k]=1;o.last=s.t}return}
    o.k='';if(!sig||s.ground||s.ralt<60&&sig!=='ease')return;if(sig!==o.sig){o.sig=sig;o.st=0}const doing={left:ctl.x<-.12,right:ctl.x>.12,up:ctl.y>.12,down:ctl.y<-.12}[sig];if(!doing||o.n<4)o.st+=dt;const gap=s.t-o.last;
    if(sig==='hold'){if(o.id&&o.st>1&&gap>2.5&&gap<14&&s.t-o.good>25&&!T.busy()&&s.ralt>300&&snd.say('hold')){o.good=o.last=s.t;o.id=''}return}
    if(o.st>(sig==='ease'?.05:o.n<4?.8:1.8)&&gap>(sig==='ease'?1.2:5+Math.min(7,o.n*.4))&&(sig!==o.id||gap>14)&&!T.busy()&&snd.say(sig)){o.last=s.t;o.id=sig;o.n++}}
  // ---------------------------------------------------------------- words on screen and out loud
  let subT=0;const say=(t,d=4,voice)=>{$('sub').innerHTML=esc(t);$('sub').classList.add('on');subT=d;if(voice)snd.say(voice)};
  const once=(k,f)=>{if(!said[k]){said[k]=1;f()}},every=(k,gap)=>{if(s.t-(T0[k]??-99)>gap){T0[k]=s.t;return true}return false};
  // ---------------------------------------------------------------- everything a hand can move. The same names are used by keys, clicks and the cockpit
  const clack=()=>snd.hit(2400,.05,.35),thud=()=>{snd.hit(170,.5,.7);snd.hit(900,.08,.3)};
  function act(id,v){
    if(!s||s.over)return;const m=s.mcp,n=v>0?1:-1;clack();
    if(id==='gear')s.setGear(s.gearSel?0:1);
    else if(id==='flap'){const t=v==null?(guided()&&crew.next!=null?crew.next:s.flapSel+(s.ground||s.ias>s.speeds.f5&&s.airT<90?-1:1)):guided()&&crew.next!=null&&Math.sign(crew.next-s.flapSel)===n?crew.next:s.flapSel+n;const c=clamp(t,0,8);if(guided()&&c<s.flapSel&&!s.ground&&s.ias<RA.manoeuvre(s.mass,AC.flaps[c])-14){say('Too slow to bring the flaps in yet',2.5);return}if(c>s.flapSel&&s.ias>AC.place[c]+2){say(`Too fast for flaps ${AC.flaps[c]}. Slow to ${AC.place[c]} knots first.`,3,'fast');return}s.setFlap(c)}
    else if(id==='speedbrake'){send('cr','speedbrake',1.4);if(v!=null&&v!==0)s.setSpd(s.spdbrk+n*.5);else if(s.spdbrk>.05)s.setSpd(0);else if(s.armed||s.ground)s.setSpd(1);else{s.armed=true;say('Speed brakes armed for landing',2)}}
    else if(id==='thrust'){bas_.push=.2;if(v)inp.thr=clamp(inp.thr+n*.08,0,1);if(s.at){s.at=false;s.atm=''}s.lever=[inp.thr,inp.thr]}
    else if(id==='trim')s.trim=clamp(s.trim+(v||1)*.25,0,15);
    else if(id==='park'){s.park=!s.park;say(s.park?'Parking brake set':'Parking brake released',2)}
    else if(id==='autobrake'){const o=s.ground&&s.phase==='roll'?[-1,0,1,2,3,4]:[0,1,2,3,4],i=o.indexOf(s.autobrake);s.autobrake=o[(i+(v<0?-1:1)+o.length)%o.length];say('Automatic brakes '+({'-1':'set for a rejected take-off',0:'off',4:'maximum'}[s.autobrake]||s.autobrake),2)}
    else if(id==='ap'){s.engage(!s.ap)}
    else if(id==='at'){s.setAT(!s.at);if(!s.at)inp.thr=s.lever[0]}
    else if(id==='n1'){s.park=false;s.pressTOGA()}
    else if(id==='lvl')s.mode('LVL');else if(id==='hdgs')s.mode('HDG');else if(id==='loc')s.mode('LOC');else if(id==='app')s.mode('APP');else if(id==='alth')s.mode('ALT');else if(id==='vsb')s.mode('VS');
    else if(/^spd/.test(id))m.spd=clamp(Math.round(m.spd)+n*(Math.abs(v)>1?10:1),100,340);
    else if(/^hdg/.test(id))m.hdg=((Math.round(m.hdg)+n*(Math.abs(v)>1?10:1)-1+360)%360)+1;
    else if(/^alt/.test(id)){m.alt=clamp(Math.round(m.alt/100)*100+n*(Math.abs(v)>1?1000:100),0,20000);if(s.ver==='ALT'&&Math.abs(m.alt-s.alt)>150&&s.ap){}}
    else if(/^vs/.test(id)){if(s.ver!=='VS')s.mode('VS');m.vs=clamp(Math.round(m.vs/100)*100+n*100,-6000,6000)}
    else if(id==='caution'){alertsOff=s.t+20;pit().o.fire=pit().o.caution=false}
    else if(id==='sw'){if(v==='cabin')s.lights.cabin^=1;else if(v==='land'||v==='strobe')s.lights[v]=!s.lights[v]}
    else if(id==='low'){pit().view_(pit().vn==='low'?'main':'stand')}
    else if(id==='yoke')say('Hold the wheel and drag it to fly',2.5)
    else if(id==='stop'){s.toga=s.at=false;s.atm='';inp.thr=0;s.lever=[0,0];s.park=false}
  }
  const MAP={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'u',ArrowDown:'d',KeyA:'rl',KeyD:'rr',KeyW:'t',KeyS:'b',PageUp:'t',PageDown:'b',KeyB:'brake',Space:'brake',KeyX:'rev',Comma:'tn',Period:'tp',Home:'tp',End:'tn'};
  const SEATS=[['main','Ahead'],['panel','Instruments'],['auto','Autopilot panel'],['stand','Thrust levers'],['over','Overhead panel'],['left','Left window'],['right','Right window']],VIEW=Object.fromEntries(SEATS.map((v,i)=>['Digit'+(i+1),v[0]]));
  function key(e,down){const k=MAP[e.code];if(k){keys[k]=down?1:0;if(/^([udlrtb]|rl|rr)$/.test(k))hand=false;if(down)e.preventDefault();return true}if(!down)return false;if(e.repeat&&!/^(KeyF|KeyV)$/.test(e.code)&&!/Bracket|Minus|Equal/.test(e.code))return true;
    if(VIEW[e.code]){if(!X.view().mode)out();pit().view_(VIEW[e.code]);views(false);return true}
    const f={KeyG:()=>act('gear'),KeyF:()=>act('flap',e.shiftKey?-1:1),KeyV:()=>act('flap',-1),Slash:()=>act('speedbrake'),KeyP:()=>act('park'),KeyT:()=>act('at'),KeyZ:()=>act('ap'),KeyO:()=>{if(guided()&&!s.ground&&!crew.auto&&run.told==null){if(s.begin!=='basics'){say('Going around. I’ll bring you back to 8 miles for another try.',3);reposition(8)}}else act('n1')},KeyJ:marker,KeyL:()=>act('app'),KeyU:()=>act('autobrake',1),KeyN:()=>{const o=pit().o;o.range={5:10,10:20,20:5}[o.range]},KeyY:()=>{pit().showYoke=!pit().showYoke},KeyC:()=>out(),KeyE:handOver,KeyH:()=>hud(!helpOn),KeyM:()=>card(!spOn),KeyI:full,KeyK:()=>keysOn(),Escape:()=>!$('vl').hidden?views(false,true):$('kb').hidden?X.pause(true):keysOff()}[e.code];if(f){f();e.preventDefault();return true}return false}
  function marker(){const o=pit().o;o.fpv=!o.fpv;S.fpv=o.fpv?1:0;save();chips()}
  // the co-pilot flies, or gives it back
  function handOver(){if(s.over)return;if(crew.auto){crew.auto=false;watch=false;run.auto=false;run.stop=false;run.note('You took over');s.engage(false);inp.thr=s.lever[0];s.wantG=null;s.hp=null;s.cb=s.bank;s.cp=s.pitch;s.land3=0;say('You have control',2.5,'youhave')}else{if(!s.eng.some(e=>e.run)){say('No engines. This one is yours.',3);return}crew.auto=true;run.note('Your co-pilot took over');s.L.loose=true;s.toga=s.ground?false:s.toga;if(!s.ground){s.engage(true);if(!s.at)s.setAT(true)}say('I have control',2.5,'ihave')}}
  // the dashboard, the speeds card, full screen
  function hud(on){helpOn=on;document.body.classList.toggle('nohelp',!on);setInset();if(!on)say('Press H to bring the dashboard back',3)}
  function card(on){spOn=on;$('spc').hidden=!on;$('bSp').setAttribute('aria-pressed',on);if(on){$('spc').innerHTML=klass.speeds(s.mass,s.flapSel);spF=s.flapSel}}let spF=-1;
  function full(){const d=document,e=d.documentElement;try{if(d.fullscreenElement||d.webkitFullscreenElement)(d.exitFullscreen||d.webkitExitFullscreen).call(d);else(e.requestFullscreen||e.webkitRequestFullscreen).call(e)}catch(x){}}
  const seats=()=>{const a=touchy()&&coarse&&innerWidth>620;if(document.body.classList.contains('apart')!==a){document.body.classList.toggle('apart',a);if(X.view())X.view().rects=null}};
  function chips(){seats();const T=touchy(),b=back(),w=(id,d,k,x)=>{$(id).querySelector(`[data-d=${d}]`).textContent=T?x:k+' '+x};w('padY','u','↑',b?'nose down':'nose up');w('padY','d','↓',b?'nose up':'nose down');w('padY','l','←','left');w('padY','r','→','right');w('padT','u','W','more');w('padT','d','S','less');$('bSn').textContent=S.snd?'Sound on':'Sound off';$('bFs').hidden=!(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen);$('bMk').setAttribute('aria-pressed',!!pit().o.fpv);eyes();card(spOn)}
  // ---------------------------------------------------------------- whose hand is where
  // The captain sits on the left: left hand on the wheel, right hand shared between the wheel and the levers. The way airlines teach it, the right hand
  // guards the thrust levers from the start of the take-off to V1, then both hands hold the wheel, and it goes back to the levers for the approach.
  // The wheels and flaps are moved by whichever pilot is not flying
  let bsy=null; // {arm, id, t}: a hand sent to a control for a moment
  const send=(arm,id,t)=>{bsy={arm,id,t}};
  function limbs(dt){const b=bas_;if(b.s!==s){b.s=s;b.flap=s.flapSel;b.gear=s.gearSel;b.app=false;b.mv=0;bsy=null}
    const pf=crew.auto?'m':'c',pm=crew.auto?'c':'m',in_={c:'cr',m:'ml'};if(s.flapSel!==b.flap){b.flap=s.flapSel;send(in_[pm],'flap',1.5)}if(s.gearSel!==b.gear){b.gear=s.gearSel;send(in_[pm],'gear',1.6)}
    if(bsy&&(bsy.t-=dt)<=0)bsy=null;const by=!crew.auto&&(pad.t!=null||keys.t||keys.b||drag&&drag.id_==='thrust'||b.push>0);b.push=Math.max(0,(b.push||0)-dt);b.mv=by?1:Math.max(0,b.mv-dt/1.2);
    if(s.ground||s.toga||s.vsFpm>600)b.app=false;else if(s.gearSel&&s.flapSel>=4)b.app=true;
    const lever=s.ground?!(s.phase==='roll'&&s.ias>=s.speeds.v1):b.app||b.mv>0,steer_=ctl.x||ctl.y||pad.id!=null;b.st=steer_?2.5:Math.max(0,(b.st||0)-dt);const idle=s.ap&&!s.ground&&!b.app&&!(b.st>0&&!crew.auto);
    const main=lever?'thrust':idle?'rest':'wheel',far=idle?'rest':'wheel',o=b.o;o.cl=pf==='c'?far:'rest';o.cr=pf==='c'?main:'rest';o.mr=pf==='m'?far:'rest';o.ml=pf==='m'?main:'rest';if(bsy)o[bsy.arm]=bsy.id;return o}
  const bas_={o:{}};
  // ---------------------------------------------------------------- hands
  const curve=v=>Math.sign(v)*Math.pow(Math.abs(v),1.4);let mv={x:0,y:0};const ctl={};
  function read(dt){
    const g=navigator.getGamepads&&[...navigator.getGamepads()].find(Boolean);let x=(keys.r?1:0)-(keys.l?1:0),y=(keys.u?1:0)-(keys.d?1:0),r=(keys.rr?1:0)-(keys.rl?1:0),k=true;if(pad.id!=null){const q=guided()?.8:1;x=curve(pad.x)*q;y=-curve(pad.y)*q;k=false}
    const tl=pad.id==null&&!x&&!y&&RA.Phone?RA.Phone.tilt():null;if(tl){x=curve(tl.x);k=false}
    let brake=keys.brake||holds.brake?1:0,rev=!!(keys.rev||holds.rev);const was=inp.thr;if(keys.t)inp.thr=Math.min(1,inp.thr+dt*.55);if(keys.b)inp.thr=Math.max(0,inp.thr-dt*.55);
    if(g){const dz=g.mapping==='standard'?.1:.04,a=v=>{v=v||0;const m=Math.abs(v);return m<dz?0:Math.sign(v)*(m-dz)/(1-dz)};if(a(g.axes[0])||a(g.axes[1])){x=a(g.axes[0]);y=-a(g.axes[1]);k=false}if(g.mapping==='standard'){r=r||a(g.axes[2]);const b=i=>g.buttons[i]&&g.buttons[i].value||0;const q=b(7)-b(6);if(q)inp.thr=clamp(inp.thr+q*dt*.7,0,1);if(b(0))brake=1;if(b(1))rev=true;const press=(i,f)=>{if(b(i)>.5){if(!holds['g'+i])f();holds['g'+i]=1}else holds['g'+i]=0};press(3,()=>act('gear'));press(4,()=>act('flap',-1));press(5,()=>act('flap',1));press(2,()=>act('speedbrake'));press(9,()=>X.pause(true));press(8,()=>out())}else{r=r||a(g.axes[2]);if(g.axes.length>3){const q=(1-g.axes[3])/2;if(T0.jy==null)T0.jy=q;if(Math.abs(q-T0.jy)>.02){T0.jy=q;inp.thr=q}}if(g.buttons[0]&&g.buttons[0].pressed)brake=1}}
    if(back())y=-y;if(tl)y=-curve(tl.y);ctl.x=x;ctl.y=y;ctl.r=r;ctl.key=k;ctl.brake=brake;ctl.rev=rev;ctl.trim=(keys.tp?1:0)-(keys.tn?1:0);ctl.pedals=false;
    const moved=Math.abs(inp.thr-was)>1e-4||keys.t||keys.b;
    if(guided()){ // beginners: the levers start the take-off, then the automatic throttle looks after speed
      if(s.ground&&s.phase==='roll'&&!s.toga&&inp.thr>.45&&!crew.auto&&run.power==null){s.park=false;s.pressTOGA();clack()}if(s.ground&&s.phase==='roll'&&s.toga&&!crew.auto&&s.t>1&&(keys.b||brake||pad.t!=null&&pad.dn))act('stop');ctl.lever=s.at||crew.auto?null:inp.thr;if(s.ground&&s.phase==='rollout')ctl.lever=0;if(s.at||crew.auto)inp.thr=s.lever[0]}
    else{if(s.at&&moved&&!crew.auto){s.at=false;s.atm='';s.ev('at',{on:false})}ctl.lever=s.at||crew.auto?null:inp.thr;if(s.at||crew.auto)inp.thr=s.lever[0]}
    if(crew.auto){ctl.x=ctl.y=0;ctl.lever=null;if(s.ground&&s.phase==='roll'&&s.ias>s.speeds.vr||!s.ap&&!s.ground)ctl.y=.7;if(run.stop){ctl.lever=0;ctl.brake=1;ctl.rev=true}}
    return ctl}
  // ---------------------------------------------------------------- looking around and touching controls
  const ndc=e=>[e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2];
  function pdown(e){if(e.pointerType==='mouse'&&!coarse&&touchy()){document.body.classList.remove('touch');chips()}else if(e.pointerType!=='mouse'){hand=false;if(document.body.classList.contains('apart')!==(touchy()&&coarse&&innerWidth>620))chips()} // returns true when the pointer is ours, false to let the flying stick have it
    if(e.target.closest('button,.scr,#kb,a,#xd'))return true;const z=X.view().ck&&pit().pick(...ndc(e));
    const id_=z&&z.userData.id;if(id_==='yoke'&&pad.id==null&&s&&!s.over){hand=true;pad.id=e.pointerId;pad.ox=e.clientX;pad.oy=e.clientY;pad.R=Math.max(60,innerHeight*.13);pad.x=pad.y=0;pad.c=false;tipOff();document.body.style.cursor='grabbing';return true}
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,z,id_,moved:0,t:performance.now()};return true}
  // the two pads: the wheel springs back when you let go, the levers stay where you leave them.
  // a thumb steers from wherever it lands. A mouse steers from the middle of the wheel, so holding it on "left" turns left
  const steer=e=>{const f=(d,z=pad.c?8:3)=>clamp(Math.sign(d)*Math.max(0,Math.abs(d)-z)/pad.R,-1,1);pad.x=f(e.clientX-pad.ox);pad.y=f(e.clientY-pad.oy)};
  {const P=$('padY'),Q=$('padT');P.addEventListener('pointerdown',e=>{if(!s||s.over||pad.id!=null)return;hand=e.pointerType==='mouse';pad.id=e.pointerId;pad.ox=e.clientX;pad.oy=e.clientY;pad.R=Math.max(40,Math.min(P.offsetWidth||200,P.offsetHeight||170)*.36);pad.x=pad.y=0;pad.c=hand;if(hand){const q=P.getBoundingClientRect();pad.ox=q.left+q.width/2;pad.oy=q.top+q.height/2;steer(e)}try{P.setPointerCapture(e.pointerId)}catch(x){}});
    Q.addEventListener('pointerdown',e=>{if(!s||s.over||pad.t!=null)return;hand=e.pointerType==='mouse';pad.mv=0;pad.t=e.pointerId;pad.ty=e.clientY;pad.t0=s.lever[0];pad.dn=false;try{Q.setPointerCapture(e.pointerId)}catch(x){}});
    addEventListener('pointermove',e=>{if(e.pointerId===pad.id)steer(e);if(e.pointerId===pad.t&&s){if(Math.abs(e.clientY-pad.ty)>5)pad.mv=1;if(pad.mv&&s.at&&guided()&&!s.ground){push(inp.thr);return}const v=clamp(pad.t0+(pad.ty-e.clientY)/((Q.offsetHeight||170)*.62),0,1);if(Math.abs(v-inp.thr)>.004||v===0){pad.dn=v<inp.thr-.02||v<.05&&pad.t0>.3;if(s.at&&!guided()){s.at=false;s.atm='';s.ev('at',{on:false})}inp.thr=v}}});
    const off=e=>{if(e.pointerId===pad.id){pad.id=null;pad.x=pad.y=0;document.body.style.cursor=''}if(e.pointerId===pad.t){if(!pad.mv&&e.type==='pointerup'&&s){const q=Q.getBoundingClientRect(),up=e.clientY<q.top+q.height/2;push(up&&guided()&&s.phase==='roll'&&!s.toga?.6:inp.thr+(up?.1:-.1))}pad.t=null;pad.dn=false}};addEventListener('pointerup',off);addEventListener('pointercancel',off)}
  // one mouse can hold only one of the two, so rolling its wheel moves the levers, even with the other hand control held
  function push(v){if(!s||s.over||crew.auto)return;const on=s.at&&guided()&&!s.ground;if(on){if(every('atmsg',14))say('The automatic throttle is holding the speed. You only need the wheel.',3.5);return}
    v=clamp(v,0,1);if(guided()&&s.phase==='roll'&&s.toga){pad.sc=v<inp.thr?(pad.sc||0)+inp.thr-v:0;if(pad.sc>.24){pad.sc=0;act('stop')}return}if(s.at&&!guided()){s.at=false;s.atm='';s.ev('at',{on:false})}inp.thr=v;bas_.push=.2}
  function pmove(e){if(drag&&e.pointerId===drag.id){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved+=Math.abs(dx)+Math.abs(dy);if(drag.moved>6&&!X.view().mode)X.view().swing(-dx*3.4/innerHeight,dy*2.4/innerHeight);else if(drag.moved>6){const P=pit(),k=1.9/innerHeight/P.look.zoom;if(drag.z&&drag.z.userData.id==='thrust'){inp.thr=clamp(inp.thr-dy/170,0,1);if(s.at&&!guided()){s.at=false;s.atm=''}else if(guided()&&s.phase!=='roll'){}}else P.turn(-dx*k,dy*k)}drag.x=e.clientX;drag.y=e.clientY;return true}
    if(e.pointerType==='mouse'&&pad.id==null&&pad.t==null&&X.view().ck&&!e.target.closest('button,.scr,#kb')){mv.e=[e.clientX,e.clientY,...ndc(e)];mv.due=1}else tipOff();return false}
  function pup(e){if(drag&&e.pointerId===drag.id){if(drag.moved<9&&drag.z){const u=drag.z.userData;if(u.act)u.act(u.side);showTip(drag.z,e.clientX,e.clientY,2.6)}drag=null;return true}return false}
  function wheel(e){if(pad.id!=null||pad.t!=null||e.target.closest&&e.target.closest('#xd')){const px=e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?400:1);if(px)push(inp.thr-clamp(px/100,-1,1)*(guided()&&s.phase==='roll'?.12:.05));return true}const d=e.deltaY<0?1:-1;if(!X.view().mode){X.view().swing(0,0,d>0?1/1.1:1.1);return true}const z=mv.e&&X.view().ck&&pit().pick(mv.e[2],mv.e[3]);if(z&&z.userData.act&&!/^(pfd|nd|eic|low|gear|park|ap|yoke)/.test(z.userData.id))z.userData.act(d*(e.shiftKey?10:1));else pit().zoomBy(d>0?1.09:1/1.09);return true}
  const tipOff=()=>{$('tip').hidden=true;tip=null;document.body.style.cursor=''};
  function showTip(z,x,y,d){const u=z.userData,t=$('tip');t.innerHTML=`<b>${esc(u.label)}</b><span>${esc(u.help||'')}</span>`;t.hidden=false;const w=t.offsetWidth||230,h=t.offsetHeight||60;t.style.left=clamp(x+16,8,innerWidth-w-8)+'px';t.style.top=clamp(y-h-14,8,innerHeight-h-8)+'px';tip=z;T0.tip=d?s.t+d:0;document.body.style.cursor=u.act?'pointer':''}
  // ---------------------------------------------------------------- the lesson
  const K=(k,t)=>touchy()?t:k,tilts=()=>!!(S.tilt&&RA.Phone&&RA.Phone.on&&RA.Phone.up),H=(k,t)=>touchy()||hand?tilts()?t.replace(/Drag the wheel (left|right)/,'Tilt the phone $1'):t:k,up=()=>tilts()?'Tilt the top of the phone towards you':H(back()?'Hold the down arrow':'Hold the up arrow',back()?'Drag the wheel down':'Drag the wheel up'),down=()=>tilts()?'Tilt the top of the phone away':H(back()?'Hold the up arrow':'Hold the down arrow',back()?'Drag the wheel up':'Drag the wheel down');
  const TOUR=[['pfd','Your main screen','Speed is on the left, height is on the right. The blue half is sky, the brown half is ground.'],['nd','Your map','You are the white triangle at the bottom. Follow the pink line.'],['eic','Engines and fuel','Both dials show how hard the engines are working. Warnings appear here too.'],[null,'Look around',K('Drag with the mouse to look around. Keys 1 to 7 jump between views, and 1 brings you back.','Drag the picture to look around. View brings you back.')],['ap','The autopilot','It can fly for you. Press E any time, or Co-pilot flies below, and I will do the flying.']];
  // the first lesson: one skill at a time, each waits until it has been done
  let bas=0,basT=0,basS=null;
  function basics(dt){const b=basS||(basS={alt:s.alt,h:s.h}),go=()=>{bas++;basT=0;basS=null;snd.tone(740,.35,.12,'sine',0,1);snd.tone(988,.5,.12,'sine',.1,1)},lv=Math.abs(s.bank)<4*DEG,dn=down();if(dt)basT+=dt;
    const L=[
      ['You’re flying','It holds steady by itself. '+K('Drag the mouse to look around, then press 1 to look ahead again.','Drag the picture to look around.'),'',()=>basT>9],
      ['Climb',up()+' and watch the ground drop away. Climb 300 feet.','pfd',()=>s.alt>b.alt+300],
      ['Now let go','The plane keeps the climb you gave it. The big number on the right of the screen is your height.','pfd',()=>basT>6],
      ['Come down',dn+' until you’re going down gently, then let go.','pfd',()=>s.vsFpm<-350&&basT>3],
      ['Level off',up()+' in short taps until your height stops changing.','pfd',()=>Math.abs(s.vsFpm)<220&&basT>2.5&&(b.k=(b.k||0)+dt)>1.6||((Math.abs(s.vsFpm)>=220)&&(b.k=0),false)],
      ['Turn left',H('Hold the left arrow','Drag the wheel left')+'. The plane banks, and the nose follows. Turn 30 degrees.','nd',()=>angDiff(b.h,s.h)>30*DEG],
      ['Let go to level the wings','It rolls upright on its own. The horizon in the window should be flat.','',()=>lv&&basT>2.5],
      ['Turn right',H('Hold the right arrow','Drag the wheel right')+' until you’ve turned back the other way.','nd',()=>angDiff(s.h,b.h)>30*DEG],
      ['The green marker','It shows where you’re really going. Keep it on the horizon to stay level, and on the runway to land there.','',()=>lv&&basT>10],
      ['Hand it over',K('Press E and I’ll take the controls. Do that any time you want a rest.','Tap Co-pilot flies and I’ll take the controls.'),'ap',()=>crew.auto||basT>20]];
    if(bas>=L.length){if(!s.over){s.over=true;s.phase='done';s.result='lesson';run.end='lesson';ended=true;say('Good flying. That’s the first lesson done.',3,'lesson');X.end(1.8)}return['Lesson done','Next, try a landing.',null]}
    const q=L[bas];if(dt&&q[3]())go();return[q[0],q[1],q[2]||null]}
  function lesson(){ // [title, text, control to light up, button label, button action]
    const S_=s.speeds,g=(s.L.route||[])[crew.k],r=s.ralt,d=crew.d||0,n=crew.next!=null?AC.flaps[crew.next]:0;
    if(s.begin==='basics'&&!(crew.auto&&bas<9))return basics(0);
    if(run.told!=null&&!crew.auto){if(run.ex.goal==='around'){if(run.power==null)return['Go around',K('Press O for','Tap')+' full power, then raise the nose.','thrust','Full power',()=>act('n1')];if(crew.task!=='gearup')return s.ralt<900?['Nose up',up()+' and climb away. I’ll look after the speed.',null]:['Climbing away','Hold it there until 1,500 feet.',null]}
      else if(s.ground)return s.lever[0]>.12?['Stop',H('Hold S to close the thrust.','Pull the thrust levers down.')+' We’re not fast enough to go.','thrust','Close the thrust',()=>act('stop')]:['Brake',K('Hold B to brake','Hold Brakes')+' and keep to the centre line.','brake','Brake','hold:brake']}
    if(crew.auto)return['I’m flying',s.ground&&s.phase==='roll'?'Watch the speed on the left screen. We lift off at '+S_.vr+' knots.':g&&g.leg!=='final'?'Sit back and look around. Take it back whenever you like.':s.phase==='rollout'?'Slowing down on the runway.':'Lining up with the runway. Watch how the speed and height come down together.',null,'Give me control',handOver];
    if(s.phase==='roll'){if(!s.toga)return['Ready to go',H('Hold W, or drag the thrust levers up.','Drag the thrust levers up.')+' I’ll hold the speed after that.','thrust','Take-off power',()=>act('n1')];
      if(s.ias<S_.vr-3)return[Math.round(s.ias)+' knots',`Stay on the white centre line with ${H('the left and right arrows','the wheel')}. We lift off at ${S_.vr}.`,'pfd'];return['Rotate',up()+' to raise the nose. Let go once the ground drops away.',null]}
    if(s.phase==='rollout')return s.gs>30?['You’re down','Keep to the centre line. '+K('Hold B to brake.','Hold the Brake button.'),null,'Brake','hold:brake']:['Nicely done','Keep braking until we stop.',null,'Brake','hold:brake'];
    const t=crew.task;if(t==='gearup')return['Wheels up','We’re climbing. '+K('Press G to raise the wheels.','Raise the wheels.'),'gear','Raise the wheels',()=>act('gear')];
    if(t==='geardown')return['Wheels down',K('Press G to lower the wheels.','Lower the wheels.')+' They also help us slow down.','gear','Lower the wheels',()=>act('gear')];
    if(t==='flapup')return[n?'Flaps '+n:'Flaps up','We’re fast enough now. '+K('Press V to bring the flaps in.','Bring the flaps in.'),'flap',n?'Flaps '+n:'Flaps up',()=>act('flap',-1)];
    if(t==='flapdown')return['Flaps '+n,K('Press F.','Lower the flaps.')+' Bigger wings let us fly slower for landing.','flap','Flaps '+n,()=>act('flap',1)];
    if(!g||g.leg==='final'){if(r<70&&s.gearPos>.9)return['Ease back',H(back()?'Tap the down arrow':'Tap the up arrow',back()?'Drag the wheel down gently':'Drag the wheel up gently')+' and let it settle onto the runway.',null];if(r<450)return['Small moves only','Aim for the wide white blocks. Keep the runway in the middle of the window.',null];
      if(s.ilsNow&&s.ilsNow.al>1200&&s.ralt>120)return['We’ve missed the runway','No harm done, it happens to everyone. '+K('Press E','Tap below')+' and I’ll bring us round for another go.',null,'Bring us round',handOver];
      const i=s.ilsNow,off=i&&Math.abs(i.loc)>1.2,hi=i&&i.gsOk&&Math.abs(i.gs)>.7;return[(d<1.5?'Nearly there':d.toFixed(0)+' miles to run'),off?`The runway is to your ${i.la>0?'left':'right'}. Turn gently towards it.`:hi?(i.gs>0?'We’re a little high. Lower the nose slightly.':'We’re a little low. Raise the nose slightly.'):(s.next<s.L.gates.length?'Fly through the rings to the runway.':'Keep the runway in the middle of the window.')+' Two white and two red lights beside it mean the height is right.',null]}
    if(crew.round)return['Yours again','Follow the pink line on the map, or let me finish the turn back to the runway.','nd','Bring us round',handOver];
    if(g.leg==='turn'||g.leg==='base')return['Turn left',H('Hold the left arrow','Drag the wheel left')+' to bank through the rings. Let go and the wings level themselves.',null];
    if(crew.p&&crew.p.d<10.5)return['Coming down','Follow the rings down towards the runway. I’m bringing the speed back.',null];
    if(s.ralt<700||s.airT<16)return['Climbing',up()+' to climb and aim for the white ring. Let go to hold your path.',null];
    if((!ex||ex.id==='whole')&&s.airT>20&&tour<TOUR.length)return TOUR[tour].slice(1).reduce((a,b)=>[...a,b],[]).concat([TOUR[tour][0]]);
    return['On course','Steer through the white rings. Nothing to change right now.',null]}
  let shown='';
  const POSE={Climb:'up','Come down':'down','Turn left':'left','Turn right':'right','Now let go':'hold','Let go to level the wings':'level',Rotate:'up','Nose up':'up','Ease back':'ease'},ARROW={up:'u',ease:'u',down:'d',left:'l',right:'r'};
  // the co-pilot's hand signal, when there is nothing else to do first
  function signal(l){
    if(!guided()||crew.auto||s.over)return null;if(s.begin==='basics')return l[0]==='Level off'?((s.wantG??s.gammaI)<-.013?'up':(s.wantG??s.gammaI)>.013?'down':'hold'):POSE[l[0]]||null;
    if(run.told!=null||s.ground||l[3]||l[2])return POSE[l[0]]||null;if(s.t-sigL<.6&&sig!=='ease')return sig;const n=School.steer(s,crew,sig);if(n!==sig)sigL=s.t;return n}
  const HOW={up:()=>up()+'.',ease:()=>up()+' gently, and let it settle.',down:()=>down()+'.',left:()=>H('Hold the left arrow','Drag the wheel left')+'.',right:()=>H('Hold the right arrow','Drag the wheel right')+'.',level:()=>tilts()?'Hold the phone level. The wings follow.':'Let go. The wings level themselves.',hold:()=>tilts()?'Hold the phone level. That’s just right.':'Let go. That’s just right.'};
  const lit=(el,c,on)=>{if(el.classList.contains(c)!==!!on)el.classList.toggle(c,!!on)};
  function coach(dt){
    if(s.begin==='basics')basics(dt);const show=guided()||crew.auto,l=show?lesson():null,was=sig;
    if(show){if(TOUR[tour]&&l[0]===TOUR[tour][1]){tourT+=dt;if(tourT>9){tour++;tourT=0}}
      if((sigT-=dt)<=0||l[0]!==coach.l){sigT=.1;coach.l=l[0];sig=signal(l)}if(sig!==was&&sig&&sig!=='hold')snd.tone(sig==='level'?520:660,.07,.05,'triangle');
      teach(l,dt);const own=sig&&!s.ground&&s.begin!=='basics'&&run.told==null&&!l[3]&&!l[2],q=own&&School.SIGNALS[sig],D=crew.d||0,T=q?q.words:l[0],x=q?HOW[sig]()+(l[0]==='Small moves only'||l[0]==='Ease back'?(sig==='ease'?'':' Aim for the wide white blocks.'):D>.6?' '+(D<1.5?'Nearly there.':Math.round(D)+' miles to run.'):''):l[1];
      const lab=l[3]||'',k=T+x+lab;if(k!==shown){shown=k;X.view().rects=null;$('cT_').textContent=T;$('cX').textContent=x;const b=$('cB_');b.hidden=!lab;b.textContent=lab;b.onclick=typeof l[4]==='function'?l[4]:null;b.dataset.hold=typeof l[4]==='string'?l[4].slice(5):''}}
    else sig=null;
    $('coach').hidden=!show||!helpOn;{const gb=s.phase==='roll'?'roll':s.ground?'out':'air';if($('gb').className!==gb)$('gb').className=gb}pit().hint(show&&helpOn&&X.view().ck?l[2]||null:null);$('bAuto').textContent=crew.auto?'Give me control':small()?'Co‑pilot flies':'Co-pilot flies';
    // light up what the hand should do, and what it is doing
    const w=ARROW[sig],tk=show&&!crew.auto?l[2]:null,c={u:ctl.y>.12!==back()&&Math.abs(ctl.y)>.12,d:ctl.y<-.12!==back()&&Math.abs(ctl.y)>.12,l:ctl.x<-.12,r:ctl.x>.12},wd=back()&&(w==='u'||w==='d')?{u:'d',d:'u'}[w]:w;
    for(const u of $('padY').children){const d=u.dataset.d;lit(u,'on',!crew.auto&&c[d]);lit(u,'want',d===wd)}for(const u of $('padT').children){const d=u.dataset.d;lit(u,'want',tk==='thrust'&&d===(run.ex.goal==='stop'&&run.told!=null?'d':'u'));lit(u,'on',d==='u'?keys.t:d==='d'?keys.b:false)}
    lit($('bGear'),'want',tk==='gear');lit($('bF1'),'want',tk==='flap'&&crew.next<s.flapSel);lit($('bF2'),'want',tk==='flap'&&crew.next>s.flapSel);lit($('bBr'),'want',tk==='brake'||show&&!crew.auto&&s.phase==='rollout');lit($('bBr'),'on',ctl.brake>.1);lit($('bRv'),'on',ctl.rev);lit($('bAuto'),'on',crew.auto);lit($('bSb'),'on',s.spdbrk>.05);
    const HL=limbs(dt);pit().o.limbs=HL;pit().o.talk=!!sig&&!crew.auto;if(hands){const k=X.view().look;hands.update(dt,{left:HL.cl,right:HL.cr,x:crew.auto?clamp((s.ail||0)*1.4,-1,1):ctl.x,y:crew.auto?clamp((s.elv||0)*1.4,-1,1):ctl.y,lever:s.lever,mine:!crew.auto,pose:crew.auto?'rest':sig?School.SIGNALS[sig].pose:tk?'check':'rest',env:X.view().env&&X.view().env.texture,night:k&&k.night})}
    if((subT-=dt)<=0)$('sub').classList.remove('on')}
  // the frames that hold a live picture, drawn by the view after the main one
  const panes=()=>{if(!s||!hands||!document.body.classList.contains('simu')||!helpOn)return[];const l=[[$('padY'),'wheel'],[$('padT'),'thrust']];if(!$('coach').hidden)l.push([$('mate'),'mate']);return l};
  // ---------------------------------------------------------------- what the aircraft and the other pilot say
  function calls(dt){
    const S_=s.speeds,r=s.ralt,on=s.onRunway(s.x,s.z);
    if(s.phase==='roll'&&s.toga||s.phase==='roll'&&s.ias>60){if(s.ias>=80)once('80',()=>snd.say('80'));if(s.ias>=S_.v1)once('v1',()=>snd.say('v1'));if(s.ias>=S_.vr)once('vr',()=>snd.say('vr',2,3))}
    if(s.phase==='air'&&(s.begin==='full'||s.begin==='circuit')&&s.airT>2.5&&s.vsFpm>300&&r>35)once('pos',()=>snd.say('pos'));
    if(s.phase==='air'&&s.vsFpm<-150&&s.airT>25){for(const h of[2500,1000,500,400,300,200,100,50,40,30,20,10])if(!(guided()&&!crew.auto&&(h===400||h===300||h===40||h===30))&&r<h&&r>h-(h>100?90:h>50?30:9)&&s.gearPos>.5||h===2500&&r<h&&r>2300)once('h'+h,()=>snd.say(h===200&&F.weather==='fog'&&!guided()?'min':'h'+h))}
    if(r>600&&s.vsFpm>300)for(const h of[500,400,300,200,100,50,40,30,20,10,1000])delete said['h'+h];
    if(!s.toga){delete said.pos2;if(!s.ground)said.off=1}else if(said.off&&s.phase==='air'&&s.vsFpm>300)once('pos2',()=>snd.say('pos'));if(s.phase==='air'&&F.weather==='fog'&&r<255&&r>205&&s.vsFpm<0)once('see',()=>snd.say('insight'));
    if(s.phase==='rollout'){if(T0.dn==null)T0.dn=s.t;if(s.spoiler>.6)once('sb',()=>snd.say('sbup'));else if(s.t-T0.dn>1.8&&s.gs>25&&!guided())once('sb',()=>snd.say('sbno'));if(s.rev>.9)once('rev',()=>snd.say('rev'));if(s.ias<62)once('60',()=>snd.say('60'))}
    // warnings, worst first
    const A=[],R='#ff3b2e',Y='#ffb02e',W=[];const near=s.ilsNow&&s.ilsNow.dist<4&&Math.abs(s.ilsNow.loc)<4,ld=s.gearPos>.9&&s.flapSel>=5;let pull=false;
    if(!s.ground){
      if(s.shaker){A.push(['STALL, LOWER THE NOSE',R]);W.push(['Stall','stall',2]);if(every('shk',.13))snd.hit(130,.09,1.1)}
      let hit=0;for(let q=2;q<=12&&!hit;q+=2){const gx=s.x+s.vx*q,gz=s.z+s.vz*q,y=s.y+s.vy*q-s.G;if(s.L.height(gx,gz)>y-6&&!on)hit=q}if(hit&&!(near&&ld)&&s.airT>9&&(r>30||s.vsFpm<-300)){pull=true;A.push(['TERRAIN, PULL UP',R]);W.push(['Pull up','pull',3.4])}
      else if(r<2400&&r>30&&s.vsFpm<(-1100-r*1.35)*(guided()?1.35:1)){A.push(['SINK RATE',R]);W.push(['Sink rate','sink',2.4])}
      if(r<500&&r>30&&!s.gearSel&&s.vsFpm<-100&&s.airT>40){A.push(['GEAR NOT DOWN',R]);W.push(['Too low. Gear.','tlgear',2.6])}else if(r<240&&r>30&&s.flapSel<5&&s.vsFpm<-100&&s.airT>40)W.push(['Too low. Flaps.','tlflap',2.6]);
      if(Math.abs(s.bank)>37*DEG)W.push(['Bank angle','bank',3]);
      if(s.ilsNow&&s.ilsNow.gsOk&&s.gearSel&&r<1000&&r>120&&s.ilsNow.gs<-.55)W.push(['Glide slope','glide',3]);
      if(s.airT<30&&s.phase==='air'&&s.vsFpm<-250&&r<700&&r>30&&s.log.touch==null&&s.begin!=='final')W.push(['Don’t sink','dont',2.4]);
      if(s.cellT>.5)W.push(['Windshear','shear',5]),A.push(['WINDSHEAR',Y]);
      if(s.over)return;if(s.overspeed){A.push([s.flapPos>.5?'FLAP SPEED LIMIT '+Math.round(s.vmax):s.gearSel?'GEAR SPEED LIMIT '+Math.round(s.vmax):'OVERSPEED',Y]);if(every('os',.22))snd.tone(1500,.05,.09,'square')}
      if(s.spoiler>.1&&s.lever[0]>.35)A.push(['SPEED BRAKE OUT',Y])}
    else if(s.phase==='roll'&&s.lever[0]>.5){const bad=s.flapSel<1||s.flapSel>6?'FLAPS NOT SET FOR TAKE-OFF':s.park?'PARKING BRAKE ON':s.spdbrk>.05?'SPEED BRAKE NOT DOWN':s.trim<2.5||s.trim>9?'TRIM OUT OF RANGE':'';if(bad){A.push([bad,R]);if(every('cfg',.3))snd.tone(620,.16,.14,'square')}}
    s.eng.forEach((e,i)=>{if(!e.run)A.push(['ENGINE '+(i+1)+' FAILED',Y])});if(s.log.tail)A.push(['TAIL STRIKE',Y]);if(s.log.engine||s.log.belly)A.push(['AIRFRAME DAMAGE',Y]);if(s.fuel<900)A.push(['LOW FUEL',Y]);
    const o=pit().o;o.alerts=A;o.pull=pull;const red=A.some(a=>a[1]===R)&&!s.ground,am=A.some(a=>a[1]===Y);if((red||am)&&s.t>alertsOff){if(am&&!o.caution&&!red)snd.tone(880,.5,.12);o.caution=am||red;o.fire=!s.eng.every(e=>e.run)&&s.t-(T0.ef??-99)<25}else{o.caution=false;o.fire=false}
    if(W.length&&every('gw',W[0][2])&&s.t>alertsOff-12){snd.say(W[0][1]);banner=W[0][0];T0.bn=s.t;run.note(W[0][0].replace(/\.$/,''),true,true)}const bn=banner&&s.t-T0.bn<1.6;$('warn').hidden=!bn;if(bn)$('warn').textContent=banner;
    if(s.phase==='air'&&s.airT>60&&r<(F.weather==='fog'?1000:500)&&r>100&&s.ilsNow&&s.vsFpm<0&&!guided()&&run.told==null){const i=s.ilsNow,vr=s.flapSel===8?S_.ref40:S_.ref30,bad=run.bad;once('stb',()=>{snd.say(bad?'unstable':'stable');if(bad){const w=s.gearPos<.9?'wheels not down':s.flapSel<5?'flaps not set':s.ias>vr+20?'too fast':s.ias<vr-4?'too slow':s.vsFpm<-1100?'coming down too fast':Math.abs(i.loc)>1?'off the centre line':'off the glide slope';run.note('Not stable: '+w,true);say('Not stable: '+w+'. Press O to go around.',4)}})}}
  function checklist(){const o=pit().o,q=(t,v,ok)=>({t,v,ok:!!ok}),d=crew.d||0;if(s.phase==='roll')o.check={title:'BEFORE TAKE-OFF',items:[q('Flaps',AC.flaps[s.flapSel]||'UP',s.flapSel>=1&&s.flapSel<=6),q('Stabiliser trim',s.trim.toFixed(1),s.trim>=3&&s.trim<=8.5),q('Speed brake',s.spdbrk>.05?'OUT':'DOWN',s.spdbrk<.05),q('Auto brake',s.autobrake===-1?'RTO':'NOT SET',s.autobrake===-1),q('Landing lights',s.lights.land?'ON':'OFF',s.lights.land),q('Parking brake',s.park?'ON':'RELEASED',!s.park),q('Take-off speeds',`${s.speeds.v1} ${s.speeds.vr} ${s.speeds.v2}`,1)]};
    else if(s.phase==='air'&&d>9.5&&s.begin!=='circuit'||s.phase==='air'&&s.airT<100&&s.begin!=='final')o.check={title:'AFTER TAKE-OFF',items:[q('Landing gear',s.gearPos<.03?'UP':s.gearSel?'DOWN':'MOVING',s.gearPos<.03),q('Flaps',AC.flaps[s.flapSel]||'UP',s.flapSel===0||s.begin==='circuit'&&s.flapSel<=3),q('Engines',Math.round(s.eng[0].n1)+' / '+Math.round(s.eng[1].n1),s.eng.every(e=>e.run)),q('Auto brake',s.autobrake===-1?'RTO':s.autobrake||'OFF',s.autobrake>=0)]};
    else o.check={title:'LANDING',items:[q('Landing gear',s.gearPos>.97?'DOWN':s.gearSel?'MOVING':'UP',s.gearPos>.97),q('Flaps',AC.flaps[s.flapSel]||'UP',s.flapSel>=7),q('Speed brake',s.armed?'ARMED':s.spdbrk>.05?'OUT':'NOT ARMED',s.armed||s.assist||s.phase==='rollout'),q('Auto brake',s.autobrake>0?(s.autobrake===4?'MAX':s.autobrake):'NOT SET',s.autobrake>0),q('Landing speed',Math.round((s.flapSel===8?s.speeds.ref40:s.speeds.ref30)+5)+' KT',s.flapSel>=7&&s.ias<s.speeds.ref30+16),q('Runway '+s.nav.num,s.lat==='LOC'?'CAPTURED':s.ilsNow&&s.ilsNow.locOk?'IN RANGE':'NO SIGNAL',s.ilsNow&&s.ilsNow.locOk)]}}
  // ---------------------------------------------------------------- events from the flight model
  function events(){for(const e of s.events.splice(0)){const v=X.view();
    if(e.type==='gear'){thud();run.note(e.down?'Wheels down':'Wheels up');snd.hit(260,3.4,.35);snd.say(e.down?'geardn':'gearup')}
    if(e.type==='flap'){snd.hit(700,1.6,.08);snd.say('f'+(e.flap||0))}
    if(e.type==='helped')say({gearup:'I’ve raised the wheels for you',geardown:'I’ve lowered the wheels for you',flapup:'I’ve brought the flaps in for you',flapfast:'A little fast for these flaps, so I’ve brought them in one step',flapdown:'I’ve lowered the flaps for you'}[e.what],2.6,'did');
    if(e.type==='ap'&&!e.on&&!guided())for(let i=0;i<3;i++)snd.tone(i%2?620:830,.16,.12,'square',i*.17);if(e.type==='ap')clack();
    if(e.type==='apoff')say('Autopilot off. You have control.',2.5,'youhave');
    if(e.type==='note')say({gearlock:'The wheels stay down on the ground',apearly:'Autopilot works from 400 feet up',aboff:'Automatic brakes off, you have the brakes',edge:'Nothing out here but sea and sky. Turn back towards the runway.'}[e.id],3);
    if(e.type==='engfail'){T0.ef=s.t;snd.hit(300,1.8,.7);for(let i=0;i<5;i++)snd.tone(i%2?660:880,.2,.12,'square',.2+i*.22);say(s.eng.every(q=>!q.run)?'Both engines are out. Keep the speed at 210 and pick somewhere to land.':`Engine ${e.i+1} has failed. ${s.ground?(s.ias<s.speeds.v1?'We can still stop. ':'Past V1, so keep going. '):''}${guided()?'':`Hold it straight with ${e.i?'left':'right'} rudder.`}`,6,s.eng.every(q=>!q.run)?'both':guided()&&s.ground&&s.ias<s.speeds.v1?'engstop':guided()&&s.ground?'engon':'eng');if(run.told==null)run.note('Engine '+(e.i+1)+' failed',true)}
    if(e.type==='goaround'){say('Going around',2.5,'goround');run.note('Going around')}if(e.type==='round')say('I’m taking us round for another approach',4,'round');
    if(e.type==='bolt'){const k=clamp(1.2-e.d/3000,.1,1);v.bolt(e.i,k);snd.hit(1600,2.6*k+.8,1.1*k,Math.min(6,e.d*2/340));}
    if(e.type==='touch'){if(RA.Phone)RA.Phone.buzz(e.fpm>600?[90,40,60]:e.fpm>300?60:30);run.note(`Touched down at ${e.fpm} ft/min`,e.fpm>600);snd.hit(3200,.3,.5);snd.hit(900,.5,Math.min(1.2,.25+e.fpm/700));X.photo()}if(e.type==='bounce'){snd.hit(900,.4,.5);run.note('Bounced',true)}
    if(e.type==='scrape'){snd.hit(1500,1.8,1);run.note({tail:'Tail strike',engine:'An engine touched the ground',belly:'On the belly'}[e.what]||'Scraped the ground',true);say({tail:'Tail strike',engine:'An engine touched the ground',belly:'We’re on the belly',gearup:'The wheels are not down',body:'Something touched the ground'}[e.what]||'Something touched the ground',3,e.what==='tail'?'tail':null)}
    if(e.type==='crash'){if(RA.Phone)RA.Phone.buzz(220);run.note(s.why||'Lost',true);v.boom(s);snd.hit(1200,3,1.3);snd.hit(200,2.4,1);v.flash=.6;v.mode=0;X.end(3)}
    if(e.type==='ditch'){snd.hit(500,3,1);say('We’re down on the water, and floating',3,'ditch');X.end(2.6)}
    if(e.type==='finish'){const t=s.log.touch;if(s.result==='landed'&&t&&t.rw&&t.rate<=400)snd.say('nice');X.end(.9)}}}
  // ---------------------------------------------------------------- one frame
  function step(dt){ // 1/60 s
    if(run.auto&&crew.auto)run.fly();if(!run.stop)crew.step(dt);s.step(ctl,dt);if(s.begin!=='basics')run.step(dt);if(crew.auto)flown+=dt}
  function frame(dt){events();if(run.end&&!ended){ended=true;say({climbed:'2,000 feet, and tidy. That’s a good climb.',away:'Safely away. Well decided.',stopped:'Stopped. Good call.'}[run.end]||'Done',3,run.end);X.end(2.2)}if(s.over)return;calls(dt);if((T0.ck=(T0.ck||0)-dt)<=0){T0.ck=.4;checklist()}coach(dt);const o=pit().o;o.leg=crew.k;if(tip&&T0.tip&&s.t>T0.tip)tipOff();
    if(mv.due&&!drag){mv.due=0;const z=X.view().ck&&pit().pick(mv.e[2],mv.e[3]);if(z){if(z!==tip)showTip(z,mv.e[0],mv.e[1])}else if(tip&&!T0.tip)tipOff()}
    if((T0.h=(T0.h||0)-dt)>0)return;T0.h=.09;gauges()}
  const put_=(id,v,c)=>{const e=$(id);if(e.textContent!==v)e.textContent=v;if(c!=null&&e.className!==c)e.className=c};
  function gauges(){const S_=s.speeds,V=Math.max(0,s.ias),i=s.ilsNow,f=s.ground?0:Math.round(s.vsFpm/50)*50,roll=s.phase==='roll',n=s.flapSel,lo=roll?0:Math.round(RA.manoeuvre(s.mass,AC.flaps[n])),hi=roll?S_.vr+45:n?AC.place[n]:s.gearSel?270:320,a=roll?0:Math.max(60,lo-45),b=roll?hi:hi+25,X_=v=>clamp((v-a)/(b-a),0,1)*100;
    const tg=roll?S_.vr:s.phase==='rollout'?null:s.at||guided()?Math.round(s.mcp.spd):n>=7?S_.ref30+5:null,bad=!s.ground&&(V<lo-6||V>hi),fin=i&&i.al<0&&i.dist<9&&Math.abs(i.la)<4000&&!s.ground;
    put_('xT',School.clock(s.t));put_('gV',String(Math.round(V)),bad?'r':'');put_('gA',s.phase==='rollout'?'Slowing down':roll?'Lift off at '+S_.vr:tg?'Aim for '+Math.round(tg):`Between ${lo} and ${Math.round(hi)}`);const B=$('sbr').children;B[0].style.cssText=roll?`left:${X_(S_.vr-2)}%;right:0`:`left:${X_(lo)}%;right:${100-X_(hi)}%`;B[1].style.cssText=tg&&!roll?`left:${X_(tg)}%`:'display:none';B[2].style.left=X_(V)+'%';
    put_('gH',fmt(Math.max(0,s.ralt)));put_('gC',(f>0?'+':f<0?'−':'')+fmt(Math.abs(f)),!s.ground&&s.ralt<1000&&f<-1100?'r':'');
    const cl=run.ex.goal==='climb',aw=run.ex.goal==='around'&&run.told!=null;put_('gRl',cl||aw?'Climb to':'Runway');put_('gR',cl?'2,000 ft':aw?'1,500 ft':s.begin==='basics'?'–':roll?(s.begin==='circuit'?small()?'1 lap':'Once round':(crew.d||0).toFixed(0)+' mi'):s.ground?'Here':(crew.d||0).toFixed(1)+' mi');
    const la=i?i.la*3.281:0,onL=fin||s.phase==='rollout'&&i;put_('gL',onL?(Math.abs(la)<(s.ground?6:Math.max(20,i.dist*70))?'On it':fmt(Math.round(Math.abs(la)/(Math.abs(la)>200?50:5))*(Math.abs(la)>200?50:5))+' ft'):'–',onL?(Math.abs(la)<Math.max(20,i.dist*70)?'g':'w'):'dim');
    const hp=i?(i.h-i.d*Math.tan(3*DEG))*3.281:0,ok=Math.abs(hp)<Math.max(30,(i?i.dist:0)*42);put_('gP',fin&&i.d>60?(ok?'On it':fmt(Math.round(Math.abs(hp)/10)*10)+' ft'):'–',fin&&i.d>60?(ok?'g':'w'):'dim');
    const sm=small();put_('gLl',onL&&$('gL').className==='w'?(la>0?sm?'Right by':'Right of line':sm?'Left by':'Left of line'):sm?'Line':'Runway line');put_('gPl',fin&&i.d>60&&!ok?(hp>0?sm?'High by':'Above the path':sm?'Low by':'Below the path'):sm?'Path':'Path down');
    const w=s.cfg.wind||{kt:0},sp=Math.round(Math.hypot(s.windX,s.windZ)*2*1.944),q=angDiff(Math.atan2(-s.windX,s.windZ),s.h)/DEG,aq=Math.abs(q);put_('gW',sp<2?'Calm':sp+' kt');put_('gWl',sp<2?'Wind':aq<30?'Headwind':aq>150?'Tailwind':q>0?'Wind from right':'Wind from left');
    const T=touchy(),k=(t,x)=>T?x:x+' '+t;put_('bGear',s.gearSel?'Wheels up':'Wheels down');$('bGear').disabled=s.ground;$('bF1').disabled=n<=0;$('bF2').disabled=n>=8;const fl=n?String(AC.flaps[n]):'Up';if($('bFl').dataset.v!==fl){$('bFl').dataset.v=fl;$('bFl').innerHTML=`<span>Flaps<br><b>${fl}</b></span>`}$('padT').lastElementChild.textContent=(s.at?'Auto ':'')+Math.round(s.lever[0]*100)+'%';
    if(spOn&&spF!==n)card(true)}
  // ---------------------------------------------------------------- after the flight
  function results(){
    document.body.classList.remove('simu','guided','nohelp');for(const k of['coach','tip','warn','spc'])$(k).hidden=true;views(false);document.body.style.cursor='';pit().hint(null);const t=s.log.touch,lost=s.result==='crash',tips=[],off=t&&!t.rw;S.flights++;
    if(s.result==='landed'&&t){S.landings++;const ft=t.dist*3.281,dv=Math.round(t.ias-t.vref);
      if(off)tips.push('You landed away from the runway. Follow the pink line on the map to find it.');if(s.flapOver>4)tips.push('Flaps were out above their speed limit. Slow down before each setting.');if(t.rate>600)tips.push('Start raising the nose at about 30 feet, a little at a time, and close the thrust as you do.');else if(t.rate<90&&ft>2600)tips.push('It was soft but it floated. Let the wheels touch by 2,000 feet along.');if(ft<300&&!off)tips.push('That was close to the start of the runway. Aim for the wide white blocks.');if(ft>3000&&!off)tips.push('You used up a lot of runway. Cross the start of it at about 50 feet and at landing speed.');if(dv>14)tips.push(`Come in slower: ${Math.round(t.vref+5)} knots is right for this weight.`);if(dv<-8)tips.push('You were slow. Stay above the amber mark on the speed scale.');if(Math.abs(t.centre)>9&&!off)tips.push('Line up earlier and make smaller corrections.');if(Math.abs(t.crab)>6)tips.push('Straighten the nose with rudder just before you touch down.');if(s.log.maxBank>35)tips.push('Keep the bank under 30 degrees.')}
    else if(run.ex.goal==='around'&&run.end!=='away')tips.push(run.power==null?'When the tower says go around, press O first and think afterwards.':'Raise the nose as soon as the power is up.');else if(run.ex.goal==='stop'&&s.result!=='stopped')tips.push('If an engine fails before V1, close the thrust and brake.');
    const demo_=run.auto&&crew.auto,helped=crew.auto&&!run.auto&&s.result!=='lesson';if(!lost&&t&&t.rw&&!crew.auto){if(S.smoothSim==null||t.rate<S.smoothSim)S.smoothSim=t.rate;S.pax+=189}save();
    klass.debrief({ex:run.moved?null:ex,run,tips,demo:demo_,helped,moved:run.moved,lost,why:lost?`${s.why}. ${WHY[s.why]||'Try again, a little gentler.'}`:''});setInset()}
  const WHY={'Went into the water':'Watch the height on the right of the main screen, and climb when it runs low.','Hit the ground':'Watch the height on the right of the main screen, and climb when it runs low.','Hit the ground too hard':'Slow the descent before the runway: raise the nose a little at about 30 feet.','Dragged a wing':'Level the wings before you touch down.','Nose first into the ground':'Raise the nose slightly before the wheels touch.','Flew into the hillside':'When you hear “pull up”, raise the nose and add full thrust.','Hit a building':'Stay on the pink line close to the ground.','Lost control on the ground':'Use small rudder inputs at speed.'};
  // ---------------------------------------------------------------- buttons on screen, and the list of keys
  // on a phone the list says what each finger does
  if(small()){const l=[['Wheel, left thumb','Drag to steer. Let go and it springs back. Anywhere in its corner will do'],['Levers, right thumb','Drag up for more thrust, down for less. They stay where you leave them'],['Buttons','Wheels, flaps, brakes and the rest. They change with what you’re doing: take-off, flying or stopping'],['The picture','Drag to look around. View brings you back, and lists the other seats'],['Instruments','Tap any switch or screen in the cockpit to use it or see what it is'],['Co‑pilot flies','Hands over the controls. Press again to take them back'],['Outside','See the plane from outside. Drag to turn around it'],['Pause','Start again, change the wind, or change these settings'],['Back','The phone’s own Back pauses the flight']];
    document.querySelector('#kb dl').innerHTML=l.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('');document.querySelector('#kb p').textContent='A Bluetooth gamepad works too.'}
  const keysOn=()=>{$('kb').hidden=false},keysOff=()=>{$('kb').hidden=true};$('kbX').onclick=keysOff;$('bKeys').onclick=keysOn;
  $('bGear').onclick=()=>act('gear');$('bF1').onclick=()=>act('flap',-1);$('bF2').onclick=()=>act('flap',1);$('bAuto').onclick=()=>handOver();$('bEye').onclick=e=>views($('vl').hidden,!e.detail);$('bOut').onclick=()=>out();
  // the list of views under the View button. The plane, the keys and the hand controls all go on working while it is open
  function views(on,byKey){const l=$('vl');if(on&&!X.view().mode)on=false;if(on===!l.hidden)return;
    if(on){l.innerHTML=SEATS.map(([v,t],i)=>`<button type="button" data-view="${v}"${pit().vn===v?' aria-current="true"':''}>${t}<kbd aria-hidden="true">${i+1}</kbd></button>`).join('');l.style.top='';l.hidden=false;
      // on a narrow screen it goes under the co-pilot's order, when there is room above the dashboard
      const c=$('coach');if(!c.hidden){const a=c.getBoundingClientRect(),b=l.getBoundingClientRect();if(a.right>b.left&&a.bottom>b.top&&a.bottom+8+b.height<$('xd').getBoundingClientRect().top)l.style.top=a.bottom+8-$('xs').getBoundingClientRect().top+'px'}
      if(byKey)(l.querySelector('[aria-current]')||l.firstElementChild).focus()}
    else{const f=l.contains(document.activeElement);l.hidden=true;if(f&&byKey)$('bEye').focus();else if(f)document.activeElement.blur()}
    $('bEye').setAttribute('aria-expanded',on)}
  $('vl').onclick=e=>{const b=e.target.closest('button');if(!b)return;pit().view_(b.dataset.view);views(false,!e.detail)};
  // a press on the picture closes the list, and still does what it would have done
  addEventListener('pointerdown',e=>{if(!$('vl').hidden&&!(e.target.closest&&e.target.closest('#vl,#bEye,#xd')))views(false)},true);
  // the camera outside the plane, or back in the seat
  function out(){X.camera();if(!X.view().mode)once('orb',()=>say(touchy()?'Drag to look around the plane':'Drag to look around the plane, roll to move closer or further',3.5));eyes()}
  function eyes(){const o=!X.view().mode;$('bOut').setAttribute('aria-pressed',o);$('bOut').textContent=o?'Back inside':'Outside';$('bEye').hidden=o;if(o)views(false)}
  $('hud').addEventListener('click',e=>{const b=e.target.closest('button');b&&b.blur()});$('bSp').onclick=()=>card(!spOn);$('bMk').onclick=marker;$('bSn').onclick=()=>{X.sound();chips()};$('bFs').onclick=full;$('bPa').onclick=()=>X.pause(true);$('bSb').onclick=()=>act('speedbrake');addEventListener('resize',()=>{seats();setInset()});
  const hold=(b,k)=>{const on=e=>{e.preventDefault();const q=typeof k==='function'?k():k;if(q){holds[q]=1;b.dataset.on=q}},off=()=>{if(b.dataset.on)holds[b.dataset.on]=0;b.dataset.on=''};b.addEventListener('pointerdown',on);for(const t of['pointerup','pointercancel','pointerleave'])b.addEventListener(t,off)};hold($('bBr'),'brake');hold($('bRv'),'rev');hold($('cB_'),()=>$('cB_').dataset.hold);
  const api={setup:p=>klass.open(p),up:klass.up,klass,idle,panes,go,get hands(){return hands},get run(){return run},setInset,instructor,fresh,begin,read,step,frame,results,key,pdown,pmove,pup,wheel,handOver,act,cfg,C,release(){views(false);for(const k in keys)keys[k]=0;holds={};drag=null},leave(){clearTimeout(pvT);demo=false;document.body.classList.remove('simu','guided','nohelp');$('spc').hidden=true;views(false);$('pause').classList.remove('two');if(X.view())X.view().inset(0,0);if(X.view())pit().hint(null);tipOff();$('coach').hidden=true;keysOff()},get s(){return s},get crew(){return crew},ctl};return api
};
})();
