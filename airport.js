// Rough Air: the opening screen. A working airport on the real map of Lagos: planes being serviced, pushed back, taxiing, taking off and landing,
// seen from one part of the airport after another. The layout is real. The airlines, the traffic and the people are made up.
(function(){
const RA=window.RA,T=THREE,{clamp,lerp,U}=RA,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},W3=()=>RA.W3;
const YE='#e8b21c',WH='#e9ebec',DK='#23272c',OR='#f0672a',GY='#9aa1a8',BL='#2b5fa5';
// ---------------------------------------------------------------- vehicles and people, built from a few boxes. One unit is 2 m, and forward is -z like the planes
const kit={},fleet={};
function make(k){if(kit[k])return kit[k];const{at,merge}=W3(),l=[],b=(w,h,d,x,y,z,c,rx=0,ry=0,rz=0)=>l.push([at(new T.BoxGeometry(w,h,d),x,y,z,rx,ry,rz),c]),wh=(x,z,r=.24,w=.16)=>{for(const s of[-1,1])l.push([at(new T.CylinderGeometry(r,r,w,10),s*x,r,z,0,0,Math.PI/2),'#15171a'])},cy=(r,h,x,y,z,c,rx=0,rz=0,n=10)=>l.push([at(new T.CylinderGeometry(r,r,h,n),x,y,z,rx,0,rz),c]);
  if(k==='tug'){b(1.35,.42,2.9,0,.46,0,WH);b(1.37,.1,2.92,0,.34,0,OR);b(.62,.42,.7,-.3,.86,-.75,WH);b(.64,.26,.6,-.3,.9,-.76,'#1a2630');b(.5,.05,.6,-.3,1.09,-.75,OR);cy(.05,.12,-.3,1.17,-.6,OR);wh(.6,-.95,.3,.24);wh(.6,.95,.3,.24)}
  if(k==='bar'){b(.09,.09,2.5,0,.36,0,YE);wh(.18,.3,.12,.08)}
  if(k==='bag'){b(.68,.34,1.3,0,.42,0,BL);b(.6,.05,.55,0,1.02,.2,WH);for(const x of[-.27,.27])b(.04,.5,.04,x,.8,.4,DK);b(.5,.22,.05,0,.72,.42,DK);wh(.32,-.4,.18);wh(.32,.42,.2);l.push(...man(0,.35,.12,1))}
  if(k==='cart'){b(.74,.07,1.35,0,.34,0,GY);b(.76,.05,1.4,0,1.06,0,WH);for(const x of[-.35,.35])for(const z of[-.64,.64])b(.04,.7,.04,x,.7,z,GY);b(.03,.5,1.2,.35,.75,0,'#3d6fb0');b(.5,.05,.05,0,.32,-.85,DK);b(.04,.04,.4,0,.32,-.85,DK);wh(.34,-.42,.15,.1);wh(.34,.42,.15,.1);[['#7a2b2b',-.4,.3],['#2d3846',-.05,.24],['#7d6a45',.32,.34],['#1f5a4c',.05,.2]].forEach(([c,z,h],i)=>b(.52,h,.32,i===3?-.05:0,(i===3?.68:.38)+h/2,z,c))}
  if(k==='belt'){b(.95,.34,2.9,0,.42,.1,WH);b(.96,.09,2.92,0,.3,.1,YE);b(.42,.4,.6,-.28,.72,-.75,WH);b(.44,.22,.5,-.28,.8,-.77,'#1a2630');wh(.44,-.8,.22);wh(.44,.95,.22)}
  if(k==='band'){b(.5,.1,4.1,0,0,0,'#1d2023');b(.05,.16,4.1,-.28,.02,0,YE);b(.05,.16,4.1,.28,.02,0,YE);for(const s of[-1.2,-.1,1])b(.36,.2,.3,0,.15,s,['#7a2b2b','#2d3846','#7d6a45'][Math.round(s+1.2)%3])}
  if(k==='fuel'){b(1.2,.2,4.9,0,.52,0,DK);cy(.62,3.3,0,1.2,.7,WH,Math.PI/2,0,16);b(1.26,.24,3.3,0,1.2,.7,'#2f8f5b');b(1.18,.95,1.05,0,1.12,-1.78,WH);b(1.2,.36,.9,0,1.34,-1.88,'#17222b');b(1.2,.14,1.1,0,.72,-1.8,'#2f8f5b');cy(.05,.12,0,1.66,-1.7,OR);wh(.52,-1.7,.28,.2);wh(.52,1.2,.28,.24);wh(.52,1.85,.28,.24)}
  if(k==='food'){b(1.2,.2,4.4,0,.5,0,DK);b(1.18,.95,1,0,1.05,-1.65,WH);b(1.2,.36,.85,0,1.28,-1.74,'#17222b');b(1.2,.12,1.02,0,.72,-1.65,'#b3372d');wh(.52,-1.5,.28,.2);wh(.52,1.3,.28,.24)}
  if(k==='foodbox'){b(1.3,1.15,2.9,0,.58,.45,WH);b(1.32,.2,2.92,0,.36,.45,'#b3372d');b(1.2,.05,.9,0,.02,-1.4,GY);for(const x of[-.58,.58])b(.04,.5,.8,x,.28,-1.4,GY)}
  if(k==='jack'){for(const s of[-1,1])for(const x of[-.45,.45])b(.09,.09,2.3,x,.5,.4,GY,s*.41)}
  if(k==='steps'){b(1.1,.22,3.4,0,.46,.2,WH);b(.5,.55,.7,-.28,.85,-1.1,WH);b(.52,.3,.6,-.28,.95,-1.12,'#17222b');wh(.46,-1,.24);wh(.46,1.3,.24);for(let i=0;i<9;i++)b(.75,.05,.34,.05,.62+i*.135,1.5-i*.33,GY);for(const x of[-.36,.46]){b(.04,.05,3.4,x,1.65,.2,BL,.39);b(.04,.75,.05,x,1.95,-1.15,BL)}b(.85,.06,.8,.05,1.76,-1.5,GY);b(.12,1.2,.12,.05,1.1,-1.2,GY)}
  if(k==='bus'){b(1.45,1.2,6.3,0,.86,0,WH);b(1.47,.5,6.1,0,1.02,0,'#1c2a35');b(1.47,.14,6.32,0,.4,0,BL);b(1.4,.06,6.2,0,1.5,0,WH);wh(.64,-2.3,.26,.2);wh(.64,2.2,.26,.2)}
  if(k==='van'){b(.92,.42,2.1,0,.5,0,YE);b(.86,.36,1.3,0,.88,.12,YE);b(.88,.26,1.1,0,.9,.1,'#17222b');b(.84,.05,1.2,0,1.08,.15,YE);b(1,.3,.08,0,1.3,.35,DK);b(.9,.2,.02,0,1.3,.4,YE);cy(.05,.1,0,1.16,-.2,OR);wh(.4,-.65,.2);wh(.4,.7,.2)}
  if(k==='gpu'){b(.8,.62,1.5,0,.62,0,YE);b(.82,.12,1.52,0,.42,0,DK);b(.05,.05,.8,0,.32,-1,DK);wh(.36,-.4,.16);wh(.36,.4,.16);cy(.05,.3,.2,1.05,.4,DK)}
  if(k==='cone'){l.push([at(new T.ConeGeometry(.1,.38,8),0,.2,0),OR]);b(.26,.03,.26,0,.015,0,OR)}
  if(k==='man'||k==='man2')l.push(...man(0,0,0,0,k==='man2'));
  if(k==='wand'){b(.05,.36,.06,0,-.16,0,'#e8762a');b(.035,.34,.035,0,-.48,0,'#ff5a2a')}
  return kit[k]=merge(l)}
function man(x,y,z,sit,alt){const{at}=W3(),b=(w,h,d,X,Y,Z,c)=>[at(new T.BoxGeometry(w,h,d),x+X,y+Y,z+Z),c],v=alt?'#d6e02c':'#f07a26',l=[b(.24,.3,.14,0,.56,0,v),b(.245,.04,.145,0,.52,0,'#eceee8'),b(.12,.13,.12,0,.785,0,'#4b3226'),b(.15,.06,.16,0,.86,0,alt?'#eceff1':'#2d4a86')];if(!sit)l.push(b(.095,.42,.11,-.06,.21,.02,'#26303c'),b(.095,.42,.11,.06,.21,-.03,'#26303c'),b(.06,.3,.08,-.155,.55,0,v),b(.06,.3,.08,.155,.55,0,v));return l}

// ---------------------------------------------------------------- the scene
class Airport{
  constructor(view,land){this.v=view;this.L=land;this.G=new T.Group();view.world.add(this.G);this.mat=W3().std({vertexColors:true,roughness:.55,metalness:.05},'field');this.pool=[];this.used={};
    const P=(o)=>{const p=fleet[o.reg]||(fleet[o.reg]=W3().buildPlane('kite',{ts:.5,...o}));p.visible=false;this.G.add(p);return p};
    this.A=P({ac:'#f0442c',ac2:'#22262c',nm:'KITARI',reg:'KTA'});this.B=P({ac:'#0c7c86',ac2:'#17313a',nm:'ZUMBARI',reg:'ZMB'});this.C=P({ac:'#e09a1c',ac2:'#2c2350',nm:'OLOKOTO',reg:'OLK'});this.jets=[this.A,this.B,this.C];
    this.n=-1;this.t=0;this.T=0;this.pose={x:0,y:0,z:0,h:0,pitch:0,bank:0,v:0,vx:0,vy:0,vz:0,thr:0,t:20,next:0,ground:true,phase:'x',hull:100,over:false,shake:0,windX:1.5,windZ:.6,agl:0,engine:true,gateLog:[],G:0};
    const near=(x,z)=>view.stands.filter(s=>s.gate).reduce((a,s)=>Math.hypot(s.x-x,s.z-z)<Math.hypot(a.x-x,a.z-z)?s:a);
    this.g1=near(-2030,-1158);this.g2=near(-2076,-1100);
    this.r18R=land.strips.find(w=>w.ids.includes('18R'));this.r18L=land.strips.find(w=>w.ids.includes('18L'));
    this.taxiF=new T.CatmullRomCurve3([[-1802,-1172],[-1840,-1191],[-1900,-1216],[-1980,-1250],[-2060,-1284],[-2098,-1300],[-2125,-1304],[-2152,-1300],[-2200,-1280],[-2290,-1243],[-2380,-1207],[-2438,-1190],[-2453,-1200],[-2457,-1240],[-2456,-1340],[-2455,-1470],[-2456,-1585]].map(q=>new T.Vector3(q[0],0,q[1])),false,'centripetal');this.lenF=this.taxiF.getLength();
    this.shots=[this.gate,this.push,this.taxi,this.rise,this.high,this.land];this.next(0)}
  // ---- helpers
  y(x,z){return this.L.height(x,z)}
  thing(k){const l=this.used[k]||(this.used[k]={n:0,a:[]});let m=l.a[l.n++];if(!m){m=new T.Mesh(make(k),this.mat);m.castShadow=m.receiveShadow=true;m.rotation.order='YXZ';this.G.add(m);l.a.push(m)}m.visible=true;m.scale.setScalar(1);m.rotation.set(0,0,0);return m}
  // place something beside a parked plane: right and forward of its middle, turned by dh from its heading
  by(k,s,rt,fw,dh=0,up=0){const m=typeof k==='string'?this.thing(k):k,x=s.x+Math.cos(s.h)*rt+Math.sin(s.h)*fw,z=s.z+Math.sin(s.h)*rt-Math.cos(s.h)*fw;m.position.set(x,this.y(x,z)+.12+up,z);m.rotation.y=-(s.h+dh);return m}
  jet(p,x,z,h,o={}){const u=p.userData;p.visible=true;p.position.set(x,(o.y??this.y(x,z)+.12)+u.high,z);p.rotation.set(o.pitch||0,-h,-(o.bank||0),'YXZ');p.D=o}
  spin(p,dt){const u=p.userData,o=p.D||{},t=this.T;u.w=lerp(u.w,o.fan||0,Math.min(1,dt*1.5));u.fans.forEach(f=>f.rotation.z+=u.w*dt);const fl=o.flap||0;u.flaps.forEach(f=>{const z=f.userData.z,y0=f.userData.y0??(f.userData.y0=f.position.y),a=fl*.5;f.rotation.x=a*.5;f.position.y=y0+z*Math.sin(a*.5)-fl*.06;f.position.z=fl*.34+z*(1-Math.cos(a*.5))});const g=o.gear??1;u.gear.visible=g>.02;u.gear.position.y=(1-g)*u.R*1.35;u.gear.scale.y=.35+.65*g;
    const s=t%1.15,st=o.strobe&&(s<.05||s>.13&&s<.17)?1:0;u.strobe.forEach(l=>l.material.opacity=st);u.beacon.forEach(l=>l.material.opacity=o.beacon?Math.max(0,Math.sin(t*5.4))**6*.9:0);u.lamps.forEach(l=>l.material.opacity=o.fan||o.beacon?.45:0);u.land.forEach(l=>l.material.opacity=(o.land||0)*smooth(.2,.95,this.face(p)))}
  face(p){const c=this.v.cam.position,h=-p.rotation.y,dx=c.x-p.position.x,dz=c.z-p.position.z;return(Math.sin(h)*dx-Math.cos(h)*dz)/(Math.hypot(dx,dz)||1)}
  hide(s,on){if(!s||!s.im)return;const M=new T.Matrix4;if(on)M.makeScale(0,0,0).setPosition(s.x,-50,s.z);else M.makeRotationY(-s.h).setPosition(s.x,this.y(s.x,s.z)+1.98,s.z);s.im.setMatrixAt(s.i,M);s.im.instanceMatrix.needsUpdate=true}
  next(n){this.hide(this.gone,false);this.gone=null;this.n=n%this.shots.length;this.t=0;this.s={};for(const p of this.jets){p.visible=false;p.D={}}for(const k in this.used)this.used[k].a.forEach(m=>m.visible=false)}
  // camera: from a to b, looking at c moving to d
  view(k,a,b,c,d,fov){const e=smooth(0,1,k)*.4+k*.6,m=(p,q)=>p+(q-p)*e;this.eye=[m(a[0],b[0]),m(a[1],b[1]),m(a[2],b[2])];this.at=[m(c[0],d[0]),m(c[1],d[1]),m(c[2],d[2])];this.fov=fov}
  loc(s,rt,fw,up){const x=s.x+Math.cos(s.h)*rt+Math.sin(s.h)*fw,z=s.z+Math.sin(s.h)*rt-Math.cos(s.h)*fw;return[x,this.y(s.x,s.z)+up,z]}
  train(path,d,n=3){ // a baggage tug and its carts, each following the same path
    for(let i=0;i<=n;i++){const q=d-(i?1.45+(i-1)*1.75+.35:0),L=path.getLength(),a=path.getPointAt(clamp(q/L,0,1)),b=path.getTangentAt(clamp(q/L,0,1)),m=this.thing(i?'cart':'bag');m.visible=q>0&&q<L;m.position.set(a.x,this.y(a.x,a.z)+.12,a.z);m.rotation.y=-Math.atan2(b.x,-b.z)}}
  walk(k,path,d){const L=path.getLength(),f=clamp(d/L,0,1),a=path.getPointAt(f),b=path.getTangentAt(f),m=this.thing(k);m.position.set(a.x,this.y(a.x,a.z)+.12+Math.abs(Math.sin(d*5.2))*.035*(d>0&&d<L),a.z);m.rotation.y=-Math.atan2(b.x,-b.z);m.rotation.z=Math.sin(d*5.2)*.03*(d<L)}
  line(s,l){return new T.CatmullRomCurve3(l.map(q=>{const p=this.loc(s,q[0],q[1],0);return new T.Vector3(p[0],0,p[2])}),false,'centripetal')}

  // ---- 1. a gate at the international terminal: a plane being turned round
  gate(t,dt){const s=this.g1,S=this.s;this.hide(this.gone=s,true);this.jet(this.A,s.x,s.z,s.h,{});
    const e=smooth(2.5,6.5,t);
    this.by('fuel',s,4.6,-1.2,Math.PI+.08);this.by('gpu',s,1.9,9.6,-.5);
    this.by('food',s,4.6,7.35,-Math.PI/2);this.by('jack',s,4.75,7.35,-Math.PI/2,.35+e*.28).scale.y=.6+e*1.0;this.by('foodbox',s,4.6,7.35,-Math.PI/2,.62+e*.9);
    this.by('belt',s,3.6,-5.1,-Math.PI/2-.0);const bd=this.by('band',s,3.05,-5.1,-Math.PI/2,1.12);bd.rotation.x=.2;
    const p1=S.p1||(S.p1=this.line(s,[[24,-22],[17,-17],[12,-10.5],[9,-7.6],[6.6,-7.2],[4,-7.4]]));this.train(p1,Math.min(6+t*2.4,p1.getLength()-1.5),3);
    this.by('man',s,3.9,-3.9,-2.2);this.by('man2',s,6.6,-4.4,-1.4+Math.sin(t*1.7)*.35);this.by('man2',s,3.2,1.6,.4);
    this.walk('man',S.p2||(S.p2=this.line(s,[[7.5,12],[6,8.9],[5.9,4],[6.3,-1.5],[5.4,-2.6]])),t*.62);this.walk('man2',S.p3||(S.p3=this.line(s,[[-3,-6],[-1,-1.5],[1.7,3],[2.2,8],[2,10.6]])),t*.55);
    for(const[a,b]of[[9.6,-3.2],[-9.6,-3.2],[3.3,3.6],[-3.3,3.6],[0,-11],[0,10.6]])this.by('cone',s,a,b);
    const k=t/12;this.view(k,this.loc(s,20,5,2.4),this.loc(s,18.5,-1.5,3.1),this.loc(s,2.5,.8,1.5),this.loc(s,2.4,-.8,1.5),46);this.focus=[s.x,s.z]}
  // ---- 2. the international terminal from its roof: a push back between the piers
  push(t,dt){const s=this.g2;this.hide(this.gone=s,true);const S=this.s;if(!S.p){const b=this.loc(s,0,0,0),c=this.loc(s,0,-13,0),d=this.loc(s,2.4,-24,0),e=this.loc(s,12,-34,0),f=this.loc(s,27,-39,0);S.p=new T.CatmullRomCurve3([b,c,d,e,f].map(q=>new T.Vector3(q[0],0,q[2])),false,'centripetal');S.l=S.p.getLength()}
    const d=clamp((t-1)*1.7,0,17)+smooth(1,3,t)*2,f=clamp(d/S.l,0,.98),a=S.p.getPointAt(f),b=S.p.getTangentAt(f),h=Math.atan2(-b.x,b.z);this.jet(this.B,a.x,a.z,h,{beacon:1,fan:t>5?14:2});const q={x:a.x,z:a.z,h};this.by('tug',q,0,11.6,Math.PI);this.by('bar',q,0,8.9);this.by('man2',q,2.6,9.8,.2);
    this.by('man',q,-10.6,-2.6,0);const g=t*7.5+150,c=this.along(this.C,g,{beacon:1,fan:16,land:.8});
    const p1=S.p1||(S.p1=this.line(s,[[26,6],[14,3.4],[0,5],[-22,3.6],[-44,4]]));this.train(p1,t*3.2,4);
    for(const[a_,b_]of[[-14,4],[14,5]])this.by('fuel',s,a_,b_,.1);this.by('bus',s,-30+t*1.2,-13,-Math.PI/2);
    this.view(t/12,[-2112,this.y(-2112,-1090)+11.5,-1081],[-2119,this.y(-2112,-1090)+10.6,-1084],[-2083,this.y(s.x,s.z)+1,-1118],[-2094,this.y(s.x,s.z)+1.5,-1126],50);this.focus=[a.x,a.z]}
  along(p,d,o={}){const f=clamp(d/this.lenF,0,.999),a=this.taxiF.getPointAt(f),b=this.taxiF.getTangentAt(f);this.jet(p,a.x,a.z,Math.atan2(b.x,-b.z),o);return a}
  // ---- 3. on the way out along the taxiway
  taxi(t){const d=300+t*7.4,a=this.along(this.A,d,{beacon:1,fan:18,land:1,flap:.5}),L=this.taxiF,v=this.thing('van'),f=(d+34)/this.lenF,q=L.getPointAt(f),g=L.getTangentAt(f);this.along(this.C,d-74,{beacon:1,fan:17,land:1,flap:.5});v.position.set(q.x,this.y(q.x,q.z)+.12,q.z);v.rotation.y=-Math.atan2(g.x,-g.z);
    const e=L.getPointAt(400/this.lenF),h=L.getTangentAt(400/this.lenF),x=e.x+h.z*15,z=e.z-h.x*15,y=this.y(e.x,e.z);this.view(t/12,[x,y+1.7,z],[x+h.x*5,y+2,z+h.z*5],[a.x,y+2,a.z],[a.x,y+2.1,a.z],38);this.focus=[a.x,a.z]}
  // ---- 4. a take-off
  run(w,al){return[w.x+w.fx*al,w.z+w.fz*al]}
  rise(t){const w=this.r18R,t0=6.4,d=-255+30*t+.55*t*t,k=Math.max(0,t-t0),up=k<1.4?k*k*1.6:3.1+(k-1.4)*5.6,[x,z]=this.run(w,d);this.jet(this.C,x,z,w.h,{y:w.elev+.1+up,pitch:smooth(t0-1.6,t0+1.6,t)*.24,gear:1-smooth(t0+3,t0+5.4,t),flap:.5,fan:42,strobe:1,beacon:1,land:1});
    const c=this.run(w,40),r=27,e=[c[0]+w.rx*-r,0,c[1]+w.rz*-r];e[1]=this.y(e[0],e[2])+1.5;this.view(0,e,e,[x,w.elev+2+up,z],[x,w.elev+2+up,z],lerp(26,46,smooth(3,8.5,t)));this.focus=[x,z];
    // the next one waits its turn at the holding point
    const q=this.taxiF.getPointAt(.985);this.jet(this.B,q.x,q.z,0,{beacon:1,fan:14,land:.6})}
  // ---- 5. the whole airport from above
  high(t){const w=this.r18L,y=this.y(-1950,-930);this.along(this.A,60+t*7,{beacon:1,fan:16,land:1});this.along(this.C,60+t*7+230,{beacon:1,fan:16,land:1});const d=-460+t*33,up=Math.max(0,d-60),[x,z]=this.run(w,d);this.jet(this.B,x,z,w.h,{y:w.elev+.1+up*.13*smooth(0,60,up),pitch:smooth(20,90,d)*.22,fan:40,strobe:1,beacon:1,land:1,gear:1-smooth(150,200,d)});
    const S=this.s,P=S.p||(S.p=new T.CatmullRomCurve3([[-1950,-1090],[-1990,-1075],[-2030,-1105],[-2075,-1190],[-2112,-1215],[-2160,-1160]].map(q=>new T.Vector3(q[0],0,q[1])),false,'centripetal'));this.train(P,t*4,4);this.thing('bus').position.set(-1998+t*-1.6,this.y(-2010,-1168)+.12,-1168);this.used.bus.a[0].rotation.y=Math.PI/2;
    this.view(t/13,[-1912,y+27,-1052],[-1938,y+25,-1078],[-2035,y,-1142],[-2050,y,-1170],50);this.focus=[-2040,-1130]}
  // ---- 6. an arrival
  land(t){const w=this.r18L,al0=-w.len/2+145/1,T0=5.6,d=al0+(t-T0)*(t<T0?35:35-1.7*(t-T0)),fl=T0-t,h=fl>0?(fl>2?.95+(fl-2)*1.83:fl*fl*.24):0,[x,z]=this.run(w,d);this.jet(this.A,x,z,w.h,{y:w.elev+.1+h,pitch:t<T0?lerp(.045,.09,smooth(3.4,T0,t)):lerp(.09,0,smooth(T0+.6,T0+2.4,t)),flap:1,fan:22,strobe:1,beacon:1,land:1});
    if(t>=T0&&!this.s.hit){this.s.hit=1;for(let i=0;i<9;i++)for(const e of[-1,1])this.v.puff(x+w.rx*e*1.75+(Math.random()-.5)*.6,w.elev+.4,z+w.rz*e*1.75-w.fz*i*.4,w.fx*6,1.1,w.fz*6,'#d9dbdc',.7,1.7,4)}
    const c=this.run(w,al0+58),r=24,e=[c[0]+w.rx*r,0,c[1]+w.rz*r];e[1]=this.y(e[0],e[2])+1.4;this.view(0,e,e,[x,w.elev+1.8+h,z],[x,w.elev+1.8+h,z],lerp(20,48,smooth(2.4,6.6,t)));this.focus=[x,z]}
  get name(){return['At the gate','Push back from the international terminal','Taxiway F','Runway 18R','Above the international terminal','Runway 18L, by the domestic terminals'][this.n]}
  step(dt){if(dt)this.on();this.T+=dt;this.t+=dt;const len=this.n===4?13:12;if(this.t>len)this.next(this.n+1);for(const k in this.used)this.used[k].n=0;this.shots[this.n].call(this,this.t,dt);for(const p of this.jets)if(p.visible)this.spin(p,dt);
    for(const k in this.used){const l=this.used[k];for(let i=l.n;i<l.a.length;i++)l.a[i].visible=false}
    const p=this.pose;p.x=this.focus[0];p.z=this.focus[1];p.y=this.y(p.x,p.z)+1;p.t+=dt;this.v.fade=Math.max(1-this.t/.5,1-(len-this.t)/.35,0);return p}
  // the hangar page: your own plane on the open apron
  hangar(p,high){this.G.visible=false;const x=-2205,z=-1235;Object.assign(p,{x,z,y:this.y(x,z)+.12+high,h:2.7})}
  shot(s,c,cam){const{eye:e,at:a}=this,w=clamp(cam.aspect/1.6,.45,1);c.set(e[0],e[1],e[2]);cam.up.set(0,1,0);cam.lookAt(a[0],a[1],a[2]);const f=clamp(2*Math.atan(Math.tan(this.fov*Math.PI/360)/Math.sqrt(w))*180/Math.PI,10,75);if(this.shift)cam.rotateY(this.shift*f*Math.PI/180);if(this.tilt)cam.rotateX(this.tilt*f*Math.PI/180);if(Math.abs(cam.fov-f)>.02){cam.fov=f;cam.updateProjectionMatrix()}}
  on(){if(!this.G.visible){this.G.visible=true;this.next(this.n<0?0:this.n)}}
  off(){if(this.G.visible){this.next(this.n+1);this.G.visible=false}this.v.fade=0}
}
RA.Airport=Airport;
})();
