let gameId = null;
let maxHp = null;
let maxYou = null;
let lastEventSig = null;
let animChain = Promise.resolve();

const el = (id) => document.getElementById(id);

function setError(text) {
  el("error").textContent = text || "";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setBusy(isBusy) {
  const actions = el("actions");
  if (isBusy) {
    actions.classList.add("is-busy");
  } else {
    actions.classList.remove("is-busy");
  }
}

function setHpBar(fillEl, hp, hpMax) {
  const clampedMax = Math.max(1, hpMax);
  const pct = Math.max(0, Math.min(100, (hp / clampedMax) * 100));
  fillEl.style.width = `${pct.toFixed(1)}%`;
}

function flash(elm) {
  elm.classList.remove("flash");
  void elm.offsetWidth;
  elm.classList.add("flash");
}

function eventSignature(ev) {
  return [
    ev.turn_index,
    ev.attacker_name,
    ev.defender_name,
    ev.bullet_type,
    ev.defender_dodged ? "1" : "0",
    ev.hit ? "1" : "0",
    ev.defender_hp_after,
    ev.defender_dodges_left_after,
  ].join("|");
}

function setPips(containerId, filledCount, totalCount) {
  const container = el(containerId);
  container.innerHTML = "";

  const total = Math.max(0, Math.min(12, totalCount));
  const filled = Math.max(0, Math.min(total, filledCount));
  for (let i = 0; i < total; i += 1) {
    const pip = document.createElement("span");
    pip.className = i < filled ? "pip filled" : "pip";
    container.appendChild(pip);
  }
}

async function playTurnAnimation(state, ev) {
  const youName = state.you.name;
  const stageYou = el("stageYou");
  const stageOpp = el("stageOpp");
  const projectile = el("stageProjectile");
  const fx = el("stageFx");

  stageYou.classList.remove("hit", "dodge");
  stageOpp.classList.remove("hit", "dodge");
  projectile.classList.remove("fly-ltr", "fly-rtl");
  fx.classList.remove("show", "hit", "dodged", "miss");
  fx.textContent = "";

  void projectile.offsetWidth;

  const attackerIsYou = ev.attacker_name === youName;
  projectile.classList.add(attackerIsYou ? "fly-ltr" : "fly-rtl");

  await sleep(380);

  const defenderEl = attackerIsYou ? stageOpp : stageYou;
  if (ev.defender_dodged) {
    defenderEl.classList.add("dodge");
    fx.classList.add("dodged");
    fx.textContent = "DODGED";
  } else if (ev.hit) {
    defenderEl.classList.add("hit");
    fx.classList.add("hit");
    fx.textContent = "HIT";
  } else {
    fx.classList.add("miss");
    fx.textContent = "MISS";
  }

  fx.classList.add("show");
  await sleep(520);
  fx.classList.remove("show");
}

function renderState(state) {
  el("gameMeta").textContent = gameId ? `game_id=${gameId}` : "";
  el("message").textContent = state.message;
  el("phaseMeta").textContent = `phase=${state.phase}`;

  const lines = state.events.map((ev) => {
    const outcome = ev.defender_dodged ? "DODGED" : ev.hit ? "HIT" : "MISS";
    return `T${ev.turn_index} ${ev.attacker_name} fired ${ev.bullet_type} -> ${outcome} | ${ev.defender_name} HP=${ev.defender_hp_after} (dodges=${ev.defender_dodges_left_after})`;
  });
  el("events").textContent = lines.join("\n");

  el("stageYouName").textContent = state.you.name;
  el("stageOppName").textContent = state.opponent.name;

  if (maxHp === null) {
    maxHp = { you: state.you.hp, opponent: state.opponent.hp };
  }
  if (maxYou === null) {
    maxYou = {
      dodges: state.you.dodges_left,
      live: state.you.live_bullets,
      blank: state.you.blank_bullets,
    };
  }

  setHpBar(el("stageYouHp"), state.you.hp, maxHp.you);
  setHpBar(el("stageOppHp"), state.opponent.hp, maxHp.opponent);
  el("stageYouStats").textContent = `HP ${state.you.hp}/${maxHp.you}  dodges ${state.you.dodges_left}`;
  el("stageOppStats").textContent = `HP ${state.opponent.hp}/${maxHp.opponent}  dodges ${state.opponent.dodges_left}`;

  el("youHp").textContent = `${state.you.hp}/${maxHp.you}`;
  el("youDodges").textContent = `${state.you.dodges_left}/${maxYou.dodges}`;
  el("youLive").textContent = `${state.you.live_bullets}/${maxYou.live}`;
  el("youBlank").textContent = `${state.you.blank_bullets}/${maxYou.blank}`;
  setPips("youDodgesPips", state.you.dodges_left, maxYou.dodges);
  setPips("youLivePips", state.you.live_bullets, maxYou.live);
  setPips("youBlankPips", state.you.blank_bullets, maxYou.blank);

  el("oppHp").textContent = `${state.opponent.hp}/${maxHp.opponent}`;
  el("oppDodges").textContent = String(state.opponent.dodges_left);
  el("oppAmmo").textContent = String(state.opponent.total_bullets);

  const lastEvent = state.events.length ? state.events[state.events.length - 1] : null;
  if (lastEvent) {
    const sig = eventSignature(lastEvent);
    if (sig !== lastEventSig) {
      lastEventSig = sig;
      animChain = animChain.then(() => playTurnAnimation(state, lastEvent));
    }
  }

  const youName = state.you.name;
  let youLast = "—";
  if (lastEvent) {
    const outcome = lastEvent.defender_dodged ? "DODGED" : lastEvent.hit ? "HIT" : "MISS";
    if (lastEvent.attacker_name === youName) {
      youLast = `fired ${lastEvent.bullet_type} -> ${outcome}`;
    } else if (lastEvent.defender_name === youName) {
      youLast = lastEvent.defender_dodged ? "dodged" : `got shot -> ${outcome}`;
    }
  }
  el("youLast").textContent = youLast;
  flash(el("youHp"));
  flash(el("youDodges"));
  flash(el("youLive"));
  flash(el("youBlank"));

  const actions = el("actions");
  actions.innerHTML = "";

  if (state.phase === "awaiting_rps") {
    ["rock", "paper", "scissors"].forEach((choice) => {
      const btn = document.createElement("button");
      btn.className = "btn btn-primary";
      btn.textContent = choice;
      btn.onclick = async () => {
        await postRps(choice);
      };
      actions.appendChild(btn);
    });
    return;
  }

  if (state.phase === "awaiting_human_bullet") {
    const liveBtn = document.createElement("button");
    liveBtn.className = "btn btn-primary";
    liveBtn.textContent = "live";
    liveBtn.disabled = state.you.live_bullets <= 0;
    liveBtn.onclick = async () => {
      await postAction({ bullet_type: "live" });
    };

    const blankBtn = document.createElement("button");
    blankBtn.className = "btn";
    blankBtn.textContent = "blank";
    blankBtn.disabled = state.you.blank_bullets <= 0;
    blankBtn.onclick = async () => {
      await postAction({ bullet_type: "blank" });
    };

    actions.appendChild(liveBtn);
    actions.appendChild(blankBtn);
    return;
  }

  if (state.phase === "awaiting_human_dodge") {
    const dodgeBtn = document.createElement("button");
    dodgeBtn.className = "btn btn-primary";
    dodgeBtn.textContent = "dodge";
    dodgeBtn.disabled = state.you.dodges_left <= 0;
    dodgeBtn.onclick = async () => {
      await postAction({ dodge: true });
    };

    const noBtn = document.createElement("button");
    noBtn.className = "btn";
    noBtn.textContent = "no dodge";
    noBtn.onclick = async () => {
      await postAction({ dodge: false });
    };

    actions.appendChild(dodgeBtn);
    actions.appendChild(noBtn);
    return;
  }

  if (state.phase === "finished") {
    const btn = document.createElement("button");
    btn.className = "btn btn-danger";
    btn.textContent = "New Game";
    btn.onclick = async () => {
      await newGame();
    };
    actions.appendChild(btn);

    if (state.winner) {
      el("message").textContent = `Winner: ${state.winner}`;
    } else {
      el("message").textContent = "Draw.";
    }
  }
}

async function apiFetch(path, options) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    const detail = data.detail ? JSON.stringify(data.detail) : res.statusText;
    throw new Error(detail);
  }
  return data;
}

