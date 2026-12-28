const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "../webapp/static/topdown.js"), "utf8");

function game({ port = false, keepMap = false, intro = false, settings = {}, display } = {}) {
  const events = {};
  const noop = () => {};
  const ctx = new Proxy({
    createImageData: () => ({ data: [] }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  }, { get: (obj, key) => obj[key] ?? noop });
  const element = () => ({
    width: 280, getContext: () => ctx, classList: { add: noop, remove: noop },
    addEventListener(name, fn) { this[name] = fn; },
  });
  const sandbox = {
    performance: { now: () => 0 }, Date: { now: () => 12345 }, Image: class {},
    document: { getElementById: element, createElement: element, addEventListener: noop },
    window: {
      localStorage: { getItem: () => JSON.stringify(settings) },
      requestAnimationFrame: noop, setTimeout: noop,
      addEventListener(name, fn) { events[name] = fn; },
    },
  };
  if (port) {
    const v2 = fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-v2.js"), "utf8");
    sandbox.document.querySelector = element;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-debug.js"), "utf8"), sandbox);
    vm.runInNewContext(v2, sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-patrol.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-tactics.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-field.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-airdrop.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-props.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-missions.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-sites.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-harbor.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-districts.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-alert.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-hearing.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-operator.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-soldier.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-combat.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-cover.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-survival.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-squad.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-extraction.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-weapons.js"), "utf8"), sandbox);
  }
  if (display) {
    const callbacks = [];
    sandbox.window.requestAnimationFrame = fn => callbacks.push(fn);
    sandbox.window.createPortScene = () => ({
      build: noop, configure: noop, resetFog: noop, drawTrees: noop, recordExploration: noop,
      render(buffer) { display.frames++; display.width = buffer.width; },
    });
    const elementById = sandbox.document.getElementById;
    sandbox.document.getElementById = id => {
      const el = elementById(id);
      if (id === "minimap" || id === "status-ui") {
        const panel = Object.create(ctx);
        panel.clearRect = () => display[id]++;
        el.getContext = () => panel;
      }
      return el;
    };
    sandbox.document.addEventListener = (name, fn) => { events[name] = fn; };
    Object.assign(display, {
      frames: 0, minimap: 0, "status-ui": 0, callbacks,
      refresh(ts) {
        assert.equal(callbacks.length, 1);
        callbacks.shift()(ts);
      },
      hide(hidden) {
        sandbox.document.hidden = hidden;
        events.visibilitychange();
      },
    });
  }
  // Expose closure state only inside this isolated test instance.
  vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, `
    globalThis.api = { audio, soldier, updateStride, state, player, mission, get covers() { return covers; }, input, canvas, objectiveLines,
      reticle: window.drawPortReticle, raycastToCovers,
      debug, applyDebug, get size() { return [BASE_W, BASE_H]; }, inFireArea,
      get sight() { return sight; }, isVisibleToPlayer, isExploredAt, updateExplored, enemyShotTier,
      updateSounds, get hearingHud() { return hearingHud; }, get alertness() { return alertness; }, get world() { return world; }, get tasks() { return tasks; }, get radio() { return radio; }, get props() { return props; }, get tactics() { return tactics; }, get combat() { return combat; },
      get playerFall() { return playerFall; }, get extractionView() { return extractionView; },
      get siege() { return siege; }, get loadout() { return loadout; }, createLoadout: (random, parts = Math.random) => window.createPortLoadout(random, parts, debug.settings), fireBullet,
      spawnEnemy, updateEnemies, updateBullets, updatePlayer, frame, emitSound, restart, moveCircleWithCovers,
      PLAYER_RADIUS, patrolPathOpen, get patrol() { return patrolPoints; } };
  })();`), sandbox);
  const api = sandbox.api;
  if (!keepMap) api.covers.length = 0;
  api.state.focused = true;
  if (!intro) api.extractionView?.skipIntro();
  if (!keepMap) api.state.spawnT = 10;
  api.release = code => events.keyup({ code });
  api.blur = events.blur;
  api.right = (type, target = api.canvas) => {
    let stopped = false;
    const event = { target, button: 2, clientX: 300, clientY: 150,
      preventDefault: noop, stopPropagation() { stopped = true; } };
    api.canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 480, height: 360 });
    if (target === api.canvas) target[type](event);
    if (!stopped) events[type](event);
  };
  api.key = (code, repeat = false) => events.keydown({ code, repeat, preventDefault: noop });
  api.enemy = (distance = 60) => {
    api.spawnEnemy();
    return Object.assign(api.state.enemies.at(-1), {
      x: api.player.x + distance, y: api.player.y, angle: Math.PI,
    });
  };
  api.shot = (owner = "enemy") => api.state.bullets.push({
    x: api.player.x - 10, y: api.player.y, vx: 620, vy: 0, ttl: 1, damage: 100, owner,
  });
  return api;
}

test("01 pause freezes spawn, bullets and extraction", () => {
  const g = game();
  g.shot();
  g.state.spawnT = 0;
  g.mission.extract = { active: true, tLeft: 5, x: 0, y: 0 };
  g.key("Escape");
  g.frame(40);
  assert.equal(g.state.time, 0);
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.player.hp, 100);
  assert.equal(g.mission.extract.tLeft, 5);
});

test("02 visible target takes priority and own gunshots are ignored", () => {
  const g = game();
  const e = g.enemy();
  g.updateEnemies(0.016);
  assert.equal(g.state.bullets.length, 1);
  g.updateEnemies(0.016);
  assert.equal(e.state, "engage");
  g.player.x += 700;
  g.updateEnemies(0.016);
  assert.equal(e.investigateX, g.player.x - 700);
});

test("03 lost target leaves a fixed investigation point, then patrol resumes", () => {
  const g = game();
  const e = g.enemy();
  const last = g.player.x;
  g.updateEnemies(0.016);
  g.player.x += 700;
  g.updateEnemies(0.016);
  assert.equal(e.state, "alert");
  assert.equal(e.investigateX, last);
  e.aware = 0;
  g.updateEnemies(0.016);
  assert.equal(e.state, "patrol");
});

test("04 V silently kills unaware patrols and kicks alerted targets", () => {
  for (const aware of [0, 1]) {
    const g = game();
    const e = g.enemy(12);
    e.aware = aware;
    e.angle = 0;
    g.input.mouseBX = g.size[0];
    g.key("KeyV");
    g.updatePlayer(0.6, 0, 0);
    assert.equal(e.hp, aware ? 55 : 0);
    assert.equal(g.state.sounds[0].kind, aware ? "kick" : "knife_silent");
  }
});

test("05 swept shot hits player at 30 FPS", () => {
  const g = game();
  g.shot();
  g.updateBullets(1 / 30);
  assert.equal(g.player.hp, 0);
});

test("05 first collision wins regardless of array order or thin cover", () => {
  for (const wall of [-5, 15]) {
    const g = game();
    const far = g.enemy(18);
    const near = g.enemy(8);
    g.covers.push({ x: g.player.x + wall, y: g.player.y - 2, w: 1, h: 4 });
    g.shot("player");
    g.updateBullets(0.05);
    assert.equal(g.state.bullets.length, 0);
    assert.equal(far.hp, 60);
    assert.equal(near.hp, wall < 0 ? 60 : -40);
  }
});

test("06 and 07 holding E at the safe boundary never throws, including after pickup", () => {
  for (const distance of [24, 26, 27]) {
    const g = game();
    g.mission.safes = [{ x: g.player.x + distance, y: g.player.y }];
    g.key("KeyE");
    for (let i = 0; i < 110; i++) {
      g.key("KeyE", true);
      g.updatePlayer(0.05, 0, 0);
    }
    assert.equal(g.mission.collected, distance <= 26 ? 1 : 0);
    assert.equal(g.state.sounds.filter(s => s.kind === "toss_e").length, distance > 26 ? 1 : 0);
  }
});

test("08 dead enemies cannot fire", () => {
  const g = game();
  g.enemy().hp = 0;
  g.updateEnemies(0.016);
  assert.equal(g.state.bullets.length, 0);
  assert.equal(g.state.corpses.filter(c => c.kind === "body").length, 1);
  assert.equal(g.state.enemies.length, 0);
});

test("09 and 10 death precedes extraction and results override objectives", () => {
  for (const outcome of ["death", "timeout", "win", "early death"]) {
    const g = game();
    if (outcome !== "early death") {
      g.mission.collected = 5;
      g.mission.extract = { active: true, tLeft: outcome === "timeout" ? 0.01 : 5,
        x: g.player.x, y: g.player.y };
    }
    if (outcome.includes("death")) g.shot();
    g.frame(33);
    assert.equal(g.state.gameOver, true);
    assert.equal(g.state.win, outcome === "win");
    assert.match(g.objectiveLines.textContent, outcome === "win" ? /COMPLETE/ : /FAILED/);
    assert.match(g.objectiveLines.textContent, /Enter/);
  }
});

test("11 restart discards queued clicks and ignores game-over input", () => {
  const g = game();
  g.state.gameOver = true;
  g.canvas.mousedown({ button: 0 });
  assert.equal(g.input.lmbPressed, false);
  g.input.lmbPressed = true;
  g.key("Enter");
  g.frame(16);
  assert.equal(g.player.ammo, 12);
  assert.equal(g.state.gameOver, false);
});

test("12 investigate strongest audible sound and break ties by recency", () => {
  const g = game();
  const e = g.enemy();
  e.angle = 0;
  g.emitSound("foot", e.x, e.y, 0.3, 100);
  g.emitSound("gun", e.x - 10, e.y, 1, 100);
  g.emitSound("gun", e.x + 10, e.y, 1, 100);
  const expected = e.x + 10;
  g.updateEnemies(0.016);
  assert.equal(e.investigateX, expected);
});

test("13 Shift alone preserves stamina and moving consumes it", () => {
  const g = game();
  g.key("ShiftLeft");
  for (let i = 0; i < 240; i++) g.updatePlayer(1 / 60, 0, 0);
  assert.equal(g.player.stamina, 100);
  g.key("KeyD");
  g.updatePlayer(1 / 60, 0, 0);
  assert.ok(g.player.stamina < 100);
});

test("WASD drives the legs independently of the mouse, including strafing and backing up", () => {
  const g = game();
  const p = g.player;
  const step = () => g.updatePlayer(1 / 60, p.x - 240, p.y - 135);
  g.input.mouseBX = 340;
  g.input.mouseBY = 135;
  for (const [keys, expected] of [
    [["KeyW"], -Math.PI / 2], [["KeyA"], Math.PI], [["KeyS", "KeyD"], Math.PI / 4],
  ]) {
    g.input.keys.clear();
    keys.forEach(code => g.key(code));
    step();
    assert.ok(Math.abs(p.legAngle - expected) < 1e-9);
    assert.ok(Math.abs(p.angle) < 1e-9);
  }
  g.input.mouseBX = 240;
  g.input.mouseBY = 35;
  step();
  assert.ok(Math.abs(p.angle + Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(p.legAngle - Math.PI / 4) < 1e-9);
});

test("running advances the stride faster, stopping and blocked movement reset it", () => {
  const g = game();
  const p = g.player;
  const step = () => g.updatePlayer(1 / 60, 0, 0);
  g.key("KeyD");
  step();
  const walk = p.stridePhase;
  g.key("ShiftLeft");
  step();
  assert.ok(walk > 0 && p.stridePhase - walk > walk);
  g.input.keys.clear();
  step();
  assert.equal(p.stepping, false);
  assert.equal(p.stridePhase, 0);
  g.key("KeyD");
  p.x = 2000 - 5.5;
  step();
  assert.equal(p.stepping, false);
  assert.equal(p.stridePhase, 0);
});

test("classic keeps its world, V2 rerolls files, enemies and patrols on Enter", () => {
  const classic = game({ keepMap: true });
  const original = classic.covers;
  classic.restart();
  assert.equal(classic.covers, original);
  assert.equal(classic.state.enemies.length, 0);

  const g = game({ port: true, keepMap: true });
  let previous;
  for (let round = 0; round < 32; round++) {
    const { player, state, mission } = g;
    const layout = [g.covers, mission.safes, state.enemies, g.patrol].map(v => JSON.stringify(v));
    if (previous) layout.forEach((v, i) => assert.notEqual(v, previous[i]));
    previous = layout;
    assert.equal(mission.safes.length, 5);
    assert.equal(mission.collected, 0);
    assert.equal(mission.extract, null);
    assert.ok(state.enemies.length >= 3 && state.enemies.length <= 5);
    assert.equal(state.spawnT, 4);
    for (const [i, e] of state.enemies.entries()) {
      assert.ok(Math.hypot(e.x - player.x, e.y - player.y) >= 420);
      assert.ok(g.patrolPathOpen(e.x, e.y, g.patrol[e.patrolIdx]));
      for (const other of state.enemies.slice(0, i)) {
        assert.ok(Math.hypot(e.x - other.x, e.y - other.y) >= 100);
      }
    }
    assert.ok(g.props.items.length >= 16 && g.props.items.length <= 20);
    const depot = g.props.items.filter(p => p.depot);
    assert.ok(depot.length >= 2);
    assert.ok(g.world.buildings.some(b => b.type === "warehouse" && depot.every(p =>
      p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h)));
    for (const p of g.props.items.filter(p => p.kind.endsWith("Boxes"))) {
      assert.ok(!g.world.grounds.some(b => b.kind.startsWith("lane_") && p.x > b.x + 9 &&
        p.x < b.x + b.w - 9 && p.y > b.y + 9 && p.y < b.y + b.h - 9));
    }
    const points = [...mission.safes, ...g.props.items];
    assert.equal(new Set(points.map(p => p.x + "," + p.y)).size, points.length);
    for (const [i, s] of points.entries()) {
      assert.equal(s.kind ? s.used : s.collected, false);
      for (const other of mission.safes.slice(0, i)) {
        assert.ok(Math.hypot(s.x - other.x, s.y - other.y) >= (s.kind ? 64 : 220));
      }
      const aisle = s.aisle || s;
      if (s.aisle) assert.ok(g.patrolPathOpen(aisle.x, aisle.y, s));
      // Independently check the nearest point on each segment against every box.
      for (const b of g.covers) {
        const dx = x => Math.max(0, b.x - x, x - b.x - b.w);
        const dy = y => Math.max(0, b.y - y, y - b.y - b.h);
        const verticalGap = Math.max(0, b.y - player.y, aisle.y - b.y - b.h);
        const horizontalGap = Math.max(0, b.x - aisle.x, player.x - b.x - b.w);
        assert.ok(Math.hypot(dx(player.x), verticalGap) > g.PLAYER_RADIUS);
        assert.ok(Math.hypot(horizontalGap, dy(aisle.y)) > g.PLAYER_RADIUS);
      }
    }
    state.gameOver = true;
    g.extractionView.skipIntro();
    g.key("Enter");
  }
});

test("V2 collision movement reaches every safe and easy extraction boards immediately", () => {
  const g = game({ port: true, settings: { mixedTasks: false, easyExtract: true }, keepMap: true });
  const p = g.player;
  const perimeter = p.x;
  const homeY = p.y;
  function walkTo(x, y) {
    const steps = Math.ceil(Math.hypot(x - p.x, y - p.y) / 3);
    const dx = (x - p.x) / steps, dy = (y - p.y) / steps;
    for (let i = 0; i < steps; i++) {
      Object.assign(p, g.moveCircleWithCovers(p.x, p.y, g.PLAYER_RADIUS, dx, dy));
    }
    assert.ok(Math.hypot(x - p.x, y - p.y) < 0.001);
  }
  for (const safe of g.mission.safes) {
    walkTo(perimeter, p.y);
    walkTo(perimeter, safe.y);
    walkTo(safe.x, safe.y);
    g.key("KeyE");
    for (let i = 0; i < 101; i++) g.updatePlayer(0.05, 0, 0);
    g.input.keys.clear();
    assert.ok(safe.collected);
    if (g.mission.collected < 5) assert.equal(g.siege, null);
  }
  assert.equal(g.mission.collected, 5);
  assert.ok(g.mission.extract.active);
  assert.equal(g.mission.extract.x, perimeter);
  assert.equal(g.mission.extract.y, homeY);
  const budget = g.mission.extract.tLeft;
  const travel = (Math.abs(p.x - perimeter) + Math.abs(p.y - homeY)) / 39;
  assert.ok(budget > travel);
  walkTo(perimeter, p.y);
  walkTo(perimeter, homeY);
  g.frame(50);
  assert.ok(g.state.win);
});

test("V2 holds 6 shots per second across frame rates and resumes after reloading", () => {
  for (const fps of [30, 59, 60, 144]) {
    const g = game({ port: true });
    const gun = g.loadout.active;
    g.input.lmb = true;
    const tick = n => { for (let i = 0; i < n; i++) g.updatePlayer(1 / fps, 0, 0); };
    tick(2 * fps);
    assert.equal(gun.ammo, 18);
    tick(3 * fps);
    assert.equal(gun.ammo, 0);
    assert.ok(g.player.reloadPending);
    tick(Math.ceil(1.17 * fps));
    assert.equal(gun.reserve, 90);
    assert.equal(gun.ammo, 29);
    g.input.lmb = false;
    tick(fps);
    assert.equal(gun.ammo, 29);
  }
});

test("V2 switching preserves cooldown and cancels reload, pistol requires fresh clicks", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  const click = () => {
    g.input.lmb = g.input.lmbPressed = true;
    g.updatePlayer(0.01, 0, 0);
  };
  click();
  g.key("KeyR");
  assert.ok(g.player.reloadPending);
  g.key("Digit2");
  assert.equal(g.player.reloadPending, false);
  click();
  assert.equal(pistol.ammo, 10);
  g.updatePlayer(0.5, 0, 0);
  click();
  assert.equal(g.state.bullets.at(-1).drift, undefined);
  g.updatePlayer(0.45, 0, 0);
  click();
  assert.equal(pistol.ammo, 9);
  g.updatePlayer(0.05, 0, 0);
  click();
  g.updatePlayer(1, 0, 0);
  assert.equal(pistol.ammo, 8);
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.deepEqual([smg.ammo, smg.reserve, pistol.ammo, pistol.reserve], [29, 120, 10, 28]);
  g.input.lmb = false;
  g.key("Digit1");
  g.updatePlayer(0.55, 0, 0);
  assert.equal(g.loadout.active, smg);
  assert.equal(game().loadout, undefined);
});

test("V2 drift turns by up to 3 degrees per 50 after 100, capped at 12, independent of frame size", () => {
  const kit = game({ port: true }).createLoadout(() => 0);
  const bullet = () => ({ x: 0, y: 0, drift: kit.trajectory(0, 620) });
  const move = (b, n) => kit.advance(b, n, (p, x, y) => { p.x += x; p.y += y; });
  const b = bullet();
  for (const [distance, angle] of [[100, 0], [50, -3], [150, -12], [80, -12]]) {
    move(b, distance);
    assert.ok(Math.abs(Math.atan2(b.vy, b.vx) * 180 / Math.PI - angle) < 1e-8);
  }
  const other = bullet();
  for (let i = 0; i < 380; i++) move(other, 1);
  assert.ok(Math.hypot(other.x - b.x, other.y - b.y) < 1e-7);
});

