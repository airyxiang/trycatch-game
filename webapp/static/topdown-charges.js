"use strict";

// Both optional objectives use the simulation clock. A second installation
// joins the first deadline, even if the VIP has already been killed.
window.createVillaCharges = function(world, state, player, tactics, radio, settings, detonate) {
  const duration = 300, installTime = 4, blastRadius = 75;
  const {pass, helicopter} = world;
  const tail=world.tailRoute.at(-1);
  const atTail=(x,y)=>Math.hypot(x-tail.x,y-tail.y)<=9;
  const bridge = {name:"公路桥"};
  const aircraft = {name:"私人直升机"};
  const sites = [bridge, aircraft];
  const gold = "#ffd077", red = "#ff806b", green = "#81ebc7";
  let job = null, remoteStart = null, deadline = null, expired = false, warned = false;
  tactics.count.c4 = 2;

  function remaining() {
    return deadline === null ? null : Math.min(duration,Math.max(0,deadline-state.time));
  }
  function clock(seconds) {
    const t = Math.ceil(seconds-1e-8);
    return String(Math.floor(t/60)).padStart(2,"0")+":"+String(t%60).padStart(2,"0");
  }
  function unavailable(site) {
    return site === bridge ? pass.destroyed : helicopter.destroyed || helicopter.cleared;
  }
  function distance(site) {
    if (!site.charge || unavailable(site)) return Infinity;
    return Math.hypot(player.x-site.charge.x,player.y-site.charge.y);
  }
  function inRange(site) {
    return distance(site)<=settings().c4Range;
  }
  function remote() {
    if (job || remoteStart!==null || expired) return;
    if (!sites.some(inRange)) {
      tactics.notice(sites.some(s=>distance(s)<Infinity) ? "超出 C4 遥控范围" : "没有可引爆的 C4");
      return;
    }
    remoteStart=state.time;
  }
  function cancelRemote() {
    remoteStart=null;
  }
  function fire(targets,manual) {
    // Snapshot the targets before a blast can move or down the operator.
    cancelRemote();
    for (const site of targets) {
      const {x,y}=site.charge;
      site.charge=null;
      site.fired=true;
      detonate(x,y,site===bridge,blastRadius);
    }
    if (targets.length) tactics.notice(targets.map(s=>s.name).join("、")+" 已引爆", 2);
    if (targets.length) radio.send("command",targets.map(s=>s.name).join("、")+
      (manual?" C4 已遥控引爆。":" C4 已引爆。"));
  }
  function nearby() {
    if (Math.abs(player.x-pass.x)<pass.width/2 && Math.abs(player.y-pass.y)<=56) return bridge;
    const h = helicopter;
    const dx = Math.max(h.x-player.x,0,player.x-h.x-h.w);
    const dy = Math.max(h.y-player.y,0,player.y-h.y-h.h);
    return Math.hypot(dx,dy)<=18 || atTail(player.x,player.y) ? aircraft : null;
  }
  function begin() {
    const site = nearby();
    if (job || remoteStart!==null) return;
    if (expired) return tactics.notice("同步引爆已结束");
    if (!site) return tactics.notice("请靠近公路桥或直升机");
    if (unavailable(site)) return tactics.notice(site===bridge?"公路已中断":"直升机已不可用");
    if (site.charge) return tactics.notice("此处已安装 C4");
    if (deadline !== null && remaining()+1e-8 < installTime) return tactics.notice("安装时间不足");
    job = {site, start:state.time, x:player.x, y:player.y};
    return true;
  }
  function interrupt() {
    cancelRemote();
    if (!job) return;
    job = null;
    tactics.notice("安装中断");
  }
  function install() {
    const {site,x,y,start} = job;
    job = null;
    if (site === bridge) {
      site.charge = {x:pass.x, y};
    } else if (atTail(x,y)) {
      site.charge={x:tail.x+6,y:tail.y};
    } else {
      // Place the effect just outside the solid hull so its own collider
      // does not occlude the entire blast or hide the mounted sprite.
      const h = helicopter;
      const u = Math.max(h.x,Math.min(x,h.x+h.w));
      const v = Math.max(h.y,Math.min(y,h.y+h.h));
      const scale = 2/Math.max(1,Math.hypot(x-u,y-v));
      site.charge = {x:u+(x-u)*scale,y:v+(y-v)*scale};
    }
    tactics.count.c4--;
    const first = deadline === null;
    if (first) deadline = start+installTime+duration;
    radio.send("command",site.name+" C4 已安装。"+(first?"开始倒计时 ":"已同步，剩余 ")+clock(remaining())+"。");
  }
  function tick(holding,transmitting=false) {
    if (expired) return;
    if (unavailable(aircraft)) aircraft.charge = null;
    if (job) {
      if (!holding || unavailable(job.site) || nearby() !== job.site ||
          Math.hypot(player.x-job.x,player.y-job.y)>1) interrupt();
      else if (state.time+1e-8 >= job.start+installTime) install();
    }
    if (deadline === null) return;
    const left = remaining();
    if (left <= 1e-8) {
      expired = true;
      job = null;
      fire(sites.filter(s=>s.charge && !unavailable(s)),false);
      return;
    }
    if (remoteStart!==null) {
      if (!transmitting || player.down || player.aid || player.melee) cancelRemote();
      else if (!sites.some(inRange)) {
        cancelRemote();
        tactics.notice("遥控信号中断");
      } else if (state.time-remoteStart+1e-8>=settings().c4Hold) {
        fire(sites.filter(inRange),true);
      }
    }
    if (!warned && left<=60+1e-8 && sites.some(s=>!unavailable(s))) {
      warned = true;
      radio.send("urgent",sites.some(s=>s.charge) ? "C4 距引爆还有 1 分钟。请离开爆炸区域。" : "C4 安装还剩 1 分钟。");
    }
  }

  function drawWorld(c,cx,cy) {
    for (const site of sites) {
      if (!site.charge || unavailable(site)) continue;
      const x = Math.round(site.charge.x-cx), y = Math.round(site.charge.y-cy);
      c.fillStyle="#14232b";c.fillRect(x-5,y-3,10,7);
      c.fillStyle="#a29968";c.fillRect(x-4,y-2,8,4);
      c.fillStyle="#344045";c.fillRect(x-2,y-2,4,4);
      c.fillStyle=state.time%(remaining()<=10?.3:1)<.17?"#ff6548":"#702a24";
      c.fillRect(x-1,y-1,2,2);
    }
  }

  function objectives() {
    const left = remaining();
    return {
      timer: sites.every(unavailable) || left === null ? "" : clock(left),
      rows: sites.map(site => {
        const done = site === bridge ? pass.destroyed : helicopter.destroyed;
        const d = distance(site);
        const status = done ? "已摧毁" : unavailable(site) ? "已离场" : expired ? "已超时" :
          job?.site === site ? "安装中" : !isFinite(d) ? "未安装" :
          Math.ceil(d)+" px · "+(!inRange(site) ? "超距" : d<blastRadius ? "危险" : "可引爆");
        return {name:site.name, status, done, armed: isFinite(d)};
      })
    };
  }

  function hud(c,width,height,siege,top=6) {
    const left=remaining(), near=nearby();
    const urgent=left!==null && !expired && left<=10;
    c.save();
    c.textBaseline="middle";
    function label(text,x,y,ink,right=false,font="bold 8px sans-serif") {
      c.textAlign=right?"right":"left";
      c.fillStyle=ink;c.font=font;c.fillText(text,x,y);
    }
    const x=width-116;
    const {c4Hold}=settings();
    let nextY=top;
    if (urgent && !sites.every(unavailable)) {
      c.fillStyle="#30171af5";c.fillRect(x,nextY,110,16);
      label("C4 倒计时",x+6,nextY+8,red);
      label(clock(left),x+104,nextY+8,red,true,"bold 10px monospace");
      nextY+=18;
    }
    const linked = sites.filter(inRange).length;
    if (linked) {
      const danger = sites.some(site=>inRange(site) && distance(site)<blastRadius);
      const pressing=remoteStart!==null;
      const progress=pressing?Math.min(1,(state.time-remoteStart)/c4Hold):0;
      const color=danger?red:green;
      c.fillStyle=danger?"#30171af5":"#07131ff2";c.fillRect(x,nextY,110,17);
      c.fillStyle=color;c.fillRect(x,nextY,2,17);
      const action=pressing?"引爆中 "+Math.floor(progress*100)+"%":"长按 G "+c4Hold+"s";
      label(action,x+6,nextY+8,color);
      label((danger?"危险":"引爆")+" ×"+linked,x+104,nextY+8,color,true);
      if (pressing) c.fillRect(x,nextY+15,110*progress,2);
      nextY+=19;
    }
    if (siege) {
      c.fillStyle="#260f16ef";c.fillRect(x,nextY,110,16);
      c.fillStyle=red;c.fillRect(x,nextY,2,16);
      label(siege,x+6,nextY+8,red);
      nextY+=18;
    }

    if (near && !unavailable(near) && !near.charge && !expired && !player.down && !player.aid) {
      const progress=job?Math.min(1,(state.time-job.start)/installTime):0;
      const tooLate=!job && left!==null && left+1e-8<installTime;
      const y=nextY,u=width-158;
      c.fillStyle="#07131ff2";c.fillRect(u,y,152,28);
      label(job?"正在安装 C4":tooLate?"安装时间不足":atTail(player.x,player.y)?"机尾 · 按住 6 安装 C4":"按住 6 安装 C4",u+6,y+8,gold);
      label(job?Math.floor(progress*100)+"%":installTime+" 秒",u+146,y+8,gold,true);
      const last=near===aircraft ? pass.destroyed || bridge.charge : helicopter.destroyed || aircraft.charge;
      const fuse=left===null?"5 分钟":"同步";
      label(fuse+"引爆 · "+(last?"仅剩雪橇撤离":near===aircraft?"仅剩公路撤离":"仅剩机场撤离"),
        u+6,y+19,last?red:"#d8e4eb");
      c.fillStyle="#455360";c.fillRect(u,y+26,152,2);
      c.fillStyle=gold;c.fillRect(u,y+26,152*progress,2);
      nextY+=31;
    }
    c.restore();
    return nextY;
  }
  return {begin,interrupt,remote,cancelRemote,tick,drawWorld,hud,objectives,bridge,aircraft,
    get installing(){return !!job;}, get mounting(){return job?.site===aircraft;}, get remaining(){return remaining();}};
};
