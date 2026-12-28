"use strict";

// Each site reuses a vacant 2 x 2 lot. The two crossing lanes and the
// perimeter of the lot stay clear for patrols, mission points and extraction.
window.portSites = (() => {
  const types = {
    checkpoint: { name: "检查站", ink: "#ffb768", code: "CHECK" },
    fuel: { name: "油罐区", ink: "#ed9464", code: "FUEL" },
    service: { name: "维修区", ink: "#73d6b8", code: "SERVICE" },
    power: { name: "变电站", ink: "#f3da71", code: "POWER" },
    parking: { name: "停车场", ink: "#98c8f7", code: "PARK" },
  };

  function plan(lots, covers, settings, random) {
    const sites = [];
    const priorities = {
      checkpoint: ["guard", "pad", "office", "warehouse"],
      fuel: ["warehouse", "office", "pad", "guard"],
      service: ["warehouse", "office", "pad", "guard"],
      power: ["office", "pad", "warehouse", "guard"],
      parking: ["pad", "office", "warehouse", "guard"],
    };
    // Assign before checking the counts. Turning one site off keeps the others in place.
    for (const [type, order] of Object.entries(priorities)) {
      const choices = lots.map(lot => {
        const rank = order.indexOf(lot.zone);
        const weight = rank < 0 ? 20 : rank;
        return { lot, score: weight + random() };
      });
      const best = choices.sort((a, b) => a.score - b.score)[0];
      if (!best) break;
      const site = best.lot;
      lots.splice(lots.indexOf(site), 1);
      const count = settings[type + "Count"];
      if (!count) continue;
      site.type = type;
      sites.push(site);
      for (const [i, cell] of site.cells.entries()) {
        const inside = b => Math.abs(b.x + b.w / 2 - cell.x) < cell.w / 2 &&
          Math.abs(b.y + b.h / 2 - cell.y) < cell.h / 2;
        // Preserve military defenses along the outer edge of their original cell.
        for (let j = covers.length - 1; j >= 0; j--) {
          const b = covers[j];
          if (b.roadblock || !inside(b)) continue;
          if (b.kind === "sandbags" || b.kind === "barrier") {
            b.y = cell.y - cell.h / 2;
            cell.y += 16;
            cell.h -= 32;
          } else if (b.kind === "cargo" || b.kind === "container") {
            covers.splice(j, 1);
          }
        }
        cell.pad = { type, index: i, occupied: i < count, x: cell.x - cell.w / 2, y: cell.y - cell.h / 2, w: cell.w, h: cell.h };
        const put = (kind, dx, dy, w, h, palette = i) => {
          covers.push({ kind, x: cell.x + dx - w / 2, y: cell.y + dy - h / 2,
            w, h, palette, site: type });
        };
        if (type === "parking") {
          for (let j = 0; j < 3; j++) {
            const slot = i + 4 * j;
            if ((slot * 5 + 3) % 12 < count) {
              put("car", (j - 1) * 40, 0, 23, Math.min(50, cell.h - 2), slot % 6);
            }
          }
        } else if (i < count) {
          if (type === "fuel") {
            const size = Math.min(82, cell.h - 4, cell.w - 86);
            put("tank", 0, 0, size, size);
            put("pump", (i < 2 ? -1 : 1) * (size / 2 + 25), 0, 16, 26);
          } else if (type === "service") {
            put("hoist", -17, 0, 72, 34);
            put("bench", 44, 0, 19, 34);
          } else if (type === "power") {
            put("transformer", 0, 0, 58, Math.min(42, cell.h - 2));
            for (const side of [-1, 1]) put("switchgear", side * 53, 0, 16, 32);
          } else {
            const side = i < 2 ? 1 : -1;
            put("booth", -side * 42, 0, 36, 34);
            put("gate", side * 25, 0, 62, 10);
          }
        }
      }
    }
    return sites;
  }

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
  function label(c, value, x, y, size, color) {
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold " + size + "px monospace";
    c.fillText(value, x, y);
  }
  function caution(c, x, y, w) {
    rect(c, "#efb744", x, y, w, 4);
    for (let i = 2; i < w - 3; i += 7) line(c, "#302a29", 3, x + i, y + 3.6, x + i + 3, y + 0.5);
  }

  function floor(c, { type, w, h, index, occupied }) {
    const { ink, code } = types[type];
    const half = w / 2, mid = h / 2;
    rect(c, "#11202c63", 0, 0, w, h);
    rect(c, ink + "21", 1, 1, w - 2, h - 2);
    c.strokeStyle = ink + "86";
    c.lineWidth = 0.85;
    c.strokeRect(2, 2, w - 4, h - 4);
    for (const x of [2, w - 2]) for (const y of [2, h - 2]) {
      line(c, ink, 1.6, x, y, x + (x < half ? 8 : -8), y);
      line(c, ink, 1.6, x, y, x, y + (y < mid ? 8 : -8));
    }
    if (type === "parking") {
      for (const offset of [-60, -20, 20, 60]) {
        rect(c, "#e7ebdfbd", half + offset, 4, 1, h - 8);
      }
      for (const offset of [-40, 0, 40]) {
        for (const side of [-1, 1]) rect(c, "#07131f33", half + offset + side * 8 - 1, 10, 3.4, h - 18);
        rect(c, "#17212aa8", half + offset - 9, 7, 18, 3);
        rect(c, "#e6b55a", half + offset - 9, 6, 18, 2);
        label(c, "P" + (index * 3 + offset / 40 + 2), half + offset, h - 8, 7, "#d0e6eee0");
      }
    } else if (type === "fuel") {
      const side = index < 2 ? -1 : 1;
      for (const y of [mid - 6, mid + 6]) {
        line(c, "#252d33", 6, half, y, half + side * (half - 6), y);
        line(c, "#be7547", 4, half, y, half + side * (half - 6), y);
        line(c, "#ffd895", 0.9, half, y - 1, half + side * (half - 6), y - 1);
      }
      for (const x of [6, w - 36]) for (const y of [6, h - 10]) caution(c, x, y, 30);
    } else if (type === "service") {
      for (const y of [-18, 18]) {
        rect(c, "#9ed1c1b0", half - 61, mid + y, 88, 1);
        if (h > 64) caution(c, half - 60, mid + y * 1.45 - 2, 86);
      }
      for (const dy of [-9, 9]) rect(c, "#17263266", half - 60, mid + dy, 85, 3);
      for (let j = 0; j < 9; j++) {
        disk(c, "#17191e38", half + 18 + 9 * Math.sin(j * 2.8), mid + 10 * Math.cos(j), 2 + j % 4);
      }
      if (!occupied) {
        for (let i = 0; i < 10; i++) rect(c, "#92aa9d80", half - 48 + 6 * i, mid - 6, 3, 12);
      }
    } else if (type === "power") {
      for (const y of [mid - 8, mid + 8]) {
        rect(c, "#1c2831", half - 52, y - 2, 104, 4);
        rect(c, "#d69c4a", half - 52, y - 1, 104, 0.8);
      }
      for (let x = half - 25; x <= half + 25; x += 5) {
        rect(c, "#20353c", x, mid - 16, 4, 32);
        rect(c, "#a5996466", x, mid - 16, 0.7, 32);
      }
      for (const x of [5, w - 9]) for (let y = 5; y < h - 7; y += 6) rect(c, ink, x, y, 3, 3);
    } else {
      for (const x of [half - 9, half + 7]) rect(c, "#0b10183d", x, 0, 4, h);
      for (const dy of [-15, 15]) rect(c, "#f5ebd6ba", half - 20, mid + dy, 40, 1.5);
      if (h > 60) label(c, "STOP", half, mid + 24, 10, "#f7e6d9d9");
    }
    if (type !== "parking" && h >= 68) {
      label(c, code + "  0" + (index + 1), half, 9, 7, "#f3edd4bc");
    }
  }

  function tank(c, w, id) {
    c.save();
    c.scale(w / 80, w / 80);
    const roof = c.createRadialGradient(27, 22, 2, 40, 40, 38);
    roof.addColorStop(0, "#dfd8bc");
    roof.addColorStop(0.74, "#a3aaa0");
    roof.addColorStop(1, "#687479");
    disk(c, "#151f2a", 40, 40, 40);
    disk(c, "#a8422a", 40, 40, 38.6);
    disk(c, "#e18c52", 40, 39, 37);
    disk(c, "#374449", 40, 38, 35.5);
    disk(c, roof, 40, 38, 34);
    for (let i = 0; i < 24; i++) {
      const a = Math.PI * i / 12, dx = Math.cos(a), dy = Math.sin(a);
      line(c, "#1e31383d", 0.6, 40, 38, 40 + 34 * dx, 38 + 34 * dy);
      disk(c, "#263336", 40 + 36 * dx, 39 + 36 * dy, 0.95);
    }
    for (const x of [26, 31]) rect(c, "#49555c", x, 14, 1, 54);
    for (let y = 15; y < 68; y += 3) rect(c, "#f2d8a0", 25, y, 7, 1);
    disk(c, "#394954", 43, 22, 6);
    disk(c, "#bfc6b6", 42, 21, 5);
    disk(c, "#935341", 56, 55, 4);
    label(c, "TK-0" + (id + 1), 50, 39, 8, "#273f4b");
    c.restore();
  }

  function car(c, w, h, id) {
    c.save();
    c.scale(w / 23, h / 50);
    if (id % 2) { c.translate(23, 50); c.rotate(Math.PI); }
    const color = ["#b8c0be", "#397697", "#ab4b35", "#848c78", "#c89541", "#4a555c"][id];
    rect(c, "#0b151c", 0, 0, 23, 50);
    rect(c, color, 1, 1, 21, 47);
    for (const x of [1, 20]) rect(c, "#e7efef61", x, 3, 1, 41);
    rect(c, "#172837", 2, 11, 19, 29);
    for (const x of [2, 19]) rect(c, "#759099", x, 23, 2, 1.5);
    rect(c, "#1f2f34", 6, 1, 11, 2);
    rect(c, "#ffffff38", 5, 5, 12, 1);
    rect(c, "#47788a", 4, 12, 15, 6);
    rect(c, "#ffffff55", 4, 12, 15, 1);
    rect(c, color, 4, 19, 15, 15);
    rect(c, "#ffffff69", 4, 19, 15, 1);
    for (const x of [2, 16]) {
      rect(c, "#fff6c9", x, 1, 5, 2);
      rect(c, "#ff5238", x, 46, 5, 2);
      rect(c, "#10172082", x, 5, 1, 5);
    }
    rect(c, "#d4d9cd", 9, 47, 5, 1.5);
    c.restore();
  }

  function paint(c, { kind, w, h, palette }) {
    if (kind === "tank") return tank(c, w, palette);
    if (kind === "car") return car(c, w, h, palette);
    rect(c, "#15232c", 0, 0, w, h);
    if (kind === "hoist") {
      rect(c, "#427883", 1, 1, 70, 32);
      for (const y of [2, 27]) caution(c, 3, y, 66);
      c.save();
      c.translate(61, 6);
      c.rotate(Math.PI / 2);
      car(c, 22, 50, palette + 1);
      c.restore();
      for (const x of [1, 62]) rect(c, "#d9492e", x, 6, 9, 22);
      rect(c, "#26323a", 52, 10, 6, 14);
    } else if (kind === "bench") {
      rect(c, "#ac4b35", 1, 1, 17, 32);
      for (let i = 3; i < 32; i += 5) rect(c, "#d6bea3", 4, i, 10, 1);
    } else if (kind === "transformer") {
      rect(c, "#768b85", 1, 1, w - 2, h - 2);
      for (let x = 3; x < w - 2; x += 3) rect(c, "#293944", x, 2, 1.7, h - 4);
      rect(c, "#263b41", 6, 7, w - 12, h - 14);
      for (let i = 0; i < 3; i++) {
        const x = 14 + 15 * i;
        disk(c, "#14222b", x + 1, h / 2 + 2, 7);
        disk(c, "#9eafa3", x, h / 2, 6);
        disk(c, "#4c625f", x, h / 2, 4);
        disk(c, "#f5bd59", x, h / 2, 2);
      }
    } else if (kind === "switchgear" || kind === "pump") {
      rect(c, kind === "pump" ? "#af503a" : "#53686b", 1, 1, w - 2, h - 2);
      for (let y = 4; y < 12; y += 2) rect(c, "#14252a", 3, y, w - 6, 1);
      if (kind === "pump") {
        disk(c, "#243846", 8, 18, 6);
        disk(c, "#f6b558", 8, 18, 4);
        disk(c, "#953b23", 8, 18, 2);
      } else label(c, "⚡", 8, 21, 10, "#ffcf49");
    } else if (kind === "booth") {
      rect(c, "#527283", 1, 1, w - 2, h - 2);
      for (let x = 4; x < w - 3; x += 4) rect(c, "#243b4a", x, 1, 1, h - 2);
      rect(c, "#22343c", 7, 7, 16, 14);
      rect(c, "#829997", 8, 8, 14, 11);
      for (let y = 9; y < 19; y += 2) rect(c, "#425764", 9, y, 12, 1);
      disk(c, "#ff7047", 29, 5, 2);
      rect(c, "#ffe996", 5, 29, 26, 2);
    } else if (kind === "gate") {
      rect(c, "#e1e0d0", 1, 2, w - 2, 6);
      for (let i = 3; i < w - 6; i += 10) line(c, "#ba3d35", 4.5, i, 7, i + 4, 3);
      const start = palette < 2 ? 0 : w - 9;
      rect(c, "#e6a245", start, 0, 9, 10);
      disk(c, "#21262f", start + 4, 5, 2);
    }
  }
  return { types, plan, floor, paint };
})();
