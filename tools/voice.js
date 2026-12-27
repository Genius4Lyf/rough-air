#!/usr/bin/env node
// The co-pilot's recorded voice: writes the script to record, and turns the recordings into the files the game plays.
//   node tools/voice.js script [out.txt]        the text to paste, recording by recording, and the list of clips
//   node tools/voice.js cut <folder> [out]      finds <folder>/1-calls.mp3 and so on (any audio type), cuts them into clips and packs them into voice/
// Every recording holds its lines in order with a pause between them. The lines are matched to the sound by the pauses and by how long
// each one should take, so a short breath inside a line, or a pause that came out short, doesn't shift the rest. It needs ffmpeg.
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawnSync}=require('child_process');
const {TAKES,LINES,guess}=require('../voice.js'),SR=24000,HOP=240,PAUSE='<break time="1.5s" />';
const plain=s=>s.replace(/’/g,"'"),fileOf=(t,i)=>`${i+1}-${t.id}`;
const paste=t=>t.lines.map(l=>plain(l[1])).join('\n'+PAUSE+'\n')+'\n';

function script(){
  const L=[],P=(...a)=>L.push(...a),need=TAKES.filter(t=>!t.optional),n=a=>a.reduce((x,t)=>x+paste(t).trim().length,0),f=x=>x.toLocaleString('en-US');
  P('ROUGH AIR: THE CO-PILOT’S VOICE','',`${need.length} recordings to make, plus 1 optional one for the tower.`,`Characters: ${f(n(need))} for the ${need.length}, ${f(n(TAKES))} with the tower. Making a recording again uses its characters again.`,'ElevenLabs says its free plan is not for commercial use and asks for a credit. Its paid plans include a commercial licence.','',
    'HOW TO MAKE THEM','','1. In ElevenLabs, open Text to Speech.','2. Choose the model called Multilingual v2. The newer v3 and v4 models ignore the pause marks in the text.','3. Choose a voice. Recordings 1 to 4 are the co-pilot, so use the same voice for all four. Recording 5 is the aircraft itself, so use a different, flatter voice. The tower is a third voice.','4. Copy everything between the two lines of ===== into the box, pause marks included, and generate it.','5. Listen once. If a line sounds wrong, or one is missing, generate that recording again.',`6. Download it and send it back under the name shown, like ${fileOf(TAKES[0],0)}.mp3. No cutting is needed.`,'');
  TAKES.forEach((t,i)=>{const x=paste(t).trim();P('',`RECORDING ${i+1}${t.optional?' (OPTIONAL)':''}: ${t.name.toUpperCase()}`,`Save as: ${fileOf(t,i)}.mp3`,`How it should sound: ${t.mood}`,`${t.lines.length} lines, ${f(x.length)} characters`,'','='.repeat(60),x,'='.repeat(60),'')});
  P('','THE CLIPS THESE BECOME','','You don’t need to make these. They are cut out of the recordings.','If one line needs doing again on its own later, send it under its clip name.','');
  TAKES.forEach((t,i)=>{P(`From recording ${i+1}, ${t.name}`);for(const[id]of t.lines)P(`${String(LINES[id].no).padStart(3)}. ${LINES[id].file}.mp3   ${LINES[id].words}`);P('')});
  return L.join('\n')}

function decode(file){const r=spawnSync('ffmpeg',['-v','error','-i',file,'-ac','1','-ar',String(SR),'-f','f32le','-'],{maxBuffer:1<<30});if(r.status!==0)throw Error(`Could not read ${path.basename(file)}: ${r.stderr}`);const b=r.stdout;return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~3)))}
const db=x=>10*Math.log10(x+1e-12);
// the stretches of speech in a recording, [start, end] in seconds
function speech(a){const n=Math.floor(a.length/HOP),e=new Float32Array(n);for(let i=0;i<n;i++){let s=0;for(let k=0;k<HOP;k++){const v=a[i*HOP+k];s+=v*v}e[i]=db(s/HOP)}
  const o=[...e].sort((x,y)=>x-y),loud=o[Math.floor(n*.95)],floor=o[Math.floor(n*.08)],T=Math.min(loud-16,Math.max(loud-36,floor+9)),S=[];let on=-1;
  for(let i=0;i<=n;i++){const v=i<n&&e[i]>T;if(v&&on<0)on=i;if(!v&&on>=0){S.push([on,i]);on=-1}}
  const M=[];for(const q of S){const l=M[M.length-1];if(l&&q[0]-l[1]<9)l[1]=q[1];else M.push([...q])}
  // reach out to the soft start and end of a word, like the s of speed, which sit well below the threshold
  const T2=Math.max(loud-50,floor+6);M.forEach((q,n)=>{const lo=n?M[n-1][1]+2:0,hi=n<M.length-1?M[n+1][0]-2:e.length;for(let i=q[0]-1,g=0;i>=lo&&q[0]-i<26&&g<4;i--)if(e[i]>T2){q[0]=i;g=0}else g++;for(let i=q[1],g=0;i<hi&&i-q[1]<26&&g<4;i++)if(e[i]>T2){q[1]=i+1;g=0}else g++});
  return M.filter(q=>{if(q[1]-q[0]>=7)return true;let m=-99;for(let i=q[0];i<q[1];i++)m=Math.max(m,e[i]);return m>loud-14&&q[1]-q[0]>=4}).map(q=>{let m=0;for(let i=q[0];i<q[1];i++)m+=Math.pow(10,e[i]/10);return[q[0]*HOP/SR,q[1]*HOP/SR,db(m/(q[1]-q[0]))<loud-(q[1]-q[0]<26?10:13)]})} // the third says it is as quiet as a breath
