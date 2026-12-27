// Rough Air: real places. Loads a map made by tools/bake.py from open data (see MAPS.md) and draws it: ground, shore, roads, bridges, houses,
// and the airport's own runways, taxiways, aprons and buildings. If a map can't be loaded the simulator falls back to the invented country of the same name.
(function(){
const RA=window.RA,T=THREE,{clamp,lerp,rng,U}=RA,TAU=Math.PI*2;
const maps={};
async function fetchMap(id){
  const v=(document.documentElement.dataset||{}).v||'0',r=await fetch(`maps/${id}.bin?v=${v}`);if(!r.ok)throw Error('no map '+r.status);
  let b=await r.arrayBuffer();const h=new Uint8Array(b,0,2);if(h[0]===31&&h[1]===139)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();return unpack(b)}
function unpack(b){
  const n=new DataView(b).getUint32(0,true),m=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)).trim());let o=4+n;const take=k=>{const a=new Uint8Array(b,o,k);o+=k;return a},i16=k=>{const a=take(k*2),q=new Int16Array(k),d=new DataView(a.buffer,a.byteOffset);for(let i=0;i<k;i++)q[i]=d.getInt16(i*2,true);return q};
  const N=m.n,c=(N+1)*(N+1),lo=take(c),hi=take(c),H=m.H=new Float32Array(c);for(let j=0,k=0;j<=N;j++){let a=0;for(let i=0;i<=N;i++,k++){a=(a+(lo[k]|hi[k]<<8))<<16>>16;H[k]=a*m.q}}
  const S=m.mk*m.mk;m.cover=[take(S),take(S),take(S),take(S)];const[R,P]=m.roads,rh=i16(R*2),rx=i16(P),rz=i16(P);m.lines=[];for(let i=0,k=0;i<R;i++){const cl=rh[i*2]&7,br=rh[i*2]>>3&1,l=rh[i*2+1],p=[];let x=0,z=0;for(let j=0;j<l;j++,k++){x+=rx[k];z+=rz[k];p.push([x/m.cu,z/m.cu])}m.lines.push({cl,br,p})}
  const B=m.buildings,bx=i16(B),bz=i16(B),w=take(B),d=take(B),an=take(B),h=take(B);m.houses={n:B,x:Float32Array.from(bx,v=>v*2/m.cu),z:Float32Array.from(bz,v=>v*2/m.cu),w,d,an,h};
  {const n=m.far.n+1,lo=take(n*n),hi=take(n*n),F=m.far.H=new Float32Array(n*n);for(let j=0,k=0;j<n;j++){let a=0;for(let i=0;i<n;i++,k++){a=(a+(lo[k]|hi[k]<<8))<<16>>16;F[k]=a*m.far.q}}}return m}
const getMap=id=>maps[id]||(maps[id]=fetchMap(id).catch(e=>{delete maps[id];throw e}));

