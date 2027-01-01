"use strict";

// Also initialize at spawn, before the first AI tick or a possible instant kill.
window.prepareEnemyAmmo = function prepareEnemyAmmo(e, s) {
  if (!s.enemyAmmo) {
    e.ammo = null;
    return;
  }
  const extended = e.weapon?.fitted.Magazine === "MAG";
  const capacity = s[e.profile.role + "Mag"] + (extended ? s.smgMag : 0);
  const stock = capacity * s.reserveMags;
  if (!e.ammo || e.ammo.capacity !== capacity || e.ammo.stock !== stock) {
    e.ammo = { capacity, stock, rounds: capacity, reserve: stock, reload: 0 };
  }
};

window.createPortSurvival = function createPortSurvival(open, clear, radius, width, height, speed, motion) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Incoming fire gives a direction, never a reference to an unseen shooter.
  function pressure(a, vx, vy, hit, s) {
    if (!s.dangerEnabled || a.hp <= 0) return;
    const gain = hit ? s.dangerHit : s.dangerMiss;
    if (!gain) return;
    a.pressure = Math.min(100, (a.pressure || 0) + gain);
    const length = Math.hypot(vx,vy);
    if (length) a.fireFrom = {x:a.x-vx*s.coverRange/length, y:a.y-vy*s.coverRange/length};
  }

  function tickDanger(e,s,dt) {
    // Test before decay so a threshold of 100 remains reachable.
    const value = s.dangerEnabled ? e.pressure || 0 : 0;
    e.suppressedFor = !s.dangerEnabled ? 0 : value >= s.dangerThreshold ?
      s.pressureHold : Math.max(0,(e.suppressedFor || 0)-dt);
    e.pressure = Math.max(0,value-dt*s.dangerDecay);
    if (!e.pressure && !e.suppressedFor) e.fireFrom = null;
  }

  function waitForCover(e, s, dt) {
    if (!s.reloadCover || !s.useCover || !e.shelter || e.shelter.phase === "hide") return false;
    e.reloadWait = (e.reloadWait || 0) + dt;
    return e.reloadWait <= s.reloadWait;
  }

  // Sample short escape segments so a blocked direct retreat can turn along a wall.
  function escape(e, threat, distance, bombs, allowed) {
    const angle = Math.atan2(e.y - threat.y, e.x - threat.x);
    let best = e, score = -Infinity;
    const others = motion?.actors().filter(a => a !== e && a.hp > 0);
    for (const scale of [1, .5, .25]) {
      for (let i = 0; i < 16; i++) {
        const a = angle + i * Math.PI / 8;
        const p = { x: e.x + Math.cos(a) * distance * scale, y: e.y + Math.sin(a) * distance * scale };
        if (p.x < radius || p.y < radius || p.x > width - radius || p.y > height - radius ||
            (allowed && !allowed(p)) || !open(e.x, e.y, p)) continue;
        if (others?.some(a => dist(a,p)<radius*2 || (a.entry?.bomb && dist(a.entry.goal,p)<radius*2))) continue;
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
    const bombs = flights.filter(b => {
      if (b.kind !== "frag") return false;
      // React to an imminent blast in flight, but never skip the reaction delay.
      const notice = b.fuse <= b.flight + s.dodgeDelay ? 0 : b.flight;
      return b.age >= notice + s.dodgeDelay && dist(e, b) < s.fragRadius + s.dodgeMargin && clear(b, e);
    });
    if (!bombs.length) {
      // Hold the safe side of a wall until the grenade detonates.
      if (e.dodge && flights.includes(e.dodge.threat)) {
        return { threat: e.dodge.threat, point: { x: e.x, y: e.y }, speed: 0, retry: 0 };
      }
      return null;
    }
    const threat = bombs.reduce((a, b) => {
      const first = a.fuse - a.age, second = b.fuse - b.age;
      if (first < second) return a;
      if (second < first) return b;
      return dist(a, e) < dist(b, e) ? a : b;
    });
    const run = speed * s.dodgeSpeed / 100;
    const safe = s.fragRadius + s.dodgeMargin;
    let dodge = e.dodge;
    if (e.entry?.bomb === threat && dodge?.threat === threat) return dodge;
    if (dodge?.threat !== threat || dodge.retry <= 0 || dist(e, dodge.point) < 1) {
      const point = dist(e, threat) >= safe - 1 ? { x: e.x, y: e.y } :
        escape(e, threat, Math.min(48, safe - dist(e, threat)), bombs);
      dodge = { threat, point, retry: .25, rolled: dodge?.threat === threat && dodge.rolled };
    }
    dodge.retry -= dt;
    const left = threat.fuse - threat.age;
    const urgent = left <= s.fragUrgency || dist(e,threat) <= s.fragRadius-s.fragRollDepth;
    return { ...dodge, speed: run, urgent };
  }

  function ammo(e, s, dt, dodging) {
    window.prepareEnemyAmmo(e, s);
    const a = e.ammo;
    if (!a) return;
    const capacity = a.capacity;
    if (dodging || !a.reserve) return;
    if (a.reload > 0) {
      if (waitForCover(e,s,dt)) return;
      a.reload = Math.max(0, a.reload - dt);
      if (!a.reload) {
        const take = Math.min(a.reserve, capacity - a.rounds);
        a.rounds += take;
        a.reserve -= take;
      }
    } else if (!a.rounds || (e.shelter?.phase === "hide" && a.rounds <= capacity * s.topOff / 100)) {
      e.reloadWait = 0;
      a.reload = s.enemyReload * (e.weapon?.fitted.Magazine === "QUICKMAG" ? 1 - s.quickMagReduction / 100 : 1);
    }
  }

  function step(e, target, flights, s, dt) {
    e.dodge = evade(e, flights, s, dt);
    ammo(e, s, dt, e.dodge);
    if (e.dodge) {
      e.shelter = null;
      e.coverT = 0;
      e.fallback = e.defense = null;
      return e.dodge;
    }

    const known = target || e.shelter?.target || e.order?.info || e.lastSeen || (e.hitT > 0 && e.incoming);
    return respond(e,known,s,dt,false);
  }

  function respond(e, known, s, dt, ally, allowed) {
    const low = ally ? e.hp <= s.allyWithdrawHp : e.hp <= e.profile.hp*s.withdrawHp/100;
    const mag = ally ? e : e.ammo;
    const empty = mag?.rounds === 0 && !mag.reserve;
    const danger = known || e.fireFrom;
    if (!low) e.withdrew = false;
    if (e.withdraw && (!low || (e.withdraw.time -= dt) <= 0)) e.withdraw = null;
    if (low && !e.withdrew && danger) {
      e.withdraw = { time:s.withdrawTime, target:{x:danger.x,y:danger.y} };
      e.withdrew = true;
    }
    const reason = e.withdraw ? "重伤撤退" : mag?.reload && (!ally || s.reloadCover) ? "换弹" :
      empty && !ally ? "弹尽" : e.suppressedFor > 0 ? "受压制" : "";
    const threat = known || e.withdraw?.target || e.fireFrom || e.defense?.target;
    if (!reason || !threat) {
      e.defense = null;
      e.fallback = null;
      return null;
    }
    // Keep a fixed destination until the reason changes or the route closes.
    if (!e.fallback || reason !== e.defense?.reason || (allowed && !allowed(e.fallback))) {
      const p = escape(e,threat,s.withdrawDistance,null,allowed);
      e.fallback = {x:p.x,y:p.y};
    }
    e.defense = { reason, target:{x:threat.x,y:threat.y}, point:e.fallback, speed:speed*s.withdrawSpeed/100 };
    return e.defense;
  }

  function draw(c,a,x,y,s) {
    if (!s.showDanger) return;
    const dodge = a.dodge;
    const bomb = dodge?.threat;
    const dest = a.entry?.goal || dodge?.point || (a.shelter && (a.shelter.via ? a.shelter.peek : a.shelter.hide)) || a.defense?.point;
    const value = bomb ? 100 : Math.round(a.pressure || 0);
    const reason = bomb ? (a.entry?.bomb ? "翻滚避雷" : "避雷") : a.defense?.reason || "";
    const waiting = reason === "换弹" && a.shelter && a.shelter.phase !== "hide" &&
      s.reloadCover && (a.reloadWait || 0) < s.reloadWait;
    c.save();
    c.translate(x,y);
    c.lineWidth = 1;
    c.strokeStyle = value >= s.dangerThreshold ? "#ff7156" : "#ffda7d";
    if (bomb) {
      c.beginPath();
      c.arc(bomb.x-a.x,bomb.y-a.y,s.fragRadius,0,Math.PI*2);
      c.stroke();
    }
    if (dest && (bomb || a.defense)) {
      c.beginPath();
      c.moveTo(0,0);
      c.lineTo(dest.x-a.x,dest.y-a.y);
      c.stroke();
      c.beginPath();
      c.arc(dest.x-a.x,dest.y-a.y,3,0,Math.PI*2);
      c.stroke();
    }
    c.fillStyle = "#10191deb";
    c.fillRect(-18,-36,36,4);
    c.fillStyle = c.strokeStyle;
    c.fillRect(-18,-36,36*value/100,4);
    c.textAlign = "center";
    c.font = "bold 9px sans-serif";
    c.lineWidth = 3;
    c.strokeStyle = "#10191d";
    const text = (waiting ? "换弹寻掩体" : reason)+" "+value+(bomb?.fuse ? " "+Math.max(0,bomb.fuse-bomb.age).toFixed(1)+"s" : "");
    c.strokeText(text,0,-39);
    c.fillText(text,0,-39);
    c.restore();
  }

  function label(e) {
    if (e.dodge) return "避雷";
    if (e.ammo?.reload) return "换弹 " + e.ammo.reload.toFixed(1);
    if (e.ammo?.rounds === 0 && !e.ammo.reserve) return "弹尽";
    if (e.withdraw) return "撤退";
    return e.ammo ? e.ammo.rounds + " / " + e.ammo.reserve : "";
  }
  return { step, label, evade, respond, pressure, draw, tickDanger, waitForCover };
};