test("V2 in-flight SMG shot still hits thin cover after switching, enemy shots remain straight", () => {
  const g = game({ port: true });
  g.state.enemies = [];
  g.fireBullet("player", 100, 100, 1, 0, 0, 22);
  g.state.bullets[0].drift.maxAngle = Math.PI / 15;
  g.key("Digit2");
  g.updatePlayer(0.4, 0, 0);
  g.covers.push({ x: 350, y: 110, w: 1, h: 4 });
  g.updateBullets(0.6);
  assert.equal(g.state.bullets.length, 0);
  g.fireBullet("enemy", 100, 100, 1, 0, 0, 22);
  assert.equal(g.state.bullets[0].drift, undefined);
});

test("V2 supply rolls, pickup limits, leftovers, expiry and round budget", () => {
  const g = game({ port: true });
  const rolls = [0.25, 0.22, 0.999, 0.125, 0, 0.12, 0.999];
  const kit = g.createLoadout(() => rolls.shift() ?? 0, () => 1);
  const player = { x: 0, y: 0, hp: 100 };
  const tick = (dt, clear = true) => kit.update(dt, player, 100, () => clear);
  for (let i = 0; i < 4; i++) kit.drop(player);
  tick(1);
  assert.deepEqual(Array.from(kit.supplies, s => [s.kind, s.amount]), [["HP", 25], ["PST", 4], ["SMG", 20]]);
  player.hp = 89;
  kit.slots[0].reserve = 115;
  kit.slots[1].reserve = 10;
  player.x = 15;
  tick(1);
  player.x = 14;
  tick(1, false);
  assert.equal(kit.notices.length, 0);
  tick(1);
  assert.deepEqual([player.hp, ...kit.slots.map(gun => gun.reserve)], [100, 120, 14]);
  assert.deepEqual(Array.from(kit.supplies, s => s.amount), [14, 15]);
  tick(41);
  assert.equal(kit.supplies.length, 0);
  for (let i = 0; i < 15; i++) kit.drop(player);
  assert.equal(kit.supplies.length, 3);
});

test("V2 rolls once per dead enemy and clears the loadout on restart", () => {
  const g = game({ port: true });
  let rolls = 0;
  g.loadout.drop = () => rolls++;
  g.state.enemies[0].hp = 0;
  g.updateEnemies(0.01);
  g.updateEnemies(0.01);
  assert.equal(rolls, 1);
  g.key("Digit2");
  g.loadout.supplies.push({});
  g.restart();
  assert.equal(g.loadout.active.ammo, 30);
  assert.equal(g.loadout.supplies.length, 0);
});

function finishUpload(g) {
  const last = g.mission.safes.at(-1);
  for (const s of g.mission.safes.slice(0, -1)) s.collected = true;
  g.mission.collected = 4;
  Object.assign(g.player, { x: last.x, y: last.y });
  g.key("KeyE");
  for (let i = 0; i < 101; i++) g.updatePlayer(0.05, 0, 0);
  g.input.keys.clear();
  return last;
}

test("V2 siege sends existing guards and spaced reinforcements to the upload, not the unseen player", () => {
  const g = game({ port: true, settings: { mixedTasks: false }, keepMap: true });
  const last = finishUpload(g);
  const guards = g.state.enemies;
  assert.ok(guards.every(e => e.state === "alert" && e.investigateX === last.x && e.investigateY === last.y));
  const initial = guards.length;
  assert.equal(g.state.spawnT, 2);
  g.frame(50);
  assert.equal(g.state.enemies.length, initial);
  g.state.spawnT = 0.01;
  g.frame(100);
  assert.equal(g.state.enemies.length, initial + 1);
  assert.equal(g.state.spawnT, 2);
  for (let i = 0; i < 15; i++) g.spawnEnemy();
  assert.equal(g.state.enemies.length, 12);
  const reinforcements = g.state.enemies.slice(initial);
  const sectors = new Set();
  for (const e of reinforcements) {
    const dx = e.x - last.x, dy = e.y - last.y;
    sectors.add(Math.floor(Math.atan2(dy, dx) * 2 / Math.PI));
    assert.ok(Math.hypot(dx, dy) >= 528);
    assert.ok(g.state.enemies.every(o => o === e || Math.hypot(o.x - e.x, o.y - e.y) >= 98));
  }
  assert.ok(sectors.size >= 2);
  const priorShots = g.state.bullets.length;
  g.state.enemies = reinforcements;
  g.player.x += 40;
  g.state.sounds = [];
  for (let i = 0; i < 60; i++) g.updateEnemies(0.05);
  for (const e of g.state.enemies) {
    assert.equal(e.state, "alert");
    assert.equal(e.investigateX, last.x);
    assert.equal(e.investigateY, last.y);
  }
  assert.equal(g.state.bullets.length, priorShots);
});

test("Siege can navigate around containers to the alarm without seeing the player", () => {
  const g = game({ port: true, settings: { mixedTasks: false }, keepMap: true });
  const last = finishUpload(g);
  const e = g.state.enemies.find(e => !g.patrolPathOpen(e.x, e.y, last));
  assert.ok(e);
  g.state.enemies = [e];
  g.state.sounds = [];
  g.player.x = g.player.y = -2000;
  const distance = () => Math.hypot(e.x - last.x, e.y - last.y);
  for (let i = 0; i < 2100 && distance() > 10; i++) g.updateEnemies(0.05);
  assert.ok(distance() <= 10);
});

test("Siege freezes on pause, times out and resets. Classic retains its 8 enemy limit", () => {
  const g = game({ port: true, settings: { mixedTasks: false }, keepMap: true });
  finishUpload(g);
  g.mission.extract.tLeft = 0.03;
  g.key("Escape");
  g.frame(50);
  assert.equal(g.mission.extract.tLeft, 0.03);
  g.state.focused = true;
  g.frame(100);
  assert.ok(g.state.gameOver && !g.state.win);
  g.key("Enter");
  assert.equal(g.siege, null);
  assert.equal(g.mission.extract, null);
  assert.equal(g.state.spawnT, 4);
  const classic = game();
  finishUpload(classic);
  assert.ok(classic.mission.extract.active);
  assert.equal(classic.siege, null);
  for (let i = 0; i < 15; i++) classic.spawnEnemy();
  assert.equal(classic.state.enemies.length, 8);
});

test("V2 extraction locks in the win before takeoff and preserves the report until restart", () => {
  const g = game({ port: true });
  const ex = { x: g.player.x - 26, y: g.player.y, tLeft: 0.06, active: true };
  g.mission.extract = ex;
  g.mission.collected = 5;
  g.state.enemies = [];
  g.player.hp = 43;
  g.state.time = 125;
  g.frame(50);
  assert.ok(g.state.win && g.state.gameOver && g.extractionView.flying);
  const report = g.extractionView.report;
  assert.equal(report.files, "5/5");
  assert.equal(report.duration, "02:05");
  assert.equal(report.hp, 43);
  const time = g.state.time;
  const left = ex.tLeft;
  g.shot();
  for (let i = 2; i <= 75; i++) g.frame(i * 50);
  assert.equal(g.extractionView.flying, false);
  assert.equal(g.extractionView.report, report);
  assert.equal(g.state.time, time);
  assert.equal(ex.tLeft, left);
  assert.equal(g.player.hp, 43);
  assert.equal(g.player.x, ex.x + 26);
  g.key("Enter");
  assert.equal(g.extractionView.report, null);
  assert.equal(g.mission.extract, null);
});

test("V2 debrief distinguishes timeout from death and counts each kill once", () => {
  const g = game({ port: true });
  g.state.enemies[0].hp = 0;
  g.updateEnemies(0.01);
  g.state.enemies = [];
  g.mission.extract = { x: 0, y: 0, tLeft: 0.01, active: true };
  g.frame(50);
  assert.equal(g.extractionView.report.reason, "撤离超时");
  assert.equal(g.extractionView.report.kills, 1);
  assert.equal(g.extractionView.flying, false);
  g.key("Enter");
  g.key("Space");
  g.state.focused = true;
  g.state.enemies = [];
  g.shot();
  g.frame(100);
  assert.equal(g.extractionView.report.reason, "行动中阵亡");
  assert.equal(g.extractionView.report.kills, 0);
  assert.equal(g.extractionView.report.hp, 0);
  assert.equal(game().extractionView, undefined);
});

test("V2 impact lands on the nearest container, never behind the first target", () => {
  const g = game({ port: true });
  g.state.enemies = [];
  const { x, y } = g.player;
  for (const d of [80, 40]) g.covers.push({ x: x + d, y: y - 20, w: 10, h: 40 });
  g.fireBullet("player", x, y, 1, 0, 0, 22);
  g.updateBullets(0.15);
  const metal = g.combat.events[0];
  assert.equal(metal.kind, "metal");
  assert.ok(Math.abs(metal.x - (x + 39.1)) < 0.001);
  assert.equal(metal.y, y);
  g.state.enemies.push({ x: x + 18, y, hp: 60 });
  g.fireBullet("player", x, y, 1, 0, 0, 22);
  g.updateBullets(0.15);
  assert.equal(g.state.enemies[0].hp, 38);
  assert.equal(g.combat.events.at(-1).kind, "hit");
  assert.equal(g.combat.events.length, 2);
});

test("V2 combat visuals pause, expire, reset and do not advance the gameplay RNG", () => {
  const g = game({ port: true });
  const reference = game({ port: true });
  const { x, y } = g.player;
  g.input.lmbPressed = true;
  g.updatePlayer(0.016, 0, 0);
  assert.deepEqual(Array.from(g.combat.events, e => e.kind), ["shot", "case"]);
  g.key("Escape");
  g.frame(50);
  assert.equal(g.combat.events[0].age, 0);
  g.combat.update(1);
  assert.equal(g.combat.events.length, 1);
  g.combat.update(18);
  assert.equal(g.combat.events.length, 0);
  for (let i = 0; i < 300; i++) g.combat.shoot(x, y, 1, 0, 18, true);
  assert.equal(g.combat.events.length, 160);
  reference.input.lmbPressed = true;
  reference.updatePlayer(0.016, 0, 0);
  for (const run of [reference, g]) run.fireBullet("player", x, y, 1, 0, 8, 22);
  assert.equal(g.state.bullets.at(-1).vy, reference.state.bullets.at(-1).vy);
  assert.equal(g.state.bullets.at(-1).drift.maxAngle, reference.state.bullets.at(-1).drift.maxAngle);
  g.restart();
  assert.equal(g.combat.events.length, 0);
  assert.equal(game().combat, undefined);
});

test("V2 toss obeys cooldown and a successful block emits sparks without damage", () => {
  const g = game({ port: true });
  g.state.enemies = [];
  g.key("KeyQ");
  assert.equal(g.combat.events.length, 0);
  g.key("KeyE");
  g.key("KeyE");
  assert.equal(g.combat.events.filter(e => e.kind === "toss").length, 1);
  g.player.blocking = true;
  g.player.angle = Math.PI;
  g.shot();
  g.updateBullets(0.02);
  assert.equal(g.player.hp, 100);
  assert.equal(g.combat.events.at(-1).kind, "block");
});

test("V2 swaps allow movement but gate aim, reload and fire for both draw times", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  const before = g.player.x;
  g.key("Digit1");
  assert.equal(g.loadout.switching, false);
  smg.ammo = 7;
  g.key("KeyR");
  g.key("Digit2");
  g.key("KeyD");
  g.input.rmb = g.input.lmb = g.input.lmbPressed = true;
  g.key("KeyR");
  g.updatePlayer(0.21, 0, 0);
  assert.equal(g.loadout.held, pistol);
  assert.ok(g.player.x > before);
  assert.equal(g.player.reloadT, 0);
  g.key("Digit1");
  g.updatePlayer(0.189, 0, 0);
  assert.equal(g.loadout.active, smg);
  assert.equal(g.player.aiming, false);
  assert.equal(g.loadout.focus, 0);
  g.updatePlayer(0.001, 0, 0);
  assert.equal(g.loadout.active, pistol);
  assert.equal(g.state.bullets.length, 0);
  g.key("Digit1");
  g.updatePlayer(0.549, 0, 0);
  assert.equal(g.loadout.active, pistol);
  assert.equal(g.state.bullets.length, 0);
  g.updatePlayer(0.001, 0, 0);
  assert.equal(g.loadout.active, smg);
  assert.equal(smg.ammo, 6);
  assert.equal(smg.reserve, 120);
});

test("V2 aim slows movement, follows turns, settles on time and resumes sprint on release", () => {
  const g = game({ port: true });
  const { player: p, input, loadout: kit } = g;
  const x = p.x, stamina = p.stamina;
  g.key("KeyD");
  g.key("ShiftLeft");
  input.rmb = input.lmb = true;
  input.mouseBX = 330;
  input.mouseBY = 135;
  const tick = dt => g.updatePlayer(dt, p.x - 240, p.y - 135);
  tick(0.35);
  assert.equal(kit.focus, 0.5);
  assert.ok(Math.abs(p.x - x - 8 * 0.35) < 1e-8);
  assert.equal(p.stamina, stamina);
  assert.equal(p.sprinting, false);
  input.mouseBX = 240;
  input.mouseBY = 30;
  tick(0.35);
  assert.equal(p.angle, -Math.PI / 2);
  assert.equal(kit.spread(), 0.6);
  input.rmb = input.lmb = false;
  tick(0.01);
  assert.ok(p.sprinting && p.vx === 70);
  assert.equal(kit.spread(), 8);
  g.key("Digit2");
  tick(0.4);
  input.rmb = true;
  tick(0.44);
  assert.ok(kit.spread() > 0.25);
  tick(0.01);
  assert.equal(kit.spread(), 0.25);
});

test("V2 debug aim speed applies diagonally and zero restores stationary aim", () => {
  const g = game({ port: true });
  const p = g.player;
  g.key("KeyW");
  g.key("KeyD");
  g.input.rmb = true;
  for (const speed of [12, 0, 30]) {
    g.debug.update({ aimSpeed: speed }, g.applyDebug);
    const { x, y } = p;
    g.updatePlayer(0.05, x - 240, y - 180);
    assert.ok(Math.abs(Math.hypot(p.x - x, p.y - y) - speed * 0.05) < 1e-8);
    assert.equal(p.aiming, true);
  }
});

test("V2 aimed SMG rounds stay in the shot-time cone even after the player turns away", () => {
  const g = game({ port: true });
  const { input, player, loadout } = g;
  input.rmb = input.lmb = true;
  for (let i = 0; i < 24; i++) {
    const theta = i * 0.46;
    input.mouseBX = 240 + Math.cos(theta) * 100;
    input.mouseBY = 135 + Math.sin(theta) * 100;
    player.fireCd = 0;
    g.updatePlayer(0.05, player.x - 240, player.y - 135);
    const b = g.state.bullets.at(-1);
    const bound = loadout.spread() * Math.PI / 180;
    const inside = angle => Math.abs(Math.atan2(Math.sin(angle - theta), Math.cos(angle - theta))) <= bound + 1e-9;
    assert.ok(inside(b.drift.initial));
    assert.ok(inside(b.drift.initial + b.drift.maxAngle));
  }
  const last = g.state.bullets.at(-1);
  const heading = last.drift.initial + last.drift.maxAngle;
  input.rmb = input.lmb = false;
  g.updatePlayer(0.01, 0, 0);
  loadout.advance(last, 500, () => false);
  assert.ok(Math.abs(last.vy - 620 * Math.sin(heading)) < 1e-8);
});

test("V2 laser drop is independent, limited to one, expires and affects both guns", () => {
  const g = game({ port: true });
  const rolls = [0.35, 0.079];
  const kit = g.createLoadout(() => 0, () => rolls.shift() ?? 0);
  const { player, input } = g;
  kit.drop(player);
  assert.equal(kit.supplies.length, 1);
  for (let i = 0; i < 20; i++) kit.drop(player);
  assert.equal(kit.supplies.length, 7);
  kit.update(1, player, 100, () => false);
  assert.equal(kit.laser, false);
  kit.update(1, player, 100, () => true);
  assert.equal(kit.laser, true);
  assert.equal(kit.spread(), 4.8);
  assert.ok(Math.abs(kit.trajectory(0, 620).maxAngle + Math.PI / 25) < 1e-10);
  input.rmb = true;
  kit.tick(0.7, player, input);
  assert.equal(kit.spread(), 0.42);
  kit.select(1, player, input);
  kit.tick(0.85, player, input);
  assert.equal(kit.spread(), 0.18);
  const other = g.createLoadout(() => 1, () => 0);
  other.drop(player);
  other.update(45, player, 100, () => true);
  other.drop(player);
  assert.equal(other.supplies.length, 0);
  assert.equal(other.laser, false);
});

test("V2 normal reticle distances, sprint/roll/swap suppression and laser clipping", () => {
  const g = game({ port: true });
  const { player: p, loadout: kit } = g;
  const ctx = new Proxy({ translate(x) { this.end = x; } }, { get: (o, k) => o[k] ?? (() => {}) });
  const draw = () => {
    ctx.end = NaN;
    g.reticle(ctx, p, p.x, p.y, 2, kit, g.raycastToCovers);
    return ctx.end;
  };
  assert.equal(draw(), 110);
  p.sprinting = true;
  assert.ok(Number.isNaN(draw()));
  p.sprinting = false;
  p.rollT = 0.1;
  assert.ok(Number.isNaN(draw()));
  p.rollT = 0;
  g.key("Digit2");
  assert.ok(Number.isNaN(draw()));
  kit.tick(0.4, p, g.input);
  assert.equal(draw(), 85);
  g.input.rmb = true;
  kit.tick(0.45, p, g.input);
  assert.equal(draw(), 105);
  kit.supplies.push({ x: p.x, y: p.y, ttl: 45, kind: "LASER", amount: 1 });
  kit.update(0, p, 100, () => true);
  g.covers.push({ x: p.x + 40, y: p.y - 20, w: 20, h: 40 });
  assert.ok(draw() <= 40 && draw() > 38);
  g.restart();
  assert.equal(g.loadout.laser, false);
});

function portContact(dx, dy, settings = {}) {
  const g = game({ port: true, settings });
  g.state.enemies = [];
  Object.assign(g.player, { x: 1000, y: 1000, angle: 0 });
  const e = g.enemy();
  Object.assign(e, { x: 1000 + dx, y: 1000 + dy, angle: Math.atan2(-dy, -dx) });
  return { g, e };
}

test("V2 clear circle, 120 degree cone and exploration respect container occlusion", () => {
  const { g } = portContact(80, 0);
  const visible = (dx, dy) => g.isVisibleToPlayer(1000 + dx, 1000 + dy);
  assert.ok(visible(-32, 0) && !visible(-33, 0));
  assert.ok(visible(210, 0) && !visible(211, 0));
  assert.ok(visible(60, 100) && !visible(55, 100));
  g.covers.push({ x: 987, y: 990, w: 5, h: 20 });
  assert.equal(visible(-20, 0), false);
  g.updateExplored();
  assert.equal(g.isExploredAt(1340, 1000), true);
  assert.equal(g.isExploredAt(1370, 1000), false);
  assert.equal(g.isExploredAt(950, 1000), false);
  assert.equal(game().sight, null);
});

