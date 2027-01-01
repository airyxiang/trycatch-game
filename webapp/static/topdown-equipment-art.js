"use strict";

// One profile atlas for the portrait, inventory icons and battlefield pickups.
// Coordinates are SVG viewBox units. Keep the battle's overhead guns in operator-v2-b.
window.portEquipmentArt = (() => {
  const root = new URL("assets/topdown-v2/pointer/", document.currentScript.src);
  const rects = {
    MP5: [18, 4, 498, 236], AKM: [10, 260, 582, 246], GLOCK17: [12, 542, 241, 167],
    HP: [253, 560, 140, 123], MAG: [408, 549, 92, 164], QUICKMAG: [503, 552, 77, 154],
    SUPPRESSOR: [6, 788, 171, 38], COMPENSATOR: [187, 784, 102, 46],
    OPTIC: [307, 769, 108, 80], LASER: [422, 777, 101, 61], GRIP: [537, 749, 57, 119],
    frag: [45, 928, 102, 155], flash: [257, 923, 89, 170], smoke: [454, 924, 89, 170],
  };
  const icons = {};
  const sheet = new Image();
  sheet.src = new URL("equipment.svg", root);
  const ready = sheet.decode().then(() => {
    for (const [id, [x, y, w, h]] of Object.entries(rects)) {
      const icon = document.createElement("canvas");
      icon.width = w;
      icon.height = h;
      icon.getContext("2d").drawImage(sheet, x * 2, y * 2, w * 2, h * 2, 0, 0, w, h);
      icons[id] = icon;
    }
    return icons;
  });
  return { root, icons, ready };
})();
