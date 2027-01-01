let gameId = null;
let currentState = null;
let selectedShot = null;
let busy = false;
let lastEventSig = null;
let lastLogSig = null;
let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const el = (id) => document.getElementById(id);
const bulletLabel = (type) => type === "live" ? "实弹" : "空包弹";
const displayName = (name) => name === "You" ? "你" : name === "AI" ? "无名枪手" : name;

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.appendChild(use);
  return svg;
}

function setConnection(status) {
  el("connectionStatus").dataset.status = status;
  el("connectionText").textContent = {
    ready: "本地 AI 就绪", loading: "正在连接游戏服务", failed: "游戏服务连接失败",
  }[status];
}

function setBusy(value) {
  busy = value;
  el("game").setAttribute("aria-busy", String(value));
  el("btnNew").disabled = value;
  renderControls();
}

function eventSignature(event) {
  return `${event.turn_index}|${event.attacker_name}|${event.bullet_type}|${event.defender_dodged}|${event.hit}`;
}

function describePhase(state) {
  switch (state.phase) {
    case "awaiting_rps":
      return ["✦", "命运由你出手", "谁先扣动扳机", "以猜拳决定先手。平局时，再来一次。", "决定先手"];
    case "awaiting_human_bullet":
      return ["⌖", "轮到你进攻", "把选择藏进枪膛", "选择一发弹药，再确认射击。别让对手看穿你的意图。", "等待你的射击"];
    case "awaiting_human_dodge":
      return ["?", "轮到你防守", "未知弹药", "对手已经选弹。消耗一次闪避，还是相信自己的判断？", "已选弹 · 等待防守"];
    case "finished": {
      const won = state.winner === state.you.name;
      return ["✦", "尘埃落定", state.winner ? won ? "最后站着的是你" : "这次，对手更快一步" : "弹尽，风未停", state.winner ? "这一场决斗结束了。下一次，换一种打法。" : "双方弹药耗尽，本局平局。", "对决结束"];
    }
    default:
      return ["✦", "落日镇", "等待回合", "正在等待游戏状态。", "等待中"];
  }
}

function renderState(state) {
  currentState = state;
  const [mark, phase, title, hint, opponentStatus] = describePhase(state);
  el("phaseMark").textContent = mark;
  el("phaseMeta").textContent = phase;
  el("message").textContent = title;
  el("turnHint").textContent = hint;
  el("opponentPhase").textContent = opponentStatus;
  el("roundMeta").textContent = state.phase === "awaiting_rps" ? "序章 · 决定先手" : `第 ${String(state.turn_index).padStart(2, "0")} 回合 · ${state.phase === "finished" ? "终局" : "落日对峙"}`;
  el("stageYouName").textContent = displayName(state.you.name);
  el("stageOppName").textContent = displayName(state.opponent.name);
  el("youHp").textContent = `${state.you.hp}/3`;
  el("youDodges").textContent = `${state.you.dodges_left}/3`;
  el("oppHp").textContent = `${state.opponent.hp}/3`;
  el("oppDodges").textContent = `${state.opponent.dodges_left}/3`;
  el("youStreak").textContent = `连闪 ${state.you.dodge_streak}/2`;
  el("oppStreak").textContent = `连闪 ${state.opponent.dodge_streak}/2`;
  el("oppLive").textContent = state.opponent.live_bullets;
  el("oppBlank").textContent = state.opponent.blank_bullets;
  // Only use the opponent's masked public hand, never the player's private hand.
  el("oppHidden").textContent = state.opponent.hidden_bullets.length;
  el("oppHidden").setAttribute("aria-label", `${state.opponent.hidden_bullets.length}发未知底牌弹`);
  renderLog(state);
  renderControls();
}

function addLogLine(container, turn, parts, className = "") {
  const row = document.createElement("div");
  row.className = `log-entry ${className}`;
  const number = document.createElement("span");
  number.className = "log-turn";
  number.textContent = `T${String(turn).padStart(2, "0")}`;
  const body = document.createElement("div");
  parts.forEach((part) => {
    const span = document.createElement(part.actor ? "strong" : "span");
    span.textContent = part.text;
    if (part.className) span.className = part.className;
    body.appendChild(span);
  });
  row.append(number, body);
  container.appendChild(row);
}

