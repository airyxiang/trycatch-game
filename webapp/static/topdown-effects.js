"use strict";

// Playback windows use seconds in the original files.
window.createPortEffects = function createPortEffects(load, playAt, resume, now) {
  const clips = {
    pin: ["granade_pin.mp3", 7.56, .47, 1],
    grenade: ["grenade.mp3", .235, .91, .62],
    empty: ["sfx-pack-gun_sfx/v1/gunempty/m4a/gunempty_03.m4a", 0, .48, 1],
    metal: ["bullet_metal_impact.mp3", .095, .76, .7],
    car: ["bullet_hits_the_car.mp3", .155, .52, .32, "metalVolume"],
    landing: ["parachute_landing.mp3", .37, .82, 1, "playerStepVolume"],
  };
  const metals = new Set(["container", "truck", "forklift", "car", "tank", "crane", "gate",
    "hoist", "pump", "transformer", "switchgear", "rack", "uprightRack", "lift"]);
  const hardSurfaces = new Set(["ground", "wall", "stone", "pillar", "barrier"]);
  // Per-take offsets skip leading silence. Keep the fall's delay for the landing pose.
  const variants = {
    flyby:    ["A01", "flyby",          [.04,.06,.08,.15],  90, .12],
    bodyHit:  ["A02", "vest-hit",       [0,.05,.14,.04],    360, .055],
    woodHit:  ["A04", "wood-hit",       [.04,0,.025,.02],   440, .075],
    snowHit:  ["A05", "snow-hit",       [.085,.07,.03],    1400, .09],
    bodyFall: ["A08", "body-fall",      [0,0,0],            340, .06],
    roll:     ["B01", "roll",           [0,.06,0],          240, .05],
    slide:    ["B02", "concrete-slide", [.13,.17],          240, .05],
    snowSlide:["B03", "snow-slide",     [.055,.02],         240, .05],
    kick:     ["B04", "kick",           [.01,.01,.01],      260, .05],
    bounce:   ["C02", "grenade-bounce", [0,0,.02],          360, .045],
    smokeHiss:["C05", "smoke-hiss",     [0],                360, 0],
    medkit:   ["C06", "medkit",         [.18,.45],          180, 0],
  };
  const last = {}, next = {};
  const tracks = new Map();
  // Offset, duration and relative gain for the four separate hits.
  const ricochets = [[.032, .39, 1], [.56, .28, 2.5], [1, .48, 1], [1.64, .24, .8]];
  const ready = Promise.allSettled([
    ...Object.entries(clips).map(([name, [file]]) => load(name, "/resources/sound/" + file)),
    load("ricochet", "/resources/sound/bullet_ricochet.mp3"),
    ...Object.entries(variants).flatMap(([name, [code, file, offsets]]) =>
      offsets.map((_, i) => load(name + i, "/resources/sound/oom-sfx-01/" + code + "-" + (i+1) + "_" + file + ".mp3"))),
  ]);
  let nextImpact = 0, nextRicochet = 0, lastRicochet = -1;

  function play(name, s, x = 0, y = 0, options = {}) {
    const [, offset, duration, scale, volume = name + "Volume"] = clips[name];
    const base = s[volume] / 100 * scale;
    if (!base) return;
    return playAt(name, x, y, { base, offset, duration, radius: Infinity, pan: 0, ...options });
  }

  function variant(name, s, x, y, options) {
    const offsets = variants[name][2], previous = last[name] ?? -1;
    const choices = previous < 0 ? offsets.length : offsets.length - 1;
    const i = (previous + 1 + Math.floor(Math.random() * choices)) % offsets.length;
    const source = playAt(name + i, x, y, { base: s[name + "Volume"] / 100,
      offset: offsets[i], ...options });
    if (source) last[name] = i;
    return source;
  }

  function cue(name, x, y, player, s) {
    const [, , , radius, cooldown] = variants[name];
    const dx = x - player.x;
    if (!s[name + "Volume"] || now() < next[name] || Math.hypot(dx, y - player.y) >= radius) return;
    if (variant(name, s, x, y, { radius, pan: dx / radius })) next[name] = now() + cooldown;
  }

  // A smoke cloud or treatment owns its sound until it disappears or is interrupted.
  function sync(active, tactics, player, members, s) {
    if (!active) return stop();
    function follow(owner, name, level, progress = 0) {
      const radius = variants[name][3], dx = owner.x - player.x;
      const distance = Math.hypot(dx, owner.y - player.y);
      const volume = s[name + "Volume"] / 100;
      if (distance >= radius || !volume) return;
      let track = tracks.get(owner);
      if (!track) {
        track = variant(name, s, owner.x, owner.y, { follow: true, loop: name === "smokeHiss",
          progress, seconds: name === "medkit" ? (owner === player ? s.medTime : owner.med.duration) : 0 });
        if (!track) return;
        tracks.set(owner, track);
      }
      track.update(volume * level * (1 - distance / radius) ** 2, dx / radius);
      track.active = true;
    }
    for (const cloud of tactics.clouds) follow(cloud, "smokeHiss", cloud.density);
    if (tactics.healing) follow(player, "medkit", 1, tactics.healProgress);
    for (const a of members) {
      if (a.hp > 0 && a.med.duration) follow(a, "medkit", 1, a.med.elapsed / a.med.duration);
    }
    for (const [owner, track] of tracks) {
      if (!track.active) {
        track.stop();
        tracks.delete(owner);
      } else track.active = false;
    }
  }

  function stop() {
    for (const track of tracks.values()) track.stop();
    tracks.clear();
  }

  function impact(kind, x, y, player, s) {
    if (kind === "wood") return cue("woodHit", x, y, player, s);
    if (kind === "snow") return cue("snowHit", x, y, player, s);
    if (hardSurfaces.has(kind)) {
      // A missed shot travels 682 units before reaching the ground.
      const radius = kind === "ground" ? 1400 : 440;
      const dx = x - player.x;
      if (!s.metalVolume || now() < nextRicochet || Math.hypot(dx, y - player.y) >= radius) return;
      const choices = lastRicochet < 0 ? ricochets.length : ricochets.length - 1;
      const take = (lastRicochet + 1 + Math.floor(Math.random() * choices)) % ricochets.length;
      const [offset, duration, scale] = ricochets[take];
      if (playAt("ricochet", x, y, { base: s.metalVolume / 100 * scale, offset, duration,
        radius, pan: dx / radius, rate: .95 + Math.random() * .1 })) {
        lastRicochet = take;
        nextRicochet = now() + .09;
      }
      return;
    }
    if (!metals.has(kind) || now() < nextImpact || Math.hypot(player.x - x, player.y - y) >= 440) return;
    const clip = kind === "car" || kind === "truck" ? "car" : "metal";
    if (play(clip, s, x, y, { radius: 440, pan: (x - player.x) / 440, rate: .95 + Math.random() * .1 })) {
      nextImpact = now() + .09;
    }
  }

  let preview, previewToken = 0;
  function stopPreview() {
    previewToken++;
    preview?.stop();
    preview = null;
  }

  async function listen(name, s) {
    stopPreview();
    const token = previewToken;
    await Promise.all([ready, resume()]);
    if (token !== previewToken) return false;
    if (variants[name]) {
      if (!s[name + "Volume"]) return false;
      preview = variant(name, s, 0, 0, { radius: Infinity, pan: 0 });
      return !!preview;
    }
    return !!play(name, s);
  }
  return { play, impact, listen, stopPreview, cue, sync, stop };
};
