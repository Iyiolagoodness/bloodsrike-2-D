import { useEffect, useRef, useState, useCallback } from "react";

const GW=900, GH=600;
const PLAYER_R=15, PLAYER_SPEED=3.2, BULLET_SPEED=16, FIRE_RATE=7, RELOAD_TIME=105;
const MAX_AMMO=30, MAX_RESERVE=120;

const POWERUP_DEFS={
  shield:   {col:'#00aaff',glow:'rgba(0,170,255,.35)',  icon:'🛡',label:'SHIELD',      duration:480,desc:'Immune to damage!'},
  cannon:   {col:'#ff6600',glow:'rgba(255,102,0,.35)',  icon:'💥',label:'MEGA CANNON', duration:420,desc:'2x Bullet Damage!'},
  speed:    {col:'#ffee00',glow:'rgba(255,238,0,.35)',  icon:'⚡',label:'SPEED BOOST', duration:400,desc:'2x Move Speed!'},
  rapidfire:{col:'#cc00ff',glow:'rgba(204,0,255,.35)',  icon:'🔥',label:'RAPID FIRE',  duration:380,desc:'Insane Fire Rate!'},
  nuke:     {col:'#ff2200',glow:'rgba(255,34,0,.5)',    icon:'☢',label:'NUKE',         duration:0,  desc:'Destroy All Enemies!'},
};
const PU_TYPES=Object.keys(POWERUP_DEFS);

const DEFS={
  soldier:{r:14,spd:1.2,hp:50, dmg:8, col:'#c0392b',hi:'#e74c3c',fRange:260,fRate:75, pts:100,label:'SOLDIER'},
  rush:   {r:11,spd:2.7,hp:28, dmg:18,col:'#e67e22',hi:'#f39c12',fRange:28, fRate:1,  pts:150,label:'RUSHER'},
  heavy:  {r:20,spd:0.8,hp:180,dmg:20,col:'#7d3c98',hi:'#9b59b6',fRange:180,fRate:110,pts:300,label:'HEAVY'},
  sniper: {r:12,spd:0.9,hp:35, dmg:30,col:'#1abc9c',hi:'#2ecc71',fRange:500,fRate:160,pts:250,label:'SNIPER'},
};
const WAVE_CFGS=[null,[{t:'soldier',n:5}],[{t:'soldier',n:6},{t:'rush',n:2}],[{t:'soldier',n:5},{t:'rush',n:3},{t:'heavy',n:1}],[{t:'soldier',n:7},{t:'rush',n:4},{t:'heavy',n:2}],[{t:'soldier',n:8},{t:'rush',n:4},{t:'heavy',n:2},{t:'sniper',n:2}]];
const getWave=w=>w<=5?WAVE_CFGS[w]:[{t:'soldier',n:5+w},{t:'rush',n:Math.floor(w*.8)},{t:'heavy',n:Math.floor(w/2)},{t:'sniper',n:Math.floor(w/3)}];
const OBSTACLES=[{x:310,y:195,w:280,h:22},{x:310,y:383,w:280,h:22},{x:55,y:125,w:22,h:110},{x:55,y:365,w:22,h:110},{x:823,y:125,w:22,h:110},{x:823,y:365,w:22,h:110},{x:125,y:85,w:65,h:65},{x:710,y:85,w:65,h:65},{x:125,y:450,w:65,h:65},{x:710,y:450,w:65,h:65},{x:415,y:265,w:70,h:70}];

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const rnd=(lo,hi)=>lo+Math.random()*(hi-lo);
function circRect(cx,cy,cr,rx,ry,rw,rh){return(cx-clamp(cx,rx,rx+rw))**2+(cy-clamp(cy,ry,ry+rh))**2<cr*cr;}
function pushOut(obj,r,o){const nx=clamp(obj.x,o.x,o.x+o.w),ny=clamp(obj.y,o.y,o.y+o.h),dx=obj.x-nx,dy=obj.y-ny,d=Math.hypot(dx,dy);if(d<r&&d>0){const p=r-d;obj.x+=(dx/d)*p;obj.y+=(dy/d)*p;}else if(d===0)obj.x=o.x+o.w+r+1;}
function spawnEdge(){const s=Math.floor(Math.random()*4);if(s===0)return{x:Math.random()*GW,y:-25};if(s===1)return{x:GW+25,y:Math.random()*GH};if(s===2)return{x:Math.random()*GW,y:GH+25};return{x:-25,y:Math.random()*GH};}
function mkPart(x,y,type){
  const cfgs={blood:{n:9,spd:[1,5],life:[22,44],cols:['#c0392b','#922b21'],sz:2.8},explode:{n:14,spd:[2,8],life:[28,55],cols:['#e74c3c','#e67e22','#f39c12'],sz:3.8},flash:{n:5,spd:[3,7],life:[4,10],cols:['#fffde7','#ffee58'],sz:3},spark:{n:7,spd:[1,5],life:[10,22],cols:['#fff','#ffcc00'],sz:2},shield:{n:12,spd:[2,6],life:[20,38],cols:['#00aaff','#44ccff','#aaddff'],sz:3},nuke:{n:30,spd:[3,12],life:[35,65],cols:['#ff2200','#ff8800','#ffcc00','#fff'],sz:5},speed:{n:8,spd:[2,5],life:[15,28],cols:['#ffee00','#ffcc00'],sz:2.5},cannon:{n:10,spd:[2,7],life:[20,38],cols:['#ff6600','#ff9900','#ffcc00'],sz:3.5}};
  const c=cfgs[type]||cfgs.explode;
  return Array.from({length:c.n},()=>{const a=Math.random()*Math.PI*2,spd=rnd(...c.spd),life=rnd(...c.life);return{x,y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,life,maxLife:life,col:c.cols[Math.floor(Math.random()*c.cols.length)],size:c.sz};});
}

const HEALTH_PACK_INTERVAL=1200; // 20 sec @ 60fps
const AUTO_PU_INTERVAL=1800;     // 30 sec @ 60fps

function createState(){
  return{player:{x:GW/2,y:GH/2,angle:0,r:PLAYER_R,health:100,maxHealth:100,ammo:MAX_AMMO,maxAmmo:MAX_AMMO,reserveAmmo:MAX_RESERVE,reloading:false,reloadTimer:0,fireTimer:0,invincible:0,damaged:0,shieldTimer:0,cannonTimer:0,speedTimer:0,rapidTimer:0},
  bullets:[],enemies:[],particles:[],decals:[],pickups:[],powerups:[],wave:0,score:0,kills:0,killFeed:[],waveMsg:{text:'',timer:0},spawnQueue:[],spawnTimer:0,waveActive:false,betweenWave:0,_eid:0,_bid:0,
  healthPackTimer:HEALTH_PACK_INTERVAL, puSpawnTimer:AUTO_PU_INTERVAL};
}

