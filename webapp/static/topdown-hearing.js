"use strict";

// Presentation only. The simulation has its own hearing and alert thresholds.
window.createPortHearing = function createPortHearing(settings, player, state, visible) {
  const types = {
    enemy_foot: ["footRange", "#f1f6ff"],
    enemy_gun: ["gunRange", "#ff853d"],
    enemy_spot: ["callRange", "#ffda58"],
    blast: ["blastRange", "#ff424e"],
  };
  const cues = [];
  let peak = 0, hold = 0, stepAge = Infinity;
  const angle = s => Math.atan2(s.y - player.y, s.x - player.x);
  const distance = s => Math.hypot(s.x - player.x, s.y - player.y);

  function configure(next) {
    settings = next;
    if (!settings.hearingCues) cues.length = 0;
    if (!settings.selfFootRing) stepAge = Infinity;
  }

  function hear(sound) {
    const { kind, x, y, srcId } = sound;
    if (kind === "foot") {
      if (settings.selfFootRing && player.stepping) stepAge = 0;
      return;
    }
    if (!types[kind]) {
      if (sound.src === "player" && x === player.x && y === player.y) {
        // A suppressor changes the propagation radius, not the stored volume.
        const level = kind === "gun" ? sound.radius / 440 : sound.volume;
        peak = Math.max(peak, level);
        hold = 0.18;
      }
      return;
    }
    if (!settings.hearingCues || distance(sound) > settings[types[kind][0]]) return;
    // Keep individual sources until after visibility filtering. A visible
    // patrol must not suppress another patrol behind cover on the same bearing.
    const match = srcId && cues.find(cue => cue.kind === kind && cue.srcId === srcId);
    const cue = { kind, x, y, srcId, age: 0 };
    if (match) Object.assign(match, cue);
    else cues.push(cue);
  }

  function tick(dt) {
    stepAge += dt;
    hold = Math.max(0, hold - dt);
    if (!hold) peak = Math.max(0, peak - dt * 2.5);
    for (let i = cues.length - 1; i >= 0; i--) {
      if ((cues[i].age += dt) >= settings.cueLife - 1e-9) cues.splice(i, 1);
    }
  }

  function draw(c, cx, cy, width, height) {
    const px = player.x - cx, py = player.y - cy;
    c.save();
    c.lineCap = "round";
    c.translate(px, py);
    if (settings.selfFootRing && stepAge < 0.25) {
      c.strokeStyle = "#92dbff";
      c.globalAlpha = 0.5 * (1 - stepAge / 0.25);
      c.lineWidth = 0.9;
      c.beginPath();
      c.arc(0, 0, 12 + stepAge * 75, 0, Math.PI * 2);
      c.stroke();
    }
    const half = settings.cueArc * Math.PI / 360;
    const groups = [];
    for (const cue of cues) {
      const [key, color] = types[cue.kind];
      const ratio = distance(cue) / settings[key];
      if (ratio > 1 || cue.age >= settings.cueLife) continue;
      if (cue.kind === "enemy_foot" && settings.hideVisibleFeet) {
        const source = state.enemies.find(e => e.id === cue.srcId) ?? cue;
        if (source.x >= cx && source.x <= cx + width && source.y >= cy && source.y <= cy + height &&
            visible(source.x, source.y)) continue;
      }
      const a = angle(cue);
      const match = groups.find(g => g.kind === cue.kind && Math.cos(g.a - a) >= Math.cos(2 * half));
      if (match) {
        match.age = Math.min(match.age, cue.age);
        if (ratio < match.ratio) { match.a = a; match.ratio = ratio; }
      } else groups.push({ kind: cue.kind, a, ratio, color, age: cue.age });
    }
    for (const { a, ratio, color, age } of groups) {
      const layers = ratio < 1 / 3 ? 3 : ratio < 2 / 3 ? 2 : 1;
      const fade = Math.min(1, (1 - age / settings.cueLife) * 2);
      for (let i = 0; i < layers; i++) {
        const arc = half * (1 - i * 0.13);
        c.globalAlpha = fade * (1 - ratio * 0.48) * (1 - i * 0.16);
        c.beginPath();
        c.arc(0, 0, settings.cueRadius + i * 4, a - arc, a + arc);
        c.lineWidth = 3.2;
        c.strokeStyle = "#061421b8";
        c.stroke();
        c.lineWidth = 1.65;
        c.strokeStyle = color;
        c.stroke();
      }
    }
    c.restore();
  }

  function noise() {
    const walking = !player.stepping ? 0 : player.sneaking ? 0.04 : player.aiming ? 0.1 : player.sprinting ? 0.6 : 0.3;
    return Math.max(walking, peak);
  }

  function drawMeter(c) {
    if (!settings.noiseMeter) return;
    c.save();
    c.font = "bold 11px sans-serif";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillStyle = "#c2d4df";
    c.fillText("自身噪声", 10, 156);
    const bars = Math.round(noise() * 10);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i >= bars ? "#304052" : i < 4 ? "#74dcc4" : i < 7 ? "#ffcf63" : "#ff8057";
      c.fillRect(64 + i * 21, 152, 18, 8);
    }
    c.restore();
  }

  return { configure, hear, tick, draw, drawMeter, noise, cues };
};

