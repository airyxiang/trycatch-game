"use strict";

// Assign posts only at spawn. Alert, combat and siege orders always take priority.
window.createPortPatrol = function createPortPatrol(world, points, settings, random, open, player, radius) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clear = (a, b) => open(a.x, a.y, b);
  const pick = list => list[Math.floor(random() * list.length)];
  const zones = world.zones ?? [{ x: 0, y: 0, w: 2000, h: 2000 }];
  const inside = (p, z) => p.x >= z.x && p.y >= z.y && p.x <= z.x + z.w && p.y <= z.y + z.h;
  const nodes = [...points];
  const posts = [];
  for (const room of world.buildings ?? []) {
    const center = room.waypoints[0];
    nodes.push(...room.waypoints, ...room.doors);
    for (const door of room.doors) {
      const angle = door.lateral ? (door.x > center.x ? 0 : Math.PI) : Math.sign(door.y - center.y) * Math.PI / 2;
      const post = { x: door.x + Math.cos(angle) * 18, y: door.y + Math.sin(angle) * 18 };
      if (clear(door, post)) posts.push({ post, angle, room });
    }
  }

  function area(home, zone) {
    return { kind: "area", home, zone, goal: home };
  }

  function assign(e, enemies, mobile) {
    const others = enemies.filter(other => other !== e && other.hp > 0);
    const occupied = others.map(other => other.duty).filter(Boolean);
    const available = p => dist(p, player) >= 420 && others.every(other => dist(p, other) >= 100);
    const count = kind => occupied.filter(d => d.kind === kind).length;
    const files = world.safes.filter(f => !f.collected && !f.officer &&
      !occupied.some(d => d.file === f.number));
    let duty;
    if (!mobile && count("file") < settings.fileGuards && (count("file") <= count("post") || count("post") >= settings.fixedGuards)) {
      const candidates = files.map(f => {
        const stops = [];
        for (const [dx, dy] of [[1,0], [-1,0], [0,1], [0,-1]]) {
          const p = { x: f.x + dx * settings.fileRadius, y: f.y + dy * settings.fileRadius };
          if (p.x > 10 && p.y > 10 && p.x < 1990 && p.y < 1990 && clear(f, p)) stops.push(p);
        }
        return { f, stops };
      }).filter(({ stops }) => stops.length >= 2 && stops.some(available));
      if (candidates.length) {
        const { f, stops } = pick(candidates);
        const home = pick(stops.filter(available));
        duty = { kind: "file", file: f.number, home, goal: home, stops };
      }
    }
    if (!mobile && !duty && count("post") < settings.fixedGuards) {
      const choices = posts.filter(p => available(p.post) && !occupied.some(d => d.room === p.room) &&
        world.safes.every(f => dist(p.post, f) > 35));
      if (choices.length) {
        const { post, angle, room } = pick(choices);
        duty = { kind: "post", home: post, goal: post, angle, room };
      }
    }
    if (!duty) {
      // Prefer unstaffed districts and reserve at least one traversable leg.
      const groups = zones.map(zone => ({
        zone, load: occupied.filter(d => d.zone === zone).length,
        choices: points.filter(p => p.kind === "aisle" && inside(p, zone) && available(p)),
      })).filter(g => g.choices.length);
      while (groups.length) {
        const min = Math.min(...groups.map(g => g.load));
        const group = pick(groups.filter(g => g.load === min));
        const home = pick(group.choices);
        if (neighbors(home, area(home, group.zone)).length) {
          duty = area(home, group.zone);
          break;
        }
        group.choices.splice(group.choices.indexOf(home), 1);
        if (!group.choices.length) groups.splice(groups.indexOf(group), 1);
      }
    }
    const seed = points[e.patrolIdx];
    duty ??= area(seed, zones.find(z => inside(seed, z)));
    const home = duty.home;
    const anchor = points.includes(home) ? home :
      points.slice().sort((a, b) => dist(home, a) - dist(home, b)).find(p => clear(home, p));
    e.patrolIdx = points.indexOf(anchor);
    Object.assign(e, { duty, x: home.x, y: home.y, investigateX: home.x, investigateY: home.y });
    if (duty.kind === "post") e.angle = duty.angle;
  }

  function neighbors(p, d) {
    const options = d.stops ?? points;
    return options.filter(q => (d.stops || (dist(q, d.home) <= settings.areaRadius &&
      (!d.zone || inside(q, d.zone)))) && dist(p, q) >= 30 && dist(p, q) <= 240 && clear(p, q));
  }

  // Rejoin a post after a pursuit. Only build a path when the direct leg is blocked.
  function returnPath(e, goal, allowClosest = false) {
    // A pursuit may end flush with a wall, inside the patrol clearance margin.
    const queue = [[e]], remaining = new Set(nodes);
    if (!clear(e, e)) {
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const p = { x: e.x + 5 * Math.cos(a), y: e.y + 5 * Math.sin(a) };
        if (clear(p, p) && open(e.x, e.y, p, radius - .01)) queue.push([e, p]);
      }
    }
    let closest = queue[0];
    for (const path of queue) {
      const p = path.at(-1);
      if (allowClosest && dist(p, goal) < dist(closest.at(-1), goal)) closest = path;
      if (clear(p, goal)) return [...path.slice(1), goal];
      for (const q of remaining) {
        if (dist(p, q) > 270 || !clear(p, q)) continue;
        remaining.delete(q);
        queue.push([...path, q]);
      }
    }
    return allowClosest ? closest.slice(1) : [];
  }

  function investigationPath(e, goal) {
    if (clear(e, goal)) return [goal];
    // Impacts and footsteps may be inside the navigation clearance margin.
    if (!clear(goal, goal)) {
      const candidates = [];
      for (const r of [10, 22, 40]) for (let i = 0; i < 8; i++) {
        const a = Math.PI * i / 4;
        const p = { x: goal.x + r * Math.cos(a), y: goal.y + r * Math.sin(a) };
        if (p.x >= 8 && p.x <= 1992 && p.y >= 8 && p.y <= 1992 && clear(p, p)) candidates.push(p);
      }
      const near = candidates.find(p => clear(e, p));
      if (near) return [near];
      goal = candidates[0] ?? goal;
    }
    return returnPath(e, goal, true);
  }

  function tick(e, dt, options) {
    let d = e.duty;
    const file = d.file && world.safes.find(f => f.number === d.file);
    if (file?.collected) {
      d = e.duty = area(file, zones.find(z => inside(file, z)));
      e.patrolWaitT = 0;
    }
    if (d.resume) {
      d.resume = false;
      d.path = null;
      d.goal = d.home;
      d.elapsed = 0;
      e.patrolWaitT = 0;
    }
    if (dist(e, d.goal) > 1) {
      if (!d.path) d.path = clear(e, d.goal) ? [d.goal] : returnPath(e, d.goal);
      while (d.path.length && dist(e, d.path[0]) <= 1) d.path.shift();
      if (d.path.length) return d.path[0];
      // A tight collision edge can prevent even the first leg.
      if ((d.retry = (d.retry ?? 0) - dt) <= 0) {
        d.retry = 1;
        d.path = null;
      }
      return e;
    }
    d.path = null;
    if (!d.elapsed) {
      d.elapsed = 0;
      d.facing = d.angle ?? e.angle;
      e.patrolWaitT = options.lookTime * (.8 + .4 * random());
      d.duration = e.patrolWaitT;
    }
    d.elapsed += dt;
    const phase = d.kind === "post" ? d.elapsed / options.postCycle : Math.min(1, d.elapsed / d.duration);
    e.angle = d.facing + Math.sin(phase * 2 * Math.PI) * options.lookAngle * Math.PI / 180;
    if (d.kind === "post" || e.patrolWaitT > 0) return e;
    const choices = neighbors(d.goal, d);
    const onward = choices.filter(p => p !== d.previous);
    d.elapsed = 0;
    if (!choices.length) return e;
    d.previous = d.goal;
    d.goal = pick(onward.length ? onward : choices);
    return d.goal;
  }
  return { assign, tick, investigationPath };
};
