const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "../webapp/static/topdown.js"), "utf8");

function game({ villa = false, port = villa, deployment, keepMap = false, intro = false, settings = {}, display, allies = false, planning = false, hud = false } = {}) {
  const events = {};
  const noop = () => {};
  const ctx = new Proxy({
    getTransform: () => ({ a: 1 }),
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
  const panels = {};
  if (planning) {
    const surface = () => Object.assign(element(), {
      style: {}, setAttribute: noop, setPointerCapture: noop, querySelector: () => ({style:{}}),
      getBoundingClientRect: () => ({left:0,top:0,width:840,height:630}),
    });
    sandbox.document.createElement = surface;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-orders.js"), "utf8"), sandbox);
  }
  if (port) {
    sandbox.window.history = { state: deployment };
    sandbox.window.operationMap = "port";
    if (villa) {
      sandbox.window.operationMap = "villa";
      for (const module of ["summit", "villa", "guards", "vip", "transport", "wing", "airfield", "arrival", "charges", "landscape", "sled"]) {
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-" + module + ".js"), "utf8"), sandbox);
      }
    }
    if (allies) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-voices.js"), "utf8"), sandbox);
    if (allies) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-dialogue.js"), "utf8"), sandbox);
    if (allies) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-rescue.js"), "utf8"), sandbox);
    if (allies) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-retreat.js"), "utf8"), sandbox);
    if (allies) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-allies.js"), "utf8"), sandbox);
    const v2 = fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-v2.js"), "utf8");
    sandbox.document.querySelector = planning ? () => ({append(node) { panels[node.id] = node; }}) : element;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-weapon-catalog.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-debug.js"), "utf8"), sandbox);
    vm.runInNewContext(v2, sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-patrol.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-tactics.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-deployment.js"), "utf8"), sandbox);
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
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-loot.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-squad.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-extraction.js"), "utf8"), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-weapons.js"), "utf8"), sandbox);
  }
  if (display) {
    const callbacks = [];
    sandbox.window.requestAnimationFrame = fn => callbacks.push(fn);
    sandbox.window.createPortScene = () => ({
      presentArrival() { display.filmFrames=(display.filmFrames??0)+1; },
      build: noop, configure: noop, resetFog: noop, drawTrees: noop, recordExploration: display.recordExploration ?? noop, recordSharedTerrain: noop,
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
  const nodes = {};
  if (hud) {
    const get = sandbox.document.getElementById;
    function decorate(node) {
      node.children = [];
      node.style = {setProperty:noop};
      node.append = (...items) => {
        for (const item of items) {
          node.children.push(item);
          item.remove = () => node.children.splice(node.children.indexOf(item),1);
        }
      };
      Object.defineProperty(node,"textContent",{
        set(text) { this.text=text; this.children.length=0; },
        get() { return this.text || this.children.map(c=>c.textContent).join(""); },
      });
      return node;
    }
    const create = sandbox.document.createElement;
    sandbox.document.createElement = tag => decorate(create(tag));
    sandbox.document.getElementById = id => nodes[id] ??= Object.assign(decorate(get(id)), {
      setAttribute:noop, animate:noop, open:false, showModal(){this.open=true;}, close(){this.open=false;},
      getBoundingClientRect:()=>({left:20,top:-10,width:200,height:200}),
    });
    sandbox.document.body = element();
    const debugFactory = sandbox.window.createPortDebug;
    sandbox.window.createPortDebug = () => ({...debugFactory(),mount:noop});
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../webapp/static/topdown-hud.js"),"utf8"),sandbox);
  }
  // Expose closure state only inside this isolated test instance.
  vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, `
    globalThis.api = { hud, minimapCanvas, hurt, get rescue() { return rescue; }, get dialogue() { return dialogue; }, orders, orderDestination, get allies() { return allies; }, audio, soldier, updateStride, state, player, mission, get covers() { return covers; }, input, canvas, objectiveLines,
      reticle: window.drawPortReticle, createAirdrop: window.createPortAirdrop, raycastToCovers,
      debug, applyDebug, get size() { return [BASE_W, BASE_H]; }, inFireArea, drawEnemyVision, enemySenses,
      get sight() { return sight; }, isVisibleToPlayer, isExploredAt, updateExplored, enemyShotTier,
      updateSounds, get hearingHud() { return hearingHud; }, get alertness() { return alertness; }, get world() { return world; }, get tasks() { return tasks; }, get radio() { return radio; }, get props() { return props; }, get tactics() { return tactics; }, get combat() { return combat; },
      get playerFall() { return playerFall; }, get extractionView() { return extractionView; },
      get siege() { return siege; }, get loadout() { return loadout; }, get loot() { return loot; }, armory, lootPath, createLoadout: (random, parts = Math.random) => window.createPortLoadout(random, parts, debug.settings), fireBullet,
      roles, spawnEnemy, updateEnemies, updateBullets, updatePlayer, frame, emitSound, restart, moveCircleWithCovers, footContact,
      resolveVillaTarget, redeploy, airfield: window.villaAirfield, get vipTeam() { return vipTeam; },
      vipETA: window.villaVip?.remaining,
      PLAYER_RADIUS, patrolPathOpen, get patrolPlan() { return patrolPlan; }, get patrol() { return patrolPoints; } };
  })();`), sandbox);
  const api = sandbox.api;
  api.setEquipmentIcons = icons => { sandbox.window.portEquipmentArt = { icons }; };
  if (hud) api.nodes=nodes;
  if (planning) {
    sandbox.document.body = element();
    const map = panels["orders-map"];
    api.pick = dataset => panels["orders-side"].onclick({target:{closest:()=>({dataset})}});
    api.drag = (x,y,u=x,v=y,button=0) => {
      const send = (key,clientX,clientY) => map[key]({button,clientX,clientY,preventDefault:noop});
      send("onpointerdown",x,y);
      send("onpointerup",u,v);
    };
  }
  if (!keepMap) api.covers.length = 0;
  api.state.focused = true;
  if (!intro) api.extractionView?.skipIntro();
  if (!keepMap) api.state.spawnT = 10;
  api.release = code => events.keyup({ code });
  api.blur = events.blur;
  api.mouse = (button, type, target = api.canvas) => {
    let stopped = false;
    const event = { target, button, clientX: 300, clientY: 150,
      preventDefault: noop, stopPropagation() { stopped = true; } };
    api.canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 480, height: 360 });
    if (target === api.canvas) target[type](event);
    if (!stopped) events[type](event);
  };
  api.right = (type, target) => api.mouse(2, type, target);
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

test("V2 holds 12 shots per second across frame rates and resumes after reloading", () => {
  for (const fps of [30, 59, 60, 144]) {
    const g = game({ port: true });
    const gun = g.loadout.active;
    g.input.lmb = true;
    const tick = n => { for (let i = 0; i < n; i++) g.updatePlayer(1 / fps, 0, 0); };
    tick(2 * fps);
    assert.equal(gun.ammo, 6);
    tick(Math.floor(fps / 2));
    assert.equal(gun.ammo, 0);
    assert.ok(g.player.reloadPending);
    for (let i = 0; i < 1.3 * fps && g.player.reloadPending; i++) tick(1);
    assert.equal(gun.reserve, 90);
    assert.equal(gun.ammo, 29);
    g.input.lmb = false;
    tick(fps);
    assert.equal(gun.ammo, 29);
  }
});

test("V2 pistol accepts six clicks per second and buffers only the last 50 ms", () => {
  for (const fps of [30, 59, 60, 144]) {
    const g = game({ port: true });
    g.key("Digit2");
    g.updatePlayer(.4, 0, 0);
    g.input.lmb = true;
    for (let i = 0, clicks = 0; i < fps; i++) {
      if (i === Math.floor(clicks * fps / 6)) {
        g.input.lmbPressed = true;
        clicks++;
      }
      g.updatePlayer(1 / fps, 0, 0);
    }
    assert.equal(g.loadout.active.ammo, 4);
    assert.ok(g.state.bullets.every(b => b.damage === 16));
  }
  const g = game({ port: true });
  g.key("Digit2");
  g.updatePlayer(.4, 0, 0);
  const click = dt => { g.input.lmbPressed = true; g.updatePlayer(dt, 0, 0); };
  click(.01);
  click(.11);
  assert.equal(g.input.lmbPressed, false);
  click(.01);
  click(.01);
  assert.equal(g.input.lmbPressed, true);
  assert.equal(g.loadout.active.ammo, 9);
  g.updatePlayer(.04, 0, 0);
  g.updatePlayer(.3, 0, 0);
  assert.equal(g.loadout.active.ammo, 8);
  click(.01);
  click(.13);
  g.key("KeyR");
  g.updatePlayer(.05, 0, 0);
  assert.equal(g.input.lmbPressed, false);
  assert.equal(g.loadout.active.ammo, 7);
});

