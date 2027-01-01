"use strict";

window.createPortRadio = function createPortRadio(state, mission, player, subtitle) {
  const location = document.getElementById("port-coordinates");
  const channels = {
    "02": ["02 · Stack", "#63f3ce"], "03": ["03 · Heap", "#81baff"],
    raven: ["01 · Pointer", "#8ee9da"], command: ["OOM 指挥部", "#eaf2ff"], intel: ["情报中心", "#66dafa"], supply: ["后勤支援", "#78ecc1"],
    alert: ["警戒通报", "#ffbc67"], urgent: ["紧急通讯", "#ff807b"], flight: ["直升机", "#96baff"], road: ["接应车组", "#72dbff"],
  };
  let count = 0, level = 0, phase, warning, ended = false, started = false, lastPosition, options;
  const entries = [];
  const digits = n => String(Math.floor(n)).padStart(2, "0");
  const coords = p => "X " + String(Math.round(p.x)).padStart(4, "0") + "   Y " + String(Math.round(p.y)).padStart(4, "0");
  function send(channel, message, speaker) {
    const time = digits(state.time / 60) + ":" + digits(state.time % 60);
    const entry = {time, channel, message};
    entries.push(entry);
    subtitle?.(entry, channels[channel], speaker);
  }
  function update(introducing, alert) {
    const text = coords(player);
    if (lastPosition !== text) location.textContent = lastPosition = text;
    if (introducing) return;
    if (!started) {
      started = true;
      send("command", mission.vipActive ? "伞降完成，小队集结。击毙 VIP 后可从机场或公路桥撤离。两处均被毁时改用雪橇。" : mission.villa ? "已抵达山区别墅。注意巡逻守卫，F2 查看全地图。" : "已抵达目标区域。回收 " + mission.safes.length + " 份文件后返回停机坪。");
    }
    if (count !== mission.collected) {
      count = mission.collected;
      send("command", "文件已回收  " + count + " / " + mission.safes.length);
    }
    if (level !== alert) {
      level = alert;
      if (mission.villa || level < 4) send("alert", "区域警戒等级调整为 Lv." + level);
    }
    const ex = mission.extract;
    if (!ex && mission.villa) phase = undefined;
    if (ex && (ex.phase !== phase || (ex.phase==="return" && options!==mission.pickups))) {
      phase = ex.phase;
      if (phase === "return" && mission.villa) {
        const sites=mission.pickups.map(p=>(p.road?"公路桥北侧 ":"机场 ")+p.id+"（"+coords(p)+"）");
        send("command", (options?"接应点更新。":"确认 VIP 已击毙。")+sites.join(" 或 ")+"，清场后进圈按 E 呼叫。");
        options=mission.pickups;
      }
      else if (phase === "return") send("urgent", "敌军全面围攻！返回绿色停机坪，按 E 呼叫直升机。");
      if (phase === "hold") send(ex.road?"road":"flight", "收到呼叫，预计 " + Math.ceil(ex.holdSeconds) + " 秒后抵达。可离圈机动。");
      if (phase === "orbit") send("urgent", ex.road?"接应车暂停进场，清除公路附近的敌人！":"降落区出现敌人，直升机在外围等待。清场后继续降落。");
      if (phase === "approach") send(ex.road?"road":"flight", ex.road?"接应车正在驶入，准备上车。":"已抵达，正在降落。准备登机。");
      if (phase === "landed" && !state.win) send(ex.road?"road":"flight", ex.road?"车辆就位，进入蓝圈上车！":"已降落，立即进入绿圈登机！");
    }
    if (ex?.active && !state.gameOver && ex.tLeft <= 30) {
      const seconds = Math.ceil(ex.tLeft);
      if (seconds !== warning && [30, 10, 5].includes(seconds)) {
        warning = seconds;
        send("urgent", "撤离窗口剩余 " + seconds + " 秒。");
      }
    }
    if (state.gameOver && !ended) {
      ended = true;
      send(state.win ? (ex?.sled?"raven":ex?.road?"road":"flight") : "urgent", (state.win ? "撤离成功。" : "行动失败。") + "按 Enter 重新开始。");
    }
  }
  return { send, update, coords, entries, channels };
};

// Independent seeded placement. Each new point has a swept connection to a reachable aisle.
window.portSupplySites = function portSupplySites(world, random, open) {
  const inside = (p, b, pad = 0) => p.x > b.x - pad && p.x < b.x + b.w + pad &&
    p.y > b.y - pad && p.y < b.y + b.h + pad;
  const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const lanes = world.grounds.filter(b => b.kind.startsWith("lane_"));
  const rooms = world.buildings || [];
  const sites = [], armory = [];
  const free = p => p.x > 25 && p.y > (world.harbor?.shore ?? 0) + 25 && p.x < 1975 && p.y < 1975 &&
    !lanes.some(b => inside(p, b, -9)) && !world.covers.some(b => inside(p, b, 12)) &&
    !world.safes.some(s => distance(p, s) < 64 || (s.card && distance(p, s.card) <= 36));
  const depots = rooms.filter(b => b.type === "warehouse").map(room => ({ room, key: random() }));
  const home = world.playerSpawn;
  for (const { room } of depots.sort((a, b) => a.key - b.key)) {
    const center = room.waypoints[0];
    const aisle = { x: home.x, y: center.y };
    if (!open(home.x, home.y, aisle) || !open(aisle.x, aisle.y, center)) continue;
    const points = [];
    for (const sign of [-1, 1]) {
      for (const u of [85, 119, 51, 17]) {
        const p = { x: center.x + sign * (u + random() * 4), y: center.y + (random() < .5 ? -1 : 1) * 6 };
        if (free(p) && open(center.x, center.y, p)) points.push({ ...p, aisle: center });
      }
    }
    if (points.length >= 4) {
      armory.push(...points);
      break;
    }
  }
  for (const anchor of world.propPoints) {
    for (let i = 0; i < 10; i++) {
      const a = random() * 2 * Math.PI, d = 20 + random() * 72;
      const p = { x: Math.round(anchor.x + Math.cos(a) * d), y: Math.round(anchor.y + Math.sin(a) * d) };
      if (!free(p) || !open(anchor.x, anchor.y, p) || armory.some(q => distance(p, q) < 55)) continue;
      const nearby = [...world.covers, ...(world.brush || [])].some(b => inside(p, b, 34));
      sites.push({ ...p, aisle: anchor, outdoor: !rooms.some(b => inside(p, b, 16)), score: random() + (nearby ? 1 : 0) });
      if (nearby) break;
    }
  }
  sites.sort((a, b) => b.score - a.score);
  // Container-only layouts have no building. Cluster the stock beside one cargo aisle.
  if (!armory.length && sites.length) {
    const center = sites[0];
    const closest = sites.slice().sort((a, b) => distance(a, center) - distance(b, center));
    for (const p of closest) {
      if (armory.every(q => distance(q, p) >= 31)) armory.push(p);
      if (armory.length === 5) break;
    }
  }
  return { sites, armory, distance };
};
