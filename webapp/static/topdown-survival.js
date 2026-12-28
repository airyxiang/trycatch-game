"use strict";

window.createPortSurvival = function createPortSurvival(open, clear, radius, width, height, speed) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Sample short escape segments so a blocked direct retreat can turn along a wall.
  function escape(e, threat, distance, bombs) {
    const angle = Math.atan2(e.y - threat.y, e.x - threat.x);
    let best = e, score = -Infinity;
    for (const scale of [1, .5, .25]) {
      for (let i = 0; i < 16; i++) {
        const a = angle + i * Math.PI / 8;
        const p = { x: e.x + Math.cos(a) * distance * scale, y: e.y + Math.sin(a) * distance * scale };
        if (p.x < radius || p.y < radius || p.x > width - radius || p.y > height - radius ||
            !open(e.x, e.y, p)) continue;
        const safety = bombs ? Math.min(...bombs.map(b => dist(p, b) + (clear(b, p) ? 0 : distance))) : dist(p, threat);
        if (safety > score) {
          best = p;
          score = safety;
        }
      }
    }
    return best;
  }

  function evade(e, flights, s, dt) {
    if (!s.dodgeFrag || !flights.length) return null;
    const bombs = flights.filter(b => b.kind === "frag" && b.age >= b.flight + s.dodgeDelay &&
      dist(e, b) < s.fragRadius + s.dodgeMargin && clear(b, e));
    if (!bombs.length) {
      // Hold the safe side of a wall until the grenade detonates.
      if (e.dodge && flights.includes(e.dodge.threat)) {
        return { threat: e.dodge.threat, point: { x: e.x, y: e.y }, speed: 0, retry: 0 };
      }
      return null;
    }
    const threat = bombs.reduce((a, b) => dist(a, e) < dist(b, e) ? a : b);
    const run = speed * s.dodgeSpeed / 100;
    const safe = s.fragRadius + s.dodgeMargin;
    let dodge = e.dodge;
    if (dodge?.threat !== threat || dodge.retry <= 0 || dist(e, dodge.point) < 1) {
      const point = dist(e, threat) >= safe - 1 ? { x: e.x, y: e.y } :
        escape(e, threat, Math.min(48, safe - dist(e, threat)), bombs);
      dodge = { threat, point, retry: .25 };
    }
    dodge.retry -= dt;
    return { ...dodge, speed: run };
  }

  function ammo(e, s, dt, dodging) {
    if (!s.enemyAmmo) {
      e.ammo = null;
      return;
    }
    const capacity = s[e.profile.role + "Mag"];
    const stock = capacity * s.reserveMags;
    if (!e.ammo || e.ammo.capacity !== capacity || e.ammo.stock !== stock) {
      e.ammo = { capacity, stock, rounds: capacity, reserve: stock, reload: 0 };
    }
    const a = e.ammo;
    if (dodging || !a.reserve) return;
    if (a.reload > 0) {
      a.reload = Math.max(0, a.reload - dt);
      if (!a.reload) {
        const take = Math.min(a.reserve, capacity - a.rounds);
        a.rounds += take;
        a.reserve -= take;
      }
    } else if (!a.rounds || (e.shelter?.phase === "hide" && a.rounds <= capacity * s.topOff / 100)) {
      a.reload = s.enemyReload;
    }
  }

  function step(e, target, flights, s, dt) {
    e.dodge = evade(e, flights, s, dt);
    ammo(e, s, dt, e.dodge);
    if (e.dodge) {
      e.shelter = null;
      e.coverT = 0;
      e.fallback = null;
      return e.dodge;
    }

    const low = e.hp <= e.profile.hp * s.withdrawHp / 100;
    const empty = e.ammo?.rounds === 0 && !e.ammo.reserve;
    const known = target || e.shelter?.target || e.order?.info || e.lastSeen;
    const danger = known || (e.hitT > 0 && e.incoming);
    if (!low) e.withdrew = false;
    if (e.withdraw && (!low || (e.withdraw.time -= dt) <= 0)) e.withdraw = null;
    if (low && !e.withdrew && danger) {
      e.withdraw = { time: s.withdrawTime, target: { x: danger.x, y: danger.y } };
      e.withdrew = true;
    }
    if (!e.withdraw && !e.ammo?.reload && !empty) {
      e.fallback = null;
      return null;
    }
    const threat = known || e.withdraw?.target;
    if (!threat) {
      e.fallback = null;
      return null;
    }
    // Snapshot the threat. Never follow the hidden player's live position.
    if (!e.fallback) {
      e.fallback = escape(e, threat, s.withdrawDistance, null);
      if (e.fallback === e) e.fallback = { x: e.x, y: e.y };
    }
    return { target: threat, point: e.fallback, speed: speed * s.withdrawSpeed / 100 };
  }

  function label(e) {
    if (e.dodge) return "避雷";
    if (e.ammo?.reload) return "换弹 " + e.ammo.reload.toFixed(1);
    if (e.ammo?.rounds === 0 && !e.ammo.reserve) return "弹尽";
    if (e.withdraw) return "撤退";
    return e.ammo ? e.ammo.rounds + " / " + e.ammo.reserve : "";
  }
  return { step, label };
};