test("V2 offscreen guards approach, then prepare for 0.35 s in the inset screen", () => {
  const { g, e } = portContact(0, -225);
  e.recognition = 1;
  for (let i = 0; i < 30; i++) g.updateEnemies(0.05);
  assert.ok(e.y > 775 && e.y < 836);
  assert.equal(g.state.bullets.length, 0);
  assert.equal(g.sight.shots.size, 0);
  for (let i = 0; i < 10 && e.y < 836; i++) g.updateEnemies(0.05);
  assert.ok(e.y >= 836);
  for (let i = 0; i < 6; i++) g.updateEnemies(0.05);
  assert.equal(g.state.bullets.length, 0);
  g.updateEnemies(0.05);
  assert.equal(g.state.bullets.length, 1);
  assert.ok(g.sight.shots.has(e.id));
  e.y = 800;
  e.shootCd = 0;
  g.updateEnemies(0.05);
  assert.equal(g.state.bullets.length, 1);
  const b = g.state.bullets[0];
  const before = b.y;
  g.updateBullets(0.01);
  assert.ok(b.y > before);
});

test("V2 firing bounds use clamped camera coordinates and post-movement position", () => {
  // This camera-edge fixture needs dry ground at the northwest corner.
  const { g, e } = portContact(100, 0, { waterfront: false });
  e.recognition = 1;
  Object.assign(g.player, { x: 20, y: 20 });
  Object.assign(e, { x: 280, y: 20, angle: Math.PI });
  g.updateEnemies(0.35);
  assert.equal(g.state.bullets.length, 1);
  Object.assign(e, { x: 281, shootCd: 0 });
  g.updateEnemies(0.05);
  assert.equal(g.state.bullets.length, 1);
  Object.assign(e, { x: 120, y: 17, angle: Math.PI, knockT: 0.2, knockVX: 0, knockVY: -200 });
  g.updateEnemies(0.05);
  assert.ok(e.y < 16);
  assert.equal(g.state.bullets.length, 1);
  for (const [x, y] of [[15, 135], [465, 135], [240, 15], [240, 345]]) {
    assert.equal(g.sight.inside({ x, y }, 0, 0), false);
  }
});

test("V2 firing exposure stays at the muzzle area, fades, refreshes and clears on restart", () => {
  const { g, e } = portContact(-120, 0);
  e.recognition = 1;
  g.updateExplored();
  const tier = g.enemyShotTier(e.x, e.y);
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  g.updateEnemies(0.35);
  const first = g.sight.shots.get(e.id);
  assert.equal(g.enemyShotTier(e.x, e.y), tier);
  assert.ok(g.isVisibleToPlayer(first.x, first.y + 35));
  e.y += 40;
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  assert.ok(g.isVisibleToPlayer(first.x, first.y));
  g.sight.reveal(e);
  assert.equal(g.sight.shots.size, 1);
  assert.equal(g.isVisibleToPlayer(first.x, first.y), false);
  g.key("Escape");
  g.frame(50);
  assert.equal(g.sight.shots.get(e.id).age, 0);
  g.sight.tick(1.2);
  assert.equal(g.sight.exposure(e.x, e.y), 1);
  g.sight.tick(0.3);
  assert.ok(Math.abs(g.sight.exposure(e.x, e.y) - 0.5) < 1e-8);
  g.sight.tick(0.3);
  assert.equal(g.sight.shots.size, 0);
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  assert.ok(g.isExploredAt(first.x, first.y));
  g.sight.reveal(e);
  g.restart();
  assert.equal(g.sight.shots.size, 0);
});

test("V2 exposure cannot see through cover from either the player or the gunshot", () => {
  const { g, e } = portContact(-100, 0);
  e.recognition = 1;
  g.covers.push({ x: 895, y: 1008, w: 12, h: 4 });
  g.updateEnemies(0.35);
  assert.equal(g.state.bullets.length, 1);
  assert.equal(g.isVisibleToPlayer(900, 1020), false);
  g.covers.push({ x: 945, y: 985, w: 10, h: 30 });
  assert.equal(g.isVisibleToPlayer(900, 1000), false);
  e.shootCd = 0;
  g.updateEnemies(0.05);
  assert.equal(g.state.bullets.length, 1);
});

test("V2 aspect changes keep the round and update the real firing rectangle", () => {
  const { g, e } = portContact(0, -160);
  const tune = patch => g.debug.update(patch, g.applyDebug);
  const original = g.mission.safes;
  assert.deepEqual([...g.size], [480, 360]);
  assert.ok(g.inFireArea(e, 760, 820));
  tune({ ratio: "16:9" });
  assert.deepEqual([...g.size], [480, 270]);
  assert.equal(g.inFireArea(e, 760, 865), false);
  tune({ ratio: "1:1", width: 512 });
  assert.deepEqual([...g.size], [512, 512]);
  assert.equal(g.mission.safes, original);
  assert.equal(g.state.enemies[0], e);
  g.frame(16);
  g.restart();
  assert.deepEqual([...g.size], [512, 512]);
  const classic = game();
  assert.deepEqual([...classic.size], [480, 270]);
  assert.equal(classic.debug, undefined);
});

test("V2 optional circle intersects the screen and independent sight and firing ranges", () => {
  const { g, e } = portContact(180, 0);
  const tune = patch => g.debug.update(patch, g.applyDebug);
  const inside = () => g.inFireArea(e, 760, 820);
  assert.ok(inside());
  tune({ circle: true });
  assert.equal(inside(), false);
  for (const [dx, dy] of [[160, 0], [-160, 0], [0, 160], [0, -160], [96, 128]]) {
    Object.assign(e, { x: 1000 + dx, y: 1000 + dy });
    assert.ok(inside());
  }
  tune({ range: 120 });
  assert.equal(inside(), false);
  tune({ range: 260, sight: 140 });
  assert.equal(inside(), false);
  e.y = 1200;
  e.x = 1000;
  tune({ sight: 260, circle: false });
  assert.equal(inside(), false);
  tune({ screenOnly: false });
  assert.ok(inside());
});

test("V2 debug changes affect fog, live enemies, spawning and shot settings", () => {
  const { g, e } = portContact(100, 0);
  e.recognition = 1;
  const tune = patch => g.debug.update(patch, g.applyDebug);
  e.hp = 30;
  tune({ hp: 100, near: 70, readyTime: 0, limit: 0 });
  assert.equal(e.hp, 50);
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  tune({ fog: false });
  assert.equal(g.isVisibleToPlayer(e.x, e.y), true);
  tune({ fog: true, near: 120, rate: 4, damage: 23, spread: 0, radius: 55, hold: 0.5, fade: 0 });
  g.updateEnemies(0.01);
  assert.equal(g.state.bullets[0].damage, 23);
  assert.ok(Math.abs(g.state.bullets[0].vy) < 1e-9);
  assert.equal(e.shootCd, 0.25);
  assert.ok(g.sight.exposure(e.x, e.y + 50));
  g.sight.tick(0.5);
  assert.equal(g.sight.shots.size, 0);
  g.restart();
  assert.equal(g.state.enemies.length, 0);
  tune({ limit: 2, interval: 1, width: 999, far: 100, near: 250 });
  assert.equal(g.debug.settings.width, 720);
  assert.equal(g.debug.settings.far, 250);
  assert.equal(g.state.spawnT, 1);
  for (let i = 0; i < 5; i++) g.spawnEnemy();
  assert.equal(g.state.enemies.length, 2);
});

test("V2 soldier keeps a continuous rifle angle while stepping sideways and stops at rest", () => {
  const sandbox = { window: {}, document: { createElement: () => ({ getContext: () => ctx }) } };
  const angles = [];
  const ctx = new Proxy({ rotate: angle => angles.push(angle) }, {
    get: (obj, key) => obj[key] ?? (() => {}),
  });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-soldier.js"), "utf8"), sandbox);
  const soldier = sandbox.window.createPortSoldier();
  const guard = { angle: 0.37, shootT: 0, hitT: 0, knockT: 0 };
  const draw = () => {
    angles.length = 0;
    soldier.draw(ctx, guard, 30, 50);
    return angles.slice();
  };
  soldier.update(guard, 0, 3, 0.1);
  const [legs, torso] = draw();
  assert.ok(Math.abs(legs - Math.PI) < 1e-8);
  assert.equal(torso, guard.angle + Math.PI / 2);
  guard.angle += 0.02;
  assert.equal(draw()[1], guard.angle + Math.PI / 2);
  soldier.update(guard, 0, 0, 0.1);
  assert.deepEqual(draw(), [guard.angle + Math.PI / 2, guard.angle + Math.PI / 2]);
});

test("V2 fatal shots select four relative falls and leave one paused, expiring body", () => {
  for (const [i, direction] of ["front", "right", "back", "left"].entries()) {
    const { g, e } = portContact(60, 0);
    e.angle = 0.37;
    const a = e.angle + i * Math.PI / 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    g.state.bullets.push({ owner: "player", x: e.x - 12 * dx, y: e.y - 12 * dy,
      vx: 600 * dx, vy: 600 * dy, damage: 100, ttl: 1 });
    g.updateBullets(0.03);
    g.updateEnemies(0.01);
    const body = g.state.corpses.find(c => c.kind === "body");
    assert.equal(body.fall.direction, direction);
    assert.equal(g.state.enemies.length, 0);
    g.frame(50);
    const age = body.fall.age;
    assert.equal(age, 0.05);
    g.key("Escape");
    g.frame(100);
    assert.equal(body.fall.age, age);
    g.state.focused = true;
    for (let frame = 3; frame < 18; frame++) g.frame(frame * 50);
    assert.equal(body.fall.age, 0.65);
    assert.ok(body.fall.sprite);
    const sprite = body.fall.sprite;
    g.frame(900);
    assert.equal(body.fall.sprite, sprite);
    assert.equal(g.state.corpses.filter(c => c.kind === "body").length, 1);
    body.ttl = 0.01;
    g.frame(950);
    assert.ok(!g.state.corpses.includes(body));
  }
});

test("V2 takedown falls use attack direction and classic bodies retain their original renderer", () => {
  for (const port of [true, false]) {
    const g = game({ port });
    g.state.enemies = [];
    const e = g.enemy(12);
    e.angle = 0;
    g.input.mouseBX = g.size[0];
    g.key("KeyV");
    g.updatePlayer(0.6, 0, 0);
    g.updateEnemies(0.01);
    const body = g.state.corpses.find(c => c.kind === "body");
    assert.equal(body.fall?.direction, port ? "front" : undefined);
  }
});

test("V2 insertion freezes the simulation, supports pause and starts every new round", () => {
  const g = game({ port: true, intro: true });
  const { state, player, extractionView: view } = g;
  const enemies = JSON.stringify(state.enemies);
  const { x, y } = player;
  g.key("Digit2");
  g.key("KeyD");
  for (let i = 1; i <= 43; i++) g.frame(i * 50);
  assert.ok(view.arrival.walk > 0 && view.arrival.walk < 1);
  const step = view.arrival.walk;
  g.key("Escape");
  g.frame(2200);
  assert.equal(view.arrival.walk, step);
  state.focused = true;
  for (let i = 45; i <= 80; i++) g.frame(i * 50);
  assert.equal(state.time, 0);
  assert.equal(state.spawnT, 10);
  assert.equal(JSON.stringify(state.enemies), enemies);
  assert.deepEqual([player.x, player.y], [x, y]);
  assert.equal(g.loadout.switching, false);
  g.frame(4050);
  g.frame(4100);
  assert.equal(view.introducing, false);
  assert.ok(state.time > 0);
  state.gameOver = true;
  g.key("Enter");
  assert.ok(g.extractionView.introducing);
  g.key("Space");
  assert.equal(g.extractionView.introducing, false);
  assert.equal(player.rollT, 0);
  assert.equal(player.rollCd, 0);
});

test("V2 death freezes play, settles at 650 ms and holds the result for another 350 ms", () => {
  const g = game({ port: true });
  g.shot();
  g.frame(50);
  assert.equal(g.player.hp, 0);
  assert.equal(g.playerFall.direction, "front");
  const { report } = g.extractionView;
  g.key("Enter");
  assert.equal(g.state.gameOver, true);
  for (let i = 2; i <= 19; i++) g.frame(i * 50);
  assert.equal(g.playerFall.age, 0.65);
  assert.equal(g.extractionView.falling, true);
  assert.equal(g.state.time, 0.05);
  assert.equal(g.extractionView.report, report);
  g.frame(1000);
  assert.equal(g.extractionView.falling, false);
  g.key("Enter");
  assert.equal(g.playerFall, null);
  assert.ok(g.extractionView.introducing);
});

test("V2 equipment previews, rebounds, respects cover and hurts the thrower", () => {
  const { g, e } = portContact(45, 0);
  g.covers.push({ x: 1030, y: 960, w: 10, h: 80 });
  g.input.mouseBX = 300;
  g.input.mouseBY = 180;
  g.key("Digit3");
  assert.equal(g.tactics.held, "frag");
  assert.equal(g.tactics.count.frag, 2);
  g.release("Digit3");
  const f = g.tactics.flights[0];
  assert.equal(f.points.length, 3);
  assert.ok(f.x < 1028 && f.x > 1000);
  assert.equal(g.tactics.count.frag, 1);
  g.debug.update({ medHeal: 50 }, g.applyDebug);
  assert.equal(g.tactics.count.frag, 1);
  for (let i = 1; i <= 31; i++) g.frame(i * 50);
  assert.equal(g.player.hp, 100);
  g.frame(1600);
  g.frame(1650);
  assert.ok(g.player.hp < 100);
  assert.equal(e.hp, 60);
  assert.equal(g.tactics.flights.length, 0);
  g.restart();
  assert.equal(g.tactics.count.frag, 2);
});

test("V2 blast kills through the normal enemy removal path", () => {
  const { g, e } = portContact(100, 0, { dodgeFrag: false });
  g.input.mouseBX = 340;
  g.input.mouseBY = 180;
  e.shootCd = 20;
  g.key("Digit3");
  g.release("Digit3");
  for (let i = 1; i <= 36; i++) g.frame(i * 50);
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.state.corpses.filter(c => c.fall).length, 1);
  assert.equal(g.player.hp, 100);
  assert.ok(e.hp <= 0);
});

test("V2 smoke blinds both sides, permits bullets and clears without moving", () => {
  const { g, e } = portContact(140, 0);
  e.recognition = 1;
  e.shootCd = 20;
  g.input.mouseBX = 310;
  g.input.mouseBY = 180;
  g.key("Digit4");
  g.release("Digit4");
  for (let i = 1; i <= 24; i++) g.frame(i * 50);
  assert.equal(g.tactics.clouds[0].r, 55);
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  assert.equal(e.state, "alert");
  e.shootCd = 0;
  g.updateEnemies(0.4);
  assert.equal(g.state.bullets.length, 0);
  g.state.bullets.push({owner:"player",x:1000,y:1000,vx:620,vy:0,ttl:1,damage:10});
  g.updateBullets(0.3);
  assert.equal(e.hp, 50);
  g.state.enemies = [];
  for (let i = 25; i <= 172; i++) g.frame(i * 50);
  assert.equal(g.tactics.clouds.length, 0);
  assert.equal(g.isVisibleToPlayer(1140, 1000), true);
});

test("V2 treatment blocks fire, cancels on damage without spending a kit, and caps HP", () => {
  const g = game({ port: true });
  g.state.enemies = [];
  g.key("Digit5");
  assert.equal(g.tactics.healing, false);
  g.player.hp = 85;
  g.key("Digit5");
  g.input.lmb = true;
  g.frame(50);
  assert.equal(g.state.bullets.length, 0);
  g.input.lmb = false;
  g.shot();
  g.state.bullets[0].damage = 10;
  g.frame(100);
  assert.equal(g.tactics.healing, false);
  assert.equal(g.tactics.count.med, 2);
  g.key("Digit5");
  for (let i = 3; i <= 42; i++) g.frame(i * 50);
  assert.equal(g.player.hp, 100);
  assert.equal(g.tactics.count.med, 1);
  g.debug.update({medCount: 0, smokeCount: 4}, g.applyDebug);
  assert.equal(g.tactics.count.med, 0);
  assert.equal(g.tactics.count.smoke, 4);
  assert.equal(game().tactics, undefined);
});

test("V2 pausing cancels previews, freezes live fuses and restarting removes projectiles", () => {
  const { g } = portContact(110, 0);
  g.key("Digit3");
  g.key("Escape");
  g.release("Digit3");
  assert.equal(g.tactics.count.frag, 2);
  assert.equal(g.tactics.flights.length, 0);
  g.state.focused = true;
  g.key("Digit4");
  g.release("Digit4");
  g.frame(50);
  g.key("Escape");
  g.frame(100);
  assert.equal(g.tactics.flights[0].age, 0.05);
  g.restart();
  assert.equal(g.tactics.flights.length, 0);
  assert.equal(g.tactics.count.smoke, 2);
});

test("V2 boxes preserve full supplies, cap gains and stay spent across tuning", () => {
  const g = game({ port: true });
  const gun = g.loadout.active;
  for (const kind of ["ammoBoxes", "healthBoxes"]) {
    const item = g.props.items.find(i => i.kind === kind);
    g.player.x = item.x;
    g.player.y = item.y;
    g.key("KeyE");
    assert.equal(item.used, false);
    gun.reserve = 5;
    g.player.hp = 95;
    g.key("KeyE");
    assert.equal(item.used, true);
    g.key("KeyE");
    assert.equal(gun.reserve, kind === "ammoBoxes" ? 50 : 5);
    assert.equal(g.player.hp, kind === "ammoBoxes" ? 95 : 100);
    g.player.hp = 100;
  }
  g.debug.update({ depotAmmo: 0 }, g.applyDebug);
  assert.ok(!g.props.items.some(p => p.depot && p.kind === "ammoBoxes"));
  g.debug.update({ depotAmmo: 3 }, g.applyDebug);
  assert.ok(g.props.items.filter(p => p.depot && p.kind === "ammoBoxes").length >= 2);
  assert.equal(g.props.items[0].used, true);
});

test("V2 scans mark only remaining files and expire in play time", () => {
  const g = game({ port: true });
  const t = g.props.items.find(i => i.kind === "terminals");
  g.player.x = t.x;
  g.player.y = t.y;
  g.key("KeyE");
  assert.equal(t.used, true);
  const marks = () => {
    const circles = [];
    const noop = () => {};
    g.props.drawIntel(new Proxy({ arc: (...args) => circles.push(args) }, { get: (o, k) => o[k] ?? noop }), 1, 1);
    return circles;
  };
  assert.equal(marks().length, 5);
  g.mission.safes[0].collected = true;
  assert.equal(marks().length, 4);
  marks().forEach(([x, y, r], i) => {
    const s = g.mission.safes[i + 1];
    const d = Math.hypot(x - s.x, y - s.y);
    assert.ok(d > 0 && d <= r);
  });
  g.props.tick(45);
  assert.equal(marks().length, 0);
});

