"use strict";

window.createPortProps = function createPortProps(world, settings, player, maxHp, loadout, tactics, clear, blast, radio, random, open) {
  const labels = { ammoBoxes: "补充备弹", healthBoxes: "恢复生命", terminals: "扫描文件" };
  const items = [], pool = [];
  const { armory, sites, distance } = window.portSupplySites(world, random, open);
  const rolls = Array.from({ length: 4 }, () => random() < .5 ? 0 : 1);
  const variable = (max, i) => Math.max(Math.min(max, 1), max - rolls[i]);
  let scan = 0, marks = [], air = null, deliveries = 0, elapsed = 0, intervalRoll = random();

  let flight = null;

  function available(p) {
    return pool.every(q => distance(p, q) >= 30) && (!air || distance(p, air) >= 30);
  }

  function configure(next) {
    settings = next;
    items.length = 0;
    if (!next.airEnabled) {
      air = null;
      flight = null;
    }
    function add(kind, count, depot = false) {
      for (let i = 0; i < count; i++) {
        let item = pool.find(p => p.kind === kind && p.index === i && p.depot === depot);
        if (!item) {
          const supply = kind === "ammoBoxes" || kind === "healthBoxes";
          const point = (depot && armory.find(available)) ||
            (supply && sites.find(available)) || world.propPoints.find(available);
          if (!point) break;
          item = { ...point, kind, index: i, depot, used: false };
          pool.push(item);
        }
        items.push(item);
      }
    }
    add("ammoBoxes", variable(next.depotAmmo, 0), true);
    add("healthBoxes", next.depotMed ? rolls[1] : 0, true);
    add("ammoBoxes", variable(next.looseAmmo, 2));
    add("healthBoxes", variable(next.looseMed, 3));
    add("terminals", next.terminals);
    add("barrels", next.barrels);
    if (air && !flight) items.push(air);
  }
  configure(settings);

  function drop(dt) {
    if (!settings.airEnabled) return;
    elapsed += dt;
    if (air) {
      if (flight) {
        const remaining = flight.advance(dt);
        if (remaining < 0) return;
        flight = null;
        items.push(air);
        air.age = remaining;
        radio.send("supply", "物资已落地，注意绿色信号烟。\n约 " + air.location);
        tactics.notice("空投已落地 · 靠近按 E 回收");
      } else air.age += dt;
      if (!air.used && air.age < settings.airLife) return;
      items.splice(items.indexOf(air), 1);
      air = null;
    }
    if (deliveries >= settings.airLimit) return;
    const min = deliveries ? settings.airMin : settings.airFirstMin;
    const max = deliveries ? settings.airMax : settings.airFirstMax;
    if (elapsed < min + (max - min) * intervalRoll) return;
    const choices = sites.filter(p => p.outdoor && available(p) && distance(p, player) > 160 &&
      !p.delivered && !world.brush?.some(b => distance(p, { x: b.x + b.w / 2, y: b.y + b.h / 2 }) < 42));
    if (!choices.length) {
      elapsed -= 5;
      return;
    }
    const site = choices[Math.floor(random() * choices.length)];
    site.delivered = true;
    air = { x: site.x, y: site.y, kind: random() < .65 ? "ammoBoxes" : "healthBoxes", age: 0, used: false };
    flight = window.createPortAirdrop(air, player, settings);
    deliveries++;
    elapsed = 0;
    intervalRoll = random();
    const angle = random() * Math.PI * 2, error = Math.sqrt(random()) * settings.airError;
    const clamp = v => Math.min(2000, Math.max(0, v));
    const estimate = { x: clamp(air.x + Math.cos(angle) * error), y: clamp(air.y + Math.sin(angle) * error) };
    air.location = radio.coords(estimate);
    radio.send("supply", "运输机进场，准备空投" + (air.kind === "ammoBoxes" ? "弹药" : "医疗物资") + "。\n约 " + air.location);
    tactics.notice("运输机进场 · 查看无线电");
  }

  function usable(item) {
    if (item.kind === "healthBoxes") return player.hp < maxHp;
    if (item.kind === "ammoBoxes") {
      const gun = loadout.active;
      return gun.reserve < window.portAmmoLimits[gun.definition.caliber];
    }
    return scan <= 0 && world.safes.some(s => !s.collected);
  }

  function nearest() {
    let best, fallback, range = settings.useRange, fallbackRange = range;
    for (const item of items) {
      if (item.used || item.kind === "barrels") continue;
      const { x, y } = item;
      const d = Math.hypot(x - player.x, y - player.y);
      if (d <= range && clear(player.x, player.y, x, y) && !tactics.blocked(player.x, player.y, x, y)) {
        if (!usable(item)) {
          if (d <= fallbackRange) {
            fallback = item;
            fallbackRange = d;
          }
          continue;
        }
        best = item;
        range = d;
      }
    }
    return best ?? fallback;
  }

  function use(item = nearest()) {
    if (!item) return false;
    if (player.rollT > 0 || player.actionLockT > 0 || player.reloadT > 0 || loadout.switching) return true;
    if (item.kind === "terminals") {
      if (world.safes.every(s => s.collected)) {
        tactics.notice("文件已集齐");
        return true;
      }
      if (scan > 0) {
        tactics.notice("情报仍有效");
        return true;
      }
      scan = settings.intelTime;
      const r = settings.intelRadius;
      marks = world.safes.filter(s => !s.collected).map(s => {
        const angle = (s.x * 13 + s.y * 7) % (2 * Math.PI);
        const d = r * (.25 + ((s.x + s.y) % 53) / 100);
        const target = s.officer ?? s;
        const clamp = v => Math.min(2000, Math.max(0, v));
        return { file: s, x: clamp(target.x + d * Math.cos(angle)), y: clamp(target.y + d * Math.sin(angle)), r };
      });
      radio.send("intel", "扫描到 " + marks.length + " 处文件信号。\n" +
        marks.map(p => "#" + p.file.number + "  约 " + radio.coords(p)).join("\n"));
      tactics.notice("搜索区已标记");
    } else {
      const ammo = item.kind === "ammoBoxes";
      const gun = loadout.active;
      const refill = gun.definition.caliber === "9mm" ? settings.refill9mm : settings.refill762;
      const gain = ammo ? loadout.replenish(gun.definition.caliber, refill) : Math.min(maxHp - player.hp, settings.boxHeal);
      if (gain <= 0) {
        tactics.notice(ammo ? "当前备弹已满" : "生命已满");
        return true;
      }
      if (!ammo) player.hp += gain;
      tactics.notice((ammo ? gun.definition.caliber + " 备弹 +" : "生命 +") + Math.ceil(gain));
    }
    item.used = true;
    if (item === air) radio.send("supply", "空投物资已回收。");
    return true;
  }

  function detonate(item) {
    if (item.used) return;
    item.used = true;
    blast(item.x, item.y, settings.barrelRadius, settings.barrelDamage);
    ignite(item.x, item.y, settings.barrelRadius);
  }

  function ignite(x, y, radius) {
    for (const b of items) {
      if (b.kind === "barrels" && !b.used && Math.hypot(b.x - x, b.y - y) < radius &&
          clear(x, y, b.x, b.y)) detonate(b);
    }
  }

  function tick(dt) {
    drop(dt);
    scan = world.safes.every(s => s.collected) ? 0 : Math.max(0, scan - dt);
  }

  function drawIntel(c, sx, sy) {
    if (!scan) return;
    c.save();
    c.lineWidth = 1.5;
    c.strokeStyle = "#6de8ff";
    c.fillStyle = "#32d5ff36";
    for (const { file, x, y, r } of marks) {
      if (file.collected) continue;
      c.beginPath();
      c.arc(x * sx, y * sy, r * sx, 0, 2 * Math.PI);
      c.fill();
      c.stroke();
    }
    c.fillStyle = "#071923ee";
    c.fillRect(5, 5, 83, 21);
    c.font = "bold 12px sans-serif";
    c.fillStyle = "#8febff";
    c.fillText("情报  " + Math.ceil(scan) + " s", 12, 20);
    c.restore();
  }

  function prompt(c, cx, cy, item = nearest()) {
    if (!item) return;
    c.save();
    c.translate(player.x - cx, player.y - cy < 40 ? player.y - cy + 30 : player.y - cy - 30);
    c.fillStyle = "#061522ed";
    c.fillRect(-34, -8, 68, 15);
    c.fillStyle = "#c9f7ff";
    c.font = "bold 9px sans-serif";
    c.textAlign = "center";
    c.fillText("E  " + labels[item.kind], 0, 3);
    c.restore();
  }

  function draw(c, cx, cy, visible, time) {
    function rect(color, x, y, w, h) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    function disc(color, x, y, r) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    for (const item of items) {
      if (!visible(item.x, item.y)) continue;
      c.save();
      c.translate(item.x - cx, item.y - cy);
      const pulse = 0.65 + Math.sin(time * 4) * 0.25;
      if (item.kind === "barrels") {
        disc("#100d0d80", 2, 3, 9);
        if (!item.used) {
          disc("#33191b", 0, 1, 8.6);
          disc("#ff8871", 0, -1, 8);
          disc("#be3024", 0, -1, 6.9);
          disc("#622323", -3, -4, 1.5);
          rect("#ffcb62", -6, -1, 12, 3);
          for (let x = -5; x <= 3; x += 4) rect("#45221b", x, -1, 2, 3);
          disc("#fff4c7", 3, -4, pulse);
        }
      } else {
        const terminal = item.kind === "terminals", med = item.kind === "healthBoxes";
        if (item.depot) {
          rect("#141d18", -12, -13, 24, 6);
          for (let x = -11; x < 10; x += 8) {
            rect("#6b7141", x, -12, 7, 4);
            rect("#d7bb71", x + 1, -11, 2, 2);
          }
        }
        if (item === air) {
          rect("#263c34", -14, -11, 28, 22);
          rect("#73e4a0", -14, -11, 28, 2);
          for (let i = 0; i < 12 && air.age < 22; i++) {
            const t = (air.age * .5 + i / 12) % 1;
            c.globalAlpha = (1 - t) * .55 * Math.min(1, 22 - air.age);
            disc("#62ef9b", 10 + t * 12 + Math.sin(time * 3 - t * 7) * 3, -9 - t * 42, 3 + t * 8);
          }
          c.globalAlpha = 1;
        }
        rect("#060f1699", -9, -5, 22, 16);
        if (item.used) c.globalAlpha = 0.48;
        rect("#12202a", -11, -8, 22, 16);
        const tint = terminal ? "#61eaff" : med ? "#81ffc1" : "#ffcc67";
        rect(terminal ? "#347993" : med ? "#208257" : "#ab7029", -10, -7, 20, 12);
        rect(tint, -10, -7, 20, 1);
        rect("#16222d", -8, -6, 2, 13);
        rect("#16222d", 6, -6, 2, 13);
        if (item.used) {
          rect("#101820", -9, -5, 18, 10);
        } else if (terminal) {
          rect("#062536", -8, -5, 16, 9);
          rect(tint, -6, -3, 9, 1);
          rect(tint, -6, -1, 5, 1);
          rect(tint, -6, 1, 12 * pulse, 1);
          for (let i = -5; i <= 5; i += 2) rect("#b4cfdf", i, 5, 1, 1);
        } else if (med) {
          rect("#ecfff4", -4, -2, 8, 3);
          rect("#ecfff4", -1.5, -4.5, 3, 8);
        } else {
          for (let i = -4; i <= 2; i += 3) {
            rect("#ffebaa", i, -3, 2, 6);
            rect("#ffca69", i + 0.5, -4, 1, 1);
          }
        }
        if (!item.used) {
          c.globalAlpha = pulse;
          disc(tint, 8, 5, 1.5);
        }
      }
      c.restore();
    }
  }

  return { items, get flight() { return flight; }, get air() { return air; }, configure, nearest, usable, use, draw, prompt, tick, drawIntel, detonate, ignite };
};
