// Rough Air: every surface texture, painted once when the game opens, so there is nothing extra to download.
// ground detail, leaves, cloud puffs, and the light that comes in through the flight deck windows. Needs three.js and sim.js.
(function(){
const RA=window.RA,{clamp,lerp,smooth,rng,makeNoise}=RA,T=THREE;
const small=matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<560;
// a value noise that repeats, quick enough to fill a texture several times over
const lattice=(P,seed)=>{const r=rng(seed),a=new Float32Array(P*P);for(let i=0;i<a.length;i++)a[i]=r();return a};
function addNoise(out,S,P,amp,seed,fold){const L=lattice(P,seed),xi=new Int32Array(S),xf=new Float32Array(S);for(let x=0;x<S;x++){const u=x/S*P,i=Math.floor(u),f=u-i;xi[x]=i;xf[x]=f*f*(3-2*f)}
  for(let y=0;y<S;y++){const a=(xi[y]%P)*P,b=((xi[y]+1)%P)*P,v=xf[y];for(let x=0;x<S;x++){const i=xi[x]%P,j=(xi[x]+1)%P,u=xf[x];let n=(L[a+i]*(1-u)+L[a+j]*u)*(1-v)+(L[b+i]*(1-u)+L[b+j]*u)*v;if(fold)n=1-Math.abs(n*2-1);out[y*S+x]+=n*amp}}}
const level=(a,lo=0,hi=1)=>{let m=1e9,M=-1e9;for(const v of a){if(v<m)m=v;if(v>M)M=v}const k=(hi-lo)/(M-m||1);for(let i=0;i<a.length;i++)a[i]=lo+(a[i]-m)*k;return a};
const even=a=>{let s=0;for(const v of a)s+=v;s/=a.length;let d=0;for(const v of a)d+=(v-s)**2;d=Math.sqrt(d/a.length)||1;for(let i=0;i<a.length;i++)a[i]=clamp(.5+(a[i]-s)/d*.17,0,1);return a};
const stamp=(a,S,x,y,r,v)=>{const R=Math.ceil(r);for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const d=Math.hypot(i,j)/r;if(d<1){const k=((y+j+S)%S|0)*S+((x+i+S)%S|0);a[k]+=(1-d*d)*v}}};
// ground: red is grass, green is bare soil with stones, blue is bush and treetops, alpha is rock and ripples
const ground=(()=>{const S=small?256:512,ch=[0,1,2,3].map(()=>new Float32Array(S*S)),r=rng(77),q=S/512;
  addNoise(ch[0],S,16,.5,1);addNoise(ch[0],S,48,.6,2);addNoise(ch[0],S,128,.7,3);for(let i=0;i<5200*q*q;i++){let x=r()*S,y=r()*S;const a=r()*6.28,n=4+r()*7,v=(r()-.42)*.8;for(let j=0;j<n*q;j++){ch[0][((y+S)%S|0)*S+((x+S)%S|0)]+=v;x+=Math.cos(a);y+=Math.sin(a)}}
  addNoise(ch[1],S,8,.8,4);addNoise(ch[1],S,32,.6,5);addNoise(ch[1],S,128,.45,6);for(let i=0;i<1500*q;i++)stamp(ch[1],S,r()*S|0,r()*S|0,(1+r()*r()*4)*q+.6,(r()-.4)*1.3);
  addNoise(ch[2],S,6,.5,7);for(let i=0;i<2300;i++)stamp(ch[2],S,r()*S|0,r()*S|0,(5+r()*13)*q,.5+r()*.7);addNoise(ch[2],S,96,.6,8);
  addNoise(ch[3],S,5,1,9,1);addNoise(ch[3],S,13,.7,10,1);addNoise(ch[3],S,40,.4,11,1);addNoise(ch[3],S,120,.3,12);
  ch.forEach(even);const d=new Uint8Array(S*S*4);for(let i=0;i<S*S;i++)for(let c=0;c<4;c++)d[i*4+c]=ch[c][i]*255;
  const t=new T.DataTexture(d,S,S);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=small?2:8;t.needsUpdate=true;return t})();

// leaves: one sheet with four pictures. Each smaller copy keeps the same share of leaf to gap, so far trees don't melt away
const leaves=(()=>{const S=small?256:512,H=S/2,c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),r=rng(5);g.clearRect(0,0,S,S);
  const leaf=(x,y,l,w,a,v)=>{g.save();g.translate(x,y);g.rotate(a);const k=clamp(v,0,1)*255|0;g.fillStyle=`rgb(${k},${k},${k})`;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(l*.4,-w,l,0);g.quadraticCurveTo(l*.4,w,0,0);g.fill();g.restore()};
  const clump=(ox,oy,n,l,sq,holes)=>{g.save();g.beginPath();g.rect(ox,oy,H,H);g.clip();for(let i=0;i<n;i++){const t=i/n,a=r()*6.28,lob=.8+.2*Math.sin(a*5+ox),d=Math.pow(r(),holes)*H*.4*lob*(1.04-t*.16),x=ox+H/2+Math.cos(a)*d,y=oy+H/2+Math.sin(a)*d*sq;leaf(x,y,H*l*(.7+r()*.6),H*l*.36,a+(r()-.5)*1.9,.3+.5*t+.22*(oy+H/2-y)/H+(r()-.5)*.2)}g.restore()};
  clump(0,0,820,.075,.96,.62);clump(H,0,1300,.05,.62,.5);
  // a palm frond, base at the left
  g.save();g.beginPath();g.rect(0,H,H,H);g.clip();for(let i=0;i<90;i++){const t=i/90,x=H*(.02+t*.93),l=H*.36*Math.sin(Math.PI*Math.min(1,.16+t*.9))**.8+H*.03;for(const s of[-1,1])leaf(x,H*1.5,l,H*.011,s*(1.15-t*.62)+(r()-.5)*.14,.42+.4*r())}g.fillStyle='#a5a5a5';g.fillRect(0,H*1.5-H*.007,H*.95,H*.014);g.restore();
  clump(H,H,520,.11,.8,.55);
  const im=g.getImageData(0,0,S,S).data,mips=[];let w=S,cur=new Float32Array(S*S*4);for(let i=0;i<S*S;i++){const a=im[i*4+3]/255;cur[i*4]=im[i*4]/255*a;cur[i*4+3]=a}
  const cover=(a,n,k)=>{let q=0;for(let i=0;i<n;i++)if(a[i*4+3]*k>.5)q++;return q/n},want=cover(cur,S*S,1);
  while(1){const n=w*w;let lo=.5,hi=4;for(let i=0;i<9;i++){const m=(lo+hi)/2;cover(cur,n,m)<want?lo=m:hi=m}const k=w===S?1:(lo+hi)/2,d=new Uint8Array(n*4);for(let i=0;i<n;i++){const a=cur[i*4+3],v=a>.004?cur[i*4]/a:.5;d[i*4]=d[i*4+1]=d[i*4+2]=v*255;d[i*4+3]=clamp(a*k,0,1)*255}mips.push({data:d,width:w,height:w});if(w===1)break;const h=w/2,o=new Float32Array(h*h*4);for(let y=0;y<h;y++)for(let x=0;x<h;x++)for(const c2 of[0,3])o[(y*h+x)*4+c2]=(cur[(y*2*w+x*2)*4+c2]+cur[(y*2*w+x*2+1)*4+c2]+cur[((y*2+1)*w+x*2)*4+c2]+cur[((y*2+1)*w+x*2+1)*4+c2])/4;cur=o;w=h}
  const t=new T.DataTexture(mips[0].data,S,S);t.mipmaps=mips;t.generateMipmaps=false;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=2;t.needsUpdate=true;return t})();

