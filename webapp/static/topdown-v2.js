/* global PIXI */
"use strict";

window.createPortAimCamera = function createPortAimCamera() {
  let x = 0, y = 0;
  function update(dt, player, width, height) {
    const reach = player.aiming ? Math.min(96, Math.min(width, height) / 4) : 0;
    // Reach 95% of the target in 300 ms and return in 200 ms.
    const blend = 1 - Math.exp(-dt * (player.aiming ? 10 : 15));
    x += (Math.cos(player.angle) * reach - x) * blend;
    y += (Math.sin(player.angle) * reach - y) * blend;
    if (!player.aiming && Math.hypot(x, y) < 0.1) x = y = 0;
  }
  return { update, get x() { return x; }, get y() { return y; } };
};

// The perimeter and the aisle centre lines form a walkable two-leg route.
// Test the whole swept player footprint, not just the destination.
window.createPortRound = function createPortRound(generate, random, radius, count) {
  const world = generate();
  const start = world.playerSpawn;
  const open = (x1, y1, x2, y2) => {
    const left = Math.min(x1, x2) - radius;
    const right = Math.max(x1, x2) + radius;
    const top = Math.min(y1, y2) - radius;
    const bottom = Math.max(y1, y2) + radius;
    return !world.covers.some(b =>
      left <= b.x + b.w && right >= b.x && top <= b.y + b.h && bottom >= b.y
    );
  };
  const candidates = world.safeCandidates.filter(({ x, y }) =>
    Math.hypot(start.x - x, start.y - y) >= 260 &&
    open(start.x, start.y, start.x, y) && open(start.x, y, x, y)
  );
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  // Keep one search objective in each kind of large interior.
  if (world.zones) {
    for (const type of ["office", "warehouse"]) {
      const i = candidates.findIndex(p => p.interior === type);
      if (i >= 0) candidates.unshift(...candidates.splice(i, 1));
    }
  }
  const safes = [], routes = [];
  const yard = world.grounds.find(g => g.kind === "yard_zone");
  for (const { x, y } of candidates) {
    if (safes.some(s => Math.hypot(x - s.x, y - s.y) < 220)) continue;
    if (world.zones) {
      // Each alternative leaves the objective via a different doorway or aisle.
      const east = yard.x + yard.w - 40, north = yard.y + 50;
      const paths = [
        [{ x, y }, { x: start.x, y }, start],
        [{ x, y }, { x, y: start.y }, start],
        [{ x, y }, { x: east, y }, { x: east, y: start.y }, start],
        [{ x, y }, { x, y: north }, { x: start.x, y: north }, start],
      ].filter(path => path.every((p, i) => !i || open(path[i - 1].x, path[i - 1].y, p.x, p.y)));
      if (paths.length < world.minRoutes) continue;
      routes.push(paths);
    }
    safes.push({ x, y, collected: false });
    if (safes.length === count) break;
  }
  if (safes.length !== count) return null;
  return { ...world, safes, routes, propPoints: candidates.filter(p => safes.every(s => Math.hypot(p.x - s.x, p.y - s.y) > 64)) };
};

// Use a separate stream so class selection never changes layout or spawn positions.
window.createPortRoles = function createPortRoles(random) {
  const roles = ["regular", "assault", "heavy", "sniper"];

  function profile(role, settings) {
    const scale = stat => role === "regular" ? 1 : settings[role + stat] / 100;
    return {
      role,
      hp: Math.round(settings.hp * scale("Hp")),
      speed: scale("Speed"),
      damage: Math.max(1, Math.round(settings.damage * scale("Damage"))),
      rate: settings.rate * scale("Rate"),
      spread: settings.spread * scale("Spread"),
      distance: settings[role + "Distance"],
    };
  }

  function spawn(e, settings, forced) {
    const total = roles.reduce((sum, role) => sum + settings[role + "Weight"], 0);
    let pick = random() * total;
    const role = roles.find(name => (pick -= settings[name + "Weight"]) < 0) ?? "regular";
    e.profile = profile(forced ?? role, settings);
    e.hp = e.profile.hp;
  }

  function configure(e, settings) {
    const old = e.profile;
    const next = profile(old.role, settings);
    if (e.hp > 0) e.hp *= next.hp / old.hp;
    e.shootCd *= old.rate / next.rate;
    e.profile = next;
  }

  return { spawn, configure };
};

// Recognition is local to each soldier. Only confirmed contact reaches the
// alarm and firing systems. Return the part of this frame left for aiming.
window.portDetection = {
  update(e, player, settings, dt, visible, distance, eccentricity, visibility = 1) {
    e.recognizing = false;
    if (!settings.gradualSight) {
      e.recognition = 0;
      return visible ? dt : null;
    }
    const prior = e.recognition ?? 0;
    if (!visible) {
      e.recognition = Math.max(0, prior - dt / settings.forgetTime);
      return null;
    }
    const duration = settings.detectNear + (settings.detectFar - settings.detectNear) * distance / settings.sight;
    const motion = player.rollT > 0 || (player.stepping && player.sprinting) ? settings.sprintGain :
      player.stepping ? 100 : settings.stillGain;
    const rate = (player.sneaking && !player.rollT ? settings.sneakGain / 100 : 1) * motion / 100 * (1 - (1 - settings.edgeGain / 100) * eccentricity ** 2) / duration;
    // At arm's length even a motionless intruder is conspicuous.
    const effective = window.operationMap !== "villa" && distance < 24 ?
      Math.max(rate, 1 / (.25 + .95 * distance / 24)) : rate;
    const needed = (1 - prior) / (effective * visibility);
    if (needed <= dt + 1e-9) {
      e.recognition = 1;
      return Math.max(0, dt - needed);
    }
    e.recognition = prior + effective * visibility * dt;
    e.recognizing = true;
    const observing = e.recognition >= settings.observeAt / 100;
    const delta = Math.atan2(player.y - e.y, player.x - e.x) - e.angle;
    const turn = settings.observeTurn * Math.PI / 180 * dt * (observing ? 1 : .3);
    e.angle += Math.max(-turn, Math.min(turn, Math.atan2(Math.sin(delta), Math.cos(delta))));
    return null;
  },

  draw(c, e, settings, x, y) {
    if (!settings.detectionCue || !settings.gradualSight || !e.recognition) return;
    const confirmed = e.recognition === 1;
    const observing = e.recognition >= settings.observeAt / 100;
    const color = confirmed ? "#ff6859" : observing ? "#ffad46" : "#ffe88b";
    c.save();
    c.globalAlpha = confirmed || e.recognizing ? 1 : .6;
    c.fillStyle = "#06111cf2";
    c.fillRect(x - 15, y - 14, 30, 13);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 8px sans-serif";
    c.fillStyle = color;
    c.fillText(confirmed ? "确认" : !e.recognizing ? "消退" : observing ? "观察" : "怀疑", x, y - 9);
    c.fillRect(x - 14, y - 4, 28 * e.recognition, 2);
    c.restore();
  },
};