test("V2 bullets hit the nearest barrel, cover blocks shots and chain blasts", () => {
  const g = game({ port: true });
  const { x, y } = g.player;
  const [a, b, c] = g.props.items.filter(i => i.kind === "barrels");
  Object.assign(a, { x: x + 55, y });
  Object.assign(b, { x: x + 105, y });
  Object.assign(c, { x: x + 155, y });
  const shot = () => {
    g.state.bullets.push({ x, y, vx: 1200, vy: 0, ttl: 1, owner: "player", damage: 1 });
    g.updateBullets(0.1);
  };
  g.covers.push({ x: x + 30, y: y - 20, w: 5, h: 40 });
  shot();
  assert.equal(a.used, false);
  g.covers[0].x = x + 130;
  shot();
  assert.ok(a.used && b.used && !c.used);
  assert.equal(g.player.hp, 100 - Math.round(120 * (1 - (55 / 75) ** 2)));
  g.props.ignite(x + 110, y, 60);
  assert.equal(c.used, false);
  g.props.ignite(x + 160, y, 60);
  assert.equal(c.used, true);
});

function roleContact(role) {
  const g = game({ port: true });
  g.debug.update({
    regularWeight: 0, assaultWeight: 0, heavyWeight: 0, sniperWeight: 0,
    [role + "Weight"]: 100,
  }, g.applyDebug);
  g.state.enemies = [];
  Object.assign(g.player, { x: 1000, y: 1000, angle: 0 });
  const e = g.enemy(150);
  assert.equal(e.profile.role, role);
  return { g, e };
}

test("V2 specialist units use distinct approach distances, health and shooting profiles", () => {
  for (const [role, hp, speed, damage, rate, stop] of [
    ["assault", 45, 1.45, 9, 3, 45], ["heavy", 120, 0.65, 18, 1.6, 95],
  ]) {
    const { g, e } = roleContact(role);
    e.recognition = 1;
    assert.equal(e.hp, hp);
    g.updateEnemies(0.05);
    assert.equal(e.vx, -36 * speed);
    e.x = 1000 + stop;
    for (let i = 0; i < 6; i++) g.updateEnemies(0.05);
    assert.equal(e.x, 1000 + stop);
    assert.equal(g.state.bullets[0].damage, damage);
    assert.equal(e.shootCd, 1 / rate);
    assert.equal(g.state.bullets[0].owner, "enemy");
  }
});

test("V2 sniper resets aim behind cover, smoke and outside the screen, including follow-up shots", () => {
  const { g, e } = roleContact("sniper");
  // Isolate the full one-second scope warning from reacquisition time.
  g.debug.update({ gradualSight: false }, g.applyDebug);
  const advance = n => { for (let i = 0; i < n; i++) g.updateEnemies(0.05); };
  advance(15);
  assert.ok(e.aimProgress > 0.7 && e.aimProgress < 0.8);
  assert.equal(e.x, 1150);
  g.covers.push({ x: 1070, y: 980, w: 5, h: 40 });
  advance(1);
  assert.equal(e.aimProgress, 0);
  g.covers.length = 0;
  Object.assign(e, { angle: Math.PI, x: 1150, y: 1000 });
  advance(19);
  assert.equal(g.state.bullets.length, 0);
  advance(1);
  assert.equal(g.state.bullets[0].damage, 28);
  advance(25);
  assert.ok(e.aimProgress > 0);
  e.x = 1230;
  advance(1);
  assert.equal(e.aimProgress, 0);
  e.x = 1150;
  advance(15);
  const blocked = g.tactics.blocked;
  g.tactics.blocked = () => true;
  advance(1);
  assert.equal(e.aimProgress, 0);
  g.tactics.blocked = blocked;
  e.angle = Math.PI;
  advance(19);
  assert.equal(g.state.bullets.length, 1);
  advance(1);
  assert.equal(g.state.bullets.length, 2);
});

test("V2 F2 class tuning preserves health and cooldown fractions, weights only affect new enemies", () => {
  const { g, e } = roleContact("heavy");
  e.hp = 60;
  e.shootCd = 0.5;
  g.debug.update({ heavyHp: 250, heavyRate: 160, heavyWeight: 0 }, g.applyDebug);
  assert.equal(e.profile.role, "heavy");
  assert.equal(e.hp, 75);
  assert.equal(e.shootCd, 0.25);
  assert.equal(g.enemy().profile.role, "regular");
  g.debug.update({ sniperWeight: 1 }, g.applyDebug);
  g.restart();
  assert.ok(g.state.enemies.length >= 3);
  assert.ok(g.state.enemies.every(enemy => enemy.profile.role === "sniper"));
  assert.equal(game().enemy().profile, undefined);
});

test("V2 alert scales reinforcement pressure without starting the siege or filling the map instantly", () => {
  const g = game({ port: true });
  const a = g.alertness;
  g.state.spawnT = 2;
  const count = g.state.enemies.length;
  const sound = kind => g.emitSound(kind, g.player.x, g.player.y, 1, 400);
  for (const kind of ["enemy_gun", "enemy_foot", "reload", "knife_silent"]) sound(kind);
  assert.equal(a.score, 0);
  sound("gun");
  sound("blast");
  assert.equal(a.score, 18);
  sound("safe_pickup");
  assert.equal(a.level, 1);
  assert.equal(g.state.spawnT, 1.75);
  sound("blast");
  assert.equal(a.level, 2);
  assert.equal(a.interval, 3);
  for (let i = 0; i < 20; i++) sound("gun");
  assert.equal(a.score, 100);
  assert.equal(a.level, 3);
  assert.equal(a.limit, 11);
  assert.equal(a.interval, 2.5);
  assert.equal(g.state.spawnT, 1.25);
  assert.equal(g.state.enemies.length, count);
  assert.equal(g.siege, null);
  assert.equal(g.mission.extract, null);
  assert.equal(game().alertness, undefined);
});

test("V2 simultaneous detection counts once and re-arms only after breaking sight", () => {
  const { g, e } = portContact(100, 0);
  const second = g.enemy(130);
  e.recognition = second.recognition = .99;
  g.updateEnemies(0.05);
  assert.equal(g.alertness.score, 25.15);
  g.updateEnemies(0.05);
  assert.ok(e.aware > 3.7);
  g.covers.push({ x: 1040, y: 960, w: 10, h: 80 });
  g.updateEnemies(0.05);
  g.covers.length = 0;
  for (const guard of g.state.enemies) guard.angle = Math.PI;
  g.updateEnemies(0.05);
  assert.ok(g.alertness.score < 26);
  g.alertness.tick(4, false);
  g.alertness.tick(0.05, true);
  assert.equal(g.alertness.level, 2);
});

test("V2 quiet decay respects pause and F2 changes including a zero enemy limit", () => {
  const g = game({ port: true });
  const a = g.alertness;
  a.signal("spot");
  a.tick(8, false);
  assert.equal(a.score, 25);
  g.key("Escape");
  g.frame(50);
  assert.equal(a.score, 25);
  a.tick(0.5, false);
  assert.equal(a.score, 24);
  assert.equal(a.level, 0);
  g.debug.update({ alertStep: 10, alertFaster: 20, alertExtra: 2 }, g.applyDebug);
  assert.equal(a.level, 2);
  assert.equal(a.limit, 12);
  assert.equal(a.interval, 2.4);
  g.debug.update({ limit: 0 }, g.applyDebug);
  assert.equal(a.limit, 0);
  g.debug.update({ alertEnabled: false }, g.applyDebug);
  a.signal("blast");
  a.tick(2, true);
  assert.equal(a.score, 0);
  assert.equal(a.interval, 4);
});

test("V2 file pickup raises alert once and the final upload locks the original siege until restart", () => {
  const g = game({ port: true, settings: { mixedTasks: false } });
  const file = g.mission.safes[0];
  Object.assign(g.player, { x: file.x, y: file.y });
  g.key("KeyE");
  for (let i = 0; i < 105; i++) g.updatePlayer(0.05, 0, 0);
  assert.equal(g.alertness.score, 20);
  g.release("KeyE");
  finishUpload(g);
  g.alertness.tick(100, false);
  g.debug.update({ interval: 9, alertDecay: 10 }, g.applyDebug);
  assert.equal(g.alertness.level, 4);
  assert.equal(g.state.spawnT, 2);
  assert.equal(g.siege.limit, 12);
  g.restart();
  assert.equal(g.alertness.level, 0);
  assert.equal(g.state.spawnT, 9);
});

test("V2 independent attachment roll uses exact boundaries, no duplicates and respects visibility", () => {
  const g = game({ port: true });
  const rolls = [0, 0.08, 0.15, 0.22, 0.29, 0.35, 0.08];
  const kit = g.createLoadout(() => 0.9, () => rolls.shift());
  while (rolls.length) kit.drop(g.player);
  assert.deepEqual(Array.from(kit.supplies, i => i.kind), ["LASER", "SUPPRESSOR", "MAG", "GRIP", "OPTIC"]);
  kit.update(1, g.player, 100, () => false);
  assert.equal(kit.supplies.length, 5);
  assert.equal(kit.active.capacity, 30);
  kit.update(1, g.player, 100, () => true);
  assert.equal(kit.supplies.length, 0);
  assert.equal(kit.active.capacity, 45);
  assert.equal(kit.notices.length, 5);
});

function equipParts(g, ...kinds) {
  for (const kind of kinds) {
    g.loadout.supplies.push({ x: g.player.x, y: g.player.y, kind, ttl: 45, amount: 1 });
  }
  g.loadout.update(0, g.player, 100, () => true);
}

test("V2 expanded magazines consume reserves, keep loaded ammunition on F2 adjustments and reset", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  equipParts(g, "MAG");
  assert.deepEqual([smg.capacity, pistol.capacity, smg.ammo, pistol.ammo], [45, 15, 30, 10]);
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.deepEqual([smg.ammo, smg.reserve], [45, 105]);
  g.debug.update({ smgMag: 5, pistolMag: 8 }, g.applyDebug);
  assert.deepEqual([smg.capacity, smg.ammo, smg.reserve], [35, 45, 105]);
  g.key("Digit2");
  g.updatePlayer(0.5, 0, 0);
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.deepEqual([pistol.ammo, pistol.reserve], [18, 22]);
  g.restart();
  assert.deepEqual(Array.from(g.loadout.slots, gun => gun.capacity), [30, 10]);
});

test("V2 suppressed shots reduce noise and alert, leaving blasts and direct detection intact", () => {
  const g = game({ port: true });
  equipParts(g, "SUPPRESSOR");
  g.input.lmbPressed = true;
  g.updatePlayer(0.01, 0, 0);
  assert.equal(g.state.sounds.find(s => s.kind === "gun").radius, 176);
  assert.ok(Math.abs(g.alertness.score - 0.9) < 1e-9);
  assert.equal(g.loadout.shotVolume, 0.55);
  g.emitSound("blast", g.player.x, g.player.y, 1, 600);
  assert.ok(Math.abs(g.alertness.score - 15.9) < 1e-9);
  g.debug.update({ quietAlert: 100, quietRange: 50 }, g.applyDebug);
  g.input.lmbPressed = true;
  g.updatePlayer(0.2, 0, 0);
  assert.equal(g.state.sounds.at(-1).radius, 220);
  assert.ok(Math.abs(g.alertness.score - 15.9) < 1e-9);
  g.alertness.tick(0.05, true);
  assert.ok(g.alertness.score > 40);
});

test("V2 grip stacks with laser only on SMG and optic accelerates both guns without altering shots in flight", () => {
  const g = game({ port: true });
  const kit = g.createLoadout(() => 0, () => 1);
  for (const kind of ["LASER", "GRIP", "OPTIC"]) kit.supplies.push({ ...g.player, kind, ttl: 45 });
  kit.update(0, g.player, 100, () => true);
  const shot = kit.trajectory(0, 620);
  assert.ok(Math.abs(kit.spread() - 3.84) < 1e-9);
  g.input.rmb = true;
  kit.tick(0.49, g.player, g.input);
  assert.equal(kit.focus, 1);
  kit.select(1, g.player, g.input);
  kit.tick(0.4, g.player, g.input);
  assert.equal(kit.spread(), 4.8);
  kit.tick(0.315, g.player, g.input);
  assert.equal(kit.focus, 1);
  assert.equal(kit.trajectory(0, 620), null);
  assert.ok(Math.abs(shot.maxAngle + Math.PI / 25 * 0.65) < 1e-9);
});

test("V2 F2 isolates attachment types and changes ground lifetime for new drops", () => {
  const g = game({ port: true });
  g.debug.update({ laserDrop: 0, opticDrop: 100, magDrop: 0, suppressorDrop: 0, gripDrop: 0,
    attachmentLife: 10 }, g.applyDebug);
  g.loadout.drop(g.player);
  assert.equal(g.loadout.supplies[0].kind, "OPTIC");
  assert.equal(g.loadout.supplies[0].ttl, 10);
  g.loadout.update(10, g.player, 100, () => true);
  assert.equal(g.loadout.active.settle, 0.7);
});

test("V2 feather controls leave vision, cover, shot exposure and firing eligibility unchanged", () => {
  const { g, e } = portContact(-100, 0);
  g.covers.push({ x: 895, y: 1008, w: 12, h: 4 }, { x: 1050, y: 990, w: 5, h: 20 });
  g.sight.reveal(e);
  g.sight.tick(1.5);
  const shot = g.sight.shots.get(e.id);
  const { softVision, frontFeather, sideFeather, closeFeather, coverFeather, shotFeather } = g.debug.settings;
  assert.deepEqual([softVision, frontFeather, sideFeather, closeFeather, coverFeather, shotFeather],
    [true, 80, 15, 16, 3, 15]);
  const sample = () => [
    g.inFireArea(e, 760, 820),
    ...[[-32, 0], [-33, 0], [100, 0], [60, 100], [55, 100], [-100, -36], [-100, -37], [-100, 20]]
      .map(([x, y]) => g.isVisibleToPlayer(1000 + x, 1000 + y)),
  ];
  const expected = [true, true, false, false, true, false, true, false, false];
  assert.deepEqual(sample(), expected);
  for (const patch of [{ softVision: false }, { softVision: true, frontFeather: 250, sideFeather: 60,
    closeFeather: 100, coverFeather: 8, shotFeather: 100 }]) {
    g.debug.update(patch, g.applyDebug);
    assert.deepEqual(sample(), expected);
    assert.equal(g.sight.shots.get(e.id), shot);
    assert.equal(shot.age, 1.5);
    assert.ok(Math.abs(g.sight.exposure(e.x, e.y) - 0.5) < 1e-8);
  }
});

test("V2 districts preserve the full walking grid with narrow doors and dense lots", () => {
  const g = game({ port: true, keepMap: true });
  const first = g.world;
  assert.equal(first.zones.length, 6);
  assert.equal(first.buildings.length, 6);
  assert.equal(first.covers.filter(b => b.kind === "truck").length, 5);
  assert.equal(first.covers.filter(b => b.kind === "forklift").length, 4);
  g.debug.update({ doorWidth: 28, offices: 4, warehouses: 4, roadWidth: 96, trucks: 8,
    forklifts: 8, defenses: 12, stackDensity: 100 }, g.applyDebug);
  assert.equal(first, g.world);
  const arrangements = new Set();
  for (let i = 0; i < 8; i++) {
    g.restart();
    const { buildings, covers, zones, safeCandidates, playerSpawn, safes } = g.world;
    arrangements.add(zones.map(z => z.type).join());
    assert.equal(buildings.length, 9);
    for (const kind of ["truck", "forklift"]) assert.equal(covers.filter(b => b.kind === kind).length, 8);
    for (const type of ["warehouse", "office"]) {
      assert.ok(safes.some(p => safeCandidates.some(q => q.x === p.x && q.y === p.y && q.interior === type)));
    }
    for (const x of new Set(safeCandidates.map(p => p.x))) {
      assert.ok(g.patrolPathOpen(x, 150, { x, y: playerSpawn.y }));
    }
    for (const y of new Set(safeCandidates.map(p => p.y))) {
      assert.ok(g.patrolPathOpen(playerSpawn.x, y, { x: 1860, y }));
    }
    for (const b of buildings) {
      const [center] = b.waypoints;
      for (const door of b.doors) assert.ok(g.patrolPathOpen(center.x, center.y, door));
    }
  }
  assert.ok(arrangements.size > 1);
  g.debug.update({ districts: false }, g.applyDebug);
  g.restart();
  assert.equal(g.world.zones, undefined);
  assert.ok(g.covers.every(c => c.kind === "container"));
  assert.equal(g.mission.safes.length, 5);
});

test("V2 siege routes around office desks and through doorways in both directions", () => {
  const g = game({ port: true, settings: { mixedTasks: false }, keepMap: true });
  finishUpload(g);
  const room = g.world.buildings.find(b => b.type === "office");
  const start = { x: room.x + 45, y: room.y + 18 };
  const end = { x: room.x - 56, y: room.y + 80 };
  assert.equal(g.patrolPathOpen(start.x, start.y, end), false);
  for (const [a, b] of [[start, end], [end, start]]) {
    const enemy = { ...a, investigateX: b.x, investigateY: b.y, tacticSide: 1 };
    for (let i = 0; i < 300 && Math.hypot(enemy.x - b.x, enemy.y - b.y) > 10; i++) {
      const step = g.siege.search(enemy);
      const d = Math.hypot(step.x - enemy.x, step.y - enemy.y);
      assert.ok(d > 0);
      const scale = Math.min(1, 2 / d);
      Object.assign(enemy, g.moveCircleWithCovers(enemy.x, enemy.y, 5,
        (step.x - enemy.x) * scale, (step.y - enemy.y) * scale));
    }
    assert.ok(Math.hypot(enemy.x - b.x, enemy.y - b.y) <= 10);
  }
});

test("V2 walls and parked vehicles block vision and swept bullets", () => {
  const g = game({ port: true, keepMap: true });
  g.state.enemies = [];
  for (const kind of ["truck", "forklift", "wall", "rack"]) {
    const b = g.covers.find(c => c.kind === kind && c.w > c.h);
    const x = b.x + b.w / 2, y = b.y - 10;
    Object.assign(g.player, { x, y, angle: Math.PI / 2 });
    assert.equal(g.isVisibleToPlayer(x, y + b.h + 20), false);
    g.fireBullet("player", x, y, 0, 1, 0, 22);
    g.updateBullets(0.1);
    assert.equal(g.state.bullets.length, 0);
  }
});

function taskGame(kind, options = {}) {
  const settings = { paperWeight: 0, serverWeight: 0, driveWeight: 0, vaultWeight: 0, officerWeight: 0,
    [kind + "Weight"]: 100, ...options };
  return game({ port: true, keepMap: true, settings });
}

