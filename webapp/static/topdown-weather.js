"use strict";

// A viewport-sized material mask. Red is precipitation, green is standing
// water, blue is transient shadow and alpha is outdoor exposure.
window.createPortWeather = function createPortWeather() {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d");
  const presets = {
    晴天: [0, 1, 25], 阴天: [0, .82, 15], 小雨: [.3, .78, 20],
    大雨: [.75, .68, 25], 雷暴: [1, .55, 15],
  };
  let options, world, mode, next, bolt, pulses, direction;
  let lastX, lastY, lastStep = 0, dryMask = false;
  const steps = [];
  const now = () => performance.now() / 1000;
  function schedule() {
    const delay = options.boltMin + Math.random() * (options.boltMax - options.boltMin);
    next = now() + (mode === "雷暴" ? delay : mode === "大雨" ? delay * 3 : Infinity);
  }
  function roll() {
    let value = Math.random() * 100;
    mode = options.weather === "随机"
      ? Object.keys(presets).find(k => (value -= presets[k][2]) < 0) : options.weather;
    bolt = -Infinity;
    schedule();
    return mode;
  }
  function strike() {
    bolt = now();
    pulses = !options.softFlash && Math.random() * 100 < options.boltRepeat ? 2 + Math.floor(Math.random() * 2) : 1;
    direction = Math.random() * Math.PI * 2;
    schedule();
    return mode;
  }
  function reset(map) {
    world = map;
    lastX = lastY = undefined;
    steps.length = 0;
    options = null;
  }
  function configure(w, h, settings) {
    if (canvas.width !== w || canvas.height !== h) {
      dryMask = false;
      canvas.width = w;
      canvas.height = h;
    }
    const old = options;
    options = settings;
    if (old?.weather !== settings.weather) roll();
    else if (old.boltMin !== settings.boltMin || old.boltMax !== settings.boltMax) schedule();
  }

  // Independent world-space cells keep drops locked to the ground during camera pans.
  function hash(x, y) {
    let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
    n = Math.imul(n ^ (n >>> 16), 2246822519);
    return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
  }
  function cells(cx, cy, size, draw) {
    for (let j = Math.floor(cy / size) - 1; j <= (cy + canvas.height) / size + 1; j++) {
      for (let i = Math.floor(cx / size) - 1; i <= (cx + canvas.width) / size + 1; i++) {
        const a = hash(i + 71, j), b = hash(i, j + 91);
        draw((i + .27 + a * .46) * size, (j + .27 + b * .46) * size, a, b);
      }
    }
  }
  function streaks(cx, cy, t, amount, near) {
    const size = near ? 39 : 23;
    const speed = options.rainSpeed * (near ? 1 : .64);
    const gust = options.windChange / 100;
    const slope = Math.tan(options.windAngle * Math.PI / 180);
    const wind = speed * (slope * t + gust * .45 * Math.sin(t * .68));
    const dx = slope + gust * .306 * Math.cos(t * .68);
    const length = options.rainLength * (near ? 1 : .56);
    c.beginPath();
    cells(cx - wind, cy - speed * t, size, (x, y, a, b) => {
      if (a > amount * .5) return;
      x += wind + (b - .5) * size * .5;
      y += speed * t;
      const h = length * (.6 + b * .65);
      c.moveTo(x, y);
      c.lineTo(x + h * dx, y + h);
    });
    if (near) {
      c.lineWidth = 1.9;
      c.strokeStyle = "#0d0000";
      c.stroke();
    }
    c.strokeStyle = near ? "#410000" : "#310000";
    c.lineWidth = near ? .88 : .56;
    c.stroke();
  }
  function ripple(x, y, age, size) {
    c.strokeStyle = "rgba(255,0,0," + (.48 * (1 - age)) + ")";
    c.lineWidth = .85;
    c.beginPath();
    c.ellipse(x, y, size * age, size * age * .62, 0, 0, 2 * Math.PI);
    c.stroke();
    if (age < .32) {
      c.fillStyle = "#8a0000";
      c.fillRect(x - 1, y - 1, 2, 1);
      c.fillRect(x + 1, y - 3, 1, 1);
    }
  }

  function draw(cx, cy, player, buildings, actors, uniforms) {
    const t = now(), s = options;
    if (t >= next) strike();
    const [rain, ambient] = presets[mode];
    const age = (t - bolt) / (s.softFlash ? Math.max(.48, s.boltTime) : s.boltTime);
    let light = 0;
    if (age < 1) {
      const peak = (center, width) => Math.max(0, 1 - Math.abs(age - center) / width);
      light = s.softFlash ? .22 * Math.sin(age * Math.PI) :
        peak(.26, .19) - .12 * peak(.06, .06) + (pulses > 1 ? .58 * peak(.59, .14) : 0) +
        (pulses > 2 ? .32 * peak(.85, .12) : 0);
    }
    light *= s.boltLight / 100;
    const amount = rain * s.rainAmount / 100;
    uniforms.set([ambient, Math.min(1, amount) * s.wetGloss / 100, light, t % 1024]);
    // Clear once when the last rain or flash disappears. Climate still advances.
    if (dryMask && !amount && !light) return false;
    dryMask = !amount && !light;
    c.setTransform(1, 0, 0, 1, -cx, -cy);
    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#000";
    c.fillRect(cx, cy, canvas.width, canvas.height);
    if (dryMask) { steps.length = 0; return true; }
    const visible = b => b.x < cx + canvas.width + 32 && b.x + b.w > cx - 32 &&
      b.y < cy + canvas.height + 32 && b.y + b.h > cy - 32;
    const solids = world.covers.filter(visible);
    if (amount) {
      let wet = false;
      const scale = Math.sqrt(s.puddles / 12);
      if (scale) cells(cx, cy, 96, (x, y, a, b) => {
        const variation = hash(Math.floor(x), Math.floor(y));
        if (variation < .18) return;
        x += (a - .5) * 43;
        y += (b - .5) * 43;
        const rx = (17 + 29 * variation) * scale, ry = (6 + 12 * a) * scale;
        c.fillStyle = "rgb(0," + Math.floor(130 + 125 * b) + ",0)";
        const angle = a * 2.5 + b * 3;
        const u = player.x - x, v = player.y - y;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        wet ||= ((u * cos + v * sin) / rx) ** 2 + ((v * cos - u * sin) / ry) ** 2 < 1;
        c.beginPath();
        for (let i = 0; i < 26; i++) {
          const theta = i * Math.PI / 13;
          const r = .96 + .17 * Math.sin(theta * 3 + a * 8) + .1 * Math.sin(theta * 7 + b * 7);
          const dx = rx * Math.cos(theta) * r, dy = ry * Math.sin(theta) * r;
          c.lineTo(x + dx * cos - dy * sin, y + dx * sin + dy * cos);
        }
        c.closePath();
        c.fill();
      });
      const sea = world.harbor?.water ?? [];
      c.fillStyle = "#000";
      for (const b of [...solids, ...sea]) c.fillRect(b.x, b.y, b.w, b.h);
      c.globalCompositeOperation = "lighter";
      if (wet && lastX !== undefined && t - lastStep > .13 && (lastX !== player.x || lastY !== player.y) &&
          !buildings.some(({room:b}) => player.x >= b.x && player.x <= b.x+b.w && player.y >= b.y && player.y <= b.y+b.h)) {
        steps.push({ x: player.x, y: player.y, t });
        lastStep = t;
      }
      lastX = player.x;
      lastY = player.y;
      while (steps.length && t - steps[0].t > .45) steps.shift();
      for (const step of steps) ripple(step.x, step.y, (t - step.t) / .45, 13);
      cells(cx, cy, 31, (x, y, a, b) => {
        const phase = (t * 1.8 + b) % 1;
        if (phase > .55 || a > amount * s.splashes / 100) return;
        const water = sea.some(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        ripple(x, y, phase / .55, water ? 7 : 3.8);
      });
      const density = amount * (.92 + .08 * Math.sin(t * .85));
      streaks(cx, cy, t, density, false);
      streaks(cx, cy, t, density, true);
    }
    if (light > 0) {
      c.globalCompositeOperation = "lighter";
      const dx = Math.cos(direction), dy = Math.sin(direction);
      c.fillStyle = "#0000ad";
      for (const b of solids) {
        const length = b.low ? 4 : 16;
        const x = dx > 0 ? b.x + b.w : b.x;
        const y = dy > 0 ? b.y + b.h : b.y;
        const u = dx * length, v = dy * length;
        c.beginPath();
        for (const [a, bY] of [[x, y], [x, y - Math.sign(dy) * b.h],
          [x + u, y - Math.sign(dy) * b.h + v], [x + u, y + v],
          [x - Math.sign(dx) * b.w + u, y + v], [x - Math.sign(dx) * b.w, y]]) {
          c.lineTo(a, bY);
        }
        c.fill();
      }
      for (const actor of actors) {
        c.beginPath();
        c.ellipse(actor.x + dx * 8, actor.y + dy * 8, 11, 5, direction, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalCompositeOperation = "destination-out";
    for (const { room, sprite } of buildings) {
      if (!visible(room)) continue;
      c.globalAlpha = 1 - sprite.alpha;
      c.fillRect(room.x, room.y, room.w, room.h);
    }
    c.globalAlpha = 1;
    return true;
  }
  return { canvas, configure, reset, draw, strike, roll,
    get lastBolt() { return bolt; },
    get rainIntensity() { return options ? presets[mode][0] * options.rainAmount / 100 : 0; },
  };
};
