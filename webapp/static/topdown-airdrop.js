"use strict";

// The flight path is fixed at dispatch. Camera motion only affects projection.
window.createPortAirdrop = function createPortAirdrop(site, player, s) {
  const height = 108;
  const dx = site.x - player.x, dy = site.y - height - player.y;
  const heading = Math.atan2(dy, dx);
  const ux = Math.cos(heading), uy = Math.sin(heading);
  const speed = (Math.hypot(dx, dy) + 420) / s.airFlyTime;
  const release = s.airFlyTime, touchdown = release + s.airDescent;
  const end = touchdown + s.airSettle;
  const tau = 2 * Math.PI;
  const clamp = t => Math.max(0, Math.min(1, t));
  const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
  let time = 0;

  function advance(dt) {
    time += dt;
    return time - end;
  }

  function disc(c, x, y, rx, ry, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fill();
  }

  function shape(c, color, ...points) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  }

  function fly(c, cx, cy, width, viewHeight) {
    const scale = s.airPlaneScale / 100;
    const along = (time - release) * speed + 55 * scale;
    const x = site.x + along * ux - cx, y = site.y - height + along * uy - cy;
    const margin = scale * 100;
    if (x < -margin || x > width + margin || y < -margin || y > viewHeight + margin) return;
    c.save();
    c.translate(x, y);
    c.rotate(heading);
    c.scale(scale, scale);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(1, side);
      shape(c, "#243236", -12, 6, -17, 74, -6, 76, 18, 7);
      shape(c, "#76837a", -10, 7, -16, 73, -7, 74, 17, 7);
      shape(c, "#aab3a0", 15, 8, -8, 73, -6, 73, 18, 8);
      shape(c, "#434f4d", -11, 12, -15, 67, -11, 67, -6, 12);
      shape(c, "#737e70", -54, 2, -61, 29, -52, 29, -36, 3);
      shape(c, "#b8bba4", -52, 29, -36, 3, -39, 3, -54, 29);
      c.fillStyle = "#c3c5ad";
      c.fillRect(-14, 61, 10, 2);
      disc(c, -10, 74, 2.4, 1.3, side < 0 ? "#ff6459" : "#67ffb5");
      for (const n of [22, 45]) {
        const engine = 22 - n * .28;
        disc(c, engine - 8, n, 15, 5, "#344444");
        disc(c, engine - 7, n - 1, 13, 3.6, "#94a08c");
        c.fillStyle = "#172831";
        c.fillRect(engine - 1, n - 5, 4, 10);
        disc(c, engine + 4, n, 2.3, 13, "#cfdfeb42");
        disc(c, engine + 4, n, 1.2, 13 * Math.abs(Math.sin(time * 51 + n)) + .1, "#f5f3dd88");
        disc(c, engine + 5, n, 3.1, 2, "#283236");
      }
      c.restore();
    }
    const hull = c.createLinearGradient(0, -12, 0, 12);
    hull.addColorStop(0, "#374344");
    hull.addColorStop(.3, "#b3bca6");
    hull.addColorStop(.6, "#879480");
    hull.addColorStop(1, "#293735");
    c.fillStyle = hull;
    c.beginPath();
    c.moveTo(-57, -3);
    c.lineTo(-17, -11);
    c.bezierCurveTo(32, -14, 58, -10, 58, 0);
    c.bezierCurveTo(58, 10, 32, 14, -17, 11);
    c.lineTo(-57, 3);
    c.fill();
    shape(c, "#122931", 39, -9, 48, -6, 51, 0, 48, 6, 39, 9, 44, 0);
    c.fillStyle = "#a9c0ae";
    c.fillRect(43, -.65, 9, 1.3);
    shape(c, "#354542", -61, -2, -32, 0, -61, 3);
    c.fillStyle = "#d4a057";
    c.fillRect(-55, -2, 4, 4);
    for (let i = -13; i <= 27; i += 8) {
      for (const side of [-1, 1]) disc(c, i, side * 9, 1.7, 1, "#24373c");
    }
    disc(c, -19, 0, 2, 2, time % .9 < .14 ? "#ff5940" : "#623f36");
    c.restore();
  }

  function descend(c, cx, cy, width, viewHeight) {
    if (time < release || time >= end) return;
    const x = site.x - cx, y = site.y - cy;
    if (x < -100 || x > width + 100 || y < -60 || y > viewHeight + 200) return;
    const t = time - release;
    const u = clamp(t / s.airDescent), impact = clamp((time - touchdown) / s.airSettle);
    const inflate = smooth(t / .65), collapse = smooth(impact);
    const altitude = (1 - u) * (1 - .13 * inflate);
    const swing = Math.sin(t * 2.45) * s.airSwing * inflate * (1 - u);
    const drift = Math.sin(Math.PI * u) * 22;
    const bounce = Math.abs(Math.sin(impact * tau)) * 6 * (1 - impact) ** 2;
    const size = 1 + altitude * .45;
    c.save();
    c.translate(x, y);
    const shade = 16 + 12 * altitude;
    disc(c, altitude * 18, altitude * 8, shade, shade * .55, "#0d151b55");
    if (impact > 0) {
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4, r = 12 + Math.sqrt(impact) * (14 + (i % 5) * 3);
        c.globalAlpha = .55 * (1 - impact) ** 2;
        disc(c, Math.cos(a) * r, Math.sin(a) * r * .68, 4 + impact * 6, 3 + impact * 5, "#cfb78b");
      }
      c.globalAlpha = 1;
    }
    c.translate(swing + ux * drift, -height * altitude + uy * drift - bounce);
    c.scale(size, size);
    const px = -swing * .45 + 30 * collapse, py = -40 * inflate + 33 * collapse;
    const radius = 30 * inflate * (1 - .35 * collapse);
    c.save();
    c.globalAlpha = 1 - collapse;
    c.strokeStyle = "#efe7c8d9";
    c.lineWidth = .7;
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(Math.sign(i) * 10, -6);
      c.lineTo(px + i * radius / 3, py);
      c.stroke();
    }
    c.translate(px, py);
    c.rotate(-swing * .013 + collapse * .55);
    c.scale(1, 1 - .8 * collapse);
    for (let i = 0; i < 8; i++) {
      const a = -radius + i * radius / 4, b = a + radius / 4;
      const mid = (a + b) / 2;
      const color = i === 1 || i === 6 ? "#ed9b4a" : i % 2 ? "#c8cba9" : "#f3eac8";
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(a, 0);
      c.quadraticCurveTo(a * .85, -radius * .76, 0, -radius * .78);
      c.quadraticCurveTo(b * .85, -radius * .76, b, 0);
      c.quadraticCurveTo(mid, radius * .2, a, 0);
      c.fill();
      c.strokeStyle = "#4b49386b";
      c.stroke();
    }
    c.restore();
    c.rotate(swing * .014);
    c.fillStyle = "#172d29";
    c.fillRect(-14, -11, 28, 22);
    c.fillStyle = site.kind === "ammoBoxes" ? "#ac742c" : "#208257";
    c.fillRect(-10, -7, 20, 13);
    c.fillStyle = "#73e4a0";
    c.fillRect(-14, -11, 28, 2);
    c.fillStyle = "#ece6be";
    c.fillRect(-9, -10, 2, 20);
    c.fillRect(7, -10, 2, 20);
    if (site.kind === "healthBoxes") {
      c.fillRect(-4, -1, 8, 3);
      c.fillRect(-1.5, -4, 3, 9);
    } else {
      for (const n of [-4, -1, 2]) c.fillRect(n, -3, 2, 6);
    }
    c.restore();
  }
  return { advance, fly, descend, get pass() {
    const along = (time - release) * speed + 55 * s.airPlaneScale / 100;
    return { age: time, x: site.x + along * ux, y: site.y - height + along * uy };
  }, get phase() {
    return time < release ? "flight" : time < touchdown ? "descent" : time < end ? "landing" : "landed";
  } };
};