function visitTask(g, point) {
  Object.assign(g.player, { x: point.x, y: point.y });
  g.tasks.tick(0.05);
}

function holdTask(g, seconds) {
  g.key("KeyE");
  for (let i = 0; i < Math.round(seconds * 20); i++) g.updatePlayer(0.05, 0, 0);
  g.release("KeyE");
}

test("V2 paper collects immediately and server alarms only roll after a complete uninterrupted transfer", () => {
  const paper = taskGame("paper");
  visitTask(paper, paper.mission.safes[0]);
  paper.key("KeyE");
  paper.key("KeyE", true);
  assert.equal(paper.mission.collected, 1);
  assert.equal(paper.player.interactIdx, -1);
  const g = taskGame("server", { serverAlarm: 100 });
  const [s, second] = g.mission.safes;
  visitTask(g, s);
  holdTask(g, 7.95);
  assert.equal(g.mission.collected, 0);
  assert.equal(g.alertness.score, 0);
  assert.equal(g.player.interactT, 0);
  g.key("KeyE");
  g.player.x += 27;
  g.updatePlayer(0.05, 0, 0);
  assert.equal(g.player.interactIdx, -1);
  g.release("KeyE");
  visitTask(g, s);
  holdTask(g, 8);
  assert.equal(g.alertness.score, 45);
  assert.equal(g.mission.collected, 1);
  g.debug.update({ serverAlarm: 0, serverTime: 1, mixedTasks: false }, g.applyDebug);
  visitTask(g, second);
  holdTask(g, 1);
  assert.equal(g.alertness.score, 65);
  assert.equal(g.mission.collected, 2);
  g.restart();
  assert.ok(g.mission.safes.every(f => f.task === "drive"));
});

test("V2 vault keys remain reachable, distinct and paired even with closely spaced objectives", () => {
  const g = taskGame("vault", { cardDistance: 150, doorWidth: 28, offices: 4, warehouses: 4 });
  for (let i = 0; i < 12; i++) {
    for (const f of g.mission.safes) {
      assert.equal(f.task, "vault");
      assert.ok(Math.hypot(f.card.x - f.x, f.card.y - f.y) <= 150);
      assert.ok(g.patrolPathOpen(f.x, f.y, f.card));
      assert.ok(g.props.items.every(p => Math.hypot(p.x - f.card.x, p.y - f.card.y) > 36));
    }
    g.restart();
  }
  g.extractionView.skipIntro();
  g.state.focused = true;
  const [a, b] = g.mission.safes;
  visitTask(g, a);
  holdTask(g, 3);
  assert.equal(g.mission.collected, 0);
  assert.equal(a.visited, true);
  visitTask(g, b.card);
  visitTask(g, a);
  holdTask(g, 2);
  assert.equal(a.collected, false);
  visitTask(g, a.card);
  visitTask(g, a);
  holdTask(g, 2);
  assert.equal(a.collected, true);
  assert.equal(g.mission.collected, 1);
});

test("V2 designated officer tracks the patrol, grants intel once and can trigger final extraction", () => {
  const g = taskGame("officer", { hintDelay: 5 });
  const intel = g.tasks.intel;
  assert.ok(g.state.enemies.includes(intel.officer));
  assert.equal(g.mission.safes.filter(f => f.task === "officer").length, 1);
  for (const file of g.mission.safes) {
    if (file === intel) continue;
    visitTask(g, file);
    holdTask(g, 5);
  }
  assert.equal(g.mission.collected, 4);
  assert.equal(g.tasks.hint(), "");
  g.tasks.tick(5, false);
  assert.match(g.tasks.hint(), /军官情报/);
  g.state.enemies.find(e => e !== intel.officer).hp = 0;
  g.updateEnemies(0.01);
  assert.equal(g.siege, null);
  intel.officer.hp = 0;
  g.updateEnemies(0.01);
  assert.ok(g.siege && g.mission.extract.active);
  assert.equal(g.mission.collected, 5);
  assert.equal(g.tasks.hint(), "");
  g.updateEnemies(0.01);
  assert.equal(g.mission.collected, 5);
  const empty = taskGame("officer", { limit: 0 });
  assert.ok(empty.mission.safes.every(f => f.task === "drive"));
});

test("V2 random combinations finish all five tasks on district and container maps", () => {
  const g = game({ port: true, keepMap: true });
  const seen = new Set();
  for (let i = 0; i < 16; i++) {
    g.debug.update({ districts: i % 2 === 0 }, g.applyDebug);
    g.restart();
    g.extractionView.skipIntro();
    g.state.focused = true;
    const files = g.mission.safes;
    assert.ok(new Set(files.map(f => f.task)).size >= 3);
    for (const [index, f] of files.entries()) {
      seen.add(f.task);
      assert.equal(g.mission.extract, null);
      if (f.officer) {
        f.officer.hp = 0;
        g.updateEnemies(0.01);
      } else {
        if (f.card) visitTask(g, f.card);
        visitTask(g, f);
        holdTask(g, g.tasks.duration(f));
      }
      assert.equal(g.mission.collected, index + 1);
    }
    assert.equal(g.alertness.level, 4);
    assert.ok(g.mission.extract.active);
  }
  assert.equal(seen.size, 5);
});

test("V2 right-click toggles once through bubbling and cancels partial or complete focus", () => {
  const g = game({ port: true });
  assert.equal(g.debug.settings.aimMode, "单击切换");
  const click = () => { g.right("mousedown"); g.right("mouseup"); };
  click();
  g.updatePlayer(0.2, 0, 0);
  assert.ok(g.player.aiming && g.loadout.focus > 0 && g.loadout.focus < 1);
  click();
  assert.equal(g.loadout.focus, 0);
  assert.equal(g.player.aiming, false);
  g.right("mousedown");
  for (let i = 0; i < 20; i++) g.updatePlayer(0.05, 0, 0);
  g.right("mouseup", {});
  assert.ok(g.player.aiming);
  assert.equal(g.loadout.focus, 1);
  click();
  g.updatePlayer(0.05, 0, 0);
  assert.equal(g.player.aiming, false);
  assert.equal(g.loadout.focus, 0);
});

test("V2 aiming clears on pause, blur, restart and mode change, hold mode and classic release normally", () => {
  const g = game({ port: true });
  for (const stop of [() => g.key("Escape"), g.blur, () => g.debug.update({ aimMode: "按住瞄准" }, g.applyDebug),
    g.restart]) {
    g.right("mousedown");
    g.updatePlayer(0.1, 0, 0);
    assert.ok(g.player.aiming);
    stop();
    assert.ok(!g.input.rmb && !g.player.aiming && g.loadout.focus === 0);
    g.state.focused = true;
  }
  g.extractionView.skipIntro();
  for (const api of [g, game()]) {
    api.right("mousedown");
    api.updatePlayer(0.1, 0, 0);
    assert.ok(api.player.aiming);
    api.right("mouseup");
    api.updatePlayer(0.01, 0, 0);
    assert.equal(api.player.aiming, false);
  }
});

function hearingArcs(g) {
  const arcs = [];
  const noop = () => {};
  const ctx = { save: noop, restore: noop, translate: noop, beginPath: noop, stroke: noop,
    arc(x, y, r, start, end) { arcs.push({ x, y, r, start, end }); } };
  g.hearingHud.draw(ctx, g.player.x - 240, g.player.y - 180, 480, 360);
  return arcs;
}

test("V2 footsteps use actual patrol sounds behind the player without changing their AI volume", () => {
  const { g, e } = portContact(-90, 0);
  e.angle = Math.PI;
  g.updateEnemies(0.05);
  const foot = g.state.sounds.find(s => s.kind === "enemy_foot");
  assert.ok(foot);
  assert.equal(foot.volume, 0.18);
  assert.equal(foot.radius, 180);
  g.updateSounds(0.05);
  const arcs = hearingArcs(g);
  assert.equal(arcs.length, 2);
  assert.equal(arcs[0].r, 42);
  assert.ok(Math.abs((arcs[0].end - arcs[0].start) * 180 / Math.PI - 35) < 1e-8);
  assert.ok(Math.cos((arcs[0].start + arcs[0].end) / 2) < -0.99);
  g.player.angle = Math.PI;
  assert.equal(hearingArcs(g).length, 0);
  g.covers.push({ x: 945, y: 960, w: 5, h: 80 });
  assert.equal(hearingArcs(g).length, 2);
  g.covers.length = 0;
  g.debug.update({ hideVisibleFeet: false }, g.applyDebug);
  assert.equal(hearingArcs(g).length, 2);
  assert.equal(g.alertness.score, 0);
  assert.equal(g.state.heardPings.length, 0);
});

test("V2 hearing merges across the angle seam, hides visible steps separately and expires in game time", () => {
  const { g, e } = portContact(45, 0);
  g.covers.push({ x: 1060, y: 970, w: 5, h: 60 });
  const emit = (x, y, id) => g.emitSound("enemy_foot", 1000 + x, 1000 + y, 0.18, 180, id);
  emit(90, 0, "hidden");
  emit(45, 0, e.id);
  emit(-105, -1, "left");
  emit(-130, 2, "left2");
  g.updateSounds(0.05);
  assert.equal(hearingArcs(g).length, 3);
  g.updateSounds(0.5);
  emit(-39, 0, "left");
  g.updateSounds(0.01);
  assert.equal(hearingArcs(g).length, 5);
  g.key("Escape");
  g.frame(5000);
  assert.equal(hearingArcs(g).length, 5);
  g.updateSounds(0.3);
  assert.equal(hearingArcs(g).length, 3);
  g.updateSounds(0.5);
  assert.equal(hearingArcs(g).length, 0);
});

test("V2 four sound ranges reject distant sources and F2 controls do not alter AI hearing", () => {
  const g = game({ port: true });
  for (const [kind, range] of [["enemy_foot", 150], ["enemy_gun", 420], ["enemy_spot", 320], ["blast", 520]]) {
    g.emitSound(kind, g.player.x - range - 1, g.player.y, 1, 600);
    g.updateSounds(0.05);
    assert.equal(hearingArcs(g).length, 0);
    g.emitSound(kind, g.player.x - range, g.player.y, 1, 600);
    g.updateSounds(0.05);
    assert.equal(hearingArcs(g).length, 1);
    g.updateSounds(0.8);
  }
  g.debug.update({ cueRadius: 50, footRange: 220, cueLife: 0.4 }, g.applyDebug);
  g.emitSound("enemy_foot", g.player.x - 190, g.player.y, 0.18, 180);
  g.updateSounds(0.05);
  assert.equal(hearingArcs(g)[0].r, 50);
  g.debug.update({ hearingCues: false }, g.applyDebug);
  assert.equal(hearingArcs(g).length, 0);
  assert.equal(g.debug.settings.hearing, 340);
  const classic = game();
  classic.emitSound("foot", classic.player.x, classic.player.y, 0.22, 180);
  classic.updateSounds(0.05);
  assert.equal(classic.hearingHud, undefined);
  assert.equal(classic.state.heardPings.length, 1);
});

test("V2 own foot rings opt in, noise meter follows movement, shots and suppressor", () => {
  const g = game({ port: true });
  g.key("KeyD");
  g.updatePlayer(0.05, 0, 0);
  g.updateSounds(0.05);
  assert.equal(g.hearingHud.noise(), 0.3);
  assert.equal(hearingArcs(g).length, 0);
  g.debug.update({ selfFootRing: true }, g.applyDebug);
  g.key("ShiftLeft");
  g.updatePlayer(0.3, 0, 0);
  g.updateSounds(0.05);
  assert.equal(hearingArcs(g).length, 1);
  assert.equal(g.hearingHud.noise(), 0.6);
  g.input.rmb = true;
  g.updatePlayer(0.05, 0, 0);
  assert.equal(g.hearingHud.noise(), 0.1);
  g.release("KeyD");
  g.input.lmbPressed = true;
  g.updatePlayer(0.05, 0, 0);
  g.updateSounds(0.05);
  assert.equal(g.hearingHud.noise(), 1);
  g.updateSounds(1);
  assert.equal(g.hearingHud.noise(), 0);
  equipParts(g, "SUPPRESSOR");
  g.input.lmbPressed = true;
  g.updatePlayer(0.3, 0, 0);
  g.updateSounds(0.05);
  assert.equal(g.hearingHud.noise(), 0.4);
  g.restart();
  assert.equal(g.hearingHud.noise(), 0);
});

test("V2 call redirects guards and limits reinforcements to unseen positions outside the pad", () => {
  const g = game({ port: true, keepMap: true, settings: { mixedTasks: false } });
  finishUpload(g);
  const ex = g.mission.extract;
  assert.equal(ex.holdSeconds, 15);
  Object.assign(g.player, { x: ex.x, y: ex.y });
  g.frame(50);
  assert.equal(g.state.win, false);
  g.key("KeyE", true);
  assert.equal(ex.phase, "return");
  g.key("KeyE");
  assert.equal(ex.phase, "hold");
  assert.equal(g.siege.interval, 1.5);
  assert.equal(g.siege.limit, 16);
  assert.ok(g.state.enemies.every(e => e.investigateX === ex.x && e.investigateY === ex.y));
  const count = g.state.enemies.length;
  for (let i = 0; i < 12; i++) g.spawnEnemy();
  const wave = g.state.enemies.slice(count);
  assert.ok(wave.length >= 2);
  for (const e of wave) {
    const d = Math.hypot(e.x - ex.x, e.y - ex.y);
    assert.ok(d >= 300 && d <= 550);
    assert.equal(e.investigateX, ex.x);
    assert.equal(e.investigateY, ex.y);
  }
  assert.equal(g.siege.reinforcement(g.player, [], () => true), null);
});

test("V2 helicopter arrives outside the perimeter and requires boarding after landing", () => {
  const g = game({ port: true, settings: { mixedTasks: false } });
  g.debug.update({ holdSeconds: 3, landingSeconds: 1 }, g.applyDebug);
  finishUpload(g);
  const ex = g.mission.extract;
  g.state.enemies = [];
  Object.assign(g.player, { x: ex.x, y: ex.y });
  g.key("KeyE");
  g.release("KeyE");
  g.state.spawnT = 100;
  g.frame(50);
  const held = ex.held, left = ex.tLeft;
  g.player.x += 360;
  g.frame(100);
  assert.ok(ex.held > held);
  assert.ok(ex.tLeft < left);
  for (let i = 3; i <= 61; i++) g.frame(i * 50);
  assert.equal(ex.phase, "approach");
  for (let i = 62; i <= 81; i++) g.frame(i * 50);
  assert.equal(ex.phase, "landed");
  assert.equal(g.state.gameOver, false);
  g.player.x = ex.x;
  g.frame(4100);
  assert.ok(g.state.win && g.extractionView.flying);
});

test("V2 timeout and lethal shots prevent boarding during final approach", () => {
  for (const lethal of [true, false]) {
    const g = game({ port: true, settings: { mixedTasks: false } });
    finishUpload(g);
    const ex = g.mission.extract;
    Object.assign(g.player, { x: ex.x, y: ex.y });
    g.key("KeyE");
    g.siege.advance(ex, ex.holdSeconds);
    ex.approach = 0.99;
    if (lethal) g.shot();
    else ex.tLeft = 0.02;
    g.frame(50);
    assert.equal(g.state.win, false);
    assert.equal(g.extractionView.report.reason, lethal ? "行动中阵亡" : "撤离超时");
  }
});

function gunnerRound() {
  const g = game({ port: true, settings: { mixedTasks: false, fog: false } });
  finishUpload(g);
  const ex = g.mission.extract;
  Object.assign(g.player, { x: ex.x, y: ex.y });
  g.key("KeyE");
  g.release("KeyE");
  g.player.x += 45;
  g.state.spawnT = 100;
  g.state.enemies = [];
  const enemy = g.enemy(90);
  Object.assign(enemy, { hp: 120, shootCd: 100 });
  g.siege.advance(ex, ex.holdSeconds);
  return { g, ex, enemy };
}

test("V2 gunner fires real bursts only on final approach and stops at boarding", () => {
  const { g, ex, enemy } = gunnerRound();
  assert.equal(g.debug.settings.heliScale, 1.8);
  ex.approach = 0.5;
  g.frame(50);
  assert.equal(enemy.hp, 120);
  g.frame(100);
  assert.equal(enemy.hp, 102);
  g.key("Escape");
  g.frame(150);
  assert.equal(enemy.hp, 102);
  g.state.focused = true;
  for (let i = 4; i <= 24; i++) g.frame(i * 50);
  assert.equal(ex.phase, "landed");
  assert.equal(enemy.hp, 66);
  assert.equal(g.player.hp, 100);
  g.player.x = ex.x + 26;
  g.frame(1250);
  assert.equal(g.state.win, true);
  g.frame(1300);
  assert.equal(enemy.hp, 66);
});

test("V2 gunner respects cover, smoke, barrels, sight, range and live settings", () => {
  const { g, ex, enemy } = gunnerRound();
  g.siege.advance(ex, 3);
  const tune = patch => g.debug.update(patch, g.applyDebug);
  let time = 0;
  function noFire() {
    g.frame(time += 50);
    assert.equal(enemy.hp, 120);
  }
  g.covers.push({ x: ex.x + 25, y: ex.y - 50, w: 6, h: 100 });
  noFire();
  g.covers.pop();
  g.tactics.clouds.push({ x: ex.x + 25, y: ex.y + 10, r: 18, radius: 18, age: 1, life: 8,
    boundary: [{ x: ex.x + 50, y: ex.y + 10 }] });
  noFire();
  g.tactics.clouds.pop();
  g.props.items.push({ kind: "barrels", x: ex.x + 25, y: ex.y + 10, used: false });
  noFire();
  assert.equal(g.props.items.pop().used, false);
  tune({ gunnerEnabled: false });
  noFire();
  tune({ gunnerEnabled: true, gunnerRange: 60 });
  noFire();
  tune({ gunnerRange: 260, fog: true, near: 30, clear: 10 });
  g.player.angle = Math.PI;
  noFire();
  tune({ fog: false, gunnerDamage: 32 });
  g.frame(time += 50);
  assert.equal(enemy.hp, 88);
});

test("V2 gunner prioritizes the closest threat to the player and records one kill", () => {
  const { g, ex, enemy } = gunnerRound();
  const close = g.enemy(48);
  Object.assign(close, { hp: 10, shootCd: 100 });
  g.siege.advance(ex, 3);
  g.frame(50);
  assert.ok(close.hp <= 0);
  assert.equal(enemy.hp, 120);
  g.frame(100);
  assert.ok(!g.state.enemies.includes(close));
  g.player.x = ex.x;
  g.frame(150);
  assert.equal(g.extractionView.report.kills, 1);
});