// which stretches belong to which line: the cheapest way through, counting odd lengths, long pauses inside a line and short ones between lines
function match(S,words){const N=words.length,M=S.length;if(M<N)return null;const gap=i=>i>0?S[i][0]-S[i-1][1]:9,G=[];for(let i=1;i<M;i++)G.push(gap(i));G.sort((a,b)=>b-a);const typ=N>1?G[Math.floor((N-1)/2)]:1.5,ref=typ*.6,want=words.map(guess),brk=words.map(w=>/[.!?,] /.test(w)),junk=q=>(q[2]?.25:1.2)+(q[2]?1:4)*(q[1]-q[0]);
  let k=1,best=null;for(let pass=0;pass<3;pass++){const C=Array.from({length:N+1},()=>new Float64Array(M+1).fill(1e9)),B=Array.from({length:N+1},()=>new Array(M+1));C[0][0]=0;for(let i=1;i<=M;i++){C[0][i]=C[0][i-1]+junk(S[i-1]);B[0][i]=-1}
    for(let j=1;j<=N;j++)for(let i=1;i<=M;i++){ // C[j][i]: j lines matched using the first i stretches
      let c=C[j][i-1]+junk(S[i-1]),b=-1,inside=0;for(let a=i;a>=1&&i-a<9;a--){if(a<i){const g=gap(a);inside+=Math.max(0,g-(brk[j-1]?.75:.28))*8+(g>ref?(g-ref)*4/typ:0)}const d=S[i-1][1]-S[a-1][0],x=Math.log((d+.12)/(want[j-1]*k+.12)),q=C[j-1][a-1]+3*x*x+inside+(a>1&&j>1?Math.max(0,ref-gap(a-1))*4/typ:0);if(q<c){c=q;b=a}}C[j][i]=c;B[j][i]=b}
    const R=new Array(N);let i=M,j=N;while(j>0&&i>0){const a=B[j][i];if(a===-1){i--;continue}R[j-1]=[S[a-1][0],S[i-1][1],a-1,i-1];i=a-1;j--}if(j>0)return null;
    best=R;const r=R.map((q,n)=>(q[1]-q[0])/want[n]).sort((x,y)=>x-y);k=r[r.length>>1]}
  // a breath that was taken in with the first or last word of a line
  for(const q of best){while(q[3]>q[2]&&S[q[3]][2]&&gap(q[3])>.28)q[1]=S[--q[3]][1];while(q[3]>q[2]&&S[q[2]][2]&&gap(q[2]+1)>.28)q[0]=S[++q[2]][0]}
  return best.map((q,n)=>{const x=(q[1]-q[0])/(want[n]*k),before=n?q[0]-best[n-1][1]:9,after=n<N-1?best[n+1][0]-q[1]:9;let holes=-(words[n].match(/[.!?,] /g)||[]).length;for(let i=q[2]+1;i<=q[3];i++)if(gap(i)>.28)holes++;return{at:q[0],end:q[1],odd:x<.5||x>1.95||holes>0||Math.min(before,after)<typ*.35,x}})}