// the same things the invented countries offer the rest of the game: height, runways, a clear path
const realLand=async st=>landFrom(st,await getMap(st.real));
function landFrom(st,m){
  const SIZE=m.size,N=m.n,CELL=SIZE/N,HALF=SIZE/2,H=m.H,r=rng(st.seed*7+3),L={st,SIZE,N,CELL,HALF,H,Q:N/64,real:m};
  const mk=(q,end)=>{const h=q.h+(end?Math.PI:0),o={x:q.x,z:q.z,h:(h+TAU)%TAU,len:q.len,wid:q.wid,elev:q.elev,ids:end?[q.id[1],q.id[0]]:q.id,ap:q.ap};o.fx=Math.sin(h);o.fz=-Math.cos(h);o.rx=-o.fz;o.rz=o.fx;return o};
  const find=([ap,id])=>{const q=m.runways.find(q=>q.ap===ap&&q.id.includes(id));return mk(q,q.id.indexOf(id))};L.start=find(st.rwy[0]);L.dest=find(st.rwy[1]);
  L.strips=m.runways.map(q=>{for(const w of[L.dest,L.start])if(w.x===q.x&&w.z===q.z)return w;return mk(q,0)});
  L.rw=(w,x,z)=>{const dx=x-w.x,dz=z-w.z;return[dx*w.fx+dz*w.fz,dx*w.rx+dz*w.rz]};
  L.height=(x,z)=>{const u=clamp((x+HALF)/CELL,0,N-.001),v=clamp((z+HALF)/CELL,0,N-.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*(N+1)+i;return(H[k]*(1-a)+H[k+1]*a)*(1-b)+(H[k+N+1]*(1-a)+H[k+N+2]*a)*b};
  L.ground=(x,z)=>Math.max(0,L.height(x,z));L.peak=(x,z,rad)=>{let q=0;for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)q=Math.max(q,L.height(x+i*rad/3,z+j*rad/3));return q};
  const S=m.mk,cell=(x,z)=>{const i=(x+HALF)/SIZE*S|0,j=(z+HALF)/SIZE*S|0;return i<0||j<0||i>=S||j>=S?-1:j*S+i};L.town=(x,z)=>{const c=cell(x,z);return c<0?0:(m.cover[0][c]>>4)/15};L.wood=(x,z)=>{const c=cell(x,z);return c<0?0:(m.cover[0][c]&15)/15};L.field=(x,z)=>{const c=cell(x,z);return c<0?0:(m.cover[1][c]>>4)/15};
  L.clear=(x,z,q)=>{for(const w of L.strips){const[a,l]=L.rw(w,x,z);if(Math.abs(l)<q+30&&Math.abs(a)<w.len/2+(Math.abs(l)<70?1100:160))return false}return true};
  L.routeX=()=>L.dest.x;L.gates=[];L.funnels=[];L.masts=[];L.flocks=[];L.cells=[];
  for(let i=0;i<(st.cells||0);i++){const d=2200+i*1900+r()*500,o=(r()<.5?-1:1)*(40+r()*150),w=L.dest;L.cells.push({x:w.x-w.fx*(w.len/2+d)+w.rx*o,z:w.z-w.fz*(w.len/2+d)+w.rz*o,r:125,per:5+r()*2.5,ph:r()*7})}
  // houses, kept in squares so that only the ones close by are checked for a crash
  const h=m.houses,G=new Map,K=400;L.buildings=[];for(let i=0;i<h.n;i++){const x=h.x[i]/2,z=h.z[i]/2,s=Math.hypot(h.w[i],h.d[i])/4*.8,b=[x,z,s,s,L.height(x,z)+h.h[i]/2],k=(x/K|0)+','+(z/K|0);G.has(k)||G.set(k,[]);G.get(k).push(b)}
  for(const q of m.halls){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<q.p.length;i+=2){const x=q.p[i]/2,z=q.p[i+1]/2;x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}const x=(x0+x1)/2,z=(z0+z1)/2,k=(x/K|0)+','+(z/K|0);G.has(k)||G.set(k,[]);G.get(k).push([x,z,(x1-x0)*.42,(z1-z0)*.42,L.height(x,z)+q.h])}
  // how likely a tree is here, from the land cover: thick in the woods and along the creeks, a few between houses, next to none on the airfield
  const hd=new Set;const mark=(x,z)=>hd.add((x/9|0)+','+(z/9|0));for(const t of m.taxiways)for(let i=0;i<t.p.length-2;i+=2){const ax=t.p[i]/2,az=t.p[i+1]/2,bx=t.p[i+2]/2,bz=t.p[i+3]/2,n=Math.ceil(Math.hypot(bx-ax,bz-az)/6);for(let k=0;k<=n;k++)for(const[p,q]of[[0,0],[9,0],[-9,0],[0,9],[0,-9]])mark(lerp(ax,bx,k/n)+p,lerp(az,bz,k/n)+q)}
  const inside=(p,x,z)=>{let c=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){const xi=p[i]/2,zi=p[i+1]/2,xj=p[j]/2,zj=p[j+1]/2;if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c};L.paved=(x,z)=>hd.has((x/9|0)+','+(z/9|0))||m.aprons.some(a=>inside(a.p,x,z))||m.halls.some(a=>inside(a.p,x,z));
  const wide=new Set;for(const k of hd){const[a,b]=k.split(',').map(Number);const i=a*9/36|0,j=b*9/36|0;for(let p=-1;p<=1;p++)for(let q=-1;q<=1;q++)wide.add((i+p)+','+(j+q))}L.nearTaxi=(x,z)=>wide.has((x/36|0)+','+(z/36|0));
  L.treeAt=(x,z,R)=>{const f=L.field(x,z),w=L.wood(x,z),t=L.town(x,z);if(f>.5)return R()<.004+w*.02&&!L.nearTaxi(x,z)&&!L.paved(x,z);return R()<Math.max(w*.9,t*.1,.03)&&!L.near(x,z).some(b=>Math.abs(x-b[0])<b[2]+1&&Math.abs(z-b[1])<b[3]+1)};
  const none=[];L.near=(x,z)=>{const i=x/K|0,j=z/K|0;let o=null;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const g=G.get((i+a)+','+(j+b));if(g)o=o?o.concat(g):g}return o||none};
  return L}

