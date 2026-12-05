'use strict';
// 从网页版 v9.1 index.html 抽出的物理 / 关卡 / 评分 / 示范求解。逻辑保持一致。
const refs = { getDaily() { return null; } };

const R=Math.PI/180, G=9.8, W_OPEN=100, POSE_K=16;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function wrap180(a){return ((a%360)+540)%360-180;}

// ================= 关卡 =================
// [台高, 方向(1前/-1后), 姿势(C抱膝/B屈体/D自由式), 周数, 转体周数]
// 代号按国际泳联（World Aquatics）跳水表：1xx向前 2xx向后 5xxx转体；第三位=翻腾半周数；5字头第四位=转体半周数
const SPEC=[
 [5,1,'C',0.5,0],[5,-1,'C',0.5,0],[7.5,1,'C',1.5,0],[7.5,1,'B',1.5,0],[7.5,-1,'C',1.5,0],
 [10,1,'C',1.5,0],[10,1,'B',1.5,0],[10,-1,'C',1.5,0],[10,-1,'B',1.5,0],[5,1,'C',1.5,0],
 [10,1,'C',2.5,0],[10,1,'B',2.5,0],[10,-1,'C',2.5,0],[10,-1,'B',2.5,0],[10,1,'B',2.5,0],
 [10,-1,'C',2.5,0],[7.5,1,'C',2.5,0],[10,1,'C',3.5,0],[10,1,'B',3.5,0],[10,-1,'C',3.5,0],
 [10,-1,'B',3.5,0],[10,1,'C',3.5,0],[10,-1,'C',3.5,0],[10,1,'C',4.5,0],[10,-1,'D',1.5,0.5],
 [10,1,'D',1.5,1],[10,-1,'D',1.5,1.5],[10,1,'B',2.5,1],[10,-1,'B',2.5,1.5],[10,1,'B',2.5,2]
];
// v4 重排：先无转体（按实测难度由易到难），后转体；5154B 为第 30 关。OLD_NO[k]=新第 k+1 关在 v3 中的关卡号（用于迁移存档）
const OLD_NO=[1,4,3,8,5,6,9,7,11,2,10,14,13,19,20,16,12,18,24,23,28,25,29,30,15,17,21,22,27,26];
const TURN_N={0.5:'半周',1.5:'一周半',2.5:'两周半',3.5:'三周半',4.5:'四周半'};
const TW_N={0.5:'转体半周',1:'转体一周',1.5:'转体一周半',2:'转体两周'};
const POS_N={C:'抱膝',B:'屈体',D:'自由式'};
function posWord(p){return p==='B'?'屈体':'抱膝';}
function diveCode(dir,pos,turns,tw){const g=dir>0?1:2;return tw>0?('5'+g+Math.round(turns*2)+Math.round(tw*2)+pos):(''+g+'0'+Math.round(turns*2)+pos);}
const V0Y=3.9, VX_F=1.75, VX_B=1.45, TUCK_DELAY=0.15;
function twistDur(tw){return tw<=0?0:0.18+tw*0.32;}
function flightT(h){const dh=h-0.05;return (V0Y+Math.sqrt(V0Y*V0Y+2*G*dh))/G;}
const LEVELS=SPEC.map((s,i)=>{
  const [h,dir,pos,turns,tw]=s, f=i/29, T=flightT(h), R0=turns*360;
  const sf=0.36+twistDur(tw)/T;
  let wT=(R0-W_OPEN*sf*T)/((1-sf)*T-TUCK_DELAY*0.6);
  wT=clamp(wT,520,1500); if(pos==='B') wT*=1.0;
  const cn=(dir>0?'向前':'向后')+'翻腾'+TURN_N[turns]+(tw?TW_N[tw]:'')+'（'+POS_N[pos]+'）';
  const code=diveCode(dir,pos,turns,tw), name=code+' '+cn;
  return {no:i+1,oldNo:OLD_NO[i],h,dir,pos,turns,tw,name,cn,code,wT,
    tol:Math.round(lerp(15,5,f)*10)/10, fall:Math.round(lerp(95,45,f)), ts:lerp(0.42,0.6,f),
    openIdeal:Math.round(lerp(1.2,3.0,f)*10)/10, target:R0};
});

