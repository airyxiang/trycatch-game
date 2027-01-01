"use strict";

// A slot is the whole lateral movement between a protected point and a clear lane.
// Reservations live on the soldiers, so a dead or removed owner cannot block a slot.
window.createPortCover = function createPortCover(boxes, open, intersects, sightLine, radius, width, height, speed, motion) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const crosses = (a, b, box) => intersects(a.x, a.y, b.x, b.y, box);
  const walk = (a, b) => open(a.x, a.y, b);
  const inside = p => p.x > radius && p.y > radius && p.x < width - radius && p.y < height - radius;

  function shields(box, hide, target) {
    const d = dist(hide, target);
    if (d < 1) return false;
    const dx = (target.y - hide.y) * radius / d;
    const dy = (hide.x - target.x) * radius / d;
    return crosses(target, { x: hide.x + dx, y: hide.y + dy }, box) &&
      crosses(target, { x: hide.x - dx, y: hide.y - dy }, box);
  }

  function corridor(hide, peek) {
    return { x: Math.min(hide.x, peek.x), y: Math.min(hide.y, peek.y),
      right: Math.max(hide.x, peek.x), bottom: Math.max(hide.y, peek.y) };
  }

  function select(e, target, enemies, s, allowed, rank) {
    const occupied = enemies.filter(o => o !== e && o.hp > 0 && o.shelter).map(o => o.shelter.lane);
    let best = null;
    for (const box of boxes) {
      if ((box.seeThrough && !box.low) || (box.low && !s.lowProtection)) continue;
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      if (Math.abs(e.x - cx) > box.w / 2 + s.coverRange ||
          Math.abs(e.y - cy) > box.h / 2 + s.coverRange) continue;
      // Test both ends of each face away from the threat.
      for (const horizontal of [true, false]) {
        const length = horizontal ? box.w : box.h;
        const axis = horizontal ? cy : cx;
        const side = axis >= (horizontal ? target.y : target.x) ? 1 : -1;
        const fixed = axis + side * ((horizontal ? box.h : box.w) / 2 + radius + 4);
        const point = along => horizontal ? { x: along, y: fixed } : { x: fixed, y: along };
        for (const sign of [-1, 1]) {
          const edge = (horizontal ? cx : cy) + sign * length / 2;
          const hide = point(edge - sign * Math.min(16, length / 2));
          if (!inside(hide) || dist(e, hide) > s.coverRange || !shields(box, hide, target)) continue;
          for (const reach of [10, 20, 32, 48]) {
            const peek = point(edge + sign * reach);
            if (!inside(peek) || crosses(peek, target, box) || !allowed(peek)) continue;
            const lane = corridor(hide, peek);
            const gap = s.slotGap;
            if (occupied.some(o => lane.x < o.right + gap && lane.right > o.x - gap &&
                lane.y < o.bottom + gap && lane.bottom > o.y - gap)) continue;
            const slide = dist(hide, peek);
            const direct = walk(e, hide);
            const travel = direct ? dist(e, hide) : dist(e, peek) + slide;
            if (travel > s.coverRange || (!direct && !walk(e, peek)) || !walk(hide, peek)) continue;
            if (!sightLine(peek, target)) continue;
            const penalty = box.low ? 90 * (1 - s.lowProtection / 100) : box.kind === "wood" ? 20 : 0;
            const score = rank ? rank(peek, hide, travel, box) : travel + slide * .65 + penalty;
            if (!Number.isFinite(score)) continue;
            if (!best || score < best.score) best = { box, hide, peek, lane, score, via: !direct };
            break;
          }
        }
      }
    }
    return best;
  }

  function phase(slot, name) {
    slot.phase = name;
    slot.time = 0;
    slot.shots = 0;
  }

  function release(e) {
    e.shelter = null;
    e.coverT = 0;
    e.coverRetry = .45;
    return null;
  }

  function step(e, target, contact, enemies, s, allowed, dt, defensive = false, autoSelect = true) {
    let slot = e.shelter;
    const pressure = e.underFire > 0;
    e.underFire = Math.max(0, (e.underFire || 0) - dt);
    e.coverRetry = Math.max(0, (e.coverRetry || 0) - dt);
    if (!s.useCover || e.knockT > 0 || (!defensive && target && dist(e, target) < s.breakDistance)) {
      return slot ? release(e) : null;
    }
    if (!slot) {
      if (!autoSelect) return null;
      // Keep a moving wing on its route unless it comes under fire.
      if (!defensive && e.order && !pressure && (e.order.side ? e.order.path?.length :
          e.profile.role !== "sniper" && !e.order.pause)) return null;
      const role = e.profile.role;
      if (!target || !allowed(e) || e.coverRetry > 0 ||
          (!defensive && !pressure && (!e.hasFired || (role !== "regular" && role !== "sniper")))) return null;
      e.coverRetry = .65;
      slot = select(e, target, enemies, s, allowed, e.party ?
        (peek,hide,travel) => allowed(hide) && travel <= s.aiMax ? travel : Infinity : defensive ?
          (peek,hide,travel,box) => {
            if (!allowed(hide) || occupied(e,hide)) return Infinity;
            const approach = Math.max(0,dist(e,target)-dist(hide,target));
            return travel + 2*approach + (box.low ? 30 : 0);
          } : null);
      if (!slot) return null;
      e.shelter = slot;
      phase(slot, "move");
    }
    if (target) slot.target = { x: target.x, y: target.y };
    const { box, hide, peek } = slot;
    if ((e.party && (!allowed(hide) || !allowed(peek))) || box.destroyed || !boxes.includes(box) || (box.low && !s.lowProtection) ||
        (target && (!allowed(peek) || !shields(box, hide, target) ||
          crosses(peek, target, box) || !sightLine(peek, target)))) return release(e);

    slot.time += dt;
    if ((slot.phase === "fire" || slot.phase === "peek") && (pressure || defensive)) phase(slot, "retreat");
    if (slot.phase === "move" || slot.phase === "retreat") {
      if (slot.time > 1 + s.coverRange / (speed * e.profile.speed * s.coverSpeed / 100)) return release(e);
      if (slot.via && dist(e, peek) <= 1) slot.via = false;
      if (slot.via) return peek;
      if (e.entry?.slot === slot || dist(e, hide) > 1) return hide;
      phase(slot, "hide");
    }
    if (slot.phase === "hide") {
      if (defensive || slot.time < s.hideTime || pressure) return e;
      phase(slot, "peek");
    }
    if (slot.phase === "peek") {
      if (slot.time > 1 + dist(hide, peek) / (speed * e.profile.speed * s.coverSpeed / 100)) return release(e);
      if (dist(e, peek) > 1) return peek;
      phase(slot, "fire");
    }
    // Breaking line of sight deliberately must not abort the manoeuvre.
    // At the firing point require fresh visual confirmation or return to search.
    if (!contact) return release(e);
    if (target && slot.shots >= (e.profile.role === "sniper" ? 1 : s.peekBurst)) {
      phase(slot, "retreat");
      return hide;
    }
    return e;
  }

  // A reservation gets one decision. The soldier keeps the cooldown across reservations.
  function finish(a) {
    if (!a.entry) return;
    if (a.entry.dodge && a.entry.slot) a.entry.slot.plan.label = "中断";
    a.entryCd = a.entry.rollCd ?? a.entry.dodge.cooldown;
    a.entry = null;
  }

  function tickEntry(a, dt) {
    a.entryCd = Math.max(0, (a.entryCd || 0) - dt);
    if (a.entry && (a.hp <= 0 || a.stagger > 0 || a.med?.duration || (!a.entry.bomb && a.entry.slot !== a.shelter))) finish(a);
  }

  function occupied(a, goal) {
    const dx = goal.x-a.x, dy = goal.y-a.y;
    if (!motion) return false;
    return motion.actors().some(b => {
      if (b === a || b.hp <= 0) return false;
      const t = Math.min(1, ((b.x-a.x)*dx+(b.y-a.y)*dy)/(dx*dx+dy*dy || 1));
      return t > 0 && Math.hypot(b.x-a.x-t*dx, b.y-a.y-t*dy) < radius*2;
    });
  }

  function startMotion(a, goal, key, slide, limit, s, slot, bomb) {
    const d = dist(a, goal);
    const x = (goal.x-a.x)/d, y = (goal.y-a.y)/d;
    const duration = Math.max(.22, (slide ? .52 : .38)*Math.sqrt(d/limit));
    const entry = {slot,bomb,goal,slide,angle:Math.atan2(y,x),duration,rollEvade:s[key+"Evade"],
      slideEvade:s[key+"Side"],slideCone:s.aiCone};
    window.portDodge.begin(entry,{x,y},slide,{slideDuration:duration,rollDuration:duration,
      rollDistance:d,slideDistance:d,dodgeCooldown:s[key+"Cd"]});
    a.entry = entry;
    motion?.onDodge?.(a, slide);
  }

  function moveEntry(a,dt) {
    const m = a.entry;
    m.x = a.x;
    m.y = a.y;
    const next = window.portDodge.move(m,dt,radius,motion.move,motion.trail);
    if (!m.dodge) {
      finish(a);
      if (m.slot) {
        if (dist(next,m.goal)<1) phase(m.slot,"hide");
        else m.slot.plan.label = "受阻";
      }
    }
    return next;
  }

  function advanceEntry(a, goal, s, dt, ally, eligible) {
    const type = ally ? (a.support ? "03" : "02") : a.party ? "escort" : a.profile.role;
    const key = "ai"+type, side = ally ? "aiAlly" : "aiEnemy";
    const roll = s[side+"Roll"] && s[key+"Roll"];
    const dodge = a.dodge;
    if (a.entry?.bomb && (a.entry.bomb !== dodge?.threat || !dodge.speed ||
        !roll || !s.fragRoll || occupied(a,a.entry.goal))) finish(a);
    if (dodge && motion) {
      if (a.entry?.bomb) return moveEntry(a,dt);
      finish(a);
      if (!roll || !s.fragRoll || !dodge.urgent || dodge.rolled || a.entryCd || a.knockT>0) return null;
      const d = dist(a,dodge.point);
      const limit = Math.min(s.aiMax,roll);
      if (Math.min(d,limit)<s.aiMin) return null;
      const t = Math.min(1,limit/d);
      const landing = {x:a.x+(dodge.point.x-a.x)*t,y:a.y+(dodge.point.y-a.y)*t};
      if (!walk(a,landing) || occupied(a,landing)) return null;
      dodge.rolled = true;
      startMotion(a,landing,key,false,limit,s,null,dodge.threat);
      return moveEntry(a,dt);
    }
    const slot = a.shelter;
    if (!motion || !eligible || !slot || slot.phase !== "move" || slot.via || goal !== slot.hide ||
        a.knockT > 0 || ((a.reload || a.ammo?.reload) && !s.reloadCover) || slot.box.destroyed) {
      finish(a);
      return null;
    }
    const slide = !a.defense && !a.reload && !a.ammo?.reload && s[side+"Slide"] && s[key+"Slide"] && (ally ? a.rounds : a.ammo?.rounds ?? 1);
    const d = dist(a, goal);
    if (a.entry && (a.entry.slot !== slot || !(a.entry.slide ? slide : roll) || occupied(a,goal))) finish(a);
    if (!a.entry) {
      if ((!roll && !slide) || d > 110 || slot.plan?.used || !slot.target) return null;
      const plan = slot.plan ??= {delay:s.aiReaction + motion.random()*(s.aiDelay-s.aiReaction),
        choice:motion.random()*100};
      if (a.entryCd || d < s.aiMin-1e-6) {
        plan.used = true;
        plan.label = a.entryCd ? "冷却" : "过近";
        return null;
      }
      plan.delay -= dt;
      const x = (goal.x-a.x)/d, y = (goal.y-a.y)/d;
      const tx = slot.target.x-a.x, ty = slot.target.y-a.y;
      const angle = Math.atan2(Math.abs(tx*y-ty*x), Math.abs(tx*x+ty*y))*180/Math.PI;
      const sliding = !!slide && d > 28 && angle > 30 && (angle >= 60 || !roll || plan.choice < s[key+"Bias"]);
      const limit = Math.min(s.aiMax, sliding ? s[key+"Slide"] : roll);
      if (!limit || limit < s.aiMin) { plan.label = "常规"; return null; }
      if (d > limit+1e-6) {
        plan.label = "接近";
        const run = Math.min(d-limit, speed*a.profile.speed*1.45*dt);
        return motion.move(a.x,a.y,radius,x*run,y*run);
      }
      plan.label = sliding ? "准备滑铲" : "准备翻滚";
      if (plan.delay > 0) {
        // Slow down on approach without walking past the takeoff point.
        const step = Math.min(Math.max(0,d-Math.max(s.aiMin,sliding ? 28.1 : 0)),speed*.5*dt);
        return motion.move(a.x,a.y,radius,x*step,y*step);
      }
      plan.used = true;
      if (!walk(a,goal) || occupied(a,goal)) { plan.label = "受阻"; return null; }
      startMotion(a,goal,key,sliding,limit,s,slot,null);
      plan.label = sliding ? "滑铲" : "翻滚";
    }
    return moveEntry(a,dt);
  }

  function drawEntry(c,a,x,y,s) {
    if (!s.aiShow || (!a.shelter && !a.entryCd)) return;
    const slot = a.shelter;
    c.save();
    c.translate(x,y);
    c.strokeStyle = a.entry ? "#ffdc76" : "#78f4ed";
    c.lineWidth = 1;
    if (slot) {
      const {hide,peek,lane} = slot;
      c.strokeRect(lane.x-a.x-3,lane.y-a.y-3,lane.right-lane.x+6,lane.bottom-lane.y+6);
      c.beginPath();
      c.moveTo(0,0);
      if (slot.via) c.lineTo(peek.x-a.x,peek.y-a.y);
      c.lineTo(hide.x-a.x,hide.y-a.y);
      c.stroke();
      c.beginPath();
      c.arc(hide.x-a.x,hide.y-a.y,radius,0,2*Math.PI);
      c.stroke();
    }
    const phases = {hide:"隐蔽",peek:"探头",fire:"射击",retreat:"退回"};
    const text = (slot?.phase === "move" ? slot.plan?.label || "寻位" : phases[slot?.phase] || "") +
      (a.entryCd ? " CD "+a.entryCd.toFixed(1) : "");
    c.font = "bold 9px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 3;
    c.fillStyle = c.strokeStyle;
    c.strokeStyle = "#07151b";
    c.strokeText(text,0,29);
    c.fillText(text,0,29);
    c.restore();
  }

  return { step, select, cancelEntry:finish, tickEntry, advanceEntry, drawEntry };
};