function renderLog(state) {
  const signature = `${state.phase}|${state.turn_index}|${state.phase === "awaiting_rps" ? state.message : ""}|${state.events.map(eventSignature).join(";")}`;
  if (signature === lastLogSig) return;
  lastLogSig = signature;
  const log = el("events");
  log.replaceChildren();
  for (const event of state.events) {
    const attacker = displayName(event.attacker_name);
    const defender = displayName(event.defender_name);
    const enemy = event.attacker_name !== state.you.name;
    addLogLine(log, event.turn_index, [
      { text: attacker, actor: true, className: enemy ? "enemy" : "" },
      { text: ` 打出${bulletLabel(event.bullet_type)}。`, className: event.bullet_type === "live" ? "live" : "blank" },
      { text: `${defender}${event.defender_dodged ? event.bullet_type === "live" ? "闪避成功" : "闪避空包，无奖励" : event.hit ? "硬接命中，体力 −1" : "硬接空包，未受伤"}。` },
      ...(event.hidden_bullet_awarded ? [{ text: " 获得底牌弹 +1。", className: "reward" }] : []),
      ...(event.dodge_bonus ? [{ text: " 连闪达成，闪避 +1。", className: "bonus" }] : []),
    ]);
  }
  if (state.phase === "awaiting_rps") {
    const empty = document.createElement("p");
    empty.className = "log-empty";
    // The server's RPS message also contains the actual result when there is a tie.
    empty.textContent = state.message.includes("Tie.") ? "猜拳平局。双方重新出拳。" : "风吹过空荡的街道。决斗尚未开始。";
    log.appendChild(empty);
  } else if (state.phase === "finished") {
    addLogLine(log, state.turn_index, [{ text: state.winner ? `${displayName(state.winner)}获胜，对决结束。` : "双方弹药耗尽，本局平局。" }], "turn-entry");
  } else if (state.attacker_name) {
    addLogLine(log, state.turn_index, [{ text: `轮到${displayName(state.attacker_name)}进攻。` }], "turn-entry");
  }
  log.scrollTop = log.scrollHeight;
}

function makeSceneButton(label, hint, symbol, className, action, disabled = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `scene-button ${className}`;
  const title = document.createElement("strong");
  title.textContent = label;
  const detail = document.createElement("small");
  detail.textContent = hint;
  button.append(icon(symbol), title, detail);
  button.disabled = busy || disabled;
  button.onclick = action;
  return button;
}

function shotAvailable(shot, state) {
  if (!shot || state.phase !== "awaiting_human_bullet") return false;
  if (shot.bullet_type === "hidden") return shot.hidden_index >= 0 && shot.hidden_index < state.you.hidden_bullets.length;
  return shot.bullet_type === "live" ? state.you.live_bullets > 0 : state.you.blank_bullets > 0;
}

function selectShot(shot) {
  if (busy || !currentState || !shotAvailable(shot, currentState)) return;
  selectedShot = shot;
  renderControls();
  const selected = shot.bullet_type === "hidden"
    ? el("youHidden").querySelector(`[data-hidden-index="${shot.hidden_index}"]`)
    : el("ammoCards").querySelector(`[data-bullet-type="${shot.bullet_type}"]`);
  selected?.focus({ preventScroll: true });
}

function renderControls() {
  const state = currentState;
  const actions = el("actions");
  actions.replaceChildren();
  const cards = el("ammoCards");
  cards.replaceChildren();
  el("youHidden").replaceChildren();
  if (!state) {
    el("confirmShot").disabled = true;
    return;
  }
  if (selectedShot && !shotAvailable(selectedShot, state)) selectedShot = null;
  const attacking = state.phase === "awaiting_human_bullet";
  const definitions = [
    ["live", "实弹", state.you.live_bullets, "bullet", "live"],
    ["blank", "空包弹", state.you.blank_bullets, "bullet", "blank"],
    ["hidden", "底牌弹", state.you.hidden_bullets.length, "hidden", "hidden-ammo"],
  ];
  for (const [type, label, count, symbol, color] of definitions) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `ammo-card ${color}${count ? "" : " empty"}`;
    button.dataset.bulletType = type;
    button.setAttribute("aria-pressed", String(selectedShot?.bullet_type === type));
    button.setAttribute("aria-label", `${label}，剩余${count}发`);
    button.disabled = busy || !attacking || count === 0;
    const name = document.createElement("span");
    name.className = "ammo-label";
    name.textContent = label;
    const quantity = document.createElement("span");
    quantity.className = "ammo-count";
    quantity.textContent = `× ${count}`;
    button.append(icon(symbol), name, quantity);
    button.onclick = () => selectShot(type === "hidden" ? { bullet_type: type, hidden_index: 0 } : { bullet_type: type });
    cards.appendChild(button);
  }
  state.you.hidden_bullets.forEach((type, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hidden-card";
    button.dataset.hiddenIndex = index;
    button.textContent = `底牌 ${index + 1} · ${bulletLabel(type)}`;
    button.disabled = busy || !attacking;
    button.setAttribute("aria-pressed", String(selectedShot?.bullet_type === "hidden" && selectedShot.hidden_index === index));
    button.onclick = () => selectShot({ bullet_type: "hidden", hidden_index: index });
    el("youHidden").appendChild(button);
  });
  el("confirmShot").disabled = busy || !shotAvailable(selectedShot, state);
  el("selectionHint").textContent = attacking ? "选择一发，藏好意图" : "弹药仅在进攻时可选";
  el("fireHint").textContent = selectedShot ? selectedShot.bullet_type === "hidden" ? `已选底牌 ${selectedShot.hidden_index + 1} · ${bulletLabel(state.you.hidden_bullets[selectedShot.hidden_index])}` : `已选${bulletLabel(selectedShot.bullet_type)}` : attacking ? "先选择一发弹药" : "轮到进攻时选择弹药";
  if (state.phase === "awaiting_rps") {
    for (const [choice, label] of [["rock", "石头"], ["paper", "布"], ["scissors", "剪刀"]]) {
      const button = makeSceneButton(label, "争夺先手", "target", "rps-choice", () => postRps(choice));
      button.dataset.rps = choice;
      actions.appendChild(button);
    }
  } else if (state.phase === "awaiting_human_dodge") {
    actions.append(
      makeSceneButton("闪避", state.you.dodges_left ? "消耗 1 次闪避" : "闪避已耗尽", "shield", "dodge-choice", () => postAction({ dodge: true }), state.you.dodges_left <= 0),
      makeSceneButton("硬接", "承担可能的伤害", "target", "take-choice", () => postAction({ dodge: false })),
    );
  } else if (state.phase === "finished") {
    actions.appendChild(makeSceneButton("再来一局", "重新踏入落日镇", "target", "", newGame));
  }
}

