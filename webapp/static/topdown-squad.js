"use strict";

// A report is a snapshot. The coordinator never receives the player object.
window.createPortSquads = function createPortSquads(plan, open, clear, width, height) {
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pending = new Map();
  const observations = new WeakMap();
  let clock = 0, serial = 0;
  const frontRank = { heavy: 0, regular: 1, sniper: 2, assault: 3 };
  const wingRank = { assault: 0, regular: 1, heavy: 2, sniper: 3 };

  function reset(enemies) {
    pending.clear();
    for (const e of enemies) {
      observations.delete(e);
      e.order = null;
      e.radioAt = 0;
    }
  }

  function report(e, x, y, settings) {
    if (!settings.squads) return;
    const snapshot = { x, y, at: clock };
    observations.set(e, snapshot);
    if (e.order) e.order.info = snapshot;
    if (pending.has(e) || clock < (e.radioAt || 0)) return;
    pending.set(e, { ...snapshot, due: clock + settings.radioDelay });
    e.radioAt = clock + settings.radioInterval;
  }

  function assign(e, id, side, axis) {
    e.order = { id, side, axis, linked: clock, info: observations.get(e), shots: 0, pause: 0, path: null };
  }

  function deliver(sender, info, alive, settings) {
    const nearby = alive.filter(e => e !== sender && distance(sender, e) <= settings.radioRange);
    if (!sender.order) {
      if (!nearby.some(e => !e.order)) return;
      const angle = Math.atan2(info.y - sender.y, info.x - sender.x);
      assign(sender, ++serial, 0, angle);
    }
    const { id, axis } = sender.order;
    const members = alive.filter(e => e.order?.id === id);
    const free = nearby.filter(e => !e.order).sort((a, b) =>
      wingRank[a.profile.role] - wingRank[b.profile.role] || distance(sender, a) - distance(sender, b));
    for (const e of free) {
      if (members.length >= settings.squadSize) break;
      const lateral = (e.x - info.x) * -Math.sin(axis) + (e.y - info.y) * Math.cos(axis);
      const preferred = lateral >= 0 ? 1 : -1;
      const side = e.profile.role === "sniper" ? 0 : [preferred, -preferred].find(sign =>
        !members.some(o => o.order.side === sign)) ?? 0;
      assign(e, id, side, axis);
      members.push(e);
    }
    for (const e of members) {
      if (e !== sender && !nearby.includes(e)) continue;
      const order = e.order;
      if (e !== sender) order.linked = sender.order.linked = clock;
      if (!order.info || info.at > order.info.at) order.info = info;
    }
  }

  function tick(dt, enemies, settings) {
    clock += dt;
    if (!settings.squads) {
      reset(enemies);
      return;
    }
    const alive = enemies.filter(e => e.hp > 0);
    for (const e of alive) {
      const order = e.order;
      if (!order) continue;
      if (clock - Math.min(order.info.at, order.linked) >= settings.intelLife) e.order = null;
      else order.pause = Math.max(0, order.pause - dt);
    }
    // Resolve simultaneous calls together, giving heavy troops the front.
    const calls = [...pending].filter(([, info]) => info.due <= clock + 1e-9);
    calls.sort(([a], [b]) => frontRank[a.profile.role] - frontRank[b.profile.role]);
    for (const [sender, info] of calls) {
      pending.delete(sender);
      if (alive.includes(sender) && clock - info.at < settings.intelLife) deliver(sender, info, alive, settings);
    }
    const groups = new Map();
    for (const e of alive) {
      if (!e.order) continue;
      const id = e.order.id;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(e);
    }
    for (const team of groups.values()) {
      for (const e of team.splice(settings.squadSize)) e.order = null;
      if (team.length === 1) team[0].order = null;
      else if (!team.some(e => !e.order.side)) {
        const next = team.sort((a, b) => frontRank[a.profile.role] - frontRank[b.profile.role])[0];
        next.order.side = 0;
        next.order.path = null;
      }
    }
  }

  function route(e, order, s) {
    const { info, side, axis } = order;
    const ux = Math.cos(axis), uy = Math.sin(axis);
    const point = (back, lateral) => ({
      x: info.x - back * ux - lateral * uy,
      y: info.y - back * uy + lateral * ux,
    });
    const valid = p => p.x >= 10 && p.y >= 10 && p.x <= width - 10 && p.y <= height - 10 && open(p.x, p.y, p);
    const goals = side ? [1, .75, .5].flatMap(scale =>
      [0, 45, 85].map(back => point(back, side * s.flankWidth * scale))) : [];
    const goal = goals.find(p => valid(p) && clear(p, info)) ?? info;
    // First move laterally so a flanker does not run straight through the contact.
    const stage = point(Math.min(distance(e, info), s.frontDistance), side * s.flankWidth);
    let path;
    if (side && goal !== info && valid(stage) && distance(e, stage) > 12 &&
        distance(e, goal) > distance(stage, goal) && open(e.x, e.y, stage) && open(stage.x, stage.y, goal)) {
      path = [stage, goal];
    } else path = plan.investigationPath(e, goal);
    order.anchor = info;
    order.path = path;
    order.width = s.flankWidth;
    order.front = s.frontDistance;
    order.replan = clock + 1;
  }

  function advance(e, confirmed, inRange, settings) {
    const order = e.order;
    if (!order) return null;
    const { info, side } = order;
    if (confirmed && !inRange && !side) return null;
    if (confirmed && !side && (distance(e, info) <= settings.frontDistance || e.profile.role === "sniper")) return e;
    const next = order.path?.[0];
    if (!order.path || order.width !== settings.flankWidth || order.front !== settings.frontDistance ||
        (clock >= order.replan && (distance(order.anchor, info) > 28 || (next && !open(e.x, e.y, next))))) {
      route(e, order, settings);
    }
    while (order.path.length && distance(e, order.path[0]) <= 2) order.path.shift();
    if (!order.path.length && confirmed && !inRange) return null;
    return order.path[0] ?? e;
  }

  function fired(e, settings) {
    const order = e.order;
    if (!order || order.side || e.profile.role === "sniper") return;
    if (++order.shots >= settings.suppressShots) {
      order.shots = 0;
      order.pause = settings.suppressPause;
    }
  }

  return { tick, report, advance, fired, reset };
};