function clip(a,at,end){const i=Math.max(0,Math.floor((at-.035)*SR)),j=Math.min(a.length,Math.ceil((end+.09)*SR)),c=a.slice(i,j),fi=.006*SR,fo=.05*SR;for(let k=0;k<fi&&k<c.length;k++)c[k]*=k/fi;for(let k=0;k<fo&&k<c.length;k++)c[c.length-1-k]*=k/fo;return c}
// every clip at the same loudness, measured on its louder parts
function level(c,to=-18){const E=[];for(let i=0;i+HOP<=c.length;i+=HOP){let s=0;for(let k=0;k<HOP;k++)s+=c[i+k]*c[i+k];E.push(s/HOP)}E.sort((x,y)=>y-x);const top=E.slice(0,Math.max(1,E.length>>1)),r=db(top.reduce((x,y)=>x+y,0)/top.length);let pk=0;for(const v of c)pk=Math.max(pk,Math.abs(v));const g=Math.min(Math.pow(10,(to-r)/20),.93/(pk||1));for(let i=0;i<c.length;i++)c[i]*=g;return c}
function encode(a,file){const r=spawnSync('ffmpeg',['-v','error','-y','-f','f32le','-ar',String(SR),'-ac','1','-i','-','-c:a','libmp3lame','-b:a','56k',file],{input:Buffer.from(a.buffer,a.byteOffset,a.byteLength),maxBuffer:1<<30});if(r.status!==0)throw Error(String(r.stderr))}

function cut(dir,out,{quiet}={}){
  const say=(...x)=>quiet||console.log(...x),files=fs.readdirSync(dir),find=n=>{const f=files.find(q=>path.parse(q).name.toLowerCase()===n.toLowerCase()&&!/\.(txt|json)$/i.test(q));return f&&path.join(dir,f)},got={},bad=[],where={};
  TAKES.forEach((t,i)=>{const f=find(fileOf(t,i));if(f){const a=decode(f),S=speech(a),m=match(S,t.lines.map(l=>l[1]));if(!m){bad.push(`${path.basename(f)}: heard ${S.length} stretches of speech for ${t.lines.length} lines, so a line is missing. Make it again.`)}
      else{say(`${path.basename(f)}: ${t.lines.length} lines found`);t.lines.forEach((l,n)=>{got[l[0]]=level(clip(a,m[n].at,m[n].end));where[l[0]]=[m[n].at,m[n].end];if(m[n].odd)bad.push(`${LINES[l[0]].file}: check it by ear, its length or its pauses look odd (${m[n].at.toFixed(1)} s to ${m[n].end.toFixed(1)} s)`)})}}
    for(const[id]of t.lines){const q=find(LINES[id].file);if(q){const a=decode(q),S=speech(a);if(S.length){got[id]=level(clip(a,S[0][0],S[S.length-1][1]));say(LINES[id].file+': used on its own')}}}});
  fs.mkdirSync(out,{recursive:true});const man={};for(const who of['mate','plane','tower']){const ids=Object.keys(LINES).filter(id=>LINES[id].who===who&&got[id]);if(!ids.length)continue;const gap=Math.round(.16*SR),len=ids.reduce((x,id)=>x+got[id].length+gap,gap),a=new Float32Array(len),cuts={};let p=gap;for(const id of ids){a.set(got[id],p);cuts[id]=[+(p/SR-.02).toFixed(3),+(got[id].length/SR+.07).toFixed(3)];p+=got[id].length+gap}
    const tmp=path.join(out,who+'.mp3');encode(a,tmp);const h=crypto.createHash('sha1').update(fs.readFileSync(tmp)).digest('hex').slice(0,8),name=`${who}-${h}.mp3`;for(const f of fs.readdirSync(out))if(new RegExp(`^${who}-[0-9a-f]{8}\\.mp3$`).test(f))fs.unlinkSync(path.join(out,f));fs.renameSync(tmp,path.join(out,name));man[who]={file:name,cuts};say(`${name}: ${ids.length} clips, ${Math.round(len/SR)} s, ${Math.round(fs.statSync(path.join(out,name)).size/1024)} KB`)}
  fs.writeFileSync(path.join(out,'voice.json'),JSON.stringify(man)+'\n');const miss=Object.keys(LINES).filter(id=>!got[id]);return{got,where,bad,miss,man}}

module.exports={script,cut,paste,speech,match,decode,encode,fileOf,SR,PAUSE};
if(require.main===module){const[,,c,a,b]=process.argv;
  if(c==='script'){const t=script();if(a){fs.writeFileSync(a,t);console.log('Written to '+a)}else console.log(t)}
  else if(c==='cut'&&a){const r=cut(a,b||path.join(__dirname,'..','voice'));for(const q of r.bad)console.log('CHECK '+q);const m=r.miss.filter(id=>LINES[id].who!=='tower');if(m.length)console.log('No clip yet, so the browser voice reads: '+m.map(id=>LINES[id].file).join(', '))}
  else console.log(fs.readFileSync(__filename,'utf8').split('\n').slice(1,6).join('\n').replace(/^\/\/ ?/gm,''))}