test("V2 sprint crosses half the map with one melee attack to spare", () => {
  const g = game({ port: true });
  Object.assign(g.player, { x: 350, y: 1000 });
  g.key("KeyD");
  g.key("ShiftLeft");
  for (let i = 0; i < 286; i++) g.updatePlayer(.05, 0, 0);
  assert.equal(g.player.x, 1351);
  assert.ok(g.player.stamina >= 15 && g.player.stamina < 18);
  while (g.player.sprinting && g.player.x < 1600) g.updatePlayer(.05, 0, 0);
  assert.ok(Math.abs(g.player.x - 350 - 7000 / 5.8) < 4);
  assert.equal(g.player.staminaExhaustT, 4);
  const classic = game();
  classic.key("KeyD");
  classic.key("ShiftLeft");
  classic.updatePlayer(1, 0, 0);
  assert.equal(classic.player.stamina, 87.5);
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
  g.updatePlayer(0.10, 0, 0);
  click();
  assert.equal(pistol.ammo, 9);
  g.updatePlayer(0.05, 0, 0);
  click();
  g.updatePlayer(1, 0, 0);
  assert.equal(pistol.ammo, 8);
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.deepEqual([smg.ammo, smg.reserve, pistol.ammo, pistol.reserve], [29, 118, 10, 118]);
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

test("V2 P6 auto pickup respects distance, cover, shared caliber, single use and health leftovers", () => {
  const g = game({ port: true });
  const rolls = [.22, .999];
  const kit = g.createLoadout(() => 0, () => rolls.shift() ?? .22);
  const player = { x: 0, y: 0, hp: 100 };
  const tick = (dt, clear = true) => kit.update(dt, player, 100, () => clear);
  kit.drop({ x:0, y:0, hp:0 });
  kit.supplies.push({ x:0, y:0, kind:"PST", caliber:"9mm", amount:6 });
  tick(1);
  assert.deepEqual(Array.from(kit.supplies, s => [s.kind, s.amount]), [["HP", 25], ["PST", 6]]);
  player.hp = 89;
  kit.slots[0].reserve = 115;
  assert.equal(kit.slots[1].reserve, 115);
  player.x = 15;
  tick(1);
  player.x = 14;
  tick(1, false);
  assert.equal(kit.notices.length, 0);
  tick(1);
  assert.deepEqual([player.hp, ...kit.slots.map(gun => gun.reserve)], [100, 120, 120]);
  assert.equal(kit.notices.length, 0);
  assert.deepEqual(Array.from(kit.supplies, s => s.amount), [14]);
  tick(3600);
  assert.deepEqual(Array.from(kit.supplies, s => s.amount), [14]);
  player.hp = 86;
  kit.slots[0].reserve = 105;
  tick(1);
  assert.deepEqual([player.hp, kit.slots[0].reserve], [100, 105]);
  assert.equal(kit.supplies.length, 0);
  for (let i = 0; i < 15; i++) kit.drop({ x:0, y:0, hp:0 });
  assert.equal(kit.supplies.length, 5);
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

test("V2 toss obeys cooldown", () => {
  const g = game({ port: true });
  g.state.enemies = [];
  g.key("KeyQ");
  assert.equal(g.combat.events.length, 0);
  g.key("KeyE");
  g.key("KeyE");
  assert.equal(g.combat.events.filter(e => e.kind === "toss").length, 1);
});

test("Holding F without a target only slows and protects the classic player", () => {
  for (const port of [true, false]) {
    const g = game({ port });
    g.state.enemies = [];
    Object.assign(g.player, { x: 1000, y: 1000 });
    g.input.mouseBX = 0;
    g.key("KeyD");
    g.key("KeyF");
    g.updatePlayer(.02, 1000 - g.size[0] / 2, 1000 - g.size[1] / 2);
    assert.equal(g.player.melee, null);
    assert.equal(g.player.stamina, 100);
    assert.equal(g.player.vx, port ? 39 : 39 * .75);
    for (const facing of [Math.PI, 0]) {
      g.player.angle = facing;
      g.shot();
      g.state.bullets.at(-1).damage = 20;
      g.updateBullets(.02);
    }
    assert.equal(g.player.hp, port ? 60 : 93);
    assert.equal(g.state.sounds.some(s => s.kind === "block"), !port);
    if (port) assert.ok(!g.combat.events.some(e => e.kind === "block"));
  }
});

test("V2 selector changes only SMG fire mode and remembers it through swaps", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  const panel = () => {
    const modes = [];
    g.loadout.drawPanel({ save() {}, restore() {}, fillRect() {},
      fillText(label) { if (label === "连发" || label === "单发") modes.push(label); } }, 0);
    return modes;
  };
  assert.deepEqual(panel(), ["连发", "单发"]);
  g.key("Digit1");
  g.key("Digit1", true);
  assert.deepEqual(panel(), ["单发", "单发"]);
  g.input.lmbPressed = g.input.lmb = true;
  for (let i = 0; i < 30; i++) g.updatePlayer(1 / 60, 0, 0);
  assert.equal(smg.ammo, 29);
  assert.ok(g.state.bullets[0].drift);
  assert.equal(g.state.bullets[0].damage, 12);
  g.input.lmbPressed = true;
  g.updatePlayer(.01, 0, 0);
  assert.equal(smg.ammo, 28);
  g.key("Digit2");
  g.key("Digit1");
  g.updatePlayer(.4, 0, 0);
  assert.equal(g.loadout.active, pistol);
  g.key("Digit2");
  g.key("Digit1");
  g.key("Digit1");
  g.updatePlayer(.55, 0, 0);
  assert.equal(g.loadout.active, smg);
  assert.deepEqual(panel(), ["单发", "单发"]);
  assert.equal(smg.ammo, 28);
  g.key("Digit1");
  for (let i = 0; i < 30; i++) g.updatePlayer(1 / 60, 0, 0);
  assert.equal(smg.ammo, 22);
  g.key("Digit1");
  g.restart();
  assert.deepEqual(panel(), ["连发", "单发"]);
});

test("V2 swaps allow movement but gate aim, reload and fire for both draw times", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  const before = g.player.x;
  g.key("Digit1");
  assert.equal(g.loadout.switching, false);
  assert.equal(smg.fullAuto, false);
  g.key("Digit1");
  assert.equal(smg.fullAuto, true);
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
  input.rmb = true;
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

test("V2 single fire narrows the SMG cone and drift, including with attachments", () => {
  const g = game({ port: true });
  const kit = g.createLoadout(() => 1);
  const { player, input } = g;
  const drift = () => kit.trajectory(0, 620).maxAngle * 180 / Math.PI;
  assert.equal(kit.spread(), 8);
  assert.equal(drift(), 12);
  kit.select(0, player, input);
  assert.equal(kit.spread(), 5);
  assert.equal(drift(), 4);
  input.rmb = true;
  kit.tick(.25, player, input);
  assert.equal(kit.focus, .5);
  kit.tick(.25, player, input);
  assert.equal(kit.spread(), .35);
  installParts(kit, "LASER", "GRIP", "OPTIC");
  assert.ok(Math.abs(kit.spread() - .245) < 1e-9);
  assert.equal(kit.active.settle, .35);
  kit.resetAim();
  assert.ok(Math.abs(kit.spread() - 2.4) < 1e-9);
  assert.ok(Math.abs(drift() - 1.56) < 1e-9);
  kit.select(0, player, input);
  assert.ok(Math.abs(kit.spread() - 3.84) < 1e-9);
  assert.ok(Math.abs(drift() - 4.68) < 1e-9);
});

test("V2 SMG bloom follows actual shots at different frame rates and recovers in simulation time", () => {
  for (const fps of [30, 59, 60, 144]) {
    const g = game({ port: true });
    const { player, input, loadout: kit } = g;
    input.rmb = true;
    input.mouseBX = g.size[0];
    const tick = dt => g.updatePlayer(dt, player.x - g.size[0] / 2, player.y - g.size[1] / 2);
    tick(.7);
    input.lmb = true;
    for (let i = 0; i < fps * 1.5; i++) {
      const n = 30 - kit.active.ammo;
      const bound = kit.spread();
      assert.ok(Math.abs(bound - Math.min(2, .6 + n * .1)) < 1e-9);
      tick(1 / fps);
      if (g.state.bullets.length > n) {
        const { initial, maxAngle } = g.state.bullets[n].drift;
        assert.ok(Math.abs(initial) <= bound * Math.PI / 180);
        assert.ok(Math.abs(initial + maxAngle) <= bound * Math.PI / 180);
      }
    }
    assert.equal(kit.spread(), 2);
    input.lmb = false;
    tick(.05);
    assert.equal(kit.spread(), 2);
    tick(.2);
    assert.ok(kit.spread() > .6 && kit.spread() < 2);
    tick(.3);
    assert.equal(kit.spread(), .6);
  }
});

test("V2 rapid single clicks have limited bloom and slow clicks recover fully", () => {
  const g = game({ port: true });
  const { input, loadout: kit } = g;
  g.key("Digit1");
  input.rmb = true;
  g.updatePlayer(.5, 0, 0);
  for (let i = 0; i < 15; i++) {
    input.lmbPressed = true;
    g.updatePlayer(.1, 0, 0);
    assert.ok(Math.abs(kit.spread() - (.35 + Math.min(.35, (i + 1) * .03))) < 1e-9);
  }
  assert.equal(kit.active.ammo, 15);
  g.updatePlayer(.25, 0, 0);
  assert.equal(kit.spread(), .35);
  for (let i = 0; i < 4; i++) {
    input.lmbPressed = true;
    g.updatePlayer(.01, 0, 0);
    g.updatePlayer(.19, 0, 0);
    assert.equal(kit.spread(), .35);
  }
  g.key("Digit2");
  g.updatePlayer(.9, 0, 0);
  input.lmbPressed = true;
  g.updatePlayer(.01, 0, 0);
  assert.equal(kit.spread(), .25);
});

test("V2 SMG mode and F2 changes preserve burst history and projectiles in flight", () => {
  const g = game({ port: true });
  const kit = g.loadout;
  g.input.rmb = true;
  g.updatePlayer(.7, 0, 0);
  g.input.lmb = true;
  for (let i = 0; i < 10; i++) g.updatePlayer(1 / 12, 0, 0);
  g.input.lmb = false;
  const shot = g.state.bullets.at(-1).drift;
  const original = { ...shot };
  g.key("Digit1");
  assert.ok(Math.abs(kit.spread() - 1.35) < 1e-9);
  g.debug.update({ smgSingleHip: 6, smgSingleAim: .28, smgSingleSettle: .4, smgSingleDrift: 2,
    smgRecoveryRate: 5, smgRecoveryDelay: .1, smgSingleBloom: .05, smgSingleLimit: .05 }, g.applyDebug);
  assert.ok(Math.abs(kit.spread() - 1.28) < 1e-9);
  g.updatePlayer(.5, 0, 0);
  assert.equal(kit.spread(), .28);
  assert.equal(kit.active.settle, .4);
  g.input.lmbPressed = true;
  g.updatePlayer(.01, 0, 0);
  assert.ok(Math.abs(kit.spread() - .33) < 1e-9);
  assert.deepEqual({ ...shot }, original);
  g.input.rmb = false;
  g.updatePlayer(.3, 0, 0);
  assert.equal(kit.spread(), 6);
  assert.equal(kit.active.drift, 2);
});

test("V2 SMG reticle follows the current half-angle when settled, firing and sliding", () => {
  const g = game({ port: true });
  const { player, loadout: kit, input } = g;
  const ctx = new Proxy({}, { get: () => () => {} });
  function check(expected) {
    const angles = [];
    g.reticle(ctx, player, 0, 0, 3, kit, (x, y, dx, dy, reach) => {
      angles.push(Math.atan2(dy, dx) * 180 / Math.PI);
      return reach;
    });
    assert.equal(angles.length, player.aiming ? 3 : 2);
    assert.ok(Math.abs(angles.at(-2) + expected) < 1e-9);
    assert.ok(Math.abs(angles.at(-1) - expected) < 1e-9);
  }
  player.angle = 0;
  check(8);
  input.rmb = true;
  kit.tick(.7, player, input);
  check(.6);
  kit.recordShot();
  check(.7);
  g.key("Digit1");
  kit.tick(.5, player, input);
  check(.35);
  input.rmb = false;
  kit.tick(.01, player, input);
  player.dodge = { slide: true };
  check(5 * 1.35);
});

test("V2 aimed SMG rounds stay in the shot-time cone even after the player turns away", () => {
  const g = game({ port: true });
  const { input, player, loadout } = g;
  // Capture the cone after aim settles this frame, before the shot adds bloom.
  let bound;
  const trajectory = loadout.trajectory;
  loadout.trajectory = (...args) => {
    bound = loadout.spread() * Math.PI / 180;
    return trajectory(...args);
  };
  input.rmb = input.lmb = true;
  for (let i = 0; i < 24; i++) {
    const theta = i * 0.46;
    input.mouseBX = 240 + Math.cos(theta) * 100;
    input.mouseBY = 135 + Math.sin(theta) * 100;
    player.fireCd = 0;
    g.updatePlayer(0.05, player.x - 240, player.y - 135);
    const b = g.state.bullets.at(-1);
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

test("V2 P6 laser requires an explicit exchange and affects only the equipped gun", () => {
  const g = game({ port: true });
  const kit = g.createLoadout(() => 0);
  const { player, input } = g;
  kit.supplies.push({ ...player, kind:"LASER" });
  kit.update(1, player, 100, () => true);
  assert.equal(kit.laser, false);
  assert.ok(kit.exchangePart(kit.supplies[0]));
  assert.equal(kit.spread(), 4.8);
  assert.ok(Math.abs(kit.trajectory(0, 620).maxAngle + Math.PI / 25) < 1e-10);
  input.rmb = true;
  kit.tick(0.7, player, input);
  assert.equal(kit.spread(), 0.42);
  kit.select(1, player, input);
  kit.tick(0.85, player, input);
  assert.equal(kit.laser, false);
  assert.equal(kit.spread(), 0.25);
  installParts(kit, "LASER");
  assert.equal(kit.spread(), 0.18);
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
  installParts(kit, "LASER");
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
  assert.ok(visible(260, 0) && !visible(261, 0));
  assert.ok(visible(60, 100) && !visible(55, 100));
  g.covers.push({ x: 987, y: 990, w: 5, h: 20 });
  assert.equal(visible(-20, 0), false);
  g.updateExplored();
  assert.equal(g.isExploredAt(1340, 1000), true);
  assert.equal(g.isExploredAt(1370, 1000), false);
  assert.equal(g.isExploredAt(950, 1000), false);
  assert.equal(game().sight, null);
});

test("V2 F2 upgrades saved patrol defaults while keeping custom settings", () => {
  const settings = { ratio: "4:3", width: 480, near: 210, sight: 210, observeTurn: 90,
    sneakGain: 40, detectNear: .8, readyTime: .45 };
  const g = game({ port: true, settings });
  const s = g.debug.settings;
  assert.deepEqual([s.width, s.near, s.sight, s.observeTurn, s.sneakGain], [640, 260, 170, 70, 30]);
  const combat = g.debug.combatSettings();
  assert.deepEqual([combat.detectNear, combat.readyTime], [.8, .45]);
  const custom = game({ port: true, settings: { ...settings, patrolVision: true } }).debug.settings;
  assert.deepEqual([custom.width, custom.near, custom.sight, custom.observeTurn], [480, 210, 210, 90]);
});

test("V2 patrol sight gives both maps a scouting margin without upgrading combat accuracy", () => {
  for (const villa of [false, true]) {
    const g = game({ port: true, villa, display: {}, settings: { mapSeed: 3 } });
    const e = villa ? g.state.enemies.find(a => a.duty.kind === "airfield") : g.enemy();
    g.state.enemies = [e];
    g.world.brush.length = 0;
    Object.assign(e, { x: 840, y: 300, angle: 0 });
    Object.assign(g.player, { x: 1060, y: 300, angle: Math.PI, stepping: true });
    const s = g.debug.settings;
    assert.deepEqual([...g.size], [640, 480]);
    assert.deepEqual([s.near, s.far, s.sight, s.observeTurn, s.sneakGain], [260, 360, 170, 70, 30]);
    assert.deepEqual([s.detectNear, s.detectFar], villa ? [.6, 2] : [1.2, 3.2]);
    g.updateExplored();
    assert.ok(g.isVisibleToPlayer(e.x, e.y));
    assert.equal(g.enemyShotTier(e.x, e.y), 2);
    g.updateEnemies(.05);
    assert.equal(e.recognition, 0);
    g.emitSound("gun", g.player.x, g.player.y, 1, 440);
    g.updateEnemies(.05);
    const combat = g.enemySenses(e);
    assert.deepEqual([combat.sight, combat.detectNear, combat.detectFar, combat.observeTurn,
      combat.sneakGain, combat.readyTime], [260, .35, 1.65, 150, 60, .35]);
    // An outdoor post must still respect the snow cap during combat.
    Object.assign(e, { x: 840, y: 300, angle: 0 });
    g.updateEnemies(.05);
    assert.equal(e.recognition > 0, !villa);
    g.player.x = 1030;
    e.angle = 0;
    g.updateEnemies(.05);
    assert.ok(e.recognition > 0);
  }
});

test("V2 a visually confirmed guard keeps fighting across the patrol boundary", () => {
  const { g, e } = portContact(150, 0, { useCover: false, regularWeight: 100, sniperWeight: 0 });
  e.recognition = 1;
  g.updateEnemies(.05);
  assert.ok(e.confirmed);
  e.x = 1220;
  for (let i = 0; i < 10; i++) g.updateEnemies(.05);
  assert.ok(e.confirmed);
  assert.equal(g.state.bullets.length, 0);
  g.updateEnemies(.05);
  assert.equal(g.state.bullets.length, 1);
});

test("V2 facing is visible before suspicion and sneak cones respect walls, smoke and fog", () => {
  const { g, e } = portContact(100, 0);
  g.world.brush.length = 0;
  const draw = () => {
    const fills = [], lines = [];
    let points;
    const c = {
      save() {}, restore() {}, translate() {}, closePath() {},
      beginPath() { points = []; },
      moveTo(x, y) { points.push([x, y]); }, lineTo(x, y) { points.push([x, y]); },
      fill() { fills.push({ color: this.fillStyle, points }); }, stroke() { lines.push(points); },
    };
    g.drawEnemyVision(c, 680, 760);
    return { fills, lines };
  };
  assert.equal(draw().fills.length, 0);
  assert.deepEqual(draw().lines.at(-1), [[1079, 1000], [1070, 1000]]);
  g.key("KeyC");
  e.angle = 0;
  const fan = () => draw().fills[0];
  const reach = () => Math.max(...fan().points.map(([x]) => x - e.x));
  assert.equal(reach(), 170);
  e.recognition = .1;
  assert.equal(fan().color, "#ffe88b1f");
  e.recognition = .6;
  assert.equal(fan().color, "#ff923d1f");
  g.covers.push({ x: 1150, y: 800, w: 10, h: 400 });
  assert.equal(reach(), 50);
  g.tactics.smokeLimit = (x, y, dx, dy, d) => Math.min(d, 25);
  assert.equal(reach(), 25);
  e.confirmed = true;
  assert.equal(draw().fills.length, 0);
  e.confirmed = false;
  g.player.angle = Math.PI;
  assert.equal(draw().lines.length, 0);
  g.player.angle = 0;
  g.covers.push({ x: 1050, y: 950, w: 10, h: 100 });
  assert.equal(draw().lines.length, 0);
});

test("V2 offscreen guards approach, then prepare for 0.35 s in the inset screen", () => {
  const { g, e } = portContact(0, -225, { width: 480, sight: 260, readyTime: .35 });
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
  const { g, e } = portContact(100, 0, { waterfront: false, sight: 260, readyTime: .35 });
  e.recognition = 1;
  Object.assign(g.player, { x: 20, y: 20 });
  Object.assign(e, { x: 280, y: 20, angle: Math.PI });
  g.updateEnemies(g.debug.settings.readyTime);
  assert.equal(g.state.bullets.length, 1);
  Object.assign(e, { x: 281, shootCd: 0 });
  g.updateEnemies(0.05);
  assert.equal(g.state.bullets.length, 1);
  Object.assign(e, { x: 120, y: 17, angle: Math.PI, knockT: 0.2, knockVX: 0, knockVY: -200 });
  g.updateEnemies(0.05);
  assert.ok(e.y < 16);
  assert.equal(g.state.bullets.length, 1);
  for (const [x, y] of [[15, 135], [625, 135], [240, 15], [240, 465]]) {
    assert.equal(g.sight.inside({ x, y }, 0, 0), false);
  }
});

test("V2 firing exposure stays at the muzzle area, fades, refreshes and clears on restart", () => {
  const { g, e } = portContact(-120, 0);
  e.recognition = 1;
  g.updateExplored();
  const tier = g.enemyShotTier(e.x, e.y);
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  g.updateEnemies(g.debug.settings.readyTime);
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
  g.updateEnemies(g.debug.settings.readyTime);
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
  assert.deepEqual([...g.size], [640, 480]);
  assert.ok(g.inFireArea(e, 680, 760));
  tune({ ratio: "16:9", width: 480 });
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
  const inside = () => g.inFireArea(e, 680, 760);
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
  e.y = 1250;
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
  assert.equal(g.state.bullets[0].damage, e.weapon.definition.id === "MP5" ? 23 : 38);
  assert.ok(Math.abs(g.state.bullets[0].vy) < 1e-9);
  assert.equal(e.shootCd, 1 / e.weapon.rate);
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
    g.key(port ? "KeyF" : "KeyV");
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
  for (let i = 1; i <= 51; i++) g.frame(i * 50);
  assert.ok(view.arrival.walk > 0 && view.arrival.walk < 1);
  const step = view.arrival.walk;
  g.key("Escape");
  g.frame(2600);
  assert.equal(view.arrival.walk, step);
  state.focused = true;
  for (let i = 53; i <= 110; i++) g.frame(i * 50);
  assert.equal(state.time, 0);
  assert.equal(state.spawnT, 10);
  assert.equal(JSON.stringify(state.enemies), enemies);
  assert.deepEqual([player.x, player.y], [x, y]);
  assert.equal(g.loadout.switching, false);
  g.frame(5550);
  g.frame(5600);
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

test("V2 P3 six ordered loadouts route keys, HUD and independent counts to the same items", () => {
  const labels = { frag: "高爆手雷", smoke: "烟雾弹", flash: "震撼弹" };
  for (const throwA in labels) for (const throwB in labels) {
    if (throwA === throwB) continue;
    const g = game({ port: true, settings: { throwA, throwB } });
    const t = g.tactics;
    const text = [];
    const panel = new Proxy({ fillText: s => text.push(s) }, { get: (obj, k) => obj[k] ?? (() => {}) });
    t.drawEquipment(panel, null, 147);
    assert.deepEqual(text, ["3", "×2", labels[throwA], "4", "×2", labels[throwB], "5", "×2", "医疗包"]);
    for (const [code, kind] of [["Digit3", throwA], ["Digit4", throwB]]) {
      g.key(code);
      assert.equal(t.held, kind);
      g.release(code === "Digit3" ? "Digit4" : "Digit3");
      assert.equal(t.heldCode, code);
      assert.equal(t.count[kind], 2);
      g.release(code);
      assert.equal(t.flights.at(-1).kind, kind);
      assert.equal(t.count[kind], 1);
      t.tick(.43, [], () => {}, g.emitSound);
    }
    assert.deepEqual([t.count[throwA], t.count[throwB], t.count.med], [1, 1, 2]);
  }
});

test("V2 P3 F2 swaps duplicate choices for the next round and normalizes saved duplicates", () => {
  const g = game({ port: true, settings: { throwA: "flash", throwB: "flash" } });
  const pair = () => [g.debug.settings.throwA, g.debug.settings.throwB];
  assert.deepEqual(pair(), ["flash", "smoke"]);
  g.key("Digit3");
  g.debug.update({ throwB: "flash" }, g.applyDebug);
  assert.deepEqual(pair(), ["smoke", "flash"]);
  assert.equal(g.tactics.heldCode, "Digit3");
  g.mouse(0, "mousedown");
  assert.ok(!g.tactics.armed);
  g.right("mousedown");
  g.release("Digit3");
  assert.equal(g.tactics.flights.length, 0);
  assert.equal(g.tactics.count.flash, 2);
  g.restart();
  g.extractionView.skipIntro();
  g.state.focused = true;
  g.key("Digit4");
  assert.equal(g.tactics.held, "flash");
  g.debug.update({ throwA: "flash" }, g.applyDebug);
  assert.deepEqual(pair(), ["flash", "smoke"]);
  g.release("Digit4");
  assert.equal(g.tactics.count.flash, 1);
});

test("V2 P3 slot B cooked fuse survives tactical pause and drops on incapacitation", () => {
  const g = game({ port: true, allies: true, planning: true, settings: { throwA: "flash", throwB: "frag" } });
  g.key("Digit3");
  g.key("Tab");
  g.release("Digit3");
  g.key("Tab");
  assert.equal(g.tactics.held, null);
  assert.equal(g.tactics.count.flash, 2);
  g.key("Digit4");
  g.mouse(0, "mousedown");
  g.tactics.tick(1, [], g.hurt, g.emitSound);
  g.key("Tab");
  g.release("Digit4");
  g.frame(5000);
  assert.ok(g.tactics.armed);
  g.key("Tab");
  g.frame(5000);
  assert.equal(g.tactics.flights[0].fuse, 2);
  g.tactics.tick(.5, [], g.hurt, g.emitSound);
  g.key("Digit4");
  g.mouse(0, "mousedown");
  g.hurt(g.player, 110, 1, 0);
  assert.ok(g.player.down && !g.tactics.armed);
  assert.equal(g.tactics.count.frag, 0);
  assert.equal(g.tactics.flights[1].travel, 0);
});

test("V2 P3 flash rebounds, falls off with distance and cannot damage or penetrate wood", () => {
  const { g, e } = portContact(45, 0, { throwA: "flash", flashRadius: 100, flashAiTime: 4 });
  const wall = { x: 1030, y: 960, w: 10, h: 80, kind: "wood", hp: 40 };
  g.covers.push(wall);
  g.input.mouseBX = g.size[0] / 2 + 60;
  g.input.mouseBY = g.size[1] / 2;
  g.key("Digit3");
  g.release("Digit3");
  const t = g.tactics, f = t.flights[0];
  assert.equal(f.points.length, 3);
  assert.ok(f.x < 1028 && f.x > 1000);
  const units = [0, 50, 100].map(d => ({ x: f.x, y: f.y + d, hp: 60 }));
  const tick = dt => t.tick(dt, [e, ...units], assert.fail, g.emitSound, assert.fail, assert.fail);
  tick(f.flight - .01);
  assert.equal(t.flashLevel, 0);
  tick(.01);
  assert.deepEqual(units.map(a => a.flashT || 0), [4, 3, 0]);
  assert.ok(!e.flashT);
  assert.equal(wall.hp, 40);
  assert.ok(t.flashLevel > .9 && t.flashLevel < 1);
  assert.equal(t.clouds.length, 0);
  tick(1);
  assert.ok(t.flashLevel > 0 && t.flashLevel < .5);
  tick(3);
  assert.equal(t.flashLevel, 0);
  assert.equal(units[0].flashT, 0);
});

test("V2 P3 simultaneous flash stops both teams, freezes during planning and allows fresh aim after recovery", () => {
  const g = game({ port: true, allies: true, planning: true, settings: {
    throwA: "flash", throwB: "frag", flashAiTime: 2, flashRadius: 100,
    gradualSight: false, useCover: false, waterfront: false,
  } });
  g.state.enemies = [];
  Object.assign(g.player, { x: 1000, y: 1000, angle: 0 });
  const [a, b] = g.allies.members;
  Object.assign(a, { x: 1000, y: 970, angle: 0, rule: "free", aim: 1, burst: 2 });
  Object.assign(b, { x: 1000, y: 1030, angle: 0, rule: "silent" });
  const e = g.enemy(70);
  Object.assign(e, { prepare: 1, confirmed: true, aimProgress: .9, shootCd: 0 });
  const t = g.tactics;
  assert.equal(t.count.smoke, undefined);
  g.key("Digit3");
  t.release("Digit3", { x: 1, y: 0, dx: 35, dy: 0 });
  const tick = dt => t.tick(dt, [e], assert.fail, g.emitSound);
  tick(t.flights[0].flight);
  const ai = () => {
    g.allies.tick(.05, [e], g.debug.settings, () => true);
    g.updateEnemies(.05);
  };
  ai();
  assert.ok(a.flashT && b.flashT && e.flashT && t.flashLevel);
  assert.deepEqual([a.aim, a.burst, e.prepare, e.aimProgress], [0, 0, 0, 0]);
  assert.equal(a.status, "震撼中");
  const before = [t.flashLevel, a.flashT, e.flashT];
  g.key("Tab");
  g.frame(5000);
  assert.deepEqual([t.flashLevel, a.flashT, e.flashT], before);
  g.key("Tab");
  for (let i = 0; i < 25; i++) { tick(.05); ai(); }
  assert.equal(g.state.bullets.length, 0);
  assert.deepEqual([a.rounds, a.x, e.x], [30, 1000, 1070]);
  tick(1);
  assert.deepEqual([a.flashT, b.flashT, e.flashT, t.flashLevel], [0, 0, 0, 0]);
  for (let i = 0; i < 45; i++) ai();
  assert.ok(g.state.bullets.some(b => b.owner === "enemy"));
  assert.ok(a.rounds < 30);
  assert.ok(t.throwSmoke(a, g.player, g.player));
  assert.equal(t.flights[0].kind, "smoke");
  assert.equal(t.count.smoke, undefined);
});

test("V2 frag preview stays safe until armed and right click cancels only the frag", () => {
  const g = game({ port: true });
  g.input.lmbPressed = g.input.lmb = g.input.rmb = true;
  g.key("Digit3");
  g.tactics.tick(6, [], g.hurt, g.emitSound);
  assert.equal(g.tactics.held, "frag");
  assert.equal(g.tactics.armed, false);
  g.right("mousedown");
  g.release("Digit3");
  assert.equal(g.tactics.held, null);
  assert.equal(g.tactics.count.frag, 2);
  assert.equal(g.tactics.flights.length, 0);
  assert.ok(!g.input.rmb && !g.input.lmb && !g.input.lmbPressed);
  g.key("Digit4");
  g.right("mousedown");
  g.mouse(0, "mousedown");
  assert.equal(g.tactics.held, "smoke");
  assert.equal(g.tactics.armed, false);
  g.release("Digit4");
  assert.equal(g.tactics.flights[0].kind, "smoke");
  assert.equal(g.tactics.count.smoke, 1);
});

test("V2 live frags spend once, ignore cancellation and explode in hand at the current position", () => {
  const g = game({ port: true });
  const blasts = [];
  const tick = dt => g.tactics.tick(dt, [], g.hurt, g.emitSound, null, (x, y) => blasts.push([x, y]));
  g.key("Digit3");
  g.mouse(0, "mousedown");
  g.mouse(0, "mouseup");
  tick(2);
  g.mouse(0, "mousedown", {});
  g.right("mousedown");
  g.key("Digit2");
  assert.ok(g.tactics.armed && !g.loadout.switching);
  assert.ok(!g.input.rmb && !g.input.lmb && !g.input.lmbPressed);
  assert.equal(g.tactics.count.frag, 1);
  Object.assign(g.player, { x: 1010, y: 1020 });
  tick(.99);
  assert.equal(blasts.length, 0);
  tick(.01);
  g.release("Digit3");
  tick(1);
  assert.deepEqual(blasts, [[1010, 1020]]);
  assert.equal(g.player.hp, 0);
  assert.equal(g.tactics.flights.length, 0);
  assert.equal(g.tactics.held, null);
  assert.equal(g.tactics.count.frag, 1);
});

test("V2 cooked frags detonate on the swept path, including after a rebound", () => {
  for (const rebound of [false, true]) {
    const { g } = portContact(170, 0);
    if (rebound) g.covers.push({ x: 1030, y: 960, w: 10, h: 80 });
    const blasts = [];
    const tick = dt => g.tactics.tick(dt, [], () => {}, g.emitSound, null, (x, y) => blasts.push([x, y]));
    g.key("Digit3");
    g.mouse(0, "mousedown");
    tick(2.65);
    g.input.mouseBX = g.size[0] / 2 + 180;
    g.input.mouseBY = g.size[1] / 2;
    g.release("Digit3");
    const f = g.tactics.flights[0];
    assert.ok(Math.abs(f.fuse - .35) < 1e-8 && f.fuse < f.flight);
    const d = f.travel * (.35 - .11) / (f.flight - .11);
    const x = rebound ? 1000 + 2 * f.points[1].travel - d : 1000 + d;
    assert.ok(Math.abs(f.x - x) < 1e-8);
    tick(.34);
    assert.equal(blasts.length, 0);
    tick(.01);
    assert.deepEqual(blasts, [[f.x, 1000]]);
    assert.equal(g.tactics.count.frag, 1);
  }
});

test("V2 live fuses freeze across blur and tactical pause, then throw with remaining time", () => {
  for (const planning of [false, true]) {
    const g = planning ? planningGame().g : game({ port: true });
    g.key("Digit3");
    g.mouse(0, "mousedown");
    g.tactics.tick(1, [], g.hurt, g.emitSound);
    if (planning) g.key("Tab");
    else g.blur();
    g.release("Digit3");
    g.frame(50000);
    assert.ok(g.tactics.armed);
    assert.equal(g.tactics.flights.length, 0);
    if (planning) g.key("Tab");
    else g.state.focused = true;
    g.frame(50000);
    assert.equal(g.tactics.flights.length, 1);
    assert.equal(g.tactics.flights[0].fuse, 2);
    assert.equal(g.tactics.count.frag, 1);
    assert.equal(g.tactics.held, null);
  }
});

test("V2 saved landing defaults adopt the new timer without overriding new F2 choices", () => {
  for (const [settings, expected] of [[{ fragFuse: 1.2 }, 3], [{ fragFuse: 2.4 }, 2.4],
    [{ fragFuse: 1.2, fuseFromRelease: true }, 1.2]]) {
    const g = game({ port: true, settings });
    g.key("Digit3");
    g.release("Digit3");
    assert.equal(g.tactics.flights[0].fuse, expected);
  }
});

test("V2 equipment previews, rebounds, respects cover and hurts the thrower", () => {
  const { g, e } = portContact(45, 0);
  g.covers.push({ x: 1030, y: 960, w: 10, h: 80 });
  g.input.mouseBX = g.size[0] / 2 + 60;
  g.input.mouseBY = g.size[1] / 2;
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
  for (let i = 1; i <= 59; i++) g.frame(i * 50);
  assert.equal(g.player.hp, 100);
  assert.equal(g.tactics.flights.length, 1);
  g.frame(3000);
  assert.ok(g.player.hp < 100);
  assert.equal(e.hp, 60);
  assert.equal(g.tactics.flights.length, 0);
  g.restart();
  assert.equal(g.tactics.count.frag, 2);
});

test("V2 blast kills through the normal enemy removal path", () => {
  const { g, e } = portContact(100, 0, { dodgeFrag: false });
  g.input.mouseBX = g.size[0] / 2 + 100;
  g.input.mouseBY = g.size[1] / 2;
  e.shootCd = 20;
  g.key("Digit3");
  g.release("Digit3");
  for (let i = 1; i <= 60; i++) g.frame(i * 50);
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.state.corpses.filter(c => c.fall).length, 1);
  assert.equal(g.player.hp, 100);
  assert.ok(e.hp <= 0);
});

test("V2 smoke blinds both sides, permits bullets and clears without moving", () => {
  const { g, e } = portContact(140, 0);
  e.recognition = 1;
  e.shootCd = 20;
  g.input.mouseBX = g.size[0] / 2 + 70;
  g.input.mouseBY = g.size[1] / 2;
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
  assert.equal(g.tactics.clouds[0].life, 12);
  for (let i = 25; i <= 172; i++) g.frame(i * 50);
  assert.equal(g.tactics.clouds.length, 1);
  for (let i = 173; i <= 252; i++) g.frame(i * 50);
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
    for (let i = 0; i < 11; i++) g.updateEnemies(0.05);
    assert.equal(e.x, 1000 + stop);
    const {definition} = e.weapon;
    assert.equal(g.state.bullets[0].damage, Math.round(damage * definition.damage / 12));
    assert.equal(e.shootCd, 1 / (rate * definition.rate / 12));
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
  e.x = 1000 + g.size[0] / 2 + 1;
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

function installParts(kit, ...kinds) {
  for (const kind of kinds) {
    const item = { x:0, y:0, kind };
    kit.supplies.push(item);
    kit.exchangePart(item);
  }
}

function equipParts(g, ...kinds) {
  installParts(g.loadout, ...kinds);
}

test("V2 P2 shared 9mm feeds independent magazines and cannot be double counted", () => {
  const g = game({ port: true });
  const [mp5, glock] = g.loadout.slots;
  assert.deepEqual([mp5.reserve, glock.reserve], [120, 120]);
  mp5.ammo = 10;
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.deepEqual([mp5.ammo, glock.ammo, mp5.reserve, glock.reserve], [30, 10, 100, 100]);
  g.key("Digit2");
  g.updatePlayer(.4, 0, 0);
  glock.ammo = 1;
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.equal(mp5.reserve, 91);
  assert.equal(g.loadout.replenish("9mm", 45), 29);
  assert.equal(g.loadout.replenish("9mm", 45), 0);
  assert.equal(g.loadout.replenish("7.62×39mm", 5), 0);
  assert.equal(glock.reserve, 120);
});

test("V2 P2 preselects compatible parts per slot and applies changes on restart only", () => {
  const g = game({ port: true, settings: {
    primaryMuzzle: "COMPENSATOR", primaryMagazine: "QUICKMAG", primaryUnder: "GRIP",
    primarySide: "LASER", primarySight: "OPTIC", secondaryMuzzle: "SUPPRESSOR",
    secondaryMagazine: "MAG", secondaryUnder: "GRIP",
  } });
  const kit = g.loadout;
  const [mp5, glock] = kit.slots;
  assert.equal(mp5.bloomStep, .065);
  assert.equal(mp5.reloadTime, .9375);
  assert.equal(mp5.capacity, 30);
  assert.equal(kit.shotRange, 1);
  assert.ok(Math.abs(kit.spread() - 3.84) < 1e-9);
  assert.ok(Math.abs(mp5.settle - .49) < 1e-9);
  g.key("Digit1");
  assert.equal(mp5.bloomStep, .03);
  g.key("Digit1");
  g.debug.update({ compensatorReduction: 50, quickMagReduction: 20, primaryMuzzle: "SUPPRESSOR" }, g.applyDebug);
  assert.equal(mp5.bloomStep, .05);
  assert.equal(mp5.reloadTime, 1);
  mp5.ammo--;
  g.key("KeyR");
  assert.equal(g.player.reloadT, 1);
  g.key("Digit2");
  g.updatePlayer(.4, 0, 0);
  assert.equal(kit.shotRange, .4);
  assert.equal(kit.laser, false);
  assert.equal(kit.hasPart("GRIP"), false);
  assert.deepEqual([glock.capacity, glock.ammo, glock.reloadTime], [15, 15, 1.25]);
  g.restart();
  assert.equal(g.loadout.hasPart("SUPPRESSOR"), true);
  assert.equal(g.loadout.hasPart("COMPENSATOR"), false);
});

test("V2 P2 explicit part exchange leaves exactly one old part and preserves loaded rounds", () => {
  const g = game({ port: true, settings: { primaryMagazine: "MAG", primaryMuzzle: "SUPPRESSOR" } });
  const { loadout: kit, player } = g;
  const mag = { x: player.x, y: player.y, kind: "QUICKMAG" };
  const muzzle = { ...mag, kind: "COMPENSATOR" };
  kit.supplies.push(mag, muzzle);
  const collect = () => kit.update(0, player, 100, () => true);
  collect();
  assert.equal(kit.hasPart("MAG"), true);
  assert.equal(kit.exchangePart(mag), true);
  assert.equal(kit.exchangePart(muzzle), true);
  assert.equal(kit.shotRange, 1);
  assert.deepEqual([kit.active.capacity, kit.active.ammo, kit.active.reserve], [30, 45, 120]);
  g.key("KeyR");
  assert.equal(player.reloadT, 0);
  collect();
  assert.deepEqual(Array.from(kit.supplies, i => i.kind), ["MAG", "SUPPRESSOR"]);
  g.key("Digit2");
  g.updatePlayer(.4, 0, 0);
  collect();
  assert.equal(kit.hasPart("MAG"), false);
  g.key("Digit1");
  g.updatePlayer(.55, 0, 0);
  assert.equal(kit.exchangePart(mag), true);
  assert.equal(mag.kind, "QUICKMAG");
  assert.deepEqual([kit.active.capacity, kit.active.ammo, kit.active.reserve], [45, 45, 120]);
});

test("V2 P2 changing weapons preserves ammo by caliber and does not regenerate supplies", () => {
  const g = game({ port: true, settings: { primaryWeapon: "AKM", primarySight: "OPTIC" } });
  const { loadout: kit, player } = g;
  const rifle = "7.62×39mm";
  const ground = { id: "MP5", ammo: 7 };
  const glock = kit.slots[1];
  assert.deepEqual([kit.active.reserve, glock.reserve], [90, 30]);
  kit.active.ammo = 18;
  kit.active.reserve = 49;
  kit.supplies.push({ x: player.x, y: player.y, kind: "SMG", caliber: rifle, amount: 12 });
  assert.ok(kit.exchangeWeapon(ground, player));
  assert.deepEqual(ground, { id: "AKM", ammo: 18, fullAuto: true });
  assert.deepEqual([kit.active.ammo, kit.active.reserve], [7, 30]);
  assert.equal(kit.hasPart("OPTIC"), true);
  kit.update(0, player, 100, () => true);
  assert.equal(kit.supplies.length, 1);
  assert.equal(kit.replenish(rifle, 30), 0);
  assert.equal(kit.replenish("9mm", 3), 3);
  g.key("KeyR");
  assert.equal(kit.exchangeWeapon(ground, player), false);
  g.updatePlayer(1.25, 0, 0);
  assert.ok(kit.exchangeWeapon(ground, player));
  assert.deepEqual([kit.active.ammo, kit.active.reserve, glock.reserve], [18, 49, 10]);
  assert.deepEqual(ground, { id: "MP5", ammo: 30, fullAuto: true });
  kit.update(0, player, 100, () => true);
  assert.equal(kit.supplies.length, 0);
  for (let i = 0; i < 4; i++) assert.ok(kit.exchangeWeapon(ground, player));
  assert.deepEqual([kit.active.ammo, kit.active.reserve, glock.reserve], [18, 61, 10]);
});

test("V2 P2 incompatible mounts go dormant and reactivate without copying onto a dropped gun", () => {
  const sandbox = { window: {} };
  for (const module of ["weapon-catalog", "weapons"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-" + module + ".js"), "utf8"), sandbox);
  }
  const catalog = sandbox.window.portWeaponCatalog;
  sandbox.window.portWeaponCatalog = { ...catalog, LIMITED: { ...catalog.AKM, id: "LIMITED", parts: ["OPTIC"] } };
  const kit = sandbox.window.createPortLoadout(() => 0, () => 0, {
    primaryMagazine: "MAG", primarySight: "OPTIC", primaryMuzzle: "SUPPRESSOR",
    smgMag: 15, quietRange: 60, opticFocus: 30,
  });
  const item = { id: "LIMITED", ammo: 1 };
  kit.exchangeWeapon(item, {});
  assert.deepEqual(item, { id: "MP5", ammo: 45, fullAuto: true });
  assert.equal(kit.hasPart("OPTIC"), true);
  assert.equal(kit.active.capacity, 30);
  assert.equal(kit.shotRange, 1);
  assert.equal(kit.active.reserve, 0);
  kit.exchangeWeapon(item, {});
  assert.deepEqual(item, { id: "LIMITED", ammo: 1, fullAuto: true });
  assert.equal(kit.active.capacity, 45);
  assert.equal(kit.shotRange, .4);
});

test("V2 P2 armory and air supply refill only the current caliber, once each", () => {
  const g = game({ port: true, settings: { primaryWeapon: "AKM", mapSeed: 7183, airFirstMin: 5, airFirstMax: 5 } });
  const [akm, glock] = g.loadout.slots;
  const { props, player } = g;
  const box = props.items.find(item => item.depot && item.kind === "ammoBoxes");
  Object.assign(player, { x: box.x, y: box.y });
  akm.reserve = 70;
  props.use();
  assert.ok(box.used);
  assert.deepEqual([akm.reserve, glock.reserve], [90, 30]);
  props.tick(6);
  props.tick(12);
  const air = props.air;
  assert.ok(props.items.includes(air));
  air.kind = "ammoBoxes";
  Object.assign(player, { x: air.x, y: air.y });
  props.use();
  assert.equal(air.used, false);
  g.key("Digit2");
  g.updatePlayer(.4, 0, 0);
  props.use();
  props.use();
  assert.ok(air.used);
  assert.deepEqual([akm.reserve, glock.reserve], [90, 75]);
});

test("V2 expanded magazines consume reserves, keep loaded ammunition on F2 adjustments and reset", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  equipParts(g, "MAG");
  assert.deepEqual([smg.capacity, pistol.capacity, smg.ammo, pistol.ammo], [45, 10, 30, 10]);
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.deepEqual([smg.ammo, smg.reserve], [45, 105]);
  g.debug.update({ smgMag: 5, pistolMag: 8 }, g.applyDebug);
  assert.deepEqual([smg.capacity, smg.ammo, smg.reserve], [35, 45, 105]);
  g.key("Digit2");
  g.updatePlayer(0.5, 0, 0);
  equipParts(g, "MAG");
  g.key("KeyR");
  g.updatePlayer(1.25, 0, 0);
  assert.deepEqual([pistol.ammo, pistol.reserve, smg.reserve], [18, 97, 97]);
  g.restart();
  assert.deepEqual(Array.from(g.loadout.slots, gun => gun.capacity), [30, 10]);
});

test("V2 only the equipped SMG plays one isolated suppressed shot per round", () => {
  const g = game({ port: true });
  const shots = [];
  g.audio.playAt = (name, x, y, opts) => shots.push({ name, ...opts });
  function shoot() {
    g.input.lmbPressed = true;
    g.updatePlayer(.2, 0, 0);
  }
  shoot();
  equipParts(g, "SUPPRESSOR");
  shoot();
  g.key("Digit1");
  shoot();
  g.key("Digit2");
  g.updatePlayer(.6, 0, 0);
  shoot();
  assert.deepEqual(shots.map(c => c.name), ["smg", "silencedSmg", "silencedSmg", "pistol"]);
  assert.ok(shots[1].base < shots[0].base);
  assert.ok(shots[1].offset + shots[1].duration < .15);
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

test("V2 grip and optic are slot-specific and switching parts leaves shots in flight unchanged", () => {
  const g = game({ port: true });
  const kit = g.createLoadout(() => 0, () => 1);
  installParts(kit, "LASER", "GRIP", "OPTIC");
  const shot = kit.trajectory(0, 620);
  assert.ok(Math.abs(kit.spread() - 3.84) < 1e-9);
  g.input.rmb = true;
  kit.tick(0.49, g.player, g.input);
  assert.equal(kit.focus, 1);
  kit.select(1, g.player, g.input);
  kit.tick(0.4, g.player, g.input);
  assert.equal(kit.spread(), 8);
  assert.equal(kit.active.settle, .45);
  installParts(kit, "LASER", "GRIP", "OPTIC");
  assert.deepEqual(Array.from(kit.supplies, item => item.kind), ["GRIP"]);
  assert.equal(kit.spread(), 4.8);
  kit.tick(0.315, g.player, g.input);
  assert.equal(kit.focus, 1);
  assert.equal(kit.trajectory(0, 620), null);
  assert.ok(Math.abs(shot.maxAngle + Math.PI / 25 * 0.65) < 1e-9);
});

test("V2 P6 dropped equipment expires independently of the corpse and is reset on retry", () => {
  const {g, e} = roleContact("heavy");
  e.hp = 0;
  g.updateEnemies(.05);
  const kit = g.loadout;
  assert.equal(kit.ground.length, 1);
  assert.equal(kit.ground[0].id, "AKM");
  assert.ok(Object.values(e.weapon.fitted).includes(kit.ground[0].part.kind));
  kit.update(25, g.player, 100, () => true);
  assert.equal(kit.ground.length, 1);
  kit.update(65, g.player, 100, () => true);
  assert.equal(kit.ground.length, 0);
  assert.ok(kit.supplies.every(i => i.kind === "HP"));
  g.restart();
  assert.equal(g.loadout.supplies.length, 0);
  assert.equal(g.loadout.ground.length, 0);
});

test("V2 feather controls leave vision, cover, shot exposure and firing eligibility unchanged", () => {
  const { g, e } = portContact(-100, 0);
  g.covers.push({ x: 895, y: 1008, w: 12, h: 4 }, { x: 1050, y: 990, w: 5, h: 20 });
  g.sight.reveal(e);
  g.sight.tick(1.5);
  const shot = g.sight.shots.get(e.id);
  const { softVision, frontFeather, sideFeather, closeFeather, coverFeather, shotFeather } = g.debug.settings;
  assert.deepEqual([softVision, frontFeather, sideFeather, closeFeather, coverFeather, shotFeather],
    [true, 60, 20, 10, 3, 15]);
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

test("Villa airfields have two clear approaches, a gate connection and a guarded tail route", () => {
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  for (const settings of [
    { mapSeed: 3 },
    { mapSeed: 6, villaPickup: 1, villaForest: 85 },
    { mapSeed: 157, villaWidth: 1040, villaHeight: 860, jumpSpread: 145, villaPickup: 3,
      summitMargin: 240, summitRelief: 150, guardCliff: 100, airfieldCount: 6 },
  ]) {
    const g = game({ villa: true, keepMap: true, display: {}, settings });
    const m = g.world, pad = m.pickup;
    assert.equal(m.pickups.length, 3);
    if (settings.villaPickup) assert.equal(pad.id, "R" + settings.villaPickup);
    assert.equal(dist(m.pickups[Number(pad.id.slice(1))-1], pad), 0);
    assert.equal(m.guards.filter(d => d.kind === "airfield").length, g.debug.settings.airfieldCount);
    assert.equal(m.guards.filter(d => d.kind === "airfield" && d.route.length === 2).length, 2);
    for (const [i,p] of m.tailRoute.entries()) {
      if (i) assert.ok(g.patrolPathOpen(m.tailRoute[i-1].x,m.tailRoute[i-1].y,p));
    }
    assert.ok(m.drops.every(p => dist(p,pad) >= 600));
    assert.ok(m.escapes.every(p => dist(p,pad) >= 240));
    assert.ok(m.brush.every(b => dist({x:b.x+34,y:b.y+34},pad) >= 112));
    assert.equal(m.pickupRoutes.length, 2);
    for (const path of m.pickupRoutes) {
      assert.equal(dist(path[0], m.playerSpawn), 0);
      assert.equal(dist(path.at(-1), m.pickupAccess), 0);
      assert.ok(dist(path.at(-1),pad)<=g.debug.settings.pickupRadius);
      for (const [i,p] of path.entries()) {
        if (i) assert.ok(g.patrolPathOpen(path[i-1].x, path[i-1].y, p));
      }
    }
    const [direct, flank] = m.pickupRoutes;
    assert.ok(direct.slice(6,-6).every(p => flank.every(q => dist(p,q) >= 50)));
    const gate = {x:m.estate.x+m.estate.w/2, y:m.estate.y+m.estate.h};
    assert.equal(m.vipPlan.escapePlanner.investigationPath(gate, m.pickupAccess).at(-1), m.pickupAccess);
  }
});

test("Villa pad candidates are repeatable, and only the selected clearing removes trees", () => {
  const settings = { mapSeed: 3, villaForest: 85 };
  const g = game({ villa: true, keepMap: true, display: {}, settings });
  const {pickup, pickups, pickupRoutes} = g.world;
  assert.ok(pickup.y < g.world.estate.y);
  g.restart();
  assert.deepEqual(g.world.pickup, pickup);
  assert.deepEqual(g.world.pickupRoutes, pickupRoutes);
  const other = game({ villa: true, keepMap: true, display: {}, settings: {...settings, villaPickup: 1} }).world;
  assert.equal(JSON.stringify(other.pickups), JSON.stringify(pickups));
  assert.notEqual(other.pickup.id, pickup.id);
  assert.ok(other.brush.some(b => Math.hypot(b.x+34-pickup.x,b.y+34-pickup.y) < 112));
});

test("Injection reserves a passable bridge, SUV, cliff gate and a single shared pad", () => {
  for (const settings of [{mapSeed:3,villaForest:85}, {mapSeed:7183,villaAnnex:6},
    {mapSeed:157,villaWidth:1040,villaHeight:860,villaRoad:44,summitMargin:240,summitRelief:150,guardCliff:100}]) {
    const g=game({villa:true,keepMap:true,display:{},settings});
    const m=g.world,{pass,sled,escapeCar,helicopter,pickup}=m;
    assert.equal(pass.x,m.roads[0].points.at(-1)[0]);
    assert.ok(g.patrolPathOpen(pass.x,pass.y-78,{x:pass.x,y:pass.y+78}));
    assert.ok(!g.patrolPathOpen(pass.x-60,pass.y,{x:pass.x+60,y:pass.y}));
    assert.ok(m.summit.distance(sled.x,sled.y)>=50);
    assert.ok(m.summit.distance(sled.x,sled.y+140)<0);
    assert.ok(m.brush.every(b=>[pickup,sled].every(p=>Math.hypot(b.x+34-p.x,b.y+34-p.y)>100)));
    assert.ok(g.covers.includes(escapeCar) && g.covers.includes(helicopter));
    assert.equal(helicopter.x+23,pickup.x);
    assert.equal(helicopter.y+13,pickup.y);
    assert.equal(m.stand,undefined);
    assert.ok(!m.onSnow(pickup.x,pickup.y));
    const gate={x:m.estate.x+m.estate.w/2,y:m.estate.y+m.estate.h};
    for(const p of [pass,sled,m.pickupAccess,m.roadPickup,{x:escapeCar.x-16,y:escapeCar.y+26}]) {
      assert.equal(m.vipPlan.escapePlanner.investigationPath(gate,p).at(-1),p);
    }
  }
});

test("Injection C4 installs only at a target and interruption never spends a charge", () => {
  const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183}});
  const c=g.mission.charges, stock=()=>g.tactics.count.c4;
  const press=()=>g.key("Digit6"), release=()=>g.release("Digit6");
  assert.equal(stock(),2);
  press();assert.ok(!c.installing);release();
  Object.assign(g.player,g.world.pass);
  press();assert.ok(c.installing);
  g.state.time+=3.9;
  c.tick(true);
  release();assert.ok(!c.installing);
  press();g.key("KeyV");assert.ok(c.installing);g.release("KeyV");
  g.key("KeyF");assert.ok(!c.installing);g.release("KeyF");release();
  press();g.key("KeyW");assert.ok(!c.installing);g.release("KeyW");release();
  press();g.hurt(g.player,1,1,0);assert.ok(!c.installing);release();
  press();g.blur();assert.ok(!c.installing);
  assert.equal(c.remaining,null);
  assert.equal(stock(),2);
  g.state.focused=true;
  press();g.state.time+=4;g.frame(40);release();
  assert.ok(c.bridge.charge);
  assert.equal(stock(),1);
  assert.ok(c.remaining>299.9 && c.remaining<=300);
  press();assert.ok(!c.installing);release();
  const before=c.remaining;
  g.key("Escape");g.frame(3000);
  assert.equal(c.remaining,before);
  g.restart();
  assert.equal(stock(),2);
  assert.equal(g.mission.charges.remaining,null);
});

test("Injection C4 shares one deadline across objectives and the VIP kill", () => {
  const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183}});
  const c=g.mission.charges;
  const plant=p=>{
    Object.assign(g.player,{x:p.x,y:p.y});
    g.key("Digit6");assert.ok(c.installing);
    g.state.time+=4;c.tick(true);g.release("Digit6");
  };
  plant(g.world.pickupAccess);
  assert.equal(c.remaining,300);
  g.state.time+=96;
  plant(g.world.pass);
  assert.equal(c.remaining,200);
  assert.equal(g.tactics.count.c4,0);
  assert.ok(c.aircraft.charge && c.bridge.charge);
  g.vipTeam.vip.hp=0;g.state.enemies=[];
  Object.assign(g.player,g.world.playerSpawn);
  g.resolveVillaTarget(0,0,0);
  assert.equal(g.mission.extract.phase,"return");
  g.state.time+=140;c.tick(false);c.tick(false);
  assert.equal(g.radio.entries.filter(e=>e.message.includes("1 分钟")).length,1);
  g.state.time+=59.99;c.tick(false);
  assert.ok(!g.world.helicopter.destroyed);
  g.frame(50);g.frame(100);
  assert.equal(c.remaining,0);
  assert.ok(c.aircraft.fired && c.bridge.fired && g.world.helicopter.destroyed);
  assert.ok(g.mission.airfieldLost && g.mission.extract.sled);
  assert.equal(g.radio.entries.filter(e=>e.message.includes("C4 已引爆")).length,1);
  assert.ok(!g.patrolPathOpen(g.world.pass.x,g.world.pass.y-64,g.world.pass));
  const siege=g.mission.siege;
  g.resolveVillaTarget(20,0,0);
  assert.equal(siege.wave,1);
  assert.deepEqual(new Set(g.state.enemies.map(e=>e.duty.site)),new Set(["公路桥","机场"]));
  assert.equal(g.alertness.level,4);
});

function remoteCharges() {
  const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183}});
  const c=g.mission.charges;
  const plant=({x,y})=>{
    Object.assign(g.player,{x,y});
    g.key("Digit6");
    assert.ok(c.installing);
    g.state.time+=4;
    c.tick(true);
    g.release("Digit6");
  };
  const hold=seconds=>{
    g.state.time+=seconds;
    c.tick(false,true);
    g.resolveVillaTarget(0,0,0);
  };
  return {g,c,plant,hold};
}

test("Injection C4 remote requires an uninterrupted hold in range and a fresh press after signal loss", () => {
  const {g,c,plant,hold}=remoteCharges();
  assert.equal(g.debug.settings.c4Range,350);
  assert.equal(g.debug.settings.c4Hold,.8);
  plant(g.world.pass);
  const bridge=c.bridge.charge;
  g.player.y=bridge.y-351;
  g.key("KeyG");
  g.player.y=bridge.y-350;
  hold(1);
  g.release("KeyG");
  g.key("KeyG");
  hold(.79);
  g.release("KeyG");
  hold(.1);
  g.key("KeyG");
  hold(.6);
  g.player.y--;
  hold(.1);
  g.player.y++;
  g.key("KeyG",true);
  hold(1);
  g.release("KeyG");
  g.key("KeyG");
  hold(.7);
  g.blur();
  g.state.focused=true;
  hold(.2);
  assert.equal(c.bridge.charge,bridge);
  g.key("KeyG");
  hold(.79);
  assert.ok(!g.world.pass.destroyed);
  hold(.01);
  assert.ok(g.world.pass.destroyed && c.bridge.fired);
  assert.equal(g.alertness.level,4);
  assert.equal(g.tactics.count.c4,1);
  const left=c.remaining;
  plant(g.world.pickupAccess);
  assert.equal(c.remaining,left-4);
  assert.ok(c.aircraft.charge && !g.world.helicopter.destroyed);
});

test("Injection C4 remote fires only linked charges and leaves the other on the original clock", () => {
  const {g,c,plant,hold}=remoteCharges();
  plant(g.world.pass);
  plant(g.world.pickupAccess);
  g.player.x=c.aircraft.charge.x-120;
  g.player.y=c.aircraft.charge.y;
  g.key("KeyG");
  hold(.8);
  g.release("KeyG");
  assert.ok(c.aircraft.fired && g.world.helicopter.destroyed && g.mission.airfieldLost);
  assert.ok(c.bridge.charge && !g.world.pass.destroyed);
  assert.equal(c.remaining,295.2);
  assert.equal(g.alertness.level,4);
  g.state.time=304;
  c.tick(false);
  c.tick(false);
  assert.ok(c.bridge.fired && g.world.pass.destroyed);
  assert.equal(g.state.sounds.filter(s=>s.kind==="blast").length,2);
});

test("Injection C4 remote uses live F2 settings and fires both charges once after a VIP kill", () => {
  const {g,c,plant,hold}=remoteCharges();
  plant(g.world.pass);
  plant(g.world.pickupAccess);
  const a=c.aircraft.charge,b=c.bridge.charge;
  Object.assign(g.player,{x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  g.vipTeam.vip.hp=0;
  g.resolveVillaTarget(0,0,0);
  g.key("KeyG");
  hold(1);
  assert.ok(c.bridge.charge && c.aircraft.charge);
  g.release("KeyG");
  g.debug.update({c4Range:650,c4Hold:1.2},g.applyDebug);
  g.key("KeyG");
  hold(1.1);
  assert.ok(c.bridge.charge && c.aircraft.charge);
  hold(.1);
  assert.ok(c.bridge.fired && c.aircraft.fired && g.mission.extract.sled);
  g.key("KeyG",true);
  hold(300);
  assert.equal(g.state.sounds.filter(s=>s.kind==="blast").length,2);
  assert.equal(g.radio.entries.filter(e=>e.message.includes("已遥控引爆")).length,1);
});

test("Injection C4 deadline wins during a remote hold, even for a charge outside signal range", () => {
  const {g,c,plant,hold}=remoteCharges();
  plant(g.world.pass);
  plant(g.world.pickupAccess);
  g.player.x-=120;
  g.state.time=303.5;
  g.key("KeyG");
  hold(.5);
  assert.ok(c.bridge.fired && c.aircraft.fired);
  assert.equal(c.remaining,0);
  assert.equal(g.radio.entries.filter(e=>e.message.includes("已遥控引爆")).length,0);
  assert.equal(g.state.sounds.filter(s=>s.kind==="blast").length,2);
});

test("Injection only C4 severs the bridge, preserving sight, detours and the intact pickup", () => {
  const g=game({villa:true,keepMap:true,allies:true,display:{},settings:{mapSeed:3}});
  const p=g.world.pass, {x,y}=p, north={x,y:y-78}, south={x,y:y+78};
  const open=()=>g.patrolPathOpen(x,north.y,south);
  g.tactics.blast(x,y,75,120,[],()=>{},()=>{},true);
  g.resolveVillaTarget(1,0,0);
  assert.ok(open() && !g.mission.siege && !p.destroyed);
  Object.assign(g.player,{x,y:y+50});
  const c=g.mission.charges;
  c.begin();g.state.time=4;c.tick(true);
  Object.assign(g.player,north);
  Object.assign(g.allies.members[0],{x,y:y-18});
  g.state.time=304;c.tick(false);
  assert.ok(p.destroyed && !open());
  assert.ok(g.allies.members[0].y<p.gap.y-5);
  assert.ok(g.moveCircleWithCovers(x,y-48,5,0,88).y<=p.gap.y-5);
  assert.ok(g.moveCircleWithCovers(x,y+48,5,0,-88).y>=p.gap.y+p.gap.h+5);
  assert.equal(g.raycastToCovers(x,y-48,0,1,96),96);
  const path=g.patrolPlan.investigationPath(north,south);
  assert.equal(path.at(-1),south);
  assert.ok(path.length>1);
  assert.equal(g.alertness.level,4);
  assert.equal(g.mission.airfield,null);
  g.vipTeam.vip.hp=0;
  g.resolveVillaTarget(1,0,0);
  assert.equal(g.mission.extract.phase,"return");
  g.restart();
  assert.ok(!g.mission.siege && !g.world.pass.gap && open());
  assert.equal(g.alertness.level,0);
});

test("Injection locks maximum alert and sends sustained off-screen waves to the wreck", () => {
  const g=game({villa:true,keepMap:true,allies:true,display:{},settings:{mapSeed:6,alertStep:12}});
  const {x,y}=g.world.pickup;
  const tick=dt=>g.resolveVillaTarget(dt,x-240,y-180);
  const defenders=()=>g.state.enemies.filter(e=>e.hp>0 && e.duty.site);
  g.tactics.blast(x,y+30,60,100,[],()=>{},()=>{},true);
  tick(0);
  const siege=g.mission.siege;
  assert.ok(siege.delay>=15 && siege.delay<=20);
  const pending=siege.delay;
  g.key("Escape");g.frame(1000);
  assert.equal(siege.delay,pending);
  g.state.focused=true;
  assert.equal(g.alertness.score,100);
  g.alertness.tick(600,false);
  assert.equal(g.alertness.level,4);
  assert.equal(g.alertness.score,100);
  tick(14.99);
  assert.equal(siege.wave,0);
  tick(5.01);
  assert.ok(defenders().length>=3 && defenders().length<=5);
  for (const e of defenders()) {
    assert.equal(e.duty.site,"机场");
    assert.ok(Math.abs(e.x-x)>264 || Math.abs(e.y-y)>204);
    for(const a of g.allies.team) assert.ok(Math.hypot(e.x-a.x,e.y-a.y)>315);
    assert.equal(e.duty.path.at(-1),e.duty.route[0]);
    assert.ok(!e.confirmed && !e.lastSeen);
  }
  const e=defenders()[0], goal=e.duty.path[0];
  const distance=()=>Math.hypot(e.x-goal.x,e.y-goal.y);
  const before=distance();
  g.updateEnemies(.05);
  assert.ok(distance()<before);
  g.vipTeam.vip.hp=0;
  while(defenders().length<14) {
    const n=siege.wave;
    assert.ok(siege.delay>=30 && siege.delay<=45);
    tick(29.99);
    assert.equal(siege.wave,n);
    tick(15.01);
    assert.equal(siege.wave,n+1);
    assert.ok(siege.wave<=14);
  }
  const wave=siege.wave;
  assert.ok(wave>2 && g.mission.vipKilled);
  tick(60);tick(60);
  assert.equal(siege.wave,wave);
  assert.equal(defenders().length,14);
  const positions=defenders().map(a=>[a.x,a.y]);
  Object.assign(g.player,g.world.pass);
  const charges=g.mission.charges;
  charges.begin();g.state.time+=4;charges.tick(true);
  Object.assign(g.player,g.world.playerSpawn);
  g.state.time+=300;charges.tick(false);
  tick(2);
  assert.equal(g.mission.siege,siege);
  assert.ok(defenders().some(a=>a.duty.site==="公路桥"));
  assert.deepEqual(defenders().map(a=>[a.x,a.y]),positions);
  for(const enemy of defenders()) enemy.hp=0;
  tick(2);
  assert.equal(siege.wave,wave+1);
  assert.ok(defenders().length>=3 && defenders().length<=5);
});

test("Injection C4 excludes destroyed targets and rejects late installations", () => {
  const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:3}});
  const c=g.mission.charges;
  Object.assign(g.player,g.world.pass);
  g.key("Digit6");g.state.time=4;c.tick(true);g.release("Digit6");
  Object.assign(g.player,g.world.pickupAccess);
  g.state.time=300.2;
  g.key("Digit6");assert.ok(!c.installing);g.release("Digit6");
  g.state.time=304;c.tick(false);
  assert.ok(c.bridge.fired && !g.world.helicopter.destroyed);
  assert.equal(g.tactics.count.c4,1);
  g.restart();
  g.extractionView.skipIntro();
  Object.assign(g.player,g.world.pickupAccess);
  g.key("Digit6");assert.ok(g.mission.charges.installing);
  g.tactics.blast(g.player.x,g.player.y,60,100,[],()=>{},()=>{},true);
  g.state.time+=4;g.mission.charges.tick(true);
  assert.ok(!g.mission.charges.installing);
  assert.equal(g.tactics.count.c4,2);
  assert.equal(g.mission.charges.remaining,null);
});

test("C4 does not appear in the port or villa training mode", () => {
  for(const villa of [false,true]) {
    const g=game({port:true,villa,keepMap:true,display:{},settings:{mapSeed:7183,vipEnabled:false}});
    g.key("Digit6");g.release("Digit6");
    assert.ok(!g.mission.charges);
    assert.equal(g.tactics.count.c4,undefined);
  }
});

test("Injection private helicopter resists bullets and its wreck disables only air pickup", () => {
  const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183}});
  const {helicopter:h,pickup:{x,y}}=g.world;
  const open=()=>g.patrolPathOpen(x,y+40,{x,y:y-40});
  Object.assign(g.player,{x,y:y+85,angle:-Math.PI/2});
  g.state.enemies=g.state.enemies.filter(e=>e.party);
  assert.ok(!open());
  g.fireBullet("player",x,y+40,0,-1,0,120);
  g.updateBullets(.08);
  assert.equal(h.hp,h.maxHp);
  const noop=()=>{};
  g.tactics.blast(x,y+65,60,100,[],noop,noop,true);
  assert.ok(h.hp>0 && h.hp<h.maxHp && !open());
  g.tactics.begin("Digit3");
  assert.ok(g.tactics.release("Digit3",{x:0,y:-1,dx:0,dy:-85}));
  g.tactics.tick(5,[],noop,noop);
  assert.ok(h.destroyed && !g.covers.includes(h) && open());
  g.resolveVillaTarget(0,x,y);
  assert.ok(g.mission.airfieldLost);
  assert.match(g.radio.entries.at(-1).message,/机场无法接应/);
  assert.equal(g.mission.extract,null);
  g.vipTeam.vip.hp=0;
  g.resolveVillaTarget(0,x,y);
  Object.assign(g.player,{x,y});
  g.key("KeyE");
  assert.equal(g.mission.extract.id,g.world.roadPickup.id);
  assert.equal(g.mission.extract.phase,"return");
  assert.ok(g.mission.extractReady && g.mission.vipKilled && !g.state.gameOver);
  g.state.gameOver=true;
  g.extractionView.tick(.1,g.state,g.mission,g.player);
  assert.equal(g.extractionView.report.target,"击毙");
  g.restart();
  assert.equal(g.world.helicopter.hp,h.maxHp);
  assert.ok(!g.mission.airfieldLost && !g.mission.vipKilled);
  assert.ok(!open());
});

test("Injection cancels a pending pickup when the helicopter is destroyed after the kill", () => {
  for(const call of [false,true]) {
    const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183}});
    const {pickup:{x,y},pickupAccess}=g.world;
    g.vipTeam.vip.hp=0;
    g.state.enemies=[];
    Object.assign(g.player,pickupAccess);
    g.resolveVillaTarget(0,x,y);
    if(call) g.key("KeyE");
    assert.equal(g.mission.extract.phase,call?"hold":"return");
    g.tactics.blast(x,y+18,60,100,[],()=>{},()=>{},true);
    g.resolveVillaTarget(.1,x,y);
    assert.ok(g.mission.airfieldLost && g.mission.extractReady);
    assert.equal(g.mission.extract.id,"G1");
    assert.equal(g.mission.extract.phase,"return");
    assert.equal(g.mission.extract.held,0);
    assert.ok(!g.state.gameOver);
  }
});

