'use strict';
const ST = require('./state.js');
const platform = require('./platform.js');
const Phys = require('./physics.js');
const {
  clamp, LEVELS, TW_N, posWord, solve, score, lowY,
  fk, comOf, dir, R, G, wrap180,
  W_UA, W_FA, W_HN, W_TH, W_SH, W_FT, W_NK, L_TORSO
} = Phys;

function baseS(){return Math.min(ST.H/8.2,ST.W/3.7);}
function sx(x){return ST.W*0.5+(x-ST.cam.x)*ST.S;}
function sy(y){return ST.H*0.5-(y-ST.cam.y)*ST.S;}
function updateCam(rdt,snap){
  if(!ST.d) return;
  const d=ST.d;
  let tx=d.x+0.55, ty=d.y-0.1;
  if(d.phase==='ready'||d.phase==='prep'){ty=d.y+0.2;tx=d.x+0.75;}
  ty=Math.max(ty,2.35);
  if(d.entered) {ty=Math.max(1.8,ty);}
  const k=snap?1:1-Math.exp(-rdt*6);
  ST.cam.x+=(tx-ST.cam.x)*k; ST.cam.y+=(ty-ST.cam.y)*k;
  ST.S=baseS();
}
function resize(){
  const info=platform.getWindowInfo();
  ST.DPR=Math.min(info.pixelRatio||1,1.5);
  ST.W=info.windowWidth;
  ST.H=info.windowHeight;
  if(!ST.cv) return;
  ST.cv.width=Math.round(ST.W*ST.DPR);
  ST.cv.height=Math.round(ST.H*ST.DPR);
  if(typeof BGL!=='undefined') BGL.sky=null;
}

// ================= 入水效果（仅视觉） =================
function spawnSplash(){ const d=ST.d;
  const x=d.entry.x, a=Math.abs(wrap180(d.entry.rot-d.lv.target)); const b=clamp(a/60+(d.entry.tuck>0.5?0.8:0),0.1,1);
  const n=Math.round(10+70*b);
  for(let i=0;i<n;i++){const an=(Math.random()-0.5)*(0.6+1.4*b), sp=1+Math.random()*(2+6*b);
    ST.fx.p.push({x:x+(Math.random()-0.5)*0.25,y:0.02,vx:Math.sin(an)*sp*0.6,vy:Math.cos(an)*sp,r:0.02+Math.random()*0.04,life:2.5});}
  ST.fx.r.push({x,r:0.08,a:1,sp:1+b},{x,r:0.04,a:0.8,sp:0.6+b});
  for(let i=0;i<25;i++) ST.fx.b.push({x:x+(Math.random()-0.5)*0.4,y:-Math.random()*1.2,r:0.015+Math.random()*0.035,v:0.4+Math.random()});
}
function updateFx(dt){ const d=ST.d;
  for(const p of ST.fx.p){p.vy-=G*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;}
  ST.fx.p=ST.fx.p.filter(p=>p.life>0&&!(p.y<-0.03&&p.vy<0));
  for(const r of ST.fx.r){r.r+=r.sp*dt;r.a-=dt*0.4;} ST.fx.r=ST.fx.r.filter(r=>r.a>0);
  for(const b of ST.fx.b) b.y+=b.v*dt; ST.fx.b=ST.fx.b.filter(b=>b.y<0);
  if(d&&d.entered&&d.underT<1.2&&Math.random()<0.5) ST.fx.b.push({x:d.x+(Math.random()-0.5)*0.3,y:Math.min(-0.1,d.y),r:0.015+Math.random()*0.025,v:0.6+Math.random()});
}

