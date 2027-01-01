"use strict";

// Friendly actors belong to the current round, outside patrols, spawns and loot.
window.createPortAllies = function createPortAllies({
  settings: initial,
  installing, suppressed,
  player, open, move, clear, raycastToCovers, say, onCommand, onStep, planner, cover, survival, soldier, shoot, hitTest, random, visible, evade, barrelInLane,
}) {
  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const point = p => ({ x: p.x, y: p.y });
  const trail = [point(player)];
  const members = [];
  let heading = player.angle, course = heading, combatTime = 0, still = 0;
  const turn = (from, to, limit) => from + Math.max(-limit, Math.min(limit,
    Math.atan2(Math.sin(to - from), Math.cos(to - from))));

  function slot(a) {
    const back = a.support ? 70 : 51;
    const side = a.side * (a.support ? 44 : 41);
    return {
      x: player.x - back * Math.cos(heading) - side * Math.sin(heading),
      y: player.y - back * Math.sin(heading) + side * Math.cos(heading),
    };
  }

  for (const support of [false, true]) {
    const a = {
      id: support ? "03" : "02", name: support ? "Heap" : "Stack", support,
      color: support ? "#81baff" : "#63f3ce", side: support ? 1 : -1,
      hp: 100, angle: heading + (support ? 1.95 : -.55), shootT: 0, hitT: 0, lock: 0, evaluate: 0, blocked: 0, followT: 0, replan: 0,
      rule: "return", order: null, focus: null,
      med: { kits: initial.allyKits, spent: 0, requested: false, duration: 0, elapsed: 0, cooldown: 0, unsafe: 0 },
      anchor: point(player), waiting: null, speed: 0, watch: 0, sweep: 0,
      rounds: 30, reserve: 90, reload: 0, cooldown: 0, burst: 0, aim: 0,
      profile: { role: "regular", speed: 1 }, status: "警戒",
    };
    const free = p => open(player, p) && members.every(b => distance(p, b) > 14);
    let spawn = slot(a);
    if (!free(spawn)) {
      const options = [];
      for (const r of [support ? 82 : 64, 52, 36, 20]) for (let i = 0; i < 12; i++) {
        options.push({ x: player.x + r * Math.cos(i * Math.PI / 6), y: player.y + r * Math.sin(i * Math.PI / 6) });
      }
      spawn = options.find(free) ?? player;
    }
    Object.assign(a, point(spawn));
    members.push(a);
  }
  const team = [player, ...members];
  const withdraw = window.createPortRetreat({ members, player, open, clear, route, raycastToCovers, say, abandon });

  // Use the leader's actual trail through tight turns.
  function follow(a, dt, file) {
    const path = a.recovery?.path;
    if (path?.length) {
      while (path.length && distance(a, path[0]) <= 2) path.shift();
      if (path.length && !(distance(a, player) < 26 && open(a, player))) return path[0];
      a.recovery = null;
      a.followT = 0;
      a.path = null;
      a.replan = 0;
    }
    // A small adjustment by the leader should not move the whole fireteam.
    if (!a.following) {
      if (distance(a.anchor, player) < 8 && distance(a, player) < 115) return a;
      if (a.waiting === null) a.waiting = a.support ? .4 + random() * .3 : .2 + random() * .2;
      a.waiting -= dt;
      if (a.waiting > 0 && distance(a, player) < 115) return a;
      a.waiting = null;
      a.following = true;
      a.followT = 0;
    }
    a.replan -= dt;
    a.followT -= dt;
    if (a.followT <= 0) {
      a.followT = .1;
      const formation = file ? null : slot(a);
      const gap = file ? (a.support ? 68 : 38) : (a.support ? 54 : 28);
      let goal = formation;
      if (file || !open(player, goal) || !open(a, goal)) {
        let remaining = gap;
        goal = player;
        for (const p of trail) {
          remaining -= distance(goal, p);
          goal = p;
          if (remaining <= 0) break;
        }
        // A leader backing out of cover folds the trail back on itself.
        // Let them pass instead of walking up to the exposed turnaround.
        if (file && distance(goal, player) < gap - 6 && distance(a, player) < gap + 16) goal = a;
        else if (remaining > 0 && distance(a, player) < gap + 6) goal = a;
        if (!open(a, goal)) {
          // In single file, never skip ahead of the assigned trail position.
          const first = file ? trail.indexOf(goal) : 0;
          const waypoint = trail.find((p,i) => i >= first && open(a, p));
          if (waypoint) goal = waypoint;
          else {
            if (a.replan <= 0) {
              a.path = planner.investigationPath(a, point(goal));
              a.replan = .55;
            }
            while (a.path?.length && distance(a, a.path[0]) < 2) a.path.shift();
            goal = a.path?.[0] ?? a;
          }
        }
      }
      // Settle on the protected side of a nearby obstacle where possible.
      if (still > .3 && goal === formation) {
        for (const [x, y] of [[1,0], [-1,0], [0,1], [0,-1]]) {
          const near = { x: goal.x + x * 9, y: goal.y + y * 9 };
          const far = { x: goal.x + x * 20, y: goal.y + y * 20 };
          if (open(goal, near) && !open(near, far) && open(a, near)) {
            goal = near;
            break;
          }
        }
      }
      a.goal = point(goal);
      if (still > .4 && distance(a, goal) < 3 && distance(a, player) < 115 && open(a, player)) {
        a.following = false;
        a.anchor = point(player);
      }
    }
    return a.goal;
  }

  // The preview and the simulation share exact waypoints. A patrol search
  // may end at the closest reachable node, which is not a valid move order.
  function route(a, destination, localOnly = false) {
    if (!open(destination, destination)) return null;
    if (open(a, destination)) return [point(destination)];
    // Prefer short local detours over patrol nodes on the far side of a building.
    const d = distance(a,destination);
    const dx = (destination.x-a.x)/d, dy = (destination.y-a.y)/d;
    for (const width of [18,36,64,96]) for (const sign of [1,-1]) {
      const mid = { x:(destination.x+a.x)/2 - dy*sign*width, y:(destination.y+a.y)/2 + dx*sign*width };
      if (open(a,mid) && open(mid,destination)) return [mid,point(destination)];
    }
    if (localOnly) return null;
    const path = planner.investigationPath(a, destination);
    if (path.length && distance(path.at(-1), destination) < 1) return path.map(point);
    return null;
  }

  // Sample net displacement so shuffling against a corner still counts as stalled.
  function recoverFollow(a, goal, dt, file) {
    const r = a.recovery ??= { origin: point(a), elapsed: 0, path: [] };
    if (distance(a, r.origin) >= 6) {
      r.origin = point(a);
      r.elapsed = 0;
    }
    const previous = r.elapsed;
    r.elapsed += dt;
    const local = previous < .8 && r.elapsed >= .8;
    if (!local && r.elapsed < 1.5) return goal;

    // Give a moving squadmate time to clear the doorway before passing.
    const other = members[0];
    if (!file && local && a.support && other.hp > 0 && distance(a, other) < 23 && open(a, other)) {
      const angle = Math.atan2(other.y - a.y, other.x - a.x);
      for (const width of [24, 15, 11]) for (const sign of [1, -1]) {
        const side = { x: other.x - Math.sin(angle) * width * sign,
          y: other.y + Math.cos(angle) * width * sign };
        if (open(a, side) && open(side, goal) && distance(side, goal) > 2) {
          r.path = [side, point(goal)];
          return side;
        }
      }
    }
    if (local && r.path.length) return goal;

    // Wait in line rather than detouring around the point man.
    if (file && a.support && other.hp > 0 && distance(a, other) < 23 && open(a, other)) return goal;
    const formation = slot(a);
    const destination = open(player, formation) && distance(a, formation) > 6 ? formation : player;
    const path = file ? route(a, goal, local) :
      route(a, destination, local) ?? (destination !== player && route(a, player, local));
    if (!local) {
      r.elapsed = 0;
      r.origin = point(a);
    }
    if (path && (!local || path.length > 1 || distance(goal, path[0]) > 2)) {
      r.path = path;
      return path[0];
    }
    return goal;
  }

  function stopTreatment(a) {
    a.med.duration = a.med.elapsed = 0;
  }

  function setKits(limit) {
    for (const a of members) {
      a.med.kits = Math.max(0, limit - a.med.spent);
      if (!a.med.kits) {
        a.med.requested = false;
        stopTreatment(a);
      }
    }
  }

  function wounded(a, settings) {
    a.med.unsafe = settings.allySafeTime;
    stopTreatment(a);
    if (a.hp <= 0) a.med.requested = false;
    else if (a.hp <= settings.allyCritical) say(a, "serious", 2, 8, "serious" + a.id);
  }

  function requestTreatment(a, requested) {
    if (!a.hp || !a.med.kits || a.hp >= 100) return;
    a.med.requested = requested;
    if (requested) say(player, "medOrder", 2, 0, "medOrder", () => a.hp > 0 && a.med.requested, a.name + "，");
  }

  // Only a known, unobstructed threat can veto treatment. Recheck while
  // dressing so an approaching enemy or a disappearing smoke screen matters.
  function safeToTreat(a, partner, combat, settings) {
    const m = a.med, o = a.order;
    if (m.unsafe > 1e-8 || a.hitT > 0 || a.dodge || a.reload || a.shootT > 0 || a.regroup) return false;
    if (a.target && clear(a, a.target)) return false;
    for (const info of reports.values()) {
      if (distance(a, info) <= range(a) && clear(a, info)) return false;
    }
    if (a.focus && a.hp > settings.allyCritical) return false;
    if (o?.kind === "retreat") {
      if (o.goal || (!m.duration && !o.done && !o.handoff)) return false;
      if (!o.done && (partner.hp <= 0 || partner.order?.rally !== o.rally)) return false;
    } else if (o?.path.length || o?.blocked) return false;
    if (!combat) return true;
    if (partner.hp > 0 && partner.med.duration) return false;
    if (o?.kind === "cover" || o?.kind === "retreat") {
      if (!partner.hp || partner.reload || !partner.rounds || partner.dodge || partner.order?.goal ||
          partner.rule === "silent" || distance(a, partner) > settings.withdrawLead) return false;
    }
    return true;
  }

  function updateMedicine(dt, settings) {
    const combat = combatTime > 0 || members.some(a => a.hp > 0 && a.target);
    const [first, second] = members;
    // Preserve a treatment in progress, then prioritise the more serious wound.
    const reverse = !first.med.duration && (second.med.duration || second.hp < first.hp);
    for (const a of reverse ? [second, first] : members) {
      if (!a.hp || a.flashT > 0) continue;
      const m = a.med, partner = a === first ? second : first;
      m.cooldown = Math.max(0, m.cooldown - dt);
      m.unsafe = Math.max(0, m.unsafe - dt);
      if (!m.kits || a.hp >= 100 || m.cooldown > 1e-8) continue;
      const threshold = settings.reserveKit && m.kits === 1 ? settings.allyCritical :
        Math.max(settings.allyHealAt, settings.allyCritical);
      if (a.aid || a.guarding || (!m.duration && !m.requested && a.hp > threshold)) continue;
      if (!safeToTreat(a, partner, combat, settings)) {
        if (m.duration) {
          stopTreatment(a);
          say(a, "interrupted", 1, 5);
        }
        continue;
      }
      if (!m.duration) {
        m.duration = settings.allyHealTime;
        a.aim = a.burst = a.speed = 0;
        a.suppression = null;
        const supported = combat && partner.hp > 0 && partner.rounds && !partner.reload &&
          !partner.dodge && partner.rule !== "silent";
        say(a, supported ? "needCover" : "dressing", 1, 4, "med" + a.id, () => !!m.duration);
        if (supported) say(partner, "medCover", 1, 6, "medCover", () => !!m.duration && !partner.med.duration);
      }
      m.elapsed += dt;
      if (m.elapsed + 1e-8 < m.duration) continue;
      a.hp = Math.min(100, a.hp + settings.allyHeal);
      m.kits--;
      m.spent++;
      m.cooldown = settings.allyHealCooldown;
      m.requested = false;
      stopTreatment(a);
      say(a, m.kits ? "treated" : "outOfKits", 1);
    }
  }

  function command(a, order, rule) {
    if (a.hp <= 0) return;
    a.commandId = (a.commandId || 0) + 1;
    onCommand(a, order, rule);
    a.suppression = null;
    if (rule) a.rule = rule;
    if (order) {
      stopTreatment(a);
      a.recovery = null;
      a.focus = null;
      a.awaitingJoin = order.kind === "follow";
      a.opened = false;
      a.watch = 0;
      if (order.kind === "focus") {
        if (a.order?.kind === "retreat") a.order = null;
        a.focusOrigin = point(a);
        a.focus = { id: order.id, ...point(order), life: 3 };
      } else {
        a.order = order.kind === "follow" ? null : { ...order, path: order.path.map(point) };
        a.following = true;
        a.followT = 0;
      }
      a.regroup = false;
      a.target = a.info = null;
      a.aim = a.burst = a.stuck = 0;
      abandon(a);
    }
    scanTime = 0;
  }

  function sector(a, e) {
    const o = a.order;
    return o?.kind === "cover" && Math.cos(Math.atan2(e.y - o.y, e.x - o.x) - o.angle) >= .5;
  }

  function inArea(a, p) {
    if (a.focus) return distance(a.focusOrigin, p) <= 60;
    if (!a.order) return distance(p, player) < 160;
    return distance(p, a.order) <= ({ move: 38, hold: 10, cover: 24 })[a.order.kind];
  }

  function waypoint(a) {
    const o = a.order;
    if (!o || a.focus) return null;
    while (o.path.length && distance(a, o.path[0]) <= 2) o.path.shift();
    if (o.blocked) return a;
    if ((o.path.length && !open(a, o.path[0])) || (!o.path.length && !inArea(a, a))) {
      const path = route(a, o);
      if (!path) {
        o.blocked = true;
        say(a, "blocked", 2, 0, "blocked", () => a.order === o && o.blocked);
        return a;
      }
      o.path = path;
    }
    o.blocked = false;
    // Check the centre of the requested sector once on arrival. A wall directly
    // in front of the marker may still leave a usable shoulder on either side.
    if (o.kind === "cover" && !o.path.length && !o.checked) {
      o.checked = true;
      const dx = Math.cos(o.angle), dy = Math.sin(o.angle);
      for (const side of [0, 12, -12, 22, -22]) {
        const p = { x: a.x - dy * side, y: a.y + dx * side };
        const end = { x: p.x + dx * 48, y: p.y + dy * 48 };
        if (!inArea(a, p) || !open(a, p) || !clear(p, end)) continue;
        if (side) o.path.push(p);
        return o.path[0];
      }
      o.obscured = true;
    }
    return o.path[0];
  }

  // Reports are snapshots. A teammate can investigate a report, but only
  // direct sight can supply a live target for the gun.
  const reports = new Map(), seen = new Map();
  let scanTime = 0, rallyTime = 0;
  const range = a => a.support ? 300 : 240;
  function contact(a, e, multiple) {
    const angle = Math.atan2(e.y - player.y, e.x - player.x) - player.angle;
    const direction = Math.cos(angle) < -.7 ? "rear" : Math.cos(angle) > .7 ? "front" :
      Math.sin(angle) > 0 ? "right" : "left";
    const event = direction !== "rear" && multiple ? "group" : direction;
    say(a, event, event === "rear" ? 3 : 1, 5, "contact", () => e.hp > 0 && clear(a, e));
  }

  function scan(enemies, inside) {
    const fresh = [];
    const sightings = new Map();
    for (const e of enemies) {
      if (e.hp <= 0 || player.melee?.target === e) continue;
      const observers = members.filter(a => {
        if (a.hp <= 0 || a.flashT > 0 || a.regroup || (!inside(e) && !a.order && !a.focus)) return false;
        const d = distance(a, e);
        if (d > range(a)) return false;
        if (!combatTime && a.focus?.id !== e.id && !sector(a, e) && !e.shootT && d > 36 &&
            (e.x - a.x) * Math.cos(a.angle) + (e.y - a.y) * Math.sin(a.angle) < d * .34) return false;
        return clear(a, e);
      });
      const observed = visible(e) && clear(player,e);
      if (!observers.length && !observed) continue;
      if (observed) seen.set(e.id, { ...point(e), id:e.id, life:3 });
      const threat = e.confirmed || e.shootT > 0;
      const report = { ...point(e), id: e.id, life: 3, shared: observers.length > 0,
        threat, attacking: threat ? e.focusId : null };
      const previous = reports.get(e.id);
      if (observers.length && !previous?.shared) fresh.push([observers[0], e]);
      if (observers.length && threat && previous && !previous.threat) say(observers[0], "alert", 2, 10);
      reports.set(e.id, report);
      for (const a of members) if (a.focus?.id === e.id) a.focus = { ...report };
      sightings.set(e, observers);
    }
    if (fresh.length) {
      const rear = fresh.find(([,e]) => (e.x - player.x) * Math.cos(player.angle) +
        (e.y - player.y) * Math.sin(player.angle) < -.7 * distance(player, e));
      contact(...(rear ?? fresh[0]), fresh.length > 1);
    }
    for (const a of members) {
      if (a.hp <= 0 || a.flashT > 0 || a.regroup) continue;
      let best = null, score = Infinity;
      for (const [e, observers] of sightings) {
        if (!observers.includes(a) || (a.focus && a.focus.id !== e.id)) continue;
        const info = reports.get(e.id);
        const d = distance(a, e);
        if (!a.focus && a.order?.kind === "cover" && !sector(a, e) && d > 38) continue;
        const priority = d - (sector(a, e) ? 400 : 0) - (e === a.target ? 32 : 0) - (info.threat ? 35 : 0)
          - (info.attacking === "player" ? (a.support ? 90 : 55) : 0)
          - (!a.support && distance(e, player) < 50 ? 100 : 0) - (d < 38 ? 125 : 0);
        if (priority < score) {
          best = e;
          score = priority;
        }
      }
      if (a.target !== best) {
        if (best || a.target?.hp <= 0) a.suppression = null;
        a.aim = a.burst = 0;
        if (best && a.info?.id !== best.id) a.evaluate = 0;
      }
      a.target = best;
      a.info = reports.get(best?.id ?? a.info?.id) ?? null;
      if (a.focus) a.info = a.focus;
      else if (!best && a.order?.kind === "cover") a.info = a.suppression ?? null;
      else if (!best && combatTime) {
        const previous = a.info?.id;
        let cost = Infinity;
        for (const info of reports.values()) {
          const value = distance(a, info) - (info.threat ? 55 : 0) - (info.id === previous ? 40 : 0)
            - (info.attacking === "player" ? 65 : 0) - info.life * 25;
          if (value < cost) {
            a.info = info;
            cost = value;
          }
        }
      }
    }
  }

  function blocked(a, from, target) {
    return barrelInLane(from, target) || team.some(p => p !== a && p.hp > 0 && hitTest(from, target, p, 8));
  }

  function abandon(a) {
    a.shelter = a.post = null;
    a.lock = a.evaluate = a.blocked = 0;
  }

  // Score world-space positions only on a decision tick. A useful firing
  // lane has inertia so a strafing leader cannot drag both shooters along.
  function choosePost(a, info, settings, danger) {
    const other = members[a.support ? 0 : 1];
    const partner = other.shelter?.peek ?? other.post ?? other;
    const near = a.support ? 120 : 60, far = a.support ? 230 : 140;
    const allowed = p => inArea(a, p);
    function value(p, travel, box) {
      const d = distance(p, info);
      if (d > range(a) || d < 28 || !allowed(p) || blocked(a, p, info)) return -Infinity;
      if (!box && !clear(p, info)) return -Infinity;
      const cross = Math.abs((p.x - info.x) * (player.y - info.y) - (p.y - info.y) * (player.x - info.x));
      const angle = cross / Math.max(1, d * distance(player, info));
      const crowded = other.hp > 0 && distance(partner, p) < 32;
      const protection = box ? (a.support ? 46 : 35) * (box.low ? settings.lowProtection / 100 : 1) : 0;
      const approach = Math.max(0, d - far);
      const exposure = travel > 10 && hitTest(a, p, info, 42);
      return 40 + protection + Math.min(1, angle * 3) * 25 + (d >= near && d <= far ? 15 : 0)
        - travel * (a.support ? .38 : .23) - (crowded ? 35 : 0) - (exposure ? 40 : 0)
        - (a.order ? distance(p, a.order) * .35 : Math.max(0, distance(p, player) - 120) * .5) - approach * (a.support ? .15 : .4)
        - Math.max(0, near - d) * .35;
    }
    let best = point(a), score = value(a, 0) + (a.support ? 20 : 9);
    if (danger) score -= 25;
    const slot = settings.useCover && distance(a, info) >= settings.breakDistance &&
      cover.select(a, info, members, settings, allowed, (peek, hide, travel, box) =>
        !allowed(hide) || distance(hide, player) < 16 ? Infinity : -value(peek, travel, box));
    // Check both shoulders before committing to a longer flank.
    const bearing = Math.atan2(info.y - a.y, info.x - a.x);
    const dx = Math.cos(bearing), dy = Math.sin(bearing);
    const forward = Math.min(a.support ? 44 : 80, Math.max(0, distance(a, info) - far));
    const candidates = a.hp <= settings.allyCritical ? [[-16,12], [0,12], [-24,24]] :
      !a.focus && a.order?.kind === "hold" ? [[0,8]] :
      a.focus ? [[0,12], [0,24], [0,40], [0,56], [20,24]] : [[0,16], [0,34], [0,56], [forward,24], [forward,48], [-22,24]];
    for (const [along, side] of candidates) {
      for (const sign of [a.side, -a.side]) {
        const p = { x: a.x + dx * along - dy * side * sign, y: a.y + dy * along + dx * side * sign };
        if (distance(p, player) < 18 || hitTest(a, p, player, 13) || !open(a, p)) continue;
        const rank = value(p, distance(a, p));
        if (rank > score) {
          score = rank;
          best = p;
        }
      }
    }
    if (slot && (-slot.score > score || danger)) {
      a.shelter = { ...slot, phase: "move", shots: 0, time: 0, target: point(info) };
      a.post = slot.peek;
    } else {
      a.post = best;
    }
    a.lock = score === -Infinity && !a.shelter ? 0 : a.support ? 4 : 2.5;
    a.evaluate = .5;
    a.blocked = 0;
  }

  function combatGoal(a, dt, settings) {
    const info = a.info;
    if (!info) {
      abandon(a);
      return a;
    }
    const urgent = a.hp <= settings.allyCritical || (a.med.requested && !a.focus);
    const danger = urgent || a.underFire > 0 || !!a.reload || !a.rounds;
    const close = a.target && distance(a, info) < settings.breakDistance;
    const checkingLane = !a.shelter || a.shelter.phase === "fire";
    const obstructed = checkingLane && (!a.target || blocked(a, a, info));
    a.blocked = obstructed ? a.blocked + dt : 0;
    a.evaluate -= dt;
    a.lock -= dt;
    if (close && !obstructed && !danger) {
      abandon(a);
      return a;
    }
    const wait = a.focus ? .18 : a.order?.kind === "cover" ? .35 : .8;
    if (a.target && obstructed && !danger && !a.post && !a.shelter && a.blocked < wait) return a;
    if (a.blocked >= .8 && a.evaluate <= 0 && (!a.post || distance(a, a.post) < 3 || a.shelter)) abandon(a);
    if (!a.shelter && a.evaluate <= 0 && (!a.post || a.lock <= 0 || danger)) {
      // Finish the opening burst before moving off a usable lane. Keep one
      // gun up while the other member crosses to cover.
      const partner = members[a.support ? 0 : 1];
      if (a.target && !obstructed && !danger &&
          (!a.opened || (partner.hp > 0 && partner.shelter?.phase === "move"))) return a;
      choosePost(a, info, settings, danger);
      if (obstructed && (a.focus || a.order?.kind === "cover")) {
        const serial = a.commandId;
        say(a, distance(a, a.post) > 3 ? "shift" : "lane", 1, 7, "lane" + a.id,
          () => a.commandId === serial && !!a.info);
      }
    }
    if (a.shelter) {
      const goal = cover.step(a, info, !!a.target, members, settings,
        p => inArea(a, p), dt, !!a.reload || !a.rounds || (urgent && a.med.kits > 0), false);
      if (goal) return goal;
      abandon(a);
    } else a.underFire = Math.max(0, (a.underFire || 0) - dt);
    return a.post ?? a;
  }

  function fire(a, target, dt, suppressing = false) {
    a.aim += dt;
    if (a.aim < (suppressing ? 0 : a.focus ? .25 : a.support ? .55 : .45) || a.cooldown > 0 || a.reload || !a.rounds) return;
    if (distance(a, target) > range(a) || !clear(a, target)) return;
    if (blocked(a, a, target)) {
      a.status = "让枪线";
      return;
    }
    if (!a.burst) a.burst = suppressing ? target.remaining : (a.support ? 4 : 2) + Math.floor(random() * 3);
    if (!shoot(a, target)) return;
    if (suppressing) {
      if (--target.remaining === 0) a.suppression = null;
      say(a, "suppress", 1, 7);
    } else {
      if (!a.focus && sector(a, target) && !a.order.path.length) {
        a.suppression = { ...point(target), id: target.id, remaining: 2, life: .85 };
      }
      if (!a.opened) say(a, "firing" + a.id, 0, 10, "fire");
    }
    a.rounds--;
    if (!a.reserve && !a.rounds) say(a, "empty", 2);
    else if (!a.reserve && a.rounds === 10) say(a, "low", 1);
    a.shootT = .08;
    if (a.burst === 1) a.opened = true;
    if (a.shelter) a.shelter.shots++;
    a.cooldown = --a.burst ? 1 / 6 : a.support ? .48 : .65;
  }

  function tick(dt, enemies, settings, inside) {
    still += dt;
    if (distance(player, trail[0]) >= 4) {
      still = 0;
      course = Math.atan2(player.y - trail[0].y, player.x - trail[0].x);
      if (window.operationMap === "villa" && distance(player, trail[0]) > 32) trail.length = 0;
      trail.unshift(point(player));
      if (trail.length > 80) trail.pop();
    }
    heading = turn(heading, course, 2.6 * dt);
    combatTime = Math.max(0, combatTime - dt);
    const planting = !!installing?.();
    const stealth = window.operationMap === "villa" && (player.sneaking || planting);
    // Recognition alone is not incoming fire. Keep explicit attack orders
    // and actual exchanges of fire independent of the leader's stance.
    if ((player.shootT && (!stealth || !suppressed())) || player.hitT || members.some(a => a.hitT > 0) ||
        enemies.some(e => e.hp > 0 && ((!stealth && e.confirmed) || (e.shootT > 0 && distance(player, e) < 220 &&
          team.some(p => p.hp > 0 && clear(p, e)))))) combatTime = 2;
    rallyTime = combatTime ? 2 : Math.max(0, rallyTime - dt);
    for (const [id, info] of seen) if ((info.life -= dt) <= 0) seen.delete(id);
    for (const [id, info] of reports) {
      info.life -= dt;
      if (info.life <= 0 || !enemies.some(e => e.id === id && e.hp > 0)) reports.delete(id);
    }
    for (const a of members) {
      const gap = distance(a, player);
      if (a.focus && ((a.focus.life -= dt) <= 0 || !enemies.some(e => e.hp > 0 && e.id === a.focus.id))) {
        const confirmed = a.target?.id === a.focus.id && a.target.hp <= 0 && clear(a, a.target);
        say(a, confirmed ? "cleared" : "lost", 2, 1, "focusEnd");
        a.focus = a.target = a.info = null;
        a.aim = a.burst = 0;
        abandon(a);
        scanTime = 0;
      }
      a.regroup = !a.aid && !a.guarding && !a.order && !a.focus && (gap > 160 || (a.regroup && gap > 105));
      if (a.suppression && !reports.has(a.suppression.id)) a.suppression = null;
      if (a.info && !reports.has(a.info.id)) a.info = null;
      if (a.target?.hp <= 0 || a.regroup || player.melee?.grab) {
        a.target = a.info = null;
        a.aim = a.burst = 0;
        abandon(a);
      }
    }
    scanTime -= dt;
    if (scanTime <= 0 && !player.melee?.grab) {
      scan(enemies, inside);
      scanTime = .1;
    }
    for (const a of members) {
      if (a.hp <= 0 || a.flashT > 0) continue;
      const threat = a.dodge?.threat;
      a.dodge = evade(a, settings, dt);
      if (a.dodge && a.dodge.threat !== threat) say(a, "grenade", 3, 3);
    }
    if (!members.some(a => a.aid || a.guarding) && members.some(a => a.order?.kind === "retreat")) withdraw(dt,settings);
    updateMedicine(dt, settings);
    for (const a of members) {
      if (a.hp <= 0) continue;
      cover.tickEntry?.(a,dt);
      survival.tickDanger(a,settings,dt);
      const file = stealth && !a.order && !a.focus && !a.aid && !a.guarding &&
        !a.dodge && (a.rule === "silent" || (a.rule === "return" && !combatTime));
      if (file !== !!a.inFile) {
        a.inFile = file;
        a.followT = a.replan = 0;
        a.path = a.recovery = null;
      }
      a.sneaking = player.sneaking || file;
      a.shootT = Math.max(0, a.shootT - dt);
      a.hitT = Math.max(0, a.hitT - dt);
      a.cooldown = Math.max(0, a.cooldown - dt);
      if (a.flashT > 0) {
        a.aim = a.burst = a.speed = 0;
        a.stepping = a.sprinting = false;
        a.status = "震撼中";
        soldier.update(a, 0, 0, dt);
        continue;
      }
      if (a.med.duration) {
        a.stepping = a.sprinting = false;
        a.status = "包扎中";
        a.destination = point(a);
        soldier.update(a, 0, 0, dt);
        continue;
      }
      if (a.suppression && (a.suppression.life -= dt) <= 0) a.suppression = null;
      if (!a.dodge && !a.rounds && a.reserve && !a.reload) {
        a.reloadWait = 0;
        a.reload = 1.25;
        if (combatTime) say(a, "reload", 0, 6, "reload", () => !!a.reload);
      }
      if (a.reload && !a.dodge && !survival.waitForCover(a,settings,dt)) {
        a.reload = Math.max(0, a.reload - dt);
        if (!a.reload) {
          a.rounds = Math.min(30, a.reserve);
          a.reserve -= a.rounds;
        }
      }
      const gap = distance(a, player);
      const suppress = !a.target && a.suppression && !a.focus && a.rule !== "silent" &&
        (a.rule === "free" || combatTime) && a.suppression;
      const quiet = player.melee?.grab || (!a.focus && (a.rule === "silent" ||
        (a.rule === "return" ? !combatTime : !a.target && !combatTime && !suppress)));
      const target = a.target;
      const fighting = !quiet && !a.regroup;
      const observing = !file && quiet && target?.recognizing && target.recognition >= settings.observeAt / 100;

      const o = a.aid || a.guarding ? null : a.order;
      const retreat = o?.kind === "retreat";
      const via = !a.dodge && (a.aid ? a.aid.goal : a.guarding ? null : retreat ? o.goal : waypoint(a));
      if (!retreat && !a.dodge && !via && !a.focus && o && !o.arrived) {
        o.arrived = true;
        const result = {move:"arrived", hold:"held", cover:o.obscured ? "lane" : "ready"}[o.kind];
        say(a, result, 2, 0, result, () => a.order === o && !a.focus && !o.blocked);
      }
      if (a.awaitingJoin && gap < 90 && open(a, player)) {
        a.awaitingJoin = false;
        say(a, "joined", 2, 1, "joined", () => !a.order && !a.focus);
      }
      const canReact = !a.dodge && !via && !retreat && !a.aid && !a.guarding &&
        !a.regroup && !a.smokeThrow && !a.inFile && !player.melee?.grab;
      const allowed = p => inArea(a,p) && distance(p,player) >= 16;
      const response = canReact && survival.respond(a,a.info || a.shelter?.target,settings,dt,true,allowed);
      if (!canReact) a.defense = a.fallback = null;
      const defensive = !!a.reload || !a.rounds || observing || !!response;
      let goal, tracking = false;
      if (a.dodge) {
        a.following = true;
        a.followT = 0;
        abandon(a);
        goal = a.dodge.point;
      } else if (via) {
        abandon(a);
        goal = via;
      } else if (retreat || a.aid || a.guarding) {
        goal = a;
      } else if (response) {
        a.post = null;
        goal = cover.step(a,response.target,!!target,members,settings,allowed,dt,true) || response.point;
      } else if (suppress && !quiet) {
        goal = a;
      } else if (fighting) {
        a.following = true;
        a.followT = 0;
        if (!a.focus && o?.kind === "hold" && !target) {
          abandon(a);
          goal = open(a, o) ? o : a;
        } else goal = combatGoal(a, dt, settings);
      } else if (a.order) {
        abandon(a);
        a.aim = a.burst = 0;
        a.opened = false;
        goal = o.kind === "hold" && open(a, o) ? o : a;
      } else {
        a.opened = false;
        a.aim = a.burst = 0;
        if (!observing) abandon(a);
        const shelter = observing && cover.step(a, target, true, members, settings,
          p => distance(p, player) < 112, dt, true);
        goal = shelter || ((file && planting) || (rallyTime && !a.regroup) ? a : follow(a, dt, file));
        if (!file && target && !shelter && gap < 112 && distance(goal, target) < distance(player, target) + 12) goal = a;
        tracking = !shelter && goal !== a && a.following && !observing && !a.focus;
      }
      if (tracking) goal = recoverFollow(a, goal, dt, file);
      else a.recovery = null;
      a.destination = point(goal);
      const d = distance(a, goal);
      const top = a.dodge ? a.dodge.speed : response ? response.speed : via ? (a.sneaking ? 23 : 45) : fighting ? 37 : a.sneaking ? 23 : gap > 115 || player.sprinting ? 70 : 45;
      const desired = d < (a.shelter ? .6 : 2) ? 0 : Math.min(top, Math.sqrt(320 * d));
      a.speed += Math.max(-180 * dt, Math.min(125 * dt, desired - a.speed));
      if (file) a.speed = Math.min(a.speed,23);
      const step = desired ? Math.min(1, a.speed * dt / d) : 0;
      let mx = (goal.x - a.x) * step, my = (goal.y - a.y) * step;
      for (const other of team) {
        if (other === a || other.hp <= 0) continue;
        const gapNow = distance(a, other);
        if (gapNow > 23) continue;
        const approaching = distance({ x: a.x + mx, y: a.y + my }, other) < gapNow;
        // Yield along the file instead of stepping sideways out of cover.
        if (file && (other === player || a.support) && gapNow > 0 && open(a, other)) {
          if (planting || (!approaching && gapNow >= 20)) continue;
          const back = Math.min(23*dt, Math.max(0,20-gapNow)) / gapNow;
          mx = (a.x-other.x)*back;
          my = (a.y-other.y)*back;
          break;
        }
        if (other !== player && !a.aid && !a.dodge && a.support && approaching && gapNow < 21 && !fighting && !via &&
            !a.order && !a.recovery?.path.length && open(a, other)) {
          // Queue behind 02 through a choke point.
          mx = my = a.speed = 0;
          break;
        }
        if (other === player && !a.aid && !a.guarding && !a.dodge && !via && gapNow < 16 && (approaching || gapNow < 12)) {
          const side = a.side * Math.min(34 * dt, 23 - gapNow);
          mx = -Math.sin(heading) * side;
          my = Math.cos(heading) * side;
        }
      }
      const next = cover.advanceEntry?.(a,goal,settings,dt,true,
        response || (fighting && !via && !retreat && !a.aid && !a.guarding && !suppress && !a.regroup && !quiet)) ?? move(a, mx, my);
      const dx = next.x - a.x, dy = next.y - a.y;
      a.stepping = Math.hypot(dx, dy) > .001;
      a.stuck = fighting && d > 3 && !a.stepping ? (a.stuck || 0) + dt : 0;
      if (a.stuck >= .8) {
        abandon(a);
        a.stuck = 0;
      }
      a.sprinting = a.stepping && a.speed > 55;
      const planted = soldier.update(a, dx, dy, dt);
      a.x = next.x;
      a.y = next.y;
      if (planted && !a.entry) onStep?.(a, Math.atan2(dy, dx));
      const searching = !a.focus && o?.kind === "hold" && !target;
      const look = (a.aid && !a.aid.defend) || searching || (retreat && via) ? null : target ?? (suppress || null) ?? (fighting || rallyTime ? a.info : null) ?? a.shelter?.target;
      a.watch -= dt;
      if (a.watch <= 0) {
        a.watch = 1.5 + random() * 2;
        if (o?.kind === "hold") a.guardAngle = (a.guardAngle ?? a.angle) + Math.PI / 2;
        a.sweep = (random() - .5) * (a.support ? 1.4 : .9);
      }
      const facing = a.smokeThrow ? a.smokeThrow.angle : a.aid?.treating ? a.angle : look ? Math.atan2(look.y - a.y, look.x - a.x) : a.stepping ?
        Math.atan2(dy, dx) : retreat ? o.angle + Math.PI : o?.kind === "cover" ? o.angle : o?.kind === "hold" ? a.guardAngle ?? a.angle : heading + a.side * (a.support ? 1.95 : .55) + a.sweep;
      a.angle = turn(a.angle, facing, dt * (look || a.stepping ? 5 : 1.45));
      const phase = a.shelter?.phase;
      const moving = d > 2;
      a.status = a.dodge ? "避雷" : a.entry ? (a.entry.slide ? "滑铲" : "翻滚") : response ? response.reason : a.smokeThrow ? "投烟" : a.aid?.hold || (a.aid ? (a.aid.treating ? "抢救中" : "前往救援") : a.guarding ? "掩护救援" : retreat ? o.role : a.reload ? "换弹" : !a.rounds ? "弹尽" : a.regroup ? "归队" :
        a.focus ? "集火" : a.order?.blocked ? "受阻" : via ? "移动" : file ? (planting ? "静默警戒" : a.stepping ? "潜行跟随" : "静默观察") : suppress ? "压制" :
        phase === "hide" ? "隐蔽" : phase === "peek" ? "探身" : phase === "move" || phase === "retreat" ? "寻掩体" :
        fighting && moving ? "侧移" : target ? (quiet ? "监视" : a.support ? "压制" : "射击") :
        a.order ? (a.order.kind === "cover" ? "掩护" : a.order.kind === "hold" ? "坚守" : "就位") :
        rallyTime && a.info ? "搜索" : a.sneaking ? "潜行" : a.stepping ? "跟随" : "警戒");
      if (!a.smokeThrow && (!a.aid || a.aid.defend) && (target || suppress) && fighting && !(retreat && via) && !a.dodge && !defensive && Math.cos(facing - a.angle) > .98 &&
          (!phase || phase === "fire" || (a.entry?.slide && settings.aiSlideFire))) fire(a, target || suppress, dt, !!suppress);
    }
  }

  const strip = document.getElementById("team-status");
  const ui = strip.getContext("2d");
  strip.height = 264;
  strip.hidden = false;
  let previous;
  function panel() {
    const key = members.map(a => [a.hp, a.rounds, a.reserve, a.status, a.smokes, a.med.kits, a.med.requested, Math.ceil(a.down?.left ?? 0), !!a.down?.progress, Math.floor(a.med.elapsed*10)].join("/")).join("|");
    if (key === previous) return;
    previous = key;
    ui.save();
    ui.scale(2, 2);
    ui.textBaseline = "middle";
    for (const a of members) {
      const color = a.down ? "#ff8276" : a.hp ? a.color : "#8b999b";
      ui.fillStyle = a.down ? "#401b21" : "#102122";
      ui.fillRect(0,0,280,64);
      ui.fillStyle = color;
      ui.fillRect(0,0,2,64);
      ui.textAlign = "left";
      ui.font = "bold 13px monospace";
      ui.fillText(a.id+"  "+a.name.toUpperCase(),10,13);
      ui.textAlign = "right";
      ui.font = "bold 12px sans-serif";
      ui.fillText(a.down ? "重伤倒地" : a.hp ? a.status : "阵亡",268,13);
      ui.textAlign = "left";
      if (a.down) {
        ui.font = "bold 16px monospace";
        ui.fillText("✚  "+Math.ceil(a.down.left)+" s",10,41);
        ui.font = "bold 12px sans-serif";
        ui.fillText(a.down.progress ? "抢救中" : "等待救援",100,41);
      } else if (a.hp) {
        ui.font = "bold 11px monospace";
        ui.fillText("HP",10,31);
        ui.fillStyle = "#304344";
        ui.fillRect(33,28,171,6);
        ui.fillStyle = a.hp<=35 ? "#ff8268" : color;
        ui.fillRect(33,28,171*a.hp/100,6);
        if (a.med.duration) {
          ui.fillStyle = "#94f9c8";
          ui.fillRect(33,36,171*a.med.elapsed/a.med.duration,2);
        }
        ui.textAlign = "right";
        ui.fillStyle = "#d3e5df";
        ui.fillText(a.hp+"/100",268,31);
        ui.textAlign = "left";
        ui.font = "12px sans-serif";
        ui.fillText("弹药  "+a.rounds+"/"+a.reserve,10,51);
        ui.fillStyle = a.med.requested ? "#ffce82" : "#88efbd";
        ui.fillText("医疗  ×"+a.med.kits,111,51);
        ui.fillStyle = "#9ad9ff";
        ui.fillText("烟雾  ×"+a.smokes,206,51);
      }
      ui.translate(0,68);
    }
    ui.restore();
  }

  // Live coordinates only decide whether the regular enemy sprite takes precedence.
  // A shared marker always uses the last observed position, even between scans.
  function sharedReports(enemies) {
    const contacts = [];
    for (const e of enemies) {
      const report = reports.get(e.id);
      if (!report?.shared || e.hp <= 0 || report.life <= 1e-9 || visible(e)) continue;
      const { id, x, y, life } = report;
      contacts.push({ id, x, y, life });
    }
    return contacts;
  }

  function reportMarker(c, report, x, y, radius, width) {
    c.save();
    c.lineJoin = "round";
    if (report.life <= 2 + 1e-9) {
      c.globalAlpha = .65 * Math.min(1, report.life);
      // Center a dash on each corner, including at minimap scale.
      const period = radius * Math.SQRT2 / (radius < 5 ? 1 : 2);
      c.setLineDash([period * .58, period * .42]);
      c.lineDashOffset = period * .29;
    }
    c.beginPath();
    c.moveTo(x, y - radius);
    c.lineTo(x + radius, y);
    c.lineTo(x, y + radius);
    c.lineTo(x - radius, y);
    c.closePath();
    c.lineWidth = width * 2.1;
    c.strokeStyle = "#101725dc";
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = "#ffae48";
    c.stroke();
    c.restore();
  }

  function markers(c, cx, cy, debug, contacts) {
    for (const r of contacts) reportMarker(c, r, r.x - cx, r.y - cy, 6.5, 1.35);
    c.save();
    c.font = "bold 7px monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const a of members) {
      if (a.hp <= 0) continue;
      const x = Math.round(a.x - cx), y = Math.round(a.y - cy);
      if (debug) {
        c.save();
        c.lineWidth = 1;
        const line = (p, color) => {
          c.strokeStyle = color;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(p.x - cx, p.y - cy);
          c.stroke();
        };
        if (a.destination) line(a.destination, a.color);
        const post = a.shelter?.hide ?? a.post;
        if (post) {
          c.strokeStyle = a.color;
          c.strokeRect(post.x - cx - 4, post.y - cy - 4, 8, 8);
        }
        c.setLineDash([3, 3]);
        if (a.info) line(a.info, a.target ? "#ff8268" : "#ffcf6e");
        c.restore();
      }
      if (a.med.duration) {
        c.fillStyle = "#09251e";
        c.fillRect(x + 9, y - 22, 10, 10);
        c.fillStyle = "#82ffd0";
        c.fillRect(x + 13, y - 21, 2, 8);
        c.fillRect(x + 10, y - 18, 8, 2);
      }
      c.fillStyle = "#071626e8";
      c.fillRect(x - 8, y - 22, 16, 10);
      c.fillStyle = a.color;
      c.fillText(a.id, x, y - 17);
      c.fillStyle = a.hp < 36 ? "#ff836f" : a.color;
      c.fillRect(x - 8, y - 12, 16 * a.hp / 100, 1.4);
    }
    c.restore();
  }

  function minimap(c, sx, sy, contacts) {
    for (const r of contacts) reportMarker(c, r, r.x * sx, r.y * sy, 3.6, 1.25);
    for (const a of members) {
      if (a.hp <= 0) continue;
      c.fillStyle = a.color;
      c.fillRect(a.x * sx - 1.8, a.y * sy - 1.8, 3.6, 3.6);
    }
  }

  return { members, team, reports, tick, panel, markers, minimap, route, command, wounded, requestTreatment, setKits,
    seen, sharedReports, reportMarker };
};
