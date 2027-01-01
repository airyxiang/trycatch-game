"use strict";

// Event and variant form a stable subtitle key. Keep variants append-only.
// These lines never enter the sound or enemy perception systems.
window.portSquadLines = {
  serious: ["伤得有点重，得找个掩体！", "我撑不了多久了，掩护我！"],
  medOrder: ["找安全的位置包扎。", "处理一下伤口。"],
  dressing: ["我包扎一下。", "正在处理伤口。"],
  needCover: ["掩护我，我得包扎！", "帮我盯着，我处理一下伤口。"],
  medCover: ["收到，我盯着。", "交给我。"],
  interrupted: ["先停一下，有危险！", "没包扎完，先躲开！"],
  treated: ["处理好了，可以继续。", "包扎完毕，继续行动。"],
  outOfKits: ["包扎好了，医疗包用完了。", "最后一个医疗包用掉了。"],
  leaderDown: ["Pointer 倒下了！", "队长中弹了，准备救援！"],
  allyDown: ["坚持住！", "能听见我吗？"],
  rescueOnWay: ["我去救人，掩护我！", "正在接近伤员。"],
  clearRescue: ["近处有敌人，先清掉！", "有人挡路，先压住他！"],
  smokeRescue: ["投烟！等烟起来再上。", "烟雾弹出手，准备救人！"],
  guardRescue: ["我来掩护！", "收到，我守着。"],
  rescueStart: ["坚持住，我来了。", "别动，我帮你止血。"],
  aidInterrupted: ["火力太猛，抢救中断！", "我中弹了，掩护我！"],
  backUp: ["我还能走，谢谢。", "我没事了，继续行动。"],
  move: ["向标记点推进。", "去指定位置，注意掩体。", "往那边走。"],
  hold: ["守住这里。", "坚守阵地，别追。", "留在这个位置。"],
  cover: ["掩护我！", "盯住这个方向。", "帮我看住这条线。"],
  focus: ["集中火力，打这个目标！", "优先解决这个人。", "一起打标记的目标！"],
  retreat: ["撤到标记点！", "向集结点后撤！"],
  bounds: ["交替掩护，撤到标记点！", "交替后撤，保持联络！"],
  fallingBack: ["收到，开始后撤。", "明白，撤到指定位置。"],
  rearGuard: ["我掩护，你先走！", "我来断后！"],
  swap: ["到位，换你走！", "我接替掩护，撤！"],
  waitLeader: ["Pointer，快跟上！", "Pointer，我们等你！"],
  brokenContact: ["暂时看不到他们了。", "脱离接触，继续撤。"],
  regrouped: ["撤退完成，重新集结。", "到齐了，跟我走。"],
  fallbackPost: ["到达撤退点，原地警戒。", "已撤到指定位置。"],
  follow: ["回我身边。", "跟我走。", "收拢队形。"],
  silent: ["保持静默。", "先别开火。"],
  free: ["自由开火！", "发现目标就打。"],
  return: ["遭到攻击再还手。", "等他们动手再打。"],
  ack02: ["明白。", "收到，马上行动。", "交给我。"],
  ack03: ["Heap 收到。", "指令收到。", "明白，正在执行。"],
  both: ["收到，一起行动。", "小队收到。"],
  moving: ["收到，正在推进。", "明白，这就过去。"],
  guarding: ["明白，我守着。", "收到，我留在这里。"],
  covering: ["收到，我掩护。", "明白，这边交给我。"],
  focusing: ["收到，集中火力。", "明白，优先处理。"],
  returning: ["收到，正在归队。", "马上跟上。"],
  arrived: ["已到指定位置。", "我就位了。", "到位，开始观察。"],
  held: ["已就位，警戒中。", "阵地就绪。", "我在阵地上。"],
  ready: ["掩护就位。", "我盯着这边。", "就位，随时掩护。"],
  joined: ["跟上了。", "已归队。"],
  blocked: ["路被堵住了，过不去。", "无法抵达，换个位置。"],
  lane: ["射界被挡住了。", "没法开火，前面有遮挡。"],
  shift: ["我换个射击角度。", "正在调整位置。"],
  lost: ["目标脱离视线。", "跟丢了，恢复原任务。"],
  cleared: ["指定目标已倒下。", "目标清除，恢复原任务。"],
  front: ["前面有人。", "注意，前方有敌人。", "发现目标，就在前方。"],
  left: ["左边有人。", "注意左侧。", "左侧发现敌人。"],
  right: ["右边有动静。", "注意右侧。", "右侧发现敌人。"],
  rear: ["小心身后！", "后面有人！", "注意后方！"],
  group: ["发现多名敌人。", "不止一个，注意隐蔽。"],
  alert: ["他们发现我们了！", "暴露了！", "敌人警觉了！"],
  firing02: ["我来对付他！", "交火了！", "开火！"],
  firing03: ["提供火力支援。", "我来掩护。", "正在支援。"],
  suppress: ["正在压制！", "我压住这个方向！"],
  hit02: ["打中了！", "他中弹了！", "命中！"],
  hit03: ["确认命中。", "目标中弹。"],
  kill02: ["干掉一个！", "倒了一个！", "解决一个！"],
  kill03: ["目标倒下。", "确认击倒。", "消灭一人。"],
  assist: ["漂亮！", "好枪法！", "看见了，打得好。"],
  reload: ["换弹！", "换弹匣，掩护我！", "我换个弹匣。"],
  low: ["弹药快没了。", "最后一个弹匣了。"],
  empty: ["我没子弹了！", "弹药耗尽！"],
  hurt02: ["我中弹了！", "该死，打到我了！"],
  hurt03: ["我受伤了。", "我这边挨了一枪。"],
  critical: ["Pointer，先处理伤口！", "Pointer，快找掩体！"],
  grenade: ["手雷，散开！", "小心手雷！", "躲开，手雷！"],
  down02: ["Stack，能听到吗？", "Stack 倒下了！"],
  down03: ["Heap！回答我！", "Heap 倒下了！"],
  start: ["Stack 就位，等你指示。", "装备就绪，听你指挥。"],
  card: ["门禁卡到手。", "找到门禁卡了。"],
  first: ["第一份文件到手。", "拿到第一份了。"],
  file: ["文件已回收。", "这份到手，继续。"],
  last: ["还差最后一份。", "就剩一份了。"],
  complete: ["文件齐了，准备撤离。", "全部到手，撤！"],
  rally: ["回停机坪，别掉队！", "去撤离点，快！"],
  wait: ["守住，等直升机。", "注意周围，等接应。"],
  inbound: ["接应到了！", "听到旋翼声了！"],
  board: ["登机，快！", "上飞机！"],
  meet: ["目标已清除，前往接应点！"],
  roadWait: ["车在路上，守住接应点。"],
  roadIn: ["接应车辆到了！"],
  roadBoard: ["快上车！"],
  sled: ["走坡口，用雪橇下山！"],
  sledWin: ["已滑出交火区。"],
  roadWin: ["全员上车，出发！"],
  win: ["全员撤出。", "人齐了，返航。"],
  loss: ["我们没能把所有人带回来。", "收到……有人没回来。"],
};

