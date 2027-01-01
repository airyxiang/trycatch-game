"use strict";

// A three-member team can perform one rescue at a time. Temporary duties
// overlay the original orders so their paths and engagement rules survive.
window.createPortRescue = function({ player, allies, tactics, radio, say, open, clear, die, settings }) {
  const { team, members } = allies;
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const id = a => a.id ?? "01";
  const stock = a => a === player ? tactics.count.med : a.med.kits;
  const canPay = (a,p) => stock(p) > 0 || stock(a) > 0;
  const near = (a,p) => distance(a,p) <= 19 && open(a,p);
  let job = null, retry = 0;
  const excluded = new Set();
  for (const a of team) {
    a.down = a.aid = null;
    a.revives = a.protection = a.rising = 0;
    a.risePose = null;
  }

  for (const a of members) {
    a.smokeSpent = 0;
    Object.defineProperty(a,"smokes", {
      get: () => Math.max(0,settings()["smoke"+a.id]-a.smokeSpent)
    });
  }

  function release() {
    if (!job) return;
    const { helper, patient } = job;
    if (patient.down) patient.down.progress = 0;
    helper.aid = null;
    for (const a of members) {
      a.guarding = false;
      a.followT = 0;
    }
    job = null;
  }

  function cancel() {
    if (player.down) player.down.manual = true;
    release();
  }

  function interrupt(a) {
    if (job?.helper !== a) return;
    if (a === player) return release();
    if (job.patient.down.progress) say(a,"aidInterrupted",2,4);
    job.patient.down.progress = 0;
    a.aid.treating = false;
    job.pause = .55;
  }

  function down(a,fall) {
    if (job?.helper === a || a === player) release();
    if (a.revives >= settings().reviveLimit) return false;
    a.smokeThrow = null;
    a.down = { waiting:0, left:settings().bleedTime, age:0, progress:0, fall };
    a.rising = 0;
    a.status = "倒地";
    a.stepping = a.sprinting = false;
    a.shootT = 0;
    a.vx = a.vy = 0;
    a.dodge = a.shelter = a.target = a.focus = null;
    if (a === player) {
      excluded.clear();
      retry = 0;
    }
    radio.send("urgent", (a === player ? "Pointer" : a.name) + " 重伤倒地，需立即抢救！");
    say(team.find(m => m.hp > 0), a === player ? "leaderDown" : "allyDown", 3, 0, "casualty",
      () => !!a.down, a === player ? "" : a.name + "，");
    return true;
  }

  function assign(helper,patient,path) {
    if (!patient?.down || !helper?.hp || !canPay(helper,patient)) return false;
    if (player.down && patient !== player) return false;
    release();
    job = { helper, patient, path, survey:.12, throwDelay:0, pause:0, check:0, stalled:0 };
    helper.aid = { id:id(patient), goal:null, treating:false };
    helper.sprinting = helper.stepping = false;
    if (helper !== player) {
      helper.med.duration = helper.med.elapsed = 0;
      helper.aim = helper.burst = helper.speed = 0;
      helper.shelter = helper.suppression = null;
      say(helper,"rescueOnWay",2,2,"rescueOnWay",() => job?.helper === helper);
    }
    for (const a of members) {
      if (a !== helper && a.hp && !excluded.has(a) && (!a.order || player.down)) {
        a.med.duration = a.med.elapsed = 0;
        a.guarding = true;
        say(a,"guardRescue",1,6,"guardRescue",() => a.guarding);
      }
    }
    return true;
  }

  // Pick an approach on the protected side when there is time. An aid
  // position must remain within reach through a clear gap, even in smoke.
  function approach(a,p) {
    const direct = allies.route(a,p);
    if (near(a,p)) return [];
    const threat = a.info;
    if (direct && (!threat || p.down.left < 10)) return direct;
    const angle = Math.atan2(a.y-p.y,a.x-p.x);
    for (const delta of [0,.8,-.8,1.6,-1.6,2.4,-2.4,Math.PI]) {
      const q = {x:p.x+15*Math.cos(angle+delta),y:p.y+15*Math.sin(angle+delta)};
      if (!open(q,p) || (direct && clear(threat,q))) continue;
      const path = allies.route(a,q,true);
      if (path) return path;
    }
    return direct;
  }

  function order(a,p) {
    if (!p?.down) return;
    excluded.delete(a);
    if (p === player) p.down.manual = false;
    if (!assign(a,p,approach(a,p))) radio.send("urgent","没有可用的医疗包。");
  }

  function redirect(a) {
    if (player.down) excluded.add(a);
    a.guarding = false;
    if (job?.helper === a) release();
    retry = 0;
  }

  function choose() {
    const candidates = [];
    for (const a of members) {
      if (!a.hp || excluded.has(a) || !canPay(a,player) || a.dodge) continue;
      const path = approach(a,player);
      if (!path) continue;
      let cost = (a.support ? 25 : 0) + (100-a.hp)*.6 + (a.hp <= 30 ? 50 : 0)
        + (a.order?.kind === "cover" && a.target ? 45 : 0) - (a.reload || !a.rounds ? 15 : 0);
      let prev = a;
      for (const node of path) { cost += distance(prev,node); prev = node; }
      candidates.push({a,path,cost});
    }
    candidates.sort((x,y) => x.cost-y.cost);
    if (candidates.length) assign(candidates[0].a,player,candidates[0].path);
    retry = .6;
  }

  function nearest() {
    return members.filter(a => a.down && near(player,a)).sort((a,b) => distance(a,player)-distance(b,player))[0];
  }

  function begin() {
    const p = nearest();
    if (!p) return false;
    if (!canPay(player,p)) radio.send("urgent","医疗包不足，无法抢救。");
    else assign(player,p,[]);
    return true;
  }

  function revive(a,p) {
    const payer = stock(p) ? p : a;
    if (payer === player) tactics.count.med--;
    else { payer.med.kits--; payer.med.spent++; }
    release();
    p.risePose = p.down.fall;
    p.down = null;
    p.revives++;
    p.hp = settings().reviveHp;
    p.protection = settings().reviveShield;
    p.rising = .55;
    p.hitT = 0;
    if (p.med) p.med.cooldown = settings().allyHealCooldown;
    if (p === player) excluded.clear();
    say(p,"backUp",2);
    radio.send("urgent",(p === player ? "Pointer" : p.name)+" 已获救，恢复 "+p.hp+" HP。");
  }

  function screen(a,p,risks) {
    const enemy = risks[0];
    const scale = Math.min(30,settings().smokeRadius*.55)/Math.max(1,distance(enemy,p));
    const target = risks.length === 1 ?
      {x:p.x+(enemy.x-p.x)*scale,y:p.y+(enemy.y-p.y)*scale} : p;
    for (const m of members.filter(m => m.guarding || m === a).sort((x,y) => (x === a)-(y === a))) {
      if (!m.hp || m.flashT > 0 || !m.smokes || m.dodge || m.hitT || m.reload || m.smokeThrow) continue;
      for (const point of target === p ? [p] : [target,p]) {
        if (!tactics.throwSmoke(m,point,p)) continue;
        m.smokeSpent++;
        m.smokeThrow = {left:.45,angle:Math.atan2(point.y-m.y,point.x-m.x)};
        p.down.smoked = true;
        say(m,"smokeRescue",3,2);
        return true;
      }
    }
    return false;
  }

  // Keep the wait budget with the casualty, even if another medic takes over.
  function prepare(a,p,dt) {
    const d = p.down;
    const hold = label => {
      if (a === player || a.aid.treating) return false;
      a.aid.hold = label;
      a.aid.defend = true;
      return true;
    };
    if ((job.survey -= dt) > 0 && d.left > 6 && a !== player) return hold("观察");
    const next = job.path?.[0];
    const risks = [];
    for (const e of allies.reports.values()) {
      if (!e.threat || e.life < 1) continue;
      if (clear(e,p) || clear(e,a) || (next && clear(e,next))) risks.push(e);
    }
    if (!risks.length) return false;
    const urgent = d.left <= Math.max(6,distance(a,p)/45+2);
    const close = risks.length === 1 && members.some(m => (m === a || m.guarding) &&
      m.hp && m.rounds && !m.reload && m.rule !== "silent" && m.target?.id === risks[0].id &&
      Math.min(distance(m,risks[0]),distance(p,risks[0])) < 65 && clear(m,risks[0]));
    if (!urgent && a !== player && close && !d.smoked && d.waiting < 2) {
      if (!d.waiting) say(a,"clearRescue",2,4);
      d.waiting += dt;
      return hold("清敌");
    }
    const nearby = f => distance(f,p) < settings().smokeRadius*.8;
    const incoming = tactics.flights.some(f => f.kind === "smoke" && nearby(f)) ||
      tactics.clouds.some(c => c.age < .65 && nearby(c));
    if (!incoming && !d.smoked && settings().rescueSmoke && (job.throwDelay -= dt) <= 0) {
      job.throwDelay = .25;
      screen(a,p,risks);
    }
    if (urgent) return false;
    if (incoming || d.smoked) {
      d.smokeWait = (d.smokeWait || 0)+dt;
      return d.smokeWait < 1.5 && hold("等烟幕");
    }
    d.waiting += dt;
    return d.waiting < 3 && hold("掩护射击");
  }

  function assist(dt,held) {
    const {helper:a,patient:p} = job;
    if (!a.hp || !p.down || !canPay(a,p) || (a === player && !held)) return release();
    const d = p.down;
    const aid = a.aid;
    aid.goal = aid.hold = null;
    aid.defend = false;
    if (a.flashT > 0 || a.dodge || a.hitT > 0 || (job.pause -= dt) > 0) {
      d.progress = 0;
      aid.treating = false;
      return;
    }
    if (prepare(a,p,dt)) return;
    if (!near(a,p)) {
      if (a === player) return release();
      d.progress = 0;
      aid.treating = false;
      if (job.path) while (job.path.length && distance(a,job.path[0]) < 2) job.path.shift();
      job.stalled = a.stepping ? 0 : job.stalled + dt;
      job.check -= dt;
      if (job.check <= 0 && (!job.path?.length || job.stalled > 1 || !open(a,job.path[0]))) {
        job.path = approach(a,p);
        job.check = .6;
        job.stalled = 0;
        if (!job.path) {
          say(a,"blocked",2,5);
          if (p === player) release();
          return;
        }
      }
      if (!job.path?.length) return;
      aid.goal = job.path[0];
      return;
    }
    if (!aid.treating) {
      aid.treating = true;
      say(a,"rescueStart",2,3,"rescueStart",() => a.aid?.treating);
    }
    a.angle = Math.atan2(p.y-a.y,p.x-a.x);
    d.progress += dt;
    aid.elapsed = d.progress;
    if (d.progress + 1e-8 >= settings().reviveTime) revive(a,p);
  }

  function checkTeam() {
    if (player.down && !members.some(a => a.hp > 0)) {
      release();
      die(player,player.down.fall);
    }
  }

  function tick(dt,held) {
    for (const a of team) {
      if (a.smokeThrow && (a.smokeThrow.left -= dt) <= 0) a.smokeThrow = null;
      a.protection = Math.max(0,a.protection-dt);
      a.rising = Math.max(0,a.rising-dt);
    }
    if (!team.some(a => a.down)) return;
    if (player.down && !job && !player.down.manual && (retry -= dt) <= 0) choose();
    if (job) assist(dt,held);
    for (const a of team) {
      const d = a.down;
      if (!d) continue;
      d.age += dt;
      d.fall.age = Math.min(.65,d.age);
      if (job?.patient === a && job.helper.aid.treating) continue;
      d.left -= dt;
      if (d.left <= 1e-8) {
        if (job?.patient === a) release();
        die(a,d.fall);
      }
    }
    checkTeam();
  }

  function hud(c,cx,cy,width,height) {
    if (!team.some(a => a.down)) return;
    c.save();
    if (player.down) {
      const shade = c.createRadialGradient(width/2,height/2,height*.24,width/2,height/2,width*.58);
      shade.addColorStop(0,"#60000000");
      shade.addColorStop(1,"#740d17a0");
      c.fillStyle = shade;
      c.fillRect(0,0,width,height);
    }
    c.textAlign = "center";
    c.font = "bold 9px sans-serif";
    for (const a of team) {
      if (!a.down) continue;
      const x = Math.round(a.x-cx), y = Math.round(a.y-cy)-23;
      const d = a.down;
      c.fillStyle = "#220c14e6";
      c.fillRect(x-26,y-10,52,15);
      c.fillStyle = d.left < 10 && Math.sin(d.age*10)>0 ? "#fff" : "#ff727a";
      c.fillText("✚ "+id(a)+"  "+Math.ceil(d.left)+"s",x,y);
      if (d.progress) {
        c.fillStyle = "#77efc3";
        c.fillRect(x-26,y+3,52*d.progress/settings().reviveTime,2);
      }
    }
    const p = player.down ? player : nearest();
    if (p) {
      const label = p.down.progress ? "抢救中  "+Math.floor(100*p.down.progress/settings().reviveTime)+"%" :
        player.down ? (job ? id(job.helper)+" "+(job.helper.aid.hold || "正在救援") : player.down.manual ? "已暂停自动救援" : "等待救援")+"  ·  Tab 指挥" :
        canPay(player,p) ? "长按 E 抢救 "+id(p)+"  ·  医疗包 ×1" : "抢救需要医疗包";
      c.fillStyle = "#180d16e6";
      c.fillRect(width/2-94,height-53,188,18);
      c.fillStyle = "#fff1df";
      c.fillText(label,width/2,height-41);
    }
    c.restore();
  }
  return { tick, down, begin, nearest, interrupt, checkTeam, order, redirect, cancel, canPay, hud,
    resume() { if (player.down) { player.down.manual = false; excluded.clear(); retry = 0; } },
    approach, get helper() { return job?.helper ?? null; } };
};
