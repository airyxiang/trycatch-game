"use strict";

// Reserve the perimeter and through aisles for objectives and reinforcements.
window.createPortDistricts = function createPortDistricts(random, settings, harborRandom = random, siteRandom = random) {
  const grounds = [{ kind: "yard_zone", x: 100, y: 100, w: 1800, h: 1800 }];
  const vacant = [];
  const covers = [], buildings = [], zones = [], safeCandidates = [];
  const playerSpawn = { x: 140, y: 1850 };
  const pick = n => Math.floor(random() * n);
  function shuffle(items, rng = random) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  const xs = Array.from({ length: 9 }, (_, i) => 200 + i * 200);
  const ys = Array.from({ length: 13 }, (_, i) => 220 + i * 130);
  const road = settings.roadWidth;
  const layouts = ["十字", "T 型", "环形", "双主干道", "错位", "折线"];
  const layout = settings.roadLayout === "随机" ? layouts[pick(layouts.length)] : settings.roadLayout;
  const cross = pick(2) ? 4 : 8;
  const mirror = pick(2) === 1;
  const blocks = [];
  const blockedX = new Set(), blockedY = new Set();
  // Split lanes at district boundaries. Each four-span section keeps at least
  // the requested number of open spans and all perpendicular crossings.
  function lane(vertical, axis, start, end) {
    const grid = vertical ? ys : xs;
    const center = (vertical ? xs : ys)[axis];
    const from = start === 0 ? 100 : grid[start] - road / 2;
    const to = end === grid.length - 1 ? 1900 : grid[end] + road / 2;
    grounds.push(vertical
      ? { kind: "lane_v", x: center - road / 2, y: from, w: road, h: to - from }
      : { kind: "lane_h", x: from, y: center - road / 2, w: to - from, h: road });
    for (let i = start; i < end; i += 4) {
      let budget = 4 - settings.minRoutes;
      for (const offset of shuffle([0, 1, 2, 3])) {
        if (!budget || random() * 100 >= settings.blockChance) continue;
        const mid = (grid[i + offset] + grid[i + offset + 1]) / 2;
        const span = Math.min(road, 70);
        const w = vertical ? span : 16, h = vertical ? 16 : span;
        const x = (vertical ? center : mid) - w / 2, y = (vertical ? mid : center) - h / 2;
        const block = { kind: "barrier", x, y, w, h, roadblock: true };
        blocks.push(block);
        budget--;
      }
    }
  }
  const v = (axis, a = 0, b = 12) => lane(true, mirror ? 8 - axis : axis, a, b);
  const h = (axis, a = 0, b = 8) => lane(false, axis, mirror ? 8 - b : a, mirror ? 8 - a : b);
  switch (layout) {
    case "十字": v(4); h(cross); break;
    case "T 型": v(4); h(cross, 0, 4); break;
    case "环形": v(2, 4, 8); v(6, 4, 8); h(4, 2, 6); h(8, 2, 6); break;
    case "双主干道": v(2); v(6); h(cross); break;
    case "错位": v(4); h(cross, 0, 4); h(12 - cross, 4, 8); break;
    case "折线": v(2, 0, cross); h(cross, 2, 6); v(6, cross, 12); break;
  }
  const cover = (kind, x, y, w, h, palette) => covers.push({ kind, x, y, w, h, palette });
  const colors = ["red", "blue", "grey", "green", "yellow"];
  function freeCell(left, top) {
    // A cell can touch a lane along one edge or at the corner of a bend.
    let x0 = left + 10, x1 = left + 190, y0 = top + 10, y1 = top + 120;
    for (const g of grounds) {
      if (g.kind === "yard_zone" || g.x >= x1 || g.y >= y1 || g.x + g.w <= x0 || g.y + g.h <= y0) continue;
      if (g.kind === "lane_v") {
        if (g.x < left) x0 = g.x + g.w + 4;
        else x1 = g.x - 4;
      } else {
        if (g.y < top) y0 = g.y + g.h + 4;
        else y1 = g.y - 4;
      }
    }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }
  function stack(cell) {
    const vertical = random() * 100 < settings.verticalChance;
    const group = random() * 100 < settings.groupChance;
    const jitter = () => pick(settings.stackOffset * 2 + 1) - settings.stackOffset;
    const parts = [];
    const add = (x, y, w, h) => parts.push({ x, y, w, h });
    const flip = pick(2) ? 1 : -1;
    if (!group) {
      if (vertical) add(-15, -46, 30, 92);
      else add(-65, -15, 130, 30);
    } else if (pick(2)) {
      // Staggered pairs with a walkable centre gap.
      if (vertical) { add(-36, -49, 26, 88); add(10, -39, 26, 88); }
      else { add(-68, -34, 116, 24); add(-48, 10, 116, 24); }
    } else {
      // L and U stacks meet flush, leaving no unusable slits.
      if (vertical) {
        add(-55, -48, 24, 96);
        add(-31, -48, 86, 24);
        if (pick(2)) add(-31, 24, 86, 24);
      } else {
        add(-65, -46, 130, 24);
        add(-65, -22, 24, 68);
        if (pick(2)) add(41, -22, 24, 68);
      }
    }
    // Fit the entire group before applying jitter so touching edges stay flush.
    const hw = Math.max(...parts.map(b => Math.max(-b.x, b.x + b.w)));
    const hh = Math.max(...parts.map(b => Math.max(-b.y, b.y + b.h)));
    const scale = Math.min(1, cell.h / (2 * hh));
    const shift = gap => Math.max(-gap, Math.min(gap, jitter()));
    const x = cell.x + shift(cell.w / 2 - hw);
    const y = cell.y + shift(cell.h / 2 - hh * scale);
    for (const b of parts) {
      const top = Math.round(b.y * scale);
      cover("container", x + (flip > 0 ? b.x : -b.x - b.w), y + top,
        b.w, Math.round((b.y + b.h) * scale) - top, colors[pick(colors.length)]);
    }
  }

  function building(type, x, y, id) {
    const guard = type === "guard", warehouse = type === "warehouse";
    const a = guard ? 64 : warehouse ? 152 : 144, b = guard ? 48 : warehouse ? 82 : 80;
    const room = { type, id, x: x - a, y: y - b, w: a * 2, h: b * 2,
      doors: [], sections: [], waypoints: [{ x, y }] };
    buildings.push(room);
    // Mirror local coordinates into the four wings off the central cross.
    // Keep the same random draws per wing as the original seeded lots.
    for (const sign of [-1, 1]) {
      const top = y + sign * (b - 4) - 4;
      const side = x + sign * (a - 4) - 4;
      const offset = pick(9) - 4;
      const gap = settings.doorWidth / 2;
      const loading = warehouse && sign === 1;
      const span = loading ? settings.loadingWidth / 2 : gap;
      room.doors.push({ x: x + offset, y: top + 4, width: 2 * span, loading },
        { x: side + 4, y: y - offset, width: 2 * gap, lateral: true });
      cover("wall", x - a, top, a - span + offset, 8);
      cover("wall", x + span + offset, top, a - span - offset, 8);
      cover("wall", side, y - b + 8, 8, b - 8 - gap - offset);
      cover("wall", side, y + gap - offset, 8, b - 8 - gap + offset);
      if (guard) continue;
      for (const dir of [-1, 1]) {
        const point = (u, v) => ({ x: x + sign * u, y: y + dir * v });
        const waypoint = (u, v) => room.waypoints.push(point(u, v));
        const corner = (u, v, w, h) => point(sign > 0 ? u : u + w, dir > 0 ? v : v + h);
        function solid(kind, u, v, w, h) {
          const pos = corner(u, v, w, h);
          cover(kind, pos.x, pos.y, w, h);
        }
        function section(kind, u, w, entry) {
          const h = b - 33;
          room.sections.push({ ...corner(u, 25, w, h), w, h, kind, entry });
        }
        // A doorway opens onto the corridor, with space to walk behind the furniture.
        function suite(kind, lo, hi, door) {
          const half = settings.innerDoor / 2;
          solid("partition", lo, 19, door - half - lo, 6);
          solid("partition", door + half, 19, hi - door - half, 6);
          section(kind, lo, hi - lo, point(door, 22));
          waypoint(door, 0);
          waypoint(door, 33);
          const mid = (lo + hi) / 2;
          const wide = hi - lo > 60;
          const w = wide ? (kind === "meeting" ? 48 : 34) : 19;
          solid(kind === "dispatch" ? "desk" : kind, mid - w / 2, 41, w, 12);
          for (const u of [lo + 7.5, hi - 7.5]) for (const v of [33, 62]) waypoint(u, v);
        }
        const wing = (sign > 0 ? 2 : 0) + (dir > 0 ? 1 : 0);
        if (!warehouse) {
          const entrance = 72 + pick(25), shift = pick(12);
          solid("partition", 24, 19, 6, 53);
          const index = (wing + id + (x / 200 + y / 10) % 4) % 4;
          if (index < settings.officeRooms - 4) {
            solid("partition", 80, 19, 6, 53);
            suite("desk", 30, 80, 53 + shift % 5);
            suite(index === 0 ? "server" : "archive", 86, 136, 109 + shift % 5);
          } else {
            suite(["desk", "archive", "meeting", "server"][index], 30, 136, entrance);
          }
          continue;
        }
        const shift = pick(11);
        const index = (wing + id + (x / 200 + y / 10) % 4) % 4;
        if (index === 0 && settings.dispatchRoom) {
          solid("partition", 32, 19, 6, 55);
          suite("dispatch", 38, 144, 76 + shift);
        } else if (index === 1) {
          section("dock", 32, 112);
          solid("lift", 43, 34, 42, 26);
          solid("cargo", 105, 34, 24, 26);
          for (const u of [34, 95, 136]) for (const v of [24, 67]) waypoint(u, v);
        } else {
          section("stock", 32, 112);
          if (settings.rackLayout === "纵向" || (settings.rackLayout === "混合" && index === 2)) {
            for (const u of [44, 80, 114]) solid("uprightRack", u, 27, 15, 32);
            for (const u of [35, 69, 105, 136]) for (const v of [19, 66]) waypoint(u, v);
          } else {
            solid("rack", 42 + shift, 36, 76, 18);
            for (const u of [33, 136]) for (const v of [25, 65]) waypoint(u, v);
          }
        }
      }
    }
  }

  // Merge adjacent parcels on smaller selections without moving the helipad.
  const types = shuffle(["warehouse", "office", "yard",
    ...shuffle(["loading", "guard"]).slice(0, settings.zoneCount - 4)]);
  const parcels = [0, 1, 2, 3, 5].map(index => ({ col: index % 2 * 4, row: Math.floor(index / 2) * 4, cols: 4, rows: 4 }));
  while (parcels.length > types.length) {
    const choices = [];
    for (const a of parcels) for (const b of parcels) {
      if (a.cols !== 4 || b.cols !== 4 || a.rows !== 4 || b.rows !== 4) continue;
      if ((a.col === b.col && a.row + 4 === b.row) || (a.row === b.row && a.col + 4 === b.col)) choices.push([a, b]);
    }
    const [a, b] = choices[pick(choices.length)];
    a.cols += b.col - a.col;
    a.rows += b.row - a.row;
    parcels.splice(parcels.indexOf(b), 1);
  }
  const padParcel = { col: 0, row: 8, cols: 4, rows: 4 };
  const neighbor = parcels.find(b => b.col === 0 && b.cols === 4 && b.row + b.rows === 8);
  if (neighbor && pick(2)) {
    neighbor.rows += 2;
    padParcel.row += 2;
    padParcel.rows -= 2;
  }
  parcels.push(padParcel);
  types.push("pad");
  for (const [index, type] of types.entries()) {
    const { col, row, cols, rows } = parcels[index];
    zones.push({ type, x: xs[col], y: ys[row], w: cols * 200, h: rows * 130 });
    const lots = [];
    for (let i = col; i < col + cols; i += 2) for (let j = row; j < row + rows; j += 2) lots.push({ i, j });
    shuffle(lots);
    const count = type === "office" ? settings.offices : type === "warehouse" ? settings.warehouses :
      type === "guard" ? 1 : 0;
    const cells = [];
    for (const [n, lot] of lots.entries()) {
      const { i, j } = lot;
      if (n < count) {
        building(type, xs[i + 1], ys[j + 1], n + 1);
        continue;
      }
      const pads = [];
      for (const dx of [0, 1]) for (const dy of [0, 1]) {
        pads.push(freeCell(xs[i + dx], ys[j + dy]));
      }
      cells.push(...pads);
      if (type !== "loading" && !(i === 0 && j === 10)) {
        vacant.push({ zone: type, x: xs[i], y: ys[j], w: 400, h: 260, cells: pads });
      }
    }
    shuffle(cells);
    if (type === "loading") {
      for (const [kind, amount] of [["truck", settings.trucks], ["forklift", settings.forklifts]]) {
        for (let k = 0; k < amount; k++) {
          const { x, y } = cells.pop();
          if (kind === "truck") cover(kind, x - 52, y - 18, 104, 36, pick(3));
          else cover(kind, x - 21, y - 13, 42, 26);
        }
      }
    }
    const density = settings.terrainDensity / 100;
    for (const [n, cell] of cells.entries()) {
      const { x, y } = cell;
      if (type === "yard") {
        if (random() * 100 < settings.stackDensity * density) stack(cell);
      } else if (type === "guard") {
        if (n < settings.defenses) cover(n % 3 ? "sandbags" : "barrier", x - 36, y - 8, 72, 16);
      } else if (random() < (type === "pad" ? 0.28 : type === "loading" ? 1 : 0.6) * density) {
        if (type !== "pad" && random() < 0.35) stack(cell);
        else cover("cargo", x - 23, y - 14, 46, 28);
      }
    }
  }
  // Only exclude through lines for barriers with enough clearance.
  for (const b of blocks) {
    if (covers.some(o => b.x < o.x + o.w + 15 && b.x + b.w + 15 > o.x &&
        b.y < o.y + o.h + 15 && b.y + b.h + 15 > o.y)) continue;
    covers.push(b);
    if (b.w > b.h) blockedX.add(b.x + b.w / 2);
    else blockedY.add(b.y + b.h / 2);
  }
  // The northeast arc cuts across the two outermost through aisles.
  blockedX.add(xs[0]);
  blockedY.add(ys.at(-1));
  for (const x of xs) for (const y of ys) {
    if (blockedX.has(x) || blockedY.has(y)) continue;
    const room = buildings.find(b => x === b.x + b.w / 2 && y === b.y + b.h / 2);
    safeCandidates.push({ x, y, interior: room?.type });
  }
  const patrolSeeds = safeCandidates.map(({ x, y }) => ({ x, y, kind: "aisle" }));
  // Only the crane foot is solid. The boom passes above the north patrol lane.
  let harbor;
  if (settings.waterfront) {
    const shore = 120, end = shore - settings.pierLength;
    const berths = shuffle([0, 1, 2, 3, 4], harborRandom);
    const ships = berths.slice(0, settings.shipCount).map(i => ({ x: 200 + i * 400, y: 57, id: i + 1 }));
    const cranes = berths.slice(0, settings.craneCount).map(i => ({ x: 300 + i * 400, y: 184 }));
    for (const c of cranes) cover("crane", c.x - 21, c.y - 20, 42, 40);
    const piers = shuffle([400, 800, 1200, 1600], harborRandom).slice(0, settings.pierCount).sort((a, b) => a - b)
      .map(x => ({ x: x - settings.pierWidth / 2, y: end, w: settings.pierWidth, h: settings.pierLength }));
    // Water blocks feet and patrol routes but never rays, bullets or fog.
    const water = [{ x: 0, y: 0, w: 2000, h: end }];
    let left = 0;
    for (const pier of piers) {
      water.push({ x: left, y: end, w: pier.x - left, h: pier.h });
      left = pier.x + pier.w;
    }
    water.push({ x: left, y: end, w: 2000 - left, h: shore - end });
    harbor = { shore, water, piers, ships, cranes };
  }
  const sites = window.portSites.plan(vacant, covers, settings, siteRandom);
  // Each arc is built from overlapping low blocks. Navigation, gunfire and
  // cover selection all use the same footprint as the visible fortifications.
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    for (let segment = -4; segment <= 4; segment++) {
      const angle = (45 + quadrant * 90 + segment * 6) * Math.PI / 180;
      const x = Math.round(playerSpawn.x + 98 * Math.cos(angle));
      const y = Math.round(playerSpawn.y + 98 * Math.sin(angle));
      covers.push({ kind: quadrant < 2 ? "barrier" : "sandbags", padArc: quadrant,
        tangent: angle + Math.PI / 2, x: x - 7, y: y - 7, w: 14, h: 14 });
    }
  }
  for (const b of covers) {
    b.low = ["sandbags", "barrier", "cargo", "gate"].includes(b.kind);
    b.seeThrough = b.low;
  }

  // Prefer open yard cells. Keep the patrol grid and the landing zone free
  // even when all inner lots are occupied at maximum building density.
  const slots = [];
  for (const left of xs.slice(0, -1)) for (const top of ys.slice(0, -1)) {
    const cell = freeCell(left, top);
    if ([...buildings, ...sites].some(b => cell.x > b.x && cell.x < b.x + b.w &&
        cell.y > b.y && cell.y < b.y + b.h)) continue;
    slots.push(cell);
  }
  const perimeter = [];
  for (const x of [65, 1935]) for (let y = 285; y <= 1715; y += 110) perimeter.push({ x, y, side: true });
  for (let x = 345; x <= 1845; x += 115) perimeter.push({ x, y: 1945 });
  shuffle(slots, siteRandom);
  slots.push(...shuffle(perimeter, siteRandom));
  const brush = [];
  const kinds = [];
  for (const kind of ["fence", "wood", "brush"]) {
    for (let i = 0; i < settings[kind + "Count"]; i++) kinds.push(kind);
  }
  for (const kind of shuffle(kinds, siteRandom)) {
    for (const [i, cell] of slots.entries()) {
      const vertical = cell.side || (cell.h >= 90 && siteRandom() < 0.5);
      const w = kind === "fence" ? (vertical ? 10 : 84) : kind === "wood" ? 42 : 56;
      const h = kind === "fence" ? (vertical ? 84 : 10) : kind === "wood" ? 32 : 56;
      const x = cell.x - w / 2, y = cell.y - h / 2;
      if (covers.some(b => x < b.x + b.w + 16 && x + w + 16 > b.x &&
          y < b.y + b.h + 16 && y + h + 16 > b.y)) continue;
      slots.splice(i, 1);
      const box = { x, y, w, h, kind };
      if (kind === "brush") brush.push(box);
      else if (kind === "wood") covers.push({ ...box, hp: settings.woodHP, maxHp: settings.woodHP });
      else covers.push({ ...box, seeThrough: true });
      break;
    }
  }
  return { layout, harbor, sites, brush, minRoutes: settings.minRoutes, grounds, covers, safeCandidates, patrolSeeds, playerSpawn, buildings, zones };
};

