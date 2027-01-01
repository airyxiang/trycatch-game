/* eslint-disable no-magic-numbers */
(() => {
  "use strict";

  const HUD = document.getElementById("hud");
  const canvas = document.getElementById("game");
  const minimapCanvas = document.getElementById("minimap");
  const statusUiCanvas = document.getElementById("status-ui");
  const optPlayerNoise = document.getElementById("opt-player-noise");
  const statusLines = document.getElementById("status-lines");
  const objectiveLines = document.getElementById("objective-lines");
  canvas.tabIndex = 0;


  const miniCtx = minimapCanvas.getContext("2d");
  miniCtx.imageSmoothingEnabled = false;

  const statusUiCtx = statusUiCanvas ? statusUiCanvas.getContext("2d") : null;
  if (statusUiCtx) statusUiCtx.imageSmoothingEnabled = false;

  const debug = window.createPortDebug?.();
  const deployment = window.portDeployment?.snapshot(window.operationMap);
  const resultActions = window.portDeployment && document.body && document.getElementById("result-actions");
  // The legacy route has fixed settings and never mounts the debug controls.
  let tuning = debug?.settings ?? {
    near: 280, far: 520, fov: 140, clear: 24, fog: true,
    sight: 380, hearing: 340, hp: 60, damage: 14, spread: 6.5, rate: 2,
    limit: 8, interval: 4,
  };
  let [BASE_W, BASE_H] = debug?.dimensions() ?? [480, 270];
  const SCALE = 3;
  const scene = window.createPortScene?.(canvas, BASE_W, BASE_H, SCALE);
  const ctx = scene ? null : canvas.getContext("2d");
  if (ctx) {
    canvas.width = BASE_W * SCALE;
    canvas.height = BASE_H * SCALE;
    ctx.imageSmoothingEnabled = false;
  }
  const INTERNAL_RENDER_SCALE = scene ? SCALE : 2;

  const buffer = document.createElement("canvas");
  buffer.width = BASE_W * INTERNAL_RENDER_SCALE;
  buffer.height = BASE_H * INTERNAL_RENDER_SCALE;
  const bctx = buffer.getContext("2d");
  bctx.imageSmoothingEnabled = false;
  bctx.scale(INTERNAL_RENDER_SCALE, INTERNAL_RENDER_SCALE);

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = BASE_W * INTERNAL_RENDER_SCALE;
  maskCanvas.height = BASE_H * INTERNAL_RENDER_SCALE;
  const mctx = maskCanvas.getContext("2d");
  mctx.imageSmoothingEnabled = false;
  mctx.scale(INTERNAL_RENDER_SCALE, INTERNAL_RENDER_SCALE);

  function createAudioSystem() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return {
        ensure: () => Promise.resolve(),
        setListener: () => {},
        playAt: () => {},
      };
    }

    const ctxAudio = debug ? new AudioCtx({ latencyHint: "interactive" }) : new AudioCtx();
    const master = ctxAudio.createGain();
    master.gain.value = 0.32;
    master.connect(ctxAudio.destination);

    const buffers = new Map();
    let loading = null;
    let listenerX = 0;
    let listenerY = 0;

    async function fetchDecode(url) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to load audio: ${url}`);
      const arr = await res.arrayBuffer();
      return ctxAudio.decodeAudioData(arr);
    }

    async function loadBuffer(name, url) {
      const buf = await fetchDecode(url);
      buffers.set(name, buf);
    }

    async function loadBuffers(name, urls) {
      const list = [];
      for (let i = 0; i < urls.length; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        const buf = await fetchDecode(urls[i]);
        list.push(buf);
      }
      buffers.set(name, list);
    }

    function ensure() {
      if (ctxAudio.state === "suspended") {
        return ctxAudio.resume().then(() => ensure());
      }
      return preload();
    }

    function weaponBuffers() {
      if (debug) {
        const snake = "/resources/sound/Snake's SECOND Authentic Gun Sounds";
        const cyber = "/resources/sound/sfx-pack-gun_sfx/v1/shellcasings/wav";
        return [
          loadBuffer("pistol", "/resources/sound/sfx-pack-gun_sfx/v1/gunshot/m4a/gunshot_06.m4a"),
          loadBuffer("smg", "/resources/sound/Snake's Authentic Gun Sounds/Full Sound/5.56/MP3/556 Single MP3.mp3"),
          loadBuffer("silencedSmg", "/resources/sound/silenced_submachine_gun.mp3"),
          loadBuffer("pistolOut", snake + "/& More/Pistol/WAV/9mm Pistol Reload 1.wav"),
          loadBuffer("pistolIn", snake + "/& More/Pistol/WAV/9mm Pistol Reload 2.wav"),
          loadBuffer("smgReload", "/resources/sound/sfx-pack-gun_sfx/v1/reload/wav/reload_03.wav"),
          loadBuffer("enemy", "/resources/sound/Snake's Authentic Gun Sounds/Full Sound/7.62x39/MP3/762x39 Single MP3.mp3")
            .then(() => buffers.set("akm", buffers.get("enemy"))),
          ...shellClips.map(clip => loadBuffer(clip.name, cyber + "/" + clip.name + ".wav")),
        ];
      }
      return [
        loadBuffer("fire", "/resources/sound/fire.mp3"),
        loadBuffers("shell", [
          "/resources/sound/FO_FX_PISTOL_SHELL_DROPa.wav",
          "/resources/sound/FO_FX_PISTOL_SHELL_DROPb.wav",
          "/resources/sound/FO_FX_PISTOL_SHELL_DROPc.wav",
          "/resources/sound/FO_FX_PISTOL_SHELL_DROPd.wav",
          "/resources/sound/FO_FX_PISTOL_SHELL_DROPe.wav",
          "/resources/sound/FO_FX_PISTOL_SHELL_DROPf.wav",
        ]),
      ];
    }

    function preload() {
      if (loading) return loading;
      loading = Promise.all([...weaponBuffers(), loadBuffer("load", "/resources/sound/load.mp3")]).catch(() => {
        // Don't crash the game if audio can't load.
      });
      return loading;
    }

    function setListener(x, y) {
      listenerX = x;
      listenerY = y;
    }

    function playAt(name, x, y, opts = {}) {
      const item = buffers.get(name);
      if (!item) return;
      const buf = Array.isArray(item) ? item[Math.floor(Math.random() * item.length)] : item;
      if (!buf) return;

      const dx = x - listenerX;
      const dy = y - listenerY;
      const dist = Math.hypot(dx, dy);
      const radius = opts.radius ?? 720;
      const base = opts.base ?? 1;
      const rate = opts.rate ?? 1;
      const panAmt = opts.pan ?? clamp(dx / 420, -1, 1);

      const k = clamp(1 - dist / radius, 0, 1);
      const gainNode = ctxAudio.createGain();
      gainNode.gain.value = base * k * k;

      let tail = gainNode, panner;
      if (typeof ctxAudio.createStereoPanner === "function") {
        panner = ctxAudio.createStereoPanner();
        panner.pan.value = panAmt;
        gainNode.connect(panner);
        tail = panner;
      }

      tail.connect(master);
      const src = ctxAudio.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      src.connect(gainNode);
      if (opts.follow) {
        // Fade positional sounds with the live cloud or treatment, including on pause.
        const offset = opts.offset ?? 0;
        const length = buf.duration - offset;
        src.loop = opts.loop;
        if (opts.seconds) src.playbackRate.value = length / opts.seconds;
        gainNode.gain.value = 0;
        src.start(0, offset + opts.progress * length);
        let level, side;
        return {
          update(value, pan) {
            const now = ctxAudio.currentTime;
            if (value !== level) gainNode.gain.setTargetAtTime(value, now, .025);
            if (panner && pan !== side) panner.pan.setTargetAtTime(pan, now, .025);
            level = value;
            side = pan;
          },
          stop() {
            gainNode.gain.setTargetAtTime(0, ctxAudio.currentTime, .01);
            src.stop(ctxAudio.currentTime + .05);
          },
        };
      }
      if (opts.duration) {
        const start = ctxAudio.currentTime + (opts.delay ?? 0);
        const end = start + opts.duration / rate;
        gainNode.gain.setValueAtTime(gainNode.gain.value, Math.max(start, end - 0.04));
        gainNode.gain.linearRampToValueAtTime(0, end);
        src.start(start, opts.offset, opts.duration);
      } else if (opts.offset) src.start(0, opts.offset);
      else src.start();
      return src;
    }

    // Clip times are in seconds on the same timeline as weaponPose.
    const pistolReload = [
      { name: "pistolOut", start: 0.4, end: 0.66, offset: 0, level: 1 },
      { name: "pistolIn", start: 0.99, end: RELOAD_TIME, offset: 0.265, level: 0.55 },
    ];
    const smgReload = [
      { name: "smgReload", start: 0.075, end: RELOAD_TIME, offset: 0, level: 1 },
    ];
    let reloadSource, currentClip;
    function stopReload() {
      reloadSource?.stop();
      reloadSource = currentClip = null;
    }

    function syncReload(definition, remaining, duration) {
      // Schedule up to one simulation step ahead. Resume from the animation clock.
      const rate = RELOAD_TIME / duration;
      const elapsed = (duration - remaining) * rate;
      const clips = definition.reload === "smg" ? smgReload : pistolReload;
      const clip = clips.find(c => elapsed + 0.05 * rate >= c.start && elapsed < c.end);
      if (clip === currentClip) return;
      if (reloadSource) stopReload();
      if (!clip) return;
      const volume = tuning[definition.prefix + "ReloadVolume"];
      const played = Math.max(0, elapsed - clip.start);
      reloadSource = playAt(clip.name, listenerX, listenerY, {
        base: volume / 100 * clip.level, rate, delay: Math.max(0, clip.start - elapsed) / rate,
        offset: clip.offset + played, duration: clip.end - clip.start - played,
      });
      if (reloadSource) currentClip = clip;
    }

    // Decode while suspended. Only a user gesture should resume the context.
    if (debug) preload();
    const effects = debug && window.createPortEffects?.(loadBuffer, playAt,
      () => ctxAudio.resume(), () => ctxAudio.currentTime);
    const steps = debug && window.createPortSteps?.(loadBuffer,
      (...args) => ctxAudio.state === "running" && playAt(...args), () => ctxAudio.resume());
    const voices = debug ? window.createPortVoices?.(ctxAudio, master, buffers, loadBuffer,
      () => tuning, (a, b) => hasLineOfSight(a.x, a.y, b.x, b.y, covers)) : null;
    const ambience = debug && window.createPortAmbience?.(ctxAudio, voices?.ambience ?? master, buffers, loadBuffer);
    function latency() {
      return { base: ctxAudio.baseLatency, output: ctxAudio.outputLatency, state: ctxAudio.state };
    }
    // Short envelopes keep the rotor from continuing while the simulation is paused.
    function extractionCue(alarm, level = 1) {
      if (ctxAudio.state !== "running" || !ctxAudio.createOscillator) return;
      const start = ctxAudio.currentTime;
      const duration = alarm ? 0.48 : 0.09;
      const source = ctxAudio.createOscillator();
      source.type = alarm ? "triangle" : "sine";
      source.frequency.setValueAtTime(alarm ? 440 : 108, start);
      source.frequency.exponentialRampToValueAtTime(alarm ? 1040 : 44, start + duration);
      const gain = ctxAudio.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level * (alarm ? 0.32 : 0.48), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      source.connect(gain);
      gain.connect(master);
      source.start(start);
      source.stop(start + duration);
    }
    function meleeCue(kind) {
      if (ctxAudio.state !== "running" || !ctxAudio.createOscillator) return;
      const now = ctxAudio.currentTime;
      const kick = kind === "kick", blade = kind === "knife";
      const end = now + (kick ? 0.15 : blade ? 0.095 : 0.055);
      const source = ctxAudio.createOscillator(), gain = ctxAudio.createGain();
      source.type = kick ? "sine" : "triangle";
      source.frequency.setValueAtTime(kick ? 170 : blade ? 1800 : 640, now);
      source.frequency.exponentialRampToValueAtTime(kick ? 38 : 95, end);
      gain.gain.setValueAtTime(kick ? 0.48 : blade ? 0.07 : 0.17, now);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      source.connect(gain);
      gain.connect(master);
      source.start(now);
      source.stop(end);
    }
    // Follow the simulation envelope so overlapping flashes never stack tones.
    let ringing;
    function syncRing(level) {
      if (!level && !ringing) return;
      if (!ringing) {
        if (ctxAudio.state !== "running" || !ctxAudio.createOscillator) return;
        const tone = ctxAudio.createOscillator(), gain = ctxAudio.createGain();
        tone.frequency.value = 2350;
        gain.gain.value = 0;
        tone.connect(gain);
        gain.connect(master);
        tone.start();
        ringing = { tone, gain };
      }
      ringing.gain.gain.setTargetAtTime(.09 * level, ctxAudio.currentTime, .015);
      if (!level) {
        ringing.tone.stop(ctxAudio.currentTime + .08);
        ringing = null;
      }
    }
    return { pausePlanning: () => ctxAudio.suspend?.(), meleeCue, ensure, setListener, playAt, latency, effects, steps, ambience, voices, syncReload, stopReload, extractionCue, syncRing };
  }

  // Cyber Apps Gun SFX v1. Play only the first impact and its short tail.
  const shellClips = [
    { name: "shellcasings_05", offset: 0.012, duration: 0.42 },
    { name: "shellcasings_07", offset: 0.009, duration: 0.76 },
    { name: "shellcasings_08", offset: 0.017, duration: 0.37 },
  ];

  function playShot(kind, x, y, rate, enemyWeapon) {
    if (!debug) {
      audio.playAt("fire", x, y, { base: kind === "enemy" ? 0.7 : 0.85, radius: 980, rate });
      return;
    }
    const enemy = kind === "enemy";
    const weapon = enemy ? enemyWeapon?.definition : loadout.active.definition;
    const silenced = enemy ? enemyWeapon?.silenced : weapon?.slot === "primary" && loadout.hasPart("SUPPRESSOR");
    const volume = enemy ? (silenced ? 1 - tuning.quietAudio / 100 : 1) : loadout.shotVolume;
    audio.playAt(silenced ? "silencedSmg" : weapon?.shot ?? kind, x, y, {
      base: tuning[kind + "Volume"] / 100 * volume * (silenced ? .55 : 1),
      radius: 980,
      rate: rate * (weapon?.pitch ?? 1),
      // Isolate the first shot of the burst before the next attack at 150 ms.
      offset: silenced ? .04 : (tuning.shotOffsetMs + (enemy && weapon?.id !== "MP5" ? 20 : 0)) / 1000,
      duration: silenced ? .098 : undefined,
    });
  }

  function playLandings(flight, previous, current) {
    const origin = flight.drops[0];
    for (const [i, time] of flight.touchdowns.entries()) {
      if (previous < time && current >= time) {
        const { x, y } = flight.drops[i];
        audio.setListener(origin.x, origin.y);
        audio.effects?.play("landing", tuning, x, y, { radius: 420, pan: (x - origin.x) / 420 });
      }
    }
  }

  function playCaseLanding(x, y) {
    const clip = shellClips[Math.floor(Math.random() * shellClips.length)];
    audio.playAt(clip.name, x, y, {
      base: tuning.shellVolume / 100, radius: 260, rate: 0.92 + Math.random() * 0.16,
      offset: clip.offset, duration: clip.duration,
    });
  }

  const portRound = window.createPortRound;
  const TILE = 16;
  const MAP_W = 2000;
  const MAP_H = 2000;
  const TILES_X = Math.floor(MAP_W / TILE);
  const TILES_Y = Math.floor(MAP_H / TILE);

  // Explored fog grid (smaller cells -> less blocky fog).
  const EXPLORE_CELL = 4;
  const PERSONAL_TERRAIN = 1, SHARED_TERRAIN = 2;
  const EXP_W = Math.floor(MAP_W / EXPLORE_CELL);
  const EXP_H = Math.floor(MAP_H / EXPLORE_CELL);

  // Minimap (RTS-style) grid.
  const MINI_SIZE = minimapCanvas.width;
  const MINI_CELL = 20;
  const MINI_W = Math.floor(MAP_W / MINI_CELL);
  const MINI_H = Math.floor(MAP_H / MINI_CELL);

  const miniExplored = new Uint8Array(MINI_W * MINI_H);
  const miniBase = document.createElement("canvas");
  miniBase.width = MINI_W;
  miniBase.height = MINI_H;
  const miniBaseCtx = miniBase.getContext("2d");
  miniBaseCtx.imageSmoothingEnabled = false;
  const miniImage = miniBaseCtx.createImageData(MINI_W, MINI_H);
  const miniPixels = miniImage.data;
  let miniDirty = true;

  for (let i = 0; i < MINI_W * MINI_H; i += 1) {
    miniPixels[i * 4 + 3] = 255;
  }

  function markMiniExplored(wx, wy) {
    const mx = Math.floor(wx / MINI_CELL);
    const my = Math.floor(wy / MINI_CELL);
    if (mx < 0 || my < 0 || mx >= MINI_W || my >= MINI_H) return;
    const idx = my * MINI_W + mx;
    if (miniExplored[idx] === 1) return;
    miniExplored[idx] = 1;

    const o = idx * 4;
    const sea = inWater(wx, wy, 0);
    miniPixels[o] = sea ? 14 : 20;
    miniPixels[o + 1] = sea ? 58 : 22;
    miniPixels[o + 2] = sea ? 78 : 26;
    miniPixels[o + 3] = 255;
    miniDirty = true;
  }

  const SAFE_RANGE = 26;
  const PLAYER_RADIUS = 5.5;
  const ENEMY_RADIUS = 5.0;

  const PLAYER_MAX_HP = 100;

  const PLAYER_WALK_SPEED = 39;
  const PLAYER_AIM_SPEED = 26;
  const PLAYER_COVER_SPEED = 22;
  const PLAYER_ROLL_SPEED = 80;
  const PLAYER_SPRINT_SPEED = 70;

  const STAMINA_MAX = 100;
  const STAMINA_DRAIN_PER_S = portRound ? 5.8 : 12.5;
  const STAMINA_EXHAUST_SECONDS = 4.0;
  const STAMINA_REGEN_IDLE_PER_S = 22;
  const STAMINA_REGEN_WALK_PER_S = 14;

  const FIRE_RATE = 2.0; // shots per second (0.5s minimum interval, semi-auto by clicks)
  const RELOAD_TIME = 1.25;
  const audio = createAudioSystem();
  const MAG_SIZE = 12;
  const RESERVE_AMMO_MAX = 96;

  const HIP_SPREAD_DEG = 8.0;
  const AIM_SPREAD_DEG = 2.25;
  const SPRINT_SPREAD_MULT = 1.9;

  const BULLET_SPEED = 620;
  const BULLET_TTL = 1.1;
  const BULLET_DAMAGE = 22;

  const KNIFE_RANGE = 18;
  const KICK_RANGE = 22;
  const MELEE_KEY = portRound ? "F" : "V";
  const MELEE_COST = 15;
  const SIDE_THROW = { kinds: ["sweep", "hipThrow"], duration: 0.65, damage: 10, stun: 2 };
  const REAR_THROW = { kinds: ["pull", "trip"], duration: 0.75, damage: 15, stun: 2.5 };
  const THROW_RANGE = 20;
  const SNEAK_SPEED = 18;

  const BLOCK_ANGLE_DEG = 80;

  const ENEMY_WALK_SPEED = 28;
  const ENEMY_ENGAGE_SPEED = 36;
  const ENEMY_FOV_DEG = 120;

  const VIS_RAYS_FAR = 240;
  const VIS_RAYS_NEAR = 160;

  const PLAYER_HEAR_RANGE = 520; // 360 hearing
  const PLAYER_HEAR_THRESHOLD = 0.18;
  const ENEMY_HEAR_THRESHOLD = 0.22;

  const SHOT_TIER_PERCEPTION = 1; // offscreen + not visible (black / cover-occluded)
  const SHOT_TIER_GREY = 2; // explored fog + unobstructed
  const SHOT_TIER_VISIBLE = 3; // bright (visible)

  const ENEMY_PISTOL_SPREAD_GREY = 11.5;
  const ENEMY_PISTOL_SPREAD_PERCEPTION = 22.0;
  const ENEMY_PERCEPTION_HP_DAMAGE = 3;
  const ENEMY_PERCEPTION_STAMINA_DAMAGE = 22;

  const COVER_SNAP_DIST = 10;
  const COVER_ATTACH_DIST = 14;

  const COLORS = {
    bg0: "#0b0f1b",
    tile0: "#274d38",
    tile1: "#2f5a3f",
    tile2: "#2b533b",
    dirt0: "#4e3b2b",
    dirt1: "#574232",
    grit0: "rgba(231,236,255,0.06)",
    grit1: "rgba(0,0,0,0.18)",
    cover0: "#2a2f38",
    cover1: "#323846",
    coverEdge: "rgba(231,236,255,0.16)",
    coverShadow: "rgba(0,0,0,0.28)",
    bullet: "#e7ecff",
    player: "#7aa2ff",
    enemy: "#ff6b6b",
    enemyAlert: "#ffd166",
    hud: "rgba(231,236,255,0.92)",
    hudMuted: "rgba(231,236,255,0.62)",
    sound: "rgba(122,162,255,0.8)",
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function hash2i(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function hash01(x, y) {
    return hash2i(x, y) / 4294967296;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function len(x, y) {
    return Math.hypot(x, y);
  }

  function norm(x, y) {
    const l = Math.hypot(x, y);
    if (l <= 1e-6) return { x: 0, y: 0 };
    return { x: x / l, y: y / l };
  }

  function dot(ax, ay, bx, by) {
    return ax * bx + ay * by;
  }

  function degToRad(deg) {
    return (deg * Math.PI) / 180.0;
  }

  function angleWrapRad(a) {
    let x = a;
    while (x <= -Math.PI) x += Math.PI * 2;
    while (x > Math.PI) x -= Math.PI * 2;
    return x;
  }

  function dir8(angle) {
    const a = angleWrapRad(angle);
    const u = (a + Math.PI) / (Math.PI * 2);
    return (Math.floor(u * 8 + 0.5) & 7) >>> 0;
  }

  function angleBetween(ax, ay, bx, by) {
    const na = norm(ax, ay);
    const nb = norm(bx, by);
    return Math.acos(clamp(dot(na.x, na.y, nb.x, nb.y), -1, 1));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function nearestPointOnRect(x, y, r) {
    if (r.kind === "tank") {
      const radius = r.w / 2, cx = r.x + radius, cy = r.y + radius;
      const d = Math.hypot(x - cx, y - cy) || 1;
      return { x: cx + (x - cx) * radius / d, y: cy + (y - cy) * radius / d };
    }
    return { x: clamp(x, r.x, r.x + r.w), y: clamp(y, r.y, r.y + r.h) };
  }

  function circleIntersectsRect(cx, cy, cr, r) {
    if (r.kind === "tank") {
      const radius = r.w / 2;
      return (cx - r.x - radius) ** 2 + (cy - r.y - radius) ** 2 <= (cr + radius) ** 2;
    }
    const nx = clamp(cx, r.x, r.x + r.w);
    const ny = clamp(cy, r.y, r.y + r.h);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy <= cr * cr;
  }

  function resolveCircleRect(cx, cy, cr, r) {
    if (r.kind === "tank") {
      // Movement resolves one axis per pass. Project onto that axis at the
      // current chord instead of pushing radially and discarding half the push.
      const radius = r.w / 2, x = r.x + radius, y = r.y + radius;
      const square = (radius + cr) ** 2;
      return { x: x + Math.sign(cx - x) * Math.sqrt(Math.max(0, square - (cy - y) ** 2)),
        y: y + Math.sign(cy - y) * Math.sqrt(Math.max(0, square - (cx - x) ** 2)) };
    }
    const nx = clamp(cx, r.x, r.x + r.w);
    const ny = clamp(cy, r.y, r.y + r.h);
    const dx = cx - nx;
    const dy = cy - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 <= 1e-6) return { x: cx, y: cy };
    if (d2 > cr * cr) return { x: cx, y: cy };
    const d = Math.sqrt(d2);
    const push = cr - d;
    return { x: cx + (dx / d) * push, y: cy + (dy / d) * push };
  }

  function segIntersectsRect(x1, y1, x2, y2, r) {
    if (r.kind === "tank") return raycastRect(x1, y1, x2 - x1, y2 - y1, r, 1, 0) !== null;
    // Liang–Barsky clipping; returns true if segment intersects AABB.
    const dx = x2 - x1;
    const dy = y2 - y1;

    let t0 = 0;
    let t1 = 1;

    function clip(p, q) {
      if (Math.abs(p) < 1e-9) return q >= 0;
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
      return true;
    }

    if (
      clip(-dx, x1 - r.x) &&
      clip(dx, r.x + r.w - x1) &&
      clip(-dy, y1 - r.y) &&
      clip(dy, r.y + r.h - y1)
    ) {
      return t1 >= t0 && t1 >= 0 && t0 <= 1;
    }
    return false;
  }

  function hasLineOfSight(x1, y1, x2, y2, covers) {
    for (let i = 0; i < covers.length; i += 1) {
      if (!covers[i].seeThrough && segIntersectsRect(x1, y1, x2, y2, covers[i])) return false;
    }
    return true;
  }

  function raycastRect(ox, oy, dx, dy, rect, maxDist, pad = 0.65) {
    if (rect.kind === "tank") {
      const r = rect.w / 2;
      const t = segmentCircleHit({ x: ox, y: oy }, dx, dy,
        { x: rect.x + r, y: rect.y + r }, r + pad, maxDist);
      return Number.isFinite(t) ? t : null;
    }
    const minX = rect.x - pad;
    const minY = rect.y - pad;
    const maxX = rect.x + rect.w + pad;
    const maxY = rect.y + rect.h + pad;

    let tmin = 0;
    let tmax = maxDist;

    if (Math.abs(dx) < 1e-9) {
      if (ox < minX || ox > maxX) return null;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ox) * inv;
      let t2 = (maxX - ox) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmax < tmin) return null;
    }

    if (Math.abs(dy) < 1e-9) {
      if (oy < minY || oy > maxY) return null;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - oy) * inv;
      let t2 = (maxY - oy) * inv;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmax < tmin) return null;
    }

    if (tmax < 0) return null;
    if (tmin < 0) return 0;
    return tmin;
  }

  function raycastToCovers(ox, oy, dx, dy, maxDist) {
    let best = maxDist;
    for (let i = 0; i < covers.length; i += 1) {
      if (covers[i].seeThrough) continue;
      const t = raycastRect(ox, oy, dx, dy, covers[i], best);
      if (t === null) continue;
      if (t < best) best = t;
    }
    return best;
  }

  function computeVisibilityPoints(ox, oy, startAng, endAng, rays, maxDist) {
    const pts = [];
    for (let i = 0; i <= rays; i += 1) {
      const t = i / rays;
      const ang = startAng + (endAng - startAng) * t;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const hit = raycastToCovers(ox, oy, dx, dy, maxDist);
      const dist = Math.max(0, Math.min(maxDist, hit - 0.25));
      pts.push({ x: ox + dx * dist, y: oy + dy * dist });
    }
    return pts;
  }

  function markExploredRay(ox, oy, dx, dy, dist) {
    const step = EXPLORE_CELL;
    for (let s = 0; s <= dist; s += step) {
      const x = ox + dx * s;
      const y = oy + dy * s;
      const cx = Math.floor(x / EXPLORE_CELL);
      const cy = Math.floor(y / EXPLORE_CELL);
      if (cx < 0 || cy < 0 || cx >= EXP_W || cy >= EXP_H) continue;
      explored[cy * EXP_W + cx] = PERSONAL_TERRAIN;
      markMiniExplored(x, y);
    }
  }

  // Fill grid cell centers between polygon crossings. Sparse rays alone leave
  // holes in the tactical map and can reject destinations on a known road.
  function markSharedTerrain(points) {
    const rows = [];
    const cell = value => Math.ceil(value / EXPLORE_CELL - .5);
    let prev = points[points.length - 1];
    for (const p of points) {
      const start = Math.max(0, cell(Math.min(prev.y, p.y)));
      const end = Math.min(EXP_H, cell(Math.max(prev.y, p.y)));
      for (let cy = start; cy < end; cy++) {
        const y = (cy + .5) * EXPLORE_CELL;
        const x = prev.x + (p.x - prev.x) * (y - prev.y) / (p.y - prev.y);
        (rows[cy] ??= []).push(cell(x));
      }
      prev = p;
    }
    rows.forEach((crossings, cy) => {
      crossings.sort((a, b) => a - b);
      for (let i = 1; i < crossings.length; i += 2) {
        const end = Math.min(EXP_W, crossings[i]);
        for (let cx = Math.max(0, crossings[i - 1]); cx < end; cx++) {
          const index = cy * EXP_W + cx;
          if (explored[index]) continue;
          explored[index] = SHARED_TERRAIN;
          markMiniExplored((cx + .5) * EXPLORE_CELL, (cy + .5) * EXPLORE_CELL);
        }
      }
    });
  }

  const terrainScans = new WeakMap();
  const sharedCovers = new Set();
  function updateSharedTerrain() {
    for (const a of allies.members) {
      if (a.hp <= 0) continue;
      const last = terrainScans.get(a);
      const revision = tactics.revision;
      if (last && last.far === tuning.far && last.revision === revision &&
          ((last.x === a.x && last.y === a.y) || (a.stepping && state.time < last.next))) continue;
      const terrain = window.tracePortTerrain(a, covers, tuning.far, VIS_RAYS_FAR, raycastRect, tactics);
      markSharedTerrain(terrain.points);
      for (const box of terrain.hits) sharedCovers.add(box);
      scene?.recordSharedTerrain(terrain);
      terrainScans.set(a, { x: a.x, y: a.y, far: tuning.far, revision, next: state.time + .1 });
    }
  }

  function updateExplored() {
    // Teammates can move independently while the player's boundary stays cached.
    if (allies) updateSharedTerrain();
    const ox = player.x;
    const oy = player.y;
    // Reuse these rays for minimap and fallback masking. Port cover is static.
    if (sight) {
      if (sight.exploredX === ox && sight.exploredY === oy && sight.smokeRevision === tactics?.revision) return;
      sight.smokeRevision = tactics?.revision;
      sight.exploredX = ox;
      sight.exploredY = oy;
      sight.boundary = [];
    }
    for (let i = 0; i <= VIS_RAYS_FAR; i += 1) {
      const t = i / VIS_RAYS_FAR;
      const ang = t * Math.PI * 2;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let hit = raycastToCovers(ox, oy, dx, dy, tuning.far);
      if (tactics) hit = tactics.smokeLimit(ox, oy, dx, dy, hit);
      const dist = Math.max(0, Math.min(tuning.far, hit - 0.25));
      markExploredRay(ox, oy, dx, dy, dist);
      sight?.boundary.push({ x: ox + dx * dist, y: oy + dy * dist });
    }
  }

  function rngInt(rng, minIncl, maxIncl) {
    return Math.floor(rng() * (maxIncl - minIncl + 1)) + minIncl;
  }

  function choose(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  const rng = mulberry32(Date.now() & 0xffffffff);
  const explored = new Uint8Array(EXP_W * EXP_H);

  function recordExploration() {
    updateExplored();
    scene?.recordExploration(player, tactics);
  }

  // The north-facing sprite pivots at the shoulders, 18 units below the muzzle.
  const PLAYER_SPRITE_SIZE = 26;
  const PLAYER_MUZZLE_OFFSET = 18;
  const WALK_STRIDE = 28;
  const SNEAK_STRIDE = 21;
  const RUN_STRIDE = 36;
  const makeOperator = context => window.createPortOperator?.(context, debug);
  const operator = makeOperator(bctx);
  const soldier = window.createPortSoldier?.();
  const roles = window.createPortRoles?.(mulberry32(Date.now() ^ 0x4ab84273));
  const playerSprite = new Image();
  const playerFrame = document.createElement("canvas");
  playerFrame.width = playerFrame.height = PLAYER_SPRITE_SIZE * INTERNAL_RENDER_SCALE;
  let playerFrameReady = false;
  playerSprite.onload = () => {
    // Keep the helmet, shoulder pads and pack. Arms and gun move independently.
    const frameCtx = playerFrame.getContext("2d");
    frameCtx.scale(playerFrame.width / 52, playerFrame.height / 52);
    frameCtx.beginPath();
    frameCtx.moveTo(0, 36);
    frameCtx.lineTo(18, 35);
    frameCtx.lineTo(23, 29);
    frameCtx.lineTo(29, 29);
    frameCtx.lineTo(34, 35);
    frameCtx.lineTo(52, 36);
    frameCtx.lineTo(52, 52);
    frameCtx.lineTo(0, 52);
    frameCtx.closePath();
    frameCtx.clip();
    frameCtx.imageSmoothingQuality = "high";
    frameCtx.drawImage(playerSprite, 0, 0, 52, 52);
    playerFrameReady = true;
    redraw();
  };
  playerSprite.onerror = () => console.warn("Unable to load player sprite");
  if (!operator) playerSprite.src = "/resources/image/player-hip.png";

  function scheduleShellDrop(x, y, dirX, dirY) {
    const side = rng() < 0.5 ? -1 : 1;
    const px = -dirY;
    const py = dirX;
    const dropX = x + px * 6 * side - dirX * 4;
    const dropY = y + py * 6 * side - dirY * 4;

    const delayMs = 55 + Math.floor(rng() * 140);
    const vol = 0.2 + rng() * 0.08;
    const rate = 0.92 + rng() * 0.16;
    // Keep the gameplay RNG sequence intact. V2 plays audio on the animated bounce.
    if (combat) return;
    window.setTimeout(() => {
      audio.playAt("shell", dropX, dropY, { base: vol, radius: 260, rate });
    }, delayMs);
  }

  function rectsOverlap(a, b, pad = 0) {
    return (
      a.x < b.x + b.w + pad &&
      a.x + a.w + pad > b.x &&
      a.y < b.y + b.h + pad &&
      a.y + a.h + pad > b.y
    );
  }

  function genWorld() {
    const grounds = [];
    const covers = [];

    // Port container yard layout: rows of containers with consistent aisles,
    // plus randomized missing blocks to break up the grid.
    const margin = 120;
    const outer = 90;
    const aisleW = 28 + Math.floor(rng() * 14); // 28..41
    const contW = 132 + Math.floor(rng() * 44); // 132..175
    const contH = 30 + Math.floor(rng() * 10); // 30..39
    const rowStep = contH + aisleW;
    const colStep = contW + aisleW;

    const gridX = margin + outer;
    const gridY = margin + outer;
    const gridW = MAP_W - (margin + outer) * 2;
    const gridH = MAP_H - (margin + outer) * 2;
    const cols = clamp(Math.floor((gridW + aisleW) / colStep), 6, 12);
    const rows = clamp(Math.floor((gridH + aisleW) / rowStep), 10, 22);

    const fieldW = cols * contW + (cols - 1) * aisleW;
    const fieldH = rows * contH + (rows - 1) * aisleW;
    const startX = Math.round(gridX + (gridW - fieldW) / 2);
    const startY = Math.round(gridY + (gridH - fieldH) / 2);

    const yardPad = outer + 30;
    grounds.push({
      kind: "yard_zone",
      x: clamp(startX - yardPad, 0, MAP_W - 1),
      y: clamp(startY - yardPad, 0, MAP_H - 1),
      w: clamp(fieldW + yardPad * 2, 0, MAP_W),
      h: clamp(fieldH + yardPad * 2, 0, MAP_H),
    });

    function inRect(rr, cc, rect) {
      return rr >= rect.r0 && rr <= rect.r1 && cc >= rect.c0 && cc <= rect.c1;
    }

    const islands = [];
    const islandCount = 2 + Math.floor(rng() * 3); // 2..4
    for (let i = 0; i < islandCount; i += 1) {
      const w = 2 + Math.floor(rng() * 4); // 2..5
      const h = 3 + Math.floor(rng() * 6); // 3..8
      const c0 = clamp(1 + Math.floor(rng() * (cols - w - 2)), 1, Math.max(1, cols - w - 2));
      const r0 = clamp(1 + Math.floor(rng() * (rows - h - 2)), 1, Math.max(1, rows - h - 2));
      islands.push({ r0, c0, r1: r0 + h - 1, c1: c0 + w - 1 });
    }

    const clusters = [];
    const clusterCount = 1 + Math.floor(rng() * 3); // 1..3
    for (let i = 0; i < clusterCount; i += 1) {
      const w = 2 + Math.floor(rng() * 3); // 2..4
      const h = 2 + Math.floor(rng() * 4); // 2..5
      const c0 = clamp(Math.floor(rng() * (cols - w)), 0, Math.max(0, cols - w));
      const r0 = clamp(Math.floor(rng() * (rows - h)), 0, Math.max(0, rows - h));
      clusters.push({ r0, c0, r1: r0 + h - 1, c1: c0 + w - 1 });
    }

    const holeChance = 0.08 + rng() * 0.10; // 8%..18%
    const jitterXMax = Math.max(0, Math.floor(aisleW / 4) - 1);
    const jitterYMax = Math.max(0, Math.floor(aisleW / 5) - 1);

    const palettes = ["red", "blue", "green", "yellow", "grey"];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        let present = true;
        for (let k = 0; k < islands.length; k += 1) {
          if (inRect(r, c, islands[k])) {
            present = false;
            break;
          }
        }
        if (present) {
          let force = false;
          for (let k = 0; k < clusters.length; k += 1) {
            if (inRect(r, c, clusters[k])) {
              force = true;
              break;
            }
          }
          const boundary = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
          if (!force && !boundary && rng() < holeChance) present = false;
        }
        if (!present) continue;

        const baseX = startX + c * colStep;
        const baseY = startY + r * rowStep;
        const jx = jitterXMax > 0 ? rngInt(rng, -jitterXMax, jitterXMax) : 0;
        const jy = jitterYMax > 0 ? rngInt(rng, -jitterYMax, jitterYMax) : 0;
        const x = baseX + jx;
        const y = baseY + jy;
        const palette = palettes[(r * 3 + c * 5 + (hash2i(r, c) & 7)) % palettes.length];
        covers.push({ kind: "container", x, y, w: contW, h: contH, palette });
      }
    }

    // Lane rectangles for visuals (non-colliding).
    for (let r = 0; r < rows - 1; r += 1) {
      const y = startY + r * rowStep + contH;
      grounds.push({
        kind: "lane_h",
        x: startX - aisleW,
        y,
        w: fieldW + aisleW * 2,
        h: aisleW,
      });
    }
    for (let c = 0; c < cols - 1; c += 1) {
      const x = startX + c * colStep + contW;
      grounds.push({
        kind: "lane_v",
        x,
        y: startY - aisleW,
        w: aisleW,
        h: fieldH + aisleW * 2,
      });
    }

    // Safe candidates and patrol points are placed at aisle intersections.
    const safeCandidates = [];
    const patrolSeeds = [];
    for (let r = 0; r < rows - 1; r += 1) {
      const y = startY + r * rowStep + contH + aisleW / 2;
      for (let c = 0; c < cols - 1; c += 1) {
        const x = startX + c * colStep + contW + aisleW / 2;
        safeCandidates.push({ x, y });
        patrolSeeds.push({ x, y, kind: "aisle" });
      }
    }

    // Player spawns outside the main grid, in the outer yard area.
    const playerSpawn = { x: startX - yardPad + 40, y: startY + fieldH + yardPad - 50 };

    return { grounds, covers, safeCandidates, patrolSeeds, playerSpawn };
  }

  let sight = null;
  let loadout = null, loot = null;
  const armory = window.createPortArmory?.(mulberry32(Date.now() ^ 0x529abcd));
  const FILE_COUNT = 5;
  let world = portRound ? null : genWorld();
  let { grounds, covers, safeCandidates, patrolSeeds, playerSpawn } = world || {};

  const villaMode = !!portRound && window.operationMap === "villa";
  let villaFloor, villaTrees, villaSky, vipTeam, footprints;
  const villaWeather = villaMode && !scene && window.createPortWeather?.();
  function planVip(map) {
    map.vipPlan = window.villaVip.build(map, tuning, mulberry32(map.seed ^ 0x5231), raycastRect);
  }

  function generatePortMap(seed) {
    if (villaMode) {
      const map = window.createVillaMap(seed, mulberry32(seed), tuning);
      planVip(map);
      map.guards = window.villaGuards.deploy(map, tuning, mulberry32(seed ^ 0x1717), raycastRect);
      return map;
    }
    const random = tuning.districts ? mulberry32(seed) : rng;
    const generate = tuning.districts ? () => window.createPortDistricts(random, tuning, mulberry32(seed ^ 0x40a7db81), mulberry32(seed ^ 0x67bd3542)) : genWorld;
    for (let attempt = 0; attempt < 8; attempt++) {
      const result = portRound(generate, random, PLAYER_RADIUS, FILE_COUNT);
      if (result) {
        if (tuning.districts) result.seed = seed;
        return result;
      }
    }
    throw new Error("No port layout with enough reachable files");
  }

  function startPortRound(preview) {
    world = preview ?? generatePortMap(tuning.mapSeed || rngInt(rng, 1, 999999));
    ({ grounds, covers, safeCandidates, patrolSeeds, playerSpawn } = world);
    if (villaMode) footprints = window.createVillaFootprints(world);
    if (villaMode && !scene) {
      villaWeather?.reset(world);
      villaWeather?.configure(BASE_W, BASE_H, tuning);
      villaFloor = document.createElement("canvas");
      villaFloor.width = villaFloor.height = MAP_W;
      window.villaArt.ground(villaFloor.getContext("2d"), world);
      villaSky = window.villaSummit.fallback(world.summit);
      villaTrees = window.portGroves(world, mulberry32(world.seed ^ 301));
    }
    scene?.build(world, MAP_W, MAP_H, {
      near: tuning.near, far: tuning.far, clear: tuning.clear,
      halfFov: degToRad(tuning.fov) / 2, rays: VIS_RAYS_FAR, raycastRect, directView, covers,
    });
  }

  function inWater(x, y, radius) {
    const coast = world?.harbor;
    return coast && y < coast.shore + radius &&
      coast.water.some(b => circleIntersectsRect(x, y, radius, b));
  }

  function canPlacePoint(x, y, radius, extraPad = 0) {
    if (villaMode && world.summit.distance(x,y) < radius + extraPad) return false;
    if (inWater(x, y, radius + extraPad)) return false;
    for (let i = 0; i < covers.length; i += 1) {
      if (circleIntersectsRect(x, y, radius + extraPad, covers[i])) return false;
    }
    return true;
  }

  function genSafes(count, candidates = null) {
    const result = [];
    const pool = Array.isArray(candidates) && candidates.length > 0 ? candidates : null;
    for (let i = 0; i < count; i += 1) {
      for (let t = 0; t < 160; t += 1) {
        const pick = pool ? pool[Math.floor(rng() * pool.length)] : null;
        const x = pick ? pick.x : 40 + rng() * (MAP_W - 80);
        const y = pick ? pick.y : 40 + rng() * (MAP_H - 80);
        const dx = x - playerSpawn.x;
        const dy = y - playerSpawn.y;
        if (dx * dx + dy * dy < 260 * 260) continue;
        if (!canPlacePoint(x, y, 10, 4)) continue;
        let ok = true;
        for (let j = 0; j < result.length; j += 1) {
          const ddx = x - result[j].x;
          const ddy = y - result[j].y;
          if (ddx * ddx + ddy * ddy < 220 * 220) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        result.push({ x, y, collected: false });
        break;
      }
    }
    for (let t = 0; result.length < count && t < 600; t += 1) {
      const pick = pool ? pool[Math.floor(rng() * pool.length)] : null;
      const x = pick ? pick.x : 40 + rng() * (MAP_W - 80);
      const y = pick ? pick.y : 40 + rng() * (MAP_H - 80);
      if (!canPlacePoint(x, y, 10, 4)) continue;
      let ok = true;
      for (let j = 0; j < result.length; j += 1) {
        const ddx = x - result[j].x;
        const ddy = y - result[j].y;
        if (ddx * ddx + ddy * ddy < 200 * 200) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      result.push({ x, y, collected: false });
    }
    return result;
  }

  const mission = {
    safes: portRound ? [] : genSafes(FILE_COUNT, safeCandidates),
    collected: 0,
    extract: null, // { x, y, tLeft, active }
    extractReady: false,
  };

  function buildPatrolPoints() {
    const points = [];

    // Container-aisle patrol points.
    for (let i = 0; i < patrolSeeds.length; i += 1) {
      const p = patrolSeeds[i];
      points.push({ x: p.x, y: p.y, kind: p.kind || "aisle" });
    }

    // Safe patrol rings (enemies know locations; safes are still hidden on minimap).
    for (let i = 0; i < mission.safes.length; i += 1) {
      const s = mission.safes[i];
      const r = 78;
      points.push({ x: s.x + r, y: s.y, kind: "safe" });
      points.push({ x: s.x - r, y: s.y, kind: "safe" });
      points.push({ x: s.x, y: s.y + r, kind: "safe" });
      points.push({ x: s.x, y: s.y - r, kind: "safe" });
      points.push({ x: s.x + r * 0.7, y: s.y + r * 0.7, kind: "safe" });
      points.push({ x: s.x - r * 0.7, y: s.y + r * 0.7, kind: "safe" });
      points.push({ x: s.x + r * 0.7, y: s.y - r * 0.7, kind: "safe" });
      points.push({ x: s.x - r * 0.7, y: s.y - r * 0.7, kind: "safe" });
    }

    // Keep only points that are not inside covers.
    const filtered = [];
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      if (!canPlacePoint(p.x, p.y, ENEMY_RADIUS + 2, 2)) continue;
      filtered.push(p);
    }

    return filtered;
  }

  let patrolPoints = portRound ? [] : buildPatrolPoints();

  const EXTRACTION_RADIUS = 26;
  let combat = null;
  let extractionView = null;
  let playerFall = null;
  let tactics, props, radio, dialogue, alertness, tasks, hearingHud;
  const taskRandom = portRound && mulberry32(Date.now() ^ 0x38c4a613);
  let siege = null;
  let patrolPlan = null;
  let searchPlan = null;
  let coverPlan = null;
  let squads = null;
  let allies = null, rescue = null;
  let survival = null;

  function classicExtraction() {
    let best = null;
    let bestD2 = 0;
    const attempts = 36;
    for (let i = 0; i < attempts; i += 1) {
      const edge = Math.floor(rng() * 4);
      const margin = 80;
      let x = margin + rng() * (MAP_W - margin * 2);
      let y = margin + rng() * (MAP_H - margin * 2);
      if (edge === 0) y = margin;
      else if (edge === 1) x = MAP_W - margin;
      else if (edge === 2) y = MAP_H - margin;
      else x = margin;

      if (!canPlacePoint(x, y, 28, 16)) continue;
      const dx = x - player.x;
      const dy = y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > bestD2) {
        bestD2 = d2;
        best = { x, y };
      }
    }

    if (!best) {
      best = { x: MAP_W - 90, y: 90 };
    }

    return { best, dist: Math.sqrt(bestD2) };
  }

  function spawnExtraction(safe) {
    if (mission.extract) return;
    let best, dist;
    if (portRound) {
      alertness.lockdown();
      siege = window.createPortSiege(world, safe, rng, patrolPathOpen, tuning);
      squads.reset(state.enemies);
      state.enemies.forEach(siege.mobilize);
      state.spawnT = siege.interval;
      best = playerSpawn;
      // Budget for the walkable two-leg route verified during map generation.
      dist = Math.abs(safe.x - best.x) + Math.abs(safe.y - best.y);
    } else {
      ({ best, dist } = classicExtraction());
    }
    const countdown = clamp(dist / Math.max(1, PLAYER_WALK_SPEED) * 1.7 + 22, 55, 140);

    mission.extract = { x: best.x, y: best.y, tLeft: countdown, active: true };
    siege?.begin(mission.extract);
    if (siege) audio.extractionCue?.(true);
    mission.extractReady = true;

    addHelipad(best);
  }

  function addHelipad(best) {
    grounds.push({
      kind: "helipad",
      x: clamp(best.x - 70, 0, MAP_W - 140),
      y: clamp(best.y - 70, 0, MAP_H - 140),
      w: 140,
      h: 140,
      cx: best.x,
      cy: best.y,
    });
  }

  function rebuildPatrol() {
    patrolPoints = buildPatrolPoints();
  }

  const state = {
    focused: false,
    gameOver: false,
    win: false,
    time: 0,
    spawnT: 0,
    bullets: [],
    enemies: [],
    corpses: [],
    particles: [],
    sounds: [],
    heardPings: [],
    lastReloadProgress: 0,
    nearPts: null,
    firstOffscreenHitByEnemy: new Set(),
    firstGreyHitByEnemy: new Set(),
    edgeIndicators: [],
  };

  const player = {
    x: playerSpawn?.x ?? 0,
    y: playerSpawn?.y ?? 0,
    vx: 0,
    vy: 0,
    angle: 0,
    hp: PLAYER_MAX_HP,

    ammo: MAG_SIZE,
    reserve: RESERVE_AMMO_MAX,
    reloadT: 0,
    reloadDuration: RELOAD_TIME,
    fireCd: 0,

    rollT: 0,
    rollCd: 0,
    invulnT: 0,

    actionLockT: 0,
    knifeCd: 0,
    kickCd: 0,

    tossECd: 0,
    stepT: 0,
    stridePhase: 0,
    legAngle: 0,
    stepping: false,

    blocking: false,
    hugging: false,
    aiming: false,
    reloadPending: false,
    shootT: 0,
    hitT: 0,
    interactIdx: -1,
    interactT: 0,

    sneaking: false,
    melee: null,
    sprinting: false,
    stamina: 100,
    staminaExhaustT: 0,
  };

  const input = {
    keys: new Map(),
    mouseBX: BASE_W / 2,
    mouseBY: BASE_H / 2,
    lmb: false,
    lmbPressed: false,
    rmb: false,
  };

  function isDown(code) {
    return input.keys.get(code) === true;
  }

  function setDown(code, down) {
    input.keys.set(code, down);
  }

  function emitSound(kind, x, y, volume, radius, srcId = null) {
    alertness?.signal(kind, kind === "gun" && !srcId ? loadout.shotAlert : 1);
    const src = kind.startsWith("enemy_") ? "enemy" : "player";
    state.sounds.push({
      id: `${state.time.toFixed(2)}-${Math.floor(rng() * 1e9)}`,
      kind,
      x,
      y,
      volume,
      radius,
      ttl: 0.65,
      srcId,
      pinged: false,
      src,
    });
    if (portRound && kind === "foot") {
      state.sounds.at(-1).gait = player.aiming ? "aimHearing" : player.sprinting ? "runHearing" : "walkHearing";
    }
  }

  function addParticle(p) {
    state.particles.push(p);
  }

  function spawnMuzzleFlash(x, y, dirx, diry, offset = PLAYER_RADIUS + 3.5, longGun = false) {
    const n = norm(dirx, diry);
    const ox = x + n.x * offset;
    const oy = y + n.y * offset;
    combat?.shoot(x, y, n.x, n.y, offset, longGun);
    if (!combat) addParticle({ kind: "flash", x: ox, y: oy, ttl: 0.06, size: 5, a: Math.atan2(n.y, n.x) });
    for (let i = 0; i < 7; i += 1) {
      const ang = Math.atan2(n.y, n.x) + (rng() * 2 - 1) * degToRad(18);
      const spd = 80 + rng() * 140;
      addParticle({
        kind: "spark",
        x: ox,
        y: oy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ttl: 0.12 + rng() * 0.08,
      });
    }
  }

  function spawnBlood(x, y, dirx, diry, amount) {
    const n = norm(dirx, diry);
    for (let i = 0; i < amount; i += 1) {
      const ang = Math.atan2(n.y, n.x) + (rng() * 2 - 1) * degToRad(85);
      const spd = 35 + rng() * 160;
      addParticle({
        kind: "blood",
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ttl: 0.35 + rng() * 0.35,
        size: 1 + Math.floor(rng() * 2),
      });
    }
    state.corpses.push({ kind: "puddle", x, y, ttl: 10 + rng() * 10 });
    if (state.corpses.length > 40) state.corpses.shift();
  }

  function footContact(actor, angle, ally = false) {
    const snow = villaMode && world.snow &&
      footprints.plant(actor, angle, actor !== player && !ally, state.time, tuning.footprintAlpha);
    if (ally && !snow) return;
    audio.steps?.contact(actor, player, world.buildings, scene?.weather?.rainIntensity ?? 0, tuning,
      (a, b) => hasLineOfSight(a.x, a.y, b.x, b.y, covers), snow);
  }

  function updateStride(dx, dy) {
    const distance = Math.hypot(dx, dy);
    player.stepping = player.rollT <= 0 && distance > 0.0001;
    if (!player.stepping) {
      player.stridePhase = 0;
      return;
    }
    player.legAngle = Math.atan2(dy, dx);
    const stride = player.sprinting ? RUN_STRIDE : player.sneaking ? SNEAK_STRIDE : WALK_STRIDE;
    const previous = player.stridePhase;
    const next = previous + distance / stride;
    player.stridePhase = next % 1;
    // Each boot plants when its offset phase wraps back to zero.
    const offset = (player.sprinting ? .42 : .5) / 2;
    return Math.floor((previous + offset) * 2) !== Math.floor((next + offset) * 2);
  }

  // Preview and gameplay share the pose renderer, never their mutable action state.
  const liveRig = {
    bctx, operator,
    get loadout() { return loadout; },
    get combat() { return combat; },
    get boarded() { return state.win; },
  };

  function drawPlayerLegs(player, { bctx, operator }) {
    const running = player.sprinting;
    const stride = running ? RUN_STRIDE : player.sneaking ? SNEAK_STRIDE : WALK_STRIDE;
    const contact = running ? 0.42 : 0.5;
    const reach = stride * contact / 2;
    bctx.save();
    bctx.rotate((player.stepping ? player.legAngle : player.angle) + Math.PI / 2);
    for (const side of [-1, 1]) {
      // The planted boot moves back at ground speed. The other swings forward.
      const phase = (player.stridePhase + contact / 2 + (side > 0 ? 0.5 : 0)) % 1;
      const swing = Math.max(0, (phase - contact) / (1 - contact));
      const lift = Math.sin(Math.PI * swing);
      const forward = phase < contact
        ? reach - stride * phase
        : -reach * Math.cos(Math.PI * swing);
      const x = side * (3 + lift * 0.75);
      const y = -forward + (running ? 2 * lift : 0);
      if (operator) {
        if (player.sneaking) {
          operator.leg(side, y * 0.48 - 2 - lift, y + 2, x + side, side * 5, side * 0.18);
        } else operator.leg(side, y * 0.52 - lift, y, x);
        continue;
      }
      const top = Math.min(0, y);
      const length = Math.abs(y);

      // Olive fatigues, dark ankle cuff and a highlighted leather toe.
      bctx.fillStyle = "#151713";
      bctx.fillRect(x - 2, top - 1, 4, length + 2);
      bctx.fillStyle = "#49532e";
      bctx.fillRect(x - 1.5, top, 3, length);
      bctx.fillStyle = "#81874b";
      bctx.fillRect(x - 1.5, top, 0.75, length);
      bctx.fillStyle = "#101111";
      bctx.fillRect(x - 2, y - 2, 4, 4.5);
      bctx.fillRect(x - 1.5, y - 3, 3, 1);
      bctx.fillStyle = "#594632";
      bctx.fillRect(x - 1.5, y - 2, 3, 3.5);
      bctx.fillStyle = "#b19969";
      bctx.fillRect(x - 1, y - 2, 2, 0.75);
      bctx.fillStyle = "#28241c";
      bctx.fillRect(x - 1.5, y, 3, 0.75);
    }
    bctx.restore();
  }

  function smoothStep(start, end, time) {
    const t = clamp((time - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function weaponPose(progress, loadout) {
    const tuck = smoothStep(0, 0.15, progress) - smoothStep(0.85, 1, progress);
    const release = smoothStep(0.15, 0.30, progress) - smoothStep(0.85, 1, progress);
    const pull = smoothStep(0.30, 0.42, progress) - smoothStep(0.73, 0.85, progress);
    const pouch = smoothStep(0.46, 0.56, progress) - smoothStep(0.59, 0.69, progress);
    const angle = -0.68 * tuck;
    const x = 2.4 * tuck;
    const y = -5.5 + tuck;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // The grip is the pivot. Both hands track local points on the same weapon.
    const handX = -0.8;
    const held = loadout?.held.definition;
    const handY = lerp(held?.gripY ?? -5, held?.slot === "secondary" ? 0 : -1.8, release);
    // Draw the magazine out to the left, clear of the helmet.
    const leftX = x + handX * cos - handY * sin - pull * 5.5;
    const leftY = y + handX * sin + handY * cos - pull * 0.4;
    return {
      x, y, angle,
      rightX: x + 0.8 * cos, rightY: y + 0.8 * sin,
      leftX: lerp(leftX, -5.2, pouch),
      leftY: lerp(leftY, 0.6, pouch),
      magazine: smoothStep(0, 0.65, pull) * (1 - smoothStep(0.55, 1, pouch)),
      magazineAngle: 0.75 + 0.6 * pull,
      empty: pull > 0,
      pouch,
    };
  }

  function drawSleeve(side, handX, handY, fold) {
    const elbowX = side * (side < 0 ? 5 + fold * 2.5 : 6);
    const elbowY = side < 0 ? (handY - 1) * 0.55 : -2.8;
    bctx.lineJoin = "round";
    bctx.lineCap = "round";
    bctx.beginPath();
    bctx.moveTo(side * 5, side < 0 ? -0.6 : 0.4);
    bctx.lineTo(elbowX, elbowY);
    bctx.lineTo(handX, handY);
    for (const [width, color] of [[3.6, "#111410"], [2.7, "#29462b"], [1.4, "#527e44"]]) {
      bctx.lineWidth = width;
      bctx.strokeStyle = color;
      bctx.stroke();
    }
  }

  function drawGlove(x, y, { bctx, operator }, hand, angle, kind) {
    if (operator) return operator.glove(x, y, hand, angle, kind);
    bctx.fillStyle = "#100f12";
    bctx.fillRect(x - 1.4, y - 1.3, 2.8, 2.6);
    bctx.fillStyle = "#494750";
    bctx.fillRect(x - 1, y - 0.9, 2, 1.7);
    bctx.fillStyle = "#e4b47a";
    bctx.fillRect(x - 0.8, y - 1, 1.5, 0.6);
  }

  function drawWeapon(pose, detached = false, rig = liveRig) {
    const { bctx, loadout } = rig;
    bctx.save();
    bctx.translate(pose.x, pose.y);
    bctx.rotate(pose.angle);
    if (pose.stow) {
      bctx.globalAlpha *= 1 - pose.stow;
      bctx.scale(1, 1 - 0.82 * pose.stow);
    }
    const model = loadout?.held.definition.art;
    const pistol = model === "pistol";
    const muzzle = 5.5 - (loadout?.held.muzzle ?? PLAYER_MUZZLE_OFFSET);
    const art = rig.operator?.weapons;
    // During a swap the drawn gun can differ from the one still active.
    const held = loadout?.held;
    const extended = art && loadout.hasPart("MAG", held);
    if (art) {
      // Keep the painted muzzle at the ballistic origin through recoil and swaps.
      const rail = model === "smg" && (loadout.hasPart("LASER", held) || loadout.hasPart("OPTIC", held));
      const gun = rail ? art.rail : art[model];
      const width = rail ? 3.65 : loadout.held.definition.artWidth;
      rig.operator.drawPart(gun, -width / 2, muzzle - 0.1, width, 1.75 - muzzle);
      if (!pose.empty) {
        const length = extended ? 2.2 : 1.2;
        rig.operator.drawPart(extended ? art.extended : art.magazine, -0.77, 0.23, 1.54, length);
      }
    } else {
      bctx.fillStyle = "#100f13";
      bctx.fillRect(-0.9, muzzle, 1.8, -muzzle + 1.5);
      bctx.fillRect(-1.2, pistol ? -5 : -6.5, 2.4, pistol ? 5.5 : 7);
      if (loadout && !pistol) {
        const front = model === "akm" ? -11 : -9;
        bctx.fillRect(-1.5, front, 3, -3 - front);
        bctx.fillStyle = model === "akm" ? "#914d2b" : "#595862";
        bctx.fillRect(-1.1, front + 0.4, 2.2, -5 - front);
        bctx.fillStyle = "#24212b";
        for (let y = -8; y < -5; y++) bctx.fillRect(-1.2, y, 2.4, 0.5);
      }
      bctx.fillRect(-1.1, muzzle + 0.5, 2.2, 1);
      bctx.fillStyle = "#494650";
      bctx.fillRect(-0.7, pistol ? -5 : -6, 1.4, pistol ? 5 : 6);
      bctx.fillStyle = "#c7c3d0";
      bctx.fillRect(-0.25, muzzle + 0.5, 0.5, pistol ? 4 : 9);
      bctx.fillRect(-0.7, muzzle + 1, 1.4, 0.5);
      bctx.fillStyle = pose.empty ? "#131318" : "#888590";
      bctx.fillRect(-1.1, -2.6, 1.6, 1.6);
    }
    loadout?.drawAttachments(bctx, muzzle, pistol, !!art);
    bctx.restore();

    if (detached) return;
    if (pose.magazine) {
      bctx.save();
      bctx.translate(pose.leftX, pose.leftY);
      bctx.rotate(pose.magazineAngle);
      bctx.scale(1, pose.magazine * (pistol ? 0.65 : 1));
      if (art) {
        const length = extended ? 5.75 : 4.5;
        rig.operator.drawPart(extended ? art.extended : art.magazine, -1.13, 0.5 - length, 2.26, length);
      } else {
        bctx.fillStyle = "#111015";
        bctx.fillRect(-1.1, -4, 2.2, 4.5);
        bctx.fillStyle = "#8f8d98";
        bctx.fillRect(-0.6, -3.5, 1.2, 3.5);
        bctx.fillStyle = "#e8c981";
        bctx.fillRect(-0.6, -3.5, 1.2, 0.6);
      }
      bctx.restore();
    }
    drawGlove(pose.rightX, pose.rightY, rig, 1, pose.rightWrist, "grip");
    const support = pose.support ?? (pose.magazine || pose.pouch || !pistol ? "open" : "grip");
    drawGlove(pose.leftX, pose.leftY, rig, -1, pose.leftWrist, support);
  }

  function drawPlayerSprite(camX, camY, actor = player, rig = liveRig) {
    const { bctx, operator, combat, loadout, boarded } = rig;
    if (!operator && !playerFrameReady) return false;
    bctx.save();
    bctx.translate(actor.x - camX, actor.y - camY);
    const sliding = actor.dodge?.slide && !boarded;
    if (combat && actor.rollT > 0 && !boarded && !sliding) {
      combat.roll(bctx, actor);
      bctx.restore();
      return true;
    }
    if (sliding) combat.slide(bctx,actor);
    else if ((!combat?.kicking && actor.melee?.kind !== "kick" && !actor.melee?.move) || boarded || loadout?.switching) {
      if ((actor.stepping || actor.sneaking) && actor.hp > 0) drawPlayerLegs(actor, rig);
      else if (operator) {
        bctx.save();
        bctx.rotate(actor.angle + Math.PI / 2);
        if (rig.landing?.bend) {
          const {bend,brace}=rig.landing;
          for (const side of [-1,1]) {
            const foot=(side<0?-.85:3.6)-3*brace;
            operator.leg(side,(side<0?-1.3:1.5)-6*bend,foot,
              side*(3+1.8*bend),side*(3.6+2.8*bend),side*.28*bend);
          }
        } else {
          operator.leg(-1, -1.3, -0.85);
          operator.leg(1, 1.5, 3.6);
        }
        bctx.restore();
      }
    }
    bctx.globalAlpha = actor.hp <= 0 ? 0.55 : 1;
    const duration = actor.reloadDuration ?? loadout?.active.reloadTime ?? RELOAD_TIME;
    const pose = weaponPose(1 - actor.reloadT / duration, loadout);
    if (loadout?.switching && !boarded) {
      bctx.rotate(actor.angle + Math.PI / 2);
      loadout.swapPose(pose);
    } else if (combat && !boarded) combat.pose(bctx, actor, loadout.active, pose);
    else bctx.rotate(actor.angle + Math.PI / 2);
    if (!sliding && actor.sneaking && !actor.melee && !actor.aiming && !actor.shootT) {
      const step = actor.stepping ? Math.sin(actor.stridePhase * 2 * Math.PI) : 0;
      bctx.translate(0.42 * step, -1.4 - 0.4 * step ** 2);
      bctx.rotate(0.055 * step);
      bctx.scale(0.93, 0.84);
    }
    if (rig.landing) {
      const {bend,reach}=rig.landing;
      bctx.translate(0,-2*bend);
      bctx.scale(1,1-.19*bend);
      pose.leftX+=(-5.6-pose.leftX)*reach;
      pose.leftY+=(-1.6-pose.leftY)*reach;
      pose.angle+=.76*reach;
      pose.x+=2.4*reach;
      pose.rightX+=2.4*reach;
    }
    const sleeve = operator?.sleeve ?? drawSleeve;
    pose.leftWrist = sleeve(-1, pose.leftX, pose.leftY, pose.pouch);
    pose.rightWrist = sleeve(1, pose.rightX, pose.rightY, 0);
    if (operator) {
      operator.torso();
      operator.head();
      soldier?.rim(bctx, "#bdeaffb8", 5.6, 1.95, -.75, .1);
    } else {
      bctx.drawImage(playerFrame, -PLAYER_SPRITE_SIZE / 2, -PLAYER_MUZZLE_OFFSET,
        PLAYER_SPRITE_SIZE, PLAYER_SPRITE_SIZE);
    }
    if (pose.knife || pose.unarmed) {
      if (pose.knife) combat.blade(bctx, pose);
      drawGlove(pose.leftX, pose.leftY, rig, -1, pose.leftWrist, "fist");
      drawGlove(pose.rightX, pose.rightY, rig, 1, pose.rightWrist, "grip");
    } else drawWeapon(pose, false, rig);
    bctx.restore();
    return true;
  }

  function directView(x, y, near = tuning.near) {
    return (sight && Math.hypot(x - player.x, y - player.y) <= tuning.clear) ||
      inPlayerVision(x, y, near);
  }

  function isVisibleToPlayer(x, y) {
    if (!tuning.fog) return !tactics?.blocked(player.x, player.y, x, y);
    return visibleBySight(x, y);
  }

  function visibleBySight(x, y) {
    return !tactics?.blocked(player.x, player.y, x, y) && (directView(x, y) || !!sight?.exposure(x, y)) &&
      hasLineOfSight(player.x, player.y, x, y, covers);
  }

  function isExploredAt(x, y, includeTeam = true) {
    const cx = Math.floor(x / EXPLORE_CELL);
    const cy = Math.floor(y / EXPLORE_CELL);
    if (cx < 0 || cy < 0 || cx >= EXP_W || cy >= EXP_H) return false;
    const source = explored[cy * EXP_W + cx];
    return source === PERSONAL_TERRAIN || (includeTeam && source === SHARED_TERRAIN);
  }

  function enemyShotTier(enemyX, enemyY) {
    // Extra scouting distance and gunshot reveals do not upgrade enemy accuracy.
    if (directView(enemyX, enemyY, combatTuning.near) && hasLineOfSight(player.x, player.y, enemyX, enemyY, covers)) {
      return SHOT_TIER_VISIBLE;
    }
    // A teammate's map update must not improve an enemy's aim or damage.
    if (isExploredAt(enemyX, enemyY, false) && hasLineOfSight(player.x, player.y, enemyX, enemyY, covers)) {
      return SHOT_TIER_GREY;
    }
    return SHOT_TIER_PERCEPTION;
  }

  function perceived(sound, x, y, hearRange) {
    const dx = sound.x - x;
    const dy = sound.y - y;
    const d = Math.hypot(dx, dy);
    const r = Math.min(sound.radius, hearRange);
    if (d > r) return 0;
    return sound.volume * (1 - d / r);
  }

  function getAimVector(camX, camY) {
    const worldX = camX + input.mouseBX;
    const worldY = camY + input.mouseBY;
    const dx = worldX - player.x;
    const dy = worldY - player.y;
    const v = norm(dx, dy);
    return { x: v.x, y: v.y, dx, dy };
  }

  function collectFile(file) {
    if (file.collected) return;
    file.collected = true;
    mission.collected++;
    const source = file.officer ?? player;
    emitSound("safe_pickup", source.x, source.y, 0.35, 260);
    tasks?.complete(file, alertness);
    audio.playAt("load", player.x, player.y, { base: 0.35, radius: 260, rate: 0.92 + rng() * 0.08 });
    if (mission.collected >= FILE_COUNT) spawnExtraction(file.officer ? { x: player.x, y: player.y } : file);
  }

  function nearestSafe(range) {
    let bestIdx = -1;
    let bestD2 = range * range;
    for (let i = 0; i < mission.safes.length; i += 1) {
      const s = mission.safes[i];
      if (s.collected || s.officer) continue;
      const dx = s.x - player.x;
      const dy = s.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2 && (!tasks || hasLineOfSight(player.x, player.y, s.x, s.y, covers))) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function inPlayerVision(wx, wy, near) {
    const dx = wx - player.x;
    const dy = wy - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > near) return false;
    const dir = { x: Math.cos(player.angle), y: Math.sin(player.angle) };
    const a = angleBetween(dir.x, dir.y, dx, dy);
    return a <= degToRad(tuning.fov) * 0.5;
  }

  function moveCircleWithCovers(x, y, r, dx, dy) {
    let nx = x + dx;
    let ny = y;
    for (let i = 0; i < covers.length; i += 1) {
      const c = covers[i];
      if (!circleIntersectsRect(nx, ny, r, c)) continue;
      const resolved = resolveCircleRect(nx, ny, r, c);
      nx = resolved.x;
    }

    ny = y + dy;
    for (let i = 0; i < covers.length; i += 1) {
      const c = covers[i];
      if (!circleIntersectsRect(nx, ny, r, c)) continue;
      const resolved = resolveCircleRect(nx, ny, r, c);
      ny = resolved.y;
    }

    // Clamp each axis at the deck edge, including during a fast roll.
    const coast = world?.harbor;
    if (coast && Math.min(ny, y) < coast.shore + r) {
      const pier = coast.piers.find(b => x >= b.x + r && x <= b.x + b.w - r);
      if (y < coast.shore + r && pier) nx = clamp(nx, pier.x + r, pier.x + pier.w - r);
      const deck = coast.piers.find(b => nx >= b.x + r && nx <= b.x + b.w - r);
      ny = Math.max(ny, (deck?.y ?? coast.shore) + r);
    }
    nx = clamp(nx, r, MAP_W - r);
    ny = clamp(ny, r, MAP_H - r);
    if (!villaMode) return {x:nx,y:ny};
    ({x:nx,y:ny} = world.summit.constrain(x, y, nx, ny, r));
    // Missing road is impassable to feet, but leaves fire and sight unobstructed.
    const gap = world.pass.gap;
    if (gap) {
      if (y > gap.y-r && y < gap.y+gap.h+r) {
        if (x <= gap.x-r) nx = Math.min(nx,gap.x-r);
        if (x >= gap.x+gap.w+r) nx = Math.max(nx,gap.x+gap.w+r);
      }
      if (nx > gap.x-r && nx < gap.x+gap.w+r) {
        if (y <= gap.y-r) ny = Math.min(ny,gap.y-r);
        if (y >= gap.y+gap.h+r) ny = Math.max(ny,gap.y+gap.h+r);
      }
    }
    return { x: nx, y: ny };
  }

  function findCoverForHug(px, py) {
    let best = null;
    let bestP = null;
    let bestD = COVER_ATTACH_DIST + 1;
    for (let i = 0; i < covers.length; i += 1) {
      const c = covers[i];
      const p = nearestPointOnRect(px, py, c);
      const d = Math.hypot(px - p.x, py - p.y);
      if (d < bestD) {
        bestD = d;
        best = c;
        bestP = p;
      }
    }
    if (!best || !bestP) return null;
    return { cover: best, point: bestP, dist: bestD };
  }

  function patrolPathOpen(x, y, point, pad = ENEMY_RADIUS + 1) {
    if (villaMode) {
      const gap = world.pass.gap;
      if (gap && raycastRect(x,y,point.x-x,point.y-y,gap,1,pad) !== null) return false;
      const steps = Math.ceil(Math.hypot(point.x - x, point.y - y) / 6) || 1;
      for (let i = 0; i <= steps; i++) {
        if (world.summit.distance(x + (point.x-x)*i/steps, y + (point.y-y)*i/steps) < pad) return false;
      }
    }
    if (world?.harbor && Math.min(y, point.y) <= world.harbor.shore + ENEMY_RADIUS + 1 &&
        world.harbor.water.some(b => raycastRect(x, y, point.x - x, point.y - y, b, 1, ENEMY_RADIUS + 1) !== null)) return false;
    return !covers.some(box =>
      raycastRect(x, y, point.x - x, point.y - y, box, 1, pad) !== null
    );
  }

  function addEnemy(x, y, patrolIdx, duty = null) {
    const tacticSide = rng() < 0.5 ? -1 : 1;
    state.enemies.push({
      id: `${state.time.toFixed(2)}-${Math.floor(rng() * 1e9)}`,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: rng() * Math.PI * 2,
      hp: tuning.hp,
      state: "patrol", // patrol | alert | engage
      aware: 0,
      investigateX: x,
      investigateY: y,
      patrolIdx,
      patrolDir: rng() < 0.5 ? -1 : 1,
      patrolWaitT: 0,
      coverX: x,
      coverY: y,
      coverT: 0,
      flankT: 0,
      tacticSide,
      shootCd: 0,
      footT: 0,
      knockT: 0,
      knockVX: 0,
      knockVY: 0,
      shootT: 0,
      hitT: 0,
      spotCd: 0,
    });
    const e = state.enemies.at(-1);
    roles?.spawn(e, tuning, duty ? (duty.kind === "sniper" ? "sniper" : "regular") : undefined);
    if (duty) {
      e.angle = duty.angle;
      e.duty = { ...duty, index: 0 };
    }
    armory?.equip(e, tuning);
  }

  function resetAirfield() {
    mission.airfield = !vipTeam || mission.airfieldLost || mission.siege ? null : window.villaAirfield.defense(world, mulberry32(world.seed ^ 0x714d),
      patrolPlan, duty => addEnemy(duty.home.x, duty.home.y, -1, duty));
  }

  function sabotage(point, label) {
    point.destroyedAt = state.time;
    vipTeam.plan.escapePlanner.invalidate();
    vipTeam.changed = true;
    window.villaVip.warn(vipTeam,null,null,tuning,radio);
    if (!mission.siege) {
      mission.airfield = null;
      alertness.lockdown();
      mission.siege = window.villaAirfield.siege(world, mulberry32(world.seed ^ 0x74ce),
        patrolPlan, duty => addEnemy(duty.home.x, duty.home.y, -1, duty));
      radio.send("urgent","最高警戒！敌军将持续增援爆炸区域。");
    }
    mission.siege.join(point,label);
    patrolPlan.invalidate();
  }

  function collapseBridge() {
    const p = world.pass;
    p.destroyed = true;
    p.gap = {x:p.x-p.width/2-5,y:p.y-20,w:p.width+10,h:40};
    // Keep survivors and downed squadmates on the nearest intact lip.
    for (const a of [...(allies?.team ?? [player]), ...state.enemies]) {
      const r = a===player ? PLAYER_RADIUS : ENEMY_RADIUS;
      if (Math.abs(a.x-p.x)<p.gap.w/2+r && Math.abs(a.y-p.y)<p.gap.h/2+r)
        a.y = p.y+(a.y>p.y?1:-1)*(p.gap.h/2+r+2);
      if (a.duty && !a.party) a.duty.path = null;
    }
    sabotage(p,"公路桥");
    radio.send("urgent","公路桥已炸断，山路中断。");
    if (mission.vipKilled) refreshPickups();
  }

  function pickupRadius(point) {
    // Even at the minimum debug setting the call ring must reach the cabin door.
    return !point.sled && !point.road && !world.helicopter.cleared ? Math.max(tuning.pickupRadius, world.pickupAccess.y-world.pickup.y) : tuning.pickupRadius;
  }

  function refreshPickups() {
    const current = mission.extract;
    const available = [world.pickup, world.roadPickup].filter(p =>
      p.road ? !world.pass.destroyed : !world.helicopter.destroyed);
    if (!available.length) available.push({...world.sled,id:"S1",sled:true});
    mission.pickups = available.map(p => mission.pickups.find(ex => ex.id === p.id) ?? {
      ...p, phase:p.sled?"sled":"return", active:true, tLeft:Infinity, approach:0, held:0,
      secured:!p.road && !p.sled && mission.airfield?.phase==="secured", radius:pickupRadius(p),
    });
    // A pending call survives damage to the other route. Never transfer an
    // in-progress arrival or its countdown to a different vehicle.
    if (current && !mission.pickups.includes(current)) {
      current.active = false;
      extractionView.resetPickup();
      if (!current.road) audio.voices?.cancelPickup();
      if (current.phase !== "return") radio.send("urgent", "接应路线已中断，本次呼叫取消。");
    }
    mission.extract = mission.pickups.includes(current) ? current : mission.pickups[0] ?? null;
    mission.extractReady = !!mission.extract;
    if (mission.extract.sled && current!==mission.extract) {
      radio.send("urgent","机场和公路桥均已毁。前往金色 S1 坡口，按 E 展开雪橇撤离。");
    }
  }

  function pickupOptions() {
    return villaMode && mission.extract.phase==="return" ? mission.pickups : [mission.extract];
  }

  function resolveVillaTarget(dt, camX, camY) {
    if (!vipTeam || state.gameOver) return;
    if (world.helicopter.destroyed && !mission.airfieldLost) {
      sabotage(world.pickup,"机场");
      mission.airfieldLost = true;
      mission.airfield = null;
      radio.send("urgent", "私人直升机已被炸毁，机场无法接应。");
      tactics.notice("机场已毁");
      if (mission.vipKilled) refreshPickups();
    }
    const team = allies?.team ?? [player];
    const hidden = p => !sight.inside(p, camX, camY, -24) && !visibleBySight(p.x,p.y) &&
      team.every(a => a.hp <= 0 || Math.hypot(a.x-p.x,a.y-p.y) > 315);
    mission.siege?.tick(dt,state.enemies,tuning,hidden,radio);
    if (mission.vipKilled) return;
    if (vipTeam.phase === "escaped") {
      mission.vipEscaped = true;
      state.win = false;
      state.gameOver = true;
    } else if (vipTeam.vip.hp <= 0) {
      mission.vipKilled = true;
      tactics.notice("VIP 已击毙", 2);
      if (vipTeam.phase==="drive") {
        vipTeam.stopped={...vipTeam.vehicle,x:vipTeam.vip.x,y:vipTeam.vip.y};
        vipTeam.vehicle=null;
      }
      refreshPickups();
      // The VIP kill ends early-capture waves only. Sabotage persists.
      mission.airfield = null;
    } else if (mission.airfield) {
      mission.airfield.tick(dt, state.enemies, team, tuning, hidden, radio, mission.charges?.mounting);
    }
  }

  function deployVip(reset = false) {
    mission.pickups = [];
    if (reset) {
      redraw();
      if (mission.extract) {
        extractionView.resetPickup();
        mission.extract = null;
        mission.extractReady = false;
      }
      planVip(world);
      for (const e of state.enemies) if (e.party) sight.shots.delete(e.id);
      state.enemies = state.enemies.filter(e => !e.party);
      state.corpses = state.corpses.filter(body => !body.party);
    }
    for (const d of world.vipPlan?.members ?? []) addEnemy(d.home.x, d.home.y, -1, d);
    mission.vipActive = !!world.vipPlan;
    if (reset && !mission.vipActive) {
      mission.charges = null;
      delete tactics.count.c4;
    } else if (reset && !mission.charges) setupCharges();
    mission.vipEscaped = false;
    mission.vipKilled = false;
    mission.airfieldLost = !!world.helicopter.destroyed;
    vipTeam = window.villaVip.start(world.vipPlan, state.enemies, tuning, mulberry32(world.seed ^ 0x2345));
    if (!vipTeam) extractionView.finishArrival();
    if (reset && (!vipTeam || !mission.airfield)) resetAirfield();
  }

  function redeploy() {
    if (!villaMode) return;
    redraw();
    squads.reset(state.enemies);
    state.enemies = state.enemies.filter(e => e.party);
    state.corpses = state.corpses.filter(body => body.party);
    state.bullets = state.bullets.filter(b => b.owner === "player");
    state.sounds = [];
    state.edgeIndicators = [];
    state.heardPings = [];
    sight.shots.clear();
    world.guards = window.villaGuards.deploy(world, tuning, rng, raycastRect, player);
    for (const d of world.guards) addEnemy(d.home.x, d.home.y, -1, d);
    if (!mission.extract) resetAirfield();
  }

  function spawnEnemy() {
    if (villaMode) return;
    if (state.enemies.length >= (siege?.limit ?? alertness?.limit ?? tuning.limit)) return;
    const reinforcement = siege?.reinforcement(player, state.enemies, visibleBySight);
    if (siege && !reinforcement) return;
    for (let t = 0; t < 30; t += 1) {
      let x = reinforcement?.x ?? rngInt(rng, 2, MAP_W - 2);
      let y = reinforcement?.y ?? rngInt(rng, 2, MAP_H - 2);
      let origin = -1;
      if (!reinforcement && patrolPoints.length > 0) {
        origin = Math.floor(rng() * patrolPoints.length);
        const p = patrolPoints[origin];
        x = clamp(p.x + (rng() * 2 - 1) * 38, 2, MAP_W - 2);
        y = clamp(p.y + (rng() * 2 - 1) * 38, 2, MAP_H - 2);
      }
      const dx = x - player.x;
      const dy = y - player.y;
      if (!reinforcement && dx * dx + dy * dy < 420 * 420) continue;
      if (inWater(x, y, ENEMY_RADIUS + 2)) continue;
      let blocked = false;
      for (let i = 0; i < covers.length; i += 1) {
        if (circleIntersectsRect(x, y, ENEMY_RADIUS + 2, covers[i])) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      if (portRound && !siege && (origin < 0 || !patrolPathOpen(x, y, patrolPoints[origin]) ||
          state.enemies.some(e => Math.hypot(e.x - x, e.y - y) < 100))) continue;
      const patrolIdx = portRound ? origin :
        (patrolPoints.length > 0 ? Math.floor(rng() * patrolPoints.length) : -1);
      addEnemy(x, y, patrolIdx);
      if (siege) siege.mobilize(state.enemies.at(-1));
      else patrolPlan?.assign(state.enemies.at(-1), state.enemies, false);
      return;
    }
  }

  function fireBullet(owner, x, y, dirx, diry, spreadDeg, damage, meta = null) {
    const spread = degToRad(spreadDeg);
    const ang = Math.atan2(diry, dirx) + (rng() * 2 - 1) * spread;
    const vx = Math.cos(ang) * BULLET_SPEED;
    const vy = Math.sin(ang) * BULLET_SPEED;
    const b = { owner, x, y, vx, vy, ttl: BULLET_TTL, damage };
    if (meta && typeof meta === "object") Object.assign(b, meta);
    if (owner === "player" && loadout?.active.drift != null) {
      b.drift = loadout.trajectory(ang, BULLET_SPEED, player.aiming ? Math.atan2(diry, dirx) : null);
    }
    state.bullets.push(b);
  }

  function playerReload() {
    const gun = loadout?.active ?? player;
    if (player.dodge || loadout?.switching || player.reloadT > 0) return;
    if (gun.ammo >= (gun.capacity ?? MAG_SIZE)) return;
    if (gun.reserve <= 0) return;
    // Keep animation, audio and ammo transfer on the same clock across F2 edits.
    player.reloadDuration = gun.reloadTime ?? RELOAD_TIME;
    player.reloadT = player.reloadDuration;
    player.reloadPending = true;
    emitSound("reload", player.x, player.y, 0.45, 240);
    // Preserve the gameplay random sequence while V2 synchronizes clips to the reload animation.
    const rate = 0.98 + rng() * 0.04;
    if (!loadout) audio.playAt("load", player.x, player.y, { base: 0.55, radius: 520, rate });
  }

  function canMelee() {
    return !player.melee && !tactics?.busy && !loadout?.switching && player.hp > 0 &&
      player.rollT <= 0 && player.reloadT <= 0 && player.interactIdx < 0;
  }

  function meleePathClear(e) {
    if (!portRound) return hasLineOfSight(player.x, player.y, e.x, e.y, covers);
    return !covers.some(box => segIntersectsRect(player.x, player.y, e.x, e.y, box));
  }

  function meleeTarget(aim, forceKick = false) {
    if (!canMelee()) return null;
    const facing = aim.x || aim.y ? aim : { x: Math.cos(player.angle), y: Math.sin(player.angle) };
    let best = null;
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.down || (e===vipTeam?.vip && vipTeam.vehicle)) continue;
      const dx = e.x - player.x, dy = e.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (portRound ? distance > KICK_RANGE : distance >= KICK_RANGE) continue;
      const forward = dx * facing.x + dy * facing.y;
      if (portRound && forward < -1e-9) continue;
      // Positive dot means the player is behind the target.
      const dot = dx * Math.cos(e.angle) + dy * Math.sin(e.angle);
      const behind = distance > 0 && dot >= distance * 0.5 - 1e-9;
      const silent = behind && !forceKick && player.knifeCd <= 0 &&
        (portRound ? distance <= KNIFE_RANGE : distance < KNIFE_RANGE) &&
        e.state === "patrol" && e.aware <= 0.01 && !(e.recognition >= 1);
      let move = null;
      if (!silent) {
        if (player.kickCd > 0 || player.stamina < MELEE_COST) continue;
        if (portRound && dot > -distance * 0.5 + 1e-9) {
          if (distance > THROW_RANGE) continue;
          move = behind ? REAR_THROW : SIDE_THROW;
        } else if (!portRound && forward < distance * 0.5) continue;
      }
      // Classic V prioritizes stealth. V2 always takes the nearest valid target.
      if (best) {
        const prioritizeStealth = !portRound && best.silent !== silent;
        if (prioritizeStealth ? best.silent : best.distance <= distance) continue;
      }
      if (!meleePathClear(e)) continue;
      best = { target: e, distance, silent, move, angle: Math.atan2(dy, dx),
        side: Math.sign(dx * Math.sin(e.angle) - dy * Math.cos(e.angle)) || 1 };
    }
    return best;
  }

  function startMelee(aim, forceKick) {
    const choice = meleeTarget(aim, forceKick);
    if (!choice) return;
    const { silent, move } = choice;
    const variants = silent ? ["twist", "knife"] : move?.kinds;
    const kind = variants ? variants[Math.random() < 0.5 ? 0 : 1] : "kick";
    const duration = move?.duration ?? (kind === "kick" ? 0.45 : kind === "twist" ? 0.9 : 0.7);
    player.melee = { ...choice, kind, grab: silent || !!move, duration, age: 0,
      contact: move ? duration * 0.45 : silent ? duration * 0.62 : 0.14 };
    player.actionLockT = duration;
    if (silent) player.knifeCd = 1;
    else {
      player.kickCd = 2;
      player.stamina -= MELEE_COST;
      if (!player.stamina) player.staminaExhaustT = STAMINA_EXHAUST_SECONDS;
    }
  }

  function updateMelee(dt) {
    const m = player.melee;
    if (!m) return;
    const before = m.age;
    m.age += dt;
    if (m.age + 1e-9 >= m.duration) player.melee = null;
    const e = m.target;
    if (before >= m.contact || m.age < m.contact || e.hp <= 0) return;
    const dx = e.x - player.x, dy = e.y - player.y;
    const range = m.move ? THROW_RANGE : m.silent ? KNIFE_RANGE : KICK_RANGE;
    if (Math.hypot(dx, dy) > range || !meleePathClear(e)) return;
    m.hit = true;
    if (portRound && m.kind === "kick") playAction("kick", e);
    else audio.meleeCue?.(m.kind);
    if (m.silent) {
      e.hp = 0;
      e.impactAngle = m.angle;
      emitSound("knife_silent", player.x, player.y, 0.08, 80);
      return;
    }
    emitSound("kick", player.x, player.y, 0.55, 260);
    if (m.move) {
      hurt(e, Math.max(0, Math.min(m.move.damage, e.hp - 1)), dx, dy);
      e.stagger = m.move.stun;
      e.knockT = e.vx = e.vy = 0;
      // Guide a pulled target past the shoulder instead of onto the player's feet.
      const sideways = m.kind === "pull" || m.kind === "hipThrow";
      const fallAngle = m.angle + (sideways ? m.side * Math.PI / 2 : 0);
      const landing = moveCircleWithCovers(e.x, e.y, ENEMY_RADIUS, 3 * Math.cos(fallAngle), 3 * Math.sin(fallAngle));
      e.x = landing.x;
      e.y = landing.y;
      e.down = e === vipTeam?.vip ? { vip: true, angle: e.angle, age: 0 }
        : soldier.fall(e, covers, fallAngle);
      e.down.duration = m.move.stun;
      playAction("bodyFall", e);
    } else {
      hurt(e, 5, dx, dy);
      e.stagger = 1.2;
      e.knockT = 0.22;
      e.knockVX = Math.cos(m.angle) * 210;
      e.knockVY = Math.sin(m.angle) * 210;
    }
    e.state = "alert";
    e.investigateX = player.x;
    e.investigateY = player.y;
    e.prepare = e.aimProgress = 0;
  }

  function playAction(name, actor) {
    audio.effects?.cue?.(name, actor.x, actor.y, player, tuning);
  }

  function dodgeSound(actor, slide) {
    const snow = slide && world.snow && world.onSnow(actor.x, actor.y);
    playAction(slide ? (snow ? "snowSlide" : "slide") : "roll", actor);
  }

  function dodgeTrail(x,y,d) {
    const outdoors = !world.buildings?.some(b=>x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h);
    const weather = scene?.weather ?? villaWeather;
    const wet = weather?.rainIntensity ?? (["小雨","大雨","雷暴"].includes(tuning.weather) ? 1 : 0);
    combat.trail(x,y,Math.atan2(-d.y,-d.x),outdoors && wet>0,outdoors && world.snow,d.slide);
  }

  function playerRoll(dirx, diry) {
    if (player.rollCd > 0) return;
    if (player.actionLockT > 0) return;
    const n = norm(dirx, diry);
    if (Math.abs(n.x) + Math.abs(n.y) < 0.01) {
      n.x = Math.cos(player.angle);
      n.y = Math.sin(player.angle);
    }
    if (portRound) {
      if (player.rollT>0 || loadout.switching || player.interactIdx>=0) return;
      const slide = !!(dirx || diry) && (isDown("ShiftLeft") || isDown("ShiftRight")) &&
        !player.aiming && !input.rmb && player.stamina>0 && player.staminaExhaustT<=0;
      cancelAim();
      window.portDodge.begin(player,n,slide,tuning);
      dodgeSound(player, slide);
      player.dodgeFlashUntil = state.time + .08;
      nextPanel = 0;
      dodgeTrail(player.x,player.y,player.dodge);
      emitSound("roll",player.x,player.y,.42,220);
      return;
    }
    player.rollT = 0.34;
    player.rollCd = 0.95;
    player.invulnT = 0.34;
    player.vx = n.x * PLAYER_ROLL_SPEED;
    player.vy = n.y * PLAYER_ROLL_SPEED;
    combat?.dust(player.x, player.y, Math.atan2(-n.y, -n.x));
    emitSound("roll", player.x, player.y, 0.42, 220);
  }

  function toss(targetX, targetY) {
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const d = Math.hypot(dx, dy);
    const maxDist = 420;
    const t = d > maxDist ? maxDist / d : 1;
    const x = player.x + dx * t;
    const y = player.y + dy * t;

    if (player.tossECd > 0) return;
    player.tossECd = 2.2;
    emitSound("toss_e", x, y, 0.92, 520);
    combat?.toss(player, x, y);
  }

  function updatePlayer(dt, camX, camY) {
    if (loadout) loadout.tick(dt, player, input);
    else player.aiming = input.rmb === true;
    const gun = loadout?.active ?? player;
    const automatic = gun.fullAuto && input.lmb;
    // Preserve fractional frame time across consecutive shots, never across idle time.
    const clickBuffer = gun.definition?.clickBuffer ?? 0;
    const bufferedClick = clickBuffer > 0 && input.lmbPressed;
    const overrun = (automatic || (bufferedClick && dt <= clickBuffer)) && player.fireCd > 0
      ? Math.min(0, player.fireCd - dt) : 0;
    updateMelee(dt);
    player.blocking = !portRound && !player.dodge && !player.melee && isDown("KeyF");

    if (player.reloadT > 0) {
      player.reloadT = Math.max(0, player.reloadT - dt);
      if (loadout) audio.syncReload?.(gun.definition, player.reloadT, player.reloadDuration);
    }
    if (player.fireCd > 0) player.fireCd = Math.max(0, player.fireCd - dt);
    if (loadout && player.fireCd < 1e-9) player.fireCd = 0;
    if (portRound && player.rollCd > 0 && player.rollCd <= dt + 1e-9) {
      player.dodgeFlashUntil = state.time + .15;
    }
    if (player.rollCd > 0) player.rollCd = Math.max(0, player.rollCd - dt);
    if (portRound && player.rollCd < 1e-9) player.rollCd = 0;
    if (!player.dodge && player.rollT > 0) player.rollT = Math.max(0, player.rollT - dt);
    if (player.invulnT > 0) player.invulnT = Math.max(0, player.invulnT - dt);
    player.actionLockT = player.melee ? player.melee.duration - player.melee.age : 0;
    if (player.knifeCd > 0) player.knifeCd = Math.max(0, player.knifeCd - dt);
    if (player.kickCd > 0) player.kickCd = Math.max(0, player.kickCd - dt);
    if (player.tossECd > 0) player.tossECd = Math.max(0, player.tossECd - dt);
    if (player.stepT > 0) player.stepT = Math.max(0, player.stepT - dt);
    if (player.shootT > 0) player.shootT = Math.max(0, player.shootT - dt);
    if (player.hitT > 0) player.hitT = Math.max(0, player.hitT - dt);
    if (player.staminaExhaustT > 0) {
      player.staminaExhaustT = Math.max(0, player.staminaExhaustT - dt);
      if (player.staminaExhaustT <= 0) {
        player.stamina = STAMINA_MAX;
      }
    }

    if (player.reloadPending && player.reloadT <= 0) {
      player.reloadPending = false;
      const need = (gun.capacity ?? MAG_SIZE) - gun.ammo;
      if (need > 0 && gun.reserve > 0) {
        const take = Math.min(need, gun.reserve);
        gun.ammo += take;
        gun.reserve -= take;
      }
    }

    if (player.interactIdx >= 0) {
      const file = mission.safes[player.interactIdx];
      const outside = Math.hypot(file.x - player.x, file.y - player.y) > SAFE_RANGE;
      const cancel = !isDown("KeyE") || file.collected || outside ||
        (tasks && !hasLineOfSight(player.x, player.y, file.x, file.y, covers));
      if (!cancel) player.interactT += dt;
      if (cancel || (tasks ? player.interactT + 1e-9 >= tasks.duration(file) : player.interactT >= 5)) {
        player.interactIdx = -1;
        player.interactT = 0;
        if (!cancel) collectFile(file);
      }
    }

    const aim = getAimVector(camX, camY);
    if (Math.abs(aim.dx) > 1e-6 || Math.abs(aim.dy) > 1e-6) {
      player.angle = Math.atan2(aim.y, aim.x);
    }

    let mx = 0;
    let my = 0;
    if (isDown("KeyW")) my -= 1;
    if (isDown("KeyS")) my += 1;
    if (isDown("KeyA")) mx -= 1;
    if (isDown("KeyD")) mx += 1;

    const move = norm(mx, my);
    player.hugging = false;
    const wantsSprint = (isDown("ShiftLeft") || isDown("ShiftRight")) && !player.aiming;
    const canSprint =
      wantsSprint &&
      (mx !== 0 || my !== 0) &&
      player.staminaExhaustT <= 0 &&
      player.stamina > 0 &&
      player.rollT <= 0 &&
      player.actionLockT <= 0 &&
      player.interactIdx < 0;
    player.sprinting = canSprint;
    if (canSprint) player.sneaking = false;
    if (player.sprinting) {
      player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN_PER_S * dt);
      if (player.stamina <= 0) {
        player.stamina = 0;
        player.sprinting = false;
        player.staminaExhaustT = STAMINA_EXHAUST_SECONDS;
      }
    }

    let speed = player.sneaking ? SNEAK_SPEED : PLAYER_WALK_SPEED;
    if (player.aiming) speed = loadout ? tuning.aimSpeed : PLAYER_AIM_SPEED;
    else if (player.sprinting) speed = PLAYER_SPRINT_SPEED;
    if (player.hugging) speed = PLAYER_COVER_SPEED;
    if (player.blocking) speed *= 0.75;
    if (player.reloadT > 0) speed *= 0.6;
    if (player.interactIdx >= 0) speed *= 0.08;
    if (player.actionLockT > 0) speed = 0;
    if (player.rollT > 0) speed = 0;

    if (player.rollT <= 0) {
      player.vx = move.x * speed;
      player.vy = move.y * speed;
    }

    const moved = Math.abs(player.vx) + Math.abs(player.vy) > 0.01;
    const dodging = player.dodge;
    const next = dodging ? window.portDodge.move(player,dt,PLAYER_RADIUS,moveCircleWithCovers,dodgeTrail) : moveCircleWithCovers(
      player.x,
      player.y,
      PLAYER_RADIUS,
      player.vx * dt,
      player.vy * dt
    );
    if (moved && !dodging && player.rollT <= 0 && player.stepT <= 0 &&
        (!portRound || next.x !== player.x || next.y !== player.y)) {
      player.stepT = player.sneaking ? 0.45 : 0.25;
      const footVol = player.hugging ? 0.12 : 0.22;
      const vol = player.sprinting ? footVol * 1.6 : footVol;
      emitSound("foot", player.x, player.y, player.sneaking ? 0.04 : vol, player.sneaking ? 7 : 180);
      if (player.sprinting) combat?.dust(player.x, player.y, Math.atan2(-player.vy, -player.vx));
    }

    if (!player.sprinting && !player.melee && player.staminaExhaustT <= 0 && player.stamina < STAMINA_MAX) {
      const regen = moved ? STAMINA_REGEN_WALK_PER_S : STAMINA_REGEN_IDLE_PER_S;
      player.stamina = Math.min(STAMINA_MAX, player.stamina + regen * dt);
    }

    const planted = !dodging && updateStride(next.x - player.x, next.y - player.y);
    if (dodging) player.stepping=false;
    player.x = next.x;
    player.y = next.y;
    if (planted && portRound) footContact(player, player.legAngle);

    // Cover hugging removed in favor of sprint on Shift.

    // Resume an empty-magazine reload only after sliding is finished.
    if (dodging?.reloadAfter && !player.dodge) playerReload();
    // Shooting
    const canShoot = !tactics?.busy && !loadout?.switching &&
      player.reloadT <= 0 && player.actionLockT <= 0 && (player.rollT <= 0 || (player.dodge?.slide && tuning.slideFire)) && player.interactIdx < 0;
    if ((loadout || player.melee) && !canShoot) input.lmbPressed = false;
    if ((input.lmbPressed || automatic) && canShoot) {
      // Keep just one early click until the cooldown expires. Holding never queues another.
      input.lmbPressed = bufferedClick && gun.ammo > 0 && player.fireCd > 0 && player.fireCd <= clickBuffer;
      if (gun.ammo > 0 && player.fireCd <= 0) {
        player.fireCd = 1 / (gun.rate ?? FIRE_RATE) + overrun;
        gun.ammo -= 1;
        let spread = loadout ? loadout.spread(player.dodge?.slide) : player.aiming ? AIM_SPREAD_DEG : HIP_SPREAD_DEG;
        if (player.sprinting && !player.dodge?.slide) spread *= SPRINT_SPREAD_MULT;
        const shotDir = !loadout && player.aiming ? aim : { x: Math.cos(player.angle), y: Math.sin(player.angle) };
        fireBullet("player", player.x, player.y, shotDir.x, shotDir.y, spread, gun.damage ?? BULLET_DAMAGE);
        loot?.cancel();
        loadout?.recordShot();
        player.shootT = 0.08;
        spawnMuzzleFlash(player.x, player.y, shotDir.x, shotDir.y, gun.muzzle ?? PLAYER_MUZZLE_OFFSET, gun.slot === "primary");
        playShot(gun.definition?.shot ?? "pistol", player.x, player.y, 0.96 + rng() * 0.08);
        scheduleShellDrop(player.x, player.y, shotDir.x, shotDir.y);
        emitSound("gun", player.x, player.y, 1.0, 440 * (loadout?.shotRange ?? 1));
        if (!gun.ammo) audio.effects?.play("empty", tuning, 0, 0, { delay: .09 });
        if (automatic && !gun.ammo) {
          if (player.dodge) player.dodge.reloadAfter = true;
          else playerReload();
        }
      } else if (gun.ammo <= 0) {
        if (player.dodge) player.dodge.reloadAfter = true;
        else playerReload();
      }
    }
  }

  function barrelInLane(a, target) {
    return props?.items.some(b => b.kind === "barrels" && !b.used &&
      segmentCircleHit(a, target.x - a.x, target.y - a.y, b, 10) <= 1);
  }

  function allyShot(a, target) {
    const dx = target.x - a.x, dy = target.y - a.y;
    if (barrelInLane(a, target)) return false;
    const dir = norm(dx, dy);
    fireBullet("ally", a.x, a.y, dir.x, dir.y, (a.support ? 8 : 6) * (a.entry?.slide ? tuning.aiSpread : 1), 22, { srcId: a.id });
    spawnMuzzleFlash(a.x, a.y, dir.x, dir.y, soldier.muzzle, true);
    audio.playAt("smg", a.x, a.y, { base: tuning.smgVolume / 160, radius: 700, rate: a.support ? .92 : 1.03 });
    emitSound("gun", a.x, a.y, 1, 440, a.id);
    return true;
  }

  let combatTuning = debug?.combatSettings() ?? tuning;

  function enemySenses(e) {
    const fighting = siege || mission.siege || e.combatT > 0 || e.confirmed || e.order ||
      e.state === "engage" || e.underFire > 0 || e.search?.origin?.rank === 3 ||
      (e.party && vipTeam && !["routine", "observe"].includes(vipTeam.phase));
    return fighting ? combatTuning : tuning;
  }

  function heavySnow() {
    return villaMode && (scene?.weather?.mode ?? villaWeather?.mode ?? tuning.weather) === "大雪";
  }

  function outsideRoom(p) {
    return !world.buildings.some(b => p.x >= b.x && p.x <= b.x+b.w && p.y >= b.y && p.y <= b.y+b.h);
  }

  function snowRange(senses) {
    // Snow and patrol are independent limits. Keep the VIP's own viewing range.
    const base = senses === tuning ? combatTuning.sight : senses.sight;
    return Math.min(senses.sight, Math.max(60, base * tuning.snowSight / 100));
  }

  function stepHearing(e, sound, range) {
    if (range <= 7 || !heavySnow() || !outsideRoom(e) || !outsideRoom(sound)) return range;
    return Math.max(7, range * tuning.snowHearing / 100);
  }

  // Prefer a nearby or recently firing opponent. Hold a visible target through
  // small distance changes so turning and aiming don't restart every frame.
  function enemyContact(e, halfFov, senses, snow) {
    let best = null, score = Infinity;
    for (const actor of allies?.team ?? [player]) {
      if (actor.hp <= 0) continue;
      const dx = actor.x - e.x, dy = actor.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d > senses.sight) continue;
      const cost = d - ((actor.id ?? "player") === e.focusId ? 42 : 0) - (actor.shootT > 0 ? 40 : 0);
      if (cost >= score) continue;
      const offset = angleBetween(Math.cos(e.angle), Math.sin(e.angle), dx, dy);
      if (offset > halfFov || !hasLineOfSight(e.x, e.y, actor.x, actor.y, covers) ||
          tactics?.blocked(e.x, e.y, actor.x, actor.y)) continue;
      // Keep the original recognition curve: shortening its denominator
      // would change close contacts as well as distant ones.
      let recognition = 1;
      if (snow && d > 60 && outsideRoom(e) && outsideRoom(actor)) {
        if (d > snowRange(senses)) continue;
        recognition -= (1 - tuning.snowRecognition / 100) * Math.min(1,(d-60)/120);
      }
      score = cost;
      best = { actor, d, offset, recognition };
    }
    return best;
  }

  function inFireArea(e, camX, camY, actor = player) {
    if (tuning.screenOnly && !sight.inside(e, camX, camY)) return false;
    const range = tuning.circle ? Math.min(tuning.range, tuning.circleRadius) : tuning.range;
    return Math.hypot(e.x - actor.x, e.y - actor.y) <= Math.min(range, combatTuning.sight);
  }

  function markContact(e, kind) {
    let mark = state.edgeIndicators.find(p => p.id === e.id);
    if (!mark) {
      mark = { id: e.id };
      state.edgeIndicators.push(mark);
      if (state.edgeIndicators.length > 8) state.edgeIndicators.shift();
    }
    Object.assign(mark, { x: e.x, y: e.y, kind, t: .55 });
  }

  function updateEnemies(dt, camX = clamp(player.x - BASE_W / 2, 0, MAP_W - BASE_W),
      camY = clamp(player.y - BASE_H / 2, 0, MAP_H - BASE_H)) {
    sight?.tick(dt);
    if (vipTeam) window.villaVip.assignCover(vipTeam, dt, tuning);
    const patrols = villaMode ? state.enemies.filter(e => !e.party) : state.enemies;
    squads?.tick(dt, villaMode ? patrols.filter(e => e.duty.kind !== "airfield") : patrols, tuning);
    const cues = villaMode ? patrolPlan.listen(patrols, state.sounds, tuning, searchPlan) : null;
    const snow = heavySnow();
    let seen = false;
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i];
      if (e.hp <= 0) continue;
      if (e === vipTeam?.vehicle?.driver) continue;
      if (e === vipTeam?.vip && vipTeam.vehicle) {
        window.villaVip.travel(vipTeam,dt,radio);
        continue;
      }
      coverPlan?.tickEntry(e, dt);
      survival?.tickDanger(e,tuning,dt);
      e.shootCd = Math.max(0, e.shootCd - dt);
      e.aware = Math.max(0, e.aware - dt);
      e.patrolWaitT = Math.max(0, e.patrolWaitT - dt);
      e.coverT = Math.max(0, e.coverT - dt);
      e.flankT = Math.max(0, e.flankT - dt);
      e.footT = Math.max(0, e.footT - dt);
      e.shootT = Math.max(0, e.shootT - dt);
      e.hitT = Math.max(0, e.hitT - dt);
      e.spotCd = Math.max(0, e.spotCd - dt);
      if (player.melee?.grab && player.melee.target === e && !player.melee.hit) {
        coverPlan?.cancelEntry(e);
        continue;
      }
      if (e.stagger > 0) {
        const travel = Math.min(e.knockT, dt);
        // Keep each push shorter than the collision radius, even at low frame rates.
        const steps = Math.ceil(Math.hypot(e.knockVX, e.knockVY) * travel / (ENEMY_RADIUS * 0.8));
        for (let j = 0; j < steps; j++) {
          const next = moveCircleWithCovers(e.x, e.y, ENEMY_RADIUS,
            e.knockVX * travel / steps, e.knockVY * travel / steps);
          e.x = next.x;
          e.y = next.y;
        }
        soldier?.update(e, 0, 0, dt);
        e.vx = e.vy = 0;
        e.stagger = Math.max(0, e.stagger - dt);
        e.knockT -= travel;
        if (e.down) {
          // Fold back into a standing pose over the final half second.
          e.down.age = Math.min(soldier.fallTime, (e.down.duration - e.stagger) * 1.5,
            e.stagger * soldier.fallTime / 0.5);
          if (e.stagger < 1e-9) e.down = null;
        }
        continue;
      }
      e.knockT = Math.max(0, e.knockT - dt);
      if (e.flashT > 0) {
        e.confirmed = e.recognizing = false;
        e.recognition = e.prepare = e.aimProgress = 0;
        e.vx = e.vy = 0;
        soldier.update(e, 0, 0, dt);
        continue;
      }

      const principal = e === vipTeam?.vip;
      const sentry = e.duty?.kind === "airfield";
      const halfFov = degToRad(ENEMY_FOV_DEG) * 0.5;
      e.combatT = Math.max(0, (e.combatT || 0) - dt);
      const senses = enemySenses(e);
      if (principal) {
        const glimpse = enemyContact(e, degToRad(tuning.vipFov) / 2, { sight: tuning.vipSight }, snow);
        window.villaVip.observe(vipTeam, glimpse, dt, tuning, radio);
      }
      const candidate = !principal && enemyContact(e, halfFov, senses, snow);
      const contact = !!candidate;
      const opponent = candidate?.actor ?? player;
      const d = candidate?.d ?? Math.hypot(e.x - player.x, e.y - player.y);
      const offset = candidate?.offset ?? halfFov;
      if (contact) {
        if (e.focusId !== undefined && e.focusId !== (opponent.id ?? "player")) {
          e.recognition = e.prepare = e.aimProgress = 0;
        }
        e.focusId = opponent.id ?? "player";
      }
      const aimTime = principal ? null : sight ? window.portDetection.update(e, opponent, senses, dt, contact, d, offset / halfFov, candidate?.recognition)
        : contact ? dt : null;
      e.confirmed = aimTime !== null;
      if (villaMode && !e.party && e.confirmed) alertness.contact(e,opponent);
      if (vipTeam && e.party && !principal && (e.confirmed || e.hitT > 0)) {
        window.villaVip.warn(vipTeam, e, e.confirmed ? opponent : null, tuning, radio);
      }
      if (!villaMode && !siege && e.recognizing && e.recognition >= tuning.observeAt / 100) {
        e.observation = { x: opponent.x, y: opponent.y, rank: 1, kind: "glimpse" };
      } else if (e.observation) {
        if (!contact && !siege && !villaMode && !e.search && !e.lastSeen && !e.order) e.lastSeen = e.observation;
        e.observation = null;
      }
      const offscreen = sight ? !sight.inside(e, camX, camY, 0) :
        Math.abs(e.x - player.x) > BASE_W / 2 - 22 || Math.abs(e.y - player.y) > BASE_H / 2 - 22;
      if ((e.confirmed || (e.recognizing && tuning.detectionCue)) &&
          (offscreen || (sight && !isVisibleToPlayer(e.x, e.y)))) {
        markContact(e, e.confirmed ? "spot" : e.recognition >= tuning.observeAt / 100 ? "observe" : "suspect");
      }
      if (!e.party && !sentry && aimTime !== null) squads?.report(e, opponent.x, opponent.y, tuning);
      const previousThreat = e.dodge?.threat;
      const wasReloading = e.ammo?.reload;
      const response = principal ? null : survival?.step(e, aimTime !== null ? opponent : null, tactics.flights, tuning, dt);
      if (e.dodge && e.dodge.threat !== previousThreat) audio.voices?.enemy("E05", e, player, state.time);
      else if (!wasReloading && e.ammo?.reload) audio.voices?.enemy("E04", e, player, state.time);
      const teamMove = !response && e.order && !e.recognizing && !e.shelter ?
        squads.advance(e, aimTime !== null, aimTime !== null && inFireArea(e, camX, camY, opponent), tuning) : null;
      const escortCover = e.party && e.rear && !response && !e.regroup && (tuning.aiEnemyRoll || tuning.aiEnemySlide) &&
        Math.hypot(e.x-vipTeam.vip.x,e.y-vipTeam.vip.y) < tuning.escortLeash;
      if (e.party && !escortCover) e.shelter = null;
      const maneuver = (e.party && !escortCover) || sentry || e.dodge ? null : coverPlan?.step(e,
        response?.target ?? (aimTime !== null ? opponent : null), contact, state.enemies, tuning,
        p => inFireArea(p, camX, camY, opponent) && (!escortCover ||
          Math.hypot(p.x-vipTeam.vip.x,p.y-vipTeam.vip.y) <= tuning.escortLeash), dt, !!response);
      const cue = villaMode ? cues.get(e) : !siege && searchPlan?.listen(e, state.sounds, tuning, aimTime !== null);
      if (!villaMode && (cue?.kind === "gun" || cue?.kind === "blast")) e.combatT = 3;
      if (aimTime !== null) {
        if (searchPlan && !siege) {
          e.search = null;
          e.lastSeen = { x: opponent.x, y: opponent.y, rank: 3 };
        }
        seen = true;
        e.state = "engage";
        e.aware = 2.8 + (alertness?.searchTime ?? 0);
        e.investigateX = opponent.x;
        e.investigateY = opponent.y;

        if (offscreen && e.spotCd <= 0) {
          e.spotCd = 2.6;
          emitSound("enemy_spot", e.x, e.y, 0.75, 560, e.id);
        }
      } else if (maneuver) {
        e.state = "engage";
        e.aware = Math.max(e.aware, .5);
      } else if (e.order) {
        const info = e.order.info;
        e.state = "alert";
        e.aware = Math.max(e.aware, .5);
        e.investigateX = info.x;
        e.investigateY = info.y;
        if (!siege) {
          e.search = null;
          e.lastSeen = { x: info.x, y: info.y, rank: 3 };
        }
      } else if (e.party || sentry) {
        e.state = "patrol";
        e.lastSeen = null;
      } else if (searchPlan && !siege) {
        const previousSearch = e.search;
        searchPlan.investigate(e, cue, dt);
        if (cue && e.search !== previousSearch && e.search?.phase === "listen")
          audio.voices?.enemy("E01", e, player, state.time);
      } else {
        if (e.state === "engage") {
          e.state = "alert";
          e.coverT = 0;
        }

        // Prefer the strongest perceived sound, then the newest on ties.
        let heard = null;
        let strongest = ENEMY_HEAR_THRESHOLD;
        for (const sound of state.sounds) {
          if (sound.srcId === e.id) continue;
          const strength = perceived(sound, e.x, e.y, tuning.hearing);
          if (strength >= strongest) {
            heard = sound;
            strongest = strength;
          }
        }
        if (heard) {
          if (e.investigateX !== heard.x || e.investigateY !== heard.y) e.coverT = 0;
          e.state = "alert";
          e.aware = Math.max(e.aware, 1.9 + (alertness?.searchTime ?? 0));
          e.investigateX = heard.x;
          e.investigateY = heard.y;
        }
        if (siege) {
          e.state = "alert";
          e.aware = Math.max(e.aware, 0.5);
        } else if (e.aware <= 0.01) e.state = "patrol";
      }

      function chooseCover(targetX, targetY) {
        const radius = 320;
        let best = null;
        let bestScore = 1e9;

        for (let c = 0; c < covers.length; c += 1) {
          const r = covers[c];
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          const ddx = cx - e.x;
          const ddy = cy - e.y;
          if (ddx * ddx + ddy * ddy > radius * radius) continue;

          const off = ENEMY_RADIUS + 4;
          const spots = [
            { x: r.x - off, y: r.y + r.h / 2 },
            { x: r.x + r.w + off, y: r.y + r.h / 2 },
            { x: r.x + r.w / 2, y: r.y - off },
            { x: r.x + r.w / 2, y: r.y + r.h + off },
            { x: r.x - off, y: r.y - off },
            { x: r.x + r.w + off, y: r.y - off },
            { x: r.x - off, y: r.y + r.h + off },
            { x: r.x + r.w + off, y: r.y + r.h + off },
          ];

          for (let k = 0; k < spots.length; k += 1) {
            const sp = spots[k];
            if (!canPlacePoint(sp.x, sp.y, ENEMY_RADIUS + 1, 1)) continue;

            const distToSpot = Math.hypot(sp.x - e.x, sp.y - e.y);
            if (distToSpot > radius) continue;

            const canSee = hasLineOfSight(sp.x, sp.y, e.investigateX, e.investigateY, covers);
            const closeToTarget = Math.hypot(sp.x - targetX, sp.y - targetY);
            const score = distToSpot + closeToTarget * 0.35 + (canSee ? 0 : 90);
            if (score < bestScore) {
              bestScore = score;
              best = { x: sp.x, y: sp.y, canSee };
            }
          }
        }
        return best;
      }

      let tx = e.x;
      let ty = e.y;
      let speed = ENEMY_WALK_SPEED;
      let wantsShoot = false;

      if (e.duty && e.state !== "patrol") e.duty.resume = true;
      if (sentry && !e.dodge && aimTime !== null) {
        speed = 0;
        wantsShoot = true;
      } else if (e.party && !e.dodge && !maneuver) {
        const p = principal ? window.villaVip.advance(vipTeam, dt, tuning, radio, tactics.clearCover) :
          window.villaVip.follow(vipTeam, e, dt, tuning, patrolPathOpen, patrolPlan);
        if (principal && vipTeam.vehicle) continue;
        tx = p.x;
        ty = p.y;
        const protecting = ["routine","observe"].includes(vipTeam.phase) && vipTeam.security >= (principal ? 3 : 2);
        speed = protecting || ["gather","prepare","run","board","hold"].includes(vipTeam.phase) ? (principal ? tuning.vipRun : tuning.escortRun) :
          (principal ? tuning.vipSpeed : tuning.escortSpeed);
        wantsShoot = !principal && aimTime !== null;
      } else if (response && (!sentry || e.dodge)) {
        const destination = maneuver || response.point;
        tx = destination.x;
        ty = destination.y;
        speed = response.speed;
        if (e.duty) e.duty.resume = true;
      } else if (maneuver) {
        tx = maneuver.x;
        ty = maneuver.y;
        speed = ENEMY_ENGAGE_SPEED * tuning.coverSpeed / 100;
        wantsShoot = e.shelter.phase === "fire" && aimTime !== null;
      } else if (e.recognizing) {
        // Coast along the patrol path until the guard stops to observe.
        if (!villaMode && e.duty && e.state === "patrol" && e.recognition < tuning.observeAt / 100 &&
            Math.hypot(e.vx, e.vy) > .01 && e.duty.path?.length) {
          const p = e.duty.path[0];
          tx = p.x;
          ty = p.y;
          speed = ENEMY_WALK_SPEED * .32;
        } else speed = 0;
      } else if (teamMove) {
        tx = teamMove.x;
        ty = teamMove.y;
        speed = ENEMY_ENGAGE_SPEED;
        wantsShoot = aimTime !== null;
      } else if (siege && e.state === "alert") {
        const next = siege.search(e);
        tx = next.x;
        ty = next.y;
        speed = ENEMY_ENGAGE_SPEED;
      } else if (e.search && !siege) {
        const next = searchPlan.advance(e, dt, tuning, alertness.searchTime);
        tx = next.x;
        ty = next.y;
        speed = ENEMY_ENGAGE_SPEED;
      } else if (e.state === "patrol") {
        if (e.duty) {
          const p = patrolPlan.tick(e, dt, tuning, alertness?.level);
          if (e.duty.retake) speed = ENEMY_ENGAGE_SPEED * 1.5;
          tx = p.x;
          ty = p.y;
        } else if (patrolPoints.length === 0) {
          tx = e.x;
          ty = e.y;
        } else if (e.patrolWaitT > 0) {
          tx = e.x;
          ty = e.y;
        } else {
          if (e.patrolIdx < 0 || e.patrolIdx >= patrolPoints.length) {
            e.patrolIdx = Math.floor(rng() * patrolPoints.length);
          }
          const p = patrolPoints[e.patrolIdx];
          tx = p.x;
          ty = p.y;
          const dd = Math.hypot(tx - e.x, ty - e.y);
          if (dd < 10) {
            e.patrolWaitT = 0.6 + rng() * 0.8;
            e.patrolIdx = (e.patrolIdx + e.patrolDir + patrolPoints.length) % patrolPoints.length;
            if (rng() < 0.12) e.patrolDir *= -1;
          }
        }
      } else if (e.state === "alert") {
        // Move toward investigate point but prefer cover near it.
        const cov = e.coverT <= 0 ? chooseCover(e.investigateX, e.investigateY) : null;
        if (cov) {
          e.coverX = cov.x;
          e.coverY = cov.y;
          e.coverT = 1.2 + rng() * 0.6;
        }
        tx = e.coverT > 0 ? e.coverX : e.investigateX;
        ty = e.coverT > 0 ? e.coverY : e.investigateY;
        speed = ENEMY_ENGAGE_SPEED;
      } else if (sight && !inFireArea(e, camX, camY, opponent)) {
        // Follow a confirmed contact into the actual viewport, including at map edges.
        const pad = tuning.screenOnly ? tuning.inset + 8 : 0;
        tx = clamp(opponent.x, camX + pad, camX + BASE_W - pad);
        ty = clamp(opponent.y, camY + pad, camY + BASE_H - pad);
        speed = ENEMY_ENGAGE_SPEED;
        e.coverT = 0;
      } else if (e.profile && e.profile.role !== "regular") {
        // Snipers hold a clear lane. Assault and heavy troops advance under fire.
        if (e.profile.distance && d > e.profile.distance) {
          tx = opponent.x;
          ty = opponent.y;
          speed = ENEMY_ENGAGE_SPEED;
        } else {
          speed = 0;
        }
        wantsShoot = true;
      } else if (sight && !e.hasFired) {
        // Hold the firing position during the first aim so strafing cannot
        // repeatedly carry a guard over the screen boundary.
        speed = 0;
        wantsShoot = true;
      } else {
        // Engage: take cover, shoot, and try to flank.
        speed = ENEMY_ENGAGE_SPEED;
        const flankDist = 220;
        const toP = norm(opponent.x - e.x, opponent.y - e.y);
        const side = { x: -toP.y * e.tacticSide, y: toP.x * e.tacticSide };
        const desiredX = clamp(opponent.x + side.x * flankDist - toP.x * 80, 40, MAP_W - 40);
        const desiredY = clamp(opponent.y + side.y * flankDist - toP.y * 80, 40, MAP_H - 40);
        const targetX = e.flankT > 0 ? desiredX : opponent.x;
        const targetY = e.flankT > 0 ? desiredY : opponent.y;

        // Occasionally commit to a flank for a couple seconds.
        if (e.flankT <= 0 && rng() < 0.08) {
          e.flankT = 2.2 + rng() * 1.4;
        }

        // Reacquire cover position.
        if (e.coverT <= 0) {
          const cov = tuning.useCover ? null : chooseCover(targetX, targetY);
          if (cov) {
            e.coverX = cov.x;
            e.coverY = cov.y;
            e.coverT = 0.9 + rng() * 0.6;
          } else {
            e.coverX = targetX;
            e.coverY = targetY;
            e.coverT = 0.6;
          }
        }

        tx = e.coverX;
        ty = e.coverY;
        wantsShoot = true;
      }

      speed *= e.profile?.speed ?? 1;
      if ((e.party || response || maneuver || teamMove || (e.duty && (e.state === "patrol" || (e.search && !siege)))) && dt > 0) {
        speed = Math.min(speed, Math.hypot(tx - e.x, ty - e.y) / dt);
      }
      const to = norm(tx - e.x, ty - e.y);
      e.vx = to.x * speed;
      e.vy = to.y * speed;

      if (e.knockT > 0) {
        e.vx += e.knockVX;
        e.vy += e.knockVY;
      }

      const entryNext = coverPlan?.advanceEntry(e, maneuver, tuning, dt, false, !sentry && !principal);
      const next = entryNext ?? moveCircleWithCovers(e.x, e.y, ENEMY_RADIUS, e.vx * dt, e.vy * dt);
      if (entryNext) {
        e.vx = (next.x-e.x)/(dt || 1);
        e.vy = (next.y-e.y)/(dt || 1);
        wantsShoot = !response && !!e.entry?.slide && tuning.aiSlideFire && aimTime !== null;
      }
      const advanced = next.x !== e.x || next.y !== e.y;
      if (principal) e.walk = advanced ? (e.walk || 0) + Math.hypot(next.x-e.x, next.y-e.y)*.23 : 0;
      const dx = next.x - e.x, dy = next.y - e.y;
      const planted = soldier?.update(e, dx, dy, dt);
      e.x = next.x;
      e.y = next.y;
      if (planted && !e.entry) footContact(e, Math.atan2(dy, dx));

      if (response?.target) {
        e.angle = Math.atan2(response.target.y - e.y, response.target.x - e.x);
      } else if (maneuver && !e.recognizing) {
        const target = e.shelter.target;
        e.angle = Math.atan2(target.y - e.y, target.x - e.x);
      } else if (wantsShoot) {
        e.angle = Math.atan2(opponent.y - e.y, opponent.x - e.x);
      } else if (teamMove) {
        e.angle = Math.atan2(e.order.info.y - e.y, e.order.info.x - e.x);
      } else if (!maneuver && !e.recognizing && !(e.rear && vipTeam?.threat) && Math.abs(e.vx) + Math.abs(e.vy) > 0.01) {
        e.angle = Math.atan2(e.vy, e.vx);
      }

      if (Math.abs(e.vx) + Math.abs(e.vy) > 0.01 && e.footT <= 0) {
        e.footT = 0.45 + rng() * 0.25;
        emitSound("enemy_foot", e.x, e.y, 0.18, 180, e.id);
        // Keep AI hearing and cadence intact, but skip HUD cues for blocked movement.
        if (hearingHud && !advanced) state.sounds.at(-1).pinged = true;
      }

      if (e.ammo && (!e.ammo.rounds || e.ammo.reload)) wantsShoot = false;
      if (sight) {
        const eligible = wantsShoot && inFireArea(e, camX, camY, opponent) &&
          hasLineOfSight(e.x, e.y, opponent.x, opponent.y, covers) &&
          !tactics?.blocked(e.x, e.y, opponent.x, opponent.y);
        // A quiet visual confirmation must not shorten the port's first aim.
        const delay = siege || e.combatT > 0 ? combatTuning.readyTime : tuning.readyTime;
        wantsShoot = sight.ready(e, aimTime ?? 0, eligible && aimTime !== null, delay);
      }
      if (wantsShoot && e.shootCd <= 0 && !(e.order?.pause > 0)) {
        if (sight || (d < 560 && hasLineOfSight(e.x, e.y, opponent.x, opponent.y, covers))) {
          const tier = opponent === player ? enemyShotTier(e.x, e.y) : SHOT_TIER_VISIBLE;
          const dir = norm(opponent.x - e.x, opponent.y - e.y);
          const gun = e.weapon;
          let spreadDeg = gun?.spread ?? e.profile?.spread ?? tuning.spread;
          let damage = gun?.damage ?? e.profile?.damage ?? tuning.damage;
          if (gun) {
            const burst = state.time - gun.lastShot <= 1 / gun.rate + .1;
            gun.extra = burst ? Math.min(gun.limit, gun.extra + gun.bloom) : 0;
            gun.lastShot = state.time;
            if (spreadDeg > 0) spreadDeg += gun.extra;
          }
          let staminaDamage = 0;
          let rateMult = 1.0;
          let aimX = dir.x;
          let aimY = dir.y;

          if (tier === SHOT_TIER_GREY) {
            spreadDeg = ENEMY_PISTOL_SPREAD_GREY;
          } else if (tier === SHOT_TIER_PERCEPTION) {
            // Suppression / warning fire from offscreen: highly inaccurate, low HP damage.
            spreadDeg = ENEMY_PISTOL_SPREAD_PERCEPTION;
            damage = ENEMY_PERCEPTION_HP_DAMAGE;
            staminaDamage = ENEMY_PERCEPTION_STAMINA_DAMAGE;
            rateMult = 1.65;
            const ang = Math.atan2(dir.y, dir.x) + (rng() * 2 - 1) * degToRad(24);
            aimX = Math.cos(ang);
            aimY = Math.sin(ang);
          }

          e.shootCd = rateMult / (gun?.rate ?? e.profile?.rate ?? tuning.rate);
          if (e.entry?.slide) spreadDeg *= tuning.aiSpread;
          fireBullet("enemy", e.x, e.y, aimX, aimY, spreadDeg, damage, {
            tier,
            srcId: e.id,
            staminaDamage,
          });
          if (e.ammo) e.ammo.rounds--;
          squads?.fired(e, tuning);
          if (e.shelter) e.shelter.shots++;
          sight?.reveal(e);
          e.shootT = 0.08;
          spawnMuzzleFlash(e.x, e.y, aimX, aimY, gun?.muzzle ?? soldier?.muzzle);
          playShot("enemy", e.x, e.y, 0.95 + rng() * 0.08, gun);
          scheduleShellDrop(e.x, e.y, aimX, aimY);
          emitSound("enemy_gun", e.x, e.y, 0.85, 420 * (gun?.silenced ? 1 - tuning.quietRange / 100 : 1), e.id);
        }
      }
    }

    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i];
      if (e.hp > 0) continue;
      if (!e.down) playAction("bodyFall", e);
      if (tasks?.intel?.officer === e) collectFile(tasks.intel);
      extractionView?.recordKill();
      if (e !== vipTeam?.vip) loadout?.drop(e);
      const body = { kind: "body", x: e.x, y: e.y, a: e.angle, ttl: 14 + rng() * 10 };
      if (e.party) body.party = true;
      if (e.down) {
        body.fall = e.down;
        // The weapon now belongs to the drop, even when killed mid-stun.
        if (e.weapon) {
          body.fall.duration = 0;
          body.fall.sprite = null;
        }
      } else if (e === vipTeam?.vip) body.fall = { vip: true, angle: e.angle, age: 0 };
      else if (soldier) body.fall = soldier.fall(e, covers);
      state.corpses.push(body);
      spawnBlood(e.x, e.y, -Math.cos(e.angle), -Math.sin(e.angle), 12);
    }
    if (villaMode) {
      const previous = vipTeam?.security ?? alertness.level;
      let reported;
      const visible = alertness.transmit(dt,player,radio,point => {
        reported = point;
        if (vipTeam?.vip.hp > 0) window.villaVip.report(vipTeam,point);
      });
      alertness.tick(dt,visible,mission.airfield?.level);
      const searchPoint = reported ?? (previous < 2 ? vipTeam?.threat : null);
      if (searchPoint && alertness.level >= 2 && !mission.siege) {
        patrolPlan.reinforce(patrols,searchPoint,tuning,searchPlan);
      }
      if (vipTeam) window.villaVip.secure(vipTeam,alertness.level,tuning,radio);
    } else alertness?.tick(dt,seen);
    state.enemies = state.enemies.filter(e => e.hp > 0 && e !== vipTeam?.vehicle?.driver &&
      !(e === vipTeam?.vip && vipTeam.phase === "escaped"));
  }

  // Return the first intersection as a fraction of this frame's travel.
  function segmentCircleHit(b, dx, dy, target, radius, limit = 1) {
    const x = target.x - b.x;
    const y = target.y - b.y;
    const c = x * x + y * y - radius * radius;
    if (c <= 0) return 0;
    const a = dx * dx + dy * dy;
    const projection = x * dx + y * dy;
    if (projection <= 0) return Infinity;
    const discriminant = projection * projection - a * c;
    if (discriminant < 0) return Infinity;
    const t = (projection - Math.sqrt(discriminant)) / a;
    return t <= limit ? t : Infinity;
  }

  function flyby(b, dx, dy, stop) {
    if (!audio.effects || b.owner !== "enemy" || b.heardFlyby || player.hp <= 0) return;
    // Wait for closest approach so an incoming shot cannot whizz before hitting.
    const t = ((player.x - b.x) * dx + (player.y - b.y) * dy) / (dx * dx + dy * dy);
    if (!(t > 0 && t <= 1 && t < stop)) return;
    const x = b.x + t * dx, y = b.y + t * dy;
    const gap = Math.hypot(x - player.x, y - player.y);
    if (gap <= PLAYER_RADIUS + 1.5 || gap > tuning.nearMiss ||
        !hasLineOfSight(x, y, player.x, player.y, covers)) return;
    b.heardFlyby = true;
    audio.effects.cue?.("flyby", x, y, player, tuning);
  }

  function sweepBullet(b, dx, dy) {
    let first = Infinity;
    let surface = null;
    let lowHit = Infinity;
    let lowSurface = null;
    for (const cover of covers) {
      if (cover.seeThrough && (!cover.low || b.reduced)) continue;
      const t = raycastRect(b.x, b.y, dx, dy, cover, 1, 0);
      if (cover.low) {
        if (t !== null && t < lowHit) {
          lowHit = t;
          lowSurface = cover;
        }
        continue;
      }
      if (t !== null && t < first) {
        first = t;
        surface = cover;
      }
    }

    let barrel = null;
    if (props) {
      for (const item of props.items) {
        if (item.kind !== "barrels" || item.used) continue;
        const t = segmentCircleHit(b, dx, dy, item, 8);
        if (t < first) {
          first = t;
          barrel = item;
        }
      }
    }
    let target = null;
    if (b.owner === "enemy") {
      for (const actor of allies?.team ?? [player]) {
        if (actor.hp <= 0) continue;
        const t = segmentCircleHit(b, dx, dy, actor, (actor === player ? PLAYER_RADIUS : ENEMY_RADIUS) + 1.5);
        if (t < first) {
          first = t;
          target = actor;
        }
      }
    } else {
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const t = segmentCircleHit(b, dx, dy, enemy, ENEMY_RADIUS + 1.5);
        if (t < first) {
          first = t;
          target = enemy;
        }
      }
    }
    if (survival && (tuning.useCover || tuning.dangerEnabled) && tuning.nearMiss > 0) {
      const stop = Math.min(1, first, tuning.lowProtection === 100 ? lowHit : Infinity);
      const exposed = b.owner === "enemy" ? allies?.members ?? [] : state.enemies;
      for (const actor of exposed) {
        if (actor.hp <= 0 || actor === target || actor === vipTeam?.vip || b.passed?.has(actor)) continue;
        const t = segmentCircleHit(b, dx, dy, actor, tuning.nearMiss, stop);
        if (t <= stop && hasLineOfSight(b.x + dx*t,b.y + dy*t,actor.x,actor.y,covers)) {
          // A slow projectile can stay inside the same warning radius across frames.
          (b.passed ??= new Set()).add(actor);
          survival.pressure(actor,b.vx,b.vy,false,tuning);
          if (tuning.useCover && actor.state === "engage") actor.underFire = .4;
        }
      }
    }
    // Apply protection once per projectile, independent of frame and drift substeps.
    if (lowHit < first) {
      b.reduced = true;
      b.damage = Math.round(b.damage * (1 - tuning.lowProtection / 100));
      if (b.staminaDamage) b.staminaDamage *= 1 - tuning.lowProtection / 100;
      if (!b.damage && !b.staminaDamage) {
        flyby(b, dx, dy, lowHit);
        if (lowSurface.kind === "barrier") {
          audio.effects?.impact(lowSurface.kind, b.x + dx * lowHit, b.y + dy * lowHit, player, tuning);
        }
        b.ttl = 0;
        return true;
      }
    }
    if (target !== player) flyby(b, dx, dy, first);
    if (!target && first === Infinity) {
      b.x += dx;
      b.y += dy;
      return false;
    }
    b.ttl = 0;
    if (!target) {
      if (barrel) {
        props.detonate(barrel);
        return true;
      }
      if (surface.kind === "wood") tactics.damageWood(surface, b.damage);
      const hitX = b.x + dx * first, hitY = b.y + dy * first;
      combat?.strike(hitX, hitY, surface);
      audio.effects?.impact(surface.kind, hitX, hitY, player, tuning);
      return true;
    }
    if (target === player) {
      if (player.invulnT > 0) return true;
      if (player.dodge && rng() < window.portDodge.evade(player.dodge,dx,dy,tuning)) return true;

      const tier = b.tier ?? SHOT_TIER_VISIBLE;
      let damage = b.damage;
      let staminaDamage = b.staminaDamage ?? 0;

      if (tier !== SHOT_TIER_VISIBLE && b.srcId) {
        let mult = 1.0;
        if (!state.firstOffscreenHitByEnemy.has(b.srcId)) {
          // First offscreen hit should never feel like an instant kill.
          mult *= 0.55;
          state.firstOffscreenHitByEnemy.add(b.srcId);
        }
        if (tier === SHOT_TIER_GREY && !state.firstGreyHitByEnemy.has(b.srcId)) {
          // Grey-fog first hit damage decay.
          mult *= 0.75;
          state.firstGreyHitByEnemy.add(b.srcId);
        }
        damage = Math.floor(damage * mult);
        staminaDamage = Math.floor(staminaDamage * Math.max(0.5, mult));
      }

      let fullyBlocked = false;
      if (player.blocking) {
        const fwd = { x: Math.cos(player.angle), y: Math.sin(player.angle) };
        const incoming = norm(-b.vx, -b.vy);
        const a = angleBetween(fwd.x, fwd.y, incoming.x, incoming.y);
        if (a <= degToRad(BLOCK_ANGLE_DEG) * 0.5) {
          damage = 0;
          staminaDamage = 0;
          fullyBlocked = true;
          emitSound("block", player.x, player.y, 0.2, 160);
        } else {
          damage = Math.floor(damage * 0.35);
        }
      }

      if (!fullyBlocked && tier === SHOT_TIER_PERCEPTION) {
        // Suppression / warning shots: prefer draining stamina over HP.
        if (staminaDamage > 0) {
          player.stamina = Math.max(0, player.stamina - staminaDamage);
          if (player.stamina > 0) damage = 0;
        }
      }

      hurt(target, damage, b.vx, b.vy, true);
    } else {
      if (target.entry && rng() < window.portDodge.evade(target.entry.dodge, dx, dy, target.entry)) return true;
      hurt(target, b.damage, b.vx, b.vy, true);
      if (dialogue && b.owner !== "enemy" && b.damage > 0) {
        const shooter = allies.members.find(a => a.id === b.srcId);
        const witness = allies.members.find(a => a.hp > 0 && a.target === target);
        if (target.hp <= 0) {
          if (witness && !allies.members.some(a => a.focus?.id === target.id)) {
            dialogue.say(witness, shooter === witness ? "kill" + shooter.id : "assist", 1, 4, "kill");
          }
        } else if (shooter?.target === target && Math.random() < .25) {
          dialogue.say(shooter, "hit" + shooter.id, 0, 10, "hit");
        }
      }
    }
    return true;
  }

  function expireCasualty(a, fall) {
    a.down = null;
    if (a === player) {
      playerFall = fall;
      state.gameOver = true;
    } else {
      state.corpses.push({kind:"body", x:a.x, y:a.y, a:a.angle, ttl:22, fall});
      dialogue?.say(allies.members.find(m => m.hp > 0) ?? player, "down" + a.id, 3);
      radio.send("urgent", a.id + " " + a.name + " 阵亡");
      rescue?.checkTeam();
    }
  }

  function hurt(target, damage, vx, vy, shot = false) {
    if ((target.down || target.protection > 0) && (target === player || allies?.members.includes(target))) return;
    if (shot && damage > 0 && target.hp > 0) playAction("bodyHit", target);
    if (damage > 0 && target.aid) rescue?.interrupt(target);
    if (target === player) {
      player.hp -= damage;
      if (damage > 0) {
        mission.charges?.interrupt();
        tactics?.interrupt();
        player.hitT = 0.18;
        if (dialogue && player.hp > 0 && player.hp <= PLAYER_MAX_HP * .3) {
          dialogue.say(allies.members.find(a => a.hp > 0), "critical", 3, 12);
        }
        if (player.hp > 0) audio.voices?.hit(state.time, player.hp * 100 / PLAYER_MAX_HP,
          shot && mission.extract?.phase === "hold" && !mission.extract.road);
        combat?.hit(player.x, player.y, Math.atan2(vy, vx));
        spawnBlood(player.x, player.y, -vx, -vy, 10);
      }
      if (player.hp <= 0) {
        if (!playerFall) playAction("bodyFall", player);
        player.hp = 0;
        if (rescue) {
          if (tactics.armed) tactics.release(tactics.heldCode, { dx: 0, dy: 0 });
          clearInput();
          player.melee = player.dodge = null;
          player.interactIdx = -1;
          player.reloadT = player.rollT = player.actionLockT = player.interactT = 0;
          player.reloadPending = player.blocking = player.sneaking = false;
        }
        if (soldier && !playerFall) {
          const impactAngle = Math.atan2(vy, vx);
          playerFall = soldier.fall({ ...player, impactAngle }, covers);
          playerFall.operator = operator;
          playerFall.muzzle = loadout.held.muzzle;
          playerFall.drawWeapon = () => drawWeapon({ x: 0, y: -5.5, angle: 0 }, true);
        }
        if (rescue?.down(player,playerFall)) {
          playerFall = null;
          rescue.checkTeam();
        } else state.gameOver = true;
      }
    } else if (allies?.members.includes(target)) {
      if (damage <= 0 || target.hp <= 0) return;
      target.hp = Math.max(0, target.hp - damage);
      survival.pressure(target,vx,vy,true,tuning);
      allies.wounded(target, tuning);
      target.hitT = .16;
      target.underFire = .5;
      target.impactAngle = Math.atan2(vy, vx);
      combat.hit(target.x, target.y, target.impactAngle);
      spawnBlood(target.x, target.y, vx, vy, 6);
      if (!target.hp) {
        playAction("bodyFall", target);
        coverPlan.cancelEntry(target);
        target.target = target.shelter = null;
        const fall = soldier.fall(target,covers);
        if (rescue?.down(target,fall)) rescue.checkTeam();
        else expireCasualty(target,fall);
      } else dialogue?.say(target, "hurt" + target.id, 1, 8, "hurt");
    } else {
      target.hp -= damage;
      if (survival && damage > 0 && (vx || vy)) {
        survival.pressure(target,vx,vy,true,tuning);
        const incoming = norm(vx, vy);
        target.incoming = { x: target.x - incoming.x * tuning.coverRange, y: target.y - incoming.y * tuning.coverRange };
      }
      if (tuning.useCover && damage > 0) target.underFire = .5;
      if (target.hp <= 0) coverPlan?.cancelEntry(target);
      if (soldier && target.hp <= 0) target.impactAngle = Math.atan2(vy, vx);
      target.state = "engage";
      target.aware = 2.2;
      target.hitT = 0.16;
      if (target === vipTeam?.vip && damage > 0 && target.hp > 0) {
        window.villaVip.warn(vipTeam,target,null,tuning,radio);
      }
      combat?.hit(target.x, target.y, Math.atan2(vy, vx));
      spawnBlood(target.x, target.y, vx, vy, 8);
    }
  }

  function coverBoarding(ex, camX, camY) {
    // Direct fire ends at the selected enemy. No stray projectiles, barrel
    // detonations or player weapon effects are generated by the crew.
    const shot = extractionView.coverFire(ex, state.time, player, state.enemies, (from, e) => {
      if (!sight.inside(e, camX, camY, 0) || !isVisibleToPlayer(e.x, e.y) ||
          !hasLineOfSight(from.x, from.y, e.x, e.y, covers) ||
          tactics.blocked(from.x, from.y, e.x, e.y)) return false;
      const dx = e.x - from.x, dy = e.y - from.y;
      return !props?.items.some(item => item.kind === "barrels" && !item.used &&
        segmentCircleHit(from, dx, dy, item, 8) <= 1);
    });
    if (!shot) return;
    const { target, origin, angle } = shot;
    const protectedTarget = covers.some(b => b.low && segIntersectsRect(origin.x, origin.y, target.x, target.y, b));
    const damage = protectedTarget ? Math.round(tuning.gunnerDamage * (1 - tuning.lowProtection / 100)) : tuning.gunnerDamage;
    if (damage) hurt(target, damage, Math.cos(angle) * BULLET_SPEED, Math.sin(angle) * BULLET_SPEED, true);
    audio.playAt("smg", origin.x, origin.y, { base: tuning.gunnerVolume / 100, radius: 700, rate: 0.91 });
  }

  function updateBullets(dt) {
    for (const b of state.bullets) {
      if (b.ttl <= 0) continue;
      const travel = Math.min(dt, b.ttl);
      if (b.drift) loadout.advance(b, travel * b.drift.speed, sweepBullet);
      else sweepBullet(b, b.vx * travel, b.vy * travel);
      // A collision consumes the round even on its last frame.
      if (b.ttl <= 0) continue;
      b.ttl -= dt;
      if (b.ttl <= 0 && audio.effects && b.x >= 0 && b.x < MAP_W && b.y >= 0 && b.y < MAP_H &&
          !inWater(b.x, b.y, 0) && (!villaMode || world.summit.distance(b.x, b.y) >= 0)) {
        const snow = world.snow && world.onSnow(b.x, b.y);
        audio.effects.impact(snow ? "snow" : "ground", b.x, b.y, player, tuning);
      }
    }

    state.bullets = state.bullets.filter((b) => b.ttl > 0);
  }

  function updateClassicPings(dt) {
    for (let i = 0; i < state.sounds.length; i += 1) {
      const s = state.sounds[i];
      const p = perceived(s, player.x, player.y, PLAYER_HEAR_RANGE);
      if (p >= PLAYER_HEAR_THRESHOLD && s.pinged !== true) {
        s.pinged = true;
        state.heardPings.push({ x: s.x, y: s.y, t: 0.55, k: s.kind, src: s.src });
      }
    }

    for (let i = 0; i < state.heardPings.length; i += 1) {
      state.heardPings[i].t -= dt;
    }
    state.heardPings = state.heardPings.filter((p) => p.t > 0);
  }

  function updateSounds(dt) {
    for (let i = 0; i < state.sounds.length; i += 1) {
      state.sounds[i].ttl -= dt;
    }
    state.sounds = state.sounds.filter((s) => s.ttl > 0);

    if (hearingHud) {
      hearingHud.tick(dt);
      for (const sound of state.sounds) {
        if (sound.pinged) continue;
        sound.pinged = true;
        hearingHud.hear(sound);
      }
    } else updateClassicPings(dt);

    for (let i = 0; i < state.edgeIndicators.length; i += 1) {
      state.edgeIndicators[i].t -= dt;
    }
    state.edgeIndicators = state.edgeIndicators.filter((p) => p.t > 0);
  }

  function updateVfx(dt) {
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      p.ttl -= dt;
      if (p.vx !== undefined) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      }
    }
    state.particles = state.particles.filter((p) => p.ttl > 0);

    for (let i = 0; i < state.corpses.length; i += 1) {
      const body = state.corpses[i];
      body.ttl -= dt;
      if (body.fall) body.fall.age = Math.min(soldier.fallTime, body.fall.age + dt);
    }
    state.corpses = state.corpses.filter((c) => c.ttl > 0);
  }

  function clipPlayerSight(ctx) {
    const boundary = sight.boundary ?? computeVisibilityPoints(player.x, player.y, 0, Math.PI * 2,
      VIS_RAYS_FAR, tuning.far);
    ctx.beginPath();
    for (const p of boundary) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.clip();
  }

  function buildMask(camX, camY, mctx, BASE_W, BASE_H, planning = false) {
    mctx.clearRect(0, 0, BASE_W, BASE_H);

    // Unseen area = black.
    mctx.fillStyle = "rgba(0,0,0,1)";
    mctx.fillRect(0, 0, BASE_W, BASE_H);

    // Explored area: show terrain with a fog overlay (no enemies).
    const cx0 = clamp(Math.floor(camX / EXPLORE_CELL) - 1, 0, EXP_W - 1);
    const cy0 = clamp(Math.floor(camY / EXPLORE_CELL) - 1, 0, EXP_H - 1);
    const cx1 = clamp(Math.floor((camX + BASE_W) / EXPLORE_CELL) + 1, 0, EXP_W - 1);
    const cy1 = clamp(Math.floor((camY + BASE_H) / EXPLORE_CELL) + 1, 0, EXP_H - 1);

    mctx.save();
    mctx.globalCompositeOperation = "destination-out";
    mctx.fillStyle = "rgba(0,0,0,1)";
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (!explored[cy * EXP_W + cx]) continue;
        mctx.fillRect(cx * EXPLORE_CELL - camX, cy * EXPLORE_CELL - camY, EXPLORE_CELL, EXPLORE_CELL);
      }
    }
    mctx.restore();

    mctx.fillStyle = sight ? `rgba(0,0,0,${1 - tuning.brightness / 100})` : "rgba(12,12,14,0.72)";
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (!explored[cy * EXP_W + cx]) continue;
        mctx.fillRect(cx * EXPLORE_CELL - camX, cy * EXPLORE_CELL - camY, EXPLORE_CELL, EXPLORE_CELL);
      }
    }

    // Rays end at the near edge. Show the solid surface in the same shade as
    // the ground without treating it or the space behind it as walkable.
    if (sharedCovers.size) {
      mctx.save();
      mctx.translate(-camX, -camY);
      mctx.beginPath();
      for (const b of sharedCovers) {
        if (b.destroyed || b.x + b.w < camX || b.y + b.h < camY ||
            b.x > camX + BASE_W || b.y > camY + BASE_H) continue;
        if (b.kind === "tank") {
          mctx.moveTo(b.x + b.w, b.y + b.h / 2);
          mctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, Math.PI * 2);
        } else mctx.rect(b.x, b.y, b.w, b.h);
      }
      mctx.clip();
      mctx.clearRect(camX, camY, BASE_W, BASE_H);
      mctx.fillRect(camX, camY, BASE_W, BASE_H);
      mctx.restore();
    }

    const ox = player.x;
    const oy = player.y;

    // At tactical zoom individual exploration rays have visible gaps.
    // Fill their continuous footprint, without expanding the live sight cone.
    if (planning && sight.boundary) {
      mctx.save();
      mctx.translate(-camX, -camY);
      clipPlayerSight(mctx);
      mctx.clearRect(camX,camY,BASE_W,BASE_H);
      mctx.fillStyle = "rgba(3,12,20,.50)";
      mctx.fillRect(camX,camY,BASE_W,BASE_H);
      mctx.restore();
    }

    // Bright player view (clear) is a FOV wedge, also blocked by cover.
    const nearPts = state.nearPts;
    mctx.save();
    if (planning) {
      mctx.translate(-camX,-camY);
      clipPlayerSight(mctx);
      mctx.translate(camX,camY);
    }
    mctx.globalCompositeOperation = "destination-out";
    mctx.fillStyle = "rgba(0,0,0,1)";
    mctx.beginPath();
    mctx.moveTo(ox - camX, oy - camY);
    for (let i = 0; i < nearPts.length; i += 1) {
      mctx.lineTo(nearPts[i].x - camX, nearPts[i].y - camY);
    }
    mctx.closePath();
    mctx.fill();
    mctx.restore();

    // Keep a small clear area around the player, independent of facing direction.
    mctx.save();
    mctx.globalCompositeOperation = "destination-out";
    mctx.fillStyle = "rgba(0,0,0,1)";
    mctx.beginPath();
    if (sight) {
      mctx.translate(-camX, -camY);
      clipPlayerSight(mctx);
      sight.paint(mctx, "#000000");
      if (!planning && sight.boundary) {
        const ambient = mctx.createRadialGradient(ox, oy, 32, ox, oy, 60);
        ambient.addColorStop(0, "rgba(0,0,0,.76)");
        ambient.addColorStop(1, "rgba(0,0,0,0)");
        mctx.fillStyle = ambient;
        mctx.fillRect(ox - 60, oy - 60, 120, 120);
        mctx.fillStyle = "#000";
      }
      mctx.beginPath();
      mctx.arc(ox, oy, tuning.clear, 0, Math.PI * 2);
    } else {
      mctx.arc(ox - camX, oy - camY, tuning.clear, 0, Math.PI * 2);
    }
    mctx.fill();
    mctx.restore();
  }

  function drawWorld(camX, camY, bctx, BASE_W, BASE_H, scene, wake) {
    if (scene) bctx.clearRect(0, 0, BASE_W, BASE_H);
    else {
      bctx.fillStyle = "#2a2f38";
      bctx.fillRect(0, 0, BASE_W, BASE_H);
    }

    // Fixed world props (port lanes / zones).
    for (let i = 0; i < grounds.length; i += 1) {
      const g = grounds[i];
      if (scene && g.kind !== "helipad") continue;
      const sx = Math.round(g.x - camX);
      const sy = Math.round(g.y - camY);
      if (sx > BASE_W || sy > BASE_H || sx + g.w < 0 || sy + g.h < 0) continue;

      if (g.kind === "yard_zone") {
        bctx.fillStyle = "rgba(52,56,64,0.95)";
        bctx.fillRect(sx, sy, g.w, g.h);
        bctx.strokeStyle = "rgba(231,236,255,0.06)";
        bctx.lineWidth = 1;
        bctx.strokeRect(sx + 0.5, sy + 0.5, g.w - 1, g.h - 1);
      } else if (g.kind === "lane_h" || g.kind === "lane_v") {
        bctx.fillStyle = "rgba(18,18,22,0.42)";
        bctx.fillRect(sx, sy, g.w, g.h);
        bctx.fillStyle = "rgba(0,0,0,0.12)";
        bctx.fillRect(sx, sy + g.h - 2, g.w, 2);
        bctx.fillStyle = "rgba(231,236,255,0.05)";
        bctx.fillRect(sx, sy, g.w, 1);

        // Dashed lane markings (anchored to world coords to avoid flicker while moving).
        bctx.fillStyle = "rgba(255,209,102,0.22)";
        const dash = 10;
        const gap = 10;
        const step = dash + gap;
        if (g.kind === "lane_h") {
          const yWorld = g.y + g.h / 2;
          const y = Math.round(yWorld - camY);
          const startX = g.x + 10;
          const endX = g.x + g.w - 10;
          let xWorld = Math.floor(startX / step) * step;
          if (xWorld < startX) xWorld += step;
          for (; xWorld < endX; xWorld += step) {
            const x = Math.round(xWorld - camX);
            bctx.fillRect(x, y, dash, 1);
          }
        } else {
          const xWorld = g.x + g.w / 2;
          const x = Math.round(xWorld - camX);
          const startY = g.y + 10;
          const endY = g.y + g.h - 10;
          let yWorld = Math.floor(startY / step) * step;
          if (yWorld < startY) yWorld += step;
          for (; yWorld < endY; yWorld += step) {
            const y = Math.round(yWorld - camY);
            bctx.fillRect(x, y, 1, dash);
          }
        }
      } else if (g.kind === "road") {
        bctx.fillStyle = "rgba(34,36,40,0.92)";
        bctx.fillRect(sx, sy, g.w, g.h);
        bctx.fillStyle = "rgba(0,0,0,0.22)";
        bctx.fillRect(sx, sy + g.h - 2, g.w, 2);
        bctx.fillStyle = "rgba(231,236,255,0.08)";
        bctx.fillRect(sx, sy, g.w, 1);

        // Center dashed line.
        const dash = 10;
        const gap = 8;
        bctx.fillStyle = "rgba(255,209,102,0.35)";
        if (g.horizontal) {
          const cy = Math.round(sy + g.h / 2);
          for (let x = sx + 6; x < sx + g.w - 6; x += dash + gap) {
            bctx.fillRect(x, cy, dash, 1);
          }
        } else {
          const cx = Math.round(sx + g.w / 2);
          for (let y = sy + 6; y < sy + g.h - 6; y += dash + gap) {
            bctx.fillRect(cx, y, 1, dash);
          }
        }

        // Asphalt noise.
        for (let y = sy; y < sy + g.h; y += 6) {
          for (let x = sx; x < sx + g.w; x += 6) {
            const h = hash2i((g.x + x - sx) >> 2, (g.y + y - sy) >> 2) & 255;
            if (h < 10) {
              bctx.fillStyle = "rgba(231,236,255,0.04)";
              bctx.fillRect(x + (h & 1), y + ((h >> 1) & 1), 1, 1);
            } else if (h > 248) {
              bctx.fillStyle = "rgba(0,0,0,0.18)";
              bctx.fillRect(x + (h & 1), y + ((h >> 2) & 1), 1, 1);
            }
          }
        }
      } else if (g.kind === "grass_patch") {
        bctx.fillStyle = "rgba(34,54,36,0.55)";
        bctx.fillRect(sx, sy, g.w, g.h);
        bctx.fillStyle = "rgba(110,170,110,0.12)";
        for (let k = 0; k < 18; k += 1) {
          const h = hash2i((g.x >> 2) + k * 11, (g.y >> 2) + k * 7);
          const x = sx + (h % Math.max(1, g.w - 2));
          const y = sy + ((h >>> 8) % Math.max(1, g.h - 2));
          bctx.fillRect(x, y, 1, 1);
          if ((h & 7) === 0) bctx.fillRect(x + 1, y, 1, 1);
        }
      } else if (g.kind === "dirt_patch") {
        bctx.fillStyle = "rgba(78,59,43,0.35)";
        bctx.fillRect(sx, sy, g.w, g.h);
        bctx.fillStyle = "rgba(0,0,0,0.14)";
        for (let k = 0; k < 16; k += 1) {
          const h = hash2i((g.x >> 2) + k * 9, (g.y >> 2) + k * 13);
          const x = sx + (h % Math.max(1, g.w - 2));
          const y = sy + ((h >>> 8) % Math.max(1, g.h - 2));
          bctx.fillRect(x, y, 1, 1);
        }
      } else if (g.kind === "helipad") {
        // Helipad + helicopter (extraction).
        const cx = Math.round(g.cx - camX);
        const cy = Math.round(g.cy - camY);
        if (extractionView) {
          extractionView.pad(bctx, cx, cy, state.time);
          const ex = mission.extract;
          if (!state.win && ((!siege && !villaMode) || (ex.phase === "landed" && (!ex.approach || state.gameOver)))) {
            extractionView.parked(bctx, cx, cy, state.time, ex);
          }
          continue;
        }

        bctx.fillStyle = "rgba(28,30,34,0.92)";
        bctx.fillRect(sx, sy, g.w, g.h);
        bctx.strokeStyle = "rgba(231,236,255,0.12)";
        bctx.strokeRect(sx + 0.5, sy + 0.5, g.w - 1, g.h - 1);

        // Pad ring
        bctx.strokeStyle = "rgba(255,209,102,0.35)";
        bctx.lineWidth = 2;
        bctx.beginPath();
        bctx.arc(cx, cy, 34, 0, Math.PI * 2);
        bctx.stroke();
        bctx.lineWidth = 1;

        // "H"
        bctx.fillStyle = "rgba(231,236,255,0.18)";
        bctx.fillRect(cx - 10, cy - 10, 2, 20);
        bctx.fillRect(cx + 8, cy - 10, 2, 20);
        bctx.fillRect(cx - 10, cy - 1, 20, 2);

        // Helicopter silhouette (top-down).
        bctx.fillStyle = "rgba(70,78,84,0.95)";
        bctx.beginPath();
        bctx.ellipse(cx, cy, 10, 6, 0, 0, Math.PI * 2);
        bctx.fill();
        bctx.fillStyle = "rgba(20,20,24,0.9)";
        bctx.fillRect(cx + 9, cy - 1, 12, 2); // tail
        bctx.fillRect(cx - 2, cy - 9, 4, 3); // cockpit

        // Rotor (animated)
        const rotor = state.time * 18;
        const rx = Math.cos(rotor);
        const ry = Math.sin(rotor);
        bctx.strokeStyle = "rgba(231,236,255,0.35)";
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(cx - rx * 18, cy - ry * 18);
        bctx.lineTo(cx + rx * 18, cy + ry * 18);
        bctx.moveTo(cx - ry * 14, cy + rx * 14);
        bctx.lineTo(cx + ry * 14, cy - rx * 14);
        bctx.stroke();

        // Extraction beacon (visible even in explored fog; stronger in clear view).
        const pulse = (Math.sin(state.time * 3.2) + 1) * 0.5;
        bctx.globalAlpha = 0.18 + pulse * 0.18;
        bctx.fillStyle = "rgba(122,255,180,0.9)";
        bctx.beginPath();
        bctx.arc(cx, cy, 48 + pulse * 6, 0, Math.PI * 2);
        bctx.fill();
        bctx.globalAlpha = 1;
      }
    }

    if (scene) return;

    // Subtle texture specks (no blocky pattern).
    for (let y = 0; y < BASE_H; y += 4) {
      for (let x = 0; x < BASE_W; x += 4) {
        const wx = (camX + x) >> 3;
        const wy = (camY + y) >> 3;
        const h = hash2i(wx, wy) & 255;
        if (h < 10) {
          bctx.fillStyle = "rgba(231,236,255,0.03)";
          bctx.fillRect(x + ((h >> 2) & 1), y + ((h >> 3) & 1), 1, 1);
        } else if (h > 246) {
          bctx.fillStyle = "rgba(0,0,0,0.12)";
          bctx.fillRect(x + ((h >> 2) & 1), y + ((h >> 4) & 1), 1, 1);
        }
      }
    }

    if (villaFloor) bctx.drawImage(villaFloor, -camX, -camY);
    else if (villaMode) {
      bctx.save();
      bctx.translate(-camX,-camY);
      window.villaArt.ground(bctx,world,true);
      bctx.restore();
    }
    const art = villaMode ? window.villaArt : world?.zones && window.portDistrictArt;
    function drawTile(area, paint) {
      bctx.save();
      bctx.translate(area.x - camX, area.y - camY);
      bctx.beginPath();
      const pad = area.overhang ?? 0;
      bctx.rect(-pad, -pad, area.w + 2*pad, area.h + 2*pad);
      bctx.clip();
      paint(bctx, area, world?.snow);
      bctx.restore();
    }
    if (world?.harbor) window.portHarbor.draw(bctx, world.harbor, camX, camY, state.time, tuning);
    if (art) {
      if (!villaMode && !mission.extract) drawTile({ x: playerSpawn.x - 76, y: playerSpawn.y - 76, w: 152, h: 152 }, art.pad);
      for (const site of world.sites) for (const cell of site.cells) drawTile(cell.pad, window.portSites.floor);
      if (!villaMode) for (const patch of world.brush ?? []) drawTile(patch, art.cover);
      for (const room of world.buildings) drawTile(room, art.floor);
      if (villaMode) for (const item of world.furniture) {
        if (item.destroyed) drawTile(item, art.cover);
      }
      if (world?.helicopter?.destroyed) drawTile(world.helicopter, art.cover);
    }

    // Covers (colliding objects)
    for (let i = 0; i < covers.length; i += 1) {
      const c = covers[i];
      const sx = c.x - camX;
      const sy = c.y - camY;
      if (c.overhang) {
        drawTile(c, art.cover);
        continue;
      }
      if (sx > BASE_W || sy > BASE_H || sx + c.w < 0 || sy + c.h < 0) continue;

      // Shadow (adds depth).
      bctx.fillStyle = COLORS.coverShadow;
      bctx.fillRect(Math.round(sx + 2), Math.round(sy + 2), c.w, c.h);

      if (c.kind === "container") {
        const colors = {
          red: ["rgba(195,72,66,0.95)", "rgba(150,52,48,0.95)"],
          blue: ["rgba(68,118,196,0.95)", "rgba(44,86,155,0.95)"],
          green: ["rgba(74,168,118,0.95)", "rgba(48,124,84,0.95)"],
          yellow: ["rgba(214,178,76,0.95)", "rgba(168,134,48,0.95)"],
          grey: ["rgba(120,128,140,0.95)", "rgba(86,92,104,0.95)"],
        };
        const pal = colors[c.palette] || colors.grey;
        bctx.fillStyle = pal[0];
        bctx.fillRect(sx, sy, c.w, c.h);
        bctx.fillStyle = pal[1];
        bctx.fillRect(sx + 2, sy + 2, c.w - 4, c.h - 4);

        // Corrugation ridges.
        bctx.fillStyle = "rgba(0,0,0,0.18)";
        for (let x = 6; x < c.w - 6; x += 12) {
          bctx.fillRect(Math.round(sx + x), Math.round(sy + 3), 1, c.h - 6);
        }

        // Corner hints / label.
        bctx.fillStyle = "rgba(231,236,255,0.10)";
        bctx.fillRect(Math.round(sx + 4), Math.round(sy + 4), 4, 2);
        bctx.fillRect(Math.round(sx + c.w - 8), Math.round(sy + 4), 4, 2);
        bctx.fillStyle = "rgba(0,0,0,0.22)";
        bctx.fillRect(Math.round(sx + 10), Math.round(sy + c.h - 7), 18, 3);

        bctx.strokeStyle = "rgba(231,236,255,0.14)";
        bctx.strokeRect(sx + 0.5, sy + 0.5, c.w - 1, c.h - 1);
        if (sight && bctx.canvas === buffer) {
          bctx.fillStyle = "#fff0caab";
          bctx.fillRect(sx + 1, sy + .5, c.w - 2, 1);
        }
      } else if (art) {
        drawTile(c, art.cover);
      } else if (c.kind === "crate") {
        bctx.fillStyle = "rgba(132,92,54,0.95)";
        bctx.fillRect(sx, sy, c.w, c.h);
        bctx.fillStyle = "rgba(92,62,36,0.95)";
        bctx.fillRect(sx + 1, sy + 1, c.w - 2, c.h - 2);
        bctx.strokeStyle = "rgba(231,236,255,0.12)";
        bctx.strokeRect(sx + 0.5, sy + 0.5, c.w - 1, c.h - 1);
        // X braces
        bctx.fillStyle = "rgba(0,0,0,0.22)";
        for (let t = 0; t < c.w; t += 2) {
          const x = Math.round(sx + t);
          const y1 = Math.round(sy + (t * c.h) / c.w);
          const y2 = Math.round(sy + c.h - 1 - (t * c.h) / c.w);
          bctx.fillRect(x, y1, 1, 1);
          bctx.fillRect(x, y2, 1, 1);
        }
      } else if (c.kind === "table") {
        // Table top
        bctx.fillStyle = "rgba(70,58,44,0.95)";
        bctx.fillRect(sx, sy, c.w, c.h);
        bctx.fillStyle = "rgba(95,80,62,0.85)";
        bctx.fillRect(sx + 1, sy + 1, c.w - 2, c.h - 3);
        // Legs
        bctx.fillStyle = "rgba(0,0,0,0.35)";
        bctx.fillRect(Math.round(sx + 2), Math.round(sy + c.h - 2), 1, 2);
        bctx.fillRect(Math.round(sx + c.w - 3), Math.round(sy + c.h - 2), 1, 2);
        bctx.strokeStyle = "rgba(231,236,255,0.10)";
        bctx.strokeRect(sx + 0.5, sy + 0.5, c.w - 1, c.h - 1);
      } else if (c.kind === "house") {
        // Roof
        bctx.fillStyle = "rgba(58,62,70,0.95)";
        bctx.fillRect(sx, sy, c.w, c.h);
        bctx.fillStyle = "rgba(78,84,95,0.9)";
        bctx.fillRect(sx + 2, sy + 2, c.w - 4, c.h - 4);
        // Roof seams
        bctx.fillStyle = "rgba(0,0,0,0.18)";
        for (let x = 6; x < c.w - 6; x += 14) {
          bctx.fillRect(Math.round(sx + x), Math.round(sy + 3), 1, c.h - 6);
        }
        // Door / window hints based on doorSide
        const doorW = 8;
        const doorH = 12;
        let dx = sx + Math.round(c.w / 2 - doorW / 2);
        let dy = sy + c.h - doorH - 2;
        if (c.doorSide === 0) {
          dy = sy + 2;
        } else if (c.doorSide === 1) {
          dx = sx + c.w - doorH - 2;
          dy = sy + Math.round(c.h / 2 - doorW / 2);
        } else if (c.doorSide === 3) {
          dx = sx + 2;
          dy = sy + Math.round(c.h / 2 - doorW / 2);
        }
        bctx.fillStyle = "rgba(22,22,26,0.85)";
        bctx.fillRect(dx, dy, c.doorSide % 2 === 0 ? doorW : doorH, c.doorSide % 2 === 0 ? doorH : doorW);
        bctx.fillStyle = "rgba(231,236,255,0.08)";
        bctx.fillRect(Math.round(dx + 2), Math.round(dy + 2), 2, 2);

        bctx.strokeStyle = "rgba(231,236,255,0.14)";
        bctx.strokeRect(sx + 0.5, sy + 0.5, c.w - 1, c.h - 1);
      } else if (c.kind === "wall") {
        bctx.fillStyle = "rgba(46,52,58,0.95)";
        bctx.fillRect(sx, sy, c.w, c.h);
        bctx.fillStyle = "rgba(28,30,34,0.95)";
        bctx.fillRect(sx + 1, sy + 1, c.w - 2, c.h - 2);
        bctx.strokeStyle = "rgba(231,236,255,0.10)";
        bctx.strokeRect(sx + 0.5, sy + 0.5, c.w - 1, c.h - 1);
        // Fence posts
        bctx.fillStyle = "rgba(231,236,255,0.06)";
        if (c.horizontal) {
          for (let x = 6; x < c.w - 6; x += 18) {
            bctx.fillRect(Math.round(sx + x), Math.round(sy + 2), 1, Math.max(1, c.h - 4));
          }
        } else {
          for (let y = 6; y < c.h - 6; y += 18) {
            bctx.fillRect(Math.round(sx + 2), Math.round(sy + y), Math.max(1, c.w - 4), 1);
          }
        }
      } else {
        // Fallback cover.
        bctx.fillStyle = COLORS.cover0;
        bctx.fillRect(sx, sy, c.w, c.h);
        bctx.fillStyle = COLORS.cover1;
        bctx.fillRect(sx + 1, sy + 1, c.w - 2, c.h - 2);
        bctx.strokeStyle = COLORS.coverEdge;
        bctx.lineWidth = 1;
        bctx.strokeRect(sx + 0.5, sy + 0.5, c.w - 1, c.h - 1);
      }
    }
    if (art) for (const room of world.buildings) {
      if (!window.portDistrictArt.open(room, player, tuning.roofDistance)) drawTile(room, art.roof);
      else if (villaMode) {
        bctx.save();
        bctx.globalCompositeOperation = "lighter";
        bctx.globalAlpha = tuning.roomLight / 100;
        drawTile(room, art.lights);
        bctx.restore();
      }
    }
    if (villaWeather && world.snow) {
      bctx.save();
      bctx.translate(-camX, -camY);
      bctx.beginPath();
      bctx.rect(camX, camY, BASE_W, BASE_H);
      for (const room of world.buildings) {
        if (window.portDistrictArt.open(room, player, tuning.roofDistance)) bctx.rect(room.x, room.y, room.w, room.h);
      }
      bctx.clip("evenodd");
      villaWeather.flakes(bctx, camX, camY, performance.now() / 1000, false, wake);
      bctx.restore();
    }
  }

  function drawVfx(camX, camY) {
    if (footprints) {
      const mode = scene?.weather?.mode ?? villaWeather?.mode ?? tuning.weather;
      footprints.draw(bctx, camX, camY, BASE_W, BASE_H, state.time, tuning, mode === "大雪", isVisibleToPlayer);
    }
    // Blood puddles & bodies (treated as "terrain" - visible in explored fog).
    for (let i = 0; i < state.corpses.length; i += 1) {
      const c = state.corpses[i];
      const sx = c.x - camX;
      const sy = c.y - camY;
      if (sx < -40 || sy < -40 || sx > BASE_W + 40 || sy > BASE_H + 40) continue;
      if (c.kind === "puddle") {
        bctx.fillStyle = "rgba(180,30,30,0.28)";
        bctx.beginPath();
        bctx.ellipse(sx, sy, 7, 4.5, 0, 0, Math.PI * 2);
        bctx.fill();
      } else if (c.fall) {
        if (c.fall.age >= soldier.fallTime || isVisibleToPlayer(c.x, c.y)) {
          if (c.fall.vip) window.villaVip.portrait(bctx, c.fall, sx, sy, c.fall.age / soldier.fallTime);
          else soldier.drawFall(bctx, c.fall, sx, sy);
        }
      } else if (c.kind === "body") {
        bctx.fillStyle = "rgba(25,25,28,0.9)";
        bctx.beginPath();
        bctx.ellipse(sx, sy, 6.5, 3.5, c.a || 0, 0, Math.PI * 2);
        bctx.fill();
        bctx.fillStyle = "rgba(231,236,255,0.35)";
        bctx.fillRect(Math.round(sx - 2), Math.round(sy - 1), 4, 2);
      }
    }

    combat?.draw(bctx, camX, camY, BASE_W, BASE_H);
    // Dynamic particles (only visible in current clear view).
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      if (p.kind !== "blood" && !isVisibleToPlayer(p.x, p.y)) continue;
      const sx = p.x - camX;
      const sy = p.y - camY;
      if (sx < -10 || sy < -10 || sx > BASE_W + 10 || sy > BASE_H + 10) continue;

      if (p.kind === "flash") {
        const t = clamp(p.ttl / 0.06, 0, 1);
        bctx.globalAlpha = t;
        bctx.fillStyle = "rgba(255,209,102,0.95)";
        bctx.beginPath();
        bctx.ellipse(sx, sy, 6, 2.8, p.a, 0, Math.PI * 2);
        bctx.fill();
        bctx.fillStyle = "rgba(255,245,200,0.95)";
        bctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
        bctx.globalAlpha = 1;
      } else if (p.kind === "spark") {
        const t = clamp(p.ttl / 0.2, 0, 1);
        bctx.globalAlpha = t;
        bctx.fillStyle = "rgba(255,245,200,0.85)";
        bctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
        bctx.globalAlpha = 1;
      } else if (p.kind === "blood") {
        const t = clamp(p.ttl / 0.7, 0, 1);
        bctx.globalAlpha = t;
        bctx.fillStyle = "rgba(170,20,20,0.85)";
        const s = p.size || 1;
        bctx.fillRect(Math.round(sx), Math.round(sy), s, s);
        bctx.globalAlpha = 1;
      }
    }
  }

  function drawCharacter(camX, camY, ent, baseColor, highlightColor) {
    const sx = Math.round(ent.x - camX);
    const sy = Math.round(ent.y - camY);
    const a = ent.angle || 0;

    const isRolling = ent.rollT !== undefined && ent.rollT > 0;
    const isDown = ent.hp !== undefined && ent.hp <= 0;

    const d = dir8(a);
    const DIRS = [
      { fx: -1, fy: 0 }, // left
      { fx: -1, fy: -1 }, // up-left
      { fx: 0, fy: -1 }, // up
      { fx: 1, fy: -1 }, // up-right
      { fx: 1, fy: 0 }, // right
      { fx: 1, fy: 1 }, // down-right
      { fx: 0, fy: 1 }, // down
      { fx: -1, fy: 1 }, // down-left
    ];
    const fx = DIRS[d].fx;
    const fy = DIRS[d].fy;
    const rx = -fy;
    const ry = fx;

    const outline = "rgba(0,0,0,0.72)";

    // Palette inspired by "modern top-down soldier" style (original, not copied).
    const uniform = "rgba(92,112,60,0.98)";
    const uniformShade = "rgba(58,72,36,0.98)";
    const uniformHi = "rgba(140,165,92,0.7)";

    const vest = "rgba(46,52,58,0.98)";
    const vestShade = "rgba(28,30,34,0.98)";
    const vestHi = "rgba(231,236,255,0.18)";

    const gear = "rgba(231,236,255,0.6)";
    const gearDark = "rgba(18,18,22,0.95)";
    const boots = "rgba(14,14,18,0.98)";
    const skin = "rgba(236,214,190,0.98)";
    const skinShade = "rgba(208,176,150,0.95)";
    const helmet = "rgba(74,92,44,0.98)";
    const helmetShade = "rgba(44,54,28,0.98)";
    const helmetHi = "rgba(231,236,255,0.18)";

    // Team accent (player/enemy differentiation).
    const accent = baseColor;
    const visor = highlightColor || "rgba(231,236,255,0.6)";

    const pixels = [];
    function add(dx, dy, color) {
      pixels.push({ x: sx + dx, y: sy + dy, c: color });
    }

    function addFR(f, r, color) {
      add(f * fx + r * rx, f * fy + r * ry, color);
    }

    function addDiskFR(f0, r0, radius, color) {
      for (let f = -radius; f <= radius; f += 1) {
        for (let r = -radius; r <= radius; r += 1) {
          if (f * f + r * r > radius * radius) continue;
          addFR(f0 + f, r0 + r, color);
        }
      }
    }

    function drawPixelList(list) {
      for (let i = 0; i < list.length; i += 1) {
        const p = list[i];
        bctx.fillStyle = p.c;
        bctx.fillRect(p.x, p.y, 1, 1);
      }
    }

    function drawOutlined(list) {
      const key = (x, y) => `${x},${y}`;
      const filled = new Set();
      for (let i = 0; i < list.length; i += 1) filled.add(key(list[i].x, list[i].y));

      const outlinePts = [];
      const neigh = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ];

      for (let i = 0; i < list.length; i += 1) {
        const p = list[i];
        for (let n = 0; n < neigh.length; n += 1) {
          const nx = p.x + neigh[n][0];
          const ny = p.y + neigh[n][1];
          const k = key(nx, ny);
          if (filled.has(k)) continue;
          outlinePts.push({ x: nx, y: ny, c: outline });
          filled.add(k);
        }
      }

      drawPixelList(outlinePts);
      drawPixelList(list);
    }

    bctx.save();

    // Soft ground shadow.
    bctx.fillStyle = "rgba(0,0,0,0.25)";
    bctx.beginPath();
    bctx.ellipse(sx, sy + 3, 6, 3.2, 0, 0, Math.PI * 2);
    bctx.fill();

    // Hit flash.
    if (ent.hitT !== undefined && ent.hitT > 0) {
      bctx.globalAlpha = 0.55;
      bctx.fillStyle = "rgba(255,110,110,0.7)";
      bctx.beginPath();
      bctx.ellipse(sx, sy, 7, 5.5, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.globalAlpha = 1;
    }

    if (isDown) {
      // Prone body (directional).
      for (let f = -4; f <= 4; f += 1) {
        for (let r = -2; r <= 2; r += 1) {
          const col = Math.abs(r) === 2 ? uniformShade : uniform;
          addFR(f, r, col);
        }
      }
      // Vest stripe.
      addFR(0, 0, vest);
      addFR(1, 0, vestShade);
      addFR(2, 0, vestShade);
      // Helmet/head at the "front" of the prone body.
      addDiskFR(5, 0, 1, helmetShade);
      addFR(6, 0, helmet);
      addFR(6, 1, helmet);
      addFR(6, -1, helmet);
      addFR(7, 0, helmetHi);
      // Face hint.
      addFR(5, 0, visor);
      // Dropped pistol near hands.
      addFR(2, 2, gearDark);
      addFR(3, 2, gear);
      addFR(4, 2, "rgba(255,245,200,0.35)");
      drawOutlined(pixels);
      bctx.restore();
      return;
    }

    if (isRolling) {
      // Rolling capsule (still readable as human).
      const rollK = 1 - ent.rollT / 0.34;
      bctx.globalAlpha = 0.9;
      // Body roll: oriented across right axis.
      for (let r = -4; r <= 4; r += 1) {
        for (let f = -2; f <= 2; f += 1) {
          const wobble = ((r + f + Math.floor(state.time * 30)) % 3) * 0.06;
          bctx.globalAlpha = 0.62 - rollK * 0.18 - wobble;
          addFR(f, r, uniformShade);
        }
      }
      bctx.globalAlpha = 0.85;
      addDiskFR(1, -1, 1, helmet);
      addFR(2, -1, helmetHi);
      addFR(0, -1, helmetShade);
      bctx.globalAlpha = 1;
      drawOutlined(pixels);
      bctx.restore();
      return;
    }

    // Standing / moving (top-down human with gun).
    // Legs (walk cycle) in forward axis.
    const speed = Math.hypot(ent.vx || 0, ent.vy || 0);
    const walkK = clamp(speed / 60, 0, 1);
    const step = Math.round(Math.sin(state.time * 10) * walkK);
    addFR(-2, 2 + step, boots);
    addFR(-2, -2 - step, boots);
    addFR(-1, 2, uniformShade);
    addFR(-1, -2, uniformShade);

    // Torso: uniform base.
    for (let f = -1; f <= 2; f += 1) {
      for (let r = -2; r <= 2; r += 1) {
        const edge = Math.abs(r) === 2 || f === -1 || f === 2;
        addFR(f, r, edge ? uniformShade : uniform);
      }
    }

    // Vest plate.
    for (let f = 0; f <= 2; f += 1) {
      for (let r = -1; r <= 1; r += 1) addFR(f, r, vest);
    }
    addFR(1, 0, vestHi);
    addFR(2, -1, vestShade);
    addFR(2, 1, vestShade);

    // Backpack.
    addFR(-2, 0, vestShade);
    addFR(-3, 0, vestShade);
    addFR(-2, 1, vestShade);
    addFR(-2, -1, vestShade);

    // Helmet + head (helmet dominates, small skin only for face cue).
    addDiskFR(4, 0, 1, helmet);
    addFR(5, 0, helmetHi);
    addFR(3, 0, helmetShade);
    addFR(4, 1, helmet);
    addFR(4, -1, helmet);
    // Face/visor cue in forward direction.
    addFR(6, 0, visor);
    addFR(6, 1, skinShade);

    // Arms + hands extended holding pistol.
    addFR(2, 2, uniformShade);
    addFR(2, -2, uniformShade);
    addFR(3, 1, skinShade);
    addFR(3, -1, skinShade);
    addFR(3, 0, skin);

    // Pistol (short): barrel + slide + handle.
    const recoilPx =
      ent.shootT !== undefined && ent.shootT > 0 ? Math.max(0, Math.floor((ent.shootT / 0.08) * 2)) : 0;
    addFR(4 - recoilPx, 0, gearDark);
    addFR(5 - recoilPx, 0, gear);
    addFR(6 - recoilPx, 0, gear);
    addFR(5 - recoilPx, 1, gearDark);
    addFR(6 - recoilPx, 0, "rgba(255,245,200,0.45)");

    // Team armband / accent.
    addFR(1, 2, accent);

    drawOutlined(pixels);
    bctx.restore();
  }

  function drawClassicSafes(camX, camY) {
    for (let i = 0; i < mission.safes.length; i += 1) {
      const s = mission.safes[i];
      if (s.collected) continue;
      if (!isVisibleToPlayer(s.x, s.y)) continue;
      const sx = Math.round(s.x - camX);
      const sy = Math.round(s.y - camY);

      const pulse = (Math.sin(state.time * 4.2 + i) + 1) * 0.5;
      bctx.globalAlpha = 0.28 + pulse * 0.22;
      bctx.fillStyle = "rgba(255,209,102,0.95)";
      bctx.beginPath();
      bctx.arc(sx, sy, 10 + pulse * 2, 0, Math.PI * 2);
      bctx.fill();
      bctx.globalAlpha = 1;

      // Safe body
      bctx.fillStyle = "rgba(60,64,70,0.95)";
      bctx.fillRect(sx - 5, sy - 5, 10, 10);
      bctx.fillStyle = "rgba(88,92,100,0.95)";
      bctx.fillRect(sx - 4, sy - 4, 8, 8);
      bctx.fillStyle = "rgba(0,0,0,0.35)";
      bctx.fillRect(sx - 4, sy + 2, 8, 1);
      bctx.fillStyle = "rgba(231,236,255,0.45)";
      bctx.fillRect(sx - 1, sy - 1, 2, 2);

      // Interaction hint / progress ring.
      const dx = s.x - player.x;
      const dy = s.y - player.y;
      const inRange = dx * dx + dy * dy <= SAFE_RANGE * SAFE_RANGE;
      if (inRange) {
        bctx.strokeStyle = "rgba(231,236,255,0.55)";
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.arc(sx, sy, 14, 0, Math.PI * 2);
        bctx.stroke();
        if (player.interactIdx === i) {
          const progress = clamp(player.interactT / 5.0, 0, 1);
          bctx.strokeStyle = "rgba(255,209,102,0.85)";
          bctx.lineWidth = 2;
          bctx.beginPath();
          bctx.arc(sx, sy, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
          bctx.stroke();
          bctx.lineWidth = 1;
        } else {
          bctx.fillStyle = "rgba(231,236,255,0.7)";
          bctx.fillRect(sx - 2, sy - 18, 4, 1);
          bctx.fillRect(sx - 2, sy - 17, 1, 3);
          bctx.fillRect(sx - 2, sy - 13, 4, 1);
        }
      }
    }
  }

  function drawEnemyVision(c, camX, camY) {
    const snow = heavySnow() && outsideRoom(player);
    c.save();
    c.translate(-camX, -camY);
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.down || e.flashT > 0 || e === vipTeam?.vehicle?.driver ||
          (e === vipTeam?.vip && vipTeam.vehicle) || !sight.inside(e, camX, camY, 0) ||
          !isVisibleToPlayer(e.x, e.y)) continue;

      const vip = e === vipTeam?.vip;
      const senses = vip ? { sight: tuning.vipSight } : enemySenses(e);
      const color = !e.recognition ? "#ffbf95" : e.recognition < tuning.observeAt / 100 ? "#ffe88b" : "#ff923d";
      if (player.sneaking && !e.confirmed && senses !== combatTuning && (!vip || vipTeam.phase === "routine" || vipTeam.phase === "observe")) {
        const half = degToRad(vip ? tuning.vipFov : ENEMY_FOV_DEG) / 2;
        const range = snow && outsideRoom(e) ? snowRange(senses) : senses.sight;
        // Cull distant walls once per fan, then clip rays against nearby cover and smoke.
        const nearby = covers.filter(r => !r.seeThrough && r.x <= e.x + range && r.x + r.w >= e.x - range &&
          r.y <= e.y + range && r.y + r.h >= e.y - range);
        const rays = 80;
        c.beginPath();
        c.moveTo(e.x, e.y);
        for (let i = 0; i <= rays; i++) {
          const angle = e.angle + half * (2 * i / rays - 1);
          const dx = Math.cos(angle), dy = Math.sin(angle);
          let d = range;
          for (const r of nearby) d = raycastRect(e.x, e.y, dx, dy, r, d, 0) ?? d;
          d = tactics.smokeLimit(e.x, e.y, dx, dy, d);
          c.lineTo(e.x + dx * d, e.y + dy * d);
        }
        c.closePath();
        c.fillStyle = color + "1f";
        c.fill();
        c.strokeStyle = "#30191466";
        c.lineWidth = 1.8;
        c.stroke();
        c.strokeStyle = color + "cc";
        c.lineWidth = .9;
        c.stroke();
      }

      const dx = Math.cos(e.angle), dy = Math.sin(e.angle);
      const start = soldier.muzzle + 2;
      c.beginPath();
      c.moveTo(e.x + dx * start, e.y + dy * start);
      c.lineTo(e.x + dx * (start + 9), e.y + dy * (start + 9));
      c.strokeStyle = "#171315b0";
      c.lineWidth = 2.5;
      c.stroke();
      c.strokeStyle = color;
      c.lineWidth = 1;
      c.stroke();
    }
    c.restore();
  }

  function drawEntities(camX, camY, inserting) {
    if (sight && !inserting && !state.win && !player.down) drawEnemyVision(bctx, camX, camY);
    // Bullets (only show when within near vision).
    bctx.fillStyle = COLORS.bullet;
    for (let i = 0; i < state.bullets.length; i += 1) {
      const b = state.bullets[i];
      if (!isVisibleToPlayer(b.x, b.y)) continue;
      const sx = b.x - camX;
      const sy = b.y - camY;
      if (sx < -4 || sy < -4 || sx > BASE_W + 4 || sy > BASE_H + 4) continue;
      if (combat) {
        bctx.save();
        bctx.translate(sx, sy);
        bctx.rotate(Math.atan2(b.vy, b.vx));
        bctx.fillStyle = "#ffba4d70";
        bctx.fillRect(-8, -0.45, 8, 0.9);
        bctx.fillStyle = "#fff5c3";
        bctx.fillRect(-3, -0.5, 3, 1);
        bctx.restore();
      } else bctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
    }

    if (tasks) tasks.draw(bctx, camX, camY, isVisibleToPlayer, state.time);
    else drawClassicSafes(camX, camY);

    if (allies && !state.win && !inserting) {
      for (const a of allies.members) {
        if (a.down || a.rising) {
          soldier.drawCasualty(bctx,a,a.x-camX,a.y-camY);
          continue;
        }
        if (a.hp <= 0) continue;
        if (extractionView.introducing) {
          const pose = extractionView.deployment(a, player);
          if (pose) soldier.draw(bctx, { ...a, angle: pose.angle }, pose.x - camX, pose.y - camY, player, pose.stride);
        } else {
          soldier.draw(bctx, a, a.x - camX, a.y - camY, player);
          coverPlan.drawEntry(bctx,a,a.x-camX,a.y-camY,tuning);
          survival.draw(bctx,a,a.x-camX,a.y-camY,tuning);
        }
      }
    }

    // Enemies: not visible outside player vision.
    const partyLabels = vipTeam && tuning.vipLabels ? [] : null;
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i];
      if (!isVisibleToPlayer(e.x, e.y)) continue;
      const sx = e.x - camX;
      const sy = e.y - camY;
      if (e === vipTeam?.vip && vipTeam.vehicle) {
        window.villaArrival.departure(bctx,vipTeam.vehicle,sx,sy,
          {pass:world.pass,settings:tuning,cx:camX,cy:camY,time:state.time});
      }
      else if (e === vipTeam?.vip) window.villaVip.portrait(bctx, e, sx, sy, (e.down?.age ?? 0) / soldier.fallTime);
      else if (e.down) soldier.drawFall(bctx, e.down, sx, sy);
      else if (soldier) {
        const focus = player.melee?.target === e ? player : allies?.members.find(a => a.id === e.focusId);
        soldier.draw(bctx, e, sx, sy, focus ?? player);
        coverPlan.drawEntry(bctx,e,sx,sy,tuning);
        survival.draw(bctx,e,sx,sy,tuning);
      } else drawCharacter(camX, camY, e, COLORS.enemy, e.state === "patrol" ? COLORS.enemy : COLORS.enemyAlert);
      if (soldier && e.hp <= 0) continue;

      if (tuning.showSquad && e.order) {
        const { id, side, pause } = e.order;
        const label = side < 0 ? "左翼" : side > 0 ? "右翼" : pause > 0 ? "间歇" : "压制";
        const y = sy + ((tuning.showCover && e.shelter) || (tuning.showDuty && !siege) ? 27 : 14);
        bctx.save();
        bctx.font = "bold 8px sans-serif";
        bctx.textAlign = "center";
        bctx.fillStyle = "#061321ed";
        bctx.fillRect(sx - 24, y, 48, 11);
        bctx.fillStyle = side ? "#9beaff" : "#ffb886";
        bctx.fillText(id + "队 · " + label, sx, y + 9);
        bctx.restore();
      }
      const status = tuning.showSurvival && (!e.party || e.dodge || e.ammo?.reload || !e.ammo?.rounds) && survival?.label(e);
      if (status) {
        const y = sy + (tuning.showSquad && e.order ? 40 :
          (tuning.showCover && e.shelter) || (tuning.showSearch && e.search) || (tuning.showDuty && !siege) ? 27 : 14);
        bctx.save();
        bctx.font = "bold 8px sans-serif";
        bctx.textAlign = "center";
        bctx.fillStyle = "#061321ed";
        bctx.fillRect(sx - 23, y, 46, 11);
        bctx.fillStyle = e.dodge || e.withdraw || e.ammo?.reload || !e.ammo?.rounds ? "#ff996e" : "#c6e6cf";
        bctx.fillText(status, sx, y + 9);
        bctx.restore();
      }
      if (tuning.showCover && e.shelter) {
        const label = { move: "抢占", hide: "隐蔽", peek: "探头",
          fire: e.shelter.shots ? "射击" : "瞄准", retreat: "回撤" };
        bctx.save();
        bctx.font = "bold 8px sans-serif";
        bctx.textAlign = "center";
        bctx.fillStyle = "#061321ed";
        bctx.fillRect(sx - 21, sy + 14, 42, 11);
        bctx.fillStyle = "#9ce9ff";
        bctx.fillText((e.shelter.box.low ? "低" : "高") + " · " + label[e.shelter.phase], sx, sy + 23);
        bctx.restore();
      } else if (tuning.showSearch && e.search && !siege && !e.recognizing) {
        const s = e.search;
        const label = s.phase === "listen" ? "辨声" : s.phase === "approach" ?
          (s.lost ? "追踪" : "调查") : s.phase === "inspect" ? "环顾" : "搜索";
        bctx.save();
        bctx.font = "bold 8px sans-serif";
        bctx.textAlign = "center";
        bctx.fillStyle = "#061321e8";
        bctx.fillRect(sx - 13, sy + 14, 26, 11);
        bctx.fillStyle = "#ffd178";
        bctx.fillText(label, sx, sy + 23);
        bctx.restore();
      } else if (tuning.showDuty && e.duty && !e.party && !siege) {
        bctx.save();
        bctx.font = "bold 8px sans-serif";
        bctx.textAlign = "center";
        const d = e.duty;
        const title = d.label ?? (d.kind === "post" ? "固定岗" : d.kind === "file" ? "文件 " + d.file : "区巡");
        bctx.fillStyle = "#061321df";
        bctx.fillRect(sx - 25, sy + 14, 50, 11);
        bctx.fillStyle = "#ffde93";
        bctx.fillText(title + (e.state === "patrol" ? "" : " · 离岗"), sx, sy + 23);
        bctx.restore();
      }
      if (tasks?.intel?.officer === e) {
        bctx.save();
        bctx.fillStyle = "#ffd363";
        bctx.font = "bold 14px sans-serif";
        bctx.fillText("★", sx + 11, sy - 18);
        bctx.restore();
      }

      if (e.party) {
        bctx.save();
        bctx.fillStyle = e === vipTeam.vip ? "#ffdb61" : "#72eaff";
        bctx.fillRect(sx-5, sy-15, 10, 2);
        partyLabels?.push({e,x:sx,y:sy});
        bctx.restore();
      }
      // Enemy HP bar.
      const hpRatio = clamp(e.hp / (e.profile?.hp ?? tuning.hp), 0, 1);
      const barW = 18;
      const barH = 3;
      const bx = Math.round(sx - barW / 2);
      const by = Math.round(sy - (soldier ? soldier.muzzle + 5 : ENEMY_RADIUS + 7));
      bctx.fillStyle = "rgba(0,0,0,0.55)";
      bctx.fillRect(bx, by, barW, barH);
      bctx.fillStyle = e.state === "patrol" ? COLORS.enemy : COLORS.enemyAlert;
      bctx.fillRect(bx, by, Math.max(1, Math.floor(barW * hpRatio)), barH);
      bctx.strokeStyle = "rgba(231,236,255,0.18)";
      bctx.lineWidth = 1;
      bctx.strokeRect(bx + 0.5, by + 0.5, barW - 1, barH - 1);
      if (sight && !(villaMode && alertness.drawCall(bctx,e,Math.round(sx),by))) {
        window.portDetection.draw(bctx, e, tuning, Math.round(sx), by);
      }
    }

    if (partyLabels?.length) window.villaVip.labels(bctx,vipTeam,partyLabels,tuning);
    if (inserting) return;
    if (player.down || player.rising) {
      soldier.drawCasualty(bctx,player,player.x-camX,player.y-camY);
      return;
    }
    if (player.aid?.treating) {
      soldier.draw(bctx,{...player,color:"#8ee9da"},player.x-camX,player.y-camY,player);
      return;
    }
    if (playerFall) {
      soldier.drawFall(bctx, playerFall, player.x - camX, player.y - camY);
      return;
    }
    if (extractionView?.introducing) {
      const { walk, x, y, angle } = extractionView.arrival;
      if (walk > 0) {
        drawPlayerSprite(camX - x, camY - y, {
          ...player, angle, stepping: walk < 1, legAngle: Math.atan2(-y, -x),
          stridePhase: walk * 1.25 % 1,
        });
      }
      return;
    }

    // Boarding is visual only. Keep the final simulation coordinates intact.
    if (extractionView && state.win) {
      const progress = extractionView.boarding;
      if (progress < 1) {
        const x = camX + (player.x - mission.extract.x) * progress;
        const y = camY + (player.y - mission.extract.y) * progress;
        if (!drawPlayerSprite(x, y)) drawCharacter(x, y, player, COLORS.player, COLORS.hud);
      }
      return;
    }

    // Player
    {
      if (!drawPlayerSprite(camX, camY)) {
        drawCharacter(camX, camY, player, COLORS.player, "rgba(231,236,255,0.65)");
      }
      const sx = player.x - camX;
      const sy = player.y - camY;

      if (!portRound) drawPlayerBars(bctx,sx,sy);

      const choice = meleeTarget(throwAim());
      const victim = choice?.silent && choice.target;
      if (victim && isVisibleToPlayer(victim.x, victim.y)) {
        bctx.save();
        bctx.translate(Math.round(victim.x - camX), Math.round(victim.y - camY) - 33);
        bctx.fillStyle = "#091c20ee";
        bctx.fillRect(-12, -7, 24, 14);
        bctx.fillStyle = "#8affcc";
        bctx.font = "bold 11px monospace";
        bctx.textAlign = "center";
        bctx.textBaseline = "middle";
        bctx.fillText(MELEE_KEY, 5, 1);
        bctx.translate(-5, 0);
        bctx.rotate(0.6);
        bctx.fillRect(-1, 2, 2, 4);
        bctx.fillRect(-3, 1, 6, 1);
        bctx.beginPath();
        bctx.moveTo(-1.5, 0);
        bctx.lineTo(-1.5, -6);
        bctx.lineTo(1.5, -3);
        bctx.lineTo(1.5, 0);
        bctx.fill();
        bctx.restore();
      }

      // Reload ring (animation).
      if (player.reloadT > 0) {
        const progress = clamp(1 - player.reloadT / player.reloadDuration, 0, 1);
        state.lastReloadProgress = progress;
        const start = -Math.PI / 2;
        const end = start + Math.PI * 2 * progress;
        bctx.strokeStyle = "rgba(231,236,255,0.75)";
        bctx.lineWidth = 2;
        bctx.beginPath();
        bctx.arc(sx, sy, PLAYER_RADIUS + 4.5, start, end);
        bctx.stroke();
        bctx.lineWidth = 1;
      } else {
        state.lastReloadProgress = 0;
      }
    }

    // V2 draws its own reticle after the fog and sound overlays.
    if (player.aiming && !window.drawPortReticle) {
      const worldX = camX + input.mouseBX;
      const worldY = camY + input.mouseBY;
      const dx = worldX - player.x;
      const dy = worldY - player.y;
      const d = Math.hypot(dx, dy);
      const dir = d > 1e-6 ? { x: dx / d, y: dy / d } : { x: Math.cos(player.angle), y: Math.sin(player.angle) };
      const dist = clamp(d, 20, 180);
      const rx = player.x + dir.x * dist;
      const ry = player.y + dir.y * dist;
      const sx = rx - camX;
      const sy = ry - camY;
      bctx.strokeStyle = "rgba(231,236,255,0.75)";
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.arc(sx, sy, 6, 0, Math.PI * 2);
      bctx.stroke();
      bctx.beginPath();
      bctx.moveTo(sx - 8, sy);
      bctx.lineTo(sx - 3, sy);
      bctx.moveTo(sx + 3, sy);
      bctx.lineTo(sx + 8, sy);
      bctx.moveTo(sx, sy - 8);
      bctx.lineTo(sx, sy - 3);
      bctx.moveTo(sx, sy + 3);
      bctx.lineTo(sx, sy + 8);
      bctx.stroke();
    }
  }

  function drawHearingPings(camX, camY, bctx) {
    for (let i = 0; i < state.heardPings.length; i += 1) {
      const p = state.heardPings[i];
      const sx = p.x - camX;
      const sy = p.y - camY;
      if (sx < -80 || sy < -80 || sx > BASE_W + 80 || sy > BASE_H + 80) continue;
      const t = p.t;
      const k = 1 - t / 0.55;
      const radius = 10 + k * 30;
      bctx.strokeStyle = COLORS.sound;
      bctx.lineWidth = 1;
      bctx.globalAlpha = clamp(1 - k * 0.9, 0, 1);
      bctx.beginPath();
      bctx.arc(sx, sy, radius, 0, Math.PI * 2);
      bctx.stroke();

      const concentric = optPlayerNoise ? optPlayerNoise.checked === true : true;
      if (concentric && p.src === "player") {
        bctx.globalAlpha = clamp(1 - k * 0.95, 0, 1) * 0.65;
        bctx.beginPath();
        bctx.arc(sx, sy, radius + 7, 0, Math.PI * 2);
        bctx.stroke();

        bctx.globalAlpha = clamp(1 - k, 0, 1) * 0.42;
        bctx.beginPath();
        bctx.arc(sx, sy, radius + 14, 0, Math.PI * 2);
        bctx.stroke();
      }
      bctx.globalAlpha = 1;
    }
  }

  function drawEdgeIndicators(camX, camY, bctx) {
    if (state.edgeIndicators.length <= 0) return;

    const px = player.x - camX;
    const py = player.y - camY;
    const originX = clamp(px, 0, BASE_W);
    const originY = clamp(py, 0, BASE_H);
    const pad = 10;

    for (let i = 0; i < state.edgeIndicators.length; i += 1) {
      const p = state.edgeIndicators[i];
      const sx = p.x - camX;
      const sy = p.y - camY;
      const alreadyOnscreen = sx >= pad && sy >= pad && sx <= BASE_W - pad && sy <= BASE_H - pad;
      if (alreadyOnscreen && (!sight || isVisibleToPlayer(p.x, p.y))) continue;

      const dx = p.x - player.x;
      const dy = p.y - player.y;
      const bearing = Math.round(Math.atan2(dy, dx) * 12 / Math.PI) * Math.PI / 12;
      const dir = sight ? { x: Math.cos(bearing), y: Math.sin(bearing) } : norm(dx, dy);
      if (dir.x === 0 && dir.y === 0) continue;

      const tx = Math.abs(dir.x) < 1e-6 ? Infinity :
        dir.x > 0 ? (BASE_W - pad - originX) / dir.x : (pad - originX) / dir.x;
      const ty = Math.abs(dir.y) < 1e-6 ? Infinity :
        dir.y > 0 ? (BASE_H - pad - originY) / dir.y : (pad - originY) / dir.y;
      const t = Math.min(tx, ty);
      if (!isFinite(t) || t <= 0) continue;

      const ex = originX + dir.x * t;
      const ey = originY + dir.y * t;

      const alpha = clamp(p.t / 0.55, 0.12, 1);
      bctx.globalAlpha = alpha;
      bctx.strokeStyle = bctx.fillStyle = !sight ? "#ffd166" :
        p.kind === "spot" ? "#ff6859" : p.kind === "observe" ? "#ffad46" : "#ffe88b";
      bctx.lineWidth = 1;

      // Tail line.
      bctx.beginPath();
      bctx.moveTo(ex - dir.x * 16, ey - dir.y * 16);
      bctx.lineTo(ex - dir.x * 6, ey - dir.y * 6);
      bctx.stroke();

      // Arrow head.
      const left = { x: -dir.y, y: dir.x };
      const right = { x: dir.y, y: -dir.x };
      bctx.beginPath();
      bctx.moveTo(ex, ey);
      bctx.lineTo(ex - dir.x * 10 + left.x * 6, ey - dir.y * 10 + left.y * 6);
      bctx.lineTo(ex - dir.x * 10 + right.x * 6, ey - dir.y * 10 + right.y * 6);
      bctx.closePath();
      bctx.fill();

      bctx.globalAlpha = 1;
    }
  }

  function drawHudText() {}

  function drawMinimap(camX, camY, contacts) {
    if (miniDirty) {
      miniBaseCtx.putImageData(miniImage, 0, 0);
      miniDirty = false;
    }

    miniCtx.clearRect(0, 0, MINI_SIZE, MINI_SIZE);
    miniCtx.imageSmoothingEnabled = false;
    miniCtx.drawImage(miniBase, 0, 0, MINI_W, MINI_H, 0, 0, MINI_SIZE, MINI_SIZE);

    const scaleX = MINI_SIZE / MAP_W;
    const scaleY = MINI_SIZE / MAP_H;

    // Visible wedge overlay.
    if (state.nearPts && state.nearPts.length > 2) {
      miniCtx.fillStyle = "rgba(231,236,255,0.14)";
      miniCtx.beginPath();
      miniCtx.moveTo(player.x * scaleX, player.y * scaleY);
      for (let i = 0; i < state.nearPts.length; i += 1) {
        miniCtx.lineTo(state.nearPts[i].x * scaleX, state.nearPts[i].y * scaleY);
      }
      miniCtx.closePath();
      miniCtx.fill();
    }

    if (sight) {
      miniCtx.save();
      miniCtx.scale(scaleX, scaleY);
      clipPlayerSight(miniCtx);
      sight.paint(miniCtx, "#ffc58a");
      miniCtx.fillStyle = "rgba(231,236,255,0.14)";
      miniCtx.beginPath();
      miniCtx.arc(player.x, player.y, tuning.clear, 0, Math.PI * 2);
      miniCtx.fill();
      miniCtx.restore();
    }

    props?.drawIntel(miniCtx, scaleX, scaleY);

    // Camera view rectangle (RTS style).
    miniCtx.strokeStyle = "rgba(231,236,255,0.28)";
    miniCtx.lineWidth = 1;
    miniCtx.strokeRect(camX * scaleX, camY * scaleY, BASE_W * scaleX, BASE_H * scaleY);

    // Extraction point (always visible on minimap once spawned).
    if (mission.extractReady && mission.extract) {
      const pulse = (Math.sin(state.time * 5) + 1) * 0.5;
      miniCtx.save();
      for (const p of pickupOptions()) {
        const x=p.x*scaleX, y=p.y*scaleY;
        miniCtx.globalAlpha = 0.6 + pulse * 0.35;
        miniCtx.fillStyle = p.sled ? "#ffcb58" : p.road ? "#72dbff" : "#7affb4";
        miniCtx.beginPath();
        miniCtx.arc(x,y,4.5+pulse*1.5,0,Math.PI*2);
        miniCtx.fill();
        if (villaMode) {
          miniCtx.globalAlpha=1;miniCtx.font="bold 9px monospace";miniCtx.textAlign="center";
          miniCtx.fillText(p.id,x,y-8);
        }
      }
      miniCtx.restore();
    }

    // Enemies (only if visible to player).
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i];
      if (!isVisibleToPlayer(e.x, e.y)) continue;
      miniCtx.fillStyle = "rgba(255,107,107,0.9)";
      miniCtx.fillRect(e.x * scaleX, e.y * scaleY, 2, 2);
    }

    if (!extractionView?.introducing) allies?.minimap(miniCtx, scaleX, scaleY, contacts);
    hud?.minimap(miniCtx,scaleX,scaleY);
    // Player marker.
    const px = player.x * scaleX;
    const py = player.y * scaleY;
    miniCtx.fillStyle = "rgba(122,162,255,1)";
    miniCtx.beginPath();
    miniCtx.arc(px, py, 3.2, 0, Math.PI * 2);
    miniCtx.fill();
    miniCtx.strokeStyle = "rgba(231,236,255,0.7)";
    miniCtx.beginPath();
    miniCtx.moveTo(px, py);
    miniCtx.lineTo(px + Math.cos(player.angle) * 7, py + Math.sin(player.angle) * 7);
    miniCtx.stroke();
  }

  function drawPlayerBars(c,sx,sy) {
    const hpRatio = clamp(player.hp / PLAYER_MAX_HP, 0, 1);
    const barW = 22;
    const barH = 3;
    const bx = Math.round(sx - barW / 2);
    const by = Math.round(sy - PLAYER_MUZZLE_OFFSET - 6);
    c.fillStyle = "rgba(0,0,0,0.55)";
    c.fillRect(bx, by, barW, barH);
    c.fillStyle = "rgba(122,162,255,0.95)";
    c.fillRect(bx, by, Math.max(1, Math.floor(barW * hpRatio)), barH);
    c.strokeStyle = "rgba(231,236,255,0.18)";
    c.lineWidth = 1;
    c.strokeRect(bx + 0.5, by + 0.5, barW - 1, barH - 1);
    if (portRound) drawStamina(c,bx,by+barH+1,barW,2);
  }

  function drawStamina(c,x,y,w,h) {
    window.portDodge.staminaBar(c,player,x,y,w,h,clamp(player.stamina/STAMINA_MAX,0,1),
      STAMINA_EXHAUST_SECONDS,state.time,tuning.dodgeMeter);
  }

  function drawCombatPanel(c) {
    c.save();
    c.scale(2,2);
    c.textBaseline="middle";
    c.font="bold 11px monospace";
    c.fillStyle="#a4c7ff";
    c.fillText("HP",9,11);
    c.fillStyle="#263c3c";
    c.fillRect(39,7,154,8);
    c.fillStyle="#82acfc";
    c.fillRect(39,7,154*clamp(player.hp/PLAYER_MAX_HP,0,1),8);
    c.fillStyle="#81dfba";
    c.fillText(player.sneaking ? "潜行" : "STA",9,27);
    drawStamina(c,39,24,154,6);
    c.textAlign="right";
    c.fillStyle="#dce9e7";
    c.fillText(Math.floor(player.hp)+"/"+PLAYER_MAX_HP,270,11);
    const recovering = tuning.dodgeMeter && (player.dodge || player.rollCd);
    c.fillText(Math.floor(player.stamina)+(recovering ? "" : "/"+STAMINA_MAX),270,27);
    if (recovering) {
      c.fillStyle="#ffdb79";
      c.fillText(player.dodge ? (player.dodge.slide ? "滑铲" : "翻滚") :
        (Math.ceil(player.rollCd*10)/10).toFixed(1)+"s",238,27);
    }
    c.textAlign="left";
    c.textBaseline="top";
    loadout.drawPanel(c, player.reloadT > 0 ? 1-player.reloadT/player.reloadDuration : 0);
    hearingHud?.drawMeter(c);
    tactics.drawEquipment(c,mission.charges,tuning.noiseMeter ? 167 : 147);
    c.restore();
  }

  function drawStatusPanelUi() {
    if (!statusUiCtx || !statusUiCanvas) return;
    const w = statusUiCanvas.width;
    const h = statusUiCanvas.height;
    statusUiCtx.clearRect(0, 0, w, h);
    statusUiCtx.imageSmoothingEnabled = false;

    if (loadout) return drawCombatPanel(statusUiCtx);
    statusUiCtx.fillStyle = "rgba(0,0,0,0.35)";
    statusUiCtx.fillRect(0, 0, w, h);

    // HP bar (long bar).
    const hpRatio = clamp(player.hp / PLAYER_MAX_HP, 0, 1);
    const barX = 12;
    const barY = 14;
    const barW = 190;
    const barH = 10;
    statusUiCtx.fillStyle = "rgba(0,0,0,0.55)";
    statusUiCtx.fillRect(barX, barY, barW, barH);
    statusUiCtx.fillStyle = "rgba(122,162,255,0.95)";
    statusUiCtx.fillRect(barX, barY, Math.max(1, Math.floor(barW * hpRatio)), barH);
    statusUiCtx.strokeStyle = "rgba(231,236,255,0.16)";
    statusUiCtx.lineWidth = 1;
    statusUiCtx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);

    statusUiCtx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    statusUiCtx.textBaseline = "top";
    statusUiCtx.fillStyle = COLORS.hud;
    statusUiCtx.fillText("HP", barX, barY - 12);
    statusUiCtx.fillStyle = COLORS.hudMuted;
    statusUiCtx.fillText(`${Math.floor(player.hp)}/${PLAYER_MAX_HP}`, barX + barW + 8, barY - 2);

    // Stamina ring (circle).
    const cx = 240;
    const cy = 32;
    const r = 15;
    const stamRatio = clamp(player.stamina / STAMINA_MAX, 0, 1);
    statusUiCtx.lineWidth = 5;
    statusUiCtx.strokeStyle = "rgba(0,0,0,0.5)";
    statusUiCtx.beginPath();
    statusUiCtx.arc(cx, cy, r, 0, Math.PI * 2);
    statusUiCtx.stroke();

    const ringColor =
      player.staminaExhaustT > 0 ? "rgba(255,107,107,0.85)" : "rgba(122,255,180,0.85)";
    statusUiCtx.strokeStyle = ringColor;
    statusUiCtx.beginPath();
    statusUiCtx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stamRatio);
    statusUiCtx.stroke();
    statusUiCtx.lineWidth = 1;
    statusUiCtx.fillStyle = COLORS.hud;
    statusUiCtx.fillText("STA", cx - 11, cy + 10);

    if (player.staminaExhaustT > 0) {
      statusUiCtx.fillStyle = "rgba(255,107,107,0.9)";
      statusUiCtx.fillText(`${player.staminaExhaustT.toFixed(0)}s`, cx - 10, cy - 18);
    }

    // Ammo (magazine) as bullet icons in a horizontal row.
    const bulletsX = 12;
    const bulletsY = 50;
    statusUiCtx.fillStyle = COLORS.hud;
    statusUiCtx.fillText("AMMO", bulletsX, bulletsY - 12);

    const bw = 7;
    const bhh = 4;
    const gap = 2;
    for (let i = 0; i < MAG_SIZE; i += 1) {
      const x = bulletsX + i * (bw + gap);
      const y = bulletsY;
      const filled = i < player.ammo;
      statusUiCtx.fillStyle = filled ? "rgba(255,209,102,0.92)" : "rgba(231,236,255,0.18)";
      // Casing + tip.
      statusUiCtx.fillRect(x, y + 1, bw - 2, bhh);
      statusUiCtx.fillRect(x + bw - 2, y + 1, 2, bhh);
      if (filled) {
        statusUiCtx.fillStyle = "rgba(0,0,0,0.18)";
        statusUiCtx.fillRect(x + 1, y + 2, 1, 2);
      }
    }

    statusUiCtx.fillStyle = COLORS.hudMuted;
    statusUiCtx.fillText(`RES ${player.reserve}`, bulletsX + MAG_SIZE * (bw + gap) + 10, bulletsY - 1);
  }

  function updateRightPanel() {
    if (!statusLines || !objectiveLines) return;

    drawStatusPanelUi();
    allies?.panel();
    if (radio) {
      hud?.updateTasks(tasks);
      hud?.updateDistrict(world.zones && tuning.districtLabel ?
        (villaMode ? window.villaArt : window.portDistrictArt).districtName(world,player) : "");
      return;
    }

    const lines = [];
    if (extractionView?.introducing) lines.push(extractionView.showingArrival ? "目标抵达 · 空格跳过" :
      villaMode ? "伞降中 · 空格跳过" : "直升机部署中 · 空格跳过");
    else if (state.gameOver) lines.push("STATE ENDED");
    else lines.push(state.focused ? "STATE ACTIVE (Esc to release mouse)" : "STATE PAUSED (click game)");

    const modeParts = [];
    modeParts.push(player.aiming ? "AIM" : "HIP");
    if (player.sneaking) modeParts.push("SNEAK");
    if (player.sprinting) modeParts.push("SPRINT");
    if (player.blocking) modeParts.push("BLOCK");
    if (player.staminaExhaustT > 0) modeParts.push(`EXH ${player.staminaExhaustT.toFixed(1)}s`);
    if (player.reloadT > 0) modeParts.push(`RELOAD ${(state.lastReloadProgress * 100).toFixed(0)}%`);
    lines.push(`MODE ${modeParts.join(" ")}`);
    lines.push(`ENEMIES ${state.enemies.length}/${siege?.limit ?? alertness?.limit ?? tuning.limit}`);
    if (player.interactIdx >= 0) {
      const seconds = tasks?.duration(mission.safes[player.interactIdx]) ?? 5;
      const prefix = tasks ? "交互进度 " : "SAFE: downloading ";
      lines.push(prefix + (clamp(player.interactT / seconds, 0, 1) * 100).toFixed(0) + "%");
    }
    statusLines.textContent = lines.join("\n");

    const obj = [];
    obj.push(tasks ? `本局任务  ${mission.collected} / ${FILE_COUNT}` : `FILES ${mission.collected}/5`);
    if (extractionView?.falling) {
      obj.push("行动中阵亡");
    } else if (state.gameOver) {
      if (extractionView?.report) {
        obj.push(extractionView.flying ? "正在撤离…" : extractionView.report.reason);
      } else {
        obj.push(state.win ? "MISSION COMPLETE" : "MISSION FAILED");
      }
      obj.push("Press Enter to restart");
    } else if (tasks && mission.collected < FILE_COUNT) {
      obj.push(...tasks.list());
    } else if (mission.collected < 5) {
      obj.push("Find glowing safes (not on minimap).");
      obj.push("Hold E near safe for 5s.");
    } else if (mission.extract && mission.extract.active) {
      if (extractionView) {
        const ex = mission.extract;
        obj.push("全区围攻 · 绿色停机坪");
        obj.push(ex.phase === "return" ? "进入绿圈按 E 呼叫直升机"
          : ex.phase === "hold" ? "直升机进场还需 " + Math.ceil(ex.holdSeconds - ex.held) + " 秒"
          : ex.phase === "approach" ? "直升机降落中 · 准备登机" : "进入绿圈即可自动撤离");
        obj.push("剩余 " + Math.ceil(mission.extract.tLeft) + " 秒");
      } else {
        obj.push("EXTRACT: reach the helipad.");
        obj.push(`TIME LEFT ${mission.extract.tLeft.toFixed(0)}s`);
      }
    }
    objectiveLines.textContent = obj.join("\n");
  }

  let nearView, nextMap = 0, nextPanel = 0;
  function refreshNearView() {
    const { x, y, angle } = player;
    const { fov, near } = tuning;
    const revision = tactics?.revision;
    if (nearView && nearView.x === x && nearView.y === y && nearView.angle === angle &&
        nearView.fov === fov && nearView.near === near && nearView.revision === revision &&
        nearView.count === covers.length) return;
    const half = degToRad(fov) / 2;
    state.nearPts = computeVisibilityPoints(x, y, angle - half, angle + half, VIS_RAYS_NEAR, near);
    nearView = { x, y, angle, fov, near, revision, count: covers.length };
  }

  let flyover = null, replayRequest = 0;
  async function replayTransport(start) {
    const request = ++replayRequest;
    if (flyover) {
      flyover = null;
      if (villaMode) document.getElementById("squad-subtitles").hidden = false;
      audio.ambience?.previewPass(null, tuning);
      redraw();
    }
    if (!start) return;
    let pass;
    if (villaMode && start === "supply") {
      // Preview the real drop animation without spawning supplies in the villa mission.
      const site = { x: player.x + (player.x < 1000 ? 68 : -68), y: player.y + 54, kind: "ammoBoxes" };
      const supply = window.createPortAirdrop(site, player, tuning);
      pass = { supply, pass: () => supply.pass, duration: tuning.airFlyTime + tuning.airDescent + tuning.airSettle };
    } else {
      pass = villaMode ? window.villaAirfield.sequence(tuning,mission.drops) : window.portTransport.create(tuning, Math.PI / 5);
    }
    await Promise.allSettled([audio.ensure(), audio.ambience?.ready]);
    if (request !== replayRequest || !debug.opened || document.hidden) return;
    flyover = { ...pass, start: performance.now(), age: 0 };
    if (villaMode) document.getElementById("squad-subtitles").hidden = true;
    redraw();
  }

  // Use separate cloud depths for the harness and wing, sharing one scratch surface.
  let jumpRig;
  function drawJump(target, poses, airborne) {
    poses.forEach(({x,y,p},i) => {
      if (!p.visible || (p.h > 0) !== airborne) return;
      if (!jumpRig) {
        const surface = document.createElement("canvas");
        surface.width = surface.height = 288 * INTERNAL_RENDER_SCALE;
        const context = surface.getContext("2d");
        context.scale(INTERNAL_RENDER_SCALE,INTERNAL_RENDER_SCALE);
        context.translate(144,176);
        jumpRig = {bctx:context, operator:makeOperator(context), boarded:true};
      }
      const c = jumpRig.bctx;
      c.clearRect(-144,-176,288,288);
      // Loose lines fall behind the harness once the boots are planted.
      if (!airborne) {
        window.villaWing.suspension(c,p);
        window.villaWing.draw(c,p,p.climate);
      }
      c.save();
      const scale = 1+p.h*.45;
      c.scale(scale,scale);
      if (i === 0) {
        drawPlayerSprite(0,0,{x:0,y:0,angle:p.angle,hp:1,reloadT:0,shootT:0},
          {...jumpRig,loadout,landing:p});
      } else {
        const ally = allies.members[i-1];
        soldier.draw(c,{...ally,angle:p.angle,shootT:0,reload:0,stagger:0,sneaking:false,med:null,landing:p},0,0,null,p.stride);
      }
      c.restore();
      if (p.wing) window.villaWing.harness(c,p);
      function composite(opacity,blur) {
        target.save();
        target.translate(x+p.x,y+p.y);
        target.globalAlpha = 1-opacity;
        if (blur > .01) target.filter = "blur("+blur*INTERNAL_RENDER_SCALE+"px)";
        target.drawImage(c.canvas,-144,-176,288,288);
        target.restore();
      }
      function mist(offset,opacity) {
        if (opacity <= 0) return;
        target.save();
        target.translate(x+p.x+22*Math.sin(p.drift*.06),y+p.y+offset);
        target.scale(1,.52);
        const fog = target.createRadialGradient(0,0,0,0,0,86);
        fog.addColorStop(0,"rgba(218,232,240,.45)");
        fog.addColorStop(1,"rgba(198,218,235,0)");
        target.globalAlpha = opacity;
        target.fillStyle = fog;
        target.fillRect(-86,-86,172,172);
        target.restore();
      }
      if (!airborne) {
        composite(0,0);
        return;
      }
      if (p.opacity>0 || p.blur>0) {
        composite(p.opacity,p.blur);
        mist(-5,p.opacity);
        c.clearRect(-144,-176,288,288);
        target.save();
        target.translate(x+p.x,y+p.y);
        window.villaWing.suspension(target,p);
        target.restore();
      } else window.villaWing.suspension(c,p);
      window.villaWing.draw(c,p,p.climate);
      composite(p.wingOpacity,p.wingBlur);
      mist(-55,p.wingOpacity);
    });
  }

  function render(camX, camY) {
    if (state.win && mission.extract?.sled) {
      extractionView.drawSled(mctx,player,mission.extract,allies?.members,makeOperator);
      if (scene) scene.presentArrival(buffer,maskCanvas);
      else ctx.drawImage(maskCanvas,0,0,canvas.width,canvas.height);
      if (lastTs >= nextPanel) { updateRightPanel(); nextPanel=lastTs+100; }
      return;
    }
    if (!flyover && extractionView?.showingArrival) {
      window.villaArrival.draw(mctx, BASE_W, BASE_H, extractionView.prologueAge, state.focused,
        world, scene?.villaFloor ?? villaFloor, scene?.weather ?? villaWeather, soldier, vipTeam,
        (c,x,y,focus,roots) => {
          scene?.drawTrees(c,x,y,focus,roots);
          villaTrees?.(c,x,y,focus,BASE_W,BASE_H,tuning,roots);
        });
      if (scene) scene.presentArrival(buffer,maskCanvas);
      else ctx.drawImage(maskCanvas,0,0,canvas.width,canvas.height);
      if (lastTs >= nextPanel) { updateRightPanel(); nextPanel=lastTs+100; }
      return;
    }
    const jump = villaMode && (flyover ? flyover.drops && flyover : extractionView.insertionFlight);
    const supply = flyover ? flyover.supply : props?.flight;
    if (flyover?.drops) {
      camX = flyover.drops[0].x-BASE_W/2;
      camY = flyover.drops[0].y-BASE_H/2;
    }
    const pass = flyover ? flyover.pass(flyover.age) : jump ? extractionView.pass : supply?.pass;
    if (pass?.shake) {
      camX = clamp(camX + pass.shake * Math.sin(pass.age * 53), 0, MAP_W - BASE_W);
      camY = clamp(camY + pass.shake * Math.cos(pass.age * 71), 0, MAP_H - BASE_H);
    }
    const kick = !state.gameOver && !state.win && tactics?.shake();
    if (kick) {
      camX = clamp(camX + kick.x, 0, MAP_W - BASE_W);
      camY = clamp(camY + kick.y, 0, MAP_H - BASE_H);
    }
    const strike = player.melee;
    if (strike?.kind === "kick" && strike.hit && strike.age < strike.contact + 0.1) {
      const t = (strike.age - strike.contact) / 0.1;
      const impulse = (1 - t) * Math.cos(12 * t) * 1.6;
      camX = clamp(camX + Math.cos(strike.angle) * impulse, 0, MAP_W - BASE_W);
      camY = clamp(camY + Math.sin(strike.angle) * impulse, 0, MAP_H - BASE_H);
    }
    const wake = world.snow ? pass?.wake : undefined;
    drawWorld(camX, camY, bctx, BASE_W, BASE_H, scene, wake);
    if (villaMode) window.villaArt.damage(bctx,world,camX,camY,BASE_W,BASE_H,state.time);
    if (villaMode) window.villaArrival.standby(bctx,world,vipTeam,camX,camY);
    if (vipTeam?.phase==="board" && vipTeam.vip.hp>0) {
      window.villaArrival.boarding(bctx,vipTeam,camX,camY);
    }
    if (vipTeam?.stopped) {
      const v=vipTeam.stopped;
      window.villaArrival.departure(bctx,v,v.x-camX,v.y-camY);
    }
    // Root wells stay below tracks and actors even when nearby crowns fade.
    if (villaMode && world.snow) {
      scene?.drawTrees(bctx, camX, camY, player, true);
      villaTrees?.(bctx, camX, camY, player, BASE_W, BASE_H, tuning, true);
    }
    if (supply) supply.shadow(bctx, camX, camY, BASE_W, BASE_H);
    else if (flyover) flyover.paint(bctx, BASE_W, BASE_H, flyover.age, true);
    else if (jump) jump.paint(bctx, BASE_W, BASE_H, extractionView.introAge, true);
    mission.charges?.drawWorld(bctx, camX, camY);
    if (!(extractionView && state.win)) drawVfx(camX, camY);
    else combat?.light.fill(0);
    props?.draw(bctx, camX, camY, isVisibleToPlayer, state.time);
    loadout?.drawSupplies(bctx, camX, camY, isVisibleToPlayer, BASE_W, BASE_H);
    drawEntities(camX, camY, jump || (flyover?.supply && extractionView.introducing));
    // Keep shadows and landed characters in the terrain pass. Airborne sprites
    // must be composited after summitColor (WebGL) or villaSky (Canvas).
    const jumpers = jump && jump.drops.map((site,i) => {
      const p = jump.pose(flyover?.age ?? extractionView.introAge,i,BASE_H);
      const x = site.x-camX, y = site.y-camY;
      p.wing = jump.wing(p,i);
      p.climate = scene?.wingClimate ?? [({"晴天":1,"小雪":.91,"大雪":.91,"小雨":.78,"大雨":.68,"雷暴":.55})[tuning.weather] ?? .82,
        ["小雨","大雨","雷暴"].includes(tuning.weather) ? .5 : 0,0];
      window.villaWing.shadow(bctx,x,y,p,p.climate);
      return {x,y,p};
    });
    if (jumpers) drawJump(bctx,jumpers,false);
    scene?.drawTrees(bctx, camX, camY, player);
    villaTrees?.(bctx, camX, camY, player, BASE_W, BASE_H, tuning);
    supply?.descend(bctx, camX, camY, BASE_W, BASE_H);
    if (!state.win) tactics?.drawWorld(bctx, camX, camY, isVisibleToPlayer);

    const contacts = allies?.sharedReports(state.enemies);
    // V2 uses these rays only for the minimap. Classic fog needs them every draw.
    if (!scene || lastTs >= nextMap) refreshNearView();
    if (lastTs >= nextMap) {
      drawMinimap(camX, camY, contacts);
      nextMap = lastTs + 1000 / 15 - 0.5;
    }
    if (lastTs >= nextPanel) {
      updateRightPanel();
      nextPanel = lastTs + 100 - 0.5;
    }
    const roadPan = extractionView?.roadPan || 0;
    const skyTime = state.time + (roadPan || (state.win && mission.extract?.road) ? extractionView.elapsed : 0);
    if (scene) {
      // The V2 fog is composited on the GPU. Reuse the spare mask canvas for the HUD.
      mctx.clearRect(0, 0, BASE_W, BASE_H);
      drawHud(mctx, camX, camY, contacts, jumpers);
      scene.render(buffer, maskCanvas, camX, camY, player, state.enemies, isVisibleToPlayer, state.win, combat?.light, sight, villaMode && flyover ? {jumpLight:1} : extractionView.arrival, tactics, skyTime, wake, roadPan);
      return;
    }

    if (tuning.fog && !(villaMode && flyover) && roadPan<1) {
      buildMask(camX, camY, mctx, BASE_W, BASE_H);
      bctx.save();
      if (villaMode && extractionView.introducing) bctx.globalAlpha = 1 - extractionView.jumpLight;
      if (roadPan) bctx.globalAlpha = 1-roadPan;
      bctx.drawImage(maskCanvas, 0, 0, BASE_W, BASE_H);
      bctx.restore();
    }
    villaSky?.(bctx, camX, camY, BASE_W, BASE_H, skyTime, tuning);
    drawHud(bctx, camX, camY, contacts, jumpers);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      buffer,
      0,
      0,
      buffer.width,
      buffer.height,
      0,
      0,
      BASE_W * SCALE,
      BASE_H * SCALE
    );
  }

  function drawHud(bctx, camX, camY, contacts, jumpers) {
    if (jumpers) drawJump(bctx,jumpers,true);
    if (flyover?.supply) flyover.supply.fly(bctx, camX, camY, BASE_W, BASE_H);
    else if (flyover) flyover.paint(bctx, BASE_W, BASE_H, flyover.age);
    if (villaMode && flyover) return;
    extractionView?.insertionFlight?.paint(bctx, BASE_W, BASE_H, extractionView.introAge);
    if (extractionView?.prologueTime && extractionView.insertionFlight && extractionView.introAge < .48) {
      window.villaArrival.transition(bctx, BASE_W, BASE_H, extractionView.introAge,world.snow);
    }
    if (extractionView && (state.gameOver || extractionView.introducing)) {
      extractionView.draw(bctx, state, mission, player, camX, camY);
      return;
    }
    if (portRound && !player.down && !player.rising && !player.aid?.treating && !playerFall && !jumpers) {
      drawPlayerBars(bctx, player.x-camX, player.y-camY);
    }
    allies?.markers(bctx, camX, camY, tuning.showAllyAI, contacts);
    if (!flyover) props?.flight?.fly(bctx, camX, camY, BASE_W, BASE_H);
    extractionView?.drawSupport(bctx, mission.extract, state.time, player, camX, camY);
    debug?.draw(bctx, lastTs, player, state, covers, camX, camY, PLAYER_RADIUS, ENEMY_RADIUS, profile.label);
    // Hearing rings are drawn on top (they should be visible even in grey/black areas).
    if (hearingHud) hearingHud.draw(bctx, camX, camY, BASE_W, BASE_H);
    else drawHearingPings(camX, camY, bctx);
    alertness?.draw(bctx, BASE_W);
    mission.airfield?.draw(bctx, BASE_W, camX, camY, tuning.airfieldRadius);
    drawEdgeIndicators(camX, camY, bctx);
    const showingLoot = loot?.draw(bctx, camX, camY, BASE_W, BASE_H);
    loadout?.drawNotices(bctx, player.x - camX, player.y - camY);
    if (tasks) {
      const busy = showingLoot || tactics.busy || player.down || player.aid;
      const target = busy ? null : interactionTarget();
      if (target?.prop) props.prompt(bctx, camX, camY, target.prop);
      tasks.hud(bctx, camX, camY, BASE_W, BASE_H, target?.idx ?? -1);
    }
    tactics?.drawHud(bctx, camX, camY, BASE_H, tactics.held && throwAim(), BASE_W);
    const top = mission.extract && BASE_W<430 ? 45 : tuning.fps ? 25 : 6;
    const taskEnd = hud?.drawTasks(bctx,BASE_W,top) ?? top;
    const vipY=mission.charges?.hud(bctx, BASE_W, BASE_H, tuning.villaGuards && mission.siege?.status(),taskEnd);
    if (vipTeam) window.villaVip.hud(bctx,BASE_W,vipTeam,vipY);
    hud?.guide(bctx,camX,camY,BASE_W,BASE_H,isVisibleToPlayer);
    if (loadout && !player.down && !player.aid && !player.melee && !tactics?.busy && state.focused && !state.gameOver) {
      window.drawPortReticle(bctx, player, camX, camY, INTERNAL_RENDER_SCALE, loadout, raycastToCovers);
    }
    extractionView?.draw(bctx, state, mission, player, camX, camY);
    rescue?.hud(bctx,camX,camY,BASE_W,BASE_H);
    if (tactics?.flashLevel && !state.gameOver) {
      bctx.save();
      bctx.globalAlpha = Math.min(1, tactics.flashLevel * 1.25) * tuning.flashBrightness / 100;
      bctx.fillStyle = "#fffef9";
      bctx.fillRect(0, 0, BASE_W, BASE_H);
      bctx.restore();
    }
    if (state.gameOver) {
      bctx.save();
      bctx.fillStyle = "rgba(0,0,0,0.65)";
      bctx.fillRect(0, BASE_H / 2 - 30, BASE_W, 60);
      bctx.textAlign = "center";
      bctx.fillStyle = "#fff";
      bctx.font = "bold 16px monospace";
      bctx.fillText(state.win ? "MISSION COMPLETE" : "MISSION FAILED", BASE_W / 2, BASE_H / 2 - 3);
      bctx.font = "11px monospace";
      bctx.fillText("Press Enter to restart", BASE_W / 2, BASE_H / 2 + 16);
      bctx.restore();
    }
  }

  function throwAim() {
    return getAimVector(clamp(player.x - BASE_W / 2, 0, MAP_W - BASE_W),
      clamp(player.y - BASE_H / 2, 0, MAP_H - BASE_H));
  }

  function grenadePress(ev) {
    if ((tactics?.held !== "frag" && tactics?.held !== "flash") || (ev.button !== 0 && ev.button !== 2)) return false;
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.button === 0) tactics.arm();
    else tactics.cancel();
    return true;
  }

  function releaseThrow(code) {
    if (tactics.release(code, throwAim())) combat.act("toss", player.angle, 0.42);
  }

  function cancelAim() {
    input.rmb = false;
    if (loadout) {
      player.aiming = false;
      loadout.resetAim();
    }
  }

  function pressAim() {
    if (player.dodge) return;
    if (tuning.aimMode === "单击切换" && input.rmb) cancelAim();
    else input.rmb = true;
  }

  function nearbyExtraction() {
    return (siege || villaMode) && mission.extract?.active && pickupOptions().find(p =>
      Math.hypot(player.x - p.x, player.y - p.y) <= (p.radius ?? EXTRACTION_RADIUS));
  }

  // Share the same priority order between prompts, keydown and a pending hold.
  function interactionTarget() {
    const patient = rescue?.nearest();
    if (patient && rescue.canPay(player, patient)) return { patient };
    const ex = nearbyExtraction();
    if (ex?.sled || (ex?.phase === "return" && (!villaMode ||
        !window.villaAirfield.control(ex, state.enemies, tuning.airfieldRadius).blocked))) return { ex };
    const idx = nearestSafe(SAFE_RANGE);
    if (idx >= 0 && !tasks?.locked(mission.safes[idx])) return { idx };
    const prop = props?.nearest();
    if (prop && props.usable(prop)) return { prop };
    // Preserve the original feedback when there is no reachable loot.
    if (patient) return { patient, fallback: true };
    if (ex) return { ex, fallback: true };
    if (idx >= 0) return { idx, fallback: true };
    return { prop, fallback: true };
  }

  function canLoot() {
    return state.focused && !state.gameOver && !extractionView.introducing &&
      player.hp > 0 && !player.down && !player.rising && !player.aid && !player.melee && !player.dodge &&
      !player.reloadT && !player.actionLockT && !player.rollT && player.interactIdx < 0 &&
      !loadout.switching && !input.lmb && !input.lmbPressed && !tactics.busy && !mission.charges?.installing &&
      interactionTarget().fallback === true;
  }

  function lootPath(x, y) {
    return patrolPathOpen(player.x, player.y, { x, y }, 0);
  }

  function clearInput() {
    loot?.cancel();
    mission.charges?.interrupt();
    tactics?.cancel();
    audio.syncRing?.(0);
    audio.stopReload?.();
    input.lmb = false;
    input.lmbPressed = false;
    cancelAim();
    input.keys.clear();
  }

  function explosionSound(x,y) {
    audio.effects?.play("grenade", tuning, x, y, { radius: 900, pan: clamp((x - player.x) / 420, -1, 1) });
  }

  function bounceSound(x, y) {
    audio.effects?.cue?.("bounce", x, y, player, tuning);
  }

  function setupCharges() {
    mission.charges = window.createVillaCharges(world, state, player, tactics, radio, () => tuning, (x,y,bridge,radius) => {
      explosionSound(x,y);
      tactics.blast(x,y,radius,120,allies ? state.enemies.concat(allies.members) : state.enemies,
        hurt,emitSound,true);
      if (bridge) collapseBridge();
    });
  }

  function canInstall() {
    return !player.down && !player.aid && !player.melee && !player.dodge && !player.reloadT &&
      !player.actionLockT && !loadout.switching && !tactics.busy && !input.lmb && !input.lmbPressed &&
      !["KeyW","KeyA","KeyS","KeyD"].some(isDown);
  }

  let aimCamera;
  function restart(preview) {
    if (resultActions) resultActions.hidden = true;
    if (deployment) debug.update(deployment, settings => { tuning = settings; });
    releasedThrow = false;
    hud?.reset(MAP_W,MAP_H);
    nearView = null;
    redraw();
    audio.voices?.reset();
    audio.effects?.stop?.();
    playerFall = null;
    aimCamera = window.createPortAimCamera?.();
    if (portRound) {
      startPortRound(preview);
      sight = window.createPortSight(BASE_W, BASE_H, computeVisibilityPoints,
        (x, y, tx, ty) => hasLineOfSight(x, y, tx, ty, covers), tuning);
      scene?.configure(BASE_W, BASE_H, tuning);
    }
    tactics = window.createPortTactics?.(tuning, player, PLAYER_MAX_HP, covers, MAP_W, MAP_H, raycastRect,
      (x, y, tx, ty) => hasLineOfSight(x, y, tx, ty, covers), computeVisibilityPoints, world.brush, {
        teammates: () => allies?.members ?? [],
        onFlash: (x, y) => audio.effects?.play("grenade", tuning, x, y, {
          radius: 600, pan: clamp((x - player.x) / 420, -1, 1), duration: .32, rate: 1.45,
        }),
      });
    extractionView = window.createPortExtraction?.(BASE_W, BASE_H, EXTRACTION_RADIUS, tuning, world.drops, world.pass);
    loadout = window.createPortLoadout?.(rng, mulberry32(Date.now() ^ 0x19ab37df), tuning);
    loot = window.createPortLoot?.(loadout, player, () => tuning, lootPath, canLoot);
    combat = window.createPortCombat?.(mulberry32(0x6d2b79f5), isVisibleToPlayer, playCaseLanding, operator);
    clearInput();
    state.time = 0;
    state.spawnT = 0;
    state.bullets = [];
    state.enemies = [];
    state.corpses = [];
    state.particles = [];
    state.sounds = [];
    state.heardPings = [];
    state.edgeIndicators = [];
    state.gameOver = false;
    state.win = false;
    explored.fill(0);
    sharedCovers.clear();
    scene?.resetFog();
    miniExplored.fill(0);
    for (let i = 0; i < MINI_W * MINI_H; i += 1) {
      const o = i * 4;
      miniPixels[o] = 0;
      miniPixels[o + 1] = 0;
      miniPixels[o + 2] = 0;
      miniPixels[o + 3] = 255;
    }
    miniDirty = true;
    state.firstOffscreenHitByEnemy.clear();
    state.firstGreyHitByEnemy.clear();

    player.x = playerSpawn.x;
    player.y = playerSpawn.y;
    player.vx = 0;
    player.vy = 0;
    player.angle = villaMode ? Math.PI / 2 : 0;
    operator?.reset();
    player.hp = PLAYER_MAX_HP;
    player.ammo = MAG_SIZE;
    player.reserve = RESERVE_AMMO_MAX;
    player.reloadT = 0;
    player.reloadPending = false;
    player.fireCd = 0;
    player.rollT = 0;
    player.rollCd = 0;
    player.dodgeFlashUntil = 0;
    player.dodge = null;
    player.invulnT = 0;
    player.actionLockT = 0;
    player.melee = null;
    player.sneaking = false;
    player.knifeCd = 0;
    player.kickCd = 0;
    player.tossECd = 0;
    player.stepT = 0;
    player.stridePhase = 0;
    player.legAngle = 0;
    player.stepping = false;
    player.blocking = false;
    player.hugging = false;
    player.aiming = false;
    player.shootT = 0;
    player.hitT = 0;
    player.interactIdx = -1;
    player.interactT = 0;
    player.sprinting = false;
    player.stamina = STAMINA_MAX;
    player.staminaExhaustT = 0;

    // Classic games keep their layout, including the previous pad until reset.
    for (let i = grounds.length - 1; i >= 0; i -= 1) {
      if (grounds[i].kind === "helipad") grounds.splice(i, 1);
    }
    if (villaMode) mission.villa = true;
    mission.safes = portRound ? world.safes : genSafes(FILE_COUNT, safeCandidates);
    mission.collected = 0;
    mission.extract = null;
    siege = null;
    alertness = window.createPortAlert?.(tuning, state);
    hearingHud = window.createPortHearing?.(tuning, player, state, isVisibleToPlayer);
    mission.extractReady = false;
    patrolPlan = null;
    rebuildPatrol();
    if (villaMode) {
      state.spawnT = Infinity;
      mission.siege = null;
      deployVip();
      for (const d of world.guards) addEnemy(d.home.x, d.home.y, -1, d);
    } else if (portRound) {
      const initialCount = rngInt(rng, 3, 5);
      for (let i = 0; i < initialCount; i++) spawnEnemy();
      state.spawnT = tuning.interval;
    }
    tasks = villaMode ? null : window.createPortMissions?.(world, tuning, player, state.enemies, taskRandom,
      (x, y) => hasLineOfSight(player.x, player.y, x, y, covers), tactics.notice);
    if (portRound) {
      patrolPlan = villaMode ? window.villaGuards.plan(world, patrolPathOpen, rng) :
        window.createPortPatrol(world, patrolPoints, tuning, rng, patrolPathOpen, player, ENEMY_RADIUS);
      survival = window.createPortSurvival(patrolPathOpen,
        (a, b) => hasLineOfSight(a.x, a.y, b.x, b.y, covers), ENEMY_RADIUS, MAP_W, MAP_H, ENEMY_ENGAGE_SPEED, {
          random: mulberry32(world.seed ^ 0x3aa96), move: moveCircleWithCovers, trail: dodgeTrail,
          actors: () => [player, ...(allies?.members ?? []), ...state.enemies]
        });
      squads = window.createPortSquads(patrolPlan, patrolPathOpen,
        (a, b) => hasLineOfSight(a.x, a.y, b.x, b.y, covers), MAP_W, MAP_H);
      coverPlan = window.createPortCover(covers, patrolPathOpen, segIntersectsRect,
        (a, b) => hasLineOfSight(a.x, a.y, b.x, b.y, covers) && !tactics.blocked(a.x, a.y, b.x, b.y),
        ENEMY_RADIUS, MAP_W, MAP_H, ENEMY_ENGAGE_SPEED, {
          random: mulberry32(world.seed ^ 0x3aa96), move: moveCircleWithCovers, trail: dodgeTrail, onDodge: dodgeSound,
          actors: () => [player, ...(allies?.members ?? []), ...state.enemies]
        });
      searchPlan = window.createPortSearch(patrolPlan,
        (a, b) => hasLineOfSight(a.x, a.y, b.x, b.y, covers), patrolPathOpen, villaMode ? stepHearing : null);
      if (!villaMode) {
        const mobile = tasks.intel?.officer ?? state.enemies[0];
        for (const e of state.enemies) patrolPlan.assign(e, state.enemies, e === mobile);
      }
    }
    allies = window.createPortAllies?.({
      player, soldier, raycastToCovers, planner: patrolPlan, settings: tuning,
      installing: villaMode ? () => mission.charges?.installing : null,
      suppressed: () => loadout.hasPart("SUPPRESSOR"),
      onStep: villaMode ? (actor, angle) => footContact(actor, angle, true) : undefined,
      say: (...args) => dialogue?.say(...args), onCommand: (...args) => dialogue?.command(...args),
      cover: coverPlan, survival, shoot: allyShot, barrelInLane,
      visible: e => isVisibleToPlayer(e.x, e.y),
      evade: (a, settings, dt) => survival.evade(a, tactics.flights, settings, dt),
      random: mulberry32((world.seed ?? 1) ^ 0x2b9e05),
      open: (a, b) => b.x >= 6 && b.y >= 6 && b.x <= MAP_W - 6 && b.y <= MAP_H - 6 &&
        patrolPathOpen(a.x, a.y, b, ENEMY_RADIUS - .01),
      move: (a, dx, dy) => moveCircleWithCovers(a.x, a.y, ENEMY_RADIUS, dx, dy),
      clear: (a, b) => hasLineOfSight(a.x, a.y, b.x, b.y, covers) && !tactics.blocked(a.x, a.y, b.x, b.y),
      hitTest: (a, b, p, radius) => segmentCircleHit(a, b.x - a.x, b.y - a.y, p, radius) <= 1,
    });
    if (villaMode) {
      resetAirfield();
      mission.drops = world.drops;
      allies?.members.forEach((a,i) => Object.assign(a, world.drops[i+1], { following: true, awaitingJoin: true }));
    }
    radio = window.createPortRadio?.(state, mission, player, hud?.subtitle);
    if (villaMode) {
      mission.charges = null;
      if (mission.vipActive) setupCharges();
    }
    dialogue = allies && window.createSquadDialogue?.(state, mission, player, allies.members, radio, audio.voices);
    rescue = allies && window.createPortRescue({
      player, allies, tactics, radio, settings: () => tuning, die: expireCasualty,
      open: (a,b) => patrolPathOpen(a.x,a.y,b,0),
      clear: (a,b) => hasLineOfSight(a.x,a.y,b.x,b.y,covers) && !tactics.blocked(a.x,a.y,b.x,b.y),
      say: (...args) => dialogue?.say(...args),
    });
    if (villaMode) return;
    props = window.createPortProps?.(world, tuning, player, PLAYER_MAX_HP, loadout, tactics,
      (x, y, tx, ty) => hasLineOfSight(x, y, tx, ty, covers),
      (x, y, radius, damage) => tactics.blast(x, y, radius, damage, allies ? state.enemies.concat(allies.members) : state.enemies, hurt, emitSound),
      radio, mulberry32((world.seed ?? 1) ^ 0xc0ff33), patrolPathOpen);
  }

  let lastTs = 0, nextDraw = 0, pendingFrame = false, dirty = true, previewUntil = 0;
  const profile = { logic: 0, ai: 0, vision: 0, draw: 0, frames: 0, start: 0, label: "" };

  const orders = window.createPortOrders?.(toggleOrders);
  const hud = window.createPortHud?.({player,mission,state,map:minimapCanvas,toggleMark,toggleLog});
  let restoreLock = false, resumed = false, releasedThrow = false;
  function lockForCombat() {
    // Browsers without pointer lock keep the existing absolute aim controls.
    const fallback = () => {
      if (state.focused && !orders?.active) canvas.classList.add("cursor-hidden");
    };
    if (canvas.requestPointerLock) canvas.requestPointerLock()?.catch(fallback);
    else fallback();
  }
  function tacticalTerrain(surface, x, y) {
    refreshNearView();
    const c = surface.getContext("2d");
    c.save();
    drawWorld(x, y, c, surface.width, surface.height, null);
    c.restore();
    if (tuning.fog) {
      const mask = document.createElement("canvas");
      mask.width = surface.width;
      mask.height = surface.height;
      buildMask(x, y, mask.getContext("2d"), surface.width, surface.height, true);
      c.drawImage(mask, 0, 0);
    }
    hearingHud.draw(c, x, y, surface.width, surface.height);
  }

  function orderDestination(a, p, here, facing, kind) {
    if (here) return { x:a.x, y:a.y, path:[] };
    const known = q => !tuning.fog || isExploredAt(q.x,q.y) ||
      (Math.hypot(q.x-player.x,q.y-player.y) <= tuning.far &&
        hasLineOfSight(player.x,player.y,q.x,q.y,covers) && !tactics.blocked(player.x,player.y,q.x,q.y));
    const box = covers.find(b => p.x >= b.x-5 && p.x <= b.x+b.w+5 &&
      p.y >= b.y-5 && p.y <= b.y+b.h+5);
    const choices = [];
    // Preview the same nearby cover the moving unit will actually occupy.
    if (kind === "move" && !box && tuning.useCover) {
      const course = Math.atan2(p.y - a.y, p.x - a.x);
      for (const offset of [0, .7, -.7, 1.4, -1.4]) {
        const dx = Math.cos(course + offset), dy = Math.sin(course + offset);
        const d = raycastToCovers(p.x, p.y, dx, dy, 28);
        if (d > 10 && d < 28) choices.push({ x: p.x + dx * (d - 10), y: p.y + dy * (d - 10) });
      }
    }
    if (facing != null && !box) {
      for (const offset of [0,-.55,.55]) {
        const dx = Math.cos(facing+offset), dy = Math.sin(facing+offset);
        const d = raycastToCovers(p.x,p.y,dx,dy,32);
        if (d > 10 && d < 32) choices.push({x:p.x+dx*(d-10),y:p.y+dy*(d-10)});
      }
    }
    if (box) {
      const x = clamp(p.x, box.x, box.x+box.w), y = clamp(p.y, box.y, box.y+box.h);
      for (const q of [{x:box.x-10,y},{x:box.x+box.w+10,y},{x,y:box.y-10},{x,y:box.y+box.h+10}]) {
        if (Math.hypot(q.x-p.x,q.y-p.y) < 32) choices.push(q);
      }
      const cost = q => Math.hypot(q.x-p.x,q.y-p.y) + .4*Math.hypot(q.x-a.x,q.y-a.y);
      choices.sort((u,v)=>cost(u)-cost(v));
    } else choices.push(p);
    for (const q of choices) {
      if (!known(q)) continue;
      const path = allies.route(a,q);
      if (path && path.every(known)) return { ...q, path, snapped:q !== p };
    }
    return null;
  }

  function toggleLog() {
    if (hud.logOpen) {
      hud.closeLog();
      resumeCombat(restoreLock);
    } else if (!hud.marking && !orders?.active && !debug.opened && !extractionView.introducing) {
      pauseCombat();
      hud.openLog(radio);
    }
  }

  function toggleMark() {
    if (hud.logOpen || orders?.active || debug.opened || state.gameOver || extractionView.introducing) return;
    if (hud.marking) {
      hud.setMarking(false);
      resumeCombat(restoreLock);
      return;
    }
    hud.setMarking(true);
    pauseCombat();
  }

  function resumeCombat(focused) {
    if (releasedThrow && !tactics.armed) {
      tactics.cancel();
      releasedThrow = false;
    }
    if (tuning.aimMode !== "单击切换") cancelAim();
    state.focused = focused;
    resumed = true;
    if (focused) audio.ensure();
    if (restoreLock && document.pointerLockElement !== canvas) lockForCombat();
    redraw();
  }

  function toggleOrders(commit) {
    if (hud?.paused) return;
    if (!orders || debug.opened || state.gameOver || extractionView.introducing) return;
    if (orders.active) {
      orders.close(commit);
      if (commit) dialogue?.announce();
      resumeCombat(true);
      return;
    }
    const enemies = state.enemies.filter(e => e.hp > 0 && isVisibleToPlayer(e.x,e.y));
    const contacts = allies.sharedReports(state.enemies);
    const marked = new Set([...enemies, ...contacts].map(e => e.id));
    const memory = [...allies.seen.values()].filter(r => !marked.has(r.id));
    orders.open({ settings:tuning, player, allies, rescue, enemies, memory, contacts, time:state.time, paint:tacticalTerrain,
      destination:orderDestination, width:BASE_W, height:BASE_H, w:MAP_W, h:MAP_H });
    pauseCombat();
  }

  function pauseCombat() {
    loot?.cancel();
    mission.charges?.interrupt();
    restoreLock = document.pointerLockElement === canvas || state.focused;
    audio.pausePlanning?.();
    state.focused = false;
    const interacting = isDown("KeyE");
    input.keys.clear();
    if (interacting) setDown("KeyE", true);
    input.lmb = input.lmbPressed = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  }

  function scheduleFrame(resume = false) {
    if (pendingFrame || document.hidden) return;
    pendingFrame = true;
    window.requestAnimationFrame(ts => {
      pendingFrame = false;
      if (document.hidden) return;
      if (resume) lastTs = ts;
      frame(ts);
    });
  }

  function redraw(duration = 0) {
    dirty = true;
    if (duration) previewUntil = performance.now() + duration;
    scheduleFrame(true);
  }

  function reportFrame(ts) {
    profile.frames++;
    if (ts - profile.start < 500) return;
    const ms = total => (total / profile.frames).toFixed(1);
    profile.label = (ms(ts - profile.start) + "ms  Logic " + ms(profile.logic) +
      " (AI " + ms(profile.ai) + " Vis " + ms(profile.vision) + ") Draw " + ms(profile.draw) +
      " ms  " + buffer.width + "x" + buffer.height);
    profile.logic = profile.ai = profile.vision = profile.draw = profile.frames = 0;
    profile.start = ts;
  }

  function frame(ts) {
    if (orders?.active || hud?.paused) return;
    if (resumed) { lastTs = ts; resumed = false; }
    const measure = tuning.fps && state.focused && !state.gameOver;
    const started = measure ? performance.now() : 0;
    const wasOver = state.gameOver;
    const wasIntro = extractionView?.introducing;
    const wasSettled = extractionView?.settled;
    const dtRaw = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = clamp(dtRaw || 0, 0, 0.05);

    // The virtual mouse stays in the unshifted view to avoid feedback when panning.
    let camX = clamp(player.x - BASE_W / 2, 0, MAP_W - BASE_W);
    let camY = clamp(player.y - BASE_H / 2, 0, MAP_H - BASE_H);

    const playing = state.focused && !state.gameOver && !extractionView?.introducing;
    if (playing) {
      if (releasedThrow && tactics?.armed) {
        releasedThrow = false;
        releaseThrow(tactics.heldCode);
      }
      state.time += dt;
      combat?.update(dt);
      state.spawnT -= dt;
      if (!villaMode && state.spawnT <= 0) {
        state.spawnT = siege?.interval ?? alertness?.interval ?? tuning.interval;
        spawnEnemy();
      }

      audio.setListener(player.x, player.y);
      rescue?.tick(dt, isDown("KeyE") && !["KeyW","KeyA","KeyS","KeyD"].some(isDown));
      if (!player.down && !player.aid && !state.gameOver) updatePlayer(dt, camX, camY);
      else player.hitT = Math.max(0,player.hitT-dt);
      operator?.update(player, dt);
      aimCamera?.update(dt, player, BASE_W, BASE_H);
    }

    if (aimCamera) {
      // Start at the bounded view even near spawn, keeping room behind the player.
      const margin = 48;
      camX = clamp(clamp(camX + aimCamera.x, player.x - BASE_W + margin, player.x - margin), 0, MAP_W - BASE_W);
      camY = clamp(clamp(camY + aimCamera.y, player.y - BASE_H + margin, player.y - margin), 0, MAP_H - BASE_H);
    }

    if (playing) {
      if (!player.down) tasks?.tick(dt);
      props?.tick(dt);
      tactics?.tick(dt, state.enemies, hurt, emitSound, props?.ignite, explosionSound, bounceSound);
      if (!state.gameOver) mission.charges?.tick(isDown("Digit6") && canInstall(),isDown("KeyG"));
      if (!state.gameOver) {
        const aiStart = measure ? performance.now() : 0;
        allies?.tick(dt, state.enemies, tuning, e => sight.inside(e, camX, camY));
        updateEnemies(dt, camX, camY);
        if (measure) profile.ai += performance.now() - aiStart;
        if (vipTeam?.phase !== "escaped") updateBullets(dt);
        if (villaMode) resolveVillaTarget(dt, camX, camY);
      }
      loadout?.update(dt, player, PLAYER_MAX_HP, lootPath);
      loot?.tick(ts);
      updateSounds(dt);
      updateVfx(dt);
      const visionStart = measure ? performance.now() : 0;
      recordExploration();
      if (measure) profile.vision += performance.now() - visionStart;

      if (!state.gameOver && mission.extract?.active && !mission.extract.sled) {
        mission.extract.tLeft = Math.max(0, mission.extract.tLeft - dt);
        const dx = mission.extract.x - player.x;
        const dy = mission.extract.y - player.y;
        const range = Math.hypot(dx, dy);
        const ex = mission.extract;
        if (villaMode) {
          if (ex.phase==="return") {
            for (const p of mission.pickups) if (p!==ex) window.villaAirfield.check(p,state.enemies,tuning);
          }
          window.villaAirfield.advance(ex, state.enemies, tuning, dt);
          // The private helicopter remains vulnerable until final approach.
          if (!ex.road && ex.approach > 0 && !world.helicopter.cleared) {
            tactics.clearCover(world.helicopter);
            ex.radius = tuning.pickupRadius;
          }
        } else siege?.advance(ex, dt);
        if (!audio.ambience && siege && (ex.phase === "approach" || ex.phase === "landed") &&
            state.time >= (ex.nextBeat ?? 0) && range < 500) {
          audio.extractionCue?.(false, (0.15 + 0.85 * (ex.approach ?? 1)) * (1 - range / 500));
          ex.nextBeat = state.time + 0.095;
        }
        if (!player.down && ((!siege && !villaMode) || ex.phase === "landed") && range <= (ex.radius ?? EXTRACTION_RADIUS) && ex.tLeft > 0) {
          mission.extract.active = false;
          state.gameOver = true;
          state.win = true;
        } else if (mission.extract.tLeft <= 0) {
          state.gameOver = true;
          state.win = false;
        } else if (!ex.road && (siege || villaMode) && (ex.phase === "approach" || ex.phase === "landed")) {
          coverBoarding(ex, camX, camY);
        }
      }
    }

    if (playing && state.gameOver) audio.stopReload?.();
    if (tactics) audio.syncRing?.(playing && !state.gameOver ? tactics.flashLevel * tuning.flashRingVolume / 100 : 0);
    audio.effects?.sync?.(playing && !state.gameOver, tactics, player, allies?.members ?? [], tuning);
    const flight = extractionView?.insertionFlight;
    const introAge = extractionView?.introAge;
    extractionView?.tick(dt, state, mission, player, vipTeam);
    if (resultActions && !wasSettled && extractionView.settled) {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      canvas.classList.remove("cursor-hidden");
      // Align the controls with the footer of the canvas report in scene units.
      resultActions.style.top = (50 + 5500 / BASE_H) + "%";
      resultActions.style.width = Math.min(97, 23800 / BASE_W) + "%";
      resultActions.hidden = false;
    }
    if (flight) playLandings(flight, introAge, extractionView.introAge);
    // Seed both fog masks before the landing light fades, while gameplay is still paused.
    if (villaMode && wasIntro && !sight.boundary && extractionView.jumpLight < 1) recordExploration();
    audio.voices?.sync(state, extractionView, mission.extract, player, radio, villaMode);
    if (playerFall && playerFall.age < soldier.fallTime) {
      playerFall.age = Math.min(soldier.fallTime, extractionView.elapsed);
      if (!playing) {
        combat.update(dt);
        updateVfx(dt);
      }
    }
    const roadPan = extractionView?.roadPan;
    if (roadPan) {
      camX += (world.pass.x-BASE_W/2-camX)*roadPan;
      camY += (Math.min(MAP_H-BASE_H,world.pass.y-BASE_H*.22)-camY)*roadPan;
    } else if (extractionView?.follow) {
      const follow = extractionView.follow;
      camX = clamp(camX + BASE_W * 0.34 * follow, 0, MAP_W - BASE_W);
      camY = clamp(camY - BASE_H * 0.28 * follow, 0, MAP_H - BASE_H);
    }
    // Keep simulation, radio transitions and input on the original clock.
    radio?.update(extractionView.introducing, alertness.level);
    if (playing || state.gameOver) dialogue?.update(alertness.level, allies.reports.size > 0);
    hud?.tickSubtitles();
    const animated = state.gameOver ? extractionView && !extractionView.settled : state.focused;
    if (flyover) {
      const age = Math.max(0, (ts - flyover.start) / 1000);
      if (flyover.touchdowns && age < flyover.duration) playLandings(flyover, flyover.age, age);
      flyover.supply?.advance(age - flyover.age);
      flyover.age = age;
      if (flyover.age >= flyover.duration) replayTransport(false);
      else audio.ambience?.previewPass(flyover.pass(flyover.age), tuning);
    }
    const preview = !!flyover || ts < previewUntil;
    if (previewUntil && !preview) { previewUntil = 0; dirty = true; }
    const force = dirty || wasOver !== state.gameOver || wasIntro !== extractionView?.introducing ||
      wasSettled !== extractionView?.settled;
    if (force) {
      nextDraw = nextMap = nextPanel = ts;
      dirty = false;
      profile.start = ts;
      profile.logic = profile.ai = profile.vision = profile.draw = profile.frames = 0;
    }
    const drawStart = measure ? performance.now() : 0;
    if (measure) profile.logic += drawStart - started;
    if (force || ((animated || preview) && ts + 0.5 >= nextDraw)) {
      // Carry fractional deadlines to avoid halving FPS on non-divisible refresh rates.
      const interval = 1000 / (tuning.maxFps ?? 60);
      nextDraw += interval;
      if (nextDraw <= ts + 0.5) nextDraw = ts + interval;
      render(camX, camY);
      if (measure) {
        profile.draw += performance.now() - drawStart;
        reportFrame(ts);
      }
    }
    audio.ambience?.sync(state.focused && (!state.gameOver || extractionView.flying),
      extractionView, mission.extract, player, extractionView.insertionFlight ? extractionView : props?.flight, scene?.weather, tuning, world.buildings, vipTeam);
    if (HUD?.textContent) HUD.textContent = "";
    if (animated || preview || (state.focused && audio.voices?.pendingRadio)) scheduleFrame();
  }

  function updateMousePos(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp(ev.clientX - rect.left, 0, rect.width);
    const y = clamp(ev.clientY - rect.top, 0, rect.height);
    input.mouseBX = (x / rect.width) * BASE_W;
    input.mouseBY = (y / rect.height) * BASE_H;
  }

  const handledPointerLockMoves = new WeakSet();

  function updateMousePosFromPointerLock(ev) {
    if (document.pointerLockElement !== canvas) return false;
    if (handledPointerLockMoves.has(ev)) return true;
    handledPointerLockMoves.add(ev);

    const rect = canvas.getBoundingClientRect();
    const dx = (ev.movementX / Math.max(1, rect.width)) * BASE_W;
    const dy = (ev.movementY / Math.max(1, rect.height)) * BASE_H;
    input.mouseBX = clamp(input.mouseBX + dx, 0, BASE_W);
    input.mouseBY = clamp(input.mouseBY + dy, 0, BASE_H);
    return true;
  }

  canvas.addEventListener("mousemove", (ev) => {
    if (!state.focused) return;
    if (updateMousePosFromPointerLock(ev)) return;
    updateMousePos(ev);
  });

  window.addEventListener("mousemove", (ev) => {
    if (!state.focused) return;
    if (updateMousePosFromPointerLock(ev)) return;
    updateMousePos(ev);
  });

  document.addEventListener("pointerlockchange", () => {
    if (orders?.active || hud?.paused) {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      canvas.classList.remove("cursor-hidden");
      return;
    }
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      canvas.classList.add("cursor-hidden");
      return;
    }
    canvas.classList.remove("cursor-hidden");
    clearInput();
    state.focused = false;
    redraw();
  });

  canvas.addEventListener("mousedown", (ev) => {
    if (orders?.active || hud?.paused) return;
    if (!state.focused) redraw();
    state.focused = true;
    canvas.focus?.();
    const wasPointerLocked = document.pointerLockElement === canvas;
    if (!state.gameOver && typeof canvas.requestPointerLock === "function") {
      if (!wasPointerLocked) lockForCombat();
    } else {
      canvas.classList.add("cursor-hidden");
    }
    if (state.gameOver) return;
    audio.ensure();
    if (!wasPointerLocked) updateMousePos(ev);
    if (debug?.consumeResume() || extractionView?.introducing || player.down || player.aid) {
      ev.stopPropagation();
      ev.preventDefault();
      return;
    }
    if (grenadePress(ev)) return;
    if (ev.button === 0) {
      input.lmb = true;
      input.lmbPressed = true;
    }
    if (ev.button === 2) pressAim();
    ev.preventDefault();
  });

  canvas.addEventListener("mouseup", (ev) => {
    if (orders?.active || hud?.paused) return;
    if (ev.button === 0) input.lmb = false;
    if (ev.button === 2 && tuning.aimMode !== "单击切换") cancelAim();
    ev.preventDefault();
  });

  canvas.addEventListener("wheel", ev => {
    if (ev.deltaY && loot?.cycle(Math.sign(ev.deltaY))) ev.preventDefault();
  }, { passive: false });

  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  window.addEventListener("blur", () => {
    if (orders?.active || hud?.paused) return;
    clearInput();
    state.focused = false;
    redraw();
    canvas.classList.remove("cursor-hidden");
    if (typeof document.exitPointerLock === "function") document.exitPointerLock();
  });

  window.addEventListener("keydown", (ev) => {
    if (debug?.opened) return;
    if (orders?.active) {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      if (!ev.repeat || ["KeyW","KeyA","KeyS","KeyD"].includes(ev.code)) orders.key(ev.code);
      return;
    }
    if (hud?.logOpen) {
      ev.stopImmediatePropagation?.();
      if (ev.code === "Escape" || ev.code === "KeyL") {
        ev.preventDefault();
        if (!ev.repeat) toggleLog();
      }
      return;
    }
    if (hud?.marking) {
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      if (!ev.repeat && (ev.code === "Escape" || ev.code === "KeyM")) toggleMark();
      return;
    }
    if (hud && ["KeyJ","KeyM","KeyL"].includes(ev.code)) {
      ev.preventDefault();
      if (!ev.repeat) {
        if (ev.code === "KeyJ") {
          hud.toggleTasks();
          redraw();
        } else if (ev.code === "KeyL") toggleLog();
        else toggleMark();
      }
      return;
    }
    if (orders && ev.code === "Tab" && !state.gameOver && !extractionView.introducing) {
      ev.preventDefault();
      if (!ev.repeat) toggleOrders(true);
      return;
    }
    if (!state.gameOver && extractionView?.introducing && ev.code !== "Escape") {
      if (ev.code === "Space") {
        if (!ev.repeat) extractionView.skipIntro();
        ev.preventDefault();
      }
      return;
    }
    if (state.gameOver && ev.code === "Enter" && !ev.repeat && !extractionView?.falling) {
      if (resultActions?.contains(ev.target)) return;
      retryMission();
      ev.preventDefault();
      return;
    }
    if (!state.focused || (state.gameOver && ev.code !== "Escape")) return;
    audio.ensure();
    setDown(ev.code, true);

    const camX = clamp(player.x - BASE_W / 2, 0, MAP_W - BASE_W);
    const camY = clamp(player.y - BASE_H / 2, 0, MAP_H - BASE_H);
    const aim = getAimVector(camX, camY);

    if (ev.code === "Escape") {
      state.focused = false;
      redraw();
      clearInput();
      canvas.classList.remove("cursor-hidden");
      if (typeof document.exitPointerLock === "function") document.exitPointerLock();
      ev.preventDefault();
      return;
    }

    if (player.down || player.aid || player.melee) return;
    if (["Space", "KeyF", "KeyR", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"].includes(ev.code)) loot?.cancel();
    if (mission.charges && ev.code === "KeyG") {
      ev.preventDefault();
      if (!ev.repeat) mission.charges.remote();
      return;
    }
    if (mission.charges && ev.code === "Digit6") {
      ev.preventDefault();
      if (!ev.repeat && canInstall() && mission.charges.begin()) cancelAim();
      return;
    }
    if (mission.charges?.installing && !ev.repeat &&
        ["KeyW","KeyA","KeyS","KeyD","KeyF","KeyE","KeyR","Space","Digit1","Digit2","Digit3","Digit4","Digit5"].includes(ev.code)) {
      mission.charges.interrupt();
    }
    if (ev.code === "KeyC") {
      if (!ev.repeat && player.rollT <= 0) {
        player.sneaking = !player.sneaking;
        loot?.resetSelection();
      }
      ev.preventDefault();
      return;
    }
    if (tactics && ["Digit3", "Digit4", "Digit5"].includes(ev.code)) {
      ev.preventDefault();
      if (!ev.repeat && !loadout.switching && player.rollT <= 0 && player.actionLockT <= 0 &&
          player.reloadT <= 0 && player.interactIdx < 0) {
        const held = tactics.begin(ev.code);
        if (held === "frag" || held === "flash") {
          input.lmb = input.lmbPressed = false;
          cancelAim();
          audio.effects?.play("pin", tuning);
        }
      }
      return;
    }
    if (tactics?.busy) return;
    if (loadout && (ev.code === "Digit1" || ev.code === "Digit2")) {
      if (!ev.repeat && !player.dodge) loadout.select(ev.code === "Digit1" ? 0 : 1, player, input);
      if (loadout.switching) audio.stopReload?.();
      ev.preventDefault();
    } else if (ev.code === "KeyR") {
      playerReload();
      ev.preventDefault();
    } else if (ev.code === "Key" + MELEE_KEY || (!portRound && ev.code === "KeyQ")) {
      if (!ev.repeat) startMelee(aim, ev.code === "KeyQ");
      ev.preventDefault();
    } else if (ev.code === "Space") {
      const dx = (isDown("KeyD") ? 1 : 0) - (isDown("KeyA") ? 1 : 0);
      const dy = (isDown("KeyS") ? 1 : 0) - (isDown("KeyW") ? 1 : 0);
      if (!portRound || !ev.repeat) playerRoll(dx, dy);
      ev.preventDefault();
    } else if (ev.code === "KeyE") {
      ev.preventDefault();
      if (player.dodge || ev.repeat || player.interactIdx >= 0) return;
      const { patient, ex, idx, prop, fallback } = interactionTarget();
      if (fallback && loot?.begin(ev.timeStamp)) return;
      if (patient && (player.reloadT || loadout?.switching)) return;
      if (patient && rescue.begin()) {
        cancelAim();
        input.lmb = input.lmbPressed = false;
        return;
      }
      if (ex) {
        if (ex.sled) {
          if (player.hp<=0 || player.rising || player.rollT>0 || player.actionLockT>0 || tactics.busy) return;
          ex.active=false;
          state.win=true;
          state.gameOver=true;
          audio.stopReload?.();
          redraw();
          return;
        }
        if (ex.phase === "return" && player.rollT <= 0 && player.actionLockT <= 0) {
          if (villaMode) {
            if (!window.villaAirfield.check(ex, state.enemies, tuning)) {
              radio.send("urgent", ex.guards ? "机场守军尚未清除，剩余 " + ex.guards + " 人。" : "接应区内仍有敌人，暂时无法接应。");
              return;
            }
            mission.extract = ex;
            ex.phase = "hold";
            ex.holdSeconds = tuning.pickupWait;
            ex.landingSeconds = tuning.pickupLanding;
          } else {
            squads.reset(state.enemies);
            siege.call(ex, state.enemies);
            state.spawnT = Math.min(state.spawnT, siege.interval);
          }
          if (!ex.road) audio.voices?.send("V03");
        }
        return;
      }
      if (idx >= 0) {
        if (player.rollT > 0 || player.actionLockT > 0) return;
        const file = mission.safes[idx];
        if (tasks && !tasks.start(file)) return;
        if (tasks && !tasks.duration(file)) {
          collectFile(file);
          return;
        }
        player.interactIdx = idx;
        player.interactT = 0;
      } else if (prop) {
        props.use(prop);
      } else {
        const wx = camX + input.mouseBX;
        const wy = camY + input.mouseBY;
        toss(wx, wy);
      }
    }
  });

  window.addEventListener("keyup", (ev) => {
    if (ev.code === "KeyG") mission.charges?.cancelRemote();
    if (ev.code === "Digit6" && mission.charges?.installing) mission.charges.interrupt();
    if (orders?.active || hud?.paused) {
      if (ev.code === "KeyE") setDown("KeyE", false);
      if (ev.code === tactics?.heldCode) releasedThrow = true;
      return;
    }
    setDown(ev.code, false);
    if (ev.code === "KeyE") loot?.tick(ev.timeStamp, true);
    if (ev.code === "KeyE" && player.aid) rescue.interrupt(player);
    if (tasks && ev.code === "KeyE") {
      player.interactIdx = -1;
      player.interactT = 0;
    }
    if (tactics?.held && !state.gameOver) {
      if (state.focused) releaseThrow(ev.code);
      else if (tactics.armed && ev.code === tactics.heldCode) releasedThrow = true;
    }
  });

  window.addEventListener("mousedown", (ev) => {
    if (orders?.active || hud?.paused || ev.target?.id === "orders-toggle" || (hud && ev.target?.closest?.(".panel"))) return;
    if (!state.focused || state.gameOver || extractionView?.introducing || player.down || player.aid) return;
    if (grenadePress(ev)) return;
    if (ev.button === 0) loot?.cancel();
    if (ev.button === 0 || ev.button === 2) mission.charges?.interrupt();
    if (ev.button === 0) {
      input.lmb = true;
      input.lmbPressed = true;
    }
    // Canvas presses bubble here. Toggle only once per physical press.
    if (ev.button === 2 && ev.target !== canvas) pressAim();
  });

  window.addEventListener("mouseup", (ev) => {
    if (orders?.active || hud?.paused) return;
    if (ev.button === 0) input.lmb = false;
    if (ev.button === 2 && tuning.aimMode !== "单击切换") cancelAim();
  });

  function pauseForDebug() {
    clearInput();
    state.focused = false;
    redraw();
    canvas.classList.remove("cursor-hidden");
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function applyDebug(next, previous) {
    redraw();
    if (next.aimMode !== previous.aimMode) cancelAim();
    tuning = next;
    if (next.allyKits !== previous.allyKits) allies?.setKits(next.allyKits);
    combatTuning = debug.combatSettings();
    if (villaMode) for (const p of mission.pickups) p.radius = pickupRadius(p);
    extractionView?.configure(next);
    tactics?.configure(next);
    props?.configure(next);
    tasks?.configure(next);
    loadout?.configure(next);
    const [w, h] = debug.dimensions();
    if (w !== BASE_W || h !== BASE_H) {
      // Keep the same world-space aim point when the viewport is resized.
      const origin = (value, size, max) => clamp(value - size / 2, 0, max - size);
      input.mouseBX += origin(player.x, BASE_W, MAP_W) - origin(player.x, w, MAP_W);
      input.mouseBY += origin(player.y, BASE_H, MAP_H) - origin(player.y, h, MAP_H);
      BASE_W = w;
      BASE_H = h;
      for (const [surface, context] of [[buffer, bctx], [maskCanvas, mctx]]) {
        surface.width = w * INTERNAL_RENDER_SCALE;
        surface.height = h * INTERNAL_RENDER_SCALE;
        context.imageSmoothingEnabled = false;
        context.scale(INTERNAL_RENDER_SCALE, INTERNAL_RENDER_SCALE);
      }
      if (ctx) {
        canvas.width = w * SCALE;
        canvas.height = h * SCALE;
        ctx.imageSmoothingEnabled = false;
      }
      extractionView.resize(w, h);
    }
    for (const e of state.enemies) {
      if (e.profile) {
        const ratio = e.hp / e.profile.hp;
        roles.configure(e, next);
        armory?.configure(e, next);
        if (e.party) {
          e.profile.hp = e === vipTeam.vip ? next.vipHp : next.escortHp;
          e.hp = ratio * e.profile.hp;
        }
        continue;
      }
      if (next.hp !== previous.hp && e.hp > 0) e.hp *= next.hp / previous.hp;
      if (next.rate !== previous.rate) e.shootCd *= previous.rate / next.rate;
    }
    alertness?.configure(next);
    hearingHud?.configure(next);
    if (next.far !== previous.far) {
      sight.exploredX = undefined;
      sight.boundary = null;
    }
    sight.configure(w, h, next);
    scene?.configure(w, h, next);
    if (villaWeather) {
      const snow = world.snow;
      villaWeather.configure(w, h, next);
      if (world.snow !== snow) window.villaArt.ground(villaFloor.getContext("2d"), world);
    }
  }

  function retryMission() {
    restart();
    if (resultActions) {
      state.focused = true;
      canvas.focus();
      audio.ensure();
      lockForCombat();
    }
  }

  if (resultActions) {
    document.getElementById("retry").onclick = retryMission;
    document.getElementById("adjust-kit").onclick = () =>
      window.portDeployment.navigate(window.operationMap, deployment ?? tuning, false);
  }

  restart();
  if (debug && document.body) debug.mount(pauseForDebug, applyDebug, audio.latency, (section, surface) =>
    window.createPortPortrait(section, surface, soldier, drawPlayerSprite, drawWeapon, () => BASE_W, makeOperator, () => tuning),
    { deployed: !!deployment, redraw, replay: replayTransport, voices: audio.voices, listenEffect: audio.effects?.listen, stopEffectPreview: audio.effects?.stopPreview,
      listenStep: audio.steps?.listen, listen: audio.ambience?.listen, weather: scene?.weather, current: () => world, enemies: () => state.enemies, team: () => vipTeam, airfield: () => mission.airfield, pickup: () => mission.extract, position: () => player, finished: () => state.gameOver, resetVip: () => deployVip(true), redeploy, generate: generatePortMap, start: restart });
  window.addEventListener("operatorready", () => redraw());
  document.addEventListener("visibilitychange", () => {
    if (orders?.active || hud?.paused) return;
    if (document.hidden) {
      previewUntil = 0;
      replayTransport(false);
      clearInput();
      state.focused = false;
      redraw();
      audio.voices?.sync(state, extractionView, mission.extract, player, radio, villaMode);
      audio.ambience?.sync(false, extractionView);
      audio.effects?.stop?.();
    } else redraw();
  });
})();