// cloud puffs: red and green say which way the surface faces, blue how thick it is, alpha its shape
const puff=(()=>{const S=small?128:256,n=makeNoise(9),r=rng(23),h=new Float32Array(S*S),al=new Float32Array(S*S),ball=(cx,cy,R)=>{const x0=Math.max(0,(cx-R)*S|0),x1=Math.min(S,(cx+R)*S+1),y0=Math.max(0,(cy-R)*S|0),y1=Math.min(S,(cy+R)*S+1);for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const d=(((x+.5)/S-cx)**2+((y+.5)/S-cy)**2)/(R*R);if(d<1){const v=Math.sqrt(1-d)*R*2.2+(.2-((cx-.5)**2+(cy-.5)**2))*1.1,i=y*S+x,k=.045,m=Math.max(0,k-Math.abs(h[i]-v))/k;h[i]=Math.max(h[i],v)+m*m*k*.25}}};
  // a heap of balls, big ones first, the way a real cloud heaps up
  for(const[c,R,D]of[[5,.2,.13],[16,.12,.24],[46,.068,.33],[90,.036,.37]])for(let i=0;i<c;i++){const a=r()*6.28,d=Math.sqrt(r())*D;ball(.5+Math.cos(a)*d*1.12,.5+Math.sin(a)*d*.82,R*(.75+r()*.5))}
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const u=x/S*2-1,v=y/S*2-1,i=y*S+x,f=n(u*5+9,v*5)*.55+n(u*12,v*12+4)*.4+n(u*27+3,v*27)*.22;h[i]+=f*.05;al[i]=smooth(.02,.5,h[i]+f*.22-.07)*smooth(1,.74,Math.hypot(u,v))}
  const d=new Uint8Array(S*S*4),H=(x,y)=>h[clamp(y,0,S-1)*S+clamp(x,0,S-1)],e=S/128;for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*4,gx=(H(x-e,y)-H(x+e,y))*S/(2*e)*.38,gy=(H(x,y-e)-H(x,y+e))*S/(2*e)*.38,l=Math.hypot(gx,gy,1);d[i]=128+gx/l*127;d[i+1]=128+gy/l*127;d[i+2]=clamp(h[y*S+x]*1.5,0,1)*255;d[i+3]=al[y*S+x]*255}
  const t=new T.DataTexture(d,S,S);t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t})();