window.createSquadDialogue = function(state, mission, player, members, radio, voices) {
  const lines = window.portSquadLines;
  const queue = [], active = [], cooldown = new Map(), last = new Map();
  const cards = new Set(), commands = new Map();
  let started = false, collected = 0, phase, ended = false, next = 0;
  const alive = () => members.find(a => a.hp > 0);
  const alerts = [], chat = ["S05", "H05", "S06"];
  const combatSounds = new Set(["gun", "enemy_gun", "enemy_spot", "blast"]);
  let previousLevel = 0, quietSince = 0, turn = 0, replyAt = 0, speaking;

  function squadRadio(level, contact) {
    const now = state.time;
    if (level > previousLevel && alive()) alerts.push(level);
    previousLevel = level;
    const busy = level || contact || mission.extract || player.hp <= 0 || player.hitT > 0 ||
      members.some(a => a.hp <= 0 || a.target || a.awaitingJoin) ||
      state.sounds.some(s => combatSounds.has(s.kind));
    if (busy) {
      quietSince = now;
      if (turn) turn = chat.length;
    }
    if (speaking && (speaking.actor.hp <= 0 || (speaking.chat && busy))) {
      voices?.stopSquad(speaking.id);
      speaking.cancelled = true;
      speaking.until = now;
      speaking = null;
    }
    if (!alive()) {
      alerts.length = 0;
      return;
    }
    if (!alerts.length && (busy || turn === chat.length || now - quietSince < 45 ||
        now < replyAt || queue.length || (!turn && active.length))) return;

    // Wait for the radio slot before choosing a live speaker and showing the subtitle.
    const idle = !alerts.length;
    if (voices?.pendingRadio) return;
    const available = members.filter(a => a.hp > 0);
    const speaker = idle ? available.find(a => a.id === window.portVoiceLines[chat[turn]][1]) :
      available[Math.floor(Math.random() * available.length)];
    const id = idle ? chat[turn] : (speaker.id === "02" ? "S0" : "H0") + alerts[0];
    const duration = voices?.playSquad(id);
    if (duration === null) return;
    const [, channel, message] = window.portVoiceLines[id];
    speaking = { actor: speaker, id, channel, message, priority: 3, chat: idle, duration };
    queue.unshift(speaking);
    if (idle) {
      turn++;
      replyAt = now + (duration || 2 + message.length * .08) + .35;
    } else alerts.shift();
  }

  function say(actor, event, priority = 1, delay = 0, key = event, valid = null, prefix = "", suffix = "") {
    if (!actor || actor.hp <= 0 || ended || state.time < cooldown.get(key)) return;
    const pool = lines[event];
    let i = Math.floor(Math.random() * pool.length);
    if (last.get(event) === i) i = (i + 1) % pool.length;
    last.set(event, i);
    cooldown.set(key, state.time + delay);
    const channel = actor === player ? "raven" : actor.id;
    queue.push({ actor, channel, priority, valid, id: event + "." + i, message: prefix + pool[i] + suffix,
      expires: state.time + [1.6, 3, 6, 8][priority] });
    queue.sort((a,b) => b.priority - a.priority);
    if (queue.length > 12) queue.pop();
  }

  function command(a, order, rule) {
    commands.set(a, { kind: order?.kind, rally: order?.rally, rule });
  }

  function announce() {
    const batch = [...commands].filter(([a]) => a.hp > 0);
    commands.clear();
    if (!batch.length) return;
    const [, first] = batch[0];
    const together = batch.length === 2 && batch.every(([,v]) => v.kind === first.kind && v.rule === first.rule && v.rally === first.rally);
    const replies = { retreat:"fallingBack", move:"moving", hold:"guarding", cover:"covering", focus:"focusing", follow:"returning" };
    for (const [a, v] of together ? [batch[0]] : batch) {
      const serial = a.commandId;
      const valid = () => a.hp > 0 && a.commandId === serial;
      const suffix = v.kind && v.rule ? lines[v.rule][0] : "";
      say(player, together && v.kind === "retreat" ? "bounds" : v.kind || v.rule, 2, 0, "order", valid, together ? "全队，" : a.name + "，", suffix);
      say(a, together ? "both" : replies[v.kind] ?? "ack" + a.id, 2, 0, "reply", valid);
    }
  }

  function update(level = 0, contact = false) {
    if (ended) return;
    if (state.gameOver) {
      queue.length = 0;
      active.length = 0;
      if (state.win) say(player, members.every(a => a.hp > 0) ? (mission.extract?.sled ? "sledWin" : mission.extract?.road ? "roadWin" : "win") : "loss", 3);
      ended = true;
    } else {
      if (commands.size) announce();
      if (!started) {
        started = true;
        if (state.time < 1 && !queue.length && members[0].hp > 0) say(members[0], "start", 0);
      }
      for (const file of mission.safes) {
        if (file.card?.held && !cards.has(file)) {
          cards.add(file);
          say(player, "card", 2);
        }
      }
      if (collected !== mission.collected) {
        collected = mission.collected;
        const left = mission.safes.length - collected;
        say(player, !left ? "complete" : collected === 1 ? "first" : "file", 2);
        if (left === 1) say(alive(), "last", 2);
      }
      const current = mission.extract?.phase;
      if (current && phase !== current) {
        phase = current;
        const ex=mission.extract;
        const event = ex.sled ? "sled" : mission.villa && phase==="return" ? "meet" : ex.road ?
          {hold:"roadWait",approach:"roadIn",landed:"roadBoard"}[phase] :
          {return:"rally",hold:"wait",approach:"inbound",landed:"board"}[phase];
        if (event) say(phase === "landed" ? player : alive() ?? player, event, 2, 0, event,
          () => mission.extract===ex && ex.phase===current);
      }
    }
    if (!ended) squadRadio(level, contact);
    const now = state.time;
    for (let i = active.length - 1; i >= 0; i--) {
      if (active[i].until <= now || active[i].actor.hp <= 0) active.splice(i, 1);
    }
    while (queue.length) {
      const q = queue[0];
      if (q.expires < now || q.actor.hp <= 0 || (q.valid && !q.valid())) {
        queue.shift();
        continue;
      }
      if (!ended && q.priority < 3 && (now < next || (active.length === 2 && active[0].priority >= q.priority))) break;
      queue.shift();
      if (active.length === 2) active.shift();
      q.until = now + Math.max(q.duration || 0, Math.min(4, 2 + q.message.length * .08));
      active.push(q);
      radio.send(q.channel, q.message, q);
      next = now + 1.1;
      break;
    }
  }
  return { say, command, announce, update, active };
};