// ================= 姿势 =================
// t躯干 h头 s肩(0举过头/180下垂) e肘 hip髋屈 k膝屈 pf脚背绷
const P={
 stand:{t:0,h:0,s:178,e:8,hip:0,k:0,pf:0},
 crouch:{t:28,h:-8,s:215,e:12,hip:62,k:78,pf:-18},
 takeoff:{t:4,h:0,s:15,e:0,hip:0,k:0,pf:65},
 air:{t:0,h:0,s:10,e:0,hip:4,k:4,pf:70},
 tuck:{t:0,h:25,s:150,e:22,hip:150,k:148,pf:70},
 pike:{t:0,h:20,s:98,e:38,hip:150,k:0,pf:78},
 straight:{t:0,h:0,s:0,e:0,hip:0,k:0,pf:85}
};
const KEYS=['t','h','s','e','hip','k','pf'];
const L_TORSO=0.50,L_NECK=0.09,R_HEAD=0.11,L_UA=0.30,L_FA=0.26,L_HAND=0.09,L_TH=0.44,L_SH=0.43,L_FOOT=0.2;
function dir(a){return [Math.sin(a*R),Math.cos(a*R)];}
function add(p,a,l){const v=dir(a);return [p[0]+v[0]*l,p[1]+v[1]*l];}
function fk(p,far){
  const o={}; const hip=[0,0]; o.hip=hip;
  o.sh=add(hip,p.t,L_TORSO);
  o.nk=add(o.sh,p.t+p.h*0.5,L_NECK);
  o.hd=add(o.nk,p.t+p.h,R_HEAD);
  // 远侧手臂：举过头顶时与近侧手臂合拢、双手叠握（轻微错位露出下面那只手）；其他姿态保持原 5° 分离
  let ao=0,ho=0; if(far==='cer') ao=5; else if(far){ const sa=Math.abs((((p.s+180)%360)+360)%360-180), k=Math.min(1,Math.max(0,(sa-15)/35)); ao=5*k-1.6*(1-k); ho=-4*(1-k); }
  const ua=p.t+p.s+ao; o.el=add(o.sh,ua,L_UA);
  const fa=ua-p.e; o.wr=add(o.el,fa,L_FA); o.hn=add(o.wr,fa+ho,L_HAND);
  const th=p.t+180-p.hip-(far?4:0); o.kn=add(hip,th,L_TH);
  const sn=th+p.k; o.an=add(o.kn,sn,L_SH);
  const ft=sn-90+p.pf; o.to=add(o.an,ft,L_FOOT); o.he=add(o.an,ft+180,0.05);
  o.angles={t:p.t,ua,fa,th,sn,ft,hd:p.t+p.h};
  return o;
}
function comOf(o){
  const seg=[[o.hip,o.sh,0.50],[o.nk,o.hd,0.08],[o.sh,o.el,0.06],[o.el,o.wr,0.04],[o.wr,o.hn,0.012],[o.hip,o.kn,0.2],[o.kn,o.an,0.09],[o.an,o.to,0.03]];
  let x=0,y=0,m=0; for(const [a,b,w] of seg){x+=(a[0]+b[0])/2*w;y+=(a[1]+b[1])/2*w;m+=w;} return [x/m,y/m];
}
const PTS=['hip','sh','nk','el','wr','hn','kn','an','to','he'];
function toWorld(d,lp,c){ // 局部->世界（含镜像/转体/旋转）
  const lx=(lp[0]-c[0])*d.facing*d.twS, ly=lp[1]-c[1];
  const t=d.rot*R, cs=Math.cos(t), sn=Math.sin(t);
  return [d.x+lx*cs+ly*sn, d.y-lx*sn+ly*cs];
}
function bodyPoints(d){
  const o=fk(d.p), c=comOf(o), pts=[];
  for(const k of PTS) pts.push(toWorld(d,o[k],c));
  const hd=o.hd, top=add(hd,o.angles.hd,R_HEAD); pts.push(toWorld(d,top,c));
  pts.push(toWorld(d,add(hd,o.angles.hd+90,R_HEAD),c),toWorld(d,add(hd,o.angles.hd-90,R_HEAD),c));
  // 中点
  const mids=[['hip','sh'],['hip','kn'],['kn','an'],['sh','el'],['el','wr']];
  for(const [a,b] of mids) pts.push(toWorld(d,[(o[a][0]+o[b][0])/2,(o[a][1]+o[b][1])/2],c));
  return pts;
}
function lowY(d){let m=1e9;for(const p of bodyPoints(d)) if(p[1]<m)m=p[1];return m-0.04;}
function violOf(pts,PL){let v=0; for(const p of pts){ if(p[0]<0&&p[1]<PL&&p[0]>-6){ v=Math.max(v,Math.min(-p[0],PL-p[1])); } } return v;}
function platViol(d,PL){ // 身体（含扁平角色轮廓：躯干/四肢厚度、头发发髻、脚）进入跳台实体的深度（米），0=无穿模
  const bp=bodyPoints(d); let near=false; for(const p of bp) if(p[0]<0.45&&p[1]<PL+0.45){near=true;break;}
  return near?Math.max(violOf(bp,PL),violOf(outlineWorld(d),PL)):0;
}

