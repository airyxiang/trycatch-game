"use strict";

// Presentation clock is independent of the simulation, which stops on entry
// into the extraction circle. No gameplay RNG or changes to the player's position.
window.createPortExtraction = function createPortExtraction(width, height, radius, settings, drops, pass) {
  const tau = 2 * Math.PI;
  const green = "#7effcb", blue = "#72dbff", red = "#ff816e", white = "#edf5ff";
  const dark = "#081321";
  let half = width / 2;
  const flightTime = 3.2;
  const jump = window.operationMap === "villa";
  const insertionFlight = jump ? window.villaAirfield.sequence(settings,drops) : null;
  const introTime = insertionFlight?.end ?? 5.5;
  const prologueTime = jump && settings.vipEnabled ? window.villaArrival.duration : 0;
  let prologueAge = 0;
  let intro = 0;
  let resultDelay = 0;
  let escapedCar = null, roadWin = false, sledWin = false, sledFilm = null;
  const roadView=(cx,cy)=>({cx,cy,pass,settings});
  const landingX = -14, landingY = -31;
  function disembark() {
    return smooth((intro - 2.3) / .5);
  }
  let elapsed = 0;
  let kills = 0;
  let activated = null;
  let report = null;

  function smooth(value) {
    const t = Math.min(1, Math.max(0, value));
    return t * t * (3 - 2 * t);
  }

  function clock(seconds) {
    const pad = n => String(n).padStart(2, "0");
    return pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
  }

  function tick(dt, state, mission, player, team) {
    if (!state.gameOver && intro < introTime) {
      if (!state.focused) return;
      if (prologueAge < prologueTime) {
        const remaining = prologueTime - prologueAge;
        prologueAge = Math.min(prologueTime, prologueAge + dt);
        dt = Math.max(0, dt - remaining);
      }
      intro = intro + dt >= introTime - 1e-9 ? introTime : intro + dt;
      return;
    }
    if (mission.extract && activated === null) activated = state.time;
    if (!state.gameOver) return;
    if (!report) {
      // The intercept window has closed. Continue only the image of the SUV
      // beyond the bridge, independent of the removed actor and mission clock.
      if (mission.vipEscaped && team?.vehicle && !team.vehicle.air) {
        escapedCar = {x:team.vip.x,y:team.vip.y};
      }
      roadWin = state.win && mission.extract?.road;
      sledWin = state.win && mission.extract?.sled;
      resultDelay = sledWin ? window.villaSled.duration :
        state.win ? (roadWin ? window.villaArrival.pickupTime : flightTime) :
        player.hp <= 0 ? 1 : escapedCar ? window.villaArrival.escapeTime : 0;
      report = {
        win: state.win, reason: state.win ? (sledWin ? "雪橇撤离成功" : roadWin ? "公路撤离成功" : "撤离成功") : player.hp <= 0 && !player.down ? "行动中阵亡" : mission.vipEscaped ? "VIP 已逃离" : "撤离超时",
        duration: clock(Math.floor(state.time)), hp: Math.floor(player.hp),
        target: mission.vipActive ? (mission.vipEscaped ? "逃离" : mission.vipKilled ? "击毙" : "存活") : null,
        villa: mission.villa, files: mission.collected + "/" + mission.safes.length,
        // Bullet hits are resolved after the normal removal pass.
        kills: kills + state.enemies.filter(e => e.hp <= 0).length,
      };
    }
    elapsed = Math.min(Math.max(flightTime,resultDelay) + 1, elapsed + dt);
  }

  function text(c, str, x, y, size, color, align = "center") {
    c.font = "bold " + size + "px Menlo, monospace";
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = color;
    c.fillText(str, x, y);
  }

  function circle(c, r, fill) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    } else c.stroke();
  }

  function polygon(c, color, ...points) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  }

  function pad(c, x, y, time) {
    c.save();
    c.translate(x, y);
    circle(c, 39, "#19252ae0");
    c.lineWidth = 0.8;
    c.strokeStyle = "#a9c4c665";
    circle(c, 38);
    c.fillStyle = "#c0d1cf80";
    c.fillRect(-9, -11, 4, 22);
    c.fillRect(5, -11, 4, 22);
    c.fillRect(-5, -2, 10, 4);
    for (let i = 0; i < 24; i++) {
      c.rotate(tau / 24);
      c.fillStyle = i % 3 ? "#c9b37b" : "#ffe69d";
      c.fillRect(-1.5, 31, 3, i % 3 ? 1 : 4);
      if (i % 3 === 0) {
        c.shadowColor = green;
        c.shadowBlur = 7 + 4 * Math.sin(time * 5);
        c.fillStyle = green;
        c.fillRect(-1, 35, 2, 2);
        c.shadowBlur = 0;
      }
    }
    c.restore();
  }

  function departure(t) {
    return Math.max(0, Math.min(1, (t - 1.35) / (flightTime - 1.35))) ** 2;
  }

  // Use the same world-space approach path for drawing and line-of-fire checks.
  function flight(x, time, t, arriving) {
    const lift = arriving ? 1 - smooth((t - 0.74) / 0.87) : smooth((t - 0.55) / 1.25);
    const travel = arriving ? -(1 - smooth(t / 1.35)) : departure(t) * (report?.win ? 1.65 : 1);
    const heading = -0.42 - lift * 0.17;
    const dx = arriving ? travel * (x + 60 * settings.heliScale) : travel * width * Math.cos(heading);
    const dy = dx * Math.tan(heading);
    const bob = -lift * 16 + 0.35 * Math.sin(time * 9);
    return { dx, dy, bob, lift, travel, heading, scale: settings.heliScale * (1 + lift * 0.46) };
  }

  const doorY = 7.5;
  const barrelLength = 9;
  const crew = { side: -1, angle: -1.2, next: 0, count: 0, shot: null };

  function door(plane, side) {
    const offset = side * doorY * plane.scale;
    return { x: plane.dx - Math.sin(plane.heading) * offset,
      y: plane.dy + plane.bob + Math.cos(plane.heading) * offset };
  }

  function coverFire(ex, time, player, enemies, clear) {
    if (!settings.gunnerEnabled || !ex.active || !ex.approach ||
        ex.approach < settings.gunnerStart / 100 || time < crew.next) return null;
    const plane = flight(ex.x, time, ex.approach * 1.61, true);
    const x = ex.x + plane.dx, y = ex.y + plane.dy + plane.bob;
    const nx = -Math.sin(plane.heading), ny = Math.cos(plane.heading);
    let nearest = Infinity, shot = null;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const priority = Math.hypot(player.x - e.x, player.y - e.y);
      if (priority >= nearest) continue;
      const side = (e.x - x) * nx + (e.y - y) * ny < 0 ? -1 : 1;
      const offset = door(plane, side);
      const origin = { x: ex.x + offset.x, y: ex.y + offset.y };
      const dx = e.x - origin.x, dy = e.y - origin.y;
      const distance = Math.hypot(dx, dy);
      if (distance > settings.gunnerRange || distance < barrelLength * plane.scale || !clear(origin, e)) continue;
      nearest = priority;
      shot = { origin, target: e, angle: Math.atan2(dy, dx), side };
    }
    if (!shot) return null;
    crew.side = shot.side;
    crew.angle = shot.angle - plane.heading;
    crew.shot = { time, x: shot.target.x - ex.x, y: shot.target.y - ex.y };
    const end = ++crew.count >= settings.gunnerBurst;
    crew.next = time + (end ? settings.gunnerPause : 1 / settings.gunnerRate);
    if (end) crew.count = 0;
    return shot;
  }

  function drawGunner(c, time, plane) {
    c.save();
    c.translate(0, crew.side * doorY);
    c.fillStyle = "#0a181e";
    c.fillRect(-4, -2.4, 8, 4.8);
    const age = time - (crew.shot?.time ?? -1);
    const flash = !report && age < 0.085;
    const offset = door(plane, crew.side);
    const dx = flash ? crew.shot.x - offset.x : 0, dy = flash ? crew.shot.y - offset.y : 0;
    c.rotate(flash ? Math.atan2(dy, dx) - plane.heading : crew.angle);
    c.fillStyle = "#10171e";
    c.fillRect(1, -0.62, barrelLength - 1, 1.24);
    c.fillRect(1, -1.12, 4.6, 2.24);
    c.fillStyle = "#a1aea7";
    c.fillRect(2, -0.46, 6.6, 0.36);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(1, side);
      polygon(c, "#475a4a", -1,1, -1,3.6, 2,3.5, 4.5,1, 3.2,0.6, 1,1.8);
      c.fillStyle = green;
      c.fillRect(-0.5, 2.6, 1.3, 0.65);
      c.restore();
    }
    circle(c, 2.6, "#10191d");
    circle(c, 2.14, "#839078");
    c.fillStyle = "#1c3540";
    c.fillRect(0.7, -1.8, 1.1, 3.6);
    c.fillStyle = green;
    c.fillRect(1.12, -1.3, 0.45, 2.6);
    if (flash) {
      c.translate(barrelLength, 0);
      c.globalAlpha = 1 - age / 0.085;
      c.fillStyle = "#ffdf8f";
      c.fillRect(0, -0.16, Math.max(0, Math.hypot(dx, dy) / plane.scale - barrelLength), 0.32);
      polygon(c, "#ffad36", 0,0, 2,-1.8, 1.7,-0.4, 5,0, 1.7,0.5, 2,1.8);
      circle(c, 1.1, "#fff7ce");
    }
    c.restore();
  }

  function helicopter(c, x, y, time, t, arriving = false, ex = null) {
    const plane = flight(ex?.x ?? x, time, t, arriving);
    const { dx, dy, bob, lift, travel, heading, scale } = plane;
    c.save();
    c.translate(x + dx, y + dy);
    c.save();
    c.translate(3 + lift * 21, 4 + lift * 28);
    c.rotate(heading);
    c.scale(settings.heliScale, settings.heliScale);
    c.globalAlpha *= 0.55 - lift * 0.36;
    c.fillStyle = "#02060b";
    c.beginPath();
    c.ellipse(1, 0, 17, 8, 0, 0, tau);
    c.fill();
    c.fillRect(-28, -2, 18, 4);
    c.restore();
    if (lift > 0 && Math.abs(travel) < 0.45) {
      c.save();
      for (let i = 0; i < 44; i++) {
        const a = i * 2.4;
        const p = (i * 0.39 + t * 1.3) % 1;
        const r = (12 + p * 44) * settings.heliScale;
        c.globalAlpha = Math.sin(p * Math.PI) * lift * (0.45 - Math.abs(travel));
        c.fillStyle = "#d6c6a4";
        c.fillRect(Math.cos(a) * r, Math.sin(a) * r, 1 + p * 3, 1);
      }
      c.restore();
    }
    c.translate(0, bob);
    c.rotate(heading);
    c.scale(scale, scale);
    // Tail boom, stabilizers, skids, armoured fuselage and split canopy.
    polygon(c, "#34464b", -29,-1, -5,-4, -5,4, -29,1);
    c.fillStyle = "#819695";
    c.fillRect(-28, -0.7, 18, 0.8);
    c.fillRect(-23, -5, 2, 10);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(1, side);
      c.fillStyle = "#121f26";
      c.fillRect(-9, 8, 20, 1.3);
      c.fillRect(-6, 5, 1.5, 4);
      c.fillRect(6, 5, 1.5, 4);
      polygon(c, "#101c23", -14,0, -10,6, 5,7.6, 13,5, 16,1, 16,0);
      polygon(c, side < 0 ? "#889889" : "#4a605a", -13,0, -9,5, 5,6.6, 12,4, 15,1, 15,0);
      polygon(c, "#142c3c", 6,0.6, 7,5.8, 12,4, 14.5,0.6);
      polygon(c, "#70abc4", 8,1, 8.5,4.7, 10,4, 12,1);
      c.fillStyle = "#182b36";
      c.fillRect(-4, 4, 8, 1.6);
      c.fillStyle = "#cad7c6";
      c.fillRect(-8, 2, 4, 0.65);
      c.fillStyle = side > 0 ? green : red;
      c.fillRect(1, 6.4, 2, 1);
      c.restore();
    }
    c.save();
    c.translate(-28, 0);
    c.rotate(-time * 39);
    c.fillStyle = "#dfeae3";
    c.fillRect(-4, -0.5, 8, 1);
    c.restore();
    if (settings.gunnerEnabled && ex?.approach > 0) drawGunner(c, time, plane);
    c.rotate(time * 17 + (arriving ? 0 : 9 * t * t));
    circle(c, 24, "#d7f4ff0c");
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4);
      polygon(c, "#d1e4f222", 2,0, 23,-6, 24,0);
      c.fillStyle = "#13202ac9";
      c.fillRect(1, -0.8, 23, 1.6);
      c.fillStyle = "#e6c270";
      c.fillRect(21, -0.8, 2, 1.6);
    }
    circle(c, 2.4, "#1c292d");
    circle(c, 1.3, "#b3c2bd");
    c.restore();
  }

  function guide(c, ex, player, x, y, time, paired = false) {
    const dx = ex.x - player.x, dy = ex.y - player.y;
    const distance = Math.ceil(Math.hypot(dx, dy));
    const holding = ex.phase === "hold";
    const denied = ex.blocked && ex.phase !== "landed";
    const ring = ex.radius ?? radius;
    const urgent = ex.tLeft <= 10;
    const route = ex.sled ? "#ffcb58" : ex.road ? blue : green;
    const color = urgent || denied ? red : route;
    const onScreen = x >= 11 && x <= width - 11 && y >= 11 && y <= height - 11;
    let markerX = x, markerY = y;
    if (holding || ex.phase === "approach") {
      c.save();
      c.translate(x - 30, y + 8);
      for (let i = 0; i < 18; i++) {
        const age = (time * 0.54 + i / 18) % 1;
        c.save();
        c.translate(-age * 14 + Math.sin(i * 3 + time) * age * 6, -age * 49);
        c.globalAlpha = 0.29 * (1 - age);
        circle(c, 3 + age * 10, ex.road ? blue : "#52ffa2");
        c.restore();
      }
      c.restore();
    }
    if (jump && !ex.sled && ex.phase !== "landed") {
      c.save();
      c.translate(x, y);
      c.strokeStyle = denied ? "#ffac6aaa" : route + "77";
      c.lineWidth = 1;
      c.setLineDash([5, 5]);
      circle(c, settings.airfieldRadius);
      c.restore();
    }
    if (onScreen || holding) {
      c.save();
      c.translate(x, y);
      c.lineWidth = 1.1;
      c.strokeStyle = color;
      if (holding) circle(c, ring, route + "0b");
      circle(c, ring);
      c.globalAlpha = 0.7 - (time % 1) * 0.7;
      circle(c, ring + (time % 1) * 8);
      c.restore();
    }
    if (!onScreen) {
      // Intersect the player-to-pad ray with the inset viewport, even at map edges.
      const px = x - dx, py = y - dy;
      const inset = paired && ex.road ? 39 : 16;
      const sx = dx > 0 ? (width - inset - px) / dx : dx < 0 ? (inset - px) / dx : Infinity;
      const sy = dy > 0 ? (height - inset - py) / dy : dy < 0 ? (inset - py) / dy : Infinity;
      const f = Math.max(0, Math.min(sx, sy));
      c.save();
      markerX = Math.max(12, Math.min(width - 12, px + f * dx));
      markerY = Math.max(12, Math.min(height - 12, py + f * dy));
      c.translate(markerX, markerY);
      circle(c, 10, "#061e20ed");
      c.rotate(Math.atan2(dy, dx));
      polygon(c, route, 7,0, -5,-5, -2,0, -5,5);
      c.restore();
    }
    if (paired) return {markerX, markerY, distance, route, denied, ring, ex};
    const start = time - activated < 3;
    const covering = crew.shot && time - crew.shot.time < 1;
    const label = ex.sled ? (distance <= ring ? "[ E ] 展开雪橇撤离" : "前往雪橇坡口")
      : ex.phase === "orbit" ? (ex.road ? "等待清场 · 车辆待命" : "等待清场 · 直升机盘旋")
      : ex.road && ex.phase === "return" ? (denied ? "清理桥头 · 敌人 " + ex.others :
        distance <= ring ? "[ E ] 呼叫接应车" : "前往公路桥北侧")
      : ex.road && ex.phase === "approach" ? "接应车驶入中"
      : ex.road && ex.phase === "landed" ? "进入蓝圈 · 自动上车"
      : denied && ex.phase === "return" ? (ex.guards ? "夺取机场 · 守军 " + ex.guards : "清空控制区 · 敌人 " + ex.others)
      : denied ? "清场 · 进场 " + (ex.holdSeconds - ex.held).toFixed(1) + "s"
      : holding ? "可离圈 · 进场 " + (ex.holdSeconds - ex.held).toFixed(1) + "s"
      : ex.phase === "approach" ? (covering ? "机枪掩护 · 降落中" : "直升机降落中")
      : covering ? "机枪掩护 · 进圈登机"
      : ex.phase === "return" && distance <= ring ? "[ E ] 呼叫直升机"
      : ex.id && ex.phase === "return" ? (start ? "刺杀成功 · 前往 " : "前往汇合点 ") + ex.id
      : !ex.id && start && distance > 65 ? "全区警报 · 突围撤离"
      : ex.phase === "return" ? "返回绿圈 · E 呼叫"
      : "进入绿圈 · 自动登机";
    const top = markerY < 62 && Math.abs(markerX - half) < 120 ? height - (jump ? 52 : 30) : 8;
    c.fillStyle = "#07131ff0";
    c.fillRect(half - 89, top, 178, 21);
    c.fillStyle = color;
    c.fillRect(half - 89, top, 2, 21);
    if (holding || ex.phase === "approach") {
      c.fillStyle = route;
      c.fillRect(half - 89, top + 20, 178 * (holding ? ex.held / ex.holdSeconds : ex.approach), 2);
    }
    text(c, label, half - 81, top + 11, 8, white, "left");
    text(c, distance + " u", half + 40, top + 11, 8, route, "right");
    text(c, ex.id ?? clock(Math.ceil(ex.tLeft)), half + 81, top + 11, 9, color, "right");
  }

  function results(c, progress) {
    const accent = report.win ? green : red;
    c.globalAlpha = progress;
    c.fillStyle = "#030912a8";
    c.fillRect(0, 0, width, height);
    c.translate(half, height / 2 + 8 * (1 - progress));
    c.fillStyle = "#091521f7";
    c.fillRect(-133, -75, 266, 150);
    c.fillStyle = accent;
    c.fillRect(-133, -75, 266, 2);
    text(c, report.win ? "MISSION COMPLETE" : "MISSION FAILED", 0, -54, 8, accent);
    text(c, report.reason, 0, -30, 18, white);
    c.fillStyle = "#172735";
    c.fillRect(-119, -7, 238, 43);
    const values = [report.target ?? (report.villa ? "02" : report.files), report.kills, report.duration, report.hp];
    [report.target ? "VIP" : report.villa ? "地图" : "文件", "击倒", "用时", "剩余生命"].forEach((label, i) => {
      const x = (i - 1.5) * 59;
      text(c, label, x, 5, 7, "#a2b7ca");
      text(c, values[i], x, 23, 11, white);
    });
  }

  function insertion(c, state, mission, player, camX, camY) {
    const x = player.x - camX + landingX;
    const y = player.y - camY + landingY;
    const arriving = intro < 4.1;
    const flight = arriving ? intro : (intro - 4.1) * 2.48;
    c.save();
    if (!jump) helicopter(c, x, y, intro, flight, arriving);
    const banner = intro >= (jump ? introTime*.45 : 1.6);
    const label = !state.focused ? "点击画面  /  " + (intro ? "继续行动" : "开始行动")
      : mission.villa ? (banner ? (mission.vipActive ? "击毙 VIP  /  前往可用撤离点" : "山区别墅  /  注意巡逻守卫") : "小队伞降  /  落地后集结")
      : banner ? "收集 " + mission.safes.length + " 份文件，返回直升机撤离" : "正在抵达  /  港口";
    c.globalAlpha = 1 - smooth((intro - (introTime - .3)) / .3);
    c.fillStyle = "#07131fee";
    c.fillRect(half - 106, height - 40, 212, 30);
    c.fillStyle = green;
    c.fillRect(half - 106, height - 40, 2, 30);
    text(c, label, half, height - 30, 8.5, white);
    text(c, "SPACE  /  跳过", half, height - 17, 6.5, green);
    c.restore();
  }

  // Keep the friendly aircraft readable above fog but below aim and HUD cues.
  function choices(c, points, player, camX, camY, time) {
    const sites = points.map(p => guide(c, p, player, p.x-camX, p.y-camY, time, true));
    const top = sites.some(p => p.markerY < 62 && Math.abs(p.markerX-half) < 110) ? height-67 : 8;
    sites.forEach(({distance,route,denied,ring,ex},i) => {
      const y = top+i*17;
      c.fillStyle = "#07131ff0";c.fillRect(half-89,y,178,16);
      c.fillStyle = route;c.fillRect(half-89,y,2,16);
      text(c, ex.id+(ex.road?"  接应车":"  直升机"), half-81,y+8,8,route,"left");
      text(c, distance+" u",half+10,y+8,8,white,"right");
      const action = denied ? "清场 · "+(ex.guards+ex.others)+" 人" :
        distance <= ring ? "[ E ] 呼叫" : ex.road ? "公路桥北侧" : "机场停机坪";
      text(c,action,half+81,y+8,8,denied ? red : route,"right");
    });
  }

  function drawSupport(c, ex, time, player, camX, camY) {
    if (!ex?.active || !ex.approach) return;
    if (ex.road) {
      const rider = {x:player.x-camX,y:player.y-camY};
      return window.villaArrival.pickup(c,ex.x-camX,ex.y-camY,time,ex.approach,roadView(camX,camY),0,rider,ex.phase==="orbit");
    }
    const t = ex.approach * 1.61;
    const plane = flight(ex.x, time, t, true);
    const gap = Math.hypot(player.x - ex.x - plane.dx, player.y - ex.y - plane.dy - plane.bob);
    c.save();
    c.globalAlpha = 0.48 + 0.52 * smooth((gap / plane.scale - 8) / 14);
    helicopter(c, ex.x - camX, ex.y - camY, time, t, true, ex);
    c.restore();
  }

  function draw(c, state, mission, player, camX, camY) {
    if (intro < introTime && !report) return insertion(c, state, mission, player, camX, camY);
    const ex = mission.extract;
    if (!ex && !report) return;
    c.save();
    const x = ex?.x - camX, y = ex?.y - camY;
    if (report) {
      if (escapedCar && elapsed < resultDelay) {
        window.villaArrival.escape(c,escapedCar,roadView(camX,camY),state.time+elapsed,elapsed);
      } else if (report.win && elapsed < resultDelay) {
        if (ex.road) window.villaArrival.pickup(c,x,y,state.time+elapsed,1,roadView(camX,camY),elapsed);
        else helicopter(c, x, y, state.time + elapsed, elapsed, false, ex);
        const labelY = ex.road ? 22 : height - 25;
        c.fillStyle = "#081321e6";
        c.fillRect(half - 61, labelY - 9, 122, 18);
        if (ex.road) text(c, elapsed < .7 ? "正在上车" : "公路撤离中", half, labelY, 8, blue);
        else text(c, elapsed < 0.65 ? "正在登机" : "撤离中  /  AIRBORNE", half, labelY, 8, green);
      } else if (elapsed >= resultDelay) {
        results(c, smooth((elapsed - resultDelay) / 0.32));
      }
    } else if (ex.active) {
      if (ex.phase==="return" && mission.pickups?.length>1) choices(c,mission.pickups,player,camX,camY,state.time);
      else guide(c, ex, player, x, y, state.time);
    }
    c.restore();
  }

  return {
    tick, draw, drawSupport, pad, coverFire,
    drawSled(c,player,gate,members,makeOperator) {
      sledFilm ??= window.villaSled.create(player,gate,members,makeOperator(c));
      c.save();
      sledFilm(c,width,height,Math.min(elapsed,resultDelay));
      if (report && elapsed>=resultDelay) results(c,smooth((elapsed-resultDelay)/.32));
      c.restore();
    },
    resetPickup() {
      activated = null;
      crew.count = crew.next = 0;
      crew.shot = null;
    },
    configure(next) {
      settings = next;
      if (!next.gunnerEnabled) {
        crew.count = crew.next = 0;
        crew.shot = null;
      }
    },
    get introducing() { return !report && intro < introTime; },
    get prologueTime() { return prologueTime; },
    get prologueAge() { return prologueAge; },
    get showingArrival() { return prologueAge < prologueTime; },
    finishArrival() { prologueAge = prologueTime; },
    get insertionFlight() { return this.introducing && !this.showingArrival ? insertionFlight : null; },
    get introAge() { return intro; },
    get jumpLight() { return 1 - smooth((intro / introTime - .9) / .1); },
    get pass() { return this.insertionFlight?.pass(intro); },
    skipIntro() { prologueAge = prologueTime; intro = introTime; },
    deployment(actor, leader) {
      if (jump) {
        const p = insertionFlight.pose(intro, actor.support ? 2 : 1,height);
        return { x: actor.x+p.x, y: actor.y+p.y, angle: p.angle };
      }
      const start = actor.support ? 2.9 : 2.6;
      if (intro <= start) return null;
      const progress = smooth((intro - start) / (actor.support ? .9 : .8));
      const dx = actor.x - leader.x - landingX, dy = actor.y - leader.y - landingY;
      const direction = Math.atan2(dy, dx);
      const face = smooth((intro - 3.8) / .7);
      const angle = direction + Math.atan2(Math.sin(actor.angle - direction), Math.cos(actor.angle - direction)) * face;
      return { x: actor.x - dx * (1 - progress), y: actor.y - dy * (1 - progress), angle,
        stride: { phase: progress * Math.hypot(dx, dy) / 36 % 1, angle: direction,
          weight: Math.min(1, progress * 10, (1 - progress) * 10) } };
    },
    get arrival() {
      if (report || intro >= introTime) return null;
      if (this.showingArrival) return { light: window.villaArrival.rotorGain(prologueAge), jumpLight: 1 };
      if (jump) return { ...insertionFlight.pose(intro,0,height), walk: 1, light: 0, jumpLight: this.jumpLight };
      const walk = disembark();
      return { walk, light: 1 - smooth((intro - 4.65) / .85), x: landingX * (1 - walk), y: landingY * (1 - walk),
        angle: Math.atan2(-landingY, -landingX) * (1 - smooth((intro - 2.7) / 0.38)) };
    },
    get elapsed() { return elapsed; },
    get settled() { return !!report && elapsed >= resultDelay + 0.32; },
    get falling() { return !!report && report.hp === 0 && !report.win && elapsed < resultDelay; },
    resize(w, h) { width = w; height = h; half = w / 2; },
    parked(c, x, y, time, ex) { helicopter(c, x, y, time, 0, false, ex); },
    recordKill() { kills++; },
    get boarding() { return smooth(elapsed / 0.55); },
    get roadPan() {
      if (escapedCar) return 1;
      return roadWin ? smooth((elapsed-.65)/2.15) : 0;
    },
    get follow() { return report?.win && !roadWin && !sledWin ? departure(elapsed) : 0; },
    get flying() { return !!report?.win && elapsed < resultDelay; },
    get report() { return report; },
  };
};