test("V2 seed reproduces terrain and objective anchors across all road layouts", () => {
  const g = game({ port: true, keepMap: true });
  const snapshot = () => JSON.stringify([g.world.grounds, g.covers, g.world.zones, g.world.routes]);
  for (const [i, roadLayout] of ["十字", "T 型", "环形", "双主干道", "错位", "折线"].entries()) {
    const zoneCount = 4 + i % 3;
    g.debug.update({ roadLayout, zoneCount, mapSeed: 91 + i, doorWidth: 28, terrainDensity: 150,
      roadWidth: 96, stackOffset: 26, groupChance: 100, blockChance: 100 }, g.applyDebug);
    g.restart();
    const before = snapshot();
    g.restart();
    assert.equal(snapshot(), before);
    const w = g.world;
    assert.equal(w.zones.length, zoneCount);
    assert.equal(w.layout, roadLayout);
    const lanes = w.grounds.filter(b => b.kind.startsWith("lane_"));
    for (const b of w.covers) {
      if (b.roadblock) continue;
      assert.ok(lanes.every(r => b.x >= r.x + r.w || b.x + b.w <= r.x ||
        b.y >= r.y + r.h || b.y + b.h <= r.y));
    }
    assert.equal(w.routes.length, w.safes.length);
    for (const [i, routes] of w.routes.entries()) {
      assert.ok(routes.length >= 2);
      for (const path of routes) {
        assert.equal(path[0].x, w.safes[i].x);
        assert.equal(path[0].y, w.safes[i].y);
        assert.equal(path.at(-1), w.playerSpawn);
        for (let j = 1; j < path.length; j++) {
          assert.ok(g.patrolPathOpen(path[j - 1].x, path[j - 1].y, path[j]));
        }
      }
    }
  }
});

test("V2 container orientation and roadblocks obey the debug limits", () => {
  const g = game({ port: true, keepMap: true });
  for (const verticalChance of [0, 100]) {
    g.debug.update({ verticalChance, mapSeed: 18, groupChance: 0, stackDensity: 100,
      roadLayout: "双主干道", blockChance: verticalChance }, g.applyDebug);
    g.restart();
    const stacks = g.covers.filter(b => b.kind === "container");
    assert.ok(stacks.length >= 16);
    assert.ok(stacks.every(b => (b.h > b.w) === Boolean(verticalChance)));
    assert.equal(g.covers.some(b => b.roadblock), Boolean(verticalChance));
  }
});

test("V2 multi-room offices and warehouses keep every doorway and indoor waypoint connected", () => {
  const g = game({ port: true, keepMap: true });
  for (const [i, rackLayout] of ["混合", "横向", "纵向"].entries()) {
    const officeRooms = 4 + i;
    g.debug.update({ mapSeed: 18, officeRooms, rackLayout, doorWidth: 28, innerDoor: 20,
      loadingWidth: 80, dispatchRoom: i !== 1 }, g.applyDebug);
    g.restart();
    for (const b of g.world.buildings) {
      if (b.type === "office") assert.equal(b.sections.length, officeRooms);
      if (b.type === "warehouse") {
        assert.equal(b.doors.find(d => d.loading).width, 80);
        assert.equal(b.sections.some(s => s.kind === "dispatch"), i !== 1);
      }
      const [center, ...points] = b.waypoints;
      const pending = new Set([...points, ...b.doors, ...b.sections.map(s => s.entry).filter(Boolean)]);
      const queue = [center];
      for (const p of queue) {
        for (const q of pending) {
          if (!g.patrolPathOpen(p.x, p.y, q)) continue;
          queue.push(q);
          pending.delete(q);
        }
      }
      assert.equal(pending.size, 0, JSON.stringify([...pending]));
    }
  }
});

test("V2 roof fades along the entire loading doorway and stays open inside", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-districts.js"), "utf8"), sandbox);
  const room = game({ port: true, keepMap: true }).world.buildings.find(b => b.type === "warehouse");
  const door = room.doors.find(d => d.loading);
  const alpha = (dx, dy, fade = 24) => sandbox.window.portDistrictArt.opacity(room,
    { x: door.x + dx, y: door.y + 4 + dy }, 32, fade);
  assert.equal(alpha(0, 32), 1);
  assert.equal(alpha(0, 20), 0.5);
  assert.equal(alpha(30, 20), 0.5);
  assert.equal(alpha(0, 8), 0);
  assert.equal(alpha(0, 20, 0), 0);
  assert.equal(alpha(95, 4), 1);
  assert.equal(alpha(95, -45), 0);
});

test("V2 harbor keeps rolls and knockback on the quay and within the pier deck", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18, pierWidth: 32, pierLength: 108 } });
  const { piers, ships, cranes, shore } = g.world.harbor;
  assert.deepEqual([piers.length, ships.length, cranes.length], [3, 3, 3]);
  for (const r of [5, g.PLAYER_RADIUS]) {
    assert.equal(g.moveCircleWithCovers(50, 145, r, 0, -90).y, shore + r);
    for (const pier of piers) {
      const mid = pier.x + pier.w / 2;
      const tip = g.moveCircleWithCovers(mid, 145, r, 0, -165);
      assert.equal(tip.y, pier.y + r);
      for (const dir of [-1, 1]) {
        const edge = g.moveCircleWithCovers(mid, tip.y, r, dir * 65, 0);
        assert.equal(edge.x, mid + dir * (pier.w / 2 - r));
        assert.equal(g.moveCircleWithCovers(edge.x, edge.y, r, 0, 140).y, edge.y + 140);
      }
      assert.ok(g.patrolPathOpen(mid, 150, { x: mid, y: 46 }));
      assert.ok(!g.patrolPathOpen(mid - 90, 150, { x: mid, y: 46 }));
    }
  }
  assert.equal(g.covers.filter(b => b.kind === "crane").length, 3);
  assert.ok(g.patrolPathOpen(140, 150, { x: 1860, y: 150 }));
  const { x, y } = cranes[0];
  assert.ok(!g.patrolPathOpen(x, y - 38, { x, y: y + 38 }));
  const terrain = JSON.stringify(g.world.safes.map(s => [s.x, s.y]));
  g.debug.update({ waterfront: false }, g.applyDebug);
  g.restart();
  assert.equal(g.world.harbor, undefined);
  assert.equal(JSON.stringify(g.world.safes.map(s => [s.x, s.y])), terrain);
  assert.equal(g.moveCircleWithCovers(50, 145, 5, 0, -90).y, 55);
});

test("V2 siege can enter and leave the pier without crossing the sea", () => {
  const g = game({ port: true, keepMap: true, settings: { mixedTasks: false, mapSeed: 18 } });
  finishUpload(g);
  const pier = g.world.harbor.piers[0];
  const mid = pier.x + pier.w / 2;
  const tip = { x: mid, y: pier.y + 12 }, land = { x: mid - 120, y: 150 };
  for (const [start, goal] of [[land, tip], [tip, land]]) {
    const e = { ...start, investigateX: goal.x, investigateY: goal.y, tacticSide: 1 };
    for (let i = 0; i < 250 && Math.hypot(e.x - goal.x, e.y - goal.y) > 10; i++) {
      const next = g.siege.search(e);
      const factor = 2 / Math.max(2, Math.hypot(next.x - e.x, next.y - e.y));
      Object.assign(e, g.moveCircleWithCovers(e.x, e.y, 5, (next.x - e.x) * factor, (next.y - e.y) * factor));
      if (e.y < 125) assert.ok(Math.abs(e.x - mid) <= pier.w / 2 - 5);
    }
    assert.ok(Math.hypot(e.x - goal.x, e.y - goal.y) <= 10);
  }
});

test("V2 service sites keep configured counts, independent switches and clear mission lanes", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18 } });
  const kinds = ["tank", "hoist", "car", "transformer", "booth"];
  const amounts = () => kinds.map(kind => g.covers.filter(b => b.kind === kind).length);
  const layout = () => JSON.stringify(g.world.sites.filter(s => s.type !== "parking").map(s => [s.type, s.x, s.y]));
  const objectives = () => JSON.stringify(g.world.safes.map(s => [s.x, s.y]));
  const first = layout(), files = objectives();
  assert.deepEqual(amounts(), [4, 3, 8, 3, 2]);
  g.debug.update({ parkingCount: 0 }, g.applyDebug);
  assert.equal(g.world.sites.length, 5);
  g.restart();
  assert.equal(g.world.sites.length, 4);
  assert.equal(layout(), first);
  assert.equal(objectives(), files);
  assert.deepEqual(amounts(), [4, 3, 0, 3, 2]);
  for (const zoneCount of [4, 5, 6]) {
    g.debug.update({ parkingCount: 12, checkpointCount: 4, serviceCount: 4, powerCount: 4,
      roadWidth: 96, offices: 4, warehouses: 4, zoneCount, defenses: 12, mapSeed: zoneCount }, g.applyDebug);
    g.restart();
    assert.deepEqual(amounts(), [4, 4, 12, 4, 4]);
    for (const b of g.covers.filter(b => b.site)) {
      assert.ok(g.covers.every(o => b === o || o.x >= b.x + b.w || o.y >= b.y + b.h ||
        b.x >= o.x + o.w || b.y >= o.y + o.h));
    }
    for (const routes of g.world.routes) assert.ok(routes.length >= 2);
  }
});

test("V2 fixed tanks use the circular rim for movement, visibility and bullets", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18 } });
  const tank = g.covers.find(b => b.kind === "tank");
  g.covers.splice(0, g.covers.length, tank);
  g.state.enemies.length = 0;
  const { x, y, w } = tank;
  const r = g.PLAYER_RADIUS;
  const pos = g.moveCircleWithCovers(x - r - 2, y + w / 2, r, 4, 0);
  assert.equal(pos.x, x - r);
  assert.equal(g.moveCircleWithCovers(x - r, y, r, r, 0).x, x);
  assert.ok(g.patrolPathOpen(x - 3, y + 3, { x: x + 3, y: y - 3 }));
  assert.ok(!g.patrolPathOpen(x - 10, y + w / 2, { x: x + w + 10, y: y + w / 2 }));
  assert.equal(g.raycastToCovers(x - 10, y + 1, 1, 0, 12), 12);
  assert.ok(Math.abs(g.raycastToCovers(x - 10, y + w / 2, 1, 0, 12) - 9.35) < 0.001);
  for (const dy of [1, w / 2]) g.state.bullets.push({ owner: "player", x: x - 10, y: y + dy,
    vx: 1200, vy: 0, ttl: 1, damage: 1 });
  g.updateBullets(0.01);
  assert.equal(g.state.bullets.length, 1);
  assert.equal(g.state.bullets[0].y, y + 1);
  assert.ok(g.covers.includes(tank));
});

test("V2 low cover and wire stop movement but allow vision, with one damage reduction per round", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18 } });
  g.state.enemies = [];
  g.world.brush.length = 0;
  Object.assign(g.player, { x: 400, y: 400, angle: 0, invulnT: 0 });
  const samples = ["sandbags", "barrier", "cargo", "gate", "fence"].map(kind => g.covers.find(b => b.kind === kind));
  for (const b of samples) {
    assert.ok(b);
    g.covers.splice(0, g.covers.length, { ...b, x: 420, y: 380, w: 18, h: 40 });
    assert.equal(g.isVisibleToPlayer(460, 400), true);
    assert.equal(g.raycastToCovers(400, 400, 1, 0, 60), 60);
    assert.equal(g.patrolPathOpen(400, 400, { x: 460, y: 400 }), false);
    assert.ok(g.moveCircleWithCovers(413, 400, g.PLAYER_RADIUS, 4, 0).x < 415);
    const damage = b.kind === "fence" ? 20 : 10;
    g.fireBullet("player", 400, 400, 1, 0, 0, 20);
    for (let i = 0; i < 9; i++) g.updateBullets(0.01);
    assert.equal(g.state.bullets.pop().damage, damage);
    g.fireBullet("enemy", 460, 400, -1, 0, 0, 20);
    const before = g.player.hp;
    g.updateBullets(0.1);
    assert.equal(before - g.player.hp, damage);
  }
});

test("V2 foliage clips both sight directions by depth without blocking movement or fire", () => {
  const g = game({ port: true });
  g.world.brush.splice(0, g.world.brush.length, { x: 422, y: 372, w: 56, h: 56 });
  assert.equal(g.tactics.smokeLimit(400, 400, 1, 0, 100), 46);
  assert.ok(g.tactics.blocked(400, 400, 500, 400));
  assert.ok(g.tactics.blocked(500, 400, 400, 400));
  assert.ok(!g.tactics.blocked(400, 427, 500, 427));
  assert.ok(g.patrolPathOpen(400, 400, { x: 500, y: 400 }));
  g.fireBullet("player", 400, 400, 1, 0, 0, 20);
  g.updateBullets(0.15);
  assert.equal(g.state.bullets[0].damage, 20);
  g.debug.update({ brushDepth: 60 }, g.applyDebug);
  assert.ok(!g.tactics.blocked(400, 400, 500, 400));
});

test("V2 wood opens a sight and patrol path on the lethal hit and shields a second box from a blast", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18, woodHP: 40 } });
  assert.equal(g.world.brush.length, 12);
  assert.equal(g.covers.filter(b => b.kind === "fence").length, 8);
  const wood = g.covers.filter(b => b.kind === "wood");
  assert.equal(wood.length, 8);
  g.state.enemies = [];
  Object.assign(g.player, { x: 400, y: 400, angle: 0 });
  const b = { ...wood[0], x: 420, y: 384 };
  const open = () => g.patrolPathOpen(400, 400, { x: 490, y: 400 });
  g.covers.splice(0, g.covers.length, b);
  for (const hp of [20, 0]) {
    assert.ok(!open());
    assert.ok(!g.isVisibleToPlayer(490, 400));
    g.fireBullet("player", 400, 400, 1, 0, 0, 20);
    g.updateBullets(0.1);
    assert.equal(b.hp, hp);
    assert.equal(g.state.bullets.length, 0);
  }
  assert.ok(open());
  assert.ok(g.isVisibleToPlayer(490, 400));
  for (const x of [420, 480]) g.covers.push({ ...wood[1], x, y: 384 });
  g.tactics.blast(400, 400, 150, 120, [], () => {}, () => {});
  assert.equal(g.covers.length, 1);
  assert.equal(g.covers[0].hp, 40);
  assert.equal(g.covers[0].x, 480);
});

test("V2 storm defaults and visual controls do not rebuild the live map", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18 } });
  const w = g.world;
  assert.equal(g.debug.settings.weather, "雷暴");
  assert.equal(g.debug.settings.boltTime, .22);
  for (const weather of ["晴天", "阴天", "小雨", "大雨", "雷暴", "随机"]) {
    g.debug.update({ weather, boltMin: 29, boltMax: 12 }, g.applyDebug);
    assert.equal(g.debug.settings.weather, weather);
    assert.equal(g.debug.settings.boltMax, 29);
    assert.equal(g.world, w);
  }
});

test("V2 pad leaves all four approaches open and a late call can still land", () => {
  const g = game({ port: true, keepMap: true, settings: { mixedTasks: false, mapSeed: 18 } });
  const { x, y } = g.world.playerSpawn;
  const nearby = g.covers.filter(b => b.low && Math.hypot(b.x + b.w/2 - x, b.y + b.h/2 - y) < 80);
  for (const kind of ["sandbags", "barrier"]) assert.equal(nearby.filter(b => b.kind === kind).length, 2);
  for (const [dx, dy] of [[85,0], [-85,0], [0,85], [0,-85]]) {
    assert.ok(g.patrolPathOpen(x, y, { x: x + dx, y: y + dy }));
  }
  finishUpload(g);
  const ex = g.mission.extract;
  ex.tLeft = .05;
  Object.assign(g.player, { x, y });
  g.key("KeyE");
  assert.ok(ex.tLeft > ex.holdSeconds + g.debug.settings.landingSeconds);
});

test("V2 patrol posts respect quotas, leave the officer mobile and stay in their districts", () => {
  const g = taskGame("officer", { mapSeed: 18 });
  for (let i = 0; i < 8; i++) g.spawnEnemy();
  const units = g.state.enemies;
  const files = units.filter(e => e.duty.kind === "file");
  assert.equal(g.tasks.intel.officer.duty.kind, "area");
  assert.equal(units.filter(e => e.duty.kind === "post").length, 1);
  assert.equal(files.length, 2);
  assert.equal(new Set(files.map(e => e.duty.file)).size, 2);
  const walked = new Set();
  Object.assign(g.player, { x: 0, y: 2000 });
  g.debug.update({ sight: 50 }, g.applyDebug);
  for (let i = 0; i < 400; i++) {
    g.updateEnemies(.05);
    g.updateSounds(.05);
    for (const e of units) {
      const d = e.duty;
      if (d.kind === "area") {
        const z = d.zone;
        assert.ok(e.x >= z.x && e.x <= z.x + z.w && e.y >= z.y && e.y <= z.y + z.h);
        assert.ok(Math.hypot(e.x - d.home.x, e.y - d.home.y) <= 320.01);
      } else if (d.kind === "file") {
        const f = g.mission.safes[d.file - 1];
        assert.ok(!f.officer && Math.hypot(e.x - f.x, e.y - f.y) <= 60.01);
      }
      if (Math.hypot(e.x - d.home.x, e.y - d.home.y) > 10) walked.add(e);
    }
  }
  assert.equal(walked.size, units.length - 1);
  g.mission.safes[files[0].duty.file - 1].collected = true;
  g.updateEnemies(.05);
  assert.equal(files[0].duty.kind, "area");
  g.debug.update({ fixedGuards: 0, fileGuards: 0 }, g.applyDebug);
  g.restart();
  assert.ok(g.state.enemies.every(e => e.duty.kind === "area"));
});

test("V2 sentry scans in place, detects a side contact and returns to the same post", () => {
  const g = game({ port: true, settings: { mapSeed: 18 } });
  const e = g.state.enemies.find(a => a.duty.kind === "post");
  g.state.enemies = [e];
  g.world.brush.length = 0;
  const { x, y, angle } = e;
  const side = angle + Math.PI / 2;
  Object.assign(g.player, { x: x + Math.cos(side) * 80, y: y + Math.sin(side) * 80 });
  g.debug.update({ lookAngle: 0 }, g.applyDebug);
  for (let i = 0; i < 10; i++) g.updateEnemies(.05);
  assert.equal(e.state, "patrol");
  assert.equal(e.angle, angle);
  g.debug.update({ lookAngle: 55 }, g.applyDebug);
  for (let i = 0; i < 45 && e.state === "patrol"; i++) g.updateEnemies(.05);
  assert.equal(e.state, "engage");
  assert.equal(e.x, x);
  assert.equal(e.y, y);
  Object.assign(g.player, { x: 140, y: 1850 });
  e.x += 40;
  const last = e.lastSeen;
  const phases = new Set();
  let checked = 0;
  for (let i = 0; i < 700; i++) {
    g.updateEnemies(.05);
    g.updateSounds(.05);
    if (e.state === "patrol") break;
    assert.equal(e.investigateX, last.x);
    assert.equal(e.investigateY, last.y);
    phases.add(e.search.phase);
    checked = Math.max(checked, e.search.checked);
  }
  assert.deepEqual([...phases], ["approach", "inspect", "sweep"]);
  assert.equal(checked, 3);
  assert.equal(e.state, "patrol");
  for (let i = 0; i < 300 && Math.hypot(e.x - x, e.y - y) > 1; i++) g.updateEnemies(.05);
  g.updateEnemies(.05);
  assert.ok(Math.hypot(e.x - x, e.y - y) <= 1);
  assert.notEqual(e.angle, angle);
});