// One stationary patch per shooter. Store world coordinates, never the actor.
window.createPortSight = function createPortSight(width, height, rays, clear, settings) {
  const shots = new Map();
  let { radius, hold, fade, inset, readyTime, sniperAim } = settings;

  function configure(w, h, options) {
    width = w;
    height = h;
    const rebuild = radius !== options.radius;
    ({ radius, hold, fade, inset, readyTime, sniperAim } = options);
    if (rebuild) {
      for (const shot of shots.values()) shot.boundary = rays(shot.x, shot.y, 0, Math.PI * 2, 96, radius);
    }
    tick(0);
  }

  function inside(e, camX, camY, pad = inset) {
    const x = e.x - camX, y = e.y - camY;
    return x >= pad && x <= width - pad && y >= pad && y <= height - pad;
  }

  function ready(e, dt, eligible, delay = readyTime) {
    if (e.profile?.role === "sniper") {
      // Aim during the end of the cooldown. Losing contact resets the whole warning.
      const duration = e.hasFired ? sniperAim : Math.max(delay, sniperAim);
      e.prepare = eligible && e.shootCd < duration ? (e.prepare || 0) + dt : 0;
      e.aimProgress = Math.min(1, e.prepare / duration);
      return e.prepare >= duration - 1e-9;
    }
    if (e.hasFired) return eligible;
    // Time outside the firing area never counts towards the first shot.
    e.prepare = eligible ? (e.prepare || 0) + dt : 0;
    return eligible && e.prepare >= delay - 1e-9;
  }

  function reveal(e) {
    e.hasFired = true;
    if (e.profile?.role === "sniper") e.prepare = e.aimProgress = 0;
    if (hold + fade === 0) return;
    const { x, y } = e;
    const boundary = rays(x, y, 0, Math.PI * 2, 96, radius);
    shots.set(e.id, { x, y, boundary, age: 0, alpha: 1 });
  }

  function tick(dt) {
    for (const [id, shot] of shots) {
      shot.age += dt;
      shot.alpha = shot.age < hold ? 1 : fade === 0 ? 0 : 1 - (shot.age - hold) / fade;
      if (shot.alpha <= 1e-9) shots.delete(id);
    }
  }

  function exposure(x, y) {
    let intensity = 0;
    for (const shot of shots.values()) {
      if (Math.hypot(x - shot.x, y - shot.y) <= radius && clear(shot.x, shot.y, x, y)) {
        intensity = Math.max(intensity, shot.alpha);
      }
    }
    return intensity;
  }

  // Caller clips to the player's line of sight. Also clip each radial light
  // to the shooter's side of nearby containers.
  function paint(ctx, color, feather = 0) {
    for (const shot of shots.values()) {
      const { x, y, boundary, alpha } = shot;
      ctx.save();
      ctx.globalAlpha = alpha;
      const gradient = ctx.createRadialGradient(x, y, Math.max(0, radius - (feather || 5)), x, y, radius);
      gradient.addColorStop(0, color);
      if (feather) {
        // Sample the same cubic falloff as the cone without changing shot lifetime.
        gradient.addColorStop(0.25, color + "d7");
        gradient.addColorStop(0.75, color + "28");
      }
      gradient.addColorStop(1, color + "00");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      for (const p of boundary) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  return { shots, inside, ready, reveal, tick, exposure, paint, configure };
};

// Keep the same HUD in WebGL and the V2 Canvas fallback.
window.drawPortReticle = function drawPortReticle(ctx, player, camX, camY, scale, kit, raycast) {
  if (player.sprinting || (player.rollT > 0 && !player.dodge?.slide) || kit.switching) return;
  const gun = kit.active;
  const primary = gun.slot === "primary";
  const radius = player.aiming ? gun.aimed : gun.hip;
  const dx = Math.cos(player.angle), dy = Math.sin(player.angle);
  const beam = player.aiming || kit.laser;
  const reach = beam ? raycast(player.x, player.y, dx, dy, radius) : radius;
  const x = player.x - camX, y = player.y - camY;
  const endX = x + dx * reach, endY = y + dy * reach;
  ctx.save();
  ctx.lineCap = "round";
  if ((beam || primary) && reach > gun.muzzle) {
    const converging = player.aiming && kit.focus < 1;
    // Keep the primary weapon cone visible after focus settles. Hip fire uses short edge marks.
    if (converging || primary) {
      const half = kit.spread(player.dodge?.slide) * Math.PI / 180;
      ctx.beginPath();
      for (const sign of [-1, 1]) {
        const angle = player.angle + sign * half;
        const ux = Math.cos(angle), uy = Math.sin(angle);
        const length = raycast(player.x, player.y, ux, uy, radius);
        if (length <= gun.muzzle) continue;
        const start = player.aiming ? gun.muzzle : Math.max(gun.muzzle, length - 7);
        if (primary) ctx.moveTo(x + ux * start, y + uy * start);
        else ctx.moveTo(x + dx * start, y + dy * start);
        ctx.lineTo(x + ux * length, y + uy * length);
      }
      ctx.strokeStyle = "#08111c88";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = kit.laser ? "#ffada5bf" : "#ffffffe0";
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }
    if (kit.laser || (!primary && !converging)) {
      ctx.beginPath();
      ctx.moveTo(x + dx * gun.muzzle, y + dy * gun.muzzle);
      ctx.lineTo(endX, endY);
      ctx.strokeStyle = kit.laser ? "#ff172b65" : "#09111d99";
      ctx.lineWidth = kit.laser ? 2 : 1.5;
      ctx.stroke();
      ctx.strokeStyle = kit.laser ? "#ff3941" : "#ffffffdd";
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }
  const offset = scale % 2 ? 0.5 : 0;
  const snap = value => (Math.round(value * scale - offset) + offset) / scale;
  ctx.translate(snap(endX), snap(endY));
  if (kit.laser || reach < radius) {
    ctx.shadowColor = kit.laser ? "#ff1022" : "#ffffff";
    ctx.shadowBlur = 5;
    ctx.fillStyle = kit.laser ? "#ff2535" : "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff3dd";
    ctx.fillRect(-0.55, -0.55, 1.1, 1.1);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    for (const sign of [-1, 1]) {
      ctx.moveTo(sign * 3, 0);
      ctx.lineTo(sign * 7, 0);
      ctx.moveTo(0, sign * 3);
      ctx.lineTo(0, sign * 7);
    }
    ctx.strokeStyle = "#080b10";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
};

// Terrain is independent of aim. Sample both sides of each padded corner
// so a ray cannot bridge a wall and a distant opening.
window.tracePortTerrain = function tracePortTerrain({ x, y }, covers, far, rays, raycastRect, tactics) {
  const angles = [];
  for (let i = 0; i < rays; i++) angles.push(i * 2 * Math.PI / rays - Math.PI);
  const nearby = [];
  const pad = 0.65;
  for (const b of covers) {
    if (b.seeThrough || b.destroyed) continue;
    const left = b.x - pad - x, right = b.x + b.w + pad - x;
    const top = b.y - pad - y, bottom = b.y + b.h + pad - y;
    if (Math.hypot(Math.max(left, -right, 0), Math.max(top, -bottom, 0)) > far) continue;
    nearby.push(b);
    if (b.kind === "tank") {
      const cx = b.x + b.w / 2 - x, cy = b.y + b.h / 2 - y;
      const center = Math.atan2(cy, cx);
      const arc = Math.asin(Math.min(1, (b.w / 2 + pad) / Math.hypot(cx, cy)));
      for (const a of [center - arc, center + arc]) {
        const edge = Math.atan2(Math.sin(a), Math.cos(a));
        angles.push(edge - 0.00001, edge, edge + 0.00001);
      }
      continue;
    }
    for (const dx of [left, right]) {
      for (const dy of [top, bottom]) {
        const a = Math.atan2(dy, dx);
        angles.push(a - 0.00001, a, a + 0.00001);
      }
    }
  }
  angles.sort((a, b) => a - b);
  const points = [], hits = new Set();
  for (const angle of angles) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let distance = tactics ? tactics.smokeLimit(x, y, dx, dy, far) : far;
    let hit = null;
    for (const box of nearby) {
      const t = raycastRect(x, y, dx, dy, box, distance, pad);
      if (t !== null && t < distance) {
        distance = t;
        hit = box;
      }
    }
    if (hit) hits.add(hit);
    points.push({ x: x + dx * distance, y: y + dy * distance });
  }
  return { points, hits };
};

// The shared simulation owns all positions and visibility. No gameplay RNG here.
window.createPortScene = function createPortScene(canvas, width, height, scale) {
  if (!window.PIXI || !PIXI.utils.isWebGLSupported()) {
    document.querySelector(".badge").textContent = "V2 · WebGL unavailable · Canvas fallback";
    return null;
  }
  const renderer = new PIXI.Renderer({
    view: canvas, width, height, resolution: scale, backgroundColor: 0x253341,
  });
  // Input is handled on the canvas. Detach Pixi's unused interaction ticker.
  renderer.events.setTargetElement(null);
  canvas.style.touchAction = "none";
  const stage = new PIXI.Container();
  const terrain = stage.addChild(new PIXI.Container());
  const yard = terrain.addChild(new PIXI.Container());
  const markings = terrain.addChild(new PIXI.Container());
  const tracks = terrain.addChild(new PIXI.Container());
  let canopy, updateSnow;
  const debris = terrain.addChild(new PIXI.Container());
  let distress;
  const reliefs = [];
  const waterfront = terrain.addChild(new PIXI.Container());
  let updateHarbor, harborSettings;
  const shadows = terrain.addChild(new PIXI.Container());
  const pools = terrain.addChild(new PIXI.Container());
  const indoor = terrain.addChild(new PIXI.Container());
  const roofs = terrain.addChild(new PIXI.Container());
  const contacts = terrain.addChild(new PIXI.Graphics());
  const boxes = [];
  let overlay, villaFloor;

  // Red = history, green = direct sight, blue = temporary gunfire exposure.
  const history = document.createElement("canvas");
  const memory = history.getContext("2d");
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const field = mask.getContext("2d");
  // Render-only weights at logical resolution. Never write into exploration history.
  const materials = document.createElement("canvas");
  materials.width = width;
  materials.height = height;
  const weights = materials.getContext("2d");
  let view, polygon, lastX, lastY, recorded, maskX, maskY;

  function resetFog() {
    memory.clearRect(0, 0, history.width, history.height);
    polygon = null;
    recorded = false;
    maskX = maskY = undefined;
    for (const item of boxes) item.seen = false;
  }

  let smokeRevision;
  function updatePolygon({ x, y }, tactics) {
    if (polygon && lastX === x && lastY === y && smokeRevision === tactics?.revision) return;
    smokeRevision = tactics?.revision;
    lastX = x;
    lastY = y;
    recorded = false;
    maskX = undefined;
    const terrain = window.tracePortTerrain({ x, y }, view.covers, view.far, view.rays, view.raycastRect, tactics);
    polygon = terrainPath(terrain.points);
    for (const item of boxes) {
      item.hit = terrain.hits.has(item.box);
      const b = item.box;
      if (item.damage && b.hp < b.maxHp) {
        item.roof.texture = item.damage[b.destroyed ? 2 : b.hp <= b.maxHp / 2 ? 1 : 0];
        if (b.destroyed) for (const edge of item.roof.children) edge.visible = false;
      }
    }
  }

  function terrainPath(points) {
    const path = new Path2D();
    for (const p of points) path.lineTo(p.x, p.y);
    path.closePath();
    return path;
  }

  // Only write red history. Green sight, blue shot exposure and current hits belong to the player.
  function recordSharedTerrain({ points, hits }) {
    memory.fillStyle = "#f00";
    memory.fill(terrainPath(points));
    for (const item of boxes) if (hits.has(item.box)) item.seen = true;
    maskX = undefined;
  }

  function recordExploration(player, tactics) {
    updatePolygon(player, tactics);
    if (recorded) return;
    memory.fillStyle = "#f00";
    memory.fill(polygon);
    for (const item of boxes) if (item.hit) item.seen = true;
    recorded = true;
    maskX = undefined;
  }

  let hadShots = false, shotFeather = 0, roofDistance = 0, roofFade = 0;
  const buildings = [];
  function updateMask(player, camX, camY, sight, tactics) {
    updatePolygon(player, tactics);
    const hasShots = sight.shots.size > 0;
    if (!hasShots && !hadShots && maskX === camX && maskY === camY) return;
    hadShots = hasShots;
    maskX = camX;
    maskY = camY;
    field.fillStyle = "#000";
    field.fillRect(0, 0, width, height);
    field.save();
    field.translate(-camX, -camY);
    field.drawImage(history, 0, 0);
    field.globalCompositeOperation = "lighter";
    field.fillStyle = "#0f0";
    field.fill(polygon);
    field.globalCompositeOperation = "source-over";
    for (const item of boxes) {
      const { box: b, roof, shade, pool } = item;
      const x = b.x - camX, y = b.y - camY;
      const margin = 5 + (b.overhang ?? 0);
      roof.visible = !b.cleared && x < width + margin && y < height + margin &&
        x + b.w + shadowX + margin > 0 && y + b.h + shadowY + margin > 0;
      shade.visible = roof.visible && !b.destroyed && !b.overhang;
      if (pool) pool.visible = pool.y < camY + height && pool.y + 48 > camY &&
        pool.x < camX + width && pool.x + 96 > camX;
      if (!roof.visible || (!item.hit && !item.seen)) continue;
      // Only the solid footprint receives roof lighting, never the space behind it.
      field.fillStyle = !item.seen ? "#0f0" : item.hit ? "#ff0" : "#f00";
      if (b.kind === "tank") {
        field.beginPath();
        field.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, 2 * Math.PI);
        field.fill();
      } else field.fillRect(b.x, b.y, b.w, b.h);
    }
    for (const { room, sprite, walls } of buildings) {
      sprite.alpha = window.portDistrictArt.opacity(room, player, roofDistance, roofFade);
      sprite.visible = sprite.alpha > 0;
      if (!sprite.visible || !walls.some(item => item.hit || item.seen)) continue;
      // The roof is scenery only. Never record the interior as explored from outside.
      field.globalCompositeOperation = "lighter";
      field.fillStyle = "rgba(255,0,0," + sprite.alpha ** 3 + ")";
      field.fillRect(room.x, room.y, room.w, room.h);
      field.globalCompositeOperation = "source-over";
    }
    if (hasShots) {
      field.clip(polygon);
      field.globalCompositeOperation = "lighter";
      sight.paint(field, "#0000ff", shotFeather);
    }
    field.restore();
    light.uniforms.visibility.baseTexture.update();
  }

  function updateMaterials(camX, camY, exposed, sight) {
    weights.clearRect(0, 0, width, height);
    weights.save();
    weights.translate(-camX, -camY);
    // Preserve hard edges when reducing ground detail in the fog.
    weights.fillStyle = "#f00";
    for (const { box, roof } of boxes) {
      if (roof.visible && !box.destroyed) weights.fillRect(box.x, box.y, box.w, box.h);
    }
    for (const { room, sprite } of buildings) {
      if (sprite.visible) weights.fillRect(room.x, room.y, room.w, room.h);
    }
    // Limit the lift to the visible torso, leaving markers and aim lines alone.
    weights.clip(polygon);
    weights.fillStyle = "#0f0";
    for (const e of exposed) {
      if (e.hp <= 0) continue;
      weights.globalAlpha = view.directView(e.x, e.y) ? 1 : sight.exposure(e.x, e.y);
      weights.beginPath();
      weights.ellipse(e.x, e.y, 7.5, 9, e.angle, 0, Math.PI * 2);
      weights.fill();
    }
    weights.restore();
    light.uniforms.materialMap.baseTexture.update();
  }

  // Warm light from the upper left, with cooler ambient fill in the aisles.
  // Sample noise in world space so that it stays put when the camera moves.
  const weather = window.createPortWeather();
  const summit = window.operationMap === "villa" && window.villaSummit;
  const light = new PIXI.Filter(undefined, `
    precision highp float;
    varying vec2 vTextureCoord;
    uniform sampler2D uSampler;
    uniform vec4 inputSize;
    uniform vec4 inputClamp;
    uniform vec2 camera;
    uniform vec4 muzzleLight;
    uniform float landingLight;
    uniform vec2 focus;
    uniform vec2 heading;
    uniform vec2 viewport;
    uniform vec3 vision;
    // Radial width, inner cone cosine, proximity width and occlusion sampling radius.
    uniform vec4 feather;
    uniform vec2 fogOptions;
    uniform sampler2D visibility;
    uniform sampler2D actors;
    uniform sampler2D materialMap;
    uniform sampler2D weatherMap;
    uniform float snow;
    uniform vec4 climate;

    float noise(vec2 p) {
      vec3 v = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
      v += dot(v, v.yzx + 33.33);
      return fract((v.x + v.y) * v.z);
    }

    // Smooth world-space variation stays fixed as the camera pans or the player turns.
    float edgeNoise(vec2 world) {
      vec2 grid = world / 32.;
      vec2 cell = floor(grid);
      vec2 t = smoothstep(vec2(0.), vec2(1.), fract(grid));
      float a = mix(noise(cell), noise(cell + vec2(1., 0.)), t.x);
      float b = mix(noise(cell + vec2(0., 1.)), noise(cell + vec2(1.)), t.x);
      return mix(a, b, t.y) * 2. - 1.;
    }

    // Separate terrain lighting (x) from foreground visibility (y).
    vec2 fogVisibility(vec2 p, out float known, out float unobstructed) {
      vec2 uv = p / viewport;
      vec2 pixel = 1.0 / viewport;
      vec3 center = texture2D(visibility, uv).rgb;
      // Filter only the mask. Occluders stay sharp; old exploration fades more gradually.
      bool soft = feather.x > 0.0;
      vec3 coverage = center * 4.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.78539816;
        vec2 stepUV = vec2(cos(a), sin(a)) * pixel;
        coverage.r += texture2D(visibility, uv + stepUV * 2.0).r;
        // Stagger the samples over the inner penumbra without adding texture reads.
        float offset = soft ? feather.w * (1.0 - 0.45 * mod(float(i), 2.0)) : 0.85;
        coverage.gb += texture2D(visibility, uv + stepUV * offset).gb;
      }
      coverage /= 12.0;
      known = smoothstep(0.0, 1.0, coverage.r);
      unobstructed = center.g * smoothstep(0.48, 1.0, coverage.g);
      vec2 delta = p - focus;
      float d = length(delta);
      float ambient = .76 * (1. - smoothstep(32., 60., d)) * known;
      if (soft) {
        float facing = dot(delta, heading) / max(d, 0.0001);
        float sides = vision.z <= -1.0 ? 1.0 : smoothstep(vision.z, feather.y, facing);
        float forward = sides * smoothstep(0.0, feather.x, vision.x - d);
        float around = smoothstep(0.0, feather.z, vision.y - d);
        float direct = mix(forward, 1.0, around);
        // Only perturb the side and front gradients. Their endpoints stay fixed.
        if (forward > 0. && forward < 1. && d > 32.) {
          float variation = edgeNoise(p + camera) * smoothstep(32., 80., d);
          forward += .48 * variation * forward * (1. - forward);
        }
        // Fill the remaining shade smoothly without brightening the far side of walls.
        float terrain = mix(mix(forward, 1., around), 1., ambient);
        return max(vec2(terrain, direct), vec2(center.b)) * unobstructed;
      }
      float edge = dot(delta, heading) - d * vision.z;
      float cone = (vision.z <= -1.0 ? 1.0 : smoothstep(0.0, 5.0, edge)) * smoothstep(0.0, 5.0, vision.x - d);
      float closeRange = smoothstep(0.0, 4.0, vision.y - d);
      float clear = max(max(closeRange, cone), coverage.b) * smoothstep(0.0, 1.0, coverage.g);
      return vec2(max(clear, ambient * unobstructed), clear);
    }
    ${summit ? summit.shader : ""}
    void main() {
      vec2 screen = vTextureCoord * inputSize.xy;
      vec2 world = screen + camera;
      float known, unobstructed;
      vec2 views = fogVisibility(screen, known, unobstructed);
      float distanceToPlayer = distance(screen, focus);
      if (landingLight > 0.) {
        float pool = 1. - smoothstep(${summit ? "195., 320." : "48., 165."}, distanceToPlayer);
        views = max(views, vec2(pool * landingLight));
      }
      if (fogOptions.x < .5) views = vec2(1.);
      ${summit ? "views = mix(views,vec2(1.),roadPan);" : ""}
      vec2 material = texture2D(materialMap, screen / viewport).rg;
      float terrainView = views.x;
      vec3 base = texture2D(uSampler, vTextureCoord).rgb;
      float soften = (1. - terrainView) * (1. - material.r) * known;
      if (soften > .01) {
        vec2 tap = inputSize.zw * .55;
        vec2 lo = max(inputClamp.xy, vTextureCoord - tap);
        vec2 hi = min(inputClamp.zw, vTextureCoord + tap);
        vec3 nearby = .25 * (texture2D(uSampler, lo).rgb + texture2D(uSampler, hi).rgb
          + texture2D(uSampler, vec2(lo.x, hi.y)).rgb + texture2D(uSampler, vec2(hi.x, lo.y)).rgb);
        base = mix(base, nearby, .50 * soften);
      }
      float sun = smoothstep(-.84, .98, sin(dot(world, vec2(.014, -.009)))
        + .33 * sin(dot(world, vec2(.031, -.023))));
      float falloff = smoothstep(25., 305., distanceToPlayer);
      vec3 tint = mix(vec3(.64,.88,1.16), vec3(1.28,1.02,.78), sun);
      tint = mix(tint, mix(vec3(.88,.95,1.04), vec3(1.05,1.02,.96), sun), snow);
      float grain = (noise(floor(world * 2.)) - .5) * mix(.010, .056, terrainView);
      vec3 color = base * tint * (1.11 - .33 * falloff) + grain;
      color += vec3(.008,.023,.043) * (1. - sun);
      vec4 fx = texture2D(weatherMap, screen / viewport);
      float wet = climate.y * fx.a;
      float bolt = climate.z;
      float reflection = .5 + .5 * sin(world.y * .66 + .45 * sin(world.x * .43 + climate.w * 3.) + climate.w);
      vec3 sky = vec3(.43, .69, .91);
      color = mix(color, color * .52 + sky * (.23 + .17 * reflection), wet * fx.g);
      color += wet * sky * (.14 * base + .035 * reflection + fx.g * (.09 + .38 * reflection) * max(0., bolt));
      vec4 front = texture2D(actors, screen / viewport);
      color = front.rgb + color * (1. - front.a);
      float dark = (1. - climate.x) * fx.a;
      color *= vec3(1.) - dark * vec3(1.14, .88, .56);
      color += bolt * vec3(.72, .87, 1.) * (.34 + color) * (fx.a - fx.b * .89);
      color += fx.r * vec3(.63, .81, .98) * (1. + bolt) * (1. - snow * front.a);
      float enemyView = max(views.y, .68 * material.g * known * unobstructed);
      float clearView = mix(terrainView, enemyView, front.a);
      float grey = dot(color, vec3(.2126, .7152, .0722));
      vec3 dim = fogOptions.y * mix(vec3(grey), color, .42);
      float flash = max(0., 1. - distance(screen, muzzleLight.xy) / max(1., muzzleLight.z));
      color += vec3(1., .57, .2) * flash * flash * muzzleLight.w * (.4 + base);
      vec3 result = mix(dim * known, color, clearView);
      ${summit ? "result = summitColor(screen,world,result,mix(fogOptions.y*known,1.,clearView),front.a);" : ""}
      gl_FragColor = vec4(result, 1.);
    }`, {
    ...(summit ? summit.uniforms() : {}),
    materialMap: PIXI.Texture.from(materials),
    weatherMap: PIXI.Texture.from(weather.canvas), climate: new Float32Array(4), snow: 0,
    feather: new Float32Array(4),
    landingLight: 0, fogOptions: new Float32Array([1, .30]), muzzleLight: new Float32Array(4), camera: new Float32Array(2), focus: new Float32Array(2), heading: new Float32Array(2),
    viewport: new Float32Array([width, height]), visibility: PIXI.Texture.from(mask),
  });
  light.resolution = scale;
  terrain.filters = [light];
  terrain.filterArea = renderer.screen;

  // Bake repeatable detail once. This generator is independent of gameplay.
  function sampler(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  // Textures are shared by many sprites within a round.
  const roundTextures = new Set();
  function surface(w, h, paint, limit = scale) {
    const tile = document.createElement("canvas");
    const resolution = Math.min(limit, Math.floor(4096 / Math.max(w, h)));
    tile.width = w * resolution;
    tile.height = h * resolution;
    const ctx = tile.getContext("2d");
    ctx.scale(resolution, resolution);
    paint(ctx);
    const texture = PIXI.Texture.from(tile, { resolution });
    roundTextures.add(texture);
    return texture;
  }

  function stroke(ctx, color, thickness, x, y, endX, endY) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  }

  function concrete(ctx) {
    const rand = sampler(241);
    ctx.fillStyle = "#515458";
    ctx.fillRect(0, 0, 384, 384);
    for (let x = 0; x < 384; x += 96) {
      for (let y = 0; y < 384; y += 64) {
        ctx.fillStyle = rand() < 0.5 ? "#fcce9010" : "#18223824";
        ctx.fillRect(x, y, 96, 64);
        ctx.strokeStyle = "#191e2690";
        ctx.lineWidth = 0.45;
        ctx.strokeRect(x, y, 96, 64);
        stroke(ctx, "#e0e0d339", 0.4, x, y + 0.6, x + 96, y + 0.6);
        // Fractures spread from expansion joints.
        let px = x + 8 + rand() * 70;
        let py = y;
        for (let i = 0; i < 7; i++) {
          const nx = px + rand() * 7 - 3;
          const ny = py + rand() * 5;
          stroke(ctx, "#151d2466", 0.6 - i * 0.06, px, py, nx, ny);
          px = nx;
          py = ny;
        }
      }
    }
    for (let i = 0; i < 85; i++) {
      const x = rand() * 384, y = rand() * 384;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, 3 + rand() * 22);
      stain.addColorStop(0, "#131a2350");
      stain.addColorStop(1, "#131a2300");
      ctx.fillStyle = stain;
      ctx.fillRect(x - 25, y - 25, 50, 50);
    }
    for (let i = 0; i < 2700; i++) {
      ctx.fillStyle = rand() < 0.7 ? "#13181e44" : "#ffeac431";
      ctx.fillRect(rand() * 384, rand() * 384, rand() * 1.7, rand());
    }
  }

  // Wear is independent of the concrete joints and the gameplay random stream.
  function wear(ctx) {
    const rand = sampler(875);
    for (let i = 0; i < 10; i++) {
      const x = 20 + rand() * 340, y = 18 + rand() * 345;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rand() - 0.5) * 0.12);
      const w = 9 + rand() * 26, h = 6 + rand() * 13;
      ctx.fillStyle = "#161c2460";
      ctx.fillRect(-1, -1, w + 2, h + 2);
      ctx.fillStyle = i % 3 ? "#545760" : "#686762";
      ctx.fillRect(0, 0, w, h);
      stroke(ctx, "#fff1da47", 0.7, 0, 0, w, 0);
      ctx.restore();
    }
    for (let i = 0; i < 43; i++) {
      const x = rand() * 384, y = rand() * 384;
      for (let j = 0; j < 13; j++) {
        ctx.beginPath();
        ctx.ellipse(x + rand() * 13, y + rand() * 8, 0.4 + rand() * 5, 0.4 + rand() * 2.3, 0, 0, 2 * Math.PI);
        ctx.fillStyle = i % 4 ? "#18191f20" : "#c7a2761e";
        ctx.fill();
      }
    }
    for (let i = 0; i < 6100; i++) {
      ctx.fillStyle = rand() < 0.6 ? "#131c2955" : "#fff2ca42";
      ctx.fillRect(rand() * 384, rand() * 384, rand() * 1.35, rand() * 0.8);
    }
  }

  function laneTexture(size) {
    return surface(288, size, ctx => {
      const rand = sampler(939);
      const asphalt = ctx.createLinearGradient(0, 0, 0, size);
      asphalt.addColorStop(0, "#1a2531");
      asphalt.addColorStop(0.09, "#393f47");
      asphalt.addColorStop(0.5, "#42464d");
      asphalt.addColorStop(0.91, "#393f47");
      asphalt.addColorStop(1, "#1a2531");
      ctx.fillStyle = asphalt;
      ctx.fillRect(0, 0, 288, size);
      for (const side of [-1, 1]) {
        const edge = side < 0 ? 0 : size - 2.5;
        ctx.fillStyle = "#777872";
        ctx.fillRect(0, edge, 288, 2.5);
        for (let x = 0; x < 288; x += 24) {
          stroke(ctx, "#252e35", 1, x, edge, x, edge + 2.5);
          stroke(ctx, "#ffffff59", 0.55, x, edge, x + 23, edge);
        }
        const drain = side < 0 ? 41 : 185, y = side < 0 ? 0 : size - 5;
        ctx.fillStyle = "#131b22";
        ctx.fillRect(drain, y, 16, 5);
        for (let x = drain + 1; x < drain + 16; x += 1.5) {
          stroke(ctx, "#83888a", 0.64, x, y + 0.45, x, y + 4.55);
        }
      }
      for (let i = 0; i < size * 42; i++) {
        ctx.fillStyle = rand() < 0.55 ? "#0c111b60" : "#dfd7b943";
        ctx.fillRect(rand() * 288, rand() * size, rand() * 1.2, rand() * 0.9);
      }
    });
  }

  function lanePaint(size) {
    return surface(288, size, ctx => {
      const rand = sampler(243);
      ctx.fillStyle = "#ffd069";
      for (let x = 3; x < 288; x += 24) ctx.fillRect(x, size / 2 - 0.9, 13, 1.8);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(144, size / 2);
        if (side < 0) ctx.rotate(Math.PI);
        stroke(ctx, "#f0e9d3", 1.1, -144, size / 2 - 5, 144, size / 2 - 5);
        ctx.translate(-48, size / 4);
        ctx.fillStyle = "#ebe8d6";
        ctx.fillRect(-13, -1.5, 16, 3);
        ctx.beginPath();
        ctx.moveTo(2, -5.2);
        ctx.lineTo(13, 0);
        ctx.lineTo(2, 5.2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalCompositeOperation = "destination-out";
      for (let i = 0; i < size * 19; i++) ctx.fillRect(rand() * 288, rand() * size, rand() * 3, rand() * 1.5);
    });
  }

  // Cap the overlap once, with curbs only on sides where the road ends.
  function junction(horizontal, vertical, cache) {
    const x = vertical.x, y = horizontal.y, w = vertical.w, h = horizontal.h;
    const exits = [vertical.y < y, horizontal.x + horizontal.w > x + w,
      vertical.y + vertical.h > y + h, horizontal.x < x];
    const key = [w, h, ...exits].join("-");
    function place([base, paint]) {
      yard.addChild(new PIXI.Sprite(base)).position.set(x, y);
      markings.addChild(new PIXI.Sprite(paint)).position.set(x, y);
    }
    if (cache.has(key)) return place(cache.get(key));
    const rand = sampler(x * 47 + y);
    const base = surface(w, h, ctx => {
      ctx.fillStyle = "#40444b";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < w * h / 7; i++) {
        ctx.fillStyle = rand() < 0.5 ? "#131b2444" : "#ddd6c042";
        ctx.fillRect(rand() * w, rand() * h, rand() * 1.2, rand() * 0.9);
      }
      for (let i = 0; i < 4; i++) {
        if (exits[i]) continue;
        const top = i === 0, left = i === 3;
        const edge = i % 2 ? (left ? 1 : w - 1) : (top ? 1 : h - 1);
        if (i % 2) stroke(ctx, "#777872", 2.5, edge, 0, edge, h);
        else stroke(ctx, "#777872", 2.5, 0, edge, w, edge);
      }
    });
    const paint = surface(w, h, ctx => {
      if (exits.filter(Boolean).length === 2) {
        const sx = exits[1] ? w : 0, ey = exits[2] ? h : 0;
        ctx.strokeStyle = "#ffd069";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([10, 9]);
        ctx.beginPath();
        ctx.moveTo(sx, h / 2);
        ctx.quadraticCurveTo(w / 2, h / 2, w / 2, ey);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#f0e9d3";
        if (exits[0]) ctx.fillRect(5, 1, w / 2 - 7, 2);
        if (exits[1]) ctx.fillRect(w - 3, 5, 2, h / 2 - 7);
        if (exits[2]) ctx.fillRect(w / 2 + 2, h - 3, w / 2 - 7, 2);
        if (exits[3]) ctx.fillRect(1, h / 2 + 2, 2, h / 2 - 7);
      }
    });
    cache.set(key, [base, paint]);
    place(cache.get(key));
  }

  // Keep paint out of crossing lanes, including partial T junctions.
  function roads(world) {
    const lanes = world.grounds.filter(g => g.kind === "lane_h" || g.kind === "lane_v");
    const tiles = new Map(), crossings = [];
    for (const g of lanes) {
      const vertical = g.kind === "lane_v";
      const size = vertical ? g.w : g.h, length = vertical ? g.h : g.w;
      if (!tiles.has(size)) tiles.set(size, [laneTexture(size), lanePaint(size)]);
      const [base, paint] = tiles.get(size);
      function strip(layer, texture, start, end) {
        const tile = layer.addChild(new PIXI.TilingSprite(texture, end - start, size));
        tile.position.set(g.x + (vertical ? size : start), g.y + (vertical ? start : 0));
        if (vertical) tile.rotation = Math.PI / 2;
      }
      strip(yard, base, 0, length);
      const overlaps = lanes.filter(b => b.kind !== g.kind && b.x < g.x + g.w && b.x + b.w > g.x &&
        b.y < g.y + g.h && b.y + b.h > g.y);
      if (vertical) for (const b of overlaps) crossings.push([b, g]);
      const cuts = overlaps.map(b => vertical ? b.y - g.y : b.x - g.x).sort((a, b) => a - b);
      let start = 0;
      for (const cut of [...cuts, length]) {
        if (cut > start) strip(markings, paint, start, cut);
        start = cut + size;
      }
    }
    const junctions = new Map();
    for (const [horizontal, vertical] of crossings) junction(horizontal, vertical, junctions);
  }

  function scatter(world) {
    const rand = sampler(world.seed ?? 127);
    const stamps = Array.from({ length: 6 }, (_, index) => surface(36, 24, ctx => {
      if (index === 0) {
        // Recessed inspection hatch.
        for (const [r, color] of [[9, "#20262a"], [8.2, "#8b8a7d"], [7.4, "#363c40"]]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(18, 12, r, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let i = -5; i <= 5; i += 2) {
          const d = Math.sqrt(42 - i * i);
          stroke(ctx, "#797972", 1, 18 - d, 12 + i, 18 + d, 12 + i);
        }
      } else if (index < 3) {
        for (let i = 0; i < 36; i++) {
          const x = 9 + (i % 3) * 8 + rand() * 3, y = 13 + (i % 3) * 1.5 + rand() * 2;
          const dx = rand() * 9 - 4.5, dy = 1 + rand() * 7;
          stroke(ctx, "#10181399", 1.6, x, y, x + dx + 1, y - dy + 1);
          ctx.fillStyle = i % 2 ? "#899152" : "#596740";
          ctx.beginPath();
          ctx.moveTo(x - 1, y);
          ctx.lineTo(x + dx, y - dy);
          ctx.lineTo(x + 1, y);
          ctx.fill();
        }
      } else {
        for (let i = 0; i < 14; i++) {
          ctx.save();
          ctx.translate(4 + rand() * 28, 3 + rand() * 17);
          ctx.rotate(rand() * 3);
          const w = i < 3 ? 3 + rand() * 2 : 1;
          ctx.fillStyle = "#171e25";
          ctx.fillRect(0.5, 0.7, w, w * 0.7);
          ctx.fillStyle = i < 3 ? "#c2b495" : "#9b9484";
          ctx.fillRect(0, 0, w, w * 0.7);
          ctx.restore();
        }
      }
    }));
    for (const b of world.covers) {
      if (!["container", "cargo", "truck", "barrier"].includes(b.kind) || rand() < 0.27) continue;
      const x = b.x + rand() * b.w, y = b.y + (rand() < 0.5 ? -10 : b.h + 10);
      if (world.grounds.some(g => g.kind.startsWith("lane_") && x > g.x && x < g.x + g.w &&
          y > g.y && y < g.y + g.h)) continue;
      const item = debris.addChild(new PIXI.Sprite(stamps[Math.floor(rand() * stamps.length)]));
      item.anchor.set(0.5);
      item.position.set(x, y);
      item.rotation = rand() * 0.6 - 0.3;
    }
  }

  const palette = { red: "#ad4933", blue: "#366b91", green: "#347d71", yellow: "#cb8932", grey: "#667482" };
  function roofTexture({ w, h, palette: paint }, variant) {
    return surface(w, h, ctx => {
      const rand = sampler(391 + variant * 337);
      ctx.fillStyle = "#101b24";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = palette[paint];
      ctx.fillRect(0.6, 0.6, w - 1.2, h - 1.2);
      const wash = ctx.createLinearGradient(0, 0, w * 0.18, h);
      wash.addColorStop(0, "#ffdd9959");
      wash.addColorStop(0.5, "#2813150a");
      wash.addColorStop(1, "#08152860");
      ctx.fillStyle = wash;
      ctx.fillRect(1, 1, w - 2, h - 2);
      for (let x = 5; x < w - 6; x += 5) {
        const rib = ctx.createLinearGradient(x, 0, x + 4, 0);
        rib.addColorStop(0, "#ffedc637");
        rib.addColorStop(0.24, "#ffe4aa1a");
        rib.addColorStop(0.6, "#19233332");
        rib.addColorStop(0.8, "#0a142458");
        rib.addColorStop(1, "#17202828");
        ctx.fillStyle = rib;
        ctx.fillRect(x, 3, 4, h - 6);
      }
      for (const y of [1, h - 2.4]) {
        stroke(ctx, "#09121e99", 1.4, 1, y + 1, w - 1, y + 1);
        stroke(ctx, "#ffdf9ebb", 0.65, 1, y, w - 1, y);
      }
      // Striped inspection panel.
      ctx.fillStyle = "#131b24";
      ctx.fillRect(w - 20, h - 9, 14, 4.2);
      for (let k = 0; k < 4; k++) {
        stroke(ctx, "#f6bc51", 1.4, w - 19 + k * 3.4, h - 5.3, w - 17 + k * 3.4, h - 8.6);
      }
      for (let i = 0; i < 175; i++) {
        const x = rand() * w;
        const edge = rand() < 0.5 ? 2 : h - 3;
        const y = rand() < 0.65 ? edge + rand() * 2 - 1 : rand() * h;
        ctx.fillStyle = rand() < 0.6 ? "#652e1a97" : "#fff1c86b";
        ctx.fillRect(x, y, rand() * 2.5, rand() * 1.1);
      }
      for (const x of [1, w - 4]) {
        for (const y of [1, h - 3.5]) {
          ctx.fillStyle = "#b7ac93";
          ctx.fillRect(x, y, 3, 2.5);
          ctx.fillStyle = "#161e24";
          ctx.fillRect(x + 0.7, y + 0.6, 1.6, 1.2);
        }
      }
    });
  }

  // One atlas keeps the unique stencils independent of the shared metal textures.
  function stencilAtlas(count) {
    const columns = 12, w = 31, h = 10;
    const atlas = surface(columns * w, Math.ceil(count / columns) * h, ctx => {
      ctx.fillStyle = "#fff1d4c9";
      ctx.font = "bold 7px monospace";
      for (let i = 0; i < count; i++) {
        const prefix = ["PX", "CT", "NK", "TX"][i % 4];
        const number = String(Math.floor(i / 4) + 1).padStart(2, "0");
        ctx.fillText(prefix + " " + number, i % columns * w + 1, Math.floor(i / columns) * h + 8);
      }
    });
    return i => new PIXI.Texture(atlas.baseTexture, new PIXI.Rectangle(
      i % columns * w, Math.floor(i / columns) * h, w, h
    ));
  }

  const heights = { wood: 0.58, fence: 0.2, tank: 1.25, pump: 0.35, car: 0.5, hoist: 0.62, bench: 0.32,
    transformer: 0.78, switchgear: 0.4, booth: 0.9, gate: 0.2, crane: 1.1, wall: 1.22, container: 1, truck: 0.74, forklift: 0.51, rack: 0.42,
    uprightRack: 0.42, server: 0.48, archive: 0.35, meeting: 0.2, lift: 0.51,
    partition: 0.36, cargo: 0.34, desk: 0.2, sandbags: 0.16, barrier: 0.21 };
  const shadowX = 18, shadowY = 23;

  function shadowTexture(w, h, height, round) {
    const dx = 13 * height, dy = 17 * height;
    return surface(w + Math.ceil(dx) + 10, h + Math.ceil(dy) + 10, ctx => {
      ctx.translate(5, 5);
      ctx.fillStyle = "#06111cad";
      ctx.shadowColor = "#06111cc9";
      ctx.shadowBlur = (1.5 + height * 2.2) * scale;
      if (round) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = w;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(w / 2, h / 2);
        ctx.lineTo(w / 2 + dx, h / 2 + dy);
        ctx.stroke();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w + dx, dy);
      ctx.lineTo(w + dx, h + dy);
      ctx.lineTo(dx, h + dy);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 1.4 * scale;
      ctx.shadowColor = "#010811ee";
      ctx.fillStyle = "#010712b0";
      ctx.fillRect(-0.5, -0.5, w + 1.8, h + 2.2);
    });
  }

  // Inset the shaded side faces inside the collision footprint. Counter-rotate
  // vertical textures so that all sunlit edges still face the same direction.
  function reliefTexture({ w, h }, height, rotate) {
    return surface(rotate ? h : w, rotate ? w : h, ctx => {
      if (rotate) {
        ctx.translate(0, w);
        ctx.rotate(-Math.PI / 2);
      }
      const depth = Math.min(height * 4.6, w / 4, h / 4);
      const lip = ctx.createLinearGradient(0, h - depth, 0, h);
      lip.addColorStop(0, "#0b142498");
      lip.addColorStop(1, "#030914eb");
      ctx.fillStyle = lip;
      ctx.fillRect(0, h - depth, w, depth);
      ctx.fillStyle = "#0810209c";
      ctx.fillRect(w - depth * 0.7, 0, depth * 0.7, h);
      stroke(ctx, "#ffefd484", 0.75, 1, h - depth, w - depth, h - depth);
      stroke(ctx, "#fff0cac4", 1, 0, 0.7, w - 1, 0.7);
      stroke(ctx, "#fff0ca91", 0.85, 0.7, 0, 0.7, h - depth);
      if (height >= 0.7) {
        for (let x = 3; x < w - 2; x += 5) stroke(ctx, "#ffffff35", 0.7, x, h - depth, x, h - 0.7);
        for (let y = 3; y < h - depth; y += 5) stroke(ctx, "#ffffff29", 0.6, w - depth * 0.7, y, w, y);
      }
    });
  }

  // A shielded work light on the south rail spills onto the aisle below.
  function lampTexture(ctx) {
    const glow = ctx.createRadialGradient(48, 0, 0, 48, 0, 48);
    glow.addColorStop(0, "#ffe2a3ee");
    glow.addColorStop(0.08, "#ffb34f9c");
    glow.addColorStop(0.45, "#ff983232");
    glow.addColorStop(1, "#ff812000");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 96, 48);
    ctx.fillStyle = "#fff3ce";
    ctx.fillRect(45, 0, 6, 1);
  }

  function configure(w, h, options) {
    weather.configure(w, h, options);
    light.uniforms.weatherMap.baseTexture.resource.resize(w, h);
    if (w !== width || h !== height) {
      width = mask.width = w;
      height = mask.height = h;
      renderer.resize(w, h);
      terrain.filterArea = renderer.screen;
      light.uniforms.viewport.set([w, h]);
      light.uniforms.visibility.baseTexture.resource.resize(w, h);
      materials.width = w;
      materials.height = h;
      light.uniforms.materialMap.baseTexture.resource.resize(w, h);
      if (overlay) {
        overlay.texture.baseTexture.resource.resize(w * scale, h * scale);
        light.uniforms.actors.baseTexture.resource.resize(w * scale, h * scale);
      }
    }
    if (view.far !== options.far) polygon = null;
    maskX = undefined;
    view.far = options.far;
    light.uniforms.vision.set([options.near, options.clear, Math.cos(options.fov * Math.PI / 360)]);
    light.uniforms.fogOptions.set([Number(options.fog), options.brightness / 100]);
    const innerHalf = Math.max(0, options.fov / 2 - options.sideFeather);
    light.uniforms.feather.set(options.softVision ? [
      Math.min(options.frontFeather, options.near), Math.cos(innerHalf * Math.PI / 180),
      Math.max(0.001, Math.min(options.closeFeather, options.clear)), options.coverFeather,
    ] : [0, 0, 0, 0]);
    harborSettings = options;
    distress.alpha = options.groundWear / 100;
    tracks.alpha = options.trackAlpha / 100;
    for (const mark of tracks.children) mark.visible = mark.threshold <= options.trackDensity;
    markings.alpha = options.lanePaint / 100;
    shadows.alpha = options.castShadow / 100;
    debris.alpha = options.debris / 100;
    for (const edge of reliefs) edge.alpha = options.relief / 100;
    roofDistance = options.roofDistance;
    roofFade = options.roofFade;
    indoor.alpha = options.roomLight / 100;
    shotFeather = options.softVision ? options.shotFeather : 0;
  }

  function build(world, mapWidth, mapHeight, settings) {
    weather.reset(world);
    buildings.length = reliefs.length = 0;
    for (const { label } of boxes) label?.texture.destroy(false);
    for (const layer of [yard, markings, tracks, debris, waterfront, shadows, pools, indoor, roofs]) {
      for (const sprite of layer.removeChildren()) sprite.destroy({ children: true });
    }
    boxes.length = 0;
    for (const texture of roundTextures) texture.destroy(true);
    roundTextures.clear();
    if (summit) {
      light.uniforms.passRoad.set([world.pass.x,world.pass.y,world.pass.width/2]);
      light.uniforms.summitField = PIXI.Texture.from(summit.field(world.summit));
      roundTextures.add(light.uniforms.summitField);
    }
    view = settings;
    history.width = mapWidth;
    history.height = mapHeight;
    light.uniforms.vision = new Float32Array([view.near, view.clear, Math.cos(view.halfFov)]);
    // Bake the alternate surfaces only if the weather changes during this round.
    const seasonal = [];
    function villaSprite(w, h, paint, limit) {
      const textures = [];
      const sprite = new PIXI.Sprite();
      seasonal.push(index => {
        sprite.texture = textures[index] ??= surface(w, h, paint, limit);
      });
      return sprite;
    }
    let winter;
    updateSnow = world.villa ? () => {
      if (winter === world.snow) return;
      winter = world.snow;
      light.uniforms.snow = Number(winter);
      for (const swap of seasonal) swap(Number(winter));
    } : null;
    const floor = world.villa
      ? villaSprite(mapWidth, mapHeight, c => window.villaArt.ground(c, world), 1)
      : new PIXI.TilingSprite(surface(384, 384, concrete), mapWidth, mapHeight);
    yard.addChild(floor);
    villaFloor = world.villa ? floor : null;
    distress = yard.addChild(new PIXI.TilingSprite(surface(384, 384, wear), mapWidth, mapHeight));
    if (!world.villa) {
      roads(world);
      scatter(world);
    } else distress.visible = false;
    window.portTracks(world, sampler((world.seed ?? 127) ^ 983), surface, (texture, x, y, threshold) => {
      const sprite = tracks.addChild(new PIXI.Sprite(texture));
      sprite.position.set(x, y);
      sprite.threshold = threshold;
    });
    canopy = window.portGroves(world, sampler((world.seed ?? 127) ^ 301), surface, (texture, x, y) =>
      yard.addChild(new PIXI.Sprite(texture)).position.set(x, y));
    updateHarbor = world.harbor && window.portHarbor.create(world.harbor, surface,
      texture => waterfront.addChild(new PIXI.Sprite(texture)));
    const art = world.villa ? window.villaArt : window.portDistrictArt;
    function place(layer, area, paint) {
      const tile = surface(area.w, area.h, ctx => paint(ctx, area));
      const sprite = layer.addChild(new PIXI.Sprite(tile));
      sprite.position.set(area.x, area.y);
      return sprite;
    }
    if (world.zones) {
      if (!world.villa) place(yard, { x: world.playerSpawn.x - 76, y: world.playerSpawn.y - 76, w: 152, h: 152 }, art.pad);
      for (const site of world.sites) {
        for (const cell of site.cells) place(yard, cell.pad, window.portSites.floor);
      }
      for (const room of world.buildings) {
        place(yard, room, art.floor);
        place(indoor, room, art.lights).blendMode = PIXI.BLEND_MODES.ADD;
      }
      const bay = !world.villa && surface(134, 58, art.bay);
      for (const b of world.covers) {
        if (b.kind !== "truck" && b.kind !== "forklift") continue;
        const lane = yard.addChild(new PIXI.Sprite(bay));
        lane.position.set(b.x + b.w / 2 - 67, b.y + b.h / 2 - 29);
      }
    }
    const lamp = surface(96, 48, lampTexture);
    const textures = new Map();
    const silhouettes = new Map();
    const edges = new Map();
    function addRelief(sprite, box, height, rotate) {
      const key = [box.w, box.h, height, rotate].join("-");
      if (!edges.has(key)) edges.set(key, reliefTexture(box, height, rotate));
      reliefs.push(sprite.addChild(new PIXI.Sprite(edges.get(key))));
    }
    const stencil = stencilAtlas(world.covers.length);
    for (const [index, box] of world.covers.entries()) {
      const variant = ((box.x * 17 + box.y * 7) >>> 2) % 4;
      const shape = [box.w, box.h].join("-");
      const container = box.kind === "container";
      const key = [box.kind, box.prop, box.palette, box.escape, box.tangent, shape, container ? variant : 0].join("-");
      const rotate = (container || box.roadblock) && box.h > box.w;
      const frosted = world.villa && ["stone", "planter", "booth", "toolCases", "snowBarrier", "drums", "serviceCart"].includes(box.kind);
      // Aircraft blades overhang the solid hull. Only the hull blocks vision.
      const pad = box.overhang ?? 0;
      function coverTexture(face) {
        return surface(face.w+2*pad, face.h+2*pad, ctx => {
          ctx.translate(pad,pad);
          art.cover(ctx,face);
        });
      }
      if (!frosted && !textures.has(key)) {
        const face = rotate ? { ...box, w: box.h, h: box.w } : box;
        textures.set(key, container ? roofTexture(face, variant)
          : coverTexture(face));
      }
      const height = heights[box.kind] ?? 0.35;
      const silhouette = shape + "-" + height;
      if (!silhouettes.has(silhouette)) silhouettes.set(silhouette, shadowTexture(box.w, box.h, height, box.kind === "tank"));
      const roof = roofs.addChild(frosted
        ? villaSprite(box.w, box.h, ctx => art.cover(ctx, box, world.snow))
        : new PIXI.Sprite(textures.get(key)));
      roof.position.set(box.x + (rotate ? box.w : 0) - pad, box.y - pad);
      if (rotate) roof.rotation = Math.PI / 2;
      if (!pad && box.kind !== "fence" && box.kind !== "tank" && box.kind !== "forklift" && box.kind !== "lift") addRelief(roof, box, height, rotate);
      const label = container ? roof.addChild(new PIXI.Sprite(stencil(index))) : null;
      label?.position.set(7, 4);
      const shade = shadows.addChild(new PIXI.Sprite(silhouettes.get(silhouette)));
      shade.position.set(box.x - 5, box.y - 5);
      let pool;
      if (container && (box.x + box.y) % 3 === 0) {
        pool = pools.addChild(new PIXI.Sprite(lamp));
        pool.blendMode = PIXI.BLEND_MODES.ADD;
        pool.position.set(box.x + box.w - (rotate ? 48 : 65), box.y + box.h);
      }
      const damage = (box.kind === "wood" || box.kind === "helicopter") && [3, 1, 0].map(hp => {
        const stage = key + "-" + hp;
        if (!textures.has(stage)) textures.set(stage, coverTexture({ ...box, hp, maxHp: 4, destroyed: !hp }));
        return textures.get(stage);
      });
      boxes.push({ box, roof, shade, pool, label, damage });
    }
    for (const room of world.buildings ?? []) {
      const sprite = world.villa
        ? roofs.addChild(villaSprite(room.w, room.h, c => art.roof(c, room, world.snow)))
        : place(roofs, room, art.roof);
      if (world.villa) sprite.position.set(room.x, room.y);
      addRelief(sprite, room, 1.4, false);
      const walls = boxes.filter(({ box }) => box.kind === "wall" && box.x >= room.x &&
        box.y >= room.y && box.x < room.x + room.w && box.y < room.y + room.h);
      buildings.push({ room, sprite, walls });
    }
    updateSnow?.();
  }

  function contact(actor) {
    for (let i = 3; i > 0; i--) {
      contacts.beginFill(0x050812, 0.28).drawEllipse(actor.x + i * 1.4, actor.y + i * 1.8, 6.5, 5.5).endFill();
    }
    contacts.beginFill(0x030711, 0.55).drawEllipse(actor.x, actor.y + 1, 6, 5).endFill();
  }

  function render(buffer, hud, camX, camY, player, enemies, visible, boarded, flash, sight, arrival, tactics, time, wake, roadPan=0) {
    updateSnow?.();
    if (summit) summit.update(light.uniforms, harborSettings, time);
    updateHarbor?.(time, harborSettings, camX, camY, width);
    if (summit) light.uniforms.roadPan = roadPan;
    light.uniforms.landingLight = arrival?.jumpLight ?? arrival?.light ?? 0;
    if (flash) light.uniforms.muzzleLight.set(flash);
    updateMask(player, camX, camY, sight, tactics);
    light.uniforms.heading.set([Math.cos(player.angle), Math.sin(player.angle)]);
    terrain.position.set(-camX, -camY);
    light.uniforms.camera.set([camX, camY]);
    light.uniforms.focus.set([player.x - camX, player.y - camY]);
    contacts.clear();
    if (arrival?.walk > 0) contact({ x: player.x + arrival.x, y: player.y + arrival.y });
    else if (!arrival && !boarded && player.hp > 0) contact(player);
    const exposed = enemies.filter(e => visible(e.x, e.y));
    if (light.uniforms.fogOptions[0]) updateMaterials(camX, camY, exposed, sight);
    for (const e of exposed) contact(e);
    if (!arrival && !boarded && player.hp > 0) exposed.push(player);
    if (weather.draw(camX, camY, player, buildings, exposed, light.uniforms.climate, wake)) {
      light.uniforms.weatherMap.baseTexture.update();
    }
    uploadLayers(buffer,hud);
    renderer.render(stage);
  }
  function uploadLayers(buffer,hud) {
    if (!overlay) {
      light.uniforms.actors = PIXI.Texture.from(buffer);
      overlay = stage.addChild(new PIXI.Sprite(PIXI.Texture.from(hud)));
      overlay.scale.set(1 / scale);
    }
    light.uniforms.actors.baseTexture.update();
    overlay.texture.baseTexture.update();
  }
  // Present only the film. The mission's visibility and exploration buffers
  // must never see the camera at the VIP's position.
  function presentArrival(buffer,hud) {
    uploadLayers(buffer,hud);
    renderer.render(overlay);
  }
  function drawTrees(ctx, x, y, player, roots=false) {
    canopy?.(ctx, x, y, player, width, height, harborSettings, roots);
  }
  return { weather, get wingClimate() { return summit && light.uniforms.climate; },
    get villaFloor() { return villaFloor?.texture.baseTexture.resource.source; },
    presentArrival, build, drawTrees, resetFog, recordExploration, recordSharedTerrain, render, configure };
};

