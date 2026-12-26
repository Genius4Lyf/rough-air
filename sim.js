// Rough Air: routes, weather, terrain heights and flight physics. No graphics in this file.
(function(root){
const RA=root.RA=root.RA||{};
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const angDiff=(a,b)=>{let d=(a-b)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d};
const DEG=Math.PI/180;
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
// 2D gradient noise, about -1..1
function makeNoise(seed){
  const r=rng(seed),p=new Uint8Array(512),gx=new Float32Array(256),gy=new Float32Array(256),q=[...Array(256).keys()];
  for(let i=255;i>0;i--){const j=r()*(i+1)|0;[q[i],q[j]]=[q[j],q[i]]}
  for(let i=0;i<512;i++)p[i]=q[i&255];
  for(let i=0;i<256;i++){const a=r()*6.2832;gx[i]=Math.cos(a);gy[i]=Math.sin(a)}
  const n=(x,y)=>{const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,a=X&255,b=Y&255;
    const u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
    const g=(i,j,dx,dy)=>{const k=p[p[(a+i)&255]+((b+j)&255)];return gx[k]*dx+gy[k]*dy};
    return 1.5*lerp(lerp(g(0,0,fx,fy),g(1,0,fx-1,fy),u),lerp(g(0,1,fx,fy-1),g(1,1,fx-1,fy-1),u),v)};
  n.fbm=(x,y,o=5)=>{let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*n(x*f+i*17.3,y*f-i*9.1);a*=.5;f*=2.03}return s};
  n.ridge=(x,y,o=5)=>{let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*(1-Math.abs(n(x*f+i*31.7,y*f+i*11.9)));a*=.5;f*=2.07}return s};
  return n;
}

