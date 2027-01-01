"use strict";

// One contact per call. The gait clocks, not the AI hearing timers, drive playback.
window.createPortSteps = function createPortSteps(load, playAt, resume) {
  const ready = Promise.allSettled([
    load("concreteStep", "/resources/sound/concret_step.mp3"),
    load("snowStep", "/resources/sound/snow_step.mp3"),
    load("puddleStep", "/resources/sound/water_step_2.mp3"),
    load("waterStep", "/resources/sound/water_step.mp3"),
  ]);
  // Seconds and relative gain for isolated impacts in the original walking take.
  const clips = [[.288, 1], [1.63, 1.55], [3.18, .65], [4.126, 1.05], [6.082, 1.05]];
  const puddles = [[.09, .32, .45], [.665, .32, .62], [1.955, .36, .52], [2.64, .34, .58], [4.03, .31, .54]];
  let last = -1, lastWet = -1;
  function play(x, y, gain, pan, wet, s, snow) {
    const rate = 1 + (Math.random() * 2 - 1) * s.stepPitch / 100;
    const base = gain * (.94 + Math.random() * .12);
    const opts = { pan, rate, radius: Infinity };
    if (snow && base > 0) {
      return playAt("snowStep", x, y, { ...opts, offset: .15, duration: .3, base });
    }
    let source;
    if (wet < 1 && base > 0) {
      const index = Math.floor(Math.random() * (clips.length - (last >= 0 ? 1 : 0)));
      last = last >= 0 && index >= last ? index + 1 : index;
      const [offset, level] = clips[last];
      source = playAt("concreteStep", x, y, { ...opts, offset, duration: .245,
        base: base * level * Math.sqrt(1 - wet) });
    }
    if (wet > 0 && base > 0 && s.waterStepGain) {
      const level = base * Math.sqrt(wet) * s.waterStepGain / 100;
      let splash;
      if (s.waterTake === "新版") {
        lastWet = (lastWet + 1 + Math.floor(Math.random() * (puddles.length - 1))) % puddles.length;
        const [offset, duration, scale] = puddles[lastWet];
        splash = playAt("puddleStep", x, y, { ...opts, offset, duration, base: level * scale });
      }
      source = splash || playAt("waterStep", x, y, { ...opts, offset: 0, duration: .45, base: level }) || source;
    }
    return source;
  }

  function contact(actor, player, buildings, rain, s, clear, snow = false) {
    const { x, y } = actor;
    let gain, pan = 0;
    if (actor === player) {
      const scale = player.sneaking ? 12 : player.aiming ? s.aimStepGain : player.sprinting ? s.runStepGain : 100;
      gain = s.playerStepVolume * scale / 10000;
    } else {
      const dx = x - player.x, distance = Math.hypot(dx, y - player.y);
      if (distance >= s.enemyStepRange || !s.enemyStepVolume) return;
      pan = dx / Math.max(35, distance);
      gain = s.enemyStepVolume / 100 * (1 - distance / s.enemyStepRange);
      if (!clear(player, actor)) gain *= s.blockedStepGain / 100;
    }
    const indoors = rain > 0 && s.indoorSteps && buildings?.some(b =>
      x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const wet = indoors ? 0 : Math.min(1, rain);
    play(x, y, gain, pan, wet, s, snow);
  }

  async function listen(name, s) {
    await Promise.all([ready, resume()]);
    return !!play(0, 0, s.playerStepVolume / 100, 0, name === "waterStep" ? 1 : 0, s);
  }
  return { contact, listen };
};