// ---------------------------------------------------------------- what the ground shader does with a real town
RA.realGround={decl:'uniform sampler2D tG2;uniform float uMk;',
 // roofs in rows with streets between them, turned a different way in each quarter. Far off they run together into one colour
 town:`{vec4 g2=texture2D(tG2,vW.xz/uMap+.5);vec2 wq=vW.xz+(n1.rg-.5)*46.;vec2 bl=floor(wq/150.);float an=hh(bl)*1.57,cs=cos(an),sn=sin(an);vec2 rq=vec2(vW.x*cs-vW.z*sn,vW.x*sn+vW.z*cs)/vec2(9.,11.);float rn=floor(rq.y);vec2 id=vec2(floor(rq.x+hh(vec2(rn,2.))),rn),fr=vec2(fract(rq.x+hh(vec2(rn,2.))),fract(rq.y));
  float hr=hh(id),hs=hh(id+9.),st=max(step(mod(rn,4.),.5),step(mod(id.x,9.),.5)),roof=(1.-st)*step(.1,fr.x)*step(fr.x,.93)*step(.12,fr.y)*step(fr.y,.9);vec3 rc=hr<.42?vec3(.27,.15,.09):hr<.72?vec3(.34,.335,.32):hr<.88?vec3(.2,.17,.15):vec3(.5,.47,.42);rc*=(.62+.6*hs)*(.85+.3*step(.5,fr.y));
  vec3 yard=mix(vec3(.26,.22,.17),cC*.55,ss(.45,.8,n2.g))*(.6+.7*d.g),mean=mix(yard,vec3(.265,.222,.185),.62)*(.74+.34*n2.r+.2*n1.b);float fd=exp(-pow(dst*.00052,2.));vec3 tc=mix(mean,mix(yard,rc,roof*step(hs,.2+g.r)*(1.-g2.b)),fd);c=mix(c,tc,ss(.06,.42,g.r+(d.b-.5)*.12)*(1.-g.b*.75));
  c=mix(c,vec3(.075,.105,.05)*(.5+d.b),g2.g*.55*(1.-g.r));}`};

const W3=()=>RA.W3,V=RA.View.prototype;
V.realMask=function(L){const m=L.real,S=this.mk.S,d=this.mk.d,e=this.mk2data=new Uint8Array(S*S*4);for(let k=0;k<S*S;k++){const a=m.cover[0][k],b=m.cover[1][k],c=m.cover[2][k];e[k*4+3]=(m.cover[3][k]>>4)*17;d[k*4]=(a>>4)*17;d[k*4+1]=(a&15)*17;d[k*4+2]=(b>>4)*17;d[k*4+3]=(b&15)*17;e[k*4]=(c>>4)*17;e[k*4+1]=(c&15)*17}
  this.mk2&&this.mk2.dispose();const t=this.mk2=new T.DataTexture(e,S,S);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true};
// the country goes on past the edge of the map from a much coarser survey, so the hills beyond it still stand on the horizon
V.realEdge=function(W,L,mat){const{H,N,CELL,HALF}=L,f=L.real.far,n=f.n,n1=n+1,F=f.H,s=f.size/n,h0=f.size/2,P=new Float32Array(n1*n1*3),I=[];
  for(let j=0,k=0;j<n1;j++)for(let i=0;i<n1;i++,k++){const x=i*s-h0,z=j*s-h0,inn=Math.abs(x)<HALF+1&&Math.abs(z)<HALF+1;P[k*3]=x;P[k*3+1]=inn?Math.max(-9,L.height(x,z)-1.2):F[k];P[k*3+2]=z;if(i<n&&j<n){const cx=x+s/2,cz=z+s/2;if(Math.abs(cx)>HALF||Math.abs(cz)>HALF)I.push(k,k+n1,k+1,k+1,k+n1,k+n1+1)}}
  const near0=I.length;
  // a skirt hides the join
  const Q=[],q=(a,b)=>{const v=Q.length/3+n1*n1;Q.push(a[0],a[1],a[2],b[0],b[1],b[2],a[0],a[1]-90,a[2],b[0],b[1]-90,b[2]);I.push(v,v+2,v+1,v+1,v+2,v+3,v,v+1,v+2,v+1,v+3,v+2)};const st=8;for(let i=0;i<N;i+=st){const a=i*CELL-HALF,b=(i+st)*CELL-HALF,e=HALF-.5;for(const z of[-e,e]){q([a,L.height(a,z)-.4,z],[b,L.height(b,z)-.4,z]);q([z,L.height(z,a)-.4,a],[z,L.height(z,b)-.4,b])}}
  const A=new Float32Array(P.length+Q.length);A.set(P);A.set(Q,P.length);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(A,3));g.setIndex(I);g.computeVertexNormals();const nm=g.attributes.normal;for(let i=n1*n1;i<nm.count;i++)nm.setXYZ(i,0,1,0);const m=new T.Mesh(g,mat);m.frustumCulled=false;
  // a machine that struggles gets every second point
  const J=[];for(let j=0;j<n;j+=2)for(let i=0;i<n;i+=2){const k=j*n1+i,cx=(i+1)*s-h0,cz=(j+1)*s-h0;if(Math.abs(cx)>HALF||Math.abs(cz)>HALF)J.push(k,k+2*n1,k+2,k+2,k+2*n1,k+2*n1+2)}for(let i=near0;i<I.length;i++)J.push(I[i]);m.userData.far=[g.index,new T.BufferAttribute(new Uint32Array(J),1)];W.add(m)};
// split a shape until its pieces are small enough to lie on the ground
function drape(L,tris,out,max,lift){const st=[...tris];while(st.length){const[a,b,c]=st.pop(),ab=Math.hypot(a[0]-b[0],a[1]-b[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]),ca=Math.hypot(a[0]-c[0],a[1]-c[1]),m=Math.max(ab,bc,ca);
  if(m>max){const h=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];if(m===ab){const d=h(a,b);st.push([a,d,c],[d,b,c])}else if(m===bc){const d=h(b,c);st.push([a,b,d],[a,d,c])}else{const d=h(c,a);st.push([a,b,d],[d,b,c])}continue}
  for(const p of[a,b,c])out(p[0],L.height(p[0],p[1])+lift,p[1])}}