// One world unit is 2 real metres. K turns units into what the instruments show.
const K=2,FPM=196.85*K,FT=3.281*K,KT=1.944*K*.96;
// ---------------------------------------------------------------- routes
const STAGES=[
 {id:'lagoon',name:'First Light',from:'Lagos',to:'Accra',code:['LOS','ACC'],time:'06:40',seed:11,terrain:'lagoon',look:'morning',len:6200,gates:8,amp:360,alt:[130,240],
  wind:[1,0],gust:.8,turb:.1,birds:3,dhx:260,dhd:-.12,freq:1.1,
  risk:'Clear air. Bird strikes.',brief:'A clean sunrise departure along the coast. Follow the waypoints, stay clear of the egrets, and grease the landing at Accra.'},
 {id:'dust',name:'Harmattan',from:'Abuja',to:'Kano',code:['ABV','KAN'],time:'15:10',seed:27,terrain:'savanna',look:'dust',len:7000,gates:9,amp:520,alt:[110,230],
  wind:[4,1],gust:2,turb:.22,funnels:3,masts:6,dhx:-420,dhd:.22,freq:1.3,
  risk:'Dust. Radio masts. Dust devils.',brief:'Saharan dust has closed in on Kano. Masts and rock domes come out of the haze late, so trust your instruments.'},
 {id:'thunder',name:'Thunder Line',from:'Lagos',to:'Jos',code:['LOS','JOS'],time:'17:55',seed:44,terrain:'plateau',look:'storm',len:7600,gates:10,amp:480,alt:[170,330],
  wind:[5,2],gust:4,turb:.38,cells:7,rain:.8,dhx:380,dhd:.18,freq:1.4,
  risk:'Lightning. Heavy rain. Turbulence.',brief:'A wall of storms is sitting on the plateau and there is no way round. A cloud lights up before it strikes. Be somewhere else when it does.'},
 {id:'night',name:'Dead Stick',from:'Dar es Salaam',to:'Zanzibar',code:['DAR','ZNZ'],time:'23:20',seed:52,terrain:'islands',look:'night',len:7600,gates:8,amp:380,alt:[260,560],
  wind:[-4,1],gust:2.5,turb:.24,rain:.35,cells:2,engineOut:.66,dhx:-300,dhd:-.16,freq:1.1,
  risk:'Night. Total engine failure.',brief:'Contaminated fuel. Both engines will quit before the island. Climb while you have power, then glide her in to the lights.'},
 {id:'ice',name:'White Mountain',from:'Nairobi',to:'Kilimanjaro',code:['NBO','JRO'],time:'06:15',seed:63,terrain:'kili',look:'dawn',len:8300,gates:11,amp:240,alt:[130,220],
  wind:[6,0],gust:4,turb:.36,ice:420,snow:.9,dhx:200,dhd:.1,freq:1,
  risk:'Icing. Downdraughts. High pass.',brief:'The pass beside Kilimanjaro is above freezing level. Ice builds on the wings and steals your lift. Cross fast, then dive for warm air.'},
 {id:'cape',name:'Cape of Storms',from:'Windhoek',to:'Cape Town',code:['WDH','CPT'],time:'18:30',seed:78,terrain:'cape',look:'gale',len:8300,gates:12,amp:540,alt:[110,260],
  wind:[11,2],gust:6.5,turb:.55,funnels:5,cells:3,rain:.7,dhx:520,dhd:.12,freq:1.6,
  risk:'Gale. Waterspouts. Crosswind landing.',brief:'The worst weather on the network. Waterspouts cross your path and a brutal crosswind waits at the runway. Point the nose into the wind and hold it.'}
];
const WORDS_A=['Black','Iron','Red','Howling','Long','Bitter','Broken','White','Salt','Copper','Hollow','Restless','Savage','Silent'],WORDS_B=['Monday','Harmattan','Kettle','Drum','Lantern','Anvil','Tide','Mile','Compass','Letter','Curtain','Hammer','Whistle','Corner'];
function dailyStage(key){
  const r=rng(hashStr('rough-air '+key)),base=STAGES[r()*STAGES.length|0],s=JSON.parse(JSON.stringify(base));
  s.id='daily';s.key=key;s.seed=hashStr(key)%100000;s.name=WORDS_A[r()*WORDS_A.length|0]+' '+WORDS_B[r()*WORDS_B.length|0];
  s.len=7000+r()*1400;s.gates=10;s.amp=(s.terrain==='kili'?240:380)+r()*180;s.dhx=(r()-.5)*900;s.dhd=(r()-.5)*.5;s.freq=1+r()*.7;
  const tags=[],mods=['gale','cells','funnels','engine','masts','night'].filter(m=>!(m==='masts'&&/islands|cape|lagoon/.test(s.terrain)||m==='engine'&&s.terrain==='kili'));
  if(s.terrain==='savanna')tags.push('dust');if(s.ice)tags.push('ice');
  s.engineOut=0;s.masts=0;s.cells=s.cells?3:0;s.funnels=s.funnels?2:0;
  for(let i=0;i<2;i++){const m=mods.splice(r()*mods.length|0,1)[0];
    if(m==='gale'){s.wind=[(r()<.5?-1:1)*(8+r()*4),r()*3];s.gust=5.5;s.turb=Math.max(s.turb,.5);tags.push('gale')}
    if(m==='cells'){s.cells=7;s.rain=.7;if(s.look!=='night'&&s.look!=='dust')s.look='storm';tags.push('lightning')}
    if(m==='funnels'){s.funnels=5;tags.push('twisters')}
    if(m==='engine'){s.engineOut=.66;s.alt=[260,540];tags.push('engine failure')}
    if(m==='masts'){s.masts=9;tags.push('masts')}
    if(m==='night'){s.look='night';tags.push('night')}}
  s.tags=[...new Set(tags)];const t=s.tags.join(', ');s.risk=t.charAt(0).toUpperCase()+t.slice(1)+'.';
  s.brief='One storm, the same for every pilot on earth today. Three attempts, and only your best one counts.';
  return s;
}

const PLANES=[
 {id:'kite',name:'Kite 220',cls:'Twin-engine narrowbody',note:'The airline workhorse. Balanced and honest.',pax:186,speed:1,agility:.95,tough:1,gear:1.95,need:null},
 {id:'swift',name:'Swift 100',cls:'Regional jet',note:'Short, light and quick to turn. Feels every gust.',pax:98,speed:.96,agility:1.22,tough:.85,gear:1.6,need:{stars:5}},
 {id:'heron',name:'Heron 350',cls:'Long-haul widebody',note:'Big wings, big engines, hard to upset.',pax:312,speed:1.06,agility:.82,tough:1.45,gear:2.7,need:{streak:3}},
 {id:'queen',name:'Queen 800',cls:'Four-engine double decker',note:'468 passengers and the presence to match.',pax:468,speed:1.04,agility:.72,tough:1.9,gear:3,need:{stars:11}}
];