function spawnPowerup(S){
  const type=PU_TYPES[Math.floor(Math.random()*PU_TYPES.length)];
  S.powerups.push({x:rnd(80,GW-80),y:rnd(80,GH-80),type,r:18,pulse:0,bob:0});
}

function startWave(S,w){
  S.wave=w;const cfg=getWave(w);
  S.spawnQueue=cfg.flatMap(({t,n})=>Array(n).fill(t)).sort(()=>Math.random()-.5);
  S.spawnTimer=60;S.waveActive=true;S.waveMsg={text:`WAVE ${w}`,timer:160};
  if(w>1){S.pickups.push({x:GW/2+(Math.random()-.5)*130,y:GH/2+(Math.random()-.5)*130,type:'ammo',r:13,pulse:0});if(w%3===0)S.pickups.push({x:150+rnd(0,600),y:100+rnd(0,400),type:'health',r:13,pulse:0});}
  spawnPowerup(S);
}

function activatePowerup(S,type){
  const def=POWERUP_DEFS[type],p=S.player;
  S.killFeed.unshift({text:`${def.icon} ${def.label} — ${def.desc}`,timer:220,isPowerup:true,col:def.col});
  if(S.killFeed.length>4)S.killFeed.pop();
  if(type==='shield'){p.shieldTimer=def.duration;S.particles.push(...mkPart(p.x,p.y,'shield'));}
  else if(type==='cannon'){p.cannonTimer=def.duration;S.particles.push(...mkPart(p.x,p.y,'cannon'));}
  else if(type==='speed'){p.speedTimer=def.duration;S.particles.push(...mkPart(p.x,p.y,'speed'));}
  else if(type==='rapidfire'){p.rapidTimer=def.duration;S.particles.push(...mkPart(p.x,p.y,'speed'));}
  else if(type==='nuke'){for(const e of S.enemies){S.score+=DEFS[e.type].pts*S.wave;S.kills++;S.particles.push(...mkPart(e.x,e.y,'nuke'));S.decals.push({x:e.x,y:e.y,r:14+Math.random()*10,a:.8});}S.enemies=[];S.waveMsg={text:'☢ NUKE ACTIVATED ☢',timer:180};}
}

