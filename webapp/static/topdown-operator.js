"use strict";

// Decode each selected set once for both gameplay and F2. Keep the RGB sheets intact.
const portOperatorAtlas = (() => {
  const sets = new Map();
  function sprite(sheet, x, y, width, height, key) {
    const part = document.createElement("canvas");
    part.width = width;
    part.height = height;
    const ctx = part.getContext("2d");
    ctx.drawImage(sheet, x, y, width, height, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height);
    key(pixels.data, width, height);
    ctx.putImageData(pixels, 0, 0);
    return part;
  }

  function magenta(rgba) {
    // Both sheets use a slightly different pink. Estimate edge coverage from
    // the shared red/blue excess, removing the matte from the dark outlines.
    for (let i = 0; i < rgba.length; i += 4) {
      const pink = Math.min(rgba[i], rgba[i + 2]) - rgba[i + 1];
      if (pink <= 12) continue;
      const blend = Math.min(1, (pink - 8) / 225);
      rgba[i + 3] = 255 * (1 - blend);
      if (blend === 1) continue;
      rgba[i] = (rgba[i] - 250 * blend) / (1 - blend);
      rgba[i + 1] = (rgba[i + 1] - 5 * blend) / (1 - blend);
      rgba[i + 2] = (rgba[i + 2] - 248 * blend) / (1 - blend);
    }
  }

  function checkerboard(rgba, width, height) {
    // Flood only the exterior checkerboard. The continuous dark outlines
    // protect bright metal details inside the silhouette.
    const queue = [0];
    const seen = new Uint8Array(width * height);
    while (queue.length) {
      const n = queue.pop();
      if (seen[n]) continue;
      seen[n] = 1;
      const i = n * 4;
      const light = (rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3;
      if (light < 36) continue;
      // Reconstruct the dark outline's coverage against the pale matte.
      rgba[i + 3] = (225 - light) * 255 / 205;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = 16;
      if (n % width) queue.push(n - 1);
      if (n % width < width - 1) queue.push(n + 1);
      if (n >= width) queue.push(n - width);
      if (n + width < seen.length) queue.push(n + width);
    }
  }

  function load(name, read) {
    const sheet = new Image();
    sheet.onload = () => {
      read(sheet);
      window.dispatchEvent?.(new Event("operatorready"));
    };
    sheet.src = "/static/topdown-operator" + name + ".png";
  }

  // Ground items and projectiles use sheet B regardless of the F2 character style.
  const v2 = { v2: true };
  load("-v2-b", sheet => {
    v2.pack = sprite(sheet, 885, 203, 170, 181, magenta);
    v2.tail = sprite(sheet, 922, 28, 85, 165, magenta);
    const pair = (left, right, w) => [left, right].map(x => sprite(sheet, x, 432, w, 98, magenta));
    v2.fist = pair(788, 877, 77);
    v2.grip = pair(1025, 1123, 76);
    v2.open = pair(1268, 1371, 88);
    v2.weapons = {
      smg: sprite(sheet, 82, 776, 52, 222, magenta),
      rail: sprite(sheet, 228, 776, 58, 222, magenta),
      akm: sprite(sheet, 382, 781, 44, 208, magenta),
      pistol: sprite(sheet, 524, 829, 50, 127, magenta),
      magazine: sprite(sheet, 1190, 841, 51, 108, magenta),
      extended: sprite(sheet, 1279, 841, 52, 108, magenta),
    };
    window.portItemArt = {
      frag: sprite(sheet, 689, 840, 84, 113, magenta),
      smoke: sprite(sheet, 839, 833, 65, 126, magenta),
      HP: sprite(sheet, 975, 840, 133, 111, magenta),
      PST: v2.weapons.magazine,
      SMG: sprite(sheet, 1367, 839, 53, 111, magenta),
      MAG: v2.weapons.extended,
    };
  });

  return style => {
    if (style === "程序化") return null;
    if (!sets.has(style)) {
      const art = style === "美术贴图 V2" ? v2 : {};
      sets.set(style, art);
      if (art.v2) {
        load("-v2-a", sheet => {
          art.packBase = sprite(sheet, 951, 252, 157, 182, magenta);
          art.head = sprite(sheet, 385, 43, 145, 150, magenta);
          art.vest = sprite(sheet, 255, 248, 196, 185, magenta);
          // Source anchors run from shoulder to elbow, then elbow to cuff.
          art.upper = [
            { image: sprite(sheet, 54, 465, 111, 173, magenta), x: 78, y: 32, dx: -48, dy: 111 },
            { image: sprite(sheet, 239, 465, 112, 173, magenta), x: 32, y: 32, dx: 50, dy: 111 },
          ];
          art.forearm = [
            { image: sprite(sheet, 423, 477, 69, 162, magenta), x: 34, y: 35, dx: 5, dy: 101 },
            { image: sprite(sheet, 546, 477, 68, 162, magenta), x: 34, y: 35, dx: 1, dy: 101 },
          ];
          art.thigh = [
            { image: sprite(sheet, 24, 697, 99, 221, magenta), x: 50, y: 41, dx: -1, dy: 144 },
            { image: sprite(sheet, 143, 697, 101, 221, magenta), x: 50, y: 41, dx: 1, dy: 144 },
          ];
          // Separate the rigid kneecap from the cloth at the lower seam.
          art.pad = [294, 441].map(x => sprite(sheet, x, 705, 108, 120, magenta));
          art.shin = [294, 441].map(x => sprite(sheet, x, 819, 108, 99, magenta));
          art.boot = [612, 745].map(x => sprite(sheet, x, 714, 94, 205, magenta));
        });
      } else {
        load("", sheet => {
          art.head = sprite(sheet, 556, 48, 120, 127, checkerboard);
          art.tail = sprite(sheet, 1234, 49, 98, 135, checkerboard);
          art.vest = sprite(sheet, 437, 230, 147, 159, checkerboard);
        });
      }
    }
    const art = sets.get(style);
    return art.head && art.tail && art.vest ? art : null;
  };
})();

// Local coordinates face up. The weapon and its hand targets stay in weaponPose.
window.createPortOperator = function createPortOperator(c, debug) {
  const appearance = () => portOperatorAtlas(debug.settings.operatorStyle);

  function drawPart(part, x, y, w, h) {
    c.save();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(part, x, y, w, h);
    c.restore();
  }

  const ink = "#10141e";
  const cloth = "#385560";
  const seam = "#96b6ba";
  const tape = "#70e2da";
  let heading, lag = 0, sway = 0, lift = 0;

  function update(p, dt) {
    const turn = p.angle - (heading ?? p.angle);
    heading = p.angle;
    lag = Math.max(-1, Math.min(1, lag + Math.atan2(Math.sin(turn), Math.cos(turn)))) * Math.exp(-dt * 8);
    const step = p.stepping ? Math.sin(p.stridePhase * 2 * Math.PI) : 0;
    const drift = p.stepping ? Math.sin(p.legAngle - p.angle) : 0;
    const follow = 1 - Math.exp(-dt * 12);
    const slide = p.dodge?.slide ? Math.sin(Math.PI*p.rollT/p.dodge.duration) : 0;
    const cross = slide ? p.dodge.y*Math.cos(p.angle)-p.dodge.x*Math.sin(p.angle) : 0;
    sway += (slide*cross*.55 + (step + drift) * (p.sprinting ? 0.32 : p.sneaking ? 0.07 : 0.16) - sway) * follow;
    lift += (slide*.85 + (p.stepping ? (p.sprinting ? 1 : p.sneaking ? 0.15 : 0.35) : 0) - lift) * follow;
  }

  function oval(x, y, w, h, color, angle = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    c.fill();
  }

  function box(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }

  function line(x, y, u, v, width, color) {
    c.lineCap = "round";
    c.lineWidth = width;
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }

  // Bake the rigid parts above display resolution, keeping joints independent.
  function layer(x, y, w, h, paint) {
    const surface = document.createElement("canvas");
    const scale = 32;
    surface.width = w * scale;
    surface.height = h * scale;
    const target = c;
    c = surface.getContext("2d");
    c.scale(scale, scale);
    c.translate(-x, -y);
    c.lineJoin = c.lineCap = "round";
    paint();
    c = target;
    return () => {
      c.save();
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = "high";
      c.drawImage(surface, x, y, w, h);
      c.restore();
    };
  }

  function shade(x, y, w, h, ...colors) {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  function curve(color, width, x, y, ...points) {
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(...points);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  function panel(x, y, w, h, radius, color) {
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fillStyle = color;
    c.fill();
  }

  function boot(image, x, foot, tilt) {
    // The source toes point down. Keep the boots on the movement axis
    // during strides and follow the existing foot tilt during a fall.
    c.save();
    c.translate(x, foot);
    c.rotate(tilt);
    c.scale(1, -1);
    drawPart(image, -1.99, -1.2, 3.98, 5.54);
    c.restore();
  }

  function leg(side, knee, foot, x = side * 3, kx = side * 3.6, tilt = 0) {
    const art = appearance();
    if (art?.v2) {
      const i = side < 0 ? 0 : 1;
      // Let the trouser cuff cover the opening of a trailing boot.
      const trailing = Math.sin(tilt) * (x - kx) - Math.cos(tilt) * (foot - knee) < 0;
      if (trailing) boot(art.boot[i], x, foot, tilt);
      segment(art.thigh[i], side * 2, 1, kx, knee, 0.046);
      const distance = Math.hypot(x - kx, foot - knee);
      c.save();
      c.translate(kx, knee);
      c.rotate(Math.atan2(kx - x, foot - knee));
      if (distance > 1.5) drawPart(art.shin[i], -2.32, 1.1, 4.64, distance - 0.4);
      drawPart(art.pad[i], -2.16, -2.66, 4.32, 4.8);
      c.restore();

      if (!trailing) boot(art.boot[i], x, foot, tilt);
      return;
    }
    for (const [width, color] of [[4, ink], [3.3, "#3d473e"], [1.8, "#64705b"]]) {
      line(side * 2, 1, kx, knee, width, color);
      line(kx, knee, x, foot, width, color);
    }
    oval(kx, knee, 1.65, 1.9, "#1d292c");
    oval(kx, knee - 0.2, 1.25, 1.35, "#4a5551");
    line(kx - 0.85, knee - 0.9, kx + 0.45, knee - 1.1, 0.26, "#abb6a5");
    c.save();
    c.translate(x, foot);
    c.rotate(tilt);
    oval(0, -0.6, 1.85, 2.85, ink);
    oval(0, -0.85, 1.48, 2.26, "#443d36");
    oval(-0.08, -1.99, 1.28, 0.97, "#66584b");
    curve("#baaa94", 0.18, -1, -2.18, -0.72, -2.8, 0, -2.9, 0.62, -2.65);
    panel(-1.03, -1.25, 2.06, 2, 0.3, "#252627");
    for (let i = 0; i < 3; i++) line(-0.75, i * 0.54 - 1, 0.75, i * 0.54 - 0.8, 0.17, "#968976");
    c.restore();
  }

  // Fit the projected length independently of limb thickness.
  function segment(part, x, y, u, v, widthScale) {
    const length = Math.hypot(u - x, v - y);
    const span = Math.hypot(part.dx, part.dy);
    const scale = Math.max(length / span, 0.023);
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(v - y, u - x));
    c.translate((length - span * scale) / 2, 0);
    c.scale(scale, widthScale);
    c.rotate(-Math.atan2(part.dy, part.dx));
    drawPart(part.image, -part.x, -part.y, part.image.width, part.image.height);
    c.restore();
  }

  function arm(side, sx, sy, ex, ey, x, y) {
    const art = appearance();
    if (art?.v2) {
      const i = side < 0 ? 0 : 1;
      // Share long reaches between both sleeves without moving the grip.
      const reach = Math.hypot(x - ex, y - ey);
      if (reach > 7) {
        const shift = (reach - 7) / reach;
        ex += (x - ex) * shift;
        ey += (y - ey) * shift;
      }
      segment(art.upper[i], sx, sy, ex, ey, 0.059);
      segment(art.forearm[i], ex, ey, x, y, 0.052);
      return Math.atan2(x - ex, ey - y);
    }
    line(sx, sy, ex, ey, 3.75, ink);
    line(ex, ey, x, y, 3.05, ink);
    line(ex, ey, x, y, 2.52, "#28434b");
    line(ex - 0.25, ey - 0.25, x, y, 1.45, "#52737b");
    line(ex - 0.4, ey - 0.65, x, y - 0.46, 0.32, seam);
    line(sx, sy, ex, ey, 3.05, cloth);
    line(sx - 0.4, sy, ex - 0.45, ey, 0.8, "#668992");
    oval(ex, ey, 1.63, 1.3, "#202e34", -side * 0.35);
    line(ex - 1, ey - 0.45, ex + 0.6, ey - 0.64, 0.28, "#829496");
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(ey - y, ex - x));
    const length = Math.hypot(ex - x, ey - y);
    for (let i = 0; i < 3 && 2.5 + i * 0.46 < length; i++) {
      line(2.2 + i * 0.46, -1, 2.5 + i * 0.46, 0.5, 0.14, "#14242e99");
    }
    panel(0.6, -1.33, 1.54, 2.66, 0.22, "#1a2429");
    panel(1, -1.12, 0.83, 2.24, 0.16, "#435257");
    if (side < 0) {
      oval(1.42, 0, 0.93, 0.94, "#101a20");
      oval(1.42, 0, 0.63, 0.63, "#397c7f");
      line(1.1, -0.27, 1.55, -0.39, 0.19, tape);
    }
    c.restore();
  }

  function sleeve(side, x, y, fold) {
    const ex = side * (side < 0 ? 5.35 + fold * 2 : 5.8);
    return arm(side, side * 4.6, 0.3, ex, side < 0 ? (y - 1) * 0.55 : -2.9, x, y);
  }

  function glove(x, y, hand, angle, kind) {
    const art = appearance();
    if (art?.v2) {
      const part = art[kind][hand < 0 ? 0 : 1];
      const w = kind === "open" ? 3.36 : 2.94;
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      drawPart(part, -w / 2, -1.8, w, 3.6);
      c.restore();
      return;
    }
    c.save();
    c.translate(x, y);
    c.rotate(x < 0 ? 0.65 : -0.43);
    panel(-1.29, -1.37, 2.58, 2.71, 0.66, ink);
    panel(-1.04, -1.15, 2.08, 2.18, 0.44, "#4c524b");
    for (let i = 0; i < 4; i++) {
      const u = i * 0.5 - 0.99;
      panel(u, -1.16, 0.42, 0.94, 0.19, "#222b2c");
      line(u + 0.12, -0.91, u + 0.28, -0.91, 0.12, "#afb29c");
    }
    panel(-0.81, -0.07, 1.62, 0.77, 0.2, "#2b3433");
    line(-0.59, 0.13, 0.46, 0.13, 0.12, "#727a6d");
    const side = x < 0 ? 1 : -1;
    line(side * 0.84, 0.49, side * 1.24, -0.29, 0.85, ink);
    line(side * 0.84, 0.49, side * 1.24, -0.29, 0.48, "#666857");
    c.restore();
  }

  function shoulder(s) {
    c.save();
    c.scale(s, 1);
    c.translate(5.1, 0.2);
    c.rotate(0.32);
    oval(0, 0, 2.31, 2.84, ink);
    oval(0, -0.04, 2, 2.52, shade(-2, 1, 4, -1, "#192e36", cloth, "#648b96", "#385660"));
    curve("#b8d8d8", 0.13, -0.43, -2.3, 0.3, -2.63, 1.16, -1.96, 1.49, -1.48);
    for (let i = 0; i < 4; i++) {
      line(0.99, -1.4 + i * 0.28, -0.72, -0.72 + i * 0.32, 0.12, "#18353e96");
    }
    panel(-0.29, -0.58, 2.16, 2.04, 0.45, "#12212a");
    panel(-0.04, -0.36, 1.67, 1.55, 0.27, "#335159");
    for (const y of [0.22,0.76]) {
      line(0.21, y, 0.77, y - 0.32, 0.21, tape);
      line(0.77, y - 0.32, 1.34, y, 0.21, tape);
    }
    c.restore();
  }

  function carrier() {
    oval(0, 1.3, 5.55, 5.13, ink);
    oval(0, 1, 5.16, 4.7, cloth);
    line(-4.1, 4.7, 4.1, 4.7, 2.38, ink);
    for (const s of [-1, 1]) {
      shoulder(s);
      line(s * 3.61, -1.16, s * 3.32, 3.9, 2.18, ink);
      line(s * 3.61, -1.16, s * 3.32, 3.9, 1.56, "#565c53");
      line(s * 4.18, -1, s * 3.86, 3.9, 0.12, "#b8b69c");
      panel(s * 3.48 - 0.91, 1.91, 1.82, 1.2, 0.16, "#a4aca5");
      box(s * 3.48 - 0.68, 2.12, 1.36, 0.68, "#202825");
    }
    panel(-3.07, 1, 6.14, 5.14, 0.96, "#111a20");
    panel(-2.81, 1.3, 5.62, 4.43, 0.78, shade(-3, 2, 6, 2, "#737970", "#38454a", "#202c32"));
    for (const y of [2,3,4,5]) {
      box(-2.35, y, 4.7, 0.55, "#1c282b");
      for (let i = -1; i <= 1; i++) box(i * 1.59 - 0.65, y, 1.3, 0.36, "#788079");
    }
    for (const x of [-5.42, -3.88]) {
      panel(x, 3.22, 1.64, 3.16, 0.29, ink);
      panel(x + 0.18, 3.49, 1.28, 2.58, 0.17, "#586052");
      box(x + 0.2, 4.03, 1.24, 0.73, "#222c2c");
      box(x + 0.42, 3.61, 0.78, 0.16, "#c9bea1");
      oval(x + 0.82, 5.39, 0.18, 0.18, "#a7a98a");
    }
    panel(3.12, 3.28, 2.17, 3, 0.44, ink);
    panel(3.37, 3.54, 1.66, 2.31, 0.24, "#53534a");
    box(3.64, 4.4, 1.07, 0.32, "#e5dac0");
    box(4.01, 4.02, 0.32, 1.08, "#e5dac0");
    curve("#10191c", 0.33, 4, 0, 6.7, 3.4, 5.76, 3.2, 4.69, 3.73);
  }

  function ponytail(curl, fall, art) {
    c.save();
    c.translate(0, 2.45);
    c.rotate((lag * 0.84 + sway) * (1 - fall) + curl * 0.88 + fall * 1.54);
    c.scale(1, (1 + lift * 0.24) * (1 - curl * 0.55));
    if (art?.v2) {
      // The tie is painted into the B sheet. Pivot at its centre.
      drawPart(art.tail, -2.28, -0.75, 4.56, 10.4);
    } else if (art) {
      drawPart(art.tail, -2.65, -0.75, 5.3, 10.25);
      line(-0.91, 0.48, 0.91, 0.48, 0.7, ink);
      line(-0.8, 0.43, 0.8, 0.43, 0.32, "#997044");
    } else tail();
    c.restore();
  }

  function locks() {
    // Tapered locks with a curved tip and a separate flyaway.
    c.beginPath();
    c.moveTo(-1, 0);
    c.bezierCurveTo(-3.5, 3.4, 0.25, 6.1, -1.45, 9.5);
    c.bezierCurveTo(1.3, 8.15, 1.9, 6.2, 1.4, 4.6);
    c.quadraticCurveTo(2.3, 5.45, 2.1, 6.8);
    c.quadraticCurveTo(3.15, 4.3, 0.94, 0);
    c.closePath();
    c.strokeStyle = "#180f14";
    c.lineWidth = 1;
    c.lineJoin = "round";
    c.stroke();
    c.fillStyle = shade(-1.5, 0, 4, 0, "#733e2b", "#402321", "#23191a");
    c.fill();
    for (let i = 0; i < 19; i++) {
      const u = i / 18;
      curve(i % 4 ? "#32191a9c" : "#bd7954bb", i % 4 ? 0.08 : 0.14,
        -0.95 + 1.88 * u, 0.5, -3 + 5.32 * u, 3.4, 1.1 + 1.32 * u, 5.39, -1.32 + u * 2.5, 9.26 - u * 2.67);
    }
    curve("#5a3426", 0.13, 0.83, 1, 3.59, 3.6, 3, 6.34, 1.11, 7.44);
    curve("#ab6442", 0.09, -1, 0.7, -3.56, 3.07, -0.38, 6.42, -1.54, 8.2);
    line(-1.05, 0.65, 1.05, 0.65, 1.5, ink);
    line(-1, 0.65, 1, 0.65, 0.76, "#328d8d");
    line(-0.96, 0.49, 0.15, 0.49, 0.24, tape);
  }

  function crown() {
    oval(0, 0.2, 4.32, 4.45, "#090f18aa");
    oval(0, -2.31, 2.87, 2.6, "#492b29");
    oval(0, -2.71, 2.57, 2.06, shade(-2, -4, 4, 0, "#bb7753", "#ffcca0", "#c48261"));
    oval(0, -4.54, 0.39, 0.51, "#efb78d");
    oval(0, -0.47, 3.49, 3.83, "#221619");
    oval(-0.1, -0.61, 3.27, 3.58, shade(-3, -2, 5.6, 3, "#995e42", "#603627", "#2d1c1b", "#533126"));
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      for (let i = 0; i < 24; i++) {
        const u = (i + 0.5 + Math.sin(i * 17) * 0.34) / 24;
        const edge = 3.05 * Math.sin(u * 1.46);
        const light = i % 5 === 1 ? (s < 0 ? "#e5a47286" : "#b97e5990") : i % 2 ? "#260f1399" : "#c4774a55";
        curve(light, i % 5 === 1 ? 0.12 : 0.075,
          edge, -4.09 + u * u * 1.67, 0.39 + u * 3.83, -2.54, -0.08 + u * 4.07, 0.92, 0.74 * u, 2.86);
      }
      curve("#43251f", 0.24, 0.14, -4, 1.65, -4.47, 2.43, -3.5, 2.54, -2.55);
      curve("#291b19", 0.14, 1.78, -3.68, 2.91, -4.54, 3.3, -2.47, 2.64, -1.41);
      c.restore();
    }
    for (const [w, color, y] of [[1.21, ink, 0], [0.82, "#465457", 0], [0.14, "#b2c1bc", -0.29]]) {
      curve(color, w, -3.51, -0.38 + y, -1.81, -1.87 + y, 1.81, -1.87 + y, 3.51, -0.38 + y);
    }
    for (const x of [-2,-1,0,1,2]) line(x, -1.8 + x*x*0.08, x, -0.99 + x*x*0.08, 0.14, "#202729");
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      c.translate(3.65, -0.54);
      c.rotate(0.07);
      panel(-1.16, -2.27, 2.34, 4.56, 0.96, "#0a1017");
      panel(-0.86, -2, 1.87, 3.95, 0.78, shade(-1, -1.62, 2, 3, "#93a3a1", "#404e52", "#1f2d34"));
      panel(-0.48, -1.46, 1.35, 2.73, 0.52, "#16232a");
      panel(-0.26, -1.22, 0.93, 0.52, 0.11, tape);
      for (const y of [-0.36,0,0.36]) box(-0.15,y,0.73,0.14,"#758484");
      oval(0.1, 1.53, 0.19, 0.19, "#99aaa8");
      c.restore();
    }
    curve(ink, 0.46, -4.12, -1.69, -4.29, -3.45, -3.28, -4.92, -1.88, -4.87);
    curve("#8d9892", 0.09, -4.22, -1.72, -4.38, -3.51, -3.36, -5, -1.91, -4.97);
    line(-2.43, -4.78, -1.57, -4.99, 0.95, ink);
    line(-2.48, -4.97, -1.82, -5.15, 0.18, "#637272");
  }

  const vest = layer(-8, -4, 16, 11, carrier);
  const shoulders = layer(-8, -4, 16, 11, () => { shoulder(-1); shoulder(1); });

  function backpack(art, fall, spread, bounce) {
    const side = fall?.side || 0;
    const height = 7.2 + 2.4 * spread;
    c.save();
    // Keep the straps anchored to the shoulders while the load trails a turn.
    c.translate(side * 4.4 * spread, 2.35 - 5.55 * spread + bounce * 0.35);
    c.rotate((lag * 0.11 + sway * 0.14) * (1 - spread));
    c.scale(1 - Math.abs(side) * spread * 0.47, 1 + lift * 0.05 * (1 - spread));
    // A supplies the side pouches, B the central compartment.
    drawPart(art.packBase, -5.45, 0, 10.9, height);
    drawPart(art.pack, -4.12, -0.28, 8.24, height + 0.66);
    c.restore();
  }

  function torso(fall, spread = 0, bounce = 0) {
    const art = appearance();
    if (!art) return vest();
    if (art.v2) {
      const packed = art.pack && art.packBase;
      const onBack = fall?.direction === "back";
      if (packed && onBack) backpack(art, fall, spread, bounce);
      drawPart(art.vest, -7.85, -3.95, 15.7, 10.82);
      if (packed && (!onBack || spread < 1)) {
        c.save();
        if (onBack) c.globalAlpha *= 1 - spread;
        backpack(art, fall, spread, bounce);
        c.restore();
      }
      return;
    }
    shoulders();
    drawPart(art.vest, -5.51, -3.75, 11.02, 10.34);
  }

  const hair = layer(-6, -6, 12, 11, crown);
  const tail = layer(-4, -1, 8, 12, locks);

  function head(curl = 0, fall = 0) {
    const art = appearance();
    if (art) {
      oval(0, 0.2, 4.32, 4.45, "#090f18aa");
      drawPart(art.head, -4.76, -5.57, 9.52, 9.37);
    } else hair();
    ponytail(curl, fall, art);
  }

  function fallenGear(f, spread, bounce) {
    const side = f.side;
    c.save();
    c.translate(0, -4.8 * spread);
    c.rotate(f.facing * (1 - spread));
    c.scale(1 - (side ? 0.3 : 0.1) * spread, 1 + spread * 0.38);
    torso(f, spread, bounce);
    c.restore();
    c.save();
    c.translate(side * 0.82 * spread, -12 * spread);
    c.rotate(f.facing * (1 - spread) + (side * 0.75 + f.variation * 0.22) * spread);
    head(bounce * 0.25, spread);
    if (f.direction === "back" && spread > 0.5) {
      c.globalAlpha *= (spread - 0.5) * 2;
      oval(0, 0.42, 2.28, 2.71, "#8e5742");
      oval(0, 0.59, 2.13, 2.43, "#dea27c");
      for (const s of [-1, 1]) {
        line(s * 0.48, 0.73, s * 1.48, 0.98, 0.24, "#4a2d23");
        curve("#4a302b", 0.15, s * 0.51, 0.38, s * 0.8, 0.17, s * 1.2, 0.18, s * 1.5, 0.42);
        oval(s * 1.53, -0.22, 0.33, 0.19, "#d2886a");
      }
      line(0.1, 0.1, 0.19, -0.49, 0.16, "#b37352");
      line(-0.5, -1.06, 0.5, -1.06, 0.19, "#965451");
    }
    c.restore();
  }

  function reset() {
    heading = undefined;
    lag = sway = lift = 0;
  }

  return { reset, update, leg, arm, sleeve, glove, torso, head, fallenGear,
    get weapons() { return appearance()?.weapons; }, drawPart };

};