// ---------------------------------------------------------------- world heights + course
const N=512;
function buildLand(st){
  const SIZE=st.size||14336,CELL=SIZE/N,HALF=SIZE/2; // the simulator asks for a bigger map
  const L={st,SIZE,N,CELL,HALF},r=rng(st.seed*7+3),nz=makeNoise(st.seed+101);
  const zs=st.len/2;
  const mk=(x,z,h,len,elev)=>{const o={x,z,h,len,wid:st.rwWid||38,elev,fx:Math.sin(h),fz:-Math.cos(h)};o.rx=-o.fz;o.rz=o.fx;return o};
  const el={lagoon:5,savanna:62,plateau:120,islands:6,kili:70,cape:7}[st.terrain];
  const elD={plateau:190,kili:80}[st.terrain]||el;
  L.start=mk(0,zs,0,st.rwLen||700,el);L.dest=mk(st.dhx,-zs,st.dhd,st.rwLen||1000,elD);
  L.rw=(w,x,z)=>{const dx=x-w.x,dz=z-w.z;return[dx*w.fx+dz*w.fz,dx*w.rx+dz*w.rz]};
  // landmarks
  const domes=[];if(st.terrain==='savanna'||st.terrain==='plateau')for(let i=0;i<26;i++){
    const z=(r()-.5)*(st.len+3000),x=(r()<.5?-1:1)*(260+r()*2300);domes.push([x,z,70+r()*150,st.terrain==='savanna'?50+r()*110:60+r()*140])}
  const kz=0,kx=st.sim?2600:0,sadd=st.terrain==='kili'?(st.sim?120:560):0; // kx: the simulator's longer glide path needs a wider pass
  const f={
    lagoon:(x,z)=>{const a=nz.fbm(x/2300,z/2300,4),b=nz.fbm(x/420,z/420,4);return a*46+b*9+2-26*smooth(.28,.02,Math.abs(nz(x/3100+9,z/2600)))},
    savanna:(x,z)=>62+nz.fbm(x/1500,z/1500,5)*34,
    plateau:(x,z)=>{const up=smooth(st.len*.35,-st.len*.3,z);return 110+up*85+nz.fbm(x/1300,z/1300,6)*(70+60*up)+Math.pow(nz.ridge(x/2600,z/2600,5),3)*150*smooth(300,1700,Math.abs(x))},
    islands:(x,z)=>{const a=nz.fbm(x/1900,z/1900,5);const isl=smooth(3200,900,Math.hypot((x-L.dest.x)*.8,(z-L.dest.z)));const m=smooth(2600,900,Math.hypot(x*.5,z-L.start.z-600));return -17+a*30+isl*21+m*21+nz.fbm(x/300,z/300,3)*4},
    kili:(x,z)=>{let h=68+nz.fbm(x/1700,z/1700,5)*34;const cone=(cx,cz,rad,top,p)=>{const d=Math.hypot(x-cx,z-cz)/rad;return d<1?Math.pow(1-d,p)*top:0};
      const rg=nz.ridge(x/900,z/900,6)-.5,d1=cone(-2700-kx,kz-200,4300,2500,1.55),d2=cone(2500+kx,kz+300,3300,1500,1.45);
      const s=sadd*Math.exp(-((z-kz)**2)/(2*950**2))*smooth(5200,2600,Math.abs(x));
      const b=Math.max(d1,d2,s);h+=b+(b>40?rg*Math.min(300,b*.42)*smooth(150,1100,Math.abs(x)):0);return h},
    cape:(x,z)=>{const coast=x+500*nz(z/2600,3.3)-150-900*smooth(1200,-2600,z)*-1;let h=smooth(-300,1300,coast+nz.fbm(x/500,z/500,4)*420)*46-20+nz.fbm(x/600,z/600,5)*14;
      const mx=x-2250,mz=z+1500,d=Math.max(Math.abs(mx)/1250,Math.abs(mz)/2300)+nz.fbm(x/520,z/520,5)*.26;h+=smooth(1.02,.72,d)*760+smooth(1.5,.9,d)*190+(d<.8?nz.fbm(x/240,z/240,4)*34:0);
      const lx=x-1050,lz=z-900;h+=300*Math.exp(-(lx*lx+lz*lz)/(2*260**2));return h}
  }[st.terrain];
  const H=L.H=new Float32Array((N+1)*(N+1));
  const flat=(w,x,z,h)=>{const[a,l]=L.rw(w,x,z),d=Math.hypot(Math.max(Math.abs(a)-(w.len/2+240+(w===L.dest&&a<0?700:0)),0),Math.max(Math.abs(l)-120,0));return d>430?h:lerp(w.elev-.15,h,smooth(0,430,d))};
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const x=i*CELL-HALF,z=j*CELL-HALF;let h=f(x,z);
    for(const d of domes){const q=((x-d[0])**2+(z-d[1])**2)/(d[2]*d[2]);if(q<1)h+=d[3]*Math.pow(1-q,.62)*(1+.25*nz(x/60,z/60))}
    h=flat(L.start,x,z,h);h=flat(L.dest,x,z,h);H[j*(N+1)+i]=h}
  L.height=(x,z)=>{const u=clamp((x+HALF)/CELL,0,N-.001),v=clamp((z+HALF)/CELL,0,N-.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*(N+1)+i;
    return (H[k]*(1-a)+H[k+1]*a)*(1-b)+(H[k+N+1]*(1-a)+H[k+N+2]*a)*b};
  L.ground=(x,z)=>Math.max(0,L.height(x,z));
  L.peak=(x,z,rad)=>{let m=0;for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)m=Math.max(m,L.height(x+i*rad/3,z+j*rad/3));return m};
  // course: free gates, then three on the glide path
  const D=L.dest,aim=D.len/2-170,pt=d=>({x:D.x-D.fx*(aim+d),z:D.z-D.fz*(aim+d),y:D.elev+d*.078+4});
  const g=[],n=st.gates-3,last=pt(1750),z0=zs-st.len*0-1050,ph=r()*6.28,c0=0;
  for(let i=0;i<n;i++){const t=i/n,z=lerp(z0,last.z,t),bx=lerp(c0,last.x,t);
    const w=Math.sin(ph+i*st.freq)*.7+(r()-.5)*.6,env=Math.min(1,.35+i*.4)*(i===n-1?.55:1);
    const x=bx+w*st.amp*env,hi=lerp(st.alt[0],st.alt[1],st.engineOut?smooth(0,.62,t):.5+.5*Math.sin(ph*2+i*1.7));
    g.push({x,z,y:Math.max(L.peak(x,z,170)+(st.terrain==='kili'?85:70),L.ground(x,z)+hi*(i===0?.6:1)),r:27})}
  for(const d of [1750,1050,450]){const p=pt(d);p.y=Math.max(p.y,L.peak(p.x,p.z,st.terrain==='kili'?260:40)+(st.terrain==='kili'?34:14));p.r=d<600?21:25;p.app=1;g.push(p)}
  if(st.engineOut)[370,250,140,50].forEach((h,i)=>{const q=g[n-1+i];q.y=Math.max(D.elev+h,L.peak(q.x,q.z,60)+20)});
  for(let i=0;i<g.length;i++){const a=i?g[i-1]:{x:0,z:zs-250,y:L.start.elev};g[i].d=Math.hypot(g[i].x-a.x,g[i].z-a.z)}
  for(let i=g.length-2;i>=0;i--)g[i].y=Math.max(g[i].y,g[i+1].y-g[i+1].d*.125);
  for(let i=1;i<g.length;i++)if(!g[i].app)g[i].y=Math.max(g[i].y,g[i-1].y-g[i].d*.16);
  for(let i=0;i<g.length;i++){const a=i?g[i-1]:{x:0,z:zs},b=g[i+1]||{x:D.x,z:D.z};g[i].h=g[i].app?D.h:Math.atan2(b.x-a.x,-(b.z-a.z))}
  L.gates=g;
  // closest point on the route, for scenery placement
  L.routeX=z=>{if(z>g[0].z)return lerp(0,g[0].x,clamp((zs-z)/(zs-g[0].z),0,1));for(let i=1;i<g.length;i++)if(z>g[i].z)return lerp(g[i-1].x,g[i].x,(g[i-1].z-z)/(g[i-1].z-g[i].z));return D.x};
  L.clear=(x,z,m)=>{for(const w of[L.start,L.dest]){const[a,l]=L.rw(w,x,z);if(Math.abs(l)<m+30&&Math.abs(a)<w.len/2+ (Math.abs(l)<70?1100:160))return false}return true};
  // hazards
  const span=(k,c)=>lerp(g[0].z-250,g[n-1].z-200,(k+.5)/c);
  L.cells=[];for(let i=0;i<(st.cells||0);i++){const z=span(i,st.cells)+(r()-.5)*160;L.cells.push({x:L.routeX(z)+(r()<.5?-1:1)*(40+r()*150),z,r:125,per:5+r()*2.5,ph:r()*7})}
  L.funnels=[];for(let i=0;i<(st.funnels||0);i++){const z=span(i,st.funnels)+(r()-.5)*120;L.funnels.push({x0:L.routeX(z),z0:z,amp:170+r()*110,sp:.28+r()*.2,ph:r()*6.28,r:46})}
  L.masts=[];for(let i=0,c=0;i<(st.masts||0)&&c<200;c++){const z=span(i,st.masts)+(r()-.5)*200,x=L.routeX(z)+(r()<.5?-1:1)*(45+r()*110),gy=L.ground(x,z);
    if(!g.some(q=>Math.hypot(q.x-x,q.z-z)<75)){L.masts.push({x,z,y:gy,h:150+r()*110});i++}}
  L.flocks=[];for(let i=0;i<(st.birds||0);i++){const z=span(i,st.birds)-90,x=L.routeX(z);let y=0;for(let k=1;k<g.length;k++)if(g[k].z<z){y=lerp(g[k-1].y,g[k].y,.5);break}L.flocks.push({x0:x,z0:z,y:y+(r()-.5)*24,ph:r()*6.28,dir:r()<.5?-1:1})}
  L.buildings=[];
  return L;
}
const cellGlow=(c,t)=>{const u=((t+c.ph)%c.per)/c.per*c.per-(c.per-1.7);return u>0?u/1.7:0};
const funnelPos=(f,t,o)=>{o.x=f.x0+Math.sin(t*f.sp+f.ph)*f.amp;o.z=f.z0+Math.cos(t*f.sp*.7+f.ph)*70;return o};
const flockPos=(f,t,o)=>{const u=((t*13+f.ph*90)%560)-280;o.x=f.x0+f.dir*u;o.z=f.z0+Math.sin(t*.4)*16;o.y=f.y+Math.sin(t*.7+f.ph)*5;return o};

