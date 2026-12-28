// Rough Air on phones: knowing it is a phone, full screen, staying awake, sound that comes back, tilt steering, a buzz on touchdown,
// adding it to the home screen, and getting the picture back if the phone takes it away. On a computer none of this does anything.
(function(){
const RA=window.RA,$=id=>document.getElementById(id),D=document,B=D.body,N=navigator,clamp=RA.clamp;
const coarse=matchMedia('(pointer:coarse)').matches,ios=/iP(hone|od|ad)/.test(N.userAgent)||N.platform==='MacIntel'&&N.maxTouchPoints>1;
const app=()=>matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches&&!full()||N.standalone===true; // opened from the home screen
const full=()=>D.fullscreenElement||D.webkitFullscreenElement||null,root=D.documentElement,ask=root.requestFullscreen||root.webkitRequestFullscreen;
const P=RA.Phone={on:false,upright:false,ios,app,S:null,
  // the short side tells a phone from a tablet, whichever way it is held
  size(){const w=innerWidth,h=innerHeight;P.on=coarse&&(Math.min(screen.width||w,screen.height||h)<=540||w<=540);P.upright=h>w;B.classList.toggle('ph',P.on);B.classList.toggle('upr',P.on&&P.upright)},
  // ---------------------------------------------------------------- full screen. An iPhone only allows it from the home screen
  canFull:!!ask&&!(ios&&/iP(hone|od)/.test(N.userAgent)),full,
  async goFull(turn){if(!P.canFull)return false;try{if(!full())await ask.call(root,{navigationUI:'hide'})}catch(e){return false}if(turn)P.turn();return true},
  outFull(){try{screen.orientation.unlock()}catch(e){}try{if(full())(D.exitFullscreen||D.webkitExitFullscreen).call(D)}catch(e){}},
  // Android turns the picture sideways even when the phone's own rotation is locked. It has to be full screen first
  canTurn:!!(coarse&&!ios&&screen.orientation&&screen.orientation.lock),
  turn(){try{const p=screen.orientation.lock('landscape');p&&p.catch(()=>{})}catch(e){}},
  // ---------------------------------------------------------------- the screen stays on while you fly, and only then
  async awake(on){P.want=on;if(!coarse||!N.wakeLock)return;if(on){if(P.lock||P.asking||D.hidden)return;P.asking=true;try{const l=await N.wakeLock.request('screen');P.lock=l;l.addEventListener('release',()=>{if(P.lock===l)P.lock=null});if(!P.want)P.awake(false)}catch(e){}P.asking=false}
    else if(P.lock){const l=P.lock;P.lock=null;try{await l.release()}catch(e){}}},
  buzz(ms){if(P.on&&P.S&&!P.S.nobuzz&&N.vibrate)try{N.vibrate(ms)}catch(e){}},canBuzz:coarse&&!!N.vibrate&&!ios,
  // ---------------------------------------------------------------- sound: phones stop it for a call, another app or the lock screen, and only a touch may start it again
  sound(get){if(!coarse)return;let was=false;const wake=()=>{const c=get();if(!c||D.hidden)return;if(c.state!=='running'){const p=c.resume();p&&p.catch&&p.catch(()=>{})}};
    for(const t of['touchend','pointerup','click'])addEventListener(t,wake,{capture:true,passive:true});
    D.addEventListener('visibilitychange',()=>{const c=get();if(!c)return;if(D.hidden){was=true;try{const p=c.suspend();p&&p.catch&&p.catch(()=>{})}catch(e){}}
      else if(was){was=false;wake();
        // an iPhone can say the sound is running when its clock has stopped. Stopping and starting it again brings it back
        const t=c.currentTime;setTimeout(()=>{if(!D.hidden&&c.state==='running'&&c.currentTime===t)try{c.suspend().then(()=>c.resume()).catch(()=>{})}catch(e){}},400)}})},
  // ---------------------------------------------------------------- tilt steering, off unless chosen. The way the phone is held when the flight starts is straight ahead
  canTilt:coarse&&'DeviceOrientationEvent'in window,up:null,zero:null,
  // 'on', 'no' when the player or the phone refused, 'none' when the phone has no such sensor. Phones only ask after a touch
  async tiltOn(){const E=window.DeviceOrientationEvent;if(!E)return'none';if(E.requestPermission){try{if(await E.requestPermission()!=='granted')return'no'}catch(e){return'no'}}P.listen();for(let i=0;i<16&&!P.up;i++)await new Promise(r=>setTimeout(r,100));return P.up?'on':'none'},
  listen(){if(P.lis)return;P.lis=1;addEventListener('deviceorientation',e=>{if(e.beta==null||e.gamma==null)return;const b=e.beta*Math.PI/180,g=e.gamma*Math.PI/180,x=-Math.cos(b)*Math.sin(g),y=Math.sin(b),z=Math.cos(b)*Math.cos(g),
      a=((screen.orientation?screen.orientation.angle:window.orientation||0)%360+360)%360;const[r,u]=a===90?[-y,x]:a===270?[y,-x]:a===180?[-x,-y]:[x,y];
      if(P.angle!==a){P.angle=a;P.zero=null}P.up={r:Math.asin(clamp(r,-1,1)),t:Math.atan2(z,u)}})}, // r: right edge up, t: how far the top leans away
  center(){P.zero=null},
  // x: right is right. y: 1 is pushing the top away, -1 is pulling it towards you, the way a control wheel moves
  tilt(){if(!P.on||!P.S||!P.S.tilt)return null;P.listen();if(!P.up)return null;if(!P.zero)P.zero={...P.up};
    const f=(d,m)=>{const v=clamp((Math.abs(d)-.035)/m,0,1);return Math.sign(d)*v};let t=P.up.t-P.zero.t;if(t>Math.PI)t-=2*Math.PI;if(t<-Math.PI)t+=2*Math.PI;const k=[1.45,1,.66][P.S.tiltK??1];return{x:f(-(P.up.r-P.zero.r),.42*k),y:f(t,.34*k)}},
  // ---------------------------------------------------------------- the home screen
  // Android's browsers have an install window of their own that a button may open, though they only offer it after a while. An iPhone has none, so there the steps are written out.
  // Pages opened inside another app, such as Instagram, can't be installed at all: those players are told how to get to their browser
  prompt:null,inApp:/FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Bytedance|Snapchat|Pinterest|LinkedInApp|MicroMessenger|\bLine\/|; wv\)/i.test(N.userAgent)||/iP(hone|od)/.test(N.userAgent)&&!/Safari\//.test(N.userAgent)&&N.standalone!==true,
  steps(){const u=N.userAgent;if(P.inApp)return[ios?'Tap the <b>•••</b> or the compass button of the app you’re in now.':'Tap the <b>⋮</b> or <b>•••</b> button of the app you’re in now.',ios?'Choose <b>Open in browser</b> or <b>Open in Safari</b>. You can also copy the link and paste it there.':'Choose <b>Open in browser</b> or <b>Open in Chrome</b>. You can also copy the link and paste it there.','Rough Air can be installed from there.'];
    if(ios)return[/CriOS|FxiOS|EdgiOS|OPT\//.test(u)?'Tap <b>Share</b>, beside the address or in your browser’s menu.':'Tap <b>Share</b>, the square with an arrow. If you don’t see it, tap <b>•••</b> first.','Scroll down and tap <b>Add to Home Screen</b>. It may be under <b>View More</b>.','Tap <b>Add</b>, then open Rough Air from its new icon.'];
    if(/Firefox/.test(u))return['Tap the <b>⋮</b> menu.','Tap <b>Add app to Home screen</b> or <b>Install</b>.','Open Rough Air from its new icon.'];if(/SamsungBrowser/.test(u))return['Tap the <b>☰</b> menu.','Tap <b>Add page to</b>, then <b>Home screen</b>.','Open Rough Air from its new icon.'];
    return['Tap the <b>⋮</b> menu of your browser.','Tap <b>Add to Home screen</b> or <b>Install app</b>.','Open Rough Air from its new icon.']},
  mem(o){try{const m=JSON.parse(localStorage.getItem('roughair.home')||'{}');if(o){Object.assign(m,o);localStorage.setItem('roughair.home',JSON.stringify(m))}return m}catch(e){return{}}},
  // the card itself. how: 'offer' as the page opens, 'steps' when the steps were asked for
  card(how){const st=how==='steps'||ios||P.inApp;P.how=how;$('hsT').textContent=P.inApp?'Open it in your browser':'Install Rough Air on your phone';$('hsP').textContent=P.inApp?'This app can’t install games or show them full screen.':'It opens like an app, full screen, and starts faster.';
    $('hsL').hidden=!st;$('hsL').innerHTML=st?P.steps().map(t=>`<li><span>${t}</span></li>`).join(''):'';const b=$('hsI');b.hidden=st&&!P.prompt&&!P.inApp;b.disabled=false;b.textContent=P.inApp?'Copy link':'Install';$('hsX').textContent=P.first?'Play in the browser':'Close';$('hs').hidden=false},
  offer(){const m=P.mem(),d=(Date.now()-(m.at||0))/864e5;if(!P.on||app()||m.done||(m.n||0)>=3||(m.n||0)&&d<7)return;P.first=true;P.card('offer')},
  async install(){if(P.inApp){let ok=false;try{await N.clipboard.writeText(location.origin+'/');ok=true}catch(e){const a=D.createElement('textarea');a.value=location.origin+'/';D.body.append(a);a.select();try{ok=D.execCommand('copy')}catch(_){}a.remove()}$('hsI').textContent=ok?'Copied':location.host;return}
    // the browser may not have offered its window yet. Give it a moment, then write the steps out
    if(!P.prompt){$('hsI').disabled=true;$('hsI').textContent='One moment';for(let i=0;i<12&&!P.prompt;i++)await new Promise(r=>setTimeout(r,250));if($('hs').hidden)return;if(!P.prompt){P.wanted=true;P.card('steps');return}$('hsI').disabled=false;$('hsI').textContent='Install'}
    const p=P.prompt;P.prompt=null;try{await p.prompt();const c=await p.userChoice;if(c&&c.outcome==='accepted'){P.mem({done:1});P.shut();return}}catch(e){P.prompt=p;P.card('steps');return}P.shut()},
  // Android offers its window only after half a minute on the page. Whoever pressed Install before that is asked once more, back on the menu
  again(){if(P.wanted&&P.prompt&&!P.mem().done){P.wanted=false;P.card('offer')}},
  shut(){$('hs').hidden=true;if(P.first){P.first=false;const m=P.mem();P.mem({n:(m.n||0)+1,at:Date.now()});P.onShut&&P.onShut()}}
};
P.size();addEventListener('resize',P.size);
addEventListener('beforeinstallprompt',e=>{if(!coarse)return;e.preventDefault();P.prompt=e;if(!$('hs').hidden&&P.how==='steps')P.card('steps')});
addEventListener('appinstalled',()=>{P.prompt=null;P.mem({done:1});if(!$('hs').hidden)P.shut()});
if(N.getInstalledRelatedApps)try{N.getInstalledRelatedApps().then(l=>{if(l.length){P.mem({done:1});if(P.first)P.shut()}}).catch(()=>{})}catch(e){}
D.addEventListener('visibilitychange',()=>{if(!D.hidden&&P.want)P.awake(true)});
$('hsI').onclick=()=>P.install();$('hsX').onclick=()=>P.shut();
if(coarse){
  // a drag that starts at the very edge would otherwise turn the browser's page, and a second finger would zoom it
  for(const id of['padY','padT','stick','th','gl'])$(id).addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
  addEventListener('gesturestart',e=>e.preventDefault());
  // phones can report the old size for a moment after they are turned
  const again=()=>{for(const t of[120,400,900])setTimeout(()=>{if(innerWidth!==again.w||innerHeight!==again.h){again.w=innerWidth;again.h=innerHeight;dispatchEvent(new Event('resize'))}},t)};
  addEventListener('resize',()=>{again.w=innerWidth;again.h=innerHeight});addEventListener('orientationchange',again);if(screen.orientation&&screen.orientation.addEventListener)screen.orientation.addEventListener('change',again);
  // keeps what has been downloaded on the phone, so the next visit starts quickly and uses little data
  if('serviceWorker'in N&&/^https:|^http:\/\/localhost/.test(location.href)&&!/claude/.test(location.hostname))addEventListener('load',()=>{N.serviceWorker.register('sw.js').then(()=>N.serviceWorker.ready).then(r=>{const tell=()=>{if(!(RA.game&&RA.game.ready)){setTimeout(tell,3000);return}
    const have=performance.getEntriesByType('resource').map(q=>q.name).filter(u=>/[?&]v=|cdn\.jsdelivr|\.(png|jpg)$/.test(u));if(r.active)r.active.postMessage({keep:root.dataset.v,have:[location.origin+'/',...have]})};setTimeout(tell,3000)}).catch(()=>{})});
}
})();
