// Rough Air: everything you see. Needs three.js (global THREE) and sim.js.
(function(){
const RA=window.RA,{clamp,lerp,smooth,rng,makeNoise}=RA,T=THREE,C=h=>new T.Color(h);
const HI=!(matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<560);

// ---------------------------------------------------------------- looks: one palette per kind of weather
const LOOKS={
 morning:{top:'#2a66b4',hor:'#cfd9df',sunC:'#ffdcae',sun:[.62,.36,-.7],sunI:4.3,amb:1.25,fog:.00012,fogS:'#ffdfb0',cover:.4,cl:'#fffaf2',cd:'#93a3ba',puffs:40,base:560,exp:.9,chop:.5,sat:1.06},
 dust:{top:'#8a6236',hor:'#c08c52',sunC:'#ffd08a',sun:[-.35,.3,-.85],sunI:2.4,amb:1.1,fog:.00092,fogS:'#f2c078',cover:.3,cl:'#e9cfa4',cd:'#b08a5e',puffs:6,base:700,exp:.95,chop:.4,sat:1.14},
 storm:{top:'#2c3842',hor:'#93a19d',sunC:'#ffe0a8',sun:[.75,.2,-.6],sunI:2,amb:1.4,fog:.00024,fogS:'#e6cf9f',cover:.9,cl:'#a9b3b6',cd:'#39444e',puffs:44,base:520,exp:1,chop:.9,sat:1.06,tint:'#f4fbff'},
 night:{top:'#07102a',hor:'#27406a',sunC:'#a9c4ff',sun:[-.42,.42,-.8],sunI:2.2,amb:1.5,fog:.00016,fogS:'#4a6494',cover:.5,cl:'#5b6f98',cd:'#131c33',puffs:26,base:760,exp:1.15,chop:.55,night:1,sat:.9},
 dawn:{top:'#3f72b4',hor:'#ecd2bf',sunC:'#ffd0a0',sun:[.72,.24,-.62],sunI:2.7,amb:.95,fog:.00014,fogS:'#ffd3a4',cover:.5,cl:'#fff1e4',cd:'#8c88ad',puffs:34,base:480,exp:.98,chop:.4,sat:1.16},
 gale:{top:'#2f4354',hor:'#a3b1ad',sunC:'#fff0c8',sun:[-.6,.27,-.72],sunI:2.2,amb:1.4,fog:.00022,fogS:'#efe3bd',cover:.82,cl:'#bcc6c8',cd:'#495a67',puffs:44,base:500,exp:1.02,chop:1.5,sat:1.08,tint:'#fffaf0'}
};
const LAND={ // lowland A, lowland B, patches, rock, shore, snow line, field strength
 lagoon:['#3f5f2a','#66803a','#2c4a24','#7d6a50','#cdb98a',9999,.35],savanna:['#a88648','#c19c5c','#7c7a3c','#8c6a50','#c9a76c',9999,.7],
 plateau:['#4f6d34','#7f8a48','#3a5630','#857a6c','#a08c64',9999,.6],islands:['#35602f','#5b7d38','#244a28','#7c7362','#efe2bd',9999,.2],
 kili:['#6f7a3c','#a4934f','#4c6334','#6b6260','#a08c64',860,.4],cape:['#56663c','#7d7c4c','#3f5534','#7f766c','#e2d3ab',9999,.15]};

// ---------------------------------------------------------------- shared shader pieces
const U={uTime:{value:0},uSun:{value:new T.Vector3(0,1,0)},uSunC:{value:C('#fff')},uFogA:{value:C('#fff')},uFogS:{value:C('#fff')},uTop:{value:C('#00f')},uFogD:{value:.0002},uFlash:{value:0},uCover:{value:.4},uNight:{value:0},uMap:{value:14336},uWhite:{value:0},uCl:{value:C('#fff')},uCd:{value:C('#888')},tN:{value:null},tM:{value:null},tH:{value:null},tD:{value:null},tG:{value:null}};U.tD.value=RA.Surf.ground;
const SS=`float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}`,GLSL=`${SS}uniform vec3 uSun,uSunC,uFogA,uFogS,uTop,uCl,uCd;uniform float uFogD,uFlash,uTime,uCover,uNight,uMap,uWhite;uniform sampler2D tN,tM;
vec3 horizonC(vec3 v){float s=pow(max(dot(v,uSun),0.),5.);return mix(uFogA,uFogS,s*.85*(1.-uWhite))+uFlash*vec3(.55,.62,.8);}
vec3 airFog(vec3 c,vec3 w){vec3 d=w-cameraPosition;float L=length(d);float f=1.-exp(-pow(L*uFogD,1.35));return mix(c,horizonC(d/max(L,.01)),f);}

#if __VERSION__>=300
#define FW(x) fwidth(x)
#else
#define FW(x) ((x)*0.+.06)
#endif
vec3 skyC(vec3 v){float y=max(v.y,0.);vec3 h=horizonC(v),tp=uTop+uFlash*vec3(.3,.34,.45);vec3 md=mix(tp,mix(vec3(dot(uFogA,vec3(.33)))*vec3(.94,1.,1.07),h,ss(.00016,.0004,uFogD)),.42*(1.-uNight*.8));return mix(mix(h,md,1.-exp(-y*8.5)),tp,1.-exp(-y*1.9));}`;
const withU=o=>{for(const k in U)o[k]=U[k];return o};
function patch(mat,key,p={}){
  mat.onBeforeCompile=s=>{withU(s.uniforms);if(p.u)Object.assign(s.uniforms,p.u);
    s.vertexShader='varying vec3 vW;'+(p.vd||'')+'\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+(p.vb||'')).replace('#include <project_vertex>',`#include <project_vertex>
      vec4 wp_=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wp_=instanceMatrix*wp_;
      #endif
      vW=(modelMatrix*wp_).xyz;`+(p.v||''));
    s.fragmentShader='varying vec3 vW;'+GLSL+(p.fd||'')+'\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+(p.c||''))
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(p.n||'')).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+(p.e||''))
      .replace('#include <tonemapping_fragment>','gl_FragColor.rgb=airFog(gl_FragColor.rgb,vW);\n#include <tonemapping_fragment>')};
  mat.customProgramCacheKey=()=>key;return mat;
}
const std=(o,key='std',p)=>patch(new T.MeshStandardMaterial(Object.assign({roughness:.8,metalness:0},o)),key,p);

// slabs of concrete, and tarmac with a yellow line. uv.x is the distance from the middle, uv.y is 1 where there is a line to follow
const apronMat=wet=>std({roughness:wet?.38:.88,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:T.DoubleSide},'apron',{vd:'varying vec2 vR;varying vec2 vL;',v:'vR=uv;vL=position.xz;',fd:'varying vec2 vR;varying vec2 vL;uniform sampler2D tD;',c:`{float dst=length(vW-cameraPosition),f=max(FW(vR.x),.01);vec4 a=texture2D(tD,vL*.23),b=texture2D(tD,vL*.031);vec3 c=mix(vec3(.21,.205,.19),vec3(.1,.102,.107),step(.5,vR.y))*(.7+.6*mix(.5,a.g,exp(-dst*.006)))*(.75+.5*b.a);vec2 j=abs(fract(vL/6.)-.5);c*=1.-.4*step(vR.y,.5)*smoothstep(.485,.5,max(j.x,j.y))*exp(-dst*.004);c=mix(c,vec3(.62,.43,.05),step(.5,vR.y)*clamp((.2-abs(vR.x))/f+.5,0.,1.)*.85);diffuseColor.rgb=c*${wet?'.6':'1.'};}`});
const houseMat=(night,key='',roof='diffuseColor.rgb*=.72;')=>std({roughness:.75},'bld'+(night?1:0)+key,{vd:'varying vec3 vO;varying vec3 vNn;varying float vId;',v:'vec3 sc_=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vO=position*sc_;vNn=normal;vId=instanceMatrix[3].x*.13+instanceMatrix[3].z*.7;',
        fd:'varying vec3 vO;varying vec3 vNn;varying float vId;float bh(vec2 p){return fract(sin(dot(p,vec2(27.1,61.7)))*43758.5);}float wLit;',
        c:`{vec2 q=vec2(abs(vNn.x)>.5?vO.z:vO.x,vO.y)/${key?'vec2(1.9,1.65)':'vec2(3.1,3.3)'};vec2 id=floor(q),f=fract(q);float fw=clamp(1.-max(FW(q.x),FW(q.y))*1.6,0.,1.);float wn=step(abs(vNn.y),.5)*mix(.3,step(.2,f.x)*step(f.x,.8)*step(.28,f.y)*step(f.y,.82),fw);float r=bh(id+floor(vId));wLit=wn*step(${night?'.42':'2.'},r);
          vec3 gl=mix(vec3(.05,.08,.11),horizonC(reflect(normalize(vW-cameraPosition),vec3(0.,.0,1.)))*.5,.45);diffuseColor.rgb=mix(diffuseColor.rgb*(.86+.14*texture2D(tN,vW.xz*.02+vW.y*.02).r),gl,wn*.85);if(vNn.y>.5){${roof}}}`,e:'totalEmissiveRadiance+=wLit*vec3(1.,.7,.36)*1.5;'});

// glowing points and sprites thin out in fog, though they reach further than the ground does
const glowFog=m=>{m.onBeforeCompile=s=>{s.uniforms.uFogD=U.uFogD;s.vertexShader='varying float vFd;'+s.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\nvFd=-mvPosition.z;'+(m.isPointsMaterial?'gl_PointSize=max(gl_PointSize,min(5.,900./max(vFd,1.)*9.));':''));s.fragmentShader='varying float vFd;uniform float uFogD;'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=exp(-pow(vFd*uFogD*.5,1.35));').replace('#include <alphatest_fragment>','#include <alphatest_fragment>\ndiffuseColor.a*=1.;')};m.customProgramCacheKey=()=>'glowFog'+m.type;return m};
// tileable noise textures: tN = four noise channels, tM = normals
(function(){const S=256,ch=[];
  const grad=(ix,iy,o)=>{const h=Math.sin(ix*127.1+iy*311.7+o*74.7)*43758.5453,a=(h-Math.floor(h))*6.28318;return[Math.cos(a),Math.sin(a)]};
  const per2=(x,y,P,o)=>{const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),g=(i,j)=>{const q=grad((X+i)%P,(Y+j)%P,o);return q[0]*(fx-i)+q[1]*(fy-j)};return lerp(lerp(g(0,0),g(1,0),u),lerp(g(0,1),g(1,1),u),v)};
  const tile=(per,oct,off)=>{const a=new Float32Array(S*S);let lo=9,hi=-9;for(let y=0;y<S;y++)for(let x=0;x<S;x++){let s=0,am=.5,f=per;for(let o=0;o<oct;o++){s+=am*per2(x/S*f,y/S*f,f,off+o);am*=.55;f*=2}
      a[y*S+x]=s;lo=Math.min(lo,s);hi=Math.max(hi,s)}for(let i=0;i<a.length;i++)a[i]=clamp((a[i]-lo)/(hi-lo)*1.5-.25,0,1);return a};
  ch.push(tile(3,5,1),tile(4,5,20),tile(7,4,40),tile(12,4,60));
  const d=new Uint8Array(S*S*4),m=new Uint8Array(S*S*4),h=ch[1];
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x;for(let c=0;c<4;c++)d[i*4+c]=ch[c][i]*255;
    const gx=h[y*S+(x+1)%S]-h[y*S+(x+S-1)%S],gy=h[((y+1)%S)*S+x]-h[((y+S-1)%S)*S+x];m[i*4]=clamp(128+gx*900,0,255);m[i*4+1]=clamp(128+gy*900,0,255);m[i*4+2]=255;m[i*4+3]=255}
  for(const[k,a]of[['tN',d],['tM',m]]){const t=new T.DataTexture(a,S,S);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;U[k].value=t}
})();
const canvasTex=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
const glowTex=canvasTex(64,64,(g)=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.1,'rgba(255,255,255,.62)');r.addColorStop(.28,'rgba(255,255,255,.17)');r.addColorStop(.55,'rgba(255,255,255,.04)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64)});
const puffTex=RA.Surf.puff;

// ---------------------------------------------------------------- geometry helpers
function merge(list){ // [geometry, colour?]
  const P=[],Nn=[],UV=[],Co=[];for(let[g,c]of list){g=g.index?g.toNonIndexed():g;const k=C(c||'#fff'),n=g.attributes.position.count,cl=g.attributes.color;P.push(...g.attributes.position.array);Nn.push(...g.attributes.normal.array);
    if(g.attributes.uv)UV.push(...g.attributes.uv.array);else for(let i=0;i<n;i++)UV.push(0,0);for(let i=0;i<n;i++)cl?Co.push(cl.getX(i)*k.r,cl.getY(i)*k.g,cl.getZ(i)*k.b):Co.push(k.r,k.g,k.b)}
  const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(P,3));o.setAttribute('normal',new T.Float32BufferAttribute(Nn,3));o.setAttribute('uv',new T.Float32BufferAttribute(UV,2));o.setAttribute('color',new T.Float32BufferAttribute(Co,3));return o}
const at=(g,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1)=>{g.scale(...(Array.isArray(s)?s:[s,s,s]));if(rx)g.rotateX(rx);if(ry)g.rotateY(ry);if(rz)g.rotateZ(rz);g.translate(x,y,z);return g};
function loft(sec,seg=28){ // sections [z, y, halfWidth, halfHeight, squareness]
  const P=[],UV=[],I=[],z0=sec[0][0],z1=sec[sec.length-1][0];
  sec.forEach(([z,y,rx,ry,e=2])=>{for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2,s=Math.sin(a),c=Math.cos(a),q=2/e;P.push(Math.sign(s)*Math.abs(s)**q*rx,y+Math.sign(c)*Math.abs(c)**q*ry,z);UV.push(i/seg,(z-z0)/(z1-z0))}});
  for(let j=0;j<sec.length-1;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+seg+1;I.push(a,b,a+1,b,b+1,a+1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));g.setIndex(I);g.computeVertexNormals();
  const n=g.attributes.normal;for(let j=0;j<sec.length;j++){const a=j*(seg+1),b=a+seg,v=new T.Vector3(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z)}return g}
const spline=(k,m)=>{const o=[];for(let i=0;i<k.length-1;i++){const a=k[Math.max(0,i-1)],b=k[i],c=k[i+1],d=k[Math.min(k.length-1,i+2)];for(let j=0;j<m;j++){const t=j/m;o.push(b.map((_,q)=>{const p0=a[q]??2,p1=b[q]??2,p2=c[q]??2,p3=d[q]??2;const v=.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t*t*t);return q>1?Math.max(.005,v):v}))}}o.push(k[k.length-1]);return o};
const FOIL=[[0,0],[.02,.035],[.08,.075],[.2,.105],[.35,.112],[.55,.09],[.78,.045],[1,.004],[.78,-.008],[.5,-.022],[.25,-.035],[.08,-.032],[.02,-.02]];
function wing(st,vertical){ // stations [span, y, leadingZ, chord, thickness]
  const P=[],UV=[],I=[],n=FOIL.length;st.forEach(([x,y,z,c,t=1])=>{FOIL.concat([FOIL[0]]).forEach((f,i)=>{const yy=(vertical?(i<=7?.5:-.5)*Math.abs(f[1])*1.2:f[1])*c*t;P.push(...(vertical?[yy,x,z+f[0]*c]:[x,y+yy,z+f[0]*c]));UV.push(x/st[st.length-1][0],f[0])})});
  const m=n+1;for(let j=0;j<st.length-1;j++)for(let i=0;i<n;i++){const a=j*m+i,b=a+m;I.push(a,a+1,b,b,a+1,b+1)}
  const e=(st.length-1)*m;for(let i=1;i<n-1;i++)I.push(e,e+i,e+i+1);
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));g.setIndex(I);g.computeVertexNormals();return g}
function mirror(g){const h=g.clone();h.scale(-1,1,1);const i=h.index.array;for(let k=0;k<i.length;k+=3){const t=i[k];i[k]=i[k+1];i[k+1]=t}h.computeVertexNormals();return h}
const strut=(a,b,r)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),g=new T.CylinderGeometry(r,r,d.length(),6);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));const m=A.add(B).multiplyScalar(.5);g.translate(m.x,m.y,m.z);return g};

// ---------------------------------------------------------------- the airliners. One unit is 2 m.
const SHAPE={ // length, radius, half span, wing root chord, engine count/place, engine size, window rows, livery accent
 kite:{L:19.4,R:1,S:8.9,C:3.5,eng:[.34],er:.62,deck:1,ac:'#f0442c',ac2:'#22262c'},
 swift:{L:15.6,R:.78,S:7.1,C:2.6,rear:1,er:.46,deck:1,ac:'#0f8f8a',ac2:'#22262c'},
 heron:{L:31,R:1.5,S:15.2,C:6,eng:[.33],er:1.02,deck:1,ac:'#2348c9',ac2:'#22262c'},
 queen:{L:35,R:1.62,S:17.4,C:7.2,eng:[.33,.6],er:.86,deck:2,hump:1,ac:'#8a1538',ac2:'#22262c'}};
const fanTex=canvasTex(256,256,g=>{g.fillStyle='#0c0e11';g.fillRect(0,0,256,256);g.translate(128,128);for(let i=0;i<22;i++){g.rotate(Math.PI/11);const q=g.createLinearGradient(-12,0,14,0);q.addColorStop(0,'#1a1e24');q.addColorStop(.55,'#8f98a3');q.addColorStop(1,'#23272e');g.fillStyle=q;g.beginPath();g.moveTo(-4,-30);g.quadraticCurveTo(-20,-80,-2,-124);g.lineTo(18,-121);g.quadraticCurveTo(0,-80,9,-30);g.fill()}
  g.fillStyle='#2b3038';g.beginPath();g.arc(0,0,36,0,7);g.fill();g.strokeStyle='#e9edf2';g.lineWidth=6;g.lineCap='round';g.beginPath();for(let a=0;a<9;a+=.2){const r=4+a*3.1;a?g.lineTo(Math.cos(a)*r,Math.sin(a)*r):g.moveTo(r,0)}g.stroke()});
function livery(k,sh){
  const q_=(sh.ts||1)*(RA.Phone&&RA.Phone.on?sh.ts?.8:.5:1),W=1024*q_,H=4096*q_,L=sh.L,cir=6.283*sh.R,px=W/cir,py=H/L,win=[];
  const paint=(c,em)=>{const w=W,h=H;c.fillStyle=em?'#000':'#f4f6f8';c.fillRect(0,0,w,h);
    if(!em){ // belly, tail sweep, panel lines
      c.fillStyle='#c4cad1';c.fillRect(.385*w,.1*h,.23*w,.72*h);
      for(const s of[0,1]){c.save();if(s){c.translate(w,0);c.scale(-1,1)}c.fillStyle=sh.ac;c.beginPath();c.moveTo(0,.7*h);c.bezierCurveTo(.12*w,.74*h,.3*w,.8*h,.5*w,.985*h);c.lineTo(.5*w,h);c.lineTo(0,h);c.fill();c.strokeStyle=sh.ac2;c.lineWidth=7;c.beginPath();c.moveTo(0,.682*h);c.bezierCurveTo(.14*w,.724*h,.32*w,.79*h,.5*w,.965*h);c.stroke();c.restore()}
      c.strokeStyle='rgba(30,38,50,.13)';c.lineWidth=1.5;for(let y=.1;y<.95;y+=.043){c.beginPath();c.moveTo(0,y*h);c.lineTo(w,y*h);c.stroke()}for(const u of[.12,.34,.66,.88]){c.beginPath();c.moveTo(u*w,.09*h);c.lineTo(u*w,.9*h);c.stroke()}
      for(let i=0;i<900;i++){c.fillStyle=`rgba(40,44,52,${Math.random()*.035})`;c.fillRect(Math.random()*w,Math.random()*h,1.5,8+Math.random()*60)}}
    const rows=sh.deck===2?[.165,.262]:[.215],v0=sh.deck===2?.13:.125,v1=.8;
    for(const u of rows)for(const s of[u,1-u]){ // cabin windows and doors
      const step=.27*py;let n=0;for(let y=v0*h;y<v1*h;y+=step){n++;const d=[.125,.36,.79].some(q=>Math.abs(y/h-q)<.0075);if(d)continue;const lit=Math.random()<.72;c.beginPath();c.roundRect(s*w-.1*px,y-.066*py,.2*px,.132*py,.05*py);if(em){if(lit){c.fillStyle=Math.random()<.2?'#ffe9c4':'#ffcf8a';c.fill()}}else{c.fillStyle='#1b232d';c.fill();c.strokeStyle='#aab2bc';c.lineWidth=2;c.stroke()}}
      if(!em)for(const q of[.125,.36,.79]){c.strokeStyle='rgba(40,48,60,.7)';c.lineWidth=3;c.beginPath();c.roundRect(s*w-.42*px,q*h-.2*py,.92*px,.4*py,.09*py);c.stroke();c.fillStyle='#1b232d';c.beginPath();c.roundRect(s*w-.17*px,q*h-.05*py,.17*px,.1*py,4);c.fill()}}
    if(!em){ // titles
      for(const[u,r]of sh.deck===2?[[.1,-1],[.9,1]]:[[.125,-1],[.875,1]]){c.save();c.translate(u*w,.24*h);c.rotate(r*Math.PI/2);c.scale(py/px,1);c.fillStyle=sh.ac2;c.font=`700 ${.74*px}px Saira, Arial, sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(sh.nm||'KITARI',0,0);c.restore()}
      for(const[u,r]of[[.3,-1],[.7,1]]){c.save();c.translate(u*w,.72*h);c.rotate(r*Math.PI/2);c.scale(py/px,1);c.fillStyle=sh.ac2;c.font=`600 ${.3*px}px Saira, Arial, sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText('5N-'+(sh.reg||k.slice(0,3).toUpperCase()),0,0);c.restore()}
      // flight deck glass
      for(const s of[0,1]){c.save();c.translate(w/2,0);if(s)c.scale(-1,1);c.translate(-w/2,0);c.fillStyle='#0c1117';const q=(a)=>{c.beginPath();a.forEach((p,i)=>c[i?'lineTo':'moveTo'](p[0]*w,p[1]*h));c.closePath();c.fill();c.strokeStyle='#5d6671';c.lineWidth=2.5;c.stroke()};
        q([[.006,.047],[.083,.05],[.09,.073],[.006,.069]]);q([[.092,.0505],[.15,.057],[.155,.08],[.1,.0745]]);q([[.158,.0585],[.198,.069],[.196,.084],[.164,.081]]);c.restore()}}};
  const mk=em=>{const t=canvasTex(em?W/2:W,em?H/2:H,c=>{if(em)c.scale(.5,.5);paint(c,em)});t.flipY=false;return t};return[mk(0),mk(1)]}
function buildPlane(id,opt){
  const g=new T.Group(),sh={...SHAPE[id],...opt},{L,R,S,C}=sh,Z=f=>(f-.5)*L,u=g.userData;
  const[skin,lit]=livery(id,sh),env={envMapIntensity:1.15};
  const body=std({map:skin,emissiveMap:lit,emissive:'#ffffff',emissiveIntensity:0,roughness:.24,metalness:.05,...env},'plane'),grey=std({vertexColors:true,roughness:.36,metalness:.25,...env},'planeV'),metal=std({color:'#dfe5ec',roughness:.14,metalness:1,envMapIntensity:1.3},'plane'),dark=std({vertexColors:true,roughness:.6,metalness:.3},'planeV'),glass=std({color:'#0a0f15',roughness:.05,metalness:.7,envMapIntensity:2},'plane');
  const add=(ge,m,p=g)=>{const o=new T.Mesh(ge,m);o.castShadow=true;p.add(o);return o};
  const pr=[[0,.01,-.24],[.004,.14,-.24],[.012,.3,-.22],[.026,.49,-.17],[.045,.67,-.11],[.066,.81,-.06],[.09,.91,-.025],[.118,.98,-.005],[.15,1,0],[.4,1,0],[.64,1,0],[.72,.94,.05],[.8,.77,.18],[.87,.56,.31],[.93,.35,.43],[.975,.16,.52],[1,.05,.55]];
  add(loft(spline(pr.map(([f,r,y])=>[Z(f),y*R+(sh.deck===2?.2*R*r:0),r*R,r*R*(sh.deck===2?1.24:1),sh.deck===2?2.15:2]),4),40),body);
  // wings
  const w=[],wy=-.52*R,wz=Z(sh.rear?.47:.385),sw=.52,le=x=>wz+x*sw,di=x=>wy+x*.085,ch=x=>x<S*.36?lerp(C,C*.58,x/(S*.36)):lerp(C*.58,C*.2,(x-S*.36)/(S*.64)),st=[];
  for(const f of[.02,.16,.36,.55,.75,.92,1])st.push([S*f,di(S*f),le(S*f),ch(S*f),1.05-f*.25]);const W1=wing(st),both=(ge,c,a=w)=>{a.push([ge,c],[mirror(ge),c])};both(W1,'#b9c1ca');
  const lead=wing(st.map(([x,y,z,c,t])=>[x,y+.004,z-.02,c*.1,t*5.2]));lead.scale(1,1,1);
  const wl=wing([[0,0,le(S)+.1,C*.19,.5],[S*.05,0,le(S)+S*.075,C*.12,.55],[S*.125,0,le(S)+S*.13,C*.06,.6]],1);for(const s of[-1,1]){const q=wl.clone();q.rotateZ(-s*.22);q.translate(s*S*.995,di(S)-.01,0);w.push([q,sh.ac])}
  // belly fairing
  w.push([loft(spline([[wz-C*.35,-.55*R,.1*R,.1*R],[wz,-.62*R,.82*R,.5*R],[wz+C*.55,-.64*R,.88*R,.52*R],[wz+C*1.05,-.6*R,.7*R,.42*R],[wz+C*1.4,-.5*R,.1*R,.1*R]],5),24),'#c4cad1']);
  // tail
  const tz=Z(.845),tH=sh.rear?.36*S:.3*S*1.42,fin=wing([[0,0,tz-.02*L,C*.92,.42],[tH*.25,0,tz+tH*.2,C*.78,.42],[tH,0,tz+tH*.86,C*.34,.42]],1);
  const ft=canvasTex(512,512,c=>{c.fillStyle=sh.ac;c.fillRect(0,0,512,512);c.fillStyle='#fff';c.save();c.translate(250,250);c.rotate(-Math.PI/2);c.scale(.95,.95);c.beginPath();c.moveTo(-190,-40);c.quadraticCurveTo(-60,-60,0,30);c.quadraticCurveTo(60,-60,190,-40);c.quadraticCurveTo(80,-10,0,120);c.quadraticCurveTo(-80,-10,-190,-40);c.fill();c.restore()});
  const fmt_=std({map:ft,emissiveMap:ft,emissive:'#ffffff',emissiveIntensity:0,roughness:.26,...env},'plane');u.fin=fmt_;const fm=add(fin,fmt_);fm.position.y=(sh.deck===2?.62:.45)*R;fm.position.z=0;
  const hy=sh.rear?.45*R+tH*.97:.4*R,hz=sh.rear?tz+tH*.84:Z(.885),hs=S*.36;both(wing([[0,hy,hz,C*.5,.5],[hs,hy+hs*.06,hz+hs*.55,C*.2,.5]]),'#b9c1ca');
  add(merge(w),grey);
  // engines
  const er=sh.er,EN=[];(sh.rear?[[R+er*1.12,.3*R,Z(.72)]]:sh.eng.map(f=>[S*f,di(S*f)-er*1.12-.08*R,le(S*f)-er*1.1])).forEach(([x,y,z])=>{for(const s of[-1,1])EN.push([s*x,y,z,s])});
  const nac=[],lip=[],dk=[];u.fans=[];u.eng=[];for(const[x,y,z,s]of EN){
    nac.push([at(loft(spline([[-er*1.42,0,er*.94,er*.96],[-er*1.1,0,er*1.06,er*1.08],[-er*.4,0,er*1.1,er*1.12],[er*.6,0,er*1,er*1.02],[er*1.35,.02,er*.78,er*.78]],4),32),x,y,z),'#eef1f4']);
    nac.push([at(loft([[er*.6,0,er*.7,er*.7],[er*1.6,0,er*.52,er*.52],[er*2.1,0,er*.34,er*.34]],24),x,y,z),'#6b7078'],[at(new T.ConeGeometry(er*.3,er*.9,20).rotateX(Math.PI/2),x,y,z+er*2.3),'#4a4e55']);
    lip.push([at(new T.TorusGeometry(er*.93,er*.075,12,40),x,y,z-er*1.42)]);dk.push([at(new T.CylinderGeometry(er*.9,er*.86,er*.75,30,1,true).rotateX(Math.PI/2),x,y,z-er*1.05),'#3a3f47'],[at(new T.CylinderGeometry(er*.7,er*.77,.02,24).rotateX(Math.PI/2),x,y,z+er*1.32),'#15171b']);
    const f=new T.Mesh(new T.CircleGeometry(er*.9,36),new T.MeshStandardMaterial({map:fanTex,roughness:.45,metalness:.6}));f.rotation.y=Math.PI;f.position.set(x,y,z-er*.82);g.add(f);u.fans.push(f);u.eng.push([x,y,z]);
    if(sh.rear)nac.push([at(new T.BoxGeometry(R*.5+er*.4,.13,er*1.7),x-s*(er*.9),y,z+.1),'#eef1f4']);else nac.push([at(loft(spline([[-er*.9,0,.05,.05],[-er*.3,.06,.1,er*.35],[er*1.2,.16,.1,er*.42],[er*2.6,.2,.03,.1]],4),14),x,y+er*1.02,z),'#dde2e7'])}
  // the inside of the cowl is seen from the front, so draw both faces
  dark.side=T.DoubleSide;add(merge(nac),grey);add(merge(lip),metal);
  // antennas, exit cone
  dk.push([at(new T.BoxGeometry(.03,.22*R,.3),0,R*1.05,Z(.3)),'#e6eaee'],[at(new T.BoxGeometry(.03,.18*R,.26),0,-R*1.05,Z(.28)),'#e6eaee']);add(merge(dk),dark);
  // flaps: a hinged pair behind each wing
  u.flaps=[];for(const s of[-1,1]){const F=new T.Group(),a=S*.12,b=S*.62,mz=x=>le(x)+ch(x)*.8;const q=wing([[a,0,mz(a),ch(a)*.27,.8],[S*.36,di(S*.36)-di(a),mz(S*.36),ch(S*.36)*.27,.8],[b,di(b)-di(a),mz(b),ch(b)*.25,.8]]);const m=add(s<0?mirror(q):q,grey0,F);F.position.y=di(a)-.02;F.userData={z:mz(S*.3)};g.add(F);u.flaps.push(F)}
  // landing gear
  u.gear=new T.Group();const leg=(x,y,z,r,n,ax)=>{const l=[],H_=PG[id];l.push([strut([x,y,z],[x,-H_+r,z],r*.24),'#c9ced4'],[strut([x,y*.7-.3*H_,z-.05],[x,y,z+r*3],r*.13),'#9aa1a9']);for(let a=0;a<ax;a++)for(const s of n===2?[-1,1]:[0]){const wz_=z+(a-(ax-1)/2)*r*2.3,wx=x+s*r*.62;l.push([at(new T.TorusGeometry(r*.68,r*.32,12,24),wx,-H_+r,wz_,0,Math.PI/2),'#14161a'],[at(new T.CylinderGeometry(r*.44,r*.44,r*.42,14),wx,-H_+r,wz_,0,0,Math.PI/2),'#cdd2d8'])}const m=new T.Mesh(merge(l),dark);m.castShadow=true;u.gear.add(m)};
  leg(0,-.55*R,Z(.12),.2*R**.6,2,1);const mg=sh.rear?R*1.5:R*1.75;for(const s of[-1,1])leg(s*mg,-.6*R,wz+C*.78,.29*R**.6,2,id==='kite'||id==='swift'?1:2);if(id==='queen')for(const s of[-1,1])leg(s*R*.6,-.6*R,wz+C*1.1,.29*R**.6,2,2);g.add(u.gear);
  // lights
  const lamp=(x,y,z,c,s)=>{const o=new T.Sprite(new T.SpriteMaterial({map:glowTex,color:new T.Color(c).multiplyScalar(2.4),blending:T.AdditiveBlending,depthWrite:false,transparent:true}));o.position.set(x,y,z);o.scale.setScalar(s);g.add(o);return o};
  const ty=di(S),tzz=le(S)+C*.1;u.lamps=[lamp(-S-.05,ty,tzz,'#ff2a20',1.7),lamp(S+.05,ty,tzz,'#1dff62',1.7)];u.strobe=[lamp(-S,ty,tzz+.3,'#fff',2.6),lamp(S,ty,tzz+.3,'#fff',2.6),lamp(0,.55*R,Z(1),'#fff',1.8)];u.beacon=[lamp(0,(sh.deck===2?1.5:1.1)*R,Z(.45),'#ff2418',2.6),lamp(0,-1.15*R,Z(.45),'#ff2418',2.6)];u.land=[lamp(-R*1.1,wy+.05,wz+.1,'#fff6e0',5.5),lamp(R*1.1,wy+.05,wz+.1,'#fff6e0',5.5)];
  u.body=body;u.tip=[S+.1,ty+.1,le(S)+C*.2];u.size=L/19.4;u.R=R;u.L=L;u.eye=[0,.36*R,Z(.075)];u.ext=[...g.children];u.g=1;u.f=1;u.w=0;u.high=PG[id];return g}
const PG=Object.fromEntries(RA.PLANES.map(p=>[p.id,p.gear])),grey0=std({color:'#aeb6bf',roughness:.4,metalness:.2},'plane');

// ---------------------------------------------------------------- the film look: bloom, sun shafts, rain on the lens, grade
const st_dust=k=>k===LOOKS.dust;
class Film{
  constructor(r){this.r=r;this.ok=r.capabilities.isWebGL2&&!!(r.extensions.get('EXT_color_buffer_float')||r.extensions.get('EXT_color_buffer_half_float'));if(!this.ok)return;
    this.cam=new T.OrthographicCamera(-1,1,1,-1,0,1);this.q=new T.Mesh(new T.PlaneGeometry(2,2));this.q.frustumCulled=false;this.sc=new T.Scene();this.sc.add(this.q);
    const vs='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',M=(u,f)=>new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:'varying vec2 v;'+SS+'\n'+f,depthTest:false,depthWrite:false});
    this.down=M({t:{value:null},p:{value:new T.Vector2},k:{value:0}},`uniform sampler2D t;uniform vec2 p;uniform float k;void main(){vec3 c=min(texture2D(t,v).rgb,vec3(30.))*4.;c+=min(texture2D(t,v+p).rgb,vec3(30.))+min(texture2D(t,v-p).rgb,vec3(30.))+min(texture2D(t,v+vec2(p.x,-p.y)).rgb,vec3(30.))+min(texture2D(t,v+vec2(-p.x,p.y)).rgb,vec3(30.));c/=8.;if(k>0.){float l=max(c.r,max(c.g,c.b));c*=ss(k,k*2.2,l);}gl_FragColor=vec4(c,1.);}`);
    this.upm=M({t:{value:null},b:{value:null},p:{value:new T.Vector2}},'uniform sampler2D t,b;uniform vec2 p;void main(){vec3 c=texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb;gl_FragColor=vec4(c*.25*.85+texture2D(b,v).rgb,1.);}');
    this.ray=M({t:{value:null},s:{value:new T.Vector2},a:{value:1}},'uniform sampler2D t;uniform vec2 s;uniform float a;void main(){vec2 d=(s-v)*'+(HI?'.032':'.05')+';vec2 u=v+d*fract(sin(dot(v,vec2(12.9,78.2)))*43758.5);vec3 c=vec3(0.);float w=1.;for(int i=0;i<'+(HI?26:16)+';i++){c+=texture2D(t,u).rgb*w;u+=d;w*=.93;}gl_FragColor=vec4(min(c,vec3(20.))*a,1.);}');
    this.out=M({t:{value:null},b:{value:null},y:{value:null},s:{value:new T.Vector2},a:{value:1},asp:{value:1},wet:{value:0},time:{value:0},shake:{value:0},tint:{value:C('#fff')},sat:{value:1.08},fade:{value:0},seat:{value:0},hd:{value:null},hk:{value:0},aa:{value:0},px:{value:new T.Vector2}},`uniform sampler2D t,b,y,hd;uniform float hk,aa;uniform vec2 s;uniform float a,asp,wet,time,shake,sat,fade,seat;uniform vec2 px;uniform vec3 tint;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
      vec3 drops(vec2 q,float sc,float run){q*=sc;q.y+=run*time;vec2 id=floor(q);float r=h(id+floor(sc));vec2 f=fract(q)-.5,o=(vec2(h(id+3.1),h(id+7.7))-.5)*.56;float life=fract(time*(.06+r*.13)+r*9.);float rad=(.1+.17*h(id+1.7))*ss(0.,.05,life)*ss(1.,.55,life)*step(r,wet*.75);vec2 d=(f-o)*vec2(1.,.8);float l=length(d);if(rad<.02)return vec3(0.);float m=1.-ss(rad*.5,rad,l);return vec3(d/rad*m,m);}
      // stair-stepped edges are blended along their own direction, for machines that draw without smoothing
      vec3 tq(vec2 u){vec3 k=min(texture2D(t,u).rgb,vec3(60.));return k/(1.+max(k.r,max(k.g,k.b)));}
      vec3 soft(vec2 u,vec3 c0){const vec3 W=vec3(.3,.59,.11);vec3 m=c0/(1.+max(c0.r,max(c0.g,c0.b)));float M=dot(m,W),a1=dot(tq(u+vec2(-px.x,px.y)),W),b1=dot(tq(u+px),W),c1=dot(tq(u-px),W),d1=dot(tq(u+vec2(px.x,-px.y)),W),lo=min(M,min(min(a1,b1),min(c1,d1))),hi=max(M,max(max(a1,b1),max(c1,d1)));if(hi-lo<max(.02,hi*.09))return c0;
        vec2 d=vec2(c1+d1-a1-b1,a1+c1-b1-d1);d=clamp(d/(min(abs(d.x),abs(d.y))+max((a1+b1+c1+d1)*.03,.008)),-6.,6.)*px;vec3 A=.5*(tq(u-d/6.)+tq(u+d/6.)),B=A*.5+.25*(tq(u-d*.5)+tq(u+d*.5));float l=dot(B,W);B=l<lo||l>hi?A:B;return B/max(1.-max(B.r,max(B.g,B.b)),.016);}
      void main(){vec2 u=v,q=vec2((v.x-.5)*asp,v.y-.5);float mk=0.;if(wet>.01){vec3 d=drops(q,7.,0.)+drops(q+3.7,13.,0.)+drops(q*vec2(1.,.6)+9.1,5.,.35);u-=d.xy*.024;mk=min(1.,d.z);}
        vec2 e=(v-.5);float ab=(.0011+shake*.0035)*dot(e,e)*4.*(1.-seat);vec3 c=texture2D(t,u).rgb;if(ab>0.){c.r=texture2D(t,u+e*ab).r;c.b=texture2D(t,u-e*ab).b;}c=min(c,vec3(60.));if(aa>.5)c=soft(u,c);
        // a little crispness: compare with the four neighbours
        vec3 nb=min(texture2D(t,u+vec2(px.x,0.)).rgb,vec3(3.))+min(texture2D(t,u-vec2(px.x,0.)).rgb,vec3(3.))+min(texture2D(t,u+vec2(0.,px.y)).rgb,vec3(3.))+min(texture2D(t,u-vec2(0.,px.y)).rgb,vec3(3.));vec3 cc=min(c,vec3(3.)),df=cc-nb*.25;c=max(c+df*.42/(1.+4.*abs(df)),0.);
        if(hk>0.){vec4 k=texture2D(hd,u);c=mix(c,min(k.rgb,vec3(60.)),k.a);}
        vec3 bl=texture2D(b,u).rgb;c+=bl*.075;c+=texture2D(y,u).rgb*.05;c=mix(c,c*1.12+bl*.08,mk);
        // lens ghosts from the sun
        if(a>.01){vec2 g=(vec2(.5)-s);float o=0.;vec3 gh=vec3(0.);for(int i=1;i<5;i++){float k=float(i);vec2 p=s+g*(k*.52+.35);float r=.018+.022*fract(k*.63);float dd=length((v-p)*vec2(asp,1.));gh+=vec3(1.,.75+.1*k*.5,.55+.12*k)*ss(r,r*.82,dd)*(.035+.03*fract(k*.37));}float sun=max(texture2D(b,clamp(s,0.,1.)).r,0.);c+=gh*min(sun*.25,1.)*a*(1.-seat);c+=vec3(.5,.65,1.)*(1.-seat)*exp(-abs(v.y-s.y)*210.)*exp(-abs(v.x-s.x)*3.2)*min(sun*.14,.5)*a;}
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat)*tint;c=pow(max(c,0.)/.2,vec3(1.13))*.2;c*=1.-dot(e*vec2(.95,1.05),e*vec2(.95,1.05))*mix(.55,.26,seat);gl_FragColor=vec4(max(c,0.),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(h(v*vec2(913.,517.)+fract(time)*37.)-.5)*.007;gl_FragColor.rgb*=1.-fade;}`)}
  // w h: the picture as worked out. W H: the picture as shown. When the two differ the instruments are drawn again at the size shown
  size(w,h,W=w,H=h){if(!this.ok)return;const o={type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false};this.main&&[this.main,this.rt,...this.d,...this.up].forEach(x=>x.dispose());this.hd&&this.hd.dispose();this.hd=W>w*1.06?new T.WebGLRenderTarget(W,H,{...o,depthBuffer:true,samples:0}):null;this.main=new T.WebGLRenderTarget(w,h,{...o,depthBuffer:true,samples:this.msaa??(HI?4:2)});this.d=[];this.up=[];let a=w,b=h;const n=HI?6:5;for(let i=0;i<n;i++){a=Math.max(2,a>>1);b=Math.max(2,b>>1);this.d.push(new T.WebGLRenderTarget(a,b,o));if(i<n-1)this.up.push(new T.WebGLRenderTarget(a,b,o))}this.rt=new T.WebGLRenderTarget(Math.max(2,w>>2),Math.max(2,h>>2),o)}
  pass(m,to){this.q.material=m;this.r.setRenderTarget(to);this.r.render(this.sc,this.cam)}
  draw(scene,cam,o,over){const r=this.r,gl=r.getContext(),
    // the flight deck goes first and keeps the nearest slice of depth, so nothing hidden behind it is worked out. Rain and glass go on last
    all=()=>{if(!over){r.render(scene,cam);return}const c=over.cam,D=.06;gl.depthRange(0,D);c.layers.set(0);r.render(over.scene,c);r.autoClear=false;gl.depthRange(D,1);r.render(scene,cam);gl.depthRange(0,D);c.layers.set(1);const a=over.scene.matrixWorldAutoUpdate;over.scene.matrixWorldAutoUpdate=false;r.render(over.scene,c);over.scene.matrixWorldAutoUpdate=a;c.layers.set(0);gl.depthRange(0,1);r.autoClear=true};if(!this.ok||this.off){r.setRenderTarget(null);all();return}
    r.setRenderTarget(this.main);all();const px=(m,t)=>m.uniforms.p.value.set(1/t.width,1/t.height);
    this.d.forEach((d,i)=>{const s=i?this.d[i-1]:this.main;this.down.uniforms.t.value=s.texture;this.down.uniforms.k.value=i?0:o.th;px(this.down,s);this.pass(this.down,d)});let last=this.d[this.d.length-1];for(let i=this.up.length-1;i>=0;i--){this.upm.uniforms.t.value=last.texture;this.upm.uniforms.b.value=this.d[i].texture;px(this.upm,last);this.pass(this.upm,this.up[i]);last=this.up[i]}
    if(over&&this.hd){const c=over.cam,S=over.scene,sm=r.shadowMap,au=sm.autoUpdate,mu=S.matrixWorldAutoUpdate,ca=r.getClearAlpha();sm.autoUpdate=false;S.matrixWorldAutoUpdate=false;r.setClearAlpha(0);r.setRenderTarget(this.hd);this.dm=this.dm||new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2});S.overrideMaterial=this.dm;c.layers.set(0);const cw=over.crew;if(cw)cw.bulk(false);r.render(S,c);if(cw)cw.bulk(true);S.overrideMaterial=null;r.autoClear=false;c.layers.set(2);r.render(S,c);c.layers.set(0);r.autoClear=true;r.setClearAlpha(ca);sm.autoUpdate=au;S.matrixWorldAutoUpdate=mu}
    const R=this.ray.uniforms;R.t.value=this.d[1].texture;R.s.value.copy(o.sun);R.a.value=o.sunA;this.pass(this.ray,this.rt);
    const O=this.out.uniforms;O.t.value=this.main.texture;O.b.value=last.texture;O.y.value=this.rt.texture;O.s.value.copy(o.sun);O.a.value=o.sunA;O.asp.value=this.main.width/this.main.height;O.wet.value=o.wet;O.time.value=o.t;O.shake.value=o.shake;O.tint.value.set(o.tint);O.sat.value=o.sat;O.fade.value=o.fade||0;O.seat.value=over?1:0;O.hk.value=over&&this.hd?1:0;O.aa.value=(this.msaa??2)?0:1;O.hd.value=over&&this.hd?this.hd.texture:null;O.px.value.set(1/this.main.width,1/this.main.height);this.pass(this.out,null)}
}

// ---------------------------------------------------------------- the renderer and one loaded world
class View{
  constructor(canvas){
    const r=this.r=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});r.toneMapping=T.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
    this.film=new Film(r);this.ratio=Math.min(devicePixelRatio||1,HI?1.75:1.5);this.scene=new T.Scene();this.cam=new T.PerspectiveCamera(60,1,.6,20000);this.scene.add(this.cam);
    this.sun=new T.DirectionalLight('#fff',3);this.sun.castShadow=true;const s=this.sun.shadow;s.mapSize.set(HI?2048:1024,HI?2048:1024);Object.assign(s.camera,{left:-70,right:70,top:70,bottom:-70,near:10,far:1400});s.bias=-.0006;s.normalBias=.12;
    this.hemi=new T.HemisphereLight('#fff','#555',1);this.scene.add(this.sun,this.sun.target,this.hemi);
    this.sky=new T.Mesh(new T.SphereGeometry(1,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:withU({}),
      vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position.z=gl_Position.w*.999999;}',
      fragmentShader:GLSL+`varying vec3 vD;float h21(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      void main(){vec3 v=normalize(vD);vec3 c=skyC(v);float s=max(dot(v,uSun),0.);
        if(uNight>.5&&v.y>0.){vec3 q=v*170.;vec3 id=floor(q);float r=h21(id.xy+id.z*7.3);if(r>.993){float d=length(fract(q)-.5);c+=ss(.42,.0,d)*vec3(.8,.88,1.)*(.4+.6*h21(id.yz))*ss(.05,.35,v.y);}}
        float disc=uNight>.5?ss(.99955,.9997,s)*1.6:ss(.99988,.99995,s)*42.;float veil=1.;
        if(v.y>.005){vec2 p=v.xz/(v.y+.12);float n=texture2D(tN,p*.09+uTime*.0009).r*.62+texture2D(tN,p*.27+uTime*.0016+.3).g*.38;float k=ss(1.-uCover,1.35-uCover,n)*ss(.0,.16,v.y);
          vec3 cl=mix(uCl,uCd,clamp(n*1.25-.35+uCover*.25,0.,1.));cl+=uSunC*pow(s,9.)*.45*(1.-k*.6);c=mix(c,cl+uFlash*.6,k*.86);veil=1.-k*.92;}
        c+=uSunC*(disc*veil+pow(s,900.)*1.4*veil+pow(s,60.)*.3*(.4+.6*veil)+pow(s,9.)*.1);
        c=mix(c,uFogA+uFlash*vec3(.55,.62,.8),uWhite);gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));this.sky.frustumCulled=false;this.sky.renderOrder=-10;this.scene.add(this.sky);
    this.water=new T.Mesh(new T.PlaneGeometry(60000,60000).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:withU({uA:{value:C('#0d3b46')},uB:{value:C('#2f9c93')},uChop:{value:.5},uL:{value:1},uReal:{value:0}}),
      vertexShader:'varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
      fragmentShader:GLSL+`varying vec3 vW;uniform sampler2D tH;uniform sampler2D tG;uniform vec3 uA,uB;uniform float uChop,uL,uReal;
      vec2 nm(vec2 p){return texture2D(tM,p).rg*2.-1.;}
      void main(){vec3 d=cameraPosition-vW;float L=length(d);vec3 V=d/L;float t=uTime;vec2 p=vW.xz;
        vec2 n=nm(p*.0021+vec2(t*.0032,t*.002))*.9+nm(p*.0083-vec2(t*.006,-t*.008))*.8*exp(-L*.0002)+nm(p*.041+vec2(-t*.022,t*.017))*.6*exp(-L*.0011);
        n*=.16*(.5+uChop);vec3 Nn=normalize(vec3(-n.x,1.,-n.y));float ndv=max(dot(Nn,V),.0);float F=.03+.97*pow(1.-ndv,5.);F*=1./(1.+uChop*.25);
        vec3 R=reflect(-V,Nn);R.y=abs(R.y)+.02;R=normalize(R);vec3 sk=skyC(R);sk=mix(sk,uCd,uCover*.35);
        vec2 huv=p/uMap+.5;float in_=step(0.,huv.x)*step(huv.x,1.)*step(0.,huv.y)*step(huv.y,1.);float dep=mix(30.,(1.-texture2D(tH,clamp(huv,.002,.998)).r)*32.,in_);
        float sea=mix(1.,mix(1.,texture2D(tG,huv).a,in_),uReal); // on a real map only the open sea breaks white on the shore. Lagoons and creeks are still and brown
        float day=uL;vec3 body=mix(uB,uA,1.-exp(-dep*.17))*day;body=mix(body,vec3(.075,.105,.085)*day,(1.-sea)*.6);body*=1.+n.x*1.2;
        vec3 c=mix(body,sk,clamp(F,0.,1.));float sp=pow(max(dot(R,uSun),0.),260.)*3.4+pow(max(dot(R,uSun),0.),36.)*.17;c+=uSunC*sp*(1.-uCover*.55);
        float fn=texture2D(tN,p*.021+t*.004).g,f2=texture2D(tN,p*.0034-t*.0012).r;float shore=ss(2.6,.1,dep+fn*1.6-.8+sin(t*.6+dep*2.4+fn*6.)*.35);float caps=ss(.79,.95,fn*.62+f2*.42+uChop*.06)*ss(.55,1.4,uChop)*exp(-L*.00028);
        c=mix(c,vec3(.86,.9,.9)*day*1.05,clamp(shore*.75*sea+caps*.7*(.4+.6*sea),0.,.9));
        gl_FragColor=vec4(airFog(c,vW),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));this.water.frustumCulled=false;this.scene.add(this.water);
    this.pmrem=new T.PMREMGenerator(r);
    // things that move with the player
    this.planes={};this.wx=this.makePrecip();this.scene.add(this.wx);
    this.blob=new T.Mesh(new T.PlaneGeometry(24,24).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:glowTex,color:'#000',transparent:true,depthWrite:false,opacity:.5,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}));this.scene.add(this.blob);
    this.trails=[0,1].map(()=>{const n=46,g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(n*6),3),a=new T.BufferAttribute(new Float32Array(n*2),1);const I=[];for(let i=0;i<n-1;i++){const k=i*2;I.push(k,k+1,k+2,k+1,k+3,k+2)}g.setAttribute('position',p);g.setAttribute('a',a);g.setIndex(I);
      const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:'attribute float a;varying float vA;void main(){vA=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float vA;void main(){gl_FragColor=vec4(1.,1.,1.,vA);}'}));m.frustumCulled=false;m.userData={n,pts:[]};this.scene.add(m);return m});
    this.smoke=this.makeSmoke();this.boltMesh=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({color:'#eef3ff',toneMapped:false,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));this.boltMesh.frustumCulled=false;this.boltMesh.visible=false;this.scene.add(this.boltMesh);
    this.pit=RA.Cockpit?new RA.Cockpit(this):null;this.camP=new T.Vector3;this.camH=0;this.camPi=0;this.mode=0;this.flash=0;this.t=0;this.resize();
  }
  resize(){const w=innerWidth,h=innerHeight;const f=this.film,o=!f.ok||f.off?this.ratio:Math.max(this.ratio,this.out||0);this.r.setPixelRatio(o);this.r.setSize(w,h,false);f.size(Math.round(w*this.ratio),Math.round(h*this.ratio),Math.round(w*o),Math.round(h*o));this.fov=w/h<.8?74:w/h<1.2?64:52;this.cam.fov=this.fov;this.inset();this.rects=null}
  // keep the subject clear of what covers the screen: l pixels on the left, b pixels along the bottom
  inset(l=this.inL||0,b=this.inB||0){const w=innerWidth,h=innerHeight,c=this.cam;this.inL=l;this.inB=b;for(const q of[c,this.pit&&this.pit.cam])if(q){q.aspect=(w-l)/(h-b);if(l||b)q.setViewOffset(w-l,h-b,-l,0,w,h);else q.clearViewOffset();q.updateProjectionMatrix()}}
  // the small live pictures: each is drawn straight into its own frame on the page. list: [element, name], hands: the RA.Hands that draws them
  panes(list,hands,dt){const r=this.r,H=innerHeight;if(!list.length||this.skip)return;if(!this.rects||(this.rT=(this.rT||0)-dt)<=0){this.rT=.5;this.rects=list.map(([el])=>el.getBoundingClientRect())}
    r.setRenderTarget(null);r.setScissorTest(true);list.forEach(([,n],i)=>{const q=this.rects[i];if(!q||q.width<8||q.height<8)return;r.setViewport(q.left,H-q.bottom,q.width,q.height);r.setScissor(q.left,H-q.bottom,q.width,q.height);hands.draw(r,n,q.width/q.height)});r.setScissorTest(false);r.setViewport(0,0,innerWidth,H)}
  makePrecip(){const n=HI?2600:1300,p=new Float32Array(n*6),e=new Float32Array(n*2);for(let i=0;i<n;i++){const a=[Math.random(),Math.random(),Math.random()];p.set(a,i*6);p.set(a,i*6+3);e[i*2+1]=1}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('e',new T.BufferAttribute(e,1));
    const m=new T.LineSegments(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uC:{value:new T.Vector3},uO:{value:new T.Vector3},uV:{value:new T.Vector3},uA:{value:.3},uCol:{value:C('#dfe8ee')},uBox:{value:90}},
      vertexShader:SS+'attribute float e;uniform vec3 uC,uO,uV;uniform float uBox;varying float vA;void main(){vec3 p=mod(position*uBox+uO-uC,uBox)-uBox*.5;float d=length(p);p+=uC+uV*e;vA=(1.-e*.7)*ss(uBox*.5,uBox*.2,d)*ss(2.,8.,d);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:'uniform float uA;uniform vec3 uCol;varying float vA;void main(){gl_FragColor=vec4(uCol,vA*uA);}'}));m.frustumCulled=false;m.renderOrder=6;return m}
  makeSmoke(){const n=60,g=new T.Group();g.userData.p=[];for(let i=0;i<n;i++){const s=new T.Sprite(new T.SpriteMaterial({map:RA.Surf.smoke,transparent:true,depthWrite:false,opacity:0}));s.visible=false;g.add(s);g.userData.p.push({s,l:0,m:1,v:new T.Vector3,z:1})}this.scene.add(g);return g}
  puff(x,y,z,vx,vy,vz,col,size,life,grow=2){const q=this.smoke.userData.p,p=q.find(a=>a.l<=0);if(!p)return;p.l=p.m=life;p.v.set(vx,vy,vz);p.z=size;p.gr=grow;p.s.position.set(x,y,z);p.s.material.color.set(col);p.s.material.rotation=Math.random()*6;p.s.visible=true}
  setPlane(id){for(const k in this.planes)this.planes[k].visible=false;this.plane=this.planes[id]||(this.planes[id]=buildPlane(id));this.plane.visible=true;if(!this.plane.parent)this.scene.add(this.plane);this.parts&&this.scene.remove(this.parts);this.parts=null;this.trails.forEach(t=>t.userData.pts=[])}
  dispose(){if(!this.world)return;this.scene.remove(this.world);this.world.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)[].concat(o.material).forEach(m=>{if(m.map&&m.userData.own)m.map.dispose();m.dispose()})});U.tH.value&&U.tH.value.dispose();this.world=null}
  // a map of the whole area for the ground to read: red is town, green is wood, blue is mown airfield
  maskStart(L){const S=1024;this.mk={S,d:new Uint8Array(S*S*4),k:S/L.SIZE};const t=U.tG.value;t&&t.dispose();const n=U.tG.value=new T.DataTexture(this.mk.d,S,S);n.minFilter=n.magFilter=T.LinearFilter}
  maskDot(x,z,rad,ch,v,edge=1){const{S,d,k}=this.mk,cx=(x*k)+S/2,cy=(z*k)+S/2,R=rad*k+1;for(let j=Math.max(0,Math.floor(cy-R));j<=Math.min(S-1,cy+R);j++)for(let i=Math.max(0,Math.floor(cx-R));i<=Math.min(S-1,cx+R);i++){const q=1-Math.hypot(i+.5-cx,j+.5-cy)/R;if(q<=0)continue;const o=(j*S+i)*4+ch;d[o]=Math.min(255,ch===1?d[o]+v*255*Math.min(1,q*2):Math.max(d[o],v*255*Math.min(1,q/edge)))}}
  maskBox(w,half,long,ch,v){const{S,d,k}=this.mk,e=Math.max(half,long)*k+2,cx=w.x*k+S/2,cy=w.z*k+S/2;for(let j=Math.max(0,cy-e|0);j<Math.min(S,cy+e);j++)for(let i=Math.max(0,cx-e|0);i<Math.min(S,cx+e);i++){const x=(i+.5-S/2)/k-w.x,z=(j+.5-S/2)/k-w.z,a=Math.abs(x*w.fx+z*w.fz),b=Math.abs(x*w.fz-z*w.fx),q=Math.min((long-a)*k*.5+.5,(half-b)*k*.5+.5);if(q>0){const o=(j*S+i)*4;d[o+ch]=Math.max(d[o+ch],Math.min(1,q)*v*255)}}}

  // how much to draw: 2 is everything, 1 leaves out the finest things, 0 is for weak machines
  grade(n){const f=this.film,was=this.tier;this.tier=n;f.off=n===0&&!HI;f.msaa=n===2?(HI?4:2):n===1?2:0;if(was===n)return;this.r.shadowMap.enabled=n>0;const lite=n===0||n===1&&!HI,set=m=>{if(m.defines&&m.userData.can){if(lite)m.defines.LITE='';else delete m.defines.LITE}m.needsUpdate=true},all=o=>{if(o.material)[].concat(o.material).forEach(set)};this.scene.traverse(all);if(this.pit)this.pit.scene.traverse(all);this.thin()}
  thin(){const n=this.tier??2,k=n===2?1:n===1?.65:.35;if(this.world)this.world.traverse(o=>{if(o.userData.thin)o.count=Math.ceil(o.userData.thin*k);if(o.userData.far)o.geometry.setIndex(o.userData.far[n===2?0:1])})}
  // ---- build a world from a route
  // the light of the sky, as a picture that shiny things reflect
  light(){
    const es=new T.Scene(),em=this.sky.clone();em.material=this.sky.material.clone();em.material.uniforms=this.sky.material.uniforms;em.material.vertexShader='varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*50.,1.);}';em.material.depthTest=true;es.add(em);
    const tm=this.r.toneMapping;this.r.toneMapping=T.NoToneMapping;this.env&&this.env.dispose();this.env=this.pmrem.fromScene(es,0,.1,200);this.scene.environment=this.env.texture;this.r.toneMapping=tm;
  }
  // after a phone has taken the picture away and given it back: what was only ever kept on the graphics chip is made again. Everything else goes back up by itself
  revive(){this.pmrem=new T.PMREMGenerator(this.r);this.env=null;for(const l of[this.sun,this.pit&&this.pit.sun])if(l&&l.shadow.map)l.shadow.map=null;this.light();this.r.shadowMap.needsUpdate=true;this.resize()}
  async load(land,tick){
    const st=land.st,k=this.look=LOOKS[st.look],wait=async p=>{tick&&tick(p);await new Promise(r=>setTimeout(r,0))};
    this.dispose();this.land=land;U.uMap.value=land.SIZE;this.papi=[];this.fogBase=k.fog;U.uWhite.value=0;this.inCloud=0;const W=this.world=new T.Group();const R=rng(st.seed*13+1);
    U.uTop.value.set(k.top);U.uFogA.value.set(k.hor);U.uFogS.value.set(k.fogS);U.uSunC.value.set(k.sunC);U.uSun.value.set(...k.sun).normalize();U.uFogD.value=k.fog;U.uCover.value=k.cover;U.uNight.value=k.night?1:0;U.uCl.value.set(k.cl);U.uCd.value.set(k.cd);
    if(st.terrain==='savanna'&&st.look!=='dust')U.uFogD.value=Math.max(k.fog,land.real?.00017:.0003);if(land.real&&!st.vis)U.uFogD.value*={kili:.2,cape:.5,plateau:.5,lagoon:.68,islands:.68}[st.terrain]||1;if(st.vis)U.uFogD.value=Math.max(k.fog,4.52/st.vis);this.fogBase=U.uFogD.value;
    this.r.toneMappingExposure=k.exp;this.sun.color.set(k.sunC);this.sun.intensity=k.sunI;this.hemi.color.set(k.hor).lerp(C(k.top),.35);this.hemi.groundColor.set(LAND[st.terrain][0]).multiplyScalar(.6);this.hemi.intensity=k.amb*(k.night?1.3:1.5);
    const wu=this.water.material.uniforms;wu.uChop.value=k.chop;wu.uReal.value=land.real?1:0;wu.uL.value=k.night?.13:st.look==='storm'||st.look==='gale'?.5:1;wu.uA.value.set({lagoon:'#0f4650',islands:'#06435e',cape:'#0c3a48'}[st.terrain]||'#12404a');wu.uB.value.set({lagoon:'#4c8a72',islands:'#2fc0b4',cape:'#3d8a86'}[st.terrain]||'#3f8574');
    this.light();
    this.cam.far=land.real?44000:20000;this.cam.updateProjectionMatrix();this.maskStart(land);if(land.real)this.realMask(land);await wait(.15);this.terrain(W,land);await wait(.4);
    if(land.real){this.socks=[];land.strips.forEach((w,i)=>this.airfield(W,w,land,i));await wait(.45);await this.realScene(W,land,R,wait)}else{
    this.airfield(W,land.start,land,0);this.airfield(W,land.dest,land,1);await wait(.5);
    this.scatter(W,land,R);for(const w of[land.start,land.dest])this.maskBox(w,150,w.len/2+230,2,.9)}U.tG.value.needsUpdate=true;await wait(.75);
    this.clouds(W,land,R,k);this.layer(W,land);this.hazards(W,land,R);this.rings(W,land);
    this.wx.visible=!!(st.rain||st.snow||st.look==='dust');const pu=this.wx.material.uniforms;pu.uCol.value.set(st.snow?'#ffffff':st.look==='dust'?'#f6dcae':k.night?'#8fa6cc':'#dbe6ea');pu.uA.value=st.look==='dust'&&!st.rain?.35:.25+.4*(st.rain||st.snow||0);
    if(k.night||k.cover>.7){if(!this.spot){this.spot=new T.SpotLight('#fff3d8',0,420,.42,.7,1.6);this.scene.add(this.spot,this.spot.target)}}else if(this.spot){this.scene.remove(this.spot,this.spot.target);this.spot=null}
    this.scene.add(W);this.t=0;this.thin();await wait(1);
  }
  terrain(W,L){
    const{H,N,CELL,HALF,SIZE}=L,n1=N+1,st=L.st;
    const tex=new Uint8Array(N*N*4);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const h=H[j*n1+i];const k=(j*N+i)*4;tex[k]=tex[k+1]=tex[k+2]=clamp((h+32)/32,0,1)*255;tex[k+3]=255}
    const t=new T.DataTexture(tex,N,N);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;U.tH.value=t;
    const Q=L.Q||8,S=N/Q,row=S+1,idx=(L.real?[1,2,4,8]:[1,2,4]).map(s=>{const I=[];for(let j=0;j<S;j+=s)for(let i=0;i<S;i+=s){const a=j*row+i,b=a+s,c=a+s*row,d=c+s;I.push(a,c,b,b,c,d)}
      const sk=row*row,ed=[i=>i,i=>S*row+i,i=>i*row,i=>i*row+S];ed.forEach((f,e)=>{for(let i=0;i<S;i+=s){const a=f(i),b=f(i+s),c=sk+e*row+i,d=c+s;(e===1||e===2)?I.push(a,c,b,b,c,d):I.push(a,b,c,b,d,c)}});return new T.BufferAttribute(new Uint32Array(I),1)});
    const p=LAND[st.terrain],col=i=>({value:C(p[i])});
    const li=(this.tier??2)===0||(this.tier===1&&!HI),mat=patch(new T.MeshLambertMaterial({side:T.DoubleSide}),'land'+(L.real?'R':''),{u:{tG2:{value:this.mk2||null},uMk:{value:L.real?(L.warm||0):0},cA:col(0),cB:col(1),cC:col(2),cR:col(3),cS:col(4),uSnow:{value:L.real?(st.terrain==='kili'?2520:9999):p[5]},uField:{value:p[6]}},vd:'varying vec3 vWN;',v:'vWN=normal;',
      fd:`varying vec3 vWN;uniform sampler2D tD,tG;uniform vec3 cA,cB,cC,cR,cS;uniform float uSnow,uField;float gRock;${L.real?RA.realGround.decl:''}float hh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}`,
      c:`{vec2 dp=vW.xz+vW.yy*vec2(.8,-.6);vec4 n1=texture2D(tN,vW.xz*.00061),n2=texture2D(tN,dp*.0047);vec3 wn=normalize(vWN);float slope=1.-wn.y;float dst=length(vW-cameraPosition);
        // two sizes of the same ground, turned against each other so the pattern never lines up
        vec4 d1=
#ifdef LITE
vec4(.5);
#else
texture2D(tD,dp*.047);
#endif
vec4 d2=texture2D(tD,mat2(.8,.6,-.6,.8)*dp*.0083),g=texture2D(tG,vW.xz/uMap+.5);${L.real?'float inm=step(max(abs(vW.x),abs(vW.z)),uMap*.4995);g*=inm;':''}
        ${L.real?'if(vW.y<.04+(n2.g-.5)*.16)discard;':'if(vW.y<n2.g*1.5+d1.a*.7-.75)discard;'} // the sea eats a ragged line into the beach
        float nr=exp(-dst*.0011),fr1=exp(-dst*.00016);vec4 d=clamp(.5+(d1-.5)*nr+(d2-.5)*(.45+.55*fr1),0.,1.);
        float lush=ss(.34,.68,n1.r*.6+n2.g*.4),bush=ss(.5,.74,n1.g*.62+n2.b*.3+d2.b*.18)*.9;
        vec3 c=mix(cA,cB,lush)*(.5+d.r);c=mix(c,mix(cB,cS,.45)*(.55+.85*d.g),ss(.6,.8,n2.r*.5+d2.g*.55)*.55);c=mix(c,cC*(.32+1.25*d.b),bush);
        vec2 w=vW.xz+n1.rg*160.;float ca=.82,sa=.57;vec2 q=vec2(w.x*ca-w.y*sa,w.x*sa+w.y*ca)/vec2(150.,96.);vec2 id=floor(q);q.x+=hh(vec2(id.y,3.))*1.;id=floor(q);vec2 fr=fract(q);float r=hh(id),r2=hh(id+7.);float ff=${L.real?'inm*texture2D(tG2,vW.xz/uMap+.5).r':'uField*ss(.42,.55,n1.b)'}*ss(.06,.03,slope)*(1.-g.r)*(1.-g.b);
        vec3 fc=mix(mix(cA,cC,.55)*(.7+.5*r2),mix(cB,cS,.35*r2)*(.75+.4*r2),step(.45,r));float rows=sin((r>.5?q.x:q.y)*(120.+60.*r2));fc*=(.62+.76*mix(d.r,d.g,step(.45,r)))*(1.+.13*rows*exp(-dst*.0016));float ed=min(min(fr.x,1.-fr.x)*150.,min(fr.y,1.-fr.y)*96.);fc=mix(cC*(.25+.7*d.b),fc,ss(1.6+d2.b*2.,4.5+dst*.003,ed));c=mix(c,fc,ff);
        c=mix(c,cC*(.25+.8*d.b),g.g*.72);${L.real?RA.realGround.town:'c=mix(c,mix(cS,cR,.55)*(.55+.8*d.g),g.r*.78);'}${L.real?'c=mix(c,mix(mix(cA,cB,.55),cS,.16+.25*n2.r)*(.62+.6*d.r)*(.8+.4*n2.g),g.b);':'c=mix(c,mix(cA,cB,.42+.26*ss(.42,.58,abs(fract(vW.x*.03)*2.-1.)))*(.78+.62*d.r)*(.84+.4*n2.g),g.b);'}
        vec3 rock=cR*(.35+1.05*d.a)*(.7+.6*n2.a);gRock=ss(.1,.25,slope+(d2.a-.5)*.13);c=mix(c,rock,gRock);
        float wetl=ss(2.2,.6,vW.y+n2.g);c=mix(cS*(.68+.55*mix(d.g,d.a,.5))*mix(1.,.62,wetl),c,${L.real?'1.-ss(.25,.7,g.a+(d.g-.5)*.4)':'max(ss(1.5,4.,vW.y+n2.g*3.+(d.g-.5)*1.5-1.),g.b)'});
        float sn=ss(uSnow-60.,uSnow+60.,vW.y+(n2.r-.5)*330.+(d2.a-.5)*160.)*(1.-ss(.36,.62,slope));c=mix(c,vec3(.9,.94,1.)*(.86+.2*d.a),sn);${L.real?'{float lk=ss(.42,.55,inm*texture2D(tG2,vW.xz/uMap+.5).a+(n2.g-.5)*.12);vec3 vv=normalize(vW-cameraPosition);c=mix(c,mix(vec3(.07,.1,.09),horizonC(reflect(vv,vec3(0.,1.,0.)))*.8,.15+.6*pow(1.-abs(vv.y),4.)),lk);}':''}diffuseColor.rgb=c;}`,
      n:`{float dd=length(vW-cameraPosition);vec2 dq=vW.xz+vW.yy*vec2(.8,-.6);vec2 a=(texture2D(tM,dq*.0047).rg*2.-1.)*.55+
#ifndef LITE
(texture2D(tM,dq*.041).rg*2.-1.)*.6*exp(-dd*.0009)+
#endif
0.;a*=1.+gRock*.9;normal=normalize(normal-(viewMatrix*vec4(a.x,0.,a.y,0.)).xyz*.55*faceDirection);}`});
    mat.userData.can=1;mat.defines=li?{LITE:''}:{};this.chunks=[];
    for(let cj=0;cj<Q;cj++)for(let ci=0;ci<Q;ci++){const P=new Float32Array((row*row+4*row)*3),Nn=new Float32Array(P.length);let mx=-99;
      const put=(k,i,j,dy)=>{const I=ci*S+i,J=cj*S+j,h=H[J*n1+I],hx=H[J*n1+Math.min(N,I+1)]-H[J*n1+Math.max(0,I-1)],hz=H[Math.min(N,J+1)*n1+I]-H[Math.max(0,J-1)*n1+I],l=Math.hypot(hx,2*CELL,hz);P[k*3]=I*CELL-HALF;P[k*3+1]=h-dy;P[k*3+2]=J*CELL-HALF;Nn[k*3]=-hx/l;Nn[k*3+1]=2*CELL/l;Nn[k*3+2]=-hz/l;if(h>mx)mx=h};
      for(let j=0;j<row;j++)for(let i=0;i<row;i++)put(j*row+i,i,j,0);const sk=row*row;for(let i=0;i<row;i++){put(sk+i,i,0,60);put(sk+row+i,i,S,60);put(sk+2*row+i,0,i,60);put(sk+3*row+i,S,i,60)}
      if(mx<-1.5)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(Nn,3));g.setIndex(idx[1]);g.computeBoundingSphere();const m=new T.Mesh(g,mat);m.receiveShadow=true;W.add(m);this.chunks.push({m,x:(ci+.5)*S*CELL-HALF,z:(cj+.5)*S*CELL-HALF})}
    this.lodIdx=idx;
    if(L.real)this.realEdge(W,L,mat);else if(st.terrain!=='lagoon'&&st.terrain!=='islands'&&st.terrain!=='cape'){const ring=new T.Mesh(new T.RingGeometry(HALF*.98,30000,4,1,Math.PI/4).rotateX(-Math.PI/2),mat);ring.position.y=30;ring.scale.set(1.414,1,1.414);W.add(ring)}
  }
  airfield(W,w,L,dest){
    const G=new T.Group();G.position.set(w.x,w.elev,w.z);G.rotation.y=-w.h;const night=this.look.night,k=w.len/1000;
    const num=String(Math.round(((w.h*57.3+360)%360)/10)||36).padStart(2,'0'),ids=w.ids||[num,String((+num+18-1)%36+1).padStart(2,'0')];
    // the runway is worked out in the shader, so its paint stays sharp however close you get. Only the numbers are a small picture
    const sim=L.st.sim,wet=(L.st.rain||0)>.05,nums=canvasTex(256,128,c=>{c.fillStyle='#000';c.fillRect(0,0,256,128);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.font='700 112px Arial Narrow, Arial, sans-serif';ids.forEach((q,i)=>{const L_=/[LRC]$/.test(q)?q.slice(-1):'';c.save();c.translate(64+i*128,L_?36:68);c.scale(.92,1);if(L_){c.font='700 68px Arial Narrow, Arial, sans-serif';c.fillText(L_,0,62)}c.fillText(L_?q.slice(0,-1):q,0,0);c.restore()})});
    const EX=9,EL=34,rm=std({roughness:wet?.32:night?.94:.86,envMapIntensity:night?.35:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2},'rwy',{vd:'varying vec2 vR;uniform vec2 uRw;',v:'vR=(uv-.5)*(uRw+vec2(9.,34.)*2.);',u:{uRw:{value:new T.Vector2(w.wid,w.len)},tNum:{value:nums},uWet:{value:wet?1:0}},
      fd:`varying vec2 vR;uniform vec2 uRw;uniform sampler2D tD,tNum;uniform float uWet;float bar(float x,float c,float h,float a){return clamp((h-abs(x-c))/a+.5,0.,1.);}`,
      c:`{vec2 f=max(FW(vR),vec2(.01));float far=step(0.,vR.y),d=uRw.y*.5-abs(vR.y),x=vR.x*(1.-2.*far),s=uRw.x/22.5,ax=abs(x),dst=length(vW-cameraPosition),nr=exp(-dst*.006);vec4 a=texture2D(tD,vR*.31),b=texture2D(tD,vR*.037+.2),e=texture2D(tD,vec2(vR.x*.21,vR.y*.012));
        float on=bar(ax,0.,uRw.x*.5+.2,f.x)*clamp(d/f.y+.5,0.,1.);vec3 c=vec3(.098,.101,.108)*(.72+.56*mix(.5,a.g,nr))*(.8+.4*b.a);c*=1.-.2*ss(.62,.8,e.g)*(.4+.6*b.r);
        c*=1.-.35*nr*max(bar(fract(x/(3.75*s)+.5),.5,.01,f.x/3.75),bar(fract(vR.y/18.),.5,.003,f.y/18.)); // seams
        float rub=ss(60.,150.,d)*ss(430.,210.,d)*(ss(5.2*s,1.2,abs(ax-1.6*s))*.9+.25*ss(9.*s,2.,ax));c*=1.-.72*rub*(.45+.75*e.g);
        float wear=.62+.38*ss(.32,.6,a.a*.5+b.g*.5),w=0.;
        w=max(w,bar(ax,uRw.x*.5-.75*s,.45,f.x));w=max(w,bar(d,12.,10.,f.y)*bar(fract(ax/(1.8*s)),.5,.25,f.x/(1.8*s))*step(.9*s,ax)*step(ax,uRw.x*.5-1.9*s));
        w=max(w,step(75.,d)*bar(ax,0.,.42,f.x)*bar(mod(d-75.,30.),7.5,7.5,f.y));
        w=max(w,bar(d,168.,22.,f.y)*bar(ax,6.6*s,1.6*s,f.x));for(int i=0;i<3;i++){float n=float(i),D=i==0?109.:i==1?259.:334.;w=max(w,bar(d,D,11.,f.y)*step(4.4*s,ax)*bar(ax,5.6*s+(1.-n*.5)*.9*s,(2.-n*.62)*.95*s,f.x)*mix(1.,bar(fract((ax-4.6*s)/(1.5*s)),.4,.3,f.x/(1.5*s)),1.));}
        vec2 q=vec2(x/(7.6*s)+.5,(d-26.)/11.);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)w=max(w,texture2D(tNum,vec2((q.x+far)*.5,q.y)).r);
        c=mix(c,vec3(.72,.715,.69),w*wear*on*(1.-.55*rub));vec3 sh=vec3(.075,.075,.075)*(.6+.8*a.g)*(.75+.5*b.a);sh=mix(sh,vec3(.16,.13,.075)*(.5+a.r),ss(.45,.75,b.r*.6+a.r*.4)*.6);float yl=bar(d,-3.,.5,f.y)*step(ax,uRw.x*.5);sh=mix(sh,vec3(.6,.42,.05),yl*wear);c=mix(sh,c,on);
        float edge=ss(uRw.x*.5+9.,uRw.x*.5+5.5,ax+b.g*3.)*ss(-34.,-28.,d-b.g*4.);if(edge<.35)discard;c*=1.-uWet*.45;diffuseColor.rgb=c;}`});rm.userData.own=1;const rwm=new T.Mesh(new T.PlaneGeometry(w.wid+EX*2,w.len+EL*2,1,1).rotateX(-Math.PI/2),rm);rwm.position.y=.12;rwm.receiveShadow=true;G.add(rwm);
    const list=[],box=(x,y,z,a,b,c,col)=>list.push([at(new T.BoxGeometry(a,b,c),x,y+b/2,z),col]);
    const s=dest?1:-1,bx=s*92;
    // stand and taxiways: concrete slabs with a yellow line to follow. Real airports bring their own
    if(!L.real){const P=[],Uv=[],N=[],qd=(x0,z0,x1,z1,vert,ln)=>{const l=vert?z1-z0:x1-x0,b=vert?(x1-x0)/2:(z1-z0)/2;for(const[u,v]of[[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){const x=lerp(x0,x1,u),z=lerp(z0,z1,v);P.push(x,.1,z);N.push(0,1,0);Uv.push(vert?(u*2-1)*b:(v*2-1)*b,ln?1:0)}},X=(a,b)=>[Math.min(a,b),Math.max(a,b)],[a0,a1]=X(s*38,s*84),[c0,c1]=X(s*(w.wid/2+1),s*44),[t0,t1]=X(s*30,s*41);qd(a0,-98,a1,98,1,0);qd(c0,-78,c1,-62,0,1);qd(c0,62,c1,78,0,1);const tl=Math.min(w.len/2-14,520);qd(t0,-tl,t1,tl,1,1);qd(c0,-tl,c1,-tl+13,0,1);qd(c0,tl-13,c1,tl,0,1);
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(Uv,2));const am=apronMat(wet);am.userData.own=1;const m=new T.Mesh(g,am);m.receiveShadow=true;G.add(m)}
    if(!L.real){
    for(const z of[-62,-20]){list.push([at(new T.CylinderGeometry(15,15,34,20,1,false,0,Math.PI),bx+s*14,0,z,0,Math.PI/2,Math.PI/2,1),'#b9c0c4']);box(bx-s*3.1,0,z,.4,11,20,'#5d6d78')}
    box(bx+s*8,0,30,18,8,84,'#dcd6c8');box(bx+s*8,8,30,21,.7,88,'#9fa6aa');box(bx+s*9,8.7,30,9,2.2,60,'#cfcabd');for(const y of[1.3,4.9])box(bx-s*1.05,y,30,.3,2.3,80,'#1d2a35');for(let i=0;i<15;i++)box(bx-s*1.25,0,30-39+i*5.6,.5,8,.4,'#eee9dd');box(bx-s*3,3.6,30,4,.3,84,'#8f9699');
    // parked airliners, a few hundred triangles each
    for(const[z,c]of[[-4,'#c8232c'],[26,'#17569b'],[56,'#d98a1f']]){const n=[],q=(g,col)=>n.push([g,col]);const fu=loft([[-9.6,0,.02,.02],[-9.1,.0,.45,.45],[-8,.1,.86,.88],[-6.4,.1,.99,1],[4.5,.1,.99,1],[7.6,.45,.62,.62],[9.7,.75,.12,.18]],12);q(fu,'#eef0f1');for(const e of[-1,1]){q(at(new T.BoxGeometry(8.6,.16,2.1),e*4.7,-.35,.6,0,e*-.42,e*.09),'#b9c0c6');q(at(new T.CylinderGeometry(.62,.5,2.1,12),e*2.7,-.85,-1.1,Math.PI/2),'#d6dadd');q(at(new T.BoxGeometry(3.4,.1,1.1),e*1.7,.8,8.7,0,e*-.4,e*.08),'#c4cacf')}q(at(new T.BoxGeometry(.2,3.4,1.9),0,2.5,8.5,.5),c);q(at(new T.BoxGeometry(1.99,.2,12.6),0,.42,-1),'#26323c');for(const[x,Z]of[[0,-6.6],[-1.3,1.2],[1.3,1.2]])q(at(new T.CylinderGeometry(.3,.3,.35,8),x,-1.5,Z,0,0,Math.PI/2),'#1b1c1e');n.forEach(([g,col])=>list.push([at(g,bx-s*18,1.85,z,0,s*-Math.PI/2),col]))}
    for(const z of[-40,14,42,70]){box(bx-s*5.5,0,z,.4,13,.4,'#8d9498');box(bx-s*5.5,13,z,.5,.6,3,'#d8dcdf')}
    box(bx+s*10,0,76,7,19,7,'#ece6da');box(bx+s*10,19,76,10,4.2,10,'#22303c');box(bx+s*10,23.2,76,11.4,.8,11.4,'#b7402f');
    for(let i=0;i<4;i++)box(bx-s*(24+R2(i)*4),0,20+i*11,2.2,1.8,4.6,['#c8232c','#eee','#1c4a9c','#d9a21f'][i]);
    }
    const pole=[at(new T.CylinderGeometry(.09,.12,7,6),s*-34,3.5,dest?w.len/2-190:0),'#eee'];list.push(pole);
    const bm=new T.Mesh(merge(list),std({vertexColors:true,roughness:.85},'field'));bm.castShadow=bm.receiveShadow=true;G.add(bm);
    this.socks=this.socks||[];const sock=new T.Mesh(at(new T.CylinderGeometry(.62,.28,4,10,4,true),0,-2,0),std({map:canvasTex(8,64,(c)=>{for(let i=0;i<5;i++){c.fillStyle=i%2?'#fff':'#e2441f';c.fillRect(0,i*13,8,13)}}),side:T.DoubleSide},'rw'));sock.position.set(s*-34,6.9,dest?w.len/2-190:0);G.add(sock);if(!dest&&!L.real)this.socks=[];this.socks.push({m:sock,h:w.h});
    // lights
    const P=[],Cc=[],pt=(x,y,z,c)=>{P.push(x,y,z);const q=C(c);Cc.push(q.r,q.g,q.b)};for(let z=-w.len/2;z<=w.len/2;z+=50)for(const x of[-1,1])pt(x*(w.wid/2+1.5),.6,z,'#ffe9b8');for(let x=-3;x<=3;x++){pt(x*5.4,.6,w.len/2+2,'#35ff7c');pt(x*5.4,.6,-w.len/2-2,'#ff3b2f')}
    if(sim){for(let i=1;i<=15;i++)for(let x=-2;x<=2;x++)pt(x*(i===5||i===10?4.5:1.1),1,w.len/2+i*30,'#fff');for(let i=1;i<=9;i++)for(const x of[-1,1])for(const e of[0,1.6])pt(x*(5.5+e),.5,w.len/2-i*30,'#fff');for(let z=-w.len/2+15;z<w.len/2;z+=15)pt(0,.4,z,z<-w.len/2+150?'#ff4a3a':'#fff')}else if(dest)for(let i=1;i<=9;i++)for(let x=-1;x<=1;x++)pt(x*3.5*(i===5?3:1),1,w.len/2+i*32,'#fff');
    const lg=new T.BufferGeometry();lg.setAttribute('position',new T.Float32BufferAttribute(P,3));lg.setAttribute('color',new T.Float32BufferAttribute(Cc,3));const low=!!L.st.vis;G.add(new T.Points(lg,glowFog(new T.PointsMaterial({map:glowTex,size:(night?sim?11:20:low?17:sim?3.4:7)*(sim?.36:1),vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:night||low?1:.75}))));
    if(dest||sim)for(let i=0;i<4;i++){const m=new T.Sprite(glowFog(new T.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending})));m.position.set(-(w.wid/2+9+i*(sim?4.5:6)),1.6,w.len/2-(sim?150:170));m.scale.setScalar((night?9:7)*(sim?.8:1));G.add(m);this.papi.push({m,i,w,aim:sim?150:170})}
    W.add(G);
  }
  scatter(W,L,R){
    const st=L.st,night=this.look.night,M=new T.Matrix4,Q=new T.Quaternion,E=new T.Euler,V=new T.Vector3,Sv=new T.Vector3,Y=new T.Vector3(0,1,0);
    // towns, with a grid of streets in each and a road to the next
    const TW=[];    const town={lagoon:[9,46,'#e6ded0'],savanna:[7,34,'#c08a56'],plateau:[4,26,'#d8cfc0'],islands:[6,24,'#f2ece0'],kili:[4,20,'#d9d2c4'],cape:[8,44,'#efe9de']}[st.terrain],B=[];
    if(st.sim)town[0]=Math.round(town[0]*1.7);const onLine=(x,z)=>st.sim&&[L.start,L.dest].some(w=>Math.abs(L.rw(w,x,z)[1])<900);
    for(let c=0,g=0;c<town[0]&&g<900;g++){const z=(R()-.5)*(st.len+1200),x=L.routeX(z)+(R()<.5?-1:1)*(210+R()*900);{const y=L.height(x,z);if(y<3||y>260||Math.abs(L.height(x+150,z)-L.height(x-150,z))>45||Math.abs(L.height(x,z+150)-L.height(x,z-150))>45||!L.clear(x,z,260))continue}TW.push([x,z,0]);c++;const tall=(st.terrain==='lagoon'&&c%2===0||st.terrain==='cape'&&c%3===0)&&!onLine(x,z),rot=R()*1.57;TW[TW.length-1][2]=rot;
      for(let i=0,n=town[1]*(HI?1.5:1)*(tall?1:1.35);i<n;i++){const u=(Math.floor(R()*9)-4)*34+(R()-.5)*9,v=(Math.floor(R()*9)-4)*34+(R()-.5)*9,px=x+u*Math.cos(rot)-v*Math.sin(rot),pz=z+u*Math.sin(rot)+v*Math.cos(rot),y=L.height(px,pz);if(y<2.2||Math.abs(L.height(px+14,pz)-y)>5||!L.clear(px,pz,60)||Math.abs(px-L.routeX(pz))<70)continue;
        const d=Math.hypot(u,v)/150,h=tall?9+Math.pow(Math.max(0,1-d),1.5)*95*(.4+R()):3.4+R()*(st.terrain==='savanna'?4:8),a=10+R()*13,b=10+R()*13;B.push([px,pz,a,b,h,y,rot,tall]);L.buildings.push([px,pz,Math.max(a,b)/2*1.15,Math.max(a,b)/2*1.15,y+h])}}
    this.roads(W,L,TW);
    if(B.length){const wm=houseMat(night);
      const bg=new T.BoxGeometry(1,1,1).translate(0,.5,0),im=new T.InstancedMesh(bg,wm,B.length),pal=[town[2],'#d6d9da','#c9b79c','#e7e2d6','#b9a48c',st.terrain==='islands'?'#f7f3ea':'#c77d5a'];
      B.forEach((b,i)=>{M.compose(V.set(b[0],b[5]-2,b[1]),Q.setFromAxisAngle(Y,-b[6]),Sv.set(b[2],b[4]+2,b[3]));im.setMatrixAt(i,M);im.setColorAt(i,C(pal[R()*pal.length|0]).multiplyScalar(.75+R()*.3))});im.castShadow=im.receiveShadow=true;im.computeBoundingSphere();W.add(im);
      // low houses get pitched roofs
      const low=B.filter(b=>!b[7]);if(low.length&&st.terrain!=='savanna'){const rg=new T.CylinderGeometry(.001,.74,.5,4,1).rotateY(Math.PI/4).translate(0,.25,0),ir=new T.InstancedMesh(rg,std({roughness:.9},'std'),low.length),rc=['#a4482f','#8d5a3e','#7f8a90','#b25b38'];low.forEach((b,i)=>{M.compose(V.set(b[0],b[5]+b[4],b[1]),Q.setFromAxisAngle(Y,-b[6]),Sv.set(b[2]*1.06,5.5,b[3]*1.06));ir.setMatrixAt(i,M);ir.setColorAt(i,C(rc[R()*4|0]))});ir.computeBoundingSphere();ir.castShadow=true;W.add(ir)}
      if(night){const P=[];B.forEach((b,i)=>{if(i%2)P.push(b[0]+12,b[5]+7,b[1]+9)});const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));W.add(new T.Points(g,glowFog(new T.PointsMaterial({map:glowTex,color:'#ffb35c',size:20,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.75}))))}}
    this.plant(W,L,R,B);
  }
  // trees round the airfields and under the path. B: houses that need a soft shadow too
  plant(W,L,R,B){
    const st=L.st,M=new T.Matrix4,Q=new T.Quaternion,E=new T.Euler,V=new T.Vector3,Sv=new T.Vector3;
    // trees: a trunk and a dozen or two pictures of leaves, turned every way and lit as if they were one round crown
    const card=(l,x,y,z,s,nx,ny,nz,roll,tile,tint,cy,ry,sy=1)=>{const n=new T.Vector3(nx,ny,nz).normalize(),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),n).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),roll)),u0=(tile&1)*.5+.004,v0=(tile>>1)*.5+.004,c=C(tint),P=[],Nn=[],Uv=[],Co=[];for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){const v=new T.Vector3(a*s/2,b*s/2*sy,0).applyQuaternion(q),px=v.x+x,py=v.y+y,pz=v.z+z,o=new T.Vector3(px,(py-cy)*1.15,pz).normalize(),k=.5+.62*smooth(cy-ry,cy+ry,py);P.push(px,py,pz);Nn.push(o.x,o.y*.8+.25,o.z);Uv.push(u0+(a*.5+.5)*.492,v0+(b*.5+.5)*.492);Co.push(c.r*k,c.g*k,c.b*k)}l.p.push(...P);l.n.push(...Nn);l.u.push(...Uv);l.c.push(...Co)};
    const wood=(l,g,col)=>{g=g.toNonIndexed();const c=C(col),n=g.attributes.position.count;l.p.push(...g.attributes.position.array);l.n.push(...g.attributes.normal.array);for(let i=0;i<n;i++){l.u.push(-1,-1);l.c.push(c.r,c.g,c.b)}};
    const pack=l=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(l.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(l.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(l.u,2));g.setAttribute('color',new T.Float32BufferAttribute(l.c,3));return g},nu=()=>({p:[],n:[],u:[],c:[]}),q2=rng(41);
    const crown=(l,n,cy,rx,ry,s,tile,cols,sy)=>{for(let i=0;i<n;i++){const y=1-(i+.5)/n*1.72,rr=Math.sqrt(Math.max(0,1-y*y)),a=i*2.4+q2()*.5,d=.58+q2()*.3,nx=Math.cos(a)*rr,nz=Math.sin(a)*rr;card(l,nx*rx*d,cy+y*ry*d,nz*rx*d,s*(.8+q2()*.45),nx+(q2()-.5)*.9,y+.25+(q2()-.5)*.7,nz+(q2()-.5)*.9,q2()*6.28,tile,cols[i%cols.length],cy,ry,sy)}};
    const kinds={round:v=>{const l=nu();wood(l,at(new T.CylinderGeometry(.16,.34,3.8,5),0,1.7,0),'#5d4a3a');crown(l,HI?20:13,5.5,2.9+v*.5,2.7,3.3,v?3:0,['#4f6a33','#5f763c','#41592a']);return pack(l)},
      acacia:()=>{const l=nu();wood(l,at(new T.CylinderGeometry(.12,.26,3.4,5),0,1.6,0),'#6a5645');for(let i=0;i<4;i++)wood(l,strut([0,2.6,0],[Math.cos(i*1.6+.4)*2.3,4.7,Math.sin(i*1.6+.4)*2.3],.09),'#6a5645');for(let i=0,n=HI?17:11;i<n;i++){const a=i*2.4,d=Math.sqrt((i+.4)/n)*3.7;card(l,Math.cos(a)*d,5.2-d*d*.035+q2()*.4,Math.sin(a)*d,3.1,(q2()-.5)*.7,1,(q2()-.5)*.7,q2()*6,1,['#7c8440','#8c9048','#6d7638'][i%3],4.6,1.1);if(i%2)card(l,Math.cos(a)*d*.8,5+q2()*.3,Math.sin(a)*d*.8,2.8,Math.cos(a),.2,Math.sin(a),0,1,'#6d7638',4.8,1.1,.55)}return pack(l)},
      palm:()=>{const l=nu();wood(l,at(new T.CylinderGeometry(.14,.25,8.6,5),0,4.2,0,.05),'#8a765c');const n=HI?13:9;for(let i=0;i<n;i++){const a=i*2.4,up=.75-(i/n)*1.15,L=4.3;let x=Math.cos(a)*.1,y=8.5,z=.42+Math.sin(a)*.1,e=up;for(let k=0;k<3;k++){const st=L/3,x1=x+Math.cos(a)*Math.cos(e)*st,y1=y+Math.sin(e)*st,z1=z+Math.sin(a)*Math.cos(e)*st,w=.95,sx=-Math.sin(a)*w,sz=Math.cos(a)*w,u0=.006+k*.162,u1=u0+.162,c=C(i%2?'#647f3b':'#526f33'),kk=i>n*.75?.7:1,A=[[x-sx,y,z-sz,u0,.52],[x+sx,y,z+sz,u0,.98],[x1+sx,y1,z1+sz,u1,.98],[x1-sx,y1,z1-sz,u1,.52]];for(const j of[0,1,2,0,2,3]){const q=A[j];l.p.push(q[0],q[1],q[2]);l.n.push(Math.cos(a)*.35,.94,Math.sin(a)*.35);l.u.push(q[3],q[4]);l.c.push(c.r*kk,c.g*kk,c.b*kk)}x=x1;y=y1;z=z1;e-=.62}}return pack(l)}};
    const mix={lagoon:['palm','round','round'],savanna:['acacia'],plateau:['round','round'],islands:['palm','palm','round'],kili:['acacia','round'],cape:['round','round']}[st.terrain],count=(HI?5200:2300)*(L.real?.8:1)*({savanna:.55,cape:.6}[st.terrain]||1)*(st.sim?1.35:1)*(this.lite?.6:1),nz=makeNoise(st.seed+8),Z=L.real?10:6;
    const tm=patch(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'tree2',{vd:'varying vec2 vLf;',v:'vLf=uv;',fd:'varying vec2 vLf;uniform sampler2D tL;',u:{tL:{value:RA.Surf.leaves}},c:'if(vLf.x>=0.){vec4 lf=texture2D(tL,vLf);if(lf.a<.5)discard;diffuseColor.rgb*=.3+1.15*lf.r;}',n:'normal=normalize(vNormal);',e:'{vec3 vv=normalize(vW-cameraPosition);totalEmissiveRadiance+=diffuseColor.rgb*uSunC*(.05+.5*pow(max(dot(vv,uSun),0.),3.))*(1.-uCover*.6)*(1.-uNight);}'}),bins=(this.woods=[],mix).map(()=>Array.from({length:Z},()=>[])),SH=[];
    const two=L.real&&L.start.ap!==L.dest.ap,taken=(x,z)=>st.sim&&(L.strips||[L.start,L.dest]).some(w=>{const[a,l]=L.rw(w,x,z);return Math.abs(l)<150&&Math.abs(a)<w.len/2+260});
    for(let i=0,g=0;i<count&&g<count*(L.real?26:8);g++){const nf=L.real?L.strips[g%L.strips.length]:st.sim&&i%5<3?(i%2?L.start:L.dest):0,z=nf?nf.z+(R()+R()-1)*2600:(R()-.5)*(st.len+2400),x=(nf?nf.x:L.routeX(z))+(R()+R()+R()-1.5)*1700,y=L.height(x,z);if(L.real&&!L.treeAt(x,z,R)||y<2.4||y>(L.real?1500:520)||!L.clear(x,z,40)||taken(x,z)||!L.real&&nz(x/260,z/260)<-.05+R()*.35)continue;if(Math.abs(L.height(x+14,z)-y)>8)continue;i++;
      const s=.8+R()*.9;M.compose(V.set(x,y-.3,z),Q.setFromEuler(E.set(0,R()*6.28,0)),Sv.set(s,s*(.85+R()*.35),s));let b;if(nf&&L.real){const[al,lt]=L.rw(nf,x,z);b=((two?nf.ap===L.dest.ap:lt>0)?5:0)+clamp((al+2600)/1040|0,0,4)}else b=clamp((z+st.len/2+1200)/(st.len+2400)*Z|0,0,Z-1);const bn=bins[R()*mix.length|0][b];bn.push(M.clone());if(!L.real)this.maskDot(x,z,24,1,.2);SH.push([x,y,z,5.4*s,7*s,bn,bn.length])}
    SH.sort((a,b)=>a[6]/a[5].length-b[6]/b[5].length);this.shades(W,L,SH).userData.thin=SH.length;SH.length=0;
    B.forEach(b=>{SH.push([b[0],b[5],b[1],Math.max(b[2],b[3])*1.25,Math.min(b[4]+3,40),1]);this.maskDot(b[0],b[1],34,0,.9,.6)});this.shades(W,L,SH);
    mix.forEach((m,q)=>{const g=kinds[m](q%2);bins[q].forEach(l=>{if(!l.length)return;const im=new T.InstancedMesh(g,tm,l.length);l.forEach((x,i)=>{im.setMatrixAt(i,x);im.setColorAt(i,C('#fff').multiplyScalar(.75+R()*.45))});im.userData.thin=l.length;im.computeBoundingSphere();W.add(im);if(L.real)this.woods.push(im)})});
  }
  // soft shadows on the ground under every tree and house, all in one go and with no shadow map
  shades(W,L,S){const u=U.uSun.value,k=this.look,el=Math.max(.3,u.y/Math.hypot(u.x,u.z)),dx=-u.x/Math.hypot(u.x,u.z),dz=-u.z/Math.hypot(u.x,u.z),g=new T.PlaneGeometry(1,1,1,2).rotateX(-Math.PI/2),str=k.night?.45:k.cover>.7?.38:.62,long=k.cover>.7||k.night?.25:1;
    const m=new T.InstancedMesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-60,uniforms:withU({uK:{value:str}}),vertexShader:'varying vec2 vU;varying float vD;void main(){vU=vec2(position.x,position.z)*2.;vec4 p=viewMatrix*instanceMatrix*vec4(position,1.);vD=-p.z;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec2 vU;varying float vD;uniform float uK,uFogD;void main(){float r=length(vU);gl_FragColor=vec4(.02,.03,.05,uK*smoothstep(1.,.15,r)*exp(-pow(vD*uFogD,1.35)));}'}),S.length),M=new T.Matrix4,X=new T.Vector3,Y=new T.Vector3,Zv=new T.Vector3;
    S.forEach(([x,y,z,w,h],i)=>{const len=w+Math.min(h/el,h*2.4)*long,cx=x+dx*(len-w)/2,cz=z+dz*(len-w)/2,e=Math.max(6,len/2),hz=(L.height(cx+dx*e,cz+dz*e)-L.height(cx-dx*e,cz-dz*e))/(2*e),hx=(L.height(cx+dz*e,cz-dx*e)-L.height(cx-dz*e,cz+dx*e))/(2*e);X.set(dz*w,hx*w,-dx*w);Zv.set(dx*len,hz*len,dz*len);Y.set(0,1,0);M.makeBasis(X,Y,Zv).setPosition(cx,L.height(cx,cz)+.35,cz);m.setMatrixAt(i,M)});m.frustumCulled=false;m.renderOrder=1;W.add(m);return m}

  roads(W,L,TW){
    const st=L.st,P=[],Uv=[],dirt=st.terrain==='savanna'||st.terrain==='kili',near=(x,z)=>[L.start,L.dest].some(w=>{const[a,l]=L.rw(w,x,z);return Math.abs(l)<130&&Math.abs(a)<w.len/2+330});
    const line=(pts,w)=>{let run=0;for(let i=0;i<pts.length-1;i++){const[a,b]=pts[i],[c,d]=pts[i+1],l=Math.hypot(c-a,d-b)||1,nx=-(d-b)/l*w/2,nz=(c-a)/l*w/2;const ya=L.height(a,b),yb=L.height(c,d);run+=l;if(ya<2.3||yb<2.3||Math.abs(ya-yb)/l>.3||near(a,b)||near(c,d))continue;const q=[[a-nx,b-nz,0,run-l],[a+nx,b+nz,1,run-l],[c+nx,d+nz,1,run],[c-nx,d-nz,0,run]];for(const j of[0,1,2,0,2,3]){const v=q[j];P.push(v[0],L.height(v[0],v[1])+.45,v[1]);Uv.push(v[2],v[3])}}};
    for(const[x,z,rot]of TW){const c=Math.cos(rot),s=Math.sin(rot);for(let k=-4.5;k<=4.5;k+=1){const a=[],b=[];for(let j=-5;j<=5;j++){const u=k*34,v=j*31;a.push([x+u*c-v*s,z+u*s+v*c]);b.push([x+v*c-u*s,z+v*s+u*c])}line(a,Math.abs(k)<1?4.6:3);line(b,Math.abs(k)<1?4.6:3)}}
    const nz=makeNoise(st.seed+3),done=new Set;TW.forEach((a,i)=>{const o=TW.map((b,j)=>[Math.hypot(a[0]-b[0],a[1]-b[1]),j]).filter(q=>q[1]!==i).sort((p,q)=>p[0]-q[0]).slice(0,2);for(const[d,j]of o){const id=Math.min(i,j)+'-'+Math.max(i,j);if(done.has(id)||d>3600)continue;done.add(id);const b=TW[j],n=Math.max(4,Math.round(d/36)),pts=[];for(let k=0;k<=n;k++){const t=k/n,e=Math.sin(t*Math.PI)*Math.min(130,d*.09),m=nz(t*3+i*5,j*3.1)*e*2,l=d||1;pts.push([lerp(a[0],b[0],t)-(b[1]-a[1])/l*m,lerp(a[1],b[1],t)+(b[0]-a[0])/l*m])}line(pts,4.8)}});
    if(!P.length)return;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(Uv,2));const N=new Float32Array(P.length);for(let i=1;i<N.length;i+=3)N[i]=1;g.setAttribute('normal',new T.BufferAttribute(N,3));
    const m=patch(new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-40}),'road'+(dirt?1:0),{vd:'varying vec2 vRd;',v:'vRd=uv;',fd:'varying vec2 vRd;uniform sampler2D tD;',c:`{float d=texture2D(tD,vW.xz*.09).${dirt?'g':'a'};vec3 c=${dirt?'vec3(.42,.27,.17)':'vec3(.115,.115,.12)'}*(.6+.8*d);float dst=length(vW-cameraPosition);${dirt?'c*=1.-.25*smoothstep(.12,0.,abs(abs(vRd.x-.5)-.22));':'float ln=step(abs(vRd.x-.5),.02)*step(.45,fract(vRd.y*.12))*exp(-dst*.004);c=mix(c,vec3(.75),ln*.7);c=mix(c,vec3(.3,.26,.2),smoothstep(.4,.5,abs(vRd.x-.5))*.7);'}diffuseColor.rgb=c;}`});const o=new T.Mesh(g,m);o.receiveShadow=true;o.renderOrder=.5;W.add(o)}
  clouds(W,L,R,k){
    const st=L.st,A=[];this.glow=Array(12).fill(0);
    const add=(x,y,z,s,sh,cell)=>A.push([x,y,z,s,R(),sh,cell,.0]);
    const heap=(x,y,z,s,n,cell=-1,dark=0)=>{for(let i=0;i<n;i++){const a=R()*6.28,d=Math.sqrt(R()),h=R()*(1-d*.75);add(x+Math.cos(a)*d*s*1.5,y+h*s*.95,z+Math.sin(a)*d*s,s*(.5+R()*.4)*(1.12-d*.45),clamp(.28+h*.95-dark,0,1),cell)}};
    const n=Math.round(k.puffs*(HI?1:.62));const up=L.real?L.dest.elev:0;for(let i=0;i<n;i++){const o=L.real?[L.start,L.dest,{x:(L.start.x+L.dest.x)/2,z:(L.start.z+L.dest.z)/2}][i%3]:0,z=(R()-.5)*(st.len+7000)+(o?o.z:0),side=R()<.5?-1:1,x=o?o.x+side*(500+R()*7600):(R()<.35&&!st.engineOut?L.routeX(z)+(R()-.5)*700:side*(500+R()*4600)),s=90+R()*170;heap(x,Math.max(up+k.base+R()*240,L.peak(x,z,s)+150),z,s,HI?15:11)}
    L.cells.forEach((c,i)=>{const b=Math.max(430,L.ground(c.x,c.z)+330);for(let j=0;j<5;j++)heap(c.x+(R()-.5)*90,b+j*120,c.z+(R()-.5)*90,170+j*16,HI?9:6,i,.32-j*.07)});
    this.cl=A;const N=A.length;if(!N){this.cloudMesh=null;return}
    const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);g.instanceCount=N;
    this.ca=new T.InstancedBufferAttribute(new Float32Array(N*4),4);this.cb=new T.InstancedBufferAttribute(new Float32Array(N*3),3);g.setAttribute('a',this.ca);g.setAttribute('b',this.cb);
    const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:withU({tP:{value:puffTex},uG:{value:this.glow}}),
      vertexShader:`${SS}attribute vec4 a;attribute vec3 b;varying vec2 vU,vRo;varying float vS,vG,vF;varying vec3 vW,vR,vUp;uniform float uG[12];void main(){vU=position.xy;vS=b.y;int gi=int(b.z);vG=gi<0?0.:uG[gi];float an=(b.x-.5)*1.7;vRo=vec2(cos(an),sin(an));mat2 r=mat2(cos(an),-sin(an),sin(an),cos(an));vec2 p=r*position.xy*a.w;vR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);vUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        vec4 mv=viewMatrix*vec4(a.xyz,1.);vF=ss(a.w*.25,a.w*1.5,-mv.z);mv.xy+=p;vW=a.xyz+vR*p.x+vUp*p.y;gl_Position=projectionMatrix*mv;vU=position.xy;}`,
      fragmentShader:GLSL+`uniform sampler2D tP;varying vec2 vU,vRo;varying float vS,vG,vF;varying vec3 vW,vR,vUp;void main(){vec4 t=texture2D(tP,vU*.5+.5);float al=t.a*vF*.9;al*=mix(1.,exp(-pow(length(vW-cameraPosition)*uFogD,1.35)),.8);if(al<.012)discard;vec3 v=normalize(vW-cameraPosition);
        vec2 q=t.rg*2.-1.;q=vec2(q.x*vRo.x-q.y*vRo.y,q.x*vRo.y+q.y*vRo.x);vec3 N=normalize(vR*q.x+vUp*q.y-v*max(.15,1.-dot(q,q)));float sd=dot(N,uSun),top=N.y*.5+.5;float l=clamp((sd*.5+.5)*.62+vS*.42+top*.16-.14+(t.b-.55)*.35,0.,1.);l=l*l*(3.-2.*l);
        vec3 c=mix(uCd,uCl,l)*(1.+.22*l);float rim=pow(max(dot(v,uSun),0.),6.);c+=uSunC*rim*(1.-t.a*.7)*.8*(1.-uCover*.5);c=mix(c,uTop*.6+uFogA*.4,(1.-l)*.18);c+=vG*vec3(.75,.85,1.25)*(.4+t.b)*1.5+uFlash*.35;c*=1.-uNight*.62;c=mix(c,uFogA,uCover*uCover*.3);gl_FragColor=vec4(airFog(c,vW),al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    this.cloudMesh=new T.Mesh(g,m);this.cloudMesh.frustumCulled=false;this.cloudMesh.renderOrder=4;W.add(this.cloudMesh);this.sortT=0;this.order=A.map((_,i)=>i);
  }
  // a solid sheet of low cloud, seen from below, from inside and from above
  layer(W,L){const l=L.st.layer;this.lay=null;if(!l)return;const el=L.dest.elev,y=l.map(f=>el+f/RA.FT),mk=(h,up)=>{const m=new T.Mesh(new T.PlaneGeometry(60000,60000).rotateX(-Math.PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:withU({uUp:{value:up}}),vertexShader:'varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
      fragmentShader:GLSL+`varying vec3 vW;uniform float uUp;void main(){vec2 p=vW.xz;float n=texture2D(tN,p*.0011+uTime*.0006).r*.55+texture2D(tN,p*.0052+uTime*.001).g*.3+texture2D(tN,p*.021).b*.15;vec3 c=uUp>.5?mix(uCd*1.5,uCl*1.25+uSunC*.12,ss(.2,.75,n)):mix(uFogA*.72,uFogA*1.02,ss(.2,.8,n));c+=uFlash*.3;float d=length(vW-cameraPosition);gl_FragColor=vec4(mix(c,horizonC((vW-cameraPosition)/d),1.-exp(-d*.00012)),ss(4.,60.,abs(cameraPosition.y-vW.y)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));m.position.y=h;m.frustumCulled=false;m.renderOrder=up?3:4;W.add(m);return m};this.lay={y,lo:mk(y[0],0),hi:mk(y[1],1)};if(this.cloudMesh)this.cloudMesh.visible=false}
  layerAt(y,k){const l=this.lay;if(!l)return;const b=l.y[0],t=l.y[1],n=smooth(b-6,b+14,y)*(1-smooth(t-26,t+8,y)),under=1-smooth(b,b+14,y),fog=n>0?Math.pow(n,2)*.09:0;this.inCloud=Math.max(n,under*.85);U.uFogD.value=lerp(y>t?.00009:this.fogBase,.06,Math.pow(n,3))+fog*.2;U.uWhite.value=Math.max(n,under*.82);l.lo.visible=y<b+6;l.hi.visible=y>t-14;this.sun.intensity=k.sunI*(1-this.inCloud*.9)*(y>t?1.3:1)}
  sortClouds(){const c=this.cam.position,A=this.cl,D=A.map(p=>(p[0]-c.x)**2+(p[1]-c.y)**2+(p[2]-c.z)**2);this.order.sort((i,j)=>D[j]-D[i]);const a=this.ca.array,b=this.cb.array;this.order.forEach((i,k)=>{const p=A[i];a[k*4]=p[0];a[k*4+1]=p[1];a[k*4+2]=p[2];a[k*4+3]=p[3];b[k*3]=p[4];b[k*3+1]=p[5];b[k*3+2]=p[6]});this.ca.needsUpdate=this.cb.needsUpdate=true}
  hazards(W,L,R){
    const shaft=(col,al,twist)=>new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:withU({uC:{value:C(col)},uAl:{value:al},uTw:{value:twist}}),
      vertexShader:'uniform float uTw,uTime;varying vec2 vU;varying vec3 vW,vN2;void main(){vU=uv;vec3 p=position;if(uTw>.5){float k=uv.y;p.x+=sin(uTime*1.1+k*5.)*14.*k;p.z+=cos(uTime*.9+k*4.)*12.*k;}vN2=normalize(normalMatrix*normal);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader:GLSL+`uniform vec3 uC;uniform float uAl,uTw;varying vec2 vU;varying vec3 vW,vN2;void main(){float a;if(uTw>.5){float n=texture2D(tN,vec2(vU.x*2.+uTime*.55+vU.y*1.4,vU.y*1.1-uTime*.16)).g;a=(.45+n*.85)*ss(0.,.03,vU.y)*ss(1.,.75,vU.y);}else{float n=texture2D(tN,vec2(vU.x*7.,vU.y*.35+uTime*.14)).b;a=(.25+n*.8)*ss(0.,.1,vU.y)*ss(1.,.9,vU.y);}
        a*=pow(abs(normalize(vN2).z),1.3)*uAl;gl_FragColor=vec4(airFog(uC*(1.+uFlash),vW),clamp(a,0.,.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    if(L.cells.length){const m=shaft(this.look.night?'#26324c':'#6f7c84',.6,0);L.cells.forEach(c=>{const y=L.ground(c.x,c.z),h=Math.max(430,y+330)+60-y;const o=new T.Mesh(new T.CylinderGeometry(155,110,h,28,1,true),m);o.position.set(c.x,y+h/2,c.z);o.renderOrder=3;W.add(o);const s=new T.Sprite(new T.SpriteMaterial({map:glowTex,color:'#bcd0ff',transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0}));s.position.set(c.x,y+h-20,c.z);s.scale.set(620,420,1);s.renderOrder=5;W.add(s);c.spr=s})}
    this.fun=[];if(L.funnels.length){const sand=L.height(L.funnels[0].x0,L.funnels[0].z0)>1&&(L.st.terrain==='savanna'||L.st.terrain==='kili'),m=shaft(this.look.night?'#2b3854':sand?'#b98c58':'#8b9a9e',1.15,1);
      L.funnels.forEach(f=>{const pr=[];for(let i=0;i<=22;i++){const k=i/22;pr.push(new T.Vector2(9+30*k**1.6+90*Math.max(0,k-.78)**1.3*3,k*560))}const g=new T.LatheGeometry(pr,30),o=new T.Mesh(g,m);o.renderOrder=3;W.add(o);const b=new T.Sprite(new T.SpriteMaterial({map:RA.Surf.smoke,color:sand?'#cfa670':'#e8eeee',transparent:true,depthWrite:false,opacity:.7}));b.scale.set(80,34,1);W.add(b);this.fun.push({f,o,b})})}
    if(L.masts.length){const l=[],P=[];L.masts.forEach(m=>{for(let i=0;i<8;i++)l.push([at(new T.CylinderGeometry(1.1,1.1,m.h/8,4,1),m.x,m.y+m.h/8*(i+.5),m.z),i%2?'#f4f2ee':'#d5301f']);for(const a of[0,2.09,4.19])l.push([strut([m.x,m.y+m.h*.92,m.z],[m.x+Math.cos(a)*m.h*.5,m.y,m.z+Math.sin(a)*m.h*.5],.14),'#777']);P.push(m.x,m.y+m.h+1,m.z,m.x,m.y+m.h*.5,m.z)});W.add(new T.Mesh(merge(l),std({vertexColors:true},'field')));const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));this.beacon=new T.Points(g,new T.PointsMaterial({map:glowTex,color:'#ff2a1a',size:34,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));W.add(this.beacon)}else this.beacon=null;
    this.birds=[];if(L.flocks.length){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,-.9,0,0,.7,-2.1,0,.1, 0,0,.7,0,0,-.9,2.1,0,.1],3));g.computeVertexNormals();const m=patch(new T.MeshLambertMaterial({color:'#ffffff',side:T.DoubleSide,emissive:'#888'}),'bird',{vd:'uniform float uTime;',vb:'transformed.y+=abs(position.x)*sin(uTime*9.+instanceMatrix[3].x*2.)*.55;'});
      L.flocks.forEach(f=>{const n=13,o=new T.InstancedMesh(g,m,n);const M=new T.Matrix4;for(let i=0;i<n;i++){const k=Math.ceil(i/2),s=i%2?1:-1;M.makeRotationY(-Math.PI/2).setPosition(-k*2.6+R(),(R()-.5)*3,s*k*2.3);o.setMatrixAt(i,M)}o.frustumCulled=false;W.add(o);this.birds.push({f,o})})}
  }
  rings(W,L){
    const hot=(c,k)=>C(c).multiplyScalar(k);this.ring=L.gates.map(q=>{const G=new T.Group();G.position.set(q.x,q.y,q.z);G.rotation.y=-q.h;
      const m=new T.MeshBasicMaterial({color:hot('#ffffff',1.9),transparent:true}),r=new T.Mesh(new T.TorusGeometry(q.r,.42,8,96),m),m2=new T.MeshBasicMaterial({color:hot('#ff4a26',3.2),transparent:true}),seg=[];for(let i=0;i<4;i++)seg.push([at(new T.TorusGeometry(q.r+2.1,.62,8,24,.62),0,0,0,0,0,i*1.5708+.475)]);const o=new T.Mesh(merge(seg),m2);
      const gl=new T.Mesh(new T.CircleGeometry(q.r,64),new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:.04,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}));G.add(r,o,gl);W.add(G);return{G,r,o,gl,q,hit:0}});
    // guide line to the next waypoint
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-2.6,0,1.2,0,0,-1.6,0,0,-.5, 2.6,0,1.2,0,0,-.5,0,0,-1.6],3));this.path=new T.InstancedMesh(g,new T.MeshBasicMaterial({color:hot('#ffffff',1.3),transparent:true,opacity:.62,side:T.DoubleSide,depthWrite:false}),26);this.path.frustumCulled=false;this.path.renderOrder=5;W.add(this.path)
  }
  bolt(i,strong){const c=this.land.cells[i];if(!c)return;const l=[],y1=c.spr.position.y+40,y0=this.land.ground(c.x,c.z),seg=(a,b,r)=>l.push([strut(a,b,r),'#fff']);let p=[c.x+(Math.random()-.5)*40,y1,c.z];const n=13,ex=c.x+(Math.random()-.5)*70,ez=c.z+(Math.random()-.5)*70;
    for(let k=1;k<=n;k++){const f=k/n,q=[lerp(c.x,ex,f)+(Math.random()-.5)*46*(k<n),lerp(y1,y0,f),lerp(c.z,ez,f)+(Math.random()-.5)*46*(k<n)];seg(p,q,1.7);if(Math.random()<.4){let b=q;for(let j=0;j<3;j++){const e=[b[0]+(Math.random()-.5)*60,b[1]-22-Math.random()*18,b[2]+(Math.random()-.5)*60];seg(b,e,.7);b=e}}p=q}
    this.boltMesh.geometry.dispose();this.boltMesh.geometry=merge(l);this.boltMesh.visible=true;this.boltT=.28;this.flash=Math.max(this.flash,strong)}
  boom(s){for(let i=0;i<26;i++){const a=Math.random()*6.28,v=4+Math.random()*16;this.puff(s.x+Math.cos(a)*2,s.y+1,s.z+Math.sin(a)*2,Math.cos(a)*v,4+Math.random()*14,Math.sin(a)*v,i<11?['#ffb03a','#ff6a1e','#ffd98a'][i%3]:'#2b2826',9+Math.random()*13,1.4+Math.random()*3,3)}
    const G=this.parts=new T.Group();for(let i=0;i<16;i++){const m=new T.Mesh(new T.BoxGeometry(.6+Math.random()*4.6,.16,.8+Math.random()*2),std({color:['#f4f6f8','#b9c1ca','#33373d'][i%3]},'std'));m.position.set(s.x,s.y+1,s.z);m.userData={v:new T.Vector3(s.vx*.3+(Math.random()-.5)*22,8+Math.random()*14,s.vz*.3+(Math.random()-.5)*22),r:Math.random()*9};G.add(m)}this.scene.add(G);this.plane.visible=false}

  // ---- draw one frame of a flight
  // outside the plane: swing the camera round it, look from above or below, move closer or further. It stays where it is left until the seat is taken again
  swing(a,p,z=1){const o=this.sw||(this.sw={a:0,p:0,z:1,A:0,P:0,Z:1});o.a+=a;o.p=clamp(o.p+p,-.5,1.25);o.z=clamp(o.z*z,.5,5)}
  frame(s,dt,orbit){
    const L=this.land,k=this.look,t=this.t+=dt,p=this.plane,cam=this.cam,st=L.st;U.uTime.value=t;
    if(p.visible){const u=p.userData;p.position.set(s.x,s.y,s.z);p.rotation.set(s.pitch,-s.h,-s.bank,'YXZ');u.w=lerp(u.w,s.engine?10+s.thr*30:s.ground?0:3,Math.min(1,dt*1.2));u.fans.forEach(f=>f.rotation.z+=u.w*dt);
      const low=s.ground||s.next>=L.gates.length-3||s.t<9,gt=(s.ground||s.t<11.5&&s.agl<60||s.next>=L.gates.length-3)?1:0,cut=dt>.4||this.snap;u.g=cut?gt:clamp(u.g+Math.sign(gt-u.g)*dt*.45,0,1);u.f=cut?(low?1:0):clamp(u.f+Math.sign((low?1:0)-u.f)*dt*.35,0,1);if(s.jet){u.g=s.gearPos;u.f=s.flapPos/8}
      u.gear.visible=u.g>.02;u.gear.position.y=(1-u.g)*u.R*1.35;u.gear.scale.y=.35+.65*u.g;u.flaps.forEach(f=>{f.position.z=u.f*.34*u.size;f.rotation.x=0;f.position.y=f.userData.y0??(f.userData.y0=f.position.y);const a=u.f*.5,z=f.userData.z;f.rotation.x=a*.5;f.position.y=f.userData.y0+z*Math.sin(a*.5)-u.f*.06;f.position.z+=z*(1-Math.cos(a*.5))});
      const nt=k.night?1:k.cover>.7?.8:.45;u.lamps.forEach(l=>l.material.opacity=nt);const st1=t%1.15;u.strobe.forEach(l=>l.material.opacity=st1<.05||st1>.13&&st1<.17?1:0);u.beacon.forEach(l=>l.material.opacity=Math.max(0,Math.sin(t*5.4))**6*.9);const ll=s.jet?(s.lights.land?1:0):(s.agl<170||k.night)?1:0;{const fx=Math.sin(s.h),fz=-Math.cos(s.h),dx=cam.position.x-s.x,dz=cam.position.z-s.z,f=smooth(.1,.9,(fx*dx+fz*dz)/(Math.hypot(dx,dz)||1));u.land.forEach(l=>l.material.opacity=ll*f*(k.night||k.cover>.7?1:.7))}u.fin.emissiveIntensity=k.night?.55:k.cover>.7?.12:0;u.body.emissiveIntensity=k.night?1.8:k.cover>.7||st.look==='dust'?.5:0;if(this.spot){this.spot.intensity=ll*(k.night?5200:1500);this.spot.position.copy(p.position);const a=s.h;this.spot.target.position.set(s.x+Math.sin(a)*60,s.y-13+Math.sin(s.pitch)*30,s.z-Math.cos(a)*60)}}
    // ground shadow, sun
    const gy=L.ground(s.x,s.z),sd=U.uSun.value;this.sun.target.position.set(s.x,Math.max(gy,s.y-120),s.z);this.sun.position.copy(this.sun.target.position).addScaledVector(sd,700);
    this.blob.position.set(s.x,gy+.35,s.z);this.blob.rotation.y=-s.h;this.blob.material.opacity=p.visible?(k.night?.35:.5)*smooth(70,3,s.y-gy)*(k.cover>.6||k.night?1:.45):0;
    // trails from the wing tips
    const tv=new T.Vector3;this.trails.forEach((tr,i)=>{const u=tr.userData,tip=p.userData.tip;tv.set((i?1:-1)*tip[0],tip[1],tip[2]).applyEuler(p.rotation).add(p.position);u.pts.unshift([tv.x,tv.y,tv.z,p.visible&&!s.ground?Math.min(.6,smooth(.42,.85,Math.abs(s.bank))*.5+(k.cover>.7?smooth(.12,.3,Math.abs(s.pitch))*.4:0)):0]);if(u.pts.length>u.n)u.pts.pop();const P=tr.geometry.attributes.position.array,A=tr.geometry.attributes.a.array;for(let j=0;j<u.n;j++){const q=u.pts[Math.min(j,u.pts.length-1)],w=.05+j*.01;P.set([q[0],q[1]-w,q[2],q[0],q[1]+w,q[2]],j*6);A[j*2]=A[j*2+1]=q[3]*(1-j/u.n)}tr.geometry.attributes.position.needsUpdate=tr.geometry.attributes.a.needsUpdate=true});
    // smoke
    if(s.hull<45&&p.visible&&Math.random()<dt*(s.hull<=0?22:11))this.puff(s.x+Math.sin(s.h)*2,s.y-.4,s.z-Math.cos(s.h)*2,s.vx*.55,1.5,s.vz*.55,s.hull<=0?'#1d1b1a':'#6b6966',1.6,1.6,4);
    for(const q of this.smoke.userData.p){if(q.l<=0)continue;q.l-=dt;const f=1-q.l/q.m;q.s.position.addScaledVector(q.v,dt);q.v.multiplyScalar(1-dt*1.2);q.s.scale.setScalar(q.z*(1+f*q.gr));q.s.material.opacity=Math.max(0,(1-f)*.8);if(q.l<=0)q.s.visible=false}
    if(this.parts)for(const m of this.parts.children){const u=m.userData;u.v.y-=20*dt;m.position.addScaledVector(u.v,dt);m.rotation.x+=u.r*dt;m.rotation.z+=u.r*dt;const g=L.ground(m.position.x,m.position.z)+.2;if(m.position.y<g){m.position.y=g;u.v.set(0,0,0);u.r=0}}
    // rings
    this.ring.forEach((g,i)=>{const d=i-s.next;if(d<0){g.hit+=dt;const l=s.gateLog[i],f=Math.min(1,g.hit*2.2);g.G.visible=f<1&&!orbit&&!this.shot;g.G.scale.setScalar(l?1+f*1.3:1-f*.4);g.r.material.opacity=g.o.material.opacity=1-f;g.gl.material.opacity=l?(1-f)*.5:0}
      else{g.G.visible=d<3&&!orbit&&!this.shot;g.hit=0;g.G.scale.setScalar(1);g.r.material.opacity=d===0?1:.42-.12*d;g.o.visible=d===0;g.o.material.opacity=1;g.gl.material.opacity=d===0?.05:.015;g.o.rotation.z+=dt*.7}});
    {const M=this.pm||(this.pm=new T.Matrix4),E=this.pe||(this.pe=new T.Euler),Q=this.pq||(this.pq=new T.Quaternion),V=new T.Vector3,Sc=new T.Vector3(1,1,1),g0=L.gates[s.next],tg=g0||{x:L.dest.x-L.dest.fx*330,y:L.dest.elev+2,z:L.dest.z-L.dest.fz*330},dx=tg.x-s.x,dy=tg.y-s.y,dz=tg.z-s.z,D=Math.hypot(dx,dy,dz)||1,yaw=Math.atan2(dx,-dz),pit=Math.asin(clamp(dy/D,-1,1));this.path.visible=!orbit&&s.phase==='air'&&!this.shot;let n=0;const off=26-(t*34)%26;for(let i=0;i<26;i++){const q=60+off+i*26;if(q>D-8)break;const f=q/D,sg=Math.sin(f*Math.PI)*0;V.set(s.x+dx*f,s.y+dy*f-5+sg,s.z+dz*f);Q.setFromEuler(E.set(pit,-yaw,0,'YXZ'));const z=clamp((q-60)/90,0,1)*(1-clamp((q-560)/200,0,1));Sc.setScalar(z);this.path.setMatrixAt(n++,M.compose(V,Q,Sc))}this.path.count=n;this.path.instanceMatrix.needsUpdate=true}
    // hazards
    L.cells.forEach((c,i)=>{const g=RA.cellGlow(c,s.t),f=g*(.55+.45*Math.sin(t*34)*Math.sin(t*21));this.glow[i]=f;c.spr.material.opacity=f*.8});
    const o={};for(const f of this.fun){RA.funnelPos(f.f,s.t,o);const y=L.ground(o.x,o.z);f.o.position.set(o.x,y-1,o.z);f.b.position.set(o.x,y+8,o.z);f.b.material.rotation=t}
    for(const b of this.birds){RA.flockPos(b.f,s.t,o);b.o.position.set(o.x,o.y,o.z);b.o.rotation.y=b.f.dir>0?0:Math.PI}
    if(this.beacon)this.beacon.material.opacity=.35+.65*Math.max(0,Math.sin(t*4));
    const wa=Math.atan2(s.windX,-s.windZ),ws=Math.hypot(s.windX,s.windZ);for(const q of this.socks){q.m.rotation.set(0,0,0);q.m.rotation.order='YXZ';q.m.rotation.y=-(wa-q.h);q.m.rotation.x=-clamp(ws/11,.12,1)*1.5+Math.sin(t*7)*.07;q.m.rotation.x*=-1;q.m.rotation.x-=0}
    for(const q of this.papi){const[al]=L.rw(q.w,s.x,s.z),dd=-(q.w.len/2-q.aim)-al,ang=Math.atan2(s.y-(st.sim?0:s.G)-q.w.elev,Math.max(dd,1))*57.3;q.m.material.color.set(ang>(st.sim?3.5-q.i*.333:5.7-q.i*.62)?'#ffffff':'#ff1c10')}
    // lightning light
    if(this.boltT>0){this.boltT-=dt;this.boltMesh.material.opacity=this.boltT>.12?1:.35+Math.random()*.5;if(this.boltT<=0)this.boltMesh.visible=false}
    this.flash=Math.max(0,this.flash-dt*3.2);U.uFlash.value=this.flash*(.6+.4*Math.random());this.hemi.intensity=k.amb*(k.night?1.3:1.5)*(1+this.flash*2.2);
    // camera
    const c=cam.position;
    const sz=p.userData.size,ck=this.ck=!!this.pit&&this.mode===1&&!orbit&&!this.shot&&p.visible;if(p.userData.in!==ck){p.userData.in=ck;p.userData.ext.forEach(o=>o.visible=!ck)}
    if(orbit){const a=orbit.a+t*orbit.w,r=orbit.r*sz;c.set(s.x+Math.sin(a)*r,s.y+orbit.y*sz,s.z+Math.cos(a)*r);const g=L.ground(c.x,c.z)+2;if(c.y<g)c.y=g;cam.up.set(0,1,0);cam.lookAt(s.x+(orbit.ox||0)*sz*Math.cos(a),s.y+(orbit.oy||0)*sz,s.z-(orbit.ox||0)*sz*Math.sin(a));this.init=0;if(Math.abs(cam.fov-(orbit.fov||this.fov))>.1){cam.fov=orbit.fov||this.fov;cam.updateProjectionMatrix()}}
    else if(this.shot){this.shot(s,c,cam,sz,dt);this.init=0}
    else{const e=s.h;if(!this.init){this.camH=e;this.camPi=s.pitch;this.init=1}this.camH+=RA.angDiff(e,this.camH)*Math.min(1,dt*3.4);this.camPi+=(s.pitch-this.camPi)*Math.min(1,dt*2.8);
      const sh=s.over?0:s.shake,jx=Math.sin(t*41)*sh*.12+Math.sin(t*67)*sh*.08,jy=Math.sin(t*53)*sh*.14;
      if(ck){const n=p.userData.eye,P=this.pit;P.frame(s,dt,k,this.env&&this.env.texture,cam.aspect);tv.set(P.cam.position.x/2,n[1]+P.cam.position.y/2,n[2]+P.cam.position.z/2).applyEuler(p.rotation).add(p.position);c.copy(tv);cam.up.set(0,1,0);cam.quaternion.copy(p.quaternion).multiply(P.cam.quaternion);if(Math.abs(cam.fov-P.cam.fov)>.02){cam.fov=P.cam.fov;cam.updateProjectionMatrix()}}
      else if(this.sw){const o=this.sw,e_=Math.min(1,dt*10);o.A+=(o.a-o.A)*e_;o.P+=(o.p-o.P)*e_;o.Z+=(o.z-o.Z)*e_;const D=(cam.aspect<.8?35:27)*sz*o.Z,q=this.camH+o.A,pi=clamp(o.P+.24,-.45,1.5),y0=s.y+1.2*sz;c.set(s.x-Math.sin(q)*Math.cos(pi)*D,y0+Math.sin(pi)*D,s.z+Math.cos(q)*Math.cos(pi)*D);const g=L.ground(c.x,c.z)+1.2;if(c.y<g)c.y=g;cam.up.set(0,1,0);cam.lookAt(s.x,y0+clamp((1.6-o.Z)*2.4,0,1.5)*sz,s.z)}
      else{const D=cam.aspect<.8?35:27,h=this.camH,pi=this.camPi*.7,dd=D*sz*(1+(s.v-55)*.0016);
        c.set(s.x-Math.sin(h)*Math.cos(pi)*dd+jx*3,s.y+6.6*sz-Math.sin(pi)*dd+jy*3,s.z+Math.cos(h)*Math.cos(pi)*dd);const g=L.ground(c.x,c.z)+1.6;if(c.y<g)c.y=g;cam.up.set(Math.sin(-s.bank*.18)*-Math.cos(h),Math.cos(s.bank*.18),Math.sin(-s.bank*.18)*-Math.sin(h));
        cam.lookAt(s.x+Math.sin(h)*34,s.y+3.6*sz+Math.sin(pi)*34,s.z-Math.cos(h)*34)}
      const f=this.fov+clamp((s.v-58)*.28,-4,9);if(!ck&&Math.abs(f-cam.fov)>.05){cam.fov+=(f-cam.fov)*Math.min(1,dt*3);cam.updateProjectionMatrix()}}
    if(this.wx.visible){const u=this.wx.material.uniforms,box=90;u.uC.value.copy(c);const sn=st.snow,du=st.look==='dust'&&!st.rain,fall=sn?-7:du?-.6:-46;this.po=this.po||new T.Vector3;this.po.x=(this.po.x+s.windX*dt)%box;this.po.z=(this.po.z+s.windZ*dt)%box;this.po.y=(this.po.y+fall*dt)%box;u.uO.value.copy(this.po);const q=sn||du?.012:.045;u.uV.value.set((s.windX-s.vx)*q,(fall-s.vy)*q,(s.windZ-s.vz)*q)}
    if((this.sortT-=dt)<=0&&this.cloudMesh){this.sortT=.3;this.sortClouds()}
    if(L.real)for(const o of this.woods){const b=o.boundingSphere;o.visible=Math.hypot(b.center.x-c.x,b.center.z-c.z)-b.radius<4200} // a tree further off than this is smaller than a dot
    for(const q of this.chunks){const d=Math.hypot(q.x-c.x,q.z-c.z)*(L.real?this.tier===2?1:1.6:14336/L.SIZE),l=L.real?d<2100?0:d<4200?1:d<8000?2:3:d<2100?0:d<4200?1:2;if(q.l!==l){q.l=l;q.m.geometry.setIndex(this.lodIdx[l])}}
    this.layerAt(c.y,k);this.sky.position.copy(c);this.water.position.set(Math.round(c.x/500)*500,0,Math.round(c.z/500)*500);
    cam.updateMatrixWorld();this.look2(s);if(!this.skip)this.film.draw(this.scene,cam,this.fx,ck?this.pit:null)
  }
  look2(s){const cam=this.cam,k=this.look,v=new T.Vector3().copy(U.uSun.value).multiplyScalar(1000).add(cam.position).project(cam),f=new T.Vector3;cam.getWorldDirection(f);const d=f.dot(U.uSun.value),e=Math.max(Math.abs(v.x),Math.abs(v.y));
    const wetT=this.ck?0:this.shot||this.land.st.rain>.3?(this.land.st.rain||0)*(s.ground?.6:1):0;this.wet=this.ck?0:lerp(this.wet||0,wetT*.7,.02);
    this.fx={sun:new T.Vector2(v.x*.5+.5,v.y*.5+.5),sunA:d>0?smooth(1.5,.85,e)*(k.night?.25:1)*(this.ck?.4:1)*(1-(this.inCloud||0)):0,th:k.night?.7:st_dust(k)?3:1.9,wet:this.wet,t:this.t%600,shake:s.over?0:s.shake,tint:k.tint||'#fff',sat:k.sat||1.1,fade:this.fade||0}}
  // a still for the postcard
  still(s,w,h){const c=this.cam,sv=[c.position.clone(),c.quaternion.clone(),c.fov];const a=Math.atan2(Math.sin(s.h),-Math.cos(s.h))+2.45,r=(s.over&&s.result==='crash'?46:33)*this.plane.userData.size;c.position.set(s.x+Math.sin(a)*r,Math.max(this.land.ground(s.x+Math.sin(a)*r,s.z-Math.cos(a)*r)+1.7,s.y+(s.ground?1.5:3)),s.z-Math.cos(a)*r);c.up.set(0,1,0);c.fov=c.aspect<.8?64:36;c.updateProjectionMatrix();c.lookAt(s.x,s.y+2.2,s.z);this.look2(s);this.film.draw(this.scene,c,this.fx);
    const o=document.createElement('canvas');o.width=w;o.height=h;const e=this.r.domElement,k=Math.max(w/e.width,h/e.height),sw=w/k,sh=h/k;o.getContext('2d').drawImage(e,(e.width-sw)/2,(e.height-sh)*.5,sw,sh,0,0,w,h);c.position.copy(sv[0]);c.quaternion.copy(sv[1]);c.fov=sv[2];c.updateProjectionMatrix();return o}
}
const R2=i=>Math.abs(Math.sin(i*12.9));
Object.assign(RA,{View,U,HI,LOOKS,SHAPE,merge,at});RA.W3={patch,std,merge,at,canvasTex,glowTex,glowFog,C,loft,strut,apronMat,houseMat,buildPlane,withU,GLSL,SS};
})();