// ---------------------------------------------------------------- flight
const tmp={};
class Sim{
  constructor(land,plane){
    this.L=land;this.st=land.st;this.P=plane;this.G=plane.gear;const s=land.start;
    Object.assign(this,{t:0,x:s.x-s.fx*(s.len/2-150),z:s.z-s.fz*(s.len/2-150),y:s.elev+this.G,h:s.h,pitch:0,bank:0,v:9,gamma:0,thr:1,sx:0,sy:0,vx:0,vy:0,vz:0,
      ground:true,phase:'roll',hull:100,ice:0,next:0,hits:0,perfect:0,combo:0,maxCombo:0,score:0,gateLog:[],engine:true,failed:false,fpm:null,centre:null,bush:false,
      over:false,result:null,events:[],shake:0,close:0,agl:0,windX:0,windZ:0,lastHit:-9,lost:0,passedDest:false,comfort:100,stall:false});
    this.nz=makeNoise(land.st.seed+5);this.cellPrev=land.cells.map(c=>cellGlow(c,0));
  }
  ev(type,d){this.events.push(Object.assign({type},d))}
  add(n,why){this.score+=n;if(why)this.ev('points',{n,why})}
  hurt(n,why){if(this.phase==='done')return;n/=this.P.tough;this.hull=Math.max(0,this.hull-n);this.shake=1;this.combo=0;this.comfort=Math.max(0,this.comfort-9);this.ev('hurt',{n,why});
    if(this.hull<=0&&this.engine){this.engine=false;this.ev('engine',{why:'damage'})}}
  crash(why){if(this.over)return;this.phase='done';this.over=true;this.hull=0;this.result='crash';this.why=why;this.ev('crash',{why})}
  step(inp,dt){
    if(this.over)return;
    this.t+=dt;const{L,st,P,t}=this,nz=this.nz;
    this.sx+=(inp.x-this.sx)*Math.min(1,dt*(inp.key?6:14));this.sy+=(inp.y-this.sy)*Math.min(1,dt*(inp.key?4:12));
    this.thr=clamp(inp.thr,0,1);
    const gh=L.height(this.x,this.z),gy=Math.max(0,gh);this.agl=this.y-this.G-gy;
    // weather
    const near=smooth(0,90,this.agl),g1=nz(t*.23,1.7),g2=nz(t*.61,8.2);
    let wx=(st.wind[0]+st.gust*(g1*.8+g2*.5))*(.45+.55*near),wz=st.wind[1]*(.45+.55*near),up=0,turb=st.turb*(.25+.75*near);
    if(!this.ground){
      L.cells.forEach((c,i)=>{const d=Math.hypot(this.x-c.x,this.z-c.z),g=cellGlow(c,t),was=this.cellPrev[i];this.cellPrev[i]=g;
        if(d<420)turb+=.45*(1-d/420);
        if(was>.8&&g===0){this.ev('bolt',{i,d});if(d<c.r)this.hurt(30,'Struck by lightning');else if(d<c.r*2){this.close++;this.add(250,'Close strike')}}});
      for(const f of L.funnels){funnelPos(f,t,tmp);const dx=tmp.x-this.x,dz=tmp.z-this.z,d=Math.hypot(dx,dz)+.1;
        if(d<240){const k=1-d/240;wx+=dx/d*k*13-dz/d*k*12;wz+=dz/d*k*7;up+=k*7;turb+=k*.7;
          if(d<f.r&&t-this.lastHit>2){this.lastHit=t;this.hurt(26,'Caught in the twister')}else if(d<95&&d>f.r&&!f.near&&t-this.lastHit>1.5){f.near=1;this.close++;this.add(250,'Close call')}}}
      if(st.terrain==='kili'){const lee=Math.exp(-((this.z+1300)**2)/(2*500**2));up-=lee*5.5}
      if(st.ice){const a=this.y-st.ice;this.ice=clamp(this.ice+(a>0?.045:-.11)*dt,0,1)}
      for(const m of L.masts)if(Math.hypot(this.x-m.x,this.z-m.z)<7&&this.y<m.y+m.h&&t-this.lastHit>2){this.lastHit=t;this.hurt(45,'Clipped a mast')}
      for(const f of L.flocks){flockPos(f,t,tmp);if(Math.hypot(this.x-tmp.x,this.z-tmp.z)<17&&Math.abs(this.y-tmp.y)<9&&t-this.lastHit>2){this.lastHit=t;this.hurt(16,'Bird strike')}}
    }
    this.windX=wx;this.windZ=wz;this.shake=Math.max(turb*.5,this.shake-dt*1.6);
    if(st.engineOut&&!this.failed&&this.next>=Math.round(st.gates*st.engineOut)){this.failed=true;if(this.engine){this.engine=false;this.ev('engine',{why:'failure'})}}
    // attitude
    const eff=clamp((this.v-14)/26,.15,1.15)*P.agility*(1-this.ice*.35);
    const vStall=27+this.ice*8;this.stall=!this.ground&&this.v<vStall;
    if(!this.ground){
      const tb=this.sx*lerp(50,20,smooth(40,6,this.agl)*(this.next>=L.gates.length-1?1:0))*DEG+turb*(nz(t*1.3,20)*.34+nz(t*3.1,40)*.16);
      let tp=this.sy*(this.sy>0?25:28)*DEG+turb*nz(t*1.7,60)*.1;{const n=smooth(50,8,this.agl)*(this.next>=L.gates.length-1?1:0);tp=clamp(tp,lerp(-28,-3.2,n)*DEG,lerp(25,8.5,n)*DEG)}if(this.stall)tp=Math.min(tp,-.12-(vStall-this.v)*.04);
      this.bank+=(tb-this.bank)*Math.min(1,dt*3.6*eff);this.pitch+=(tp-this.pitch)*Math.min(1,dt*2.7*eff);
      this.h+=9.8*Math.tan(clamp(this.bank,-1.15,1.15))/Math.max(this.v,28)*1.95*Math.sqrt(P.agility)*dt;
    }
    // speed + path
    const T=this.engine?4.3*P.speed*P.speed*(1-this.ice*.25):0,cd=(this.engine?.00069:.00052)*(1+this.ice*.5)*(1+.35*Math.sin(this.bank)**2);
    let a=T*this.thr-cd*this.v*this.v-9.8*.8*Math.sin(this.gamma);
    if(!this.ground){
      const aoa=(7200/Math.max(this.v*this.v,300))*(1+this.ice*.45)*(1+.25*(1/Math.max(.45,Math.cos(this.bank))-1)),ge=1-.6*smooth(12,0,this.agl);
      const tg=this.pitch-(aoa-2)*DEG*ge;this.gamma+=(tg-this.gamma)*Math.min(1,dt*3.2);
      this.v=Math.max(12,this.v+a*dt);
      const c=Math.cos(this.gamma)*this.v;this.vx=Math.sin(this.h)*c+wx;this.vz=-Math.cos(this.h)*c+wz;this.vy=Math.sin(this.gamma)*this.v+up+turb*nz(t*.9,80)*3.2*near;
      this.x+=this.vx*dt;this.y+=this.vy*dt;this.z+=this.vz*dt;
      const vyA=Math.abs(this.vy-(this.pvy==null?this.vy:this.pvy))/dt;this.pvy=this.vy;
      this.comfort=Math.max(0,this.comfort-dt*(Math.max(0,Math.abs(this.bank)/DEG-33)*.09+Math.max(0,vyA-14)*.035+turb*.22));
      this.gates();this.contact();
    }else if(this.phase==='roll'){
      a=T*this.thr*1.15-.4;this.v+=a*dt;this.h+=this.sx*.25*dt;const c=this.v;this.vx=Math.sin(this.h)*c;this.vz=-Math.cos(this.h)*c;this.vy=0;this.x+=this.vx*dt;this.z+=this.vz*dt;this.y=L.ground(this.x,this.z)+this.G;
      this.pitch+=((this.sy>.1?this.sy*.12:0)-this.pitch)*dt*4;
      if(this.v>31&&this.sy>.12||this.v>42){this.ground=false;this.phase='air';this.gamma=.05;this.pitch=Math.max(this.pitch,.09);this.y+=.3;this.ev('liftoff')}
    }else if(this.phase==='rollout'){
      const[al,la]=L.rw(L.dest,this.x,this.z),on=Math.abs(la)<L.dest.wid/2+3&&Math.abs(al)<L.dest.len/2+60;
      this.v-=(on?5.2+this.v*.045:9)*dt;this.h+=clamp(this.sx*.35+(this.bush?0:angDiff(L.dest.h,this.h)*1.2),-.5,.5)*dt;this.bank*=1-Math.min(1,dt*6);this.pitch*=1-Math.min(1,dt*2.4);this.gamma=0;
      this.x+=Math.sin(this.h)*this.v*dt;this.z-=Math.cos(this.h)*this.v*dt;this.y=L.ground(this.x,this.z)+this.G;this.vy=0;
      if(L.height(this.x,this.z)<-.4)this.crash('Rolled into the water');
      else if(this.v<2.5){this.v=0;this.finish()}
    }
  }
  gates(){
    const g=this.L.gates;
    while(this.next<g.length){const q=g[this.next],dx=this.x-q.x,dz=this.z-q.z,al=dx*Math.sin(q.h)-dz*Math.cos(q.h);
      if(al<0)return;const lat=dx*Math.cos(q.h)+dz*Math.sin(q.h),d=Math.hypot(lat,this.y-q.y);
      if(d<q.r+3){this.hits++;this.combo=Math.min(5,this.combo+1);this.maxCombo=Math.max(this.maxCombo,this.combo);const p=d<q.r*.36;if(p)this.perfect++;this.gateLog.push(p?2:1);
        this.score+=200*this.combo+(p?100:0);this.ev('gate',{i:this.next,p,combo:this.combo,n:200*this.combo+(p?100:0)})}
      else{this.combo=0;this.gateLog.push(0);this.ev('miss',{i:this.next})}
      this.next++}
  }
  contact(){
    const{L}=this;
    if(Math.abs(this.x)>L.HALF-500||Math.abs(this.z)>L.HALF-300){this.crash('Lost off the edge of the chart');return}
    for(const b of L.buildings)if(this.y<b[4]&&Math.abs(this.x-b[0])<b[2]+3&&Math.abs(this.z-b[1])<b[3]+3){this.crash('Hit a building');return}
    const gh=L.height(this.x,this.z);if(this.y-this.G>Math.max(0,gh))return;
    const down=-this.vy,fpm=Math.max(0,down*FPM),bk=Math.abs(this.bank)/DEG;
    const rw=[L.dest,L.start].find(w=>{const[a,l]=L.rw(w,this.x,this.z);return Math.abs(a)<w.len/2+25&&Math.abs(l)<w.wid/2+4});
    if(!rw&&gh<.6){this.crash('Went into the water');return}
    if(rw===L.start&&this.t<25){if(down>10||bk>40)this.crash('Lost it on take-off');else{this.y=rw.elev+this.G+.05;this.gamma=Math.max(this.gamma,.02);this.pitch=Math.max(this.pitch,.03)}return}
    if(rw){if(down>8.2||bk>27||this.pitch<-13*DEG){this.crash(down>8.2?'Hit the runway too hard':bk>27?'Dragged a wing':'Nose first into the runway');return}}
    else{const s=Math.hypot(L.height(this.x+12,this.z)-L.height(this.x-12,this.z),L.height(this.x,this.z+12)-L.height(this.x,this.z-12))/24;
      if(down>4.6||bk>18||s>.17){this.crash(s>.17?'Flew into the hillside':'Hit the ground');return}this.bush=true}
    if(rw===L.start)this.bush=true;
    this.ground=true;this.phase='rollout';this.y=Math.max(0,gh)+this.G;this.fpm=Math.round(fpm);this.centre=rw===L.dest?Math.abs(L.rw(L.dest,this.x,this.z)[1]):null;this.landT=this.t;
    if(fpm>1150)this.hurt(Math.min(60,(fpm-1150)/26),'Hard landing');if(this.bush)this.hurt(20,'Off-field landing');
    this.ev('touch',{fpm:this.fpm,grade:RA.grade(this.fpm,this.bush)});
  }
  finish(){
    this.phase='done';this.over=true;this.result='landed';const f=this.fpm,b=[];
    const lp=this.bush?300:f<160?3000:f<300?2000:f<720?1200:f<1150?600:200;b.push(['Touchdown',lp]);
    if(this.centre!=null)b.push(['Centreline',Math.round(800*Math.max(0,1-this.centre/15)/10)*10]);
    b.push(['Passenger comfort',Math.round(this.comfort)*12]);b.push(['Aircraft condition',Math.round(this.hull)*8]);
    const par=this.st.len/50+22;b.push(['Time',clamp(Math.round((par-this.landT)*2)*10,0,900)]);
    this.breakdown=[['Waypoints and close calls',this.score],...b];for(const x of b)this.score+=x[1];
    this.stars=[true,this.hits/this.L.gates.length>=.8,!this.bush&&f<300];this.ev('finish');
  }
}
// ---------------------------------------------------------------- flight records. The server flies these again to check a score.
// Raise VERSION whenever a change to this file could alter a score.
const VERSION=1,STEP=1/60,dayKey=n=>{const d=new Date(Date.UTC(2026,0,1+n));return d.getUTCFullYear()+'-'+(d.getUTCMonth()+1)+'-'+d.getUTCDate()};
class Log{ // runs of identical controls: count, stick x, stick y, thrust and key flag
  constructor(){this.b=[];this.n=0;this.k=null}
  add(x,y,thr,key){const q=[Math.round(clamp(x,-1,1)*100),Math.round(clamp(y,-1,1)*100),Math.round(clamp(thr,0,1)*100)+(key?128:0)],k=q.join();if(k!==this.k||this.n===255){this.flush();this.k=k;this.q=q}this.n++;return{x:q[0]/100,y:q[1]/100,thr:(q[2]&127)/100,key:!!key}}
  flush(){if(this.n)this.b.push(this.n,this.q[0]&255,this.q[1]&255,this.q[2]);this.n=0}
  pack(){this.flush();this.k=null;let s='';for(let i=0;i<this.b.length;i+=4096)s+=String.fromCharCode(...this.b.slice(i,i+4096));return btoa(s)}
}
function unpackLog(t){let s;try{s=atob(t)}catch(e){return null}if(!s.length||s.length%4)return null;const out=[],i8=v=>(v>127?v-256:v)/100;let total=0;for(let i=0;i<s.length;i+=4){const n=s.charCodeAt(i),x=i8(s.charCodeAt(i+1)),y=i8(s.charCodeAt(i+2)),c=s.charCodeAt(i+3),thr=(c&127)/100;total+=n;if(!n||Math.abs(x)>1||Math.abs(y)>1||thr>1||total>60*900)return null;out.push([n,{x,y,thr,key:c>127}])}return out}
RA.grade=(f,bush)=>bush?'Off-field':f<160?'Butter':f<300?'Smooth':f<720?'Firm':f<1150?'Hard':'Bone-shaker';

