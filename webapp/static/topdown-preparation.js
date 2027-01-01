"use strict";

(() => {
  const map = window.operationMap;
  const villa = map === "villa";
  const number = villa ? "02" : "01";
  const mission = villa ? "INJECTION" : "GARBAGE COLLECTION";
  const settings = window.createPortDebug().settings;
  const deployment = window.portDeployment;
  const guns = window.portWeaponCatalog;
  const parts = window.portAttachments;
  const mounts = window.portMountLabels;
  const items = window.portThrowables;
  const initialKit = () => deployment.snapshot(map) ?? deployment.restore(map);
  let gear = initialKit();
  let art;
  const main = document.querySelector("main");
  const find = selector => main.querySelector(selector);
  document.title = "战前整备 · " + mission + " · Out of Map";
  document.documentElement.lang = "zh-CN";
  const objectives = villa
    ? ["伞降潜入庄园", settings.vipEnabled ? "击毙 VIP" : "集结小队", "从可用路线撤离"]
    : ["潜入港区", "收集 5 份机密文件", "呼叫直升机撤离"];
  const summary = villa
    ? "目标藏身山间庄园。封锁逃生路线，防止目标乘车或乘直升机逃离。"
    : "港区守军已封锁仓库。搜查保险箱，带回散落在港区的机密文件。";
  main.className = "";
  main.id = "preparation";
  main.innerHTML = `
    <header><strong>OOM</strong><h1>战前整备</h1><samp>MISSION PREPARATION　 /　 ${number}</samp></header>
    <section id="brief">
      <div><b>任务简报　/　${number}</b><h2>${mission}</h2><h3>${villa ? "山区别墅" : "工业港口"}</h3></div>
      <figure><img src="/static/assets/topdown-v2/briefing-${map}.png" alt="任务区域概览"><i></i></figure>
      <p>${villa && !settings.vipEnabled ? "小队将在庄园外围伞降。确认队员位置，选定撤离路线。" : summary}</p>
      <div><h3>主要目标</h3><ul>${objectives.map(item => `<li>${item}</li>`).join("")}</ul></div>
      <div class="conditions"><span>${settings.weather.includes("雪") ? "❄" : settings.weather === "雷暴" ? "ϟ" : "◎"}</span>
        ${settings.weather}　·　${villa ? "森林　·　室内作战" : "码头　·　仓库区"}</div>
    </section>
    <div id="operator">
      <canvas width="900" height="1200" aria-label="Pointer 全身装备预览"></canvas>
      <samp>01　/　POINTER</samp><p role="status">正在加载立绘…</p>
    </div>
    <section id="kit" aria-label="作战装备"></section>
    <footer>
      <a href="/topdown-v2"><kbd>ESC</kbd> 返回任务选择</a>
      <button id="recommend"><span>↺</span> 恢复推荐配置</button>
      <button id="deploy">开始行动 <i></i></button>
    </footer>
    <dialog aria-labelledby="picker-title"></dialog>`;
  main.hidden = false;
  const picker = find("dialog");
  const kit = find("#kit");
  const ctx = find("#operator canvas").getContext("2d");
  const icon = id => id && id !== "无" ? `<canvas data-icon="${id}" aria-hidden="true"></canvas>` : "<span>＋</span>";

  // The holstered pistol is shown in profile on its own equipment card.
  function sidearm(c) {
    const { icons } = art;
    c.canvas.width = gear.secondaryMuzzle === "SUPPRESSOR" ? 406 : 241;
    c.canvas.height = 228;
    c.drawImage(icons.GLOCK17, 0, 32);
    if (gear.secondaryMuzzle === "SUPPRESSOR") c.drawImage(icons.SUPPRESSOR, 234, 46);
    if (gear.secondarySight === "OPTIC") c.drawImage(icons.OPTIC, 16, 2, 64, 48);
    if (gear.secondarySide === "LASER") c.drawImage(icons.LASER, 170, 99, 64, 38);
    if (gear.secondaryMagazine === "MAG") {
      c.drawImage(icons.MAG, 4, 12, 52, 44, 9, 194, 61, 28);
      c.fillStyle = "#f3b761";
      c.fillRect(19, 217, 38, 4);
    }
    if (gear.secondaryMagazine === "QUICKMAG") c.drawImage(icons.QUICKMAG, 0, 84, 77, 70, 2, 184, 76, 38);
  }

  function paintIcons(container) {
    if (!art) return;
    for (const canvas of container.querySelectorAll("[data-icon]")) {
      const id = canvas.dataset.icon;
      const c = canvas.getContext("2d");
      if (id === "GLOCK17") sidearm(c);
      else if (id === "primary") {
        canvas.width = (gear.primaryWeapon === "AKM" ? 590 : 510) + (gear.primaryMuzzle === "SUPPRESSOR" ? 150 : 70);
        canvas.height = 300;
        art.weapon(c, gear);
      } else {
        const sprite = art.icons[id];
        canvas.width = sprite.width;
        canvas.height = sprite.height;
        c.drawImage(sprite, 0, 0);
      }
    }
  }

  function tiles(gun) {
    return Object.entries(mounts).map(([mount, label]) => {
      if (!gun.parts.some(id => parts[id].mount === mount)) return "";
      const key = gun.slot + mount;
      const part = parts[gear[key]];
      return `<button data-key="${key}" title="${label} · ${part?.name ?? "不安装"}">
        <small>${label}</small>${icon(gear[key])}<span>${part?.label ?? "空"}</span></button>`;
    }).join("");
  }

  function render() {
    const focus = document.activeElement?.dataset.key;
    const gun = guns[gear.primaryWeapon];
    const presets = deployment.names.map(name => {
      const chosen = Object.entries(deployment.preset(name)).every(([key, id]) => gear[key] === id);
      return `<button data-preset="${name}" aria-pressed="${chosen}">${name}</button>`;
    });
    const throws = ["A", "B"].map(slot => {
      const id = gear["throw" + slot];
      return `<button data-key="throw${slot}"><small>${slot}</small>${icon(id)}${items[id].name} ×${settings[id + "Count"]}</button>`;
    });
    kit.innerHTML = `
      <div class="kit-heading"><h3>作战装备</h3><samp>LOADOUT</samp></div>
      <div class="presets">${presets.join("")}</div>
      <button class="gun" data-key="primaryWeapon"><span><small>主武器</small>${gun.name}</span>${icon("primary")}</button>
      <h4>主武器配件</h4>
      <div class="mounts">${tiles(gun)}</div>
      <button class="gun sidearm" data-key="secondary"><span><small>副武器</small>Glock 17</span>${icon("GLOCK17")}<small>配件</small></button>
      <h4>投掷物</h4>
      <div class="throwables">${throws.join("")}</div>
      <div class="medical">${icon("HP")} 医疗包 ×${settings.medCount}<small>恢复 ${settings.medHeal} HP　/　${settings.medTime} 秒</small></div>`;
    paintIcons(kit);
    if (focus) find(`#kit [data-key="${focus}"]`)?.focus({preventScroll:true});
    art?.draw(ctx, { ...gear, map });
  }

  function gunStats(id) {
    const [gun] = window.createPortLoadout(Math.random, Math.random, { ...settings, ...gear, primaryWeapon:id }).slots;
    return `${gun.definition.caliber}　伤害 ${gun.damage}　射速 ${gun.rate} 发/秒<br>弹匣 ${gun.capacity} 发　备弹 ${gun.reserve} 发　换弹 ${+gun.reloadTime.toFixed(2)} 秒`;
  }

  function choices(key) {
    if (key === "primaryWeapon") {
      return ["主武器", Object.values(guns).filter(gun => gun.slot === "primary")
        .map(gun => [gun.id, gun.name, gunStats(gun.id)])];
    }
    if (key.startsWith("throw")) {
      const other = key === "throwA" ? "throwB" : "throwA";
      const effects = {
        frag: `中心伤害 ${settings.fragDamage}　引信 ${settings.fragFuse} 秒`,
        flash: `敌军与队友失能 ${settings.flashAiTime} 秒`,
        smoke: `遮挡视线 ${settings.smokeTime} 秒`,
      };
      return ["投掷物 " + key.slice(-1), Object.entries(items).map(([id, item]) =>
        [id, item.name + " ×" + settings[id + "Count"], effects[id] + (gear[other] === id ? "　·　交换 A / B" : "")])];
    }
    const primary = key.startsWith("primary");
    const gun = primary ? guns[gear.primaryWeapon] : guns.GLOCK17;
    const mount = key.slice(gun.slot.length);
    const effects = {
      SUPPRESSOR: `枪声传播半径 −${settings.quietRange}%　射击警戒增长 −${settings.quietAlert}%`,
      COMPENSATOR: `连射散布增幅 −${settings.compensatorReduction}%`,
      LASER: `腰射散射 −${settings.laserReduction}%`,
      OPTIC: `瞄准收束时间 −${settings.opticFocus}%`,
      GRIP: `腰射散射 −${settings.gripSpread}%　弹道漂移 −${settings.gripDrift}%`,
      MAG: `弹匣容量 +${primary ? settings.smgMag : settings.pistolMag} 发`,
      QUICKMAG: `换弹时间 −${settings.quickMagReduction}%`,
    };
    const options = gun.parts.filter(id => parts[id].mount === mount).map(id => [id, parts[id].name, effects[id]]);
    options.push(["无", "不安装", "使用武器基础属性"]);
    return [gun.name + "　/　" + mounts[mount], options];
  }

  function openPicker(key) {
    let title, content;
    if (key === "secondary") {
      title = "Glock 17　/　副武器配件";
      content = icon("GLOCK17") + `<div class="mounts">${tiles(guns.GLOCK17)}</div>`;
    } else {
      const [label, options] = choices(key);
      title = label;
      content = options.map(([id, name, info]) =>
        `<button class="option" data-value="${id}" aria-pressed="${gear[key] === id}">
          ${icon(id)}<span>${name}<small>${info}</small></span>${gear[key] === id ? "✓" : ""}</button>`).join("");
    }
    picker.dataset.key = key;
    picker.innerHTML = `<div class="kit-heading"><h3 id="picker-title">${title}</h3>
      <button aria-label="关闭" data-close>×</button></div>${content}`;
    paintIcons(picker);
    if (!picker.open) picker.showModal();
    picker.querySelector('[aria-pressed="true"], [data-key]')?.focus();
  }

  main.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { key, preset, value } = button.dataset;
    if (key) return openPicker(key);
    if (button.hasAttribute("data-close")) return picker.close();
    if (button.id === "deploy") return deployment.navigate(map, gear, true);
    if (value) {
      const field = picker.dataset.key;
      if (field.startsWith("throw")) {
        const other = field === "throwA" ? "throwB" : "throwA";
        if (value === gear[other]) gear[other] = gear[field];
      }
      gear = deployment.normalize(map, { ...gear, [field]:value });
      if (field.startsWith("secondary")) {
        render();
        return openPicker("secondary");
      }
      picker.close();
    } else if (preset) gear = deployment.preset(preset);
    else if (button.id === "recommend") gear = deployment.recommended(map);
    render();
    if (preset) find(`[data-preset="${preset}"]`).focus({preventScroll:true});
  });
  picker.addEventListener("close", () => {
    if (picker.dataset.key.startsWith("secondary")) find('[data-key="secondary"]').focus({preventScroll:true});
  });
  window.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.repeat && !picker.open) location.assign("/topdown-v2");
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      gear = initialKit();
      render();
    }
  });
  render();
  window.createPointerArt().then(assets => {
    art = assets;
    find("#operator p").hidden = true;
    render();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let lastFrame = 0;
    function animate(time) {
      if (time - lastFrame >= 1000 / 30) {
        art.draw(ctx, { ...gear, map }, time / 1000);
        lastFrame = time;
      }
      requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  }, () => {
    find("#operator p").textContent = "立绘加载失败，仍可配置装备";
  });
})();
