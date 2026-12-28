"use strict";

// Loaded only by the port preview. Ammunition belongs to each slot, cooldown to the player.
window.createPortLoadout = function createPortLoadout(random, accessoryRandom, settings) {
  const smg = { name: "SMG", auto: true, capacity: 30, ammo: 30, max: 120, reserve: 120, muzzle: 18, hip: 110, aimed: 135, settle: 0.7, precision: 0.6, drawTime: 0.55 };
  const pistol = { name: "PISTOL", auto: false, capacity: 10, ammo: 10, max: 30, reserve: 30, muzzle: 11, hip: 85, aimed: 105, settle: 0.45, precision: 0.25, drawTime: 0.4 };
  const slots = [smg, pistol];
  const colors = { SMG: "#ffad50", PST: "#77baff", HP: "#61efa1", LASER: "#ff5059",
    SUPPRESSOR: "#57e5cf", MAG: "#ffda6d", GRIP: "#bc9aff", OPTIC: "#7dd6ff" };
  const supplies = [];
  const notices = [];
  let active = smg;
  let drops = 0;
  const names = { LASER: "激光", SUPPRESSOR: "消音", MAG: "扩容", GRIP: "握把", OPTIC: "红点" };
  const kinds = Object.keys(names);
  const dropped = new Set();
  const fitted = new Set();

  function factor(kind, key) {
    return fitted.has(kind) ? 1 - settings[key] / 100 : 1;
  }

  function configure(next) {
    settings = next;
    smg.rate = settings.smgRate ?? 6;
    pistol.rate = settings.pistolRate ?? 2;
    smg.damage = settings.smgDamage ?? 22;
    pistol.damage = settings.pistolDamage ?? 22;
    // Capacity changes never create rounds or discard an already loaded magazine.
    smg.capacity = 30 + (fitted.has("MAG") ? settings.smgMag : 0);
    pistol.capacity = 10 + (fitted.has("MAG") ? settings.pistolMag : 0);
    smg.settle = 0.7 * factor("OPTIC", "opticFocus");
    pistol.settle = 0.45 * factor("OPTIC", "opticFocus");
  }
  configure(settings);
  let swap = null;
  let focus = 0;

  function tick(dt, player, input) {
    if (swap) {
      const remaining = (1 - swap.progress) * swap.to.drawTime;
      swap.progress = Math.min(1, swap.progress + dt / swap.to.drawTime);
      if (swap.progress < 1 - 1e-9) return;
      dt = Math.max(0, dt - remaining);
      active = swap.to;
      swap = null;
    }
    player.aiming = input.rmb && player.rollT <= 0;
    focus = player.aiming ? Math.min(1, focus + dt / active.settle) : 0;
    if (focus > 1 - 1e-9) focus = 1;
  }

  // The HUD and the shot both read the same half-angle in degrees.
  function spread() {
    const laser = fitted.has("LASER");
    const wide = 8 * factor("LASER", "laserReduction") * (active.auto ? factor("GRIP", "gripSpread") : 1);
    const narrow = Math.min(wide, laser ? (active.auto ? 0.42 : 0.18) : active.precision);
    return narrow + (wide - narrow) * (1 - focus) ** 2;
  }

  function swapPose(pose) {
    const t = swap.progress;
    const fold = Math.sin(Math.PI * t) ** 2;
    pose.x = 5 * fold;
    pose.y = -5.5 + 9 * fold;
    pose.angle = -1.65 * fold;
    pose.rightX = pose.x + 0.8;
    pose.rightY = pose.y;
    pose.leftX += (-5 - pose.leftX) * fold;
    pose.leftY += (2 - pose.leftY) * fold;
    pose.pouch = fold;
    pose.magazine = 0;
    pose.stow = fold;
  }

  function select(index, player, input) {
    if (swap || active === slots[index]) return;
    swap = { to: slots[index], progress: 0 };
    focus = 0;
    player.aiming = false;
    player.reloadT = 0;
    player.reloadPending = false;
    input.lmbPressed = false;
  }

  // Integrate the changing heading along a circular arc. Short chords let the
  // existing swept collision test handle the curve even on a slow frame.
  function advance(bullet, distance, sweep) {
    const path = bullet.drift;
    while (distance > 1e-8) {
      const start = path.distance;
      const limit = start < 100 ? 100 : start < 300 ? Math.min(start + 8, 300) : Infinity;
      const end = Math.min(start + distance, limit);
      const length = end - start;
      const turn = start >= 100 && start < 300 ? path.maxAngle * length / 200 : 0;
      const heading = path.initial + path.maxAngle * Math.min(1, Math.max(0, (end - 100) / 200));
      const chord = turn ? length * Math.sin(turn / 2) / (turn / 2) : length;
      bullet.vx = path.speed * Math.cos(heading);
      bullet.vy = path.speed * Math.sin(heading);
      path.distance = end;
      if (sweep(bullet, chord * Math.cos(heading - turn / 2), chord * Math.sin(heading - turn / 2))) break;
      distance -= length;
    }
  }

  function trajectory(angle, speed, aimCenter = null) {
    if (!active.auto) return null;
    const roll = random() * 2 - 1;
    // Interpolate between two headings inside the shot-time cone. Never
    // recompute the bound after the player turns, swaps or releases aim.
    const maxAngle = aimCenter === null
      ? roll * Math.PI / 15 * factor("LASER", "laserReduction") * factor("GRIP", "gripDrift")
      : (aimCenter - angle + roll * spread() * Math.PI / 180) * 0.5;
    return { initial: angle, speed, distance: 0, maxAngle };
  }

  function drop({ x, y }) {
    // One independent roll per kill. Spent slots stay empty so later odds do not inflate.
    const chance = kind => settings[kind.toLowerCase() + "Drop"];
    const total = kinds.reduce((sum, kind) => sum + chance(kind), 0);
    const rollItem = accessoryRandom();
    let cumulative = 0;
    const part = kinds.find(kind => {
      cumulative += chance(kind);
      return rollItem < cumulative / Math.max(100, total);
    });
    if (part && !dropped.has(part)) {
      dropped.add(part);
      supplies.push({ x, y, kind: part, amount: 1, ttl: settings.attachmentLife });
    }
    if (drops >= settings.supplyLimit) return;
    const roll = random() * 100;
    if (roll >= settings.supplyChance) return;
    const [kind, min, max] = roll < settings.supplyChance / 2 ? ["SMG", 10, 20] : roll < settings.supplyChance * 5 / 6 ? ["PST", 4, 8] : ["HP", 15, 25];
    supplies.push({ x, y, kind, amount: min + Math.floor(random() * (max - min + 1)), ttl: 45 });
    drops++;
  }

  function update(dt, player, maxHp, clear) {
    for (let i = notices.length - 1; i >= 0; i--) {
      if ((notices[i].ttl -= dt) <= 0) notices.splice(i, 1);
    }
    for (let i = supplies.length - 1; i >= 0; i--) {
      const item = supplies[i];
      item.ttl -= dt;
      if (item.ttl <= 0) {
        supplies.splice(i, 1);
        continue;
      }
      if (player.hp <= 0 || Math.hypot(item.x - player.x, item.y - player.y) > 14 ||
          !clear(item.x, item.y)) continue;
      if (names[item.kind]) {
        fitted.add(item.kind);
        configure(settings);
        notices.push({ kind: item.kind, amount: 1, ttl: 1.5 });
        supplies.splice(i, 1);
        continue;
      }
      const gun = item.kind === "SMG" ? smg : item.kind === "PST" ? pistol : null;
      const room = gun ? gun.max - gun.reserve : maxHp - player.hp;
      const take = Math.min(room, item.amount);
      if (take <= 0) continue;
      if (gun) gun.reserve += take;
      else player.hp += take;
      notices.push({ kind: item.kind, amount: take, ttl: 1 });
      item.amount -= take;
      if (!item.amount) supplies.splice(i, 1);
    }
  }

  function drawPickup(ctx, sprite, kind, color) {
    const med = kind === "HP", pair = kind === "SMG", extended = kind === "MAG";
    const height = med ? 11 : extended ? 11.5 : pair ? 10 : 8.5;
    const width = height * sprite.width / sprite.height;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#050c14ad";
    ctx.beginPath();
    ctx.ellipse(0.6, 2.1, med ? 6.6 : pair ? 5 : 3.5, 3.4, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.save();
    ctx.rotate(med ? -0.12 : 0.34);
    // Pair the SMG magazines and keep a single short one for pistol ammo.
    if (pair) ctx.drawImage(sprite, -width, -height / 2 + 0.6, width, height);
    ctx.drawImage(sprite, pair ? 0 : -width / 2, -height / 2, width, height);
    ctx.restore();
    ctx.fillStyle = color;
    ctx.fillRect(-3.5, 5.5, 7, 0.92);
    if (extended) ctx.fillRect(-0.46, 4, 0.92, 3.9);
  }

  function drawSupplies(ctx, camX, camY, visible) {
    for (const item of supplies) {
      if (!visible(item.x, item.y)) continue;
      const x = Math.round(item.x - camX), y = Math.round(item.y - camY);
      const color = colors[item.kind];
      ctx.save();
      const stacked = names[item.kind] && supplies.some(other =>
        other !== item && other.x === item.x && other.y === item.y);
      const sprite = window.portItemArt?.[item.kind];
      ctx.translate(x, y - (stacked ? (sprite ? 15 : 12) : 0));
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 11);
      glow.addColorStop(0, color + "aa");
      glow.addColorStop(1, color + "00");
      ctx.fillStyle = glow;
      ctx.fillRect(-11, -11, 22, 22);
      if (sprite) {
        drawPickup(ctx, sprite, item.kind, color);
        ctx.restore();
        continue;
      }
      ctx.fillStyle = "#10151b";
      ctx.fillRect(-5, -4, 10, 8);
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.6;
      ctx.strokeRect(-4.5, -3.5, 9, 7);
      ctx.fillStyle = color;
      if (item.kind === "LASER") {
        ctx.fillRect(-3, -1.5, 3, 3);
        ctx.fillRect(0, -0.4, 3, 0.8);
        ctx.fillStyle = "#fff1e3";
        ctx.fillRect(2, -1, 1, 2);
      } else if (item.kind === "SUPPRESSOR") {
        ctx.fillRect(-3.5, -1, 7, 2);
        ctx.fillStyle = "#171b23";
        ctx.fillRect(-2, -1, 0.6, 2);
      } else if (item.kind === "MAG") {
        ctx.fillRect(-2, -2.5, 4, 5);
        ctx.fillStyle = "#171b23";
        ctx.fillRect(-1, -1.5, 2, 2.5);
      } else if (item.kind === "GRIP") {
        ctx.fillRect(-3, -2, 6, 1.4);
        ctx.fillRect(-1, -1, 2, 3.5);
      } else if (item.kind === "OPTIC") {
        ctx.strokeRect(-2.5, -2.5, 5, 5);
        ctx.fillRect(-0.8, -0.8, 1.6, 1.6);
      } else if (item.kind === "HP") {
        ctx.fillRect(-1, -2.5, 2, 5);
        ctx.fillRect(-2.5, -1, 5, 2);
      } else {
        const count = item.kind === "SMG" ? 4 : 2;
        for (let i = 0; i < count; i++) ctx.fillRect(i * 2 - count + 0.4, -2, 1.2, 4);
      }
      ctx.restore();
    }
  }

  function drawNotices(ctx, x, y) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.lineWidth = 1.5;
    notices.forEach(({ kind, amount, ttl }, i) => {
      ctx.font = names[kind] ? "bold 8px sans-serif" : "bold 6px monospace";
      const label = names[kind] ? names[kind] + " 已装配" : `+${amount} ${kind}`;
      const top = y - 30 - (1 - ttl) * 11 - 8 * i;
      ctx.globalAlpha = Math.min(1, ttl * 2);
      ctx.strokeStyle = "#10151b";
      ctx.strokeText(label, x, top);
      ctx.fillStyle = colors[kind];
      ctx.fillText(label, x, top);
    });
    ctx.restore();
  }

  function drawAttachments(ctx, muzzle, pistol, textured = false) {
    if (textured && !pistol && fitted.has("GRIP")) {
      ctx.fillStyle = "#161611";
      ctx.fillRect(-1.7, -6.2, 3.4, 2.3);
      ctx.fillStyle = "#726c54";
      for (let i = 0; i < 3; i++) ctx.fillRect(-1.5, -6 + i * 0.68, 3, 0.24);
    }
    if (textured && fitted.has("LASER")) {
      const y = pistol ? -3.5 : -8.4;
      ctx.fillStyle = "#202527";
      ctx.fillRect(0.82, y, 1.12, 2.17);
      ctx.fillStyle = "#766e61";
      ctx.fillRect(1.52, y + 0.55, 0.22, 1.32);
      ctx.fillStyle = "#ff4a3d";
      ctx.fillRect(1, y, 0.76, 0.48);
    }
    if (textured && fitted.has("SUPPRESSOR")) {
      const length = pistol ? 2.18 : 3.96;
      ctx.fillStyle = "#100f12";
      ctx.beginPath();
      ctx.roundRect(-1.04, muzzle, 2.08, length, 0.32);
      ctx.fill();
      ctx.fillStyle = "#44413c";
      ctx.fillRect(-0.82, muzzle + 0.2, 1.64, length - 0.42);
      ctx.fillStyle = "#989281";
      ctx.fillRect(-0.6, muzzle + 0.24, 0.27, length - 0.52);
      ctx.fillStyle = "#211f20";
      for (const t of [0.21, 0.72, 0.84]) ctx.fillRect(-0.9, muzzle + length * t, 1.8, 0.13);
    } else if (fitted.has("SUPPRESSOR")) {
      ctx.fillStyle = "#162226";
      ctx.fillRect(-1.35, muzzle, 2.7, pistol ? 2.5 : 4);
      ctx.fillStyle = "#598683";
      ctx.fillRect(-0.9, muzzle + 0.4, 0.6, pistol ? 1.7 : 3);
    }
    if (textured && fitted.has("OPTIC")) {
      ctx.fillStyle = "#121113";
      ctx.beginPath();
      ctx.roundRect(-1.06, -2.87, 2.12, 1.8, 0.4);
      ctx.fill();
      ctx.fillStyle = "#766e61";
      ctx.fillRect(-0.85, -2.56, 1.7, 0.98);
      ctx.fillStyle = "#591e21";
      ctx.fillRect(-0.64, -2.5, 1.28, 0.75);
      ctx.fillStyle = "#ff8170";
      ctx.fillRect(-0.28, -2.38, 0.56, 0.32);
    } else if (fitted.has("OPTIC")) {
      ctx.fillStyle = "#151820";
      ctx.fillRect(-1.3, -3.1, 2.6, 1.8);
      ctx.fillStyle = "#ff6565";
      ctx.fillRect(-0.6, -3, 1.2, 0.7);
    }
  }

  function drawPanel(ctx, reload) {
    ctx.save();
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    kinds.forEach((kind, i) => {
      const x = 8 + i * 53;
      const owned = fitted.has(kind);
      const color = owned ? colors[kind] : "#77879b";
      ctx.fillStyle = color + (owned ? "25" : "10");
      ctx.fillRect(x, 118, 50, 24);
      ctx.fillStyle = color;
      ctx.fillText(names[kind], x + 25, 123);
      if (owned && (kind !== "GRIP" || active.auto)) ctx.fillRect(x, 140, 50, 2);
    });
    ctx.textAlign = "left";
    slots.forEach((gun, i) => {
      const selected = active === gun;
      const y = 37 + i * 40;
      const ratio = gun.ammo / gun.capacity;
      const accent = gun.auto ? colors.SMG : colors.PST;
      const ink = !gun.ammo ? "#ff6369" : ratio < 0.2 ? "#ff9740" : accent;
      ctx.fillStyle = selected ? accent + "20" : "#ffffff06";
      ctx.fillRect(8, y, 264, 36);
      ctx.fillStyle = selected ? accent : "#59647a";
      ctx.fillRect(8, y, 3, 36);
      ctx.font = "bold 13px monospace";
      ctx.fillStyle = selected ? "#ffffff" : "#bac3d3";
      ctx.fillText(`${i + 1}  ${gun.name}`, 18, y + 5);
      ctx.font = "11px monospace";
      ctx.fillStyle = selected ? accent : "#9caabe";
      let mode = gun.auto ? "AUTO" : "SEMI";
      if (selected && reload > 0) mode = `LOAD ${Math.floor(reload * 100)}%`;
      if (swap?.to === gun) mode = `SWAP ${Math.floor(swap.progress * 100)}%`;
      ctx.fillText(mode, 105, y + 6);
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "right";
      ctx.fillStyle = ink;
      ctx.fillText(`${gun.ammo} / ${gun.reserve}`, 262, y + 4);
      ctx.textAlign = "left";
      const segments = Math.max(gun.ammo, gun.capacity);
      const step = 245 / segments;
      for (let j = 0; j < segments; j++) {
        ctx.fillStyle = j < gun.ammo ? ink : "#394252";
        ctx.fillRect(18 + j * step, y + 24, step - 1.5, 5);
      }
    });
    ctx.restore();
  }

  return {
    get active() { return active; },
    get held() { return swap && swap.progress >= 0.5 ? swap.to : active; },
    get switching() { return !!swap; },
    get laser() { return fitted.has("LASER"); },
    get shotVolume() { return factor("SUPPRESSOR", "quietAudio"); },
    get shotRange() { return factor("SUPPRESSOR", "quietRange"); },
    get shotAlert() { return factor("SUPPRESSOR", "quietAlert"); },
    configure, drawAttachments,
    hasPart(kind) { return fitted.has(kind); },
    get focus() { return focus; },
    resetAim() { focus = 0; },
    slots, supplies, notices, select, tick, swapPose, spread, advance, trajectory,
    drop, update, drawSupplies, drawNotices, drawPanel };
};
