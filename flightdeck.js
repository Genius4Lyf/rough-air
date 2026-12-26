// Rough Air simulator: the setup screen, controls, co-pilot prompts, call-outs, warnings and debrief around the flight model in jet.js
// and the cockpit in cockpit.js. game.js hands over what it needs through RA.makeSim.
(function(){
const RA=window.RA,{clamp,lerp,smooth,angDiff,DEG,PLACES,WEATHER,BEGIN,AC}=RA,NM2=926; // map units in a nautical mile
RA.makeSim=function(X){
  const{$,S,snd,save,esc,coarse,inp}=X,fmt=n=>Math.round(n).toLocaleString('en-US'),touchy=()=>document.body.classList.contains('touch');
  const C=Object.assign({level:'new',begin:'full',place:'lagos',weather:'calm',weight:'mid',fail:'none'},S.sim||{});
  const WEIGHT={light:[54000,'Light'],mid:[63000,'Medium'],heavy:[74000,'Heavy']},FAIL={none:'Nothing',v1:'Engine quits on the runway',climb:'Engine quits in the climb',both:'Both engines quit'};
  let s=null,crew=null,keys={},T0={},said={},tip=null,drag=null,holds={},banner='',lastTask='',alertsOff=0,tour=0,tourT=0,helpOn=true,capt=null,stab=null,over=0;
  const guided=()=>C.level==='new',back=()=>S.back==null?(guided()?!!S.inv:true):!!S.back; // back: pulling (arrow down) raises the nose
  const keep=()=>{S.sim={...C};save()};
  const pit=()=>X.view().pit;
  // ---------------------------------------------------------------- put me back, change the wind, break something: the pause screen's instructor panel
  function reposition(nm){put=nm?{begin:'final',nm}:{begin:C.begin==='circuit'?'circuit':'full'};X.start()}
  function instructor(){const el=$('pS');el.hidden=false;const row=(t,l)=>`<div><h3>${t}</h3><div class="pk">${l.map(b=>`<button type="button" data-k="${b[0]}">${b[1]}</button>`).join('')}</div></div>`;
    el.innerHTML=row('Put me',[['p8','8 miles out'],['p4','4 miles out'],['p0','On the runway']])+row('Wind',[['w0','None'],['w12','12 knots across'],['w28','28 knots across'],['wt','Tailwind']])+(guided()?'':row('Break something',[['e0','Engine 1'],['e1','Engine 2'],['ef','Fix it all']]));
    el.onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;if(k[0]==='p'){reposition(+k.slice(1));return}
      if(k[0]==='w'){const h=s.nav.h/DEG;s.cfg.wind=k==='w0'?{dir:0,kt:0,gust:0}:k==='wt'?{dir:Math.round(h+540)%360,kt:10,gust:0}:{dir:Math.round(h+450)%360,kt:+k.slice(1),gust:+k.slice(1)>20?6:2};s.cfg.turb=k==='w28'?.3:k==='w0'?.01:.1;b.setAttribute('aria-pressed','true');[...b.parentNode.children].forEach(c=>c!==b&&c.setAttribute('aria-pressed','false'))}
      if(k==='e0'||k==='e1'){s.failEngine(+k[1],'flameout');b.setAttribute('aria-pressed','true')}if(k==='ef'){s.eng.forEach(q=>{q.run=true;q.n1=Math.max(q.n1,25)});s.failures={};[...b.parentNode.children].forEach(c=>c.setAttribute('aria-pressed','false'))}}}
  // ---------------------------------------------------------------- choosing a flight
  const pick=(id,list,cur,set,sub)=>{$(id).innerHTML=list.map(o=>`<button type="button" data-v="${o.id}" aria-pressed="${o.id===cur}"><b>${esc(o.name)}</b>${sub?`<span>${esc(o.note)}</span>`:''}</button>`).join('');[...$(id).children].forEach(b=>b.onclick=()=>{set(b.dataset.v);keep();setup()})};
  function setup(){
    pick('sL',[{id:'new',name:'I’m new to flying',note:'Your co-pilot tells you what to do and when. The controls hold the plane steady when you let go.'},{id:'pilot',name:'I’m a pilot',note:'Raw controls, trim, flaps, autopilot and instrument landings. No help unless you ask.'}],C.level,v=>C.level=v,1);
    if(!guided()&&C.begin==='basics')C.begin='full';pick('sB',BEGIN.filter(b=>guided()||!b.lesson),C.begin,v=>C.begin=v,1);pick('sP',PLACES,C.place,v=>C.place=v);pick('sW',WEATHER,C.weather,v=>C.weather=v);
    pick('sM',Object.keys(WEIGHT).map(k=>({id:k,name:WEIGHT[k][1]})),C.weight,v=>C.weight=v);pick('sF',Object.keys(FAIL).filter(k=>C.begin!=='final'||k==='none'||k==='climb'||k==='both').map(k=>({id:k,name:FAIL[k]})),C.fail,v=>C.fail=v);
    $('sPx').hidden=guided();const p=PLACES.find(a=>a.id===C.place),w=WEATHER.find(a=>a.id===C.weather);$('sPn').textContent=p.note;$('sWn').textContent=w.note;
    $('sK').textContent=back()?'Down arrow raises the nose, like pulling back':'Up arrow raises the nose';$('sGo').onclick=()=>X.brief({kind:'S',n:0,cfg:cfg()});X.show('simset')}
  $('sK').onclick=()=>{S.back=back()?0:1;save();setup()};
  const cfg=()=>({...C,assist:guided(),fail:guided()?'none':C.begin==='final'&&C.fail==='v1'?'none':C.fail,mass:guided()?63000:WEIGHT[C.weight][0],crossSide:1});
  // ---------------------------------------------------------------- starting
  let put=null; // set when the player asks to be put back on the approach
  function fresh(){const c={...cfg(),...put},L=X.land(),k=RA.simSetup(L,c);if(put&&s){k.wind=s.cfg.wind;k.turb=s.cfg.turb}put=null;s=new RA.Jet(L,k);s.tune(k.rw);s.begin=c.begin;crew=new RA.Crew(s,{begin:c.begin});if(!k.start.ground){s.setAT(true);s.mcp.spd=Math.round(s.speeds.f5);if(guided()){s.fd=true;if(c.begin==='basics')s.mcp.alt=Math.round(s.alt/100)*100}else{s.lat='HDG';s.mcp.hdg=Math.round((s.h/DEG+360)%360);s.ver='ALT';s.altHold=s.alt;s.mcp.alt=Math.round(s.alt/100)*100;s.locArm=s.gsArm=true}}else{s.mcp.hdg=Math.round((s.h/DEG+360)%360)||360;s.mcp.alt=c.begin==='circuit'?Math.round((s.nav.elev*3.281+1500)/100)*100:Math.round((s.nav.elev*3.281+3000)/100)*100;s.autobrake=-1;if(guided())s.park=true}return s}
  function begin(){
    for(const k in keys)keys[k]=0;holds={};said={};T0={};banner='';lastTask='';tour=0;tourT=0;alertsOff=0;capt=null;drag=null;over=0;stab={n:0,bad:0,vs:0,loc:0,gs:0,spd:0};inp.thr=s.lever[0];inp.key=true;inp.x=inp.y=0;
    document.body.classList.add('simu');document.body.classList.toggle('guided',guided());const P=pit();P.view_('main');P.hint(null);P.o.range=10;P.o.fire=P.o.caution=false;P.o.mins=200;P.o.fpv=S.fpv==null?guided():!!S.fpv;trace=[];bas=0;basT=0;basS=null;P.onAct=act;P.showYoke=true;tipOff();
    snd.music(false);snd.chime();if(s.begin==='basics')say('You’re at '+fmt(Math.round(s.ralt/100)*100)+' feet. The plane is flying itself steadily, and it’s all yours.',5);const st=X.land().st,w=s.cfg.wind;if(s.begin!=='basics')say(`${st.from==='Lagos'?'Lagos':st.from} tower: wind ${String(Math.round(w.dir/10)*10||360).padStart(3,'0')} at ${w.kt}${w.gust?', gusting '+(w.kt+w.gust):''}. ${s.ground?`Cleared for take-off, runway ${s.nav.num==='36'||C.begin!=='full'?s.nav.num:RA.rwNum(X.land().start.h)}.`:`Cleared to land, runway ${s.nav.num}.`}`,6);keysOff()}
  // ---------------------------------------------------------------- words on screen and out loud
  let subT=0;const say=(t,d=4,voice)=>{$('sub').innerHTML=esc(t);$('sub').classList.add('on');subT=d;if(voice)snd.say(voice===true?t:voice)};
  const once=(k,f)=>{if(!said[k]){said[k]=1;f()}},every=(k,gap)=>{if(s.t-(T0[k]??-99)>gap){T0[k]=s.t;return true}return false};
  // ---------------------------------------------------------------- everything a hand can move. The same names are used by keys, clicks and the cockpit
  const clack=()=>snd.hit(2400,.05,.35),thud=()=>{snd.hit(170,.5,.7);snd.hit(900,.08,.3)};
  function act(id,v){
    if(!s||s.over)return;const m=s.mcp,n=v>0?1:-1;clack();
    if(id==='gear')s.setGear(s.gearSel?0:1);
    else if(id==='flap'){const t=v==null?(guided()&&crew.next!=null?crew.next:s.flapSel+(s.ground||s.ias>s.speeds.f5&&s.airT<90?-1:1)):guided()&&crew.next!=null&&Math.sign(crew.next-s.flapSel)===n?crew.next:s.flapSel+n;const c=clamp(t,0,8);if(guided()&&c<s.flapSel&&!s.ground&&s.ias<RA.manoeuvre(s.mass,AC.flaps[c])-14){say('Too slow to bring the flaps in yet',2.5);return}if(c>s.flapSel&&s.ias>AC.place[c]+2){say(`Too fast for flaps ${AC.flaps[c]}. Slow to ${AC.place[c]} knots first.`,3);return}s.setFlap(c)}
    else if(id==='speedbrake'){if(v!=null&&v!==0)s.setSpd(s.spdbrk+n*.5);else if(s.spdbrk>.05)s.setSpd(0);else if(s.armed||s.ground)s.setSpd(1);else{s.armed=true;say('Speed brakes armed for landing',2)}}
    else if(id==='thrust'){if(v)inp.thr=clamp(inp.thr+n*.08,0,1);if(s.at){s.at=false;s.atm=''}s.lever=[inp.thr,inp.thr]}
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
    else if(id==='yoke'){pit().showYoke=!pit().showYoke}
  }
  const MAP={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'u',ArrowDown:'d',KeyA:'rl',KeyD:'rr',KeyW:'t',KeyS:'b',PageUp:'t',PageDown:'b',KeyB:'brake',KeyX:'rev',Comma:'tn',Period:'tp',Home:'tp',End:'tn'};
  const VIEW={Digit1:'main',Digit2:'panel',Digit3:'auto',Digit4:'stand',Digit5:'over',Digit6:'left',Digit7:'right'};
  function key(e,down){const k=MAP[e.code];if(k){keys[k]=down?1:0;if(down)e.preventDefault();return true}if(!down)return false;if(e.repeat&&!/^(KeyF|KeyV)$/.test(e.code)&&!/Bracket|Minus|Equal/.test(e.code))return true;
    if(VIEW[e.code]){pit().view_(VIEW[e.code]);X.view().mode=1;return true}
    const f={KeyG:()=>act('gear'),KeyF:()=>act('flap',e.shiftKey?-1:1),KeyV:()=>act('flap',-1),Slash:()=>act('speedbrake'),KeyP:()=>act('park'),KeyT:()=>act('at'),KeyZ:()=>act('ap'),KeyO:()=>{if(guided()&&!s.ground&&!crew.auto){if(s.begin!=='basics'){say('Going around. I’ll bring you back to 8 miles for another try.',3);reposition(8)}}else act('n1')},KeyJ:()=>{const o=pit().o;o.fpv=!o.fpv;S.fpv=o.fpv?1:0;save()},KeyL:()=>act('app'),KeyU:()=>act('autobrake',1),KeyN:()=>{const o=pit().o;o.range={5:10,10:20,20:5}[o.range]},KeyY:()=>act('yoke'),KeyC:X.camera,KeyE:handOver,KeyH:()=>{helpOn=!helpOn;document.body.classList.toggle('nohelp',!helpOn)},KeyK:()=>keysOn(),Escape:()=>$('kb').hidden?X.pause(true):keysOff()}[e.code];if(f){f();e.preventDefault();return true}return false}
  // the co-pilot flies, or gives it back
  function handOver(){if(s.over)return;if(crew.auto){crew.auto=false;s.engage(false);inp.thr=s.lever[0];s.wantG=null;s.hp=null;s.cb=s.bank;s.cp=s.pitch;s.land3=0;say('You have control',2.5,true)}else{if(!s.eng.some(e=>e.run)){say('No engines. This one is yours.',3);return}crew.auto=true;s.L.loose=true;s.toga=s.ground?false:s.toga;if(!s.ground){s.engage(true);if(!s.at)s.setAT(true)}say('I have control',2.5,true)}}
  // ---------------------------------------------------------------- hands
  const curve=v=>Math.sign(v)*Math.pow(Math.abs(v),1.4);let mv={x:0,y:0};const ctl={};
  function read(dt){
    const t=X.touch,g=navigator.getGamepads&&[...navigator.getGamepads()].find(Boolean);let x=(keys.r?1:0)-(keys.l?1:0),y=(keys.u?1:0)-(keys.d?1:0),r=(keys.rr?1:0)-(keys.rl?1:0),k=!!(x||y)||!t.on;if(t.on){const q=guided()?.65:1;x=curve(t.x)*q;y=-curve(t.y)*q;k=false}
    let brake=keys.brake||holds.brake?1:0,rev=!!(keys.rev||holds.rev);const was=inp.thr;if(keys.t)inp.thr=Math.min(1,inp.thr+dt*.55);if(keys.b)inp.thr=Math.max(0,inp.thr-dt*.55);
    if(g){const dz=g.mapping==='standard'?.1:.04,a=v=>{v=v||0;const m=Math.abs(v);return m<dz?0:Math.sign(v)*(m-dz)/(1-dz)};if(a(g.axes[0])||a(g.axes[1])){x=a(g.axes[0]);y=-a(g.axes[1]);k=false}if(g.mapping==='standard'){r=r||a(g.axes[2]);const b=i=>g.buttons[i]&&g.buttons[i].value||0;const q=b(7)-b(6);if(q)inp.thr=clamp(inp.thr+q*dt*.7,0,1);if(b(0))brake=1;if(b(1))rev=true;const press=(i,f)=>{if(b(i)>.5){if(!holds['g'+i])f();holds['g'+i]=1}else holds['g'+i]=0};press(3,()=>act('gear'));press(4,()=>act('flap',-1));press(5,()=>act('flap',1));press(2,()=>act('speedbrake'));press(9,()=>X.pause(true));press(8,X.camera)}else{r=r||a(g.axes[2]);if(g.axes.length>3){const q=(1-g.axes[3])/2;if(T0.jy==null)T0.jy=q;if(Math.abs(q-T0.jy)>.02){T0.jy=q;inp.thr=q}}if(g.buttons[0]&&g.buttons[0].pressed)brake=1}}
    if(back())y=-y;ctl.x=x;ctl.y=y;ctl.r=r;ctl.key=k;ctl.brake=brake;ctl.rev=rev;ctl.trim=(keys.tp?1:0)-(keys.tn?1:0);ctl.pedals=false;
    const moved=Math.abs(inp.thr-was)>1e-4||keys.t||keys.b;
    if(guided()){ // beginners: the levers start the take-off, then the automatic throttle looks after speed
      if(s.ground&&s.phase==='roll'&&!s.toga&&inp.thr>.45&&!crew.auto){s.park=false;s.pressTOGA();clack()}ctl.lever=s.at||crew.auto?null:inp.thr;if(s.ground&&s.phase==='rollout')ctl.lever=0;if(s.at||crew.auto)inp.thr=s.lever[0]}
    else{if(s.at&&moved&&!crew.auto){s.at=false;s.atm='';s.ev('at',{on:false})}ctl.lever=s.at||crew.auto?null:inp.thr;if(s.at||crew.auto)inp.thr=s.lever[0]}
    if(crew.auto){ctl.x=ctl.y=0;ctl.lever=null;if(s.ground&&s.phase==='roll'&&s.ias>s.speeds.vr||!s.ap&&!s.ground)ctl.y=s.assist?.7:clamp((13*DEG-s.pitch)*3-s.w[0]*6,-1,1)}
    return ctl}
  // ---------------------------------------------------------------- looking around and touching controls
  const ndc=e=>[e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2];
  function pdown(e){ // returns true when the pointer is ours, false to let the flying stick have it
    if(e.target.closest('button,.scr,#kb,a'))return true;const t=e.pointerType!=='mouse',r=$('th').getBoundingClientRect();if(t&&r.width&&e.clientX>r.left-20&&e.clientY>r.top-26)return false;
    const k=$('stick'),kx=parseFloat(k.style.left)||0,ky=parseFloat(k.style.top)||0;if(t&&X.touch.id==null&&Math.hypot(e.clientX-kx,e.clientY-ky)<78)return false; // the stick wins over the screen behind it
    const z=X.view().ck&&pit().pick(...ndc(e));if(t&&!z&&X.touch.id==null&&e.clientX<innerWidth*.46&&e.clientY>innerHeight*.42)return false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,z,moved:0,t:performance.now()};return true}
  function pmove(e){if(drag&&e.pointerId===drag.id){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved+=Math.abs(dx)+Math.abs(dy);if(drag.moved>6){const P=pit(),k=1.9/innerHeight/P.look.zoom;if(drag.z&&drag.z.userData.id==='thrust'){inp.thr=clamp(inp.thr-dy/170,0,1);if(s.at&&!guided()){s.at=false;s.atm=''}else if(guided()&&s.phase!=='roll'){}}else P.turn(-dx*k,dy*k)}drag.x=e.clientX;drag.y=e.clientY;return true}
    if(e.pointerType==='mouse'&&X.view().ck&&!e.target.closest('button,.scr,#kb')){mv.e=[e.clientX,e.clientY,...ndc(e)];mv.due=1}else tipOff();return false}
  function pup(e){if(drag&&e.pointerId===drag.id){if(drag.moved<9&&drag.z){const u=drag.z.userData;if(u.act)u.act(u.side);showTip(drag.z,e.clientX,e.clientY,2.6)}drag=null;return true}return false}
  function wheel(e){const z=mv.e&&X.view().ck&&pit().pick(mv.e[2],mv.e[3]),d=e.deltaY<0?1:-1;if(z&&z.userData.act&&!/^(pfd|nd|eic|low|gear|park|ap|yoke)/.test(z.userData.id))z.userData.act(d*(e.shiftKey?10:1));else pit().zoomBy(d>0?1.09:1/1.09);return true}
  const tipOff=()=>{$('tip').hidden=true;tip=null;document.body.style.cursor=''};
  function showTip(z,x,y,d){const u=z.userData,t=$('tip');t.innerHTML=`<b>${esc(u.label)}</b><span>${esc(u.help||'')}</span>`;t.hidden=false;const w=t.offsetWidth||230,h=t.offsetHeight||60;t.style.left=clamp(x+16,8,innerWidth-w-8)+'px';t.style.top=clamp(y-h-14,8,innerHeight-h-8)+'px';tip=z;T0.tip=d?s.t+d:0;document.body.style.cursor=u.act?'pointer':''}
  // ---------------------------------------------------------------- the lesson
  const K=(k,t)=>touchy()?t:k,up=()=>K(back()?'Hold the down arrow':'Hold the up arrow',back()?'Drag down on the left':'Drag up on the left');
  const TOUR=[['pfd','Your main screen','Speed is on the left, height is on the right. The blue half is sky, the brown half is ground.'],['nd','Your map','You are the white triangle at the bottom. Follow the pink line.'],['eic','Engines and fuel','Both dials show how hard the engines are working. Warnings appear here too.'],[null,'Look around',K('Drag with the mouse to look around. Keys 1 to 7 jump between views, and 1 brings you back.','Drag on the right side to look around. The eye button brings you back.')],['ap','The autopilot','It can fly for you. Press E any time, or Take over below, and I will do the flying.']];
  // the first lesson: one skill at a time, each waits until it has been done
  let bas=0,basT=0,basS=null,trace=[];
  function basics(dt){const b=basS||(basS={alt:s.alt,h:s.h}),go=()=>{bas++;basT=0;basS=null;snd.tone(740,.35,.12,'sine',0,1);snd.tone(988,.5,.12,'sine',.1,1)},lv=Math.abs(s.bank)<4*DEG,dn=K(back()?'Hold the up arrow':'Hold the down arrow',back()?'Drag up on the left':'Drag down on the left');if(dt)basT+=dt;
    const L=[
      ['You’re flying','It holds steady by itself. '+K('Drag the mouse to look around, then press 1 to look ahead again.','Drag on the right side to look around.'),'',()=>basT>9],
      ['Climb',up()+' and watch the ground drop away. Climb 300 feet.','pfd',()=>s.alt>b.alt+300],
      ['Now let go','The plane keeps the climb you gave it. The big number on the right of the screen is your height.','pfd',()=>basT>6],
      ['Come down',dn+' until you’re going down gently, then let go.','pfd',()=>s.vsFpm<-350&&basT>3],
      ['Level off',up()+' in short taps until your height stops changing.','pfd',()=>Math.abs(s.vsFpm)<220&&basT>2.5&&(b.k=(b.k||0)+dt)>1.6||((Math.abs(s.vsFpm)>=220)&&(b.k=0),false)],
      ['Turn left',K('Hold the left arrow','Drag left')+'. The plane banks, and the nose follows. Turn 30 degrees.','nd',()=>angDiff(b.h,s.h)>30*DEG],
      ['Let go to level the wings','It rolls upright on its own. The horizon in the window should be flat.','',()=>lv&&basT>2.5],
      ['Turn right',K('Hold the right arrow','Drag right')+' until you’ve turned back the other way.','nd',()=>angDiff(s.h,b.h)>30*DEG],
      ['The green marker','It shows where you’re really going. Keep it on the horizon to stay level, and on the runway to land there.','',()=>lv&&basT>10],
      ['Hand it over',K('Press E and I’ll take the controls. Do that any time you want a rest.','Tap Take over and I’ll take the controls.'),'ap',()=>crew.auto||basT>20]];
    if(bas>=L.length){if(!s.over){s.over=true;s.phase='done';s.result='lesson';say('Good flying. That’s the first lesson done.',3,true);X.end(1.8)}return['Lesson done','Next, try a landing.',null]}
    const q=L[bas];if(dt&&q[3]())go();return[q[0],q[1],q[2]||null]}
  function lesson(){ // [title, text, control to light up, button label, button action]
    const S_=s.speeds,g=(s.L.route||[])[crew.k],r=s.ralt,d=crew.d||0,n=crew.next!=null?AC.flaps[crew.next]:0;
    if(s.begin==='basics'&&!(crew.auto&&bas<9))return basics(0);
    if(crew.auto)return['I’m flying',s.ground&&s.phase==='roll'?'Watch the speed on the left screen. We lift off at '+S_.vr+' knots.':g&&g.leg!=='final'?'Sit back and look around. Take it back whenever you like.':s.phase==='rollout'?'Slowing down on the runway.':'Lining up with the runway. Watch how the speed and height come down together.',null,'Give me control',handOver];
    if(s.phase==='roll'){if(!s.toga)return['Ready for take-off',K('Hold W to push the thrust levers forward.','Slide the thrust up on the right.')+' I’ll hold the speed after that.','thrust','Take-off power',()=>act('n1')];
      if(s.ias<S_.vr-3)return[Math.round(s.ias)+' knots',`Stay on the white centre line with ${K('the left and right arrows','small drags on the left')}. We lift off at ${S_.vr}.`,'pfd'];return['Rotate',up()+' to raise the nose. Let go once the ground drops away.',null]}
    if(s.phase==='rollout')return s.gs>30?['You’re down','Keep to the centre line. '+K('Hold B to brake.','Hold the Brake button.'),null,'Brake','hold:brake']:['Nicely done','Keep braking until we stop.',null,'Brake','hold:brake'];
    const t=crew.task;if(t==='gearup')return['Wheels up','We’re climbing. '+K('Press G to raise the wheels.','Raise the wheels.'),'gear','Raise the wheels',()=>act('gear')];
    if(t==='geardown')return['Wheels down',K('Press G to lower the wheels.','Lower the wheels.')+' They also help us slow down.','gear','Lower the wheels',()=>act('gear')];
    if(t==='flapup')return[n?'Flaps '+n:'Flaps up','We’re fast enough now. '+K('Press V to bring the flaps in.','Bring the flaps in.'),'flap',n?'Flaps '+n:'Flaps up',()=>act('flap',-1)];
    if(t==='flapdown')return['Flaps '+n,K('Press F.','Lower the flaps.')+' Bigger wings let us fly slower for landing.','flap','Flaps '+n,()=>act('flap',1)];
    if(!g||g.leg==='final'){if(r<70&&s.gearPos>.9)return['Ease back',K(back()?'Tap the down arrow':'Tap the up arrow',back()?'Drag down gently':'Drag up gently')+' and let it settle onto the runway.',null];if(r<450)return['Small moves only','Aim for the wide white blocks. Keep the runway in the middle of the window.',null];
      if(s.ilsNow&&s.ilsNow.al>1200&&s.ralt>120)return['We’ve missed the runway','No harm done, it happens to everyone. '+K('Press E','Tap below')+' and I’ll bring us round for another go.',null,'Bring us round',handOver];
      const i=s.ilsNow,off=i&&Math.abs(i.loc)>1.2,hi=i&&i.gsOk&&Math.abs(i.gs)>.7;return[(d<1.5?'Nearly there':d.toFixed(0)+' miles to run'),off?`The runway is to your ${i.la>0?'left':'right'}. Turn gently towards it.`:hi?(i.gs>0?'We’re a little high. Lower the nose slightly.':'We’re a little low. Raise the nose slightly.'):(s.next<s.L.gates.length?'Fly through the rings to the runway.':'Keep the runway in the middle of the window.')+' Two white and two red lights beside it mean the height is right.',null]}
    if(crew.round)return['Yours again','Follow the pink line on the map, or let me finish the turn back to the runway.','nd','Bring us round',handOver];
    if(g.leg==='turn'||g.leg==='base')return['Turn left',K('Hold the left arrow','Drag left')+' to bank through the rings. Let go and the wings level themselves.',null];
    if(crew.p&&crew.p.d<10.5)return['Coming down','Follow the rings down towards the runway. I’m bringing the speed back.',null];
    if(s.ralt<700||s.airT<16)return['Climbing',up()+' to climb and aim for the white ring. Let go to hold your path.',null];
    if(s.airT>20&&tour<TOUR.length)return TOUR[tour].slice(1).reduce((a,b)=>[...a,b],[]).concat([TOUR[tour][0]]);
    return['On course','Steer through the white rings. Nothing to change right now.',null]}
  let shown='';
  function coach(dt){
    if(s.begin==='basics')basics(dt);
    if(guided()||crew.auto){const l=lesson();if(TOUR[tour]&&l[0]===TOUR[tour][1]){tourT+=dt;if(tourT>9){tour++;tourT=0}}const lab=l[3]||'',k=l.slice(0,2).join()+lab;if(k!==shown){shown=k;$('cT_').textContent=l[0];$('cX').textContent=l[1];const b=$('cB_');b.hidden=!lab;b.textContent=lab;b.onclick=typeof l[4]==='function'?l[4]:null;b.dataset.hold=typeof l[4]==='string'?l[4].slice(5):''}$('coach').hidden=!helpOn;pit().hint(helpOn&&X.view().ck?l[2]||null:null);$('bAuto').textContent=crew.auto?'Give me control':'Take over'}
    else{$('coach').hidden=true;pit().hint(null);$('bAuto').textContent=crew.auto?'Give me control':'Co-pilot flies'}
    if((subT-=dt)<=0)$('sub').classList.remove('on')}
  // ---------------------------------------------------------------- what the aircraft and the other pilot say
  function calls(dt){
    const S_=s.speeds,r=s.ralt,on=s.onRunway(s.x,s.z);
    if(s.phase==='roll'&&s.toga||s.phase==='roll'&&s.ias>60){if(s.ias>=80)once('80',()=>snd.say('Eighty knots'));if(s.ias>=S_.v1)once('v1',()=>snd.say('V one'));if(s.ias>=S_.vr)once('vr',()=>snd.say('Rotate'))}
    if(s.phase==='air'&&(s.begin==='full'||s.begin==='circuit')&&s.airT>2.5&&s.vsFpm>300&&r>35)once('pos',()=>snd.say('Positive rate'));
    if(s.phase==='air'&&s.vsFpm<-150&&s.airT>25){for(const h of[2500,1000,500,400,300,200,100,50,40,30,20,10])if(r<h&&r>h-(h>100?90:h>50?30:9)&&s.gearPos>.5||h===2500&&r<h&&r>2300)once('h'+h,()=>snd.say({2500:'Twenty five hundred',1000:'One thousand',500:'Five hundred',400:'Four hundred',300:'Three hundred',200:C.weather==='fog'&&!guided()?'Minimums':'Two hundred',100:'One hundred',50:'Fifty',40:'Forty',30:'Thirty',20:'Twenty',10:'Ten'}[h]))}
    if(r>600&&s.vsFpm>300)for(const h of[500,400,300,200,100,50,40,30,20,10,1000])delete said['h'+h];
    if(s.phase==='rollout'&&s.ias<62)once('60',()=>snd.say('Sixty knots'));
    // warnings, worst first
    const A=[],R='#ff3b2e',Y='#ffb02e',W=[];const near=s.ilsNow&&s.ilsNow.dist<4&&Math.abs(s.ilsNow.loc)<4,ld=s.gearPos>.9&&s.flapSel>=5;let pull=false;
    if(!s.ground){
      if(s.shaker){A.push(['STALL, LOWER THE NOSE',R]);W.push(['Stall','Stall. Stall.',2]);if(every('shk',.13))snd.hit(130,.09,1.1)}
      let hit=0;for(let q=2;q<=12&&!hit;q+=2){const gx=s.x+s.vx*q,gz=s.z+s.vz*q,y=s.y+s.vy*q-s.G;if(s.L.height(gx,gz)>y-6&&!on)hit=q}if(hit&&!(near&&ld)&&s.airT>9&&(r>30||s.vsFpm<-300)){pull=true;A.push(['TERRAIN, PULL UP',R]);W.push(['Pull up','Terrain. Pull up.',2.2])}
      else if(r<2400&&r>30&&s.vsFpm<(-1100-r*1.35)*(guided()?1.35:1)){A.push(['SINK RATE',R]);W.push(['Sink rate','Sink rate',2.4])}
      if(r<500&&r>30&&!s.gearSel&&s.vsFpm<-100&&s.airT>40){A.push(['GEAR NOT DOWN',R]);W.push(['Too low. Gear.','Too low. Gear.',2.6])}else if(r<240&&r>30&&s.flapSel<5&&s.vsFpm<-100&&s.airT>40)W.push(['Too low. Flaps.','Too low. Flaps.',2.6]);
      if(Math.abs(s.bank)>37*DEG)W.push(['Bank angle','Bank angle',2.4]);
      if(s.ilsNow&&s.ilsNow.gsOk&&s.gearSel&&r<1000&&r>120&&s.ilsNow.gs<-.55)W.push(['Glide slope','Glide slope',3]);
      if(s.airT<30&&s.phase==='air'&&s.vsFpm<-250&&r<700&&r>30&&s.log.touch==null&&s.begin!=='final')W.push(['Don’t sink','Don’t sink',2.4]);
      if(s.cellT>.5)W.push(['Windshear','Windshear',4]),A.push(['WINDSHEAR',Y]);
      if(s.over)return;if(s.overspeed){A.push([s.flapPos>.5?'FLAP SPEED LIMIT '+Math.round(s.vmax):s.gearSel?'GEAR SPEED LIMIT '+Math.round(s.vmax):'OVERSPEED',Y]);if(every('os',.22))snd.tone(1500,.05,.09,'square')}
      if(s.spoiler>.1&&s.lever[0]>.35)A.push(['SPEED BRAKE OUT',Y])}
    else if(s.phase==='roll'&&s.lever[0]>.5){const bad=s.flapSel<1||s.flapSel>6?'FLAPS NOT SET FOR TAKE-OFF':s.park?'PARKING BRAKE ON':s.spdbrk>.05?'SPEED BRAKE NOT DOWN':s.trim<2.5||s.trim>9?'TRIM OUT OF RANGE':'';if(bad){A.push([bad,R]);if(every('cfg',.3))snd.tone(620,.16,.14,'square')}}
    s.eng.forEach((e,i)=>{if(!e.run)A.push(['ENGINE '+(i+1)+' FAILED',Y])});if(s.log.tail)A.push(['TAIL STRIKE',Y]);if(s.log.engine||s.log.belly)A.push(['AIRFRAME DAMAGE',Y]);if(s.fuel<900)A.push(['LOW FUEL',Y]);
    const o=pit().o;o.alerts=A;o.pull=pull;const red=A.some(a=>a[1]===R)&&!s.ground,am=A.some(a=>a[1]===Y);if((red||am)&&s.t>alertsOff){if(am&&!o.caution&&!red)snd.tone(880,.5,.12);o.caution=am||red;o.fire=!s.eng.every(e=>e.run)&&s.t-(T0.ef??-99)<25}else{o.caution=false;o.fire=false}
    if(W.length&&every('gw',W[0][2])&&s.t>alertsOff-12){snd.say(W[0][1]);banner=W[0][0];T0.bn=s.t}const bn=banner&&s.t-T0.bn<1.6;$('warn').hidden=!bn;if(bn)$('warn').textContent=banner;
    // how steady the approach was, from 1000 to 100 feet
    if(s.phase==='air'&&s.airT>60&&r<1000&&r>100&&s.ilsNow&&s.vsFpm<0){const i=s.ilsNow,vr=s.flapSel===8?S_.ref40:S_.ref30;stab.n+=dt;const bad=Math.abs(i.loc)>1||Math.abs(i.gs)>.7||s.ias>vr+20||s.ias<vr-4||s.vsFpm<-1100||s.gearPos<.9||s.flapSel<5;if(bad)stab.bad+=dt;if(!guided()&&r<(C.weather==='fog'?1000:500))once('stb',()=>{snd.say(bad?'Not stable. Go around.':'Stable');if(bad)say('Not stable: '+(s.gearPos<.9?'wheels not down':s.flapSel<5?'flaps not set':s.ias>vr+20?'too fast':s.ias<vr-4?'too slow':s.vsFpm<-1100?'coming down too fast':Math.abs(i.loc)>1?'off the centre line':'off the glide slope')+'. Press O to go around.',4)})}
    if(s.phase==='air'&&s.ilsNow&&s.ilsNow.al<0&&s.ilsNow.dist<8.5&&every('tr',.6)){const i=s.ilsNow;trace.push([i.dist,i.h*3.281,i.la*3.281])}if(s.phase==='rollout')once('trz',()=>trace.push([0,0,(s.ilsNow||{la:0}).la*3.281]))}
  function checklist(){const o=pit().o,q=(t,v,ok)=>({t,v,ok:!!ok}),d=crew.d||0;if(s.phase==='roll')o.check={title:'BEFORE TAKE-OFF',items:[q('Flaps',AC.flaps[s.flapSel]||'UP',s.flapSel>=1&&s.flapSel<=6),q('Stabiliser trim',s.trim.toFixed(1),s.trim>=3&&s.trim<=8.5),q('Speed brake',s.spdbrk>.05?'OUT':'DOWN',s.spdbrk<.05),q('Auto brake',s.autobrake===-1?'RTO':'NOT SET',s.autobrake===-1),q('Landing lights',s.lights.land?'ON':'OFF',s.lights.land),q('Parking brake',s.park?'ON':'RELEASED',!s.park),q('Take-off speeds',`${s.speeds.v1} ${s.speeds.vr} ${s.speeds.v2}`,1)]};
    else if(s.phase==='air'&&d>9.5&&s.begin!=='circuit'||s.phase==='air'&&s.airT<100&&s.begin!=='final')o.check={title:'AFTER TAKE-OFF',items:[q('Landing gear',s.gearPos<.03?'UP':s.gearSel?'DOWN':'MOVING',s.gearPos<.03),q('Flaps',AC.flaps[s.flapSel]||'UP',s.flapSel===0||s.begin==='circuit'&&s.flapSel<=3),q('Engines',Math.round(s.eng[0].n1)+' / '+Math.round(s.eng[1].n1),s.eng.every(e=>e.run)),q('Auto brake',s.autobrake===-1?'RTO':s.autobrake||'OFF',s.autobrake>=0)]};
    else o.check={title:'LANDING',items:[q('Landing gear',s.gearPos>.97?'DOWN':s.gearSel?'MOVING':'UP',s.gearPos>.97),q('Flaps',AC.flaps[s.flapSel]||'UP',s.flapSel>=7),q('Speed brake',s.armed?'ARMED':s.spdbrk>.05?'OUT':'NOT ARMED',s.armed||s.assist||s.phase==='rollout'),q('Auto brake',s.autobrake>0?(s.autobrake===4?'MAX':s.autobrake):'NOT SET',s.autobrake>0),q('Landing speed',Math.round((s.flapSel===8?s.speeds.ref40:s.speeds.ref30)+5)+' KT',s.flapSel>=7&&s.ias<s.speeds.ref30+16),q('Runway '+s.nav.num,s.lat==='LOC'?'CAPTURED':s.ilsNow&&s.ilsNow.locOk?'IN RANGE':'NO SIGNAL',s.ilsNow&&s.ilsNow.locOk)]}}
  // ---------------------------------------------------------------- events from the flight model
  function events(){for(const e of s.events.splice(0)){const v=X.view();
    if(e.type==='gear'){thud();snd.hit(260,3.4,.35);if(crew.auto||guided())snd.say(e.down?'Gear down':'Gear up')}
    if(e.type==='flap'){snd.hit(700,1.6,.08);if(crew.auto||guided())snd.say(e.flap?'Flaps '+e.flap:'Flaps up')}
    if(e.type==='helped')say({gearup:'I’ve raised the wheels for you',geardown:'I’ve lowered the wheels for you',flapup:'I’ve brought the flaps in for you',flapfast:'A little fast for these flaps, so I’ve brought them in one step',flapdown:'I’ve lowered the flaps for you'}[e.what],2.6);
    if(e.type==='ap'&&!e.on&&!guided())for(let i=0;i<3;i++)snd.tone(i%2?620:830,.16,.12,'square',i*.17);if(e.type==='ap')clack();
    if(e.type==='apoff')say('Autopilot off. You have control.',2.5);
    if(e.type==='note')say({gearlock:'The wheels stay down on the ground',apearly:'Autopilot works from 400 feet up',aboff:'Automatic brakes off, you have the brakes',edge:'Nothing out here but sea and sky. Turn back towards the runway.'}[e.id],3);
    if(e.type==='engfail'){T0.ef=s.t;snd.hit(300,1.8,.7);for(let i=0;i<5;i++)snd.tone(i%2?660:880,.2,.12,'square',.2+i*.22);say(s.eng.every(q=>!q.run)?'Both engines are out. Keep the speed at 210 and pick somewhere to land.':`Engine ${e.i+1} has failed. ${s.ground?'Past V1, so keep going. ':''}Hold it straight with ${e.i?'left':'right'} rudder.`,6)}
    if(e.type==='goaround')say('Going around',2.5,true);if(e.type==='round')say('I’m taking us round for another approach',4);
    if(e.type==='bolt'){const k=clamp(1.2-e.d/3000,.1,1);v.bolt(e.i,k);snd.hit(1600,2.6*k+.8,1.1*k,Math.min(6,e.d*2/340));}
    if(e.type==='touch'){snd.hit(3200,.3,.5);snd.hit(900,.5,Math.min(1.2,.25+e.fpm/700));X.photo()}if(e.type==='bounce')snd.hit(900,.4,.5);
    if(e.type==='scrape'){snd.hit(1500,1.8,1);say({tail:'Tail strike',engine:'An engine touched the ground',belly:'We’re on the belly',gearup:'The wheels are not down',body:'Something touched the ground'}[e.what]||'Something touched the ground',3)}
    if(e.type==='crash'){v.boom(s);snd.hit(1200,3,1.3);snd.hit(200,2.4,1);v.flash=.6;v.mode=0;X.end(3)}
    if(e.type==='ditch'){snd.hit(500,3,1);say('We’re down on the water, and floating',3);X.end(2.6)}
    if(e.type==='finish')X.end(.9)}}
  // ---------------------------------------------------------------- one frame
  function step(dt){ // 1/60 s
    crew.step(dt);s.step(ctl,dt)}
  function frame(dt){events();if(s.over)return;calls(dt);if((T0.ck=(T0.ck||0)-dt)<=0){T0.ck=.4;checklist()}coach(dt);const o=pit().o;o.leg=crew.k;if(tip&&T0.tip&&s.t>T0.tip)tipOff();
    if(mv.due&&!drag){mv.due=0;const z=X.view().ck&&pit().pick(mv.e[2],mv.e[3]);if(z){if(z!==tip)showTip(z,mv.e[0],mv.e[1])}else if(tip&&!T0.tip)tipOff()}
    if((T0.h=(T0.h||0)-dt)>0)return;T0.h=.09;const tgt=Math.round(s.mcp.spd);$('iV').textContent=Math.round(Math.max(0,s.ias));$('iA').textContent=fmt(Math.max(0,s.ralt));const f=s.ground?0:Math.round(s.vsFpm/50)*50;$('iS').textContent=(f>0?'+':f<0?'−':'')+fmt(Math.abs(f))+' ft/min';$('iS').className='';$('th').firstElementChild.style.height=s.lever[0]*100+'%';
    $('bGear').textContent=s.gearSel?'Wheels up':'Wheels down';$('bGear').disabled=s.ground;$('bF1').disabled=s.flapSel<=0;$('bF2').disabled=s.flapSel>=8;$('bFl').textContent=s.flapSel?'Flaps '+AC.flaps[s.flapSel]:'Flaps up'}
  // ---------------------------------------------------------------- after the flight
  // side view and top view of the approach, against the ideal path
  function drawTrace(){const c=$('dG'),t=trace;c.hidden=t.length<12;if(c.hidden)return;const g=c.getContext('2d'),W=1200,H=440,mx=Math.max(2,Math.ceil(t[0][0])),X_=d=>W-40-(d/mx)*(W-150),top=Math.max(700,mx*318.4*1.25),Y1=h=>236-h/top*200,lm=Math.max(600,...t.map(q=>Math.min(4000,Math.abs(q[2])))),Y2=l=>350-clamp(l/lm,-1,1)*62;g.clearRect(0,0,W,H);g.fillStyle='rgba(255,255,255,.06)';g.fillRect(90,20,W-130,220);g.fillRect(90,280,W-130,138);g.font='500 24px Saira, Arial';g.fillStyle='#b6c0ca';g.textAlign='left';g.fillText('Height',100,48);g.fillText('Left and right',100,308);g.textAlign='center';for(let d=0;d<=mx;d+=mx>5?2:1)g.fillText(d?d+' mi':'Runway',Math.min(W-60,X_(d)),268);
    g.fillStyle='rgba(89,217,140,.2)';g.beginPath();g.moveTo(X_(0),Y1(0));g.lineTo(X_(mx),Y1(mx*318.4*1.117));g.lineTo(X_(mx),Y1(mx*318.4*.883));g.fill();g.beginPath();g.moveTo(X_(0),Y2(50));g.lineTo(X_(mx),Y2(mx*106));g.lineTo(X_(mx),Y2(-mx*106));g.lineTo(X_(0),Y2(-50));g.fill();g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2;g.setLineDash([10,8]);g.beginPath();g.moveTo(X_(0),Y1(0));g.lineTo(X_(mx),Y1(mx*318.4));g.moveTo(X_(0),Y2(0));g.lineTo(X_(mx),Y2(0));g.stroke();g.setLineDash([]);
    g.strokeStyle='#ff4a26';g.lineWidth=5;g.lineJoin='round';g.beginPath();t.forEach((q,i)=>g[i?'lineTo':'moveTo'](X_(q[0]),Y1(Math.min(top*1.08,q[1]))));g.stroke();g.beginPath();t.forEach((q,i)=>g[i?'lineTo':'moveTo'](X_(q[0]),Y2(-q[2])));g.stroke()}
  function results(){
    document.body.classList.remove('simu','guided','nohelp');$('coach').hidden=true;$('tip').hidden=true;$('warn').hidden=true;document.body.style.cursor='';pit().hint(null);drawTrace();const t=s.log.touch,land=s.result==='landed',les=s.result==='lesson',ok=land||les||s.result==='ditched',rows=[],tips=[],row=(n,v,g,w)=>rows.push([n,v,g,w]);S.flights++;let pts=0,mx=0;const mark=(k,w)=>{pts+=k*w;mx+=w};
    if(land){S.landings++;const off=!t.rw,ft=t.dist*3.281;
      row('Touchdown',t.rate+' ft/min',t.rate<=360?1:t.rate<=600?.5:0,'Below 360 is normal');mark(clamp(1-(t.rate-180)/620,0,1),3);
      if(!off){row('Where you touched down',fmt(ft)+' ft past the start',ft>300&&ft<3000?1:ft<=300?0:.5,'1,000 to 2,000 is ideal');mark(ft>700&&ft<2300?1:ft>300&&ft<3200?.6:.1,2);row('Off the centre line',Math.round(Math.abs(t.centre)*3.281)+' ft',Math.abs(t.centre)<4?1:Math.abs(t.centre)<9?.5:0,'Within 13');mark(clamp(1-(Math.abs(t.centre)-2)/12,0,1),2)}
      const dv=Math.round(t.ias-t.vref);row('Landing speed',Math.round(t.ias)+' kt',dv>-6&&dv<=8?1:dv<=18&&dv>-12?.5:0,Math.round(t.vref)+' kt for this weight');mark(clamp(1-Math.max(0,Math.abs(dv-1)-5)/18,0,1),1.5);
      if(stab.n>8){const p=Math.round(100*(1-stab.bad/stab.n));row('Steady approach',p+'% of the way',p>=85?1:p>=55?.5:0,'From 1,000 ft down');mark(p/100,1.5)}
      if(s.log.bounces)row('Bounces',s.log.bounces,.4,'None');if(s.log.tail||s.log.engine||s.log.belly||s.log.gearup)row('Damage',s.log.gearup?'Landed with the wheels up':s.log.tail?'Tail strike':'Scraped the ground',0,'None');if(s.log.touch.wrong)row('Runway','A different one from planned',.5,s.L.st.to);
      if(s.flapOver>4)tips.push('Flaps were out above their speed limit. Slow down before each setting.');if(t.rate>600)tips.push('Start raising the nose at about 30 feet, a little at a time, and close the thrust as you do.');else if(t.rate<90&&ft>2600)tips.push('It was soft but it floated. Let the wheels touch by 2,000 feet along.');if(ft<300&&!off)tips.push('That was close to the start of the runway. Aim for the wide white blocks.');if(ft>3000&&!off)tips.push('You used up a lot of runway. Cross the start of it at about 50 feet and at landing speed.');if(dv>14)tips.push(`Come in slower: ${Math.round(t.vref+5)} knots is right for this weight.`);if(dv<-8)tips.push('You were slow. Stay above the amber mark on the speed scale.');if(Math.abs(t.centre)>9&&!off)tips.push('Line up earlier and make smaller corrections.');if(Math.abs(t.crab)>6)tips.push('Straighten the nose with rudder just before you touch down.');if(s.log.maxBank>35)tips.push('Keep the bank under 30 degrees.');if(off)tips.push('You landed away from the runway. Follow the pink line on the map to find it.')}
    const sc=mx?pts/mx*(t&&!t.rw?.4:1)*(t&&Math.abs(t.centre||0)>14?.7:1)*(s.log.tail||s.log.gearup?.6:1):0;$('dT').textContent=!ok?'Flight lost':les?'First lesson done':s.result==='ditched'?'Everyone is safe':crew.auto?'Landed by your co-pilot':t&&!t.rw?'Off the runway':sc>.88?'Excellent landing':sc>.7?'Good landing':sc>.45?'Safe landing':'Rough landing';
    $('dP').textContent=!ok?`${s.why}. ${WHY[s.why]||'Try again, a little gentler.'}`:les?'You can climb, descend and turn. A landing puts them together.':s.result==='ditched'?`You put it down on the water at ${s.fpm} ft/min with no engines.`:tips[0]||(guided()?'Nothing to fix. Try it as a pilot, or pick rougher weather.':'Nothing to fix. Try more wind, low cloud or an engine failure.');
    $('dL').innerHTML=rows.map(r=>`<li class="${r[2]===1?'g':r[2]?'m':'b'}"><span>${r[0]}</span><b>${esc(r[1])}</b><em>${esc(r[3])}</em></li>`).join('');$('dN').textContent=tips.slice(1,3).join(' ');if(ok&&t&&t.rw&&!crew.auto){if(S.smoothSim==null||t.rate<S.smoothSim)S.smoothSim=t.rate;S.pax+=189}save();
    $('dA').onclick=()=>X.start();$('dB').onclick=()=>setup();$('dC').hidden=guided()&&!les&&!(sc>.7);$('dC').textContent=les?'Try a landing':guided()?'Try the landing as a pilot':'Same flight in rough weather';$('dC').onclick=()=>{if(les)C.begin='final';else if(guided()){C.level='pilot';C.begin='final'}else C.weather=C.weather==='cross'?'storm':'cross';keep();X.brief({kind:'S',n:0,cfg:cfg()})};X.show('simres')}
  const WHY={'Went into the water':'Watch the height on the right of the main screen, and climb when it runs low.','Hit the ground':'Watch the height on the right of the main screen, and climb when it runs low.','Hit the ground too hard':'Slow the descent before the runway: raise the nose a little at about 30 feet.','Dragged a wing':'Level the wings before you touch down.','Nose first into the ground':'Raise the nose slightly before the wheels touch.','Flew into the hillside':'When you hear “pull up”, raise the nose and add full thrust.','Hit a building':'Stay on the pink line close to the ground.','Lost control on the ground':'Use small rudder inputs at speed.'};
  // ---------------------------------------------------------------- buttons on screen, and the list of keys
  const keysOn=()=>{$('kb').hidden=false},keysOff=()=>{$('kb').hidden=true};$('kbX').onclick=keysOff;$('bKeys').onclick=keysOn;
  $('bGear').onclick=()=>act('gear');$('bF1').onclick=()=>act('flap',-1);$('bF2').onclick=()=>act('flap',1);$('bAuto').onclick=()=>handOver();$('bEye').onclick=()=>{const o=['main','panel','stand','left'],P=pit(),i=o.indexOf(P.vn);X.view().mode=1;P.view_(o[(i+1)%o.length])};
  const hold=(b,k)=>{const on=e=>{e.preventDefault();const q=typeof k==='function'?k():k;if(q){holds[q]=1;b.dataset.on=q}},off=()=>{if(b.dataset.on)holds[b.dataset.on]=0;b.dataset.on=''};b.addEventListener('pointerdown',on);for(const t of['pointerup','pointercancel','pointerleave'])b.addEventListener(t,off)};hold($('bBr'),'brake');hold($('bRv'),'rev');hold($('cB_'),()=>$('cB_').dataset.hold);
  return{setup,instructor,fresh,begin,read,step,frame,results,key,pdown,pmove,pup,wheel,handOver,act,cfg,C,release(){for(const k in keys)keys[k]=0;holds={};drag=null},leave(){document.body.classList.remove('simu','guided','nohelp');if(X.view())pit().hint(null);tipOff();$('coach').hidden=true;keysOff()},get s(){return s},get crew(){return crew},ctl}
};
})();
