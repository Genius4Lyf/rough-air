// Rough Air: the panel beside the live picture. Choosing an exercise, reading it, and the debrief afterwards.
(function(){
const RA=window.RA,{clamp,lerp,AC}=RA,H=RA.School;
// api: C (what was chosen last), guided(), keep(), start(ex,watch), free(), preview(cfg|null), back(), flipBack(), home()
RA.makeClass=function(X,A){
  const{$,S,esc,save,coarse}=X,fmt=n=>Math.round(n).toLocaleString('en-US'),C=A.C;
  const LV=()=>C.level==='pilot'?'pilot':'new',book=()=>{const s=S.sch||(S.sch={});return s[LV()]||(s[LV()]={})};
  const mark=id=>book()[id],passed=id=>!!(mark(id)||{}).p,next=()=>H.EXERCISES.find(e=>!passed(e.id)),done=l=>l.filter(e=>passed(e.id)).length;
  let page='home',last={}; // last: how far each page was scrolled
  const PARENT=p=>p==='home'?null:p.startsWith('ex:')?'sec:'+H.byId(p.slice(3)).sec:p==='keys'||p==='speeds'?from:'home',title=p=>p==null?'Menu':p==='home'?'All exercises':p.startsWith('sec:')?H.SECTIONS.find(s=>s.id===p.slice(4)).name:p.startsWith('ex:')?H.byId(p.slice(3)).name:p==='free'?'Free flight':'';
  let from='home';
  const row=(go,main,sub,end='',cls='')=>`<button type="button" class="rw ${cls}" data-go="${go}"><span><b>${main}</b>${sub?`<i>${sub}</i>`:''}</span>${end}<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8"/></svg></button>`;
  const status=e=>{const m=mark(e.id);return m&&m.p?`<em class="ok">Passed ${m.b}%</em>`:m?`<em class="no">Best ${m.b}%</em>`:next()===e?'<em class="nx">Next</em>':''};
  function home(){const n=next();
    return[`<h2>Flight simulator</h2><p class="dim">${A.guided()?'Your co-pilot shows you every move with a hand signal. The controls hold the plane steady when you let go.':'Raw controls, trim, autopilot and instrument landings. The co-pilot only helps when you ask.'}</p><div class="cards">`+
      H.SECTIONS.map(s=>{const l=H.inSection(s.id),d=done(l);return`<button type="button" class="cd" data-go="sec:${s.id}"><img src="art/sim-${s.pic}.jpg" alt="" width="132" height="88"><span><b>${s.name}</b><i>${s.about}</i><u style="--v:${100*d/l.length}%"></u><em>${d} of ${l.length} passed</em></span></button>`}).join('')+
      `<button type="button" class="cd" data-go="free"><img src="art/sim-free.jpg" alt="" width="132" height="88"><span><b>Free flight</b><i>Pick the place, the weather and what goes wrong</i></span></button></div>`,
      n?`<button class="cta" data-go="ex:${n.id}">${done(H.EXERCISES)?'Next':'Start'}: ${n.name}</button>`:'<p>Every exercise passed. '+(A.guided()?'Try them again as a pilot.':'Nothing left to teach you here.')+'</p>']}
  function section(id){const s=H.SECTIONS.find(q=>q.id===id),l=H.inSection(id);return[`<h2>${s.name}</h2><p class="dim">${s.about}. ${done(l)} of ${l.length} passed.</p><ol class="ls">${l.map((e,i)=>`<li>${row('ex:'+e.id,`<s>${i+1}</s>${e.name}`,H.conditions(e),status(e))}</li>`).join('')}</ol>`,'']}
  function exercise(id){const e=H.byId(id),m=mark(id),sp=RA.jetSpeeds(e.mass||63000),F=[['Where',RA.PLACES.find(p=>p.id===e.place).name],['Weather',H.conditions(e).split(', ').slice(1).join(', ')],['You start',{full:'On the runway',circuit:'On the runway',basics:'In the air, 3,000 feet up',glide:'In the air, 7 miles out'}[e.begin]||'In the air, '+(e.nm||8)+' miles out'],e.goal==='climb'||e.goal==='stop'?['Lift-off speed',sp.vr+' knots']:e.goal==='lesson'?['Speed','Kept for you']:['Landing speed',Math.round(sp.ref30+5)+' knots']];
    return[`<h2>${e.name}</h2><p>${e.brief}</p><dl class="ft">${F.map(f=>`<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('')}</dl><h3>You practise</h3><ul class="te">${e.teach.map(t=>`<li>${t}</li>`).join('')}</ul>${m?`<p class="${m.p?'okp':'dim'}">${m.p?`Passed with ${m.b}%.`:`Best so far ${m.b}%. ${H.PASS}% passes.`}</p>`:e.goal==='lesson'?'':`<p class="dim">${H.PASS}% passes.</p>`}<div class="lk">${row('keys','Controls',coarse?'What each finger does':'Every key, and which way is up')}${row('speeds','Speeds','How slow and how fast, for each flap setting')}</div>`,
      `<button class="cta" id="sGo">Start</button>${e.watch===false||e.goal==='lesson'?'':'<button class="cta b" id="sWa">Watch it done</button>'}`]}
  const speeds=(m=63000,cur=-1)=>{const v=RA.jetSpeeds(m);return`<table class="sp"><thead><tr><th>Flaps</th><th>Slowest</th><th>Fastest</th></tr></thead><tbody>${H.speedCard(m).map(q=>`<tr data-i="${q.i}" class="${q.i===cur?'on':''}"><td>${q.name}</td><td>${q.lo}</td><td>${q.hi}</td></tr>`).join('')}</tbody></table><dl class="ft"><div><dt>Lift off at</dt><dd>${v.vr}</dd></div><div><dt>Climb at</dt><dd>${v.v2+10}</dd></div><div><dt>Land at, flaps 30</dt><dd>${Math.round(v.ref30+5)}</dd></div></dl><p class="dim">Knots, for a plane weighing ${fmt(m/1000)} tonnes.</p>`};
  const keysPage=()=>[`<h2>Controls</h2><button type="button" class="tg" id="sK">${coarse?A.back()?'Drag down to raise the nose, like pulling back':'Drag up to raise the nose':A.back()?'Down arrow raises the nose, like pulling back':'Up arrow raises the nose'}<em>Change</em></button><dl class="ky">${[...$('kb').querySelectorAll('dt')].map(d=>`<dt>${d.innerHTML}</dt><dd>${d.nextElementSibling.innerHTML}</dd>`).join('')}</dl><p class="dim">${RA.Phone&&RA.Phone.on?'':'On a phone, drag the control wheel and the thrust levers at the foot of the screen. '}A gamepad or joystick works too.</p>`,''];
  const PAGE=p=>p==='home'?home():p.startsWith('sec:')?section(p.slice(4)):p.startsWith('ex:')?exercise(p.slice(3)):p==='keys'?keysPage():p==='speeds'?['<h2>Speeds</h2><p class="dim">Too slow and the wing stops lifting. Too fast and the flaps can break.</p>'+speeds(),'']:null;
  function go(p,keepScroll){const b=$('sch');last[page]=b.scrollTop;if(p==='keys'||p==='speeds')from=page==='keys'||page==='speeds'?from:page;page=p;const free=p==='free';$('free').hidden=!free;b.hidden=free;
    const up=PARENT(p);$('hBk').lastChild.textContent=title(up);[...$('sL').children].forEach(q=>q.setAttribute('aria-pressed',q.dataset.v===LV()));
    if(free){A.freePage();$('hFt').innerHTML='<button class="cta" id="sGo">Take your seat</button>';$('sGo').onclick=()=>A.free();A.preview(null,1);return}
    const h=PAGE(p);b.innerHTML=h[0];$('hFt').innerHTML=h[1];$('hFt').hidden=!h[1];b.scrollTop=keepScroll?last[p]||0:0;
    if(p.startsWith('ex:')){const e=H.byId(p.slice(3));$('sGo').onclick=()=>A.start(e,false);if($('sWa'))$('sWa').onclick=()=>A.start(e,true);A.preview(e)}
    if($('sK')&&p==='keys')$('sK').onclick=()=>{A.flipBack();go('keys',1)};
    const f=b.querySelector(p.startsWith('sec:')?'.nx':'h2');if(!coarse){const q=(f&&f.closest('button'))||$('hFt').querySelector('.cta')||b.querySelector('button');q&&q.focus({preventScroll:true})}}
  const up=()=>{const p=PARENT(page);if(p==null)return false;go(p,1);return true};
  $('simset').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)go(b.dataset.go)});$('hBk').onclick=()=>up()||A.home();
  [...$('sL').children].forEach(b=>b.onclick=()=>{C.level=b.dataset.v;A.keep();go(page,1)});
  // ---------------------------------------------------------------- the debrief
  function trace(t){const c=$('dG');c.hidden=t.length<12;if(c.hidden)return;const g=c.getContext('2d'),W=1200,Hh=440,mx=Math.max(2,Math.ceil(t[0][0])),X_=d=>W-40-(d/mx)*(W-150),top=Math.max(700,mx*318.4*1.25),Y1=h=>236-h/top*200,lm=Math.max(600,...t.map(q=>Math.min(4000,Math.abs(q[2])))),Y2=l=>350-clamp(l/lm,-1,1)*62;g.clearRect(0,0,W,Hh);g.fillStyle='rgba(255,255,255,.06)';g.fillRect(90,20,W-130,220);g.fillRect(90,280,W-130,138);g.font='500 30px Saira, Arial';g.fillStyle='#b6c0ca';g.textAlign='left';g.fillText('Height',102,54);g.fillText('Left and right',102,314);g.textAlign='center';for(let d=0;d<=mx;d+=mx>5?2:1)g.fillText(d?d+' mi':'Runway',Math.min(W-66,X_(d)),271);
    g.fillStyle='rgba(89,217,140,.2)';g.beginPath();g.moveTo(X_(0),Y1(0));g.lineTo(X_(mx),Y1(mx*318.4*1.117));g.lineTo(X_(mx),Y1(mx*318.4*.883));g.fill();g.beginPath();g.moveTo(X_(0),Y2(50));g.lineTo(X_(mx),Y2(mx*106));g.lineTo(X_(mx),Y2(-mx*106));g.lineTo(X_(0),Y2(-50));g.fill();g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=2;g.setLineDash([10,8]);g.beginPath();g.moveTo(X_(0),Y1(0));g.lineTo(X_(mx),Y1(mx*318.4));g.moveTo(X_(0),Y2(0));g.lineTo(X_(mx),Y2(0));g.stroke();g.setLineDash([]);
    g.strokeStyle='#ff4a26';g.lineWidth=5;g.lineJoin='round';g.beginPath();t.forEach((q,i)=>g[i?'lineTo':'moveTo'](X_(q[0]),Y1(Math.min(top*1.08,q[1]))));g.stroke();g.beginPath();t.forEach((q,i)=>g[i?'lineTo':'moveTo'](X_(q[0]),Y2(-q[2])));g.stroke()}
  const VERD={good:'Good',improve:'Improve',fail:'Fail'};
  // o: ex (null for a free flight), run, tips [advice], why, demo (the co-pilot flew it to show it), helped (it landed for you), moved (put back on the way), lost
  function debrief(o){const{ex,run}=o,d=run.debrief(),c=!!ex&&!o.demo&&!o.helped&&!o.moved,l=ex&&ex.goal==='lesson';let was=null;
    if(c){const b=book(),q=b[ex.id];was=q&&q.b;b[ex.id]={b:Math.max(q?q.b:0,d.score),p:q&&q.p||d.passed?1:0};save()}
    $('dT').textContent=o.demo?'Demonstration':ex?l?'Lesson done':d.passed?(o.helped||o.moved?'Landed':'Passed'):'Not yet':o.lost?'Flight lost':d.score>=95?'Excellent landing':d.score>=PASS_?'Good landing':d.score>=55?'Safe landing':'Rough landing';
    $('dT').className=o.demo?'':d.passed||!ex&&!o.lost?'ok':'no';$('dQ').textContent=l||o.lost?'':d.score+'%';$('dE').textContent=ex?ex.name:'Free flight';
    $('dP').textContent=o.demo?'That is how your co-pilot flies it. Now it’s your turn.':o.helped?'Your co-pilot was flying at the end, so this one isn’t counted.':o.moved?'You started this one part of the way in, so it isn’t counted.':o.lost?o.why:l?'You can climb, descend and turn. A landing puts them together.':o.tips[0]||(d.passed?was!=null&&d.score>was?'Your best yet.':'Nothing to fix.':H.PASS+'% passes.');$('dN').textContent=o.demo?'':o.tips.slice(1,3).join(' ');
    $('dL').innerHTML=d.marks.map(m=>`<li class="${m.verdict[0]==='g'?'g':m.verdict[0]==='i'?'m':'b'}"><span>${esc(m.label)}</span><b>${esc(m.found)}</b><em>${VERD[m.verdict]}</em></li>`).join('');
    const M=run.moments.slice(0,14);$('dM').innerHTML=M.length?'<summary>When it happened</summary><ol>'+M.map(m=>`<li class="${m.bad?'b':''}"><time>${H.clock(m.t)}</time>${esc(m.words)}</li>`).join('')+'</ol>':'';$('dM').hidden=!M.length;trace(run.trace);
    const n=ex&&(d.passed&&c||l)?H.EXERCISES[H.EXERCISES.indexOf(ex)+1]:null,a=$('dA'),b=$('dC');
    a.textContent=o.demo?'Now you try':n?'Next: '+n.name:'Go again';a.onclick=()=>o.demo?A.start(ex,false):n?open('ex:'+n.id):A.again();
    b.hidden=!n&&!(ex&&!o.demo&&!d.passed&&ex.watch!==false);b.textContent=n?'Go again':'Watch it done';b.onclick=()=>n?A.again():A.start(ex,true);
    $('dB').textContent=ex?'All exercises':'Change flight';$('dB').onclick=()=>open(ex?'sec:'+ex.sec:'free');$('dSc').scrollTop=0;X.show('simres')}
  const PASS_=H.PASS;
  function open(p){A.enter();X.show('simset');go(p||page||'home',!p)}
  return{open,up,go,speeds,debrief,get page(){return page},next,done}
};
})();
