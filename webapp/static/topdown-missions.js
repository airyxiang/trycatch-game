"use strict";

// Tasks use their own random stream so changing their weights never rerolls the map.
window.createPortMissions = function createPortMissions(world, settings, player, enemies, random, clear, notice) {
  const files = world.safes;
  const names = { paper: "机密文件", drive: "加密硬盘", server: "服务器数据", vault: "保险箱文件", officer: "军官情报" };
  const colors = { paper: "#ffda79", drive: "#68dbff", server: "#79f4bc", vault: "#e5adff", officer: "#ffc558" };
  const directions = ["东", "东南", "南", "西南", "西", "西北", "北", "东北"];
  const counts = {};
  let lastTime = 0;

  function direction(target, from = player) {
    const angle = Math.atan2(target.y - from.y, target.x - from.x);
    return directions[(Math.round(angle * 4 / Math.PI) + 8) % 8];
  }

  // The horizontal route from the perimeter to each file is already validated
  // for the player's full footprint. Prefer either side of the same aisle.
  function placeCard(file) {
    const sign = random() < 0.5 ? 1 : -1;
    for (let distance = settings.cardDistance; distance >= 32; distance -= 4) {
      for (const dx of [sign, -sign]) {
        const x = file.x + dx * distance, y = file.y;
        if (x < world.playerSpawn.x || x > 1980) continue;
        if (world.covers.some(b => y >= b.y - 7 && y <= b.y + b.h + 7 &&
            Math.min(x, file.x) <= b.x + b.w + 7 && Math.max(x, file.x) >= b.x - 7)) continue;
        if (files.some(s => s.card && Math.hypot(s.card.x - x, s.card.y - y) < 36)) continue;
        world.propPoints = world.propPoints.filter(p => Math.hypot(p.x - x, p.y - y) > 36);
        return { x, y, held: false };
      }
    }
    return null;
  }

  function choose(i) {
    const available = Object.keys(names).filter(k => settings[k + "Weight"] > 0 &&
      (k !== "officer" || (enemies.length && !counts.officer && (!world.zones || i >= 2))));
    const pool = available.filter(k => !(counts[k] >= 2));
    const choices = pool.length ? pool : available;
    let roll = random() * choices.reduce((sum, k) => sum + settings[k + "Weight"], 0);
    return choices.find(k => (roll -= settings[k + "Weight"]) < 0) ?? "drive";
  }

  files.forEach((file, i) => {
    file.number = i + 1;
    file.task = settings.mixedTasks ? choose(i) : "drive";
    if (file.task === "vault") {
      file.card = placeCard(file);
      if (!file.card) file.task = "drive";
    }
    if (file.task === "officer") {
      // Designate a live patrol without spawning extra soldiers or exceeding the cap.
      file.officer = enemies[Math.floor(random() * enemies.length)];
    }
    counts[file.task] = (counts[file.task] || 0) + 1;
  });
  const intel = files.find(s => s.officer);
  const title = file => names[file.task] + (counts[file.task] > 1 ? " " + file.number : "");
  const duration = file => settings[file.task + "Time"] ?? 0;
  const locked = file => file.card && !file.card.held;

  function tick(dt) {
    for (const s of files) {
      if (s.collected || !locked(s)) continue;
      const { x, y } = s.card;
      if (!s.visited && Math.hypot(player.x - s.x, player.y - s.y) <= 26 && clear(s.x, s.y)) s.visited = true;
      if (Math.hypot(player.x - x, player.y - y) <= 16 && clear(x, y)) {
        s.card.held = true;
        notice("已获得门禁卡 " + s.number);
      }
    }
    if (files.filter(s => !s.collected).length === 1) lastTime += dt;
    else lastTime = 0;
  }

  function hint() {
    if (!settings.radioHint || lastTime < settings.hintDelay) return "";
    const s = files.find(f => !f.collected);
    if (!s) return "";
    const target = s.officer || (locked(s) && s.visited ? s.card : s);
    const label = target === s.card ? "门禁卡" : names[s.task];
    return "无线电 · " + label + "在" + direction(target) + "侧";
  }

  function start(file) {
    if (!locked(file)) return true;
    file.visited = true;
    notice("门禁卡在" + direction(file.card, file) + "侧");
    return false;
  }

  function complete(file, alertness) {
    const alarm = file.task === "server" && settings.alertEnabled && settings.alertServer > 0 &&
      random() * 100 < settings.serverAlarm;
    if (alarm) alertness.signal("server");
    notice(alarm ? "下载完成 · 触发警报" : "已获取 " + title(file));
  }

  function list() {
    return files.map(s => {
      const extra = !s.collected && s.card ? (s.card.held ? " · 已有卡" :
        s.visited ? " · 卡在" + direction(s.card, s) + "侧" : " · 需门禁卡") : "";
      return (s.collected ? "✓ " : "□ ") + s.number + "  " + names[s.task] + extra;
    });
  }

  function drawItem(c, kind, x, y, pulse, number) {
    const color = colors[kind] || colors.vault;
    c.save();
    c.translate(x, y);
    c.fillStyle = color;
    c.globalAlpha = 0.18 + pulse * 0.2;
    c.beginPath();
    c.arc(0, 0, 11 + pulse * 2, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
    function box(x, y, w, h, ink) {
      c.fillStyle = ink;
      c.fillRect(x, y, w, h);
    }
    const dark = "#101c29";
    box(-7, -6, 14, 12, dark);
    if (kind === "paper") {
      box(-5, -4, 6, 2, color);
      box(-5, -2, 10, 6, color);
      box(-3, 0, 6, 1, "#a16426");
    } else if (kind === "drive") {
      box(-4, -5, 8, 10, color);
      box(-3, -4, 6, 6, "#214463");
      box(1, 3, 2, 1, dark);
    } else if (kind === "server") {
      for (const top of [-4, -1, 2]) {
        box(-5, top, 10, 2, "#407168");
        box(-4, top, 2, 2, color);
      }
    } else if (kind === "vault") {
      box(-5, -5, 10, 10, color);
      box(-4, -4, 8, 8, "#403059");
      box(-1, -3, 2, 6, color);
      box(-3, -1, 6, 2, color);
    } else {
      box(-6, -4, 12, 8, color);
      box(-6, -2, 12, 2, dark);
      box(-4, 1, 3, 2, "#fff6c7");
    }
    if (number) {
      c.fillStyle = "#ffffff";
      c.font = "bold 8px monospace";
      c.fillText(number, 8, -4);
    }
    c.restore();
  }

  function draw(c, cx, cy, visible, time) {
    files.forEach((s, i) => {
      if (s.collected) return;
      const pulse = (Math.sin(time * 4.2 + i) + 1) / 2;
      if (locked(s) && visible(s.card.x, s.card.y)) {
        drawItem(c, "card", s.card.x - cx, s.card.y - cy, pulse, s.number);
      }
      if (!s.officer && visible(s.x, s.y)) {
        drawItem(c, s.task, s.x - cx, s.y - cy, pulse, s.card ? s.number : 0);
      }
    });
  }

  function hud(c, cx, cy, width, height, nearby) {
    c.save();
    c.font = "bold 9px sans-serif";
    c.textBaseline = "middle";
    c.textAlign = "center";
    const done = files.filter(f => f.collected).length;
    if (done < files.length) {
      c.fillStyle = "#071621ed";
      c.fillRect(width - 115, height - 21, 109, 16);
      c.fillStyle = "#e4edf4";
      c.fillText("文件 " + done + "/" + files.length, width - 91, height - 13);
      files.forEach((s, i) => {
        c.fillStyle = s.collected ? "#7fffc2" : colors[s.task];
        c.fillText(s.collected ? "✓" : s.task === "officer" ? "★" : String(s.number), width - 60 + i * 11, height - 13);
      });
    }
    const radio = hint();
    if (radio) {
      c.fillStyle = "#071621ed";
      c.fillRect(width - 139, height - 39, 133, 16);
      c.fillStyle = "#98e5e1";
      c.fillText(radio, width - 73, height - 31);
    }
    const s = files[nearby];
    if (s) {
      const total = duration(s);
      const active = player.interactIdx === nearby;
      const action = locked(s) ? "门禁卡在" + direction(s.card, s) + "侧" :
        total ? (active ? Math.max(0, total - player.interactT).toFixed(1) + "s" : "按住 E " + total + "s") : "E 拾取";
      c.translate(Math.max(74, Math.min(width - 74, player.x - cx)), player.y - cy < 48 ? player.y - cy + 33 : player.y - cy - 33);
      c.fillStyle = "#071621f2";
      c.fillRect(-69, -9, 138, 18);
      c.fillStyle = colors[s.task];
      c.fillText(title(s) + " · " + action, 0, 0);
      if (active && total) c.fillRect(-69, 7, 138 * Math.min(1, player.interactT / total), 2);
    }
    c.restore();
  }

  return { tick, start, complete, list, duration, draw, hud, hint, intel, configure(next) { settings = next; } };
};