const shape=p=>{const c=[];for(let i=0;i<p.length;i+=2)c.push(new T.Vector2(p[i]/2,p[i+1]/2));if(T.ShapeUtils.isClockWise(c))c.reverse();return c};

V.realScene=async function(W,L,R,wait){
  const{std,patch,merge,at,C,glowTex,glowFog,apronMat,houseMat}=W3(),m=L.real,st=L.st,night=this.look.night,wet=(st.rain||0)>.05,strips=L.strips,ox=L.dest.x,oz=L.dest.z;
  // ---- aprons and taxiways
  {const P=[],Uv=[],N=[],put=(x,y,z)=>{P.push(x,y,z);N.push(0,1,0);Uv.push(0,0)};
    for(const a of m.aprons){const c=shape(a.p);let f=[];try{f=T.ShapeUtils.triangulateShape(c,[])}catch(e){}drape(L,f.map(q=>[q[0],q[2],q[1]].map(i=>[c[i].x,c[i].y])),put,30,.1)}
    const onRw=(x,z)=>strips.some(w=>{const[a,l]=L.rw(w,x,z);return Math.abs(l)<w.wid/2-1&&Math.abs(a)<w.len/2});
    this.taxi=[];for(const t of m.taxiways){const raw=[];for(let i=0;i<t.p.length;i+=2)raw.push([t.p[i]/2,t.p[i+1]/2]);const p=[raw[0]];for(let i=1;i<raw.length;i++){const a=raw[i-1],b=raw[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/26);for(let k=1;k<=n;k++)p.push([lerp(a[0],b[0],k/n),lerp(a[1],b[1],k/n)])}this.taxi.push({p,r:t.r});
      const w=t.w/2+1.6,E=p.map((q,i)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return[-dz/l*w,dx/l*w]});
      for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1];if(onRw((a[0]+b[0])/2,(a[1]+b[1])/2))continue;const A=[a[0]-E[i][0],a[1]-E[i][1]],B=[a[0]+E[i][0],a[1]+E[i][1]],D=[b[0]-E[i+1][0],b[1]-E[i+1][1]],F=[b[0]+E[i+1][0],b[1]+E[i+1][1]];for(const[q,s]of[[A,-1],[B,1],[F,1],[A,-1],[F,1],[D,-1]]){P.push(q[0],L.height(q[0],q[1])+.16,q[1]);N.push(0,1,0);Uv.push(s*w,1)}}}
    if(P.length){for(let i=0;i<P.length;i+=3){P[i]-=ox;P[i+2]-=oz}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(Uv,2));const am=apronMat(wet);am.userData.own=1;const o=new T.Mesh(g,am);o.position.set(ox,0,oz);o.receiveShadow=true;W.add(o)}
    // blue lights along the taxiways, green down the middle
    if(night||st.vis){const Q=[],K=[],b=C('#3c6bff'),gr=C('#39ff7d');for(const t of this.taxi)for(let i=0;i<t.p.length;i++){const[x,z]=t.p[i],q=t.p[Math.min(t.p.length-1,i+1)],o=t.p[Math.max(0,i-1)],l=Math.hypot(q[0]-o[0],q[1]-o[1])||1,nx=-(q[1]-o[1])/l*7,nz=(q[0]-o[0])/l*7;if(onRw(x,z))continue;for(const s of[-1,1]){Q.push(x+nx*s,L.height(x,z)+.5,z+nz*s);K.push(b.r,b.g,b.b)}Q.push(x,L.height(x,z)+.3,z);K.push(gr.r*.5,gr.g*.5,gr.b*.5)}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(Q,3));g.setAttribute('color',new T.Float32BufferAttribute(K,3));W.add(new T.Points(g,glowFog(new T.PointsMaterial({map:glowTex,size:2.6,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))))}}
  await wait(.52);
  // ---- terminals and hangars, from their real outlines
  this.halls=[];{const P=[],N=[],Uv=[],Co=[],Kd=[],pal=['#cfd2d2','#c2b9a8','#b7c0c6','#d9d3c6'];
    m.halls.forEach((q,n)=>{const c=shape(q.p),y0=1e9,k=q.k;let base=1e9,cx=0,cz=0;for(const v of c){base=Math.min(base,L.height(v.x,v.y));cx+=v.x/c.length;cz+=v.y/c.length}this.halls.push({c,cx,cz,h:q.h,n:q.n,k});const top=base+q.h,col=C(k===2?'#dfe2e1':pal[n%4]),rf=C(k===2?'#aab0b3':['#8b9094','#7d6a58','#96785c'][n%3]);let run=0;
      const vt=(x,y,z,nx,ny,nz,u,v,cc)=>{P.push(x-ox,y,z-oz);N.push(nx,ny,nz);Uv.push(u,v);Co.push(cc.r,cc.g,cc.b);Kd.push(k)};
      for(let i=0;i<c.length;i++){const a=c[i],b=c[(i+1)%c.length],l=Math.hypot(b.x-a.x,b.y-a.y);if(l<.05)continue;const nx=(b.y-a.y)/l,nz=-(b.x-a.x)/l;for(const[p,y,u]of[[a,base-2,run],[a,top,run],[b,top,run+l],[a,base-2,run],[b,top,run+l],[b,base-2,run+l]])vt(p.x,y,p.y,nx,0,nz,u,y-base,col);run+=l}
      let f=[];try{f=T.ShapeUtils.triangulateShape(c,[])}catch(e){}for(const t of f)for(const i of[t[0],t[2],t[1]])vt(c[i].x,top,c[i].y,0,1,0,c[i].x,c[i].y,rf)});
    if(P.length){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(Uv,2));g.setAttribute('color',new T.Float32BufferAttribute(Co,3));g.setAttribute('kd',new T.Float32BufferAttribute(Kd,1));
      const hm=std({vertexColors:true,roughness:.7,side:T.DoubleSide},'hall'+(night?1:0),{vd:'attribute float kd;varying vec2 vQ;varying float vK,vUp;',v:'vQ=uv;vK=kd;vUp=normal.y;',fd:'varying vec2 vQ;varying float vK,vUp;float gLit;',
        c:`{gLit=0.;float dst=length(vW-cameraPosition);if(vUp<.5){vec2 f=max(FW(vQ),vec2(.001));if(vK>1.5){float fl=fract(vQ.y/2.4),mu=fract(vQ.x/1.5);float gl=step(.18,fl)*step(.5,vQ.y),mb=mix(1.,step(.07,mu)*step(.09,fl-.12),exp(-dst*.004));vec3 g=mix(vec3(.05,.085,.11),horizonC(reflect(normalize(vW-cameraPosition),normalize(cross(dFdx(vW),dFdy(vW))))),.42);diffuseColor.rgb=mix(diffuseColor.rgb,g,gl*mix(.8,mb,.9));gLit=gl*mb*${night?'1.':'0.'}*(.4+.6*fract(sin(floor(vQ.x/6.)*91.7+floor(vQ.y/2.4)*37.)*4375.5));}
          else{float b=fract(vQ.x/11.),dr=step(.1,b)*step(b,.9)*step(vQ.y,3.6),rib=.9+.1*sin(vQ.x*5.)*exp(-dst*.01);diffuseColor.rgb*=rib;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.18,.2)*(.8+.4*step(.5,fract(vQ.x*.7))),dr*.75);}}
          else diffuseColor.rgb*=(.8+.3*texture2D(tN,vQ*.03).r)*(.93+.07*step(.06,fract(vQ.x/6.)));}`,e:'totalEmissiveRadiance+=gLit*vec3(1.,.82,.5)*.9;'});
      const o=new T.Mesh(g,hm);o.position.set(ox,0,oz);o.castShadow=o.receiveShadow=true;W.add(o)}}
  // ---- roads. A road marked as a bridge is carried over the water on a deck
  {const wd=[9,8,6,5,4,2.9,2.4],Z=new Map,key=(x,z)=>(x/3600|0)+','+(z/3600|0),far=(x,z)=>Math.min(Math.hypot(x-ox,z-oz),Math.hypot(x-L.start.x,z-L.start.z));
    const near=(x,z)=>strips.some(w=>{const[a,l]=L.rw(w,x,z);return Math.abs(l)<w.wid/2+14&&Math.abs(a)<w.len/2+120});
    for(const l of m.lines){const w=wd[l.cl]/2;let run=0;for(let i=0;i<l.p.length-1;i++){const a=l.p[i],b=l.p[i+1],D=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!D)continue;const n=Math.ceil(D/(far(a[0],a[1])<4000?26:60)),ux=(b[0]-a[0])/D*w,uz=(b[1]-a[1])/D*w;
      for(let k=0;k<n;k++){const x0=lerp(a[0],b[0],k/n),z0=lerp(a[1],b[1],k/n),x1=lerp(a[0],b[0],(k+1)/n),z1=lerp(a[1],b[1],(k+1)/n);if(near(x0,z0))continue;let y0=L.height(x0,z0),y1=L.height(x1,z1);const over=y0<.8||y1<.8;if(over&&l.cl===6)continue;if(over&&!l.br&&(y0<.05||y1<.05)&&l.cl>1)continue;const dk=over?4.2:.42;y0=Math.max(y0,0)+(y0<.8?4.2:.42);y1=Math.max(y1,0)+(y1<.8?4.2:.42);
        const q=key(x0,z0);let o=Z.get(q);if(!o)Z.set(q,o={p:[],u:[]});const s0=run+D*k/n,s1=run+D*(k+1)/n,e=.12;for(const[x,y,z,sx,u,v]of[[x0,y0,z0,-1,0,s0],[x0,y0,z0,1,1,s0],[x1,y1,z1,1,1,s1],[x0,y0,z0,-1,0,s0],[x1,y1,z1,1,1,s1],[x1,y1,z1,-1,0,s1]]){o.p.push(x-uz*sx,y,z+ux*sx);o.u.push(u+l.cl*2,v)}
        if(over){for(const sx of[-1,1])for(const[x,y,z,u,v]of[[x0,y0,z0,0,s0],[x0,y0-1.2,z0,0,s0],[x1,y1-1.2,z1,0,s1],[x0,y0,z0,0,s0],[x1,y1-1.2,z1,0,s1],[x1,y1,z1,0,s1]]){o.p.push(x-uz*sx,y,z+ux*sx);o.u.push(15,v)}
          if(k%2===0)for(const[dx,dz]of[[ux/w*.6,uz/w*.6],[-uz*.7,ux*.7]])for(const[a_,y]of[[-1,-1],[1,-1],[1,y0-1],[-1,-1],[1,y0-1],[-1,y0-1]]){o.p.push(x0+dx*a_,y,z0+dz*a_);o.u.push(15,0)}}}
      run+=D}}
    const rm=patch(new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-40,side:T.DoubleSide}),'roadR',{vd:'varying vec2 vRd;',v:'vRd=uv;',fd:'varying vec2 vRd;uniform sampler2D tD;',c:`{float cl=floor(vRd.x/2.),x=vRd.x-cl*2.;float d=texture2D(tD,vW.xz*.09).a,dst=length(vW-cameraPosition);vec3 c=vec3(.13,.128,.127)*(.65+.7*d);if(cl>6.5)c=vec3(.42,.41,.38)*(.7+.5*d);else if(cl>5.5){c=vec3(.24,.21,.18)*(.6+.7*d);c=mix(c,vec3(.3,.2,.14),step(abs(abs(x-.5)-.22),.05)*exp(-dst*.004));}else{if(cl>4.5)c=mix(c,vec3(.27,.2,.13)*(.6+.7*d),.45);float big=step(cl,1.5),ln=mix(step(abs(x-.5),.02)*step(.45,fract(vRd.y*.12)),step(abs(abs(x-.5)-.24),.012)*step(.45,fract(vRd.y*.12))+step(abs(abs(x-.5)-.035),.012),big)*step(cl,4.5);c=mix(c,vec3(.72),ln*.65*exp(-dst*.004));c=mix(c,vec3(.33,.29,.22),big*step(abs(x-.5),.025)*.8);c=mix(c,vec3(.31,.26,.19),smoothstep(.42,.5,abs(x-.5))*.7);}diffuseColor.rgb=c;}`});
    for(const o of Z.values()){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(o.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(o.u,2));const n=new Float32Array(o.p.length);for(let i=1;i<n.length;i+=3)n[i]=1;g.setAttribute('normal',new T.BufferAttribute(n,3));g.computeBoundingSphere();const q=new T.Mesh(g,rm);q.receiveShadow=true;q.renderOrder=.5;W.add(q)}
    if(night){const Q=[];for(const l of m.lines)if(l.cl<4&&far(l.p[0][0],l.p[0][1])<11000){let c=0;for(let i=0;i<l.p.length-1;i++){const a=l.p[i],b=l.p[i+1],D=Math.hypot(b[0]-a[0],b[1]-a[1]);for(;c<D;c+=26)Q.push(lerp(a[0],b[0],c/D),Math.max(0,L.height(lerp(a[0],b[0],c/D),lerp(a[1],b[1],c/D)))+5,lerp(a[1],b[1],c/D));c-=D}}
      const r2=rng(5);for(let i=0,g=0;i<9000&&g<60000;g++){const d=Math.pow(r2(),.7)*11500,a=r2()*TAU,o=g&1?L.start:L.dest,x=o.x+Math.cos(a)*d,z=o.z+Math.sin(a)*d;if(r2()>L.town(x,z)||L.field(x,z)>.1)continue;Q.push(x,L.height(x,z)+4,z);i++}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(Q,3));W.add(new T.Points(g,glowFog(new T.PointsMaterial({map:glowTex,color:'#ffb35c',size:7,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.8}))))}}
  await wait(.6);
  // ---- houses, in squares so the ones behind you cost nothing
  const h=m.houses,Z=new Map,big=2400;for(let i=0;i<h.n;i++){const k=(h.x[i]/2/big|0)+','+(h.z[i]/2/big|0);Z.has(k)||Z.set(k,[]);Z.get(k).push(i)}
  {const M=new T.Matrix4,Q=new T.Quaternion,Y=V3(0,1,0),A=V3(0,0,0),B=V3(1,1,1),bg=new T.BoxGeometry(1,1,1).translate(0,.5,0),pal=['#d8cfbf','#cfc6b4','#c9b79c','#e2dccd','#b9a48c','#bfc4c4'];
    const wm=houseMat(night,'R','float rr=bh(vec2(floor(vId*3.),3.));vec3 rc=rr<.45?vec3(.3,.165,.1):rr<.75?vec3(.36,.355,.34):vec3(.21,.18,.16);diffuseColor.rgb=rc*(.75+.5*bh(vec2(floor(vId*5.),8.)))*(.85+.3*step(0.,vO.x))*(.8+.4*texture2D(tN,vW.xz*.05).g);');const SH=[];
    for(const l of Z.values()){const im=new T.InstancedMesh(bg,wm,l.length);l.sort((a,b)=>h.w[b]*h.d[b]*h.h[b]-h.w[a]*h.d[a]*h.h[a]);l.forEach((i,k)=>{const x=h.x[i]/2,z=h.z[i]/2,y=L.height(x,z),H=h.h[i]/2;M.compose(A.set(x,y-1.5,z),Q.setFromAxisAngle(Y,-h.an[i]/255*Math.PI),B.set(h.w[i]/2,H+1.5,h.d[i]/2));im.setMatrixAt(k,M);im.setColorAt(k,C(pal[(i*7)%6]).multiplyScalar(.72+((i*37)%100)/330));if(i<m.near)built(this,x,z)});im.castShadow=im.receiveShadow=true;im.computeBoundingSphere();im.userData.thin=l.length;W.add(im)}
    this.mk2.needsUpdate=true}
  await wait(.68);
  this.plant(W,L,R,[]);this.parked(W,L);
};
const V3=(x,y,z)=>new T.Vector3(x,y,z);
function built(v,x,z){const{S,k}=v.mk,i=x*k+S/2|0,j=z*k+S/2|0,o=(j*S+i)*4+2;if(i>=0&&j>=0&&i<S&&j<S)v.mk2data[o]=255}
// ---- airliners at the gates and on the aprons. The airlines are made up
const LIV=[['#c8232c','#c8232c'],['#17569b','#17569b'],['#d98a1f','#2b2f36'],['#0f7a55','#0f7a55'],['#6b2d86','#6b2d86'],['#1c9bb0','#14323f']];RA.LIV=LIV;
function mini(c,c2){const{loft,at,merge}=W3(),n=[],q=(g,col)=>n.push([g,col]);q(loft([[-9.6,0,.02,.02],[-9.1,.0,.45,.45],[-8,.1,.86,.88],[-6.4,.1,.99,1],[4.5,.1,.99,1],[7.6,.45,.62,.62],[9.7,.75,.12,.18]],14),'#eef0f1');for(const e of[-1,1]){const w=new T.BufferGeometry(),X=e;w.setAttribute('position',new T.Float32BufferAttribute([X*.7,-.45,-2.2,X*9,.25,2.6,X*9,.25,3.5,X*.7,-.45,-2.2,X*9,.25,3.5,X*.7,-.45,2.1],3));w.computeVertexNormals();const w2=w.clone(),a=w2.attributes.position.array;for(let i=0;i<9;i+=9)for(let k=0;k<2;k++){const o=k*9;for(let j=0;j<3;j++){const t=a[o+3+j];a[o+3+j]=a[o+6+j];a[o+6+j]=t}}w2.translate(0,-.12,0);w2.computeVertexNormals();q(w,'#b9c0c6');q(w2,'#8f979e');q(at(new T.BoxGeometry(.12,1.1,.7),e*9,.75,3.2,.35),c);q(at(new T.CylinderGeometry(.62,.5,2.1,14),e*3,-.95,-1.3,Math.PI/2),'#e3e6e9');q(at(new T.CylinderGeometry(.55,.55,.05,14),e*3,-.95,-2.36,Math.PI/2),'#1c2026');q(at(new T.BoxGeometry(3.4,.1,1.1),e*1.7,.8,8.7,0,e*-.4,e*.08),'#c4cacf')}
  const f=new T.BufferGeometry();f.setAttribute('position',new T.Float32BufferAttribute([.1,.9,6.2,.1,4.3,8.8,.1,4.3,10,.1,.9,6.2,.1,4.3,10,.1,.9,9.3,-.1,.9,6.2,-.1,4.3,10,-.1,4.3,8.8,-.1,.9,6.2,-.1,.9,9.3,-.1,4.3,10],3));f.computeVertexNormals();q(f,c);
  q(at(new T.BoxGeometry(2.0,.16,12.4),0,.42,-1),'#26323c');q(at(new T.BoxGeometry(2.0,.12,13),0,-.08,-.8),c2);q(at(new T.BoxGeometry(1.2,.28,.5),0,.5,-8.6,.5),'#141a20');for(const[x,Z]of[[0,-6.8],[-1.4,1.2],[1.4,1.2]])q(at(new T.CylinderGeometry(.3,.3,.42,10),x,-1.55,Z,0,0,Math.PI/2),'#1b1c1e');return merge(n)}