async function playTurnAnimation(state, event) {
  const defender = el(event.defender_name === state.you.name ? "stageYou" : "stageOpp");
  const fx = el("stageFx");
  const projectile = el("stageProjectile");
  const outcome = event.defender_dodged ? event.bullet_type === "live" ? "闪避成功 · 底牌弹 +1" : "空包弹 · 消耗一次闪避" : event.hit ? "命中 · 体力 −1" : "空包弹 · 安然无恙";
  fx.textContent = `${outcome}${event.dodge_bonus ? " · 闪避 +1" : ""}`;
  fx.className = `scene-feedback show ${event.hit ? "hit" : event.defender_dodged ? "dodged" : ""}`;
  if (!reducedMotion) {
    projectile.className = `projectile ${event.attacker_name === state.you.name ? "from-you" : "from-opponent"}`;
    defender.classList.add(event.hit ? "hit" : event.defender_dodged ? "dodged" : "resolved");
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  defender.classList.remove("hit", "dodged", "resolved");
  projectile.className = "projectile";
  // Feedback remains until the next actual action; it is not a second result.
}

async function apiFetch(path, payload) {
  const response = await fetch(path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  if (!response.ok) {
    if (response.status >= 500) setConnection("failed");
    throw new Error(`操作未完成（${response.status}）。请检查当前回合后重试。`);
  }
  const state = await response.json();
  setConnection("ready");
  return state;
}

async function runRequest(path, payload, isNewGame = false) {
  if (busy) return;
  el("error").textContent = "";
  setBusy(true);
  try {
    const result = await apiFetch(path, payload);
    const state = isNewGame ? result.state : result;
    if (isNewGame) {
      gameId = result.game_id;
      lastEventSig = null;
      lastLogSig = null;
    }
    selectedShot = null;
    el("stageFx").className = "scene-feedback";
    renderState(state);
    const event = state.events.at(-1);
    if (event && eventSignature(event) !== lastEventSig) {
      lastEventSig = eventSignature(event);
      await playTurnAnimation(state, event);
    }
  } catch (error) {
    if (error instanceof TypeError) setConnection("failed");
    el("error").textContent = error instanceof TypeError ? "无法连接游戏服务，请确认服务已启动后重试。" : error.message;
  } finally {
    setBusy(false);
  }
}

function newGame() { return runRequest("/api/game/new", {}, true); }
function postRps(choice) { return runRequest(`/api/game/${gameId}/rps`, { choice }); }
function postAction(payload) { return runRequest(`/api/game/${gameId}/action`, payload); }

el("confirmShot").onclick = () => {
  if (busy || !currentState || !shotAvailable(selectedShot, currentState)) return;
  return postAction({ ...selectedShot });
};
el("btnNew").onclick = newGame;
el("settingsButton").onclick = () => el("settingsDialog").showModal();
el("reduceMotion").checked = reducedMotion;
el("reduceMotion").onchange = (event) => {
  reducedMotion = event.target.checked;
  document.documentElement.classList.toggle("reduced-motion", reducedMotion);
};
newGame();
