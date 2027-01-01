"use strict";

// Clusters share the existing soft-cover footprint. Cache crowns at high resolution
// and composite them with the actors before applying light, weather and fog.
window.portGroves = function portGroves(world, random, surface, place) {
  if (!world.brush?.length) return null;
  // A shallow well around the trunk, with a broken rim of caught snow.
  // Use the crown variant for variation without advancing the placement RNG.
  function snowWell(variant) {
    const tile=document.createElement("canvas");
    tile.width=tile.height=64;
    const c=tile.getContext("2d");
    const pixels=c.createImageData(64,64);
    for(let y=0,i=0;y<64;y++) for(let x=0;x<64;x++,i+=4) {
      const u=x-31.5, v=y-31.5, a=Math.atan2(v,u);
      const r=Math.hypot(u,v)/(20+2.6*Math.sin(3*a+variant)+1.8*Math.sin(7*a-variant)+Math.sin(13*a));
      const shade=Math.max(0,1-r*1.1);
      const crest=Math.max(0,1-Math.abs(r-.8)*2.15)*(.69+.28*Math.sin(a*2+variant));
      const light=crest/(crest+shade+.001);
      pixels.data[i]=46+190*light;
      pixels.data[i+1]=63+183*light;
      pixels.data[i+2]=68+182*light;
      pixels.data[i+3]=220*shade+136*crest;
    }
    c.putImageData(pixels,0,0);
    c.strokeStyle="#544e3e9c";
    c.lineWidth=1.8;
    for(let i=0;i<7;i++) {
      const a=i*2.4+variant, r=6+i*1.3;
      c.beginPath();
      c.moveTo(32,32);
      c.lineTo(32+r*Math.cos(a),32+r*Math.sin(a));
      c.stroke();
    }
    return tile;
  }
  const crowns = Array.from({ length: 12 }, (_, variant) => {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 144;
    const c = tile.getContext("2d");
    c.scale(3, 3);
    c.translate(24, 24);
    const tones = [
      ["#14291c","#213d2a","#325339","#547447","#87a35e"],
      ["#1c2918","#35432a","#475932","#677b3d","#a2ad59"],
      ["#102723","#203d32","#2b5440","#426e51","#79a467"],
    ][variant % 3];
    const clumps = Array.from({ length: 16 }, (_, i) => {
      const a = i * 2.4, r = Math.sqrt(i / 16) * (10 + random() * 5);
      return { x: Math.cos(a) * r, y: Math.sin(a) * r, size: 4 + random() * 3 };
    });
    for (const shadow of [true, false]) {
      for (const { x, y, size } of clumps.slice().reverse()) {
        c.fillStyle = shadow ? "#07140fa1" : tones[0];
        c.beginPath();
        c.arc(x + (shadow ? 2 : 0), y + (shadow ? 3 : 0), size, 0, Math.PI * 2);
        c.fill();
        if (shadow) continue;
        for (let i = 0; i < 58; i++) {
          const a = random() * 6.28, r = random() * size;
          const u = Math.cos(a) * r, v = Math.sin(a) * r;
          const lit = 1.7 + random() * 1.6 - (u + v) * .23 - (x + y) * .045;
          c.fillStyle = tones[Math.min(4, Math.max(0, Math.floor(lit)))];
          c.beginPath();
          c.ellipse(x + u, y + v, .7 + random() * 1.6, .5 + random() * .8, a, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    if (!world.villa) return { tile };
    // Reuse each crown's branch positions without consuming the placement RNG.
    const winter = document.createElement("canvas");
    winter.width = winter.height = tile.width;
    const frost = winter.getContext("2d");
    frost.drawImage(tile, 0, 0);
    frost.scale(3, 3);
    frost.translate(24, 24);
    for (const {x, y, size} of clumps) {
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4 + variant, r = size * i / 20;
        frost.fillStyle = i < 6 ? "#e2eef5" : i % 2 ? "#a3becb" : "#77979d";
        frost.beginPath();
        frost.ellipse(x + r * Math.cos(a) - 1, y + r * Math.sin(a) - 1, 1.9, 1.1, a, 0, Math.PI * 2);
        frost.fill();
      }
    }
    return { tile, winter, well:snowWell(variant) };
  });
  const trees = [];
  for (const b of world.brush) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (!world.villa) {
      const ground = surface(92, 92, c => {
        const shade = c.createRadialGradient(46, 46, 7, 46, 46, 43);
        shade.addColorStop(0, "#14251ded");
        shade.addColorStop(1, "#27361b00");
        c.fillStyle = shade;
        c.fillRect(0, 0, 92, 92);
        for (let i = 0; i < 180; i++) {
          const a = random() * 6.28, r = random() * 39;
          c.fillStyle = ["#141b19a8","#718348bd","#515e35","#b9986280","#93938685"][i % 5];
          c.beginPath();
          c.ellipse(46 + Math.cos(a) * r, 46 + Math.sin(a) * r, 1 + random() * 2.3, .75, a, 0, 6.29);
          c.fill();
        }
      });
      place(ground, cx - 46, cy - 46);
    }
    const phase = random() * 6.28;
    for (let i = 0; i < 10; i++) {
      const a = phase + i * 2.4 + random() * .6, r = i ? 12 + random() * 12 : 2;
      trees.push({ i, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r,
        size: i ? 23 + random() * 20 : 45, angle: random() * 6.28,
        crown: crowns[Math.floor(random() * crowns.length)] });
    }
  }
  return (c, cx, cy, player, w, h, settings, roots=false) => {
    const margin = roots ? 45*settings.treeScale/100 : 40;
    for (const tree of trees) {
      const x = tree.x - cx, y = tree.y - cy;
      if (tree.i >= settings.treeDensity || x < -margin || x > w + margin || y < -margin || y > h + margin) continue;
      const size = tree.size * settings.treeScale / 100;
      if (roots) {
        c.drawImage(tree.crown.well,x-size*.72,y-size*.62,size*1.46,size*1.46);
        continue;
      }
      const edge = (Math.hypot(tree.x - player.x, tree.y - player.y) - size * .45) / 12;
      const alpha = settings.treeAlpha / 100;
      c.save();
      c.globalAlpha = alpha + (1 - alpha) * Math.min(1, Math.max(0, edge));
      c.translate(x, y);
      c.rotate(tree.angle);
      c.drawImage(world.snow ? tree.crown.winter : tree.crown.tile, -size / 2, -size / 2, size, size);
      c.restore();
    }
  };
};

// Paint both wheels from one path, offset along its local normal through bends.
window.portTracks = function portTracks(world, random, surface, place) {
  const lanes = world.grounds.filter(g => g.kind.startsWith("lane_"));
  function path(points, gauge, priority, strength, finish = "asphalt") {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const left = Math.floor(Math.min(...xs) - gauge - 4), top = Math.floor(Math.min(...ys) - gauge - 4);
    const w = Math.ceil(Math.max(...xs) - left + gauge + 4), h = Math.ceil(Math.max(...ys) - top + gauge + 4);
    const tile = surface(w, h, c => {
      c.translate(-left, -top);
      const first = points[0], last = points.at(-1);
      const ink = c.createLinearGradient(first.x, first.y, last.x, last.y);
      ink.addColorStop(0, "#17191400");
      ink.addColorStop(.13, "#171917ab");
      ink.addColorStop(.7, finish === "mud" ? "#482e1bc4" : "#13161eb8");
      ink.addColorStop(.92, "#17191190");
      ink.addColorStop(1, "#23181300");
      c.strokeStyle = ink;
      c.lineJoin = "round";
      for (const sign of [-1, 1]) {
        c.beginPath();
        points.forEach((p, i) => {
          const a = points[i - 1] || p, b = points[i + 1] || p;
          const scale = sign * gauge / Math.hypot(b.x - a.x, b.y - a.y);
          c.lineTo(p.x - (b.y - a.y) * scale, p.y + (b.x - a.x) * scale);
        });
        c.setLineDash([]);
        c.globalAlpha = strength * .65;
        c.lineWidth = 3.6;
        c.stroke();
        c.setLineDash([1.1, 1.8]);
        c.globalAlpha = strength;
        c.lineWidth = 3.1;
        c.stroke();
        if (finish === "brake") {
          const skid = c.createLinearGradient(first.x, first.y, last.x, last.y);
          skid.addColorStop(0, "#0b0d1100");
          skid.addColorStop(.75, "#0b0d1100");
          skid.addColorStop(.92, "#0b0d11bd");
          skid.addColorStop(1, "#0b0d1100");
          c.setLineDash([]);
          c.strokeStyle = skid;
          c.lineWidth = 3;
          c.stroke();
          c.strokeStyle = ink;
        }
      }
    });
    place(tile, left, top, priority);
  }
  for (const g of lanes) {
    const v = g.kind === "lane_v", span = v ? g.w : g.h, length = v ? g.h : g.w;
    for (const side of [-1, 1]) {
      const phase = random() * 6.28;
      const points = Array.from({ length: 121 }, (_, i) => {
        const t = length * i / 120;
        const u = span * (.5 + side * .24) + Math.sin(phase + t / 145) * 2;
        return { x: g.x + (v ? u : t), y: g.y + (v ? t : u) };
      });
      if (side > 0) points.reverse();
      path(points, span * .089, side < 0 ? 1 : 32, .48 + random() * .4, phase < 3 ? "brake" : "asphalt");
    }
    if (v) continue;
    for (const cross of lanes.filter(b => b.kind === "lane_v")) {
      const x = cross.x + cross.w / 2, y = g.y + span / 2;
      if (x < g.x || x > g.x + g.w || y < cross.y || y > cross.y + cross.h) continue;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        if (x + sx * 85 < g.x || x + sx * 85 > g.x + g.w ||
            y + sy * 85 < cross.y || y + sy * 85 > cross.y + cross.h) continue;
        if (!world.zones && random() > .05) continue;
        const r = span * .48, d = r + span * .24;
        const turn = [{ x: x + sx * (d + 65), y: y + sy * (d - r) }];
        for (let i = 0; i <= 24; i++) {
          const a = Math.PI * i / 48;
          turn.push({ x: x + sx * (d - r * Math.sin(a)), y: y + sy * (d - r * Math.cos(a)) });
        }
        turn.push({ x: x + sx * (d - r), y: y + sy * (d + 65) });
        path(turn, span * .089, 32 + random() * 56, .85);
      }
    }
  }
  const bays = (world.buildings || []).flatMap(b => b.doors.filter(d => d.loading));
  for (const site of world.sites || []) {
    if (["parking", "service"].includes(site.type)) bays.push({ x: site.x + site.w / 2, y: site.y + site.h / 2 });
  }
  for (const b of bays) {
    const side = random() < .5 ? -1 : 1;
    path(Array.from({ length: 33 }, (_, i) => {
      const t = i / 32;
      return { x: b.x + side * 66 * t ** 3, y: b.y + 113 * t - 46 * t ** 3 };
    }), 9, 1 + random() * 64, .9, "mud");
  }
};