// ================= 跳水者 =================
function newDiver(lv){
  const d={lv,facing:lv.dir,twS:1,tw:0,twTarget:0,twisting:false,rot:0,x:0,y:0,vx:0,vy:0,
    p:Object.assign({},P.stand),target:'stand',phase:'ready',tA:0,tuckAmt:0,airT:0,
    taps:0,openH:null,openRot:null,entered:false,entry:null,underT:0,maxViol:0,tuckT:null};
  placeOnPlatform(d); return d;
}
function placeOnPlatform(d){
  const o=fk(d.p), c=comOf(o); const lv=d.lv;
  d.x=0;d.y=0;d.rot=0;d.twS=1;
  const fp=[o.an,o.to,o.he].map(p=>toWorld(d,p,c)).concat(outlineWorld(d,['ft']));
  let minY=1e9,maxX=-1e9; for(const p of fp){minY=Math.min(minY,p[1]);maxX=Math.max(maxX,p[0]);}
  // 前跳：脚尖贴台边；后跳：脚跟贴台边。脚底踩在台面上
  d.x=-0.03-maxX; d.y=lv.h-minY+0.01;
}
function approach(d,dt){
  const tg=P[d.target], k=1-Math.exp(-dt*POSE_K);
  for(const key of KEYS) d.p[key]+= (tg[key]-d.p[key])*k;
}
function tap(d){ // 单一点击输入
  if(d.entered) return false;
  if(d.phase==='ready'){d.phase='prep';d.tA=0;d.target='crouch';return 'jump';}
  if(d.phase==='air'){d.phase='tuck';d.target=d.lv.pos==='B'?'pike':'tuck';d.tuckT=d.airT;return 'tuck';}
  if(d.phase==='tuck'){d.phase='open';d.target='straight';d.openH=Math.max(0,lowY(d));d.openRot=d.rot;return 'open';}
  if(d.phase==='open'&&d.lv.tw>0&&!d.twisting&&d.tw===0){d.twisting=true;d.twTarget=d.lv.tw*360;return 'twist';}
  return false;
}
function stepPrep(d,rdt){ // 起跳动画（真实时间）
  d.tA+=rdt;
  if(d.tA>0.2) d.target='takeoff';
  approach(d,rdt*1.25);
  placeOnPlatform(d);
  if(d.tA>=0.36){
    d.phase='air'; d.vy=V0Y; d.vx=d.lv.dir>0?VX_F:VX_B; d.airT=0; d.target='air';
  }
}
function stepAir(d,dt){
  const lv=d.lv;
  if(d.entered){
    d.underT+=dt; d.vy*=Math.exp(-3.2*dt); d.vx*=Math.exp(-3*dt);
    d.x+=d.vx*dt; d.y+=d.vy*dt; d.rot+=20*dt*Math.exp(-d.underT*2); approach(d,dt*0.5); return;
  }
  d.airT+=dt;
  d.vy-=G*dt; d.x+=d.vx*dt; d.y+=d.vy*dt;
  const want=(d.phase==='tuck')?1:0;
  d.tuckAmt+=(want-d.tuckAmt)*(1-Math.exp(-dt*POSE_K));
  d.rot+=(W_OPEN+(lv.wT-W_OPEN)*d.tuckAmt)*dt;
  if(d.twisting){ d.tw=Math.min(d.twTarget,d.tw+dt*360/0.32); if(d.tw>=d.twTarget) d.twisting=false; }
  const tc=Math.cos(d.tw*R); d.twS=Math.sign(tc||1)*Math.max(0.22,Math.abs(tc));
  approach(d,dt);
  d.maxViol=Math.max(d.maxViol,platViol(d,lv.h));
  if(d.airT>0.15&&lowY(d)<=0){
    d.entered=true;
    const pts=bodyPoints(d); let lead=pts[0]; for(const p of pts) if(p[1]<lead[1]) lead=p;
    d.entry={rot:d.rot,tuck:d.tuckAmt,tw:d.tw,x:lead[0],airT:d.airT,phase:d.phase};
  }
}

