"use strict";

// The three north/south corridors stay open even at the minimum estate size.
window.createVillaMap = function(seed, random, settings) {
  const int = (a, b) => a + Math.floor(random() * (b - a + 1));
  const point = (x, y) => ({ x, y });
  const covers = [], buildings = [], brush = [], roads = [], gaps = [];
  const cx = 1000 + int(-65, 65), cy = 906 + int(-48, 48);
  const w = settings.villaWidth, h = settings.villaHeight;
  const left = cx - w / 2, right = cx + w / 2, top = cy - h / 2, bottom = cy + h / 2;
  const estate = { x: left, y: top, w, h };
  const box = (kind, x, y, w, h) => covers.push({ kind, x, y, w, h });
  const road = (width, ...points) => roads.push({ width, points });
  const lane = settings.villaRoad;
  const gate = cy + 60;
  const bend = int(72,110) * (int(0,1) ? 1 : -1);
  // Roads terminate on the mountain shoulder, inside the protected contour.
  road(lane, [cx, cy+72], [cx, bottom+76], [cx+bend, bottom+232], [cx+bend, 1770]);
  road(lane, [cx, gate], [right+80, gate], [1740, gate-128], [1810, gate-128]);
  road(lane, [730, 138], [1080, 290], [1510, 290], [1740, 526], [1740, gate-128]);
  road(32, [cx,top+48], [cx+183,top+48], [cx+183,gate]);
  road(32, [cx,top+48], [cx-183,top+48], [cx-183,gate]);
  road(28, [cx-183,gate], [cx-183,bottom-62], [cx+183,bottom-62], [cx+183,gate]);
  const wall = (vertical, axis, start, end, openings) => {
    let pos = start;
    for (const [at, width] of [...openings.sort((a,b) => a[0]-b[0]), [end,0]]) {
      const len = at - width/2 - pos;
      if (vertical) box("stone", axis-6, pos, 12, len);
      else box("stone", pos, axis-6, len, 12);
      pos = at + width/2;
    }
  };
  const breach = settings.villaBreach;
  const count = settings.villaGaps || int(2,3);
  const west = count > 1 ? [[cy+int(-155,155),breach]] : [];
  const north = [[cx+int(-128,128),breach]];
  if (count > 2) north.push([cx+int(212,310),breach]);
  if (count > 3) west.push([bottom-66,breach]);
  for (const [y] of west) gaps.push(point(left,y));
  for (const [x] of north) gaps.push(point(x,top));
  wall(false,top,left-6,right+6,north);
  wall(false,bottom,left-6,right+6,[[cx,lane+40]]);
  wall(true,left,top+6,bottom-6,west);
  wall(true,right,top+6,bottom-6,[[gate,lane+24]]);

  function house(name, x, y, width, height, main, side) {
    const b = { name, x:x-width/2, y:y-height/2, w:width, h:height,
      main, doors:[], sections:[], waypoints:[point(x,y)] };
    buildings.push(b);
    const door = settings.villaDoor;
    for (const d of [-1,1]) {
      const edge = y+d*(height/2-4);
      if (main) {
        b.doors.push({x,y:edge,width:door});
        for (const u of [b.x,x+door/2]) box("wall",u,edge-4,(width-door)/2,8);
      } else box("wall",b.x,edge-4,width,8);
      const a = x+d*(width/2-4);
      if (main || d === -side) {
        b.doors.push({x:a,y,width:door,lateral:true});
        for (const v of [b.y+8,y+door/2]) box("wall",a-4,v,8,(height-door)/2-8);
      } else box("wall",a-4,b.y+8,8,height-16);
    }
    if (main) {
      for (const dx of [-1,1]) for (const dy of [-1,1]) {
        box("wall",x+dx*58-3,dy<0?b.y+8:y+30,6,height/2-38);
      }
    } else road(20,[x-side*width/2,y],[cx+side*183,y]);
  }
  house("主别墅",cx,cy-119,266,172,true,0);
  const slots = [[-1,-1,"西厢房"],[1,-1,"车库"],[-1,1,"门卫室"],[1,1,"东厢房"],
    [-1,0,"客舍"],[1,0,"附楼"]];
  for (let i=slots.length-1;i>0;i--) {
    const j=int(0,i);
    [slots[i],slots[j]]=[slots[j],slots[i]];
  }
  for (const [side,row,name] of slots.slice(0,settings.villaAnnex || int(4,6))) {
    house(name,cx+side*(w/2-104+int(-10,10)),cy+[-h/2+126,-44,h/2-154][row+1]+int(-14,14),
      int(53,68)*2,int(36,48)*2,false,side);
  }

  // Keep landing clearings and the two road exits away from the rocky margins.
  const drops = [point(310,1730),point(650,1620),point(315,1350)].slice(0,settings.villaDrops);
  const pickups = [point(1660,1720),point(1400,1550),point(1720,1260)].slice(0,settings.villaPickups);
  const escapes = [point(1320,290),point(1810,gate-128)].slice(0,settings.villaExits);
  const playerSpawn = drops[int(0,drops.length-1)];
  const clearings = [...drops,...pickups,...escapes];
  const summit = window.villaSummit.create(seed,settings,clearings,roads);
  const edges = roads.flatMap(({points,width})=>points.slice(1).map(([u,v],i)=>{
    const [x,y] = points[i], dx=u-x, dy=v-y;
    return (a,b) => {
      const k=Math.max(0,Math.min(1,((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy)));
      return Math.hypot(a-x-dx*k,b-y-dy*k)<width/2+35;
    };
  }));
  // Rank jittered cells by a continuous field so nearby crowns form connected woods.
  const cells = [];
  for (let y=28;y<2000;y+=58) for (let x=28;x<2000;x+=58) {
    const u=x+int(-18,18),v=y+int(-18,18);
    if (summit.distance(u,v)<48) continue;
    if (u>left-48 && u<right+48 && v>top-48 && v<bottom+48) continue;
    if (clearings.some(p=>Math.hypot(u-p.x,v-p.y)<112) || edges.some(hit=>hit(u,v))) continue;
    if (covers.some(b=>u>b.x-28 && u<b.x+b.w+28 && v>b.y-28 && v<b.y+b.h+28)) continue;
    cells.push({u,v,rank:Math.cos(u/137+v/92)+Math.sin(v/74-u/180)+random()*1.4});
  }
  cells.sort((a,b)=>b.rank-a.rank);
  for (const {u,v} of cells.slice(0,Math.round(cells.length*settings.villaForest/100))) {
    brush.push({kind:"brush",x:u-34,y:v-34,w:68,h:68});
  }
  return {villa:true, summit, layout:"山区别墅", seed, estate, roads, drops, pickups, escapes, gaps,
    buildings, playerSpawn, covers, brush, grounds:[], sites:[], zones:[], safes:[], patrolSeeds:[], safeCandidates:[]};
};

window.villaArt = (() => {
  function path(c, pts, ink, width) {
    c.strokeStyle=ink;
    c.lineWidth=width;
    c.beginPath();
    for (const p of pts) c.lineTo(...p);
    c.stroke();
  }
  function rect(c,color,x,y,w,h) {
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  }
  function ground(c, m, overview=false) {
    let seed=m.seed;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const {x,y,w,h}=m.estate;
    const cx=x+w/2, cy=y+h/2;
    c.save();
    rect(c,"#596747",0,0,2000,2000);
    for (let i=0;i<780;i++) {
      const u=rand()*2000,v=rand()*2000,r=rand()*146+30;
      const g=c.createRadialGradient(u,v,0,u,v,r);
      g.addColorStop(0,i%3?"#182e2688":"#bec46c47");
      g.addColorStop(1,"#56623c00");
      rect(c,g,u-r,v-r,r*2,r*2);
    }
    // Contour the foothills before painting roads and the level estate terrace.
    for (const edge of [-1,1]) {
      for (let k=0;k<16;k++) {
        const pts=[];
        for(let v=0;v<=2020;v+=20) {
          const bank=396-17*k+56*Math.sin(v/134+edge)+26*Math.sin(v/53+k*.13)+10*Math.sin(v/19+k*.27);
          pts.push([edge<0?bank:2000-bank,v]);
        }
        pts.push([edge<0?0:2000,2020],[edge<0?0:2000,0]);
        path(c,pts,k%3?"#c8cb7d12":"#d4d89a32",1.5);
        c.fillStyle="#1025290a";c.fill();
      }
    }
    rect(c,"#31392c",x-13,y-13,w+26,h+26);
    rect(c,"#778151",x,y,w,h);
    for (let t=0;t<w;t+=36) rect(c,"#29371816",x+t,y,18,h);
    for (const b of m.buildings) rect(c,"#a2987b",b.x-10,b.y-10,b.w+20,b.h+20);
    c.lineJoin=c.lineCap="round";
    for (const [extra,ink] of [[13,"#2c3328a6"],[7,"#ab9b7e"],[0,"#606466"]]) {
      for (const r of m.roads) path(c,r.points,r.width<=32&&!extra?"#968f7d":ink,r.width+extra);
    }
    c.lineCap="butt";
    for (const r of m.roads) {
      if (r.width<=32) continue;
      c.setLineDash([18,14]);
      path(c,r.points,"#e9d497b3",2);
      c.setLineDash([]);
    }
    rect(c,"#918c7c",cx-109,cy-35,218,59);
    for(let k=0;k<4;k++) rect(c,k%2?"#c9c1a8":"#786f62",cx-50,cy-35+k*4,100,4);
    for(const [radius,color] of [[78,"#b4ab91"],[74,"#797a72"],[41,"#bdb699"],[37,"#626e40"]]){
      c.fillStyle=color;
      c.beginPath();c.arc(cx,cy+123,radius,0,Math.PI*2);c.fill();
    }
    for (const b of m.brush) {
      c.fillStyle=overview?"#233d2ffa":"#12281e57";
      c.beginPath(); c.arc(b.x+34,b.y+34,38,0,Math.PI*2);c.fill();
      if (overview) for(let i=0;i<8;i++){
        c.fillStyle=["#34553b","#1a352a","#496341"][i%3];
        c.beginPath();c.arc(b.x+rand()*68,b.y+rand()*68,10+rand()*13,0,Math.PI*2);c.fill();
      }
    }
    if (!overview) for(let i=0;i<128000;i++){
      rect(c,i%2?"#121e1466":"#f4e2aa38",rand()*2000,rand()*2000,1+rand()*3,rand()*2);
    }
    const p=m.playerSpawn;
    c.fillStyle="#808064";
    c.beginPath();c.arc(p.x,p.y,67,0,Math.PI*2);c.fill();
    c.strokeStyle="#ebdfba";c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,51,0,Math.PI*2);c.stroke();
    c.fillStyle="#ebdfba";c.font="bold 64px monospace";c.textAlign="center";c.fillText("H",p.x,p.y+22);
    c.restore();
  }
  function cover(c,b) {
    const {w,h}=b;
    rect(c,"#393832",0,0,w,h);
    rect(c,"#c4b698",1,1,w-3,h-3);
    for(let i=0;i<Math.max(w,h);i+=24){
      if(w>h) rect(c,"#675e50",i,0,1,h);
      else rect(c,"#675e50",0,i,w,1);
    }
  }
  function floor(c,b) {
    rect(c,"#96704f",0,0,b.w,b.h);
    for(let y=0;y<b.h;y+=5) {
      rect(c,"#37261b70",0,y,b.w,.65);
      for(let x=y%2*18;x<b.w;x+=39)rect(c,"#412d1b90",x,y,1,5);
    }
    for(const d of b.doors) rect(c,"#dfcda0",d.x-b.x-(d.lateral?4:d.width/2),
      d.y-b.y-(d.lateral?d.width/2:4),d.lateral?8:d.width,d.lateral?d.width:8);
  }
  function roof(c,b) {
    const {w,h}=b, mid=h/2;
    rect(c,"#472f28",0,0,w,h);
    rect(c,b.main?"#b56443":"#866854",3,3,w-6,h-6);
    rect(c,"#2d192947",3,mid,w-6,mid-3);
    for(let k=4;k<w-3;k+=4) rect(c,"#40221b65",k,3,1.4,h-6);
    for(let k=5;k<h-3;k+=9) rect(c,"#ffe1ac40",3,k,w-6,1);
    for(const x of [0,w]){
      const dx=x===0?mid:-mid;
      c.fillStyle=x===0?"#ffdfa42e":"#23192161";
      c.beginPath();c.moveTo(x,0);c.lineTo(x+dx,mid);c.lineTo(x,h);c.fill();
      path(c,[[x,0],[x+dx,mid],[x,h]],"#e4b77b",3);
    }
    path(c,[[mid,mid],[w-mid,mid]],"#dba373",5);
  }
  function overview(c,m,markers=true,settings) {
    ground(c,m,true);
    window.villaSummit.overview(c,m,settings);
    c.save();
    for(const b of m.covers) {
      rect(c,"#e6d8b3",b.x,b.y,b.w,b.h);
    }
    for(const b of m.buildings) {
      c.save();c.translate(b.x,b.y);roof(c,b);c.restore();
      for(const d of b.doors)rect(c,"#fff5be",d.x-8,d.y-8,16,16);
    }
    if(markers) {
      c.textAlign="center";c.textBaseline="middle";
      for(const b of m.buildings) {
        const x=b.x+b.w/2,y=b.y+b.h/2;
        rect(c,"#101b1be6",x-63,y-24,126,48);
        c.fillStyle="#fff6da";c.font="bold 31px sans-serif";c.fillText(b.name,x,y);
      }
      for(const [list,code,color] of [[m.drops,"D","#86e6ff"],[m.pickups,"R","#86ffb3"],[m.escapes,"V","#ffa980"],[m.gaps,"◇","#ffe97e"]]){
        list.forEach((p,i)=>{
          c.beginPath();c.arc(p.x,p.y,34,0,Math.PI*2);c.fillStyle="#102025";c.fill();
          c.strokeStyle=color;c.lineWidth=5;c.stroke();
          c.fillStyle=color;c.font="bold 38px monospace";
          c.fillText(p===m.playerSpawn?"H":list===m.gaps?code:code+(i+1),p.x,p.y+1);
        });
      }
    }
    c.restore();
  }
  function label(c,m,p,fps) {
    const inside=b=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;
    const name=m.buildings.find(inside)?.name || (inside(m.estate)?"庄园庭院":"外围山林");
    const y=fps?26:6;
    rect(c,"#0d1d19e6",6,y,98,15);rect(c,"#a6edb9",6,y,2,15);
    c.fillStyle="#f0f7ed";c.font="bold 9px sans-serif";c.textAlign="left";c.fillText("山区别墅 · "+name,12,y+11);
  }
  return {ground,cover,roof,floor,overview,label};
})();
