"use strict";

// Baked at world scale. Only water offsets, highlights and moored hulls move.
window.portHarbor = (() => {
  function rect(c, color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function line(c, color, width, x, y, u, v) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function disk(c, color, x, y, r) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function water(c, h) {
    const color = c.createLinearGradient(0, 0, 0, h);
    color.addColorStop(0, "#08293f");
    color.addColorStop(0.56, "#10546a");
    color.addColorStop(0.91, "#1b777e");
    color.addColorStop(1, "#092839");
    rect(c, color, 0, 0, 400, h);
    const rand = random(72);
    for (let i = 0; i < 550; i++) {
      const x = rand() * 400, y = rand() * h;
      const shade = c.createRadialGradient(x, y, 0, x, y, 4 + rand() * 13);
      shade.addColorStop(0, i % 2 ? "#37979d40" : "#03152c40");
      shade.addColorStop(1, "#09273600");
      rect(c, shade, x - 17, y - 17, 34, 34);
    }
  }
  function ripples(c, h, layer) {
    const rand = random(371 + layer);
    for (let i = 0; i < 1450; i++) {
      const x = rand() * 400, y = rand() * h, len = 1 + rand() ** 3 * 17;
      const ink = i % 13 === 0 ? "#c7fffca1" : i % 3 ? "#6bbfc950" : "#02192d99";
      line(c, ink, 0.35 + rand() * 0.6, x, y, x + len, y + len * (rand() - 0.5) * 0.32);
    }
  }
  function foam(c) {
    const rand = random(101);
    for (let i = 0; i < 1700; i++) {
      const x = rand() * 400;
      const peak = 5 + 2 * Math.sin(x * 0.063) + Math.sin(x * 0.22);
      const y = 14 - peak * (0.5 + rand() ** 2);
      disk(c, i % 5 ? "#beece65e" : "#ddfffcb0", x, y, 0.25 + rand() * 0.85);
    }
  }
  function reflections(c) {
    const rand = random(90);
    for (let x = 50; x < 400; x += 100) {
      for (let i = 0; i < 48; i++) {
        const depth = rand();
        c.globalAlpha = (1 - depth) * 0.76;
        rect(c, "#ffd077", x - 4 + (rand() - 0.5) * (4 + depth * 12),
          34 - depth * 33, 2 + rand() * 8, 0.6);
      }
    }
  }
  function quay(c) {
    const rand = random(41);
    rect(c, "#122331", 0, 9, 400, 10);
    rect(c, "#77807b", 0, 13, 400, 6);
    for (let x = 0; x < 400; x += 50) {
      rect(c, "#242c31", x, 12, 1, 7);
      rect(c, "#e6b649", x, 19, 50, 4);
      for (let j = 0; j < 50; j += 10) line(c, "#272a28", 4, x + j, 22, x + j + 4, 19.5);
      for (const dx of [12, 36]) {
        disk(c, "#111924", x + dx, 10, 4.8);
        disk(c, "#46515a", x + dx - 0.4, 9.6, 3.8);
        disk(c, "#101c21", x + dx, 10, 2.6);
      }
    }
    for (let x = 50; x < 400; x += 100) {
      rect(c, "#19232b", x - 5, 14, 10, 5);
      for (const dx of [-3, 3]) {
        disk(c, "#1a232b", x + dx, 15, 2.5);
        disk(c, "#e6aa42", x + dx - 0.5, 14, 2);
      }
      const glow = c.createRadialGradient(x, 9, 0, x, 9, 10);
      glow.addColorStop(0, "#ffce73ba");
      glow.addColorStop(1, "#ffbb5500");
      rect(c, glow, x - 10, 0, 20, 19);
      rect(c, "#fff6af", x - 1.5, 10, 3, 1.5);
    }
    for (let i = 0; i < 240; i++) rect(c, "#0c1c2d66", rand() * 400, 13 + rand() * 10, 1.4, 0.65);
    for (const y of [56, 88]) {
      rect(c, "#101922aa", 0, y, 400, 2.1);
      rect(c, "#b3b2a9", 0, y, 400, 0.65);
      for (let x = 0; x < 400; x += 12.5) rect(c, "#1a222b", x, y - 0.5, 1, 3);
    }
    c.font = "bold 9px monospace";
    c.fillStyle = "#f2e9c697";
    c.fillText("QUAY   //   N", 65, 45);
  }
  function pier(c, w, h) {
    const rand = random(w);
    rect(c, "#08202a88", 5, 4, w, h);
    rect(c, "#312c27", 0, 0, w, h);
    for (let y = 0; y < h; y += 5) {
      rect(c, rand() < 0.5 ? "#997454" : "#ac8861", 1, y, w - 2, 4.4);
      rect(c, "#f5dcac80", 1, y, w - 2, 0.6);
      for (let k = 0; k < 6; k++) rect(c, "#48352759", 2 + rand() * (w - 12), y + rand() * 4, 9, 0.4);
      for (const x of [4, w - 5]) disk(c, "#342f29", x, y + 2, 0.6);
    }
    for (const x of [1, w - 3]) {
      rect(c, "#42382a", x, 1, 2, h);
      for (let y = 3; y < h; y += 23) {
        disk(c, "#172328", x + 1, y + 1, 3.1);
        disk(c, "#c6a37b", x, y, 2.3);
        disk(c, "#604e40", x, y, 1.1);
      }
      disk(c, "#e7bd48", x, 3, 1.8);
    }
    rect(c, "#d6d3ba", 1, h - 1, w - 2, 2);
  }

  function ship(c, id) {
    c.translate(9, 7);
    c.beginPath();
    c.moveTo(12, 0);
    c.lineTo(235, 0);
    c.quadraticCurveTo(278, 0, 298, 36);
    c.quadraticCurveTo(278, 72, 235, 72);
    c.lineTo(12, 72);
    c.quadraticCurveTo(0, 72, 0, 59);
    c.lineTo(0, 13);
    c.quadraticCurveTo(0, 0, 12, 0);
    c.closePath();
    c.shadowColor = "#031622e0";
    c.shadowOffsetY = 6;
    c.shadowBlur = 10;
    c.fillStyle = "#303e46";
    c.fill();
    c.shadowColor = "transparent";
    for (const [color, width] of [["#081721", 8], ["#af4536", 6], ["#d4cbb1", 1]]) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    for (const y of [5, 65]) rect(c, "#d6b55c", 9, y, 233, 0.8);
    for (const x of [18, 89, 155, 232, 250]) {
      for (const y of [3, 69]) disk(c, "#171d21", x, y, 1.8);
    }
    // Bridge, wheelhouse glazing, twin exhausts and navigation lights.
    rect(c, "#151f2b", 24, 14, 37, 53);
    rect(c, "#e0daca", 21, 10, 35, 52);
    rect(c, "#849495", 24, 12, 24, 48);
    rect(c, "#ede9d4", 39, 7, 15, 58);
    for (let y = 10; y < 63; y += 5) rect(c, "#163749", 49, y, 4, 3.5);
    for (const y of [22, 50]) {
      disk(c, "#b65b39", 29, y, 6);
      disk(c, "#20232b", 29, y, 4);
    }
    rect(c, "#303943", 11, 27, 12, 18);
    disk(c, "#fff6d0", 44, 36, 4);
    line(c, "#222b36", 1, 44, 25, 44, 47);
    for (const y of [8, 63]) disk(c, y === 8 ? "#fd6f52" : "#6dffd7", 48, y, 1.7);
    const rand = random(782 + id);
    const paints = ["#a94d37", "#487d99", "#c9a24c", "#56796a", "#944435", "#919484"];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
      const x = 64 + i * 36, y = 8 + j * 14;
      rect(c, "#131d24", x, y, 35, 13.5);
      rect(c, paints[Math.floor(rand() * paints.length)], x, y, 34, 12);
      rect(c, "#fff7da72", x, y, 34, 0.9);
      for (let k = 2; k < 33; k += 2.5) {
        rect(c, "#13222e66", x + k, y + 1, 1, 10);
        rect(c, "#fffdd84c", x + k + 1, y + 1, 0.6, 10);
      }
    }
    for (const y of [23, 49]) {
      disk(c, "#141f27", 258, y, 6);
      disk(c, "#929b94", 257, y - 1, 4.5);
      line(c, "#c7c0ac", 1.2, 258, y, 285, 36);
    }
    rect(c, "#e2c45d", 281, 33, 5, 6);
    c.fillStyle = "#fff6d4";
    c.font = "bold 8px monospace";
    c.fillText("0" + id, 245, 39);
  }

  function base(c) {
    rect(c, "#121d28", 0, 0, 42, 40);
    for (const x of [1, 34]) {
      rect(c, "#475463", x, 1, 7, 38);
      for (let y = 2; y < 40; y += 4) rect(c, "#152431", x, y, 7, 1.3);
    }
    rect(c, "#dda035", 5, 3, 32, 34);
    disk(c, "#513724", 21, 20, 15);
    disk(c, "#efa941", 21, 20, 13);
    for (let i = 0; i < 12; i++) {
      disk(c, "#574232", 21 + Math.cos(i * Math.PI / 6) * 11, 20 + Math.sin(i * Math.PI / 6) * 11, 1);
    }
    rect(c, "#202c38", 14, 0, 14, 28);
    for (const x of [14, 25]) rect(c, "#ffc55d", x, 0, 3, 28);
    rect(c, "#263643", 27, 7, 11, 15);
    rect(c, "#94c9c6", 28, 8, 9, 6);
    rect(c, "#242426", 9, 27, 24, 7);
    for (let x = 10; x < 32; x += 6) line(c, "#f2c453", 2.8, x, 33, x + 4, 28);
  }

  function boom(c) {
    c.translate(6, 3);
    for (const shadow of [true, false]) {
      c.save();
      if (shadow) c.translate(14, 10);
      const dark = shadow ? "#04111c36" : "#48281c";
      const metal = shadow ? "#04111c36" : "#e69228";
      for (const x of [0, 12]) {
        rect(c, dark, x, 0, 4, 117);
        rect(c, metal, x, 0, 3, 117);
        if (!shadow) rect(c, "#ffdd80", x, 0, 0.8, 117);
      }
      for (let y = 0; y < 112; y += 14) {
        line(c, metal, 1.6, 2, y, 13, y + 14);
        line(c, metal, 1.6, 13, y, 2, y + 14);
      }
      rect(c, dark, -2, 0, 20, 6);
      rect(c, metal, -1, 1, 18, 3);
      c.restore();
    }
    rect(c, "#182631", -4, 17, 24, 12);
    rect(c, "#f8ad39", -3, 18, 22, 8);
    for (let x = -2; x < 16; x += 5) line(c, "#332b25", 2.3, x, 25, x + 4, 19);
    for (const x of [1, 14]) disk(c, "#fff4bc", x, 2, 1.5);
  }

  // The same layer list is used by WebGL and the V2 Canvas fallback.
  function create(coast, surface, place) {
    const { shore, ships, cranes, piers } = coast;
    const layers = [];
    function add(texture, x, y, animate) {
      const item = place(texture);
      item.x = x;
      item.y = y;
      layers.push({ item, animate });
    }
    const sea = surface(400, shore, c => water(c, shore));
    const waves = [0, 1].map(i => surface(400, shore, c => ripples(c, shore, i)));
    const spray = surface(400, 16, foam);
    const edge = surface(400, 94, quay);
    const glints = surface(400, 36, reflections);
    for (let x = 0; x < 2000; x += 400) add(sea, x, 0);
    waves.forEach((texture, i) => {
      for (let x = -400; x <= 2000; x += 400) {
        add(texture, x, 0, (item, t, s) => {
          item.x = x + (i ? -1 : 1) * ((t * (i ? 4 : 8)) % 400);
          item.alpha = s.waterGlints / 100 * (0.76 + Math.sin(t * 1.7 + i * 3) * 0.23);
        });
      }
    });
    for (let x = 0; x < 2000; x += 400) {
      add(glints, x, shore - 36, (item, t, s) => {
        item.x = x + Math.sin(t * 2 + x) * 1.6;
        item.alpha = s.waterGlints / 100 * (0.78 + 0.21 * Math.sin(t * 3 + x));
      });
      add(spray, x, shore - 16, (item, t, s) => {
        item.y = shore - 16 + Math.sin(t * 2.2) * 1.8;
        item.alpha = s.shoreFoam / 100;
      });
      add(edge, x, shore - 12);
    }
    if (piers.length) {
      const { w, h } = piers[0];
      const deck = surface(w + 10, h + 20, c => { c.translate(4, 0); pier(c, w, h + 12); });
      for (const p of piers) add(deck, p.x - 4, p.y);
    }
    const ropes = surface(320, 44, c => {
      for (const [from, to] of [[27, 10], [98, 110], [241, 210], [259, 310]]) {
        line(c, "#0c2027c9", 2, from, 3, to, 39);
        line(c, "#baaa86", 0.9, from, 1, to, 37);
      }
    });
    for (const s of ships) {
      add(ropes, s.x - 160, shore - 34);
      add(surface(320, 96, c => ship(c, s.id)), s.x - 158, s.y - 43, (item, phase, opts, time) => {
        item.y = s.y - 43 + Math.sin(time * 1.1 + s.id) * 2 * opts.shipMotion / 100;
      });
    }
    if (cranes.length) {
      const arm = surface(42, 130, boom);
      for (const c of cranes) add(arm, c.x - 14, c.y - 138);
    }
    let last = 0, phase = 0;
    return (time, settings, camX, camY, width) => {
      phase += (time - last) * settings.waveSpeed / 100;
      last = time;
      for (const { item, animate } of layers) {
        if (animate) animate(item, phase, settings, time);
        item.visible = camY < 205 && item.x <= camX + width && item.x + item.width >= camX;
      }
    };
  }

  const cache = new WeakMap();
  function draw(c, coast, x, y, time, settings) {
    if (y > 205) return;
    if (!cache.has(coast)) {
      const layers = [];
      const tick = create(coast, (w, h, paint) => {
        const tile = document.createElement("canvas");
        tile.width = w * 2;
        tile.height = h * 2;
        const ctx = tile.getContext("2d");
        ctx.scale(2, 2);
        paint(ctx);
        return tile;
      }, tile => {
        const item = { tile, alpha: 1, width: tile.width / 2 };
        layers.push(item);
        return item;
      });
      cache.set(coast, { layers, tick });
    }
    const { tick, layers } = cache.get(coast);
    tick(time, settings, x, y, c.canvas.width);
    c.save();
    for (const item of layers) if (item.visible) {
      c.globalAlpha = item.alpha;
      c.drawImage(item.tile, item.x - x, item.y - y, item.width, item.tile.height / 2);
    }
    c.restore();
  }

  return { create, draw, base };
})();
