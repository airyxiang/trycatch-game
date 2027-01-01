"use strict";

// Art-only compositor. The caller owns the clock and the equipment snapshot.
// Coordinates refer to the 1024 x 1536 actor sheets, never the viewport.
window.createPointerArt = async function createPointerArt() {
  const { root, ready } = window.portEquipmentArt;
  async function load(file) {
    const image = new Image();
    image.src = new URL(file + ".png", root);
    await image.decode();
    return image;
  }
  const [room, port, villa, icons] = await Promise.all([load("room"), load("port"), load("villa"), ready]);

  // Rig seams run under the headset, collar, sleeves, gloves and belt.
  const tail = new Path2D("M100 0H452L437 46Q393 111 431 182L427 213L381 235L305 323L288 397H100Z");
  const legs = new Path2D("M0 579H367L434 585L561 593L596 601L643 619L645 668L679 742H1024V1536H0Z");
  const upper = new Path2D("M0 589H367L434 596L561 604L596 612L647 632L661 676L735 707L725 604V0H0Z");
  const gun = new Path2D("M384 488L425 404L441 398L532 476L553 475L572 486L583 481L603 493L602 504L715 590L773 639L788 620L806 629L796 664L790 678L823 698L807 723L755 691L730 686L673 661L644 636L634 695L640 763L592 773L582 704L591 626L554 621L503 541L516 507L482 491L395 503Z");
  const nearArm = new Path2D("M243 502L262 470L294 461L330 464L375 478L389 491L428 504L465 519L505 531L533 542L556 558L562 568L581 581L596 597L591 609L581 606L554 585L551 603L542 611L528 616L508 623L492 618L462 590L437 590L345 577L283 556L247 533Z");
  const fingers = new Path2D("M674 647L684 638L690 641L695 635L704 639L713 641L713 653L722 656L729 678L726 694L713 699L684 694L664 680L654 657L660 646L669 649Z");
  const head = new Path2D("M401 0H640V226H534L527 256L456 229L449 204L400 173Z");
  const vest = new Path2D("M367 252L433 246L494 313L591 315L615 290L680 360L672 491L641 555L427 570L386 470L461 369Z");
  const rearArm = new Path2D("M675 381L713 388L740 624L673 684L638 644L644 516L669 481Z");
  const webbing = new Path2D("M446 563H598L610 628L465 635Z");
  const magazineShade = new Path2D("M575 595L643 612L636 695L642 764L590 775L578 705Z");
  const carrierShade = new Path2D("M382 470L429 392L520 447L608 479L706 588L700 650L602 637L557 626L424 547Z");

  // Cache tightly bounded transparent pieces once. Keep a one-pixel overlap
  // at internal joins so antialiasing cannot expose the room through clothing.
  function piece(source, mask, x, y, w, h, cut = []) {
    const part = document.createElement("canvas");
    part.width = w;
    part.height = h;
    const ctx = part.getContext("2d");
    ctx.translate(-x, -y);
    ctx.fill(mask);
    ctx.lineWidth = 2;
    ctx.stroke(mask);
    ctx.globalCompositeOperation = "destination-out";
    for (const overlap of cut) ctx.fill(overlap);
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(source, 0, 0);
    return c => c.drawImage(part, x, y);
  }

  function rig(image) {
    return {
      lower: piece(image, legs, 215, 570, 550, 960, [gun, nearArm]),
      hair: piece(image, tail, 135, 0, 330, 395),
      jacket: piece(image, upper, 220, 0, 520, 715, [tail, head, vest, rearArm, gun, nearArm, fingers]),
      face: piece(image, head, 390, 0, 254, 260, [tail]),
      carrier: piece(image, vest, 360, 240, 330, 340, [rearArm, gun, nearArm]),
      sleeve: piece(image, rearArm, 630, 375, 120, 320, [gun, fingers]),
      mp5: piece(image, gun, 380, 390, 452, 390, [nearArm, fingers]),
      arm: piece(image, nearArm, 236, 448, 370, 185),
      hand: piece(image, fingers, 644, 625, 94, 84),
    };
  }
  const outfits = { port: rig(port), villa: rig(villa) };

  function blink(c, time) {
    const phase = time % 10.6;
    const delta = Math.min(...[2.15, 6.84, 7.19].map(at => Math.abs(phase - at)));
    if (delta > .095) return;
    const closed = Math.min(1, (.095 - delta) / .045);
    for (const [x, y, width, tilt] of [[510, 105, 34, .12], [562, 116, 16, .12]]) {
      c.save();
      c.translate(x, y);
      c.rotate(tilt);
      const bottom = closed * 15 - 3;
      const skin = c.createLinearGradient(0, -5, 0, 13);
      skin.addColorStop(0, "#ad664a");
      skin.addColorStop(.65, "#eaa478");
      skin.addColorStop(1, "#ffc59b");
      c.fillStyle = skin;
      c.beginPath();
      c.moveTo(-1, bottom - 2);
      c.quadraticCurveTo(width * .45, -12, width, -3);
      c.lineTo(width, bottom);
      c.quadraticCurveTo(width * .42, bottom + 4, -1, bottom - 2);
      c.fill();
      c.beginPath();
      c.moveTo(-1, bottom - 2);
      c.quadraticCurveTo(width * .42, bottom + 4, width, bottom);
      c.strokeStyle = "#391c1b";
      c.lineWidth = 2.8;
      c.stroke();
      c.restore();
    }
  }

  function belt(c, kind, x, angle) {
    const icon = icons[kind];
    const w = kind === "frag" ? 53 : 44, h = w * icon.height / icon.width;
    c.save();
    c.translate(x, 637);
    c.rotate(angle);
    c.shadowColor = "#03040adc";
    c.shadowBlur = 6;
    c.shadowOffsetY = 5;
    c.drawImage(icon, -w / 2, 0, w, h);
    c.restore();
  }

  // Local weapon space shares a shoulder pivot. The forward hand covers the grip.
  function weapon(c, gear, actor) {
    const ak = gear.primaryWeapon === "AKM";
    if (!ak && actor) actor.mp5(c);
    c.save();
    if (actor) c.transform(.8, .6, -.6, .8, 425, 429);
    else {
      c.translate(30, 96);
      if (!ak) c.drawImage(icons.MP5, -18, -64);
    }
    if (ak) c.drawImage(icons.AKM, -26, -60);
    const muzzle = ak ? 542 : 462;
    if (gear.primaryMuzzle === "SUPPRESSOR") c.drawImage(icons.SUPPRESSOR, muzzle - 4, -23, 155, 34);
    if (gear.primaryMuzzle === "COMPENSATOR") c.drawImage(icons.COMPENSATOR, muzzle - 5, -23, 70, 32);
    if (gear.primarySight === "OPTIC") c.drawImage(icons.OPTIC, 169, ak ? -94 : -86, 84, 62);
    if (gear.primaryUnder === "GRIP") c.drawImage(icons.GRIP, 336, 3, 44, 93);
    if (gear.primarySide === "LASER") c.drawImage(icons.LASER, 329, -31, 70, 42);
    if (gear.primaryMagazine === "MAG" || gear.primaryMagazine === "QUICKMAG") {
      c.translate(ak ? 369 : 348, ak ? 154 : 151);
      c.rotate(ak ? -.98 : -.83);
      if (gear.primaryMagazine === "MAG") {
        const width = ak ? 56 : 44;
        c.drawImage(icons.MAG, 4, 12, 52, 54, -width/2, -14, width, 54);
        c.fillStyle = "#14151c";
        c.fillRect(-width/2 - 2, 32, width + 4, 10);
        c.fillStyle = "#e8a55f";
        c.fillRect(-10, 35, 20, 3);
      } else {
        c.drawImage(icons.QUICKMAG, 0, 84, 77, 70, -27, -20, 54, 45);
      }
    }
    c.restore();
  }

  function ground(c) {
    c.save();
    c.fillStyle = "#02081099";
    for (const [x, y, w, h] of [[494, 1496, 312, 27], [296, 1506, 69, 13], [645, 1488, 105, 14]]) {
      c.beginPath();
      c.ellipse(x, y, w, h, -.038, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function draw(c, gear, time = 0, background = true) {
    const actor = outfits[gear.map] || outfits.port;
    const { width, height } = c.canvas;
    c.clearRect(0, 0, width, height);
    c.save();
    if (background) c.drawImage(room, 0, 0, width, height);
    const scale = Math.min(width / 1120, height / 1850);
    c.translate(width / 2 - 490 * scale, height * .925 - 1510 * scale);
    c.scale(scale, scale);
    ground(c);
    c.fillStyle = "#201c19";
    c.fill(webbing);
    actor.lower(c);
    // Shadow cast on the webbing and jacket underneath either weapon.
    c.fillStyle = gear.map === "villa" ? "#665e59" : "#44392a";
    c.fill(magazineShade);
    belt(c, gear.throwA || "frag", 444, .08);
    belt(c, gear.throwB || "smoke", 503, -.055);

    // The belt stays planted. A rigid upper assembly lifts over it on inhale.
    const breath = (1 - Math.cos(time * 1.72)) * .5;
    c.translate(0, -5 * breath);
    c.save();
    c.translate(429, 86);
    c.rotate(.026 * Math.sin(time * 1.72 - .62) + .008 * Math.sin(time * 3.44));
    c.translate(-429, -86);
    actor.hair(c);
    c.restore();
    c.fillStyle = "#19171b";
    c.fill(carrierShade);
    actor.jacket(c);
    actor.face(c);
    blink(c, time);
    actor.carrier(c);
    actor.sleeve(c);
    weapon(c, gear, actor);
    actor.arm(c);
    actor.hand(c);
    c.restore();
  }
  return { draw, icons, weapon };
};
