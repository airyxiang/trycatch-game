/* eslint-disable no-magic-numbers */
(() => {
  "use strict";

  const BASE_WIDTH = 640;
  const BASE_HEIGHT = 360;
  const TARGET_SCALE = 2;

  const FIXED_DT_MS = 1000 / 60;
  const MAX_FRAME_MS = 100; // clamp tab-switch spikes

  const GROUND_Y = 300;
  const MERCURY_ANIM_SPEED = 0.65;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rectsIntersect(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  class SpriteSheet {
    constructor({ url, cellW, cellH, startCol, stripCols, offsetX = 0, offsetY = 0 }) {
      this.url = url;
      this.cellW = cellW;
      this.cellH = cellH;
      this.startCol = startCol;
      this.stripCols = stripCols;
      this.offsetX = offsetX;
      this.offsetY = offsetY;

      this.image = new Image();
      this.imageLoaded = false;
      this.cache = new Map();
    }

    load() {
      if (this.imageLoaded) return Promise.resolve();
      return new Promise((resolve, reject) => {
        this.image.onload = () => {
          this.imageLoaded = true;
          resolve();
        };
        this.image.onerror = () => reject(new Error(`Failed to load spritesheet: ${this.url}`));
        this.image.src = this.url;
      });
    }

    frameRectStrip({ row, index }) {
      const col = this.startCol + index;
      return {
        sx: col * this.cellW + this.offsetX,
        sy: row * this.cellH + this.offsetY,
        sw: this.cellW,
        sh: this.cellH,
      };
    }

    frameStrip(row, index) {
      const safeIndex = clamp(index, 0, this.stripCols - 1);
      return this.frameRectStrip({ row, index: safeIndex });
    }

    getFrameCanvas({ sx, sy, sw, sh }) {
      const key = `${sx},${sy},${sw},${sh}`;
      const cached = this.cache.get(key);
      if (cached) return cached;

      const canvas = createCanvas(sw, sh);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.image, sx, sy, sw, sh, 0, 0, sw, sh);

      // White background keying:
      // Remove only the background region connected to the frame borders
      // (prevents deleting white details like gloves inside the character).
      const img = ctx.getImageData(0, 0, sw, sh);
      const data = img.data;
      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];
      const threshold = 14;
      const visited = new Uint8Array(sw * sh);
      const queue = [];

      function isBgColor(offset) {
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        return (
          Math.abs(r - bgR) <= threshold &&
          Math.abs(g - bgG) <= threshold &&
          Math.abs(b - bgB) <= threshold
        );
      }

      function push(x, y) {
        if (x < 0 || y < 0 || x >= sw || y >= sh) return;
        const idx = y * sw + x;
        if (visited[idx] === 1) return;
        visited[idx] = 1;
        queue.push(idx);
      }

      // Seed from border pixels.
      for (let x = 0; x < sw; x += 1) {
        push(x, 0);
        push(x, sh - 1);
      }
      for (let y = 0; y < sh; y += 1) {
        push(0, y);
        push(sw - 1, y);
      }

      while (queue.length > 0) {
        const idx = queue.pop();
        const x = idx % sw;
        const y = (idx - x) / sw;
        const offset = idx * 4;
        if (!isBgColor(offset)) continue;

        data[offset + 3] = 0;
        push(x - 1, y);
        push(x + 1, y);
        push(x, y - 1);
        push(x, y + 1);
      }

      // Keep only the largest remaining connected opaque component.
      // This removes "ghost" fragments from adjacent frames that overlap into the cell.
      const labels = new Int32Array(sw * sh);
      const sizes = [0];
      let nextLabel = 0;
      let maxLabel = 0;
      let maxSize = 0;

      function isOpaque(idx) {
        return data[idx * 4 + 3] > 0;
      }

      for (let i = 0; i < sw * sh; i += 1) {
        if (labels[i] !== 0) continue;
        if (!isOpaque(i)) continue;

        nextLabel += 1;
        sizes[nextLabel] = 0;
        const stack = [i];
        labels[i] = nextLabel;

        while (stack.length > 0) {
          const p = stack.pop();
          sizes[nextLabel] += 1;
          const x = p % sw;
          const y = (p - x) / sw;

          const neighbors = [
            { x: x - 1, y },
            { x: x + 1, y },
            { x, y: y - 1 },
            { x, y: y + 1 },
          ];
          for (const n of neighbors) {
            if (n.x < 0 || n.y < 0 || n.x >= sw || n.y >= sh) continue;
            const ni = n.y * sw + n.x;
            if (labels[ni] !== 0) continue;
            if (!isOpaque(ni)) continue;
            labels[ni] = nextLabel;
            stack.push(ni);
          }
        }

        if (sizes[nextLabel] > maxSize) {
          maxSize = sizes[nextLabel];
          maxLabel = nextLabel;
        }
      }

      if (maxLabel !== 0 && nextLabel > 1) {
        for (let i = 0; i < sw * sh; i += 1) {
          if (labels[i] !== maxLabel) data[i * 4 + 3] = 0;
        }
      }

      ctx.putImageData(img, 0, 0);

      this.cache.set(key, canvas);
      return canvas;
    }
  }

  class Input {
    constructor() {
      this.down = new Map();
      this.pressed = new Map();
      this.released = new Map();
    }

    clearFrame() {
      this.pressed.clear();
      this.released.clear();
    }

    isDown(code) {
      return this.down.get(code) === true;
    }

    wasPressed(code) {
      return this.pressed.get(code) === true;
    }

    wasReleased(code) {
      return this.released.get(code) === true;
    }

    attach(target, onFirstInput) {
      target.addEventListener("keydown", (event) => {
        if (event.repeat) return;
        if (
          event.code === "Space" ||
          event.code === "ArrowUp" ||
          event.code === "ArrowDown" ||
          event.code === "ArrowLeft" ||
          event.code === "ArrowRight"
        ) {
          event.preventDefault();
        }
        if (!this.down.get(event.code)) {
          this.pressed.set(event.code, true);
        }
        this.down.set(event.code, true);
        onFirstInput();
      });

      target.addEventListener("keyup", (event) => {
        if (
          event.code === "Space" ||
          event.code === "ArrowUp" ||
          event.code === "ArrowDown" ||
          event.code === "ArrowLeft" ||
          event.code === "ArrowRight"
        ) {
          event.preventDefault();
        }
        this.down.set(event.code, false);
        this.released.set(event.code, true);
        onFirstInput();
      });

      target.addEventListener("mousedown", () => onFirstInput());
      target.addEventListener("touchstart", () => onFirstInput(), { passive: true });
    }
  }

  class AudioBus {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    unlock() {
      if (!this.enabled) return;
      if (this.ctx) return;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      this.ctx = new AudioContextClass();
    }

    beep({ freq, durationMs, type, gain }) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(gain, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

      osc.connect(g);
      g.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + durationMs / 1000 + 0.02);
    }

    swing() {
      this.beep({ freq: 220, durationMs: 70, type: "triangle", gain: 0.08 });
    }

    hit() {
      this.beep({ freq: 92, durationMs: 90, type: "square", gain: 0.1 });
    }

    step() {
      this.beep({ freq: 160, durationMs: 30, type: "sine", gain: 0.03 });
    }
  }

  function createCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function drawPixelSprite(ctx, name, frameIndex, facing) {
    // Placeholder ~80px-tall "female silhouette" sprite with a few frame variations.
    // This is intentionally simple; replace with real spritesheets later.
    const palette = {
      skin: "#f1c7a5",
      hair: "#2a1b14",
      cloth: "#7aa2ff",
      clothDark: "#4f6fc2",
      boot: "#121a33",
      outline: "#0b1020",
    };

    const isWalk = name === "walk";
    const isRun = name === "run";
    const isDash = name === "dash";
    const isRoll = name === "roll";
    const isClimb = name === "climb";
    const isJump = name === "jump";
    const isBlock = name === "block";
    const isDown = name === "down";
    const isGetup = name === "getup";
    const isHit = name === "hit";
    const isAttack = name.startsWith("attack");

    let attackIndex = 0;
    if (isAttack) {
      const parsed = Number(name.replace("attack", ""));
      attackIndex = Number.isFinite(parsed) ? Math.max(0, parsed - 1) : 0;
    }

    const wiggle = isClimb ? 0 : (frameIndex % 2) * 1;
    const swing = Math.sin((frameIndex / 6) * Math.PI * 2);

    const centerX = 48;
    const baseY = 88;
    const spriteHeight = 80;
    const topY = baseY - spriteHeight;

    function px(x, y, w, h, color) {
      const fx = facing === 1 ? x : 96 - x - w;
      ctx.fillStyle = color;
      ctx.fillRect(fx, y, w, h);
    }

    // Clear
    ctx.clearRect(0, 0, 96, 96);

    if (isDown) {
      // Simple downed pose (lying).
      ctx.globalAlpha = 0.3;
      px(centerX - 18, baseY - 1, 36, 3, "#000000");
      ctx.globalAlpha = 1;
      px(centerX - 24, baseY - 18, 48, 14, palette.outline);
      px(centerX - 23, baseY - 17, 46, 12, palette.clothDark);
      px(centerX + 12, baseY - 20, 14, 14, palette.outline);
      px(centerX + 13, baseY - 19, 12, 12, palette.skin);
      return;
    }

    // Shadow
    ctx.globalAlpha = 0.3;
    px(centerX - 16, baseY - 1, 32, 3, "#000000");
    ctx.globalAlpha = 1;

    const leanX = isDash ? 4 : isRoll ? 2 : 0;
    const crouchY = isRoll ? 10 : isGetup ? Math.round(8 - (frameIndex / 3) * 6) : 0;
    const bodyY = topY + 24 + wiggle + crouchY;

    // Head outline
    px(centerX - 10 + leanX, topY + 6 + wiggle + crouchY, 20, 18, palette.outline);
    // Body outline
    px(centerX - 12 + leanX, bodyY, 24, 38, palette.outline);

    // Head + hair (pony tail hint)
    px(centerX - 9 + leanX, topY + 7 + wiggle + crouchY, 18, 16, palette.skin);
    px(centerX - 10 + leanX, topY + 4 + wiggle + crouchY, 20, 7, palette.hair);
    px(centerX - 13 + leanX, topY + 7 + wiggle + crouchY, 6, 22, palette.hair);
    px(centerX + 8 + leanX, topY + 10 + wiggle + crouchY, 7, 16, palette.hair);

    // Torso + waist
    px(centerX - 11 + leanX, topY + 25 + wiggle + crouchY, 22, 22, palette.cloth);
    px(centerX - 11 + leanX, topY + 41 + wiggle + crouchY, 22, 6, palette.clothDark);
    px(centerX - 9 + leanX, topY + 47 + wiggle + crouchY, 18, 6, palette.clothDark);

    // Skirt/coat tails (female silhouette cue)
    if (!isRoll) {
      px(centerX - 12 + leanX, topY + 50 + wiggle + crouchY, 8, 10, palette.clothDark);
      px(centerX + 4 + leanX, topY + 50 + wiggle + crouchY, 8, 10, palette.clothDark);
    }

    // Legs
    const legSwing = isRun ? 1 : isWalk ? 0.6 : isClimb ? 0.8 : 0;
    const legOffset = Math.round(swing * 3 * legSwing);
    const legBaseY = topY + 58 + crouchY;
    px(centerX - 8 + leanX, legBaseY, 7, 18, palette.clothDark);
    px(centerX + 1 + leanX, legBaseY + legOffset, 7, 18, palette.clothDark);
    px(centerX - 8 + leanX, legBaseY + 16, 7, 8, palette.boot);
    px(centerX + 1 + leanX, legBaseY + 16 + legOffset, 7, 8, palette.boot);

    // Arms
    let armLift = 0;
    if (isAttack) armLift = -12;
    else if (isClimb) armLift = -16;
    else if (isJump) armLift = -10;
    else if (isBlock) armLift = -4;
    else if (isRun || isWalk) armLift = Math.round(-swing * 5);
    if (isHit) armLift = 8;

    const armY = topY + 29 + armLift + crouchY;
    if (isBlock) {
      px(centerX - 18 + leanX, armY, 7, 14, palette.skin);
      px(centerX + 10 + leanX, armY, 7, 14, palette.skin);
      px(centerX - 20 + leanX, armY + 8, 12, 3, palette.outline);
      px(centerX + 8 + leanX, armY + 8, 12, 3, palette.outline);
    } else {
      px(centerX - 16 + leanX, armY, 6, 18, palette.skin);
      px(centerX + 10 + leanX, topY + 29 - armLift + crouchY, 6, 18, palette.skin);
      px(centerX - 16 + leanX, topY + 43 + armLift + crouchY, 6, 5, palette.outline);
      px(centerX + 10 + leanX, topY + 43 - armLift + crouchY, 6, 5, palette.outline);
    }

    // Weapon slash hint on attack
    if (isAttack) {
      const t = frameIndex / 5;
      const size = 16 + attackIndex * 3;
      const slashX = Math.round(centerX + 10 + t * (16 + attackIndex * 3));
      const slashY = Math.round(topY + 26 - t * (10 + attackIndex * 2));
      px(slashX, slashY, size, 3, "#ffffff");
      px(slashX + 3, slashY + 3, size, 3, "#ffd1a1");
    }

    if (isHit) {
      ctx.globalAlpha = 0.15;
      px(centerX - 18, topY + 20, 36, 48, "#ff6b6b");
      ctx.globalAlpha = 1;
    }
  }

  class SpriteBank {
    constructor() {
      this.frames = new Map();
      this.make("idle", 6);
      this.make("walk", 6);
      this.make("run", 6);
      this.make("dash", 4);
      this.make("roll", 6);
      this.make("climb", 4);
      this.make("jump", 2);
      this.make("block", 2);
      this.make("down", 1);
      this.make("getup", 4);
      this.make("attack1", 6);
      this.make("attack2", 6);
      this.make("attack3", 6);
      this.make("hit", 4);
    }

    make(name, count) {
      const list = [];
      for (let i = 0; i < count; i += 1) {
        const c = createCanvas(96, 96);
        const ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        drawPixelSprite(ctx, name, i, 1);
        list.push(c);
      }
      this.frames.set(name, list);
    }

    get(name, timeSeconds, fps) {
      const list = this.frames.get(name);
      if (!list) return null;
      const frame = Math.floor(timeSeconds * fps) % list.length;
      return list[frame];
    }
  }

  class Camera {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.shakeT = 0;
      this.shakeAmp = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    kick(amp, timeSeconds) {
      this.shakeAmp = Math.max(this.shakeAmp, amp);
      this.shakeT = Math.max(this.shakeT, timeSeconds);
    }

    update(dt) {
      if (this.shakeT <= 0) {
        this.shakeX = 0;
        this.shakeY = 0;
        this.shakeAmp = 0;
        return;
      }
      this.shakeT = Math.max(0, this.shakeT - dt);
      const t = this.shakeT;
      const decay = t * t;
      this.shakeX = (Math.random() * 2 - 1) * this.shakeAmp * decay;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeAmp * decay;
    }
  }

  class Game {
    constructor(canvas, hud) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;
      this.hud = hud;

      this.input = new Input();
      this.audio = new AudioBus();
      this.sprites = new SpriteBank();
      this.camera = new Camera();

      this.character = {
        mercury: new SpriteSheet({
          url: "/resources/sailor/Sprites/Sailor%20Mercury.png",
          cellW: 64,
          // This sheet is a 17x12 grid: 1088/64=17, 1309≈109*12.
          cellH: 109,
          startCol: 2,
          stripCols: 15,
          // The actual sprite grid is shifted ~16px left vs 64px columns.
          // Without this, frames show the right sliver of the next cell ("ghosting").
          offsetX: -16,
        }),
        mercuryReady: false,
      };

      this.ladder = {
        x: 320,
        yTop: 120,
        yBottom: GROUND_Y,
        w: 28,
      };

      this.scale = TARGET_SCALE;
      this.debug = false;

      this.accMs = 0;
      this.lastMs = performance.now();
      this.fps = 60;
      this.fpsAcc = 0;
      this.fpsFrames = 0;

      this.hitstopMs = 0;
      this.flashMs = 0;

      this.player = {
        x: 120,
        y: GROUND_Y,
        vx: 0,
        vy: 0,
        facing: 1,
        onGround: true,
        jumpsRemaining: 2,
        jumpBufferedMs: 0,
        coyoteMs: 0,
        state: "idle",
        stateT: 0,
        attackHasHit: false,
        attackIndex: 0,
        comboQueued: false,
        airDashAvailable: true,
        dashCooldownMs: 0,
        rollCooldownMs: 0,
      };

      this.enemy = {
        x: 420,
        y: GROUND_Y,
        vx: 0,
        vy: 0,
        hp: 5,
        stunMs: 0,
      };

      this.particles = [];
    }

    attach() {
      const firstInput = () => this.audio.unlock();
      this.input.attach(window, firstInput);
      window.addEventListener("resize", () => this.resize());
      this.resize();

      this.character.mercury
        .load()
        .then(() => {
          this.character.mercuryReady = true;
        })
        .catch(() => {
          this.character.mercuryReady = false;
        });
    }

    resize() {
      const wrap = document.getElementById("game-wrap");
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      const maxScaleX = Math.floor(rect.width / BASE_WIDTH);
      const maxScaleY = Math.floor((window.innerHeight * 0.8) / BASE_HEIGHT);
      const maxScale = Math.max(1, Math.min(maxScaleX, maxScaleY));
      this.scale = clamp(TARGET_SCALE, 1, maxScale);

      this.canvas.style.width = `${BASE_WIDTH * this.scale}px`;
      this.canvas.style.height = `${BASE_HEIGHT * this.scale}px`;
    }

    start() {
      const tick = (ms) => {
        const deltaMs = clamp(ms - this.lastMs, 0, MAX_FRAME_MS);
        this.lastMs = ms;

        this.accMs += deltaMs;
        while (this.accMs >= FIXED_DT_MS) {
          this.step(FIXED_DT_MS / 1000);
          this.accMs -= FIXED_DT_MS;
        }

        this.render();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    step(dt) {
      // Hitstop freezes world updates (but we still render).
      if (this.hitstopMs > 0) {
        this.hitstopMs = Math.max(0, this.hitstopMs - dt * 1000);
        this.camera.update(dt);
        this.flashMs = Math.max(0, this.flashMs - dt * 1000);
        this.input.clearFrame();
        return;
      }

      if (this.input.wasPressed("F1")) {
        this.debug = !this.debug;
      }

      this.flashMs = Math.max(0, this.flashMs - dt * 1000);

      this.updatePlayer(dt);
      this.updateEnemy(dt);
      this.updateParticles(dt);
      this.updateCamera(dt);
      this.updateHud(dt);
      this.input.clearFrame();
    }

    updateHud(dt) {
      this.fpsAcc += dt;
      this.fpsFrames += 1;
      if (this.fpsAcc >= 0.5) {
        this.fps = Math.round(this.fpsFrames / this.fpsAcc);
        this.fpsAcc = 0;
        this.fpsFrames = 0;
      }
      this.hud.textContent = `fps=${this.fps} scale=${this.scale} state=${this.player.state}`;
    }

    updateCamera(dt) {
      const targetX = clamp(this.player.x - BASE_WIDTH * 0.35, 0, 99999);
      this.camera.x = lerp(this.camera.x, targetX, 1 - Math.pow(0.0001, dt));
      this.camera.update(dt);
    }

    updateParticles(dt) {
      for (const p of this.particles) {
        p.t += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      this.particles = this.particles.filter((p) => p.t < p.life);
    }

    updateEnemy(dt) {
      const e = this.enemy;
      if (e.stunMs > 0) {
        e.stunMs = Math.max(0, e.stunMs - dt * 1000);
      }

      e.vx = lerp(e.vx, 0, 1 - Math.pow(0.0005, dt));
      e.x += e.vx * dt;
      e.y = GROUND_Y;
    }

    setPlayerState(state) {
      if (this.player.state === state) return;
      this.player.state = state;
      this.player.stateT = 0;
    }

    startAttack(index) {
      this.player.attackIndex = index;
      this.player.attackHasHit = false;
      this.player.comboQueued = false;
      this.setPlayerState("attack");
      this.audio.swing();
    }

    attackConfig() {
      return [
        {
          total: 0.34,
          hitStart: 0.12,
          hitEnd: 0.18,
          lunge: 220,
          hitstopMs: 70,
        },
        {
          total: 0.38,
          hitStart: 0.14,
          hitEnd: 0.21,
          lunge: 250,
          hitstopMs: 75,
        },
        {
          total: 0.44,
          hitStart: 0.16,
          hitEnd: 0.26,
          lunge: 280,
          hitstopMs: 85,
        },
      ];
    }

    updatePlayer(dt) {
      const p = this.player;
      p.stateT += dt;

      const left = this.input.isDown("KeyA");
      const right = this.input.isDown("KeyD");
      const up = this.input.isDown("KeyW") || this.input.isDown("ArrowUp");
      const down = this.input.isDown("KeyS") || this.input.isDown("ArrowDown");
      const run = this.input.isDown("ShiftLeft") || this.input.isDown("ShiftRight");
      const shift = run;
      const blockHeld = this.input.isDown("KeyK");

      const wantDash = this.input.wasPressed("KeyX");
      const wantAirDash = this.input.wasPressed("KeyC");
      const wantAttack = this.input.wasPressed("KeyJ");
      const wantRoll = this.input.wasPressed("KeyL");
      const wantJump = this.input.wasPressed("Space");
      const jumpReleased = this.input.wasReleased("Space");
      const wantHit = this.input.wasPressed("KeyH");

      if (wantHit) {
        const type = shift ? "light" : "knockdown";
        this.onPlayerHit({ fromRight: true, type, blocked: blockHeld && p.onGround });
      }

      const dir = (right ? 1 : 0) - (left ? 1 : 0);
      if (dir !== 0) p.facing = dir;

      p.dashCooldownMs = Math.max(0, p.dashCooldownMs - dt * 1000);
      p.rollCooldownMs = Math.max(0, p.rollCooldownMs - dt * 1000);
      p.jumpBufferedMs = Math.max(0, p.jumpBufferedMs - dt * 1000);

      if (p.onGround) {
        p.coyoteMs = 90;
      } else {
        p.coyoteMs = Math.max(0, p.coyoteMs - dt * 1000);
      }

      if (wantJump) {
        p.jumpBufferedMs = 120;
      }

      if (jumpReleased && p.vy < -220) {
        p.vy = -220;
      }

      if (p.state === "hit") {
        this.applyGravityAndGround(dt);
        if (p.onGround) {
          p.vx = lerp(p.vx, 0, 1 - Math.pow(0.0005, dt));
          if (p.stateT > 0.32) this.setPlayerState("idle");
        } else if (p.stateT > 0.32) {
          this.setPlayerState("jump");
        }
        return;
      }

      if (p.state === "knockdown") {
        this.applyGravityAndGround(dt);
        p.x += p.vx * dt;
        p.vx = lerp(p.vx, 0, 1 - Math.pow(0.0004, dt));

        if (p.onGround && p.stateT > 0.18) {
          p.vx = 0;
          this.setPlayerState("down");
        }
        return;
      }

      if (p.state === "down") {
        p.onGround = true;
        p.vx = 0;
        p.vy = 0;
        p.y = GROUND_Y;
        if (wantJump || wantAttack) {
          this.setPlayerState("getup");
        }
        return;
      }

      if (p.state === "getup") {
        p.onGround = true;
        p.vx = 0;
        p.vy = 0;
        p.y = GROUND_Y;
        if (p.stateT > 0.46) this.setPlayerState("idle");
        return;
      }

      if (p.state === "dash") {
        const dashTotal = 0.16;
        p.onGround = true;
        p.vy = 0;
        p.y = GROUND_Y;
        p.vx = 520 * p.facing;
        p.x += p.vx * dt;
        if (p.stateT > dashTotal) this.setPlayerState(p.onGround ? "idle" : "jump");
        return;
      }

      if (p.state === "air_dash") {
        const dashTotal = 0.18;
        p.onGround = false;
        p.vy = 0;
        p.vx = 560 * p.facing;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.stateT > dashTotal) this.setPlayerState("jump");
        return;
      }

      if (p.state === "roll") {
        const rollTotal = 0.42;
        const rollSpeed = 360;
        p.onGround = true;
        p.vy = 0;
        p.y = GROUND_Y;
        p.vx = rollSpeed * p.facing;
        p.x += p.vx * dt;
        if (p.stateT > rollTotal) this.setPlayerState("idle");
        return;
      }

      if (p.state === "climb") {
        const ladder = this.ladder;
        const speed = 120;
        p.onGround = false;
        p.vx = 0;
        p.vy = 0;
        p.x = lerp(p.x, ladder.x, 1 - Math.pow(0.00001, dt));

        if (wantDash || wantAirDash || wantRoll || wantAttack) {
          this.setPlayerState("idle");
          return;
        }

        if (wantJump) {
          p.onGround = false;
          p.vy = -520;
          p.vx = 140 * -p.facing;
          this.setPlayerState("jump");
          return;
        }

        if (up) p.y -= speed * dt;
        if (down) p.y += speed * dt;
        p.y = clamp(p.y, ladder.yTop + 16, ladder.yBottom);

        if (!this.isOnLadder()) {
          this.setPlayerState("idle");
          return;
        }
        if (p.y >= ladder.yBottom) {
          p.y = ladder.yBottom;
          p.onGround = true;
          this.setPlayerState("idle");
        }
        return;
      }

      if (p.state === "block") {
        if (!blockHeld || !p.onGround) {
          this.setPlayerState(p.onGround ? "idle" : "jump");
        } else {
          p.onGround = true;
          p.vx = lerp(p.vx, 0, 1 - Math.pow(0.00001, dt));
          p.vy = 0;
          p.y = GROUND_Y;
        }
        return;
      }

      if (p.state === "attack") {
        const cfg = this.attackConfig()[p.attackIndex];
        const canQueue = p.stateT >= cfg.hitStart && p.stateT <= cfg.total - 0.06;

        if (wantAttack && canQueue && p.attackIndex < this.attackConfig().length - 1) {
          p.comboQueued = true;
        }

        if (p.stateT < cfg.hitStart) {
          p.vx = lerp(p.vx, 0, 1 - Math.pow(0.0001, dt));
        } else if (p.stateT <= cfg.hitEnd) {
          p.vx = lerp(p.vx, cfg.lunge * p.facing, 1 - Math.pow(0.00005, dt));
          this.tryAttackHit();
        } else {
          p.vx = lerp(p.vx, 0, 1 - Math.pow(0.0002, dt));
        }

        p.x += p.vx * dt;
        this.applyGravityAndGround(dt);

        if (p.onGround && p.stateT >= cfg.total) {
          if (p.comboQueued) {
            this.startAttack(p.attackIndex + 1);
          } else {
            this.setPlayerState("idle");
          }
        }
        return;
      }

      if (blockHeld && p.onGround) {
        this.setPlayerState("block");
        return;
      }

      if (p.onGround && this.isOnLadder() && (up || down)) {
        this.setPlayerState("climb");
        return;
      }

      if (!p.onGround && this.isOnLadder() && (up || down)) {
        p.vx = 0;
        p.vy = 0;
        this.setPlayerState("climb");
        return;
      }

      if (wantRoll && p.onGround && p.rollCooldownMs === 0) {
        p.rollCooldownMs = 220;
        this.setPlayerState("roll");
        return;
      }

      if ((wantDash || wantAirDash) && p.dashCooldownMs === 0) {
        p.dashCooldownMs = 240;
        if (p.onGround) {
          if (wantDash) {
            this.camera.kick(2.2, 0.18);
            this.setPlayerState("dash");
          }
        } else if (p.airDashAvailable) {
          p.airDashAvailable = false;
          this.camera.kick(2.2, 0.18);
          this.setPlayerState("air_dash");
        }
        return;
      }

      if (wantAttack && p.onGround) {
        this.startAttack(0);
        return;
      }

      if (wantAttack && !p.onGround) {
        this.startAttack(0);
        return;
      }

      // Jump (small vs big via jump cut on release).
      if (p.jumpBufferedMs > 0) {
        if (p.coyoteMs > 0) {
          p.jumpBufferedMs = 0;
          p.coyoteMs = 0;
          p.vy = -520;
          p.onGround = false;
          p.jumpsRemaining = 1;
          p.airDashAvailable = true;
          this.setPlayerState("jump");
        } else if (p.jumpsRemaining > 0) {
          p.jumpBufferedMs = 0;
          p.vy = -500;
          p.jumpsRemaining -= 1;
          this.setPlayerState("jump");
        }
      }

      const walkSpeed = 120;
      const runSpeed = 210;
      const targetSpeed = dir * (run ? runSpeed : walkSpeed);
      const accel = p.onGround ? 3200 : 1800;
      const maxDelta = accel * dt;
      p.vx = clamp(targetSpeed, p.vx - maxDelta, p.vx + maxDelta);

      // State selection
      if (!p.onGround) {
        this.setPlayerState("jump");
      } else if (Math.abs(p.vx) > 30) {
        if (run) {
          this.setPlayerState("run");
        } else {
          this.setPlayerState("walk");
        }
        if (Math.floor(p.stateT * 10) % 5 === 0) this.audio.step();
      } else {
        this.setPlayerState("idle");
      }

      p.x += p.vx * dt;
      this.applyGravityAndGround(dt);
    }

    isOnLadder() {
      const p = this.player;
      const ladder = this.ladder;
      const dx = Math.abs(p.x - ladder.x);
      if (dx > ladder.w) return false;
      const topY = ladder.yTop;
      const bottomY = ladder.yBottom;
      const playerTop = p.y - 74;
      return playerTop < bottomY && p.y > topY;
    }

    applyGravityAndGround(dt) {
      const p = this.player;
      const gravity = 1800;
      p.vy += gravity * dt;
      p.y += p.vy * dt;

      if (p.y >= GROUND_Y) {
        p.y = GROUND_Y;
        p.vy = 0;
        if (!p.onGround) {
          p.onGround = true;
          p.jumpsRemaining = 2;
          p.airDashAvailable = true;
        }
      } else {
        p.onGround = false;
      }
    }

    playerHurtbox() {
      const p = this.player;
      if (p.state === "down") return { x: p.x - 24, y: p.y - 18, w: 48, h: 18 };
      if (p.state === "roll") return { x: p.x - 14, y: p.y - 46, w: 28, h: 46 };
      return { x: p.x - 16, y: p.y - 90, w: 32, h: 90 };
    }

    enemyHurtbox() {
      const e = this.enemy;
      return { x: e.x - 12, y: e.y - 46, w: 24, h: 46 };
    }

    attackHitbox() {
      const p = this.player;
      const attackIndex = p.attackIndex;
      const reach = 32 + attackIndex * 4;
      const boxW = 30 + attackIndex * 3;
      const boxH = 22;
      const x = p.facing === 1 ? p.x + reach : p.x - reach - boxW;
      const y = p.y - 56;
      return { x, y, w: boxW, h: boxH };
    }

    tryAttackHit() {
      const p = this.player;
      if (p.attackHasHit) return;
      const hitbox = this.attackHitbox();
      const enemyBox = this.enemyHurtbox();
      if (!rectsIntersect(hitbox, enemyBox)) return;

      p.attackHasHit = true;
      this.onEnemyHit();
    }

    onEnemyHit() {
      const e = this.enemy;
      e.hp = Math.max(0, e.hp - 1);
      e.stunMs = 260;
      e.vx = 280 * this.player.facing;

      const cfg = this.attackConfig()[this.player.attackIndex];
      this.hitstopMs = cfg.hitstopMs;
      this.flashMs = 60;
      this.camera.kick(3.2, 0.22);
      this.audio.hit();

      for (let i = 0; i < 14; i += 1) {
        this.particles.push({
          x: this.enemy.x,
          y: this.enemy.y - 32,
          vx: (Math.random() * 2 - 1) * 220,
          vy: -Math.random() * 260,
          t: 0,
          life: 0.22 + Math.random() * 0.12,
        });
      }
    }

    onPlayerHit({ fromRight, type, blocked }) {
      const p = this.player;
      if (p.state === "hit" || p.state === "knockdown" || p.state === "down") return;

      if ((blocked || p.state === "block") && p.onGround) {
        this.hitstopMs = 30;
        this.flashMs = 20;
        this.camera.kick(1.8, 0.16);
        this.audio.hit();
        return;
      }

      if (type === "knockdown" && p.onGround) {
        this.setPlayerState("knockdown");
        p.vx = fromRight ? -260 : 260;
        p.vy = -260;
        this.hitstopMs = 60;
        this.flashMs = 50;
        this.camera.kick(3.0, 0.22);
        this.audio.hit();
        return;
      }

      this.setPlayerState("hit");
      p.vx = fromRight ? -220 : 220;
      p.vy = p.onGround ? -140 : -220;
      this.hitstopMs = 50;
      this.flashMs = 40;
      this.camera.kick(2.6, 0.2);
      this.audio.hit();
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, BASE_WIDTH, BASE_HEIGHT);

      const camX = Math.round(this.camera.x + this.camera.shakeX);
      const camY = Math.round(this.camera.y + this.camera.shakeY);

      // Background
      ctx.fillStyle = "#0b1020";
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
      ctx.fillStyle = "rgba(24, 36, 84, 0.75)";
      ctx.fillRect(0, 0, BASE_WIDTH, 140);

      // Simple parallax bands
      ctx.fillStyle = "rgba(122, 162, 255, 0.10)";
      for (let i = 0; i < 10; i += 1) {
        const x = ((i * 120 - camX * 0.15) % 760) - 80;
        ctx.fillRect(x, 120 + (i % 2) * 10, 80, 8);
      }

      ctx.save();
      ctx.translate(-camX, -camY);

      this.drawGround(ctx);
      this.drawEnemy(ctx);
      this.drawParticles(ctx);
      this.drawPlayer(ctx);

      if (this.debug) this.drawDebug(ctx);
      ctx.restore();

      if (this.flashMs > 0) {
        ctx.globalAlpha = clamp(this.flashMs / 60, 0, 1) * 0.55;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
        ctx.globalAlpha = 1;
      }

      // HUD hint
      ctx.fillStyle = "rgba(231, 236, 255, 0.75)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.fillText("A/D: walk · Shift: run · J: atk · K: block · L: roll · X/C: dash · W/S: climb", 10, 18);
    }

    drawGround(ctx) {
      // Ground strip (16px tiles)
      ctx.fillStyle = "rgba(18, 26, 51, 0.95)";
      ctx.fillRect(-2000, GROUND_Y, 6000, BASE_HEIGHT - GROUND_Y);

      ctx.fillStyle = "rgba(231, 236, 255, 0.08)";
      for (let x = -2000; x < 4000; x += 16) {
        ctx.fillRect(x, GROUND_Y, 1, 8);
      }

      ctx.fillStyle = "rgba(122, 162, 255, 0.15)";
      ctx.fillRect(-2000, GROUND_Y - 2, 6000, 2);

      // Ladder test object
      const ladder = this.ladder;
      ctx.fillStyle = "rgba(231, 236, 255, 0.12)";
      ctx.fillRect(ladder.x - 10, ladder.yTop, 4, ladder.yBottom - ladder.yTop);
      ctx.fillRect(ladder.x + 6, ladder.yTop, 4, ladder.yBottom - ladder.yTop);
      ctx.fillStyle = "rgba(231, 236, 255, 0.18)";
      for (let y = ladder.yTop + 8; y < ladder.yBottom; y += 12) {
        ctx.fillRect(ladder.x - 10, y, 20, 2);
      }
    }

    drawEnemy(ctx) {
      const e = this.enemy;
      const x = Math.round(e.x);
      const y = Math.round(e.y);

      ctx.fillStyle = e.stunMs > 0 ? "rgba(255, 107, 107, 0.9)" : "rgba(231, 236, 255, 0.7)";
      ctx.fillRect(x - 12, y - 46, 24, 46);
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fillRect(x - 10, y - 44, 20, 10);

      // HP pips
      ctx.fillStyle = "rgba(231, 236, 255, 0.22)";
      for (let i = 0; i < 5; i += 1) {
        ctx.fillRect(x - 16 + i * 7, y - 58, 5, 3);
      }
      ctx.fillStyle = "rgba(255, 107, 107, 0.8)";
      for (let i = 0; i < e.hp; i += 1) {
        ctx.fillRect(x - 16 + i * 7, y - 58, 5, 3);
      }
    }

    drawParticles(ctx) {
      ctx.fillStyle = "rgba(255, 209, 161, 0.85)";
      for (const p of this.particles) {
        const a = 1 - p.t / p.life;
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    drawPlayer(ctx) {
      const p = this.player;
      const x = Math.round(p.x);
      const y = Math.round(p.y);

      if (this.character.mercuryReady) {
        this.drawMercury(ctx, { x, y });
        return;
      }

      let anim = "idle";
      let fps = 8;
      if (p.state === "walk") {
        anim = "walk";
        fps = 10;
      } else if (p.state === "run") {
        anim = "run";
        fps = 14;
      } else if (p.state === "dash") {
        anim = "dash";
        fps = 18;
      } else if (p.state === "air_dash") {
        anim = "dash";
        fps = 18;
      } else if (p.state === "roll") {
        anim = "roll";
        fps = 14;
      } else if (p.state === "climb") {
        anim = "climb";
        fps = 10;
      } else if (p.state === "block") {
        anim = "block";
        fps = 8;
      } else if (p.state === "down") {
        anim = "down";
        fps = 1;
      } else if (p.state === "getup") {
        anim = "getup";
        fps = 10;
      } else if (p.state === "attack") {
        anim = `attack${p.attackIndex + 1}`;
        fps = 18;
      } else if (p.state === "hit" || p.state === "knockdown") {
        anim = "hit";
        fps = 14;
      } else if (p.state === "jump") {
        anim = "jump";
        fps = 8;
      }

      const sprite = this.sprites.get(anim, p.stateT, fps);
      if (!sprite) return;

      // Draw sprite with facing; since frames are pre-rendered facing=1,
      // we flip at draw-time for facing=-1.
      ctx.save();
      if (p.facing === -1) {
        ctx.translate(x, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, -48, y - 88);
      } else {
        ctx.drawImage(sprite, x - 48, y - 88);
      }
      ctx.restore();

      // Weapon trail hint while attacking
      if (p.state === "attack" && p.stateT > 0.1 && p.stateT < 0.22) {
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        const hx = this.attackHitbox();
        ctx.fillRect(hx.x, hx.y, hx.w, 2);
        ctx.globalAlpha = 1;
      }
    }

    mercuryAnimFrames(state) {
      // Mapping based on your description for Sailor Mercury sheet.
      // Coordinates are in "strip index" (starting after the portrait block).
      const sheet = this.character.mercury;
      const r0 = 0;
      const r2 = 2; // hit/knockdown row (third row, ignoring r1)
      const r3 = 3; // run row (fourth row)
      const r4 = 4; // ground attacks row (fifth row)
      const r5 = 5; // air attacks/throws row (sixth row)
      const r6 = 6; // jump row (seventh row)

      const strip = (row, indices) => indices.map((i) => sheet.frameStrip(row, i));

      const idle = strip(r0, [10, 11, 12]); // right-counted 5/4/3 in a 15-wide strip
      const walkStart = strip(r0, [0]);
      const walk = strip(r0, Array.from({ length: 11 }, (_, i) => i + 1)); // 1..11
      const run = strip(r3, Array.from({ length: 10 }, (_, i) => i)); // 0..9

      const knockdown = strip(r2, [0, 1, 2, 3, 4, 5, 6]);
      const down = strip(r2, [6]);

      const punch = strip(r4, [0, 1, 2, 3, 4, 5, 6, 7]);
      const kick = strip(r4, [8, 9, 10]);

      const airAttack = strip(r5, [0, 1, 2, 3, 4, 5, 6, 7]);
      const throwSeq = strip(r5, [8, 9, 10, 11, 12]);

      const jump = strip(r6, [0, 1, 2, 3]);

      if (state === "idle") return idle;
      if (state === "walk") return walk;
      if (state === "walk_start") return walkStart;
      if (state === "run") return run;
      if (state === "jump") return jump;
      if (state === "hit") return knockdown;
      if (state === "knockdown") return knockdown;
      if (state === "down") return down;
      if (state === "attack1") return punch.slice(0, 4);
      if (state === "attack2") return punch.slice(4, 8);
      if (state === "attack3") return kick;
      if (state === "air_attack") return airAttack;
      if (state === "throw") return throwSeq;

      // Fallback to idle for unmapped states like dash/roll/climb/getup/block.
      return idle;
    }

    drawMercury(ctx, { x, y }) {
      const p = this.player;
      const sheet = this.character.mercury;

      let stateKey = "idle";
      let fps = 10;
      let loop = true;
      let animT = p.stateT;

      if (p.state === "walk") {
        const startSeconds = 0.1;
        if (p.stateT < startSeconds) {
          stateKey = "walk_start";
          fps = 1;
          loop = false;
        } else {
          stateKey = "walk";
          fps = 10;
          animT = p.stateT - startSeconds;
        }
      } else if (p.state === "run") {
        stateKey = "run";
        fps = 12;
      } else if (p.state === "jump") {
        stateKey = "jump";
        fps = 9;
      } else if (p.state === "attack") {
        if (p.onGround) {
          stateKey = `attack${p.attackIndex + 1}`;
        } else {
          stateKey = "air_attack";
        }
        fps = 12;
        loop = false;
      } else if (p.state === "hit") {
        stateKey = "hit";
        fps = 10;
        loop = false;
      } else if (p.state === "knockdown") {
        stateKey = "knockdown";
        fps = 10;
        loop = false;
      } else if (p.state === "down") {
        stateKey = "down";
        fps = 1;
        loop = false;
      } else if (p.state === "climb") {
        stateKey = "idle";
        fps = 7;
      } else if (p.state === "block") {
        stateKey = "idle";
        fps = 7;
      } else if (p.state === "idle") {
        stateKey = "idle";
        fps = 5;
      }

      const frames = this.mercuryAnimFrames(stateKey);
      if (frames.length === 0) return;

      const rawIndex = Math.floor(animT * fps * MERCURY_ANIM_SPEED);
      const index = loop ? rawIndex % frames.length : Math.min(frames.length - 1, rawIndex);
      const frame = frames[index];

      const sprite = sheet.getFrameCanvas(frame);
      const drawW = frame.sw;
      const drawH = frame.sh;
      const drawX = x - Math.round(drawW / 2);
      const drawY = y - drawH;

      ctx.save();
      if (p.facing === -1) {
        ctx.translate(x, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, -Math.round(drawW / 2), drawY);
      } else {
        ctx.drawImage(sprite, drawX, drawY);
      }
      ctx.restore();
    }

    drawDebug(ctx) {
      const pBox = this.playerHurtbox();
      const eBox = this.enemyHurtbox();
      const hBox = this.attackHitbox();
      const ladder = this.ladder;

      ctx.strokeStyle = "rgba(122, 255, 198, 0.85)";
      ctx.strokeRect(pBox.x, pBox.y, pBox.w, pBox.h);

      ctx.strokeStyle = "rgba(231, 236, 255, 0.7)";
      ctx.strokeRect(eBox.x, eBox.y, eBox.w, eBox.h);

      ctx.strokeStyle = "rgba(255, 209, 161, 0.95)";
      ctx.strokeRect(hBox.x, hBox.y, hBox.w, hBox.h);

      ctx.strokeStyle = "rgba(122, 162, 255, 0.7)";
      ctx.strokeRect(ladder.x - ladder.w, ladder.yTop, ladder.w * 2, ladder.yBottom - ladder.yTop);
    }
  }

  class Portrait {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = true;
      this.lastMs = performance.now();
      this.t = 0;
    }

    start() {
      const tick = (ms) => {
        const dt = clamp((ms - this.lastMs) / 1000, 0, 0.05);
        this.lastMs = ms;
        this.t += dt;
        this.draw(this.t);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    draw(timeSeconds) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Background
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#182454");
      bg.addColorStop(1, "#0b1020");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Soft spotlight
      const spot = ctx.createRadialGradient(w * 0.5, h * 0.28, 10, w * 0.5, h * 0.28, h * 0.7);
      spot.addColorStop(0, "rgba(122, 162, 255, 0.16)");
      spot.addColorStop(1, "rgba(122, 162, 255, 0)");
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);

      // Slight body breathing + micro head drift for a more natural feel.
      const breathe = Math.sin(timeSeconds * 2) * 1.2;
      const headDriftX = Math.sin(timeSeconds * 0.7) * 0.8;
      const blinkPhase = (timeSeconds * 0.8) % 1;
      const blink = blinkPhase > 0.92 ? clamp((blinkPhase - 0.92) / 0.08, 0, 1) : 0;
      const blinkT = blink > 0 ? 1 - Math.abs(blink * 2 - 1) : 0;

      const lightX = -0.45;
      const lightY = -0.9;

      ctx.save();
      ctx.translate(w * 0.5, h * 0.58 + breathe);

      // Shadow
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.ellipse(0, h * 0.32, 86, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Body (silhouette + clothes)
      ctx.save();
      ctx.translate(0, 40);

      // Coat (more depth via gradient)
      const coatGrad = ctx.createLinearGradient(-80, -160, 80, 170);
      coatGrad.addColorStop(0, "rgba(28, 36, 72, 0.98)");
      coatGrad.addColorStop(0.55, "rgba(18, 26, 51, 0.96)");
      coatGrad.addColorStop(1, "rgba(11, 16, 32, 0.98)");
      ctx.fillStyle = coatGrad;
      ctx.beginPath();
      ctx.moveTo(-62, -120);
      ctx.quadraticCurveTo(-76, -40, -66, 54);
      ctx.quadraticCurveTo(-58, 122, -10, 142);
      ctx.quadraticCurveTo(0, 146, 10, 142);
      ctx.quadraticCurveTo(58, 122, 66, 54);
      ctx.quadraticCurveTo(76, -40, 62, -120);
      ctx.quadraticCurveTo(0, -158, -62, -120);
      ctx.closePath();
      ctx.fill();

      // Inner clothes
      const innerGrad = ctx.createLinearGradient(0, -140, 0, 160);
      innerGrad.addColorStop(0, "rgba(144, 178, 255, 0.95)");
      innerGrad.addColorStop(0.5, "rgba(122, 162, 255, 0.85)");
      innerGrad.addColorStop(1, "rgba(79, 111, 194, 0.92)");
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.moveTo(-26, -116);
      ctx.quadraticCurveTo(-10, -78, -12, -18);
      ctx.quadraticCurveTo(-14, 62, 0, 92);
      ctx.quadraticCurveTo(14, 62, 12, -18);
      ctx.quadraticCurveTo(10, -78, 26, -116);
      ctx.closePath();
      ctx.fill();

      // Belt
      ctx.fillStyle = "rgba(8, 10, 16, 0.78)";
      ctx.fillRect(-34, -14, 68, 10);
      ctx.fillStyle = "rgba(231, 236, 255, 0.55)";
      ctx.fillRect(-6, -12, 12, 6);

      // Skirt
      ctx.fillStyle = "rgba(79, 111, 194, 0.9)";
      ctx.beginPath();
      ctx.moveTo(-34, -2);
      ctx.quadraticCurveTo(-62, 68, -34, 128);
      ctx.quadraticCurveTo(-4, 148, 0, 148);
      ctx.quadraticCurveTo(4, 148, 34, 128);
      ctx.quadraticCurveTo(62, 68, 34, -2);
      ctx.closePath();
      ctx.fill();

      // Legs
      const legGrad = ctx.createLinearGradient(-30, 110, 30, 200);
      legGrad.addColorStop(0, "rgba(245, 210, 186, 0.98)");
      legGrad.addColorStop(1, "rgba(223, 176, 150, 0.98)");
      ctx.fillStyle = legGrad;
      ctx.beginPath();
      ctx.roundRect(-24, 118, 18, 70, 8);
      ctx.roundRect(6, 118, 18, 70, 8);
      ctx.fill();

      // Boots
      ctx.fillStyle = "rgba(18, 26, 51, 0.98)";
      ctx.beginPath();
      ctx.roundRect(-28, 176, 24, 18, 8);
      ctx.roundRect(4, 176, 24, 18, 8);
      ctx.fill();

      // Arms
      const armGrad = ctx.createLinearGradient(-90, -100, 90, 40);
      armGrad.addColorStop(0, "rgba(245, 210, 186, 0.98)");
      armGrad.addColorStop(1, "rgba(223, 176, 150, 0.98)");
      ctx.fillStyle = armGrad;
      ctx.beginPath();
      ctx.roundRect(-74, -90, 18, 92, 10);
      ctx.roundRect(56, -90, 18, 92, 10);
      ctx.fill();

      // Simple collar highlight
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = "rgba(231, 236, 255, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-22, -108);
      ctx.quadraticCurveTo(0, -90, 22, -108);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();

      // Head + face
      ctx.save();
      ctx.translate(headDriftX, -120);

      // Neck
      const neckGrad = ctx.createLinearGradient(0, 62, 0, 110);
      neckGrad.addColorStop(0, "rgba(245, 210, 186, 0.98)");
      neckGrad.addColorStop(1, "rgba(223, 176, 150, 0.98)");
      ctx.fillStyle = neckGrad;
      ctx.beginPath();
      ctx.roundRect(-18, 70, 36, 44, 14);
      ctx.fill();

      // Hair back (more depth)
      const hairBack = ctx.createRadialGradient(-18, -10, 18, 0, 10, 120);
      hairBack.addColorStop(0, "rgba(60, 40, 30, 1)");
      hairBack.addColorStop(0.55, "rgba(42, 27, 20, 1)");
      hairBack.addColorStop(1, "rgba(22, 14, 10, 1)");
      ctx.fillStyle = hairBack;
      ctx.beginPath();
      ctx.ellipse(0, 12, 74, 72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Face (skin gradient for more realism)
      const skin = ctx.createRadialGradient(-16, 6, 8, -6, 24, 90);
      skin.addColorStop(0, "rgba(252, 224, 205, 1)");
      skin.addColorStop(0.65, "rgba(241, 199, 165, 1)");
      skin.addColorStop(1, "rgba(217, 168, 141, 1)");
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(0, 18, 54, 60, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ears (subtle)
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "rgba(241, 199, 165, 0.85)";
      ctx.beginPath();
      ctx.ellipse(-54, 24, 10, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(54, 24, 10, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Hair fringe
      const hairFront = ctx.createLinearGradient(-70, -60, 70, 40);
      hairFront.addColorStop(0, "rgba(60, 40, 30, 1)");
      hairFront.addColorStop(0.6, "rgba(42, 27, 20, 1)");
      hairFront.addColorStop(1, "rgba(22, 14, 10, 1)");
      ctx.fillStyle = hairFront;
      ctx.beginPath();
      ctx.moveTo(-56, 0);
      ctx.quadraticCurveTo(-26, -52, 0, -42);
      ctx.quadraticCurveTo(30, -52, 56, 6);
      ctx.quadraticCurveTo(22, -4, 0, 10);
      ctx.quadraticCurveTo(-22, -4, -56, 0);
      ctx.closePath();
      ctx.fill();

      // Very subtle cheek warmth (less anime)
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = "rgba(255, 120, 120, 1)";
      ctx.beginPath();
      ctx.ellipse(-28, 34, 16, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(28, 34, 16, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Eyes
      const eyeY = 24;
      const eyeOpen = clamp(1 - blinkT * 1.4, 0.05, 1);
      const pupilShift = Math.sin(timeSeconds * 0.5) * 1.2;

      // Sclera
      ctx.fillStyle = "rgba(231, 236, 255, 0.92)";
      ctx.beginPath();
      ctx.ellipse(-20, eyeY, 14, 8 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.ellipse(20, eyeY, 14, 8 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris
      const iris = ctx.createRadialGradient(-18, eyeY, 2, -18, eyeY, 14);
      iris.addColorStop(0, "rgba(122, 162, 255, 0.95)");
      iris.addColorStop(1, "rgba(18, 26, 51, 0.95)");
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.ellipse(-20 + pupilShift, eyeY, 7, 7 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.ellipse(20 + pupilShift, eyeY, 7, 7 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = "rgba(8, 10, 16, 0.9)";
      ctx.beginPath();
      ctx.ellipse(-20 + pupilShift, eyeY + 1, 3, 3 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.ellipse(20 + pupilShift, eyeY + 1, 3, 3 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris highlight
      ctx.fillStyle = "rgba(231, 236, 255, 0.75)";
      ctx.beginPath();
      ctx.ellipse(-16 + pupilShift, eyeY - 3, 3, 3 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.ellipse(24 + pupilShift, eyeY - 3, 3, 3 * eyeOpen, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brows
      ctx.strokeStyle = "rgba(42, 27, 20, 0.9)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-34, 10);
      ctx.quadraticCurveTo(-22, 4, -10, 10);
      ctx.moveTo(10, 10);
      ctx.quadraticCurveTo(22, 4, 34, 10);
      ctx.stroke();

      // Nose
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = "rgba(18, 26, 51, 0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, 28);
      ctx.quadraticCurveTo(0, 36, 6, 40);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Mouth
      ctx.strokeStyle = "rgba(170, 80, 90, 0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, 52);
      ctx.quadraticCurveTo(0, 58, 10, 52);
      ctx.stroke();

      // Subtle face shading
      const shade = ctx.createRadialGradient(-18, 26, 10, -18, 26, 92);
      shade.addColorStop(0, "rgba(0, 0, 0, 0)");
      shade.addColorStop(1, "rgba(0, 0, 0, 0.12)");
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.ellipse(0, 18, 54, 60, 0, 0, Math.PI * 2);
      ctx.fill();

      // Directional highlight (top-left)
      const hi = ctx.createRadialGradient(lightX * 40, lightY * 40, 8, lightX * 20, lightY * 20, 90);
      hi.addColorStop(0, "rgba(255, 255, 255, 0.22)");
      hi.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.ellipse(0, 18, 54, 60, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Outline
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = "rgba(231, 236, 255, 0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-92, -250, 184, 360, 28);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.restore();
    }
  }

  function main() {
    const canvas = document.getElementById("game");
    const hud = document.getElementById("hud");
    if (!(canvas instanceof HTMLCanvasElement)) return;
    if (!(hud instanceof HTMLElement)) return;

    const game = new Game(canvas, hud);
    game.attach();
    game.start();

    const portraitCanvas = document.getElementById("portrait");
    if (portraitCanvas instanceof HTMLCanvasElement) {
      const portrait = new Portrait(portraitCanvas);
      portrait.start();
    }
  }

  window.addEventListener("load", main);
})();