test("Injection clears the intact aircraft only on approach and boards on the same H", () => {
  const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183,pickupRadius:14,pickupWait:1,pickupLanding:1}});
  const {pickup,helicopter,pickupAccess}=g.world;
  g.vipTeam.vip.hp=0;
  g.state.enemies=[];
  Object.assign(g.player,pickupAccess);
  g.resolveVillaTarget(0,pickup.x,pickup.y);
  g.key("KeyE");
  assert.equal(g.mission.extract.phase,"hold");
  assert.ok(g.covers.includes(helicopter));
  for(let t=40;t<=2600;t+=40) g.frame(t);
  assert.ok(helicopter.cleared && !helicopter.destroyed && !g.covers.includes(helicopter));
  assert.equal(g.mission.extract.phase,"landed");
  assert.equal(g.mission.extract.radius,14);
  assert.ok(!g.state.gameOver);
  Object.assign(g.player,{x:pickup.x,y:pickup.y});
  g.frame(2640);
  assert.ok(g.state.win);
});

test("Injection patrols leave a window to sneak to the tail, arm C4 and return unseen", () => {
  const g = game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183}});
  const m = g.world, c = g.mission.charges, wait = m.tailRoute.at(-2);
  assert.equal(m.guards.filter(d=>d.kind==="side").length,g.debug.settings.sideCount);
  Object.assign(g.player,m.tailRoute.at(-3));
  g.key("KeyC");
  g.release("KeyC");
  const advance = (seconds,install=false) => {
    for (let i=0;i<seconds*20;i++) {
      g.state.time+=.05;
      g.updatePlayer(.05,0,0);
      c.tick(install);
      g.updateEnemies(.05);
      g.resolveVillaTarget(.05,0,0);
      g.updateSounds(.05);
      assert.ok(!g.state.enemies.some(e=>e.confirmed));
    }
  };
  g.key("KeyD");
  advance(2.35);
  g.release("KeyD");
  advance(2.15);
  g.key("KeyD");
  advance(2);
  g.release("KeyD");
  assert.ok(c.begin());
  advance(4,true);
  assert.ok(c.aircraft.charge);
  g.key("KeyA");
  advance(2);
  g.release("KeyA");
  advance(3);
  assert.ok(Math.abs(g.player.x-wait.x)<1);
  assert.equal(g.alertness.score,0);
  assert.equal(g.mission.airfield.phase,"guarded");
  Object.assign(g.player,m.playerSpawn);
  g.state.time+=300;
  c.tick(false);
  assert.ok(m.helicopter.destroyed);
});

test("Injection mounting interrupts control of a clear H ring", () => {
  const g = game({villa:true,keepMap:true,display:{},settings:{mapSeed:6}});
  const pad=g.world.pickup, c=g.mission.charges, op=g.mission.airfield;
  for (const e of g.state.enemies) {
    if (e.duty.kind==="airfield" || Math.hypot(e.x-pad.x,e.y-pad.y)<=100) e.hp=0;
  }
  Object.assign(g.player,g.world.tailRoute.at(-1));
  g.resolveVillaTarget(10,0,0);
  assert.ok(c.begin());
  g.resolveVillaTarget(3,0,0);
  assert.equal(op.phase,"search");
  g.state.time+=4;
  c.tick(true);
  g.resolveVillaTarget(11.99,0,0);
  assert.equal(op.phase,"search");
  g.resolveVillaTarget(.01,0,0);
  assert.equal(op.phase,"defend");
});

test("Villa guard losses prompt investigation, but only a continuous, uncontested squad hold triggers counterattacks", () => {
  const g = game({villa:true, allies:true, keepMap:true, display:{}, settings:{mapSeed:6}});
  const pad = g.world.pickup, op = g.mission.airfield;
  const tick = dt => g.resolveVillaTarget(dt,pad.x-240,pad.y-180);
  const ally = g.allies.members[0];
  const responders = () => g.state.enemies.filter(e => e.duty.retake);
  const distance = e => Math.hypot(e.x-pad.x,e.y-pad.y);
  Object.assign(ally, {x:pad.x, y:pad.y});
  tick(4);
  assert.equal(op.phase,"guarded");
  for (const e of g.state.enemies) if (e.duty.kind==="airfield" || distance(e)<=100) e.hp=0;
  ally.hp=0;
  tick(15);
  assert.equal(op.phase,"search");
  assert.equal(responders().length,1);
  assert.equal(responders()[0].duty.wave,0);
  assert.equal(g.vipTeam.phase,"routine");
  ally.hp=100;
  tick(11.9);
  ally.x+=68;
  tick(14);
  assert.equal(op.phase,"search");
  ally.x-=68;
  tick(11.9);
  const scout = responders()[0];
  Object.assign(scout,{x:pad.x,y:pad.y});
  tick(.1);
  scout.hp=0;
  tick(11.99);
  assert.equal(op.phase,"search");
  tick(.01);
  assert.equal(op.phase,"defend");
  g.updateEnemies(.01);
  assert.ok(g.alertness.level>=3);
  assert.equal(g.vipTeam.phase,"routine");
  tick(7.99);
  assert.equal(op.wave,0);
  tick(4.01);
  const first = responders().filter(e=>e.duty.wave===1);
  assert.ok(first.length>=3 && first.length<=4);
  for (const e of first) {
    assert.ok(!e.party && ["outer","wall","reserve"].includes(e.duty.kind));
    assert.ok(distance(e.duty.route[0])<=70);
    if (e.duty.kind==="reserve") assert.ok(distance(e)>315);
  }
  tick(14.99);
  assert.equal(op.wave,1);
  tick(5.01);
  const second = responders().filter(e=>e.duty.wave===2);
  assert.ok(second.length>=4 && second.length<=5);
  const reserved = second.find(e=>e.duty.kind==="reserve");
  const before = distance(reserved);
  g.updateEnemies(.05);
  assert.ok(distance(reserved)<before);
  for (const e of responders()) e.hp=0;
  tick(1);
  assert.equal(op.phase,"secured");
  tick(60);
  assert.equal(op.wave,2);
  assert.equal(g.mission.extract,null);
  g.vipTeam.vip.hp=0;
  tick(1);
  assert.equal(g.mission.airfield,null);
  assert.equal(g.mission.extract.secured,true);
  assert.equal(g.mission.extract.phase,"return");
});

test("Villa redeployment resets the alert, and a VIP kill cancels unlaunched waves", () => {
  const g = game({villa:true,keepMap:true,display:{},settings:{mapSeed:3}});
  const pad=g.world.pickup;
  const tick=dt=>g.resolveVillaTarget(dt,pad.x-240,pad.y-180);
  const clear=()=>{
    for (const e of g.state.enemies) if (e.duty.kind==="airfield" ||
      Math.hypot(e.x-pad.x,e.y-pad.y)<=100) e.hp=0;
  };
  clear();
  tick(4);
  g.redeploy();
  assert.equal(g.mission.airfield.phase,"guarded");
  assert.ok(!g.state.enemies.some(e=>e.duty.retake));
  clear();
  Object.assign(g.player,{x:pad.x,y:pad.y});
  tick(12);
  const op=g.mission.airfield;
  assert.equal(op.phase,"defend");
  g.vipTeam.vip.hp=0;
  tick(20);
  tick(60);
  assert.equal(op.wave,0);
  assert.equal(g.mission.extract.phase,"return");
  assert.ok(!g.mission.extract.secured);
  g.restart();
  g.vipTeam.vip.hp=0;
  clear();
  tick(3);
  assert.ok(!g.state.enemies.some(e=>e.duty.retake));
  assert.equal(g.mission.extract.id,pad.id);
});

function vipEscape(settings={},display={}) {
  const g=game({villa:true,display,keepMap:true,settings:{mapSeed:7183,villaAnnex:6,villaGuards:false,...settings}});
  const team=g.vipTeam;
  function tick(n=1) {
    for(let i=0;i<n && !g.state.gameOver;i++) {
      g.state.time+=.05;
      g.updateEnemies(.05);
      g.resolveVillaTarget(.05,0,0);
    }
  }
  function until(phase) {
    for(let i=0;i<1500 && !g.state.gameOver && team.phase!==phase;i++) tick();
    assert.equal(team.phase,phase);
  }
  function cutRoad() {
    const c=g.mission.charges;
    Object.assign(g.player,g.world.pass);
    assert.ok(c.begin());
    g.state.time+=4;c.tick(true);
    Object.assign(g.player,g.world.playerSpawn);
    g.state.time+=300;c.tick(false);
  }
  function destroyPad() {
    const p=g.world.pickup;
    g.tactics.blast(p.x,p.y+19,60,100,[],()=>{},()=>{},true);
    g.resolveVillaTarget(0,0,0);
  }
  return {g,team,tick,until,cutRoad,destroyPad};
}

test("Injection road pickup ignores distant pad guards, waits for local clearance and boards after arrival", () => {
  const {g,team}=vipEscape({pickupWait:1,pickupLanding:1});
  const {roadPickup:{x,y},helicopter}=g.world;
  Object.assign(g.player,{x,y});
  const call=()=>{g.key("KeyE");g.release("KeyE");};
  call();
  assert.equal(g.mission.extract,null);
  team.vip.hp=0;
  const guard={hp:10,x:x+20,y,duty:{kind:"airfield"}};
  g.state.enemies=[guard];
  g.resolveVillaTarget(0,0,0);
  assert.equal(g.mission.pickups.length,2);
  call();
  assert.equal(g.mission.extract.phase,"return");
  guard.x=x+300;
  call();
  const ex=g.mission.extract;
  assert.ok(ex.road && ex.phase==="hold");
  g.state.enemies=[];
  g.player.x=x+55;
  for(let t=40;t<=1400;t+=40) g.frame(t);
  assert.ok(ex.approach>0 && ex.approach<1);
  const position=ex.approach;
  guard.x=x+15;
  g.airfield.advance(ex,[guard],g.debug.settings,.2);
  assert.equal(ex.phase,"orbit");
  assert.equal(ex.approach,position);
  for(let t=1440;t<=2400;t+=40) g.frame(t);
  assert.ok(ex.phase==="landed" && !g.state.win && !helicopter.cleared);
  g.player.x=x;
  g.frame(2440);
  assert.ok(g.state.win);
  assert.match(g.extractionView.report.reason,/公路/);
  const clock=g.state.time;
  for(let t=2480;t<=5400;t+=40) g.frame(t);
  assert.equal(g.extractionView.roadPan,1);
  assert.ok(g.extractionView.flying);
  for(let t=5440;t<=6400;t+=40) g.frame(t);
  assert.equal(g.state.time,clock);
  assert.ok(g.extractionView.settled);
});

test("Injection keeps a road call when the airfield falls and cancels it when the bridge collapses", () => {
  for(const loseAir of [false,true]) {
    const {g,team,cutRoad,destroyPad}=vipEscape();
    team.vip.hp=0;g.state.enemies=[];
    g.resolveVillaTarget(0,0,0);
    const {x,y}=g.world.roadPickup;
    Object.assign(g.player,{x,y});
    g.key("KeyE");g.release("KeyE");
    const road=g.mission.extract;
    g.frame(40);g.frame(80);
    const held=road.held;
    assert.ok(road.road && held>0);
    if(loseAir) {
      destroyPad();
      assert.equal(g.mission.extract,road);
      assert.equal(road.held,held);
      assert.equal(g.mission.pickups.length,1);
    }
    cutRoad();
    assert.ok(!road.active && !g.state.gameOver);
    if(loseAir) {
      assert.ok(g.mission.extractReady && g.mission.extract.sled);
      assert.equal(g.mission.pickups.length,1);
      assert.ok(g.radio.entries.some(e=>e.message.includes("展开雪橇")));
    } else {
      Object.assign(g.player,{x:g.world.sled.x,y:g.world.sled.y});
      g.key("KeyE");g.release("KeyE");
      assert.ok(!g.state.gameOver);
      assert.equal(g.mission.extract.id,g.world.pickup.id);
      assert.equal(g.mission.extract.phase,"return");
      assert.equal(g.mission.extract.held,0);
    }
  }
});

test("Injection unlocks S1 only after both routes and the VIP are lost, then needs an explicit launch", () => {
  const display={};
  const {g,team,cutRoad,destroyPad}=vipEscape({},display);
  const {x,y}=g.world.sled;
  const press=()=>{g.key("KeyE");g.release("KeyE");};
  cutRoad();destroyPad();
  Object.assign(g.player,{x,y});
  press();
  assert.ok(!g.mission.extract && !g.state.gameOver);
  team.vip.hp=0;g.state.enemies=[];
  g.resolveVillaTarget(0,0,0);
  const ex=g.mission.extract;
  assert.equal(ex.id,"S1");
  assert.deepEqual([ex.x,ex.y],[x,y]);
  g.frame(40);g.frame(80);
  assert.ok(ex.active && !g.state.gameOver);
  g.player.x=x+ex.radius+1;press();
  assert.ok(!g.state.gameOver);
  g.player.x=x;g.player.down=true;press();
  assert.ok(!g.state.gameOver);
  g.player.down=false;press();
  assert.ok(g.state.win && g.state.gameOver && !ex.active);
  const clock=g.state.time;
  for(let t=120;t<=4000;t+=40) g.frame(t);
  assert.equal(g.extractionView.follow,0);
  assert.ok(display.filmFrames>0);
  assert.ok(!g.extractionView.settled);
  for(let t=4040;t<=9600;t+=40) g.frame(t);
  assert.equal(g.extractionView.report.reason,"雪橇撤离成功");
  assert.ok(g.extractionView.settled);
  assert.deepEqual([g.state.time,g.player.x,g.player.y],[clock,x,y]);
  g.restart();
  assert.ok(!g.state.win && !g.mission.extract && !g.mission.extractReady);
});

function airportContact() {
  const op=vipEscape({villaGuards:true,gradualSight:false});
  const {g}=op;
  const guards=g.state.enemies.filter(e=>e.duty.kind==="airfield");
  const mobile=g.state.enemies.find(e=>e.duty.kind==="outer");
  const [a,b]=guards;
  const {x,y,angle}=a;
  Object.assign(g.player,{x:x+45*Math.cos(angle),y:y+45*Math.sin(angle)});
  Object.assign(b,{x:x+15*Math.sin(angle),y:y-15*Math.cos(angle),angle});
  g.state.enemies=g.state.enemies.filter(e=>e.party || guards.includes(e));
  return {...op,a,b,mobile};
}

test("Injection local contact stays local if the sender falls, and a replacement starts from zero", () => {
  const {g,team,tick,a,b}=airportContact();
  tick(51);
  assert.ok(a.confirmed && b.confirmed);
  assert.equal(a.state,"engage");
  assert.equal(g.alertness.score,0);
  assert.equal(team.reports.length,0);
  g.hurt(a,500,0,0);
  tick(60);
  assert.ok(g.radio.entries.some(e=>e.message.includes("报信已中断")));
  assert.equal(g.alertness.level,0);
  assert.equal(team.reports.length,0);
  tick();
  assert.equal(g.alertness.score,25);
  assert.equal(team.reports.length,1);
  assert.equal(team.phase,"routine");
  assert.equal(team.security,1);
  tick(100);
  assert.equal(g.radio.entries.filter(e=>e.message.includes("报告接敌位置")).length,1);
  assert.ok(Math.abs(g.alertness.score-40)<1e-6);
});

test("Injection groups squad volleys, honors the loudest shot, and keeps blasts independent", () => {
  const {g}=vipEscape();
  const a=g.alertness;
  a.signal("gun",.3);
  assert.ok(Math.abs(a.score-.9)<1e-6);
  for(let i=0;i<30;i++) g.emitSound("gun",100,100,1,440,i%2?"02":"03");
  assert.equal(a.score,3);
  a.tick(2.95,false);
  a.signal("gun");
  assert.equal(a.score,3);
  a.tick(.05,false);
  a.signal("gun");
  a.signal("blast");
  assert.equal(a.score,21);
});

test("Injection a short airport skirmish cannot start an evacuation, even after the old escape deadline", () => {
  const {g,team,tick,a,b}=airportContact();
  b.hp=0;
  tick(30);
  for(let i=0;i<24;i++) g.emitSound("gun",g.player.x,g.player.y,1,440,i%2?"03":null);
  a.hp=0;
  Object.assign(g.player,g.world.playerSpawn);
  tick(400);
  assert.equal(team.phase,"routine");
  assert.equal(team.reports.length,0);
  assert.ok(!team.route && !g.state.gameOver);
});

test("Injection patrols investigate a delivered position at level two without moving fixed posts", () => {
  const {g,team,tick,a,b,mobile}=airportContact();
  g.alertness.signal("spot");
  tick(60);
  Object.assign(mobile,{x:g.player.x+300,y:g.player.y});
  g.state.enemies.push(mobile);
  tick();
  assert.equal(team.security,2);
  assert.equal(mobile.search?.origin.kind,"radio");
  assert.equal(mobile.search.origin.x,g.player.x);
  assert.ok(!a.search && !b.search);
  assert.equal(g.radio.entries.filter(e=>e.message.includes("报告接敌位置")).length,1);
});

test("Injection security regroups escorts, shelters in the villa and rejoins the itinerary after stand-down", () => {
  const {g,team,tick}=vipEscape({alertDelay:30});
  const a=g.alertness;
  a.signal("spot",2);
  tick(21);
  assert.equal(team.security,2);
  assert.ok(team.escorts.every(e=>Math.hypot(e.x-team.vip.x,e.y-team.vip.y)<22));
  a.signal("spot");
  tick(130);
  const room=team.plan.rooms[0];
  assert.equal(team.security,3);
  assert.ok(Math.hypot(room.x-team.vip.x,room.y-team.vip.y)<.1);
  assert.ok(!team.route && !team.vehicle);
  a.tick(100,false);
  tick(240);
  assert.equal(team.security,0);
  assert.equal(team.phase,"routine");
  assert.ok(!team.diversion && !team.route);
  a.signal("spot",4);
  tick();
  assert.equal(team.phase,"alarm");
});

test("Injection VIP sight and close escort contact bypass ordinary radio calls", () => {
  for(const escort of [false,true]) {
    const {g,team,tick}=vipEscape({gradualSight:false});
    const watcher=escort ? team.escorts[0] : team.vip;
    g.state.enemies=g.state.enemies.filter(e=>e===team.vip || e===watcher);
    Object.assign(g.player,{x:watcher.x+18,y:watcher.y});
    watcher.angle=0;
    if(escort) team.vip.angle=Math.PI;
    tick(escort?1:17);
    assert.equal(team.phase,"alarm");
    assert.equal(g.alertness.level,0);
  }
});

test("Injection keeps the route private during assembly and predicts both actual escape deadlines", () => {
  for(const air of [false,true]) {
    const {g,team,tick,until,cutRoad,destroyPad}=vipEscape();
    if(air) cutRoad(); else destroyPad();
    const start=g.state.time;
    until("gather");
    assert.equal(g.vipETA(team),null);
    assert.ok(!team.route && !team.vehicle);
    tick(115);
    assert.equal(team.phase,"gather");
    assert.ok(team.escorts.every(e=>Math.hypot(e.x-team.vip.x,e.y-team.vip.y)<30));
    until("prepare");
    assert.equal(team.engine.air,air);
    const eta=g.vipETA(team);
    const projected=g.state.time+eta;
    tick(140);
    assert.ok(Math.abs(eta-g.vipETA(team)-7)<.01);
    assert.ok(team.engine.power>0 && !team.vehicle);
    if(air) assert.ok(team.engine.turn>0 && team.engine.power<1);
    else {
      assert.ok(team.driver && !team.driver.rear);
      assert.ok(Math.hypot(team.driver.x-team.driverDoor.x,team.driver.y-team.driverDoor.y)<5);
    }
    until("board");
    assert.equal(team.phaseTime,air?6:5);
    assert.ok(!team.vehicle && !g.state.gameOver);
    until(air?"lift":"drive");
    assert.ok(g.vipETA(team)>0 && !g.state.gameOver);
    if(!air) {
      assert.ok(team.vehicle.driver?.hp>0);
      assert.ok(!g.state.enemies.includes(team.vehicle.driver));
      assert.ok(!team.escorts.includes(team.vehicle.driver));
    }
    until("escaped");
    assert.ok(Math.abs(projected-g.state.time)<.7);
    const elapsed=g.state.time-start;
    assert.ok(air?elapsed>=40 && elapsed<=60:elapsed>=35 && elapsed<=55);
    assert.equal(g.vipETA(team),null);
  }
});