RA.miniJet=mini;
V.parked=function(W,L){
  const m=L.real,S=[],r=rng(77),dist=(x,z)=>S.reduce((a,q)=>Math.min(a,Math.hypot(q.x-x,q.z-z)),1e9),free=(x,z,h)=>{for(const[a,l]of[[-9,0],[9,0],[0,8],[0,-8],[0,0]]){const px=x+Math.sin(h)*a+Math.cos(h)*l,pz=z-Math.cos(h)*a+Math.sin(h)*l;if(m.halls.some(q=>pin(q.p,px,pz)))return false}return true};
  // at the gates: nose in, square to the nearest wall
  for(const g of m.gates){const x=g.p[0]/2,z=g.p[1]/2;let best=null,d0=1e9;for(const q of this.halls){for(let i=0;i<q.c.length;i++){const a=q.c[i],b=q.c[(i+1)%q.c.length],dx=b.x-a.x,dz=b.y-a.y,l2=dx*dx+dz*dz;if(l2<9)continue;const t=clamp(((x-a.x)*dx+(z-a.y)*dz)/l2,0,1),d=Math.hypot(a.x+dx*t-x,a.y+dz*t-z);if(d<d0){d0=d;const l=Math.sqrt(l2);best=[dz/l,-dx/l,a.x+dx*t,a.y+dz*t]}}}
    if(!best||d0>40)continue;const X=best[2]+best[0]*12.5,Z=best[3]+best[1]*12.5,h=Math.atan2(-best[0],best[1]);if(dist(X,Z)<19.5||!free(X,Z,h))continue;S.push({x:X,z:Z,h,gate:1})}
  // and on open apron, in a row along its longest side, clear of the taxiways
  for(const a of m.aprons){const c=[];for(let i=0;i<a.p.length;i+=2)c.push([a.p[i]/2,a.p[i+1]/2]);let L0=0,e=null;c.forEach((p,i)=>{const q=c[(i+1)%c.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]);if(l>L0){L0=l;e=[p,q,l]}});if(!e||L0<40)continue;const ux=(e[1][0]-e[0][0])/e[2],uz=(e[1][1]-e[0][1])/e[2];let nx=-uz,nz=ux;if(!pin(a.p,(e[0][0]+e[1][0])/2+nx*6,(e[0][1]+e[1][1])/2+nz*6)){nx=-nx;nz=-nz}
    for(const off of[14,46])for(let t=13;t<e[2]-12;t+=22){const X=e[0][0]+ux*t+nx*off,Z=e[0][1]+uz*t+nz*off,h=Math.atan2(nx,-nz)+(r()<.5?0:Math.PI);if(S.length>70||r()<.3||!pin(a.p,X,Z)||dist(X,Z)<21||!free(X,Z,h)||this.taxi.some(q=>q.p.some(p=>Math.hypot(p[0]-X,p[1]-Z)<13)))continue;S.push({x:X,z:Z,h})}}
  this.stands=S;const M=new T.Matrix4,mt=W3().std({vertexColors:true,roughness:.42,metalness:.05},'field');LIV.forEach((c,k)=>{const l=S.filter((_,i)=>(i*5+(i/7|0))%6===k);if(!l.length)return;const im=new T.InstancedMesh(mini(c[0],c[1]),mt,l.length);l.forEach((q,i)=>{q.liv=k;q.im=im;q.i=i;M.makeRotationY(-q.h).setPosition(q.x,L.height(q.x,q.z)+1.98,q.z);im.setMatrixAt(i,M)});im.castShadow=im.receiveShadow=true;im.computeBoundingSphere();W.add(im)});
  // a covered bridge from the terminal to the front door of each plane at a gate
  const gt=S.filter(q=>q.gate);if(gt.length){const{at,merge}=W3(),n=[],b=(w,h,d,x,y,z,c,ry=0)=>n.push([at(new T.BoxGeometry(w,h,d),x,y,z,0,ry,0),c]);b(1.1,1.2,6.6,-3.95,2.1,-9.9,'#d9dddf',-.62);b(1.14,.34,6.2,-3.95,2.2,-9.9,'#2a3842',-.62);b(1.35,1.45,1.5,-1.75,2.05,-7.35,'#c9ced1',-.15);b(1.7,1.7,1.7,-6,2.1,-12.7,'#d9dddf');b(.5,1.5,.5,-6,.7,-12.7,'#8b9399');b(.16,1.5,.16,-2.6,.75,-8.2,'#8b9399');b(.16,1.5,.16,-3.2,.75,-8.7,'#8b9399');b(1.1,.4,.4,-2.9,.2,-8.45,'#22262a',.7);b(1.1,1.2,5,-6,2.1,-15,'#d9dddf');
    const im=new T.InstancedMesh(merge(n),mt,gt.length);gt.forEach((q,i)=>{M.makeRotationY(-q.h).setPosition(q.x,L.height(q.x,q.z)+.12,q.z);im.setMatrixAt(i,M)});im.castShadow=im.receiveShadow=true;im.computeBoundingSphere();W.add(im)}};
const pin=(p,x,z)=>{let c=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){const xi=p[i]/2,zi=p[i+1]/2,xj=p[j]/2,zj=p[j+1]/2;if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c};
RA.realLand=realLand;RA.realMap=getMap;RA.landFrom=landFrom;RA.unpackMap=unpack;
})();
