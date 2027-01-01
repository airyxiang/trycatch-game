"use strict";

// A viewport-sized material mask. Red is precipitation, green is standing
// water, blue is transient shadow and alpha is outdoor exposure.
window.createPortWeather = function createPortWeather() {
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d");
  const presets = {
    晴天: [0, 1, 25], 阴天: [0, .82, 15], 小雨: [.3, .78, 20],
    大雨: [.75, .68, 25], 雷暴: [1, .55, 15], 小雪: [0, .91, 20], 大雪: [0, .91, 20],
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
    let value = Math.random() * (world?.villa ? 100 + presets.小雪[2] + presets.大雪[2] : 100);
    mode = options.weather === "随机"
      ? Object.keys(presets).find(k => (value -= presets[k][2]) < 0) : options.weather;
    if (world?.villa) world.snow = mode === "小雪" || mode === "大雪";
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
    snow = null;
    dryMask = false;
    lastX = lastY = undefined;
    steps.length = 0;
    options = null;
  }
  function configure(w, h, settings) {
    if (canvas.width !== w || canvas.height !== h) {
      dryMask = false;
      snow = null;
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
  function smooth(x) {
    x = Math.max(0, Math.min(1, x));
    return x*x*(3-2*x);
  }
  // Each band has overlapping fall speeds and a continuous range of camera depths.
  const bands = [
    { count:140, diameter:[.4,.9], speed:[6,16],   opacity:[.12,.28], depth:[1,1.03],    wake:.22, lag:.16 },
    { count:140, diameter:[.8,1.5], speed:[12,32], opacity:[.25,.5],  depth:[1.03,1.1],  wake:.48, lag:.09 },
    { count:100, diameter:[1.4,2.8], speed:[24,65],opacity:[.4,.75],  depth:[1.1,1.28],  wake:.92, lag:.03 },
    { count:20, diameter:[3,6], speed:[50,110],   opacity:[.15,.4],  depth:[1.32,1.62], wake:1.24, lag:0 },
  ];
  let snow;
  const margin = 10;
  function snowPool(cx, cy, t) {
    // A private seed keeps snowfall independent of mission rolls and frame rate.
    let n = 0;
    const random = () => hash(++n, world.seed ?? 1);
    const between = ([lo,hi]) => lo + random()*(hi-lo);
    const layers = bands.map(band => Array.from({length:band.count}, () => ({
      x: random()*(canvas.width + 2*margin) - margin,
      y: random()*(canvas.height + 2*margin) - margin,
      radius: between(band.diameter)/2, speed: between(band.speed),
      opacity: between(band.opacity), depth: between(band.depth),
      phase: random()*Math.PI*2, sway: .8 + random()*2.2, amplitude: .08 + random()*.46,
      spin: (random() < .5 ? -1 : 1)*(.9 + random()*3.6),
      drag: .45 + random()*.95, response: 2 + random()*6, flow: 0,
      wx: 0, wy: 0, roll: 0,
    })));
    return {layers, cx, cy, t, elapsed:0};
  }

  // Cache a soft disc for the few flakes close enough to be out of focus.
  const discs = {};
  function softDisc(mask) {
    if (discs[mask]) return discs[mask];
    const tile = document.createElement("canvas");
    tile.width = tile.height = 32;
    const brush = tile.getContext("2d");
    const g = brush.createRadialGradient(16,16,0,16,16,16);
    const ink = mask ? "#ff0000" : "#f3fbff";
    g.addColorStop(0,ink);
    g.addColorStop(.35,ink+"c0");
    g.addColorStop(1,ink+"00");
    brush.fillStyle = g;
    brush.fillRect(0,0,32,32);
    return discs[mask] = tile;
  }

  function wrap(value, length) {
    if (value >= -margin && value < length+margin) return value;
    const span = length + 2*margin;
    return value - Math.floor((value+margin)/span)*span;
  }

  // Sample velocity in aircraft coordinates. A short prop wash breaks into
  // counter-rotating eddies that travel down each propeller track.
  function slipstream(p, band, wake, scale, power, life, dt) {
    const dx = (p.x - canvas.width/2)/scale, dy = (p.y - canvas.height/2)/scale;
    const along = dx*wake.ux + dy*wake.uy, across = dy*wake.ux - dx*wake.uy;
    const delay = (band.lag + (8-p.response)*.014)*Math.min(1,life);
    const elapsed = wake.delta - .5*dt - along/wake.speed;
    let forward = 0, lateral = 0;
    for (const prop of wake.propellers) {
      const age = elapsed + prop.x/wake.speed - delay;
      if (age <= 0 || age >= life-delay) continue;
      const side = Math.sign(prop.across);
      const offset = across - prop.across;
      const width = 119 + 66*smooth(age/.8);
      if (Math.abs(offset) >= width) continue;
      const distance = offset/width;
      const envelope = smooth(1-Math.abs(distance)) * smooth(age/.09) *
        (1-smooth(age/(life-delay)));
      const burst = 1-smooth((age-.13)/.42);
      const eddy = along*.034 - age*5.8 + side*1.7;
      const flutter = p.phase + age*(8 + p.response) + offset*.043;
      const strength = envelope*power*band.wake*(.45 + .7*p.drag);
      forward += strength*(235*burst + 118*side*distance*Math.cos(eddy) + 58*Math.sin(flutter));
      lateral += strength*(215*distance*burst + 108*side*Math.sin(eddy) + 78*Math.cos(flutter));
    }
    p.wx = forward*wake.ux - lateral*wake.uy;
    p.wy = forward*wake.uy + lateral*wake.ux;
  }

  function downwash(p,band,rotor,t) {
    const dx=p.x-rotor.x, dy=p.y-rotor.y;
    const distance=Math.max(1,Math.hypot(dx,dy));
    const r=distance/rotor.radius;
    const gust=rotor.power*band.wake*p.drag*smooth(r*6)*(1-smooth((r-.34)/.66));
    const outward=gust*(148+47*Math.sin(t*p.response+p.phase));
    const swirl=gust*(52+35*Math.cos(distance*.13-t*5+p.phase));
    p.wx=(dx*outward-dy*swirl)/distance;
    p.wy=(dy*outward+dx*swirl)/distance;
  }

  function flakes(ctx, cx, cy, t, mask = false, wake, rotor) {
    const heavy = mode === "大雪";
    const density = (heavy ? options.heavySnowAmount : options.snowAmount) / 200;
    if (!density) return;
    snow ??= snowPool(cx,cy,t);
    const dt = Math.max(0,Math.min(.1,t-snow.t));
    const panX = cx-snow.cx, panY = cy-snow.cy;
    snow.cx = cx;
    snow.cy = cy;
    snow.t = t;
    snow.elapsed += dt;
    const time = snow.elapsed;
    const slope = Math.tan(options.windAngle * Math.PI / 180);
    const wind = (heavy ? options.heavySnowWind : options.windChange) / 100;
    const life = options.snowWakeTime;
    const active = wake && options.snowWake && wake.delta > -1 && wake.delta < life + .7;
    const scale = active && Math.hypot(canvas.width,canvas.height) / 600 * wake.scaleFactor;
    const power = active ? options.snowWake/100 * scale * Math.sqrt(wake.pace) : 0;
    const alpha = ctx.globalAlpha;
    ctx.fillStyle = mask ? "#ff0000" : "#f3fbff";
    for (let layer=0; layer<bands.length; layer++) {
      const near = layer >= 2;
      const rate = heavy ? (near ? options.heavySnowNear/48 : options.heavySnowFar/30) :
        (near ? 32/48 : 18/30);
      const pool = snow.layers[layer];
      const count = Math.round(pool.length*density);
      for (let i=0; i<count; i++) {
        const p = pool[i];
        const speed = p.speed*rate;
        const wave = time*p.sway + p.phase;
        // Two moving fronts overlap locally. Each flake approaches the wind at its own rate.
        p.x -= panX*p.depth;
        p.y -= panY*p.depth;
        const u = cx + p.x, v = cy + p.y;
        const gust = Math.sin(u*.016 + v*.009 - time*1.55) +
          .65*Math.sin(v*.032 - u*.011 - time*.93);
        p.flow += (gust*wind - p.flow)*(1-Math.exp(-p.response*dt));
        const drift = (slope + p.flow*1.55)*p.drag + p.amplitude*Math.sin(wave);
        const lift = .18*Math.cos(wave*1.39) - p.flow*p.drag*.95;
        // Integrate the extra velocity into the same path as natural snowfall.
        // When the wake fades, flakes continue from their new positions.
        if (rotor) downwash(p,bands[layer],rotor,time);
        else if (power && dt) slipstream(p,bands[layer],wake,scale,power,life,dt);
        else if (!power) p.wx = p.wy = 0;
        const vx = speed*drift + p.wx, vy = speed*(1+lift) + p.wy;
        p.x = wrap(p.x + dt*vx, canvas.width);
        p.y = wrap(p.y + dt*vy, canvas.height);
        const x = p.x + cx, y = p.y + cy;
        const wash = p.wx || p.wy ? Math.hypot(p.wx,p.wy) : 0;
        p.roll += dt*p.spin*wash*.014;
        const turn = time*p.spin + p.phase + p.roll;
        const face = Math.abs(Math.cos(turn));
        const r = p.radius*(.86 + .14*face);
        ctx.globalAlpha = p.opacity*(.56 + .44*face);
        if (layer === 3) {
          const h = r*(.65 + .35*face);
          ctx.drawImage(softDisc(mask), x-r, y-h, 2*r, 2*h);
        } else {
          ctx.beginPath();
          if (wash > 50) {
            const stretch = Math.min(2.4,(wash-50)*.007);
            ctx.ellipse(x,y,r+stretch,r*(near ? .42+.52*face : 1),Math.atan2(vy,vx),0,Math.PI*2);
          } else if (near) ctx.ellipse(x,y,r,r*(.42+.52*face),turn*.6,0,Math.PI*2);
          else ctx.arc(x,y,r,0,Math.PI*2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = alpha;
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

  function draw(cx, cy, player, buildings, actors, uniforms, wake) {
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
    // Snow needs the room exposure mask even when the flakes are disabled.
    const dry = !amount && !light && !world.snow;
    if (dryMask && dry) return false;
    dryMask = dry;
    c.setTransform(1, 0, 0, 1, -cx, -cy);
    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#000";
    c.fillRect(cx, cy, canvas.width, canvas.height);
    if (dryMask) { steps.length = 0; return true; }
    const visible = b => b.x < cx + canvas.width + 32 && b.x + b.w > cx - 32 &&
      b.y < cy + canvas.height + 32 && b.y + b.h > cy - 32;
    if (world.snow) flakes(c, cx, cy, t, true, wake);
    const solids = amount || light > 0 ? world.covers.filter(visible) : [];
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
  return { canvas, configure, reset, draw, flakes, strike, roll,
    get mode() { return mode; },
    get lastBolt() { return bolt; },
    get rainIntensity() { return options ? presets[mode][0] * options.rainAmount / 100 : 0; },
  };
};
