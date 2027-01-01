"use strict";

// Only equipment IDs cross the mission boundary. Ammunition, HP and pickups
// always belong to a fresh round, even when retrying the same deployment.
window.portDeployment = (() => {
  const guns = window.portWeaponCatalog;
  const parts = window.portAttachments;
  const types = Object.keys(window.portThrowables);
  const mounts = Object.keys(window.portMountLabels);
  const presets = {
    潜入: ["MP5", "SUPPRESSOR", "QUICKMAG", "flash", "smoke"],
    突击: ["AKM", "COMPENSATOR", "MAG", "frag", "flash"],
    均衡: ["MP5", "COMPENSATOR", "MAG", "frag", "smoke"],
  };

  function preset(name) {
    const [primaryWeapon, primaryMuzzle, primaryMagazine, throwA, throwB] = presets[name];
    return {
      primaryWeapon, primaryMuzzle, primaryMagazine, primarySight: "OPTIC",
      primaryUnder: "GRIP", primarySide: "LASER",
      secondaryMuzzle: name === "潜入" ? "SUPPRESSOR" : "无",
      secondarySight: "OPTIC", secondarySide: "LASER", secondaryMagazine: "QUICKMAG",
      throwA, throwB,
    };
  }

  function recommended(map) {
    return preset(map === "villa" ? "潜入" : "均衡");
  }

  function normalize(map, saved) {
    const gear = recommended(map);
    if (!saved) return gear;
    if (typeof saved.primaryWeapon === "string" && guns[saved.primaryWeapon]?.slot === "primary") {
      gear.primaryWeapon = saved.primaryWeapon;
    }
    for (const gun of [guns[gear.primaryWeapon], guns.GLOCK17]) {
      for (const mount of mounts) {
        const key = gun.slot + mount;
        if (!(key in gear)) continue;
        const id = saved[key];
        const supports = part => gun.parts.includes(part) && parts[part].mount === mount;
        if (id === "无" || supports(id)) gear[key] = id;
        else if (gear[key] && !supports(gear[key])) gear[key] = "无";
      }
    }
    if (types.includes(saved.throwA)) gear.throwA = saved.throwA;
    if (types.includes(saved.throwB)) gear.throwB = saved.throwB;
    if (gear.throwB === gear.throwA) gear.throwB = gear.throwA === "smoke" ? "frag" : "smoke";
    return gear;
  }

  const key = map => "topdown-v2.loadout.v1." + map;
  function restore(map) {
    try {
      return normalize(map, JSON.parse(window.localStorage.getItem(key(map))));
    } catch {
      return recommended(map);
    }
  }

  // A history entry owns an immutable starting kit, independent of other tabs
  // and of subsequent localStorage writes. Plain ?map links remain F2-driven.
  function snapshot(map) {
    const entry = window.history.state;
    return entry?.map === map && entry.gear ? normalize(map, entry.gear) : null;
  }

  function navigate(map, draft, deploying) {
    const gear = normalize(map, draft);
    if (deploying) {
      try {
        window.localStorage.setItem(key(map), JSON.stringify(gear));
      } catch {
        // Storage can be disabled. The current mission can still start and retry.
      }
    }
    window.history.pushState({ map, gear }, "", (deploying ? "?map=" : "?prepare=") + map);
    window.location.reload();
  }

  return { names: Object.keys(presets), preset, recommended, normalize, restore, snapshot, navigate };
})();