async function newGame() {
  setError("");
  setBusy(true);
  try {
    const data = await apiFetch("/api/game/new", { method: "POST", body: "{}" });
    gameId = data.game_id;
    maxHp = { you: data.state.you.hp, opponent: data.state.opponent.hp };
    maxYou = {
      dodges: data.state.you.dodges_left,
      live: data.state.you.live_bullets,
      blank: data.state.you.blank_bullets,
    };
    lastEventSig = null;
    animChain = Promise.resolve();
    renderState(data.state);
    await animChain;
  } finally {
    setBusy(false);
  }
}

async function postRps(choice) {
  setError("");
  setBusy(true);
  try {
    const state = await apiFetch(`/api/game/${gameId}/rps`, {
      method: "POST",
      body: JSON.stringify({ choice }),
    });
    renderState(state);
    await animChain;
  } catch (e) {
    setError(e.message);
  } finally {
    setBusy(false);
  }
}

async function postAction(payload) {
  setError("");
  setBusy(true);
  try {
    const state = await apiFetch(`/api/game/${gameId}/action`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    renderState(state);
    await animChain;
  } catch (e) {
    setError(e.message);
  } finally {
    setBusy(false);
  }
}

el("btnNew").onclick = async () => {
  await newGame();
};

newGame().catch((e) => setError(e.message));
