"use strict";

// Lines with a channel are radio takes. Field calls are audible only, never AI sound events.
window.portVoiceLines = {
  R01: ["Pointer · 落地", "raven", "Pointer 已落地，开始行动。"],
  R04: ["Pointer · 受伤"],
  R06: ["Pointer · 求援", "raven", "毒蛇二号，你到底在哪？我正遭受猛烈攻击！"],
  S01: ["Stack · 警觉", "02", "有动静，他们起疑了。"],
  H01: ["Heap · 警觉", "03", "小心，敌人警觉了。"],
  S02: ["Stack · 搜索", "02", "他们开始搜查了，注意隐蔽。"],
  H02: ["Heap · 搜索", "03", "敌人在找我们，压低身子。"],
  S03: ["Stack · 高度警戒", "02", "他们动真格了，准备接敌！"],
  H03: ["Heap · 高度警戒", "03", "敌军进入高度警戒，保持队形！"],
  S04: ["Stack · 全面警报", "02", "该死，警报拉响了！"],
  H04: ["Heap · 全面警报", "03", "全区域警报，我们有麻烦了！"],
  S05: ["Stack · 休假", "02", "Heap，你说这次任务结束，咱们能休几天？"],
  H05: ["Heap · 回应", "03", "先活过今天。"],
  S06: ["Stack · 吐槽", "02", "……你这人真没劲。"],
  E01: ["敌军 · 调查"],
  E04: ["敌军 · 换弹"],
  E05: ["敌军 · 手雷警告"],
  C01: ["OOM 指挥部 · 简报", "command", "Pointer，这里是 OOM 指挥部。拿到文件后撤离。"],
  C05: ["OOM 指挥部 · 围攻", "command", "敌军正向你的位置集结。立即前往撤离点！"],
  C06: ["OOM 指挥部 · 完成", "command", "干得漂亮，Pointer。任务完成，带她回来。"],
  V03: ["飞行员 · 接应", "flight", "Pointer，这里是毒蛇二号。我们正在赶来，撑住。"],
  V05: ["飞行员 · 催促登机"],
  V06: ["飞行员 · 返航", "flight", "Pointer 已登机。我们正在返航。"],
};

