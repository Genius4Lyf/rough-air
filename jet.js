// Rough Air simulator: a twin-jet flight model based on the Boeing 737-800. No graphics in this file.
// Everything inside is in real units (metres, kilograms, newtons, radians). The world is drawn at one unit to 2 metres,
// so the fields the rest of the game reads (x, y, z, v, agl and so on) are published in those units.
//
// Where the numbers come from:
//  - weights, wing area, span, chord and inertia: published 737-800 data (Boeing airport planning guide, Wolfram System Modeler 737-800)
//  - flap placard speeds 250/250/250/210/200/190/175/162 kt, gear 270 kt down and 235 kt up, VMO 340 kt: 737-800 limitations
//  - approach: about 146 kt at 63.5 t with flaps 30, 2.5 degrees nose up and roughly 55% N1 on a 3 degree slope
//  - tail strike at 11 degrees nose up on the ground
//  The stability and control numbers are typical for the type and tuned until the aircraft matched those figures.
(function(root){
const RA=root.RA,{clamp,lerp,smooth,angDiff,DEG,makeNoise}=RA;
const U=2,G0=9.80665,KN=1.943844,FT=3.28084,NM=1852;
const AC={name:'Kite 220',basis:'Boeing 737-800',S:124.6,b:35.79,c:3.96,Ixx:1.87e6,Iyy:3.39e6,Izz:5.1e6,oew:41400,mtow:79016,mlw:66361,T0:121400,
  engX:4.83,engY:-1.25,mainX:2.86,mainZ:1,noseZ:-14.7,gearH:3.9,
  flaps:[0,1,2,5,10,15,25,30,40],place:[340,250,250,250,210,200,190,175,162],
  dCL:[0,.1,.15,.24,.33,.42,.6,.71,.87],dCD:[0,.005,.008,.013,.019,.028,.038,.046,.078],aS:[14.2,16.4,16.4,16.4,16.2,16.1,16,15.9,15]};
const tab=(a,i)=>{const k=clamp(i,0,a.length-1),n=Math.min(a.length-2,k|0);return lerp(a[n],a[n+1],k-n)};
// Speeds the crew would look up, from weight alone. VREF40 passes through 142 kt at maximum landing weight.
const vref=(m,f)=>(f===40?141.5:f===30?148.5:157)*Math.sqrt(m/66361);
const speeds=m=>{const r=vref(m,40);return{ref40:r,ref30:vref(m,30),ref15:vref(m,15),up:r+70,f1:r+50,f5:r+30,f10:r+30,f15:r+20,f25:r+10,v1:Math.round(136*Math.sqrt(m/63000)),vr:Math.round(139*Math.sqrt(m/63000)),v2:Math.round(147*Math.sqrt(m/63000))}};
const manoeuvre=(m,flap)=>{const s=speeds(m);return flap<1?s.up:flap<5?s.f1:flap<10?s.f5:flap<15?s.f10:flap<25?s.f15:flap<30?s.f25:flap<40?s.ref30:s.ref40};
const atmos=h=>{const T=288.15-.0065*Math.min(h,11000),p=101325*Math.pow(T/288.15,5.25588)*(h>11000?Math.exp(-(h-11000)/6341.6):1);return{T,p,r:p/(287.053*T),a:Math.sqrt(401.874*T)}};
const casOf=(v,at)=>{const M=v/at.a,qc=at.p*(Math.pow(1+.2*M*M,3.5)-1);return 340.294*Math.sqrt(5*(Math.pow(qc/101325+1,2/7)-1))};

// quaternion helpers: body x right, y up, z back
const qMul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const qFrom=(h,p,b)=>{const y=[0,Math.sin(-h/2),0,Math.cos(h/2)],x=[Math.sin(p/2),0,0,Math.cos(p/2)],z=[0,0,Math.sin(-b/2),Math.cos(b/2)];return qMul(qMul(y,x),z)};
const mat=q=>{const[x,y,z,w]=q;return[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]};

class Jet{
  // cfg: assist (true for beginners), start {x,y,z,h,kt,flap,gear}, mass, wind {dir,kt,gust}, turb 0..1, airport elevations come from the land
  constructor(land,cfg={}){
    this.jet=true;this.L=land;this.st=land.st;this.cfg=cfg;this.P=RA.PLANES[0];this.G=AC.gearH/U;this.AC=AC;const s=cfg.start||{};
    Object.assign(this,{t:0,assist:!!cfg.assist,fuel:cfg.fuel??6200,zfw:(cfg.mass??63000)-(cfg.fuel??6200),
      flapSel:s.flap??3,flapPos:s.flap??3,gearSel:s.gear??1,gearPos:s.gear??1,brakeL:0,brakeR:0,park:!!s.ground,autobrake:s.ground?-1:2,spdbrk:0,spoiler:0,armed:!s.ground,trim:5,
      lever:[0,0],rev:0,eng:[0,1].map(()=>({n1:s.ground?21:45,egt:420,ff:300,T:0,run:true,fire:false,t:0})),
      ail:0,elv:0,rud:0,w:[0,0,0],lights:{land:true,strobe:true,cabin:0},
      ap:false,at:false,fd:true,lat:'',ver:'',atm:'',toga:false,mcp:{spd:Math.round(speeds(cfg.mass??63000).v2),hdg:0,alt:3000,vs:0,crs:0},apI:0,
      ground:!!s.ground,phase:s.ground?'roll':'air',events:[],over:false,result:null,hull:100,ice:0,comfort:100,score:0,next:0,gateLog:[],hits:0,perfect:0,combo:0,maxCombo:0,shake:0,stall:false,shaker:false,engine:true,bush:false,fpm:null,
      gLoad:1,gMax:1,log:{touch:null,bounces:0,maxBank:0,tail:false},warn:{},cellPrev:land.cells.map(()=>0),failures:cfg.failures||{},airT:s.ground?0:1});
    this.nz=makeNoise(land.st.seed+5);this.q=qFrom(s.h||0,s.ground?0:(s.pitch??.04),0);
    this.p=[(s.x||0)*U,0,(s.z||0)*U];const el=Math.max(0,land.height(s.x||0,s.z||0));this.p[1]=s.ground?el*U+AC.gearH:s.y*U;
    const v=(s.kt||0)/KN*(s.ground?1:Math.sqrt(1.225/atmos(this.p[1]).r)),g=s.gamma||0;this.vel=[Math.sin(s.h||0)*Math.cos(g)*v,Math.sin(g)*v,-Math.cos(s.h||0)*Math.cos(g)*v];
    if(!s.ground){const w=this.windAt(0);this.vel[0]+=w[0];this.vel[2]+=w[2]}
    this.mcp.hdg=Math.round(((s.h||0)/DEG+360)%360);this.nav=null;this.publish(1/60);if(cfg.dead)this.eng.forEach(e=>{e.run=false;e.n1=12});
  }
  ev(type,d){this.events.push(Object.assign({type},d))}
  get mass(){return this.zfw+this.fuel}
  get flap(){return AC.flaps[this.flapSel]}
  get speeds(){return speeds(this.mass)}
  // ---- controls the crew can move
  setFlap(i){i=clamp(i,0,8);if(i!==this.flapSel){this.flapSel=i;this.ev('flap',{flap:AC.flaps[i]})}}
  setGear(d){if(this.ground&&!d){this.ev('note',{id:'gearlock'});return}if(d!==this.gearSel){this.gearSel=d;this.ev('gear',{down:d})}}
  setSpd(v){this.spdbrk=clamp(v,0,1);this.armed=false}
  engage(on){if(on&&(this.ground||this.ralt<400&&this.airT<30&&!this.L.loose)){this.ev('note',{id:'apearly'});return}if(on===this.ap)return;this.ap=on;if(on){this.apI=0;if(!this.lat){this.lat='HDG';this.mcp.hdg=Math.round((this.h/DEG+360)%360)||360}if(!this.ver){this.ver='VS';this.mcp.vs=Math.round(this.vsFpm/100)*100}}this.ev('ap',{on})}
  setAT(on){this.at=on;this.atm=on?'SPD':'';if(on)this.toga=false;this.ev('at',{on})}
  mode(m){ // the buttons along the autopilot panel
    if(m==='HDG')this.lat=this.lat==='HDG'?(this.ap?'HDG':''):'HDG';
    if(m==='LOC'){this.locArm=!this.locArm;this.gsArm=false}
    if(m==='APP'){const on=!(this.gsArm||this.ver==='GS');this.locArm=this.lat!=='LOC'&&on;this.gsArm=on;if(!on&&this.ver==='GS')this.ver='VS'}
    if(m==='VS'){this.ver='VS';this.mcp.vs=Math.round(this.vsFpm/100)*100}
    if(m==='ALT'){this.ver='ALT';this.altHold=this.alt}
    if(m==='LVL')this.ver='LVL';
    this.ev('mode',{m})}
  pressTOGA(){this.toga=true;this.at=true;this.atm='N1';if(!this.ground){this.ver='GA';this.lat='HDG';this.mcp.hdg=Math.round((this.h/DEG+360)%360);this.locArm=this.gsArm=false;this.land3=0;this.ev('goaround')}else this.ver='TO'}

  windAt(agl){const w=this.cfg.wind||{dir:0,kt:0,gust:0},t=this.t,nz=this.nz,shear=agl>300?1:.62+.38*Math.pow(clamp(agl,0,300)/300,.3),gst=(w.gust||0)*Math.max(0,nz(t*.13,3.3)*1.2+nz(t*.4,9.1)*.5),k=(w.kt+gst)*shear/KN,d=w.dir*DEG;return[-Math.sin(d)*k,0,Math.cos(d)*k]}
  // ---- radio aids: every runway end has an instrument landing system, 3 degree slope, crossing the threshold at 50 ft
  tune(rw,rev){const h=rw.h+(rev?Math.PI:0),fx=Math.sin(h),fz=-Math.cos(h);this.nav={rw,rev:!!rev,h,fx,fz,tx:(rw.x-fx*rw.len/2)*U,tz:(rw.z-fz*rw.len/2)*U,elev:rw.elev*U,num:rw.ids?rw.ids[rev?1:0]:rwNum(h)};this.mcp.crs=Math.round((h/DEG+360)%360)||360}
  ils(){const n=this.nav;if(!n)return null;const dx=this.p[0]-n.tx,dz=this.p[2]-n.tz,al=dx*n.fx+dz*n.fz,la=-dx*n.fz+dz*n.fx,d=290-al,hh=this.p[1]-AC.gearH-n.elev;
    const loc=Math.atan2(la,Math.max(n.rw.len*U+300-al,1))/DEG,gs=Math.atan2(hh,Math.max(d,1))/DEG;return{al,la,d,loc,gs:gs-3,dist:Math.hypot(d,la)/NM,locOk:Math.abs(loc)<35&&al<n.rw.len*U&&al>-18*NM,gsOk:d>0&&d<12*NM&&Math.abs(loc)<8&&gs>.4&&gs<7,h:hh}}

  // ---- one step of 1/60 s
  step(inp,dt){
    if(this.over)return;this.t+=dt;
    this.sys(inp,dt);
    const n=2;for(let i=0;i<n;i++)this.dyn(dt/n);
    this.publish(dt);this.checks(inp,dt);
  }
  sys(inp,dt){
    const kt=this.ias||0,A=AC;
    // surfaces that take time to travel
    const fr=(i,t)=>{const a=t>i?1:-1,k=[.33,.25,.3,.22,.2,.2,.22,.2][clamp(a>0?Math.floor(i+1e-6):Math.ceil(i-1e-6)-1,0,7)];return a>0?Math.min(t,i+k*dt):Math.max(t,i-k*dt)};
    if(this.flapPos!==this.flapSel)this.flapPos=fr(this.flapPos,this.flapSel);
    this.gearPos=clamp(this.gearPos+(this.gearSel?1:-1)*dt/8,0,1);
    // who is flying
    let x=inp.x||0,y=inp.y||0,r=inp.r||0;
    if(this.ap&&(Math.abs(x)>.6||Math.abs(y)>.6)){this.apX=(this.apX||0)+dt;if(this.apX>.35){this.engage(false);this.apX=0;this.ev('apoff')}}else this.apX=0;
    this.guide(dt);
    if(inp.lever!=null&&!(this.at&&this.atm)){this.lever[0]=this.lever[1]=inp.lever}
    if(inp.split)this.lever[1]=clamp(this.lever[0]+inp.split,0,1);
    if(this.at)this.autothrottle(dt);
    this.rev=this.ground&&inp.rev&&this.lever[0]<.05?Math.min(1,this.rev+dt*.8):Math.max(0,this.rev-dt*1.5);
    this.brakeIn=inp.brake||0;this.tiller=r||(this.ground&&!inp.pedals?x:0);
    if(inp.trim)this.trim=clamp(this.trim+inp.trim*dt*(this.flapPos>.1?.42:.2),0,15);
    const V=Math.max(this.tas,20),pd=this.w;
    if(this.ap||this.land3){this.pilot(this.cmdBank||0,this.cmdPitch||0,dt);const n=this.nav,i=this.ilsNow;if(this.ground&&n&&i&&this.phase==='rollout'){const e=angDiff(n.h-clamp(i.la*.012,-.12,.12),this.h);this.rud=clamp(e*5-(-this.w[1])*3,-1,1);this.tiller=clamp(e*(this.gs<20?1.4:.8),-1,1)}}
    else if(this.assist||this.coHands)this.fbw(x,y,r,dt); // the co-pilot is as steady as a beginner's helper
    else{ // direct: what the hands do is what the surfaces do, with the feel system stiffening as speed builds
      const feel=clamp(Math.pow(135/Math.max(kt,60),1.55),.12,1),k=inp.key;
      this.sx=(this.sx||0)+clamp(x-(this.sx||0),-dt*(k?(x?2.4:5):12),dt*(k?(x?2.4:5):12));this.sy=(this.sy||0)+clamp(y-(this.sy||0),-dt*(k?(y?1.7:4.5):12),dt*(k?(y?1.7:4.5):12));this.sr=(this.sr||0)+clamp(r-(this.sr||0),-dt*2,dt*2);
      this.ail=this.sx;this.elv=this.sy*feel;this.rud=this.sr}
    // yaw damper and turn coordination, on whenever the pedals are still
    if(!this.ground){const want=G0*Math.tan(clamp(this.bank||0,-1.1,1.1))*Math.cos(this.pitch||0)/V,rr=pd[1]*-1;this.yd=clamp((want*Math.cos(this.bank||0)-rr)*2.4,-.3,.3)}else this.yd=0;
    // engines
    this.eng.forEach((e,i)=>{const L=this.lever[i],idle=!this.ground&&this.flapPos>4?32:21,go=101.4;let cmd=e.run?idle+(go-idle)*Math.pow(L,.86):this.ground?0:clamp(this.tas*.09,0,16);if(this.rev>.5&&e.run)cmd=82;
      const up=e.n1<20?3:3+(e.n1-20)*.3,d=clamp((cmd-e.n1)*2.2,-(4+e.n1*.12),up);e.n1=Math.max(0,e.n1+d*dt);e.rev=this.rev;
      const T=this.thrustOf(e);e.T=T;e.ff+=((e.run?260+Math.max(0,T)*.0365*3.6/3.6*.98:0)-e.ff)*Math.min(1,dt*2);const eg=e.run?(e.fire?960:390+e.n1*4.6):60;e.egt+=(eg-e.egt)*Math.min(1,dt*(e.run?.6:.05));this.fuel=Math.max(0,this.fuel-e.ff*dt/3600);if(this.fuel<=0&&e.run)this.failEngine(i,'fuel')});
    this.engine=this.eng.some(e=>e.run);this.thr=clamp(((this.eng[0].n1+this.eng[1].n1)/2-21)/79,0,1);
    // automatic ground spoilers and brakes
    const wow=this.ground;if(wow&&this.wasAir&&this.lever[0]<.1&&(this.armed||this.assist)){this.spdbrk=1;this.auto=1;if(this.armed)this.armed=false}
    if(this.auto&&this.lever[0]>.2){this.auto=0;this.spdbrk=0}
    const sp=this.spdbrk*(wow?1:.62);this.spoiler+=clamp(sp-this.spoiler,-dt*2.2,dt*2.2);
    let b=this.brakeIn;this.abOn=false;
    if(wow&&this.airT>3&&this.autobrake>0&&this.gs>.2&&this.lever[0]<.1&&!this.abOff){const want=[0,1.22,1.52,2.19,4.2][this.autobrake],now=-(this.ax||0);this.abI=clamp((this.abI||0)+(want-now)*dt*.35,0,1);if(!b){b=this.abI;this.abOn=true}else if(b>.25){this.abOff=true;this.abI=0;this.ev('note',{id:'aboff'})}}else this.abI=0;
    if(this.autobrake===-1&&wow&&this.rto){b=1}if(this.autobrake===-1&&wow&&this.gs*KN>90&&this.lever[0]<.05)this.rto=true;if(this.gs<1)this.rto=false;
    if(this.park&&this.lever[0]>.35&&this.assist)this.park=false;if(this.park)b=1;this.brake=b;
    // planned failures
    const f=this.failures;if(f.engine&&!f.done&&(f.engine==='v1'?wow&&this.ias>=this.speeds.v1+2:f.engine==='climb'?this.ralt>1200&&this.phase==='air':f.engine==='early'?wow&&this.ias>=this.speeds.v1-26:f.engine==='now'?this.t>1:f.engine==='both'&&this.ralt>2600)){f.done=1;this.failEngine(f.side??1,'flameout');if(f.engine==='both')this.failEngine(0,'flameout')}
    if(!this.eng[0].run&&!this.eng[1].run&&this.at)this.setAT(false);
  }
  failEngine(i,why){const e=this.eng[i];if(!e.run)return;e.run=false;if(why==='flameout'&&this.failures.engine!=='both')e.fire=false;this.ev('engfail',{i,why})}
  thrustOf(e){const at=this.air||atmos(0),M=(this.tas||0)/at.a,lapse=Math.pow(at.r/1.225,.7)*Math.max(.05,1-.49*Math.sqrt(M)),n=e.n1/100;if(!e.run)return -.32*Math.pow(this.tas||0,2);const T=AC.T0*lapse*(n<=0?0:Math.pow(n,2.2));return e.rev>.4?-T*.55*e.rev:T}

  // ---- flight director: turns the chosen modes into a bank and a pitch. The autopilot follows them, a pilot can too
  guide(dt){
    const m=this.mcp,i=this.nav&&this.ils(),V=Math.max(this.tas,50),trk=Math.atan2(this.vel[0],-this.vel[2]);this.ilsNow=i;
    if(i&&this.locArm&&i.locOk&&Math.abs(i.loc)<2.4&&Math.abs(angDiff(trk,this.nav.h))<1.9&&(Math.abs(i.loc)<.25||i.loc*angDiff(trk,this.nav.h)<0)){this.lat='LOC';this.locArm=false;this.ev('mode',{m:'LOC*'})}
    if(i&&this.gsArm&&this.lat==='LOC'&&i.gsOk&&Math.abs(i.gs)<.35){this.ver='GS';this.gsArm=false;this.ev('mode',{m:'GS*'})}
    let bk=0,on=false;
    if(this.lat==='HDG'){bk=clamp(angDiff(m.hdg*DEG,this.h)*1.5,-25*DEG,25*DEG);on=true}
    else if(this.lat==='LOC'&&i){const want=this.nav.h+clamp(-i.la*(i.dist>2.5?.00062:.0012)-(this.locI||0),-.55,.55);this.locI=clamp((this.locI||0)+(Math.abs(i.loc)<1?i.la*dt*3e-6:0),-.03,.03);bk=clamp(angDiff(want,trk)*1.75,-25*DEG,25*DEG);on=true;if(this.ralt<200)bk=clamp(bk,-8*DEG,8*DEG)}
    if(this.ground)bk=0;
    this.cmdBank=(this.cmdBank||0)+clamp(bk-(this.cmdBank||0),-dt*.14,dt*.14);this.fdLat=on;
    // vertical: work out a flight path angle, then the pitch that gives it
    let g=null,pt=null;const altM=m.alt/FT,dA=altM-this.p[1],vs=this.vel[1],S=this.speeds;
    if(this.ver==='VS'||this.ver==='LVL'){const cap=Math.abs(dA)<Math.max(25,Math.abs(vs)*7)&&(dA*vs>=0||Math.abs(dA)<12);if(cap){this.ver='ALT';this.altHold=m.alt;this.altAcq=true}}
    if(this.ver==='VS')g=m.vs/FT/60/V;
    if(this.ver==='LVL'){const e=(m.spd-this.ias)/KN;pt=clamp((this.pitch||0)-e*.012*(1)-(this.accK||0)*.02,-6*DEG,18*DEG);if(dA>0)pt=Math.max(pt,1.5*DEG)}
    if(this.ver==='ALT')g=clamp(((this.altHold/FT)-this.p[1])*.11,-10,10)/V;
    if(this.ver==='GS'&&i){const err=i.h-(i.d)*Math.tan(3*DEG);g=-3*DEG*(this.gs/V)-clamp(err*.0022,-.045,.045);if(this.ralt<50&&this.ap||this.land3){this.land3=1;g=null}}
    if(this.ver==='TO'||this.ver==='GA'){const lim=this.eng.every(e=>e.run)?15:12.5;pt=this.ground&&this.ias<S.vr-2?0:clamp(8*DEG+(this.ias-(S.v2+(this.ver==='GA'?5:15)))*.6*DEG,6*DEG,lim*DEG);if(this.ralt>400&&!this.lat)this.lat='HDG';if(this.ralt>1500&&this.ver==='TO'&&Math.abs(dA)<150)this.ver='ALT',this.altHold=m.alt}
    if(this.land3){ // flare, then hold the centreline
      const want=this.ground?0:-(.75+Math.max(0,this.ralt/FT-1)*.2);if(!this.ground){const e=want-vs-(this.gLoad-1)*7;this.flI=clamp((this.flI||0)+e*dt*.014,-.01,.05);pt=clamp((this.flP??(this.flP=this.pitch))+e*.034+this.flI,1*DEG,8*DEG)}else pt=lerp(this.pitch,-.01,Math.min(1,dt*2));if(this.at&&this.ralt<27)this.atm='RETARD';this.cmdBank=clamp(this.cmdBank,-3*DEG,3*DEG)}
    if(g!=null)pt=(this.pitch||0)+clamp(g-(this.gammaA||0),-.12,.12)*1.15+clamp((g-(this.gammaA||0))*.3,-.02,.02);
    this.fdVer=pt!=null;if(pt!=null){const k=dt*(this.land3?.12:.055);this.cmdPitch=(this.cmdPitch??this.pitch)+clamp(pt-(this.cmdPitch??this.pitch),-k,k);this.cmdPitch=clamp(this.cmdPitch,(this.pitch||0)-.12,(this.pitch||0)+.12)}else this.cmdPitch=this.pitch;
  }
  autothrottle(dt){const S=this.speeds;if(this.atm==='N1'){this.lever[0]=this.lever[1]=Math.min(1,this.lever[0]+dt*.35);if((this.ralt>(this.cfg.low?700:1500)||this.ver==='ALT'&&this.ralt>400)&&!this.ground&&this.ver!=='GA'){this.atm='SPD';this.toga=false}return}
    if(this.atm==='RETARD'){this.lever[0]=this.lever[1]=Math.max(0,this.lever[0]-dt*.35);if(this.ground&&this.gs<30/KN)this.setAT(false);return}
    if(this.ver==='LVL'){const want=this.mcp.alt/FT>this.p[1]?.9:0;this.lever=this.lever.map(l=>l+clamp(want-l,-dt*.12,dt*.12));return}
    const lim=this.assist?Math.max(this.mcp.spd,this.vmin||0):this.mcp.spd,e=lim-this.ias;this.atI=clamp((this.atI??this.lever[0])+e*dt*.012,0,1);const w=clamp(this.atI+e*.022-(this.accK||0)*.05,0,1);this.lever=this.lever.map(l=>clamp(l+clamp(w-l,-dt*.16,dt*.16),0,1))}
  // ---- inner loop: puts the surfaces where they need to be for a wanted bank and pitch. Used by the autopilot and by the beginner controls
  pilot(bk,pt,dt){const V=Math.max(this.tas,45),k=clamp((72/V)**2,.12,1.6),w=this.w,pr=-w[2],qr=w[0];
    this.ail=clamp(((bk-this.bank)*1.9-pr*1.35)*Math.min(1.4,Math.sqrt(k)*1.15),-1,1);
    const e=pt-this.pitch+Math.max(0,1/Math.max(.5,Math.cos(this.bank))-1)*.012,rate=clamp(e*1.1,-.07,.07)-qr+G0/V*Math.tan(this.bank)*Math.sin(this.bank)*Math.cos(this.pitch);
    if(!this.ground)this.eI=clamp((this.eI||0)+rate*dt*2.4*k,-.9,.9);else this.eI=(this.eI||0)*(1-Math.min(1,dt*2));
    this.elv=clamp(rate*3.4*k+this.eI,-1,1);
    if(Math.abs(this.eI)>.04&&!this.ground){const d=Math.sign(this.eI)*dt*.32;this.trim=clamp(this.trim+d,0,15);this.eI-=d*.056/(1.3*.39)}
    if(!this.ground||this.land3){this.rud=this.asym()}}
  // rudder that cancels uneven thrust
  asym(){const V=Math.max(this.tas,20),n=(this.eng[1].T-this.eng[0].T)*AC.engX/(Math.max(.5*this.air.r*V*V,900)*AC.S*AC.b*.0488);this.asy=(this.asy||0)+clamp(n-(this.asy||0),-.03,.03);return clamp(this.asy,-1,1)}
  // beginner controls: the stick asks for a turn or a climb, letting go holds the path with the wings level
  fbw(x,y,r,dt){
    this.sx=(this.sx||0)+clamp(x-(this.sx||0),-dt*3,dt*3);this.sy=(this.sy||0)+clamp(y-(this.sy||0),-dt*2.4,dt*2.4);x=this.sx;y=this.sy;
    const S=this.speeds,low=this.ralt,slow=clamp((this.ias-(this.vs1||110)*1.06)/10,0,1),lim=lerp(8,28,smooth(20,300,low))*DEG;
    if(this.ground){const V=this.ias;this.ail=clamp(-this.bank*2+x*.3,-1,1);const want=y>.15&&V>S.vr-8?clamp(9*DEG*y+2*DEG,0,10*DEG):V>S.vr+14&&this.lever[0]>.6?7*DEG:0;this.hp=null;
      const e=want-this.pitch;this.elv=this.airT>2&&!(this.lever[0]>.6&&y>.15)?clamp(-(this.pitch)*3-this.w[0]*4+y*.1,-.5,.35):clamp((want?clamp(e*1.4,-.05,.05)-this.w[0]:0)*5+(want?.34:-.06),-.3,.85);this.rud=clamp(x*.5+r+this.align()+this.asym(),-1,1);return}
    // path the player wants
    const V=Math.max(this.tas,50);if(this.wantG==null)this.wantG=this.gammaI;
    const off=this.phase==='air'&&this.log.touch==null&&this.airT<14&&y>.2&&low<400&&this.lever[0]>.6,two=this.eng.every(q=>q.run);if(off)this.wantG=Math.max(this.wantG,(two?3.4:1.7)*DEG); // just off the runway: keep the climb the rotation gave, never settle back
    if(Math.abs(y)>.05){this.wantG=clamp(this.wantG+y*dt*(low<120?off&&two?.045:.024:.038),-9*DEG,14*DEG);this.wantG=clamp(this.wantG,this.gammaI-.09,this.gammaI+.09)}
    else if(Math.abs(this.wantG)<.6*DEG&&low>400)this.wantG*=1-Math.min(1,dt);
    let g=this.wantG;const e=this.eng.some(q=>q.run)?1:0;g=Math.min(g,lerp((low<500&&e?.2:-4)*DEG,14*DEG,slow));if(!e)g=Math.min(g,lerp(-7*DEG,-2.2*DEG,slow));if(this.ias>AC.place[this.flapSel]-6)g=Math.max(g,this.wantG+.02);
    // keep a learner off the ground: the closer it is, the gentler the steepest descent, and level flight away from the runway
    const fpmOf=f=>f/60/FT/V;g=Math.max(g,fpmOf(-(620+low*1.05)));const i=this.ilsNow,home=i&&i.al>-9000&&i.al<this.nav.rw.len*U&&Math.abs(i.la)<Math.max(260,-i.al*.16);
    if(!home&&this.airT>12&&e){let c=low;for(const q of[3,6,9]){const a=(this.y+this.vy*q-this.G-Math.max(0,this.L.height(this.x+this.vx*q,this.z+this.vz*q)))*U*FT;c=Math.min(c,a)}if(c<420)g=Math.max(g,lerp(5,-1.5,smooth(120,420,c))*DEG)}
    if(g>this.wantG+.004)this.wantG=Math.min(g,this.wantG+dt*.05);
    // help with the flare: arrest the sink close to the runway
    if(low<55&&this.vel[1]<0&&this.airT>8){const sink=-(1.0+Math.max(0,low/FT)*.17);const gf=Math.max(sink,-4)/V;g=Math.max(g,gf);if(home&&this.lever[0]<.7)g=Math.min(g,-(1.35+Math.max(0,low/FT)*.13)/V);if(low<38&&this.at&&this.atm!=='RETARD'&&this.lever[0]<.7)this.atm='RETARD'}
    const pt=clamp(this.pitch+clamp(g-this.gammaI,-.11,.11)*1.25,-10*DEG,(low<60?8.5:17)*DEG);this.cp=(this.cp??this.pitch)+clamp(pt-(this.cp??this.pitch),-dt*(low<60?.1:.07),dt*(low<60?.1:.07));this.cp=clamp(this.cp,this.pitch-.1,this.pitch+.1);
    const keep=home&&low<300&&i.al<this.nav.rw.len*U*.6&&Math.abs(i.la)<40&&Math.abs(x)<.1?clamp(angDiff(this.nav.h-clamp(i.la*.003,-.1,.1),this.track)*1.3,-7*DEG,7*DEG)*smooth(300,160,low):0; // over the runway lights, hands off means straight down the middle
    this.cb=(this.cb||0)+clamp(x*lim+keep-(this.cb||0),-dt*.3,dt*.3);this.pilot(this.cb,this.cp,dt);this.rud=clamp(this.rud+r*.8+(low<35&&this.airT>8?this.align()*1.1:0),-1,1)}
  // yaw needed to point down the runway we are over
  align(){const n=this.nav;let h=n&&n.h;if(this.ground&&this.airT<2)h=this.L.rwH??h;if(h==null)return 0;const e=angDiff(h,this.h);return Math.abs(e)<.5?clamp(e*3-(-this.w[1])*1.5,-1,1):0}

  // ---- forces and moments
  dyn(dt){
    const A=AC,R=mat(this.q),w=this.w,m=this.mass,at=this.air=atmos(this.p[1]),gx=this.p[0]/U,gz=this.p[2]/U;
    const gh=Math.max(0,this.L.height(gx,gz))*U,agl=this.p[1]-A.gearH-gh,wd=this.windAt(agl),tb=this.turb(agl);this.wind=wd;
    const va=[this.vel[0]-wd[0]-tb.u[0],this.vel[1]-wd[1]-tb.u[1],this.vel[2]-wd[2]-tb.u[2]];
    const bx=R[0]*va[0]+R[3]*va[1]+R[6]*va[2],by=R[1]*va[0]+R[4]*va[1]+R[7]*va[2],bz=R[2]*va[0]+R[5]*va[1]+R[8]*va[2];
    const V=Math.max(1,Math.hypot(bx,by,bz)),al=Math.atan2(-by,Math.max(-bz,.5)),be=Math.asin(clamp(bx/V,-1,1)),Q=.5*at.r*V*V,M=V/at.a;
    this.alpha=al;this.beta=be;this.tas=V;this.mach=M;
    const p=-w[2]+tb.p,qr=w[0],r=-w[1],b2=A.b/(2*V),c2=A.c/(2*V),fi=this.flapPos,F=clamp(V/18,0,1);
    // lift
    const a=al/DEG,aS=tab(A.aS,fi)-this.spoiler*1.5,sg=1/(1+Math.exp(-(a-aS)/.75)),dcl=tab(A.dCL,fi),mc=1/Math.sqrt(1-Math.min(.8,M)**2*.75),sp=this.spoiler;
    const he=clamp(agl/A.b,.02,2),ge=1/(1+Math.pow(16*(he+.09),-2)),geL=1+.07*Math.exp(-agl/7);
    const lin=.0908*(a+1.5)*mc+dcl,CLa=lin*geL,sep=Math.sin(2*al)*1.02+dcl*.35;let CL=lerp(CLa,sep,sg)+5.5*qr*c2+this.elv*-.09-(this.wow>0?1.05*(.3+dcl):.34)*sp*(1-sg*.7);
    if(a<-8)CL=Math.max(CL,-.9);this.sigma=sg;
    // drag
    const CD=.0205+.042*CL*CL*lerp(.45,1,ge)+tab(A.dCD,fi)+.019*this.gearPos+sp*(this.wow>0?.1:.052)+sg*Math.abs(Math.sin(al))*1.1+Math.max(0,M-.79)**2*18+be*be*.6;
    const CY=-.92*be+.19*this.rudA()*.39;
    const ca=Math.cos(al),sa=Math.sin(al),L=Q*A.S*CL*F,D=Q*A.S*CD,Y=Q*A.S*CY;
    // body forces: right, up, back
    let fxb=Y,fyb=L*ca+D*sa,fzb=-L*sa+D*ca,Mx=0,My=0,Mz=0;
    const T0=this.eng[0].T||0,T1=this.eng[1].T||0;fzb-=T0+T1;
    const eT=this.elv*.39,rd=this.rudA()*.39,cmT=-(T0+T1)*A.engY*.62;
    const Cm=.022-1.12*al*(1-.35*sg)-sg*.12+.056*(this.trim-4)+1.3*eT-24*qr*c2-.028*dcl/.8+(sp>.05&&!this.wow?.012*sp:0)-.05*(geL-1)/.07*.55;
    Mx=Q*A.S*A.c*Cm*F+cmT; // nose up
    const drop=sg*this.nz(this.t*.35,51)*.028,Cl=-(.08+.045*Math.max(0,CL))*be-.46*p*b2*(1-.8*sg)+(.08+.2*CL)*r*b2+.056*this.ail*(1-.55*sg)+.012*rd+drop;
    const Cn=.18*be-.03*p*b2*CL-.3*r*b2+.125*rd-.001*this.ail;
    const roll=Q*A.S*A.b*Cl*F,yaw=Q*A.S*A.b*Cn*F+(T0-T1)*A.engX;
    My=-yaw;Mz=-roll;
    // to world
    let FX=R[0]*fxb+R[1]*fyb+R[2]*fzb,FY=R[3]*fxb+R[4]*fyb+R[5]*fzb,FZ=R[6]*fxb+R[7]*fyb+R[8]*fzb;const aeroN=fyb;
    // wheels and anything else that touches
    let load=0,gnd=0;this.scrape=null;const touch=(px,py,pz,k,c,kind)=>{
      const rx=R[0]*px+R[1]*py+R[2]*pz,ry=R[3]*px+R[4]*py+R[5]*pz,rz=R[6]*px+R[7]*py+R[8]*pz;const X=(this.p[0]+rx)/U,Z=(this.p[2]+rz)/U,g=Math.max(0,this.L.height(X,Z)),rwy=this.onRunway(X,Z),pen=(rwy?rwy.elev:g)*U-(this.p[1]+ry);if(pen<=0)return 0;
      const ww=[R[0]*w[0]+R[1]*w[1]+R[2]*w[2],R[3]*w[0]+R[4]*w[1]+R[5]*w[2],R[6]*w[0]+R[7]*w[1]+R[8]*w[2]],vx=this.vel[0]+ww[1]*rz-ww[2]*ry,vy=this.vel[1]+ww[2]*rx-ww[0]*rz,vz=this.vel[2]+ww[0]*ry-ww[1]*rx;
      const N=Math.max(0,k*pen-c*vy*(vy>0?.6:1));if(!N)return 0;let st=kind==='nose'?this.steer():0;const h=this.h+st,fx=Math.sin(h),fz=-Math.cos(h),lx=-fz,lz=fx,vf=vx*fx+vz*fz,vl=vx*lx+vz*lz,wet=this.st.rain>.3?.78:1,off=rwy?1:0;
      let mu,ml;if(kind==='body'){mu=.42;ml=.42;this.scrape=this.scrape||'body'}else{const br=kind==='nose'?0:this.brake*.42*wet;mu=(rwy?.014:.055)+br*(off?1:.7);ml=(kind==='nose'?.55:.75)*wet*(off?1:.7)}
      const fl=-N*ml*clamp(vl/Math.max(Math.abs(vf)*.09,.45),-1,1),ff=-N*mu*clamp(vf/.35,-1,1),ax=fx*ff+lx*fl,az=fz*ff+lz*fl;
      FX+=ax;FY+=N;FZ+=az;const tx=ry*az-rz*N,ty=rz*ax-rx*az,tz=rx*N-ry*ax;Mx+=R[0]*tx+R[3]*ty+R[6]*tz;My+=R[1]*tx+R[4]*ty+R[7]*tz;Mz+=R[2]*tx+R[5]*ty+R[8]*tz;load+=N;return N};
    let nM=0,nN=0;if(agl<18){const gp=this.gearPos;if(gp>.97){nM=touch(-A.mainX,-A.gearH-.35,A.mainZ,8.4e5,1.25e5,'main');nM+=touch(A.mainX,-A.gearH-.35,A.mainZ,8.4e5,1.25e5,'main');nN=touch(0,-A.gearH-.22,A.noseZ,2.1e5,6e4,'nose')}
      const tl=touch(0,-A.gearH+2.33,13,1.2e6,1.5e5,'body'),pod=touch(-A.engX,-A.gearH+.72,-1.6,1.2e6,1.5e5,'body')+touch(A.engX,-A.gearH+.72,-1.6,1.2e6,1.5e5,'body'),bl=touch(0,-2,-13,1e6,1.4e5,'body')+touch(0,-2.1,6,1e6,1.4e5,'body');
      if(tl)this.scrape='tail';else if(pod)this.scrape='engine';if(bl)this.scrape='belly';gnd=nM+(gp>.97?0:tl+pod+bl)}
    this.wow=nM+gnd>1e4?1:0;this.noseN=nN;
    // integrate
    const ax=FX/m,ay=FY/m-G0,az=FZ/m;this.gLoad+=(((FY/m)*R[4]+(FX/m)*R[1]+(FZ/m)*R[7])/G0-this.gLoad)*Math.min(1,dt*14);this.ax=ax*Math.sin(this.h||0)-az*Math.cos(this.h||0);
    this.vel[0]+=ax*dt;this.vel[1]+=ay*dt;this.vel[2]+=az*dt;for(let i=0;i<3;i++)this.p[i]+=this.vel[i]*dt;
    const Ix=A.Iyy,Iy=A.Izz,Iz=A.Ixx;w[0]+=(Mx-(Iz-Iy)*w[1]*w[2])/Ix*dt;w[1]+=(My-(Ix-Iz)*w[2]*w[0])/Iy*dt;w[2]+=(Mz-(Iy-Ix)*w[0]*w[1])/Iz*dt;
    const dq=qMul(this.q,[w[0]*dt/2,w[1]*dt/2,w[2]*dt/2,0]);let l=0;for(let i=0;i<4;i++){this.q[i]+=dq[i];l+=this.q[i]**2}l=Math.sqrt(l);for(let i=0;i<4;i++)this.q[i]/=l;
    if(this.wow&&Math.hypot(this.vel[0],this.vel[2])<.12&&this.lever[0]<.25){this.vel[0]*=.9;this.vel[2]*=.9;w[1]*=.9}
  }
  rudA(){return clamp(this.rud+(this.yd||0),-1,1)*(this.ias>160?clamp(160/this.ias,.3,1)**1.5:1)}
  steer(){const v=this.gs||0;return clamp(this.tiller+(this.assist?this.align()*.5:0),-1,1)*lerp(.9,.09,smooth(4,22,v))+clamp(this.rud,-1,1)*.06}
  turb(agl){const k=(this.cfg.turb||0)*(this.ground?.25:1)+(this.cellT||0),t=this.t,n=this.nz,o=this._tb||(this._tb={u:[0,0,0],p:0});if(k<.01){o.u[0]=o.u[1]=o.u[2]=o.p=0;return o}const s=k*3.4;
    o.u[0]=s*(n(t*.55,11)+.5*n(t*1.7,12));o.u[2]=s*(n(t*.55,21)+.5*n(t*1.7,22));o.u[1]=s*.95*smooth(0,40,agl)*(n(t*.6,31)+.6*n(t*2.1,32))+(this.cellD||0);o.p=k*.09*smooth(0,20,agl)*(n(t*.9,41)+.6*n(t*2.6,42));return o}
  onRunway(X,Z){const L=this.L;for(const w of L.strips?[L.dest,L.start,...L.strips]:[L.dest,L.start]){const[a,l]=L.rw(w,X,Z);if(Math.abs(a)<w.len/2+30&&Math.abs(l)<w.wid/2+1.5)return w}return null}

  // ---- values for the instruments and the rest of the game
  publish(dt){
    const R=mat(this.q);this.h=Math.atan2(-R[2],R[8]);if(!isFinite(this.h))this.h=0;this.pitch=Math.asin(clamp(-R[5],-1,1));this.bank=Math.atan2(-R[3],R[4]);
    this.x=this.p[0]/U;this.y=this.p[1]/U;this.z=this.p[2]/U;this.vx=this.vel[0]/U;this.vy=this.vel[1]/U;this.vz=this.vel[2]/U;const gs=Math.hypot(this.vel[0],this.vel[2]);this.gs=gs;
    const at=this.air||(this.air=atmos(this.p[1]));if(this.tas==null)this.tas=gs;const gh=Math.max(0,this.L.height(this.x,this.z)),rwy=this.onRunway(this.x,this.z);this.agl=(this.p[1]-(rwy?rwy.elev:gh)*U)/U-this.G;this.ralt=Math.max(0,this.agl*U*FT-(this.pitch>0?0:0));
    const cas=casOf(this.tas,at)*KN,old=this.ias??cas;this.ias=old+(cas-old)*Math.min(1,dt*5);const acc=(cas-(this.cas0??cas))/Math.max(dt,1e-3);this.cas0=cas;this.accK=(this.accK||0)+(acc-(this.accK||0))*Math.min(1,dt*1.6);
    this.v=this.tas/U;this.alt=this.p[1]*FT-AC.gearH*FT;this.vsFpm=(this.vsFpm??this.vel[1]*FT*60)+(this.vel[1]*FT*60-(this.vsFpm??0))*Math.min(1,dt*4);this.gammaI=Math.atan2(this.vel[1],Math.max(gs,20));this.gammaA=this.gammaI;
    const w=this.wind||[0,0,0];this.windX=w[0]/U;this.windZ=w[2]/U;this.track=Math.atan2(this.vel[0],-this.vel[2]);
    // slowest safe speed for this weight, flap and load
    const fi=this.flapPos,CLm=.0908*(tab(AC.aS,fi)+1.5)*.965+tab(AC.dCL,fi),n=Math.max(1,this.gLoad);this.vs1=Math.sqrt(2*this.mass*G0/(1.225*AC.S*CLm))*KN;this.vshake=this.vs1*1.075*Math.sqrt(n);this.vmin=this.vs1*1.17;this.vmax=Math.min(AC.place[Math.max(this.flapSel,Math.ceil(this.flapPos-.05))],this.gearPos>0.05||this.gearSel?270:340);
  }
  checks(inp,dt){
    const L=this.L,A=AC;if(!isFinite(this.p[0]+this.p[1]+this.q[0])){this.crash('Lost control');return}
    // weather cells
    let ct=0,cd=0;L.cells.forEach((c,i)=>{const d=Math.hypot(this.x-c.x,this.z-c.z),g=RA.cellGlow(c,this.t),was=this.cellPrev[i];this.cellPrev[i]=g;if(was>.8&&g===0)this.ev('bolt',{i,d});if(d<900){const k=1-d/900;ct+=k*.55;cd-=k*k*6*smooth(20,250,this.agl)*(d<350?1:-.25)}});this.cellT=Math.min(1.2,ct);this.cellD=cd;
    const sigK=this.sigma>.12?this.sigma:0;this.shake=Math.max((this.cfg.turb||0)*.35+this.cellT*.5,sigK*1.1,this.ground&&!this.onRunway(this.x,this.z)&&this.gs>4?.7:0,this.shake-dt*1.6,this.ground?Math.min(.16,this.gs*.0022):0,this.spoiler>.2&&!this.ground?.2:0);
    this.shaker=!this.ground&&this.ias<this.vshake&&this.airT>2;this.stall=!this.ground&&this.sigma>.5;
    const air=!this.wow;if(air){this.airT+=dt;this.offT=(this.offT||0)+dt}else this.offT=0;
    this.wasAir=false;
    if(this.ground&&air&&this.offT>.25){this.ground=false;const first=this.phase==='roll';this.phase='air';if(first){this.airT=0;this.ev('liftoff',{ias:this.ias});this.rot=null}this.vTouch=null}
    if(!air)this.vsHit=Math.max(this.vsHit||0,0);else this.vsPre=-this.vel[1]*FT*60;
    if(!this.ground&&!air){this.ground=true;this.wasAir=true;this.touchdown()}
    if(this.over)return;
    // contact with things that should not touch
    if(this.scrape&&!this.log[this.scrape]){this.log[this.scrape]=true;this.ev('scrape',{what:this.scrape});this.hull=Math.max(20,this.hull-25)}
    if(this.wow){const gh=L.height(this.x,this.z);if(gh<-.3&&!this.onRunway(this.x,this.z)){this.water();return}if(Math.abs(this.bank)>32*DEG||this.pitch<-14*DEG){this.crash('Lost control on the ground');return}
      const s=Math.hypot(L.height(this.x+12,this.z)-L.height(this.x-12,this.z),L.height(this.x,this.z+12)-L.height(this.x,this.z-12))/24;if(s>.2&&this.gs>20){this.crash('Flew into the hillside');return}}
    if(!this.wow&&this.agl<-2.5){if(L.height(this.x,this.z)<.3)this.water();else this.crash('Hit the ground');return}
    for(const b of L.near?L.near(this.x,this.z):L.buildings)if(this.y-1<b[4]&&Math.abs(this.x-b[0])<b[2]+4&&Math.abs(this.z-b[1])<b[3]+4){this.crash('Hit a building');return}
    for(const m of L.masts)if(Math.hypot(this.x-m.x,this.z-m.z)<9&&this.y<m.y+m.h){this.crash('Hit a mast');return}
    if(Math.abs(this.x)>L.HALF*1.6||Math.abs(this.z)>L.HALF*1.6){if(!this.warn.edge){this.warn.edge=1;this.ev('note',{id:'edge'})}}
    // overspeeds
    const ov=this.ias>this.vmax+3;this.overspeed=ov;if(ov&&this.flapPos>.5)this.flapOver=(this.flapOver||0)+dt;
    if(!this.ground)this.log.maxBank=Math.max(this.log.maxBank,Math.abs(this.bank)/DEG);this.gMax=Math.max(this.gMax,this.gLoad);
    // stopped after landing
    if(this.phase==='rollout'&&this.gs<1.2&&!this.over){this.stopT=(this.stopT||0)+dt;if(this.stopT>1.2)this.finish()}else this.stopT=0;
    if(this.phase==='rollout'&&this.lever[0]>.6&&this.ias>60){this.phase='air';this.ev('touchgo');this.spdbrk=0}
    this.gates()
  }
  gates(){const g=this.L.gates;while(this.next<g.length){const q=g[this.next],dx=this.x-q.x,dz=this.z-q.z,al=dx*Math.sin(q.h)-dz*Math.cos(q.h);if(al<0||Math.hypot(dx,dz)>900)return;const la=dx*Math.cos(q.h)+dz*Math.sin(q.h),d=Math.hypot(la,this.y-q.y),hit=d<q.r+4;if(hit)this.hits++;this.gateLog.push(hit?1:0);this.ev('gate',{i:this.next,hit,leg:q.leg});this.next++}}
  touchdown(){
    const L=this.L,rate=Math.round(Math.max(0,this.vsPre||0)),rw=this.onRunway(this.x,this.z),bk=Math.abs(this.bank)/DEG,pt=this.pitch/DEG;if(this.airT<8&&this.lever[0]>.4&&rate<500&&bk<8){this.phase='roll';return} // a skip during take-off
    this.shake=Math.min(1,.15+rate/900);
    if(rate>1900||bk>24||pt<-7){if(!rw&&L.height(this.x,this.z)<.3)this.water();else this.crash(rate>1900?'Hit the ground too hard':bk>24?'Dragged a wing':'Nose first into the ground');return}
    if(this.gearPos<.97&&!this.log.gearup){this.log.gearup=true;this.ev('scrape',{what:'gearup'})}
    if(this.log.touch&&this.t-this.log.touch.t<9){this.log.bounces++;this.log.touch.rate=Math.max(this.log.touch.rate,rate);this.ev('bounce',{rate});this.phase='rollout';return}
    const n=this.nav,i=this.ils();let end=null;if(rw){const[a]=L.rw(rw,this.x,this.z),dir=Math.cos(this.h-rw.h)>0?1:-1;end=(rw.len/2+a*dir)*U}
    this.log.touch={t:this.t,rate,rw:rw===L.dest?'dest':rw?'start':null,dist:end,centre:rw?L.rw(rw,this.x,this.z)[1]*U:null,ias:this.ias,vref:this.flap===40?this.speeds.ref40:this.flap===30?this.speeds.ref30:this.speeds.ref15,pitch:pt,bank:this.bank/DEG,flap:this.flap,drift:angDiff(this.track,this.h)/DEG,crab:n?angDiff(this.h,n.h)/DEG:0,wrong:n&&rw&&rw!==n.rw&&(rw.x!==n.rw.x||rw.z!==n.rw.z)};
    this.fpm=rate;this.landT=this.t;this.phase='rollout';this.bush=!rw;this.hull=Math.max(20,this.hull-(rate>600?(rate-600)/18:0));this.ev('touch',{fpm:rate,rw:!!rw})
  }
  water(){const r=Math.max(this.vsPre||0,-this.vsFpm);if(r<750&&Math.abs(this.bank)<9*DEG&&this.pitch>1*DEG&&this.ias<178&&!this.eng.some(e=>e.run)){this.over=true;this.phase='done';this.result='ditched';this.fpm=Math.round(r);this.ap=this.at=false;this.ev('ditch')}else this.crash('Went into the water')}
  crash(why){if(this.over)return;this.over=true;this.phase='done';this.result='crash';this.why=why;this.hull=0;this.ap=this.at=false;this.ev('crash',{why})}
  finish(){this.over=true;this.phase='done';this.result=this.log.touch?'landed':'stopped';this.ev('finish')}
}

// ---------------------------------------------------------------- the co-pilot: knows what comes next, prompts a learner, and can fly the whole thing
// need(kind, value) says what the aircraft should have now. In a lesson the player is asked first and the co-pilot steps in after a while.
class Crew{
  constructor(s,o={}){Object.assign(this,{s,auto:!!o.auto,lesson:s.assist,begin:o.begin||'full',task:null,wait:0,said:{},stage:'',helped:0,did:0})}
  // miles still to fly to the runway, following the drawn route
  togo(){const s=this.s,g=s.L.route||[],i=s.ilsNow;let k=this.k||0;while(k<g.length){const q=g[k],al=(s.x-q.x)*Math.sin(q.h)-(s.z-q.z)*Math.cos(q.h);if(al<0)break;if(Math.hypot(s.x-q.x,s.z-q.z)>(this.round?2000:900)){const w=g[k+1];if(!w||q.leg==='final'||Math.hypot(s.x-w.x,s.z-w.z)>Math.hypot(q.x-w.x,q.z-w.z)*1.7+500)break}k++}this.k=k;if(k>=g.length)return i?Math.max(0,i.dist):0;let d=Math.hypot(g[k].x-s.x,g[k].z-s.z);for(let j=k;j<g.length-1;j++)d+=Math.hypot(g[j+1].x-g[j].x,g[j+1].z-g[j].z);const e=g[g.length-1],n=s.nav;return(d*U+Math.max(0,(n.tx-e.x*U)*n.fx+(n.tz-e.z*U)*n.fz))/NM}
  plan(){ // the target for speed, flaps and wheels at this point of the flight
    const s=this.s,S=s.speeds,d=this.togo(),up=s.airT>0,g=(s.L.route||[])[this.k],fin=!g||g.leg==='final',base=g&&(g.leg==='base');
    if(s.ground&&s.phase==='roll')return{spd:Math.round(S.v2+10),flap:3,gear:1,d};
    if(s.phase==='rollout')return{spd:0,flap:s.flapSel,gear:1,d};
    if(!s.ground&&!s.eng.some(e=>e.run)){const slack=s.ralt-d*330;return{spd:Math.round(d>3?S.f5+20:S.f15),flap:d>5?1:d>3.2?3:d<1.9||slack>250?5:3,gear:d<2||s.ralt<700||slack>500&&d<4?1:0,d}} // gliding: everything that drags comes late
    if(!s.ground&&s.toga&&s.ver==='GA'&&!this.round)return{spd:Math.round(S.v2+15),flap:5,gear:0,d};const short=this.begin==='circuit';
    if(d<4.6&&(fin||base))return{spd:Math.round(S.ref30+5),flap:7,gear:1,d};if(d<6.4&&(fin||base||short&&d<6))return{spd:Math.round(S.f15+(this.lesson&&g&&g.leg!=='final'?9:0)),flap:5,gear:1,d};if(d<8.2||short&&s.alt-s.nav.elev*1>400)return{spd:Math.round(S.f5+4),flap:3,gear:s.gearSel&&s.airT>30&&d<6.4?1:0,d};if(d<10.5)return{spd:Math.round(S.f1),flap:s.airT>100?1:Math.min(s.flapSel,3),gear:0,d};
    if(s.ralt<(short?500:900))return{spd:Math.round(S.v2+15),flap:3,gear:0,d};return{spd:Math.round(S.up+5),flap:s.ias>S.f1-4?0:s.ias>S.f5-4?1:3,gear:0,d}}
  // past the runway, or beside it with no room left to line up
  missed(){const s=this.s,i=s.ilsNow,g=(s.L.route||[])[this.k];if(!i||s.ground||s.phase==='rollout'||g&&g.leg!=='final')return false;return i.al>200&&s.ralt>150||i.al>s.nav.rw.len*U||i.al>-2*NM&&s.ralt>300&&(Math.abs(i.la)>700||Math.abs(angDiff(s.track,s.nav.h))>70*DEG||i.h>i.d*Math.tan(3*DEG)+450)}
  // draw a new path from here: round the airfield on the side with the lower ground, and back in to land
  rejoin(){
    const s=this.s,L=s.L,r=s.nav.rw,i=s.ilsNow,g=[],R=1.3*NM/U,al=(s.x-r.x)*r.fx+(s.z-r.z)*r.fz,x0=-r.len/2-4.4*NM/U,x1=Math.max(r.len/2+1.9*NM/U,al+.6*NM/U),at=(a,l,y)=>({x:r.x+r.fx*a+r.rx*l,z:r.z+r.fz*a+r.rz*l,y}),P=r.elev+2000/FT/U,push=(a,l,h,leg,y=P)=>{const q=at(a,l,y);if(leg!=='final')q.y=Math.max(q.y,L.peak(q.x,q.z,500)+70);g.push(Object.assign(q,{h,leg,r:50}))};
    if(!(al<x0-1.5*NM/U)){
      const top=k=>{let m=0;for(let j=0;j<=8;j++){const q=at(lerp(x1,x0,j/8),k*2*R);m=Math.max(m,L.peak(q.x,q.z,500))}return m},side=top(1)<top(-1)-40?1:-1;
      for(let d=0;d<=180;d+=30){const t=d*DEG;push(x1+Math.sin(t)*R,side*(1-Math.cos(t))*R,r.h+side*t,'turn')}
      const n=Math.max(2,Math.round((x1-x0)*U/NM/2.5));for(let j=1;j<n;j++)push(lerp(x1,x0,j/n),side*2*R,r.h+Math.PI,'downwind');
      for(let d=0;d<180;d+=30){const t=d*DEG;push(x0-Math.sin(t)*R,side*(1+Math.cos(t))*R,r.h+Math.PI+side*t,'base')}}
    for(const nm of[4.1,3,2,1.1,.5])push(-(r.len/2-145)-nm*NM/U,0,r.h,'final',r.elev+(nm*NM*Math.tan(3*DEG)+AC.gearH)/U);
    L.route=g;this.k=0;this.round=(this.round||0)+1;s.lat='HDG';s.ver='VS';s.locArm=s.gsArm=false;s.land3=0;s.ev('round')}
  steer(){ // where the route goes, for the autopilot
    if(this.missed()||this.s.ver==='GA'&&this.s.toga&&!this.s.ground)this.rejoin();
    const s=this.s,g=(s.L.route||[])[this.k],m=s.mcp;if(s.ground)return;
    if(!g||g.leg==='final'&&s.ilsNow&&Math.abs(s.ilsNow.la)<900){if(s.lat!=='LOC'&&!s.locArm){s.locArm=true}if(s.ver!=='GS'&&!s.gsArm)s.gsArm=true}
    if(s.lat!=='LOC'&&g){s.lat='HDG';const R=s.L.route,o=this.k?R[this.k-1]:null;let b; // aim at a point a little way ahead along the route
      if(o){const dx=g.x-o.x,dz=g.z-o.z,l=Math.hypot(dx,dz)||1;let a=((s.x-o.x)*dx+(s.z-o.z)*dz)/l+520,j=this.k,p=o,q=g,len=l;while(a>len&&R[j+1]){a-=len;p=R[j];q=R[++j];len=Math.hypot(q.x-p.x,q.z-p.z)||1}b=Math.atan2(lerp(p.x,q.x,a/len)-s.x,-(lerp(p.z,q.z,a/len)-s.z))}else b=Math.atan2(g.x-s.x,-(g.z-s.z));
      m.hdg=((b-angDiff(s.track,s.h))/DEG+360)%360}
    if(s.ver!=='GS'&&s.ver!=='TO'&&g){const ty=g.y*U,D=Math.max(150,Math.hypot(g.x-s.x,g.z-s.z)*U),vs=clamp((ty-s.p[1])/D*s.gs*FT*60,-1500,s.ias<s.speeds.v2+8&&s.flapPos<4?600:2600);s.ver='VS';let hi=0;if(this.round&&!this.k)for(let j=1;j<=7;j++)hi=Math.max(hi,s.L.peak(s.x+Math.sin(s.track)*j*550,s.z-Math.cos(s.track)*j*550,260));m.vs=this.round&&!this.k&&hi*U+140>s.p[1]?2600:vs;m.alt=m.vs>0?s.alt+3000:Math.max(0,s.alt-3000)}}
  step(dt){
    const s=this.s;s.coHands=this.auto;if(s.over)return;if(this.begin==='basics'){this.task=null;this.next=null;this.d=99;s.mcp.spd=Math.round(s.speeds.up+5);if(!s.at&&s.ralt>200)s.setAT(true);if(this.auto&&s.ap&&s.ver==='VS'&&Math.abs(s.mcp.vs)<100){s.ver='ALT';s.altHold=s.alt}return}const p=this.p=this.plan();this.d=p.d;
    if(this.auto){
      if(s.ground&&s.phase==='roll'){s.park=false;if(s.t>2.5&&!s.toga)s.pressTOGA()}
      if(!s.ground&&s.ralt>60&&!s.ap){s.L.loose=true;s.engage(true)}
      if(s.ap&&s.ralt>400&&(s.ver==='TO'||s.ver===''))s.ver='VS';
      if(s.ground&&s.phase==='roll'&&s.toga&&s.ias>=s.speeds.vr-1){s.land3=0}
      if(this.round&&!s.ground&&s.atm==='N1'&&s.vsFpm>300&&s.ias>s.speeds.v2+12){s.atm='SPD';s.mcp.spd=Math.round(s.ias)}
      if(s.ap)this.steer()}
    if(this.auto||this.lesson){
      let want=!s.ground||s.phase==='roll'?p.spd:s.mcp.spd;if(!s.ground)want=Math.max(want,Math.round(manoeuvre(s.mass,AC.flaps[Math.min(s.flapSel,Math.ceil(s.flapPos))])-(s.flapSel>=5?0:4)));if(s.atm!=='N1'&&s.atm!=='RETARD'||s.ralt>900)s.mcp.spd+=clamp(want-s.mcp.spd,-dt*6,dt*6);
      if(!s.ground&&!s.at&&s.ralt>150&&(this.auto||!this.said.at)&&s.eng.some(e=>e.run)){s.setAT(true);this.said.at=1}
      // flaps and wheels: only when the speed allows it
      const SQ=[0,1,3,5,7],nf=s.flapSel<p.flap?SQ.find(q=>q>s.flapSel):s.flapSel>p.flap?[...SQ].reverse().find(q=>q<s.flapSel):null,ok=nf!=null&&(nf<s.flapSel?s.ias>manoeuvre(s.mass,AC.flaps[nf])-12:s.ias<AC.place[nf]-3)&&Math.abs(s.flapPos-s.flapSel)<.6&&!s.ground;
      const gu=!s.ground&&s.gearSel&&!p.gear&&s.vsFpm>200&&s.ralt>40,gd=!s.ground&&!s.gearSel&&p.gear&&s.ias<265;
      const todo=gu?'gearup':gd?'geardown':ok?(nf<s.flapSel?'flapup':'flapdown'):null;
      if(!s.ground&&s.flapSel>0&&s.ias>AC.place[s.flapSel]-1&&Math.abs(s.flapPos-s.flapSel)<.6&&(!this.relT||s.t-this.relT>3)){this.relT=s.t;s.setFlap([...SQ].reverse().find(q=>q<s.flapSel));this.task=null;s.ev('helped',{what:'flapfast'});return} // too fast for this setting: ease them in before they are damaged
      if(todo!==this.task){this.task=todo;this.wait=0}
      if(todo){this.wait+=dt;const lim=this.auto?1.2:s.ralt<1200&&todo!=='gearup'?9:16;if(this.wait>lim){if(!this.auto){this.helped++;s.ev('helped',{what:todo})}todo==='gearup'?s.setGear(0):todo==='geardown'?s.setGear(1):s.setFlap(nf);this.task=null}}
      this.next=nf}
  }
}
const rwNum=h=>String(Math.round(((h/DEG+360)%360)/10)||36).padStart(2,'0');

// ---------------------------------------------------------------- places, weather and where a flight begins
const PLACES=[
 {id:'lagos',terrain:'lagoon',name:'Lagos coast',from:'Lagos',to:'Lagos',code:['LOS','LOS'],seed:311,real:'lagos',rw:[['DNMM','18R'],['DNMM','18L']],loop:-1,out:3,note:'Murtala Muhammed airport, the city, the lagoon and the sea, from a real map.'},
 {id:'kano',terrain:'savanna',name:'Kano savanna',from:'Kano',to:'Kano',code:['KAN','KAN'],seed:327,real:'kano',rw:[['DNKN','06'],['DNKN','06']],loop:-1,out:3,note:'Mallam Aminu Kano airport, the old city and the dry plains round it. Often hazy.'},
 {id:'jos',terrain:'plateau',name:'Jos plateau',from:'Jos',to:'Jos',code:['JOS','JOS'],seed:344,real:'jos',rw:[['DNJO','10'],['DNJO','10']],loop:-1,out:3,note:'Yakubu Gowon airport, 4,200 feet up, with the real hills of the plateau around it.'},
 {id:'zanzibar',terrain:'islands',name:'Zanzibar islands',from:'Dar es Salaam',to:'Zanzibar',code:['DAR','ZNZ'],seed:352,real:'zanzibar',rw:[['HTDA','05'],['HTZA','36']],note:'Out of Dar es Salaam, across the channel, to the runway on Zanzibar.'},
 {id:'kili',terrain:'kili',name:'Kilimanjaro',from:'Kilimanjaro',to:'Kilimanjaro',code:['JRO','JRO'],seed:363,real:'kili',rw:[['HTKJ','09'],['HTKJ','09']],loop:-1,out:3,note:'Kilimanjaro airport, with the mountain on one side and Mount Meru on the other.'},
 {id:'cape',terrain:'cape',name:'The Cape',from:'Cape Town',to:'Cape Town',code:['CPT','CPT'],seed:378,real:'cape',rw:[['FACT','01'],['FACT','01']],loop:-1,out:3,note:'Cape Town airport, False Bay and Table Mountain. Often windy.'}];
const WEATHER=[
 {id:'calm',name:'Calm morning',look:'morning',wind:4,gust:0,turb:.02,off:20,note:'Light wind, clear air.'},
 {id:'cross',name:'Windy day',look:'dawn',wind:18,gust:8,turb:.22,off:60,note:'18 knots gusting 26, across the runway.'},
 {id:'fog',name:'Low cloud',look:'gale',wind:6,gust:0,turb:.04,off:30,layer:[260,1900],vis:4200,note:'Cloud base 260 feet. You land on instruments.'},
 {id:'haze',name:'Harmattan haze',look:'dust',wind:9,gust:3,turb:.1,off:25,vis:3500,note:'Dust in the air. About 3 kilometres to see through.'},
 {id:'night',name:'Clear night',look:'night',wind:5,gust:0,turb:.03,off:15,note:'Runway lights, stars and a quiet radio.'},
 {id:'storm',name:'Thunderstorms',look:'storm',wind:20,gust:12,turb:.42,off:40,cells:4,rain:.75,note:'Rain, lightning, windshear. For pilots who want work.'}];
const BEGIN=[{id:'basics',name:'First lesson',note:'Already in the air. Learn to climb, descend and turn, one step at a time.',lesson:true},{id:'full',name:'Whole flight',note:'Take off, fly across and land at the other airfield.'},{id:'final',name:'Landing',note:'Start in the air, lined up 8 miles from the runway.'},{id:'circuit',name:'Once round and land',note:'Take off, fly a loop and land where you started.'}];
function simStage(c){const p=PLACES.find(a=>a.id===c.place)||PLACES[0],w=WEATHER.find(a=>a.id===c.weather)||WEATHER[0];
  return{id:'sim-'+p.id+'-'+w.id,sim:true,name:p.name,from:p.from,to:p.to,code:p.code,time:{morning:'06:40',dawn:'08:10',night:'22:30',storm:'16:20',gale:'11:00',dust:'14:15'}[w.look],seed:p.seed,terrain:p.terrain,real:p.real,rwy:p.rw,loop:p.loop,out:p.out,look:w.look,len:14000,gates:7,amp:200,alt:[300,460],freq:1,dhx:900,dhd:.16,size:28672,rwLen:1500,rwWid:23,wind:[0,0],gust:0,turb:0,cells:w.cells||0,rain:w.rain||0,layer:w.layer,vis:w.vis,wx:w,place:p,risk:w.note,brief:p.note}}
// where to put the aircraft and which path to draw for a learner
function setup(land,c){
  const st=land.st,w=st.wx,A=land.start,D=land.dest,circuit=c.begin==='circuit',rw=circuit?A:D,mass=c.mass||63000,S=speeds(mass),at=(r,al,la,y)=>({x:r.x+r.fx*al+r.rx*la,z:r.z+r.fz*al+r.rz*la,y});
  const ref=(circuit||c.begin==='full')?A:D,cross=c.crossSide??1,wind={dir:Math.round(((ref.h/DEG+cross*w.off)%360+360)%360),kt:w.wind,gust:w.gust},g=[],tan=Math.tan(3*DEG);
  const push=(q,h,leg,r=58)=>g.push({x:q.x,z:q.z,y:q.y,h,leg,r});const y=ft=>ft/FT/U;
  const fin=(r,list)=>list.forEach(nm=>{const d=nm*NM/U,q=at(r,-(r.len/2-145)-d,0,r.elev+d*tan+AC.gearH/U);push(q,r.h,'final',nm<1.5?26:nm<3?34:46)});
  const safe=(q,m)=>Math.max(q.y,land.peak(q.x,q.z,500)+m);
  if(c.begin==='full'||circuit){[1.1,2.6].forEach((nm,i)=>{const q=at(A,Math.min(A.len/2,1500-A.len/2)-600+nm*NM/U,0,A.elev+y([900,2000][i]));q.y=safe(q,60);push(q,A.h,'climb')})}
  if(c.begin==='full'&&st.loop){ // take off, a wide turn, back past the airport on the other side of town, another turn, and in to land on the other runway
    const e=st.loop,R=1.7*NM/U,O=st.out*NM/U,P=A.elev+y(2500);const p1=at(A,A.len/2+O,0,P),p2=at(D,-(D.len/2-145)-6.6*NM/U,0,P),c1={x:p1.x+A.rx*e*R,z:p1.z+A.rz*e*R},c2={x:p2.x+D.rx*e*R,z:p2.z+D.rz*e*R},th=Math.atan2(c2.x-c1.x,-(c2.z-c1.z)),q=(x,z,h,leg,r=64)=>{const v={x,z,y:P};v.y=safe(v,60);push(v,h,leg,r)};
    const arc=(c0,h0,h1,leg,last)=>{let t=((h1-h0)*e%(2*Math.PI)+2*Math.PI)%(2*Math.PI);const n=Math.max(1,Math.round(t/(30*DEG)));for(let i=0;i<=n-(last?0:0);i++){const h=h0+e*t*i/n;q(c0.x-Math.cos(h)*e*R,c0.z-Math.sin(h)*e*R,h,i||leg!=='turn'?leg:'climb')}};
    arc(c1,A.h,th,'turn');const u=[Math.sin(th),-Math.cos(th)],L_=Math.hypot(c2.x-c1.x,c2.z-c1.z),n=Math.max(2,Math.round(L_*U/NM/2.4));for(let i=1;i<n;i++)q(c1.x-Math.cos(th)*e*R+u[0]*L_*i/n,c1.z-Math.sin(th)*e*R+u[1]*L_*i/n,th,'downwind');arc(c2,th,D.h,'base');fin(D,[5.6,4,2.6,1.4,.6])}
  else if(c.begin==='full'){const a=g[1],top=D.elev+y(2600);[.33,.66].forEach(k=>{const f=at(D,-(D.len/2-145)-7*NM/U,0,top),q={x:lerp(a.x,f.x,k),z:lerp(a.z,f.z,k),y:top+y(200)};q.y=safe(q,120);push(q,Math.atan2(f.x-a.x,-(f.z-a.z)),'cruise',64)});fin(D,[5.6,4,2.6,1.4,.6])}
  if(circuit){ // a left-hand racetrack: straight out, a half circle, back past the runway, another half circle, then in to land
    const R=1.3*NM/U,x1=A.len/2+1.9*NM/U,x0=-A.len/2-3.3*NM/U,P=A.elev+y(1500);g.pop();const c1=(al,la,h,leg,r=64)=>{const q=at(A,al,la,P);q.y=safe(q,60);push(q,h,leg,r)};
    for(let d=0;d<=180;d+=30){const t=d*DEG;c1(x1+Math.sin(t)*R,-(1-Math.cos(t))*R,A.h-t,d?'turn':'climb')}for(const k of[.36,.7])c1(lerp(x1,x0,k),-2*R,A.h+Math.PI,'downwind');
    for(let d=0;d<180;d+=30){const t=d*DEG;c1(x0-Math.sin(t)*R,-(1+Math.cos(t))*R,A.h+Math.PI-t,'base')}fin(A,[3.1,2,1.1,.5])}
  if(c.begin==='final'||c.begin==='glide')fin(D,c.nm&&c.nm<6?[3,1.8,.7]:[6,4.4,3,1.8,.7]);
  const start={};if(c.begin==='final'){const near=c.nm&&c.nm<6,d=(c.nm||8)*NM/U,q=at(D,-(D.len/2-145)-d,c.assist||near?0:-220,near?D.elev+d*tan+AC.gearH/U:D.elev+y(2400));q.y=safe(q,near?25:80);Object.assign(start,q,{h:D.h,kt:Math.round(near?S.f15:S.f5),flap:near?5:3,gear:near?1:0,pitch:near?.05:.09,gamma:near?-3*DEG:0})}
  else if(c.begin==='glide'){const q=at(D,-(D.len/2-145)-7*NM/U,0,D.elev+y(3500));q.y=safe(q,80);Object.assign(start,q,{h:D.h,kt:Math.round(S.up+6),flap:0,gear:0,pitch:.03,gamma:-2*DEG})}
  else if(c.begin==='basics'){const q=at(A,A.len/2+1500,0,0);q.y=Math.max(A.elev+y(3000),land.peak(q.x,q.z,2600)+230);Object.assign(start,q,{h:A.h,kt:Math.round(S.up),flap:0,gear:0,pitch:.1})}
  else{const q=at(A,-A.len/2+60,0,0);Object.assign(start,q,{h:A.h,kt:0,ground:true,flap:3,gear:1})}
  land.route=g;land.gates=c.assist&&c.begin!=='glide'?g:[];land.rwH=A.h;
  return{assist:!!c.assist,low:circuit,start,mass,wind,turb:w.turb,dead:c.begin==='glide',failures:c.fail&&c.fail!=='none'?{engine:c.fail,side:1}:{},rw};
}
Object.assign(RA,{Jet,Crew,AC,jetSpeeds:speeds,manoeuvre,vref,PLACES,WEATHER,BEGIN,simStage,simSetup:setup,rwNum,JU:{U,KN,FT,NM}});
})(typeof window!=='undefined'?window:globalThis);
