"use strict";

// Definitions are shared by F2, the portrait and the game. Ammo, selector
// position and shot history belong to the individual gun in a round.
window.portWeaponCatalog = (() => {
  const longGunParts = ["SUPPRESSOR", "COMPENSATOR", "OPTIC", "LASER", "GRIP", "MAG", "QUICKMAG"];
  const definitions = [
    {
      id: "MP5", name: "MP5", type: "smg", slot: "primary", caliber: "9mm",
      prefix: "smg", art: "smg", artWidth: 3.27, shot: "smg", pitch: 1.08, reload: "smg",
      parts: longGunParts, capacity: 30, startReserve: 120, rate: 12, damage: 12,
      muzzle: 18, hip: 110, aimed: 135, gripY: -5, kick: 1.9, laserAimScale: 0.7,
      drawTime: 0.55, reloadTime: 1.25, recoveryDelay: 0.15, recoveryRate: 3.5,
      modes: {
        Auto:   { hip: 8, aim: 0.6, settle: 0.7, drift: 12, bloom: 0.1, limit: 1.4 },
        Single: { hip: 5, aim: 0.35, settle: 0.5, drift: 4, bloom: 0.03, limit: 0.35 },
      },
    },
    {
      id: "AKM", name: "AKM", type: "rifle", slot: "primary", caliber: "7.62×39mm",
      prefix: "akm", art: "akm", artWidth: 3.85, shot: "akm", pitch: 1, reload: "smg",
      parts: longGunParts, capacity: 30, startReserve: 90, rate: 9, damage: 20,
      muzzle: 22, hip: 120, aimed: 155, gripY: -6.5, kick: 2.5, laserAimScale: 0.7,
      drawTime: 0.65, reloadTime: 1.65, recoveryDelay: 0.2, recoveryRate: 3,
      modes: {
        Auto:   { hip: 10, aim: 0.9, settle: 0.85, drift: 16, bloom: 0.18, limit: 2.2 },
        Single: { hip: 6, aim: 0.45, settle: 0.6, drift: 5, bloom: 0.05, limit: 0.5 },
      },
    },
    {
      id: "GLOCK17", name: "Glock 17", type: "pistol", slot: "secondary", caliber: "9mm",
      prefix: "pistol", art: "pistol", artWidth: 2.82, shot: "pistol", pitch: 1, reload: "pistol",
      parts: ["SUPPRESSOR", "OPTIC", "LASER", "MAG", "QUICKMAG"], capacity: 10, startReserve: 30, rate: 6, damage: 16,
      muzzle: 11, hip: 85, aimed: 105, gripY: -0.55, kick: 2.6, laserAimScale: 0.72,
      drawTime: 0.4, reloadTime: 1.25, clickBuffer: 0.05,
      modes: {
        Single: { hip: 8, aim: 0.25, settle: 0.45, bloom: 0, limit: 0 },
      },
    },
  ];
  for (const gun of definitions) {
    for (const mode of Object.values(gun.modes)) Object.freeze(mode);
    Object.freeze(gun.modes);
    Object.freeze(gun.parts);
    Object.freeze(gun);
  }
  return Object.freeze(Object.fromEntries(definitions.map(gun => [gun.id, gun])));
})();

// Carry limits belong to a caliber. Starting allowances belong to the equipped models.
window.portAmmoLimits = Object.freeze({ "9mm": 120, "7.62×39mm": 90 });
window.portAmmoDropLimits = Object.freeze({ "9mm": 6, "7.62×39mm": 3 });

window.portMountLabels = Object.freeze({ Muzzle: "枪口", Sight: "瞄具", Under: "下导轨", Side: "侧导轨", Magazine: "弹匣" });
window.portAttachments = Object.freeze({
  LASER:       { mount: "Side", name: "激光指示器", label: "激光", color: "#ff5059" },
  SUPPRESSOR:  { mount: "Muzzle", name: "消音器", label: "消音", color: "#57e5cf" },
  MAG:         { mount: "Magazine", name: "扩容弹匣", label: "扩容", color: "#ffda6d" },
  GRIP:        { mount: "Under", name: "握把", label: "握把", color: "#bc9aff" },
  OPTIC:       { mount: "Sight", name: "红点瞄具", label: "红点", color: "#7dd6ff" },
  COMPENSATOR: { mount: "Muzzle", name: "补偿器", label: "补偿", color: "#ffac75" },
  QUICKMAG:    { mount: "Magazine", name: "快速弹匣", label: "快换", color: "#a4ec85" },
});