// Only the reinforcement scheduler knows the live player position. Search orders
// use the last upload or a sight/sound observation made by the individual guard.
window.createPortSiege = function createPortSiege(world, alarm, random, pathOpen, settings) {
  const home = world.playerSpawn;
  const points = world.safeCandidates;
  const xs = [...new Set(points.map(p => p.x))];
  const ys = [...new Set(points.map(p => p.y))];
  // The generated aisles are continuous along both axes. Extend them around
  // the perimeter so guards can also turn corners outside the container yard.
  const yard = world.grounds.find(g => g.kind === "yard_zone");
  xs.push(home.x, yard.x + yard.w - 40);
  ys.push(home.y, yard.y + 50);
  const nodes = xs.flatMap(x => ys.map(y => ({ x, y })));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let bearing = random() * Math.PI * 2;

  let called = false;
  let intercept = false;
  function begin(ex) {
    ex.phase = settings.easyExtract ? "landed" : "return";
    if (settings.easyExtract) return;
    ex.holdSeconds = settings.holdSeconds;
    ex.held = 0;
    ex.approach = 0;
    ex.tLeft += settings.holdSeconds + settings.landingSeconds + settings.escapeBuffer;
  }

  function call(ex, enemies) {
    if (ex.phase !== "return") return;
    called = true;
    ex.phase = "hold";
    // Even a last-second call leaves enough time to complete the approach.
    ex.tLeft = Math.max(ex.tLeft, ex.holdSeconds + settings.landingSeconds + Math.max(1, settings.escapeBuffer));
    enemies.forEach(mobilize);
  }

  function advance(ex, dt) {
    if (ex.phase === "hold") {
      ex.held += dt;
      if (ex.held >= ex.holdSeconds - 1e-9) {
        ex.held = ex.holdSeconds;
        ex.phase = "approach";
      }
    } else if (ex.phase === "approach") {
      ex.approach += dt / settings.landingSeconds;
      if (ex.approach >= 1 - 1e-9) {
        ex.approach = 1;
        ex.phase = "landed";
      }
    }
  }

  function reinforcement(player, enemies, visible) {
    // Rotate the preferred sector, then use the nearest available bearing.
    let best = null;
    let score = Infinity;
    const min = called ? 300 : 530;
    const preferred = !called && intercept ? Math.atan2(home.y - player.y, home.x - player.x) : bearing;
    for (const p of nodes) {
      const d = distance(p, player);
      if (d < min || d > (called ? 550 : 800) || distance(p, home) < 140 ||
          enemies.some(e => distance(e, p) < 100)) continue;
      const angle = Math.atan2(p.y - player.y, p.x - player.x);
      const cost = 1 - Math.cos(angle - preferred) + (d - min) / (called ? 400 : 900);
      if (cost < score && !visible(p.x, p.y)) {
        score = cost;
        best = p;
      }
    }
    intercept = !intercept;
    bearing += Math.PI * (0.85 + random() * 0.3);
    return best;
  }

  function nearest(point) {
    const ordered = nodes.slice().sort((a, b) => distance(point, a) - distance(point, b));
    return ordered.find(p => pathOpen(point.x, point.y, p)) ?? ordered[0];
  }

  // Indoor points can be around a corner from every outdoor intersection.
  // Search the small local graph only when planning a new investigation.
  function toAisle(point) {
    if (world.harbor && point.y < world.harbor.shore + 6) {
      const pier = world.harbor.piers.find(p => point.x >= p.x && point.x <= p.x + p.w);
      if (pier) {
        const exit = { x: pier.x + pier.w / 2, y: yard.y + 50 };
        return [exit, nearest(exit)];
      }
    }
    const room = world.buildings?.find(b => point.x >= b.x && point.x <= b.x + b.w &&
      point.y >= b.y && point.y <= b.y + b.h);
    if (room) {
      const [center, ...corners] = room.waypoints;
      const queue = [[point]];
      const remaining = new Set(corners);
      for (const route of queue) {
        const { x, y } = route.at(-1);
        if (pathOpen(x, y, center)) return [...route.slice(1), center];
        for (const next of remaining) {
          if (!pathOpen(x, y, next)) continue;
          remaining.delete(next);
          queue.push([...route, next]);
        }
      }
    }
    return [nearest(point)];
  }

  function mobilize(e) {
    e.shelter = null;
    e.state = "alert";
    e.aware = 2.8;
    e.coverT = 0;
    const target = called ? home : alarm;
    e.investigateX = target.x;
    e.investigateY = target.y;
  }

  function search(e) {
    let goal = { x: e.investigateX, y: e.investigateY };
    if (distance(e, goal) < 10) {
      // Fan out through adjacent aisles after reaching the last known position.
      const nearby = nodes.filter(p => distance(p, goal) > 60 && distance(p, goal) < 260);
      goal = nearby[Math.floor(random() * nearby.length)] ?? (called ? home : alarm);
      e.investigateX = goal.x;
      e.investigateY = goal.y;
    }
    if (pathOpen(e.x, e.y, goal)) {
      e.route = null;
      return goal;
    }
    if (!e.route || distance(e.route.goal, goal) > 10) {
      const exit = toAisle(e), entry = toAisle(goal).reverse();
      const start = exit.at(-1), end = entry[0];
      const turn = e.tacticSide > 0 ? { x: start.x, y: end.y } : { x: end.x, y: start.y };
      e.route = { goal, steps: [...exit, turn, ...entry] };
    }
    const steps = e.route.steps;
    while (steps.length > 1 && pathOpen(e.x, e.y, steps[1])) steps.shift();
    if (steps.length === 1 && distance(e, steps[0]) < 3) {
      // A sound can originate flush against cover. Search from the closest aisle.
      e.investigateX = steps[0].x;
      e.investigateY = steps[0].y;
    }
    return steps[0];
  }

  return {
    begin, call, advance, reinforcement, mobilize, search,
    get limit() { return called ? settings.defenseLimit : settings.siegeLimit; },
    get interval() { return called ? settings.defenseInterval : settings.siegeInterval; },
  };
};
