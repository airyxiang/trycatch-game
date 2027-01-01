"use strict";

// Orders issued together share a rally marker. Separate orders never share a clock.
window.createPortRetreat = function({ members, player, open, clear, route, raycastToCovers, say, abandon }) {
  const plans = new WeakMap();
  const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const point = a => ({ x:a.x, y:a.y });
  const ready = a => a.rule !== "silent" && !a.med.duration && !a.reload && a.rounds > 0 && !a.dodge;
  const fitness = a => (ready(a) ? 200 : 0) + a.hp + (a.support ? 5 : 0);
  const report = (a, event, delay = 0) => {
    const order = a.order;
    say(a, event, 1, delay, event, () => a.order === order);
  };

  function finish(team, paired) {
    for (const a of team) {
      abandon(a);
      a.order = paired ? null : { kind:"hold", ...point(a), arrived:true, path:[] };
      a.following = true;
      a.followT = a.watch = 0;
      a.path = a.recovery = null;
      a.replan = 0;
      a.guardAngle = a.angle;
    }
    say(paired ? player : team[0], paired ? "regrouped" : "fallbackPost", 2);
  }

  // Stay on the validated route. A nearby corner is usable only when both
  // legs are open and the new position still overlooks the last contact.
  function bound(a, s) {
    const o = a.order;
    let left = s.withdrawStep, prev = a;
    o.stopEnd = null;
    for (let i = 0; i < o.path.length; i++) {
      const end = o.path[i], length = dist(prev, end);
      if (length < left) { left -= length; prev = end; continue; }
      o.stopEnd = end;
      if (i === o.path.length-1 && length-left < 16) return end;
      const mid = { x:prev.x+(end.x-prev.x)*left/length, y:prev.y+(end.y-prev.y)*left/length };
      if (s.useCover && s.withdrawCover && a.info) {
        const angle = Math.atan2(a.info.y-mid.y, a.info.x-mid.x);
        for (const offset of [-.65,.65,-1.2,1.2]) {
          const dx = Math.cos(angle+offset), dy = Math.sin(angle+offset);
          const d = raycastToCovers(mid.x,mid.y,dx,dy,s.withdrawCover);
          if (d < 10 || d >= s.withdrawCover) continue;
          const p = { x:mid.x+dx*(d-10), y:mid.y+dy*(d-10) };
          if (open(prev,p) && open(p,end) && clear(p,a.info)) return p;
        }
      }
      return mid;
    }
    o.stopEnd = o.path.at(-1);
    return o.stopEnd;
  }

  function prepare(a, dt) {
    const o = a.order;
    o.goal = null;
    o.handoff = false;
    o.role = "掩护撤退";
    while (o.path.length && dist(a,o.path[0]) <= 2) o.path.shift();
    o.done = !o.path.length && dist(a,o) <= 3;
    if (o.done || a.dodge) { o.stop = null; return; }
    if (!o.path.length || !open(a,o.path[0]) || o.stalled > .9) {
      o.stop = null;
      o.path = route(a,o) ?? [];
      o.stalled = 0;
      if (!o.path.length) {
        o.blocked = true;
        return;
      }
    }
    o.stalled = o.running && !a.stepping ? (o.stalled || 0) + dt : 0;
    o.running = false;
  }

  function move(a, staged, s) {
    const o = a.order;
    if (a.dodge || o.done || o.blocked) return;
    if (staged && !o.stop) o.stop = bound(a,s);
    if (!staged) o.stop = null;
    o.goal = o.stop && (!o.stopEnd || o.stopEnd === o.path[0]) && open(a,o.stop) ? o.stop : o.path[0];
    o.role = "正在后撤";
    o.running = true;
  }

  function handoff(a) {
    a.order.handoff = true;
    a.order.role = "接替掩护";
  }

  function coordinate(team, plan, dt, s) {
    const paired = team.length === 2;
    for (const a of team) prepare(a,dt);
    for (const a of team.filter(a => a.order.blocked)) {
      a.order = { kind:"hold", ...point(a), arrived:true, path:[] };
      say(a,"blocked",2);
    }
    if (team.some(a => a.order.kind !== "retreat")) return;
    // Keep the partner on watch through the dressing interval.
    if (team.some(a => a.med.duration)) return;
    const remaining = team.filter(a => !a.order.done && !a.dodge);
    if (!remaining.length) {
      if (team.some(a => a.dodge)) return;
      if (!paired || team.every(a => dist(a,player) <= s.withdrawLead)) finish(team,paired);
      else {
        for (const a of team) a.order.role = "等待队长";
        report(team[0],"waitLeader",8);
      }
      return;
    }

    // Only the rearmost member waits. A leader already beyond the rally
    // must never cause the team to stop on the approach.
    const rear = paired && team.reduce((a,b) => dist(a,player)<dist(b,player) ? a : b);
    const waiting = rear && dist(rear,player) >= s.withdrawLead &&
      dist(player,rear.order.rally) > dist(rear,rear.order.rally) && !rear.order.done;
    if (waiting) {
      rear.order.role = "等待队长";
      report(rear,"waitLeader",8);
    }
    const available = remaining.filter(a => !waiting || a !== rear);
    if (!available.length) return;
    if (paired && team.some(a => a.dodge)) return;
    const contact = team.some(a => a.target || a.hitT > 0);
    if (contact) plan.contact = s.withdrawClear;
    else if (plan.contact > 0 && (plan.contact -= dt) <= 0) report(team[0],"brokenContact",8);
    if (!(plan.contact > 0)) {
      plan.mover = null;
      plan.swap = 0;
      for (const a of available) {
        move(a,false,s);
        a.order.role = "前往集结点";
      }
      return;
    }

    if (plan.swap > 0) {
      plan.swap -= dt;
      for (const a of team) if (a.id === plan.last) handoff(a);
      return;
    }
    let mover = available.find(a => a.id === plan.mover);
    const guard = team.find(a => a !== mover);
    if (mover && guard && !ready(guard) && ready(mover) && available.includes(guard)) {
      mover.order.stop = null;
      mover = guard;
      plan.mover = mover.id;
      plan.elapsed = 0;
    }
    if (!mover) {
      const previous = team.find(a => a.id === plan.mover);
      if (previous?.order.done && paired && !previous.dodge) {
        plan.mover = null;
        plan.last = previous.id;
        plan.swap = s.withdrawSwap;
        handoff(previous);
        report(previous,"swap",5);
        return;
      }
      const next = available.find(a => plan.last && a.id !== plan.last);
      // Do not leave a reloading or empty gun as the sole rear guard.
      mover = next && available.every(a => ready(a) === ready(next)) ? next :
        available.reduce((a,b) => fitness(a) <= fitness(b) ? a : b);
      plan.mover = mover.id;
      plan.elapsed = 0;
      if (!plan.last && paired) report(team.find(a => a !== mover),"rearGuard",6);
    }
    plan.elapsed += dt;
    const o = mover.order;
    if ((o.stop && dist(mover,o.stop) <= 2) || plan.elapsed >= s.withdrawWait) {
      o.stop = null;
      plan.last = mover.id;
      plan.mover = null;
      plan.swap = s.withdrawSwap;
      handoff(mover);
      if (paired && available.length > 1) report(mover,"swap",5);
      return;
    }
    move(mover,true,s);
  }

  return function tick(dt,s) {
    const live = members.filter(a => a.hp > 0 && a.order?.kind === "retreat");
    for (const rally of new Set(live.map(a => a.order.rally))) {
      if (!plans.has(rally)) plans.set(rally,{contact:0,swap:0});
      coordinate(live.filter(a => a.order.rally === rally),plans.get(rally),dt,s);
    }
  };
};
