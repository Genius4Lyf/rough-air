// Rough Air: the two pilots inside the cockpit. Each arm is an upper arm and a forearm that bend at the elbow so the hand reaches whatever it is working,
// and a hand lets go of one thing before it takes the next. Distances are metres, in the cockpit's own space (see cockpit.js).
(function(){
const RA=window.RA,T=THREE,{merge,at,clamp,lerp}=RA,V=(x,y,z)=>new T.Vector3(x,y,z);
const UP=.31,FORE=.275,TROUSER='#1a212d',SHOE='#0d0e10',SHIRT='#d3d9df',HIP=[-.7,.23];
const smooth=v=>v*v*(3-2*v);
class Pilots{
  constructor(pit,mat){this.pit=pit;this.mat=mat;this.root=new T.Group();pit.root.add(this.root);this.a={};this.who={};this.build()}
  mesh(l,p,cast=true){const m=new T.Mesh(merge(l),this.mat);m.castShadow=cast;m.receiveShadow=true;(p||this.root).add(m);return m}
  build(){
    const{limb,ball,grip,mirror,headOf,SKIN,SKIN2,CUFF,COAT,GOLD}=RA.Body,Q=RA.Surf.small?8:10;
    for(const[k,x,cap]of[['c',-.53,1],['m',.53,0]]){const l=[],lg=[],top=cap?COAT:SHIRT,z0=.2;
      // chest, belly, shoulders, lap, legs and shoes. The captain has no head: that is where you are
      ball(l,x,-.42,z0,.178,.24,.112,top);ball(l,x,-.66,z0+.02,.165,.2,.12,top);for(const s of[-1,1]){ball(l,x+s*.135,-.255,z0-.005,.1,.062,.07,top,0,0,-s*.3);
        limb(lg,[[x+s*.09,-.725,z0+.03],[x+s*.15,-.685,-.17]],.088,.066,TROUSER,Q);limb(lg,[[x+s*.15,-.685,-.17],[x+s*.115,-1.05,-.6]],.062,.046,TROUSER,Q);ball(lg,x+s*.112,-1.09,-.665,.045,.04,.115,SHOE,.5)}
      l.push([at(RA.rbox(.115,.2,.05,.02),x,-.34,z0-.088,-.16),cap?'#f4f5f6':SHIRT],[at(new T.ConeGeometry(.022,.24,4),x,-.38,z0-.118,-.12,.78,Math.PI),'#10151d'],[at(RA.rbox(.028,.024,.02),x,-.262,z0-.1),'#10151d']);
      for(const s of[-1,1]){if(cap)l.push([at(RA.rbox(.035,.25,.016,.006),x+s*.066,-.37,z0-.103,-.14,s*-.35,s*.3),'#222d40']);else{l.push([at(RA.rbox(.08,.012,.055),x+s*.14,-.198,z0-.005,0,0,s*-.3),'#1b2434']);for(let i=0;i<3;i++)l.push([at(RA.rbox(.008,.0135,.056,.002),x+s*(.12+i*.016),-.1905-i*.005,z0-.005,0,0,s*-.3),GOLD])}}
      // lap belt
      l.push([at(RA.rbox(.33,.035,.012,.004),x,-.655,z0-.108,.25),'#3b3f44'],[at(RA.rbox(.045,.042,.016,.004),x,-.655,z0-.114,.25),'#b9bdc0']);
      const LG=this.mesh(lg);const B=new T.Group(),G=new T.Group();B.position.set(x,HIP[0],HIP[1]);G.position.set(-x,-HIP[0],-HIP[1]);B.add(G);this.root.add(B);this.mesh(l,G);const w=this.who[k]={B,G,LG,x,cap,lean:0,need:0};
      if(!cap){const n=[];limb(n,[[x,-.24,z0],[x,-.1,z0-.025]],.052,.05,SKIN2,Q);this.mesh(n,G);const H=w.H=new T.Group();H.position.set(x,-.075,z0-.035);H.rotation.y=Math.PI;const y=new T.Group();this.mesh(headOf(),y,false);H.add(y);w.turn=y;G.add(H)}
      for(const s of[-1,1]){const key=k+(s<0?'l':'r'),R=x=>x, A=this.a[key]={s,sh:V(x+s*.185,-.262,z0-.01),G:new T.Group(),who:k,e:1,at:'',p:V(0,0,0),q:new T.Quaternion,fp:V(0,0,0),fq:new T.Quaternion};
        const u=[],f=[];if(cap){limb(u,[[0,0,0],[0,-UP,0]],.06,.05,COAT,Q);limb(f,[[0,0,0],[0,-FORE*.93,0]],.0495,.036,COAT,Q);for(let i=0;i<4;i++)f.push([at(new T.CylinderGeometry(.0385+i*.0011,.0378+i*.0011,.007,18,1,true),0,-FORE*(.84-i*.052),0),GOLD]);f.push([at(new T.CylinderGeometry(.0305,.029,.03,18),0,-FORE*.965,0),CUFF])}
        else{limb(u,[[0,0,0],[0,-UP*.8,0]],.062,.056,SHIRT,Q);limb(u,[[0,-UP*.7,0],[0,-UP,0]],.045,.042,SKIN2,Q);limb(f,[[0,0,0],[0,-FORE,0]],.042,.026,SKIN2,Q);if(s<0)f.push([at(new T.CylinderGeometry(.031,.031,.018,16),0,-FORE*.86,0),'#17191c'])}
        A.u=this.mesh(u,A.G);A.f=this.mesh(f,A.G);const skin=cap?SKIN:SKIN2,hand=(r,c)=>{const g=grip(r,undefined,{arm:false,q:Q>9?9:7,skin,curl:c});return this.mesh(s<0?mirror(g):g,A.G,false)};A.shut=hand(.0175,-3.3);A.open=hand(.03,-2.1);this.root.add(A.G)}}
    // where a hand sits when it lies over a bar that runs across the cockpit: knuckles up, arm coming from behind
    this.over=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0,.97,.24).normalize(),V(-1,0,0),V(0,-.24,.97).normalize()));this.t1=V(0,0,0);this.t2=new T.Quaternion;this.M=new T.Matrix4;this.E=new T.Euler}
  // the place and turn of a grip, for one arm
  spot(A,id,P,Q){const c=this.pit,x=this.who[A.who].x,s=A.s,q=this.t2,flip=()=>{if(s<0){Q.y*=-1;Q.z*=-1}};
    if(id==='wheel'){const y=c.yoke[A.who==='c'?0:1],w=y.userData.w;y.updateMatrix();w.updateMatrix();this.M.multiplyMatrices(y.matrix,w.matrix);P.set(s*.171,.036,.003).applyMatrix4(this.M);Q.setFromEuler(this.E.set(-.1,0,-s*.1));Q.premultiply(q.setFromRotationMatrix(this.M));return}
    if(id==='rest'){P.set(x+s*.125,-.585,.0);Q.copy(this.over);flip();Q.premultiply(q.setFromAxisAngle(this.t1.set(0,1,0),s*.35));return}
    if(id==='gear'){const g=c.gear,l=c.gearL;g.updateMatrix();l.updateMatrix();this.M.multiplyMatrices(g.matrix,l.matrix);P.set(0,0,.082).applyMatrix4(this.M);Q.copy(this.over);flip();return}
    const L=id==='flap'?[c.flL]:id==='speedbrake'?[c.sbL]:c.thr,len=id==='flap'||id==='speedbrake'?.19:.25;let r=0;P.set(0,0,0);for(const g of L){r+=g.rotation.x/L.length;P.add(this.t1.set(0,Math.cos(g.rotation.x)*len,Math.sin(g.rotation.x)*len).add(g.position).multiplyScalar(1/L.length))}
    Q.copy(this.over);flip();Q.premultiply(q.setFromAxisAngle(this.t1.set(1,0,0),r*.55))}
  // bodies never come between the eye and the instruments, so the sharp second drawing of the instruments leaves them out
  bulk(on){for(const k in this.who){const w=this.who[k];w.B.visible=w.LG.visible=on}}
  // true once a hand that was sent to a control has got there, so a lever never moves ahead of the hand
  ready(id){for(const k in this.a){const A=this.a[k];if(A.want===id)return A.at===id&&A.e>.92}return true}
  frame(dt,want,talk){this.root.visible=this.pit.showYoke!==false;if(!this.root.visible)return;
    for(const k in this.a){const A=this.a[k],id=want[k]||'rest';A.want=id;if(id!==A.at){A.fp.copy(A.p);A.fq.copy(A.q);A.e=A.at?0:1;A.at=id}A.e=Math.min(1,A.e+dt/.42);const e=smooth(A.e),hump=Math.sin(Math.PI*e);this.spot(A,id,A.p2||(A.p2=V(0,0,0)),A.q2||(A.q2=new T.Quaternion));
      A.p.lerpVectors(A.fp,A.p2,e);A.q.slerpQuaternions(A.fq,A.q2,e);if(A.e<1){A.p.y+=hump*.045;A.p.z+=hump*.07}
      const o=A.e<1&&e>.06&&e<.9||id==='rest'&&e>.9;A.open.visible=o;A.shut.visible=!o;const h=o?A.open:A.shut;h.position.copy(A.p);h.quaternion.copy(A.q);
      const w=this.who[A.who];
      // elbow: down and out from the straight line between shoulder and wrist. A long reach takes the shoulder with it
      const W=(A.w=A.w||V(0,0,0)).set(A.s*.043,-.052,.062).applyQuaternion(A.q).add(A.p),S=(A.S=A.S||V(0,0,0)).copy(A.sh).sub(w.B.position).applyAxisAngle(this.ax||(this.ax=V(1,0,0)),-w.lean).add(w.B.position),d=(A.d=A.d||V(0,0,0)).subVectors(W,S),mx=UP+FORE-.012;let L=d.length();if(L>mx-.03)w.need=Math.max(w.need,w.lean+(L-mx+.03)*2.2);if(L>mx){S.addScaledVector(d,1-mx/L);d.subVectors(W,S);L=mx}
      const a=(UP*UP-FORE*FORE+L*L)/(2*L),r=Math.sqrt(Math.max(0,UP*UP-a*a));d.multiplyScalar(1/L);const n=this.t1.set(A.s*.55,-1,.3);n.addScaledVector(d,-n.dot(d)).normalize();const E=(A.E=A.E||V(0,0,0)).copy(S).addScaledVector(d,a).addScaledVector(n,r);
      const D=this.dn||(this.dn=V(0,-1,0));A.u.position.copy(S);A.u.quaternion.setFromUnitVectors(D,n.subVectors(E,S).normalize());A.f.position.copy(E);A.f.quaternion.setFromUnitVectors(D,n.subVectors(W,E).normalize())}
    // a far reach leans the whole body forward from the hips
    for(const k in this.who){const w=this.who[k];w.lean+=(Math.min(w.need,w.cap?.1:.75)-w.lean)*Math.min(1,dt*7);if(w.lean<.004)w.lean=0;w.need=0;w.B.rotation.x=-w.lean}
    const y=this.who.m.turn;if(y){this.t=(this.t||0)+dt;const look=talk?.75:Math.sin(this.t*.21)>.93?.6:0;y.rotation.y+=(look-y.rotation.y)*Math.min(1,dt*3);y.rotation.x+=((talk?.02:.07)-y.rotation.x)*Math.min(1,dt*3)}}
}
RA.Pilots=Pilots;
})();