test("V2 suspicion and observation precede alarm, then the full first aim", () => {
  const { g, e } = portContact(100, 0, { detectNear: 1, detectFar: 1, stillGain: 100 });
  const advance = n => { for (let i = 0; i < n; i++) g.updateEnemies(.05); };
  assert.equal(g.debug.settings.gradualSight, true);
  const previous = [e.investigateX, e.investigateY];
  advance(4);
  assert.ok(e.recognizing && e.recognition < .35);
  advance(15);
  assert.ok(e.recognition > .9 && e.recognition < 1);
  assert.equal(e.x, 1100);
  assert.deepEqual([e.investigateX, e.investigateY], previous);
  assert.equal(g.alertness.score, 0);
  assert.equal(e.prepare, 0);
  advance(1);
  assert.equal(e.state, "engage");
  assert.equal(e.recognition, 1);
  assert.equal(g.alertness.level, 1);
  advance(6);
  assert.equal(g.state.bullets.length, 0);
  advance(1);
  assert.equal(g.state.bullets.length, 1);
});

test("V2 interrupted recognition decays, never tracks through cover or smoke and cannot bypass zero ready time", () => {
  const { g, e } = portContact(100, 0, { readyTime: 0, forgetTime: 1 });
  g.updateEnemies(.3);
  const progress = e.recognition;
  assert.ok(progress > .2 && progress < 1);
  g.covers.push({ x: 1040, y: 940, w: 10, h: 120 });
  g.player.y += 10;
  g.updateEnemies(.1);
  assert.ok(Math.abs(e.recognition - (progress - .1)) < 1e-8);
  assert.ok(!e.recognizing);
  g.covers.length = 0;
  e.angle = Math.PI;
  g.tactics.blocked = () => true;
  g.updateEnemies(.4);
  assert.equal(e.recognition, 0);
  assert.equal(g.alertness.score, 0);
  assert.equal(g.state.bullets.length, 0);
  g.tactics.blocked = () => false;
  e.angle = Math.PI;
  g.updateEnemies(.05);
  assert.ok(e.recognition < progress);
  g.debug.update({ gradualSight: false }, g.applyDebug);
  g.updateEnemies(.05);
  assert.equal(g.state.bullets.length, 1);
});

test("V2 recognition depends on range, movement, peripheral angle and elapsed time", () => {
  function progress(distance, stepping, sprinting, angle = 0, frames = 1) {
    const { g, e } = portContact(distance, 0);
    Object.assign(g.player, { stepping, sprinting });
    e.angle += angle;
    for (let i = 0; i < frames; i++) g.updateEnemies(.1 / frames);
    return e.recognition;
  }
  const walking = progress(100, true, false);
  assert.ok(walking > progress(100, false, false));
  assert.ok(walking < progress(100, true, true));
  assert.ok(walking > progress(230, true, false));
  assert.ok(walking > progress(100, true, false, 1));
  assert.equal(progress(100, true, false, Math.PI), 0);
  assert.ok(Math.abs(walking - progress(100, true, false, 0, 12)) < 1e-8);
});

test("V2 sound range uses gait at emission, high cover and live tuning without reacting to friendly steps", () => {
  function heard(d, stance = {}, barrier, patch = {}) {
    const { g, e } = portContact(d, 0, patch);
    e.angle = 0;
    Object.assign(g.player, stance);
    if (barrier) g.covers.push({ x: 1010, y: 950, w: 4, h: 100, seeThrough: barrier === "wire" });
    g.emitSound("enemy_foot", e.x, e.y, 1, 180, "ally");
    g.emitSound("foot", 1000, 1000, .22, 180);
    g.player.sprinting = g.player.aiming = false;
    g.updateEnemies(.05);
    return e.search?.origin.kind;
  }
  assert.equal(heard(48), "foot");
  assert.equal(heard(49), undefined);
  assert.equal(heard(14, { aiming: true }), "foot");
  assert.equal(heard(15, { aiming: true }), undefined);
  assert.equal(heard(110, { sprinting: true }), "foot");
  assert.equal(heard(111, { sprinting: true }), undefined);
  assert.equal(heard(40, {}, "high"), undefined);
  assert.equal(heard(40, {}, "wire"), "foot");
  assert.equal(heard(40, {}, "high", { soundBlock: 0 }), "foot");
  assert.equal(heard(40, {}, null, { walkHearing: 0 }), undefined);
});

test("V2 remote shots are investigated once through arrival and inspection even after the sound expires", () => {
  const { g, e } = portContact(220, 0, { sight: 50, soundStops: 0 });
  g.emitSound("gun", 1000, 1000, 1, 440);
  g.emitSound("reload", e.x, e.y, .45, 240);
  Object.assign(g.player, { x: 200, y: 200 });
  const advance = n => {
    for (let i = 0; i < n; i++) { g.updateEnemies(.05); g.updateSounds(.05); }
  };
  advance(1);
  assert.equal(e.search.phase, "listen");
  assert.equal(e.search.origin.kind, "gun");
  advance(10);
  assert.equal(e.search.phase, "approach");
  assert.ok(e.x < 1220);
  advance(60);
  assert.equal(e.state, "alert");
  assert.equal(e.investigateX, 1000);
  for (let i = 0; i < 200 && e.search.phase !== "inspect"; i++) advance(1);
  assert.equal(e.search.phase, "inspect");
  assert.ok(Math.abs(e.x - 1000) <= 2);
  const angle = e.angle;
  advance(10);
  assert.notEqual(e.angle, angle);
  advance(30);
  assert.equal(e.state, "patrol");
  assert.equal(g.state.bullets.length, 0);
});

test("V2 sound investigation routes through doors and yields to a confirmed sighting", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18, soundBlock: 0, sight: 50 } });
  const e = g.state.enemies[0];
  g.state.enemies = [e];
  const room = g.world.buildings.find(b => b.type === "office");
  const center = room.waypoints[0];
  Object.assign(e, { x: center.x + 80, y: room.y - 25 });
  Object.assign(g.player, { x: 140, y: 1850 });
  assert.ok(!g.patrolPathOpen(e.x, e.y, center));
  g.emitSound("gun", center.x, center.y, 1, 440);
  for (let i = 0; i < 360; i++) {
    g.updateEnemies(.05);
    g.updateSounds(.05);
    if (e.search?.phase === "inspect") break;
  }
  assert.ok(Math.hypot(e.x - center.x, e.y - center.y) <= 2);
  g.debug.update({ gradualSight: false }, g.applyDebug);
  Object.assign(g.player, { x: e.x + 20, y: e.y });
  e.angle = 0;
  g.updateEnemies(.05);
  assert.equal(e.search, null);
  assert.equal(e.state, "engage");
});

function coverContact(settings = {}) {
  const { g, e } = portContact(140, 0, { regularWeight: 100, assaultWeight: 0, sniperWeight: 0,
    heavyWeight: 0, ...settings });
  const box = { x: 1080, y: 1010, w: 40, h: 80, kind: "container" };
  g.covers.push(box);
  g.world.brush.length = 0;
  const tick = () => { g.updateEnemies(.05); g.updateSounds(.05); };
  function until(phase) {
    for (let n = 0; n < 180 && e.shelter?.phase !== phase; n++) tick();
    assert.equal(e.shelter?.phase, phase);
  }
  return { g, e, box, tick, until };
}

test("V2 guard physically hides, reacquires, fires the configured burst and returns", () => {
  const { g, e, until } = coverContact({ peekBurst: 2 });
  until("hide");
  assert.equal(g.state.bullets.length, 1);
  assert.ok(!g.isVisibleToPlayer(e.x, e.y));
  const home = e.shelter.hide;
  assert.ok(Math.hypot(e.x - home.x, e.y - home.y) < 1);
  until("peek");
  assert.equal(g.state.bullets.length, 1);
  until("fire");
  assert.ok(g.isVisibleToPlayer(e.x, e.y));
  assert.ok(e.recognition < 1);
  assert.equal(g.state.bullets.length, 1);
  until("retreat");
  assert.equal(g.state.bullets.length, 3);
  until("hide");
  assert.equal(g.state.bullets.length, 3);
  assert.ok(Math.hypot(e.x - home.x, e.y - home.y) < 1);
});

test("V2 occupation excludes another soldier until death, and damaged cover releases on destruction", () => {
  const { g, e, box, tick } = coverContact({ gradualSight: false });
  Object.assign(box, { kind: "wood", hp: 20, maxHp: 20 });
  const other = g.enemy(155);
  e.hasFired = other.hasFired = true;
  tick();
  assert.equal(e.shelter.box, box);
  assert.ok(!other.shelter);
  e.hp = 0;
  other.coverRetry = 0;
  tick();
  assert.equal(other.shelter.box, box);
  g.tactics.damageWood(box, 20);
  tick();
  assert.ok(!other.shelter);
});

test("V2 wire and inaccessible slots are rejected, low cover requires actual protection", () => {
  const { g, e, box, tick } = coverContact({ gradualSight: false, lowProtection: 0 });
  e.hasFired = true;
  Object.assign(box, { kind: "fence", seeThrough: true });
  tick();
  assert.ok(!e.shelter);
  Object.assign(box, { kind: "sandbags", low: true });
  e.coverRetry = 0;
  tick();
  assert.ok(!e.shelter);
  g.debug.update({ lowProtection: 50 }, g.applyDebug);
  g.covers.push({ kind: "fence", seeThrough: true, x: 1121, y: 1009, w: 180, h: 4 });
  e.coverRetry = 0;
  tick();
  assert.ok(!e.shelter);
  g.covers.pop();
  e.coverRetry = 0;
  tick();
  assert.equal(e.shelter.box, box);
  g.debug.update({ useCover: false }, g.applyDebug);
  tick();
  assert.ok(!e.shelter);
});

test("V2 incoming rounds force a retreat only along the travelled path", () => {
  const { g, e, tick, until } = coverContact();
  until("fire");
  g.state.bullets.length = 0;
  g.covers.push({ x: 1040, y: 980, w: 10, h: 12, kind: "wall" });
  const fire = () => {
    g.fireBullet("player", 1000, 986, 1, 0, 0, 20);
    g.updateBullets(.25);
  };
  fire();
  assert.ok(!e.underFire);
  g.covers.pop();
  fire();
  assert.ok(e.underFire > 0);
  tick();
  assert.equal(e.shelter.phase, "retreat");
  assert.equal(e.hp, 60);
});

test("V2 a hidden soldier remembers only the last position and resumes search if the lane is empty", () => {
  const { g, e, until, tick } = coverContact();
  until("hide");
  g.player.x = 450;
  tick();
  assert.equal(e.shelter.target.x, 1000);
  until("peek");
  for (let n = 0; n < 50 && e.shelter; n++) tick();
  assert.equal(e.state, "alert");
  assert.equal(e.investigateX, 1000);
  assert.equal(g.state.bullets.length, 1);
});

function squadContact(settings = {}) {
  const { g, e } = portContact(140, 0, {
    gradualSight: false, regularWeight: 100, assaultWeight: 0, sniperWeight: 0, heavyWeight: 0,
    ...settings,
  });
  g.world.brush.length = 0;
  const add = (dx, dy, role = "regular") => {
    const unit = g.enemy(dx);
    Object.assign(unit, { y: 1000 + dy, angle: Math.atan2(-dy, -dx) });
    unit.profile.role = role;
    return unit;
  };
  const advance = frames => {
    for (let i = 0; i < frames; i++) {
      g.updateEnemies(.05);
      g.updateSounds(.05);
    }
  };
  return { g, e, add, advance };
}

test("V2 squads relay only confirmed snapshots after a delay, with no blind fire or remote tracking", () => {
  const { g, e, add, advance } = squadContact({ intelLife: 2, readyTime: 0 });
  const ally = add(150, 120);
  const outside = add(650, 120);
  g.covers.push({ kind: "wall", x: 1060, y: 1030, w: 12, h: 160 });
  advance(1);
  assert.equal(e.state, "engage");
  assert.ok(!ally.order);
  g.player.x = 400;
  advance(7);
  assert.ok(!ally.order);
  advance(1);
  assert.equal(ally.order.info.x, 1000);
  assert.equal(ally.investigateX, 1000);
  assert.equal(ally.state, "alert");
  assert.ok(!outside.order);
  assert.ok(!g.state.bullets.some(b => b.srcId === ally.id));
  advance(35);
  assert.ok(!ally.order);
  assert.equal(ally.investigateX, 1000);
  assert.equal(ally.search.origin.x, 1000);
});

test("V2 heavy suppresses while two wings split, then team reforms after a casualty", () => {
  const { g, e, add, advance } = squadContact({ suppressShots: 2, suppressPause: 1.2 });
  e.profile.role = "heavy";
  const a = add(155, -32, "assault"), b = add(155, 32);
  advance(10);
  assert.equal(e.order.side, 0);
  assert.equal(a.order.side, -b.order.side);
  assert.ok(a.vy < 0 && b.vy > 0);
  assert.equal(a.order.id, b.order.id);
  advance(20);
  const rounds = () => g.state.bullets.filter(shot => shot.srcId === e.id).length;
  assert.ok(e.order.pause > 0);
  assert.equal(rounds(), 3);
  advance(10);
  assert.equal(rounds(), 3);
  e.hp = 0;
  advance(1);
  assert.equal(b.order.side, 0);
  assert.ok(a.order.side);
  g.debug.update({ squads: false }, g.applyDebug);
  advance(1);
  assert.ok(g.state.enemies.every(unit => !unit.order));
});

test("V2 newer personal observations override delayed radio, and a lone observer cannot form a squad", () => {
  const { g, e, add, advance } = squadContact();
  advance(10);
  assert.ok(!e.order);
  const ally = add(140, 30);
  advance(1);
  g.player.x = 970;
  advance(4);
  g.player.x = 320;
  advance(7);
  assert.equal(ally.order.info.x, 970);
  assert.equal(ally.investigateX, 970);
  assert.equal(e.order.info.x, 970);
});

test("V2 suspicion cannot broadcast and the F2 cap bounds each squad", () => {
  const { g, add, advance } = squadContact({ gradualSight: true, squadSize: 2 });
  add(140, -25);
  add(140, 25);
  advance(12);
  assert.ok(g.state.enemies.every(e => e.recognition < 1 && !e.order));
  advance(32);
  assert.equal(g.state.enemies.filter(e => e.order).length, 2);
});

test("V2 separated members drop their assignments despite individual sightings", () => {
  const { g, e, add, advance } = squadContact({ radioRange: 100, intelLife: 2 });
  const other = add(150, 35);
  advance(10);
  assert.equal(e.order.id, other.order.id);
  Object.assign(other, { x: 860, y: 1000, angle: 0 });
  other.profile.speed = 0;
  advance(45);
  assert.ok(!e.order && !other.order);
  assert.equal(other.state, "engage");
  assert.equal(g.siege, null);
});

test("V2 mission orders clear old flank assignments and queued reports", () => {
  const { g, e, add, advance } = squadContact({ mixedTasks: false });
  const other = add(145, 40);
  advance(18);
  assert.ok(e.order && other.order);
  const last = finishUpload(g);
  assert.ok(g.siege);
  assert.ok(!e.order && !other.order);
  Object.assign(g.player, { x: 140, y: 1850 });
  g.state.sounds = [];
  advance(12);
  assert.ok(!e.order && !other.order);
  assert.equal(other.investigateX, last.x);
});

test("V2 a landed grenade allows a delayed physical escape before detonation", () => {
  const { g, e } = portContact(100, 0, { regularWeight: 100, heavyWeight: 0, assaultWeight: 0, sniperWeight: 0 });
  g.input.mouseBX = 340;
  g.input.mouseBY = 180;
  e.shootCd = 20;
  g.key("Digit3");
  g.release("Digit3");
  const bomb = g.tactics.flights[0];
  for (let i = 1; i <= 36; i++) {
    g.frame(i * 50);
    if (i === 13) assert.ok(!e.dodge);
    if (i === 19) assert.equal(e.dodge.threat, bomb);
  }
  assert.ok(!e.dodge && e.hp > 0);
  assert.ok(Math.hypot(e.x - bomb.x, e.y - bomb.y) > 55);
  assert.equal(g.tactics.flights.length, 0);
});

test("V2 smoke and shielded frags do not interrupt a soldier, an exposed frag overrides cover", () => {
  const { g, e, until, tick } = coverContact({ gradualSight: false });
  until("hide");
  const b = { kind: "smoke", x: e.x - 40, y: e.y, age: 1, flight: .5 };
  g.tactics.flights.push(b);
  tick();
  assert.ok(!e.dodge);
  b.kind = "frag";
  tick();
  assert.ok(!e.dodge);
  b.x = e.x - 2;
  tick();
  assert.ok(e.dodge && !e.shelter);
  assert.ok(e.vx > 0);
});

test("V2 wounded guards use a reserved slot, then return to combat without repeated retreats", () => {
  const { g, e, tick, until } = coverContact({ gradualSight: false });
  e.hp = e.profile.hp * .25;
  tick();
  assert.ok(e.withdraw && e.shelter);
  until("hide");
  for (let i = 0; i < 20; i++) tick();
  assert.equal(e.shelter.phase, "hide");
  assert.equal(g.state.bullets.length, 0);
  until("fire");
  assert.ok(!e.withdraw && e.withdrew);
  assert.equal(e.hp, e.profile.hp * .25);
});

test("V2 finite magazines spend actual shots, pause reload for danger and never fire dry", () => {
  const { g, e, advance } = squadContact({ regularMag: 1, reserveMags: 1, enemyReload: .6,
    readyTime: 0, useCover: false, withdrawDistance: 20 });
  advance(2);
  assert.equal(g.state.bullets.length, 1);
  assert.equal(e.ammo.reload, .6);
  g.tactics.flights.push({ kind: "frag", x: e.x - 4, y: e.y, age: 1, flight: .5 });
  advance(3);
  assert.equal(e.ammo.reload, .6);
  g.tactics.flights.length = 0;
  e.angle = Math.PI;
  advance(10);
  assert.equal(g.state.bullets.length, 1);
  advance(60);
  assert.equal(g.state.bullets.length, 2);
  assert.equal(e.ammo.rounds + e.ammo.reserve, 0);
  g.debug.update({ enemyAmmo: false }, g.applyDebug);
  advance(2);
  assert.ok(!e.ammo && g.state.bullets.length > 2);
});

test("V2 partial reload in cover conserves remaining ammunition", () => {
  const { e, tick, until } = coverContact({ gradualSight: false, regularMag: 4, topOff: 75, reserveMags: 1 });
  until("hide");
  tick();
  assert.equal(e.ammo.rounds, 3);
  assert.ok(e.ammo.reload > 0);
  for (let i = 0; i < 37; i++) tick();
  assert.equal(e.ammo.rounds, 4);
  assert.equal(e.ammo.reserve, 3);
});