// ================= 评分（只看完成度） =================
function score(d){
  const lv=d.lv,e=d.entry;
  const dev=e.rot-lv.target, rotErr=Math.abs(dev), angErr=Math.abs(wrap180(dev));
  const notOpen=e.phase!=='open'||e.tuck>0.5;
  const failed=rotErr>=150;
  const angComp=clamp(1-Math.max(0,angErr-lv.tol)/lv.fall,0,1);
  const openComp=d.openH==null?0:clamp((d.openH-0.3)/(lv.openIdeal-0.3),0,1);
  let raw=10*(0.75*angComp+0.25*openComp);
  let twistMiss=0;
  if(lv.tw>0){ twistMiss=1-clamp(e.tw/(lv.tw*360),0,1); raw-=twistMiss*7; }
  raw-=clamp(e.tuck,0,1)*4; // 入水时身体没完全打直
  if(notOpen) raw=Math.min(raw,2);
  if(failed) raw=Math.min(raw,2.5);
  const sc=clamp(Math.round(raw*2)/2,0,10);
  const stars=sc>=10?5:sc>=8?4:sc>=6?3:sc>=4?2:sc>=2?1:0;
  let label,color,tip='';
  if(notOpen){label='没有打开身体';color='#e8453c';tip='第三下要点击“打开”，身体打直再入水。';}
  else if(failed){label=dev<0?'周数不够':'转过头了';color='#e8453c';tip=dev<0?'抱膝后要更晚才打开，多转一会儿。':'打开得太晚了，早一点点击。';}
  else if(refs.getDaily() && clamp(raw,0,10)*10<60){label='继续加油';color='#7b61e8';} // v9.1：每日低于 60 分（100 分制）用紫色
  else if(sc>=10){label='完美！';color='#0aa35a';}
  else if(sc>=8){label='良好';color='#0a8fd8';}
  else if(sc>=6){label='过关';color='#0a6fb0';}
  else {label='未过关';color='#e8453c';}
  if(!tip&&!notOpen&&!failed){
    if(angErr>lv.tol) tip=dev>0?'打开偏晚，入水时转过了 '+Math.round(angErr)+'°，下次早一点点击“打开”。':'打开偏早，入水时还差 '+Math.round(angErr)+'°，下次晚一点点击“打开”。';
    if(openComp<1&&!tip) tip='打开太低了，要在离水 '+lv.openIdeal+' 米以上打开。';
    if(twistMiss>0) tip='转体没做完：打开后要立刻点击转体。';
  }
  return {sc,raw:clamp(raw,0,10),stars,label,color,tip,angErr,dev,turns:e.rot/360,openH:d.openH,openComp,twistMiss,passed:sc>=6,failed,notOpen};
}

// ================= 自动求解（示范用） =================
function simulate(lv,opt){
  const d=newDiver(lv); const h=1/480; let guard=0;
  // 起跳动画
  tap(d); while(d.phase==='prep'){stepPrep(d,1/120);}
  let tuckDone=false,openDone=false,twDone=false;
  while(!d.entered&&guard++<6000){
    if(!tuckDone&&d.airT>=opt.tuckAt){tap(d);tuckDone=true;}
    if(tuckDone&&!openDone&&d.rot>=opt.openRot){tap(d);openDone=true;}
    if(openDone&&lv.tw>0&&!twDone&&d.airT>=d._openT+(opt.twDelay||0.05)){tap(d);twDone=true;}
    if(openDone&&d._openT==null) d._openT=d.airT;
    stepAir(d,h);
  }
  return d;
}
const solCache={};
function solve(lv){
  if(solCache[lv.no]) return solCache[lv.no];
  let lo=0,hi=lv.target+400;
  for(let i=0;i<26;i++){
    const m=(lo+hi)/2, d=simulate(lv,{tuckAt:TUCK_DELAY,openRot:m});
    const ok=d.entry.phase==='open';
    if(!ok||d.entry.rot>lv.target) hi=m; else lo=m;
  }
  const d=simulate(lv,{tuckAt:TUCK_DELAY,openRot:lo});
  const s={openRot:lo,openTurns:lo/360,openH:d.openH,result:score(d),viol:d.maxViol};
  solCache[lv.no]=s; return s;
}


