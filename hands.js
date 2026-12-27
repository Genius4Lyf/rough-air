// Rough Air: the small live pictures along the bottom of the simulator. The captain's hands on the control wheel and the thrust levers,
// and the co-pilot, who shows what to do next. Each is a tiny scene of its own, drawn into its frame after the main picture.
(function(){
const RA=window.RA,T=THREE,{merge,at,clamp,lerp}=RA,V=a=>new T.Vector3(...a);
const DEG2=Math.PI/180,SKIN='#7a4b2e',NAIL='#b98a72',CUFF='#f4f5f6',COAT='#1b2434',GOLD='#d9b04a',SKIN2='#5c3823';
// a run of rounded pieces through points, thick at the start and thinner at the end
const limb=(l,p,r0,r1,col,Q=16)=>{const n=p.length-1,Q2=Math.round(Q*.75);for(let i=0;i<n;i++){const a=V(p[i]),b=V(p[i+1]),d=b.clone().sub(a),L=d.length(),ra=lerp(r0,r1,i/n),rb=lerp(r0,r1,(i+1)/n),g=new T.CylinderGeometry(rb,ra,L,Q,1,true);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));const m=a.add(b).multiplyScalar(.5);g.translate(m.x,m.y,m.z);l.push([g,col],[at(new T.SphereGeometry(rb,Q,Q2),...p[i+1]),col]);if(!i)l.push([at(new T.SphereGeometry(ra,Q,Q2),...p[0]),col])}};
const ball=(l,x,y,z,a,b,c,col,rx=0,ry=0,rz=0)=>{const g=new T.SphereGeometry(1,22,16);g.scale(a,b,c);l.push([at(g,x,y,z,rx,ry,rz),col])};
// a right hand closed round a bar that runs up the y axis. The palm is behind it (+z), the knuckles face right and forward, the arm leaves down and back
function grip(R=.0175,wrist=[[.031,-.024,.033],[.043,-.052,.062],[.115,-.2,.232]],o={}){
  const Q=o.q||16,SKIN=o.skin||'#7a4b2e',l=[],curl=o.curl??-3.35,arc=(y,r,a0,a1,n,k=1)=>Array.from({length:n},(_,i)=>{const a=lerp(a0,a1,i/(n-1));return[Math.cos(a)*r*k,y,Math.sin(a)*r]});
  // palm and the back of the hand, to the right of the bar
  ball(l,.03,-.002,.022,.0185,.044,.031,SKIN,0,.35,0);ball(l,.026,.002,.004,.017,.041,.02,SKIN,0,.2,0);
  // four fingers wrap round the front to the left
  [.031,.0105,-.0095,-.028].forEach((y,i)=>{const f=[.0103,.0107,.0103,.009][i],r=R+f*.92,p=arc(y,r,.15,curl,o.q?6:8);p.unshift([.035,y+.001,.012]);limb(l,p,f*1.08,f*.84,SKIN,Q);ball(l,.0335,y+.001,-.003,f*1.22,f*1.1,f*1.25,SKIN)});
  // the thumb lies along the near side, over the fingertips
  limb(l,[[.022,.012,.036],[.004,.03,.034],[-.014,.044,.021],[-.021,.05,.004]],.0128,.0098,SKIN,Q);ball(l,-.0245,.0525,.004,.0045,.0072,.0062,NAIL,0,0,.5);
  // wrist, shirt cuff, sleeve with a captain's four bars
  limb(l,[wrist[0],wrist[1]],.0245,.0225,SKIN,Q);if(o.arm===false)return l;
  const arm=[V(wrist[1]),V(wrist[2])],d=arm[1].clone().sub(arm[0]),X_=o.len||0,u=(k,r,h,c,e=0)=>{const g=new T.CylinderGeometry(r*1.04,r,h,24);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()));const m=arm[0].clone().addScaledVector(d,k+e/d.length());g.translate(m.x,m.y,m.z);l.push([g,c])};
  u(.01,.0275,.02,CUFF);u(.62,.0335,.34+X_,COAT,X_/2);[.105,.155,.205,.255].forEach(k=>u(k,.0345,.0065,GOLD));
  return l}