window.createPortVoices = function(ctx, master, buffers, load, settings, clear) {
  const lines = window.portVoiceLines;
  const roles = { R: "ravenVolume", E: "soldierVolume", C: "commandVolume", V: "pilotVolume" };
  const ambience = ctx.createGain();
  ambience.connect(master);
  const ready = {}, failed = new Set();
  for (const id of Object.keys(lines)) {
    ready[id] = load(id, "/static/assets/topdown-v2/voices/" + id + ".mp3").catch(() => failed.add(id));
  }

  const tracks = new Map(), queue = [], once = new Set();
  let lastCall, lastHit, cooldown, previewToken = 0, ducked;
  function duck(value) {
    if (value === ducked) return;
    ducked = value;
    ambience.gain.setTargetAtTime(value, ctx.currentTime, value < 1 ? .04 : .18);
  }
  function stop(slot) {
    const track = tracks.get(slot);
    if (!track) return;
    tracks.delete(slot);
    track.source.stop();
  }
  function stopPreview() {
    previewToken++;
    stop("preview");
  }
  function reset() {
    stopPreview();
    for (const slot of tracks.keys()) stop(slot);
    queue.length = 0;
    once.clear();
    cooldown = new WeakMap();
    lastHit = lastCall = -Infinity;
    duck(1);
  }
  reset();

  function level(id, s) {
    return s.voicesEnabled ? s.voiceVolume * (s[roles[id[0]]] ?? 100) / 10000 : 0;
  }
  function position(track, player, s) {
    const { actor, gain, pan, filter, id } = track;
    let volume = level(id, s);
    if (actor) {
      const dx = actor.x - player.x, distance = Math.hypot(dx, actor.y - player.y);
      const range = id === "V05" ? 480 : s.voiceRange;
      const blocked = !clear(player, actor);
      volume *= Math.max(0, 1 - distance / range) * (blocked ? .52 : 1);
      filter.frequency.setTargetAtTime(blocked ? 1400 : 18000, ctx.currentTime, .025);
      if (pan) pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, dx / 220)), ctx.currentTime, .025);
    }
    gain.gain.setTargetAtTime(volume, ctx.currentTime, .015);
  }
  function play(slot, id, actor, player, offset = 0) {
    const buffer = buffers.get(id);
    if (!buffer || offset >= buffer.duration || ctx.state !== "running") return false;
    stop(slot);
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    const track = { id, source, gain, actor, start: ctx.currentTime - offset };
    source.buffer = buffer;
    let tail = source;
    if (actor) {
      track.filter = ctx.createBiquadFilter();
      track.filter.type = "lowpass";
      tail.connect(track.filter);
      tail = track.filter;
      if (ctx.createStereoPanner) {
        track.pan = ctx.createStereoPanner();
        tail.connect(track.pan);
        tail = track.pan;
      }
    }
    tail.connect(gain);
    gain.connect(master);
    gain.gain.value = 0;
    position(track, player, settings());
    tracks.set(slot, track);
    source.onended = () => {
      if (tracks.get(slot) === track) tracks.delete(slot);
    };
    source.start(0, offset);
    return true;
  }
  async function listen(id) {
    stopPreview();
    const token = previewToken;
    await Promise.all([ctx.resume(), ready[id]]);
    return token === previewToken && level(id, settings()) > 0 && play("preview", id);
  }
  function send(id) {
    if (once.has(id)) return;
    once.add(id);
    if (level(id, settings())) queue.push({ id });
  }
  // Squad calls can recur. The dialogue system owns their captions and waits for this slot.
  function playSquad(id) {
    if (!level(id, settings()) || failed.has(id) || !ready[id]) return 0;
    if (queue.length || tracks.has("radio") || !play("radio", id)) return null;
    duck(settings().voiceDuck / 100);
    return buffers.get(id).duration;
  }
  function stopSquad(id) {
    if (tracks.get("radio")?.id === id) stop("radio");
  }
  function hit(time, hpPercent, underFire) {
    const s = settings();
    if (underFire && !once.has("R06")) return send("R06");
    if (level("R04", s) && hpPercent <= s.voiceHealth && time - lastHit >= s.voiceHitDelay &&
        !tracks.get("radio")?.id.startsWith("R") && play("hurt", "R04")) lastHit = time;
  }
  function enemy(id, e, player, time) {
    const s = settings();
    const active = tracks.get("enemy")?.id;
    const interrupt = id === "E05" && (active === "E01" || active === "E04");
    const chance = { E01: s.voiceInvestigate, E04: s.voiceReload, E05: s.voiceGrenade }[id];
    if (!level(id, s) || Math.hypot(e.x - player.x, e.y - player.y) >= s.voiceRange ||
        (time - (cooldown.get(e) ?? -Infinity) < s.voiceEnemyDelay && !interrupt) ||
        (time - lastCall < s.voiceGlobalDelay && !interrupt) ||
        Math.random() * 100 >= chance) return;
    if (play("enemy", id, e, player)) {
      lastCall = time;
      cooldown.set(e, time);
    }
  }
  function sync(state, view, ex, player, radio, villaMode) {
    const s = settings();
    if (!state.focused || !s.voicesEnabled || !s.voiceVolume || (state.gameOver && !state.win)) {
      const current = tracks.get("radio");
      if (!state.focused && current && s.voicesEnabled && s.voiceVolume)
        queue.unshift({ id: current.id, offset: ctx.currentTime - current.start });
      for (const slot of tracks.keys()) if (slot !== "preview" || !s.voicesEnabled) stop(slot);
      if (!s.voicesEnabled || !s.voiceVolume || (state.gameOver && !state.win)) queue.length = 0;
      const preview = tracks.get("preview");
      if (preview) position(preview, player, s);
      duck(1);
      return;
    }
    if (ctx.state !== "running") return;
    if (state.win && !once.has("C06")) {
      for (const slot of tracks.keys()) stop(slot);
      queue.length = 0;
      if (!ex?.road && !ex?.sled) send("V06");
      send("C06");
    } else if (!state.gameOver) {
      if (!villaMode) send("C01");
      if (!view.introducing || (!villaMode && view.arrival?.walk === 1)) send("R01");
      if (ex && !villaMode) send("C05");
      if (ex?.phase === "landed" && !ex.road && !once.has("V05")) {
        if (!once.has("landed")) {
          once.add("landed");
          stopIfStale();
        }
        if (level("V05", s) && Math.hypot(player.x - ex.x, player.y - ex.y) < 480 &&
            state.enemies.some(e => e.hp > 0 && Math.hypot(e.x - ex.x, e.y - ex.y) < 320)) {
          if (play("pilot", "V05", ex, player)) once.add("V05");
        }
      }
    }
    for (const [slot, track] of tracks) {
      if (track.actor?.hp <= 0) stop(slot);
      else position(track, player, s);
    }
    while (!tracks.has("radio") && queue.length) {
      const { id, offset } = queue[0];
      if (!buffers.has(id) && !failed.has(id)) break;
      queue.shift();
      if (!level(id, s) || !play("radio", id, null, player, offset)) continue;
      if (id.startsWith("R")) stop("hurt");
      if (offset === undefined) radio.send(lines[id][1], lines[id][2]);
    }
    duck(tracks.has("radio") ? s.voiceDuck / 100 : 1);
  }
  function stopIfStale() {
    if (["R06", "V03"].includes(tracks.get("radio")?.id)) stop("radio");
    for (let i = queue.length - 1; i >= 0; i--)
      if (["R06", "V03"].includes(queue[i].id)) queue.splice(i, 1);
  }
  return { ambience, sync, reset, hit, enemy, send, playSquad, stopSquad, listen, stopPreview, cancelPickup:stopIfStale,
    get pendingRadio() { return queue.length > 0 || tracks.has("radio"); } };
};