const smoke=(()=>{const s=puff.image,S=s.width,d=new Uint8Array(S*S*4);for(let i=0;i<S*S;i++){d[i*4]=d[i*4+1]=d[i*4+2]=clamp(90+s.data[i*4+2]*.8,0,255);d[i*4+3]=s.data[i*4+3]}const t=new T.DataTexture(d,S,S);t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t})();

// ---------------------------------------------------------------- light inside the flight deck
// The cabin is cut into small cubes. From the middle of each, rays go out in every direction; the ones that leave through a window bring in daylight.
// The result says how bright each place is and where its light comes from. root holds solid meshes, box is [min, max].
function daylight(root,box,size,rays=small?32:72){
  const[a,b]=box,n=[0,1,2].map(i=>Math.ceil((b[i]-a[i])/size)),[X,Y,Z]=n,solid=new Uint8Array(X*Y*Z),v=[new T.Vector3,new T.Vector3,new T.Vector3],p=new T.Vector3,id=(x,y,z)=>(z*Y+y)*X+x;
  root.updateWorldMatrix(true,true);root.traverse(o=>{if(!o.isMesh||o.userData.air||!o.visible||o.material.visible===false||o.material.transparent)return;for(let q=o;q;q=q.parent)if(q.userData.air)return;const g=o.geometry,P=g.attributes.position,I=g.index,N=I?I.count:P.count;for(let i=0;i<N;i+=3){for(let k=0;k<3;k++)v[k].fromBufferAttribute(P,I?I.getX(i+k):i+k).applyMatrix4(o.matrixWorld);const e=Math.max(v[0].distanceTo(v[1]),v[1].distanceTo(v[2]),v[2].distanceTo(v[0])),m=Math.min(90,Math.max(1,Math.ceil(e/size*1.6)));
    for(let s=0;s<=m;s++)for(let t=0;t<=m-s;t++){p.copy(v[0]).multiplyScalar(1-(s+t)/m).addScaledVector(v[1],s/m).addScaledVector(v[2],t/m);const x=Math.floor((p.x-a[0])/size),y=Math.floor((p.y-a[1])/size),z=Math.floor((p.z-a[2])/size);if(x>=0&&y>=0&&z>=0&&x<X&&y<Y&&z<Z)solid[id(x,y,z)]=1}}});
  const D=[];for(let i=0;i<rays;i++){const y=1-(i+.5)/rays*2,r=Math.sqrt(1-y*y),f=i*2.39996;D.push([Math.cos(f)*r,y,Math.sin(f)*r])}
  const lum=D.map(q=>q[1]<-.25?.35:q[1]<.1?.8:1.15),out=new Float32Array(X*Y*Z*4);
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++){const k=id(x,y,z);if(solid[k]){out[k*4+3]=-1;continue}let w=0,sx=0,sy=0,sz=0;for(let i=0;i<rays;i++){const q=D[i];let u=x+.5+q[0]*.9,t=y+.5+q[1]*.9,o=z+.5+q[2]*.9,hit=0;for(let s=0;s<90;s++){if(u<0||t<0||o<0||u>=X||t>=Y||o>=Z)break;if(solid[((o|0)*Y+(t|0))*X+(u|0)]){hit=1;break}u+=q[0];t+=q[1];o+=q[2]}if(!hit){const l=lum[i];w+=l;sx+=q[0]*l;sy+=q[1]*l;sz+=q[2]*l}}
    out[k*4]=sx/rays;out[k*4+1]=sy/rays;out[k*4+2]=sz/rays;out[k*4+3]=w/rays}
  // solid cubes borrow from their open neighbours, so edges don't go black
  for(let pass=0;pass<2;pass++){const src=out.slice();for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++){const k=id(x,y,z);if(src[k*4+3]>=0)continue;let c=0,s=[0,0,0,0];for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(let l=-1;l<2;l++){const q=x+i,r=y+j,t=z+l;if(q<0||r<0||t<0||q>=X||r>=Y||t>=Z)continue;const m=id(q,r,t);if(src[m*4+3]>=0){c++;for(let e=0;e<4;e++)s[e]+=src[m*4+e]}}if(c)for(let e=0;e<4;e++)out[k*4+e]=s[e]/c}}
  // and a little smoothing, so few rays still give an even light
  for(let pass=0;pass<3;pass++){const src=out.slice(),st=[1,X,X*Y];for(let z=1;z<Z-1;z++)for(let y=1;y<Y-1;y++)for(let x=1;x<X-1;x++){const k=id(x,y,z);if(src[k*4+3]<0||solid[k])continue;let c=2;const s=[0,1,2,3].map(e=>src[k*4+e]*2);for(const q of st)for(const m of[k-q,k+q])if(!solid[m]&&src[m*4+3]>=0){c++;for(let e=0;e<4;e++)s[e]+=src[m*4+e]}for(let e=0;e<4;e++)out[k*4+e]=s[e]/c}}
  const d=new Uint8Array(X*Y*Z*4);for(let i=0;i<X*Y*Z;i++){if(out[i*4+3]<0){d[i*4]=d[i*4+1]=d[i*4+2]=128;continue}for(let e=0;e<3;e++)d[i*4+e]=clamp(.5+out[i*4+e],0,1)*255;d[i*4+3]=clamp(Math.sqrt(out[i*4+3]*1.6),0,1)*255}
  const t=new T.Data3DTexture(d,X,Y,Z);t.format=T.RGBAFormat;t.minFilter=t.magFilter=T.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;return{t,min:new T.Vector3(...a),dim:new T.Vector3(X*size,Y*size,Z*size),size}}
RA.Surf={ground,leaves,puff,smoke,daylight,small};
})();
