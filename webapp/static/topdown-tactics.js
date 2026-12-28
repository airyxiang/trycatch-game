"use strict";

window.createPortTactics = function createPortTactics(settings, player, maxHp, covers, width, height, raycast, clear, rays, brush = []) {
  const slots = [
    ["frag", "手榴弹", "#ff945e"],
    ["smoke", "烟雾弹", "#9ad9ff"],
    ["med", "医疗包", "#6fe3b6"],
  ];
  const count = {};
  const flights = [], clouds = [], blasts = [];
  let held = null, treatment = 0, recovery = 0, revision = 0;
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
    if (!count.med) treatment = 0;
  }
  configure(settings);

  function notice(text) {
    message = text;
    messageTime = 1.25;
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
  function path(aim) {
    let x = player.x, y = player.y;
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

  function release(code, aim) {
    if (!held || code !== (held === "frag" ? "Digit3" : "Digit4")) return false;
    const points = path(aim);
    const end = points.at(-1);
    count[held]--;
    const flight = 0.32 + end.travel / 560;
    flights.push({ kind: held, points, ...end, flight, age: 0,
      fuse: held === "frag" ? settings.fragFuse : 0 });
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

  function tick(dt, enemies, hurt, sound, ignite, onFrag) {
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
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      f.age += dt;
      if (f.age < f.flight + f.fuse) continue;
      flights.splice(i, 1);
      const { x, y } = f;
      if (f.kind === "smoke") {
        const boundary = rays(x, y, 0, 2 * Math.PI, 96, settings.smokeRadius * 1.28);
        clouds.push({ x, y, boundary, age: 0, r: 0, radius: settings.smokeRadius, life: settings.smokeTime, density: 0 });
        continue;
      }
      onFrag?.(x, y);
      blast(x, y, settings.fragRadius, settings.fragDamage, enemies, hurt, sound, true);
      ignite?.(x, y, settings.fragRadius);
    }
  }

  function damageWood(box, damage) {
    if (box.destroyed || damage <= 0) return;
    box.hp = Math.max(0, box.hp - damage);
    revision++;
    if (box.hp) return;
    box.destroyed = true;
    covers.splice(covers.indexOf(box), 1);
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
      if (b.kind !== "wood") continue;
      const dx = Math.max(b.x, Math.min(x, b.x + b.w)) - x;
      const dy = Math.max(b.y, Math.min(y, b.y + b.h)) - y;
      const d = Math.hypot(dx, dy);
      if (d >= radius || (d && !clear(x, y, x + dx * 0.999, y + dy * 0.999))) continue;
      hits.push([b, Math.round(power * (1 - (d / radius) ** 2))]);
    }
    for (const [box, damage] of hits) damageWood(box, damage);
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
      const t = Math.min(1, (f.age - 0.11) / (f.flight - 0.11));
      const distance = t * f.travel;
      const i = f.points.findIndex(pt => pt.travel >= distance);
      const a = f.points[Math.max(0, i - 1)], b = f.points[i];
      const u = (distance - a.travel) / (b.travel - a.travel || 1);
      const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
      if (!visible(x, y)) continue;
      const z = 13 * Math.sin(t * Math.PI);
      circle(c, x, y, 2.3, "#08101999");
      const sprite = window.portItemArt?.[f.kind];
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
        circle(c, x, y - z - 0.6, 1.2, f.kind === "smoke" ? "#9ad9ff" : "#ff9866");
      }
      if (t === 1 && f.fuse) {
        c.beginPath();
        c.arc(x, y, 4.6, -Math.PI / 2, 2 * Math.PI * (1 - (f.age - f.flight) / f.fuse) - Math.PI / 2);
        c.strokeStyle = "#ff724d";
        c.stroke();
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

  function drawHud(c, cx, cy, height, aim) {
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
      if (!f.fuse || f.age < f.flight) continue;
      c.fillStyle = "#171419ed";
      c.fillRect(f.x - 10, f.y - 20, 20, 10);
      c.font = "bold 7px monospace";
      c.textAlign = "center";
      c.fillStyle = "#ffab80";
      c.fillText((Math.ceil(10 * (f.flight + f.fuse - f.age)) / 10).toFixed(1), f.x, f.y - 12);
    }
    if (held) {
      const points = path(aim);
      const end = points.at(-1);
      const radius = held === "frag" ? settings.fragRadius : settings.smokeRadius;
      const risk = held === "frag" && Math.hypot(end.x - player.x, end.y - player.y) < radius &&
        clear(end.x, end.y, player.x, player.y);
      const color = risk ? "#ff5248" : held === "frag" ? slots[0][2] : slots[1][2];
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
        c.fillText("当心自伤", player.x, player.y + 20);
      }
    }
    c.restore();
    c.save();
    c.font = "bold 7px sans-serif";
    c.textBaseline = "middle";
    c.textAlign = "left";
    const top = height - 20;
    slots.forEach(([kind, label, color], i) => {
      const x = 6 + i * 53;
      c.globalAlpha = count[kind] ? 1 : 0.52;
      c.fillStyle = "#07131fe6";
      c.fillRect(x, top, 51, 15);
      c.fillStyle = color;
      c.fillRect(x, top, 51, held === kind || (kind === "med" && treatment) ? 2 : 0.6);
      c.fillText(String(i + 3), x + 3, top + 8);
      c.fillStyle = "#f1f4fa";
      c.fillText(label, x + 11, top + 8);
      c.fillText("×" + count[kind], x + 38, top + 8);
    });
    c.globalAlpha = 1;
    if (treatment || messageTime > 0) {
      c.fillStyle = "#07131fee";
      c.fillRect(6, top - 16, 104, 14);
      c.fillStyle = treatment ? "#6fe3b6" : "#ffe1aa";
      c.fillText(treatment ? "治疗中  " + treatment.toFixed(1) + " s" : message, 10, top - 9);
      if (treatment) c.fillRect(6, top - 3, 104 * (1 - treatment / settings.medTime), 1.6);
    }
    c.restore();
  }

  return { tick, blast, damageWood, notice, begin, release, interrupt, configure, blocked, smokeLimit, drawWorld, drawHud,
    count, flights, clouds, shake, cancel() { held = null; },
    get held() { return held; }, get healing() { return treatment > 0; },
    get busy() { return !!held || treatment > 0 || recovery > 0; },
    get revision() { return revision; } };
};
