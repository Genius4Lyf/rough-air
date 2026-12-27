// Rough Air: who says what in the cockpit, and how it is played.
// Three voices, as in a real 737: the co-pilot (mate), the aircraft's own warning voice (plane) and the tower (tower).
// Recorded clips come from voice/, packed by tools/voice.js. A line with no clip is spoken by the browser instead.
(function(){
const RA=typeof window!=='undefined'?window.RA=window.RA||{}:globalThis.RA=globalThis.RA||{};

// id, words, how urgent. 3 cuts in on anything below it, 2 cuts in on talk, 1 waits its turn, 0 is dropped if somebody is already speaking.
// `take` says which recording a line belongs to, so that lines spoken in the same mood are recorded together.
const TAKES=[
 {id:'calls',who:'mate',name:'Co-pilot, calls',mood:'Calm, brisk and professional, like a pilot at work.',lines:[
  ['ready','Good morning, Captain. We’re ready when you are.',0],
  ['80','Eighty knots.',2],['v1','V one.',2],['vr','Rotate.',2],['pos','Positive rate.',2],
  ['gearup','Gear up.',1],['geardn','Gear down.',1],
  ['f0','Flaps up.',1],['f1','Flaps one.',1],['f2','Flaps two.',1],['f5','Flaps five.',1],['f10','Flaps ten.',1],['f15','Flaps fifteen.',1],['f25','Flaps twenty five.',1],['f30','Flaps thirty.',1],['f40','Flaps forty.',1],
  ['stable','Stable.',1],['insight','Runway in sight.',1],
  ['sbup','Speed brakes up.',1],['sbno','Speed brakes not up.',2],['rev','Reversers normal.',1],['60','Sixty knots.',1],
  ['ihave','I have control.',2],['youhave','You have control.',2],['goround','Going around.',2],['fast','Too fast for flaps.',1]]},
 {id:'teach',who:'mate',name:'Co-pilot, teaching',mood:'Warm, patient and unhurried, like a good instructor.',lines:[
  ['up','Nose up.',1],['down','Nose down.',1],['left','Turn left.',1],['right','Turn right.',1],['level','Level the wings.',1],['hold','That’s it. Hold it there.',1],['ease','Ease back, gently.',2],
  ['power','Push the thrust levers up when you’re ready.',1],['centre','Keep us on the white centre line.',1],
  ['wup','Time to raise the wheels.',1],['wdn','Time to lower the wheels.',1],['fin','Bring the flaps in one step.',1],['fout','Lower the flaps one step.',1],
  ['small','Small moves now. Aim for the wide white blocks.',1],['brake','We’re down. Keep it straight, and brake.',1],['nice','Nice landing.',0],
  ['did','I’ve done that one for you.',0],['missed','We’ve missed the runway. No harm done, I can bring us round again.',1],['round','I’m taking us round for another approach.',1]]},
 {id:'lesson',who:'mate',name:'Co-pilot, first lesson',mood:'Warm, patient and unhurried, like a good instructor.',lines:[
  ['b0','You’re flying. It holds steady by itself, so have a look around.',1],
  ['b1','Let’s climb. Bring the nose up, and watch the ground drop away.',1],
  ['b2','Now let go. The plane keeps the climb you gave it.',1],
  ['b3','Now bring us down. Lower the nose a little, then let go.',1],
  ['b4','Level off. Nose up in short touches, until the height stops changing.',1],
  ['b5','Turn left. The plane banks, and the nose follows.',1],
  ['b6','Let go, and the wings come level.',1],
  ['b7','Now turn right, back the other way.',1],
  ['b8','See the green marker? That’s where we’re really going.',1],
  ['b9','Hand it over to me any time you want a rest.',1],
  ['lesson','Good flying. That’s the first lesson done.',1],['climbed','Two thousand feet, and tidy. That’s a good climb.',1],['away','Safely away. Well decided.',1],['stopped','Stopped. Good call.',1]]},
 {id:'urgent',who:'mate',name:'Co-pilot, urgent',mood:'Sharp and firm, but not panicking.',lines:[
  ['eng','Engine failure!',3],['engstop','Engine failure! Stop!',3],['close','Thrust closed! Brakes!',2],['engon','Engine failure! Keep going!',3],
  ['stall','Stall! Nose down!',3],['unstable','Unstable. Go around!',3],['full','Full power! Nose up!',2],
  ['both','Both engines are out. Keep the speed up, and pick somewhere to land.',3],['tail','Tail strike!',2],['ditch','We’re down on the water, and floating.',2]]},
 {id:'plane',who:'plane',name:'The aircraft’s own voice',mood:'Flat and even, like a machine. Same pace on every line.',lines:[
  ['h2500','Twenty five hundred.',1],['h1000','One thousand.',2],['h500','Five hundred.',2],['h400','Four hundred.',2],['h300','Three hundred.',2],['h200','Two hundred.',2],['h100','One hundred.',2],
  ['h50','Fifty.',2],['h40','Forty.',2],['h30','Thirty.',2],['h20','Twenty.',2],['h10','Ten.',2],['min','Minimums.',2],
  ['pull','Terrain. Terrain. Pull up! Pull up!',4],['shear','Windshear! Windshear! Windshear!',4],['sink','Sink rate.',3],['dont','Don’t sink.',3],['tlgear','Too low. Gear.',3],['tlflap','Too low. Flaps.',3],['glide','Glide slope.',3],['bank','Bank angle. Bank angle.',3]]},
 {id:'tower',who:'tower',name:'The tower',optional:true,mood:'Clear and friendly, a little quick, like an air traffic controller.',lines:[
  ['to18R','Runway one eight right, cleared for take-off.',1],['to06','Runway zero six, cleared for take-off.',1],['to10','Runway one zero, cleared for take-off.',1],['to05','Runway zero five, cleared for take-off.',1],['to09','Runway zero nine, cleared for take-off.',1],['to01','Runway zero one, cleared for take-off.',1],['to','Cleared for take-off.',1],
  ['ld18L','Runway one eight left, cleared to land.',1],['ld18R','Runway one eight right, cleared to land.',1],['ld06','Runway zero six, cleared to land.',1],['ld10','Runway one zero, cleared to land.',1],['ld36','Runway three six, cleared to land.',1],['ld09','Runway zero nine, cleared to land.',1],['ld01','Runway zero one, cleared to land.',1],['ld','Cleared to land.',1],
  ['around','Go around, I say again, go around. The runway is blocked.',3]]}];
const LINES={};let no=0;for(const k of TAKES)for(const[id,words,pri]of k.lines){no++;LINES[id]={id,no,words,pri,who:k.who,take:k.id,file:String(no).padStart(3,'0')+'-'+words.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').split('-').filter(Boolean).slice(0,5).join('-')}}

// how long a waiting line stays worth saying, in seconds
const STALE={4:3,3:2.5,2:.9,1:4,0:0},isH=id=>/^(h\d+|min)$/.test(id);
// roughly how long the words take: for the browser voice, which can't be asked, and to match recordings to lines
const guess=w=>.3+w.replace(/[^a-z0-9 ]/gi,'').length*.062+(w.match(/[.!?,](?= )/g)||[]).length*.22;

class Voice{
  // on() is false while sound or voices are off. audio() gives {c, out}: the sound engine and where to send voices
  constructor(o){this.o=o;this.now=null;this.wait=[];this.t=0;this.bank={};this.log=null}
  // one file per voice and a list of where each line sits in it
  async load(base='voice/',v=''){if(this.loading)return this.loading;return this.loading=(async()=>{try{const a=this.o.audio();if(!a)return;const r=await fetch(base+'voice.json'+v);if(!r.ok)return;const m=await r.json();
    await Promise.all(Object.keys(m).map(async w=>{try{const q=await fetch(base+m[w].file);if(!q.ok)return;const b=await q.arrayBuffer(),buf=await new Promise((y,n)=>{const p=a.c.decodeAudioData(b,y,n);if(p&&p.catch)p.catch(n)});this.bank[w]={buf,cuts:m[w].cuts}}catch(e){}}))}catch(e){}})()}
  has(id){const l=LINES[id],b=l&&this.bank[l.who];return!!(b&&b.cuts[id])}
  busy(){return!!this.now}
  // say a line by its id. Anything else is read out as it stands
  say(id,pri,hold){if(!this.o.on())return false;const l=LINES[id]||{id:String(id),words:String(id),pri:1,who:'mate'},p=pri==null?l.pri:pri,n=this.now;
    if(!n){this.play(l,p);return true}
    if(n.id===l.id)return false;                                     // it is being said right now
    if(isH(l.id)&&isH(n.id)&&p>=n.p){this.play(l,p);return true}     // a new height makes the old one wrong
    if(p>=2&&p>n.p){this.play(l,p);return true}
    hold=hold||STALE[p];if(!hold)return false;
    this.wait=this.wait.filter(q=>q.l.id!==l.id&&!(isH(l.id)&&isH(q.l.id)));this.wait.push({l,p,till:this.t+hold});return true}
  // called every frame while the game runs, so a paused game never moves on to the next line
  step(dt){this.t+=dt;if(this.now&&(this.now.left-=dt)<=0)this.now=null;if(!this.now&&this.wait.length){this.wait=this.wait.filter(q=>q.till>=this.t).sort((a,b)=>b.p-a.p);const q=this.wait.shift();if(q)this.play(q.l,q.p)}}
  hush(){const n=this.now;this.now=null;if(!n)return;if(n.src){try{const c=this.o.audio().c;n.g.gain.cancelScheduledValues(c.currentTime);n.g.gain.setTargetAtTime(0,c.currentTime,.012);n.src.stop(c.currentTime+.07)}catch(e){}}else try{window.speechSynthesis.cancel()}catch(e){}}
  stop(){this.wait=[];this.hush()}
  play(l,p){this.hush();const n=this.now={id:l.id,p,left:0},a=this.o.audio();if(this.log)this.log.push([l.id,l.who,p]);
    if(this.has(l.id)&&a){const b=this.bank[l.who],[at,d]=b.cuts[l.id],s=n.src=a.c.createBufferSource(),g=n.g=a.c.createGain();s.buffer=b.buf;s.connect(g);g.connect(this.room(l.who,a));s.start(0,at,d);n.left=d+.12;return}
    n.left=guess(l.words)+.15;
    try{const y=window.speechSynthesis;if(!y){this.now=null;return}if(!this.v){const V=y.getVoices().filter(v=>/^en/i.test(v.lang));this.v=V.find(v=>/male|daniel|george|david|guy/i.test(v.name)&&!/female/i.test(v.name))||V[0]}
      const u=new SpeechSynthesisUtterance(l.words);if(this.v)u.voice=this.v;u.lang='en-US';u.rate=1.25;u.pitch={mate:.95,plane:.6,tower:.8}[l.who];u.volume=1;u.onend=()=>{if(this.now===n)n.left=Math.min(n.left,.12)};n.u=u;y.cancel();y.speak(u)}catch(e){this.now=null}}
  // the headset, the cockpit speaker and the radio each colour a voice differently
  room(who,a){const R=this.rooms||(this.rooms={});if(R[who])return R[who];const c=a.c,F=(type,f,q,g)=>{const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;if(q!=null)b.Q.value=q;if(g!=null)b.gain.value=g;return b},
      ch={mate:[F('highpass',110,.7),F('peaking',2600,.8,2.5)],plane:[F('highpass',260,.7),F('lowpass',5200,.7),F('peaking',1700,1,3)],tower:[F('highpass',420,.8),F('lowpass',2900,.9),F('peaking',1500,1,5)]}[who],g=c.createGain();g.gain.value={mate:1.5,plane:1.6,tower:1.35}[who];
    ch.reduce((x,y)=>(x.connect(y),y));ch[ch.length-1].connect(g);g.connect(a.out);return R[who]=ch[0]}
}
RA.Voice=Voice;RA.VoiceLines={TAKES,LINES,guess};
if(typeof module!=='undefined'&&module.exports)module.exports=RA.VoiceLines;
})();