// ---------------------------------------------------------------- autopilot: menu backdrop, and proof that every route can be flown
function autopilot(s,skill=1){
  const L=s.L,D=L.dest,o={x:0,y:0,thr:1};if(s.phase==='roll'){o.y=s.v>31?.6:0;return o}if(s.ground)return o;
  let tx,tz,ty,app=false;const g=L.gates[s.next];
  const[al,la]=L.rw(D,s.x,s.z),aim=-(D.len/2-170);
  if(g){tx=g.x;tz=g.z;ty=g.y;app=g.app&&s.next>=L.gates.length-2}
  else{app=true;const f=al+260;tx=D.x+D.fx*f;tz=D.z+D.fz*f;ty=D.elev+s.G+Math.max(0,(aim-al)*.078)}
  const dx=tx-s.x,dz=tz-s.z,dist=Math.hypot(dx,dz)||1,want=Math.atan2(dx,-dz),trk=Math.atan2(s.vx,-s.vz);
  let e=angDiff(want,trk);if(!g)e+=clamp(-la*.012,-.25,.25);
  o.x=clamp(e*2.1-s.bank*.25,-1,1);
  const vT=app?(s.engine?43:39):62;o.thr=s.engine?clamp(.58+(vT-s.v)*.09,0,1):0;
  const slope=clamp((ty-s.y)/Math.max(dist/Math.hypot(s.vx,s.vz)*s.v,60),-.4,.4);
  let tg=slope+ (g?0:0);let tp=tg+((7200/Math.max(s.v*s.v,600))-2)*DEG;if(!s.engine&&s.v<34)tp=Math.min(tp,.0);
  if(!g&&s.agl<14&&al>-D.len/2-60){const sink=-.35-s.agl*.17;tp=s.pitch+(sink-s.vy)*.09;o.thr=0}
  o.y=clamp(tp>0?tp/(25*DEG):tp/(28*DEG),-1,1);return o;
}
Object.assign(RA,{clamp,lerp,smooth,angDiff,DEG,rng,hashStr,makeNoise,STAGES,PLANES,dailyStage,buildLand,cellGlow,funnelPos,flockPos,Sim,Log,unpackLog,dayKey,VERSION,STEP,autopilot,K,FPM,FT,KT});
})(typeof window!=='undefined'?window:globalThis);
