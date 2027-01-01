"use strict";

// V2 only. The simulation owns facing and position, the renderer owns gait.
window.createPortSoldier = function createPortSoldier() {
  const muzzle = 19;
  const stride = 36;
  const gait = new WeakMap();
  const ink = "#101514";
  const cloth = "#667143";
  const trim = "#b6b580";

  function update(e, dx, dy, dt) {
    let step = gait.get(e);
    if (!step) {
      step = { phase: 0, angle: e.angle, weight: 0 };
      gait.set(e, step);
    }
    const distance = Math.hypot(dx, dy);
    const walking = distance > 0.001 && !(e.knockT > 0);
    const previous = step.phase;
    if (walking) {
      step.angle = Math.atan2(dy, dx);
      step.phase = (step.phase + distance / stride) % 1;
    }
    step.weight = Math.max(0, Math.min(1, step.weight + (walking ? 1 : -1) * dt * 10));
    return walking && Math.floor(previous * 2) !== Math.floor(step.phase * 2);
  }

  function oval(c, x, y, w, h, color, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  function line(c, x, y, u, v, width, color) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.lineCap = "round";
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }

  function box(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }

  // Bake the common gear once. Local forward is up, matching the operator.
  const gear = document.createElement("canvas");
  gear.width = gear.height = 120;
  const g = gear.getContext("2d");
  g.translate(60, 60);
  g.scale(6, 6);
  oval(g, 0, 1, 6.75, 5.75, ink);
  oval(g, 0, 1, 6.1, 5.2, "#353f2d");
  box(g, -4.7, 2.5, 9.4, 5.4, ink);
  box(g, -4.1, 3, 8.2, 4.3, "#515835");
  box(g, -3.7, 3.7, 7.4, 1.2, "#858652");
  for (const y of [5, 6.3]) box(g, -4.1, y, 8.2, 0.5, "#262f20");
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    oval(g, 5.85, 0.23, 2.7, 3.34, ink, 0.25);
    oval(g, 5.8, 0.1, 2.22, 2.81, cloth, 0.25);
    oval(g, 6.15, -1.2, 1.57, 1.23, "#989b62");
    line(g, 5.9, -2.2, 7.2, -1.55, 0.51, "#d3ca8e");
    box(g, 5.1, -0.65, 2.94, 2.04, "#471f1a");
    box(g, 5.3, -0.36, 2.61, 1.35, "#c04530");
    box(g, 5.7, -0.31, 1.5, 0.42, "#f48553");
    line(g, 4.4, -2.2, 3.1, 4.2, 1.86, ink);
    line(g, 4.4, -2.2, 3.1, 4.2, 1.18, "#626548");
    box(g, 2.53, 2.4, 1.7, 0.78, trim);
    box(g, 1.73, 4.2, 1.14, 3.3, "#252e24");
    box(g, 1.86, 5.2, 0.91, 0.69, "#93926a");
    g.restore();
  }
  // Black face covering, amber goggles, helmet rim and angular camouflage.
  oval(g, 0, -1.8, 3.74, 4.18, "#111715");
  line(g, -2.48, -4.38, 2.48, -4.38, 1.45, "#402e21");
  for (const s of [-1, 1]) {
    line(g, s * 0.57, -4.68, s * 2.45, -4.37, 0.96, "#e89843");
    line(g, s * 0.95, -4.86, s * 1.92, -4.69, 0.4, "#ffe4ad");
    oval(g, s * 4.07, -0.45, 1.08, 1.98, ink);
    box(g, s * 4.51 - 0.31, -1.48, 0.62, 2.07, "#68704d");
  }
  oval(g, 0, -0.16, 4.63, 4.61, ink);
  oval(g, 0, -0.33, 4.23, 4.12, "#475031");
  oval(g, -0.25, -0.84, 3.92, 3.53, "#8d9558");
  oval(g, -1.08, -1.57, 2.64, 2.17, "#a6ac70");
  for (const [x, y, w, h] of [[-3.6, -1.9, 1.8, 1.6], [-2.9, -0.6, 2, 1.2],
    [1.2, -3.2, 1.2, 2], [2, -2, 1.6, 1.2], [0.6, 0.7, 1.7, 1.3], [-2.2, 1.6, 1.6, 1.2]]) {
    box(g, x, y, w, h, "#626e41");
  }
  line(g, -2.43, -2.67, -1.49, -3.32, 0.56, "#e2d89a");
  box(g, -1.05, -4.42, 2.1, 1.43, "#273024");
  box(g, -0.7, -4.3, 1.4, 0.47, trim);
  box(g, -1.55, 2.39, 3.1, 0.9, "#343a27");

  function legs(c, step, angle, landing) {
    const weight = step?.weight ?? 0;
    const delta = (step?.angle ?? angle) - angle;
    c.save();
    c.rotate(angle + Math.PI / 2 + weight * Math.atan2(Math.sin(delta), Math.cos(delta)));
    for (const s of [-1, 1]) {
      const phase = ((step?.phase ?? 0) + (s > 0 ? 0.5 : 0)) % 1;
      const swing = Math.max(0, phase * 2 - 1);
      const lift = Math.sin(Math.PI * swing) * weight;
      const travel = phase < 0.5 ? stride * (phase - 0.25) : stride * 0.25 * Math.cos(Math.PI * swing);
      const bend = landing?.bend ?? 0;
      const foot = s * 3.3 * (1 - weight) + travel * weight - 3*(landing?.brace ?? 0);
      const x = s * (3.54 + 0.85 * weight + lift + 2.2*bend);
      const knee = foot * 0.55 - 1.8 * lift - 5*bend;
      line(c, s * 2, 1, x, foot, 4.35, ink);
      line(c, s * 2, 1, x, foot, 3.4, cloth);
      oval(c, x, knee, 1.85, 2.05, "#303729");
      line(c, x - 1, knee - 1.2, x + 0.7, knee - 1.2, 0.56, trim);
      oval(c, x, foot - 0.12, 2.1, 3.25, ink);
      oval(c, x, foot - 0.35, 1.67, 2.6, "#534c34");
      line(c, x - 0.8, foot - 1.94, x + 0.84, foot - 1.94, 0.68, "#b9ae84");
      box(c, x - 1.5, foot, 3, 0.67, "#24251d");
      box(c, x - 1.14, foot + 1.28, 2.28, 0.52, "#968a61");
    }
    c.restore();
  }

  function arm(c, s, hand, bob, reach=0) {
    const elbow = s * (s < 0 ? 6.2 : 7.2);
    const y = (s < 0 ? -7 : -4.8) + bob;
    for (const [width, color] of [[4.4, ink], [3.37, cloth], [1.58, "#89945b"]]) {
      line(c, s * 5.6, 0, elbow, y, width, color);
      line(c, elbow, y, s * 0.8 + (s<0?-4.8:2.4)*reach, hand, width, color);
    }
    oval(c, elbow, y, 1.9, 1.72, "#37402e");
    line(c, elbow - 0.95, y - 0.82, elbow + 0.94, y - 0.82, 0.5, trim);
  }

  function rifle(c, recoil, held = true, gun) {
    c.save();
    c.translate(0, recoil);
    box(c, -0.73, -muzzle, 1.46, 13, ink);
    box(c, -0.96, -muzzle, 1.92, 1.9, "#17191b");
    box(c, -0.58, -muzzle, 1.16, 0.48, "#a0a8a3");
    box(c, -0.44, -17.1, 0.41, 2.3, "#70797b");
    box(c, -1.3, -15.4, 2.6, 10.7, "#101517");
    box(c, -0.96, -15.05, 1.92, 9.8, "#454d50");
    for (let y = -14.8; y < -11.8; y += 0.9) box(c, -1, y, 2, 0.46, ink);
    box(c, -1.37, -10.2, 2.74, 3.12, "#161a1a");
    box(c, -0.82, -9.83, 1.64, 1.95, "#687170");
    box(c, -0.85, -10.25, 1.7, 0.49, "#f19f53");
    if (gun) {
      const ak = gun.definition.id === "AKM";
      if (ak) {
        box(c, -1.5, -16, 3, 4.4, "#81422b");
        box(c, -.9, -15.8, .75, 4.1, "#daa05b");
        box(c, -.67, -22, 1.34, 4, ink);
      }
      if (!gun.fitted.Sight) box(c, -1.1, -10.25, 2.2, 2.6, "#384348");
      if (gun.fitted.Side) box(c, 1.1, -14.6, 1, 1.5, "#fe594f");
      if (gun.silenced) box(c, -1.28, -gun.muzzle, 2.56, 6, "#161d22");
      if (gun.fitted.Muzzle === "COMPENSATOR") box(c, -1, -gun.muzzle, 2, 1.7, "#8b9392");
    }
    if (!held) {
      box(c, -0.85, -5.5, 1.7, 3.2, ink);
      box(c, -1.27, -3.2, 2.54, 1.32, "#343834");
      box(c, -2.4, -8.6, 1.6, 2.7, "#252925");
    }
    if (held) for (const [x, y] of [[-1, -11.4], [1.35, -6.66]]) {
      oval(c, x, y, 1.68, 1.48, ink);
      oval(c, x, y - 0.13, 1.22, 1, "#424639");
      line(c, x - 0.76, y - 0.52, x + 0.63, y - 0.52, 0.51, "#a2a18a");
    }
    c.restore();
  }

  const accents = { assault: "#ff983c", heavy: "#71c6ff", sniper: "#e09dff" };

  function insignia(c, role) {
    const color = accents[role];
    if (!color) return;
    c.save();
    c.translate(-15, -muzzle - 3.5);
    oval(c, 0, 0, 5.3, 5.3, "#09111bef");
    if (role === "assault") {
      for (const y of [-3, 0.3]) {
        line(c, -2.7, y + 2, 0, y, 1.45, color);
        line(c, 0, y, 2.7, y + 2, 1.45, color);
      }
    } else if (role === "heavy") {
      box(c, -3, -3, 6, 4.5, color);
      line(c, -2.3, 1.4, 0, 3.3, 1.5, color);
      line(c, 2.3, 1.4, 0, 3.3, 1.5, color);
      box(c, -0.5, -2.2, 1, 4, ink);
    } else {
      oval(c, 0, 0, 3.3, 3.3, color);
      oval(c, 0, 0, 2.2, 2.2, ink);
      line(c, -4, 0, 4, 0, 0.95, color);
      line(c, 0, -4, 0, 4, 0.95, color);
    }
    c.restore();
  }

  function helmet(c, role, color) {
    if (color) {
      oval(c, 0, 0, 4.5, 4.2, "#0c1c29");
      oval(c, -.3, -.3, 3.9, 3.5, "#385065");
      box(c, -2.9, -2.8, 5.8, 1.2, color);
      box(c, -2.4, .2, 4.8, 1.7, "#1a2d3a");
      box(c, -4.8, -.7, 1.4, 3, "#101b21");
      return;
    }
    if (role === "heavy") {
      oval(c, 0, 0, 4.65, 4.4, "#263748");
      oval(c, -0.55, -0.4, 3.65, 3.4, "#536c81");
      box(c, -3.2, -2.5, 6.4, 1.2, accents.heavy);
    } else if (role === "assault") {
      box(c, -1, -3.6, 2, 6.8, accents.assault);
    } else if (role === "sniper") {
      oval(c, 0, 0, 4.1, 4.25, "#3d354b");
      for (const x of [-2, 0, 2]) line(c, x, 1.4, x - 0.8, 4.2, 1.6, "#615674");
      box(c, -2.3, -2.8, 4.6, 1.1, accents.sniper);
    }
  }

  // Short highlights on the crown and shoulder caps, in the actor's local pose.
  function rim(c, color, shoulder, radius, headY, shoulderY) {
    c.lineCap = "round";
    c.strokeStyle = color;
    c.lineWidth = .65;
    c.beginPath();
    c.arc(0, headY, 4.1, Math.PI * 1.05, Math.PI * 1.44);
    c.stroke();
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(side * shoulder, shoulderY, radius, radius * 1.22, 0,
        Math.PI * (side < 0 ? 1.01 : 1.5), Math.PI * (side < 0 ? 1.39 : 1.81));
      c.stroke();
    }
  }

  // Feet follow travel while the weapon stays on the target during a slide.
  function entryPose(c, motion, t, bend, front) {
    const slide = motion.slide;
    c.save();
    c.rotate(motion.angle + Math.PI/2);
    const pitch = Math.sin(2*Math.PI*t);
    for (const side of [-1,1]) {
      const knee = side*(slide && side<0 ? 7 : 4);
      const boot = slide ? (side<0 ? -7 : -16) : 9*pitch;
      const y = slide ? -8 : 5*pitch;
      const x = side*(slide ? 3 : 5);
      for (const [width,color] of [[5,ink],[3.8,cloth]]) {
        line(c,side*2,1,knee,y*bend,width,color);
        line(c,knee,y*bend,x,boot*bend,width-.6,color);
      }
      oval(c,knee,y*bend,2.3,2.1,"#343e35");
      oval(c,x,boot*bend,2,2.9,"#181c17",side*.22);
    }
    if (!slide && front) {
      oval(c,0,0,6,4.4,ink);
      oval(c,0,-.6,5,3.7,"#50583a");
      box(c,-4,-1,8,1,trim);
    }
    c.restore();
  }

  function draw(c, e, x, y, player, step = gait.get(e)) {
    const role = e.profile?.role;
    const bob = step ? Math.sin(step.phase * 4 * Math.PI) * 0.35 * step.weight : 0;
    const recoil = 1.48 * (e.shootT / 0.08) ** 2;
    c.save();
    c.translate(x, y);
    insignia(c, role);
    oval(c, 0, 2, 8.65, 6.5, "#0d12134d");
    const motion = e.entry;
    const t = motion ? 1-motion.rollT/motion.duration : 0;
    const bend = Math.min(1, Math.sin(t*Math.PI)*1.6);
    const tuck = motion && !motion.slide ? bend : 0;
    const front = tuck && t>.29 && t<.71;
    if (!motion) legs(c, step, e.angle, e.landing);
    else {
      if (!front) entryPose(c,motion,t,bend,false);
      c.rotate(motion.angle+Math.PI/2);
      c.translate(0,motion.slide ? bend*3 : -Math.sin(t*2*Math.PI)*3);
      c.scale(1-.1*tuck,1-(motion.slide ? .18*bend : .46*tuck));
      c.rotate(-motion.angle-Math.PI/2);
    }
    c.rotate(e.angle + Math.PI / 2 + .36*tuck);
    const reach=e.smokeThrow ? Math.sin(Math.PI*e.smokeThrow.left/.45) : e.landing?.reach ?? 0;
    if (e.landing) {
      c.translate(0,-2*e.landing.bend);
      c.scale(1,1-.19*e.landing.bend);
    }
    if (e.color && e.sneaking) c.scale(.94, .84);
    if (e.color && e.reload > 0) c.rotate(-.55 * Math.sin(Math.PI * e.reload / 1.25));
    const grip = player?.melee?.grab && player.melee.target === e ? player.melee : null;
    const twist = grip?.kind === "twist";
    const snap = grip ? ease(grip.age / grip.duration, grip.move ? .18 : .4, grip.move ? .45 : .57) : 0;
    if (grip) {
      c.translate(0, 1.5 * snap);
      c.rotate(grip.move ? grip.side * snap * .42 : twist ? snap * 0.48 : -snap * 0.23);
    } else if (e.stagger > 0) {
      const t = 1.2 - e.stagger;
      c.translate(0, Math.sin(Math.min(1, t / 0.34) * Math.PI) * 3);
      c.rotate(Math.sin(t * 15) * 0.48 * e.stagger / 1.2);
    }
    const dressing = e.med?.duration > 0 || e.aid?.treating;
    const wrap = dressing ? Math.sin((e.aid?.elapsed ?? e.med.elapsed) * 10) : 0;
    if (dressing) {
      c.scale(1, .86);
      c.save();
      c.rotate(1.25);
      rifle(c, 6, false, e.weapon);
      c.restore();
    }
    arm(c, -1, dressing ? -7 : -11.4 + recoil + 9.8*reach, bob, reach);
    arm(c, 1, dressing ? -7 + wrap : -6.66 + recoil, bob, reach);
    c.drawImage(gear, -10, -10 + bob, 20, 20);
    if (e.color) {
      for (const side of [-1, 1]) {
        oval(c, 6 * side, 0, 2.5, 3.1, "#273849");
        box(c, 6 * side - 1.9, -.5, 3.8, 1.5, e.color);
      }
      box(c, -4.4, 2.1, 8.8, 5.5, "#182b39");
      box(c, -3.7, 3, 7.4, 3.8, "#445c6b");
      box(c, -2.3, 4.5, 4.6, .8, e.color);
      if (e.support) line(c, 3, 5, 4, 10, .7, "#18242a");
    }
    c.save();
    if (twist) c.rotate(snap * 0.82);
    helmet(c, role, e.color);
    c.restore();
    if (role === "heavy") {
      for (const side of [-1, 1]) {
        oval(c, side * 6.8, 0, 3.1, 4.4, "#263748");
        oval(c, side * 6.8, -0.5, 2.5, 3.5, "#516579");
        box(c, side * 6.8 - 1.8, -2, 3.6, 1, accents.heavy);
      }
    }
    const heavy = role === "heavy";
    rim(c, e.color ? "#bceaffb8" : "#ffda9ec4", heavy ? 6.8 : 5.9, heavy ? 2.8 : 2.3, -.25, bob);
    if (dressing) {
      line(c, -6, -7, -.5, -7, 3, cloth);
      line(c, -4, -7, -2, -7, 3.5, "#e1eee4");
      line(c, 7, -5, -3 + wrap, -7 + wrap, 2.8, cloth);
      oval(c, -3 + wrap, -7 + wrap, 1.6, 1.2, "#354438");
    } else if (reach) {
      c.save();
      c.translate(2.4*reach,-6.66);
      c.rotate(.76*reach);
      rifle(c,6.66,false,e.weapon);
      c.restore();
      oval(c,-1-4.6*reach,-11.4+9.8*reach,1.65,1.8,"#30372b");
      oval(c,1.35+2.4*reach,-6.66,1.65,1.8,"#30372b");
    } else if (tuck) {
      c.save();
      c.translate(0,-5);
      c.rotate(1.25*tuck);
      rifle(c,5+4*tuck,true,e.weapon);
      c.restore();
      if (front) {
        c.rotate(-e.angle-Math.PI/2-.36*tuck);
        entryPose(c,motion,t,bend,true);
      }
    } else rifle(c, recoil, true, e.weapon);
    if (role === "sniper" && !tuck) {
      box(c, -1.1, -11 + recoil, 2.2, 4, "#1c1924");
      box(c, -1, -11 + recoil, 2, 1, accents.sniper);
      const distance = Math.hypot(player.x - e.x, player.y - e.y);
      if (e.aimProgress > 0 && distance > muzzle) {
        c.save();
        c.globalAlpha = 0.3 + 0.7 * e.aimProgress;
        line(c, 0, -muzzle, 0, -distance, 0.6 + e.aimProgress, accents.sniper);
        oval(c, 0, -muzzle, 1 + 2 * e.aimProgress, 1 + 2 * e.aimProgress, "#ffedff");
        c.restore();
      }
    }
    if (e.hitT > 0) oval(c, 0, 0, 8, 6, "rgba(255,89,64," + 0.36 * e.hitT / 0.16 + ")");
    c.restore();
    if (e.flashT > 0) {
      c.save();
      c.translate(x, y - 12);
      c.globalAlpha = Math.min(1, e.flashT * 5);
      c.rotate(e.flashT * 3);
      for (let i = 0; i < 3; i++) {
        line(c, 0, -5, 0, -1, 1.4, "#ffed91");
        line(c, -1.5, -3, 1.5, -3, 1, "#fffbd3");
        c.rotate(2 * Math.PI / 3);
      }
      c.restore();
    }
  }

  const fallTime = 0.65;
  const quarter = Math.PI / 2;
  function ease(t, from, to) {
    const v = Math.max(0, Math.min(1, (t - from) / (to - from)));
    return v * v * (3 - 2 * v);
  }

  function fall(e, covers, impact = e.impactAngle ?? e.angle + Math.PI) {
    const index = (Math.round((impact - e.angle) / quarter) % 4 + 4) % 4;
    const turn = [0, quarter, Math.PI, -quarter][index];
    // Use position for variation without advancing the simulation's random stream.
    const variation = Math.sin(e.x * 12.31 + e.y * 3.27);
    const axis = e.angle + turn;
    const lateral = Math.cos(axis) * e.vy - Math.sin(axis) * e.vx;
    const tilt = variation * 0.14 + Math.max(-0.23, Math.min(0.23, lateral * 0.006));
    const side = index === 1 ? 1 : index === 3 ? -1 : 0;
    const walls = covers.filter(b => e.x + 32 > b.x && e.x - 32 < b.x + b.w &&
      e.y + 32 > b.y && e.y - 32 < b.y + b.h)
      .map(b => ({ x: b.x - e.x, y: b.y - e.y, w: b.w, h: b.h }));
    // Deflect along the nearest wall in a narrow aisle instead of folding
    // the upper body through the container. Only the artwork moves.
    let angle = axis + quarter + tilt;
    let shiftX = 0, shiftY = 0;
    let gunSide = side || (variation < 0 ? -1 : 1);
    for (const wall of walls) {
      const x = Math.max(wall.x, Math.min(0, wall.x + wall.w));
      const y = Math.max(wall.y, Math.min(0, wall.y + wall.h));
      const gap = Math.hypot(x, y);
      if (!gap || gap >= 22) continue;
      const nx = x / gap, ny = y / gap;
      const along = nx * Math.sin(angle) - ny * Math.cos(angle);
      if (gap < 20 && Math.abs(along) > 0.34) {
        const tangent = Math.atan2(ny, nx);
        angle = tangent + Math.round((angle - tangent) / Math.PI) * Math.PI;
      }
      const across = nx * Math.cos(angle) + ny * Math.sin(angle);
      const push = Math.max(0, 22 - 6 * Math.abs(across) - gap);
      shiftX -= nx * push;
      shiftY -= ny * push;
      if (Math.abs(across) > 0.5) gunSide = -Math.sign(across);
    }
    const relative = e.angle + quarter - angle;
    return {
      weapon: e.weapon, role: e.profile?.role, color: e.color, age: 0, direction: ["front", "right", "back", "left"][index], side,
      angle, facing: Math.atan2(Math.sin(relative), Math.cos(relative)), variation, walls,
      gunSide, shiftX, shiftY,
      stride: gait.get(e), recoil: 1.48 * (e.shootT / 0.08) ** 2,
    };
  }

  function limb(c, a, joint, end, width, color) {
    for (const [w, shade] of [[width, ink], [width - 0.85, color]]) {
      line(c, ...a, ...joint, w, shade);
      line(c, ...joint, ...end, w, shade);
    }
    oval(c, ...joint, width * 0.43, width * 0.4, "#414932");
    line(c, joint[0] - 0.8, joint[1] - 0.65, joint[0] + 0.6, joint[1] - 0.65, 0.46, trim);
  }

  function fallenGear(c, f, spread) {
    const back = f.direction === "back";
    const side = f.side;
    const width = side ? 3.65 : 5.2;
    // Foreshorten the torso as the shoulder and hip move apart.
    c.save();
    c.scale(1, 0.52 + spread * 0.48);
    oval(c, 0, -3.2, width + 0.65, 7.1, ink);
    oval(c, 0, -3.3, width, 6.55, cloth);
    box(c, -width, 0.4, width * 2, 1.68, "#22291d");
    const w = width - 0.61;
    box(c, -w, -8.6, w * 2, 8.35, "#20281d");
    if (back) {
      for (const s of [-1, 1]) {
        line(c, s * 3.4, -8.6, s * 2.5, -5.5, 1.25, "#89885e");
        box(c, s * 2 - 1.45, -4.6, 2.9, 3.65, "#5f6342");
        box(c, s * 2 - 1.45, -4.25, 2.9, 0.78, trim);
      }
    } else {
      const x = side * 1.65 - w + 0.45;
      box(c, x, -8.08, w * 2 - 0.9, 7.12, "#565e38");
      box(c, x, -7.6, w * 2 - 0.9, 1.93, "#878a55");
      for (const y of [-5.6, -3.5]) box(c, x, y, w * 2 - 0.9, 0.63, "#282e21");
      for (const s of [-1, 1]) box(c, side * 1.65 + s * w * 0.56 - 0.5, -8, 1, 7, "#303523");
    }
    c.restore();

    c.save();
    c.translate(side * 0.64, -2 - 10.45 * spread);
    c.rotate(0.21 * f.variation + side * 0.42);
    oval(c, 0, 0, 4.16, 4.42, ink);
    oval(c, 0, -0.3, 3.72, 3.88, "#7c854d");
    oval(c, -0.83, -1.38, 2.55, 2.1, "#9ca464");
    box(c, -2.63, -2.16, 2.1, 1.4, "#616e3f");
    box(c, 0.72, -1.1, 2.46, 1.46, "#59653c");
    helmet(c, f.role, f.color);
    if (back || side) {
      oval(c, -side * 1.52, 1.5, side ? 2.1 : 3.42, 2.93, "#151b18");
      line(c, -2.31 - side, 0.35, 2.31 - side, 0.35, 1.28, "#2b2317");
      line(c, -2.05 - side, 0.15, 2.05 - side, 0.15, 0.65, "#e79e49");
    } else box(c, -1.57, 1.89, 3.14, 1.06, "#39412a");
    c.restore();
  }

  function paintFall(c, f) {
    const t = f.age;
    const spread = ease(t, 0.09, 0.45);
    const release = ease(t, 0.11, 0.36);
    const ground = ease(t, 0.21, 0.44);
    const bounce = f.duration ? 0 : Math.sin(Math.PI * ease(t, 0.43, 0.56));
    const slide = f.duration ? 0 : ease(t, 0.39, fallTime);
    const v = f.variation;
    const side = f.side;
    const hero = f.operator;
    // Limit the fallen sprite to the ground outside nearby containers.
    for (const wall of f.walls) {
      c.beginPath();
      c.rect(-44, -44, 88, 88);
      c.rect(wall.x, wall.y, wall.w, wall.h);
      c.clip("evenodd");
    }
    c.translate(f.shiftX * spread, f.shiftY * spread);
    c.rotate(f.angle);
    c.save();
    c.translate(0, -ease(t, 0, 0.11) * 1.6 - slide * (1.6 + v));
    oval(c, 0, 0, 8.2 - Math.abs(side) * 2, 6 + 11 * spread, "#0a11155e");
    c.translate(0, -bounce * 1.1);
    const fold = Math.sin(Math.PI * spread);
    // Interpolate joint positions from rifle stance into the ground plane.
    const cos = Math.cos(f.facing), sin = Math.sin(f.facing);
    function joint(x, y, u, v, k) {
      return [(x * cos - y * sin) * (1 - k) + u * k, (x * sin + y * cos) * (1 - k) + v * k];
    }
    if (!hero && t < 0.09) {
      legs(c, f.stride, f.facing - quarter);
    } else {
      for (const s of [-1, 1]) {
        const bend = side ? -side * (s === side ? 7 : 3.6) : s * (3.7 + v * s);
        const foot = joint(s * 3.5, s * 3.3, s * (side ? 2.3 : 5 + v) + side * 2,
          15 + s * v - (s === side ? 4 : 0), spread);
        const knee = joint(s * 3.2, 1, bend, 8, spread);
        knee[0] += s * fold * 2;
        if (hero) {
          hero.leg(s, knee[1], foot[1], foot[0], knee[0], (side || s) * 2.34 * spread);
          continue;
        }
        limb(c, [s * 2, 1], knee, foot, 4.25, "#616e44");
        line(c, ...foot, foot[0] + (side || s) * 1.7, foot[1] + 1.6, 3.66, ink);
        line(c, ...foot, foot[0] + (side || s) * 1.42, foot[1] + 1.3, 2.28, "#534b37");
      }
    }
    for (const s of [-1, 1]) {
      const shoulder = joint(s * 5.6, 0, s * (side ? 2.6 : 5), -7, spread);
      const elbow = joint(s * 6.6, s < 0 ? -7 : -4.8, side ? -side * (s === side ? 6 : 9) : s * 10,
        -5 + s * v * 2, release);
      const hand = joint(s * 0.8, (s < 0 ? -11.4 : -6.66) + f.recoil,
        side ? -side * (s === side ? 9 : 12) : s * (9.5 + v * s * 2),
        -7 + ground * (f.direction === "front" ? -4 + s * 2 : 6 + s * 3), release);
      if (hero) {
        const wrist = hero.arm(s, ...shoulder, ...elbow, ...hand);
        hero.glove(...hand, s, wrist, release > 0.35 ? "open" : "grip");
        continue;
      }
      limb(c, shoulder, elbow, hand, 3.75, cloth);
      oval(c, ...hand, 1.8, 1.98, "#232921");
      line(c, shoulder[0] - 1, shoulder[1], shoulder[0] + 1, shoulder[1], 1.5, "#be442f");
    }
    if (hero) {
      hero.fallenGear(f, spread, bounce);
    } else if (spread < 0.24) {
      c.save();
      c.translate(0, -12 * spread);
      c.rotate(f.facing + side * 0.24 * spread);
      c.drawImage(gear, -10, -10, 20, 20);
      helmet(c, f.role, f.color);
      c.restore();
    } else {
      fallenGear(c, f, spread);
    }
    c.restore();

    // A living soldier keeps the rifle slung against the torso while getting up.
    if (f.duration) {
      c.translate(f.gunSide * 4 * spread, 4 * spread);
      c.rotate(f.facing * (1 - spread) + f.gunSide * .32 * spread);
      rifle(c, 0, t < .15, f.weapon);
      return;
    }
    if (f.weapon) return; // The recoverable gun is drawn by the loot layer.
    // The rifle pivots about its centre, then slides to a stop separately.
    const fly = ease(t, 0.12, 0.48);
    const spin = ease(t, 0.12, 0.6);
    const center = hero ? (f.muzzle + 4) / 2 : 10;
    const initial = center - f.recoil;
    const gx = Math.sin(f.facing) * initial * (1 - fly) + f.gunSide * (15.4 * fly + 2 * slide);
    const gy = -Math.cos(f.facing) * initial * (1 - fly) - (4 + 4 * v) * fly
      - 1.6 * ease(t, 0, 0.11) * (1 - fly);
    c.translate(gx, gy);
    c.rotate(f.facing * (1 - spin) + (0.26 + 0.37 * v) * f.gunSide * spin);
    if (ground) oval(c, 0, 0, 2.2, center - 0.2, "#11171955");
    c.translate(0, center - Math.sin(Math.PI * fly) * 2 - bounce);
    if (hero) f.drawWeapon();
    else rifle(c, 0, t < 0.15);
  }

  function drawFall(c, f, x, y) {
    c.save();
    c.translate(x, y);
    if (f.operator || f.age < fallTime) {
      paintFall(c, f);
    } else {
      // Cache the settled pose until the existing body lifetime expires.
      if (!f.sprite) {
        const sprite = document.createElement("canvas");
        sprite.width = sprite.height = 264;
        const ctx = sprite.getContext("2d");
        ctx.translate(132, 132);
        ctx.scale(3, 3);
        paintFall(ctx, f);
        f.sprite = sprite;
      }
      c.drawImage(f.sprite, -44, -44, 88, 88);
    }
    c.restore();
  }

  function drawCasualty(c,a,x,y) {
    const f = a.down?.fall ?? a.risePose;
    if (!a.down) f.age = fallTime * a.rising / .55;
    c.save();
    c.translate(x,y);
    if (a.down && f.age >= fallTime) {
      const breath = Math.sin(a.down.age * 3.5);
      c.rotate(.035 * breath);
      c.scale(1,1 + .035 * breath);
    }
    drawFall(c,f,0,0);
    c.restore();
  }

  return { draw, rim, update, muzzle, fall, drawFall, drawCasualty, fallTime };
};
