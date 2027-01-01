"use strict";

// Local preview only. No game input, audio, inventory or simulation RNG.
window.createPortPortrait = function(section, canvas, soldier, drawActor, drawWeapon, viewWidth, makeOperator, settings) {
  const actions = {
    idle: "静止持枪", walk: "行走", run: "奔跑", shoot: "射击", reload: "换弹", swap: "换枪",
    roll: "翻滚", slide: "滑铲射击", knife: "匕首", kick: "踢击", toss: "投掷", use: "交互",
    hit: "受击", front: "向前倒地", back: "向后倒地", left: "向左倒地", right: "向右倒地",
  };
  section.insertAdjacentHTML("beforeend", `
    <label class="portrait-row">动作<select id="portrait-action">${Object.entries(actions)
      .map(([id, label]) => '<option value="' + id + '">' + label + '</option>').join("")}</select></label>
    <label class="portrait-row">武器<select id="portrait-gun">${Object.values(window.portWeaponCatalog)
      .map(def => '<option value="' + def.id + '">' + def.name + '</option>').join("")}</select></label>
    <label class="portrait-row">倍率<select id="portrait-zoom"><option>1</option><option>2</option><option>4</option><option selected>8</option></select></label>
    <div class="portrait-row"><label for="portrait-angle">朝向</label><output>0°</output></div>
    <input id="portrait-angle" type="range" min="0" max="360" value="0">
    <div class="portrait-row"><button type="button" data-play>暂停动作</button><button type="button" data-turn>自动旋转</button></div>
    <div class="portrait-hint">左右拖动画面可转向 · 收起预览返回游戏画面</div>`);
  const find = selector => section.querySelector(selector);
  const action = find("#portrait-action"), gun = find("#portrait-gun");
  gun.value = settings().primaryWeapon;
  const zoom = find("#portrait-zoom"), heading = find("#portrait-angle");
  const play = find("[data-play]"), turn = find("[data-turn]");
  const c = canvas.getContext("2d");
  let rig, time = 0, angle = 0, rotating = false, playing = true;
  let request, last, drag;

  function reset() {
    const operator = rig?.operator ?? makeOperator(c);
    operator.reset();
    const selected = window.portWeaponCatalog[gun.value];
    const secondary = selected.slot === "secondary";
    const loadout = window.createPortLoadout(() => 0, () => 0, secondary ? settings() :
      { ...settings(), primaryWeapon: selected.id });
    if (secondary) {
      loadout.select(1, {}, {});
      loadout.tick(loadout.slots[1].drawTime, {}, {});
    }
    if (action.value === "swap") loadout.select(secondary ? 0 : 1, {}, {});
    rig = { bctx: c, operator, loadout, combat: window.createPortCombat(() => 0, () => true, null, operator) };
    time = 0;
  }

  function setAngle(degrees) {
    angle = degrees === 360 ? 360 : (degrees % 360 + 360) % 360;
    heading.value = Math.round(angle);
    find("output").value = heading.value + "°";
  }

  function auto(enabled) {
    rotating = enabled;
    turn.textContent = enabled ? "停止旋转" : "自动旋转";
  }

  heading.oninput = () => { auto(false); setAngle(+heading.value); };
  canvas.onpointerdown = e => {
    auto(false);
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, angle };
  };
  canvas.onpointermove = e => {
    if (drag) setAngle(drag.angle + (e.clientX - drag.x) * 360 / canvas.clientWidth);
  };
  canvas.onlostpointercapture = () => { drag = null; };
  turn.onclick = () => auto(!rotating);
  play.onclick = () => {
    playing = !playing;
    play.textContent = playing ? "暂停动作" : "播放动作";
  };
  action.onchange = gun.onchange = () => {
    reset();
    if (!playing) play.click();
  };

  function frame(ts) {
    const dt = Math.min(0.05, (ts - (last ?? ts)) / 1000);
    last = ts;
    if (rotating) setAngle(angle + 35 * dt);
    const mode = action.value;
    const index = ["front", "right", "back", "left"].indexOf(mode);
    const duration = { knife: 0.64, kick: 0.64, toss: 0.42 }[mode];
    const step = playing ? dt : 0;
    if (mode === "swap" && time >= 1.36) reset();
    time += step;
    const { operator, combat, loadout } = rig;
    const reloadTime = loadout.active.reloadTime;
    const facing = angle * Math.PI / 180 - Math.PI / 2;
    const p = {
      x: 0, y: 0, hp: 100, angle: facing, legAngle: facing, vx: Math.cos(facing), vy: Math.sin(facing),
      stepping: mode === "walk" || mode === "run", sprinting: mode === "run",
      stridePhase: time * (mode === "run" ? 2.5 : 1.4) % 1,
      shootT: mode === "shoot" ? Math.max(0, 0.08 - time % (1 / loadout.active.rate)) : 0,
      reloadT: mode === "reload" ? Math.max(0, reloadTime - time % (reloadTime + 0.42)) : 0,
      hitT: mode === "hit" ? Math.max(0, 0.18 - time % 0.85) : 0,
      rollT: 0,
      interactIdx: mode === "use" ? 0 : -1, interactT: time,
    };
    if (mode==="roll" || mode==="slide") {
      const s=settings(), slide=mode==="slide";
      const length=slide?s.slideDuration:s.rollDuration;
      const elapsed=time%(length+.45);
      if (elapsed<length) {
        const direction=facing+(slide?Math.PI/2:0);
        window.portDodge.begin(p,{x:Math.cos(direction),y:Math.sin(direction)},slide,s);
        p.rollT=length-elapsed;
        if(slide && s.slideFire) p.shootT=Math.max(0,.08-elapsed%(1/loadout.active.rate));
      }
    }
    if (duration) {
      combat.act(mode, facing, duration);
      combat.update(time % (duration + 0.4));
    }
    if (mode === "swap") loadout.tick(step, p, {});
    operator.update(p, playing || rotating || drag ? dt : 0);
    const ratio = Math.min(2, window.devicePixelRatio);
    const width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    c.clearRect(0, 0, width, height);
    c.save();
    c.translate(width / 2, height / 2);
    const requested = width / viewWidth() * Number(zoom.value);
    const scale = Math.min(requested, height / (index >= 0 ? 50 : Math.max(34, loadout.held.muzzle * 2 - 4)));
    const hint = section.querySelector(".portrait-hint");
    const note = scale < requested ? "已缩放适应画面 · " : "";
    if (hint.dataset.note !== note) {
      hint.dataset.note = note;
      hint.textContent = note + "左右拖动画面可转向 · 收起预览返回游戏画面";
    }
    // Fit the longer rifle and the detached weapon in shallow viewports.
    const forward = index >= 0 ? 0 : 3;
    const offset = Math.min(forward, Math.max(0, loadout.held.muzzle + 1 - height / (2 * scale)));
    c.translate(-Math.cos(facing)*offset*scale,-Math.sin(facing)*offset*scale);
    c.scale(scale, scale);
    if (index >= 0) {
      const f = soldier.fall({ ...p, impactAngle: facing + index * Math.PI / 2 }, []);
      f.age = Math.min(soldier.fallTime, time % 2);
      f.operator = operator;
      f.muzzle = loadout.held.muzzle;
      f.drawWeapon = () => drawWeapon({ x: 0, y: -5.5, angle: 0 }, true, rig);
      soldier.drawFall(c, f, 0, 0);
    } else {
      c.rotate(facing + Math.PI / 2);
      c.beginPath();
      c.ellipse(0, 1, 8.3, 7.5, 0, 0, Math.PI * 2);
      c.fillStyle = "#000b143d";
      c.fill();
      c.rotate(-facing - Math.PI / 2);
      drawActor(0, 0, p, rig);
      if (p.dodge?.slide && p.shootT>.035) {
        c.save();
        c.rotate(facing);
        c.fillStyle="#ffcc68";
        c.beginPath();c.moveTo(loadout.held.muzzle,-1.4);
        c.lineTo(loadout.held.muzzle+5,0);c.lineTo(loadout.held.muzzle,1.4);c.fill();
        c.restore();
      }
    }
    c.restore();
    request = requestAnimationFrame(frame);
  }

  return visible => {
    cancelAnimationFrame(request);
    canvas.hidden = !visible;
    if (visible) {
      reset();
      last = undefined;
      request = requestAnimationFrame(frame);
    }
  };
};
