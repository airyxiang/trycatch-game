"use strict";

// The flight path is fixed at dispatch. Camera motion only affects projection.
window.createPortAirdrop = function createPortAirdrop(site, player, s) {
  const height = 108;
  const dx = site.x - player.x, dy = site.y - height - player.y;
  const heading = Math.atan2(dy, dx);
  const ux = Math.cos(heading), uy = Math.sin(heading);
  const pass = window.portTransport?.create(s, heading);
  const origin = { x: player.x, y: player.y };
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

  function fly(c, cx, cy, width, viewHeight) {
    pass?.paint(c, width, viewHeight, time);
  }

  function shadow(c, cx, cy, width, viewHeight) {
    c.save();
    c.translate(origin.x-cx-width/2, origin.y-cy-viewHeight/2);
    pass?.paint(c, width, viewHeight, time, true);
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
  return { advance, fly, shadow, descend, get pass() {
    return pass?.pass(time);
  }, get phase() {
    return time < release ? "flight" : time < touchdown ? "descent" : time < end ? "landing" : "landed";
  } };
};