test("V2 an unseen hit supplies a retreat direction without identifying the shooter", () => {
  const { g, e, advance } = squadContact({ useCover: false });
  e.angle = 0;
  g.fireBullet("player", 1050, 1000, 1, 0, 0, 45);
  g.updateBullets(.25);
  advance(1);
  assert.ok(e.withdraw && e.x > 1140);
  assert.ok(!e.lastSeen && !e.order);
  assert.notEqual(e.withdraw.target.x, g.player.x);
  g.debug.update({ withdrawHp: 0 }, g.applyDebug);
  advance(1);
  assert.ok(!e.withdraw);
});

test("V2 supply drops use play time, announce an approximate outdoor location and respect budget", () => {
  const g = game({ port: true, keepMap: true, settings: {
    airFirstMin: 5, airFirstMax: 5, airMin: 10, airMax: 10, airLife: 15, airLimit: 2,
  } });
  const { props, player, world } = g;
  props.tick(4.99);
  g.key("Escape");
  g.frame(50);
  assert.equal(props.air, null);
  props.tick(.02);
  const first = props.air;
  assert.ok(first && !world.buildings.some(b => first.x > b.x && first.x < b.x + b.w &&
    first.y > b.y && first.y < b.y + b.h));
  const msg = g.radio.entries.find(e => e.channel === "supply");
  const [, x, y] = msg.message.match(/X (\d+) +Y (\d+)/);
  assert.ok(Math.hypot(first.x - x, first.y - y) <= 50.71);
  assert.equal(props.flight.phase, "flight");
  assert.ok(!props.items.includes(first));
  props.tick(3);
  assert.equal(props.flight.phase, "descent");
  g.debug.update({ airSwing: 10 }, g.applyDebug);
  assert.ok(!props.items.includes(first));
  props.tick(8);
  assert.equal(props.flight.phase, "landing");
  const home = { x: player.x, y: player.y };
  Object.assign(player, { x: first.x, y: first.y, hp: 35 });
  g.loadout.active.reserve = 0;
  assert.equal(props.use(), false);
  Object.assign(player, home);
  props.tick(1);
  assert.equal(props.flight, null);
  assert.equal(first.age, 0);
  assert.ok(props.items.includes(first));
  assert.match(g.radio.entries.at(-1).message, /已落地/);
  props.tick(11);
  assert.equal(props.air, first);
  props.tick(4);
  assert.ok(!props.items.includes(first));
  const next = props.air;
  assert.ok(next && next !== first);
  props.tick(12);
  Object.assign(player, { x: next.x, y: next.y, hp: 30 });
  g.loadout.active.reserve = 0;
  assert.ok(props.use());
  assert.ok(next.used);
  assert.match(g.radio.entries.at(-1).message, /回收/);
  props.tick(150);
  assert.equal(props.air, null);
  g.restart();
  assert.equal(g.radio.entries.length, 0);
  assert.equal(g.props.air, null);
});

test("V2 air support can be disabled live without removing ordinary items", () => {
  const g = game({ port: true, settings: { airEnabled: false } });
  const original = [...g.props.items];
  g.props.tick(300);
  assert.equal(g.props.air, null);
  g.debug.update({ airEnabled: true }, g.applyDebug);
  g.props.tick(151);
  assert.ok(g.props.air);
  g.debug.update({ airEnabled: false }, g.applyDebug);
  assert.equal(g.props.air, null);
  assert.equal(g.props.flight, null);
  assert.deepEqual([...g.props.items], original);
});

test("V2 radio and map share a fixed scan snapshot, with no live tracking", () => {
  const g = game({ port: true });
  const t = g.props.items.find(i => i.kind === "terminals");
  const officer = { x: 860, y: 750 };
  g.world.safes[0].officer = officer;
  Object.assign(g.player, { x: t.x, y: t.y });
  g.props.use();
  const message = g.radio.entries.at(-1);
  assert.equal(message.channel, "intel");
  const marks = [];
  const noop = () => {};
  const c = new Proxy({ arc: (x, y) => marks.push({ x, y }) }, { get: (o, k) => o[k] ?? noop });
  g.props.drawIntel(c, 1, 1);
  assert.ok(message.message.includes(g.radio.coords(marks[0])));
  officer.x += 400;
  g.props.drawIntel(c, 1, 1);
  assert.deepEqual(marks[0], marks[5]);
  g.radio.update(false, 1);
  g.radio.update(false, 1);
  assert.equal(g.radio.entries.filter(m => m.channel === "alert").length, 1);
});

test("V2 walking and sprinting produce two boot contacts per cycle without an extra wrap sound", () => {
  const g = game({ port: true });
  for (const stride of [28, 36]) {
    g.player.sprinting = stride === 36;
    g.updateStride(0, 0);
    const hits = [];
    for (let i = 1; i <= 100; i++) if (g.updateStride(stride / 100, 0)) hits.push(i);
    assert.equal(hits.length, 2);
    assert.ok(Math.abs(hits[0] - (stride === 36 ? 29 : 25)) <= 1);
    assert.equal(hits[1] - hits[0], 50);
  }
  g.player.rollT = .2;
  assert.ok(!g.updateStride(10, 0));
  const soldier = g.soldier, guard = { angle: 0 };
  const beats = Array.from({ length: 12 }, () => soldier.update(guard, 3, 0, .05));
  assert.equal(beats.filter(Boolean).length, 2);
  guard.knockT = .2;
  assert.equal(soldier.update(guard, 18, 0, .05), false);
});

test("V2 step clips follow the speaker's roof, rain, range, stereo side and cover", () => {
  const { player, debug } = game({ port: true });
  const sandbox = { window: {} }, calls = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-steps.js"), "utf8"), sandbox);
  const steps = sandbox.window.createPortSteps(() => {}, (name, x, y, opts) => calls.push({ name, ...opts }));
  const room = { x: player.x - 10, y: player.y - 10, w: 20, h: 20 };
  const step = (actor, rain, clear = true) => {
    calls.length = 0;
    steps.contact(actor, player, [room], rain, debug.settings, () => clear);
    return calls.map(c => c.name);
  };
  const enemy = { x: player.x + 75, y: player.y };
  assert.deepEqual(step(player, 1), ["concreteStep"]);
  assert.deepEqual(step(enemy, 0), ["concreteStep"]);
  assert.deepEqual(step(enemy, .3), ["concreteStep", "puddleStep"]);
  assert.deepEqual(step(enemy, 1), ["puddleStep"]);
  const first = calls[0].offset;
  step(enemy, 1);
  assert.notEqual(calls[0].offset, first);
  const right = calls[0];
  assert.ok(right.pan > 0);
  enemy.x = player.x - 75;
  step(enemy, 1, false);
  assert.ok(calls[0].pan < 0 && calls[0].base < right.base * .41);
  enemy.x = player.x + 150;
  assert.deepEqual(step(enemy, 1), []);
  debug.update({ indoorSteps: false, waterTake: "原版" }, () => {});
  assert.deepEqual(step(player, 1), ["waterStep"]);
});

test("V2 frag sounds follow successful priming and fuse expiry, not smoke or repeats", () => {
  const g = game({ port: true });
  const heard = [];
  g.audio.effects = { play: name => heard.push(name) };
  g.input.mouseBX = 360;
  g.input.mouseBY = 180;
  g.key("Digit3");
  g.key("Digit3", true);
  g.key("Digit3");
  assert.deepEqual(heard, ["pin"]);
  g.release("Digit3");
  for (let i = 1; i <= 45; i++) g.frame(i * 50);
  assert.deepEqual(heard, ["pin", "grenade"]);
  g.key("Digit4");
  g.release("Digit4");
  for (let i = 46; i <= 70; i++) g.frame(i * 50);
  assert.deepEqual(heard, ["pin", "grenade"]);
});

test("V2 empty action sounds once on the last round of either player gun", () => {
  for (const auto of [true, false]) {
    const g = game({ port: true });
    const heard = [];
    g.audio.effects = { play: name => heard.push(name) };
    if (!auto) {
      g.key("Digit2");
      g.updatePlayer(1, 0, 0);
    }
    const gun = g.loadout.active;
    assert.equal(gun.auto, auto);
    gun.ammo = 1;
    gun.reserve = 0;
    for (let i = 0; i < 3; i++) {
      g.input.lmbPressed = true;
      g.updatePlayer(.1, 0, 0);
    }
    assert.deepEqual(heard, ["empty"]);
  }
});

test("V2 metal impacts are directional, rate limited and ignore wood and walls", () => {
  const sandbox = { window: {} }, hits = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-effects.js"), "utf8"), sandbox);
  let time = 0;
  const effects = sandbox.window.createPortEffects(() => {}, (name,x,y,opts) => hits.push(opts), null, () => time);
  const hit = (kind, x) => effects.impact(kind, x, 0, {x:0,y:0}, {metalVolume:45});
  hit("wood", 10);
  hit("wall", 10);
  hit("truck", 500);
  hit("container", -90);
  hit("car", 50);
  time += .1;
  hit("tank", 150);
  assert.equal(hits.length, 2);
  assert.ok(hits[0].pan < 0 && hits[1].pan > 0);
});

test("V2 sneak reduces movement, hearing range and recognition until sprint", () => {
  const { g, e } = portContact(100, 0, { detectNear: 1, detectFar: 1, stillGain: 100 });
  g.key("KeyC");
  g.key("KeyC", true);
  g.key("KeyD");
  g.updatePlayer(.05, 760, 865);
  assert.equal(g.player.vx, 18);
  assert.equal(g.player.stamina, 100);
  assert.equal(g.state.sounds.at(-1).radius, 7);
  g.updateEnemies(.05);
  assert.ok(Math.abs(e.recognition - .03) < 1e-6);
  g.key("ShiftLeft");
  g.updatePlayer(.05, 760, 865);
  assert.equal(g.player.sneaking, false);
  assert.equal(g.player.vx, 70);
});

test("V2 contextual melee respects facing, awareness and walls without charging misses", () => {
  const { g, e } = portContact(14, 0);
  g.input.mouseBX = 0;
  g.key("KeyV");
  assert.equal(g.player.melee, null);
  e.angle = 0;
  e.aware = 1;
  g.key("KeyV");
  assert.equal(g.player.melee, null);
  e.aware = 0;
  g.covers.push({ x: 1006, y: 980, w: 2, h: 40 });
  g.input.mouseBX = g.size[0];
  for (const code of ["KeyV", "KeyQ"]) g.key(code);
  assert.equal(g.player.melee, null);
  assert.equal(g.player.stamina, 100);
  g.covers.length = 0;
  g.key("KeyV");
  const m = g.player.melee;
  assert.ok(m.grab && ["twist", "knife"].includes(m.kind));
  g.updatePlayer(.2, 760, 865);
  g.updateEnemies(.2);
  assert.equal(e.x, 1014);
  assert.ok(e.hp > 0);
  g.updatePlayer(m.duration - .2, 760, 865);
  assert.equal(e.hp, 0);
  assert.equal(g.state.sounds.at(-1).kind, "knife_silent");
  assert.equal(g.player.stamina, 100);
  g.updateEnemies(.01);
  assert.equal(g.state.corpses.filter(item => item.kind === "body").length, 1);
});

test("V2 frontal kick staggers only the target and allows follow-up fire", () => {
  const { g, e } = portContact(14, 0);
  g.input.mouseBX = g.size[0];
  const hp = e.hp;
  g.key("KeyV");
  assert.equal(g.player.melee.kind, "kick");
  assert.equal(g.player.stamina, 85);
  assert.equal(g.player.kickCd, 2);
  g.updatePlayer(.15, 760, 865);
  assert.equal(e.hp, hp - 5);
  for (let i = 0; i < 6; i++) {
    g.updateEnemies(.05);
    g.updatePlayer(.05, 760, 865);
  }
  assert.ok(Math.abs(e.x - 1060.2) < 1e-6);
  assert.ok(e.stagger > .75);
  assert.equal(g.state.bullets.length, 0);
  g.input.lmbPressed = true;
  g.updatePlayer(.01, 760, 865);
  assert.equal(g.state.bullets[0].owner, "player");
});

test("V2 kick stops at a wall and needs stamina", () => {
  const { g, e } = portContact(14, 0);
  g.input.mouseBX = g.size[0];
  g.player.stamina = 14;
  g.key("KeyQ");
  assert.equal(g.player.melee, null);
  g.player.stamina = 15;
  g.covers.push({ x: 1030, y: 980, w: 2, h: 40 });
  g.key("KeyQ");
  g.updatePlayer(.15, 760, 865);
  for (let i = 0; i < 6; i++) g.updateEnemies(.05);
  assert.ok(e.x <= 1025 && e.x > 1014 && e.stagger > 0);
});

test("V2 Q forces a kick behind an unaware guard and J/K are unbound", () => {
  const { g, e } = portContact(14, 0);
  e.angle = 0;
  g.input.mouseBX = g.size[0];
  for (const code of ["KeyJ", "KeyK"]) {
    g.key(code);
    assert.equal(g.player.melee, null);
  }
  g.key("KeyQ");
  assert.equal(g.player.melee.kind, "kick");
  assert.equal(g.player.stamina, 85);
  assert.equal(g.combat.events.some(event => event.kind === "toss"), false);
});

test("V2 rendering caps preserve the simulation clock and full resolution", () => {
  for (const [hz, limit] of [[60, 60], [120, 60], [144, 45], [120, 30]]) {
    const display = {};
    const g = game({ port: true, display, settings: { maxFps: limit, fps: true } });
    g.state.enemies = [];
    Object.assign(g.player, { x: 1000, y: 1000 });
    g.key("KeyD");
    for (let i = 0; i <= hz; i++) display.refresh(1000 * i / hz);
    assert.equal(display.frames, limit + 1);
    assert.equal(display.width, 3 * g.size[0]);
    assert.ok(display.minimap > 0 && display.minimap <= 16);
    assert.ok(display["status-ui"] > 0 && display["status-ui"] <= 11);
    assert.ok(Math.abs(g.state.time - 1) < 1e-8);
    assert.ok(Math.abs(g.player.x - 1039) < 1e-6);
  }
});

test("V2 idle rendering sleeps, redraws on demand and resumes without catching up", () => {
  const display = {};
  const g = game({ port: true, display });
  display.refresh(0);
  display.refresh(20);
  g.key("Escape");
  display.refresh(30);
  assert.equal(display.callbacks.length, 0);
  const paused = g.state.time;
  g.debug.update({ near: 155 }, g.applyDebug);
  display.refresh(1000);
  assert.equal(display.callbacks.length, 0);
  const rays = g.state.nearPts;
  g.debug.update({ fps: true }, g.applyDebug);
  display.refresh(1200);
  assert.equal(g.state.nearPts, rays);
  g.debug.update({ fov: 90 }, g.applyDebug);
  display.refresh(1250);
  assert.notEqual(g.state.nearPts, rays);
  g.right("mousedown");
  display.refresh(3000);
  assert.equal(g.state.time, paused);
  display.refresh(3020);
  assert.ok(Math.abs(g.state.time - paused - .02) < 1e-8);
  const frames = display.frames;
  display.hide(true);
  display.refresh(3040);
  assert.equal(display.frames, frames);
  assert.equal(display.callbacks.length, 0);
  display.hide(false);
  display.refresh(8000);
  assert.equal(display.callbacks.length, 0);
  assert.equal(g.state.focused, false);
});

test("V2 result animation completes before sleeping and Enter wakes the new round", () => {
  const display = {};
  const g = game({ port: true, display });
  display.refresh(0);
  g.shot();
  for (let i = 1; i <= 27; i++) display.refresh(i * 50);
  assert.equal(g.extractionView.settled, true);
  assert.equal(display.callbacks.length, 0);
  g.key("Enter");
  display.refresh(6000);
  assert.ok(g.extractionView.introducing);
  assert.equal(display.callbacks.length, 1);
});

test("V2 dry weather reuses a cleared texture until lightning or resize", () => {
  let now = 0;
  const ctx = new Proxy({}, { get: () => () => {} });
  const sandbox = { window: {}, performance: { now: () => now },
    document: { createElement: () => ({ getContext: () => ctx }) } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-weather.js"), "utf8"), sandbox);
  const weather = sandbox.window.createPortWeather();
  const settings = { weather: "晴天", rainAmount: 100, softFlash: true, boltTime: .22, boltLight: 100 };
  weather.reset({ covers: [] });
  weather.configure(480, 360, settings);
  const draw = () => weather.draw(0, 0, {}, [], [], new Float32Array(4));
  assert.equal(draw(), true);
  assert.equal(draw(), false);
  weather.strike();
  now = 100;
  assert.equal(draw(), true);
  now = 1000;
  assert.equal(draw(), true);
  assert.equal(draw(), false);
  weather.configure(600, 450, settings);
  assert.equal(draw(), true);
});

test("V2 player gun rates and damage apply per weapon without changing enemy shots", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  assert.deepEqual([smg.rate, smg.damage, pistol.rate, pistol.damage], [6, 22, 2, 22]);
  g.debug.update({ smgRate: 10, smgDamage: 31, pistolRate: 4, pistolDamage: 48 }, g.applyDebug);
  assert.deepEqual([g.debug.settings.rate, g.debug.settings.damage], [2, 14]);
  g.input.lmb = true;
  g.updatePlayer(.01, 0, 0);
  assert.equal(g.player.fireCd, .1);
  g.updatePlayer(.09, 0, 0);
  assert.equal(g.state.bullets.length, 1);
  g.updatePlayer(.01, 0, 0);
  assert.equal(g.state.bullets.length, 2);
  assert.equal(g.state.bullets[1].damage, 31);
  g.input.lmb = false;
  g.key("Digit2");
  g.updatePlayer(.4, 0, 0);
  g.input.lmbPressed = true;
  g.updatePlayer(.01, 0, 0);
  assert.equal(g.player.fireCd, .25);
  assert.equal(g.state.bullets.at(-1).damage, 48);
  g.debug.update({ pistolDamage: 12 }, g.applyDebug);
  assert.equal(g.state.bullets.at(-1).damage, 48);
  assert.equal(pistol.ammo, 9);
  assert.equal(smg.ammo, 28);
  g.input.lmbPressed = true;
  g.updatePlayer(.25, 0, 0);
  assert.equal(g.state.bullets.at(-1).damage, 12);
});

test("V2 stored gun settings retain exact intervals, enforce bounds and survive restart", () => {
  const g = game({ port: true, settings: {
    smgRate: 1000 / 123, smgDamage: 201, pistolRate: 0, pistolDamage: 0, fragRadius: 85,
  } });
  g.debug.update({ fps: true }, g.applyDebug);
  g.restart();
  const [smg, pistol] = g.loadout.slots;
  assert.equal(smg.rate, 1000 / 123);
  assert.deepEqual([smg.damage, pistol.rate, pistol.damage], [200, .5, 1]);
  assert.equal(g.debug.settings.fragRadius, 85);
  g.debug.update({ smgRate: 50, pistolRate: 50 }, g.applyDebug);
  assert.deepEqual([smg.rate, pistol.rate], [30, 15]);
});
