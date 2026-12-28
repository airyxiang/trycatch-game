"use strict";

// A slot is the whole lateral movement between a protected point and a clear lane.
// Reservations live on the soldiers, so a dead or removed owner cannot block a slot.
window.createPortCover = function createPortCover(boxes, open, intersects, sightLine, radius, width, height, speed) {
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

  function select(e, target, enemies, s, allowed) {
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
            const score = travel + slide * .65 + penalty;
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

  function step(e, target, contact, enemies, s, allowed, dt, defensive = false) {
    let slot = e.shelter;
    const pressure = e.underFire > 0;
    e.underFire = Math.max(0, (e.underFire || 0) - dt);
    e.coverRetry = Math.max(0, (e.coverRetry || 0) - dt);
    if (!s.useCover || e.knockT > 0 || (!defensive && target && dist(e, target) < s.breakDistance)) {
      return slot ? release(e) : null;
    }
    if (!slot) {
      // Keep a moving wing on its route unless it comes under fire.
      if (!defensive && e.order && !pressure && (e.order.side ? e.order.path?.length :
          e.profile.role !== "sniper" && !e.order.pause)) return null;
      const role = e.profile.role;
      if (!target || !allowed(e) || e.coverRetry > 0 ||
          (!defensive && !pressure && (!e.hasFired || (role !== "regular" && role !== "sniper")))) return null;
      e.coverRetry = .65;
      slot = select(e, target, enemies, s, allowed);
      if (!slot) return null;
      e.shelter = slot;
      phase(slot, "move");
    }
    if (target) slot.target = { x: target.x, y: target.y };
    const { box, hide, peek } = slot;
    if (box.destroyed || !boxes.includes(box) || (box.low && !s.lowProtection) ||
        (target && (!allowed(peek) || !shields(box, hide, target) ||
          crosses(peek, target, box) || !sightLine(peek, target)))) return release(e);

    slot.time += dt;
    if ((slot.phase === "fire" || slot.phase === "peek") && (pressure || defensive)) phase(slot, "retreat");
    if (slot.phase === "move" || slot.phase === "retreat") {
      if (slot.time > 1 + s.coverRange / (speed * e.profile.speed * s.coverSpeed / 100)) return release(e);
      if (slot.via && dist(e, peek) <= 1) slot.via = false;
      if (slot.via) return peek;
      if (dist(e, hide) > 1) return hide;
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

  return { step };
};