window.portDistrictArt = (() => {
  const names = { warehouse: "仓储区", office: "办公区", guard: "军事警戒区", pad: "停机坪",
    yard: "集装箱堆场", loading: "装卸作业区" };
  const titles = { warehouse: "DEPOT", office: "ADMIN", guard: "POST", pad: "LZ", yard: "PORT", loading: "DOCK" };
  const inside = (p, b) => p.x >= b.x && p.y >= b.y && p.x <= b.x + b.w && p.y <= b.y + b.h;
  // Distance to the clear span, including the edges of wide loading doors.
  function opacity(b, p, distance, fade) {
    if (inside(p, b)) return 0;
    let nearest = Infinity;
    for (const d of b.doors) {
      const dx = Math.abs(d.x - p.x), dy = Math.abs(d.y - p.y);
      const across = Math.max(0, (d.lateral ? dy : dx) - d.width / 2);
      nearest = Math.min(nearest, Math.hypot(across, Math.max(0, (d.lateral ? dx : dy) - 4)));
    }
    if (nearest >= distance || !fade) return Number(nearest >= distance);
    const t = Math.max(0, 1 - (distance - nearest) / Math.min(fade, distance));
    return t * t * (3 - 2 * t);
  }
  function open(b, p, distance) {
    return opacity(b, p, distance, 0) === 0;
  }
  const sectionNames = { desk: "办公室", dispatch: "调度室", meeting: "会议室", server: "机房",
    archive: "档案室", dock: "装卸区", stock: "货架区" };
  function districtName(world, player) {
    const room = world.buildings.find(b => inside(player, b));
    const road = world.grounds.some(g => g.kind.startsWith("lane_") && inside(player, g));
    const zone = world.zones.find(z => inside(player, z));
    const home = Math.hypot(player.x - world.playerSpawn.x, player.y - world.playerSpawn.y) < 180;
    const area = room?.sections.find(s => inside(player, s));
    const dock = world.harbor && player.y < 204;
    const site = world.sites.find(s => inside(player, s));
    const name = site ? window.portSites.types[site.type].name : dock ? (player.y < world.harbor.shore ? "栈桥" : "北岸码头") : area ? room.id + " 号楼 · " + sectionNames[area.kind] : room ? names[room.type] + " · " + (room.type === "guard" ? "岗亭" : room.id + " 号楼")
      : home ? "停机坪" : road ? "主干道" : zone ? names[zone.type] : "港区外环";
    return "工业港口 · " + name;
  }

  function rect(c, color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function text(c, color, size, value, x, y) {
    c.fillStyle = color;
    c.font = "bold " + size + "px monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(value, x, y);
  }
  function stripes(c, x, y, w, h) {
    rect(c, "#dca949", x, y, w, h);
    for (let i = 0; i < h; i++) for (let k = 0; k < w - 7; k += 9) {
      rect(c, "#323638", x + k + (i % 5), y + i, 4, 1);
    }
  }
  function stroke(c, color, width, ...points) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
  }

  function timber(c, b) {
    if (b.destroyed) {
      for (let i = 0; i < 17; i++) {
        const x = 5 + i * 19 % 32, y = 5 + i * 13 % 22;
        const dx = Math.sin(i) * (3 + i % 5), dy = Math.cos(i) * 5;
        stroke(c, "#17141299", 3, x - dx, y - dy + 1, x + dx, y + dy + 1);
        stroke(c, i % 3 ? "#93603b" : "#deb17a", 2, x - dx, y - dy, x + dx, y + dy);
      }
      return;
    }
    rect(c, "#462e21", 0, 0, 42, 32);
    for (let i = 0; i < 5; i++) {
      rect(c, i % 2 ? "#986039" : "#b07644", 2, 2 + i * 5, 38, 4.5);
      rect(c, "#eabc7955", 7 + i * 7 % 12, 3 + i * 5, 16, 0.8);
    }
    for (const [a, z] of [[3, 27], [27, 3]]) {
      stroke(c, "#624026", 6, 4, a, 38, z);
      stroke(c, "#deac70", 3, 4, a - 1, 38, z - 1);
    }
    for (const x of [2, 35]) {
      rect(c, "#d39556", x, 1, 5, 27);
      rect(c, "#f4c481", x, 1, 1, 27);
      for (const y of [3, 24]) rect(c, "#473626", x + 1, y, 2, 2);
    }
    if (b.hp < b.maxHp) {
      stroke(c, "#362117", 2, 16, 0, 21, 8, 17, 12, 24, 17, 19, 28);
      stroke(c, "#362117", 1.5, 21, 15, 30, 13, 34, 8);
      rect(c, "#2c1d15", 17, 12, 6, 5);
      if (b.hp <= b.maxHp / 2) stroke(c, "#362117", 3, 0, 14, 11, 20, 20, 15, 28, 23, 42, 20);
    }
  }

  function cover(c, b) {
    const { kind, w, h } = b;
    if (kind === "wood") return timber(c, b);
    if (kind === "brush") {
      for (let i = 0; i < 90; i++) {
        const angle = i * 2.4, radius = (19 + 3 * Math.sin(5 * angle)) * Math.sqrt(1 - i / 90);
        const x = 28 + Math.cos(angle) * radius, y = 28 + Math.sin(angle) * radius;
        c.beginPath();
        c.ellipse(x, y, 6, 4, angle + i, 0, Math.PI * 2);
        c.fillStyle = ["#192b22", "#2e4730", "#476334", "#57703c", "#6a8047"][Math.max(0, Math.min(4, Math.floor((i % 37 + 91 - x - y) / 19)))];
        c.fill();
        stroke(c, i % 3 ? "#adc77399" : "#293e28", 1.5, x, y, x + 5 * Math.cos(angle), y + 4 * Math.sin(angle));
      }
      return;
    }
    if (kind === "fence") {
      c.save();
      if (h > w) { c.translate(w, 0); c.rotate(Math.PI / 2); }
      const span = Math.max(w, h);
      rect(c, "#172629aa", 0, 1, span, 8);
      for (let i = 0; i < span - 5; i += 6) {
        stroke(c, "#acc6c5", 0.8, i, 2, i + 6, 8);
        stroke(c, "#869d9e", 0.8, i, 8, i + 6, 2);
      }
      for (const y of [1, 8]) rect(c, "#c5d0c9", 0, y, span, 1);
      for (const x of [0, span / 2 - 3, span - 6]) {
        rect(c, "#26353a", x, 0, 6, 10);
        rect(c, "#e5b350", x + 1, 1, 4, 4);
        rect(c, "#909da0", x + 1, 6, 4, 2);
      }
      c.restore();
      return;
    }
    if (b.padArc !== undefined) {
      const bag = kind === "sandbags";
      rect(c, bag ? "#564f38" : "#444b50", 0, 0, w, h);
      c.save();
      c.translate(w / 2, h / 2);
      c.rotate(b.tangent);
      if (bag) {
        for (const y of [-6, 0]) {
          rect(c, "#a69a71", -5, y, 10, 5);
          rect(c, "#d7c998", -4, y, 8, 1);
          rect(c, "#746446", -4, y + 4, 8, 1);
        }
      } else {
        rect(c, "#acb3ae", -6, -6, 12, 12);
        rect(c, "#e0e5df", -6, -6, 12, 2);
        stripes(c, -6, -3, 12, 6);
      }
      c.restore();
      return;
    }
    if (b.site) return window.portSites.paint(c, b);
    if (kind === "crane") return window.portHarbor.base(c);
    if (kind === "lift") return cover(c, { ...b, kind: "forklift" });
    if (kind === "uprightRack") {
      c.save();
      c.translate(w, 0);
      c.rotate(Math.PI / 2);
      cover(c, { kind: "rack", w: h, h: w });
      c.restore();
      return;
    }
    rect(c, "#17222a", 0, 0, kind === "forklift" ? 29 : w, h);
    if (kind === "wall" || kind === "partition") {
      const vertical = h > w;
      rect(c, kind === "wall" ? "#92999a" : "#9c846e", 1, 1, w - 2, h - 2);
      rect(c, "#e4d7b9", 1, 1, w - 2, 1);
      for (let i = 6; i < Math.max(w, h); i += 17) {
        rect(c, "#29333e91", vertical ? 1 : i, vertical ? i : 1, vertical ? w - 2 : 1, vertical ? 1 : h - 2);
      }
    } else if (kind === "truck") {
      rect(c, "#47545a", 1, 3, w - 2, h - 6);
      for (const x of [8, 22, 82]) for (const y of [0, 30]) rect(c, "#10171b", x, y, 10, 6);
      rect(c, "#242d2d", 1, 1, 71, 34);
      rect(c, "#a4a08b", 2, 2, 68, 30);
      for (let x = 4; x < 70; x += 4) {
        rect(c, "#616661", x, 3, 1.3, 28);
        rect(c, "#d7cead", x + 1.2, 3, 0.7, 28);
      }
      for (const x of [13, 58]) rect(c, "#414945", x, 2, 2, 31);
      rect(c, ["#a74430", "#25777e", "#d08b34"][b.palette], 76, 2, 26, 32);
      rect(c, "#101e29", 79, 4, 17, 28);
      rect(c, "#537181", 93, 5, 2, 25);
      rect(c, "#c2c9b8", 78, 7, 13, 22);
      rect(c, "#737e79", 80, 8, 1, 20);
      for (const y of [4, 27]) {
        rect(c, "#fff2a7", 101, y, 3, 5);
        rect(c, "#fc4b32", 0, y, 2, 4);
      }
    } else if (kind === "forklift") {
      rect(c, "#364247", 29, 3, 13, 20);
      for (const y of [5, 19]) rect(c, "#b0b9ba", 23, y, 19, 2);
      rect(c, "#e6a234", 1, 2, 25, 22);
      rect(c, "#1b262b", 10, 4, 14, 18);
      rect(c, "#778185", 12, 7, 8, 12);
      for (const x of [4, 18]) for (const y of [0, 22]) rect(c, "#14181c", x, y, 8, 4);
      stripes(c, 1, 9, 9, 8);
      rect(c, "#3d454a", 25, 1, 4, 24);
    } else if (kind === "sandbags") {
      for (let j = 0; j < 2; j++) for (let x = j ? -6 : 0; x < w; x += 12) {
        rect(c, "#998d66", x + 1, 1 + j * 7, 11, 6);
        rect(c, "#c7bc91", x + 2, 1 + j * 7, 8, 1);
        rect(c, "#635b43", x + 1, 6 + j * 7, 10, 1);
      }
    } else if (kind === "barrier") {
      rect(c, "#a4aaa6", 1, 1, w - 2, h - 3);
      stripes(c, 2, 4, w - 4, 6);
    } else if (kind === "desk") {
      rect(c, "#986a4f", 1, 1, w - 2, h - 3);
      rect(c, "#18313c", 4, 2, 13, 4);
      rect(c, "#81d2ce", 5, 5, 11, 1);
      if (w > 28) rect(c, "#d2ccb5", 21, 3, 7, 6);
    } else if (kind === "meeting") {
      rect(c, "#956446", 1, 1, w - 2, h - 2);
      rect(c, "#bc8761", 2, 2, w - 4, 1);
      for (let x = 4; x < w - 5; x += 11) {
        for (const y of [1, 8]) rect(c, "#422e28", x, y, 6, 3);
        rect(c, "#d1d7c4", x, 4, 4, 3);
      }
      rect(c, "#283c48", w / 2 - 3, 4, 6, 4);
    } else if (kind === "server" || kind === "archive") {
      const server = kind === "server";
      for (let x = 1; x < w - 3; x += 6) {
        rect(c, server ? "#314451" : "#807a60", x, 1, 5, h - 2);
        for (let y = 2; y < h - 1; y += 2) rect(c, server ? "#0d222e" : "#4a4439", x, y, 5, 1);
        rect(c, server ? "#72ffe5" : "#f4e7bd", x + 1, 3, 2, 1);
        rect(c, server ? "#53bff8" : "#cc8351", x + 1, 7, 2, 1);
      }
    } else {
      const rack = kind === "rack";
      for (let x = 2; x < w - 4; x += rack ? 16 : 22) {
        const size = rack ? 14 : 20;
        rect(c, "#7d5235", x, 2, size, h - 4);
        for (let i = 1; i < size; i += 3) rect(c, "#ac8358", x + i, 3, 2, h - 6);
        for (const i of [2, size - 4]) rect(c, "#50463c", x + i, 2, 1.5, h - 4);
        rect(c, "#dfd2b0", x + 5, 5, 4, 3);
      }
      if (rack) for (const y of [0, h - 2]) rect(c, "#da7b32", 0, y, w, 2);
    }
  }

  const roomCodes = { desk: "OPS", dispatch: "DISPATCH", meeting: "MEETING", server: "IT",
    archive: "FILES", dock: "BAY", stock: "STOCK" };
  const flooring = { desk: "#405864", meeting: "#715e4f", server: "#334959", archive: "#62655c",
    dispatch: "#456065", dock: "#665e4f", stock: "#53565a" };

  function thresholds(c, b) {
    for (const d of b.doors) {
      c.save();
      c.translate(d.x - b.x, d.y - b.y);
      if (d.lateral) c.rotate(Math.PI / 2);
      const left = -d.width / 2;
      rect(c, "#1d2c35", left, -4, d.width, 8);
      if (b.type === "office") {
        rect(c, "#4a636c", left, -3, d.width, 6);
        rect(c, "#b1efe5", left, -0.65, d.width, 1.3);
      } else stripes(c, left, -2, d.width, 4);
      for (const edge of [left, -left - 2]) {
        rect(c, "#0b2d35", edge, -4, 2, 8);
        rect(c, "#82ffe6", edge, -2, 2, 4);
      }
      c.restore();
    }
  }

  function floor(c, b) {
    const { w, h } = b;
    const office = b.type === "office";
    rect(c, office ? "#546570" : "#605d55", 0, 0, w, h);
    const step = office ? 16 : 32;
    for (let x = 0; x < w; x += step) rect(c, "#17293266", x, 0, 0.65, h);
    for (let y = 0; y < h; y += step) rect(c, "#17293266", 0, y, w, 0.65);
    for (const sign of [-1, 1]) {
      const paint = office ? "#a6ddd4a6" : "#ead193a8";
      rect(c, paint, 6, h / 2 + 16 * sign, w - 12, 1);
      rect(c, paint, w / 2 + sign * (office ? 20 : 28), 6, 1, h - 12);
    }
    for (const s of b.sections) {
      const x = s.x - b.x, y = s.y - b.y;
      rect(c, flooring[s.kind], x, y, s.w, s.h);
      if (s.entry) {
        const pitch = s.kind === "meeting" ? 4 : 10;
        for (let i = 1; i < s.h; i += pitch) rect(c, "#0e212940", x, y + i, s.w, 0.6);
        if (pitch === 10) for (let i = 1; i < s.w; i += 10) rect(c, "#0e212940", x + i, y, 0.6, s.h);
        const ex = s.entry.x - b.x, ey = s.entry.y - b.y;
        rect(c, "#102732", ex - 9, ey - 3, 18, 6);
        rect(c, "#7ec2bc", ex - 9, ey - 3, 18, 0.65);
        text(c, "#ddf0ec", 4, roomCodes[s.kind], ex, ey + 0.4);
      } else {
        c.strokeStyle = "#e5c070b5";
        c.lineWidth = 0.85;
        c.setLineDash([6, 3]);
        c.strokeRect(x + 1, y + 1, s.w - 2, s.h - 2);
        c.setLineDash([]);
        if (s.kind === "dock") stripes(c, x + 7, y + 3, s.w - 14, 4);
      }
      const edge = y < h / 2 ? y + 6 : y + s.h - 6;
      text(c, "#f5f1d69c", 5.5, roomCodes[s.kind], x + s.w / 2, edge);
    }
    thresholds(c, b);
    if (b.type !== "guard") text(c, "#e4eada95", 8, titles[b.type] + " 0" + b.id, w / 2 + 69, h / 2);
  }

  function lights(c, b) {
    function glow(x, y, radius, color) {
      const ramp = c.createRadialGradient(x, y, 0, x, y, radius);
      ramp.addColorStop(0, color);
      ramp.addColorStop(1, "#00000000");
      c.fillStyle = ramp;
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    for (const s of b.sections) {
      const x = s.x - b.x, y = s.y - b.y;
      c.save();
      c.beginPath();
      c.rect(x, y, s.w, s.h);
      c.clip();
      const color = s.kind === "server" ? "#37bfff80" :
        s.kind === "desk" || s.kind === "dispatch" ? "#9de4ff58" : "#ffc47855";
      for (const t of s.w > 70 ? [0.26, 0.74] : [0.5]) glow(x + s.w * t, y + s.h / 2, 36, color);
      c.restore();
    }
    for (const d of b.doors) {
      glow(d.x - b.x, d.y - b.y, d.width * 0.85, b.type === "office" ? "#8af5ee7c" : "#ffce8280");
    }
  }

  function roof(c, b) {
    const { w, h } = b;
    rect(c, "#283841", 0, 0, w, h);
    rect(c, b.type === "office" ? "#637a83" : "#656d67", 2, 2, w - 4, h - 4);
    for (let x = 4; x < w; x += 6) {
      rect(c, "#131e2970", x, 2, 1.4, h - 4);
      rect(c, "#edf4e338", x + 1.5, 2, 0.7, h - 4);
    }
    rect(c, "#1c262b55", 2, h / 2, w - 4, h / 2 - 2);
    rect(c, "#a9b5a7", 0, h / 2 - 2, w, 3);
    for (let x = 22; x < w - 22; x += 64) {
      rect(c, "#1a303a", x, 10, 30, 13);
      for (let i = 0; i < 4; i++) rect(c, "#76959c", x + 2 + 7 * i, 12, 6, 8);
    }
    text(c, "#f5e7c5", 14, titles[b.type] + " 0" + b.id, w / 2, h / 2 - 13);
    if (b.type === "warehouse") {
      for (const sign of [-1, 1]) {
        const y = h / 2 + sign * 36;
        rect(c, "#1a2832", 16, y - 5, w - 32, 10);
        for (let i = 19; i < w - 26; i += 14) {
          rect(c, "#6b939e", i, y - 4, 12, 8);
          rect(c, "#afcbd2", i, y - 4, 12, 1);
        }
      }
    } else if (b.type === "office") {
      for (const x of [27, w - 65]) {
        rect(c, "#182632", x + 3, h - 36, 38, 28);
        rect(c, "#98aaa9", x, h - 40, 38, 28);
        for (const dx of [10, 28]) {
          c.beginPath();
          c.arc(x + dx, h - 26, 7.5, 0, Math.PI * 2);
          c.fillStyle = "#293842";
          c.fill();
          for (let i = -4; i <= 4; i += 2) rect(c, "#647580", x + dx + i, h - 32, 1, 12);
        }
      }
    }
    thresholds(c, b);
  }
  function bay(c) {
    for (const y of [1, 55]) rect(c, "#ebca827d", 0, y, 134, 1.5);
    rect(c, "#ebca827d", 1, 1, 1.5, 55);
    for (const y of [7, 44]) {
      rect(c, "#1d222746", 18, y, 116, 6);
      for (let x = 18; x < 134; x += 3) rect(c, "#10131632", x, y, 1, 6);
    }
    c.save();
    c.translate(8, 50);
    c.rotate(-Math.PI / 2);
    stripes(c, 0, 0, 42, 5);
    c.restore();
    text(c, "#e7c890a8", 6, "LOAD", 119, 49);
  }
  function pad(c) {
    c.translate(76, 76);
    for (const r of [54, 63]) {
      c.beginPath();
      c.arc(0, 0, r, 0, 2 * Math.PI);
      c.strokeStyle = "#f9d784b8";
      c.lineWidth = r === 54 ? 2.5 : 1;
      c.stroke();
    }
    text(c, "#ffedcdb9", 72, "H", 0, 3);
    for (const x of [-62, 62]) for (const y of [-62, 62]) {
      rect(c, "#233b39", x - 4, y - 4, 8, 8);
      rect(c, "#7bffdd", x - 2, y - 2, 4, 4);
    }
  }
  function overview(c, world, route) {
    const home = world.playerSpawn;
    const fill = (b, color) => rect(c, color, b.x, b.y, b.w, b.h);
    c.save();
    rect(c, "#0b1926", 0, 0, 2000, 2000);
    for (let n = 0; n < 2000; n += 100) {
      rect(c, "#162736", n, 0, 2, 2000);
      rect(c, "#162736", 0, n, 2000, 2);
    }
    const tones = { warehouse: "#273b50", office: "#234552", yard: "#25364a",
      pad: "#183e40", guard: "#41383c", loading: "#393a3c" };
    for (const z of world.zones ?? []) fill(z, tones[z.type]);
    for (const s of world.sites ?? []) fill(s, window.portSites.types[s.type].ink + "38");
    for (const b of world.grounds) {
      if (!b.kind.startsWith("lane_")) continue;
      fill(b, "#53667a");
      if (b.kind === "lane_h") rect(c, "#91a1ac", b.x, b.y + b.h / 2 - 2, b.w, 4);
      else rect(c, "#91a1ac", b.x + b.w / 2 - 2, b.y, 4, b.h);
    }
    if (world.harbor) {
      const { shore, piers, ships, cranes } = world.harbor;
      rect(c, "#145774", 0, 0, 2000, shore);
      rect(c, "#676356", 0, shore, 2000, 84);
      for (const b of piers) fill(b, "#deb77f");
      for (const s of ships) rect(c, "#b46148", s.x - 140, s.y - 33, 280, 66);
      for (const b of cranes) rect(c, "#ffd26f", b.x - 8, 60, 16, b.y - 60);
    }
    for (const room of world.buildings ?? []) fill(room, "#0e1d2c");
    for (const patch of world.brush ?? []) fill(patch, "#69a65b");
    const colors = { fence: "#63e8ff", wood: "#eb974e", crane: "#ffbc48", wall: "#c3d4df", partition: "#92a7b5", rack: "#7d95a6",
      truck: "#ec984f", forklift: "#e8bc6a", container: "#699ab6" };
    for (const b of world.covers) {
      if (b.kind === "tank") {
        c.fillStyle = window.portSites.types.fuel.ink;
        c.beginPath();
        c.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, 2 * Math.PI);
        c.fill();
      } else fill(b, b.roadblock ? "#ff6459" : colors[b.kind] ?? "#b69776");
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const z of world.zones ?? []) {
      const x = z.x + z.w / 2, y = z.y + 42;
      const title = names[z.type];
      c.font = "bold 34px sans-serif";
      const w = c.measureText(title).width + 38;
      rect(c, "#071320e0", x - w / 2, y - 27, w, 54);
      c.fillStyle = "#e0ecf4";
      c.fillText(title, x, y);
    }
    for (const s of world.sites ?? []) {
      const { ink, name } = window.portSites.types[s.type];
      const x = s.x + 200, y = s.y + 160;
      c.font = "bold 31px sans-serif";
      const w = c.measureText(name).width + 28;
      rect(c, "#071320ed", x - w / 2, y - 22, w, 44);
      c.fillStyle = ink;
      c.fillText(name, x, y);
    }
    // Show the primary route for the overview and alternatives on selection.
    world.safes.forEach((file, i) => {
      if (file.officer || (route !== "all" && route !== String(i))) return;
      const paths = world.routes?.[i] ?? [[file, { x: home.x, y: file.y }, home]];
      for (const [index, path] of paths.entries()) {
        if (index && route === "all") break;
        c.beginPath();
        c.moveTo(path[0].x, path[0].y);
        for (const p of path.slice(1)) c.lineTo(p.x, p.y);
        c.strokeStyle = index ? "#94c7ff" : "#68efd6";
        c.setLineDash(index ? [22, 12] : []);
        c.lineWidth = 7;
        c.stroke();
      }
    });
    c.setLineDash([]);
    function marker(p, value, color) {
      c.beginPath();
      c.arc(p.x, p.y, 31, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = "#081522";
      c.lineWidth = 5;
      c.stroke();
      c.font = "bold 38px monospace";
      c.fillStyle = "#0d1b27";
      c.fillText(value, p.x, p.y + 2);
    }
    world.safes.forEach((file, i) => marker(file.officer ?? file, i + 1,
      file.collected ? "#93a4b2" : file.officer ? "#ff9947" : "#ffda76"));
    marker(home, "H", "#68efd6");
    c.restore();
  }
  return { overview, cover, floor, lights, opacity, roof, pad, bay, districtName, open };
})();
