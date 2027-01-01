"use strict";

// Equipment has its own random stream. Assigning a gun must not advance the
// patrol, reinforcement or shot generators.
window.createPortArmory = function createPortArmory(random) {
  const guns = window.portWeaponCatalog;
  const parts = window.portAttachments;
  function equip(e, s) {
    const role = e.profile.role;
    if (role === "sniper" || e.duty?.kind === "vip") return;
    const escort = e.duty?.kind === "escort";
    const definition = role === "heavy" || random() < .5 ? guns.AKM : guns.MP5;
    const fitted = {};
    if (role === "heavy") fitted.Magazine = "MAG";
    const count = escort ? 4 : role === "heavy" ? 3 : role === "assault" ? 2 : random() < .45 ? 1 : 0;
    const candidates = definition.parts.filter(id => !fitted[parts[id].mount]);
    while (Object.keys(fitted).length < count && candidates.length) {
      const id = candidates.splice(Math.floor(random() * candidates.length), 1)[0];
      if (fitted[parts[id].mount]) continue;
      fitted[parts[id].mount] = id;
    }
    e.weapon = { definition, fitted };
    configure(e, s);
    window.prepareEnemyAmmo(e, s);
  }

  // Role settings describe a soldier firing a stock MP5. Scale them by the
  // equipped model, leaving movement, perception and offscreen suppression alone.
  function configure(e, s) {
    const gun = e.weapon;
    if (!gun) return;
    const { definition: def, fitted } = gun;
    const base = guns.MP5;
    const mode = def.modes.Auto;
    gun.rate = e.profile.rate * def.rate / base.rate;
    gun.damage = Math.max(1, Math.round(e.profile.damage * def.damage / base.damage));
    gun.spread = e.profile.spread * mode.hip / base.modes.Auto.hip;
    if (fitted.Side) gun.spread *= 1 - s.laserReduction / 100;
    if (fitted.Under) gun.spread *= 1 - s.gripSpread / 100;
    if (fitted.Sight) gun.spread *= 1 - s.opticFocus / 100;
    gun.bloom = mode.bloom * (fitted.Muzzle === "COMPENSATOR" ? 1 - s.compensatorReduction / 100 : 1);
    gun.limit = mode.limit;
    gun.silenced = fitted.Muzzle === "SUPPRESSOR";
    gun.muzzle = def.muzzle + (gun.silenced ? 5 : 0);
  }
  return { equip, configure };
};

// The press owns a single physical item until release. Moving closer to
// another drop never redirects an operation already in progress.
window.createPortLoot = function createPortLoot(kit, player, settings, clear, available) {
  let press = null;
  let selected = null;
  const distance = item => (item.x - player.x) ** 2 + (item.y - player.y) ** 2;
  const reachable = item => distance(item) <= settings().useRange ** 2 && clear(item.x, item.y);

  function nearby() {
    const items = kit.ground.filter(reachable).sort((a, b) => distance(a) - distance(b));
    if (!player.sneaking || !items.includes(selected)) selected = null;
    return items;
  }

  function resetSelection() {
    selected = null;
  }

  function cycle(direction) {
    if (!player.sneaking || press || !available()) return false;
    const items = nearby();
    if (items.length < 2) return false;
    const index = Math.max(0, items.indexOf(selected));
    selected = items[(index + direction + items.length) % items.length];
    return true;
  }

  function begin(start = performance.now()) {
    if (press) return true;
    const items = nearby();
    if (!items.length) return false;
    if (available()) {
      const item = selected ?? items[0];
      press = { item, start, age: 0, tap: settings().lootTap, hold: settings().lootHold };
    }
    return true;
  }

  function cancel() {
    press = null;
  }

  function tick(now = performance.now(), release = false) {
    if (!press) return;
    const { item, tap, hold } = press;
    if (!available() || !kit.ground.includes(item) || !reachable(item)) return cancel();
    // Keyboard and animation timestamps share the same monotonic clock.
    // A frame that started before keydown must not count toward the hold.
    press.age = Math.max(press.age, (now - press.start) / 1000);
    if (press.age >= hold - 1e-9) {
      kit.exchangeWeapon(item, player);
      cancel();
    } else if (release) {
      if (press.age <= tap + 1e-9 && item.part && kit.exchangePart(item.part)) {
        if (!kit.supplies.includes(item.part)) item.part = null;
      }
      cancel();
    }
  }

  function draw(c, cx, cy, w, h) {
    const holding = press && press.age > press.tap;
    if ((!player.sneaking && !holding) || !kit.ground.length || !available()) return;
    const items = nearby();
    const item = press?.item ?? selected ?? items[0];
    if (!item) return;
    const gun = window.portWeaponCatalog[item.id];
    const part = window.portAttachments[item.part?.kind];
    // Keep clear of the bottom-left radio captions and the pickup notices
    // that rise just above the operator.
    const x = Math.max(4, Math.min(w - 158, player.x - cx - 77));
    const py = player.y - cy;
    const above = py + 106 > h || (x < .42 * w && py + 106 > h * .73);
    const y = above ? Math.max(4, py - 124) : py + 36;
    const mint = "#82ffd1";
    c.save();
    c.strokeStyle = mint;
    c.lineWidth = 1;
    c.strokeRect(Math.round(item.x - cx) - 13.5, Math.round(item.y - cy) - 7.5, 27, 15);
    c.translate(Math.round(x), Math.round(y));
    c.fillStyle = "#081620f2";
    c.fillRect(0, 0, 154, 62);
    c.fillStyle = mint;
    c.fillRect(0, 0, 2, 62);
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.font = "bold 10px Menlo, monospace";
    c.fillText(gun.name, 8, 10);
    const sprite = window.portEquipmentArt?.icons[item.id];
    if (sprite) c.drawImage(sprite, 35, 3, 33, 14);
    c.font = "bold 8px sans-serif";
    c.fillStyle = "#bcd3da";
    if (items.length > 1) {
      const index = (items.indexOf(item) + 1) + "/" + items.length;
      c.fillText(press ? index : "滚轮切换  " + index, press ? 120 : 84, 10);
    }
    c.fillText(gun.caliber + "   /   弹匣剩余 " + item.ammo + " 发", 8, 23);
    c.fillStyle = "#fff4dc";
    if (part) {
      const previous = kit.active.definition.parts.find(id =>
        window.portAttachments[id].mount === part.mount && kit.hasPart(id));
      const label = holding ? part.name : !kit.active.definition.parts.includes(item.part.kind) ? part.name + " · 当前武器不兼容" :
        previous === item.part.kind ? part.name + " · 已安装" :
        "[E]   " + (window.portAttachments[previous]?.name ?? "空槽") + " → " + part.name;
      c.fillText(label, 8, 36);
    }
    c.fillStyle = holding ? "#ffbf60" : mint;
    c.fillText(holding ? "更换 " + gun.name + "   ·   松开取消" : "[长按 E]   更换主武器 " + gun.name, 8, part ? 50 : 43);
    if (holding) c.fillRect(2, 59, 152 * (press.age - press.tap) / (press.hold - press.tap), 3);
    c.restore();
    return true;
  }

  return { begin, cycle, resetSelection, cancel, tick, draw };
};