const mirror=l=>l.map(([g,c])=>{const q=g.index?g.toNonIndexed():g.clone();q.scale(-1,1,1);const P=q.attributes.position.array,N=q.attributes.normal.array;for(let i=0;i<P.length;i+=9)for(const A of[P,N])for(let k=0;k<3;k++){const t=A[i+3+k];A[i+3+k]=A[i+6+k];A[i+6+k]=t}return[q,c]});
// skin and cloth: fine grain, soft folds, and a rim of window light along the edges
const M=(r=.62,m=0)=>{const q=new T.MeshStandardMaterial({vertexColors:true,roughness:r,metalness:m,envMapIntensity:.4});q.onBeforeCompile=s=>{s.uniforms.tD={value:RA.Surf.ground};s.vertexShader='varying vec3 vQ,vNq;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvQ=position;vNq=normal;');
  s.fragmentShader='varying vec3 vQ,vNq;uniform sampler2D tD;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec3 an=abs(vNq);vec2 dq=an.x>an.y&&an.x>an.z?vQ.zy:an.y>an.z?vQ.xz:vQ.xy;vec4 d1=texture2D(tD,dq*4.),d2=texture2D(tD,dq*1.1+.4);diffuseColor.rgb*=.87+.16*d1.g+.1*d2.a;')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(normal+vec3(d2.a-.5,d2.b-.5,0.)*.4+vec3(d1.r-.5,d1.b-.5,0.)*.1);')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float f=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);totalEmissiveRadiance+=(diffuseColor.rgb*.7+.03)*vec3(.62,.78,1.)*f*.55;}')};q.customProgramCacheKey=()=>'hand';return q};
// a soft, out-of-focus flight deck behind each picture
const back=(a,b,win)=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),l=g.createLinearGradient(0,0,0,64);l.addColorStop(0,a);l.addColorStop(1,b);g.fillStyle=l;g.fillRect(0,0,64,64);if(win)for(const[x,y,q,k]of win){const w=g.createRadialGradient(x,y,1,x,y,q);w.addColorStop(0,k);w.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=w;g.fillRect(0,0,64,64)}const v=g.createRadialGradient(32,30,16,32,32,48);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.45)');g.fillStyle=v;g.fillRect(0,0,64,64);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t};
const lights=(S,k=1)=>{const a=new T.DirectionalLight('#fff1dc',2.5*k);a.position.set(-.5,1.2,.9);const b=new T.DirectionalLight('#9fc4ff',.9*k);b.position.set(.9,.3,-.6);S.add(a,b,new T.HemisphereLight('#dfe9f4','#4b4440',1.15*k));return[a,b]};

// the co-pilot's head: glasses, headset, short hair
function headOf(){const h=[];ball(h,0,.075,0,.087,.112,.098,SKIN2);ball(h,0,.03,.016,.068,.062,.075,SKIN2);ball(h,0,.066,.1,.0135,.021,.017,SKIN2);ball(h,0,.118,-.012,.0905,.078,.094,'#15110f');ball(h,0,.021,.086,.0275,.0058,.009,'#7a3f37');
  for(const s of[-1,1]){ball(h,s*.088,.062,-.004,.014,.024,.017,SKIN2);const g=new T.SphereGeometry(1,20,14);g.scale(.0245,.0195,.0065);h.push([at(g,s*.0335,.0855,.0895,0,s*.24,0),'#0c1014']);h.push([at(new T.BoxGeometry(.062,.0035,.004),s*.066,.093,.06,0,s*1.05,0),'#b08c3a']);h.push([at(new T.CylinderGeometry(.031,.031,.026,22),s*.101,.066,-.004,0,0,Math.PI/2),'#23272b'],[at(new T.CylinderGeometry(.024,.024,.03,22),s*.103,.066,-.004,0,0,Math.PI/2),'#4a5056'])}
  ball(h,0,.0255,.0865,.02,.0035,.009,'#4e2620');h.push([at(new T.BoxGeometry(.018,.0035,.004),0,.0905,.095),'#b08c3a'],[at(new T.TorusGeometry(.107,.0068,10,40,Math.PI),0,.076,-.008),'#23272b']);limb(h,[[-.104,.05,.012],[-.094,.006,.06],[-.05,-.012,.1]],.0032,.0032,'#23272b');ball(h,-.043,-.012,.104,.0095,.0075,.0075,'#111');
  return h}

