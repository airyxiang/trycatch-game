"use strict";

// Local perception still owns targeting. Global alert only changes search and reinforcement pressure.
window.createPortAlert = function createPortAlert(settings, state) {
  const villa = window.operationMap === "villa";
  const labels = ["巡逻", "警觉", "搜索", "高度警戒", villa ? "全面警报" : "全面围攻"];
  const colors = ["#80e0c1", "#f3d675", "#ffa34f", "#ff6955", "#ff475e"];
  const events = {
    server: ["alertServer", "警报"],
    gun: ["alertGun", "枪声"], blast: ["alertBlast", "爆炸"],
    safe_pickup: ["alertFile", "文件"], spot: ["alertSpot", "暴露"],
  };
  let score = 0, level = 0, quiet = 0, unseen = Infinity;
  let reason = "", notice = 0;
  let interval = settings.interval;

  function refresh() {
    if (!villa && level === 4) return;
    level = Math.min(villa ? 4 : 3, Math.floor(score / settings.alertStep));
    if (villa) return;
    const next = settings.interval * (1 - level * settings.alertFaster / 100);
    // Preserve the fraction of the pending reinforcement when crossing a threshold.
    if (next !== interval) state.spawnT *= next / interval;
    interval = next;
  }

  function configure(next) {
    settings = next;
    if (!villa && level === 4) return;
    if (!settings.alertEnabled) {
      score = quiet = notice = 0;
      unseen = Infinity;
    }
    refresh();
  }

  function signal(kind, scale = 1) {
    const event = events[kind];
    if (!event || !settings.alertEnabled || (!villa && level === 4)) return;
    const gain = settings[event[0]] * scale;
    if (!gain) return;
    score = Math.min(100, score + gain);
    quiet = 0;
    reason = event[1];
    notice = 1.4;
    refresh();
  }

  function tick(dt, seen) {
    if (!settings.alertEnabled || (!villa && level === 4)) return;
    notice = Math.max(0, notice - dt);
    if (seen) {
      // Multiple guards and brief flickers at a cover edge count as one contact.
      if (unseen >= settings.alertRearm) signal("spot");
      unseen = quiet = 0;
      score = Math.min(100, score + settings.alertContact * dt);
    } else {
      unseen += dt;
      quiet += dt;
      const elapsed = Math.min(dt, Math.max(0, quiet - settings.alertDelay));
      score = Math.max(0, score - settings.alertDecay * elapsed);
    }
    refresh();
  }

  function lockdown() {
    level = 4;
    score = 100;
    notice = 0;
  }

  function draw(c, width) {
    if (!settings.alertEnabled) return;
    const color = colors[level];
    const locked = !villa && level === 4;
    const w = locked ? 78 : 110;
    c.save();
    c.translate(width - w - 6, 6);
    c.fillStyle = "#06131ef0";
    c.fillRect(0, 0, w, locked ? 16 : 24);
    c.fillStyle = color;
    c.fillRect(0, 0, 2, locked ? 16 : 24);
    c.font = "bold 9px sans-serif";
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillText("Lv." + level + "  " + labels[level], 6, 9);
    if (!locked) {
      const status = notice > 0 ? reason : unseen === 0 ? "接触" :
        score && quiet > settings.alertDelay && settings.alertDecay ? "↓" : "";
      c.textAlign = "right";
      c.fillText(status + " " + Math.floor(score), w - 5, 9);
      c.fillStyle = "#34424c";
      c.fillRect(6, 16, 100, 4);
      c.fillStyle = color;
      c.fillRect(6, 16, score, 4);
      c.fillStyle = "#b1c1cf";
      for (let n = 1; n <= (villa ? 4 : 3); n++) c.fillRect(6 + settings.alertStep * n, 15, 1, 6);
    }
    c.restore();
  }

  return {
    configure, signal, tick, lockdown, draw,
    get score() { return score; },
    get level() { return level; },
    get interval() { return interval; },
    get limit() { return settings.limit ? settings.limit + level * settings.alertExtra : 0; },
    get searchTime() { return (!villa && level === 4) ? 0 : level * settings.alertSearch; },
  };
};