test("Injection reacts to injury, a lost driver, and sabotage during vehicle preparation", () => {
  const {g,team,tick,until,destroyPad,cutRoad}=vipEscape();
  team.random=()=>0;
  g.alertness.lockdown();
  until("gather");
  g.hurt(team.vip,1,0,0);
  assert.ok(team.phaseTime<=2);
  until("prepare");
  assert.equal(team.route.exit.kind,"car");
  assert.ok(team.phaseTime<g.debug.settings.vipCarStart);
  g.hurt(team.driver,300,0,0);
  tick(40);
  assert.ok(!team.driver && team.engine.power>0);
  cutRoad();tick();
  assert.equal(team.phase,"prepare");
  assert.equal(team.route.exit.kind,"air");
  assert.ok(g.vipETA(team)>team.phaseTime && team.engine.air);
  destroyPad();tick();
  assert.equal(team.route.exit.kind,"room");
  assert.equal(g.vipETA(team),null);
  assert.ok(!team.engine && !team.vehicle);
  until("hold");
  assert.ok(!g.state.gameOver);
});

test("Injection picks either vehicle and reroutes only after the sighting reaches the VIP", () => {
  for(const [choice,first,next] of [[0,"car","air"],[.99,"air","car"]]) {
    const {g,team,tick,until}=vipEscape({villaGuards:true,airfieldCount:0,gradualSight:false});
    const guard=g.state.enemies.find(e=>e.duty.kind==="outer");
    g.state.enemies=g.state.enemies.filter(e=>e.party);
    team.random=()=>choice;
    g.hurt(team.vip,1,0,0);
    until("run");
    assert.equal(team.route.exit.kind,first);
    const target=team.route.exit;
    Object.assign(g.player,{x:target.x,y:target.y});
    tick(36);
    assert.equal(team.route.exit,target);
    assert.equal(team.reports.length,0);
    Object.assign(guard,{x:target.x-24,y:target.y,angle:0});
    g.state.enemies.push(guard);
    tick();
    assert.ok(guard.confirmed);
    Object.assign(g.player,g.world.playerSpawn);
    tick(59);
    assert.equal(team.reports.length,0);
    assert.equal(team.route.exit,target);
    tick(2);
    assert.equal(team.reports[0].x,target.x);
    assert.equal(team.route.exit.kind,next);
    assert.equal(team.phase,"prepare");
    assert.equal(team.engine.air,next==="air");
  }
});

test("Injection escorts rotate on foot and the SUV must cross the bridge to escape", () => {
  const {g,team,tick,until,destroyPad}=vipEscape({villaDoor:22,escortCount:4});
  destroyPad();
  assert.equal(team.phase,"alarm");
  until("run");
  const rear=team.rear;
  assert.ok(rear.rear);
  tick(35);
  assert.notEqual(team.rear,rear);
  assert.equal(team.escorts.filter(e=>e.rear).length,1);
  until("board");
  assert.equal(team.route.exit.kind,"car");
  assert.ok(team.escorts.every(e=>Math.hypot(e.x-team.vip.x,e.y-team.vip.y)<90));
  tick(99);
  assert.ok(!g.world.escapeCar.cleared && !g.state.gameOver);
  until("drive");
  assert.ok(g.world.escapeCar.cleared && !g.covers.includes(g.world.escapeCar));
  until("escaped");
  assert.ok(team.vip.y>g.world.pass.y+40);
  assert.ok(g.state.gameOver && g.mission.vipEscaped && !g.state.win);
  const finish=[g.state.time,team.vip.x,team.vip.y];
  assert.ok(!g.state.enemies.includes(team.vip));
  for(let t=40;t<=1200;t+=40) g.frame(t);
  assert.equal(g.extractionView.roadPan,1);
  assert.ok(!g.extractionView.settled && !g.extractionView.flying);
  for(let t=1240;t<=2300;t+=40) g.frame(t);
  assert.ok(g.extractionView.settled && !g.state.win);
  assert.equal(g.extractionView.report.reason,"VIP 已逃离");
  assert.deepEqual([g.state.time,team.vip.x,team.vip.y],finish);
  g.restart();
  assert.equal(g.extractionView.roadPan,0);
});

test("Injection reaches the private aircraft, pauses at the door and escapes only after lift", () => {
  const {g,team,tick,until,cutRoad}=vipEscape();
  cutRoad();
  until("board");
  assert.equal(team.route.exit.kind,"air");
  tick(119);
  assert.equal(team.phase,"board");
  assert.ok(g.covers.includes(g.world.helicopter));
  until("lift");
  assert.ok(!g.state.gameOver && !g.mission.airfieldLost && g.world.helicopter.cleared);
  until("escaped");
  assert.ok(g.state.gameOver && g.mission.vipEscaped && !g.state.win);
});

test("Injection abandons a blocked drive and defends a room instead of using a legacy exit", () => {
  const {g,team,tick,until,cutRoad,destroyPad}=vipEscape();
  destroyPad();until("drive");tick(58);cutRoad();tick();
  assert.ok(team.stopped && !team.vehicle);
  until("hold");
  const {x,y}=team.vip;
  assert.ok(g.world.buildings.some(b=>x>b.x && x<b.x+b.w && y>b.y && y<b.y+b.h));
  tick(140);
  assert.equal(team.phase,"hold");
  assert.ok(!g.state.gameOver && !g.mission.vipEscaped);
  g.hurt(team.vip,200,0,0);
  tick();
  assert.ok(g.mission.vipKilled && g.mission.extract.sled);
});

test("Injection aborts boarding on destruction, and a kill en route preserves player extraction", () => {
  const {g,team,tick,until,cutRoad,destroyPad}=vipEscape();
  cutRoad();until("board");destroyPad();tick();
  assert.equal(team.route.exit.kind,"room");
  assert.ok(!team.vehicle && !g.mission.vipEscaped);
  const op=vipEscape();
  op.team.random=()=>0;
  op.g.hurt(op.team.vip,1,0,0);
  op.until("drive");
  op.g.hurt(op.team.vip,200,0,0);
  op.tick(5);
  assert.ok(op.g.mission.vipKilled && !op.g.state.gameOver && op.team.stopped);
  assert.equal(op.g.mission.extract.phase,"return");
});

test("Villa furniture leaves the doors, patrols and VIP itinerary passable", () => {
  for (const settings of [
    { mapSeed: 7183, villaAnnex: 6 },
    { mapSeed: 9, villaWidth: 800, villaHeight: 700, villaDoor: 22, escortCount: 4, villaAnnex: 6 },
    { mapSeed: 87, villaWidth: 1040, villaHeight: 860, villaDoor: 46 },
  ]) {
    const g = game({ villa: true, keepMap: true, display: {}, settings });
    const { buildings, vipPlan, guards, furniture } = g.world;
    assert.equal(guards.filter(g => g.kind === "sniper").length, g.debug.settings.sniperCount);
    for (const a of g.covers.filter(item => item.prop)) {
      assert.ok(!g.covers.some(b => a !== b && a.x < b.x + b.w && a.x + a.w > b.x &&
        a.y < b.y + b.h && a.y + a.h > b.y), a.prop);
    }
    const clear = (a,b) => assert.ok(g.patrolPathOpen(a.x, a.y, b), JSON.stringify([a,b]));
    for (const room of buildings) {
      assert.ok(furniture.some(b => b.x > room.x && b.y > room.y &&
        b.x + b.w < room.x + room.w && b.y + b.h < room.y + room.h));
      for (const d of room.doors) clear(room.waypoints[0], d);
    }
    for (const {home,route} of [...guards,...vipPlan.members]) {
      clear(home,home);
      route?.forEach((p,i) => clear(p,route[(i+1)%route.length]));
    }
    vipPlan.stops.forEach((p,i) => {
      const path = vipPlan.legs[i];
      assert.equal(path.at(-1), vipPlan.stops[(i+1)%vipPlan.stops.length]);
      path.forEach((q,j) => clear(path[j-1] ?? p,q));
      assert.ok(vipPlan.exits.some(exit => vipPlan.escapePlanner.investigationPath(p,exit).at(-1) === exit));
    });
  }
});

test("Villa desk splinters, clears its collider and leaves debris until restart", () => {
  const g = game({ villa: true, keepMap: true, display: {}, settings: { mapSeed: 7183 } });
  const desk = g.world.furniture.find(b => b.prop === "desk");
  // Walk through the right end of the desk, clear of the safe and chair.
  const x = desk.x + desk.w - 5, y = desk.y + desk.h + 10;
  const open = () => g.patrolPathOpen(x, y, { x, y: desk.y - 8 });
  g.state.enemies = [];
  Object.assign(g.player, { x, y, angle: -Math.PI/2 });
  for (const hp of [38, 16, 0]) {
    assert.ok(!open());
    g.fireBullet("player", x, y, 0, -1, 0, 22);
    g.updateBullets(.04);
    assert.equal(desk.hp, hp);
  }
  assert.ok(g.combat.events.some(e => e.kind === "wood"));
  assert.ok(desk.destroyed && g.world.furniture.includes(desk));
  assert.ok(!g.covers.includes(desk) && open());
  const bench = g.covers.find(b => b.prop === "bench");
  const planter = g.covers.find(b => b.prop === "planter");
  g.tactics.blast(bench.x + 10, bench.y + bench.h + 6, 60, 100, [], () => {}, () => {});
  assert.ok(bench.destroyed && !g.covers.includes(bench));
  assert.ok(g.covers.includes(planter));
  g.restart();
  assert.ok(!open());
  assert.equal(g.world.furniture.find(b => b.prop === "desk").hp, desk.maxHp);
});

test("Injection arrival pauses with focus, preserves the mission and hands the clock to the jump", () => {
  const g=game({villa:true,keepMap:true,intro:true,allies:true,display:{},settings:{mapSeed:7183}});
  const v=g.extractionView;
  const tick=dt=>v.tick(dt,g.state,g.mission,g.player);
  const snapshot=()=>JSON.stringify([g.player.x,g.player.y,g.state.time,g.vipTeam.phase,
    g.state.enemies.map(e=>[e.x,e.y,e.hp]),g.mission.extract,g.alertness.level]);
  const before=snapshot();
  assert.ok(v.showingArrival && v.introducing);
  assert.equal(v.insertionFlight,null);
  assert.equal(v.pass,undefined);
  tick(2.5);
  assert.ok(v.arrival.light>.9);
  g.state.focused=false;
  tick(4);
  assert.equal(v.prologueAge,2.5);
  g.state.focused=true;
  tick(9);
  assert.equal(v.arrival.light,0);
  assert.equal(v.introAge,0);
  assert.equal(snapshot(),before);
  tick(v.prologueTime-v.prologueAge+.025);
  assert.ok(!v.showingArrival && v.introducing && v.insertionFlight);
  assert.ok(Math.abs(v.introAge-.025)<1e-8);
  const s=g.debug.settings;
  const pose=fold=>v.insertionFlight.pose(s.jumpFly+s.jumpSeconds+s.jumpFold*fold,0,360);
  assert.equal(pose(.3).unload,0);
  assert.ok(pose(.8).unload>.5 && pose(.8).unload<1);
  assert.equal(pose(1).unload,1);
  v.skipIntro();
  assert.equal(v.introducing,false);
  assert.equal(snapshot(),before);
});

test("Injection plays each landing once at contact and skips unheard landings on skip", () => {
  const g = game({ villa: true, intro: true, keepMap: true, allies: true, display: {}, settings: { mapSeed: 7183 } });
  const v = g.extractionView, hits = [];
  g.audio.effects = { play: (name, s, x, y, opts) => hits.push([name, x, y, opts.pan]) };
  const { jumpFly, jumpSeconds, jumpDelay } = g.debug.settings;
  v.tick(v.prologueTime + jumpFly + jumpSeconds - .025, g.state, g.mission, g.player);
  g.state.focused = false;
  g.frame(50);
  assert.equal(hits.length, 0);
  g.state.focused = true;
  g.frame(100);
  g.frame(150);
  assert.equal(hits.length, 1);
  v.tick(jumpDelay - .1, g.state, g.mission, g.player);
  g.frame(200);
  const [first, second] = g.world.drops;
  assert.deepEqual(hits[0], ["landing", first.x, first.y, 0]);
  assert.deepEqual(hits[1], ["landing", second.x, second.y, (second.x - first.x) / 420]);
  v.skipIntro();
  g.frame(250);
  assert.equal(hits.length, 2);
});

test("Villa landing has terrain on the first dimmed frame and after skipping the jump", () => {
  let recorded = 0;
  const display = { recordExploration() { recorded++; } };
  const g = game({ villa: true, keepMap: true, intro: true, allies: true, display, settings: { mapSeed: 7183 } });
  const { player, extractionView: view } = g;
  const known = () => g.isExploredAt(player.x, player.y, false);
  view.tick(view.prologueTime,g.state,g.mission,player);
  const end = view.insertionFlight.end;
  view.tick(end * .9 - .025, g.state, g.mission, player);
  assert.equal(known(), false);
  g.frame(50);
  assert.ok(view.introducing && view.arrival.jumpLight < 1);
  assert.equal(known(), true);
  assert.equal(recorded, 1);
  assert.equal(g.state.time, 0);
  view.tick(end - view.introAge - .025, g.state, g.mission, player);
  g.frame(100);
  assert.equal(view.introducing, false);
  assert.equal(known(), true);
  assert.equal(recorded, 1);
  assert.equal(g.state.time, 0);
  g.restart();
  assert.equal(known(), false);
  g.state.focused = true;
  g.key("Space");
  g.frame(150);
  assert.equal(g.extractionView.introducing, false);
  assert.equal(known(), true);
  assert.equal(recorded, 2);
});

test("Villa snow keeps the same airfield and forest as clear weather", () => {
  const settings = { mapSeed: 7183 };
  const villa = weather => game({ villa: true, keepMap: true, display: {}, settings: {...settings, ...weather} });
  const g = villa({});
  const clear = villa({ weather: "晴天" });
  assert.equal(g.debug.settings.weather, "大雪");
  assert.equal(g.debug.settings.heavySnowAmount, 180);
  assert.equal(g.debug.settings.heavySnowWind, 40);
  assert.equal(g.debug.settings.snowAmount, 100);
  assert.equal(g.world.snow, true);
  assert.equal(clear.world.snow, false);
  const { onSnow, playerSpawn, buildings, roads, pickup } = g.world;
  assert.ok(onSnow(playerSpawn.x, playerSpawn.y));
  assert.ok(!onSnow(pickup.x, pickup.y));
  for (const b of buildings) assert.ok(!onSnow(b.x + b.w/2, b.y + b.h/2));
  for (const r of roads) {
    const [[x,y],[u,v]] = r.points;
    assert.ok(!onSnow((x+u)/2, (y+v)/2));
  }
  for (const key of ["pickup", "pickupRoutes", "brush", "buildings", "covers"]) {
    assert.equal(JSON.stringify(g.world[key]), JSON.stringify(clear.world[key]));
  }
});

test("Injection heavy snow limits outdoor sight and footfalls without masking gunfire", () => {
  const g=game({villa:true,display:{},settings:{mapSeed:3}});
  const e=g.state.enemies.find(a=>a.duty.kind==="airfield");
  g.state.enemies=[e];
  const weather = mode => g.debug.update({weather:mode},g.applyDebug);
  const outside={x:840,y:300};
  const see = (d,origin=outside) => {
    Object.assign(e,origin,{angle:0,recognition:0,confirmed:false,combatT:3});
    Object.assign(g.player,{x:origin.x+d,y:origin.y,stepping:true});
    g.updateEnemies(.05);
    return e.recognition;
  };
  const hear = (kind,d,origin=outside) => {
    Object.assign(e,origin);
    g.emitSound(kind,e.x+d,e.y,1,kind==="foot"?180:440);
    e.duty.watch=null;
    g.updateEnemies(.01);
    g.state.sounds.length=0;
    return !!e.duty.watch;
  };
  const room=g.world.buildings.find(b=>b.w>130);
  const inside={x:room.x+10,y:room.y+24};
  const close=see(55), middle=see(120), far=see(180), indoor=see(105,inside);
  assert.equal(see(205),0);
  assert.ok(see(195)>0);
  assert.ok(hear("foot",32));
  assert.ok(!hear("foot",40));
  assert.ok(hear("foot",40,inside));
  assert.ok(hear("gun",240));
  weather("晴天");
  assert.ok(see(205)>0);
  assert.equal(see(55),close);
  assert.equal(see(105,inside),indoor);
  assert.ok(Math.abs(middle/see(120)-.825)<1e-6);
  assert.ok(Math.abs(far/see(180)-.65)<1e-6);
  assert.ok(hear("foot",40));
  weather("小雪");
  assert.ok(see(205)>0);
  weather("大雪");
  g.debug.update({snowSight:100,snowRecognition:100,snowHearing:100},g.applyDebug);
  assert.ok(see(205)>0 && hear("foot",40));
});

test("Injection default followers sneak to the tail, hold during installation and yield on withdrawal", () => {
  const g=game({villa:true,keepMap:true,allies:true,display:{},settings:{mapSeed:7183}});
  const p=g.world.pickup, c=g.mission.charges, team=g.allies.members;
  Object.assign(g.player,g.world.tailRoute.at(-3),{angle:0});
  team.forEach((a,i)=>Object.assign(a,{x:p.x-158-i*28,y:p.y+(i?8:-8),angle:0}));
  g.key("KeyC");
  g.release("KeyC");
  const positions=()=>team.map(a=>[a.x,a.y]);
  const advance=(frames,hold=false)=>{
    for(let i=0;i<frames;i++) {
      g.state.time+=.05;
      g.updatePlayer(.05,0,0);
      c.tick(hold);
      g.allies.tick(.05,g.state.enemies,g.debug.settings,()=>true);
      g.updateEnemies(.05);
      g.resolveVillaTarget(.05,0,0);
      g.updateSounds(.05);
      assert.ok(!g.state.enemies.some(e=>e.confirmed));
      assert.ok(team.every(a=>a.sneaking && !a.sprinting && a.rounds===30 && a.rule==="return"));
    }
  };
  g.key("KeyD");
  advance(47);
  g.release("KeyD");
  advance(43);
  g.key("KeyD");
  advance(40);
  g.release("KeyD");
  advance(1);
  const before=positions();
  assert.ok(team[1].x<team[0].x && team[0].x<p.x-75 && team[0].x>p.x-115);
  assert.ok(c.begin());
  advance(79,true);
  assert.deepEqual(positions(),before);
  advance(4,true);
  assert.ok(c.aircraft.charge);
  g.key("KeyA");
  advance(40);
  g.release("KeyA");
  advance(86);
  assert.ok(team[0].x<g.player.x-15 && team[1].x<team[0].x);
  assert.equal(g.alertness.score,0);
});

test("Injection sneaking distinguishes a sighting and a suppressed shot from incoming fire and direct orders", () => {
  const g=game({villa:true,allies:true,display:{},settings:{mapSeed:3,useCover:false}});
  const e=g.state.enemies.find(a=>a.duty.kind==="outer");
  const [a,b]=g.allies.members;
  const {x,y}=g.player;
  Object.assign(a,{x:x-25,y:y-28,angle:0});
  Object.assign(b,{x:x-30,y:y+28,angle:0});
  Object.assign(e,{x:x+110,y,confirmed:true});
  g.player.sneaking=true;
  const tick=n=>{
    for(let i=0;i<n;i++) g.allies.tick(.05,[e],g.debug.settings,()=>true);
  };
  tick(30);
  assert.equal(a.target,e);
  assert.equal(a.rounds+b.rounds,60);
  equipParts(g,"SUPPRESSOR");
  g.player.shootT=.08;
  tick(15);
  g.player.shootT=0;
  assert.equal(a.rounds+b.rounds,60);
  g.allies.command(b,{kind:"hold",x:b.x,y:b.y,path:[]},"silent");
  e.shootT=.08;
  tick(25);
  assert.ok(a.rounds<30);
  assert.equal(b.rounds,30);
  e.shootT=0;
  tick(45);
  g.allies.command(b,null,"free");
  tick(30);
  assert.ok(b.rounds<30);
  assert.equal(b.order.kind,"hold");
});

test("Villa snow bakes continuous seeded relief and separate fine grain", () => {
  const layers = [];
  const brush = {
    createImageData: (w,h) => ({ data:new Uint8ClampedArray(w*h*4) }),
    putImageData: image => layers.push(image.data.slice()),
  };
  const sandbox = { window:{}, Math, document:{createElement:()=>({getContext:()=>brush})} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../webapp/static/topdown-villa.js"),"utf8"),sandbox);
  const noop = () => {};
  const c = new Proxy({ ellipse:()=>assert.fail("no stamped snow hollows") },
    {get:(o,key)=>o[key] ?? noop});
  function bake(seed, overview=false) {
    sandbox.window.villaArt.ground(c,{ seed, snow:true, estate:{x:500,y:500,w:900,h:750},
      covers:[], buildings:[], roads:[], brush:[], pickup:{x:200,y:400} },overview);
    return layers.splice(0);
  }
  const [relief,grain] = bake(7183);
  assert.ok(grain.some((v,i)=>i%4===3 && v>0));
  assert.deepEqual(bake(7183,true),[relief]);
  assert.ok(bake(7184,true)[0].some((v,i)=>v!==relief[i]));
  // Both faces of a drift should be present, with smoother changes along the wind.
  let warm=0, cold=0, along=0, across=0;
  const row = Math.sqrt(relief.length/4)*4;
  const light = i => (relief[i]>relief[i+2] ? 1 : -1)*relief[i+3];
  for(let i=0;i<relief.length-row;i+=4) {
    const v = light(i);
    if(v>0) warm++;
    if(v<0) cold++;
    along+=Math.abs(v-light(i+4));
    across+=Math.abs(v-light(i+row));
  }
  assert.ok(warm>0 && cold>0 && across>along);
});

test("Villa snowbanks follow the lee side, leave doors open and spare the pad markings", () => {
  const sandbox = { window:{} };
  const villa = fs.readFileSync(path.join(__dirname,"../webapp/static/topdown-villa.js"),"utf8");
  vm.runInNewContext(villa.replace("return {ground,cover", "return {shelteredSnow,padSnow,roadSnow,ground,cover"),sandbox);
  const { shelteredSnow,padSnow,roadSnow } = sandbox.window.villaArt;
  const paths = [];
  const c = {
    beginPath(){ paths.push([]); }, fill(){}, stroke(){},
    lineTo(x,y){ paths.at(-1).push([x,y]); },
  };
  const rand = () => .5;
  for(const sign of [-1,1]) {
    paths.length=0;
    shelteredSnow(c,{snowWind:sign*.45,buildings:[],covers:[{kind:"stone",x:100,y:0,w:12,h:200}]},rand);
    assert.ok(paths.length && paths.flat().every(([x])=>sign<0?x<=100:x>=112));
  }
  paths.length=0;
  const doors=[{x:80,y:96,width:32},{x:156,y:50,width:32,lateral:true}];
  shelteredSnow(c,{snowWind:.45,covers:[],buildings:[{x:0,y:0,w:160,h:100,doors}]},rand);
  assert.ok(paths.some(p=>p.some(([x])=>x>160)) && paths.some(p=>p.some(([,y])=>y>100)));
  for(const p of paths) {
    assert.ok(p.every(([x,y])=>y>=100 && x<=64) || p.every(([x,y])=>y>=100 && x>=96) ||
      p.every(([x,y])=>x>=160 && y<=34) || p.every(([x,y])=>x>=160 && y>=66));
  }
  paths.length=0;
  roadSnow(c,{width:62,points:[[0,0],[200,0],[200,220]]},rand);
  assert.ok(paths.length && paths.every(p=>p.some(([x])=>x<5) && p.some(([,y])=>y>215)));
  paths.length=0;
  padSnow(c,{x:0,y:0},rand);
  const radii=paths.flat().map(([x,y])=>Math.hypot(x,y));
  assert.ok(Math.min(...radii)>54 && Math.min(...radii)<67 && Math.max(...radii)>67);
});

test("Villa snow tracks alternate, fade, respect sight and keep at most 256 marks", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-villa.js"), "utf8"), sandbox);
  const world = { snow: true, onSnow: x => x > 5 };
  const tracks = sandbox.window.createVillaFootprints(world);
  const marks = [];
  const ctx = { save() {}, restore() {}, beginPath() {}, fill() {},
    ellipse(x,y,r) { if (r > 2) marks.push({x,y,alpha:this.globalAlpha}); } };
  const settings = { footprintAlpha: 35, footprintHold: 1.5, heavySnowLife: 5, snowLife: 10 };
  function draw(t, heavy = true, visible = () => false) {
    marks.length = 0;
    tracks.draw(ctx, 0, 0, 480, 360, t, settings, heavy, visible);
    return marks.length;
  }
  const actor = { x: 10, y: 30 };
  tracks.plant(actor, 0, false, 0);
  actor.x = 24;
  tracks.plant(actor, 0, false, 0);
  tracks.plant({ x: 2, y: 30 }, 0, false, 0);
  tracks.plant({ x: 600, y: 30 }, 0, false, 0);
  tracks.plant({ x: 42, y: 30, sprinting: true }, 0, true, 0);
  assert.equal(draw(1.5), 2);
  assert.deepEqual(marks.map(m => m.y), [27,33]);
  assert.equal(marks[0].alpha, .35);
  assert.equal(draw(3.25, true, x => x === 42), 3);
  assert.equal(marks[1].alpha, .175);
  assert.ok(marks[0].alpha > marks[1].alpha);
  assert.equal(draw(5), 0);
  for (let i = 0; i < 300; i++) tracks.plant({ x: 10+i, y: 30 }, 0, false, 6);
  assert.equal(draw(12, false), 256);
  assert.equal(marks.at(-1).x, 54);
  assert.equal(draw(16, false), 0);
  tracks.plant(actor, 0, false, 20);
  world.snow = false;
  assert.equal(draw(20), 0);
  world.snow = true;
  assert.equal(draw(21), 0);
});