// Soldiers receive discrete sound events, never a live reference to the player.
window.createPortSearch = function createPortSearch(plan, clear, open, stepHearing) {
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const processed = new WeakMap();
  const priority = { gun: 4, blast: 4, enemy_gun: 2, enemy_spot: 2, foot: 1 };

  function listen(e, sounds, settings, confirmed) {
    if (!processed.has(e)) processed.set(e, new WeakSet());
    const consumed = processed.get(e);
    let best = null;
    for (const sound of sounds) {
      if (consumed.has(sound)) continue;
      consumed.add(sound);
      if (confirmed || sound.srcId === e.id || sound.kind === "enemy_foot" || sound.kind === "knife_silent") continue;
      const step = sound.kind === "foot";
      let range = Math.min(settings.hearing, step ? Math.min(sound.radius ?? Infinity, settings[sound.gait]) : sound.radius);
      const volume = step ? 1 : sound.volume;
      const d = distance(e, sound);
      if (!range || d > range) continue;
      if (step && stepHearing) range = stepHearing(e, sound, range);
      const reach = clear(e, sound) ? range : range * (1 - settings.soundBlock / 100);
      if (!reach || d > reach) continue;
      const strength = volume * (1 - d / reach);
      if (!step && strength < settings.hearThreshold / 100) continue;
      const rank = priority[sound.kind] ?? 2;
      if (!best || rank > best.rank || (rank === best.rank && strength >= best.strength)) {
        best = { x: sound.x, y: sound.y, rank, strength, kind: sound.kind };
      }
    }
    return best;
  }

  function start(e, origin, lost) {
    e.state = "alert";
    e.coverT = 0;
    e.investigateX = origin.x;
    e.investigateY = origin.y;
    e.search = { origin, lost, phase: lost ? "approach" : "listen", elapsed: 0, age: 0, checked: 0 };
  }

  function investigate(e, heard, dt) {
    if (e.lastSeen) {
      start(e, e.lastSeen, true);
      e.lastSeen = null;
    }
    const s = e.search;
    if (s) s.age += dt;
    // Do not let volleys restart the listening delay, or a weak sound
    // displace a recently confirmed sighting.
    if (heard && (!s || heard.rank > s.origin.rank ||
        (s.age >= .65 && (heard.rank >= s.origin.rank || s.age >= 2)))) {
      if (!s || distance(heard, s.origin) > 12 || s.phase === "sweep") {
        start(e, heard, false);
        if (s) e.search.phase = "approach";
      }
    }
    if (e.search) {
      e.state = "alert";
      e.aware = Math.max(e.aware, .5);
    } else if (e.state === "engage") {
      // An unseen hit has no confirmed aiming coordinates.
      e.state = "alert";
      start(e, { x: e.x, y: e.y, rank: 2 }, false);
    } else if (e.aware <= .01) e.state = "patrol";
  }

  function turn(e, angle, dt) {
    const delta = Math.atan2(Math.sin(angle - e.angle), Math.cos(angle - e.angle));
    e.angle += Math.max(-5 * dt, Math.min(5 * dt, delta));
  }

  function inspect(e, s) {
    s.phase = "inspect";
    s.elapsed = 0;
    s.facing = e.angle;
    s.path = null;
  }

  function advance(e, dt, settings, extra) {
    const s = e.search;
    s.elapsed += dt;
    // A glimpse warrants a short look, not a full pursuit and sweep.
    const glimpse = s.origin.kind === "glimpse";
    if (s.phase === "listen") {
      turn(e, Math.atan2(s.origin.y - e.y, s.origin.x - e.x), dt);
      if (s.elapsed < settings.listenTime) return e;
      s.phase = "approach";
      s.elapsed = 0;
    }
    if (s.phase === "approach" || s.phase === "sweep") {
      if (!s.path) s.path = plan.investigationPath(e, s.origin);
      while (s.path.length && distance(e, s.path[0]) <= 2) s.path.shift();
      if (s.path.length && s.elapsed < (glimpse ? Math.min(1.5, settings.travelLimit) : settings.travelLimit)) return s.path[0];
      inspect(e, s);
    }
    // Travel time never consumes the observation time at a stop.
    const duration = glimpse ? 1 : settings.inspectTime + (s.checked ? 0 : extra);
    const phase = Math.min(1, s.elapsed / duration);
    turn(e, s.facing + Math.sin(phase * 2 * Math.PI) * settings.searchArc * Math.PI / 180, dt);
    if (phase < 1) return e;

    const count = s.lost ? settings.lostStops : settings.soundStops;
    if (!glimpse && s.checked < count) {
      const offset = e.tacticSide * (s.checked + 1) * 2.4;
      for (let i = 0; i < 12; i++) {
        const a = offset + i * Math.PI / 6;
        const p = { x: s.origin.x + settings.searchRadius * Math.cos(a),
          y: s.origin.y + settings.searchRadius * Math.sin(a) };
        if (p.x < 8 || p.x > 1992 || p.y < 8 || p.y > 1992 || distance(e, p) < 16 ||
            !open(e.x, e.y, p)) continue;
        s.checked++;
        s.path = [p];
        s.phase = "sweep";
        s.elapsed = 0;
        return p;
      }
    }
    e.search = null;
    e.state = "patrol";
    e.aware = 0;
    return e;
  }

  return { listen, investigate, advance };
};
