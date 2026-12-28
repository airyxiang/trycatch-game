"use strict";

// Playback windows use seconds in the original files.
window.createPortEffects = function createPortEffects(load, playAt, resume, now) {
  const clips = {
    pin: ["granade_pin.mp3", 7.56, .47, 1],
    grenade: ["grenade.mp3", .235, .91, .62],
    empty: ["sfx-pack-gun_sfx/v1/gunempty/m4a/gunempty_03.m4a", 0, .48, 1],
    metal: ["bullet_metal_impact.mp3", .095, .76, .7],
  };
  const metals = new Set(["container", "truck", "forklift", "car", "tank", "crane", "gate",
    "hoist", "pump", "transformer", "switchgear", "rack", "uprightRack", "lift"]);
  const ready = Promise.allSettled(Object.entries(clips).map(([name, [file]]) =>
    load(name, "/resources/sound/" + file)));
  let nextImpact = 0;

  function play(name, s, x = 0, y = 0, options = {}) {
    const [, offset, duration, scale] = clips[name];
    const base = s[name + "Volume"] / 100 * scale;
    if (!base) return;
    return playAt(name, x, y, { base, offset, duration, radius: Infinity, pan: 0, ...options });
  }

  function impact(kind, x, y, player, s) {
    if (!metals.has(kind) || now() < nextImpact || Math.hypot(player.x - x, player.y - y) >= 440) return;
    if (play("metal", s, x, y, { radius: 440, pan: (x - player.x) / 440, rate: .95 + Math.random() * .1 })) {
      nextImpact = now() + .09;
    }
  }

  async function listen(name, s) {
    await Promise.all([ready, resume()]);
    return !!play(name, s);
  }
  return { play, impact, listen };
};
