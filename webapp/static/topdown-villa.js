"use strict";

// The helicopter faces east. These same footprints drive route validation,
// collision, sight and rendering. The two west banks shelter the tail access.
const villaPadProps = [
  ["toolCases",-74,-21,42,18],
  ["snowBarrier",-74,21,42,18],
  ["drums",-78,-43,24,14],
  ["serviceCart",80,40,30,20],
];

// Reserve the bridge rails before routing through the traversable forest.
function villaAirfields(summit, estate, drops, escapes, settings, random, pass) {
  const step = 25, size = 2000 / step;
  const index = p => Math.round(p.y/step)*size + Math.round(p.x/step);
  const point = i => ({x:(i%size)*step, y:Math.floor(i/size)*step});
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const cx = estate.x+estate.w/2, cy = estate.y+estate.h/2;
  const walkable = new Uint8Array(size*size);
  const start = index(drops[0]);
  const sectors = Array.from({length:8}, () => []);
  for (let i=0;i<walkable.length;i++) {
    const p=point(i);
    const wall = Math.hypot(Math.max(0,Math.abs(p.x-cx)-estate.w/2),
      Math.max(0,Math.abs(p.y-cy)-estate.h/2));
    const cliff = summit.distance(p.x,p.y);
    // Include the player radius and the half-step between adjacent samples.
    if (wall<30 || cliff<28) continue;
    if (Math.abs(p.y-pass.y)>=82 || Math.abs(p.x-pass.x)>=pass.width/2+30) walkable[i]=1;
    if (cliff<112 || wall<170 || drops.some(q=>dist(q,p)<600) || escapes.some(q=>dist(q,p)<240)) continue;
    const sector = (Math.round(Math.atan2(p.y-cy,p.x-cx)*4/Math.PI)+8)%8;
    sectors[sector].push(i);
  }

  const queue = new Int32Array(walkable.length);
  const offsets = [-1,1,-size,size,-size-1,-size+1,size-1,size+1];
  function flood(open,goal) {
    const prev = new Int32Array(open.length).fill(-1);
    if (!open[start]) return prev;
    prev[start]=start;
    queue[0]=start;
    let tail=1;
    for (let head=0;head<tail;head++) {
      const i=queue[head];
      if (i===goal) break;
      for (const delta of offsets) {
        const next=i+delta;
        if (open[next] && prev[next]===-1) {
          prev[next]=i;
          queue[tail++]=next;
        }
      }
    }
    return prev;
  }
  function route(prev,goal) {
    const path=[];
    for (let i=goal;i!==start;i=prev[i]) path.push(i);
    path.push(start);
    return path.reverse();
  }
  const first=flood(walkable);
  // The south gate opens directly onto this exterior stretch of road.
  const road=index({x:cx,y:estate.y+estate.h+70});
  if (first[road]===-1 || drops.some(p=>first[index(p)]===-1)) return [];
  function approaches(pad) {
    // End at the cabin door, one grid step south of the occupied H. Reserve
    // enough room for diagonal segments to clear the hull and actor radius.
    const goal=pad+size;
    const access=walkable.slice();
    access.fill(0,pad-2,pad+3);
    // Inflate by the actor radius plus half a grid step so diagonal edges
    // cannot clip a corner. Keep a separate, sheltered approach from the west.
    for(const [,x,y,w,h] of villaPadProps) {
      for(let j=Math.ceil((y-h/2-19)/step);j<=(y+h/2+19)/step;j++) {
        for(let i=Math.ceil((x-w/2-19)/step);i<=(x+w/2+19)/step;i++) access[pad+j*size+i]=0;
      }
    }
    const entry=pad-5;
    const west=flood(access,entry);
    if(west[entry]===-1) return null;
    const center=point(pad);
    const tailRoute=[drops[0],...route(west,entry).slice(1).map(point),
      {x:center.x-83,y:center.y},{x:center.x-45,y:center.y}];
    const inbound=flood(access,goal);
    if(inbound[goal]===-1) return null;
    const direct=route(inbound,goal);
    // Prefer a wide flank. On narrow shoulders still require at least two
    // grid steps of separation, except near the shared start and destination.
    for (const radius of [3,1]) {
      const open=access.slice();
      const end=radius+3;
      for (const i of direct.slice(end,-end)) {
        for(let row=i-radius*size;row<=i+radius*size;row+=size) {
          open.fill(0,row-radius,row+radius+1);
        }
      }
      const second=flood(open,goal);
      if (second[goal]!==-1)
        return {tailRoute,routes:[direct,route(second,goal)].map(path=>[drops[0],...path.slice(1).map(point)])};
    }
    return null;
  }
  function clearPad(p) {
    // Probe the rim as well as the sentry ring on irregular cliff faces.
    for(let i=0;i<32;i++) {
      const dx=Math.cos(i*Math.PI/16), dy=Math.sin(i*Math.PI/16);
      if (summit.distance(p.x+112*dx,p.y+112*dy)<12 ||
          summit.distance(p.x+68*dx,p.y+68*dy)<(settings.guardCliff??35)+7) return false;
    }
    return true;
  }
  const take = list => list.splice(Math.floor(random()*list.length),1)[0];
  const sites=[];
  // Draw sectors before coordinates so the larger southern shelf cannot
  // dominate the smaller northern and lateral clearings.
  // Revisit a sector only after trying all others on a narrow plateau.
  const count=settings.villaPickups??3;
  while (sites.length<count) {
    const groups=sectors.filter(group=>group.length);
    if (!groups.length) break;
    while (groups.length && sites.length<count) {
      const group=take(groups);
      let retry;
      while (group.length) {
        // Keep the next sector's random draw stable if a bridge displaces a pad.
        const goal=retry===undefined ? take(group) : group.splice((retry+=137)%group.length,1)[0];
        const p=point(goal);
        if (dist(p,pass)<220) {retry=goal;continue;}
        if (first[goal]===-1 || sites.some(s=>dist(s.p,p)<300) || !clearPad(p)) continue;
        const paths=approaches(goal);
        if (!paths) continue;
        sites.push({p,...paths});
        break;
      }
    }
  }
  return sites;
}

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
  const spread=settings.jumpSpread??110;
  const jumpRight=settings.jumpSide==="右上" || (settings.jumpSide!=="左上" && int(0,1)===1);
  const playerSpawn=point((jumpRight?1670:330)+int(-24,24),300+int(-18,18));
  const drops=[playerSpawn,point(playerSpawn.x-spread,playerSpawn.y+32),point(playerSpawn.x+spread,playerSpawn.y+54)];
  const escapes = [point(1320,290),point(1810,gate-128)].slice(0,settings.villaExits);
  const pass = {x:cx+bend,y:1688,width:lane};
  // Meet on the north shoulder so the squad never has to cross the bridge.
  const roadPickup = {x:pass.x-7,y:pass.y-104,id:"G1",road:true};
  const edges = roads.flatMap(({points,width})=>points.slice(1).map(([u,v],i)=>{
    const [x,y] = points[i], dx=u-x, dy=v-y;
    return (a,b,margin) => {
      const k=Math.max(0,Math.min(1,((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy)));
      return Math.hypot(a-x-dx*k,b-y-dy*k)<width/2+margin;
    };
  }));
  const clearings = [...drops,...escapes];
  let summit = window.villaSummit.create(seed,settings,clearings,roads,pass);
  let sites = villaAirfields(summit,estate,drops,escapes,settings,random,pass);
  if (sites.length<(settings.villaPickups??3)) {
    // Extreme cliff settings can pinch the only flank. Reserve a continuous
    // shoulder on the drop side and south, without cutting a path through trees.
    const shoulder = [...clearings];
    for (let t=300;t<=1700;t+=200) {
      shoulder.push(point(jumpRight?1700:300,t),point(t,1700));
    }
    summit = window.villaSummit.create(seed,settings,shoulder,roads,pass);
    sites = villaAirfields(summit,estate,drops,escapes,settings,random,pass);
  }
  const pickups = sites.map(site=>site.p);
  const roll = int(1,pickups.length);
  const selected = settings.villaPickup || roll;
  const pickup = {...pickups[selected-1],id:"R"+selected};
  const {routes:pickupRoutes,tailRoute} = sites[selected-1];
  const pickupAccess = pickupRoutes[0].at(-1);
  // Find a broad lip of the actual south cliff, away from the landing pad.
  let sled, best=-Infinity;
  for(let x=480;x<=1520;x+=32) {
    if(Math.abs(x-pass.x)<310) continue;
    let y=1950;
    while(y>bottom+80 && summit.distance(x,y)<58) y-=4;
    const clearance=Math.min(summit.distance(x-42,y),summit.distance(x+42,y));
    const score=Math.min(58,clearance)-Math.abs(x-(cx-Math.sign(bend)*380))*.025;
    if (score>best && Math.hypot(pickup.x-x,pickup.y-y)>204) {
      sled=point(x,y);best=score;
    }
  }
  // Rank jittered cells by a continuous field so nearby crowns form connected woods.
  const cells = [];
  for (let y=28;y<2000;y+=58) for (let x=28;x<2000;x+=58) {
    const u=x+int(-18,18),v=y+int(-18,18);
    if (summit.distance(u,v)<48) continue;
    if (u>left-48 && u<right+48 && v>top-48 && v<bottom+48) continue;
    if (clearings.some(p=>Math.hypot(u-p.x,v-p.y)<112) || edges.some(hit=>hit(u,v,35))) continue;
    if (covers.some(b=>u>b.x-28 && u<b.x+b.w+28 && v>b.y-28 && v<b.y+b.h+28)) continue;
    cells.push({u,v,rank:Math.cos(u/137+v/92)+Math.sin(v/74-u/180)+random()*1.4});
  }
  cells.sort((a,b)=>b.rank-a.rank);
  // Moving the active pad must not reroll unrelated forest cells.
  const descent=(x,y,margin)=>y>pass.y && Math.abs(x-pass.x)<lane/2+margin;
  const forest = cells.filter(({u,v})=>Math.hypot(u-pickup.x,v-pickup.y)>=112 &&
    Math.hypot(u-sled.x,v-sled.y)>=108 &&
    !descent(u,v,35) && !(Math.abs(u-pass.x)<165 && Math.abs(v-pass.y)<87));
  for (const {u,v} of forest.slice(0,Math.round(forest.length*settings.villaForest/100))) {
    brush.push({kind:"brush",x:u-34,y:v-34,w:68,h:68});
  }
  // Furnish after generation so these placements never change the forest or mission seed.
  const furniture = [];
  function place(prop, x, y, w, h, hp, options) {
    const item = {prop, kind:hp ? "wood" : prop, x:x-w/2, y:y-h/2, w, h, ...options};
    if (hp) {
      item.hp = item.maxHp = hp;
      // Keep a render reference after damageWood removes the collider.
      furniture.push(item);
    }
    covers.push(item);
    return item;
  }
  for (const room of buildings) {
    const {x,y} = room.waypoints[0];
    const put = (type,dx,dy,w,h,hp) => place(type,x+dx,y+dy,w,h,hp);
    // Keep both axes clear for doors, meeting stops and the four escort slots.
    if (room.main) {
      put("shelf",-94,-72,54,10,80);
      put("desk",-91,-43,36,14,60);
      put("chair",-91,-59,10,10,20);
      put("safe",-117,-50,12,16);
      put("sofa",-93,68,44,16,60);
      put("coffee",-93,39,26,12,36);
      put("plant",-117,33,12,12,20);
      put("meeting",93,-44,46,26,80);
      put("screen",93,-73,40,8,44);
      put("bed",87,58,30,36,60);
      put("chest",114,70,18,12,44);
      put("plant",115,33,12,12,20);
      for (const side of [-1,1]) {
        put("plant",side*44,-65,14,14,20);
        put("screen",side*39,48,24,8,44);
      }
      continue;
    }
    const edge = room.h/2-17;
    if (room.name==="车库") {
      put("tools",-16,-edge,48,14,60);
      put("crate",30,-edge,20,16,44);
      put("tires",18,edge,36,14,44);
    } else if (room.name==="门卫室") {
      put("radio",-14,-edge,46,14,44);
      put("safe",32,-edge,14,16);
      put("weapons",12,edge,44,12,60);
    } else if (room.name==="附楼") {
      for (const dx of [-30,0,30]) put("crate",dx,-edge,22,16,44);
      put("shelf",0,edge,60,12,80);
    } else if (room.name==="东厢房") {
      put("desk",-12,-edge,36,14,60);
      put("shelf",10,edge,52,12,80);
      put("plant",32,-edge,12,12,20);
    } else {
      put("bed",-19,-edge,32,16,60);
      put("chest",13,-edge,20,12,44);
      put("sofa",10,edge,40,14,60);
    }
  }
  // Stagger cover around the drive, clear of the gate sightlines and VIP stops.
  function planter(dx,dy,width) {
    place("planter",cx+dx,cy+dy,width,20,0,{low:true,seeThrough:true});
  }
  for (const side of [-1,1]) {
    planter(side*100,-254,84);
    planter(side*83,-6,54);
    place("bench",cx+side*110,cy-236,32,10,44);
    place("pillar",cx+side*53,bottom-21,16,16);
  }
  planter(-90,66,46);
  planter(122,230,64);
  place("fountain",cx,cy+123,44,44);
  place("car",cx-132,cy+192,24,52,0,{palette:5});
  const escapeCar=place("car",cx+140,cy+151,24,52,0,{escape:true});
  const helicopter=place("helicopter",pickup.x+2,pickup.y,50,26,0,{hp:75,maxHp:75,overhang:38});
  const padCovers=villaPadProps.map(([kind,x,y,w,h])=>place(kind,pickup.x+x,pickup.y+y,w,h,0));
  for(const side of [-1,1]) {
    place("rail",pass.x+side*(lane/2+1),pass.y,8,112,0,{low:true,seeThrough:true});
  }
  place("booth",cx-87,bottom-100,38,32);
  place("crate",cx-123,bottom-94,20,20,44);
  // Match the cleared surfaces in ground() and terrace() at boot contact only.
  const cars = covers.filter(b=>b.kind==="car");
  function onSnow(x,y) {
    if (Math.hypot(x-pickup.x,y-pickup.y)<69 ||
        descent(x,y,2) || edges.some(hit=>hit(x,y,2))) return false;
    const u=Math.abs(x-cx), v=y-cy;
    if (u>w/2 || Math.abs(v)>h/2) return true;
    if (buildings.some(b=>x>b.x-12 && y>b.y-12 && x<b.x+b.w+12 && y<b.y+b.h+12)) return false;
    if (cars.some(b=>x>b.x-14 && x<b.x+38 && y>b.y-13 && y<b.y+65)) return false;
    if (u<111 && v>-37 && v<26) return false;
    if (u>78 && u<180 && v>116 && v<133) return false;
    if (u>19 && u<101 && v>-224 && v<-207) return false;
    const radius=Math.hypot(u,v-123);
    return radius<35 || radius>80;
  }
  // Accumulated drifts retain the prevailing wind at map creation.
  const snowWind = (settings.windAngle ?? 18)*Math.PI/180;
  return {villa:true, snow:["小雪","大雪"].includes(settings.weather ?? "大雪"), snowWind, onSnow, summit, layout:"山区别墅", seed, estate, roads, drops, pickups, pickup, pickupRoutes, escapes, gaps, furniture,
    pass, roadPickup, sled, pickupAccess, tailRoute, padCovers, helicopter, escapeCar, buildings, playerSpawn, covers, brush, grounds:[], sites:[], zones:[], safes:[], patrolSeeds:[], safeCandidates:[]};
};