test("V2 storm defaults and visual controls do not rebuild the live map", () => {
  const g = game({ port: true, keepMap: true, settings: { mapSeed: 18 } });
  const w = g.world;
  assert.equal(g.debug.settings.weather, "雷暴");
  assert.equal(g.debug.settings.heavySnowAmount, undefined);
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
  const nearby = g.covers.filter(b => b.padArc !== undefined);
  for (const kind of ["sandbags", "barrier"]) {
    assert.equal(new Set(nearby.filter(b => b.kind === kind).map(b => b.padArc)).size, 2);
  }
  for (const b of nearby) {
    assert.ok(b.low && b.seeThrough);
    assert.ok(Math.abs(Math.hypot(b.x + b.w/2 - x, b.y + b.h/2 - y) - 98) < 1);
    assert.ok(!g.patrolPathOpen(x, y, { x: b.x + b.w/2, y: b.y + b.h/2 }));
  }
  for (const [dx, dy] of [[116,0], [-116,0], [0,116], [0,-116]]) {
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
  for (let i = 0; i < 160 && e.state === "patrol"; i++) g.updateEnemies(.05);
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
  advance(11);
  assert.equal(g.state.bullets.length, 0);
  advance(1);
  assert.equal(g.state.bullets.length, 1);
});

test("V2 interrupted recognition decays, never tracks through cover or smoke and cannot bypass zero ready time", () => {
  const { g, e } = portContact(100, 0, { readyTime: 0, forgetTime: 1, detectNear: 1, detectFar: 1, stillGain: 100 });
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
  const { g, e, add, advance } = squadContact({ suppressShots: 2, suppressPause: 1.2, readyTime: .35 });
  e.profile.role = "heavy";
  const a = add(155, -32, "assault"), b = add(155, 32);
  advance(10);
  assert.equal(e.order.side, 0);
  assert.equal(a.order.side, -b.order.side);
  assert.ok(a.vy < 0 && b.vy > 0);
  assert.equal(a.order.id, b.order.id);
  // The first shot precedes the order. Allow two more shot intervals at
  // the equipped weapon's cadence, rounding each up to a simulation tick.
  const interval = Math.ceil(1 / e.weapon.rate / .05);
  for (let i = 0; i < 2 * interval && !e.order.pause; i++) advance(1);
  const rounds = () => g.state.bullets.filter(shot => shot.srcId === e.id).length;
  assert.equal(e.order.pause, 1.2);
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
  const { g, add, advance } = squadContact({ gradualSight: true, squadSize: 2, detectNear: 1, detectFar: 1, stillGain: 75 });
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

test("V2 enemies and allies react to an imminent airburst after the reaction delay", () => {
  const { g, b, tick } = squadGame({ dodgeFrag: true, dodgeDelay: .25 });
  Object.assign(g.player, { x: 1000, y: 1000 });
  const e = g.enemy(100);
  g.key("Digit3");
  g.mouse(0, "mousedown");
  g.tactics.tick(2.6, [], g.hurt, g.emitSound);
  g.input.mouseBX = g.size[0] / 2 + 180;
  g.input.mouseBY = g.size[1] / 2;
  g.release("Digit3");
  const bomb = g.tactics.flights[0];
  assert.ok(bomb.fuse < bomb.flight && bomb.x < 1110);
  Object.assign(b, { x: bomb.x + 10, y: bomb.y + 5 });
  Object.assign(e, { x: bomb.x - 10, y: bomb.y - 5 });
  g.tactics.tick(.2, [], g.hurt, g.emitSound);
  tick();
  g.updateEnemies(.05);
  assert.ok(!b.dodge && !e.dodge);
  g.tactics.tick(.05, [], g.hurt, g.emitSound);
  tick();
  g.updateEnemies(.05);
  assert.equal(b.dodge.threat, bomb);
  assert.equal(e.dodge.threat, bomb);
});

test("V2 a landed grenade allows a delayed physical escape before detonation", () => {
  const { g, e } = portContact(100, 0, { regularWeight: 100, heavyWeight: 0, assaultWeight: 0, sniperWeight: 0 });
  g.input.mouseBX = g.size[0] / 2 + 100;
  g.input.mouseBY = g.size[1] / 2;
  e.shootCd = 20;
  g.key("Digit3");
  g.release("Digit3");
  const bomb = g.tactics.flights[0];
  for (let i = 1; i <= 61; i++) {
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

test("Injection snow steps follow the foot surface even with hidden tracks", () => {
  const g = game({ villa: true, keepMap: true, display: {}, settings: { mapSeed: 7183, footprintAlpha: 0 } });
  const sandbox = { window: {} }, calls = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-steps.js"), "utf8"), sandbox);
  g.audio.steps = sandbox.window.createPortSteps(() => {}, name => calls.push(name));
  const step = (x, y) => {
    Object.assign(g.player, { x, y });
    g.footContact(g.player, 0);
  };
  const { playerSpawn, buildings: [room], pickup } = g.world;
  step(playerSpawn.x, playerSpawn.y);
  step(room.x + room.w / 2, room.y + room.h / 2);
  step(pickup.x, pickup.y);
  g.world.snow = false;
  step(playerSpawn.x, playerSpawn.y);
  assert.deepEqual(calls, ["snowStep", "concreteStep", "concreteStep", "concreteStep"]);
});

test("V2 step clips follow the speaker's roof, rain, range, stereo side and cover", () => {
  const { player, debug } = game({ port: true });
  const sandbox = { window: {}, Math: Object.assign(Object.create(Math), { random: () => 0.5 }) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-steps.js"), "utf8"), sandbox);
  const calls = [];
  const createSteps = () => sandbox.window.createPortSteps(() => {}, (name, x, y, opts) => calls.push({ name, ...opts }));
  const steps = createSteps();
  const room = { x: player.x - 10, y: player.y - 10, w: 20, h: 20 };
  const step = (actor, rain) => {
    calls.length = 0;
    steps.contact(actor, player, [room], rain, debug.settings, () => true);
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
  assert.ok(calls[0].pan > 0);
  enemy.x = player.x - 75;
  // Start both samples with the same clip history so only cover affects gain.
  calls.length = 0;
  createSteps().contact(enemy, player, [room], 1, debug.settings, () => true);
  createSteps().contact(enemy, player, [room], 1, debug.settings, () => false);
  const [clear, blocked] = calls;
  assert.ok(blocked.pan < 0);
  assert.equal(blocked.offset, clear.offset);
  assert.ok(Math.abs(blocked.base / clear.base - 0.35) < 1e-10);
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
  for (let i = 1; i <= 60; i++) g.frame(i * 50);
  assert.deepEqual(heard, ["pin", "grenade"]);
  g.key("Digit4");
  g.release("Digit4");
  for (let i = 61; i <= 85; i++) g.frame(i * 50);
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
    assert.equal(gun.fullAuto, auto);
    gun.ammo = 1;
    gun.reserve = 0;
    for (let i = 0; i < 3; i++) {
      g.input.lmbPressed = true;
      g.updatePlayer(.1, 0, 0);
    }
    assert.deepEqual(heard, ["empty"]);
  }
});

test("V2 missed straight and curved rounds sound once at their final ground position", () => {
  const g = game({ port: true, settings: { mapSeed: 18, waterfront: true } });
  const hits = [];
  g.audio.effects = { impact: (kind, x, y) => hits.push([kind, x, y]) };
  g.state.enemies = [];
  g.props.items.length = 0;
  g.fireBullet("ally", 1000, 1000, 1, 0, 0, 20);
  g.fireBullet("player", 1000, 1000, 0, 1, 0, 20);
  const curved = g.state.bullets[1];
  assert.ok(curved.drift);
  g.updateBullets(1);
  assert.equal(hits.length, 0);
  g.updateBullets(.2);
  g.updateBullets(.2);
  assert.deepEqual(hits, [["ground", 1682, 1000], ["ground", curved.x, curved.y]]);
  g.fireBullet("ally", 1000, 710, 0, -1, 0, 20);
  g.fireBullet("ally", 1400, 1000, 1, 0, 0, 20);
  g.updateBullets(1.2);
  assert.equal(hits.length, 2);
});

test("V2 hits on the final frame suppress ground audio, including fully blocked rounds", () => {
  const { g, e } = portContact(45, 0, { lowProtection: 100 });
  const hits = [];
  g.audio.effects = { impact: kind => hits.push(kind) };
  const shoot = () => {
    g.fireBullet("player", 1000, 1000, 1, 0, 0, 20, { ttl: .1 });
    g.updateBullets(.1);
    assert.equal(g.state.bullets.length, 0);
  };
  const hp = e.hp;
  shoot();
  assert.ok(e.hp < hp);
  const cover = { kind: "wall", x: 1020, y: 980, w: 8, h: 40 };
  g.covers.push(cover);
  shoot();
  cover.kind = "car";
  shoot();
  Object.assign(cover, { kind: "barrier", low: true, seeThrough: true });
  shoot();
  assert.deepEqual(hits, ["wall", "car", "barrier"]);
});

test("V2 ricochets use four distinct clips, directional range and a separate cooldown", () => {
  const calls = [], loaded = [];
  const sandbox = { window: {}, Math: Object.assign(Object.create(Math), { random: () => 0 }) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-effects.js"), "utf8"), sandbox);
  let time = 0;
  const effects = sandbox.window.createPortEffects((name, file) => loaded.push(file),
    (name, x, y, opts) => calls.push({ name, ...opts }), null, () => time);
  assert.equal(loaded.filter(file => file.endsWith("/bullet_ricochet.mp3")).length, 1);
  const hit = (kind, x) => effects.impact(kind, x, 0, { x: 0, y: 0 }, { metalVolume: 45 });
  hit("ground", 1500);
  hit("wall", 500);
  hit("ground", -682);
  hit("stone", 20);
  hit("car", 20);
  assert.deepEqual(calls.map(c => c.name), ["ricochet", "car"]);
  assert.ok(calls[0].pan < 0 && calls[0].radius > 682);
  for (const kind of ["wall", "stone", "pillar", "barrier"]) {
    time += .1;
    hit(kind, 50);
    assert.ok(calls.at(-1).pan > 0);
  }
  const clips = calls.filter(c => c.name === "ricochet");
  assert.equal(clips.length, 5);
  assert.equal(new Set(clips.map(c => c.offset)).size, 4);
  assert.ok(clips.every((c, i) => c.base > 0 && c.offset !== clips[i-1]?.offset));
});

function actionEffects(g) {
  const calls = [], files = [], sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-effects.js"), "utf8"), sandbox);
  g.audio.effects = sandbox.window.createPortEffects((name, file) => files.push(file),
    (name, x, y, opts) => {
      const track = { name, x, y, ...opts, update(level, pan) { this.level = level; this.pan = pan; },
        stop() { this.stopped = true; } };
      calls.push(track);
      return track;
    }, () => {}, () => g.state.time);
  return { calls, files, names: () => calls.map(c => c.name.replace(/\d+$/, "")) };
}

test("V2 action effects load every MP3, preview independently, avoid repeats and throttle bursts", async () => {
  const g = game({ port: true });
  const { calls, files } = actionEffects(g);
  const clips = files.filter(f => f.includes("/oom-sfx-01/"));
  assert.equal(new Set(clips).size, 34);
  for (const f of clips) assert.ok(fs.existsSync(path.join(__dirname, "..", f)), f);
  const s = g.debug.settings, fx = g.audio.effects;
  for (const name of ["flyby","bodyHit","woodHit","snowHit","bodyFall","roll","slide","snowSlide",
    "kick","bounce","smokeHiss","medkit"]) {
    assert.ok(await fx.listen(name, s));
    assert.ok(calls.at(-1).base > 0 && calls.at(-1).pan === 0);
    assert.equal(await fx.listen(name, { ...s, [name+"Volume"]: 0 }), false);
    assert.ok(calls.at(-1).stopped);
  }
  const hit = d => fx.impact("wood", g.player.x+d, g.player.y, g.player, s);
  hit(-80);
  hit(-80);
  g.state.time += .1;
  hit(500);
  hit(80);
  assert.equal(calls.length, 14);
  assert.notEqual(calls[12].name, calls[13].name);
  assert.ok(calls[12].pan < 0 && calls[13].pan > 0);
});

test("V2 enemy rounds only whizz at closest approach, never through walls or on direct hits", () => {
  const g = game({ port: true });
  g.state.enemies = [];
  Object.assign(g.player, { x:1000, y:1000, invulnT:0 });
  const { names } = actionEffects(g);
  const fire = offset => g.fireBullet("enemy", 965, 1000+offset, 1, 0, 0, 10);
  fire(12);
  g.updateBullets(.04);
  assert.deepEqual(names(), []);
  g.updateBullets(.04);
  g.updateBullets(.04);
  assert.deepEqual(names(), ["flyby"]);
  g.state.time += .2;
  g.covers.push({ kind:"wall", x:990, y:1005, w:4, h:20 });
  fire(12);
  fire(34);
  fire(0);
  g.updateBullets(.1);
  assert.deepEqual(names(), ["flyby","ricochet","bodyHit"]);
  g.state.time += .2;
  g.player.invulnT = .5;
  fire(0);
  g.updateBullets(.1);
  assert.equal(names().length, 3);
});

test("V2 a kick, fatal bullet and fall each sound once", () => {
  const { g, e } = portContact(14, 0);
  const { names } = actionEffects(g);
  g.input.mouseBX = g.size[0];
  g.key("KeyF");
  assert.deepEqual(names(), []);
  g.updatePlayer(.15, 760, 865);
  g.fireBullet("player", 1000, 1000, 1, 0, 0, e.hp);
  g.updateBullets(.05);
  g.updateEnemies(.01);
  g.updateEnemies(.01);
  assert.deepEqual(names(), ["kick","bodyHit","bodyFall"]);
});

test("Injection selects snow sounds at the actual slide and bullet positions", () => {
  const g = game({ villa:true, display:{}, settings:{ mapSeed:7183 } });
  g.state.enemies = [];
  const { names } = actionEffects(g);
  const { playerSpawn, pickup } = g.world;
  for (const site of [playerSpawn, pickup]) {
    Object.assign(g.player, { x:site.x, y:site.y, rollCd:0, rollT:0, dodge:null });
    g.key("ShiftLeft"); g.key("KeyD"); g.key("Space");
    g.fireBullet("ally", site.x-31, site.y, 1, 0, 0, 20, {ttl:.05});
    g.updateBullets(.05);
    g.state.time += .2;
  }
  assert.deepEqual(names(), ["snowSlide","snowHit","slide","ricochet"]);
});

test("V2 frag contacts follow rebounds and landing but stop at the fuse", () => {
  for (const fuse of [.12,.35,3]) {
    const g = game({ port:true, settings:{fragFuse:3} });
    Object.assign(g.player, { x:1000, y:1000 });
    g.covers.push({x:1030,y:960,w:10,h:80});
    const t = g.tactics, contacts = [];
    t.begin("Digit3");
    t.arm();
    t.tick(3-fuse, [], () => {}, g.emitSound);
    t.release("Digit3", {x:1,y:0,dx:180,dy:0});
    const tick = dt => t.tick(dt, [], () => {}, g.emitSound, null, null, x => contacts.push(x));
    tick(.25); tick(.85);
    assert.equal(contacts.length, fuse < .2 ? 0 : fuse < 1 ? 1 : 2);
  }
});

test("V2 treatment stops on damage and smoke follows its cloud until fade, pause or reset", () => {
  const g = game({ port:true, settings:{smokeTime:2} });
  g.state.enemies = [];
  Object.assign(g.player, {x:1000, y:1000});
  const { calls, names } = actionEffects(g);
  g.tactics.begin("Digit4");
  g.tactics.release("Digit4", {x:1,y:0,dx:50,dy:0});
  g.tactics.tick(1, [], g.hurt, g.emitSound);
  const cloud = g.tactics.clouds[0];
  cloud.age = .7;
  g.player.hp = 60;
  g.key("Digit5");
  g.frame(50);
  g.frame(100);
  const [smoke, kit] = calls;
  assert.deepEqual(names(), ["smokeHiss","medkit"]);
  assert.ok(smoke.loop && smoke.pan > 0);
  const level = smoke.level;
  g.hurt(g.player, 5, 1, 0);
  cloud.age = 1.8;
  g.frame(150);
  assert.ok(kit.stopped && smoke.level < level);
  cloud.age = 1.99;
  g.frame(200);
  assert.ok(smoke.stopped);
  g.key("Space");
  assert.equal(names().at(-1), "roll");
  cloud.age = .5;
  g.tactics.clouds.push(cloud);
  g.frame(250);
  g.blur();
  g.frame(300);
  assert.ok(calls.at(-1).stopped);
  g.state.focused = true;
  g.frame(350);
  assert.equal(calls.length, 5);
  g.restart();
  assert.ok(calls.at(-1).stopped);
});

test("V2 metal impacts are directional, rate limited and respect muted wood impacts", () => {
  const sandbox = { window: {} }, hits = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-effects.js"), "utf8"), sandbox);
  let time = 0;
  const effects = sandbox.window.createPortEffects(() => {}, (name,x,y,opts) => hits.push({ name, ...opts }), null, () => time);
  const hit = (kind, x) => effects.impact(kind, x, 0, {x:0,y:0}, {metalVolume:45});
  hit("wood", 10);
  hit("truck", 500);
  hit("container", -90);
  hit("car", 50);
  time += .1;
  hit("tank", 150);
  assert.equal(hits.length, 2);
  assert.ok(hits[0].pan < 0 && hits[1].pan > 0);
  time += .1;
  hit("car", 50);
  time += .1;
  hit("truck", -50);
  assert.deepEqual(hits.map(h => h.name), ["metal", "metal", "car", "car"]);
  assert.ok(hits[2].base > 0 && hits[2].offset + hits[2].duration < 1.8);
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
  assert.ok(Math.abs(e.recognition - .015) < 1e-6);
  g.key("ShiftLeft");
  g.updatePlayer(.05, 760, 865);
  assert.equal(g.player.sneaking, false);
  assert.equal(g.player.vx, 70);
});

test("V2 contextual melee respects facing, awareness and walls without charging misses", () => {
  const { g, e } = portContact(14, 0);
  g.input.mouseBX = 0;
  g.key("KeyF");
  assert.equal(g.player.melee, null);
  e.angle = 0;
  e.aware = 1;
  g.key("KeyF");
  assert.equal(g.player.melee, null);
  e.aware = 0;
  g.covers.push({ x: 1006, y: 980, w: 2, h: 40 });
  g.input.mouseBX = g.size[0];
  for (const code of ["KeyF", "KeyQ"]) g.key(code);
  assert.equal(g.player.melee, null);
  assert.equal(g.player.stamina, 100);
  g.covers.length = 0;
  g.key("KeyF");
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
  g.key("KeyF");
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
  g.key("KeyF");
  assert.equal(g.player.melee, null);
  g.player.stamina = 15;
  g.covers.push({ x: 1030, y: 980, w: 2, h: 40 });
  g.key("KeyF");
  g.updatePlayer(.15, 760, 865);
  for (let i = 0; i < 6; i++) g.updateEnemies(.05);
  assert.ok(e.x <= 1025 && e.x > 1014 && e.stagger > 0);
});

test("V2 only F triggers melee while classic Q still forces a kick", () => {
  const { g, e } = portContact(14, 0);
  e.angle = 0;
  g.input.mouseBX = g.size[0];
  for (const code of ["KeyJ", "KeyK", "KeyQ", "KeyV"]) {
    g.key(code);
    assert.equal(g.player.melee, null);
  }
  g.key("KeyF", true);
  assert.equal(g.player.melee, null);
  assert.equal(g.player.stamina, 100);
  g.key("KeyF");
  assert.ok(g.player.melee.silent);
  const classic = game();
  classic.enemy(14).angle = 0;
  classic.input.mouseBX = classic.size[0];
  classic.key("KeyQ");
  assert.equal(classic.player.melee.kind, "kick");
});

test("V2 side and rear throws disarm one target until recovery, even when alerted", () => {
  for (const [angle, kinds, duration, damage, stun] of [
    [Math.PI / 2, ["sweep", "hipThrow"], .65, 10, 2],
    [-Math.PI / 2, ["sweep", "hipThrow"], .65, 10, 2],
    [0, ["pull", "trip"], .75, 15, 2.5],
  ]) {
    const { g, e } = portContact(14, 0);
    const other = g.enemy(17);
    const otherHp = other.hp;
    Object.assign(e, { angle, state: "engage", aware: 2, hp: 60 });
    g.input.mouseBX = g.size[0];
    g.key("KeyF");
    const m = g.player.melee;
    assert.ok(kinds.includes(m.kind));
    assert.equal(m.duration, duration);
    assert.equal(g.player.stamina, 85);
    assert.equal(g.player.kickCd, 2);
    assert.equal(m.target, e);
    g.key("KeyD");
    g.input.lmb = true;
    g.updatePlayer(m.contact, 760, 865);
    assert.equal(g.player.x, 1000);
    assert.equal(g.state.bullets.length, 0);
    assert.equal(e.hp, 60 - damage);
    assert.equal(e.stagger, stun);
    assert.equal(other.hp, otherHp);
    g.state.enemies = [e];
    g.input.lmb = false;
    g.release("KeyD");
    g.updatePlayer(duration - m.contact, 760, 865);
    const { x, y } = e;
    g.updateEnemies(.5);
    assert.equal(e.down.age, g.soldier.fallTime);
    g.updateEnemies(stun - .75);
    assert.ok(e.down.age > 0 && e.down.age < g.soldier.fallTime);
    assert.deepEqual([e.x, e.y], [x, y]);
    assert.equal(g.state.bullets.length, 0);
    assert.ok(!g.state.corpses.some(c => c.kind === "body"));
    g.updateEnemies(.25);
    assert.equal(e.down, null);
    assert.equal(e.stagger, 0);
  }
});

test("V2 throws are nonlethal, cannot chain on a prone target and allow a finishing shot", () => {
  const { g, e } = portContact(15, 0, {regularWeight:100, assaultWeight:0, heavyWeight:0, sniperWeight:0});
  Object.assign(e, { angle: 0, aware: 1, hp: 8 });
  g.input.mouseBX = g.size[0];
  g.key("KeyF");
  g.updatePlayer(.75, 760, 865);
  g.updateEnemies(.6);
  assert.equal(e.hp, 1);
  const down = e.down;
  assert.ok(down);
  assert.equal(g.loadout.ground.length, 0);
  down.sprite = {}; // The settled pose still shows the slung weapon.
  g.updatePlayer(1.3, 760, 865);
  assert.equal(g.player.kickCd, 0);
  g.key("KeyF");
  assert.equal(g.player.melee, null);
  g.fireBullet("player", 1000, 1000, 1, 0, 0, 12);
  g.updateBullets(.05);
  g.updateEnemies(.01);
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.state.corpses.find(c => c.kind === "body").fall, down);
  assert.equal(down.sprite, null);
  assert.equal(g.loadout.ground.length, 1);
  assert.equal(g.loadout.ground[0].id, e.weapon.definition.id);
});

test("V2 corner melee checks the aim hemisphere, range and contact path", () => {
  const { g, e } = portContact(0, 20);
  e.angle = 0;
  g.input.mouseBX = g.size[0];
  e.x -= .1;
  g.key("KeyF");
  assert.equal(g.player.melee, null);
  e.x = 1000;
  e.y = 1021;
  g.key("KeyF");
  assert.equal(g.player.melee, null);
  e.y = 1020;
  assert.equal(g.player.stamina, 100);
  g.key("KeyF");
  assert.ok(g.player.melee.move);
  const hp = e.hp;
  g.covers.push({ x: 980, y: 1009, w: 40, h: 2 });
  g.updatePlayer(.65, 760, 865);
  assert.equal(e.hp, hp);
  assert.ok(!e.down);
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

function snowScene() {
  const flakes = [], erased = [];
  const ctx = {
    globalAlpha: 1,
    setTransform() {}, beginPath() {}, fill() {},
    arc(x,y,r) { flakes.push([x,y,r,0,r,this.globalAlpha]); },
    ellipse(x,y,r,h,angle) { flakes.push([x,y,r,angle,h,this.globalAlpha]); },
    drawImage(tile,x,y,w,h) { flakes.push([x+w/2,y+h/2,w/2,0,h/2,this.globalAlpha]); },
    fillRect(...rect) {
      if (this.globalCompositeOperation === "destination-out") erased.push([this.globalAlpha, ...rect]);
    },
  };
  const brush = { createRadialGradient: () => ({addColorStop() {}}), fillRect() {} };
  let first = true;
  const sandbox = { window: {}, performance: { now: () => 1000 },
    document: { createElement() {
      const target = first ? ctx : brush;
      first = false;
      return {getContext: () => target};
    } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-weather.js"), "utf8"), sandbox);
  return { weather: sandbox.window.createPortWeather(), ctx, flakes, erased, sandbox };
}

test("Villa flakes animate outside open rooms without wet reflections or rain audio", () => {
  let now = 0;
  const { weather, flakes, erased, sandbox } = snowScene();
  sandbox.performance.now = () => now;
  const map = { villa: true, covers: [] };
  const settings = { weather: "小雪", snowAmount: 100, windAngle: 18, windChange: 20,
    rainAmount: 100, wetGloss: 45, boltTime: .22, boltLight: 65 };
  weather.reset(map);
  weather.configure(480, 360, settings);
  const room = { x: 20, y: 30, w: 144, h: 92 };
  const climate = new Float32Array(4);
  const draw = () => weather.draw(0, 0, {}, [{ room, sprite: { alpha: 0 } }], [], climate);
  assert.equal(draw(), true);
  assert.equal(map.snow, true);
  assert.equal(weather.rainIntensity, 0);
  assert.equal(climate[1], 0);
  assert.deepEqual(erased, [[1, 20, 30, 144, 92]]);
  assert.ok(flakes.length > 0 && flakes.every(pair => pair.every(Number.isFinite)));
  const first = flakes.splice(0);
  now = 100;
  assert.equal(draw(), true);
  assert.notDeepEqual(flakes, first);
  const heavy = {...settings, weather: "大雪", heavySnowAmount: 180, heavySnowWind: 40,
    heavySnowNear: 48, heavySnowFar: 30 };
  weather.configure(480, 360, heavy);
  flakes.length = 0;
  assert.equal(draw(), true);
  assert.equal(weather.mode, "大雪");
  assert.equal(weather.rainIntensity, 0);
  assert.equal(climate[1], 0);
  assert.ok(flakes.length > first.length * 1.5 && flakes.every(pair => pair.every(Number.isFinite)));
  assert.equal(flakes.length, 360);
  weather.configure(480, 360, {...settings, weather: "晴天"});
  assert.equal(map.snow, false);
  assert.equal(draw(), true);
  assert.equal(draw(), false);
});

test("Villa snow has four camera depths, independent fall and tumble, and local gusts", () => {
  function simulate(wind) {
    const { weather, ctx, flakes } = snowScene();
    weather.reset({villa:true, seed:7183, covers:[]});
    weather.configure(480, 360, {weather:"大雪", heavySnowAmount:200,
      heavySnowWind:wind, heavySnowFar:30, heavySnowNear:48, windAngle:0});
    return (time, x=0) => {
      weather.flakes(ctx,x,0,time);
      assert.equal(ctx.globalAlpha,1);
      return flakes.splice(0);
    };
  }
  const calm = simulate(0), gust = simulate(40);
  const first = calm(0);
  assert.equal(first.length,400);
  assert.deepEqual(first,gust(0));
  const panned = calm(0,10);
  // Snow is drawn in world coordinates. Subtract camera motion to get screen displacement.
  const depths = panned.map((f,i) => (first[i][0] - f[0] + 10)/10).filter(d => d>0);
  for (const [lo,hi] of [[1,1.03],[1.03,1.1],[1.1,1.28],[1.32,1.62]]) {
    assert.ok(depths.filter(d=>d>=lo && d<hi).length >= 15);
  }
  calm(0,0);
  const still = calm(.1), windy = gust(.1);
  const drift = windy.map((f,i)=>f[0]-still[i][0]);
  assert.ok(drift.some(d=>d > .1) && drift.some(d=>d < -.1));
  const speeds = still.slice(0,120).map((f,i)=>Math.round((f[1]-first[i][1])*10));
  assert.ok(new Set(speeds).size >= 8);
  assert.ok(still.filter((f,i)=>Math.abs(f[5]-first[i][5]) > .01).length > 100);
  assert.ok(still.some((f,i)=>f[3] !== first[i][3] && f[4] !== first[i][4]));
  const again = calm(.1);
  assert.deepEqual(still,again);
});

test("Private helicopter downwash scatters nearby flakes and leaves distant snow alone", () => {
  const { weather, ctx, flakes }=snowScene();
  weather.reset({villa:true,seed:7183,covers:[]});
  weather.configure(480,360,{weather:"大雪",heavySnowAmount:200,
    heavySnowWind:0,heavySnowFar:0,heavySnowNear:0,windAngle:0});
  weather.flakes(ctx,0,0,0);
  const before=flakes.splice(0);
  const rotor={x:240,y:180,radius:110,power:1};
  weather.flakes(ctx,0,0,.05,false,null,rotor);
  let moved=0;
  for(let i=0;i<flakes.length;i++) {
    const distance=([x,y])=>Math.hypot(x-rotor.x,y-rotor.y);
    const a=distance(before[i]), b=distance(flakes[i]);
    if(a>=rotor.radius) assert.equal(b,a);
    else if(b>a) moved++;
  }
  assert.ok(moved>40);
});

function flightSnow(settings, mask = false) {
  const { weather, ctx, flakes, sandbox } = snowScene();
  weather.reset({villa:true, seed:7183, covers:[]});
  weather.configure(480,360,settings);
  return (ms, wake) => {
    if (mask) {
      sandbox.performance.now = () => ms;
      weather.draw(0,0,{},[],[],new Float32Array(4),wake);
    } else weather.flakes(ctx,0,0,ms/1000,false,wake);
    return flakes.splice(0);
  };
}

test("Villa prop wash follows each transport and disturbs nearby layers first", () => {
  const g = game({villa:true, intro:true, display:{}, keepMap:true, settings:{mapSeed:7183,airShake:0}});
  const s = g.debug.settings;
  const view = g.extractionView;
  const intro = flightSnow(s,true), canvas = flightSnow(s), calm = flightSnow(s);
  view.tick(view.prologueTime,g.state,g.mission,g.player);
  assert.deepEqual(intro(0,view.pass.wake),calm(0));
  canvas(0);
  view.tick(s.jumpFly*.62,g.state,g.mission,g.player);
  const { wake, shake } = view.pass;
  assert.equal(shake,0);
  assert.equal(wake.delta,0);
  const disturbed = intro(50,wake);
  assert.deepEqual(disturbed,canvas(50,wake));
  const normal = calm(50);
  const moved = disturbed.map((p,i) => Math.hypot(p[0]-normal[i][0],p[1]-normal[i][1]));
  assert.ok(moved.slice(252).some(d=>d>2));
  assert.ok(moved.slice(0,126).every(d=>d<.5));
  assert.ok(moved.slice(252).some(d=>d===0));
  view.tick(.9,g.state,g.mission,g.player);
  assert.deepEqual(intro(100,view.pass.wake),canvas(100,view.pass.wake));

  // The supply pass travels right to left. Both tracks should push snow
  // leftwards, with different lateral velocities and streak angles.
  const drop = g.createAirdrop({x:0,y:108},{x:200,y:0},s);
  drop.advance(s.airFlyTime*.62 + .25);
  const reverse = drop.pass.wake;
  assert.equal(reverse.ux,-1);
  const sample = (settings, wake) => {
    const draw = flightSnow(settings,true);
    draw(0);
    return draw(50,wake);
  };
  const blown = sample(s,reverse);
  for (const prop of reverse.propellers) {
    const track = blown.filter((p,i) => Math.abs(180-normal[i][1]-prop.across)<55 &&
      p[0]<normal[i][0]-2);
    assert.ok(track.length>5);
    assert.ok(new Set(track.map(p=>Math.round(p[3]*10))).size>3);
  }
  assert.ok(blown.some((p,i)=>p[1]-normal[i][1]>2));
  assert.ok(blown.some((p,i)=>p[1]-normal[i][1]<-2));
  assert.deepEqual(sample({...s,snowWake:0},reverse),normal);
  const light = {...s,weather:"小雪"};
  assert.notDeepEqual(sample(light,reverse),sample(light));
  assert.equal(sample({...s,weather:"晴天"},reverse).length,0);
});

test("Villa wake dissipates without pulling flakes back to their pre-flight positions", () => {
  const g = game({villa:true, intro:true, display:{}, keepMap:true, settings:{mapSeed:7183}});
  // Freeze natural drift to isolate motion imparted by the aircraft.
  const s = {...g.debug.settings,heavySnowFar:0,heavySnowNear:0};
  const short = flightSnow({...s,snowWakeTime:.5}), long = flightSnow({...s,snowWakeTime:3});
  const drop = g.createAirdrop({x:0,y:108},{x:200,y:0},s);
  drop.advance(s.airFlyTime*.62 - .4);
  const positions = flakes => flakes.map(([x,y])=>[x,y]);
  const before = positions(short(0,drop.pass.wake));
  long(0,drop.pass.wake);
  let settled, rolling;
  for (let ms=50;ms<=1500;ms+=50) {
    drop.advance(.05);
    settled = positions(short(ms,drop.pass.wake));
    rolling = positions(long(ms,drop.pass.wake));
  }
  assert.notDeepEqual(settled,before);
  drop.advance(.05);
  assert.deepEqual(positions(short(1550,drop.pass.wake)),settled);
  assert.notDeepEqual(positions(long(1550,drop.pass.wake)),rolling);
  assert.deepEqual(positions(short(1600)),settled);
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

test("V2 catalog shares immutable definitions but not magazines, fire mode or shot history", () => {
  const g = game({ port: true, settings: { primaryWeapon: "GLOCK17" } });
  const [mp5, glock] = g.loadout.slots;
  assert.deepEqual([mp5.name, glock.name], ["MP5", "Glock 17"]);
  assert.deepEqual([mp5.definition.caliber, glock.definition.caliber], ["9mm", "9mm"]);
  assert.ok(Object.isFrozen(mp5.definition.modes.Auto));
  const other = g.createLoadout(() => 0);
  assert.equal(mp5.definition, other.active.definition);
  g.key("Digit1");
  g.input.lmbPressed = true;
  g.updatePlayer(.01, 0, 0);
  assert.deepEqual([mp5.ammo, mp5.fullAuto, mp5.bloom], [29, false, .03]);
  assert.deepEqual([other.active.ammo, other.active.fullAuto, other.active.bloom], [30, true, 0]);
});

test("V2 primary selection applies next round on either map, live tuning stays model-specific", () => {
  for (const villa of [false, true]) {
    const g = game({ port: true, villa, display: {}, settings: { mapSeed: 7183 } });
    g.debug.update({ primaryWeapon: "AKM", akmRate: 1000 / 137, akmDamage: 32 }, g.applyDebug);
    assert.deepEqual([g.loadout.active.name, g.loadout.active.rate], ["MP5", 12]);
    g.restart();
    const [akm, glock] = g.loadout.slots;
    assert.deepEqual([akm.name, akm.definition.caliber, akm.ammo, akm.reserve], ["AKM", "7.62×39mm", 30, 90]);
    assert.equal(akm.rate, 1000 / 137);
    g.debug.update({ smgDamage: 99, akmAutoHip: 12, akmSingleHip: 4 }, g.applyDebug);
    assert.deepEqual([akm.damage, glock.damage, g.loadout.spread()], [32, 16, 12]);
    g.loadout.select(0, g.player, g.input);
    assert.equal(g.loadout.spread(), 4);
    g.debug.update({ primaryWeapon: "MP5" }, g.applyDebug);
    g.restart();
    assert.deepEqual([g.loadout.active.name, g.loadout.active.damage], ["MP5", 99]);
  }
});

test("V2 AKM fire, selector, flight and recovery are independent of subsequent swaps", () => {
  const g = game({ port: true, settings: { primaryWeapon: "AKM" } });
  const gun = g.loadout.active;
  const shots = [];
  g.audio.playAt = name => shots.push(name);
  g.input.lmb = true;
  g.updatePlayer(.01, 0, 0);
  const bullet = g.state.bullets[0];
  assert.equal(bullet.damage, 20);
  assert.equal(g.player.fireCd, 1 / 9);
  assert.equal(g.loadout.spread(), 10.18);
  assert.deepEqual(shots, ["akm"]);
  const trajectory = { ...bullet.drift };
  g.updatePlayer(1 / 9, 0, 0);
  assert.equal(gun.ammo, 28);
  g.key("Digit1");
  g.updatePlayer(.4, 0, 0);
  assert.equal(gun.ammo, 28);
  assert.equal(g.loadout.spread(), 6);
  g.input.lmb = false;
  g.key("Digit2");
  g.updatePlayer(.4, 0, 0);
  g.debug.update({ akmDamage: 70, akmSingleDrift: 0 }, g.applyDebug);
  assert.equal(bullet.damage, 20);
  assert.deepEqual({ ...bullet.drift }, trajectory);
  g.updateBullets(.02);
  assert.ok(bullet.drift.distance > 0);
  g.key("Digit1");
  g.updatePlayer(.64, 0, 0);
  assert.ok(g.loadout.switching);
  g.updatePlayer(.01, 0, 0);
  assert.equal(g.loadout.active, gun);
  assert.equal(gun.fullAuto, false);
  assert.equal(gun.damage, 70);
});

test("V2 reload duration is captured at start and a swap cancels the transfer", () => {
  const g = game({ port: true, settings: { primaryWeapon: "AKM" } });
  const gun = g.loadout.active;
  gun.ammo = 2;
  g.key("KeyR");
  assert.equal(g.player.reloadT, 1.65);
  g.debug.update({ akmReloadTime: .75, pistolReloadTime: 2 }, g.applyDebug);
  g.updatePlayer(1.5, 0, 0);
  assert.deepEqual([gun.ammo, gun.reserve], [2, 90]);
  g.updatePlayer(.16, 0, 0);
  assert.deepEqual([gun.ammo, gun.reserve], [30, 62]);
  gun.ammo = 9;
  g.key("KeyR");
  assert.equal(g.player.reloadT, .75);
  g.key("Digit2");
  g.updatePlayer(1, 0, 0);
  assert.deepEqual([gun.ammo, gun.reserve], [9, 62]);
  g.loadout.active.ammo = 1;
  g.key("KeyR");
  assert.equal(g.player.reloadT, 2);
});

test("V2 a fast draw cannot bypass the previous gun's cooldown", () => {
  const g = game({ port: true, settings: { primaryWeapon: "AKM", akmRate: 1, pistolDrawTime: .1 } });
  g.input.lmbPressed = true;
  g.updatePlayer(.01, 0, 0);
  g.key("Digit2");
  g.updatePlayer(.1, 0, 0);
  assert.equal(g.loadout.active.name, "Glock 17");
  g.input.lmbPressed = true;
  g.updatePlayer(.1, 0, 0);
  assert.equal(g.loadout.active.ammo, 10);
  assert.equal(g.state.bullets.length, 1);
  g.input.lmbPressed = true;
  g.updatePlayer(.8, 0, 0);
  assert.equal(g.loadout.active.ammo, 9);
  assert.equal(g.state.bullets.length, 2);
});

test("V2 player gun rates and damage apply per weapon without changing enemy shots", () => {
  const g = game({ port: true });
  const [smg, pistol] = g.loadout.slots;
  assert.deepEqual([smg.rate, smg.damage, pistol.rate, pistol.damage], [12, 12, 6, 16]);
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

function squadGame(settings = {}) {
  const g = game({ port: true, allies: true, settings: { waterfront: false, ...settings } });
  g.state.enemies = [];
  const { x, y } = g.player;
  const [a, b] = g.allies.members;

  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      g.allies.tick(.05, g.state.enemies, g.debug.settings, () => true);
    }
  };
  return { g, a, b, x, y, tick };
}

test("V2 companions follow in separate lanes, pause, restart and leave classic play alone", () => {
  const { g, a, b, x, y } = squadGame();
  assert.equal(game().allies, undefined);
  g.key("KeyD");
  for (let i = 1; i <= 40; i++) g.frame(i * 50);
  assert.ok(a.x > x && a.x < g.player.x && b.x < a.x);
  assert.ok(a.y < y && b.y > y);
  const before = [a.x, a.y, b.x, b.y];
  g.key("Escape");
  g.frame(2050);
  assert.deepEqual([a.x, a.y, b.x, b.y], before);
  a.hp = 0;
  g.restart();
  assert.equal(g.allies.members.length, 2);
  assert.equal(g.allies.members[0].hp, 100);
  assert.equal(g.allies.members[1].rounds, 30);
});

test("V2 companions regroup after filing through a narrow doorway", () => {
  const { g, a, b, x, y, tick } = squadGame();
  g.covers.push({ x: x + 25, y: y - 120, w: 12, h: 110 },
    { x: x + 25, y: y + 10, w: 12, h: 110 });
  for (let i = 0; i < 140; i++) {
    if (i < 70) g.player.x += 2;
    tick();
    for (const actor of [a,b]) {
      if (actor.x > x + 25 && actor.x < x + 37) assert.ok(Math.abs(actor.y - y) <= 5.01);
    }
  }
  assert.ok(Math.abs(a.x - x - 89) < 4 && Math.abs(b.x - x - 70) < 4, [a.x-x,a.y-y,b.x-x,b.y-y].join());
  assert.ok(a.y < y - 15 && b.y > y + 15);
});

test("V2 support waits briefly then walks around a stationary squadmate", () => {
  const { a, b, x, y, tick } = squadGame();
  Object.assign(b, { x: x - 51, y: y - 85, following: true });
  tick(20);
  assert.equal(b.stepping, false);
  for (let i = 0; i < 90; i++) {
    const previous = [b.x, b.y];
    tick();
    assert.ok(Math.hypot(b.x - previous[0], b.y - previous[1]) <= 2.251);
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) > 11);
  }
  assert.ok(Math.hypot(b.x - x + 70, b.y - y - 44) < 3);
  assert.equal(b.following, false);
});

test("V2 a stale breadcrumb triggers local recovery and HOLD cancels the detour", () => {
  const { g, a, x, y, tick } = squadGame();
  g.covers.push({ x: x + 25, y: y - 42, w: 12, h: 84 });
  g.player.x += 160;
  tick(52);
  assert.ok(a.y < y - 15 && a.x < x + 25);
  const post = { x: a.x, y: a.y };
  g.allies.command(a, { kind: "hold", ...post, path: [] });
  tick(100);
  assert.deepEqual([a.x, a.y], [post.x, post.y]);
  g.allies.command(a, { kind: "follow" });
  tick(160);
  assert.ok(Math.hypot(a.x - x - 109, a.y - y + 41) < 3);
});

test("V2 a long wall escalates to a cached planner route after 1.5 seconds", () => {
  const { g, a, b, x, y, tick } = squadGame();
  b.hp = 0;
  Object.assign(a, { x, y, following: true });
  g.covers.push({ x: x + 25, y: y - 110, w: 12, h: 220 });
  g.player.x += 160;
  let calls = 0;
  g.patrolPlan.investigationPath = (_, goal) => {
    calls++;
    return [{ x, y: y - 130 }, { x: x + 60, y: y - 130 }, goal];
  };
  tick(29);
  assert.equal(calls, 0);
  tick(2);
  assert.equal(calls, 1);
  for (let i = 0; i < 160; i++) {
    tick();
    if (a.x >= x + 25 && a.x <= x + 37) assert.ok(a.y < y - 114);
  }
  assert.equal(calls, 1);
  assert.ok(Math.hypot(a.x - x - 109, a.y - y + 41) < 3);
});

test("V2 companions hold fire in stealth, respond to fire and reload independently", () => {
  const { g, a, b, tick } = squadGame({ useCover: false });
  const e = g.enemy(110);
  g.player.sneaking = true;
  tick(30);
  assert.ok(a.sneaking && b.sneaking);
  assert.equal(g.state.bullets.length, 0);
  e.shootT = .08;
  a.rounds = 1;
  tick(23);
  assert.ok(g.state.bullets.some(p => p.owner === "ally" && p.srcId === "02"));
  assert.ok(b.rounds < 30 && a.reload > 0);
  e.hp = 0;
  tick(28);
  assert.deepEqual([a.rounds, a.reserve, g.loadout.active.ammo], [30, 60, 30]);
});

test("V2 enemy acquires and hits a teammate, whose death is not a player loss or enemy kill", () => {
  const { g, a, b, x, y } = squadGame({ gradualSight: false, readyTime: 0, spread: 0, useCover: false });
  const e = g.enemy(100);
  Object.assign(a, { x: x + 45, y: y - 10, hp: 1, revives: 1 });
  Object.assign(e.profile, { role: "regular", spread: 0, damage: 14 });
  g.updateEnemies(.05);
  assert.equal(e.focusId, "02");
  assert.ok(g.state.bullets[0].vy < 0);
  g.updateBullets(.15);
  assert.equal(a.hp, 0);
  assert.equal(g.player.hp, 100);
  assert.equal(g.state.gameOver, false);
  assert.equal(g.state.enemies.length, 1);
  assert.equal(g.state.corpses.filter(c => c.kind === "body").length, 1);
  assert.equal(b.hp, 100);
  g.updateEnemies(.05);
  assert.equal(e.focusId, "player");
});

test("V2 squad respects friendly fire, wooden cover and smoke", () => {
  const { g, a, b, x, y, tick } = squadGame({ useCover: false });
  const e = g.enemy(100);
  g.fireBullet("player", a.x - 10, a.y, 1, 0, 0, 90);
  g.fireBullet("ally", x - 10, y, 1, 0, 0, 90);
  g.updateBullets(.03);
  assert.equal(a.hp, 100);
  assert.equal(g.player.hp, 100);
  g.state.bullets = [];
  g.covers.push({ kind: "wood", x: x + 25, y: y - 90, w: 8, h: 180 });
  tick(30);
  assert.equal(g.state.bullets.length, 0);
  g.covers.length = 0;
  g.tactics.clouds.push({ x: x + 45, y, r: 45, boundary: [{ x: x + 91, y }] });
  tick(30);
  assert.equal(g.state.bullets.length, 0);
  g.tactics.clouds.length = 0;
  tick(24);
  assert.equal(g.state.bullets.length, 0);
  g.player.shootT = .08;
  tick(25);
  assert.ok(a.rounds < 30 && b.rounds < 30);
  g.fireBullet("ally", e.x - 10, e.y, 1, 0, 0, 200);
  g.updateBullets(.04);
  assert.ok(e.hp <= 0);
});

test("V2 companions wait for a clear firing lane before spending ammunition", () => {
  const { g, a, b, x, y, tick } = squadGame({ useCover: false });
  b.hp = 0;
  g.enemy(100).confirmed = true;
  for (let i = 0; i < 20; i++) {
    Object.assign(a, { x: x - 30, y, angle: 0 });
    tick();
  }
  assert.equal(a.status, "让枪线");
  assert.equal(a.rounds, 30);
  tick(20);
  assert.ok(a.rounds < 30);
});

test("V2 companions take cover under fire and peek to return fire", () => {
  const { g, a, b, x, y, tick } = squadGame({ useCover: true });
  b.hp = 0;
  Object.assign(a, { x: x + 10, y: y - 30, angle: 0, underFire: .5 });
  Object.assign(g.enemy(100), { y: y - 30, confirmed: true });
  g.covers.push({ x: x + 28, y: y - 23, w: 12, h: 50 });
  tick();
  assert.equal(a.shelter?.phase, "move");
  tick(90);
  assert.ok(a.rounds < 30);
});

test("V2 port guards warn about hidden contact before confirmation and search only the last observed point", () => {
  const { g, e } = portContact(-100, 0);
  g.player.stepping = true;
  const advance = n => { for (let i = 0; i < n; i++) g.updateEnemies(.05); };
  advance(1);
  assert.equal(g.state.edgeIndicators[0].kind, "suspect");
  assert.equal(e.confirmed, false);
  advance(22);
  assert.equal(g.state.edgeIndicators[0].kind, "observe");
  assert.equal(g.alertness.score, 0);
  assert.equal(g.state.bullets.length, 0);
  g.covers.push({ x: 950, y: 950, w: 8, h: 100 });
  g.player.y += 25;
  advance(1);
  assert.equal(e.search.origin.y, 1000);
  assert.equal(e.confirmed, false);
  assert.equal(g.alertness.score, 0);
  g.covers.length = 0;
  g.player.y = 1000;
  e.angle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
  advance(27);
  assert.equal(g.state.edgeIndicators[0].kind, "spot");
  assert.equal(e.confirmed, true);
  assert.equal(g.state.bullets.length, 0);
});

test("V2 port patrol gives initiative to a walking team, but loud contact accelerates detection", () => {
  const { g, e } = portContact(100, 0);
  g.player.stepping = true;
  g.updateEnemies(.1);
  assert.ok(Math.abs(e.recognition - .1 / (1.2 + 2 * 100 / 170)) < 1e-6);
  g.emitSound("gun", g.player.x, g.player.y, 1, 440);
  g.updateEnemies(.05);
  const before = e.recognition;
  g.updateEnemies(.1);
  assert.ok(e.recognition - before > .1);
  const close = portContact(12, 0);
  close.g.player.sneaking = true;
  close.g.updateEnemies(.8);
  assert.equal(close.e.confirmed, true);
});

test("V2 companions delay movement independently, ignore small steps and bound running speed", () => {
  const { g, a, b, x, y, tick } = squadGame();
  const start = [a.x, a.y, b.x, b.y];
  assert.ok(Math.hypot(x - a.x, y - a.y) > 60);
  assert.ok(Math.hypot(x - b.x, y - b.y) > 80);
  g.player.x += 5;
  tick(30);
  assert.deepEqual([a.x, a.y, b.x, b.y], start);
  g.player.x += 12;
  tick(3);
  assert.deepEqual([a.x, a.y, b.x, b.y], start);
  tick(5);
  assert.ok(a.x > start[0] && b.x === start[2]);
  g.player.sprinting = true;
  for (let i = 0; i < 90; i++) {
    const previous = [a.x, a.y, b.x, b.y];
    g.player.x += 3.5;
    tick();
    assert.ok(Math.hypot(a.x - previous[0], a.y - previous[1]) <= 3.501);
    assert.ok(Math.hypot(b.x - previous[2], b.y - previous[3]) <= 3.501);
  }
  assert.ok(b.x > x);
});

test("V2 companions hold fire during observation, fight on confirmation and stand down after contact", () => {
  const { g, a, b, tick } = squadGame({ useCover: false });
  const e = g.enemy(90);
  Object.assign(e, { recognizing: true, recognition: .6 });
  tick(40);
  assert.equal(a.rounds + b.rounds, 60);
  Object.assign(e, { recognizing: false, recognition: 1, confirmed: true });
  tick(28);
  assert.ok(a.rounds < 30 && b.rounds < 30);
  e.confirmed = false;
  tick(44);
  const rounds = a.rounds + b.rounds;
  tick(30);
  assert.equal(a.rounds + b.rounds, rounds);
});

test("V2 staged insertion walks both companions into their actual spawn slots without advancing combat", () => {
  const g = game({ port: true, allies: true, intro: true, keepMap: true });
  const [a,b] = g.allies.members;
  const pose = actor => g.extractionView.deployment(actor, g.player);
  let frame = 0;
  const until = n => { while (frame < n) g.frame(++frame * 50); };
  until(50);
  assert.ok(g.extractionView.arrival.walk > 0 && !pose(a) && !pose(b));
  until(57);
  assert.ok(pose(a).stride.weight > 0 && !pose(b));
  until(65);
  assert.ok(pose(b).stride.weight > 0);
  until(106);
  for (const actor of [a,b]) {
    const p = pose(actor);
    assert.deepEqual([p.x, p.y], [actor.x, actor.y]);
    assert.ok(Math.cos(p.angle - actor.angle) > .999);
    assert.ok(g.patrolPathOpen(g.player.x, g.player.y, actor, 4.99));
  }
  assert.equal(g.state.time, 0);
  g.key("Space");
  until(108);
  assert.ok(!g.extractionView.introducing && g.state.time > 0);
  for (const actor of [a,b]) assert.deepEqual([actor.x, actor.y], [pose(actor).x, pose(actor).y]);
});

test("V2 teammates maintain fire while the player strafes at three engagement distances", () => {
  for (const distance of [100, 160, 190]) {
    const { g, a, b, y, tick } = squadGame();
    const enemy = g.enemy(distance);
    enemy.confirmed = true;
    const travel = [0, 0];
    for (let i = 0; i < 120; i++) {
      g.player.y = y + 26 * Math.sin(i * .07);
      const from = [a.x, a.y, b.x, b.y];
      tick();
      for (const [k, member] of [a,b].entries()) {
        travel[k] += Math.hypot(member.x - from[k*2], member.y - from[k*2+1]);
      }
    }
    assert.ok(travel[0] < 115 && travel[1] < 75, travel.join());
    assert.ok(a.rounds <= 22 && b.rounds <= 22);
    assert.ok(g.state.bullets.every(p => p.owner === "ally" && p.damage === 22));
  }
});

test("V2 teammates share a sighting behind a wall, never fire blind and forget its coordinates", () => {
  const { g, a, b, x, y, tick } = squadGame({ useCover: false });
  const enemy = g.enemy(120);
  Object.assign(enemy, { confirmed: true, focusId: "player" });
  g.covers.push({ x: x - 35, y: y - 100, w: 8, h: 92 });
  tick(2);
  assert.equal(a.target, null);
  assert.equal(b.target, enemy);
  assert.equal(a.info.attacking, "player");
  assert.equal(a.info.x, x + 120);
  g.covers.push({ x: x + 20, y: y - 200, w: 8, h: 400 });
  enemy.x += 20;
  enemy.confirmed = false;
  tick(22);
  assert.equal(a.info.x, x + 120);
  assert.equal(b.info.x, x + 120);
  assert.equal(a.rounds + b.rounds, 60);
  tick(40);
  assert.equal(a.info, null);
  assert.equal(b.info, null);
  assert.equal(a.rounds + b.rounds, 60);
});

test("V2 shared markers expire but the reported terrain stays dim behind cover", () => {
  const { g, a, b, tick } = squadGame();
  Object.assign(g.player, { x: 1000, y: 1000, angle: 0 });
  for (const [i, member] of [a, b].entries()) {
    Object.assign(member, { x: 1000, y: i ? 1060 : 940, angle: 0 });
    g.allies.command(member, { kind: "hold", x: member.x, y: member.y, path: [] }, "silent");
  }
  const e = g.enemy(120);
  g.covers.push({ x: 1040, y: 980, w: 12, h: 40 });
  g.updateExplored();
  const contacts = () => g.allies.sharedReports(g.state.enemies);
  assert.equal(g.isExploredAt(e.x, e.y), true);
  assert.equal(g.isExploredAt(e.x, e.y, false), false);
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  tick();
  assert.equal(a.target, e);
  assert.equal(b.target, e);
  assert.equal(contacts().length, 1);
  assert.deepEqual({ ...contacts()[0] }, { id: e.id, x: 1120, y: 1000, life: 3 });
  e.x += 10;
  tick();
  assert.equal(contacts()[0].x, 1120);
  tick();
  assert.equal(contacts()[0].x, 1130);
  g.covers.push({ x: 1070, y: 900, w: 10, h: 200 });
  e.x += 35;
  tick(30);
  assert.equal(contacts()[0].x, 1130);
  assert.ok(Math.abs(contacts()[0].life - 1.5) < 1e-8);
  assert.equal(g.isVisibleToPlayer(e.x, e.y), false);
  assert.equal(g.isExploredAt(1130, 1000), true);
  tick(30);
  assert.equal(contacts().length, 0);
  assert.equal(g.isExploredAt(1130, 1000), true);
  assert.equal(a.rounds + b.rounds, 60);
});

test("V2 moving scouts extend map orders without extending player sight or enemy accuracy", () => {
  const { g, a, b } = planningGame();
  const point = { x: 1460, y: 1000 };
  const boundary = g.sight.boundary;
  assert.equal(g.isExploredAt(point.x, point.y), false);
  assert.equal(g.orderDestination(a, point, false), null);
  Object.assign(a, { x: 1200, y: 1000 });
  Object.assign(b, { x: 1000, y: 1500, hp: 0 });
  g.updateExplored();
  assert.equal(g.sight.boundary, boundary);
  assert.equal(g.isExploredAt(1460, 1000), true);
  assert.equal(g.isExploredAt(1570, 1000), false);
  assert.equal(g.isExploredAt(1000, 1500), false);
  assert.ok(g.orderDestination(a, point, false));
  assert.equal(g.isVisibleToPlayer(1460, 1000), false);
  assert.equal(g.enemyShotTier(1460, 1000), 1);
  a.hp = 0;
  g.player.x = 1150;
  g.updateExplored();
  assert.equal(g.enemyShotTier(1460, 1000), 2);
  g.player.x = 1000;
  g.updateExplored();
  assert.equal(g.isExploredAt(1540, 1000), true);
  g.restart();
  assert.equal(g.isExploredAt(1540, 1000), false);
});

test("V2 shared terrain stops at smoke and intact walls and updates when cover breaks", () => {
  const { g, a, b } = squadGame();
  Object.assign(g.player, { x: 500, y: 1000, angle: 0 });
  Object.assign(a, { x: 1000, y: 1000 });
  b.hp = 0;
  const wood = { kind: "wood", x: 1060, y: 945, w: 10, h: 110, hp: 4 };
  g.covers.push(wood);
  g.tactics.clouds.push({ x: 1000, y: 1100, r: 35, boundary: [{ x: 1036, y: 1100 }] });
  g.updateExplored();
  assert.ok(g.isExploredAt(1040, 1000));
  assert.equal(g.isExploredAt(1100, 1000), false);
  assert.equal(g.isExploredAt(1000, 1160), false);
  g.tactics.damageWood(wood, 4);
  g.updateExplored();
  assert.ok(g.isExploredAt(1100, 1000));
  assert.equal(g.isExploredAt(1000, 1160), false);
});

test("V2 shared markers yield to direct sight and never reuse player-only observations", () => {
  const { g, a, b, tick } = squadGame();
  Object.assign(g.player, { x: 1000, y: 1000, angle: Math.PI });
  Object.assign(a, { x: 1000, y: 960, angle: 0 });
  b.hp = 0;
  const e = g.enemy(110);
  const contacts = () => g.allies.sharedReports(g.state.enemies);
  tick();
  assert.equal(contacts().length, 1);
  g.player.angle = 0;
  assert.equal(contacts().length, 0);
  a.hp = 0;
  tick(2);
  g.player.angle = Math.PI;
  assert.ok(g.allies.seen.has(e.id));
  assert.equal(contacts().length, 0);
});

test("V2 teammates open fire then use separate cover lanes without being hit first", () => {
  const { g, a, b, x, y, tick } = squadGame();
  g.enemy(135).confirmed = true;
  g.covers.push({ x: x - 22, y: y - 79, w: 12, h: 38 }, { x: x - 40, y: y + 44, w: 12, h: 48 });
  const phases = [new Set(), new Set()];
  for (let i = 0; i < 155; i++) {
    tick();
    for (const [k, member] of [a,b].entries()) {
      if (member.shelter) {
        assert.ok(member.rounds < 30);
        phases[k].add(member.shelter.phase);
      }
    }
    if (a.shelter && b.shelter) assert.notEqual(a.shelter.box, b.shelter.box);
  }
  for (const set of phases) {
    for (const phase of ["move", "hide", "peek", "fire", "retreat"]) assert.ok(set.has(phase), phase);
  }
});

test("V2 support prioritizes an attacker targeting the leader, then reacts to a grenade", () => {
  const { g, b, tick } = squadGame({ useCover: false, dodgeFrag: true });
  const near = g.enemy(75), attacker = g.enemy(125);
  Object.assign(near, { confirmed: true, focusId: "02" });
  Object.assign(attacker, { confirmed: true, focusId: "player" });
  tick(4);
  assert.equal(b.target, attacker);
  const bomb = { kind: "frag", x: b.x + 12, y: b.y, age: 2, flight: .2 };
  g.tactics.flights.push(bomb);
  tick(6);
  assert.equal(b.status, "避雷");
  assert.ok(Math.hypot(b.x - bomb.x, b.y - bomb.y) > 12);
  assert.equal(b.post, null);
  g.tactics.flights.length = 0;
  tick(25);
  assert.ok(b.rounds < 30);
});

test("V2 a blocked firing lane prompts a sidestep, then a distant retreat recalls both teammates", () => {
  const { g, a, b, x, y, tick } = squadGame({ useCover: false });
  Object.assign(a, { x: x - 30, y, angle: 0 });
  g.enemy(100).confirmed = true;
  tick(14);
  assert.equal(a.y, y);
  assert.equal(a.rounds, 30);
  tick(24);
  assert.ok(Math.abs(a.y - y) > 10 && a.rounds < 30);
  g.player.y -= 240;
  tick();
  for (const m of [a,b]) {
    assert.equal(m.status, "归队");
    assert.equal(m.target, null);
    assert.equal(m.post, null);
  }
});

function planningGame() {
  // The scripted map clicks below use an 840 x 630 planning surface at 1:1.
  const g = game({port:true, allies:true, planning:true, settings:{waterfront:false, width:480}});
  g.state.enemies = [];
  Object.assign(g.player,{x:1000,y:1000,angle:0});
  const [a,b] = g.allies.members;
  Object.assign(a,{x:949,y:959});
  Object.assign(b,{x:930,y:1044});
  g.updateExplored();
  const advance = n => {
    for (let i=0;i<n;i++) g.allies.tick(.05,g.state.enemies,g.debug.settings,()=>true);
  };
  return {g,a,b,advance};
}

test("V2 tactical reports pause with the game and cannot authorize focus fire", () => {
  const { g, a, advance } = planningGame();
  g.player.angle = Math.PI;
  a.angle = 0;
  const e = g.enemy(100);
  advance(1);
  const contacts = () => g.allies.sharedReports(g.state.enemies);
  assert.equal(contacts()[0].id, e.id);
  g.key("Tab");
  g.frame(9000);
  assert.equal(contacts()[0].life, 3);
  g.key("Digit1");
  g.pick({ mode: "focus" });
  g.drag(520, 315);
  g.key("Tab");
  assert.equal(a.focus, null);
  e.hp = 0;
  assert.equal(contacts().length, 0);
});

test("V2 tactical pause freezes clocks, projectiles and both orders until Tab commits together", () => {
  const {g,a,b,advance} = planningGame();
  g.fireBullet("player",990,1000,1,0,0,22);
  g.tactics.flights.push({kind:"frag",age:.2,flight:1,x:1100,y:1100});
  g.mission.extract = {x:140,y:1850,tLeft:90};
  const snapshot = () => JSON.stringify([g.state.time,g.state.spawnT,g.state.bullets,g.tactics.flights,g.mission.extract,a,b]);
  const before = snapshot();
  g.key("Tab");
  g.key("Digit1");
  g.drag(490,280);
  g.key("Digit2");
  g.drag(435,379,540,379);
  g.pick({rule:"silent"});
  g.frame(999999);
  assert.ok(g.orders.active);
  assert.equal(snapshot(),before);
  g.key("Tab");
  assert.ok(!g.orders.active);
  assert.equal(a.order.kind,"move");
  assert.equal(b.order.kind,"cover");
  assert.equal(b.rule,"silent");
  assert.equal(b.order.angle,0);
  assert.equal(g.input.lmbPressed,false);
  advance(90);
  assert.ok(Math.hypot(a.x-1070,a.y-965)<3);
  assert.ok(Math.hypot(b.x-1015,b.y-1064)<3);
  assert.equal(b.status,"掩护");
  assert.ok(Math.cos(b.angle)>.99);
});

test("V2 tactical right click undoes drafts, Esc discards and HOLD persists away from player", () => {
  const {g,a,b,advance} = planningGame();
  g.key("Tab");
  g.key("Digit3");
  g.pick({rule:"free"});
  g.drag(0,0,0,0,2);
  g.pick({mode:"hold"});
  g.drag(369,274);
  g.key("Tab");
  for (const m of [a,b]) {
    assert.equal(m.rule,"return");
    assert.equal(m.order.kind,"hold");
  }
  g.key("Tab");
  g.key("Digit3");
  g.pick({mode:"follow"});
  g.key("Escape");
  g.player.x+=250;
  advance(120);
  assert.equal(a.status,"坚守");
  assert.equal(b.status,"坚守");
  assert.equal(a.x,949);
  assert.equal(b.x,930);
  g.key("Tab");
  g.key("Digit3");
  g.pick({mode:"follow"});
  g.key("Tab");
  advance(10);
  assert.ok(a.x>949 && b.x>930);
});

test("V2 tactical rules control independent fire and explicit focus restores the previous post", () => {
  const {g,a,b,advance} = planningGame();
  const enemy = g.enemy(100);
  enemy.y=1020;
  g.key("Tab");
  g.drag(369,274);
  g.pick({rule:"silent"});
  g.drag(369,274);
  g.key("Digit2");
  g.pick({rule:"free"});
  g.key("Tab");
  advance(38);
  assert.equal(a.rounds,30);
  assert.ok(b.rounds<30);
  g.key("Tab");
  g.key("Digit1");
  g.drag(520,335);
  g.key("Tab");
  advance(30);
  assert.ok(a.rounds<30);
  enemy.hp=0;
  advance(35);
  assert.equal(a.focus,null);
  assert.equal(a.order.kind,"hold");
  assert.equal(a.rule,"silent");
});

test("V2 tactical map refuses unknown destinations and routes around low cover", () => {
  const {g,a} = planningGame();
  assert.equal(g.orderDestination(a,{x:1400,y:1000},false),null);
  g.covers.push({x:995,y:930,w:14,h:50,low:true,seeThrough:true});
  const post = g.orderDestination(a,{x:997,y:960},false);
  assert.ok(post?.snapped);
  const route = g.orderDestination(a,{x:1060,y:960},false);
  assert.ok(route.path.length>=2);
  let prev=a;
  for (const p of route.path) {
    assert.ok(g.patrolPathOpen(prev.x,prev.y,p,4.99));
    prev=p;
  }
});

test("V2 covering sector takes priority and double selection assigns distinct destinations", () => {
  const {g,a,b,advance} = planningGame();
  g.key("Tab");
  g.key("Digit3");
  g.drag(510,315);
  g.key("Tab");
  assert.ok(Math.hypot(a.order.x-b.order.x,a.order.y-b.order.y)>=25);
  advance(110);
  assert.ok(Math.hypot(a.x-a.order.x,a.y-a.order.y)<3);
  assert.ok(Math.hypot(b.x-b.order.x,b.y-b.order.y)<3);
  const rear = g.enemy(10);
  rear.y=b.y;
  const ahead = g.enemy(200);
  ahead.y=b.y;
  g.allies.command(b,{kind:"cover",x:b.x,y:b.y,angle:0,path:[]},"free");
  advance(2);
  assert.equal(b.target,ahead);
});

test("V2 tactical pause never launches a held grenade on release and never spends ammunition", () => {
  const {g} = planningGame();
  g.key("Digit3");
  assert.equal(g.tactics.held,"frag");
  g.key("Tab");
  g.release("Digit3");
  g.key("Digit1");
  g.drag(480,280);
  g.frame(900000);
  assert.equal(g.tactics.held,"frag");
  g.key("Tab");
  assert.equal(g.tactics.held,null);
  assert.equal(g.tactics.flights.length,0);
  assert.equal(g.loadout.active.ammo,30);
  assert.equal(g.input.lmbPressed,false);
});

test("V2 move previews nearby cover while hold stays put and watches multiple directions", () => {
  const {g,a,advance} = planningGame();
  const p = {x:1030,y:959};
  g.covers.push({x:1055,y:925,w:12,h:55});
  assert.equal(g.orderDestination(a,p,false,null,"move").x,1055 - 10 - .65);
  assert.equal(g.orderDestination(a,p,false,null,"hold").x,1030);
  g.allies.command(a,{kind:"hold",x:a.x,y:a.y,path:[]});
  const start = [a.x,a.y], angles = new Set();
  for (let i=0;i<16;i++) {
    advance(12);
    angles.add(Math.round(Math.cos(a.angle)));
  }
  assert.deepEqual([a.x,a.y],start);
  assert.ok(angles.size >= 2);
});

test("V2 cover clears a blocked shoulder and suppresses only the last observed lane", () => {
  const {g,a,b,x,y,tick} = squadGame({useCover:false});
  b.hp = 0;
  Object.assign(a,{x,y:y-50,angle:0});
  g.covers.push({x:x+12,y:y-57,w:10,h:14});
  g.allies.command(a,{kind:"cover",x,y:a.y,angle:0,path:[]},"free");
  tick(24);
  assert.ok(Math.abs(a.y-y+50) >= 10 && Math.abs(a.y-y+50) <= 24);
  const e = g.enemy(100);
  e.y = a.y;
  tick(12);
  assert.ok(a.rounds < 30);
  const before = a.rounds;
  e.y += 180;
  tick(30);
  assert.equal(a.target,null);
  assert.equal(before-a.rounds,2);
  assert.ok(g.state.bullets.every(shot=>shot.vx>0 && Math.abs(shot.vy/shot.vx)<.2));
  assert.ok(Math.cos(a.angle)>.99);
});

test("V2 squad calls only rising levels, including repeat climbs, jumps and lockdown", () => {
  const {g, a, b} = squadGame();
  const calls = () => g.radio.entries.filter(e => /起疑|搜查|真格|警报拉响|敌人警觉|找我们|高度警戒|全区域警报/.test(e.message));
  b.hp = 0;
  g.alertness.signal("spot");
  g.frame(50);
  g.frame(100);
  assert.deepEqual(Array.from(calls(), e => e.channel), ["02"]);
  assert.equal(g.dialogue.active.at(-1).id, "S01");
  g.alertness.tick(30, false);
  g.frame(150);
  assert.equal(calls().length, 1);
  g.alertness.signal("spot");
  g.frame(200);
  assert.equal(calls().length, 2);
  a.hp = 0;
  b.hp = 100;
  g.alertness.signal("spot", 2);
  g.frame(250);
  assert.equal(g.dialogue.active.at(-1).id, "H03");
  assert.equal(calls().length, 3);
  g.alertness.lockdown();
  g.frame(300);
  assert.equal(g.dialogue.active.at(-1).id, "H04");
  assert.equal(calls().length, 4);
  assert.equal(g.state.sounds.length, 0);
  g.restart();
  for (const member of g.allies.members) member.hp = 0;
  g.dialogue.update(2);
  assert.equal(g.dialogue.active.length, 0);
});

test("V2 quiet radio exchange runs once and contact cancels the remaining turns", () => {
  for (const interrupted of [false, true]) {
    const {g} = squadGame();
    const d = g.dialogue;
    g.state.time = 44;
    d.update();
    assert.equal(d.active.length, 0);
    g.state.time = 45;
    d.update();
    assert.equal(d.active.at(-1).id, "S05");
    if (interrupted) {
      d.update(0, true);
      assert.equal(d.active.length, 0);
    }
    for (const time of [50, 55, 60, 120]) {
      g.state.time = time;
      d.update();
    }
    assert.deepEqual(Array.from(g.radio.entries, e => e.channel), interrupted ? ["02"] : ["02","03","02"]);
    assert.equal(g.state.sounds.length, 0);
  }
});

test("V2 squad dialogue merges simultaneous commands, freezes in planning and drops cancelled orders", () => {
  const {g,advance} = planningGame();
  g.key("Tab");
  g.key("Digit3");
  g.pick({mode:"follow"});
  g.key("Escape");
  assert.equal(g.radio.entries.length,0);
  g.key("Tab");
  g.key("Digit3");
  g.pick({mode:"follow"});
  g.frame(70000);
  assert.equal(g.radio.entries.length,0);
  g.key("Tab");
  advance(2);
  g.dialogue.update();
  assert.match(g.radio.entries[0].message,/^全队/);
  g.key("Tab");
  g.frame(80000);
  assert.equal(g.dialogue.active.length,1);
  g.key("Escape");
  g.state.time+=1.2;
  g.dialogue.update();
  assert.equal(g.radio.entries[1].channel,"02");
  assert.ok(g.dialogue.active[1].id.startsWith("both."));
  g.state.time+=2;
  g.dialogue.update();
  assert.ok(g.dialogue.active.at(-1).id.startsWith("joined."));
  assert.equal(g.state.sounds.length,0);
});

test("V2 dialogue filters dead speakers, prioritizes grenade warnings and reports mission changes once", () => {
  const {g,a,b} = squadGame();
  const d = g.dialogue;
  d.say(a,"hit02");
  a.hp = 0;
  d.say(b,"grenade",3,3);
  d.say(b,"grenade",3,3);
  d.update();
  assert.equal(d.active.length,1);
  assert.match(d.active[0].id,/^grenade/);
  g.mission.safes[0].card = {held:true};
  g.state.time+=2;
  d.update();
  assert.match(d.active.at(-1).id,/^card/);
  g.mission.collected=1;
  g.state.time+=2;
  d.update();
  assert.match(d.active.at(-1).id,/^first/);
  g.state.time+=4;
  d.update();
  assert.equal(g.radio.entries.length,3);
  assert.equal(d.active.length,0);
  g.state.gameOver = g.state.win = true;
  d.update();
  assert.match(d.active[0].id,/^loss/);
});

test("V2 silent teammates share one contact subtitle without exposing a hidden enemy", () => {
  const {g,a,b,x,y,tick} = squadGame();
  for (const m of [a,b]) {
    m.rule = "silent";
    m.angle = 0;
  }
  const e = g.enemy(100);
  g.covers.push({x:x+30,y:y-110,w:10,h:220});
  tick(4);
  g.state.time = 2;
  g.dialogue.update();
  assert.equal(g.radio.entries.length,0);
  g.covers.length = 0;
  tick(4);
  g.dialogue.update();
  assert.equal(a.target,e);
  assert.equal(b.target,e);
  assert.match(g.dialogue.active[0].id,/^front/);
  tick(40);
  g.state.time+=2;
  g.dialogue.update();
  assert.equal(g.radio.entries.length,1);
  assert.equal(g.state.bullets.length,0);
  assert.equal(g.state.sounds.length,0);
});

function retreatGame(unit = 3, end = 550, rule = "return") {
  const game = planningGame();
  const {g} = game;
  g.key("Tab");
  g.key("Digit" + unit);
  g.pick({rule});
  g.pick({mode:"retreat"});
  g.drag(360,315,end,315);
  g.key("Tab");
  return game;
}

test("V2 retreat rejects short and long drags, respects right-click and freezes during planning", () => {
  const {g,a,b} = planningGame();
  g.key("Tab");
  g.key("Digit3");
  g.pick({mode:"retreat"});
  g.drag(360,315,395,315);
  g.drag(360,315,770,315);
  g.drag(360,315,530,315);
  g.drag(0,0,0,0,2);
  g.key("Tab");
  assert.equal(a.order,null);
  assert.equal(b.order,null);
  g.key("Tab");
  g.key("Digit3");
  g.pick({mode:"retreat"});
  g.drag(360,315,530,315);
  g.frame(90000);
  assert.equal(a.order,null);
  g.key("Tab");
  assert.equal(a.order.kind,"retreat");
  assert.equal(a.order.rally,b.order.rally);
  assert.equal(a.order.rally.x,1110);
  assert.ok(a.order.y < b.order.y);
});

test("V2 retreat alternates movement and live fire, then regroups without moving the player", () => {
  const {g,a,b,advance} = retreatGame(3,520);
  g.enemy(-100).confirmed = true;
  const movers = [];
  let handoff = false;
  for (let i=0;i<360 && a.order;i++) {
    const rounds = [a.rounds,b.rounds];
    advance(1);
    const moving = [a,b].filter(m=>m.status==="正在后撤");
    assert.ok(moving.length <= 1);
    if (moving.length && movers.at(-1)!==moving[0].id) movers.push(moving[0].id);
    if (moving.length) assert.equal(moving[0].rounds,rounds[moving[0]===a?0:1]);
    if ([a,b].some(m=>m.status==="接替掩护")) handoff = true;
  }
  assert.deepEqual(movers.slice(0,3),["02","03","02"]);
  assert.ok(handoff && a.rounds<30 && b.rounds<30);
  assert.equal(a.order,null);
  assert.equal(b.order,null);
  assert.deepEqual([g.player.x,g.player.y],[1000,1000]);
});

test("V2 retreat assigns the first bound to a wounded, empty or reloading support", () => {
  for (const weakness of [{hp:25},{rounds:0,reserve:0},{reload:1}]) {
    const {g,a,b,advance} = retreatGame();
    Object.assign(b,weakness);
    g.enemy(-100).confirmed = true;
    advance(5);
    assert.equal(a.status,"掩护撤退");
    assert.equal(b.status,"正在后撤");
  }
});

test("V2 retreat keeps silence, waits for a lagging leader and resumes after contact breaks", () => {
  const {g,a,b,advance} = retreatGame(3,600,"silent");
  const e = g.enemy(-100);
  e.confirmed = true;
  advance(10);
  assert.equal(a.status,"正在后撤");
  assert.equal(b.status,"掩护撤退");
  g.state.enemies.length = 0;
  advance(180);
  assert.ok([a,b].some(m=>m.status==="等待队长"));
  assert.equal(g.state.bullets.length,0);
  g.player.x=1150;
  advance(75);
  assert.equal(a.order,null);
  assert.equal(b.order,null);
  assert.equal(a.rule,"silent");
});

test("V2 retreat degrades to a solo hold on casualty or reassignment and obeys solo selection", () => {
  for (const mode of ["solo","death","reassign"]) {
    const {g,a,b,advance} = retreatGame(mode==="solo"?1:3,520);
    g.enemy(-100).confirmed = true;
    advance(6);
    if (mode==="solo") assert.equal(b.order,null);
    if (mode==="death") b.hp=0;
    if (mode==="reassign") g.allies.command(b,{kind:"hold",x:b.x,y:b.y,path:[]});
    const goal={x:a.order.x,y:a.order.y};
    advance(220);
    assert.equal(a.order.kind,"hold");
    assert.ok(Math.hypot(a.x-goal.x,a.y-goal.y)<12);
    if (mode==="reassign") assert.equal(b.order.kind,"hold");
  }
});

test("V2 retreat yields to a grenade and a direct follow command cancels both legs", () => {
  const {g,a,b,advance} = retreatGame();
  g.enemy(-90).confirmed = true;
  advance(8);
  const bomb = {kind:"frag",x:b.x+10,y:b.y,age:2,flight:.2};
  g.tactics.flights.push(bomb);
  advance(3);
  assert.equal(b.status,"避雷");
  assert.equal(a.status,"掩护撤退");
  g.tactics.flights.length=0;
  advance(6);
  assert.equal(a.status,"正在后撤");
  g.key("Tab");
  g.key("Digit3");
  g.pick({mode:"follow"});
  g.key("Tab");
  advance(10);
  assert.equal(a.order,null);
  assert.equal(b.order,null);
});

test("V2 personal kits heal on completion, respect cooldown and reset each round", () => {
  const {g,a,b,tick} = squadGame({reserveKit:false});
  a.hp = 20;
  b.hp = 61;
  const before = [a.x,a.y,a.rounds];
  tick(59);
  assert.deepEqual([a.hp,a.med.kits,a.status],[20,2,"包扎中"]);
  assert.deepEqual([a.x,a.y,a.rounds],before);
  tick();
  assert.deepEqual([a.hp,a.med.kits],[60,1]);
  tick(159);
  assert.equal(a.med.duration,0);
  tick(61);
  assert.deepEqual([a.hp,a.med.kits,b.hp,b.med.kits,g.tactics.count.med],[100,0,61,2,2]);
  a.hp = 30;
  tick(300);
  assert.equal(a.hp,30);
  g.restart();
  assert.equal(g.allies.members[0].med.kits,2);
});

test("V2 medical orders combine with movement, respect pause and discard, and preserve the post", () => {
  const {g,a,b,advance} = planningGame();
  a.hp = 78;
  g.key("Tab");
  g.pick({heal:"0"});
  g.key("Escape");
  advance(5);
  assert.equal(a.med.duration,0);
  g.key("Tab");
  g.key("Digit1");
  g.drag(490,280);
  g.pick({heal:"0"});
  assert.equal(a.med.requested,false);
  g.key("Tab");
  advance(20);
  assert.equal(a.status,"移动");
  assert.equal(a.med.duration,0);
  advance(50);
  assert.ok(a.med.duration>0);
  g.key("Tab");
  const elapsed = a.med.elapsed;
  g.frame(999999);
  assert.equal(a.med.elapsed,elapsed);
  g.key("Tab");
  advance(60);
  assert.deepEqual([a.hp,a.med.kits,b.med.kits,a.order.kind],[100,1,2,"move"]);
  assert.ok(Math.hypot(a.x-a.order.x,a.y-a.order.y)<3);
});

test("V2 bullet damage and grenades interrupt dressing without spending a kit", () => {
  const {g,a,tick} = squadGame({dodgeFrag:true});
  a.hp = 60;
  tick(25);
  g.fireBullet("enemy",a.x-12,a.y,1,0,0,10);
  g.updateBullets(.03);
  assert.deepEqual([a.hp,a.med.duration,a.med.kits],[50,0,2]);
  tick(59);
  assert.equal(a.med.duration,0);
  tick(10);
  assert.equal(a.status,"包扎中");
  g.tactics.flights.push({kind:"frag",x:a.x+10,y:a.y,age:2,flight:.2});
  tick();
  assert.deepEqual([a.status,a.med.duration,a.med.kits],["避雷",0,2]);
  g.tactics.flights.length=0;
  tick(70);
  assert.deepEqual([a.hp,a.med.kits],[90,1]);
});

test("V2 medicine does not expose a stationary soldier or disable both guns during combat", () => {
  const {g,a,b,x,y,tick} = squadGame({useCover:false});
  for (const m of [a,b]) g.allies.command(m,{kind:"hold",x:m.x,y:m.y,path:[]},"silent");
  a.hp = 50;
  b.hp = 25;
  g.enemy(80).confirmed = true;
  tick(40);
  assert.ok(!a.med.duration && !b.med.duration);
  g.covers.push({x:x+15,y:y-110,w:10,h:220});
  tick(10);
  assert.ok(!a.med.duration && b.med.duration);
  tick(55);
  assert.equal(b.hp,65);
  assert.ok(a.med.duration);
  g.covers.length=0;
  tick(4);
  assert.equal(a.med.duration,0);
  assert.equal(a.med.kits,2);
});

test("V2 direct orders interrupt medicine, and F2 supply limits do not refill spent kits", () => {
  const {g,a,tick} = squadGame({allyKits:1,allyHeal:25,allyHealTime:1,reserveKit:false});
  a.hp = 52;
  tick(12);
  g.allies.command(a,{kind:"move",x:a.x+40,y:a.y,path:[{x:a.x+40,y:a.y}]});
  assert.equal(a.med.duration,0);
  tick(60);
  assert.deepEqual([a.hp,a.med.kits],[77,0]);
  g.debug.update({allyKits:3},g.applyDebug);
  assert.equal(a.med.kits,2);
  assert.equal(g.tactics.count.med,2);
});

test("V2 the wounded mover dresses behind cover while the other retreating soldier guards", () => {
  const {g,a,b,advance} = retreatGame(3,520);
  a.hp = 24;
  g.enemy(-100).confirmed = true;
  g.covers.push({x:976,y:976,w:8,h:14});
  advance(10);
  assert.equal(a.status,"正在后撤");
  for (let i=0;i<60 && !a.med.duration;i++) advance(1);
  assert.equal(a.status,"包扎中");
  const positions = [a.x,a.y,b.x,b.y], rounds = b.rounds;
  advance(40);
  assert.deepEqual([a.x,a.y,b.x,b.y],positions);
  assert.ok(b.rounds < rounds);
  advance(20);
  assert.deepEqual([a.hp,a.med.kits],[64,1]);
  advance(22);
  assert.equal(b.status,"正在后撤");
});

test("V2 dodge travel, shared recovery and wall stops on both maps", () => {
  for (const villa of [false,true]) {
    const g=game({port:true,villa,display:{},settings:{mapSeed:307}});
    const p=g.player;
    Object.assign(p,{x:1000,y:1000});
    const tick=n=>{ for(let i=0;i<n;i++) g.updatePlayer(.01,0,0); };
    g.key("KeyD");
    g.key("Space");
    g.release("KeyD");
    assert.equal(p.dodge.slide,false);
    tick(38);
    assert.ok(Math.abs(p.x-1058)<1e-6);
    assert.equal(p.rollT,0);
    assert.ok(Math.abs(p.rollCd-1.2)<1e-6);
    g.key("Space");
    assert.equal(p.dodge,null);
    tick(120);
    g.key("Space",true);
    assert.equal(p.dodge,null);
    g.key("ShiftLeft");
    g.key("KeyW");
    g.key("Space");
    g.release("KeyW");
    assert.ok(p.dodge.slide);
    tick(52);
    assert.ok(Math.abs(p.y-942)<1e-6);
    assert.ok(Math.abs(p.x-1058)<1e-6);
    g.release("ShiftLeft");
    tick(120);
    g.covers.push({x:1078,y:920,w:2,h:50});
    g.key("KeyD");
    g.key("Space");
    g.release("KeyD");
    tick(20);
    assert.ok(p.x<=1078-g.PLAYER_RADIUS+1e-6 && p.x>1060);
    assert.ok(!p.dodge && p.rollCd>0);
  }
});

test("V2 enemy bullets respect roll odds and both slide cones", () => {
  const g=game({port:true,settings:{slideEvade:100,rollEvade:100}});
  const p=g.player;
  const hit=(vx,vy)=>{
    g.state.bullets.push({owner:"enemy",x:p.x-vx*.02,y:p.y-vy*.02,vx,vy,ttl:1,damage:10});
    g.updateBullets(.03);
  };
  g.key("ShiftLeft");
  g.key("KeyD");
  g.key("Space");
  hit(0,620);
  assert.equal(p.hp,100);
  hit(620,0);
  hit(-620,0);
  assert.equal(p.hp,80);
  g.release("ShiftLeft");
  g.release("KeyD");
  for(let i=0;i<40;i++) g.updatePlayer(.05,0,0);
  g.key("Space");
  hit(620,0);
  assert.equal(p.hp,80);
  assert.equal(p.invulnT,0);
});

test("V2 slide supports hip fire with either weapon and roll suppresses fire", () => {
  for (const slide of [false,true]) for (const pistol of [false,true]) {
    const g=game({port:true});
    if (pistol) { g.key("Digit2"); g.updatePlayer(1,0,0); }
    const gun=g.loadout.active, before=gun.ammo;
    if (slide) g.key("ShiftLeft");
    g.key("KeyD");
    g.key("Space");
    g.right("mousedown");
    g.key(pistol?"Digit1":"Digit2");
    g.input.lmbPressed=g.input.lmb=true;
    for(let i=0;i<25;i++) g.updatePlayer(.01,0,0);
    assert.equal(g.player.aiming,false);
    assert.equal(g.loadout.switching,false);
    assert.equal(before-gun.ammo,slide?(pistol?1:3):0);
    g.key("KeyR");
    assert.equal(g.player.reloadT,0);
  }
});

test("V2 evasion interpolates by travel angle and cancels aim without granting blast immunity", () => {
  const box={window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../webapp/static/topdown-combat.js"),"utf8"),box);
  const g=game({port:true});
  const odds=box.window.portDodge.evade;
  const d={slide:true,x:1,y:0};
  for(const [i,percent] of [0,0,15,35,55,70,75,70,55,35,15,0,0].entries()){
    const angle=i*Math.PI/12;
    assert.ok(Math.abs(odds(d,Math.cos(angle),Math.sin(angle),g.debug.settings)-percent/100)<1e-8);
  }
  g.right("mousedown");
  g.updatePlayer(.05,0,0);
  assert.equal(g.player.aiming,true);
  g.key("Space");
  assert.equal(g.player.aiming,false);
  assert.equal(g.input.rmb,false);
  assert.equal(odds(g.player.dodge,1,0,g.debug.settings),.85);
  assert.equal(g.player.invulnT,0);
});

test("V2 slide defers the SMG empty reload until the cooldown begins", () => {
  const g=game({port:true});
  g.loadout.active.ammo=1;
  g.key("ShiftLeft");
  g.key("KeyD");
  g.key("Space");
  g.input.lmb=true;
  g.updatePlayer(.03,0,0);
  g.input.lmb=false;
  assert.equal(g.loadout.active.ammo,0);
  assert.equal(g.player.reloadT,0);
  for(let i=0;i<10;i++) g.updatePlayer(.05,0,0);
  assert.ok(g.player.reloadT>0 && g.player.rollCd>0);
});

function rescueGame() {
  const {g,a,b,advance} = planningGame();
  const p = g.player;
  g.state.spawnT = 1000;
  const down = actor => g.hurt(actor,110,1,0);
  const tick = n => {
    for (let i=0;i<n && !g.state.gameOver;i++) {
      g.rescue.tick(.05,true);
      g.tactics.tick(.05,g.state.enemies,()=>{},()=>{});
      advance(1);
    }
  };
  return {g,a,b,p,down,tick};
}

test("V2 rescue lets the player hold E, interrupts on injury and freezes bleeding only during aid", () => {
  const {g,a,b,p,down,tick} = rescueGame();
  Object.assign(a,{x:p.x-13,y:p.y});
  down(a);
  assert.equal(a.down.left,30);
  assert.equal(g.state.corpses.filter(c=>c.kind==="body").length,0);
  g.key("KeyE");
  tick(40);
  assert.ok(a.down.progress>1.9 && b.guarding);
  assert.equal(a.down.left,30);
  g.release("KeyE");
  tick(8);
  assert.equal(a.down.progress,0);
  assert.ok(a.down.left<30);
  g.key("KeyE");
  tick(10);
  g.hurt(p,5,1,0);
  assert.equal(a.down.progress,0);
  assert.equal(a.med.kits,2);
  g.release("KeyE");
  p.hitT=0;
  a.down.left=.2;
  g.key("KeyE");
  tick(100);
  assert.deepEqual([a.hp,a.revives,a.med.kits,g.tactics.count.med],[30,1,1,2]);
  down(a);
  assert.equal(a.hp,30);
  tick(32);
  down(a);
  assert.equal(a.down,null);
  assert.equal(g.state.corpses.filter(c=>c.kind==="body").length,1);
});

test("V2 rescue auto-assigns, pauses, changes medic and restores the prior post", () => {
  const {g,a,b,p,down,tick}=rescueGame();
  g.allies.command(b,{kind:"hold",x:b.x,y:b.y,path:[]});
  down(p);
  tick(4);
  assert.equal(g.rescue.helper,a);
  assert.ok(b.guarding);
  assert.equal(g.state.gameOver,false);
  g.key("Tab");
  g.pick({rescue:"01",helper:"03"});
  const left=p.down.left;
  g.frame(95000);
  assert.equal(p.down.left,left);
  assert.equal(g.rescue.helper,a);
  g.key("Tab");
  assert.equal(g.rescue.helper,b);
  tick(160);
  assert.deepEqual([p.hp,p.revives,g.tactics.count.med,b.med.kits],[30,1,1,2]);
  assert.equal(b.order.kind,"hold");
  assert.equal(g.rescue.helper,null);
  assert.ok(!a.guarding && !b.aid);
  tick(31);
  down(p);
  assert.equal(g.state.gameOver,true);
});

test("V2 rescue smart click sends the selected teammate, who pays when the casualty has no kit", () => {
  const {g,a,b,down,tick}=rescueGame();
  a.med.kits=0;
  down(a);
  g.key("Tab");
  g.key("Digit2");
  g.drag(369,274);
  g.key("Tab");
  assert.equal(g.rescue.helper,b);
  tick(160);
  assert.deepEqual([a.hp,a.med.kits,b.med.kits,g.tactics.count.med],[30,0,1,2]);
});

test("V2 rescue redirects after the medic falls and ends on a full team wipe", () => {
  const {g,a,b,p,down,tick}=rescueGame();
  down(p);
  tick(40);
  assert.equal(g.rescue.helper,a);
  down(a);
  tick(16);
  assert.equal(g.rescue.helper,b);
  assert.ok(p.down.left<30 && !p.down.progress);
  down(b);
  assert.equal(g.state.gameOver,true);
  assert.equal(g.state.win,false);
  assert.ok(g.playerFall);
});

test("V2 rescue cancels, resumes and expires without kits, and blocks extraction while down", () => {
  const {g,a,b,p,down,tick}=rescueGame();
  down(p);
  tick(1);
  g.key("Tab");
  g.pick({do:"autoAid"});
  g.key("Tab");
  tick(10);
  assert.equal(g.rescue.helper,null);
  g.key("Tab");
  g.pick({do:"autoAid"});
  g.key("Tab");
  tick(1);
  assert.ok(g.rescue.helper);
  g.tactics.count.med=a.med.kits=b.med.kits=0;
  tick(10);
  assert.equal(g.rescue.helper,null);
  g.mission.extract={active:true,x:p.x,y:p.y,tLeft:10,phase:"landed"};
  g.frame(50);
  assert.equal(g.state.gameOver,false);
  p.down.left=.05;
  tick(1);
  assert.equal(g.state.gameOver,true);
  assert.equal(g.state.win,false);
});

test("V2 rescue reserves the last kit for a critical wound unless ordered otherwise", () => {
  const {g,a,tick}=squadGame({allyKits:1});
  a.hp=45;
  tick(80);
  assert.equal(a.hp,45);
  g.allies.requestTreatment(a,true);
  tick(60);
  assert.deepEqual([a.hp,a.med.kits],[85,0]);
});

test("V2 rescue ignores extra hits, forbids self treatment and never revives through a wall", () => {
  const {g,p,a,b,down,tick} = rescueGame();
  Object.assign(a,{x:p.x-14,y:p.y});
  g.covers.push({x:p.x-8,y:p.y-30,w:2,h:60});
  down(a);
  assert.equal(g.rescue.nearest(),undefined);
  g.hurt(a,90,1,0);
  assert.equal(a.down.left,30);
  down(p);
  g.key("Digit5");
  g.key("Space");
  assert.equal(g.tactics.healing,false);
  assert.equal(p.dodge,null);
  tick(1);
  assert.equal(g.rescue.helper,b);
  g.restart();
  assert.ok(!p.down && !p.aid && !p.revives);
  assert.equal(g.rescue.helper,null);
});

test("V2 rescue stops on movement and a grounded player loses when the extraction timer expires", () => {
  const {g,p,a,down} = rescueGame();
  Object.assign(a,{x:p.x-14,y:p.y});
  down(a);
  g.key("KeyE");
  g.frame(50);
  g.frame(100);
  assert.ok(a.down.progress>0);
  g.key("KeyW");
  g.frame(150);
  assert.equal(a.down.progress,0);
  assert.equal(g.rescue.helper,null);
  assert.equal(a.med.kits,2);
  down(p);
  g.mission.extract={active:true,x:p.x,y:p.y,tLeft:.04,phase:"landed"};
  g.frame(200);
  assert.ok(g.state.gameOver && !g.state.win);
  assert.equal(g.extractionView.report.reason,"撤离超时");
});

test("V2 rescue lets a lone medic use his kit and restores player control after aid", () => {
  const {g,p,a,b,down,tick} = rescueGame();
  g.tactics.count.med=0;
  b.hp=0;
  down(p);
  tick(130);
  assert.equal(p.hp,30);
  assert.equal(a.med.kits,1);
  assert.equal(g.tactics.count.med,0);
  const x=p.x;
  g.key("KeyD");
  g.updatePlayer(.05,760,865);
  assert.ok(p.x>x);
});

test("V2 lateral entry slides to the reservation, shoots only when enabled and shares cooldown", () => {
  for (const aiSlideFire of [true,false]) {
    const {g,e,tick,until} = coverContact({aiReaction:0,aiDelay:0,gradualSight:false,aiSlideFire});
    Object.assign(e,{x:1130,y:990,hasFired:true,underFire:.12});
    tick();
    assert.equal(e.entry.slide,true);
    assert.equal(e.entry.dodge.distance,Math.hypot(1,36));
    assert.equal(g.state.bullets.length,Number(aiSlideFire));
    const hide = e.shelter.hide;
    until("hide");
    assert.ok(Math.hypot(e.x-hide.x,e.y-hide.y)<.01);
    assert.ok(!e.entry && e.entryCd>4);
    Object.assign(e,{x:1130,y:1004,shelter:null,coverRetry:0,underFire:.12,angle:Math.PI});
    tick();
    assert.equal(e.shelter.plan.label,"冷却");
    assert.ok(!e.entry);
  }
});

test("V2 short entry rolls without firing and cancels when cover is destroyed", () => {
  const {g,e,box,tick} = coverContact({aiReaction:0,aiDelay:0,gradualSight:false,airegularEvade:100});
  Object.assign(e,{x:1130,y:1004,hasFired:true,underFire:.12});
  tick();
  assert.equal(e.entry.slide,false);
  assert.equal(g.state.bullets.length,0);
  const hp = e.hp;
  g.fireBullet("ally",e.x+10,e.y,-1,0,0,10);
  g.updateBullets(.04);
  assert.equal(e.hp,hp);
  box.destroyed = true;
  tick();
  assert.ok(!e.entry && e.entryCd>0);
  g.fireBullet("ally",e.x+10,e.y,-1,0,0,10);
  g.updateBullets(.04);
  assert.equal(e.hp,hp-10);
});

test("V2 sliding evades side shots but never head-on or following rounds", () => {
  const {g,e,tick} = coverContact({aiReaction:0,aiDelay:0,gradualSight:false,airegularSide:100});
  Object.assign(e,{x:1129,y:990,hasFired:true,underFire:.12});
  tick();
  assert.equal(e.entry.slide,true);
  const hp = e.hp;
  for (const [x,y,loss] of [[1,0,0],[0,1,10],[0,-1,20]]) {
    g.fireBullet("ally",e.x+10*x,e.y+10*y,-x,-y,0,10);
    g.updateBullets(.04);
    assert.equal(e.hp,hp-loss);
  }
});

test("V2 both teammates can slide into separate slots and respect the team switches", () => {
  for (const enabled of [true,false]) {
    const {g,a,b,x,y,tick} = squadGame({aiAllySlide:enabled,aiAllyRoll:enabled,aiReaction:0,aiDelay:0,
      ai02Bias:100,ai03Bias:100});
    g.enemy(135).confirmed = true;
    g.covers.push({x:x-22,y:y-79,w:12,h:38},{x:x-40,y:y+44,w:12,h:48});
    const seen = new Set();
    for(let i=0;i<100;i++) {
      tick();
      for (const member of [a,b]) if (member.entry) {
        assert.ok(member.entry.slide);
        seen.add(member);
      }
    }
    assert.equal(seen.size,enabled ? 2 : 0);
  }
});

test("V2 distant entry closes to the configured limit and yields to an occupied lane", () => {
  const {g,e,tick} = coverContact({aiDelay:0,aiReaction:0,gradualSight:false,aiMax:34});
  Object.assign(e,{x:1163,y:989,hasFired:true,underFire:.12});
  tick();
  assert.equal(e.shelter.plan.label,"接近");
  for(let i=0;i<20 && !e.entry;i++) tick();
  assert.ok(Math.abs(e.entry.dodge.distance-34)<1e-5);
  const other = g.enemy();
  Object.assign(other,e.shelter.hide);
  tick();
  assert.ok(!e.entry && e.entryCd>0);
  assert.equal(e.shelter.plan.label,"中断");
});

test("V2 rescue screens an exposed player before moving and uses only the guard's smoke", () => {
  const {g,a,b,p,down,tick} = rescueGame();
  const e = g.enemy(105);
  e.confirmed = true;
  const start = [a.x,a.y];
  down(p);
  tick(6);
  assert.deepEqual([a.x,a.y],start);
  assert.equal(a.aid.hold,"等烟幕");
  assert.deepEqual([a.smokes,b.smokes,g.tactics.count.smoke],[1,1,2]);
  const f = g.tactics.flights[0];
  assert.equal(f.points[0].x,b.x);
  assert.equal(f.x,p.x+30);
  tick(20);
  assert.equal(g.tactics.blocked(e.x,e.y,p.x,p.y),true);
  assert.ok(a.x>start[0]);
  tick(140);
  assert.equal(p.revives,1);
  assert.equal(g.tactics.clouds.length,1);
});

test("V2 rescue engages a lone close attacker first and saves smoke after a kill", () => {
  const {g,a,b,p,down,tick} = rescueGame();
  const e = g.enemy(35);
  e.confirmed = true;
  const rounds = a.rounds;
  down(p);
  tick(25);
  assert.equal(a.aid.hold,"清敌");
  assert.ok(a.rounds < rounds);
  assert.equal(a.x,949);
  e.hp = 0;
  tick(12);
  assert.ok(a.x>949);
  assert.deepEqual([a.smokes,b.smokes],[1,2]);
});

test("V2 rescue falls back to smoke for persistent close fire and avoids double throws", () => {
  const {g,a,b,p,down,tick} = rescueGame();
  g.enemy(35).confirmed = true;
  b.hp = 0;
  down(p);
  tick(48);
  assert.equal(a.smokes,0);
  assert.equal(g.tactics.flights.length,1);
  tick(16);
  assert.equal(g.tactics.clouds.length,1);
  assert.ok(a.x>949);
});

test("V2 rescue covers manual aid without interrupting the player's progress", () => {
  const {g,a,b,p,down,tick} = rescueGame();
  Object.assign(a,{x:p.x-13,y:p.y});
  g.enemy(100).confirmed = true;
  down(a);
  g.key("KeyE");
  tick(10);
  assert.equal(b.smokes,1);
  assert.ok(a.down.progress>.49);
  assert.equal(a.down.left,30);
});

test("V2 rescue reuses incoming smoke and skips waiting in a critical window", () => {
  const {g,a,b,p,down,tick} = rescueGame();
  g.enemy(105).confirmed = true;
  g.tactics.throwSmoke(b,p,p);
  down(p);
  tick(5);
  assert.equal(a.aid.hold,"等烟幕");
  p.down.left = 5;
  tick(2);
  assert.ok(a.x>949);
  tick(24);
  assert.deepEqual([a.smokes,b.smokes,g.tactics.clouds.length],[1,2,1]);
});

test("V2 rescue respects disabled smoke and holds fire under silent orders", () => {
  const {g,a,b,p,down,tick} = rescueGame();
  g.debug.update({rescueSmoke:false},g.applyDebug);
  a.rule = b.rule = "silent";
  g.enemy(85).confirmed = true;
  down(p);
  tick(30);
  assert.equal(a.x,949);
  assert.equal(g.state.bullets.length,0);
  tick(45);
  assert.ok(a.x>949);
  assert.deepEqual([a.smokes,b.smokes],[1,2]);
});

test("V2 stamina and dodge use independent fractions of the same track", () => {
  const box = {window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../webapp/static/topdown-combat.js"),"utf8"),box);
  const fills = [];
  const c = new Proxy({fillRect(x,y,w,h) {fills.push({x,y,w,h});}}, {
    get:(target,key) => target[key] ?? (() => {}),
  });
  for (const h of [2,6]) {
    const player = {rollCd:.3,dodgeCdTotal:1.2,staminaExhaustT:0};
    fills.length=0;
    box.window.portDodge.staminaBar(c,player,0,0,100,h,.2,4,1,true);
    assert.ok(fills.some(f=>f.y===0 && f.w===20 && f.h===h));
    assert.ok(fills.some(f=>f.y===0 && f.w===75 && f.h===h));
    player.staminaExhaustT=2;
    fills.length=0;
    box.window.portDodge.staminaBar(c,player,0,0,100,h,0,4,1,false);
    assert.ok(fills.some(f=>f.w===50));
    assert.ok(!fills.some(f=>f.w===75));
  }
});

test("V2 marking pauses combat, isolates inputs and preserves the previous point on cancel", () => {
  const g=game({port:true,display:{},planning:true,hud:true});
  const place=(button,x=170,y=90)=>g.minimapCanvas.onmousedown({
    button,clientX:x,clientY:y,preventDefault(){},stopPropagation(){},
  });
  const bearing=g.nodes["bearing"];
  assert.equal(g.hud.tasksOpen,true);
  g.key("KeyJ");
  assert.equal(g.hud.tasksOpen,false);
  g.key("KeyM");
  g.key("Tab");
  g.key("Digit3");
  g.mouse(0,"mousedown");
  g.frame(50);
  assert.equal(g.state.time,0);
  assert.equal(g.state.focused,false);
  assert.equal(g.orders.active,false);
  assert.equal(g.input.lmb,false);
  assert.equal(g.tactics.held,null);
  Object.assign(g.player,{x:1000,y:1000});
  place(0);
  assert.equal(g.state.focused,true);
  assert.match(bearing.textContent,/090° +500 px/);
  g.key("KeyM");g.key("Escape");
  assert.match(bearing.textContent,/090° +500 px/);
  g.key("KeyM");place(0,120,40);
  assert.match(bearing.textContent,/000° +500 px/);
  g.key("KeyM");place(2);
  assert.equal(bearing.hidden,true);
  g.key("KeyM");place(0);
  Object.assign(g.player,{x:1500,y:1000});
  g.frame(100);
  assert.equal(bearing.hidden,true);
  g.key("KeyJ");
  assert.equal(g.hud.tasksOpen,true);
});

test("Injection optional objectives leave the viewport except for urgent C4 feedback", () => {
  const g=game({villa:true,keepMap:true,display:{},settings:{mapSeed:7183}});
  const c=g.mission.charges, labels=[];
  const context=new Proxy({fillText:text=>labels.push(text)},{get:(obj,key)=>obj[key]??(()=>{})});
  Object.assign(g.player,{x:g.world.pass.x,y:g.world.pass.y});
  g.key("Digit6");g.state.time+=4;c.tick(true);g.release("Digit6");
  assert.equal(c.objectives().timer,"05:00");
  assert.ok(c.objectives().rows[0].armed);
  c.hud(context,480,360);
  assert.ok(labels.some(text=>text.includes("危险")));
  assert.ok(!labels.some(text=>text.includes("可选任务") || text.includes("倒计时")));
  g.state.time+=290;
  c.hud(context,480,360);
  assert.ok(labels.includes("00:10"));
});


test("V2 radio history pauses simulation, filters traffic and restores the prior focus", () => {
  const g=game({port:true,display:{},planning:true,hud:true});
  g.radio.send("command","first");
  g.radio.send("02","second");
  g.radio.send("urgent","third");
  g.key("KeyL");
  assert.ok(g.hud.logOpen);
  assert.equal(g.objectiveLines.children.length,3);
  g.nodes["radio-filters"].onclick({target:{dataset:{group:"team"}}});
  assert.equal(g.objectiveLines.children.length,1);
  assert.match(g.objectiveLines.textContent,/second/);
  g.key("KeyM");g.key("Digit3");g.mouse(0,"mousedown");
  g.frame(1000);
  assert.equal(g.state.time,0);
  assert.equal(g.tactics.held,null);
  assert.ok(!g.hud.marking && !g.input.lmb);
  g.key("Escape");
  assert.ok(!g.hud.logOpen && g.state.focused);
  g.key("Escape");
  g.nodes["radio-open"].onclick();
  g.nodes["radio-close"].onclick();
  assert.ok(!g.hud.logOpen && !g.state.focused);
});

test("V2 shared subtitles show two messages, prioritize urgent calls and expire on game time", () => {
  const g=game({port:true,display:{},allies:true,hud:true});
  const live=g.nodes["squad-subtitles"];
  g.dialogue.update();
  assert.equal(live.children.length,1);
  assert.equal(g.radio.entries.length,1);
  g.radio.send("urgent","rescue");
  g.radio.send("intel","terminal");
  g.radio.send("03","Heap");
  assert.equal(live.children.length,2);
  assert.match(live.textContent,/rescue/);
  assert.match(live.textContent,/Heap/);
  g.state.time=3;g.hud.tickSubtitles();
  assert.equal(live.children.length,1);
  g.state.time=6;g.hud.tickSubtitles();
  assert.equal(live.children.length,0);
  assert.equal(g.radio.entries.length,4);
  g.restart();
  assert.equal(g.radio.entries.length,0);
});

test("V2 pressure counts each passing bullet once and decays without revealing the shooter", () => {
  const {g,e,tick} = coverContact({gradualSight:false});
  for(let i=1;i<=3;i++) {
    g.fireBullet("ally",e.x-24,e.y-14,1,0,0,1);
    for(let j=0;j<14;j++) g.updateBullets(.006);
    assert.equal(e.pressure,25*i);
  }
  assert.ok(!e.lastSeen && !e.order);
  tick();
  assert.equal(e.defense.reason,"受压制");
  assert.ok(e.shelter);
  for(let i=0;i<85;i++) tick();
  assert.equal(e.pressure,0);
  assert.ok(!e.defense);
});

test("V2 a grenade roll uses the soldier cooldown and does not resume reloading in danger", () => {
  for(const fragRoll of [true,false]) {
    const {g,a,tick} = squadGame({fragRoll});
    Object.assign(a,{rounds:0,reload:.8});
    const bomb = {kind:"frag",x:a.x+10,y:a.y,age:1,fuse:2,flight:.5};
    g.tactics.flights.push(bomb);
    tick();
    assert.equal(!!a.entry?.bomb,fragRoll);
    tick(10);
    assert.ok(!a.entry);
    assert.equal(a.entryCd>0,fragRoll);
    assert.equal(a.reload,.8);
    g.tactics.flights.length=0;
    tick(18);
    assert.deepEqual([a.rounds,a.reserve],[30,60]);
  }
});

test("V2 enemy rolls away from an imminent blast but runs during cooldown", () => {
  for(const cd of [0,2]) {
    const {g,e,tick} = coverContact();
    e.entryCd=cd;
    const bomb={kind:"frag",x:e.x-48,y:e.y,age:1,flight:.5,fuse:1.6};
    g.tactics.flights.push(bomb);
    tick();
    assert.equal(e.entry?.bomb===bomb,!cd);
    assert.ok(e.x>1140 && e.dodge);
    g.tactics.flights.length=0;
    tick();
    assert.ok(!e.entry && !e.dodge && e.entryCd>0);
  }
});

test("V2 wounded and reloading allies reserve distinct slots and resume after taking cover", () => {
  const {g,a,b,x,y,tick}=squadGame({allyKits:0});
  g.enemy(135).confirmed=true;
  g.covers.push({x:x-22,y:y-79,w:12,h:38},{x:x-40,y:y+44,w:12,h:48});
  a.hp=25;
  b.rounds=0;
  tick();
  assert.equal(a.defense.reason,"重伤撤退");
  assert.equal(b.defense.reason,"换弹");
  assert.notEqual(a.shelter.box,b.shelter.box);
  tick(16);
  assert.equal(a.shelter.phase,"hide");
  assert.equal(b.shelter.phase,"hide");
  assert.ok(b.reload>0 && !b.rounds);
  tick(38);
  assert.ok(a.withdrew && !a.withdraw);
  assert.equal(b.reserve,60);
});

test("V2 enemy reload waits for the reserved slot and finishes with finite ammunition", () => {
  const {e,tick,until} = coverContact({gradualSight:false});
  tick();
  e.ammo.rounds=0;
  const stock=e.ammo.reserve;
  tick();
  const timer=e.ammo.reload;
  tick();
  assert.ok(e.shelter && timer>0 && e.ammo.reload===timer);
  until("hide");
  for(let i=0;i<38;i++) tick();
  assert.equal(e.ammo.reload,0);
  assert.equal(e.ammo.reserve,stock-e.ammo.capacity);
});

test("V2 maximum danger threshold triggers before decay and pressure expires during a grenade", () => {
  const {g,e,tick} = coverContact({dangerThreshold:100,dangerHit:100,gradualSight:false});
  g.hurt(e,1,100,0);
  tick();
  assert.equal(e.defense.reason,"受压制");
  g.tactics.flights.push({kind:"frag",x:e.x-5,y:e.y,age:1,flight:.5,fuse:2});
  for(let i=0;i<25;i++) tick();
  assert.ok(!e.suppressedFor && e.pressure<80);
});

test("V2 P5 validates kits, isolates map saves and only persists on launch", () => {
  const data = new Map();
  const window = {
    localStorage: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) },
    history: { pushState(entry, _, url) { this.state = entry; this.url = url; } },
    location: { reload() {} },
  };
  for (const module of ["weapon-catalog", "tactics", "deployment"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../webapp/static/topdown-" + module + ".js"), "utf8"), { window });
  }
  const d = window.portDeployment;
  assert.deepEqual(d.restore("villa"), d.preset("潜入"));
  assert.deepEqual(d.restore("port"), d.preset("均衡"));
  const kit = { ...d.preset("突击"), hp: 1, reserve: 0, medCount: 0, primarySight: "无" };
  d.navigate("port", kit, false);
  assert.equal(window.history.url, "?prepare=port");
  assert.equal(data.size, 0);
  d.navigate("port", kit, true);
  assert.equal(window.history.url, "?map=port");
  assert.deepEqual(d.restore("port"), Object.assign(d.preset("突击"), {primarySight:"无"}));
  assert.deepEqual(d.restore("villa"), d.preset("潜入"));
  assert.equal(d.snapshot("villa"), null);
  data.set([...data.keys()][0], "broken");
  assert.deepEqual(d.restore("port"), d.preset("均衡"));
  assert.equal(d.snapshot("port").primaryWeapon, "AKM");
  const invalid = d.normalize("port", { primaryWeapon:"GLOCK17", primarySight:"MAG", secondaryMuzzle:"COMPENSATOR",
    secondaryUnder:"GRIP", throwA:"flash", throwB:"flash" });
  assert.deepEqual(invalid, Object.assign(d.preset("均衡"), {throwA:"flash"}));
  window.localStorage.setItem = () => { throw new Error("disabled"); };
  d.navigate("villa", d.preset("突击"), true);
  assert.deepEqual(d.snapshot("villa"), d.preset("突击"));
});

test("V2 P5 prepared rounds and retries rebuild both weapons and consumables from launch gear", () => {
  for (const map of ["port", "villa"]) {
    const gear = {primaryWeapon:"AKM", primaryMagazine:"MAG", primaryMuzzle:"SUPPRESSOR",
      secondaryMagazine:"MAG", throwA:"flash", throwB:"frag"};
    const g = game({ port:true, villa:map === "villa", display:{}, keepMap:true, settings:{mapSeed:7183}, deployment:{ map, gear } });
    const hp = g.player.hp;
    const check = () => {
      const [gun, pistol] = g.loadout.slots;
      assert.deepEqual([gun.name, gun.ammo, gun.reserve, pistol.ammo], ["AKM",45,90,15]);
      assert.equal(g.loadout.hasPart("SUPPRESSOR"), true);
      assert.equal(g.tactics.count.flash, 2);
      assert.equal(g.tactics.count.med, 2);
      assert.equal(g.player.hp, hp);
    };
    check();
    g.loadout.active.reserve = g.loadout.active.ammo = g.tactics.count.flash = g.tactics.count.med = 0;
    assert.ok(g.loadout.exchangeWeapon({id:"MP5", ammo:3}, g.player));
    assert.equal(g.loadout.active.name, "MP5");
    g.player.hp = 1;
    g.state.gameOver = true;
    g.key("Enter");
    check();
  }
});

function lootScene(settings = {}) {
  const g = game({ port:true, settings:{ primaryMuzzle:"SUPPRESSOR", supplyChance:0, ...settings } });
  g.state.enemies.length = 0;
  g.props.items.length = 0;
  Object.assign(g.player, {x:1000, y:1000});
  for (const file of g.mission.safes) file.collected = true;
  return g;
}

function dropRifle(g, offset = 10, rounds = 13, reserve = 23) {
  const enemy = { x:g.player.x + offset, y:g.player.y, hp:0, ammo:{rounds, reserve},
    weapon:{definition:{id:"AKM", caliber:"7.62×39mm"}, fitted:{Muzzle:"COMPENSATOR"}} };
  g.loadout.drop(enemy);
  return g.loadout.ground.at(-1);
}

function lootFrame(g) {
  const images = [], labels = [], boxes = [], fills = [];
  const ctx = {
    save() {}, restore() {}, translate() {}, rotate() {}, strokeText() {},
    drawImage: sprite => images.push(sprite.id), fillText: label => labels.push(label),
    strokeRect: (...args) => boxes.push(args), fillRect: (...args) => fills.push(args),
  };
  g.loadout.drawSupplies(ctx, 760, 820, () => true, 480, 360);
  g.loot.draw(ctx, 760, 820, 480, 360);
  g.loadout.drawNotices(ctx, 240, 180);
  return { images, labels, boxes, fills };
}

test("V2 loot dense drops show only equipment until C inspects a single target", () => {
  const g = lootScene();
  const icons = {};
  for (const id of ["AKM","COMPENSATOR","HP","SMG"]) icons[id] = {id, width:32, height:16};
  g.setEquipmentIcons(icons);
  for (let i = 0; i < 48; i++) dropRifle(g, 8, i % 30);
  g.loadout.supplies.push({kind:"HP", x:1000, y:1000, amount:15});
  const standing = lootFrame(g);
  assert.deepEqual(standing.images, Array(48).fill(["AKM","COMPENSATOR"]).flat());
  assert.deepEqual([standing.labels, standing.boxes, standing.fills], [[], [], []]);
  assert.equal(g.loot.cycle(1), false);
  const toggle = () => { g.key("KeyC"); g.release("KeyC"); };
  toggle();
  const crouched = lootFrame(g);
  assert.equal(crouched.boxes.length, 1);
  assert.ok(crouched.labels.includes("滚轮切换  1/48"));
  assert.ok(crouched.labels.some(label => label.includes("[E]")));
  assert.equal(g.loot.cycle(1), true);
  assert.ok(lootFrame(g).labels.includes("滚轮切换  2/48"));
  toggle();
  assert.deepEqual(lootFrame(g), standing);
  toggle();
  assert.ok(lootFrame(g).labels.includes("滚轮切换  1/48"));
});

test("V2 loot standing hold reveals the locked gun only past tap time and closes on cancel or swap", () => {
  const g = lootScene();
  dropRifle(g, 10, 12);
  dropRifle(g, 5, 7);
  g.key("KeyE");
  g.loot.tick(250);
  assert.deepEqual(lootFrame(g).labels, []);
  g.loot.tick(251);
  const hold = lootFrame(g);
  assert.equal(hold.boxes.length, 1);
  assert.ok(hold.labels.some(label => label.includes("剩余 7 发")));
  assert.ok(hold.labels.some(label => label.includes("松开取消")));
  assert.ok(!hold.labels.some(label => label.includes("滚轮") || label.includes("[E]")));
  assert.ok(hold.fills.some(([, y, width]) => y === 59 && width > 0));
  g.release("KeyE");
  assert.deepEqual(lootFrame(g).labels, []);
  assert.ok(g.loadout.hasPart("SUPPRESSOR"));
  g.key("KeyE");
  g.release("KeyE");
  assert.ok(g.loadout.hasPart("COMPENSATOR"));
  assert.equal(lootFrame(g).labels.length, 1);
  g.key("KeyE");
  g.loot.tick(1000);
  g.release("KeyE");
  const swapped = lootFrame(g);
  assert.deepEqual(swapped.labels, ["已换装 AKM"]);
  assert.deepEqual(swapped.boxes, []);
  g.loadout.update(1, g.player, 100, g.lootPath);
  assert.deepEqual(lootFrame(g).labels, []);
});

test("V2 P6 actual equipment varies by role, uses distinct audio and stats and skips snipers", () => {
  const {g, e} = roleContact("regular");
  const weapons = new Map();
  for (let i = 0; i < 40; i++) {
    const unit = { profile:e.profile };
    g.armory.equip(unit, g.debug.settings);
    assert.ok(Object.keys(unit.weapon.fitted).length <= 1);
    if (!Object.keys(unit.weapon.fitted).length) weapons.set(unit.weapon.definition.id, unit.weapon);
    assert.equal(unit.ammo.rounds, unit.ammo.capacity);
  }
  assert.equal(weapons.size, 2);
  const mp5 = weapons.get("MP5"), akm = weapons.get("AKM");
  assert.ok(mp5.rate > akm.rate && mp5.damage < akm.damage && mp5.spread < akm.spread);
  const sounds = [];
  g.audio.playAt = id => sounds.push(id);
  g.debug.update({readyTime:0, gradualSight:false},g.applyDebug);
  for (const gun of [mp5, akm]) {
    Object.assign(e, {weapon:gun, shootCd:0, angle:Math.PI, recognition:1});
    g.updateEnemies(.01);
    assert.equal(g.state.bullets.at(-1).damage, gun.damage);
    assert.equal(e.shootCd, 1/gun.rate);
    assert.ok(sounds.includes(gun.definition.shot));
  }
  const sniper = roleContact("sniper");
  sniper.e.hp = 0;
  sniper.g.updateEnemies(.01);
  assert.equal(sniper.g.loadout.ground.length, 0);
  assert.ok(sniper.g.loadout.supplies.every(item => item.kind === "HP"));
});

test("V2 P6 only a death drops one actual magazine, a limited reserve and one fitted part", () => {
  const {g,e} = roleContact("heavy");
  const kit = g.loadout;
  assert.equal(e.weapon.fitted.Magazine, "MAG");
  assert.equal(e.ammo.capacity, g.debug.settings.heavyMag + g.debug.settings.smgMag);
  e.knockT = 1;
  kit.drop(e);
  assert.equal(kit.ground.length, 0);
  e.hp = 0;
  Object.assign(e.ammo, {rounds:17, reserve:2});
  g.updateEnemies(.05);
  kit.drop(e);
  assert.equal(kit.ground.length, 1);
  const gun = kit.ground[0];
  assert.deepEqual([gun.id,gun.ammo],["AKM",17]);
  assert.ok(Object.values(e.weapon.fitted).includes(gun.part.kind));
  const ammo = kit.supplies.find(item => item.caliber);
  assert.ok(ammo.amount > 0 && ammo.amount <= 2);
  assert.equal(ammo.caliber, "7.62×39mm");
  assert.equal(kit.supplies.filter(item=>!item.caliber && item.kind !== "HP").length,1);
  dropRifle(g, 10, 0, 0);
  assert.equal(kit.ground.at(-1).ammo, 0);
  assert.equal(kit.supplies.filter(item=>item.caliber).length,1);
});

test("V2 P6 E taps exchange only the active mount, holds swap only the gun and preserve both ammo pools", () => {
  const g = lootScene();
  const kit = g.loadout;
  const item = dropRifle(g);
  kit.active.ammo = 7;
  kit.active.reserve = 11;
  const update = () => kit.update(.01,g.player,100,g.lootPath);
  update();
  assert.ok(kit.hasPart("SUPPRESSOR"));
  assert.ok(kit.supplies.some(i=>i.caliber));
  const press = duration => {
    g.key("KeyE");
    g.loot.tick(duration * 1000);
    g.release("KeyE");
  };
  press(.25);
  assert.ok(kit.hasPart("COMPENSATOR"));
  assert.equal(item.part.kind, "SUPPRESSOR");
  press(.251);
  press(.99);
  assert.ok(kit.hasPart("COMPENSATOR"));
  assert.equal(kit.active.name, "MP5");
  press(1);
  assert.deepEqual([kit.active.name,kit.active.ammo,kit.active.reserve,item.id,item.ammo], ["AKM",13,0,"MP5",7]);
  update();
  assert.equal(kit.active.reserve,3);
  assert.equal(kit.supplies.length,1);
  for (let i=0;i<4;i++) {
    press(1.2);
    update();
    assert.equal(kit.active.ammo + item.ammo, 20);
    assert.equal(kit.slots[1].reserve,11);
    assert.equal(item.part.kind,"SUPPRESSOR");
  }
  assert.equal(kit.active.reserve,3);
  press(.01);
  assert.ok(kit.hasPart("SUPPRESSOR"));
  assert.equal(item.part.kind,"COMPENSATOR");
  assert.equal(g.player.tossECd,0);
  g.restart();
  assert.equal(g.loadout.ground.length,0);
  assert.equal(g.loadout.active.name,"MP5");
});

test("V2 P6 overlaps cycle and lock, manual parts fill empty mounts, F2 controls both thresholds", () => {
  const g = lootScene({primaryMuzzle:"无", lootTap:.15, lootHold:.6});
  const a = dropRifle(g, 8, 5), b = dropRifle(g, 8, 9);
  g.key("KeyC");
  g.release("KeyC");
  g.canvas.wheel({deltaY:1,preventDefault(){}});
  g.key("KeyE");
  g.loot.tick(200);
  g.release("KeyE");
  assert.ok(!g.loadout.hasPart("COMPENSATOR"));
  g.key("KeyE");
  g.release("KeyE");
  assert.ok(g.loadout.hasPart("COMPENSATOR"));
  assert.ok(!b.part && a.part);
  g.key("KeyE");
  assert.equal(g.loot.cycle(-1),false);
  a.x = g.player.x;
  g.loot.tick(600);
  g.key("KeyE",true);
  g.loot.tick(1000);
  g.release("KeyE");
  assert.deepEqual([g.loadout.active.ammo,a.ammo,b.ammo],[9,5,30]);
});

test("V2 P6 shooting, rolling, blur, tactical pause, leaving range and walls cancel without a tap", () => {
  for (const action of [
    g=>g.mouse(0,"mousedown"), g=>g.key("Space"), g=>g.blur(), g=>g.key("Tab"),
    g=>{ g.player.x -= 90; }, g=>g.covers.push({x:g.player.x+4,y:g.player.y-8,w:2,h:16}),
  ]) {
    const {g} = planningGame();
    g.props.items.length = 0;
    const item = dropRifle(g);
    assert.ok(g.loot.begin());
    g.loot.tick(100);
    action(g);
    g.loot.tick(110);
    if (g.orders.active) g.key("Tab");
    g.state.focused = true;
    g.release("KeyE");
    assert.equal(item.part?.kind,"COMPENSATOR");
    assert.equal(g.loadout.active.name,"MP5");
  }
  const g = lootScene({primaryWeapon:"AKM"});
  g.loadout.active.reserve = 0;
  dropRifle(g);
  g.covers.push({x:1005,y:995,w:2,h:10,seeThrough:true});
  g.loadout.update(.1,g.player,100,g.lootPath);
  assert.equal(g.loadout.active.reserve,0);
  assert.equal(g.loot.begin(),false);
});

test("V2 P6 rescue, extraction, documents and supply boxes keep immediate E priority", () => {
  const {g,a,p,down} = rescueGame();
  Object.assign(a,{x:p.x-13,y:p.y});
  down(a);
  dropRifle(g);
  g.key("KeyE");
  assert.ok(p.aid);
  const port = taskGame("paper");
  visitTask(port,port.mission.safes[0]);
  dropRifle(port);
  port.key("KeyE");
  assert.equal(port.mission.collected,1);
  port.release("KeyE");
  assert.ok(!port.loadout.hasPart("COMPENSATOR"));
  const box = port.props.items.find(i=>i.kind === "ammoBoxes");
  Object.assign(port.player,{x:box.x,y:box.y});
  port.loadout.active.reserve = 0;
  dropRifle(port);
  port.key("KeyE");
  assert.ok(box.used);
  const siege = game({port:true,settings:{mixedTasks:false}});
  finishUpload(siege);
  const ex = siege.mission.extract;
  Object.assign(siege.player,{x:ex.x,y:ex.y});
  for (let i = 0; i < 48; i++) dropRifle(siege);
  siege.key("KeyE");
  assert.equal(ex.phase,"hold");
  siege.release("KeyE");
  siege.key("KeyE");
  siege.loot.tick(1100);
  siege.release("KeyE");
  assert.equal(siege.loadout.active.name, "AKM");
  assert.equal(ex.phase, "hold");
  assert.equal(siege.player.tossECd, 0);
  siege.props.items.push({kind:"ammoBoxes", x:ex.x, y:ex.y});
  siege.key("KeyE");
  siege.release("KeyE");
  assert.equal(siege.loadout.active.reserve, 30);
  assert.ok(siege.props.items.at(-1).used);
});

test("V2 R01 inactive supplies allow taps and holds without spending a box or tossing", () => {
  for (const kind of ["ammoBoxes", "healthBoxes", "terminals"]) {
    const g = lootScene();
    const rifle = dropRifle(g);
    const box = {kind, x:rifle.x, y:rifle.y, used:false};
    g.props.items.push(box);
    g.key("KeyE");
    g.release("KeyE");
    assert.ok(g.loadout.hasPart("COMPENSATOR"), kind);
    g.key("KeyE");
    g.loot.tick(1100);
    g.release("KeyE");
    assert.equal(g.loadout.active.name, "AKM", kind);
    assert.equal(box.used, false);
    assert.equal(g.player.tossECd, 0);
  }
});

test("V2 R01 active supplies win over a nearer full box and overlapping loot", () => {
  const g = lootScene();
  const gun = dropRifle(g);
  const full = {kind:"healthBoxes", x:g.player.x, y:g.player.y};
  const ammo = {kind:"ammoBoxes", x:gun.x, y:gun.y};
  g.props.items.push(full, ammo);
  g.loadout.active.reserve = 0;
  g.key("KeyE");
  g.release("KeyE");
  assert.ok(ammo.used && !full.used);
  assert.ok(g.loadout.hasPart("SUPPRESSOR"));
  g.key("KeyE");
  g.release("KeyE");
  assert.ok(g.loadout.hasPart("COMPENSATOR"));
});

test("V2 R01 locked files and unaffordable rescues yield to loot until usable", () => {
  const vault = taskGame("vault");
  const file = vault.mission.safes[0];
  visitTask(vault, file);
  dropRifle(vault, 0);
  vault.key("KeyE");
  vault.loot.tick(1100);
  vault.release("KeyE");
  assert.equal(vault.loadout.active.name, "AKM");
  assert.equal(vault.mission.collected, 0);
  file.card.held = true;
  holdTask(vault, 5);
  assert.equal(vault.mission.collected, 1);

  const {g,a,p,down} = rescueGame();
  Object.assign(a, {x:p.x-13, y:p.y});
  down(a);
  a.med.kits = g.tactics.count.med = 0;
  dropRifle(g);
  g.key("KeyE");
  g.loot.tick(1100);
  g.release("KeyE");
  assert.equal(g.loadout.active.name, "AKM");
  g.tactics.count.med = 1;
  g.key("KeyE");
  assert.ok(p.aid);
});

test("V2 R01 villa road allows loot while blocked and after calling, but a clear call wins", () => {
  const {g,team} = vipEscape({pickupWait:1,pickupLanding:1});
  const {x,y} = g.world.roadPickup;
  Object.assign(g.player, {x,y});
  team.vip.hp = 0;
  const guard = {hp:10,x:x+20,y,duty:{kind:"airfield"}};
  g.state.enemies = [guard];
  g.resolveVillaTarget(0,0,0);
  dropRifle(g, 0);
  const hold = () => {
    g.key("KeyE");
    g.loot.tick(1100);
    g.release("KeyE");
  };
  hold();
  assert.equal(g.loadout.active.name, "AKM");
  guard.x += 300;
  hold();
  assert.equal(g.mission.extract.phase, "hold");
  assert.equal(g.loadout.active.name, "AKM");
  hold();
  assert.equal(g.loadout.active.name, "MP5");
});

test("V2 R02 supply amounts follow caliber across slots and respect the reserve cap", () => {
  for (const [primaryWeapon, pistol, amount] of [["MP5",false,45], ["MP5",true,45], ["AKM",false,30]]) {
    const g = lootScene({primaryWeapon});
    if (pistol) { g.key("Digit2"); g.updatePlayer(1,0,0); }
    const [primary, secondary] = g.loadout.slots;
    primary.reserve = 0;
    const box = () => g.props.items.push({kind:"ammoBoxes", x:g.player.x, y:g.player.y});
    box();
    assert.ok(g.props.use());
    assert.equal(primary.reserve, amount);
    assert.equal(secondary.reserve, primaryWeapon === "MP5" ? amount : 30);
    assert.equal(g.props.use(), false);
    primary.reserve = primaryWeapon === "MP5" ? 119 : 89;
    box();
    assert.ok(g.props.use());
    assert.equal(primary.reserve, primaryWeapon === "MP5" ? 120 : 90);
  }
});

test("V2 R02 a saved MP5 refill applies to both 9mm guns unless an explicit caliber value exists", () => {
  const g = lootScene({smgRefill:55, pistolRefill:5});
  assert.equal(g.debug.settings.refill9mm, 55);
  assert.equal(g.debug.settings.refill762, 30);
  assert.equal(lootScene({smgRefill:55, refill9mm:40}).debug.settings.refill9mm, 40);
});

test("V2 R03 each dropped gun keeps its selector and restores the matching shot profile", () => {
  for (const primaryWeapon of ["MP5", "AKM"]) {
    const g = lootScene({primaryWeapon});
    g.key("Digit1");
    g.release("Digit1");
    const kit = g.loadout;
    const single = kit.active.hipSpread;
    kit.active.ammo = 7;
    const rifle = dropRifle(g);
    for (let i = 0; i < 4; i++) {
      g.key("KeyE");
      g.loot.tick(1100);
      g.release("KeyE");
      const original = i % 2 === 1;
      assert.equal(kit.active.fullAuto, !original);
      assert.equal(rifle.fullAuto, original);
      assert.equal(kit.active.ammo, original ? 7 : 13);
      if (original) assert.equal(kit.active.hipSpread, single);
    }
  }
});

test("V2 R04 both ammo pickup zones remain active without loose ammo sprites, never through walls", () => {
  const g = lootScene({primaryWeapon:"AKM"});
  const kit = g.loadout;
  kit.active.reserve = 0;
  const rifle = dropRifle(g,0);
  const offset = {x:rifle.x + 18, y:rifle.y};
  const tick = () => kit.update(.01, g.player, 100, g.lootPath);
  Object.assign(g.player, offset);
  g.covers.push({x:rifle.x+5, y:rifle.y-10, w:2, h:20, seeThrough:true});
  tick();
  assert.equal(kit.active.reserve, 0);
  g.covers.pop();
  g.player.x = offset.x + 15;
  tick();
  assert.equal(kit.active.reserve, 0);
  Object.assign(g.player, offset);
  tick();
  assert.equal(kit.active.reserve, 3);
  g.player.x = rifle.x;
  tick();
  assert.equal(kit.active.reserve, 3);
  dropRifle(g,0);
  tick();
  assert.equal(kit.active.reserve, 6);
});

test("V2 R06 prepared retries keep the launch kit while direct starts honor F2", () => {
  for (const prepared of [true, false]) {
    const gear = {primaryWeapon:"MP5",primaryMuzzle:"SUPPRESSOR",throwA:"frag",throwB:"smoke"};
    const deployment = prepared ? {map:"port",gear} : undefined;
    const g = game({port:true, deployment});
    g.debug.update({primaryWeapon:"AKM",primaryMuzzle:"COMPENSATOR",throwA:"flash"}, g.applyDebug);
    g.restart();
    assert.equal(g.loadout.active.name, prepared ? "MP5" : "AKM");
    assert.ok(g.loadout.hasPart(prepared ? "SUPPRESSOR" : "COMPENSATOR"));
    assert.equal(g.tactics.count[prepared ? "frag" : "flash"], 2);
  }
});

test("V2 P6 the ground list is bounded and cleanup cannot resurrect spent supplies", () => {
  const g = lootScene();
  const first = dropRifle(g);
  for (let i=0;i<500;i++) dropRifle(g);
  assert.equal(g.loadout.ground.length,48);
  assert.equal(g.loadout.supplies.length,96);
  assert.ok(!g.loadout.supplies.includes(first.part));
  g.loadout.update(91,g.player,100,g.lootPath);
  assert.equal(g.loadout.ground.length + g.loadout.supplies.length,0);
});

test("V2 P7 loose ammo relieves pressure without funding repeated full defenses", () => {
  // Seeded roles and guns, perfect hits, all compatible reserves recovered.
  // Loaded magazines require a gun exchange and are excluded from auto-pickup.
  for (const primaryWeapon of ["MP5", "AKM"]) {
    const g = game({port:true, settings:{primaryWeapon, primaryMagazine:"MAG", supplyChance:0}});
    const settings = g.debug.settings;
    const waves = 128;
    let spent = 0, gained = 0, selfFunded = 0;
    for (let wave = 0; wave < waves; wave++) {
      const kit = g.createLoadout(() => 0, () => 0);
      const gun = kit.active;
      assert.equal(gun.name, primaryWeapon);
      gun.reserve = 0;
      let hits = 0;
      for (let i = 0; i < settings.defenseLimit; i++) {
        const e = {x:g.player.x, y:g.player.y};
        g.roles.spawn(e, settings);
        g.armory.equip(e, settings);
        hits += Math.ceil(e.hp / gun.damage);
        e.hp = 0;
        kit.drop(e);
      }
      kit.update(.05, g.player, 100, () => true);
      if (gun.reserve >= hits) selfFunded++;
      spent += hits;
      gained += gun.reserve;
    }
    // Even without loot, 60% accuracy should cover the mean full wave.
    const start = g.loadout.active;
    assert.ok(spent / waves <= .6 * (start.ammo + start.reserve), primaryWeapon);
    assert.ok(gained > spent * .3 && gained < spent * .65, primaryWeapon);
    assert.ok(selfFunded < waves * .05, primaryWeapon);
  }
});

test("V2 P7 sustained fire empties the primary but leaves a usable pistol magazine", () => {
  for (const primaryWeapon of ["MP5", "AKM"]) {
    const gear = {primaryWeapon, primaryMagazine:"MAG"};
    const g = game({port:true, deployment:{map:"port", gear}});
    const [gun, pistol] = g.loadout.slots;
    const initial = gun.ammo + gun.reserve;
    assert.equal(initial, primaryWeapon === "MP5" ? 165 : 135);
    g.input.lmb = true;
    for (let i = 0; i < 400; i++) g.updatePlayer(.05, 0, 0);
    assert.equal(gun.ammo + gun.reserve, 0);
    assert.equal(g.state.bullets.length, initial);
    g.input.lmb = false;
    g.key("Digit2");
    g.updatePlayer(1, 0, 0);
    assert.equal(g.loadout.active, pistol);
    g.input.lmbPressed = true;
    g.updatePlayer(.05, 0, 0);
    assert.equal(g.state.bullets.length, initial + 1);
    assert.equal(pistol.ammo, 9);
    assert.equal(pistol.reserve, primaryWeapon === "MP5" ? 0 : 30);
  }
});

test("V2 P7 repeated retries discard looted weapons, parts and loose rounds", () => {
  const gear = {primaryWeapon:"MP5", primaryMuzzle:"SUPPRESSOR", primaryMagazine:"QUICKMAG"};
  const g = game({port:true, deployment:{map:"port", gear}});
  for (let round = 0; round < 4; round++) {
    const kit = g.loadout;
    assert.deepEqual([kit.active.name, kit.active.ammo, kit.active.reserve], ["MP5", 30, 120]);
    assert.ok(kit.hasPart("SUPPRESSOR") && kit.hasPart("QUICKMAG"));
    assert.equal(kit.ground.length + kit.supplies.length + kit.notices.length, 0);
    const rifle = dropRifle(g);
    kit.active.ammo = kit.active.reserve = 0;
    assert.ok(kit.exchangePart(rifle.part));
    assert.ok(kit.exchangeWeapon(rifle, g.player));
    assert.equal(kit.active.reserve, 0);
    kit.update(.05, g.player, 100, () => true);
    assert.deepEqual([kit.active.name, kit.active.ammo, kit.active.reserve], ["AKM", 13, 3]);
    assert.ok(kit.hasPart("COMPENSATOR"));
    g.state.gameOver = true;
    g.key("Enter");
    g.release("Enter");
  }
});