// ================= 绘制 =================
function rr(x,y,w,h,r){ST.ctx.beginPath();ST.ctx.moveTo(x+r,y);ST.ctx.arcTo(x+w,y,x+w,y+h,r);ST.ctx.arcTo(x+w,y+h,x,y+h,r);ST.ctx.arcTo(x,y+h,x,y,r);ST.ctx.arcTo(x,y,x+w,y,r);ST.ctx.closePath();}
// ---- 背景（参考 Flip Diving：海 + 天空，简洁）：静态层离屏烘焙一次，尺寸/ST.DPR 变化才重烘焙，每帧只 drawImage ----
const BGL={w:0,h:0,dpr:0,sky:null,sea:null,skyH:0,seaH:0};
function bakeBg(){
  BGL.w=ST.W;BGL.h=ST.H;BGL.dpr=ST.DPR;
  // 天空层（底边=海平线）
  const skyH=Math.ceil(ST.H*0.8), seaH=Math.ceil(ST.H*1.05); BGL.skyH=skyH; BGL.seaH=seaH;
  let c=platform.createOffscreenCanvas(); c.width=Math.ceil(ST.W*ST.DPR); c.height=Math.ceil(skyH*ST.DPR);
  let x=c.getContext('2d'); x.setTransform(ST.DPR,0,0,ST.DPR,0,0);
  let g=x.createLinearGradient(0,0,0,skyH); g.addColorStop(0,'#2f86dc'); g.addColorStop(0.55,'#7cc0ee'); g.addColorStop(1,'#e3f4fb');
  x.fillStyle=g; x.fillRect(0,0,ST.W,skyH);
  // 太阳 + 光晕（一次性径向渐变）
  const sxp=ST.W*0.78, syp=skyH*0.32, sr=Math.min(ST.W,ST.H)*0.05;
  g=x.createRadialGradient(sxp,syp,sr*0.6,sxp,syp,sr*5); g.addColorStop(0,'rgba(255,248,215,0.75)'); g.addColorStop(1,'rgba(255,248,215,0)');
  x.fillStyle=g; x.fillRect(sxp-sr*5,syp-sr*5,sr*10,sr*10);
  x.fillStyle='#fffbe6'; x.beginPath(); x.arc(sxp,syp,sr,0,7); x.fill();
  // 柔和云朵（多层半透明椭圆，无 blur）
  const cl=[[0.18,0.18,1.0],[0.55,0.10,0.75],[0.92,0.50,0.6],[0.33,0.55,0.85],[0.70,0.70,0.55]];
  for(const [cx,cy,s] of cl){ const px=cx*ST.W, py=cy*skyH, k=Math.min(ST.W,ST.H)*0.07*s;
    for(const [a,dx,dy,rx,ry] of [[0.35,0,0,2.2,0.7],[0.55,-0.6,-0.15,1.0,0.55],[0.6,0.5,-0.3,1.1,0.7],[0.7,0.0,-0.1,1.3,0.55]]){
      x.fillStyle='rgba(255,255,255,'+a+')'; x.beginPath(); x.ellipse(px+dx*k,py+dy*k,rx*k,ry*k,0,0,7); x.fill(); }
    x.fillStyle='rgba(205,225,240,0.35)'; x.beginPath(); x.ellipse(px,py+0.25*k,1.9*k,0.28*k,0,0,7); x.fill();
  }
  // 远处小岛剪影（贴海平线）
  x.fillStyle='rgba(88,140,160,0.55)'; x.beginPath(); x.moveTo(ST.W*0.02,skyH);
  x.quadraticCurveTo(ST.W*0.09,skyH-ST.H*0.035,ST.W*0.16,skyH-ST.H*0.02); x.quadraticCurveTo(ST.W*0.22,skyH-ST.H*0.05,ST.W*0.31,skyH); x.closePath(); x.fill();
  x.fillStyle='rgba(110,160,178,0.45)'; x.beginPath(); x.moveTo(ST.W*0.58,skyH);
  x.quadraticCurveTo(ST.W*0.66,skyH-ST.H*0.022,ST.W*0.74,skyH); x.closePath(); x.fill();
  BGL.sky=c;
  // 海面层（顶边=海平线）：平静色带 + 近大远小的浅色波纹 + 太阳倒影
  c=platform.createOffscreenCanvas(); c.width=Math.ceil(ST.W*ST.DPR); c.height=Math.ceil(seaH*ST.DPR);
  x=c.getContext('2d'); x.setTransform(ST.DPR,0,0,ST.DPR,0,0);
  g=x.createLinearGradient(0,0,0,seaH); g.addColorStop(0,'#8fd0ea'); g.addColorStop(0.08,'#4fb0dc'); g.addColorStop(0.45,'#1f8cc6'); g.addColorStop(1,'#106fa8');
  x.fillStyle=g; x.fillRect(0,0,ST.W,seaH);
  for(let i=1;i<16;i++){ const t=i/16, y=seaH*t*t*0.95+2; // 透视：越近越疏
    x.fillStyle='rgba(255,255,255,'+(0.05+0.06*(1-t))+')'; x.fillRect(0,y,ST.W,Math.max(1,1+t*2.5));
    x.fillStyle='rgba(10,70,120,0.05)'; x.fillRect(0,y+2+t*6,ST.W,Math.max(1,t*3)); }
  x.fillStyle='rgba(255,250,225,0.55)';
  for(let i=0;i<14;i++){ const t=(i+1)/15, y=seaH*t*t*0.6+3, w=ST.W*(0.02+0.05*t)*(0.6+((i*37)%10)/14); x.fillRect(sxp-w/2+((i*53)%9-4)*t*6,y,w,Math.max(1,t*3)); }
  BGL.sea=c;
}
function horizonY(){ return Math.min(ST.H*0.56, sy(0)); }
function drawBg(){
  if(BGL.w!==ST.W||BGL.h!==ST.H||BGL.dpr!==ST.DPR||!BGL.sky) bakeBg();
  const hy=horizonY();
  const top=hy-BGL.skyH; if(top>0){ST.ctx.fillStyle='#2f86dc';ST.ctx.fillRect(0,0,ST.W,top+1);}
  ST.ctx.drawImage(BGL.sky,0,top,ST.W,BGL.skyH);
  if(hy<ST.H){ ST.ctx.drawImage(BGL.sea,0,hy,ST.W,BGL.seaH); if(hy+BGL.seaH<ST.H){ST.ctx.fillStyle='#106fa8';ST.ctx.fillRect(0,hy+BGL.seaH-1,ST.W,ST.H-hy-BGL.seaH+1);} }
}
function drawTower(){ const d=ST.d;
  const lv=(d||{lv:LEVELS[ST.lvIdx]}).lv, PL=lv.h;
  const x0=sx(-6),x1=sx(-1.5);
  const g=ST.ctx.createLinearGradient(x0,0,x1,0);g.addColorStop(0,'#cfd8de');g.addColorStop(1,'#eef2f4');
  ST.ctx.fillStyle=g; ST.ctx.fillRect(x0,sy(PL+3.5),x1-x0,sy(0)-sy(PL+3.5));
  ST.ctx.fillStyle='#b8c4cc'; ST.ctx.fillRect(x1-3,sy(PL+3.5),3,sy(0)-sy(PL+3.5));
  // 刻度
  ST.ctx.fillStyle='#8fa2ae'; ST.ctx.font='bold '+Math.round(ST.S*0.16)+'px sans-serif'; ST.ctx.textAlign='right'; ST.ctx.textBaseline='middle';
  for(let m=1;m<PL;m++){const y=sy(m);ST.ctx.fillRect(x1-ST.S*0.25,y,ST.S*0.25,2);ST.ctx.fillText(m+'m',x1-ST.S*0.3,y);}
  // 各层跳台
  for(const h of [3,5,7.5,10]){
    const active=Math.abs(h-PL)<0.01; const ex=active?sx(0):sx(-1.0);
    const y=sy(h), th=ST.S*0.22;
    ST.ctx.fillStyle=active?'#f6f8fa':'#e2e8ec'; ST.ctx.fillRect(x0,y,ex-x0,th);
    ST.ctx.fillStyle='#1b6fb3'; ST.ctx.fillRect(x0,y+th,ex-x0,ST.S*0.06);
    if(active){ST.ctx.fillStyle='#e8453c';ST.ctx.fillRect(ex-ST.S*0.05,y,ST.S*0.05,th+ST.S*0.06);
      ST.ctx.strokeStyle='#9fb0bb';ST.ctx.lineWidth=Math.max(2,ST.S*0.03);ST.ctx.beginPath();ST.ctx.moveTo(sx(-4.5),y);ST.ctx.lineTo(sx(-4.5),y-ST.S*1);ST.ctx.lineTo(sx(-2.2),y-ST.S*1);ST.ctx.lineTo(sx(-2.2),y);ST.ctx.stroke();
      ST.ctx.fillStyle='#5b7890';ST.ctx.textAlign='center';ST.ctx.font='bold '+Math.round(ST.S*0.2)+'px sans-serif';ST.ctx.fillText(h+'M',sx(-3.2),y+th*0.55);}
    // 支撑
    ST.ctx.fillStyle='#d5dde2'; if(!active||true) ST.ctx.fillRect(sx(-1.6),y+th,ST.S*0.1,ST.S*0.4);
  }
}
function drawWater(){ // 水面以下（入水后看到的水中）
  const wy=sy(0); if(wy>ST.H) return;
  const g=ST.ctx.createLinearGradient(0,wy,0,wy+ST.S*4);g.addColorStop(0,'#2a9fd6');g.addColorStop(1,'#0a5a8a');
  ST.ctx.fillStyle=g;ST.ctx.fillRect(0,wy,ST.W,ST.H-wy);
  ST.ctx.strokeStyle='rgba(255,255,255,0.12)';ST.ctx.lineWidth=2;
  for(let i=0;i<2;i++){const y=wy+ST.S*(0.5+i*0.9);ST.ctx.beginPath();for(let x=0;x<=ST.W;x+=32){const yy=y+Math.sin(x*0.04+ST.time*1.5+i)*3;x?ST.ctx.lineTo(x,yy):ST.ctx.moveTo(x,yy);}ST.ctx.stroke();}
}
function drawWaterOver(){
  const wy=sy(0); if(wy>ST.H) return;
  ST.ctx.fillStyle='rgba(40,160,210,0.5)';ST.ctx.fillRect(0,wy,ST.W,ST.H-wy);
  ST.ctx.strokeStyle='rgba(255,255,255,0.85)';ST.ctx.lineWidth=2;
  ST.ctx.beginPath();for(let x=0;x<=ST.W;x+=8){const yy=wy+Math.sin(x*0.04+ST.time*2)*1.5;x?ST.ctx.lineTo(x,yy):ST.ctx.moveTo(x,yy);}ST.ctx.stroke();
  for(const r of ST.fx.r){ST.ctx.strokeStyle='rgba(255,255,255,'+(r.a*0.8)+')';ST.ctx.lineWidth=2;ST.ctx.beginPath();ST.ctx.ellipse(sx(r.x),wy,r.r*ST.S,r.r*ST.S*0.16,0,0,7);ST.ctx.stroke();}
  ST.ctx.fillStyle='rgba(255,255,255,0.55)';
  for(const b of ST.fx.b){ST.ctx.beginPath();ST.ctx.arc(sx(b.x),sy(b.y),Math.max(1,b.r*ST.S),0,7);ST.ctx.fill();}
  ST.ctx.fillStyle='rgba(255,255,255,0.92)';
  for(const p of ST.fx.p){ST.ctx.beginPath();ST.ctx.arc(sx(p.x),sy(p.y),Math.max(1.2,p.r*ST.S),0,7);ST.ctx.fill();}
}
// ---- 人物 ----
const SKIN='#eab38c', SKIN_D='#c98f69', SUIT='#d7263d', SUIT_D='#a51b2e', HAIR='#2a1d1a', HAIR_HI='#5a4038', TIE='#ffd23f';
function limb(a,b,w1,w2,col){ // 锥形肢体
  const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1e-6,nx=-dy/L,ny=dx/L;
  ST.ctx.fillStyle=col;ST.ctx.beginPath();
  ST.ctx.moveTo(a[0]+nx*w1/2,a[1]+ny*w1/2);ST.ctx.lineTo(b[0]+nx*w2/2,b[1]+ny*w2/2);
  ST.ctx.arc(b[0],b[1],w2/2,Math.atan2(ny,nx),Math.atan2(-ny,-nx),true);
  ST.ctx.lineTo(a[0]-nx*w1/2,a[1]-ny*w1/2);
  ST.ctx.arc(a[0],a[1],w1/2,Math.atan2(-ny,-nx),Math.atan2(ny,nx),true);
  ST.ctx.closePath();ST.ctx.fill();
}
function drawArm(o,col,dark){
  limb(o.sh,o.el,W_UA[0],W_UA[1],col); limb(o.el,o.wr,W_FA[0],W_FA[1],col);
  limb(o.wr,o.hn,W_HN[0],W_HN[1],dark?SKIN_D:'#e3a982');
}
function lerp2(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];}
function drawLeg(o,col,suit){
  limb(o.hip,o.kn,W_TH[0],W_TH[1],col); limb(o.kn,o.an,W_SH[0],W_SH[1],col);
  const cm=lerp2(o.kn,o.an,0.3); limb(o.kn,cm,0.1,0.11,col); // 小腿肚
  limb(o.he,o.to,W_FT[0],W_FT[1],col);
  const s=lerp2(o.hip,o.kn,0.12); limb(o.hip,s,0.175,0.15,suit); // 泳衣高开叉
}
function torsoPts(o,a){
  const u=dir(a.t), n=[u[1],-u[0]]; // n=前方
  const P=(t,f)=>[o.hip[0]+u[0]*L_TORSO*t+n[0]*f,o.hip[1]+u[1]*L_TORSO*t+n[1]*f];
  return {P,pts:[P(-0.06,-0.1),P(0.15,-0.11),P(0.42,-0.085),P(0.75,-0.1),P(0.98,-0.075),P(1.02,0.0),P(0.98,0.07),P(0.8,0.115),P(0.62,0.1),P(0.42,0.085),P(0.2,0.105),P(-0.02,0.095)]};
}
function drawTorso(o,a){
  const {P,pts}=torsoPts(o,a);
  ST.ctx.fillStyle=SUIT;ST.ctx.beginPath();ST.ctx.moveTo(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];ST.ctx.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2);}
  ST.ctx.closePath();ST.ctx.fill();
  limb(P(0.86,-0.03),P(1.0,0.0),0.08,0.08,SKIN); // 肩部皮肤（背心式泳衣）
  limb(P(0.3,-0.1),P(0.3,0.09),0.025,0.025,'#ffffff'); // 泳衣条纹
}
// 头部局部坐标：原点=头心，x=脸朝向，y=头顶方向（米）。轮廓点也用于跳台穿模检查
const HEAD_OUT=[[0,0.12],[0.06,0.108],[0.088,0.07],[0.096,0.03],[0.094,0.006],[0.125,-0.026],[0.104,-0.042],[0.106,-0.058],[0.104,-0.076],[0.086,-0.108],[0.03,-0.104],[-0.04,-0.08],[-0.1,-0.03],[-0.112,0.02],[-0.09,0.085],[-0.04,0.12],
  [-0.137,0.085],[-0.095,0.127],[-0.053,0.085],[-0.095,0.043]]; // 后四点=发髻