window.createVillaFootprints = function createVillaFootprints(world) {
  const marks = new Array(256);
  const right = new WeakSet();
  let head = 0, count = 0;

  function plant(actor, angle, enemy, time, showMark = true) {
    const side = right.has(actor) ? -1 : 1;
    if (side > 0) right.add(actor);
    else right.delete(actor);
    const x = actor.x - Math.sin(angle) * side * 3;
    const y = actor.y + Math.cos(angle) * side * 3;
    if (!world.onSnow(x,y)) return false;
    if (!showMark) return true;
    const mark = marks[head] ??= {};
    mark.x = x;
    mark.y = y;
    mark.angle = angle + side * .12;
    mark.enemy = enemy;
    mark.time = time;
    const running = actor.sprinting || (enemy && Math.hypot(actor.vx,actor.vy) > 55);
    mark.depth = actor.sneaking ? .6 : running ? 1.3 : 1;
    head = (head + 1) % marks.length;
    count = Math.min(marks.length, count + 1);
    return true;
  }

  function draw(c, cx, cy, w, h, time, settings, heavy, visible) {
    const life = heavy ? settings.heavySnowLife : settings.snowLife;
    if (!life || !settings.footprintAlpha || !world.snow) {
      count = 0;
      return;
    }
    if (!count) return;
    const hold = Math.min(life, settings.footprintHold);
    c.save();
    // Newest first. Once a mark expires, all remaining entries are older.
    for (let i = 0; i < count; i++) {
      const mark = marks[(head + marks.length - 1 - i) % marks.length];
      const age = time - mark.time;
      if (age >= life) {
        count = i;
        break;
      }
      const x = mark.x - cx, y = mark.y - cy;
      if (x < -3 || y < -3 || x > w + 3 || y > h + 3) continue;
      if (mark.enemy && !visible(mark.x,mark.y)) continue;
      const fade = age <= hold ? 1 : (life - age) / (life - hold);
      c.globalAlpha = settings.footprintAlpha / 100 * mark.depth * fade;
      c.fillStyle = "#233e54";
      c.beginPath();
      c.ellipse(x,y,2.2,1.1,mark.angle,0,Math.PI*2);
      c.fill();
      c.fillStyle = "#f3fbff";
      c.beginPath();
      c.ellipse(x+.55,y+.9,1.9,.55,mark.angle,0,Math.PI*2);
      c.fill();
    }
    c.restore();
  }
  return { plant, draw };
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
  function disc(c,color,x,y,r) {
    c.fillStyle=color;
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
  }
  function foliage(c,x,y,r) {
    disc(c,"#1e3529",x,y,r);
    for(let i=0;i<9;i++) {
      const d = r*(i%3===0 ? .27 : .6);
      disc(c,["#66834b","#34583c","#4b703f"][i%3],
        x+Math.sin(i*2.4)*d,y+Math.cos(i*2.4)*d-r*.13,r*.39);
    }
    disc(c,"#a7b769",x-r*.24,y-r*.42,r*.22);
  }
  function terrace(c,m,cx,cy) {
    // Paved paths, inset edging and planting beds under the solid objects.
    for (const b of m.covers) {
      if (b.kind==="planter") {
        rect(c,"#414834",b.x-3,b.y-3,b.w+6,b.h+6);
        rect(c,"#a4997d",b.x-2,b.y-2,b.w+4,b.h+4);
      } else if (b.kind==="car") {
        const x=b.x-9, y=b.y-8;
        rect(c,"#555951",x-3,y-3,48,74);
        rect(c,"#73736a",x,y,42,68);
        for (const edge of [x+2,x+38]) rect(c,"#d4c9a5",edge,y+2,2,64);
        rect(c,"#d4c9a5",x+2,y+2,38,2);
        for (const dx of [9,29]) rect(c,"#35372d66",x+dx,y+15,4,51);
      }
    }
    for (const side of [-1,1]) {
      for(let i=0;i<7;i++) {
        const x=cx+side*(87+i*14);
        rect(c,"#48483166",x-6,cy+118,13,13);
        rect(c,i%2?"#b1a88d":"#9c947d",x-6,cy+117,12,12);
      }
      for(let i=0;i<6;i++) {
        const x=cx+side*(27+i*13);
        rect(c,"#bbb292",x-6,cy-222,12,13);
      }
    }
    for(let i=0;i<24;i++) {
      const a=i*Math.PI/12, u=Math.cos(a), v=Math.sin(a);
      path(c,[[cx+43*u,cy+123+43*v],[cx+73*u,cy+123+73*v]],"#48453461",1);
      if(i%3===0) disc(c,"#d7c99f",cx+67*u,cy+123+67*v,2);
    }
  }
  // Follow each bend with two worn lanes, leaving snow on the shoulders.
  function plowed(c, road) {
    const {points,width}=road;
    for(const side of [-1,1]) {
      const offsets=points.map(([x,y],i)=>{
        const [u,v]=points[Math.max(0,i-1)], [a,b]=points[Math.min(points.length-1,i+1)];
        const d=side/Math.hypot(a-u,b-v);
        return n=>[x-(b-v)*n*d,y+(a-u)*n*d];
      });
      for(const wheel of [-1,1]) {
        const track=offsets.map(p=>p(width*.24+wheel*5));
        path(c,track,"#35445448",4);
        path(c,track,"#31384355",1.5);
      }
    }
  }
  // Sample a cross-section along a straight or curved edge. Each strip
  // shares the same crest, with fine erosion along its outer edge.
  function bank(c, length, depth, point, rand, taper=18) {
    const count=Math.ceil(length/2);
    if(count<2 || depth<1) return;
    const phase=rand()*6.28, samples=[];
    for(let i=0;i<=count;i++) {
      const s=length*i/count;
      const swell=.86+.26*Math.sin(s*.061+phase)+.15*Math.sin(s*.133-phase)+.07*Math.sin(s*.29);
      const end=Math.min(1,s/taper,(length-s)/taper);
      samples.push([s,(depth*swell+(rand()-.5)*Math.min(3,depth*.35))*end]);
    }
    function strip(lo,hi,color) {
      c.beginPath();
      for(const [s,w] of samples) c.lineTo(...point(s,w*hi,w));
      for(let i=count;i>=0;i--) {
        const [s,w]=samples[i];
        c.lineTo(...point(s,w*lo,w));
      }
      c.fillStyle=color;
      c.fill();
    }
    strip(0,1.23,"#4b718a1e");
    strip(0,1.08,"#617f984f");
    strip(0,.93,"#ccdfebe6");
    strip(.08,.69,"#e5f1f7da");
    strip(.2,.42,"#fbfcf8bd");
    strip(0,.09,"#7792a96b");
  }

  function roadSnow(c, road, rand) {
    const {points,width}=road;
    const depth=width>32?10:width>20?5:3;
    // Intersect the adjacent offsets at each bend so the ridge is continuous.
    const segments=points.slice(1).map(([x,y],i)=>{
      const dx=x-points[i][0], dy=y-points[i][1], length=Math.hypot(dx,dy);
      return {nx:-dy/length,ny:dx/length,length};
    });
    let length=0;
    const joints=points.map(([x,y],i)=>{
      const a=segments[i-1]??segments[0], b=segments[i]??a;
      if(i) length+=a.length;
      const k=1/(1+a.nx*b.nx+a.ny*b.ny);
      return {x,y,s:length,nx:(a.nx+b.nx)*k,ny:(a.ny+b.ny)*k};
    });
    for(const side of [-1,1]) bank(c,length,depth,(s,h)=>{
      let i=1;
      while(i<joints.length-1 && joints[i].s<s) i++;
      const a=joints[i-1], b=joints[i], t=(s-a.s)/(b.s-a.s);
      const offset=side*(width/2+h-.5);
      return [(a.x+a.nx*offset)*(1-t)+(b.x+b.nx*offset)*t,
              (a.y+a.ny*offset)*(1-t)+(b.y+b.ny*offset)*t];
    },rand,12);
  }

  function shelteredSnow(c,m,rand) {
    const angle=m.snowWind ?? Math.PI/10;
    const windX=Math.sin(angle), windY=Math.cos(angle);
    function lee(b,vertical,doors) {
      const wind=vertical?windX:windY, sign=Math.sign(wind);
      const start=vertical?b.y:b.x, length=vertical?b.h:b.w;
      const edge=vertical?b.x+(sign>0?b.w:0):b.y+(sign>0?b.h:0);
      const depth=Math.sqrt(Math.abs(wind))*(doors?30:17);
      const point=(s,h)=>vertical?[edge+sign*h,s]:[s,edge+sign*h];
      const door=doors?.find(d=>!!d.lateral===vertical && Math.abs((vertical?d.x:d.y)-edge)<=4);
      const segment=(a,b)=>bank(c,b-a,depth,(s,h)=>point(a+s,h),rand);
      if(door) {
        const mid=vertical?door.y:door.x;
        segment(start,mid-door.width/2-2);
        segment(mid+door.width/2+2,start+length);
      } else segment(start,start+length);
    }
    for(const b of m.covers) if(b.kind==="stone") lee(b,b.h>b.w);
    for(const b of m.buildings) {
      lee(b,false,b.doors);
      lee(b,true,b.doors);
    }
  }

  function thresholdSnow(c,b,d,rand) {
    // Work in doorway coordinates, with +Y pointing away from the room.
    const sign=d.lateral?Math.sign(d.x-b.x-b.w/2):Math.sign(d.y-b.y-b.h/2);
    const half=d.width*.46, reach=b.main?33:24;
    c.save();
    c.translate(d.x,d.y);
    c.rotate(d.lateral?-sign*Math.PI/2:sign>0?0:Math.PI);
    c.translate(0,4);
    const packed=c.createLinearGradient(0,0,0,reach);
    packed.addColorStop(0,"#8b9faadc");
    packed.addColorStop(.38,"#9eafb7ef");
    packed.addColorStop(1,"#849aa600");
    c.beginPath();
    for(const side of [-1,1]) for(let i=0;i<=12;i++) {
      const t=side<0?i/12:1-i/12;
      c.lineTo(side*(half*(.9+t*.4)+rand()*2),t*reach);
    }
    c.fillStyle=packed;
    c.fill();
    for(let i=0;i<65;i++) {
      const y=rand()*reach, x=(rand()+rand()-1)*half;
      c.globalAlpha=1-y/reach;
      path(c,[[x,y],[x+rand()*2-1,y+1+rand()*3]],i%3?"#455a6666":"#f2fbff99",.7+rand()*1.4);
    }
    c.restore();
  }

  function padSnow(c,p,rand) {
    // Leave bare stretches of pavement between the remnants of cleared snow.
    for(let start=0;start<Math.PI*2;) {
      const arc=Math.min(.33+rand()*.95,Math.PI*2-start);
      const inset=.21+rand()*.24;
      bank(c,arc*67,9+rand()*7,(s,h,w)=>{
        const a=start+s/67, r=67-w*inset+h;
        return [p.x+Math.cos(a)*r,p.y+Math.sin(a)*r];
      },rand,12);
      for(let i=0;i<arc*23;i++) {
        const a=start+rand()*arc, r=66-rand()*8;
        const x=p.x+Math.cos(a)*r, y=p.y+Math.sin(a)*r;
        path(c,[[x,y],[x+rand()*2-1,y+rand()*2]],"#dcebf3a1",.6+rand());
      }
      start+=arc+.05+rand()*.22;
    }
  }
  // Bake one height sample per four world pixels. The extra border lets
  // central differences use the same spacing right up to the map edge.
  function snowRelief(c, seed, overview) {
    const n=500, stride=n+2, height=new Float32Array(stride*stride);
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const values=new Float32Array(256*256);
    for(let i=0;i<values.length;i++) values[i]=random()*2-1;
    const smooth=t=>t*t*(3-2*t);
    const mix=(a,b,t)=>a+(b-a)*t;
    function noise(x,y) {
      const i=Math.floor(x), j=Math.floor(y);
      const a=i&255, b=(i+1)&255, top=(j&255)*256, bottom=((j+1)&255)*256;
      const t=smooth(x-i);
      return mix(mix(values[top+a],values[top+b],t),
                 mix(values[bottom+a],values[bottom+b],t),smooth(y-j));
    }
    for(let j=0,k=0;j<stride;j++) for(let i=0;i<stride;i++,k++) {
      const x=i*4-2, y=j*4-2;
      const u=x*.96-y*.28, v=y*.96+x*.28;
      const drift=noise(u/155+21,v/118);
      const swell=noise((x+y*.53)/71,(y-x*.53)/71+43);
      // Bend the wind direction locally and let ridges die out in quiet patches.
      const exposure=noise(x/104+74,y/86)+.32*noise(u/43,v/39+87);
      const wind=smooth(Math.max(0,Math.min(1,(exposure+.06)*1.6)));
      const cross=v+21*drift+7*swell+3.8*noise(x/25,y/25+127);
      const ripple=noise(u/41,cross/13+61)+.48*noise(u/19+135,(cross-u*.12)/7);
      const powder=.48*noise(u/29+101,v/23)+.15*noise(u/12,v/9+31);
      height[k]=8*drift+2.6*swell+powder+wind*2.15*ripple;
    }

    const tile=document.createElement("canvas");
    tile.width=tile.height=n;
    const brush=tile.getContext("2d"), ink=brush.createImageData(n,n);
    const rgba=ink.data;
    for(let y=1,k=0;y<=n;y++) for(let x=1;x<=n;x++,k+=4) {
      const i=y*stride+x;
      // Project the local slope onto the upper-left light direction.
      const slope=(height[i+1]-height[i-1])*.55+(height[i+stride]-height[i-stride])*.84;
      const light=slope/(8+Math.abs(slope)*2);
      rgba[k]=light>0?255:52;
      rgba[k+1]=light>0?253:83;
      rgba[k+2]=light>0?245:117;
      rgba[k+3]=Math.abs(light)*(light>0?530:235);
    }
    brush.putImageData(ink,0,0);
    c.save();
    c.imageSmoothingEnabled=true;
    c.imageSmoothingQuality="high";
    c.drawImage(tile,0,0,2000,2000);
    c.restore();
    if(overview) return;

    // Reuse the small buffer for fine grain at native resolution. Only
    // the grain repeats, never the drifts or the wind-sculpted surface.
    for(let k=0;k<rgba.length;k+=4) {
      const grain=random();
      rgba[k]=rgba[k+1]=rgba[k+2]=grain<.32?49:255;
      rgba[k+3]=grain<.32?(.32-grain)*17:grain>.988?41:(grain-.32)*18;
    }
    brush.putImageData(ink,0,0);
    rect(c,c.createPattern(tile,"repeat"),0,0,2000,2000);
  }
  function polygon(c,ink,points) {
    c.beginPath();
    for(const p of points) c.lineTo(...p);
    c.fillStyle=ink;c.fill();
  }
  function reflector(c,x,y,ink) {
    const g=c.createRadialGradient(x,y,0,x,y,11);
    g.addColorStop(0,ink);g.addColorStop(1,ink+"00");
    disc(c,g,x,y,11);disc(c,"#fff5d2",x,y,1.7);
  }
  // Project only the painted road below the deck. Its centre stays on the
  // vehicle path, while the lane marks and verge posts recede together.
  function downhill(c,{x,y,width},snow,rand) {
    c.save();c.translate(x,y+56);
    const half=width/2, end=268;
    const scale=v=>1/(1+v*.0025);
    const edge=v=>half*scale(v);
    const surface=c.createLinearGradient(0,0,0,end);
    surface.addColorStop(0,snow?"#788590":"#606466");
    surface.addColorStop(.46,snow?"#626f82":"#515655");
    surface.addColorStop(1,snow?"#98aab8":"#666d68");
    const sideLine=(u)=>Array.from({length:35},(_,i)=>[u*scale(i*8),i*8]);
    polygon(c,surface,[...sideLine(half),...sideLine(-half).reverse()]);
    for(let v=6;v<end;v+=29*scale(v)) rect(c,"#efd182bc",-scale(v),v,2*scale(v),15*scale(v));
    for(const side of [-1,1]) {
      c.save();c.scale(side,1);
      for(const u of [.31,.73]) {
        path(c,sideLine(half*u),"#14233830",4);
        path(c,sideLine(half*u),"#21334441",1.2);
      }
      path(c,sideLine(half-5),"#edf3edb3",1);
      // Two staggered spurs close around the road, with a snow lip on
      // the uphill faces and a cast shadow on the inner cut.
      const phase=rand()*6.28, reach=side<0?61:43;
      const ridge=v=>edge(v)+18+reach*Math.exp(-Math.max(0,v)/(46+side*12))+
        8*Math.sin(v/24+phase)+4*Math.sin(v/7+side)+side*5;
      const spine=[];
      for(let v=-25;v<end;v+=4) spine.push([ridge(v)+(rand()-.5)*6,v]);
      const strip=(a,b,color)=>polygon(c,color,[
        ...spine.map(([u,v])=>[u+a,v]),...spine.map(([u,v])=>[u+b,v+3]).reverse()]);
      strip(-10,39,"#22345021");
      strip(-4,30,"#23385347");
      strip(0,24,snow?"#829ab0":"#4c5749");
      strip(8,26,snow?"#a4bacb":"#626e55");
      for(let i=0;i<58;i++) {
        const v=-18+rand()*224, r=4+rand()*11, u=ridge(v)+rand()*(v<46?36:21);
        const crest=[[u-r,v],[u-r*.62,v-r*.57],[u+r*.26,v-r*.87],[u+r,v-r*.24]];
        polygon(c,"#25375060",[[u-r,v],[u+r,v-r*.2],[u+r*.64,v+r*.67],[u-r*.67,v+r*.43]]);
        polygon(c,i%3?"#516375":"#374758",[...crest,[u+r*.5,v+r*.32],[u-r*.6,v+r*.28]]);
        polygon(c,snow?(i%3?"#d6e5ec":"#aec4d5"):"#899085",[...crest,[u+r*.2,v-r*.16],[u-r*.64,v+r*.08]]);
      }
      if(snow) {
        bank(c,end+20,14,(v,h)=>[ridge(v-20)+19+h,v-20],rand,37);
        bank(c,end,7,(v,h)=>[edge(v)+h-.8,v],rand,10);
      }
      for(let v=14;v<end;v+=27*scale(v)) {
        const k=scale(v), u=edge(v)+2;
        rect(c,"#19263766",u,v,8*k,4*k);
        rect(c,"#29394b",u-2*k,v-5*k,4*k,9*k);
        rect(c,"#ffbd42",u-2*k,v-4*k,4*k,3*k);
        rect(c,"#ffedb4",u-2*k,v-4*k,3*k,k);
      }
      c.restore();
    }
    c.restore();
  }

  function bridge(c,{x,y,width},snow,rand) {
    const half=width/2;
    c.save();c.translate(x,y);
    // An ice channel cut into scree, with the road deck spanning both banks.
    for(const side of [-1,1]) {
      c.save();c.scale(side,1);
      const curve=u=>side*9*Math.sin(u*.044)+4*Math.sin(u*.105);
      for(const [depth,color] of [[38,"#506273"],[32,"#354659"],[24,"#1f3240"],[18,snow?"#6e99af":"#496974"]]) {
        const rim=[];
        for(let u=0;u<=166;u+=5) {
          const v=curve(u),r=depth*Math.min(1,(170-u)/64);
          rim.push([u,v+r*(1-rand()*.26)]);
          rim.unshift([u,v-r*(1-rand()*.26)]);
        }
        polygon(c,color,rim);
      }
      for(let i=0;i<78;i++) {
        const u=half+rand()*119, v=curve(u), k=Math.min(1,(170-u)/65);
        const d=i%2?1:-1, r=4+rand()*11, a=v+d*(17+rand()*21)*k;
        const rock=[[u-r,a],[u-r*.5,a-r*.75],[u+r*.32,a-r],[u+r,a-r*.2],[u+r*.4,a+r*.45],[u-r*.6,a+r*.52]];
        polygon(c,"#2130447a",rock.map(([x,y])=>[x+3,y+5]));
        polygon(c,i%3?"#536071":"#394657",rock);
        polygon(c,snow?(i%4?"#ccdae3":"#95adbf"):"#889083",rock.slice(0,4).concat([[u-2,a+1]]));
        const b=v+(rand()-.5)*20*k;
        path(c,[[u,b],[u-4,b+2],[u-10,b+1]],i%2?"#eafaff75":"#173d5c66",.9);
      }
      rect(c,"#1422347d",half,-41,11,95);
      rect(c,"#253445",0,-56,half+4,112);
      rect(c,"#616e7a",0,-53,half,106);
      for(let j=-52;j<52;j+=13) {
        rect(c,"#91a3ad",0,j,half,1);
        rect(c,"#354451",0,j+1,half,1);
      }
      for(const u of [half*.31,half*.73]) rect(c,"#17243135",u-2,-57,4,114);
      rect(c,"#e6c778",0,-54,1,108);
      rect(c,"#d9e4e9",half-6,-52,1,104);
      for(const v of [-52,52]) {
        rect(c,"#26303b",half+4,v-5,10,11);
        reflector(c,half+9,v,"#ff832e");
        for(let u=3;u<half-6;u+=6) path(c,[[u,v-2],[u+3,v+2]],"#ffc952",3);
      }
      c.restore();
    }
    c.restore();
  }
  function brokenDeck(c,p) {
    const w=p.gap.w/2, h=p.gap.h/2;
    // Exposed channel, with the shadow of the remaining girders on the ice.
    rect(c,"#172938",-w,-h,w*2,h*2);
    polygon(c,"#396479",[[-w,-11],[-12,-7],[w,-14],[w,12],[6,15],[-w,8]]);
    for(let i=0;i<28;i++) {
      const x=Math.sin(i*7)*w*.86,y=Math.cos(i*17)*11;
      path(c,[[x-6,y+1],[x,y],[x+5,y+1]],i%4?"#9edcf354":"#eefbffaa",.8);
    }
    for(const side of [-1,1]) {
      c.save();c.scale(side,side);c.translate(0,-h);
      const rim=[];
      for(let i=0;i<=12;i++) rim.push([w*(i/6-1),Math.sin(i*7.9+side)*4-2]);
      polygon(c,"#0e1a23",rim.map(([x,y])=>[x,y+8]).concat([[w,-6],[-w,-6]]));
      polygon(c,"#303239",rim.concat([[w,-9],[6,-18],[-w,-8]]));
      path(c,rim,"#8c8171",2);
      for(let i=1;i<12;i++) {
        const [x,y]=rim[i];
        const u=x+Math.sin(i*17)*5;
        path(c,[[x,y-2],[u,y+4],[u-2,y+5+i%6]],"#192129",1.6);
        rect(c,"#ad7551",u-2,y+4+i%6,1,2);
        const a=Math.sin(i*21)*7;
        path(c,[[x,y],[x+a,y-7],[x+a*.6,y-12-i%6]],"#161c22",1);
        polygon(c,i%2?"#535259":"#191e22",[[x-4,y-4],[x+2,y-9],[x+3,y-5],[x,y-2]]);
      }
      path(c,[[-w+4,-11],[-w+4,1],[-w+13,11],[-w+12,18]],"#0a121b",6);
      path(c,[[-w+3,-11],[-w+3,2],[-w+12,12]],"#8d9395",2);
      path(c,[[-w+4,-4],[-w+4,1]],"#e89032",3);
      polygon(c,"#20252b",[[2,6],[12,4],[16,10],[8,13],[1,11]]);
      polygon(c,"#61616a",[[2,6],[12,4],[16,10],[5,9]]);
      c.restore();
    }
  }
  function burntPad(c,t) {
    // Fractures cut across the yellow ring and the landing lights go dark.
    for(let i=0;i<8;i++) {
      c.save();c.rotate(i*Math.PI/4);
      const soot=c.createRadialGradient(55,0,1,55,0,15);
      soot.addColorStop(0,"#211d20");soot.addColorStop(1,"#29222600");
      disc(c,soot,55,0,15);
      rect(c,"#130f11",54,-3,6,6);
      rect(c,"#635d5a",56,-2,2,1);
      c.restore();
    }
    for(let i=0;i<32;i++) {
      c.save();c.rotate(i*2.4);
      const r=46+Math.sin(i*7.1)*16;
      if(i%4===0) {
        polygon(c,"#20191999",[[29,-8],[r,-4],[r+4,8],[37,13],[26,3]]);
        path(c,[[28,0],[40,4],[r,-2],[r+7,2]],"#19181cbf",1.5);
        path(c,[[r,-2],[r+1,-7],[r+6,-11]],"#171619aa",1);
      }
      rect(c,i%2?"#141416":"#343237",r+3,6,2+i%5,1+i%3);
      c.restore();
    }
    for(let i=0;i<5;i++) {
      const x=[-33,-14,-6,11,22][i], y=[4,-6,8,-3,4][i];
      const a=1+.18*Math.sin(i*2+t*15)+.16*Math.sin(i*5+t*27);
      const r=[5,11,6,14,6][i]*a;
      const fire=c.createRadialGradient(x,y,0,x,y,r);
      fire.addColorStop(0,"#ffbd48f5");fire.addColorStop(.38,"#fa581acc");fire.addColorStop(1,"#fa310000");
      disc(c,fire,x,y,r);
      polygon(c,"#ffcc57",[[x-2,y],[x+Math.sin(t*12+i)*3,y-r*.73],[x+2,y],[x,y+2]]);
      disc(c,"#fff1b0",x,y-1,1.5);
    }
  }
  function damage(c,m,cx,cy,width,height,time) {
    for(const p of [m.pass,m.pickup]) {
      if(p.destroyedAt===undefined) continue;
      const x=p.x-cx,y=p.y-cy;
      if(x < -100 || x>width+100 || y < -100 || y>height+110) continue;
      const t=time-p.destroyedAt, bridge=p===m.pass;
      c.save();c.translate(x,y);
      if(bridge) brokenDeck(c,p);
      else burntPad(c,t);
      // Short ballistic fragments, followed by drifting dust or engine smoke.
      if(t<1.25) for(let i=0;i<36;i++) {
        const u=t/(.55+i%8*.1);
        if(u>=1) continue;
        const a=i*2.4,r=(34+i%5*13)*u;
        const dx=Math.cos(a)*r,dy=Math.sin(a)*r-112*u*(1-u);
        rect(c,i%3?"#1b2026":"#ffb454",dx,dy,2+i%4,2);
      }
      for(let i=0;i<18;i++) {
        const u=bridge?t/(1.1+i%5*.32):(t*.33+i/18)%1;
        if(u>=1) continue;
        const drift=u*32*Math.sin(m.snowWind);
        const dx=drift+Math.sin(i*15)*(bridge?22+u*42:13+u*10);
        const dy=bridge?Math.cos(i*15)*(17+u*33):-u*72-4;
        const r=6+u*18;
        const cloud=c.createRadialGradient(dx,dy,0,dx,dy,r);
        cloud.addColorStop(0,bridge?"#c2d6e2":"#151519");
        cloud.addColorStop(1,bridge?"#c2d6e200":"#15151900");
        c.globalAlpha=bridge?(1-u)*.88:Math.sin(u*Math.PI)*.58;
        disc(c,cloud,dx,dy,r);
      }
      c.restore();
    }
  }
  function sledGate(c,p,snow,rand) {
    c.save();c.translate(p.x,p.y);
    // A marked descent, not a deployed sled. The summit clips the far tracks.
    for(const side of [-1,1]) {
      c.save();c.scale(side,1);
      for(let i=0;i<18;i++) {
        const u=rand()*26,y=rand()*37-28;
        path(c,[[u,y],[u+rand()*4,y+35+rand()*50]],"#51759024",1+rand()*3);
      }
      for(const u of [6,17]) {
        const track=[];
        for(let y=-17;y<=125;y+=4) track.push([u+y*y*.00068+Math.sin(y*.061),y]);
        path(c,track,"#44637e82",2);
        path(c,track.map(([x,y])=>[x+1.5,y]),"#effaff9e",1.3);
      }
      for(const v of [-3,36]) {
        const x=v>0?31:37;
        path(c,[[x,v],[x+11*side,v+8]],"#20314950",4);
        disc(c,"#394656",x,v,4);disc(c,snow?"#ecf9ff":"#ada791",x,v,2.7);
        rect(c,"#223442",x-1.7,v-19,3.4,19);
        for(const k of [5,13]) rect(c,"#f4ebc8",x-1.5,v-k,3,4);
        polygon(c,"#ae3b23",[[x,v-18],[x+14,v-14],[x+18,v-6],[x,v-10]]);
        polygon(c,"#ff7735",[[x,v-18],[x+9,v-17],[x+17,v-14],[x+9,v-11],[x,v-12]]);
        reflector(c,x,v-20,"#ff6722");
      }
      c.restore();
    }
    for(const y of [7,18,29]) {
      const arrow=[[-10,y],[0,y+6],[10,y]];
      path(c,arrow,"#294256",5);path(c,arrow,"#ffc05f",2.5);
    }
    // Blue trail sign with a white runner pictogram.
    c.translate(-74,-33);
    rect(c,"#152d43",0,0,24,20);rect(c,"#d8eff7",1,1,22,17);rect(c,"#23648a",2,2,20,15);
    path(c,[[5,12],[16,12],[19,9]],"#fff",1.7);
    rect(c,"#fff",5,7,11,2);
    for(const x of [7,13]) rect(c,"#fff",x,9,1.5,3);
    c.restore();
  }
  function ground(c, m, overview=false) {
    let seed=m.seed;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const {x,y,w,h}=m.estate, snow=m.snow;
    const cx=x+w/2, cy=y+h/2;
    c.save();
    rect(c,snow?"#bdcedb":"#596747",0,0,2000,2000);
    if(!snow) for (let i=0;i<780;i++) {
      const u=rand()*2000,v=rand()*2000,r=rand()*146+30;
      const g=c.createRadialGradient(u,v,0,u,v,r);
      g.addColorStop(0,i%3?"#182e2688":"#bec46c47");
      g.addColorStop(1,"#56623c00");
      rect(c,g,u-r,v-r,r*2,r*2);
    }
    // Shade the foothills without outlining the elevation bands.
    for (const edge of [-1,1]) {
      for (let k=0;k<16;k++) {
        c.beginPath();
        for(let v=0;v<=2020;v+=20) {
          const bank=396-17*k+56*Math.sin(v/134+edge)+26*Math.sin(v/53+k*.13)+10*Math.sin(v/19+k*.27);
          c.lineTo(edge<0?bank:2000-bank,v);
        }
        c.lineTo(edge<0?0:2000,2020);
        c.lineTo(edge<0?0:2000,0);
        c.fillStyle="#1025290a";c.fill();
      }
    }
    rect(c,snow?"#758897":"#31392c",x-13,y-13,w+26,h+26);
    rect(c,snow?"#bdced9":"#778151",x,y,w,h);
    if (snow) {
      snowRelief(c,m.seed,overview);
      if(!overview) for(let i=0;i<1034;i++) {
        const u=rand()*2000, v=rand()*2000;
        for(let j=0;j<7;j++) {
          const a=u+rand()*16, b=v+rand()*5;
          path(c,[[a,b],[a+rand()*4-2,b-1-rand()*4]],"#5b594b80",1);
        }
      }
    } else for (let t=0;t<w;t+=36) rect(c,"#29371816",x+t,y,18,h);
    for (const b of m.buildings) rect(c,snow?"#87919a":"#a2987b",b.x-10,b.y-10,b.w+20,b.h+20);
    c.lineJoin=c.lineCap="round";
    if(snow) {
      // The overview skips scrub, but should still share the same drift profiles.
      seed=m.seed^0x52da;
      shelteredSnow(c,m,rand);
      // Paint all pavement last to keep intersections clear.
      for(const r of m.roads) roadSnow(c,r,rand);
    }
    const layers=snow ? [[0,"#788590"]] :
      [[13,"#2c3328a6"],[7,"#ab9b7e"],[0,"#606466"]];
    for (const [extra,ink] of layers) {
      for (const r of m.roads) path(c,r.points,r.width<=32&&!extra?(snow?"#969c9d":"#968f7d"):ink,r.width+extra);
    }
    c.lineCap="butt";
    for (const r of m.roads) {
      if (r.width<=32) continue;
      if(snow) plowed(c,r);
      c.setLineDash([18,14]);
      path(c,r.points,"#e9d497b3",2);
      c.setLineDash([]);
    }
    rect(c,"#918c7c",cx-109,cy-35,218,59);
    for(let k=0;k<4;k++) rect(c,k%2?"#c9c1a8":"#786f62",cx-50,cy-35+k*4,100,4);
    for(const [radius,color] of [[78,snow?"#e0eaf0":"#b4ab91"],[74,"#797a72"],[41,"#bdb699"],[37,snow?"#dae6ec":"#626e40"]]){
      c.fillStyle=color;
      c.beginPath();c.arc(cx,cy+123,radius,0,Math.PI*2);c.fill();
    }
    terrace(c,m,cx,cy);
    if(snow) for(const b of m.buildings) for(const d of b.doors) thresholdSnow(c,b,d,rand);
    for (const b of m.brush) {
      if(snow && !overview) {
        const u=b.x+36, v=b.y+38;
        const shade=c.createRadialGradient(u,v,9,u,v,47);
        shade.addColorStop(0,"#213e50aa");
        shade.addColorStop(1,"#37546a00");
        rect(c,shade,u-47,v-47,94,94);
      } else disc(c,snow?"#27465670":overview?"#233d2ffa":"#12281e57",b.x+34,b.y+34,38);
      if (overview) for(let i=0;i<8;i++){
        c.fillStyle=(snow?["#42605b","#243b39","#91abb2"]:["#34553b","#1a352a","#496341"])[i%3];
        c.beginPath();c.arc(b.x+rand()*68,b.y+rand()*68,10+rand()*13,0,Math.PI*2);c.fill();
      }
    }
    if (!overview && !snow) for(let i=0;i<128000;i++){
      rect(c,i%2?"#121e1466":"#f4e2aa38",rand()*2000,rand()*2000,1+rand()*3,rand()*2);
    }
    if(m.pass) {
      seed=m.seed^0x58b3;
      downhill(c,m.pass,snow,rand);
      seed=m.seed^0x4cad;
      bridge(c,m.pass,snow,rand);
      sledGate(c,m.sled,snow,rand);
    }
    const p=m.pickup;
    disc(c,snow?"#54616d":"#808064",p.x,p.y,67);
    if(snow) {
      seed=m.seed^0x1b93;
      padSnow(c,p,rand);
    }
    const marking=snow?"#ffcf66":"#ebdfba";
    c.strokeStyle=marking;c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,51,0,Math.PI*2);c.stroke();
    if(m.helicopter) for(let i=0;i<8;i++) {
      const a=i*Math.PI/4,u=p.x+57*Math.cos(a),v=p.y+57*Math.sin(a);
      rect(c,"#1e2935",u-2,v-2,4,4);reflector(c,u,v,"#ffaf41");
    }
    c.fillStyle=marking;c.font="bold 64px monospace";c.textAlign="center";c.fillText("H",p.x,p.y+22);
    c.restore();
  }
  function outdoor(c,b,snow) {
    const {w,h,kind}=b;
    if (kind==="helicopter") return window.villaArrival.parkedHeli(c,b);
    if (b.escape) return window.villaArrival.parkedCar(c);
    if (kind==="toolCases") {
      for(const x of [0,22]) {
        rect(c,"#172832",x,0,20,18);
        rect(c,"#47626a",x+1,1,18,14);
        rect(c,"#273e49",x+3,3,14,10);
        rect(c,"#344e57",x+4,4,12,8);
        for(const k of [3,15]) {
          rect(c,"#131f27",x+k,1,2,15);
          rect(c,"#aec3c7",x+k,13,2,3);
        }
        rect(c,"#efb151",x+7,6,6,3);
        rect(c,snow?"#e1f2f8":"#94acaa",x,0,20,2);
        if(snow) rect(c,"#c2dae8",x+2,2,9,2);
      }
      return;
    }
    if (kind==="snowBarrier") {
      // A packed berm over a staggered sandbag wall.
      rect(c,"#394952",1,2,w-2,h-3);
      for(let i=0;i<4;i++) for(let j=0;j<2;j++) {
        const x=i*10+j*2,y=j*8;
        rect(c,"#5f604c",x,y+1,10,9);
        rect(c,snow?"#96b1c7":"#928961",x,y+1,9,7);
        rect(c,snow?"#dae9f2":"#bab188",x+1,y,8,5);
        if(snow) rect(c,"#f6fbfe",x+1,y+1,7,2);
      }
      for(const x of [3,w-6]) {
        rect(c,"#383c3e",x,1,3,16);
        for(const y of [2,8,14]) rect(c,"#ffb846",x,y,3,2);
      }
      return;
    }
    if (kind==="drums") {
      for(const x of [6,18]) {
        disc(c,"#253743",x,8,6);
        disc(c,"#ad593e",x,6,6);
        disc(c,"#e2ac78",x,6,5);
        disc(c,snow?"#c8deed":"#934637",x,6,4);
        disc(c,"#403732",x+2,5,1.2);
      }
      return;
    }
    if (kind==="serviceCart") {
      for(const x of [3,21]) rect(c,"#14212c",x,0,6,h);
      rect(c,"#2f3a40",0,2,w,16);
      rect(c,"#c5893a",1,3,w-2,12);
      rect(c,"#425565",3,5,14,9);
      for(let x=4;x<17;x+=3) rect(c,"#162e39",x,6,2,7);
      rect(c,"#28323a",20,6,7,7);
      rect(c,"#9ae1c7",21,7,4,2);
      rect(c,snow?"#dfedf6":"#fbc270",1,2,w-2,2);
      return;
    }
    if (kind==="rail") {
      rect(c,"#172738",0,0,w,h);rect(c,"#97a9b9",1,1,w-3,h-2);
      rect(c,"#e4f1fd",1,1,2,h-2);
      for(let i=0;i<h;i+=14) {
        rect(c,"#323b43",0,i,w,7);
        path(c,[[1,i+2],[w-1,i+5]],"#efb34b",3);
      }
      return;
    }
    if (kind==="car") return window.portSites.paint(c,b);
    rect(c,"#343831",0,0,w,h);
    rect(c,"#c5b799",1,1,w-2,h-3);
    rect(c,"#f7e9c7",1,1,w-2,1);
    rect(c,"#776f5e",3,3,w-6,h-7);
    if (kind==="planter") {
      rect(c,"#4a3b2f",3,3,w-6,h-7);
      for(let i=9;i<w-6;i+=9) foliage(c,i,10+Math.sin(i),8);
      for(let i=7;i<w-5;i+=7) {
        if(snow) {
          disc(c,"#99b6bd",i,9+2*Math.cos(i),4);
          disc(c,"#dfeef5",i-1,7+2*Math.cos(i),3);
        } else disc(c,i%2?"#e6b289":"#ffdec1",i,10+3*Math.cos(i),1.2);
      }
    } else if (kind==="fountain") {
      for (const [r,color] of [[20,"#e2d6b4"],[18,"#39494b"],[16,"#508481"],[12,"#75a39b"],[10,"#578886"]])
        disc(c,color,22,21,r);
      for(let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        disc(c,"#c5eeea",22+Math.sin(a)*12,21+Math.cos(a)*12,1.5);
      }
      disc(c,"#3c4e49",23,23,7);
      disc(c,"#cdbc91",22,20,6);
      disc(c,"#fff3c6",21,19,3);
    } else if (kind==="booth") {
      rect(c,"#36424b",1,1,w-2,h-2);
      rect(c,"#799094",2,2,w-4,h-8);
      for(let i=4;i<w-2;i+=5) rect(c,"#485960",i,2,2,h-9);
      rect(c,"#9bd3de",5,h-5,w-10,2);
      rect(c,"#d1b171",w-8,4,4,4);
      if(snow) rect(c,"#dce9f4",2,2,w-4,h-12);
    } else if (kind==="safe") {
      rect(c,"#39434a",1,1,w-2,h-2);
      rect(c,"#798388",2,2,w-4,h-5);
      disc(c,"#243239",w/2,h/2,3);
      disc(c,"#d3b670",w/2,h/2,1);
    } else {
      rect(c,"#d9caa8",4,4,w-8,h-9);
    }
  }
  function furniture(c,b) {
    const {prop,w,h}=b;
    if (b.destroyed) {
      for(let i=0;i<Math.min(18,4+w*h/50);i++) {
        const x=2+(i*17.7)%(w-4), y=2+(i*7.3)%(h-4);
        const dx=2.6*Math.cos(i*5), dy=1.6*Math.sin(i*5);
        path(c,[[x-dx,y-dy+1],[x+dx,y+dy+1]],"#201a16aa",2);
        path(c,[[x-dx,y-dy],[x+dx,y+dy]],i%3?"#835336":"#dfb077",1.4);
      }
      return;
    }
    function panel(x,y,width,height,ink,edge) {
      rect(c,"#30231e",x,y,width,height);
      rect(c,ink,x+1,y+1,width-2,height-3);
      rect(c,edge,x+1,y+1,width-2,1);
    }
    if (prop==="plant") {
      disc(c,"#533b2d",w/2,h/2+1,h/2-1);
      foliage(c,w/2,h/2-1,h/2-1);
    } else if (prop==="sofa" || prop==="chair") {
      panel(0,0,w,h,"#233332","#739080");
      const n=prop==="sofa"?3:1, width=(w-4)/n;
      for(let i=0;i<n;i++) panel(2+i*width,1,width,h-3,"#446460","#809a83");
      rect(c,"#5d7972",2,h-4,w-4,2);
    } else if (prop==="meeting") {
      for(let x=4;x<w-4;x+=10) for(const y of [0,h-6])
        panel(x,y,8,6,"#405559","#8b9684");
      panel(0,5,w,16,"#855335","#e3b47e");
      for(let x=5;x<w-4;x+=10) for(const y of [8,14]) rect(c,"#e0d8bb",x,y,5,3);
      rect(c,"#2a4145",w/2-3,10,6,6);
    } else {
      panel(0,0,w,h,"#985f3d","#ebb77b");
      if (prop==="bed") {
        rect(c,"#d7c8a5",2,2,w-4,h-5);
        rect(c,"#536b79",2,2,w-4,h-11);
        rect(c,"#8ea4a4",2,h-11,w-4,2);
        for(const x of [4,w/2+1]) rect(c,"#fff3d3",x,h-8,w/2-5,4);
      } else if (prop==="desk" || prop==="radio") {
        for(let x=4;x<w-17;x+=12) {
          rect(c,"#192c31",x,3,11,5);
          rect(c,"#78c3bc",x+1,6,9,1);
          rect(c,"#493e36",x+1,9,9,2);
        }
        rect(c,"#c6b790",w-13,5,6,6);
        rect(c,"#fff0cd",w-10,3,6,6);
        rect(c,"#736757",w-9,5,4,1);
      } else if (prop==="shelf") {
        rect(c,"#3c2a23",2,2,w-4,h-4);
        const spines=["#b55f43","#56685b","#d5b176","#527982","#ad8d58"];
        for(let x=3;x<w-4;x+=3) rect(c,spines[x%5],x,2+x%2,2,h-5);
        for(let x=14;x<w-3;x+=14) rect(c,"#583526",x,2,2,h-4);
      } else if (prop==="coffee") {
        rect(c,"#d6bd8e",4,3,7,5);
        disc(c,"#d8e3ca",w-7,5,3);
        disc(c,"#654029",w-7,5,1.6);
      } else if (prop==="chest") {
        for(let i=2;i<w-4;i+=8) panel(i,2,7,h-4,"#805138","#c99862");
        rect(c,"#e7c47c",w/2-2,h/2,4,1);
      } else if (prop==="tires") {
        for(let x=7;x<w;x+=11) {
          disc(c,"#1d2629",x,7,5.5);
          disc(c,"#677273",x,7,3);
          disc(c,"#252822",x,7,1.7);
        }
      } else if (prop==="tools" || prop==="weapons") {
        rect(c,"#48504e",2,2,w-4,h-5);
        for(let x=4;x<w-7;x+=9) {
          rect(c,"#222423",x,4,7,2);
          rect(c,prop==="tools"?"#d49158":"#988467",x+1,5,3,4);
          rect(c,"#b7c2bb",x+5,4,3,1);
        }
      } else if (prop==="crate") {
        for(const x of [2,w-3]) path(c,[[x,2],[w-x,h-3]],"#e3ad6b",2);
        for(const x of [2,w-4]) rect(c,"#674326",x,1,2,h-2);
      } else {
        // Slatted benches and folding screens.
        for(let x=3;x<w-2;x+=5) rect(c,"#623820",x,2,1,h-4);
        rect(c,"#edc086",2,h-4,w-4,1);
      }
    }
    if (b.hp<b.maxHp) {
      path(c,[[w*.34,0],[w*.52,h*.38],[w*.43,h*.5],[w*.63,h]],"#372218",1.6);
      disc(c,"#311e15",w*.45,h*.48,2);
      if(b.hp<=b.maxHp/2) {
        path(c,[[0,h*.64],[w*.34,h*.72],[w*.46,h*.45],[w*.65,h*.58],[w,h*.21]],"#291a15",2);
        rect(c,"#e9b373",w*.46,h*.6,3,1);
      }
    }
  }
  function cover(c,b,snow) {
    if (b.kind==="wood") return furniture(c,b);
    if (b.prop) return outdoor(c,b,snow);
    const {w,h}=b;
    rect(c,"#393832",0,0,w,h);
    rect(c,"#c4b698",1,1,w-3,h-3);
    if(snow && b.kind==="stone") rect(c,"#d2e1ea",1,1,w-4,h-5);
    for(let i=0;i<Math.max(w,h);i+=24){
      if(w>h) rect(c,"#675e50",i,0,1,h);
      else rect(c,"#675e50",0,i,w,1);
    }
  }
  function rug(c,x,y,w,h,ink) {
    rect(c,"#412a23",x,y,w,h);
    rect(c,ink,x+1,y+1,w-2,h-2);
    rect(c,"#c69d67",x+3,y+3,w-6,h-6);
    rect(c,ink,x+4,y+4,w-8,h-8);
    for(let i=7;i<w-4;i+=6) for(const dy of [1,h-3]) rect(c,"#d6b780aa",x+i,y+dy,2,2);
    const u=x+w/2,v=y+h/2;
    for(const r of [5,9]) path(c,[[u-r,v],[u,v-r],[u+r,v],[u,v+r],[u-r,v]],"#d3af7166",1);
  }
  function floor(c,b) {
    const utility=["车库","门卫室","附楼"].includes(b.name);
    const pitch=utility?12:5;
    rect(c,utility?"#747776":"#936f52",0,0,b.w,b.h);
    for(let y=0;y<b.h;y+=pitch) {
      rect(c,"#37261b55",0,y,b.w,.65);
      for(let x=utility?0:y%2*18;x<b.w;x+=utility?pitch:39)rect(c,"#412d1b60",x,y,1,pitch);
    }
    if(b.main) {
      rug(c,13,15,54,60,"#753e35");
      rug(c,13,109,54,50,"#555f52");
      rug(c,199,18,54,52,"#3f585d");
      rug(c,200,108,52,50,"#6d4b41");
      rug(c,114,9,38,154,"#813f36");
    } else if(!utility) {
      rug(c,20,13,b.w-40,b.h-26,b.name==="东厢房"?"#485b59":"#764539");
    } else if(b.name==="车库") {
      for(const y of [b.h/2-10,b.h/2+9]) rect(c,"#e0bf71",8,y,b.w-16,1);
    }
    for(const d of b.doors) rect(c,"#dfcda0",d.x-b.x-(d.lateral?4:d.width/2),
      d.y-b.y-(d.lateral?d.width/2:4),d.lateral?8:d.width,d.lateral?d.width:8);
  }
  function lights(c,b) {
    function glow(x,y,r,ink) {
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,ink);
      g.addColorStop(1,"#ff802000");
      rect(c,g,x-r,y-r,2*r,2*r);
    }
    const {w,h}=b;
    const lamps=b.main ? [35,w/2,w-35] : [w*.32,w*.68];
    for(const x of lamps) for(const y of [10,h-10]) {
      if(b.main && x===w/2) continue;
      glow(x,y,b.main?68:43,"#ff9b397a");
      glow(x,y,13,"#ffd779be");
      rect(c,"#ffeac5",x-3,y-1,6,2);
    }
    if(b.main) glow(w/2,h/2,88,"#ffae5259");
    for(const d of b.doors) glow(d.x-b.x,d.y-b.y,d.width*1.15,"#ffb44e85");
  }
  function roof(c,b,snow) {
    const {w,h}=b, mid=h/2;
    rect(c,"#472f28",0,0,w,h);
    rect(c,b.main?"#b56443":"#866854",3,3,w-6,h-6);
    rect(c,"#2d192947",3,mid,w-6,mid-3);
    for(let k=4;k<w-3;k+=4) rect(c,"#40221b65",k,3,1.4,h-6);
    for(let k=5;k<h-3;k+=9) rect(c,"#ffe1ac40",3,k,w-6,1);
    if(snow) {
      // Leave the bottom rows of tiles exposed under the uneven snow line.
      for(const side of [-1,1]) {
        const edge=[];
        for(let x=3;x<=w-3;x+=2) {
          const depth=mid*((side<0?.87:.69)+.13*Math.cos(x*.043+b.y))
            +Math.sin(x*.17+b.x)*2.4+Math.cos(x*.31+b.y)*1.5+Math.sin(x*1.35)*.8;
          edge.push([x,mid+side*Math.min(mid-3,depth)]);
        }
        path(c,edge,"#30374480",4);
        c.lineTo(w-3,mid);c.lineTo(3,mid);
        c.fillStyle=side<0?"#dbe7ed":"#99b0c3";c.fill();
        path(c,edge,"#f3f9ffb0",1.5);
        for(let x=6;x<w-5;x+=4) rect(c,"#536b811c",x,mid,1,side*mid*.56);
      }
    }
    const ridge=snow?"#f3fbff":"#e4b77b";
    for(const x of [0,w]){
      const dx=x===0?mid:-mid;
      c.fillStyle=x===0?"#ffdfa42e":"#23192161";
      c.beginPath();c.moveTo(x,0);c.lineTo(x+dx,mid);c.lineTo(x,h);c.fill();
      path(c,[[x,0],[x+dx,mid],[x,h]],ridge,3);
    }
    path(c,[[mid,mid],[w-mid,mid]],snow?ridge:"#dba373",5);
    if(snow) {
      const x=Math.round(w*.66), y=Math.round(h*.28);
      rect(c,"#26354866",x+4,y+4,16,14);
      rect(c,"#764636",x,y,14,15);
      rect(c,"#e6f3fa",x-1,y-2,16,11);
      rect(c,"#354050",x+2,y,10,7);
      rect(c,"#1c252e",x+3,y+1,8,4);
    }
  }
  function overview(c,m,markers=true,settings) {
    ground(c,m,true);
    window.villaSummit.overview(c,m,settings);
    c.save();
    if(m.helicopter.destroyed) {
      c.save();c.translate(m.helicopter.x,m.helicopter.y);cover(c,m.helicopter);c.restore();
    }
    for(const b of m.covers) {
      if (b.prop) {
        c.save(); c.translate(b.x,b.y); cover(c,b,m.snow); c.restore();
      } else rect(c,"#e6d8b3",b.x,b.y,b.w,b.h);
    }
    window.villaArrival.standby(c,m,null,0,0);
    damage(c,m,0,0,2000,2000,Math.max(m.pass.destroyedAt??0,m.pickup.destroyedAt??0)+3);
    for(const b of m.buildings) {
      c.save();c.translate(b.x,b.y);roof(c,b,m.snow);c.restore();
      for(const d of b.doors)rect(c,"#fff5be",d.x-8,d.y-8,16,16);
    }
    if(markers) {
      c.textAlign="center";c.textBaseline="middle";
      for(const b of m.buildings) {
        const x=b.x+b.w/2,y=b.y+b.h/2;
        rect(c,"#101b1be6",x-63,y-24,126,48);
        c.fillStyle="#fff6da";c.font="bold 31px sans-serif";c.fillText(b.name,x,y);
      }
      for(const [list,code,color] of [[m.pickups,"R","#86ffb3"],[m.gaps,"◇","#ffe97e"]]){
        list.forEach((p,i)=>{
          const ink=code!=="R" ? color : m.pickup.id!=="R"+(i+1) ? "#a3b3bb" :
            m.helicopter.destroyed ? "#ff8065" : color;
          c.beginPath();c.arc(p.x,p.y,34,0,Math.PI*2);c.fillStyle="#102025";c.fill();
          c.strokeStyle=ink;c.lineWidth=5;c.stroke();
          c.fillStyle=ink;c.font="bold 38px monospace";
          c.fillText(list===m.gaps?code:code+(i+1),p.x,p.y+1);
        });
      }
    }
    c.restore();
  }
  function districtName(m,p) {
    const inside=b=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;
    const near=(q,r)=>Math.hypot(q.x-p.x,q.y-p.y)<r;
    const name=m.buildings.find(inside)?.name || (near(m.sled,78)?"雪橇坡口":near(m.roadPickup,55)?(m.pass.destroyed?"公路已断":"公路桥北"):near(m.pass,96)?(m.pass.destroyed?"公路已断":"下山公路桥"):
      near(m.pickup,82)?(m.helicopter.destroyed?"机场已毁":"直升机坪"):inside(m.estate)?"庄园庭院":"外围山林");
    return "山区别墅 · "+name;
  }
  return {ground,cover,roof,floor,lights,overview,districtName,damage,snowRelief,sledGate};
})();