class Hands{
  constructor(){
    this.s={x:0,y:0,l:[0,0],me:1,g:0,w:1,h:0};this.scenes={};
    // the control wheel, seen from the seat
    {const S=new T.Scene();S.background=back('#33404b','#0f151a',[[32,0,40,'rgba(120,150,175,.35)']]);const cam=new T.PerspectiveCamera(32,1,.05,5);cam.position.set(0,.34,.83);cam.lookAt(0,-.012,0);const W=this.wheel=new T.Group(),t=[[-.165,.078,0],[-.176,.02,.004],[-.152,-.045,.006],[-.07,-.06,.004],[0,-.055,0],[.07,-.06,.004],[.152,-.045,.006],[.176,.02,.004],[.165,.078,0]].map(V),l=[[new T.TubeGeometry(new T.CatmullRomCurve3(t),56,.0165,14),'#2a2e33'],[at(new T.BoxGeometry(.135,.088,.046),0,-.05,-.006),'#343a41'],[at(new T.CylinderGeometry(.0195,.0175,.035,18),-.165,.094,0),'#0f1012'],[at(new T.CylinderGeometry(.0195,.0175,.035,18),.165,.094,0),'#0f1012'],[at(new T.CircleGeometry(.027,30),0,-.05,.0175),'#a3a8ad'],[at(new T.BoxGeometry(.013,.013,.012),-.161,.106,.016),'#d3301f'],[at(new T.BoxGeometry(.016,.02,.01),.163,.104,.016),'#d6d9dc']];
      const m=new T.Mesh(merge(l),M(.5));W.add(m);this.hL=new T.Mesh(merge(mirror(grip())),M(.7));this.hL.position.set(-.171,.036,.003);this.hL.rotation.set(-.1,0,.1);this.hR=new T.Mesh(merge(grip()),M(.7));this.hR.position.set(.171,.036,.003);this.hR.rotation.set(-.1,0,-.1);W.add(this.hL,this.hR);
      this.col=new T.Group();const c=new T.Mesh(merge([[at(new T.CylinderGeometry(.026,.032,.5,18),0,-.3,-.075,.05),'#3a4047'],[at(new T.CylinderGeometry(.021,.021,.09,16),0,-.052,-.045,Math.PI/2),'#3d4247']]),M(.55));this.col.add(c,W);const fl=new T.Mesh(new T.PlaneGeometry(3,3).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:'#20272e',roughness:.95}));fl.position.y=-.5;S.add(this.col,fl);lights(S,.85);this.scenes.wheel={S,cam}}
    // the thrust levers, from above the pilot's knee
    {const S=new T.Scene();S.background=back('#33404b','#0f151a',[[32,0,40,'rgba(120,150,175,.35)']]);const cam=new T.PerspectiveCamera(33,1,.05,5);cam.position.set(-.17,.66,.53);cam.lookAt(.004,.155,-.045);
      const l=[[at(new T.BoxGeometry(.2,.05,.46),0,-.025,0),'#4d5156'],[at(new T.CylinderGeometry(.17,.17,.12,48),0,-.085,0,0,0,Math.PI/2),'#5a5f64']],arc=(r,x,w,c,a0=-.95,a1=.95)=>{const g=new T.CylinderGeometry(r,r,w,40,1,true,a0,a1-a0);l.push([at(g,x,-.085,0,0,0,Math.PI/2),c])};
      for(let i=0;i<9;i++){const a=-.72+i*.18;l.push([at(new T.BoxGeometry(.016,.003,.0035),-.047,-.085+Math.cos(a)*.1705,Math.sin(a)*.1705,a),'#e9ebed'])}
      S.add(new T.Mesh(merge(l),M(.75)));this.lev=[-1,1].map(s=>{const G=new T.Group();G.position.set(s*.0165,-.085,0);G.add(new T.Mesh(merge([[at(new T.BoxGeometry(.011,.27,.03),0,.165,0),'#b7bcc1'],[at(new T.CylinderGeometry(.0185,.0185,.031,22),s*.0005,.305,0,0,0,Math.PI/2),'#eceef0'],[at(new T.CylinderGeometry(.0187,.0187,.003,22),s*.016,.305,0,0,0,Math.PI/2),'#c9cdd1'],[at(new T.BoxGeometry(.009,.1,.011),0,.225,.034),'#2a2d30']]),M(.42)));S.add(G);return G});
      // the hand comes over the top: the bar is across, the fingers go forward and down
      const h=this.hT=new T.Group(),m=new T.Mesh(merge(grip(.0185,[[.036,.002,.034],[.047,.006,.068],[.05,.03,.34]],{len:.3})),M(.7));m.rotation.set(0,0,0);m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V([0,.97,.24]).normalize(),V([-1,0,0]),V([0,-.24,.97]).normalize()));h.add(m);this.hTm=m;S.add(h);lights(S);this.scenes.thrust={S,cam}}
    // the co-pilot
    {const S=new T.Scene();S.background=back('#4a5964','#1a2127',[[8,8,34,'rgba(170,205,235,.55)'],[62,4,26,'rgba(150,185,215,.35)']]);const cam=new T.PerspectiveCamera(25,1,.1,9);cam.position.set(0,.12,2.1);cam.lookAt(0,-.025,0);const l=[],c='#e9edf1';
      ball(l,0,-.3,-.02,.185,.24,.11,c);ball(l,0,-.52,-.02,.17,.3,.11,c);ball(l,-.1,-.17,-.02,.125,.075,.075,c,0,0,.28);ball(l,.1,-.17,-.02,.125,.075,.075,c,0,0,-.28);limb(l,[[.2,-.185,-.01],[.245,-.38,.02]],.06,.05,c);limb(l,[[.245,-.38,.02],[.21,-.47,.11]],.048,.043,c);limb(l,[[.21,-.47,.11],[.13,-.56,.2]],.036,.028,SKIN2);limb(l,[[0,-.12,-.01],[0,.02,0]],.052,.05,SKIN2);
      for(const s of[-1,1]){l.push([at(new T.BoxGeometry(.085,.012,.055),s*.155,-.098,0,0,0,s*-.32),'#1b2434']);for(let i=0;i<3;i++)l.push([at(new T.BoxGeometry(.0085,.0135,.056),s*(.138+i*.017),-.0925-i*.0057,0,0,0,s*-.32),GOLD]);l.push([at(new T.BoxGeometry(.055,.012,.05),s*.032,-.068,.044,.6,s*.25,s*-.55),'#ffffff'])}
      l.push([at(new T.ConeGeometry(.024,.24,4),0,-.2,.1,.08,.78,Math.PI),'#1b2434'],[at(new T.BoxGeometry(.03,.026,.022),0,-.085,.068),'#1b2434'],[at(new T.BoxGeometry(.6,.62,.09),0,-.22,-.21,-.06),'#3a4148'],[at(new T.BoxGeometry(.24,.2,.075),0,.1,-.2),'#343a41']);
      const B=new T.Group();B.position.x=.13;S.add(B);B.add(new T.Mesh(merge(l),M(.8)));const h=headOf(),H=this.head=new T.Group();const hm=new T.Mesh(merge(h),M(.55));H.add(hm);H.position.set(0,.05,0);B.add(H);
      // one arm that signals: upper arm, forearm, hand. Poses are drawn as seen from the captain's seat
      this.up=new T.Group();this.up.position.set(-.2,-.19,.0);const ua=[];limb(ua,[[0,0,0],[0,-.17,0]],.062,.053,c);this.up.add(new T.Mesh(merge(ua),M(.8)));this.fo=new T.Group();this.fo.position.set(0,-.17,0);this.up.add(this.fo);const fa=[];limb(fa,[[0,0,0],[0,-.05,0]],.052,.048,c);limb(fa,[[0,-.05,0],[0,-.18,0]],.04,.027,SKIN2);this.fo.add(new T.Mesh(merge(fa),M(.75)));
      this.ha=new T.Group();this.ha.position.set(0,-.19,0);this.fo.add(this.ha);const flat=[];ball(flat,0,-.036,0,.036,.043,.0145,SKIN2);[-.026,-.009,.009,.026].forEach((x,i)=>limb(flat,[[x,-.062,0],[x*1.12,-.1-[.004,.013,.011,-.003][i],.002]],.0092,.0078,SKIN2));limb(flat,[[.028,-.016,.004],[.052,-.045,.008],[.055,-.064,.008]],.0108,.0086,SKIN2);
      const pt=[];ball(pt,0,-.036,0,.034,.04,.02,SKIN2);limb(pt,[[-.022,-.06,.002],[-.024,-.128,.002]],.0098,.0082,SKIN2);[-.004,.012,.026].forEach(x=>limb(pt,[[x,-.066,.004],[x,-.08,.018],[x,-.06,.028]],.0094,.0085,SKIN2));limb(pt,[[.024,-.022,.016],[.004,-.052,.03]],.0105,.009,SKIN2);
      const th=[];ball(th,0,-.034,0,.024,.04,.034,SKIN2);[-.024,-.008,.009,.025].forEach(z=>limb(th,[[-.012,-.06,z],[-.03,-.064,z],[-.034,-.04,z]],.0094,.0086,SKIN2));limb(th,[[.01,-.022,.026],[.012,-.024,.062],[.014,-.028,.084]],.0112,.0092,SKIN2);
      this.shapes={flat:new T.Mesh(merge(flat),M(.7)),point:new T.Mesh(merge(pt),M(.7)),thumb:new T.Mesh(merge(th),M(.7))};for(const k in this.shapes)this.ha.add(this.shapes[k]);B.add(this.up);lights(S,.58);this.scenes.mate={S,cam};this.pose=[0,0,0,0,0,0,0]}
    this.t=0}
  // upper arm x z, forearm x z, hand x y z, and which hand to show
  static POSES={rest:[-.1,-.1,.75,.3,0,0,0,'flat'],up:[.35,-.55,0,-2.5,0,0,0,'point'],down:[.25,-1.95,0,1.85,0,0,0,'point'],left:[.5,-.5,0,-1.1,0,0,0,'point'],right:[.9,-.3,-.8,1.95,0,0,0,'point'],hold:[.3,-.6,.25,-2.4,0,0,0,'flat'],good:[1,-.4,-.8,1.95,0,1.57,0,'thumb'],check:[.6,-.3,1.2,.9,0,0,0,'point']};
  update(dt,o){ // o: wheel x y (-1..1), lever [l,r], mine (the captain is flying), left and right (what each hand is on), pose, env, night
    this.t+=dt;const s=this.s,e=1-Math.exp(-dt*13);s.x+=(clamp(o.x||0,-1,1)-s.x)*e;s.y+=(clamp(o.y||0,-1,1)-s.y)*e;for(const i of[0,1])s.l[i]+=((o.lever[i]||0)-s.l[i])*e;s.me+=((o.mine?1:0)-s.me)*(1-Math.exp(-dt*7));
    this.wheel.rotation.z=-s.x*1.02;this.col.position.z=s.y*.075;this.col.rotation.x=s.y*.13;// one right hand: it lets go of the wheel before it takes the levers, and the other way round
    const L_=o.left==null||o.left==='wheel',at_=o.right||'wheel',ease=v=>v*v*(3-2*v);s.me=clamp(s.me+(L_&&o.mine?1:-1)*dt*5,0,1);const wr=o.mine&&at_==='wheel',th=o.mine&&at_==='thrust';s.w=clamp(s.w+(wr&&s.h<.3?1:wr?0:-1)*dt*5.5,0,1);s.h=clamp(s.h+(th&&s.w<.3?1:th?0:-1)*dt*5.5,0,1);
    const p=1-ease(s.me),q_=1-ease(s.w),u=1-ease(s.h);this.hL.visible=p<.97;this.hL.position.set(-.171-p*.13,.036-p*.12,.003+p*.24);this.hR.visible=q_<.97;this.hR.position.set(.171+q_*.2,.036-q_*.05,.003+q_*.24);
    const a=i=>lerp(.62,-.62,s.l[i]);this.lev.forEach((g,i)=>g.rotation.x=a(i));const A=(a(0)+a(1))/2,h=this.hT;h.visible=u<.97;h.position.set(-u*.16,-.085+Math.cos(A)*.306+Math.sin(u*Math.PI)*.03-u*.05,Math.sin(A)*.306+u*.3);h.rotation.x=A*(A<0?.12:.5);
    const P=Hands.POSES[o.pose]||Hands.POSES.rest,q=this.pose,f=1-Math.exp(-dt*9),bob=Math.sin(this.t*4.4);for(let i=0;i<7;i++)q[i]+=(P[i]-q[i])*f;const mv=o.pose==='up'||o.pose==='down'?bob*.1:0,sd=o.pose==='left'||o.pose==='right'?bob*.1:0;
    this.up.rotation.set(-q[0],0,q[1]+mv*1.2);this.fo.rotation.set(-q[2],0,q[3]+sd-mv*1.2);this.ha.rotation.set(q[4],q[5],q[6]);for(const k in this.shapes)this.shapes[k].visible=k===P[7];
    const look=o.pose==='left'?-.4:o.pose==='right'?.4:0;this.head.rotation.y+=(look*.9+Math.sin(this.t*.5)*.06-this.head.rotation.y)*f*.5;this.head.rotation.x+=((o.pose==='check'?.22:o.pose==='good'?.05+.06*bob:.02)-this.head.rotation.x)*f*.5;
    for(const k in this.scenes){const S=this.scenes[k].S;S.environment=o.env||null;S.backgroundIntensity=o.night?.25:1;for(const L of S.children)if(L.isLight){L.userData.i??=L.intensity;L.intensity=L.userData.i*(o.night?.5:1)}}}
  draw(r,name,aspect){const q=this.scenes[name];if(!q)return;q.cam.aspect=aspect;q.f??=q.cam.fov;{const k=name==='mate'?.98:1.15;q.cam.fov=aspect<k?2*Math.atan(Math.tan(q.f*DEG2/2)*k/aspect)/DEG2:q.f};q.cam.updateProjectionMatrix();r.render(q.S,q.cam)}
}
RA.Hands=Hands;RA.Body={limb,ball,grip,mirror,headOf,SKIN,SKIN2,CUFF,COAT,GOLD};
})();