function headPath(){ // 侧脸：额头-眉骨-鼻-唇-下巴-下颌-后脑
  ST.ctx.beginPath(); ST.ctx.moveTo(0,0.12);
  ST.ctx.bezierCurveTo(0.05,0.125,0.083,0.1,0.088,0.07);
  ST.ctx.bezierCurveTo(0.093,0.05,0.097,0.035,0.096,0.024);
  ST.ctx.quadraticCurveTo(0.094,0.01,0.096,0.004);
  ST.ctx.quadraticCurveTo(0.112,-0.008,0.125,-0.026);
  ST.ctx.quadraticCurveTo(0.119,-0.04,0.103,-0.041);
  ST.ctx.quadraticCurveTo(0.1,-0.05,0.106,-0.057);
  ST.ctx.quadraticCurveTo(0.099,-0.064,0.098,-0.066);
  ST.ctx.quadraticCurveTo(0.107,-0.07,0.103,-0.078);
  ST.ctx.bezierCurveTo(0.1,-0.092,0.098,-0.104,0.085,-0.108);
  ST.ctx.quadraticCurveTo(0.055,-0.114,0.028,-0.1);
  ST.ctx.lineTo(-0.035,-0.08);
  ST.ctx.bezierCurveTo(-0.08,-0.068,-0.11,-0.035,-0.111,0.01);
  ST.ctx.bezierCurveTo(-0.108,0.075,-0.06,0.12,0,0.12);
  ST.ctx.closePath();
}
function drawHead(o,a){
  const hd=o.hd, ah=a.hd;
  limb(o.sh,o.nk,W_NK[0],W_NK[1],SKIN); // 颈
  const f=dir(ah+90), u=dir(ah);
  ST.ctx.save(); ST.ctx.transform(f[0],f[1],u[0],u[1],hd[0],hd[1]);
  ST.ctx.fillStyle=SKIN; headPath(); ST.ctx.fill();
  // 腮红
  ST.ctx.fillStyle='rgba(240,130,120,0.28)'; ST.ctx.beginPath(); ST.ctx.ellipse(0.058,-0.038,0.022,0.015,0,0,7); ST.ctx.fill();
  // 头发：贴头盘发（发际线在额头，覆盖头顶到后颈）
  ST.ctx.fillStyle=HAIR; ST.ctx.beginPath(); ST.ctx.moveTo(0.084,0.082);
  ST.ctx.bezierCurveTo(0.065,0.121,0.03,0.132,0,0.129);
  ST.ctx.bezierCurveTo(-0.068,0.127,-0.118,0.078,-0.118,0.012);
  ST.ctx.bezierCurveTo(-0.117,-0.035,-0.092,-0.07,-0.058,-0.08);
  ST.ctx.quadraticCurveTo(-0.034,-0.058,-0.034,-0.024);
  ST.ctx.bezierCurveTo(-0.026,0.03,0.02,0.072,0.084,0.082);
  ST.ctx.closePath(); ST.ctx.fill();
  // 发髻 + 发圈
  ST.ctx.beginPath(); ST.ctx.arc(-0.095,0.085,0.042,0,7); ST.ctx.fill();
  ST.ctx.strokeStyle=TIE; ST.ctx.lineWidth=0.014; ST.ctx.lineCap='round';
  ST.ctx.beginPath(); ST.ctx.moveTo(-0.072,0.06); ST.ctx.lineTo(-0.06,0.072); ST.ctx.stroke();
  // 头发高光
  ST.ctx.strokeStyle=HAIR_HI; ST.ctx.lineWidth=0.009;
  ST.ctx.beginPath(); ST.ctx.moveTo(0.035,0.115); ST.ctx.quadraticCurveTo(-0.04,0.122,-0.085,0.06); ST.ctx.stroke();
  ST.ctx.beginPath(); ST.ctx.arc(-0.1,0.093,0.024,-2.6,-1.0,false); ST.ctx.stroke();
  // 耳朵
  ST.ctx.fillStyle='#e0a27c'; ST.ctx.beginPath(); ST.ctx.ellipse(-0.006,-0.012,0.019,0.029,0.15,0,7); ST.ctx.fill();
  ST.ctx.strokeStyle=SKIN_D; ST.ctx.lineWidth=0.006; ST.ctx.beginPath(); ST.ctx.arc(-0.004,-0.012,0.01,-1.3,1.6,false); ST.ctx.stroke();
  // 眉毛
  ST.ctx.strokeStyle=HAIR; ST.ctx.lineWidth=0.008; ST.ctx.beginPath(); ST.ctx.moveTo(0.048,0.042); ST.ctx.quadraticCurveTo(0.07,0.05,0.09,0.04); ST.ctx.stroke();
  // 眼睛（侧面杏仁眼 + 睫毛）
  ST.ctx.fillStyle='#ffffff'; ST.ctx.beginPath(); ST.ctx.ellipse(0.071,0.016,0.014,0.008,0,0,7); ST.ctx.fill();
  ST.ctx.fillStyle='#2a1e1e'; ST.ctx.beginPath(); ST.ctx.ellipse(0.075,0.016,0.008,0.008,0,0,7); ST.ctx.fill();
  ST.ctx.strokeStyle='#2a1e1e'; ST.ctx.lineWidth=0.006; ST.ctx.beginPath(); ST.ctx.moveTo(0.056,0.022); ST.ctx.quadraticCurveTo(0.072,0.03,0.088,0.022); ST.ctx.lineTo(0.094,0.028); ST.ctx.stroke();
  // 鼻孔一点 + 嘴唇
  ST.ctx.fillStyle=SKIN_D; ST.ctx.beginPath(); ST.ctx.ellipse(0.106,-0.034,0.006,0.004,0.3,0,7); ST.ctx.fill();
  ST.ctx.fillStyle='#cf5a62'; ST.ctx.beginPath(); ST.ctx.ellipse(0.1,-0.061,0.009,0.0065,0,0,7); ST.ctx.fill();
  ST.ctx.restore();
}
// 轮廓点（身体局部坐标，按部位）：与上面绘制的宽度一致，用于跳台穿模检查与站台落脚
function drawDiverFlat(dv){
  const o=fk(dv.p), of=fk(dv.p,true), c=comOf(o);
  ST.ctx.save(); ST.ctx.translate(sx(dv.x),sy(dv.y)); ST.ctx.rotate(dv.rot*R); ST.ctx.scale(ST.S*dv.facing*dv.twS,-ST.S); ST.ctx.translate(-c[0],-c[1]);
  drawArm(of,SKIN_D,true); drawLeg(of,SKIN_D,SUIT_D);
  drawTorso(o,o.angles); drawHead(o,o.angles);
  drawLeg(o,SKIN,SUIT); drawArm(o,SKIN,false);
  ST.ctx.restore();
}
function drawDiver(dv){ const t0=platform.now(); drawDiverFlat(dv); const dt=platform.now()-t0; ST.FPS.drawAcc+=dt; ST.FPS.drawN++; ST.FPS.draw=+(ST.FPS.drawAcc/ST.FPS.drawN).toFixed(2); }
function txt(t,x,y,size,col,stroke){
  ST.ctx.font='bold '+size+'px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  ST.ctx.textAlign='center';ST.ctx.textBaseline='middle';
  if(stroke){ST.ctx.lineWidth=Math.max(3,size/6);ST.ctx.strokeStyle='rgba(255,255,255,0.95)';ST.ctx.strokeText(t,x,y);}
  ST.ctx.fillStyle=col;ST.ctx.fillText(t,x,y);
}
function nextHint(){ const d=ST.d;
  if(!d) return '';
  const pn=posWord(d.lv.pos);
  switch(d.phase){
    case 'ready':return '点击：起跳';
    case 'prep':return '';
    case 'air':return '点击：'+pn;
    case 'tuck':return '快到目标周数时 点击：打开';
    case 'open':return (d.lv.tw&&d.tw===0&&!d.twisting)?'点击：转体':'';
  }return '';
}
function drawHUD(){ const d=ST.d;
  if(!d||ST.state==='levels'||ST.state==='menu'||ST.state==='daily'||ST.state==='guide'||ST.state==='ceremony'||ST.state==='lb') return;
  const lv=d.lv;
  const padY=platform.topPad();
  const cap=platform.menuButtonRect();
  const gear=platform.gearLayout();
  const right=Math.min(ST.W-10, (cap && cap.left ? cap.left-8 : ST.W-10), gear && gear.x ? gear.x-8 : ST.W-10);
  const barW=Math.max(120, right-10);
  ST.ctx.fillStyle='rgba(255,255,255,0.86)';rr(10,padY,barW,50,14);ST.ctx.fill();
  ST.ctx.textAlign='left';ST.ctx.textBaseline='middle';ST.ctx.fillStyle='#16324a';
  ST.ctx.font='bold 15px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  {const t=(ST.DAILY?'每日挑战':'第'+lv.no+'关')+'  '+lv.code+'  '+lv.cn; let fs=15; ST.ctx.font='bold '+fs+'px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
   while(ST.ctx.measureText(t).width>barW-20&&fs>11){fs-=0.5;ST.ctx.font='bold '+fs+'px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';}
   ST.ctx.fillText(t,20,padY+17);}
  ST.ctx.font='12.5px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';ST.ctx.fillStyle='#5b7890';
  ST.ctx.fillText(lv.h+'米台   目标 '+lv.turns+' 周'+(lv.tw?' + '+TW_N[lv.tw]:'')+'   满分偏差 ≤'+lv.tol+'°',20,padY+36);
  if(ST.mode==='demo'){
    const dw=74, dh=26;
    const dx=Math.min(ST.W-84, Math.max(10, (gear && gear.x ? gear.x-8-dw : ST.W-84)));
    const dy=Math.max(padY+56, (gear && gear.y!=null ? gear.y+gear.h+6 : padY+56));
    ST.ctx.fillStyle='#ff7a1a';rr(dx,dy,dw,dh,13);ST.ctx.fill();txt('示范中',dx+dw/2,dy+dh/2,14,'#fff');
  }
  // 周数条
  if(d.phase!=='ready'&&d.phase!=='prep'){
    const cur=(d.entered?d.entry.rot:d.rot)/360, tg=lv.turns, mx=tg+0.5;
    const bx=ST.W-44,by=padY+94,bh=Math.min(ST.H*0.34,280),bw=22;
    ST.ctx.fillStyle='rgba(255,255,255,0.85)';rr(bx-8,by-8,bw+16,bh+44,12);ST.ctx.fill();
    ST.ctx.fillStyle='#dbe9f2';rr(bx,by,bw,bh,8);ST.ctx.fill();
    const f=clamp(cur/mx,0,1), near=Math.abs(cur-tg)<0.06;
    ST.ctx.fillStyle=cur>tg+0.06?'#e8453c':near?'#0aa35a':'#0a8fd8';rr(bx,by+bh*(1-f),bw,bh*f,8);ST.ctx.fill();
    ST.ctx.fillStyle='#16324a';for(let k=0.5;k<mx;k+=0.5){ST.ctx.fillRect(bx,by+bh*(1-k/mx),6,1);}
    const ty=by+bh*(1-tg/mx);ST.ctx.fillStyle='#ff7a1a';ST.ctx.fillRect(bx-5,ty-1.5,bw+10,3);
    txt(cur.toFixed(1),bx+bw/2,by+bh+16,13,'#16324a');txt('周',bx+bw/2,by+bh+29,10,'#5b7890');
    if(lv.tw){txt('转体',bx+bw/2-46,by+bh+16,11,'#5b7890');txt((d.tw/360).toFixed(1)+'/'+lv.tw,bx+bw/2-46,by+bh+30,12,'#16324a');}
  }
  // 离水面高度
  if(d.phase!=='ready'&&d.phase!=='prep'){
    const hv=d.entered?0:Math.max(0,lowY(d)); d.hShown=hv;
    const sol=solve(lv); const rec=Math.max(lv.openIdeal,sol.openH||0);
    let col='#16324a', bg='rgba(255,255,255,0.88)', note='';
    if(!d.entered&&d.phase==='tuck'&&Math.abs(hv-rec)<0.6){col='#0a8a4c';bg='rgba(226,250,236,0.94)';note='接近建议打开高度';}
    else if(!d.entered&&d.phase==='tuck'&&hv<lv.openIdeal){col='#d2452f';bg='rgba(255,236,230,0.94)';note='太低了，快打开！';}
    const bx=10,by=padY+58,bw=132,bh=note?62:48;
    ST.ctx.fillStyle=bg;rr(bx,by,bw,bh,12);ST.ctx.fill();
    ST.ctx.textAlign='left';ST.ctx.textBaseline='middle';
    ST.ctx.font='12px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';ST.ctx.fillStyle='#5b7890';ST.ctx.fillText('离水面',bx+10,by+15);
    ST.ctx.font='bold 24px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';ST.ctx.fillStyle=col;
    const ht=hv.toFixed(1); ST.ctx.fillText(ht,bx+10,by+35);
    const tw=ST.ctx.measureText(ht).width; ST.ctx.font='bold 14px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';ST.ctx.fillText('米',bx+14+tw,by+37);
    ST.ctx.font='12px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';ST.ctx.fillStyle='#5b7890';ST.ctx.fillText('建议 '+rec.toFixed(1)+'m',bx+62,by+15);
    if(note){ST.ctx.font='bold 11.5px -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';ST.ctx.fillStyle=col;ST.ctx.fillText(note,bx+10,by+53);}
  }
  // 操作提示
  const h=nextHint();
  if(h&&!d.entered){
    const hintY=ST.H-70-Math.max(12,platform.bottomPad());
    ST.ctx.fillStyle=ST.mode==='demo'?'rgba(255,240,220,0.92)':'rgba(255,255,255,0.88)';rr(ST.W*0.08,hintY,ST.W*0.84,44,22);ST.ctx.fill();
    txt((ST.mode==='demo'?'示范：':'')+h,ST.W/2,hintY+22,Math.min(17,ST.W/22),'#16324a');
  }
  if(ST.popT&&ST.popT.life>0){ST.ctx.globalAlpha=clamp(ST.popT.life/0.3,0,1);txt(ST.popT.t,ST.W/2,ST.H*0.24,Math.min(30,ST.W/12),'#ff7a1a',true);ST.ctx.globalAlpha=1;}
  if(ST.finger&&ST.finger.life>0){const k=1-ST.finger.life/0.5;ST.ctx.strokeStyle='rgba(255,122,26,'+(1-k)+')';ST.ctx.lineWidth=4;ST.ctx.beginPath();ST.ctx.arc(ST.W/2,ST.H*0.62,20+40*k,0,7);ST.ctx.stroke();}
  if(d.entered&&ST.mode==='play'&&ST.afterT>0.3){const r=score(d);txt(r.label,ST.W/2,ST.H*0.3,Math.min(38,ST.W/9),r.color,true);}
}
function render(){ const d=ST.d;
  ST.ctx.setTransform(ST.DPR,0,0,ST.DPR,0,0);
  if(ST.state==='ceremony'){ ceremony.renderCeremony(); return; }
  if(!d){ // 菜单背景
    ST.cam.x=0.8;ST.cam.y=9.5;ST.S=baseS();
  }
  drawBg();drawWater();drawTower();
  if(d) drawDiver(d);
  else if(ST.menuDiver) drawDiver(ST.menuDiver);
  drawWaterOver();
  drawHUD();
}
const ui = require('./ui.js');
const ceremony = require('./ceremony.js');
ceremony.setGfx({
  drawArm, drawLeg, drawTorso, drawHead, sx, sy, baseS, bakeBg, BGL, txt, rr,
  SKIN, SKIN_D, SUIT, SUIT_D
});

const _renderInner = render;
function renderAll(){
  _renderInner();
  ui.draw();
}

module.exports = {
  resize, baseS, sx, sy, updateCam,
  spawnSplash, updateFx, render: renderAll, renderWorld: _renderInner,
  txt, rr, drawArm, drawLeg, drawTorso, drawHead, bakeBg, BGL,
  SKIN, SKIN_D, SUIT, SUIT_D
};
