"use strict";

// Player only. Integrate the distance curve rather than sampling speed per frame.
window.portDodge = (() => {
  function begin(p, dir, slide, s) {
    const duration = slide ? s.slideDuration : s.rollDuration;
    p.dodge = {slide, duration, x:dir.x, y:dir.y, distance:slide ? s.slideDistance : s.rollDistance,
      cooldown:s.dodgeCooldown, trail:0};
    p.rollT = duration;
    p.invulnT = 0;
    p.sprinting = false;
    p.vx = dir.x*p.dodge.distance/duration;
    p.vy = dir.y*p.dodge.distance/duration;
  }

  function move(p, dt, radius, collide, trail) {
    const d = p.dodge;
    const curve = t => d.slide ? t*(1.65-.65*t) : t*t*(3-2*t);
    const remaining = Math.max(0,p.rollT-dt);
    const travel = d.distance*(curve(1-remaining/d.duration)-curve(1-p.rollT/d.duration));
    let x=p.x, y=p.y, blocked=false;
    // Small steps stop at thin obstacles, even at the fastest debug settings.
    for(let left=travel;left>1e-9;) {
      const step=Math.min(radius*.45,left);
      const next=collide(x,y,radius,d.x*step,d.y*step);
      blocked=Math.hypot(next.x-x-d.x*step,next.y-y-d.y*step)>1e-5;
      d.trail+=Math.hypot(next.x-x,next.y-y);
      x=next.x; y=next.y;
      if(d.trail >= (d.slide ? 6 : 17)) {
        trail(x,y,d);
        d.trail=0;
      }
      if(blocked) break;
      left-=step;
    }
    p.vx=(x-p.x)/(dt||1);
    p.vy=(y-p.y)/(dt||1);
    if(blocked || remaining<1e-9) {
      p.rollCd=Math.max(0,d.cooldown-Math.max(0,dt-p.rollT));
      p.dodgeCdTotal=d.cooldown;
      p.rollT=0;
      p.dodge=null;
    } else p.rollT=remaining;
    return {x,y};
  }

  const odds=[0,15,35,55,70,75];
  function evade(d,dx,dy,s) {
    if(!d.slide) return s.rollEvade/100;
    // Folding about 90 degrees treats head-on and following shots equally.
    const angle=Math.atan2(Math.abs(dx*d.y-dy*d.x),Math.abs(dx*d.x+dy*d.y))*180/Math.PI;
    if(angle<=s.slideCone) return 0;
    const t=(angle-s.slideCone)*5/(90-s.slideCone);
    const i=Math.min(4,Math.floor(t));
    return (odds[i]+(odds[i+1]-odds[i])*(t-i))*s.slideEvade/7500;
  }

  // Both surfaces use the same track. The sweep always spans the full width.
  function staminaBar(c,p,x,y,w,h,ratio,exhaust,time,showDodge) {
    c.fillStyle = "#071414";
    c.fillRect(x-0.5,y-0.5,w+1,h+1);
    c.fillStyle = p.staminaExhaustT ? "#502529" : "#263c3c";
    c.fillRect(x,y,w,h);
    c.fillStyle = p.staminaExhaustT ? "#fc6b62" : ratio < .25 ? "#ff9057" : ratio === 1 ? "#60bb9b" : "#79efbd";
    c.fillRect(x,y,w*(p.staminaExhaustT ? 1-p.staminaExhaustT/exhaust : ratio),h);
    if (!showDodge) return;
    const flash = Math.max(0,(p.dodgeFlashUntil ?? 0)-time);
    if (flash) {
      c.fillStyle = p.dodge || p.rollCd ? "#ffda70cc" : "#fff1a589";
      c.fillRect(x,y,w,h);
    }
    if (p.dodge || !p.rollCd) return;
    const edge = w*(1-p.rollCd/p.dodgeCdTotal);
    c.save();
    c.beginPath();
    c.rect(x,y,edge,h);
    c.clip();
    c.fillStyle = "#ffc63455";
    c.fillRect(x,y,edge,h);
    if (h>2) {
      c.lineWidth=2;
      c.strokeStyle="#ffca53bc";
      c.beginPath();
      for (let i=edge;i>-h;i-=5) {
        c.moveTo(x+i,y);
        c.lineTo(x+i-h,y+h);
      }
      c.stroke();
    }
    c.restore();
    c.fillStyle="#fff1ad";
    c.fillRect(x+Math.min(edge,w-1),y-.5,h>2?2:1,h+1);
  }
  return {begin,move,evade,staminaBar};
})();

