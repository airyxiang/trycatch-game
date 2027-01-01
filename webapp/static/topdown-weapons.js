"use strict";

// Each slot retains its parts. Each gun owns its magazine. Reserves belong to the round.
window.createPortLoadout = function createPortLoadout(random, accessoryRandom, settings) {
  const catalog = window.portWeaponCatalog;
  const parts = window.portAttachments;
  const mountLabels = window.portMountLabels;
  const mounts = Object.keys(mountLabels);
  const fitted = { primary: {}, secondary: {} };
  const reserves = new Map();
  const supplies = [];
  const notices = [];
  const colors = { SMG: "#ffad50", PST: "#77baff" };
  const dropped = new WeakSet();
  const ground = [];
  const maxDrops = 48;
  const lifetime = 90;
  const ammoPickupOffset = 18;
  const pickupRadius = 14;
  let drops = 0;
  let swap = null;
  let focus = 0;

  function createGun(definition) {
    const { caliber } = definition;
    return {
      definition, name: definition.name, slot: definition.slot,
      muzzle: definition.muzzle, hip: definition.hip, aimed: definition.aimed,
      fullAuto: !!definition.modes.Auto, ammo: 0, bloom: 0, recoveryDelay: 0,
      get reserve() { return reserves.get(caliber) ?? 0; },
      set reserve(rounds) { reserves.set(caliber, Math.max(0, Math.min(rounds, window.portAmmoLimits[caliber]))); },
    };
  }

  const chosen = catalog[settings.primaryWeapon];
  const slots = [createGun(chosen?.slot === "primary" ? chosen : catalog.MP5), createGun(catalog.GLOCK17)];
  let active = slots[0];
  for (const gun of slots) {
    // Shared calibers get the larger starting allowance, never the sum.
    gun.reserve = Math.max(gun.reserve, gun.definition.startReserve);
    for (const kind of gun.definition.parts) {
      const mount = parts[kind].mount;
      if (settings[gun.slot + mount] === kind) fitted[gun.slot][mount] = kind;
    }
    configureGun(gun);
    gun.ammo = gun.capacity;
  }

  function replenish(caliber, amount) {
    const gun = slots.find(g => g.definition.caliber === caliber);
    if (!gun || !Number.isInteger(amount) || amount <= 0) return 0;
    const before = gun.reserve;
    gun.reserve += amount;
    return gun.reserve - before;
  }

  function hasPart(kind, gun = active) {
    return gun.definition.parts.includes(kind) && fitted[gun.slot][parts[kind].mount] === kind;
  }

  function factor(kind, key, gun = active) {
    return hasPart(kind, gun) ? 1 - settings[key] / 100 : 1;
  }

  function configureGun(gun) {
    const def = gun.definition;
    const mode = gun.fullAuto ? "Auto" : "Single";
    const base = def.modes[mode];
    const value = (key, fallback) => settings[def.prefix + key] ?? fallback;
    gun.rate = value("Rate", def.rate);
    gun.damage = value("Damage", def.damage);
    gun.drawTime = value("DrawTime", def.drawTime);
    gun.reloadTime = value("ReloadTime", def.reloadTime) * factor("QUICKMAG", "quickMagReduction", gun);
    // A live capacity change never creates or discards loaded rounds.
    const extension = gun.slot === "primary" ? settings.smgMag : settings.pistolMag;
    gun.capacity = def.capacity + (hasPart("MAG", gun) ? extension : 0);
    gun.hipSpread = value(mode + "Hip", base.hip);
    gun.precision = value(mode + "Aim", base.aim);
    gun.settle = value(mode + "Settle", base.settle) * factor("OPTIC", "opticFocus", gun);
    gun.drift = value(mode + "Drift", base.drift);
    gun.bloomStep = value(mode + "Bloom", base.bloom);
    if (gun.fullAuto) gun.bloomStep *= factor("COMPENSATOR", "compensatorReduction", gun);
    gun.bloomLimit = value(mode + "Limit", base.limit);
    gun.recoveryRate = value("RecoveryRate", def.recoveryRate ?? 0);
    gun.recoveryTime = value("RecoveryDelay", def.recoveryDelay ?? 0);
  }

  function configure(next) {
    settings = next;
    for (const gun of slots) configureGun(gun);
  }

  // Exchange only the physical gun and loaded rounds. Incompatible parts stay
  // in their mount and become effective again when the new model supports them.
  function exchangeWeapon(item, player) {
    const def = catalog[item.id];
    if (!def || swap || player.reloadT > 0 || !Number.isInteger(item.ammo) || item.ammo < 0) return false;
    const index = slots.findIndex(gun => gun.slot === def.slot);
    if (index < 0) return false;
    const previous = slots[index];
    const next = createGun(def);
    if (def.modes.Auto && def.modes.Single && item.fullAuto !== undefined) next.fullAuto = item.fullAuto;
    configureGun(next);
    next.ammo = item.ammo;
    item.id = previous.definition.id;
    item.ammo = previous.ammo;
    item.fullAuto = previous.fullAuto;
    slots[index] = next;
    notices[0] = { kind: def.id, ttl: 1 };
    if (previous === active) {
      active = next;
      focus = 0;
    }
    return true;
  }

  // An explicit exchange leaves the previous part in the same ground item.
  function exchangePart(item) {
    const kind = item.kind;
    const index = supplies.indexOf(item);
    if (index < 0 || swap || !active.definition.parts.includes(kind)) return false;
    const mount = parts[kind].mount;
    const previous = fitted[active.slot][mount];
    if (previous === kind) return false;
    fitted[active.slot][mount] = kind;
    configureGun(active);
    if (previous) {
      item.kind = previous;
    } else supplies.splice(index, 1);
    notices[0] = { kind, ttl: 1 };
    return true;
  }

  function tick(dt, player, input) {
    // Recover in simulation time, including during reloads and weapon swaps.
    for (const gun of slots) {
      if (!gun.bloom) continue;
      const recovering = Math.max(0, dt - gun.recoveryDelay);
      gun.recoveryDelay = Math.max(0, gun.recoveryDelay - dt);
      gun.bloom = Math.max(0, gun.bloom - recovering * gun.recoveryRate);
    }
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

  // Commit only after the projectile has captured its cone. Changing the
  // selector cannot clear the dispersion left by an automatic burst.
  function recordShot() {
    if (active.bloom < active.bloomLimit) {
      active.bloom = Math.min(active.bloomLimit, active.bloom + active.bloomStep);
    }
    active.recoveryDelay = active.recoveryTime;
  }

  // The HUD and the shot both read the same half-angle in degrees.
  function spread(sliding = false) {
    const wide = (active.hipSpread + active.bloom) * factor("LASER", "laserReduction") *
      factor("GRIP", "gripSpread");
    const aimed = (active.precision + active.bloom) * (hasPart("LASER") ? active.definition.laserAimScale : 1);
    const narrow = Math.min(wide, aimed);
    const half = narrow + (wide - narrow) * (1 - focus) ** 2;
    return sliding ? half * settings.slideSpread : half;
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
    if (swap) return;
    if (active === slots[index]) {
      if (active.definition.modes.Auto && active.definition.modes.Single) {
        active.fullAuto = !active.fullAuto;
        configureGun(active);
      }
      return;
    }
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
    // Zero hip drift still uses the aimed cone and the same seeded shot roll.
    if (active.drift == null) return null;
    const roll = random() * 2 - 1;
    // Interpolate between two headings inside the shot-time cone. Never
    // recompute the bound after the player turns, swaps or releases aim.
    const maxAngle = aimCenter === null
      ? roll * active.drift * Math.PI / 180 * factor("LASER", "laserReduction") * factor("GRIP", "gripDrift")
      : (aimCenter - angle + roll * spread() * Math.PI / 180) * 0.5;
    return { initial: angle, speed, distance: 0, maxAngle };
  }

  function expire() {
    const item = ground.shift();
    for (let i = supplies.length - 1; i >= 0; i--) {
      if (supplies[i].source === item || supplies[i] === item.part) supplies.splice(i, 1);
    }
  }

  function drop(enemy) {
    if (!(enemy.hp <= 0) || dropped.has(enemy)) return;
    dropped.add(enemy);
    const { x, y, weapon, ammo } = enemy;
    if (weapon) {
      if (ground.length >= maxDrops) expire();
      const { id, caliber } = weapon.definition;
      const item = { x, y, id, ammo: ammo?.rounds ?? 0, ttl: lifetime };
      ground.push(item);
      const installed = Object.values(weapon.fitted);
      if (installed.length) {
        const kind = installed[Math.floor(accessoryRandom() * installed.length)];
        item.part = { x, y, kind };
        supplies.push(item.part);
      }
      // Only a fraction of the remaining reserve survives. Loose rounds
      // keep their original caliber when the physical gun changes hands.
      if (ammo?.reserve > 0) {
        const amount = Math.min(window.portAmmoDropLimits[caliber], Math.ceil(ammo.reserve / 6));
        const kind = caliber === "9mm" ? "PST" : "SMG";
        supplies.push({ x, y, kind, caliber, amount, source: item });
      }
    }

    // Keep the original health share (one sixth of successful supply rolls),
    // the round budget and partial healing. Health outlives discarded guns.
    if (drops >= settings.supplyLimit) return;
    const roll = accessoryRandom() * 100;
    if (roll >= settings.supplyChance) return;
    drops++;
    if (roll >= settings.supplyChance * 5 / 6) {
      supplies.push({ x, y, kind: "HP", amount: 15 + Math.floor(accessoryRandom() * 11) });
    }
  }

  function update(dt, player, maxHp, clear) {
    for (const item of ground) item.ttl -= dt;
    while (ground.length && ground[0].ttl <= 0) expire();
    for (let i = notices.length - 1; i >= 0; i--) {
      if ((notices[i].ttl -= dt) <= 0) notices.splice(i, 1);
    }
    for (let i = supplies.length - 1; i >= 0; i--) {
      const item = supplies[i];
      if (parts[item.kind] || player.hp <= 0) continue;
      const dx = player.x - item.x, dy = player.y - item.y;
      // Keep both pickup zones even though loose ammo no longer has a sprite.
      if (Math.hypot(dx, dy) > pickupRadius && (!item.source ||
          Math.hypot(dx - ammoPickupOffset, dy) > pickupRadius || !clear(item.x + ammoPickupOffset, item.y))) continue;
      if (!clear(item.x, item.y)) continue;
      const health = item.kind === "HP";
      const take = health ? Math.min(maxHp - player.hp, item.amount) : replenish(item.caliber, item.amount);
      if (take <= 0) continue;
      if (health) {
        player.hp += take;
        item.amount -= take;
      }
      if (!health || !item.amount) supplies.splice(i, 1);
    }
  }

  function drawSupplies(ctx, camX, camY, visible, width, height) {
    const icons = window.portEquipmentArt?.icons;
    for (const item of ground) {
      const x = Math.round(item.x - camX), y = Math.round(item.y - camY);
      if (x < -24 || y < -24 || x > width + 24 || y > height + 24 || !visible(item.x, item.y)) continue;
      const gun = icons?.[item.id];
      if (gun) ctx.drawImage(gun, x - 11, y - 5, 22, 10);
      const kind = item.part?.kind;
      if (!kind) continue;
      const sprite = icons?.[kind] ?? window.portItemArt?.[kind];
      if (!sprite) continue;
      const h = Math.min(kind === "MAG" ? 11.5 : 8.5, 15 * sprite.height / sprite.width);
      const w = h * sprite.width / sprite.height;
      ctx.save();
      ctx.translate(x, y - 14);
      ctx.rotate(0.34);
      ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  function drawNotices(ctx, x, y) {
    if (!notices.length) return;
    const { kind, ttl } = notices[0];
    const label = catalog[kind] ? "已换装 " + catalog[kind].name : parts[kind].name + " 已装配";
    ctx.save();
    ctx.textAlign = "center";
    ctx.lineWidth = 1.5;
    ctx.font = "bold 8px sans-serif";
    ctx.globalAlpha = Math.min(1, ttl * 2);
    ctx.strokeStyle = "#10151b";
    ctx.strokeText(label, x, y - 30);
    ctx.fillStyle = parts[kind]?.color ?? "#82ffd1";
    ctx.fillText(label, x, y - 30);
    ctx.restore();
  }

  function heldGun() {
    return swap && swap.progress >= 0.5 ? swap.to : active;
  }

  function drawAttachments(ctx, muzzle, pistol, textured = false) {
    const gun = heldGun();
    if (hasPart("COMPENSATOR", gun)) {
      ctx.fillStyle = "#141719";
      ctx.fillRect(-1.08, muzzle, 2.16, 2.5);
      ctx.fillStyle = "#acaa98";
      for (let i = 0; i < 3; i++) ctx.fillRect(-0.9, muzzle + 0.25 + i * 0.8, 1.8, 0.3);
    }
    if (hasPart("QUICKMAG", gun)) {
      ctx.fillStyle = "#92c582";
      ctx.fillRect(-0.85, 0.65, 1.7, 0.45);
    }
    if (textured && !pistol && hasPart("GRIP", gun)) {
      ctx.fillStyle = "#161611";
      ctx.fillRect(-1.7, -6.2, 3.4, 2.3);
      ctx.fillStyle = "#726c54";
      for (let i = 0; i < 3; i++) ctx.fillRect(-1.5, -6 + i * 0.68, 3, 0.24);
    }
    if (textured && hasPart("LASER", gun)) {
      const y = pistol ? -3.5 : -8.4;
      ctx.fillStyle = "#202527";
      ctx.fillRect(0.82, y, 1.12, 2.17);
      ctx.fillStyle = "#766e61";
      ctx.fillRect(1.52, y + 0.55, 0.22, 1.32);
      ctx.fillStyle = "#ff4a3d";
      ctx.fillRect(1, y, 0.76, 0.48);
    }
    if (textured && hasPart("SUPPRESSOR", gun)) {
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
    } else if (hasPart("SUPPRESSOR", gun)) {
      ctx.fillStyle = "#162226";
      ctx.fillRect(-1.35, muzzle, 2.7, pistol ? 2.5 : 4);
      ctx.fillStyle = "#598683";
      ctx.fillRect(-0.9, muzzle + 0.4, 0.6, pistol ? 1.7 : 3);
    }
    if (textured && hasPart("OPTIC", gun)) {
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
    } else if (hasPart("OPTIC", gun)) {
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
    const width = 264 / mounts.length;
    mounts.forEach((mount, i) => {
      const x = 8 + i * width;
      const kind = fitted[active.slot][mount];
      const owned = kind && hasPart(kind);
      const color = owned ? parts[kind].color : "#77879b";
      ctx.fillStyle = color + (owned ? "25" : "10");
      ctx.fillRect(x, 118, width - 2, 24);
      ctx.fillStyle = color;
      ctx.fillText(owned ? parts[kind].label : mountLabels[mount], x + width / 2 - 1, 123);
      if (owned) ctx.fillRect(x, 140, width - 2, 2);
    });
    ctx.textAlign = "left";
    slots.forEach((gun, i) => {
      const selected = active === gun;
      const y = 37 + i * 40;
      const ratio = gun.ammo / gun.capacity;
      const accent = gun.slot === "primary" ? colors.SMG : colors.PST;
      const ink = !gun.ammo ? "#ff6369" : ratio < 0.2 ? "#ff9740" : accent;
      ctx.fillStyle = selected ? accent + "20" : "#ffffff06";
      ctx.fillRect(8, y, 264, 36);
      ctx.fillStyle = selected ? accent : "#59647a";
      ctx.fillRect(8, y, 3, 36);
      ctx.font = "bold 13px monospace";
      ctx.fillStyle = selected ? "#ffffff" : "#bac3d3";
      ctx.fillText(`${i + 1}  ${gun.name}`, 18, y + 5, 79);
      ctx.font = "bold 11px sans-serif";
      ctx.fillStyle = gun.fullAuto ? colors.SMG : colors.PST;
      const bars = gun.fullAuto ? 3 : 1;
      for (let j = 0; j < bars; j++) ctx.fillRect(109 - 4 * j, y + 7, 2.5, 9);
      ctx.fillText(gun.fullAuto ? "连发" : "单发", 115, y + 5);
      const progress = swap?.to === gun ? swap.progress : selected ? reload : 0;
      if (progress > 0) {
        ctx.font = "10px monospace";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`${swap?.to === gun ? "SWAP" : "LOAD"} ${Math.floor(progress * 100)}%`, 142, y + 6, 47);
      } else {
        ctx.font = "10px monospace";
        ctx.fillStyle = "#a5b9ca";
        ctx.fillText(gun.definition.caliber, 142, y + 6, 47);
      }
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
    get held() { return heldGun(); },
    get switching() { return !!swap; },
    get laser() { return hasPart("LASER"); },
    get shotVolume() { return factor("SUPPRESSOR", "quietAudio"); },
    get shotRange() { return factor("SUPPRESSOR", "quietRange"); },
    get shotAlert() { return factor("SUPPRESSOR", "quietAlert"); },
    configure, drawAttachments, hasPart, exchangePart, exchangeWeapon, replenish,
    get focus() { return focus; },
    resetAim() { focus = 0; },
    slots, ground, supplies, notices, select, tick, swapPose, spread, recordShot, advance, trajectory,
    drop, update, drawSupplies, drawNotices, drawPanel };
};
