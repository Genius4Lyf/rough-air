// Rough Air: the flight school. The exercises in the order they are taught, what the co-pilot signals next, and how a flight is marked.
// Nothing here draws anything. It needs sim.js and jet.js.
(function(){
const RA=typeof window!=='undefined'?window.RA:globalThis.RA,{clamp,lerp,angDiff,DEG,AC}=RA,{NM}=RA.JU;

// ---------------------------------------------------------------- the exercises
// begin and nm say where the flight starts, goal what ends it, fail what breaks. `watch: false` where the co-pilot can't show it.
const SECTIONS=[
 {id:'first',name:'First flights',about:'Start here, new or not',pic:'first'},
 {id:'fields',name:'Four airfields',about:'An island, high ground and two mountains',pic:'fields'},
 {id:'weather',name:'Bad weather',about:'Wind, haze, night, cloud and storms',pic:'weather'},
 {id:'trouble',name:'When things go wrong',about:'Engines, a blocked runway, quick decisions',pic:'trouble'}];
const EXERCISES=[
 {id:'controls',sec:'first',name:'Know your controls',place:'lagos',weather:'calm',begin:'basics',goal:'lesson',ease:true,
  brief:'You start in the air with the plane flying steadily. Climb, descend and turn, one step at a time.',teach:['Raising and lowering the nose','Turning, and levelling the wings again','Reading height on the main screen']},
 {id:'straight',sec:'first',name:'Straight in to land',place:'lagos',weather:'calm',begin:'final',goal:'land',
  brief:'You are lined up eight miles from the runway. Follow it down and land.',teach:['Holding a steady path down','Small corrections, early','Easing the nose up just before touchdown']},
 {id:'takeoff',sec:'first',name:'Take off and climb',place:'lagos',weather:'calm',begin:'full',goal:'climb',
  brief:'Take off from Lagos and climb to 2,000 feet with the wheels and flaps up.',teach:['Staying on the centre line','Raising the nose at the right speed','Bringing the wheels and flaps in, in order']},
 {id:'circuit',sec:'first',name:'Once round and land',place:'lagos',weather:'calm',begin:'circuit',goal:'land',
  brief:'Take off, fly a loop to the left and land where you started. Every pilot learns on this one.',teach:['Steady turns at one height','When to lower the wheels and flaps','Lining up out of a turn']},
 {id:'whole',sec:'first',name:'Round Lagos and home',place:'lagos',weather:'calm',begin:'full',goal:'land',
  brief:'A whole flight: out over the city and the lagoon, then back to land on the other runway.',teach:['Take-off, cruise and landing in one go','Slowing down in good time']},
 {id:'island',sec:'fields',name:'Island runway',place:'zanzibar',weather:'calm',begin:'full',goal:'land',
  brief:'Dar es Salaam to Zanzibar, across the channel. Water all round, and nothing to judge your height by.',teach:['Trusting the height on the screen','A stable approach over water']},
 {id:'plateau',sec:'fields',name:'Up on the plateau',place:'jos',weather:'calm',begin:'circuit',goal:'land',
  brief:'A loop round Jos. The runway is 4,200 feet up, so the ground is much closer than the altitude says.',teach:['Height above the ground, not the sea','Keeping clear of high ground']},
 {id:'cape',sec:'fields',name:'Under the mountain',place:'cape',weather:'calm',begin:'full',goal:'land',
  brief:'Round Cape Town and in over False Bay, with Table Mountain beside you.',teach:['Following the path when the view distracts you']},
 {id:'pass',sec:'fields',name:'Between two mountains',place:'kili',weather:'calm',begin:'full',goal:'land',
  brief:'A flight round Kilimanjaro airport, with Kilimanjaro on one side and Mount Meru on the other.',teach:['Climbing early for the ground ahead','Reading height above high ground']},
 {id:'cross',sec:'weather',name:'Crosswind landing',place:'lagos',weather:'cross',begin:'final',goal:'land',
  brief:'18 knots gusting 26, from the side. Point the nose into the wind on the way down, then straighten it.',teach:['Crabbing into the wind','Holding the centre line','Straightening up at the last moment']},
 {id:'haze',sec:'weather',name:'Harmattan haze',place:'kano',weather:'haze',begin:'final',goal:'land',
  brief:'Dust over Kano. You see the runway about two miles out.',teach:['Flying the screens until the runway shows']},
 {id:'night',sec:'weather',name:'Night landing',place:'zanzibar',weather:'night',begin:'final',goal:'land',
  brief:'Dark water, and a runway that is only lights.',teach:['Reading the four lights beside the runway','Not coming in too low over the dark']},
 {id:'fog',sec:'weather',name:'Low cloud',place:'lagos',weather:'fog',begin:'final',goal:'land',
  brief:'The cloud stops 260 feet above the ground. You are on instruments until then.',teach:['Following the beam and the glide slope','Deciding at 200 feet']},
 {id:'storm',sec:'weather',name:'Thunderstorm',place:'cape',weather:'storm',begin:'final',goal:'land',
  brief:'Rain, lightning and sudden changes of wind on the way into Cape Town.',teach:['Watching the speed in gusts','Knowing when to give up and go round']},
 {id:'stop',sec:'trouble',name:'Stop on the runway',place:'lagos',weather:'calm',begin:'full',fail:'early',goal:'stop',
  brief:'An engine quits on the take-off run, before the speed where you must go. Close the thrust and stop.',teach:['Deciding fast','Thrust closed, brakes hard, straight ahead']},
 {id:'around',sec:'trouble',name:'Go around',place:'lagos',weather:'calm',begin:'final',nm:4,goal:'around',
  brief:'Someone is still on the runway. When the tower tells you, power up and climb away.',teach:['Full power first, then the nose','Wheels up once you are climbing']},
 {id:'v1',sec:'trouble',name:'Engine out on take-off',place:'lagos',weather:'calm',begin:'circuit',fail:'v1',goal:'land',mass:54000,
  brief:'An engine quits just after the point of no return. Take off on the other one, fly round and land.',teach:['Keeping straight with rudder','Climbing gently on one engine']},
 {id:'single',sec:'trouble',name:'Land on one engine',place:'zanzibar',weather:'calm',begin:'final',fail:'now',goal:'land',
  brief:'One engine is already out. Land on the other.',teach:['Trimming out the pull to one side','No big changes of power']},
 {id:'glide',sec:'trouble',name:'No engines',place:'lagos',weather:'calm',begin:'glide',fail:'none',goal:'land',watch:false,
  brief:'Both engines are out, seven miles from the runway and 3,500 feet up. You get one try.',teach:['Trading height for speed','Wheels and flaps late, not early']}];
const byId=id=>EXERCISES.find(e=>e.id===id),inSection=id=>EXERCISES.filter(e=>e.sec===id);
const WX={calm:'Calm',cross:'Wind 18 gusting 26',fog:'Cloud at 260 ft',haze:'Dust haze',night:'Night',storm:'Storm'};
const conditions=e=>[RA.PLACES.find(p=>p.id===e.place).name,WX[e.weather]].join(', ');

// ---------------------------------------------------------------- the co-pilot's signals: one order at a time, for someone who has never flown
// pose is what the co-pilot does with a hand. A signal starts late and stops early, so it doesn't flicker.
const SIGNALS={up:{words:'Nose up',pose:'up'},down:{words:'Nose down',pose:'down'},left:{words:'Turn left',pose:'left'},right:{words:'Turn right',pose:'right'},level:{words:'Level the wings',pose:'hold'},hold:{words:'Hold it there',pose:'good'},ease:{words:'Ease back',pose:'up'}};
function steer(s,crew,last){
  if(s.over||s.ground&&!(s.phase==='roll'&&s.toga&&s.ias>=s.speeds.vr))return null;if(s.ground||s.phase==='air'&&s.airT<12&&s.ralt<140&&s.log.touch==null&&crew.begin!=='final')return'up';const i=s.ilsNow,g=(s.L.route||[])[crew.k],n=s.nav,G=s.wantG??s.gammaI??0;let bx,by; // G is the path the hands have asked for: the plane gets there a moment later
  if(!g||g.leg==='final'){if(!i)return null;if(s.ralt<45)return s.vsFpm<-320?'ease':'hold';bx=angDiff(n.h-clamp(i.la*lerp(.0018,.0011,clamp((i.d-600)/3000,0,1)),-.42,.42),s.track);const la=clamp(i.d*.45,420,2400);by=Math.atan2(Math.max(0,i.d-la)*Math.tan(3*DEG)-i.h,la)-G;if(i.al>0)return'hold'}
  else{const dx=g.x-s.x,dz=g.z-s.z,D=Math.hypot(dx,dz);bx=angDiff(Math.atan2(dx,-dz),s.track);if(crew.round||g.leg==='turn'||g.leg==='base'){const q=s.L.route[crew.k+1];if(q&&D<420)bx=angDiff(Math.atan2(q.x-s.x,-(q.z-s.z)),s.track)}by=Math.atan2(g.y-s.y,Math.max(D,140))-G}
  if(!s.eng.every(e=>e.run))by=Math.min(by,(s.ias-Math.max(s.mcp.spd,s.speeds.v2)+4)*.006); // short of power: speed first, then height
  by=clamp(by,-.12,.2);const lead=bx-s.bank*.6,on=k=>last===k;
  if(Math.abs(s.bank)>34*DEG)return'level';
  const x=Math.abs(lead)/(on('left')||on('right')?.02:.06),y=Math.abs(by)/(on('up')||on('down')?.006:.017);
  if(x<1&&y<1)return Math.abs(s.bank)>9*DEG&&Math.abs(bx)<.08?'level':'hold';
  return x>=y?(lead>0?'right':'left'):(by>0?'up':'down')}

// ---------------------------------------------------------------- the debrief
const PASS=80,ft0=n=>Math.round(n).toLocaleString('en-US'),clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
// info: ease (a beginner's flight), steady {n,bad} from the approach, moments [{t,words,bad}], told (when the tower said go around), auto
function debrief(s,ex,info={}){
  const M=[],mark=(label,found,verdict,lost=0)=>M.push({label,found,verdict,lost}),t=s.log.touch,L=s.log,ease=!!info.ease,r=s.result;let finished=true;
  if(r==='lesson')return{score:100,finished:true,passed:true,marks:[{label:'Climb, descend and turn',found:'Every step done',verdict:'good',lost:0}],title:'Lesson done'};
  if(r==='crash'){mark('The aircraft',s.why||'Lost','fail',100);finished=ex.goal==='land'}
  else if(ex.goal==='climb'){finished=r==='climbed';if(finished)mark('Climb','2,000 feet, wheels and flaps up','good');else mark('Climb','Stopped before 2,000 feet','fail',40)}
  else if(ex.goal==='around'){if(r==='away'){const d=(info.power??99)-(info.told??0);mark('Decision',d<4?'Power up in '+Math.max(1,Math.round(d))+' s':'Power up after '+Math.round(d)+' s',d<4?'good':'improve',d<4?0:d<9?8:16);const low=Math.round(info.lowest??0);mark('Lowest point',ft0(low)+' ft',low>250?'good':low>90?'improve':'fail',low>250?0:low>90?6:25)}else{finished=!!t;mark('Go around',t?'Landed with someone on the runway':'Not done','fail',60)}}
  else if(ex.goal==='stop'){if(r==='stopped'){const on=s.onRunway(s.x,s.z),d=(info.power??99)-(info.told??0);mark('Decision',d<3?'Thrust closed in '+Math.max(1,Math.round(d))+' s':'Thrust closed after '+Math.round(d)+' s',d<3?'good':'improve',d<3?0:d<7?8:16);mark('Stopping',on?'Stopped on the runway':'Ran off the runway',on?'good':'fail',on?0:35)}else{finished=!!t;mark('Stop',t||r==='landed'?'Took off with a dead engine':'Not done','fail',60)}}
  if(r==='ditched')mark('Landing','Down on the water, everyone safe','improve',ex.id==='glide'?15:45);
  if(t&&r==='landed'){
    const off=!t.rw,d=(t.dist||0)*3.281,c=Math.abs(t.centre||0)*3.281,soft=ease?480:400,dv=Math.round(t.ias-t.vref),crab=Math.abs(t.crab||0);
    mark('Touchdown',ft0(t.rate)+' ft/min',t.rate<=soft?'good':t.rate<=900?'improve':'fail',t.rate<=soft?0:t.rate<=640?8:t.rate<=900?17:32);
    if(off)mark('Runway','You landed away from it','fail',60);
    else{if(t.wrong)mark('Runway','A different one from planned','improve',8);
      const lo=300,hi=ease?3000:2500;mark('Where',ft0(d)+' ft past the start',d>=lo&&d<=hi?'good':'improve',d>=lo&&d<=hi?0:d<lo?8:d<4200?6:13);
      mark('Centre line',Math.round(c)<4?'Right on it':Math.round(c)+' ft off it',c<=(ease?30:22)?'good':'improve',c<=(ease?30:22)?0:c<=50?5:12)}
    const hiV=ex.id==='glide'?35:10;mark('Speed',`${Math.round(t.ias)} kt, ${Math.abs(dv)<3?'just right':Math.abs(dv)+(dv>0?' fast':' slow')}`,dv>=-7&&dv<=hiV?'good':'improve',dv>=-7&&dv<=hiV?0:Math.min(12,4+Math.round(Math.max(-7-dv,dv-hiV)/3)));
    if(crab>7)mark('Straight',Math.round(crab)+'° out of line','improve',5);
    if(info.steady&&info.steady.n>8&&ex.id!=='glide'){const p=Math.round(100*(1-info.steady.bad/info.steady.n));mark('Steady approach',p+'% of the way from 1,000 ft',p>=(ease?45:75)?'good':'improve',p>=(ease?45:75)?0:ease?4:p>=45?6:10)}
    if(L.bounces)mark('Bounces',L.bounces===1?'Once':L.bounces+' times','improve',Math.min(12,5*L.bounces))}
  if(L.tail||L.engine||L.belly||L.gearup)mark('Damage',L.gearup?'Landed with the wheels up':L.tail?'Tail strike':L.engine?'An engine touched the ground':'Scraped the ground','fail',35);
  if(r!=='crash'){const w=(info.moments||[]).filter(m=>m.warn).length;mark('Warnings',w?(w===1?'One':w)+(w===1?' warning':' warnings')+' from the aircraft':'None',w<=1?'good':'improve',w<=1?0:Math.min(14,2+2*w));
    if(s.flapOver>4)mark('Flap speed','Flaps out above their limit','improve',6)}
  const score=Math.max(0,100-M.reduce((a,m)=>a+m.lost,0)),passed=finished&&r!=='crash'&&score>=PASS&&!M.some(m=>m.verdict==='fail');
  return{score,finished,passed,marks:M}}

// one run of an exercise: watches for what ends it, and writes down what the debrief needs
class Run{
  constructor(s,crew,ex,o={}){Object.assign(this,{s,crew,ex,auto:!!o.auto,ease:!!o.ease,steady:{n:0,bad:0},moments:[],told:null,power:null,lowest:null,trace:[],trT:0,say:o.say||(()=>{}),end:null})}
  note(words,bad,warn){const m=this.moments,l=m[m.length-1],t=this.s.t;if(warn&&m.some(q=>q.words===words&&t-q.last<14&&(q.last=t)))return;if(l&&l.words===words&&t-l.t<3)return;m.push({t,words,bad:!!bad,warn:!!warn,last:t})}
  done(result){const s=this.s;s.over=true;s.phase='done';s.result=result;this.end=result}
  step(dt){
    const s=this.s,g=this.ex.goal,r=s.ralt;if(s.over)return;
    if(g==='climb'&&!s.ground&&r>2000&&s.gearPos<.05&&s.flapPos<.05){this.done('climbed');return}
    if(g==='around'){
      if(this.told==null&&!s.ground&&r<430){this.told=s.t;this.lowest=r;this.say('told')}
      if(this.told!=null&&this.power==null&&(s.toga||s.lever[0]>.85))this.power=s.t;if(this.told!=null&&!s.ground)this.lowest=Math.min(this.lowest,r);
      if(this.power!=null&&!s.ground&&s.phase==='air'&&r>1500&&s.gearPos<.05){this.done('away');return}}
    if(g==='stop'){if(this.told==null&&s.eng.some(e=>!e.run)){this.told=s.t;this.say('told')}if(this.told!=null&&this.power==null&&s.lever[0]<.12)this.power=s.t;if(this.told!=null&&s.ground&&s.phase==='roll'&&s.gs<.8&&s.t-this.told>3){this.done('stopped');return}}
    if(s.phase==='air'&&s.airT>8&&s.ilsNow){const i=s.ilsNow;
      if(r<1000&&r>100&&s.vsFpm<0&&i.dist<4.5&&i.al<0){const S=s.speeds,vr=s.flapSel===8?S.ref40:S.ref30;this.steady.n+=dt;this.bad=Math.abs(i.loc)>1||Math.abs(i.gs)>.7||s.ias>vr+20||s.ias<vr-4||s.vsFpm<-1100||s.gearPos<.9||s.flapSel<5;if(this.bad)this.steady.bad+=dt}
      if(i.al<0&&i.dist<8.5&&(this.trT-=dt)<=0){this.trT=.6;this.trace.push([i.dist,i.h*3.281,i.la*3.281])}}
    if(s.phase==='rollout'&&!this.trEnd){this.trEnd=1;if(this.trace.length)this.trace.push([0,0,(s.ilsNow||{la:0}).la*3.281])}}
  // the co-pilot flies the goals that aren't a landing
  fly(){const s=this.s,g=this.ex.goal;if(!this.auto||s.over)return;
    if(g==='around'&&this.told!=null&&s.t-this.told>1.2&&!this.gone){this.gone=1;s.pressTOGA()}
    if(g==='stop'&&this.told!=null&&s.t-this.told>1){s.toga=s.at=false;s.atm='';this.stop=true}}
  debrief(){return debrief(this.s,this.ex,this)}
}

// the speeds card: for each flap setting, the slowest and the fastest it may be flown at this weight
const speedCard=mass=>AC.flaps.map((f,i)=>({i,name:f?String(f):'Up',lo:Math.round(RA.manoeuvre(mass,f)),hi:AC.place[i]})).filter(q=>[0,1,3,4,5,6,7,8].includes(q.i));
RA.School={Run,SECTIONS,EXERCISES,byId,inSection,conditions,SIGNALS,steer,debrief,PASS,clock,speedCard};
})();
