"use strict";

// Perception owns targeting. The estate reacts only to delivered reports,
// audible incidents and the existing mission alarms.
window.createPortAlert = function createPortAlert(settings, state) {
  const villa = window.operationMap === "villa";
  const labels = ["巡逻", "警觉", "搜索", "高度警戒", villa ? "全面警报" : "全面围攻"];
  const colors = ["#80e0c1", "#f3d675", "#ffa34f", "#ff6955", "#ff475e"];
  const events = {
    server: ["alertServer", "警报"],
    gun: ["alertGun", "枪声"], blast: ["alertBlast", "爆炸"],
    safe_pickup: ["alertFile", "文件"], spot: ["alertSpot", villa ? "报信" : "暴露"],
  };
  let score = 0, level = 0, quiet = 0, unseen = Infinity;
  let reason = "", notice = 0;
  let interval = settings.interval;
  let locked = false, flashUntil = 0;
  const calls = [], incidentRadius = 180;
  const sightings = new Map();
  let volley = 0, volleyGain = 0;

  function refresh() {
    if (locked) return;
    const nextLevel = Math.min(villa ? 4 : 3, Math.floor(score / settings.alertStep));
    if (nextLevel > level) flashUntil = state.time + .38;
    level = nextLevel;
    if (villa) return;
    const next = settings.interval * (1 - level * settings.alertFaster / 100);
    // Preserve the fraction of the pending reinforcement when crossing a threshold.
    if (next !== interval) state.spawnT *= next / interval;
    interval = next;
  }

  function configure(next) {
    settings = next;
    if (locked) return;
    if (!settings.alertEnabled) {
      score = quiet = notice = 0;
      unseen = Infinity;
      calls.length = 0;
      volley = volleyGain = 0;
    }
    refresh();
  }

  function signal(kind, scale = 1) {
    const event = events[kind];
    if (!event || !settings.alertEnabled || locked) return;
    let gain = settings[event[0]] * scale;
    // A volley is one incident, even if the squad fires back together.
    // A louder follow-up only adds the difference from a suppressed shot.
    if (villa && kind === "gun") {
      if (volley <= 1e-9) { volley = settings.alertVolley; volleyGain = 0; }
      const extra = Math.max(0, gain - volleyGain);
      volleyGain += extra;
      gain = extra;
    }
    if (!gain) return;
    score = Math.min(100, score + gain);
    quiet = 0;
    reason = event[1];
    notice = 1.4;
    refresh();
  }

  // Local combat starts immediately. Only a surviving sender can turn a
  // confirmed sighting into a report to the estate. Never store a live target.
  function contact(guard, target) {
    if (settings.alertEnabled) sightings.set(guard, {x:target.x, y:target.y, id:target.id ?? "player"});
  }

  function transmit(dt, player, radio, deliver) {
    const able = e => e.hp > 0 && !e.down && !e.stagger && !e.flashT &&
      !(player.melee?.grab && player.melee.target === e);
    for (let i=calls.length-1; i>=0; i--) {
      const call=calls[i];
      if (call.sent) {
        call.quiet += dt;
        if (call.quiet >= settings.alertRearm) calls.splice(i,1);
      } else if (!able(call.sender) || !state.enemies.includes(call.sender)) {
        calls.splice(i,1);
        reason="已中断";
        notice=1.4;
        radio.send("alert","敌方报信已中断。");
      } else call.elapsed+=dt;
    }
    let seen=false;
    for (const [e,p] of sightings) {
      if (!able(e)) continue;
      const call=calls.find(a=>a.sender===e) ??
        calls.find(a=>Math.hypot(p.x-a.point.x,p.y-a.point.y)<=incidentRadius);
      if (!call) {
        calls.push({sender:e,point:p,elapsed:0,quiet:0,sent:false});
      } else if (call.sent) {
        call.quiet=0;
        call.point=p;
        seen=true;
      } else if (call.sender===e) call.point=p;
    }
    sightings.clear();
    for (const call of calls) {
      if (call.sent) continue;
      if (call.elapsed+1e-9 < settings.alertTransmit) continue;
      call.sent=true;
      call.sender=null;
      signal("spot");
      deliver(call.point);
      radio.send("alert","守卫已向庄园报告接敌位置。");
    }
    return seen;
  }

  function tick(dt, seen, minimumLevel = 0) {
    if (!settings.alertEnabled || locked) return;
    if (villa) volley=Math.max(0,volley-dt);
    notice = Math.max(0, notice - dt);
    if (seen) {
      // Multiple guards and brief flickers at a cover edge count as one contact.
      if (!villa && unseen >= settings.alertRearm) signal("spot");
      unseen = quiet = 0;
      score = Math.min(100, score + settings.alertContact * dt);
    } else {
      unseen += dt;
      quiet += dt;
      const elapsed = Math.min(dt, Math.max(0, quiet - settings.alertDelay));
      score = Math.max(0, score - settings.alertDecay * elapsed);
    }
    if (villa) score = Math.max(score, minimumLevel * settings.alertStep);
    refresh();
  }

  function lockdown() {
    locked = true;
    level = 4;
    score = 100;
    notice = 0;
  }

  function draw(c, width) {
    if (!settings.alertEnabled) return;
    const pending = calls.some(a=>!a.sent);
    const idle = !score && !pending && !notice && unseen !== 0;
    const w = idle ? 78 : 116, h = idle ? 21 : 27;
    const color = pending ? "#ffd170" : colors[level];
    const pulse = .5 + .5*Math.sin(state.time*(level===2 ? 3 : 9));
    c.save();
    c.translate(6,settings.fps ? 25 : 6);
    c.globalAlpha = idle ? .77 : 1;
    c.beginPath();
    c.moveTo(6,0); c.lineTo(w,0); c.lineTo(w,h-6); c.lineTo(w-6,h);
    c.lineTo(0,h); c.lineTo(0,6); c.closePath();
    c.fillStyle="#0a191aef"; c.fill();
    c.lineWidth=.65;
    c.strokeStyle = level===4 || pending ? color : "#73857d";
    c.stroke();
    c.save();
    c.clip();
    c.fillStyle=color;
    c.globalAlpha = state.time<flashUntil ? .26 : level===4 ? .09 + .08*pulse : .045;
    c.fillRect(0,0,w,h);
    c.restore();
    c.fillStyle = c.strokeStyle = color;
    c.fillRect(8,0,16,1);
    c.lineWidth=1;
    c.save();
    c.translate(11,idle?8:10);
    if (level>=3 || pending) c.globalAlpha=.55+.45*pulse;
    if (locked) {
      c.beginPath(); c.arc(0,-1,2.6,Math.PI,2*Math.PI); c.stroke();
      c.fillRect(-4,-1,8,6); c.fillStyle="#10191a"; c.fillRect(-.7,1,1.4,2);
    } else {
      c.fillRect(-.75,-3,1.5,5); c.fillRect(-.75,3,1.5,1.5);
      for (const sign of [-1,1]) {
        c.beginPath(); c.arc(0,0,5,sign*1.57+.77,sign*1.57+2.37); c.stroke();
      }
    }
    c.restore();
    c.textAlign="left"; c.textBaseline="middle";
    c.font="bold 8px monospace";
    const y=idle ? 9 : 10;
    c.fillText("LV.0"+level,20,y);
    c.font="bold 8px sans-serif";
    const label = locked && villa ? "最高警戒" : pending && !level ? "接敌" : labels[level];
    c.fillStyle="#e0ede4"; c.fillText(label,48,y);
    if (!idle) {
      const status = locked ? "锁定" : pending ? "报信中" : notice>0 ? reason : unseen===0 ? "接触" :
        score && quiet>settings.alertDelay && settings.alertDecay ? "↓消退" : "";
      c.textAlign="right"; c.fillStyle=color;
      c.font="bold 7px sans-serif"; c.fillText(status,96,y,15);
      c.font="bold 8px monospace"; c.fillText(String(Math.floor(score)),112,y);
    }
    const track=w-14, top=idle?15:18, depth=idle?2:5;
    const step=track/20;
    c.save();
    c.translate(6,top);
    c.transform(1,0,-.24,1,1,0);
    for (let i=0;i<20;i++) {
      c.fillStyle="#3b504e";
      c.fillRect(i*step,0,step-.85,depth);
      c.fillStyle=color;
      c.globalAlpha=level===2 ? .76+.24*pulse : 1;
      c.fillRect(i*step,0,(step-.85)*Math.max(0,Math.min(1,score/5-i)),depth);
    }
    c.fillStyle="#c6d4ca";
    for (let n=1;n<=(villa?4:3);n++) {
      const x=track*settings.alertStep*n/100;
      c.fillRect(x-.6,-1, .75,depth+2);
    }
    c.restore();
    c.restore();
  }

  function drawCall(c,e,x,y) {
    const call=calls.find(a=>a.sender===e);
    if (!call) return false;
    c.save();
    c.translate(x,y-10);
    c.fillStyle="#130e09f5";c.fillRect(-19,-8,38,17);
    c.fillStyle="#ffca62";
    c.fillRect(-16,-4,6,8);c.fillRect(-15,-7,1,4);
    c.fillStyle="#372719";c.fillRect(-15,-3,4,3);
    c.strokeStyle=c.fillStyle="#ffca62";c.lineWidth=1;
    for (const r of [4,6]) {
      c.beginPath();c.arc(-12,-2,r,-.78,.78);c.stroke();
    }
    c.font="bold 9px sans-serif";c.textAlign="center";c.textBaseline="middle";
    c.fillText("报信",6,-1);
    c.fillRect(-17,5,34*Math.min(1,call.elapsed/settings.alertTransmit),2);
    c.restore();
    return true;
  }

  return {
    configure, signal, tick, lockdown, draw, contact, transmit, drawCall,
    get score() { return score; },
    get level() { return level; },
    get interval() { return interval; },
    get limit() { return settings.limit ? settings.limit + level * settings.alertExtra : 0; },
    get searchTime() { return (!villa && level === 4) ? 0 : level * settings.alertSearch; },
  };
};