// 轮廓（与绘制宽度一致），供跳台穿模与站台落脚。从原绘制段抽出。
const SKIN='#eab38c', SKIN_D='#c98f69', SUIT='#d7263d', SUIT_D='#a51b2e', HAIR='#2a1d1a', HAIR_HI='#5a4038', TIE='#ffd23f';
// 线宽（米）
const W_UA=[0.095,0.075], W_FA=[0.075,0.055], W_HN=[0.06,0.045], W_TH=[0.17,0.105], W_SH=[0.105,0.065], W_FT=[0.06,0.035], W_NK=[0.085,0.075];
function torsoPts(o,a){
  const u=dir(a.t), n=[u[1],-u[0]]; // n=前方
  const P=(t,f)=>[o.hip[0]+u[0]*L_TORSO*t+n[0]*f,o.hip[1]+u[1]*L_TORSO*t+n[1]*f];
  return {P,pts:[P(-0.06,-0.1),P(0.15,-0.11),P(0.42,-0.085),P(0.75,-0.1),P(0.98,-0.075),P(1.02,0.0),P(0.98,0.07),P(0.8,0.115),P(0.62,0.1),P(0.42,0.085),P(0.2,0.105),P(-0.02,0.095)]};
}
// 头部局部坐标：原点=头心，x=脸朝向，y=头顶方向（米）。轮廓点也用于跳台穿模检查
const HEAD_OUT=[[0,0.12],[0.06,0.108],[0.088,0.07],[0.096,0.03],[0.094,0.006],[0.125,-0.026],[0.104,-0.042],[0.106,-0.058],[0.104,-0.076],[0.086,-0.108],[0.03,-0.104],[-0.04,-0.08],[-0.1,-0.03],[-0.112,0.02],[-0.09,0.085],[-0.04,0.12],
  [-0.137,0.085],[-0.095,0.127],[-0.053,0.085],[-0.095,0.043]]; // 后四点=发髻
function capPts(a,b,w1,w2,out){ const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1e-6,nx=-dy/L,ny=dx/L,tx=dx/L,ty=dy/L;
  out.push([a[0]+nx*w1/2,a[1]+ny*w1/2],[a[0]-nx*w1/2,a[1]-ny*w1/2],[b[0]+nx*w2/2,b[1]+ny*w2/2],[b[0]-nx*w2/2,b[1]-ny*w2/2],[a[0]-tx*w1/2,a[1]-ty*w1/2],[b[0]+tx*w2/2,b[1]+ty*w2/2]); return out; }
function flatOutline(p){
  const o=fk(p), of=fk(p,true), c=comOf(o), S=[];
  for(const q of [o,of]){
    S.push({part:'arm',pts:capPts(q.sh,q.el,W_UA[0],W_UA[1],capPts(q.el,q.wr,W_FA[0],W_FA[1],capPts(q.wr,q.hn,W_HN[0],W_HN[1],[])))});
    S.push({part:'leg',pts:capPts(q.hip,q.kn,W_TH[0],W_TH[1],capPts(q.kn,q.an,W_SH[0],W_SH[1],[]))});
    S.push({part:'ft',pts:capPts(q.he,q.to,W_FT[0],W_FT[1],[])});
  }
  S.push({part:'torso',pts:torsoPts(o,o.angles).pts});
  const f=dir(o.angles.hd+90), u=dir(o.angles.hd), hd=o.hd;
  S.push({part:'head',pts:HEAD_OUT.map(q=>[hd[0]+f[0]*q[0]+u[0]*q[1],hd[1]+f[1]*q[0]+u[1]*q[1]])});
  return {S,c};
}
function outlineWorld(d,parts){
  const B=flatOutline(d.p), c=B.c, out=[];
  for(const s of B.S){ if(parts&&!parts.includes(s.part)) continue; for(const p of s.pts) out.push(toWorld(d,p,c)); }
  return out;
}

module.exports = {
  refs,
  clamp, lerp, wrap180, R, G_ACC: G, G, W_OPEN, POSE_K,
  SPEC, OLD_NO, TURN_N, TW_N, POS_N, posWord, diveCode,
  V0Y, VX_F, VX_B, TUCK_DELAY, twistDur, flightT, LEVELS,
  P, KEYS, L_TORSO, L_NECK, R_HEAD, L_UA, L_FA, L_HAND, L_TH, L_SH, L_FOOT,
  dir, add, fk, comOf, PTS, toWorld, bodyPoints, lowY, violOf, platViol,
  newDiver, placeOnPlatform, approach, tap, stepPrep, stepAir,
  score, simulate, solve, solCache,
  SKIN_W: null,
  W_UA, W_FA, W_HN, W_TH, W_SH, W_FT, W_NK, HEAD_OUT, torsoPts, capPts, flatOutline, outlineWorld
};