function update(S,inp){
  const p=S.player;
  if(S.waveMsg.timer>0)S.waveMsg.timer--;
  if(p.shieldTimer>0)p.shieldTimer--;if(p.cannonTimer>0)p.cannonTimer--;if(p.speedTimer>0)p.speedTimer--;if(p.rapidTimer>0)p.rapidTimer--;
  p.angle=Math.atan2(inp.my-p.y,inp.mx-p.x);
  const spd=PLAYER_SPEED*(p.speedTimer>0?2.1:1);
  let dx=0,dy=0;
  if(inp.keys['w']||inp.keys['arrowup'])dy-=1;if(inp.keys['s']||inp.keys['arrowdown'])dy+=1;if(inp.keys['a']||inp.keys['arrowleft'])dx-=1;if(inp.keys['d']||inp.keys['arrowright'])dx+=1;
  if(dx&&dy){dx*=.707;dy*=.707;}
  p.x=clamp(p.x+dx*spd,p.r,GW-p.r);p.y=clamp(p.y+dy*spd,p.r,GH-p.r);
  for(const o of OBSTACLES)if(circRect(p.x,p.y,p.r,o.x,o.y,o.w,o.h))pushOut(p,p.r,o);
  if(p.invincible>0)p.invincible--;if(p.damaged>0)p.damaged--;if(p.fireTimer>0)p.fireTimer--;
  if(p.reloading){p.reloadTimer--;if(p.reloadTimer<=0){const need=p.maxAmmo-p.ammo,take=Math.min(need,p.reserveAmmo);p.ammo+=take;p.reserveAmmo-=take;p.reloading=false;}}
  if((inp.keys['r']||p.ammo===0)&&!p.reloading&&p.ammo<p.maxAmmo&&p.reserveAmmo>0){p.reloading=true;p.reloadTimer=RELOAD_TIME;}
  const fireRate=p.rapidTimer>0?2:FIRE_RATE,dmg=p.cannonTimer>0?50:25,bCol=p.cannonTimer>0?'#ff8800':'#ffe033';
  if(inp.shooting&&!p.reloading&&p.ammo>0&&p.fireTimer<=0){
    const ba=p.angle+(Math.random()-.5)*(p.cannonTimer>0?.02:.05),bx=p.x+Math.cos(p.angle)*(p.r+18),by=p.y+Math.sin(p.angle)*(p.r+18);
    S.bullets.push({id:S._bid++,x:bx,y:by,vx:Math.cos(ba)*BULLET_SPEED,vy:Math.sin(ba)*BULLET_SPEED,fromPlayer:true,dmg,trail:[{x:bx,y:by}],life:65,col:bCol,boosted:p.cannonTimer>0});
    if(p.cannonTimer>0){for(const sp of [-0.18,0.18]){const ba2=p.angle+sp;S.bullets.push({id:S._bid++,x:bx,y:by,vx:Math.cos(ba2)*BULLET_SPEED*.9,vy:Math.sin(ba2)*BULLET_SPEED*.9,fromPlayer:true,dmg:dmg*.7,trail:[{x:bx,y:by}],life:60,col:'#ff6600',boosted:true});}}
    p.ammo--;p.fireTimer=fireRate;S.particles.push(...mkPart(bx,by,'flash'));
  }
  for(let i=S.bullets.length-1;i>=0;i--){
    const b=S.bullets[i];b.trail.push({x:b.x,y:b.y});if(b.trail.length>7)b.trail.shift();b.x+=b.vx;b.y+=b.vy;b.life--;let hit=false;
    if(b.x<-15||b.x>GW+15||b.y<-15||b.y>GH+15||b.life<=0)hit=true;
    if(!hit)for(const o of OBSTACLES)if(b.x>=o.x&&b.x<=o.x+o.w&&b.y>=o.y&&b.y<=o.y+o.h){S.particles.push(...mkPart(b.x,b.y,'spark'));hit=true;break;}
    if(!hit&&b.fromPlayer)for(let j=S.enemies.length-1;j>=0;j--){const e=S.enemies[j];if(dist(b,e)<e.r+5){e.health-=b.dmg;S.particles.push(...mkPart(e.x,e.y,b.boosted?'cannon':'blood'));hit=true;if(e.health<=0){S.kills++;S.score+=DEFS[e.type].pts*S.wave;S.particles.push(...mkPart(e.x,e.y,'explode'));S.decals.push({x:e.x,y:e.y,r:9+Math.random()*10,a:.75});S.killFeed.unshift({text:`✕ ${DEFS[e.type].label} +${DEFS[e.type].pts*S.wave}`,timer:140,col:'#ff6644'});if(S.killFeed.length>4)S.killFeed.pop();S.enemies.splice(j,1);}break;}}
    if(!hit&&!b.fromPlayer&&dist(b,p)<p.r+4&&p.invincible<=0){if(p.shieldTimer>0){S.particles.push(...mkPart(b.x,b.y,'shield'));p.invincible=15;}else{p.health=Math.max(0,p.health-b.dmg);p.invincible=20;p.damaged=18;S.particles.push(...mkPart(p.x,p.y,'blood'));}hit=true;}
    if(hit)S.bullets.splice(i,1);
  }
  for(const e of S.enemies){
    const def=DEFS[e.type],dp=dist(e,p),ap=ang(e,p);e.angle=ap;
    if(e.type==='sniper'){if(dp>350){e.x+=Math.cos(ap)*def.spd;e.y+=Math.sin(ap)*def.spd;}else if(dp<200){e.x-=Math.cos(ap)*def.spd*.5;e.y-=Math.sin(ap)*def.spd*.5;}}else{e.x+=Math.cos(ap)*def.spd;e.y+=Math.sin(ap)*def.spd;}
    for(const o of OBSTACLES)if(circRect(e.x,e.y,e.r,o.x,o.y,o.w,o.h))pushOut(e,e.r,o);
    e.x=clamp(e.x,e.r,GW-e.r);e.y=clamp(e.y,e.r,GH-e.r);
    if(e.fireTimer>0)e.fireTimer--;
    if(e.fireTimer<=0&&dp<def.fRange){
      if(e.type==='rush'){if(dp<e.r+p.r+6&&p.invincible<=0){if(p.shieldTimer>0){S.particles.push(...mkPart(p.x,p.y,'shield'));p.invincible=25;}else{p.health=Math.max(0,p.health-def.dmg);p.invincible=30;p.damaged=22;S.particles.push(...mkPart(p.x,p.y,'blood'));}e.fireTimer=def.fRate;}}
      else{const sprd=e.type==='sniper'?.015:.12,bspd=e.type==='sniper'?15:8.5,ba=ap+(Math.random()-.5)*sprd,bx=e.x+Math.cos(ba)*(e.r+6),by=e.y+Math.sin(ba)*(e.r+6);S.bullets.push({id:S._bid++,x:bx,y:by,vx:Math.cos(ba)*bspd,vy:Math.sin(ba)*bspd,fromPlayer:false,dmg:def.dmg,trail:[{x:bx,y:by}],life:90,col:e.type==='sniper'?'#00ffaa':'#ff9900'});e.fireTimer=def.fRate;}
    }
  }
  for(let i=S.particles.length-1;i>=0;i--){const pt=S.particles[i];pt.x+=pt.vx;pt.y+=pt.vy;pt.vx*=.88;pt.vy*=.88;pt.life--;if(pt.life<=0)S.particles.splice(i,1);}
  for(let i=S.pickups.length-1;i>=0;i--){const pk=S.pickups[i];pk.pulse=(pk.pulse||0)+.08;if(dist(pk,p)<pk.r+p.r){if(pk.type==='ammo')p.reserveAmmo=Math.min(MAX_RESERVE,p.reserveAmmo+30);else{const heal=pk.timed?20:30;p.health=Math.min(p.maxHealth,p.health+heal);S.killFeed.unshift({text:`❤ +${heal} HP`,timer:90,isPowerup:true,col:'#00ff88'});if(S.killFeed.length>4)S.killFeed.pop();}S.pickups.splice(i,1);}}
  for(let i=S.powerups.length-1;i>=0;i--){const pu=S.powerups[i];pu.pulse=(pu.pulse||0)+.07;pu.bob=(pu.bob||0)+.05;if(dist(pu,p)<pu.r+p.r){activatePowerup(S,pu.type);S.powerups.splice(i,1);}}
  for(let i=S.killFeed.length-1;i>=0;i--){S.killFeed[i].timer--;if(S.killFeed[i].timer<=0)S.killFeed.splice(i,1);}
  if(p.shieldTimer>0&&p.shieldTimer%25===0)S.particles.push({x:p.x,y:p.y,vx:0,vy:0,life:8,maxLife:8,col:'#00aaff',size:p.r+10});

  // ── TIMED HEALTH PACK every 20 sec ──
  S.healthPackTimer--;
  if(S.healthPackTimer<=0){
    S.healthPackTimer=HEALTH_PACK_INTERVAL;
    S.pickups.push({x:rnd(80,GW-80),y:rnd(80,GH-80),type:'health',r:15,pulse:0,timed:true});
    S.killFeed.unshift({text:'❤ HEALTH PACK DROPPED! (+20)',timer:200,isPowerup:true,col:'#00ff88'});
    if(S.killFeed.length>4)S.killFeed.pop();
  }

  // ── TIMED RANDOM POWER-UP every 30 sec ──
  S.puSpawnTimer--;
  if(S.puSpawnTimer<=0){
    S.puSpawnTimer=AUTO_PU_INTERVAL;
    spawnPowerup(S);
    S.killFeed.unshift({text:'⚡ POWER-UP APPEARED ON MAP!',timer:200,isPowerup:true,col:'#ffcc00'});
    if(S.killFeed.length>4)S.killFeed.pop();
  }

  if(S.waveActive){
    if(S.spawnQueue.length>0){S.spawnTimer--;if(S.spawnTimer<=0){const type=S.spawnQueue.pop(),def=DEFS[type],sp=spawnEdge();S.enemies.push({id:S._eid++,x:sp.x,y:sp.y,r:def.r,type,health:def.hp,maxHealth:def.hp,angle:0,fireTimer:def.fRate});S.spawnTimer=35+Math.floor(Math.random()*30);}}
    if(S.spawnQueue.length===0&&S.enemies.length===0){S.waveActive=false;S.betweenWave=220;S.waveMsg={text:'WAVE CLEAR!',timer:210};}
  } else if(S.betweenWave>0){S.betweenWave--;if(S.betweenWave<=0)startWave(S,S.wave+1);}
}

