const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");

class Element {
  constructor(tag = "div") {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.className = "";
    this.textContent = "";
    this.disabled = false;
    this.scrollHeight = 200;
    this.classList = {
      add: (...names) => { this.className += ` ${names.join(" ")}`; },
      remove: (...names) => { this.className = this.className.split(" ").filter(n => !names.includes(n)).join(" "); },
      toggle: (name, enabled) => enabled ? this.classList.add(name) : this.classList.remove(name),
    };
  }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...nodes) { this.children.push(...nodes); }
  appendChild(node) { this.children.push(node); return node; }
  replaceChildren(...nodes) { this.children = nodes; }
  focus() { this.focused = true; }
  showModal() { this.open = true; }
  querySelector(selector) {
    const match = selector.match(/data-(bullet-type|hidden-index)="([^"]+)"/);
    const key = match[1] === "bullet-type" ? "bulletType" : "hiddenIndex";
    return this.children.find(node => String(node.dataset[key]) === match[2]);
  }
}

function makeState(overrides = {}) {
  return {
    game_id: "test-game", phase: "awaiting_human_bullet", turn_index: 1,
    attacker_name: "You", winner: null, message: "Your turn",
    you: { name: "You", hp: 3, dodges_left: 3, live_bullets: 3, blank_bullets: 3, hidden_bullets: ["blank", "live"], dodge_streak: 0 },
    opponent: { name: "AI", hp: 3, dodges_left: 3, live_bullets: 3, blank_bullets: 3, hidden_bullets: ["?"], dodge_streak: 0 },
    events: [], ...overrides,
  };
}

async function boot(state = makeState()) {
  const nodes = new Map();
  const calls = [];
  let actionResult = { ...state, phase: "awaiting_human_dodge", turn_index: 2, attacker_name: "AI" };
  let pending = null;
  const context = vm.createContext({
    window: { matchMedia: () => ({ matches: true }) },
    document: {
      getElementById: (id) => {
        if (!nodes.has(id)) nodes.set(id, new Element());
        return nodes.get(id);
      },
      createElement: (tag) => new Element(tag),
      createElementNS: (_, tag) => new Element(tag),
      documentElement: new Element("html"),
    },
    fetch: async (path, options) => {
      calls.push({ path, payload: JSON.parse(options.body) });
      if (path === "/api/game/new") return { ok: true, json: async () => ({ game_id: state.game_id, state }) };
      if (pending) return pending;
      return { ok: true, json: async () => actionResult };
    },
    setTimeout, TypeError,
  });
  vm.runInContext(fs.readFileSync("webapp/static/app.js", "utf8"), context);
  await new Promise(resolve => setImmediate(resolve));
  return {
    nodes, calls, context, state,
    setPending: promise => { pending = promise; },
    setResult: value => { actionResult = value; },
    run: code => vm.runInContext(code, context),
    text: element => [element.textContent, ...element.children.map(child => [child.textContent, ...child.children.map(n => n.textContent)].join(""))].join(""),
  };
}

test("selection does not fire; confirmation sends the selected known bullet", async () => {
  const ui = await boot();
  assert.equal(ui.nodes.get("confirmShot").disabled, true);
  ui.nodes.get("ammoCards").children[1].onclick();
  assert.equal(ui.calls.length, 1);
  assert.equal(ui.nodes.get("confirmShot").disabled, false);
  assert.equal(ui.nodes.get("ammoCards").children[1].focused, true);
  await ui.nodes.get("confirmShot").onclick();
  assert.deepEqual(ui.calls[1].payload, { bullet_type: "blank" });
  assert.equal(ui.nodes.get("confirmShot").disabled, true);
});

test("hidden ammo selection sends its index and preserves the private hand", async () => {
  const ui = await boot();
  assert.equal(ui.nodes.get("oppHidden").textContent, 1);
  assert.equal(ui.nodes.get("youHidden").children[1].textContent, "底牌 2 · 实弹");
  ui.nodes.get("youHidden").children[1].onclick();
  await ui.nodes.get("confirmShot").onclick();
  assert.deepEqual(ui.calls[1].payload, { bullet_type: "hidden", hidden_index: 1 });
  assert.equal(ui.nodes.get("oppHidden").attributes["aria-label"], "1发未知底牌弹");
});

test("requests lock new-game, selection, and duplicate confirmation", async () => {
  const ui = await boot();
  let resolve;
  ui.setPending(new Promise(done => { resolve = done; }));
  ui.nodes.get("ammoCards").children[0].onclick();
  const first = ui.nodes.get("confirmShot").onclick();
  const second = ui.nodes.get("confirmShot").onclick();
  assert.equal(second, undefined);
  assert.equal(ui.calls.length, 2);
  assert.equal(ui.nodes.get("btnNew").disabled, true);
  assert.ok(ui.nodes.get("ammoCards").children.every(node => node.disabled));
  resolve({ ok: true, json: async () => makeState({ phase: "awaiting_human_dodge" }) });
  await first;
  assert.equal(ui.nodes.get("btnNew").disabled, false);
});

test("zero dodge cannot be selected and taking the shot sends dodge false", async () => {
  const state = makeState({ phase: "awaiting_human_dodge" });
  state.you.dodges_left = 0;
  const ui = await boot(state);
  assert.equal(ui.nodes.get("actions").children[0].disabled, true);
  assert.equal(ui.nodes.get("actions").children[1].disabled, false);
  await ui.nodes.get("actions").children[1].onclick();
  assert.deepEqual(ui.calls[1].payload, { dodge: false });
});

test("log rewards come from actual event fields and redraw on RPS ties", async () => {
  const state = makeState({ phase: "awaiting_rps", message: "Choose RPS" });
  const ui = await boot(state);
  ui.setResult({ ...state, message: "RPS: rock, rock. Tie. Choose again." });
  await ui.nodes.get("actions").children[0].onclick();
  assert.equal(ui.nodes.get("events").children[0].textContent, "猜拳平局。双方重新出拳。");
  const event = {
    turn_index: 1, attacker_name: "AI", defender_name: "You", bullet_type: "live",
    defender_dodged: true, hit: false, hidden_bullet_awarded: true, dodge_bonus: true,
  };
  ui.context.nextState = makeState({ events: [event], turn_index: 2 });
  ui.run("renderState(nextState)");
  const text = ui.nodes.get("events").children.map(ui.text).join("");
  assert.match(text, /底牌弹 \+1/);
  assert.match(text, /闪避 \+1/);
  assert.match(text, /轮到你进攻/);
  assert.equal(ui.nodes.get("events").scrollTop, 200);
});

test("network errors restore controls and expose the service failure", async () => {
  const ui = await boot();
  ui.setPending(Promise.reject(new TypeError("Network unavailable")));
  ui.nodes.get("ammoCards").children[0].onclick();
  await ui.nodes.get("confirmShot").onclick();
  assert.equal(ui.nodes.get("connectionStatus").dataset.status, "failed");
  assert.equal(ui.nodes.get("btnNew").disabled, false);
  assert.equal(ui.nodes.get("confirmShot").disabled, false);
  assert.match(ui.nodes.get("error").textContent, /无法连接游戏服务/);
});

test("finished state disables ammo and offers a real new game", async () => {
  const ui = await boot(makeState({ phase: "finished", winner: "You" }));
  assert.equal(ui.nodes.get("message").textContent, "最后站着的是你");
  assert.ok(ui.nodes.get("ammoCards").children.every(node => node.disabled));
  await ui.nodes.get("actions").children[0].onclick();
  assert.equal(ui.calls.at(-1).path, "/api/game/new");
});
