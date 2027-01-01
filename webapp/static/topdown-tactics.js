"use strict";

window.portThrowables = Object.freeze({
  frag: { name: "高爆手雷", color: "#ff945e" },
  smoke: { name: "烟雾弹", color: "#9ad9ff" },
  flash: { name: "震撼弹", color: "#ffed91" },
});

window.createPortTactics = function createPortTactics(settings, player, maxHp, covers, width, height, raycast, clear, rays, brush = [],
    { teammates = () => [], onFlash } = {}) {
  const items = window.portThrowables;
  // The slot mapping is fixed for the round, even while F2 edits the next loadout.
  const throws = [settings.throwA, settings.throwB];
  const slots = [
    ...throws.map(kind => [kind, items[kind].name, items[kind].color]),
    ["med", "医疗包", "#6fe3b6"],
  ];
  const stunned = new Set();
  let flashLeft = 0, flashDuration = 0;
  const count = {};
  const flights = [], clouds = [], blasts = [];
  let held = null, treatment = 0, recovery = 0, revision = 0;
  let live = null;
  let message = "", messageTime = 0;
  const bounds = [{ x: -5, y: 0, w: 5, h: height }, { x: width, y: 0, w: 5, h: height },
    { x: 0, y: -5, w: width, h: 5 }, { x: 0, y: height, w: width, h: 5 }];

  function configure(next) {
    for (const [kind] of slots) {
      const key = kind + "Count";
      if (count[kind] === undefined || next[key] !== settings[key]) count[kind] = next[key];
    }
    if (treatment) treatment *= next.medTime / settings.medTime;
    if (settings.brushDepth !== next.brushDepth) revision++;
    settings = next;
    if (held && !live && !count[held]) held = null;
    if (!count.med) treatment = 0;
  }
  configure(settings);

  function notice(text, seconds = 1.25) {
    message = text;
    messageTime = seconds;
  }

  function begin(code) {
    if (held || treatment || recovery > 0) return;
    const [kind, label] = slots[Number(code.slice(-1)) - 3];
    if (!count[kind]) return notice(label + "已用完");
    if (kind === "med") {
      if (player.hp >= maxHp) return notice("生命值已满");
      treatment = settings.medTime;
    } else {
      held = kind;
      return held;
    }
  }

  function interrupt() {
    if (!treatment) return;
    treatment = 0;
    notice("治疗中断");
  }

  // Preview and flight share the exact same swept path, including rebounds.
  function path(aim, source = player) {
    let x = source.x, y = source.y;
    let remaining = Math.min(settings.throwRange, Math.hypot(aim.dx, aim.dy));
    let dx = aim.x, dy = aim.y, travel = 0;
    const points = [{ x, y, travel }];
    for (let i = 0; i < 3 && remaining > 0.01; i++) {
      let hit = null, distance = remaining;
      for (let j = 0; j < covers.length + bounds.length; j++) {
        const wall = j < covers.length ? covers[j] : bounds[j - covers.length];
        if (wall.seeThrough) continue;
        const d = raycast(x, y, dx, dy, wall, distance, 1.5);
        if (d !== null && d < distance) {
          distance = d;
          hit = wall;
        }
      }
      const step = Math.max(0, distance - (hit ? 0.05 : 0));
      x += dx * step;
      y += dy * step;
      travel += step;
      points.push({ x, y, travel });
      if (!hit || !step) break;
      const ax = Math.min(Math.abs(x - hit.x + 1.5), Math.abs(x - hit.x - hit.w - 1.5));
      const ay = Math.min(Math.abs(y - hit.y + 1.5), Math.abs(y - hit.y - hit.h - 1.5));
      if (hit.kind === "tank") {
        const angle = Math.atan2(y - hit.y - hit.h / 2, x - hit.x - hit.w / 2);
        const nx = Math.cos(angle), ny = Math.sin(angle);
        const bounce = 2 * (dx * nx + dy * ny);
        dx -= bounce * nx;
        dy -= bounce * ny;
      } else if (ax < ay) dx = -dx;
      else dy = -dy;
      remaining = (remaining - distance) * 0.45;
    }
    return points;
  }

  function arm() {
    if (held !== "frag" || live) return;
    live = { duration: settings.fragFuse, left: settings.fragFuse };
    count.frag--;
  }

  function cancel() {
    if (!live) held = null;
  }

  function heldCode() {
    return held ? "Digit" + (3 + throws.indexOf(held)) : null;
  }

  function trajectory(points) {
    const end = points.at(-1);
    return { points, travel: end.travel, flight: 0.32 + end.travel / 560 };
  }

  // The first 110 ms are the throwing motion. Rebounds use cumulative path length.
  function position(f, age) {
    const t = Math.max(0, Math.min(1, (age - 0.11) / (f.flight - 0.11)));
    const distance = t * f.travel;
    const i = f.points.findIndex(pt => pt.travel >= distance);
    const a = f.points[Math.max(0, i - 1)], b = f.points[i];
    const u = (distance - a.travel) / (b.travel - a.travel || 1);
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, t, i };
  }

  function launch(kind, points, timer = null) {
    const f = trajectory(points);
    const fuse = timer?.left ?? 0;
    // x/y are the actual blast point used by both teams, even for airbursts.
    const { x, y } = position(f, fuse || f.flight);
    flights.push({ ...f, kind, x, y, age: 0, fuse, duration: timer?.duration });
  }

  function throwSmoke(source, target, patient) {
    const dx = target.x-source.x, dy = target.y-source.y;
    const length = Math.hypot(dx,dy) || 1;
    const points = path({dx,dy,x:dx/length,y:dy/length},source);
    const end = points.at(-1);
    if (Math.hypot(end.x-patient.x,end.y-patient.y) > settings.smokeRadius*.8 ||
        !clear(end.x,end.y,patient.x,patient.y)) return false;
    launch("smoke",points);
    return true;
  }

  function release(code, aim) {
    if (!held || code !== heldCode()) return false;
    if (held === "frag") arm();
    else count[held]--;
    launch(held, path(aim), live);
    live = null;
    recovery = 0.42;
    held = null;
    return true;
  }

  // Use identical circle intersections for both teams and the illuminated fog mask.
  function smokeLimit(x, y, dx, dy, distance) {
    // Clip only after traversing dense foliage. Grazing rays pass through.
    for (const patch of brush) {
      const r = patch.w / 2;
      const u = patch.x + r - x, v = patch.y + r - y;
      const square = r * r - (u * dy - v * dx) ** 2;
      if (square <= 0) continue;
      const along = u * dx + v * dy, half = Math.sqrt(square);
      const limit = Math.max(0, along - half) + settings.brushDepth;
      if (limit < along + half) distance = Math.min(distance, limit);
    }
    for (const cloud of clouds) {
      const u = cloud.x - x, v = cloud.y - y;
      const along = u * dx + v * dy;
      const square = cloud.r ** 2 - (u * dy - v * dx) ** 2;
      if (square <= 0) continue;
      const chord = Math.sqrt(square);
      const entry = Math.max(0, along - chord);
      if (along + chord <= 0 || entry >= distance) continue;
      // Smoke on the other side of a container cannot blind this side.
      const px = x + entry * dx - cloud.x, py = y + entry * dy - cloud.y;
      const angle = Math.atan2(py, px) / (2 * Math.PI);
      const edge = cloud.boundary[Math.round((angle + (angle < 0 ? 1 : 0)) * (cloud.boundary.length - 1))];
      if (Math.hypot(px, py) > Math.hypot(edge.x - cloud.x, edge.y - cloud.y)) continue;
      distance = Math.min(distance, Math.max(12, entry));
    }
    return distance;
  }

  function blocked(x, y, tx, ty) {
    if (!clouds.length && !brush.length) return false;
    const d = Math.hypot(tx - x, ty - y);
    if (d <= 12) return false;
    // Check from both ends so a guard and the player agree at the edge.
    const dx = (tx - x) / d, dy = (ty - y) / d;
    return smokeLimit(x, y, dx, dy, d) < d || smokeLimit(tx, ty, -dx, -dy, d) < d;
  }

  function flashbang(x, y, enemies, sound) {
    const radius = settings.flashRadius;
    const boundary = rays(x, y, 0, 2 * Math.PI, 96, radius);
    blasts.push({ x, y, radius, boundary, age: 0, flash: true });
    sound("blast", x, y, 1, 600);
    onFlash?.(x, y);
    function exposure(target) {
      const d = Math.hypot(target.x - x, target.y - y);
      if (target.hp <= 0 || d >= radius || !clear(x, y, target.x, target.y)) return 0;
      return 1 - (d / radius) ** 2;
    }
    const duration = settings.flashPlayerTime * exposure(player);
    if (duration > flashLeft) {
      flashLeft = duration;
      flashDuration = settings.flashPlayerTime;
    }
    for (const actor of [...enemies, ...teammates()]) {
      const time = settings.flashAiTime * exposure(actor);
      if (!time) continue;
      actor.flashT = Math.max(actor.flashT || 0, time);
      actor.shootT = 0;
      stunned.add(actor);
    }
  }

  function tick(dt, enemies, hurt, sound, ignite, onFrag, onBounce) {
    flashLeft = Math.max(0, flashLeft - dt);
    for (const actor of stunned) {
      actor.flashT = Math.max(0, actor.flashT - dt);
      if (!actor.flashT) stunned.delete(actor);
    }
    messageTime -= dt;
    recovery = Math.max(0, recovery - dt);
    if (treatment > 0) {
      treatment = Math.max(0, treatment - dt);
      if (treatment < 1e-8) {
        treatment = 0;
        const gain = Math.min(maxHp - player.hp, settings.medHeal);
        if (gain > 0) {
          count.med--;
          player.hp += gain;
          notice("生命 +" + Math.ceil(gain));
        }
      }
    }
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i];
      if ((b.age += dt) > (b.frag ? 1.2 : 0.58)) blasts.splice(i, 1);
    }
    for (let i = clouds.length - 1; i >= 0; i--) {
      const s = clouds[i];
      s.age += dt;
      const old = s.r;
      s.density = Math.max(0, Math.min(1, s.age / 0.65, (s.life - s.age) / Math.min(1.5, s.life / 2)));
      s.r = s.radius * Math.sqrt(s.density);
      if (old !== s.r) revision++;
      if (s.age >= s.life) clouds.splice(i, 1);
    }
    function detonate(x, y) {
      onFrag?.(x, y);
      blast(x, y, settings.fragRadius, settings.fragDamage, enemies, hurt, sound, true);
      ignite?.(x, y, settings.fragRadius);
    }
    if (live && (live.left -= dt) <= 1e-9) {
      held = live = null;
      detonate(player.x, player.y);
    }
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      const previous = f.age;
      f.age += dt;
      if (onBounce && f.kind === "frag" && f.points) {
        // Contacts use the same clock as position(). An airburst cuts the path short.
        for (let j = 1; j < f.points.length; j++) {
          const point = f.points[j];
          const contact = j === f.points.length - 1 ? f.flight :
            .11 + (f.flight - .11) * point.travel / (f.travel || 1);
          if (previous < contact && contact <= f.age && contact < f.fuse) onBounce(point.x, point.y);
        }
      }
      if (f.age + 1e-9 < (f.fuse || f.flight)) continue;
      flights.splice(i, 1);
      const { x, y } = f;
      if (f.kind === "flash") {
        flashbang(x, y, enemies, sound);
        continue;
      }
      if (f.kind === "smoke") {
        const boundary = rays(x, y, 0, 2 * Math.PI, 96, settings.smokeRadius * 1.28);
        clouds.push({ x, y, boundary, age: 0, r: 0, radius: settings.smokeRadius, life: settings.smokeTime, density: 0 });
        continue;
      }
      detonate(x, y);
    }
  }

  function damageCover(box, damage) {
    if (box.destroyed || damage <= 0) return;
    box.hp = Math.max(0, box.hp - damage);
    revision++;
    if (box.hp) return;
    box.destroyed = true;
    covers.splice(covers.indexOf(box), 1);
  }

  function clearCover(box) {
    const index = covers.indexOf(box);
    if (index < 0) return;
    covers.splice(index, 1);
    box.cleared = true;
    revision++;
  }

  function blast(x, y, radius, power, enemies, hurt, sound, frag = false) {
    const boundary = rays(x, y, 0, 2 * Math.PI, 96, radius);
    blasts.push({ x, y, age: 0, radius, boundary, frag });
    sound("blast", x, y, 1, 600);
    for (const target of [...enemies, player]) {
      const dx = target.x - x, dy = target.y - y;
      const d = Math.hypot(dx, dy);
      if (target.hp <= 0 || d >= radius || !clear(x, y, target.x, target.y)) continue;
      const damage = Math.round(power * (1 - (d / radius) ** 2));
      if (damage > 0) hurt(target, damage, dx, dy);
    }
    // Resolve shielding against the pre-blast layout before opening any gaps.
    const hits = [];
    for (const b of covers) {
      if (b.kind !== "wood" && b.kind !== "helicopter") continue;
      const dx = Math.max(b.x, Math.min(x, b.x + b.w)) - x;
      const dy = Math.max(b.y, Math.min(y, b.y + b.h)) - y;
      const d = Math.hypot(dx, dy);
      if (d >= radius || (d && !clear(x, y, x + dx * 0.999, y + dy * 0.999))) continue;
      hits.push([b, Math.round(power * (1 - (d / radius) ** 2))]);
    }
    for (const [box, damage] of hits) damageCover(box, damage);
  }

  function circle(c, x, y, r, fill, stroke) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }

  function clipEffect(c, boundary) {
    c.beginPath();
    for (const p of boundary) c.lineTo(p.x, p.y);
    c.closePath();
    c.clip();
  }

  function shake() {
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i];
      if (!b.frag || b.age >= 0.18) continue;
      const strength = 2.4 * (1 - b.age / 0.18) ** 2;
      return { x: strength * Math.cos(135 * b.age), y: strength * Math.sin(176 * b.age - 1) };
    }
  }

  function drawFrag(c, { x, y, radius, age }) {
    c.translate(x, y);
    c.scale(radius, radius);
    const phase = x * 0.13 + y * 0.27;
    function puff(px, py, r, core, mid, edge) {
      const g = c.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, core);
      g.addColorStop(0.55, mid);
      g.addColorStop(1, edge);
      circle(c, px, py, r, g);
    }

    if (age < 0.35) {
      const wave = Math.min(1, age / 0.35);
      const front = 1 - (1 - wave) ** 3;
      c.globalAlpha = (1 - wave) ** 2;
      c.lineWidth = 0.024;
      circle(c, 0, 0, front, null, "#ffe3b7");
      for (let i = 0; i < 22; i++) {
        const a = phase + i * 2.4;
        const d = front * (0.76 + i % 5 * 0.04);
        puff(d * Math.cos(a), d * Math.sin(a), 0.16, "#e1bb89aa", "#aa815460", "#92704a00");
      }
    }

    // Stable directions keep the fire and its cooling smoke connected across frames.
    const expansion = 1 - Math.max(0, 1 - age / 0.25) ** 3;
    for (let i = 0; i < 18; i++) {
      const a = phase + i * 2.4 + age * (i % 2 ? 0.65 : -0.65);
      const d = expansion * (0.16 + (i * 0.373 % 0.46));
      const px = d * Math.cos(a), py = d * Math.sin(a) - age * 0.22;
      const size = 0.18 + i % 5 * 0.046;
      if (age > 0.2) {
        c.globalAlpha = 0.74 * Math.min(1, (age - 0.2) / 0.16) * (1.2 - age) ** 1.5;
        puff(px, py, size + age * 0.19, "#252221", "#514b46cd", "#897e7000");
      }
      const heat = 1 - age / (0.32 + i % 5 * 0.042);
      if (heat > 0) {
        c.globalAlpha = Math.min(1, heat * 2.8);
        puff(px, py, size * (0.3 + expansion) * Math.sqrt(heat),
          heat > 0.48 ? "#fff89b" : "#ff9229", "#ff5a08ed", "#ac160000");
      }
    }
    c.globalCompositeOperation = "lighter";
    if (age < 0.32) {
      c.globalAlpha = 1 - age / 0.32;
      puff(0, 0, 0.52 + expansion * 0.45, "#fffde1", "#ff7603c0", "#ff420000");
    }
    if (age < 0.08) {
      c.globalAlpha = 1 - age / 0.08;
      puff(0, 0, 1, "#ffffff", "#ffec95ef", "#ffad3100");
    }
    c.lineCap = "round";
    for (let i = 0; i < 54; i++) {
      const t = age / (i % 7 ? 0.3 + i % 6 * 0.06 : 0.93);
      if (t >= 1) continue;
      const a = phase + i * 2.4;
      const d = (1 - (1 - t) ** 4) * (0.48 + i * 0.317 % 0.51);
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      const fall = t * t * 0.24;
      const tail = 0.74 + t * 0.26;
      c.globalAlpha = 1 - t;
      c.lineWidth = i % 4 ? 0.012 : 0.026;
      c.strokeStyle = i % 3 ? "#ff7a14" : "#ffcb50";
      c.beginPath();
      c.moveTo(dx * tail, dy * tail + fall * 0.86);
      c.lineTo(dx, dy + fall);
      c.stroke();
      circle(c, dx, dy + fall, c.lineWidth, "#ffdc85");
    }
  }

  function drawWorld(c, cx, cy, visible) {
    c.save();
    c.translate(-cx, -cy);
    for (const f of flights) {
      if (f.age < 0.11) continue;
      const { x, y, t } = position(f, f.age);
      if (!visible(x, y)) continue;
      const z = 13 * Math.sin(t * Math.PI);
      circle(c, x, y, 2.3, "#08101999");
      const sprite = window.portItemArt?.[f.kind] ?? window.portEquipmentArt?.icons[f.kind];
      if (sprite) {
        c.save();
        c.translate(x, y - z);
        c.rotate(t * 4 * Math.PI + (f.kind === "smoke" ? -0.35 : 0.32));
        c.imageSmoothingEnabled = true;
        c.imageSmoothingQuality = "high";
        const height = (f.kind === "smoke" ? 8 : 7.3) + z * 0.12;
        const width = height * sprite.width / sprite.height;
        c.drawImage(sprite, -width / 2, -height / 2, width, height);
        c.restore();
      } else {
        circle(c, x, y - z, 2.2, "#243332", "#0a1016");
        circle(c, x, y - z - 0.6, 1.2, items[f.kind].color);
      }
    }
    for (const b of blasts) {
      c.save();
      clipEffect(c, b.boundary);
      if (b.frag) {
        drawFrag(c, b);
        c.restore();
        continue;
      }
      const t = b.age / 0.58;
      const r = b.radius * (1 - (1 - t) ** 6);
      const glow = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, Math.max(1, r));
      if (b.flash) {
        glow.addColorStop(0, "#ffffff");
        glow.addColorStop(.45, "#fffbd3d0");
        glow.addColorStop(1, "#d8f5ff00");
        c.globalAlpha = (1 - t) ** 3;
        circle(c, b.x, b.y, r, glow, "#fffbd3");
        c.restore();
        continue;
      }
      glow.addColorStop(0, "#fffbd5");
      glow.addColorStop(0.34, "#ffac41db");
      glow.addColorStop(1, "#fc522000");
      c.globalAlpha = (1 - t) ** 2;
      circle(c, b.x, b.y, r, glow, "#ffda91");
      for (let j = 0; j < 34; j++) {
        const angle = j * 2.4;
        const d = r * (0.3 + (j * 0.37) % 0.7);
        circle(c, b.x + Math.cos(angle) * d, b.y + Math.sin(angle) * d + t * t * 13,
          0.55 + j % 3 * 0.35, j % 2 ? "#fff6aa" : "#ff7139");
      }
      c.restore();
    }
    c.restore();
  }

  function countdown(c, x, y, left, duration) {
    const color = left > 2 ? "#80efb3" : left > 1 ? "#ffd56a" :
      Math.floor(left * 8) % 2 ? "#ff5656" : "#ffb1a4";
    c.save();
    c.translate(x, y);
    c.fillStyle = "#07131fee";
    c.fillRect(-16, -7, 32, 14);
    c.lineWidth = 1.5;
    circle(c, -9, 0, 4, null, "#536173");
    c.beginPath();
    c.arc(-9, 0, 4, -Math.PI / 2, 2 * Math.PI * left / duration - Math.PI / 2);
    c.strokeStyle = c.fillStyle = color;
    c.stroke();
    c.font = "bold 8px monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText((Math.ceil(left * 10 - 1e-9) / 10).toFixed(1), 5, 0);
    c.restore();
  }

  function drawHud(c, cx, cy, height, aim, width) {
    c.save();
    c.translate(-cx, -cy);
    for (const s of clouds) {
      if (!s.r) continue;
      c.save();
      clipEffect(c, s.boundary);
      c.globalAlpha = s.density * 0.83;
      for (let i = 0; i < 23; i++) {
        const a = i * 2.4 + s.age * 0.13;
        const d = s.r * Math.sqrt(i / 23) * 0.78;
        const x = s.x + d * Math.cos(a), y = s.y + d * Math.sin(a);
        const r = s.r * (0.5 + Math.sin(i + s.age * 2) * 0.08);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, i % 3 ? "#9dabbcba" : "#c5ced8cc");
        g.addColorStop(1, "#66718000");
        circle(c, x, y, r, g);
      }
      c.restore();
    }
    for (const f of flights) {
      if (!f.fuse) continue;
      const { x, y, t } = position(f, f.age);
      countdown(c, x, y - 14 - 13 * Math.sin(t * Math.PI), f.fuse - f.age, f.duration);
    }
    if (held) {
      const points = path(aim);
      if (held === "frag") {
        const f = trajectory(points);
        const left = live?.left ?? settings.fragFuse;
        if (left < f.flight) {
          const end = position(f, left);
          points.splice(Math.max(1, end.i), points.length, end);
        }
      }
      const end = points.at(-1);
      const radius = settings[held + "Radius"];
      const risk = held !== "smoke" && Math.hypot(end.x - player.x, end.y - player.y) < radius &&
        clear(end.x, end.y, player.x, player.y);
      const color = risk ? "#ff5248" : items[held].color;
      c.lineWidth = 0.9;
      circle(c, end.x, end.y, radius, color + "16", color + "c0");
      c.setLineDash([3, 2]);
      c.beginPath();
      c.moveTo(player.x, player.y);
      for (const point of points) c.lineTo(point.x, point.y);
      c.strokeStyle = color;
      c.stroke();
      c.setLineDash([]);
      for (const p of points.slice(1)) circle(c, p.x, p.y, 2, color, "#142130");
      circle(c, end.x, end.y, 5, null, color);
      if (risk) {
        c.fillStyle = color;
        c.textAlign = "center";
        c.font = "bold 8px sans-serif";
        c.fillText(held === "flash" ? "当心致盲" : "当心自伤", player.x, player.y + 20);
      }
      if (live) countdown(c, player.x, player.y - 36, live.left, live.duration);
    }
    c.restore();
    c.save();
    c.font = "bold 7px sans-serif";
    c.textBaseline = "middle";
    c.textAlign = "left";
    const top = height - 20;
    c.translate(width-116,10);
    if (treatment || messageTime > 0) {
      c.fillStyle = "#07131fee";
      c.fillRect(6, top - 16, 104, 14);
      c.fillStyle = treatment ? "#6fe3b6" : "#ffe1aa";
      c.fillText(treatment ? "治疗中  " + treatment.toFixed(1) + " s" : message, 10, top - 9);
      if (treatment) c.fillRect(6, top - 3, 104 * (1 - treatment / settings.medTime), 1.6);
    }
    c.restore();
  }

  function drawEquipment(c, charges, y) {
    const items = charges ? [...slots, ["c4", "C4", "#ffd077"]] : slots;
    const step = 264 / items.length;
    c.save();
    c.textBaseline = "middle";
    items.forEach(([kind, label, color], i) => {
      const active = held === kind || (kind === "med" && treatment) || (kind === "c4" && charges.installing);
      c.save();
      c.translate(8 + i*step, y);
      c.globalAlpha = count[kind] || active ? 1 : .43;
      c.fillStyle = active ? color+"30" : "#142524";
      c.fillRect(0,0,step-3,37);
      c.strokeStyle = active ? color : "#354946";
      c.lineWidth = active ? 2 : 1;
      c.strokeRect(.5,.5,step-4,36);
      c.fillStyle = color;
      c.font = "bold 11px monospace";
      c.fillText(String(i+3),5,9);
      c.fillText("×"+count[kind],step-24,28);
      c.font = "10px sans-serif";
      c.fillStyle = "#d8e5e4";
      c.fillText(label,5,28);
      c.translate(Math.round(step/2)-2,11);
      c.fillStyle = color;
      if (kind === "med") {
        c.fillRect(-2,-7,4,14); c.fillRect(-7,-2,14,4);
      } else if (kind === "frag") {
        c.fillRect(-5,-3,10,9); c.fillRect(-3,-5,6,13);
        c.fillRect(-3,-8,8,2); c.fillRect(5,-6,2,5);
        c.fillStyle = "#152525";
        c.fillRect(-5,1,10,1); c.fillRect(0,-4,1,11);
      } else if (kind === "flash") {
        for (let j = 0; j < 8; j++) {
          c.fillRect(-1,-8,2,5);
          c.rotate(Math.PI / 4);
        }
        circle(c,0,0,2,color);
      } else if (kind === "smoke") {
        c.fillRect(-4,-4,8,12); c.fillRect(-2,-7,5,2); c.fillRect(3,-8,3,1);
        c.fillStyle = "#152525";
        c.fillRect(-4,0,8,3);
      } else {
        c.fillRect(-9,-5,18,12); c.fillRect(-6,-8,2,3); c.fillRect(4,-8,2,3);
        c.fillStyle = "#152525";
        c.fillRect(-6,-3,12,6);
        c.fillStyle = color;
        c.fillRect(-4,-1,5,2); c.fillRect(2,-1,2,2);
      }
      c.restore();
    });
    c.restore();
  }

  return { drawEquipment, tick, throwSmoke, blast, damageWood:damageCover, clearCover, notice, begin, release, interrupt, configure, blocked, smokeLimit, drawWorld, drawHud,
    count, flights, clouds, shake, arm, cancel,
    get heldCode() { return heldCode(); },
    get flashLevel() { return flashLeft > 0 ? flashLeft / flashDuration : 0; },
    get armed() { return !!live; },
    get held() { return held; }, get healing() { return treatment > 0; },
    get healProgress() { return 1 - treatment / settings.medTime; },
    get busy() { return !!held || treatment > 0 || recovery > 0; },
    get revision() { return revision; } };
};