function drawPowerup(ctx,pu){
  const def=POWERUP_DEFS[pu.type],bob=Math.sin(pu.bob)*4,pulse=Math.sin(pu.pulse);
  ctx.save();ctx.translate(pu.x,pu.y+bob);
  ctx.beginPath();ctx.arc(0,0,pu.r+8+pulse*4,0,Math.PI*2);ctx.fillStyle=def.glow;ctx.fill();
  ctx.save();ctx.rotate(pu.pulse*.8);
  for(let i=0;i<8;i++){const a=(i/8)*Math.PI*2;ctx.beginPath();ctx.arc(Math.cos(a)*(pu.r+2),Math.sin(a)*(pu.r+2),2.5,0,Math.PI*2);ctx.fillStyle=def.col;ctx.globalAlpha=.7;ctx.fill();ctx.globalAlpha=1;}
  ctx.restore();
  ctx.beginPath();ctx.arc(0,0,pu.r,0,Math.PI*2);
  const g=ctx.createRadialGradient(-4,-4,2,0,0,pu.r);g.addColorStop(0,'rgba(255,255,255,.3)');g.addColorStop(1,def.col+'88');
  ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=def.col;ctx.lineWidth=2.5;ctx.stroke();
  ctx.font=`${pu.r}px serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(def.icon,0,1);
  ctx.font='bold 7px monospace';ctx.fillStyle=def.col;ctx.textBaseline='top';ctx.fillText(def.label,0,pu.r+4);
  ctx.restore();
}

function drawEnemy(ctx,e){
  ctx.save();ctx.translate(e.x,e.y);ctx.beginPath();ctx.ellipse(3,4,e.r+2,e.r*.7,0,0,Math.PI*2);ctx.fillStyle='rgba(0,0,0,.5)';ctx.fill();ctx.rotate(e.angle);
  if(e.type==='soldier'){ctx.fillStyle='#3a5a3a';ctx.beginPath();ctx.roundRect(-8,-7,16,14,3);ctx.fill();ctx.fillStyle='#2d4a2d';ctx.fillRect(-5,-7,6,14);ctx.fillStyle='#4a6a4a';ctx.beginPath();ctx.roundRect(-6,-5,12,10,2);ctx.fill();ctx.fillStyle='#5a7a5a';ctx.fillRect(-3,-5,6,2);ctx.fillStyle='#2a3a2a';ctx.beginPath();ctx.arc(0,-7,7,Math.PI,0);ctx.closePath();ctx.fill();ctx.fillStyle='rgba(150,220,255,.35)';ctx.beginPath();ctx.arc(0,-7,4,Math.PI+.4,-.4);ctx.fill();ctx.fillStyle='#2a3a2a';ctx.fillRect(-7,5,5,6);ctx.fillRect(2,5,5,6);ctx.fillStyle='#3a5a3a';ctx.fillRect(-11,-4,5,8);ctx.fillRect(6,-4,5,8);ctx.fillStyle='#222';ctx.fillRect(9,-2,14,4);ctx.fillStyle='#111';ctx.fillRect(20,-1,5,2);ctx.fillStyle='#ff4400';ctx.beginPath();ctx.arc(-2,-7,1.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(2,-7,1.5,0,Math.PI*2);ctx.fill();}
  else if(e.type==='rush'){ctx.fillStyle='#8b3a00';ctx.beginPath();ctx.roundRect(-6,-6,12,12,2);ctx.fill();ctx.fillStyle='#c0392b';ctx.beginPath();ctx.roundRect(-5,-5,10,10,2);ctx.fill();ctx.fillStyle='rgba(255,100,0,.5)';ctx.fillRect(-5,-5,3,10);ctx.fillRect(2,-5,3,10);ctx.fillStyle='#aa2200';ctx.beginPath();ctx.arc(0,-7,4,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(255,80,0,.7)';ctx.beginPath();ctx.ellipse(0,-7,4,2,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#6a1500';ctx.save();ctx.rotate(-.4);ctx.fillRect(5,-2,12,3);ctx.restore();ctx.save();ctx.rotate(.4);ctx.fillRect(5,-2,12,3);ctx.restore();ctx.fillStyle='#ff6600';ctx.save();ctx.rotate(-.4);ctx.beginPath();ctx.moveTo(17,-2);ctx.lineTo(21,0);ctx.lineTo(17,4);ctx.closePath();ctx.fill();ctx.restore();ctx.save();ctx.rotate(.4);ctx.beginPath();ctx.moveTo(17,-2);ctx.lineTo(21,0);ctx.lineTo(17,4);ctx.closePath();ctx.fill();ctx.restore();ctx.fillStyle='#7a1a00';ctx.fillRect(-5,5,4,7);ctx.fillRect(1,5,4,7);ctx.fillStyle='#ffcc00';ctx.beginPath();ctx.arc(-2,-7,1.8,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(2,-7,1.8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ff0000';ctx.beginPath();ctx.arc(-2,-7,.8,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(2,-7,.8,0,Math.PI*2);ctx.fill();}
  else if(e.type==='heavy'){ctx.fillStyle='#3a0050';ctx.beginPath();ctx.roundRect(-14,-12,28,24,4);ctx.fill();ctx.fillStyle='#5a1a7a';ctx.beginPath();ctx.roundRect(-13,-11,26,22,3);ctx.fill();ctx.fillStyle='#7a3a9a';ctx.beginPath();ctx.roundRect(-10,-8,20,16,2);ctx.fill();ctx.fillStyle='#9b59b6';ctx.fillRect(-9,-7,8,6);ctx.fillRect(1,-7,8,6);ctx.fillStyle='#6a2a8a';ctx.fillRect(-9,1,18,5);ctx.fillStyle='#5a1a7a';ctx.beginPath();ctx.roundRect(-16,-10,7,12,3);ctx.fill();ctx.beginPath();ctx.roundRect(9,-10,7,12,3);ctx.fill();ctx.fillStyle='#7a3a9a';ctx.fillRect(-15,-9,5,10);ctx.fillRect(10,-9,5,10);ctx.fillStyle='#3a0050';ctx.beginPath();ctx.roundRect(-9,-18,18,10,3);ctx.fill();ctx.fillStyle='#5a1a7a';ctx.beginPath();ctx.roundRect(-8,-17,16,8,2);ctx.fill();ctx.fillStyle='rgba(200,0,255,.8)';ctx.beginPath();ctx.roundRect(-6,-15,12,4,1);ctx.fill();ctx.fillStyle='rgba(255,150,255,.5)';ctx.beginPath();ctx.roundRect(-5,-15,5,2,1);ctx.fill();ctx.fillStyle='#3a0050';ctx.fillRect(-20,-5,8,8);ctx.fillRect(12,-5,8,8);ctx.fillStyle='#2a003a';ctx.beginPath();ctx.arc(-16,-2,5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(16,-2,5,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(180,0,255,.7)';ctx.beginPath();ctx.arc(-16,-2,1.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(16,-2,1.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#3a0050';ctx.fillRect(-11,10,9,9);ctx.fillRect(2,10,9,9);ctx.fillStyle='#5a1a7a';ctx.fillRect(-10,10,7,7);ctx.fillRect(3,10,7,7);}
  else if(e.type==='sniper'){ctx.fillStyle='#003a3a';ctx.beginPath();ctx.roundRect(-7,-8,14,16,2);ctx.fill();ctx.fillStyle='#004a4a';ctx.beginPath();ctx.roundRect(-6,-7,12,14,2);ctx.fill();ctx.fillStyle='rgba(0,180,140,.2)';ctx.fillRect(-6,-7,3,4);ctx.fillRect(0,-5,3,4);ctx.fillRect(-4,-2,3,4);ctx.fillRect(2,0,3,4);ctx.fillStyle='#005a5a';ctx.beginPath();ctx.roundRect(-5,-5,10,10,2);ctx.fill();ctx.fillStyle='#007a6a';ctx.fillRect(-4,-4,8,2);ctx.fillStyle='#003a3a';ctx.beginPath();ctx.arc(0,-9,5,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(0,255,180,.7)';ctx.beginPath();ctx.arc(3,-9,2,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(0,255,180,.8)';ctx.beginPath();ctx.arc(-2,-9,1.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#003a3a';ctx.fillRect(-10,-4,5,6);ctx.fillRect(5,-3,5,6);ctx.fillStyle='#111';ctx.fillRect(8,-2,22,3);ctx.fillStyle='#1a1a1a';ctx.fillRect(8,1,10,4);ctx.fillStyle='#222';ctx.fillRect(14,-3,3,2);ctx.fillStyle='#00ffcc';ctx.fillRect(14,-4,3,1);ctx.fillStyle='#0a0a0a';ctx.fillRect(28,-2,4,2);ctx.fillStyle='#002a2a';ctx.fillRect(-6,7,5,8);ctx.fillRect(1,7,5,8);ctx.fillStyle='#001a1a';ctx.fillRect(-6,13,5,2);ctx.fillRect(1,13,5,2);}
  ctx.restore();
  const bw=e.r*3,bx=e.x-bw/2,by2=e.y-e.r-15;
  ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(bx-1,by2-1,bw+2,7);ctx.fillStyle='#111';ctx.fillRect(bx,by2,bw,5);
  const hp=e.health/e.maxHealth;ctx.fillStyle=hp>.5?'#2ecc71':hp>.25?'#f39c12':'#e74c3c';ctx.fillRect(bx,by2,bw*hp,5);
  ctx.textAlign='center';ctx.textBaseline='bottom';ctx.font='bold 8px monospace';ctx.fillStyle=DEFS[e.type].hi;ctx.globalAlpha=.65;ctx.fillText(DEFS[e.type].label,e.x,by2-1);ctx.globalAlpha=1;
}

function drawPlayer(ctx,pl,shooting){
  ctx.save();ctx.translate(pl.x,pl.y);
  if(pl.shieldTimer>0){const a=Math.min(1,pl.shieldTimer/60)*.6,sr=pl.r+14+Math.sin(pl.shieldTimer*.15)*3;ctx.beginPath();ctx.arc(0,0,sr,0,Math.PI*2);const sg=ctx.createRadialGradient(0,0,pl.r,0,0,sr);sg.addColorStop(0,'rgba(0,170,255,0)');sg.addColorStop(.7,`rgba(0,170,255,${a*.4})`);sg.addColorStop(1,`rgba(0,170,255,${a})`);ctx.fillStyle=sg;ctx.fill();ctx.strokeStyle=`rgba(100,210,255,${a})`;ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle=`rgba(0,200,255,${a*.3})`;ctx.lineWidth=1;for(let i=0;i<6;i++){const ang2=(i/6)*Math.PI*2+pl.shieldTimer*.02;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(ang2)*sr,Math.sin(ang2)*sr);ctx.stroke();}}
  if(pl.speedTimer>0){ctx.beginPath();ctx.arc(0,0,pl.r+8,0,Math.PI*2);ctx.strokeStyle=`rgba(255,238,0,${.3+Math.sin(pl.speedTimer*.2)*.2})`;ctx.lineWidth=3;ctx.stroke();}
  if(pl.cannonTimer>0){ctx.beginPath();ctx.arc(0,0,pl.r+6,0,Math.PI*2);ctx.strokeStyle=`rgba(255,100,0,${.4+Math.sin(pl.cannonTimer*.15)*.2})`;ctx.lineWidth=3;ctx.stroke();}
  if(pl.rapidTimer>0){ctx.beginPath();ctx.arc(0,0,pl.r+6,0,Math.PI*2);ctx.strokeStyle=`rgba(200,0,255,${.4+Math.sin(pl.rapidTimer*.2)*.2})`;ctx.lineWidth=2;ctx.stroke();}
  if(pl.damaged>0){ctx.beginPath();ctx.arc(0,0,pl.r+12,0,Math.PI*2);ctx.fillStyle=`rgba(255,0,0,${(pl.damaged/18)*.25})`;ctx.fill();}
  ctx.beginPath();ctx.ellipse(3,4,pl.r+1,pl.r*.7,0,0,Math.PI*2);ctx.fillStyle='rgba(0,0,0,.55)';ctx.fill();
  ctx.rotate(pl.angle);
  ctx.fillStyle='#1a3a2a';ctx.fillRect(-6,6,5,8);ctx.fillRect(1,6,5,8);ctx.fillStyle='#0a1a10';ctx.fillRect(-6,12,5,2);ctx.fillRect(1,12,5,2);
  ctx.fillStyle='#1e4d35';ctx.beginPath();ctx.roundRect(-8,-7,16,14,3);ctx.fill();ctx.fillStyle='#2d6a4f';ctx.beginPath();ctx.roundRect(-7,-6,14,12,2);ctx.fill();ctx.fillStyle='#3a7a5a';ctx.fillRect(-6,-5,5,5);ctx.fillRect(1,-5,5,5);ctx.fillStyle='#246045';ctx.fillRect(-6,2,12,4);ctx.fillStyle='#1e4d35';ctx.fillRect(-12,-4,6,7);ctx.fillRect(6,-4,6,7);
  if(pl.cannonTimer>0){ctx.fillStyle='#ff6600';ctx.fillRect(8,-3,20,7);ctx.fillStyle='#ff4400';ctx.fillRect(24,-3,8,7);ctx.fillStyle='#333';ctx.fillRect(11,3,9,4);}
  else{ctx.fillStyle='#333';ctx.fillRect(10,-2,16,5);ctx.fillStyle='#222';ctx.fillRect(22,-2,8,3);ctx.fillStyle='#444';ctx.fillRect(12,3,7,3);ctx.fillStyle='#555';ctx.fillRect(11,-3,4,2);}
  if(shooting&&pl.fireTimer<3){const fc=pl.cannonTimer>0?'rgba(255,130,0,.95)':'rgba(255,230,80,.95)';ctx.fillStyle=fc;ctx.beginPath();ctx.arc(pl.cannonTimer>0?32:30,0,pl.cannonTimer>0?7:5,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(255,255,200,.4)';ctx.beginPath();ctx.arc(pl.cannonTimer>0?32:30,0,pl.cannonTimer>0?12:8,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#1a2e1a';ctx.beginPath();ctx.arc(0,-8,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#243a24';ctx.beginPath();ctx.arc(0,-8,6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=pl.shieldTimer>0?'rgba(0,200,255,.7)':pl.speedTimer>0?'rgba(255,238,0,.6)':'rgba(80,200,255,.55)';ctx.beginPath();ctx.ellipse(0,-8,5,2.5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(200,240,255,.3)';ctx.beginPath();ctx.ellipse(-1.5,-8.8,2,1,-.2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#1a2e1a';ctx.fillRect(-8,-9,16,3);
  ctx.restore();
}

function render(ctx,S,inp){
  ctx.fillStyle='#0e0e0e';ctx.fillRect(0,0,GW,GH);
  ctx.strokeStyle='#161616';ctx.lineWidth=1;
  for(let x=0;x<=GW;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,GH);ctx.stroke();}
  for(let y=0;y<=GH;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(GW,y);ctx.stroke();}
  if(S.waveMsg.text&&S.waveMsg.text.includes('NUKE')&&S.waveMsg.timer>160){const a=(S.waveMsg.timer-160)/20;ctx.fillStyle=`rgba(255,100,0,${a*.45})`;ctx.fillRect(0,0,GW,GH);}
  for(const d of S.decals){ctx.beginPath();ctx.arc(d.x,d.y,d.r,0,Math.PI*2);ctx.fillStyle=`rgba(110,0,0,${d.a})`;ctx.fill();}
  for(const o of OBSTACLES){ctx.fillStyle='rgba(0,0,0,.5)';ctx.fillRect(o.x+5,o.y+5,o.w,o.h);ctx.fillStyle='#202020';ctx.fillRect(o.x,o.y,o.w,o.h);ctx.fillStyle='#2a2a26';ctx.fillRect(o.x,o.y,o.w,5);ctx.fillRect(o.x,o.y,5,o.h);ctx.strokeStyle='#333330';ctx.lineWidth=1;ctx.strokeRect(o.x,o.y,o.w,o.h);}
  for(const pk of S.pickups){const pulse=Math.sin(pk.pulse)*5,pc=pk.type==='ammo'?'#ffcc00':'#00ff88';ctx.save();ctx.translate(pk.x,pk.y);ctx.beginPath();ctx.arc(0,0,pk.r+pulse,0,Math.PI*2);ctx.fillStyle=pk.type==='ammo'?'rgba(255,204,0,.14)':'rgba(0,255,136,.14)';ctx.fill();ctx.strokeStyle=pc;ctx.lineWidth=2;ctx.stroke();ctx.font='bold 14px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=pc;ctx.fillText(pk.type==='ammo'?'A':'H',0,0);ctx.restore();}
  for(const pu of S.powerups)drawPowerup(ctx,pu);
  for(const pt of S.particles){const a=pt.life/pt.maxLife;ctx.beginPath();ctx.arc(pt.x,pt.y,pt.size*a,0,Math.PI*2);ctx.fillStyle=pt.col;ctx.globalAlpha=a*.9;ctx.fill();ctx.globalAlpha=1;}
  for(const e of S.enemies)drawEnemy(ctx,e);
  for(const b of S.bullets){if(b.trail.length>1){ctx.beginPath();ctx.moveTo(b.trail[0].x,b.trail[0].y);for(const t of b.trail)ctx.lineTo(t.x,t.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=b.fromPlayer?(b.boosted?'rgba(255,120,0,.6)':'rgba(255,220,50,.45)'):(b.col||'rgba(255,140,0,.45)');ctx.lineWidth=b.boosted?3.5:2;ctx.stroke();}const br=b.boosted?5.5:(b.fromPlayer?4:3);ctx.beginPath();ctx.arc(b.x,b.y,br,0,Math.PI*2);ctx.fillStyle=b.col||(b.fromPlayer?'#ffe033':'#ff9900');ctx.fill();ctx.beginPath();ctx.arc(b.x,b.y,br*2,0,Math.PI*2);ctx.fillStyle=b.boosted?'rgba(255,100,0,.25)':'rgba(255,220,50,.18)';ctx.fill();}
  drawPlayer(ctx,S.player,inp.shooting);
  const pl=S.player;
  if(pl.damaged>0&&pl.shieldTimer<=0){const g=ctx.createRadialGradient(GW/2,GH/2,GH*.25,GW/2,GH/2,GH*.75);g.addColorStop(0,'rgba(255,0,0,0)');g.addColorStop(1,`rgba(255,0,0,${(pl.damaged/18)*.4})`);ctx.fillStyle=g;ctx.fillRect(0,0,GW,GH);}
  // Kill / power-up feed
  ctx.textAlign='right';ctx.textBaseline='middle';
  for(let i=0;i<S.killFeed.length;i++){const kf=S.killFeed[i],a=Math.min(1,kf.timer/50);ctx.globalAlpha=a;if(kf.isPowerup){ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(GW-222,74+i*22-8,215,20);ctx.font='bold 11px monospace';ctx.fillStyle=kf.col||'#fff';}else{ctx.font='bold 10px monospace';ctx.fillStyle='#ff6644';}ctx.fillText(kf.text,GW-14,74+i*22+2);ctx.globalAlpha=1;}
  // Crosshair
  const {mx,my,shooting:sh}=inp,spread=pl.reloading?22:(sh?9:4);
  ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(mx-spread-8,my);ctx.lineTo(mx-spread,my);ctx.moveTo(mx+spread,my);ctx.lineTo(mx+spread+8,my);ctx.moveTo(mx,my-spread-8);ctx.lineTo(mx,my-spread);ctx.moveTo(mx,my+spread);ctx.lineTo(mx,my+spread+8);ctx.stroke();
  ctx.beginPath();ctx.arc(mx,my,2.5,0,Math.PI*2);ctx.fillStyle='rgba(255,50,50,.9)';ctx.fill();
  if(pl.cannonTimer>0){ctx.beginPath();ctx.arc(mx,my,10,0,Math.PI*2);ctx.strokeStyle='rgba(255,100,0,.5)';ctx.lineWidth=1.5;ctx.stroke();}
  // Wave msg
  if(S.waveMsg.timer>0){ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 48px Orbitron,monospace';ctx.shadowColor=S.waveMsg.text.includes('NUKE')?'#ff6600':'#ff2200';ctx.shadowBlur=50;ctx.fillStyle=S.waveMsg.text.includes('NUKE')?'#ff8800':'rgba(255,34,0,.9)';ctx.fillText(S.waveMsg.text,GW/2,GH/2-16);ctx.shadowBlur=0;ctx.font='12px monospace';ctx.fillStyle='#ff6644';ctx.fillText(S.waveMsg.text.includes('CLEAR')?'NEXT WAVE INCOMING…':S.waveMsg.text.includes('NUKE')?'ALL ENEMIES OBLITERATED':'ELIMINATE ALL HOSTILES',GW/2,GH/2+18);}
}

export default function BloodstrikeGame(){
  const canvasRef=useRef(null),stateRef=useRef(null),inpRef=useRef({keys:{},mx:GW/2,my:GH/2,shooting:false}),rafRef=useRef(null);
  const [screen,setScreen]=useState('menu');
  const [hud,setHud]=useState({health:100,ammo:MAX_AMMO,reserve:MAX_RESERVE,score:0,kills:0,wave:1,reloading:false,shieldTimer:0,cannonTimer:0,speedTimer:0,rapidTimer:0});
  const [final,setFinal]=useState({score:0,kills:0,wave:1});
  const startGame=useCallback(()=>{const S=createState();stateRef.current=S;startWave(S,1);setScreen('playing');},[]);

  useEffect(()=>{
    if(screen!=='playing')return;
    const canvas=canvasRef.current,ctx=canvas.getContext('2d');let alive=true;
    function loop(){if(!alive)return;const S=stateRef.current,inp=inpRef.current;update(S,inp);render(ctx,S,inp);const p=S.player;setHud({health:p.health,ammo:p.ammo,reserve:p.reserveAmmo,score:S.score,kills:S.kills,wave:S.wave,reloading:p.reloading,shieldTimer:p.shieldTimer,cannonTimer:p.cannonTimer,speedTimer:p.speedTimer,rapidTimer:p.rapidTimer});if(p.health<=0){alive=false;setFinal({score:S.score,kills:S.kills,wave:S.wave});setScreen('over');return;}rafRef.current=requestAnimationFrame(loop);}
    rafRef.current=requestAnimationFrame(loop);return()=>{alive=false;cancelAnimationFrame(rafRef.current);};
  },[screen]);

  useEffect(()=>{
    const inp=inpRef.current;
    const onKD=e=>{inp.keys[e.key.toLowerCase()]=true;if('wasdre'.includes(e.key.toLowerCase()))e.preventDefault();};
    const onKU=e=>{inp.keys[e.key.toLowerCase()]=false;};
    const onMU=()=>{inp.shooting=false;};
    window.addEventListener('keydown',onKD);window.addEventListener('keyup',onKU);window.addEventListener('mouseup',onMU);
    return()=>{window.removeEventListener('keydown',onKD);window.removeEventListener('keyup',onKU);window.removeEventListener('mouseup',onMU);};
  },[]);

  const onMM=useCallback(e=>{const c=canvasRef.current;if(!c)return;const r=c.getBoundingClientRect();inpRef.current.mx=(e.clientX-r.left)*(GW/r.width);inpRef.current.my=(e.clientY-r.top)*(GH/r.height);},[]);
  const onMD=useCallback(e=>{if(e.button===0)inpRef.current.shooting=true;},[]);
  const onMU2=useCallback(e=>{if(e.button===0)inpRef.current.shooting=false;},[]);

  const hpPct=hud.health/100,hpCol=hpPct>.5?'#2ecc71':hpPct>.25?'#f39c12':'#e74c3c';
  const activePowers=[
    hud.shieldTimer>0&&{key:'shield',def:POWERUP_DEFS.shield,timer:hud.shieldTimer,max:POWERUP_DEFS.shield.duration},
    hud.cannonTimer>0&&{key:'cannon',def:POWERUP_DEFS.cannon,timer:hud.cannonTimer,max:POWERUP_DEFS.cannon.duration},
    hud.speedTimer>0&&{key:'speed', def:POWERUP_DEFS.speed, timer:hud.speedTimer, max:POWERUP_DEFS.speed.duration},
    hud.rapidTimer>0&&{key:'rapid', def:POWERUP_DEFS.rapidfire,timer:hud.rapidTimer,max:POWERUP_DEFS.rapidfire.duration},
  ].filter(Boolean);

  const Btn=({onClick,children})=>(<button onClick={onClick} style={{background:'#ff2200',color:'#fff',border:'none',padding:'16px 70px',fontFamily:'Orbitron,sans-serif',fontSize:16,fontWeight:700,letterSpacing:6,cursor:'pointer',boxShadow:'0 0 40px rgba(255,34,0,.5)'}} onMouseEnter={e=>{e.target.style.background='#fff';e.target.style.color='#ff2200';}} onMouseLeave={e=>{e.target.style.background='#ff2200';e.target.style.color='#fff';}}>{children}</button>);

  return(
    <div style={{background:'#050505',width:'100%',height:'100vh',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:"'Share Tech Mono',monospace",overflow:'hidden'}}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&display=swap');@keyframes blink{0%,100%{opacity:1}50%{opacity:.1}}@keyframes puPop{0%{transform:scale(0);opacity:0}60%{transform:scale(1.15)}100%{transform:scale(1);opacity:1}}`}</style>
      <div style={{position:'relative',width:GW,height:GH,maxWidth:'100%',maxHeight:'100%'}}>
        <canvas ref={canvasRef} width={GW} height={GH} style={{display:'block',cursor:'none',border:'1px solid rgba(255,34,0,.18)',boxShadow:'0 0 80px rgba(255,34,0,.08)'}} onMouseMove={onMM} onMouseDown={onMD} onMouseUp={onMU2}/>
        {screen==='playing'&&<>
          <div style={{position:'absolute',top:12,left:12,right:12,display:'flex',justifyContent:'space-between',pointerEvents:'none'}}>
            {[['SCORE',hud.score.toLocaleString(),'#ff2200'],['WAVE',hud.wave,'#ffcc00'],['KILLS',hud.kills,'#00ffcc']].map(([l,v,c])=>(
              <div key={l} style={{background:'rgba(0,0,0,.82)',border:'1px solid rgba(255,255,255,.06)',padding:'8px 20px',borderTop:`2px solid ${c}`}}>
                <div style={{fontSize:8,color:'#444',letterSpacing:4,marginBottom:2}}>{l}</div>
                <div style={{fontFamily:'Orbitron,sans-serif',fontSize:24,fontWeight:900,color:c,lineHeight:1}}>{v}</div>
              </div>
            ))}
          </div>
          <div style={{position:'absolute',bottom:14,left:14,width:220,pointerEvents:'none',background:'rgba(0,0,0,.8)',border:`1px solid rgba(255,34,0,.15)`,borderLeft:`3px solid ${hpCol}`,padding:'10px 14px'}}>
            <div style={{fontSize:8,color:'#444',letterSpacing:3,marginBottom:5}}>HEALTH</div>
            <div style={{height:7,background:'#110000',overflow:'hidden',marginBottom:4}}><div style={{height:'100%',width:`${hud.health}%`,background:`linear-gradient(90deg,${hpCol},${hpCol}bb)`,transition:'width .1s',boxShadow:`0 0 8px ${hpCol}`}}/></div>
            <div style={{fontFamily:'Orbitron,sans-serif',fontSize:11,fontWeight:700,color:hpCol}}>{hud.health} / 100</div>
          </div>
          <div style={{position:'absolute',bottom:14,right:14,textAlign:'right',pointerEvents:'none',background:'rgba(0,0,0,.8)',border:'1px solid rgba(255,204,0,.15)',borderRight:'3px solid #ffcc00',padding:'10px 14px'}}>
            <div style={{fontSize:8,color:'#444',letterSpacing:3,marginBottom:2}}>AMMO</div>
            <div style={{fontFamily:'Orbitron,sans-serif',fontSize:42,fontWeight:900,lineHeight:1,color:hud.ammo>5?'#ffcc00':'#e74c3c'}}>{hud.ammo}</div>
            <div style={{fontSize:11,color:'#444',marginTop:2}}>/ {hud.reserve} reserve</div>
            {hud.reloading&&<div style={{fontFamily:'Orbitron,sans-serif',fontSize:9,color:'#ff2200',letterSpacing:2,animation:'blink .35s infinite',marginTop:3}}>⟳ RELOADING</div>}
          </div>
          {/* Active power-ups bar */}
          {activePowers.length>0&&(
            <div style={{position:'absolute',bottom:80,left:'50%',transform:'translateX(-50%)',display:'flex',gap:10,pointerEvents:'none'}}>
              {activePowers.map(({key,def,timer,max})=>(
                <div key={key} style={{background:'rgba(0,0,0,.88)',border:`1px solid ${def.col}`,padding:'6px 14px',minWidth:110,animation:'puPop .3s ease-out'}}>
                  <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:4}}><span style={{fontSize:16}}>{def.icon}</span><span style={{fontFamily:'Orbitron,sans-serif',fontSize:9,color:def.col,fontWeight:700,letterSpacing:1}}>{def.label}</span></div>
                  <div style={{height:4,background:'#111',border:`1px solid ${def.col}33`}}><div style={{height:'100%',width:`${(timer/max)*100}%`,background:def.col,boxShadow:`0 0 6px ${def.col}`,transition:'width .08s'}}/></div>
                  <div style={{fontSize:8,color:'#555',marginTop:3,textAlign:'right'}}>{Math.ceil(timer/60)}s</div>
                </div>
              ))}
            </div>
          )}
          <div style={{position:'absolute',bottom:14,left:'50%',transform:'translateX(-50%)',fontSize:9,color:'#222',letterSpacing:2,pointerEvents:'none',whiteSpace:'nowrap'}}>WASD · MOVE &nbsp;|&nbsp; MOUSE · AIM &nbsp;|&nbsp; HOLD LMB · FIRE &nbsp;|&nbsp; R · RELOAD</div>
        </>}
        {screen==='menu'&&(
          <div style={{position:'absolute',inset:0,background:'rgba(0,0,0,.95)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',fontFamily:'Orbitron,sans-serif'}}>
            <div style={{fontSize:58,fontWeight:900,color:'#ff2200',textShadow:'0 0 80px #ff2200',letterSpacing:10,marginBottom:4,textAlign:'center'}}>BLOODSTRIKE</div>
            <div style={{fontSize:11,letterSpacing:8,color:'#ff6644',marginBottom:30}}>ZERO HOUR</div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px 44px',border:'1px solid rgba(255,34,0,.14)',padding:'18px 40px',marginBottom:24,background:'rgba(255,34,0,.03)'}}>
              {[['W A S D','MOVE'],['MOUSE','AIM'],['HOLD LMB','FIRE'],['R','RELOAD']].map(([k,v])=>(
                <div key={k} style={{marginBottom:4}}><div style={{fontSize:13,color:'#ffcc00'}}>{k}</div><div style={{fontSize:9,color:'#444',letterSpacing:2}}>{v}</div></div>
              ))}
            </div>
            <div style={{fontSize:9,color:'#444',letterSpacing:3,marginBottom:12}}>POWER-UPS — PICK UP TO ACTIVATE</div>
            <div style={{display:'flex',gap:10,marginBottom:28,flexWrap:'wrap',justifyContent:'center'}}>
              {PU_TYPES.map(t=>{const d=POWERUP_DEFS[t];return(
                <div key={t} style={{background:'rgba(0,0,0,.7)',border:`1px solid ${d.col}55`,padding:'8px 12px',textAlign:'center',minWidth:88}}>
                  <div style={{fontSize:22,marginBottom:3}}>{d.icon}</div>
                  <div style={{fontFamily:'Orbitron,sans-serif',fontSize:7,color:d.col,letterSpacing:1,marginBottom:2}}>{d.label}</div>
                  <div style={{fontSize:7,color:'#444'}}>{d.desc}</div>
                </div>
              );})}
            </div>
            <Btn onClick={startGame}>▶ DEPLOY</Btn>
          </div>
        )}
        {screen==='over'&&(
          <div style={{position:'absolute',inset:0,background:'rgba(0,0,0,.95)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',fontFamily:'Orbitron,sans-serif'}}>
            <div style={{fontSize:54,fontWeight:900,color:'#e74c3c',textShadow:'0 0 60px #e74c3c',letterSpacing:8,marginBottom:5}}>ELIMINATED</div>
            <div style={{fontSize:10,letterSpacing:6,color:'#555',marginBottom:40}}>OPERATOR DOWN</div>
            <div style={{border:'1px solid rgba(255,34,0,.16)',padding:'28px 64px',marginBottom:32,background:'rgba(255,34,0,.03)',minWidth:300}}>
              {[['FINAL SCORE',final.score.toLocaleString(),'#ff2200'],['WAVES SURVIVED',final.wave,'#ffcc00'],['TOTAL KILLS',final.kills,'#00ffcc']].map(([l,v,c])=>(
                <div key={l} style={{display:'flex',justifyContent:'space-between',gap:60,marginBottom:14,fontSize:13,borderBottom:'1px solid rgba(255,34,0,.07)',paddingBottom:14}}><span style={{color:'#444'}}>{l}</span><span style={{color:c,fontWeight:700}}>{v}</span></div>
              ))}
            </div>
            <Btn onClick={startGame}>▶ REDEPLOY</Btn>
          </div>
        )}
      </div>
    </div>
  );
}