// World-space visual events use their own clock and random stream.
window.createPortCombat = function createPortCombat(random, visible, onCaseLand, operator) {
  const firstBounce = 0.29;
  const events = [];
  const light = new Float32Array(4);
  let action = null;

  function add(kind, x, y, angle, life, size = 1) {
    if (events.length >= 160) events.shift();
    events.push({ kind, x, y, angle, life, size, age: 0, seed: random() });
  }

  function update(dt) {
    if (action && (action.age += dt) >= action.duration) action = null;
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.kind === "case" && e.age < firstBounce && e.age + dt >= firstBounce) {
        const [dx, dy] = caseTravel(e, firstBounce);
        const cos = Math.cos(e.angle), sin = Math.sin(e.angle);
        onCaseLand?.(e.x + dx * cos - dy * sin, e.y + dx * sin + dy * cos);
      }
      e.age += dt;
      if (e.age >= e.life) events.splice(i, 1);
    }
  }

  function shoot(x, y, dx, dy, offset, longGun) {
    const angle = Math.atan2(dy, dx);
    add("shot", x + dx * offset, y + dy * offset, angle, 0.72, longGun ? 1 : 0.78);
    add("case", x + dx * 5, y + dy * 5, angle, 18, longGun ? 1 : 0.8);
  }

  function strike(x, y, cover) {
    // Keep the visibility sample just outside the struck face.
    const sides = [cover.x + cover.w - x, cover.y + cover.h - y, x - cover.x, y - cover.y];
    const angle = cover.kind === "tank" ? Math.atan2(y - cover.y - cover.h / 2, x - cover.x - cover.w / 2)
      : sides.indexOf(Math.min(...sides)) * Math.PI / 2;
    const splinters = cover.prop && cover.kind === "wood";
    add(splinters ? "wood" : "metal", x + Math.cos(angle) * 0.9, y + Math.sin(angle) * 0.9,
      angle, splinters ? 1.2 : 24);
  }

  function glow(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function burst(c, e) {
    const t = e.age;
    const power = Math.max(0, 1 - t / 0.105);
    if (power > 0) {
      c.globalAlpha = Math.sqrt(power);
      glow(c, 3, 0, 16, "#ff7c20cb");
      for (let i = 0; i < 7; i++) {
        const length = (5 + 11 * Math.abs(Math.sin(e.seed * 100 + i * 3.7))) * e.size * power;
        c.save();
        c.rotate((i - 3) * 0.26);
        c.fillStyle = i === 3 ? "#fffde4" : "#ffad39";
        c.beginPath();
        c.moveTo(-1, -1.1);
        c.lineTo(length, 0);
        c.lineTo(-1, 1.1);
        c.fill();
        c.restore();
      }
      c.fillStyle = "#ffffe0";
      c.fillRect(-1, -1.2, 8 * power, 2.4);
    }
    for (let i = 0; i < 4; i++) {
      const p = (t - 0.03 * i) / 0.61;
      if (p <= 0 || p >= 1) continue;
      c.globalAlpha = 0.46 * (1 - p);
      glow(c, 3 + p * (10 + i * 5), Math.sin(i * 4 + e.seed * 9) * p * 10,
        3 + p * 9, "#e0e2d1c0");
    }
  }

  function caseTravel(e, t) {
    const travel = 1 - Math.exp(-6 * t);
    return [-travel * (5 + e.seed * 9), travel * (12 + e.seed * 8)];
  }

  function casing(c, e) {
    const t = Math.min(e.age, 0.52);
    const hop = (start, duration, height) => {
      const p = (t - start) / duration;
      return Math.max(0, 4 * p * (1 - p)) * height;
    };
    const z = hop(0, firstBounce, 7) + hop(firstBounce, 0.15, 2.1) + hop(0.44, 0.08, 0.6);
    c.translate(...caseTravel(e, t));
    c.fillStyle = "#0d1015ba";
    c.fillRect(-1.1, -0.6, 2.6, 1.3);
    c.rotate(-e.angle);
    c.translate(0, -z);
    c.rotate(t * (22 + 21 * e.seed));
    c.fillStyle = "#bd7936";
    c.fillRect(-1.25, -0.6, 2.5 * e.size, 1.2);
    c.fillStyle = "#ffe18c";
    c.fillRect(-1.25, -0.6, 2 * e.size, 0.52);
  }

  function impact(c, e) {
    const t = e.age;
    c.fillStyle = "#c3ae91";
    c.fillRect(-1.3, -1.45, 2, 2.9);
    c.fillStyle = "#110f12";
    c.fillRect(-1.3, -1, 1.7, 2);
    if (t >= 0.36) return;
    if (t < 0.11) {
      c.globalAlpha = 1 - t / 0.11;
      glow(c, 0, 0, 12, "#ffbe54ff");
    }
    for (let i = 0; i < 14; i++) {
      const p = t / (0.16 + 0.2 * Math.abs(Math.cos(i * 13 + e.seed)));
      if (p > 1) continue;
      c.save();
      c.rotate(1.43 * Math.sin(i * 8 + e.seed * 32));
      c.translate((1 - (1 - p) ** 3) * (5 + i * 1.44), 0);
      c.globalAlpha = 1 - p;
      if (i % 3 === 0) {
        c.rotate(p * 10);
        c.fillStyle = "#b3c7cf";
        c.fillRect(-1, -0.65, 2, 1.3);
      } else {
        c.fillStyle = i % 2 ? "#fff7b5" : "#ff9335";
        c.fillRect(0, -0.35, 5 * (1 - p), 0.7);
      }
      c.restore();
    }
  }

  function spray(c,e) {
    const t=e.age/e.life;
    c.fillStyle=e.kind==="powder" ? "#f4faff" : "#acdfee";
    for(let i=0;i<12;i++) {
      const speed=6+12*Math.abs(Math.sin(i*53+e.seed*7));
      const arc=4*t*(1-t);
      const y=(i%2?1:-1)*speed*(.18+t*.65)-arc*3;
      c.globalAlpha=(1-t)*.82;
      c.beginPath();
      c.ellipse(speed*t,y,(1.15-.6*t)*e.size,.6,i*.7,0,2*Math.PI);
      c.fill();
    }
    c.globalAlpha=(1-t)*.32;
    c.strokeStyle="#dffbfa";
    c.lineWidth=.6;
    c.beginPath();c.ellipse(0,0,2+t*6,3+t*9,0,0,2*Math.PI);c.stroke();
  }

  function debris(c, e) {
    const blood = e.kind === "hit";
    const t = Math.min(e.age / 0.42, 1);
    if (t < 1) {
      c.globalAlpha = 0.75 * (1 - t);
      glow(c, 6 * t, 0, 5 + 11 * t, blood ? "#b41d27cf" : "#c5ac84a8");
    }
    c.globalAlpha = Math.min(0.82, e.life - e.age);
    for (let i = 0; i < 9; i++) {
      const x = (1 - (1 - t) ** 4) * (4 + 2 * i);
      const y = Math.sin(e.seed * 37 + i * 17) * x * 0.55;
      c.fillStyle = blood ? "#73161b" : "#b59772";
      c.fillRect(x, y, blood ? 2.4 : 1, 0.9);
    }
  }

  function toss(player, x, y) {
    const angle = Math.atan2(y - player.y, x - player.x);
    act("toss", angle, 0.42);
    const distance = Math.hypot(x - player.x, y - player.y);
    add("toss", player.x, player.y, angle, 0.32 + distance / 700, distance);
  }

  function drawToss(c, e, camX, camY) {
    if (e.age < 0.11) return;
    const t = (e.age - 0.11) / (e.life - 0.11);
    const reach = Math.min(10, e.size) * (1 - t) + e.size * t;
    const x = e.x + Math.cos(e.angle) * reach, y = e.y + Math.sin(e.angle) * reach;
    if (!visible(x, y)) return;
    c.save();
    c.translate(x - camX, y - camY);
    c.fillStyle = "#00000080";
    c.fillRect(-1.4, -0.8, 2.8, 1.6);
    c.translate(0, -4 * t * (1 - t) * Math.min(20, e.size / 6));
    c.rotate(t * 18);
    c.fillStyle = "#222725";
    c.fillRect(-1.7, -1.3, 3.4, 2.6);
    c.fillStyle = "#f8d590";
    c.fillRect(-1.2, -0.9, 2.4, 1.2);
    c.restore();
  }

  function draw(c, camX, camY, width, height) {
    light.fill(0);
    for (const e of events) {
      if (e.kind === "toss") {
        drawToss(c, e, camX, camY);
        continue;
      }
      const x = e.x - camX, y = e.y - camY;
      if (x < -35 || x > width + 35 || y < -35 || y > height + 35 || !visible(e.x, e.y)) continue;
      c.save();
      c.translate(x, y);
      c.rotate(e.angle);
      c.globalAlpha = Math.min(1, (e.life - e.age) * 2);
      if (e.kind === "case") casing(c, e);
      else if (e.kind === "shot") {
        burst(c, e);
        const power = (1 - e.age / 0.12) * e.size;
        if (power > light[3]) light.set([x, y, 49 * e.size, power]);
      } else if (e.kind === "metal") impact(c, e);
      else if (e.kind==="splash" || e.kind==="powder") spray(c,e);
      else debris(c, e);
      c.restore();
    }
  }

  function act(kind, angle, duration) {
    action = { kind, angle, duration, age: 0 };
  }

  // Project the curled body onto the movement axis. The boots pass over the
  // shoulders at the midpoint, then plant ahead of the body on recovery.
  function roll(c, p) {
    const t=1-p.rollT/(p.dodge?.duration ?? .34);
    const phase=Math.PI*Math.max(0,Math.min(1,(t-.09)/.82));
    const curl=Math.sin(phase);
    c.rotate(Math.atan2(p.vy,p.vx)+Math.PI/2);
    c.translate(-1.5*curl,1.6*Math.sin(phase*2));
    c.rotate(-.55*curl);
    const boots=3*Math.cos(phase)+5*Math.sin(phase*2);
    const legs = () => {
      for (const side of [-1, 1]) operator.leg(side,boots*.58+2-3*curl,boots+side*2,side*(3+curl),side*(3.6+curl));
    };
    if (phase < Math.PI / 2) legs();

    c.save();
    c.translate(0, -2 * Math.cos(phase));
    for (const side of [-1, 1]) {
      const y = -5 + curl * 2;
      const wrist = operator.sleeve(side, side * 2, y, 0);
      operator.glove(side * 2, y, side, wrist, "fist");
    }
    c.save();
    c.scale(1-.1*curl, 1 - 0.39 * curl);
    operator.torso();
    c.restore();
    c.translate(0, -2 * Math.cos(phase * 2));
    operator.head(curl);
    c.restore();
    if (phase >= Math.PI / 2) legs();
  }

  function slide(c,p) {
    const d=p.dodge, t=1-p.rollT/d.duration;
    const extension=Math.min(1,t/.24,(1-t)/.22);
    c.save();
    c.rotate(Math.atan2(d.y,d.x)+Math.PI/2);
    c.translate(0,-1.7*extension);
    operator.leg(-1,-1.3-5.2*extension,-.85-12*extension,-3-1.7*extension,-3.6,-.2*extension);
    operator.leg(1,1.5-7.5*extension,3.6-4*extension,3+2.7*extension,3.6+4.8*extension,.8*extension);
    c.restore();

  }

  function throwPose(c, m, t, base) {
    const sweep = m.kind === "sweep", hip = m.kind === "hipThrow";
    const pull = m.kind === "pull", trip = m.kind === "trip";
    const side = m.side;
    const grip = Math.sin(Math.PI * Math.min(1, t / .9)) ** 2;
    const turn = Math.sin(Math.PI * Math.max(0, Math.min(1, (t - .23) / .65)));
    const hook = Math.sin(Math.PI * Math.min(1, t / .78)) ** 2;
    const arc = Math.sin(2 * Math.PI * Math.min(1, t / .9)) * hook;
    // Plant the support foot and sweep across the ankles or hook behind a heel.
    operator.leg(-side, 1 - 3 * grip, 4, -side * (3 + 2 * grip));
    const foot = sweep ? 1 - (m.distance - 1) * hook : trip ? 2 - m.distance * hook : 1 - 6 * grip;
    operator.leg(side, foot * .52 - 2 * hook, foot,
      side * (3 + (sweep ? 13 * arc : trip ? -6 * hook : 2 * grip)),
      side * (3 + 3 * hook), side * (sweep ? arc : trip ? -.9 * hook : 0));
    // A hip throw pivots through the target. A pull brings both hands back to the chest.
    c.translate(side * (hip ? 4 : 1) * turn, -grip * (m.distance - 10) + (pull ? 4 * turn : 0));
    c.rotate(side * (hip ? 1.55 * turn : sweep ? -.65 * arc : trip ? -.48 * turn : .22 * turn));
    const reach = Math.min(1, t / .3, (1 - t) / .4);
    const hands = -4 - reach * (sweep ? 4 : 8) + (pull ? 8 * turn : trip ? 3 * turn : 0);
    const across = side * turn * (hip ? -7 : trip ? 4 : 1);
    Object.assign(base, {
      unarmed: true, leftX: -5 + 2 * reach + across, rightX: 5 - 2 * reach + across,
      leftY: hands - side * grip * 2, rightY: hands + side * grip * 2,
    });
  }

  function pose(c, p, gun, base) {
    const melee = p.melee || (action && (action.kind === "knife" || action.kind === "kick") ? action : null);
    const motion = melee || action;
    const progress = motion ? motion.age / motion.duration : 0;
    const reach = Math.sin(Math.PI * Math.min(1, progress * 1.55)) ** 2;
    c.rotate((melee ? melee.angle : p.angle) + Math.PI / 2);
    if (p.hitT > 0) c.translate(0, 1.8 * Math.sin(p.hitT / 0.18 * Math.PI));
    if (melee?.move) return throwPose(c, melee, progress, base);
    if (melee?.kind === "kick") {
      operator.leg(-1, 2, 6);
      operator.leg(1, -4 - 5 * reach, 2 - 18 * reach);
      c.translate(0, 1.5 * reach);
    }
    if (!melee && p.shootT > 0) {
      const kick = gun.definition.kick * (p.shootT / 0.08) ** 2;
      base.y += kick;
      base.rightY += kick;
      base.leftY += kick;
      return;
    }
    if (!melee && p.reloadT > 0) return;
    if (melee?.grab) {
      const grip = Math.min(1, progress * 3, (1 - progress) * 3);
      const snap = Math.sin(Math.PI * Math.max(0, Math.min(1, (progress - 0.4) * 3)));
      const twist = melee.kind === "twist";
      c.translate(0, -grip * (melee.distance - 10));
      c.rotate(twist ? grip * snap * 0.27 : -snap * 0.12);
      Object.assign(base, {
        unarmed: twist, knife: !twist,
        leftX: -5 + grip * (twist ? 4 + snap * 3 : 1), leftY: -4 - grip * (twist ? 9 : 6),
        rightX: 6 - grip * (twist ? 3 + snap * 5 : 3 * snap),
        rightY: -3 - grip * (twist ? 7 : 1 + 4 * snap),
      });
      return;
    }
    if (p.sneaking && !p.aiming && !melee && !action && p.interactIdx < 0) {
      Object.assign(base, { x: 3, y: -4, angle: -0.95, rightX: 3, rightY: -4, leftX: -3, leftY: -8 });
      return;
    }
    if (melee || p.interactIdx >= 0 || action) {
      // Hold the weapon across the chest; free the support hand for an action.
      Object.assign(base, { x: 4, y: -4.5, angle: -1.28, rightX: 4, rightY: -4.5,
        leftX: -3, leftY: -6.5, magazine: 0, pouch: 0 });
      base.support = melee ? "fist" : "open";
      if (melee?.kind === "knife") {
        base.knife = true;
        base.rightX = 6 - 5 * reach;
        base.rightY = -4 - 8 * reach;
        base.leftX = -6;
        base.leftY = -2;
      } else if (action?.kind === "toss") {
        base.leftX = -6 + 4 * reach;
        base.leftY = 2 - 14 * reach;
      } else if (p.interactIdx >= 0) {
        base.leftY = -9 + Math.sin(p.interactT * 15) * 1.4;
      }
    }
  }

  function blade(c, pose) {
    c.save();
    c.translate(pose.rightX, pose.rightY);
    c.rotate(-0.18);
    c.fillStyle = "#191f22";
    c.fillRect(-1.8, -2, 3.6, 1);
    c.fillStyle = "#bccad1";
    c.fillRect(-0.8, -6, 1.6, 4);
    c.fillStyle = "#f3feff";
    c.fillRect(-0.6, -7, 0.6, 5);
    c.restore();
  }

  return { events, update, shoot, strike, draw, light, act, toss, roll, slide, pose, blade,
    trail(x,y,angle,wet,snow,sliding) {
      add(snow?"powder":wet?"splash":"dust",x,y,angle,wet||snow ? .31 : .44,sliding ? .8 : 1.2);
    },
    get kicking() { return action?.kind === "kick"; },
    hit(x, y, angle) { add("hit", x, y, angle, 12); },
    dust(x, y, angle) { add("dust", x, y, angle, 0.5); },
  };
};
