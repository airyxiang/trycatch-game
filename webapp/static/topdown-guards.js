"use strict";

window.villaGuards = (() => {
  const labels = { outer:"外围", wall:"围墙", front:"正门", side:"侧门", yard:"庭院", indoor:"室内", sniper:"狙击" };
  const colors = { airfield:"#ffad63", reserve:"#ff755e", outer:"#a8ffbc", wall:"#fed680", front:"#ff916d", side:"#ff916d", yard:"#6cddff", indoor:"#f7c2ff", sniper:"#ff687b" };
  const point = (x,y) => ({x,y});
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const inside = (p,b,r=0) => p.x>b.x-r && p.y>b.y-r && p.x<b.x+b.w+r && p.y<b.y+b.h+r;

  function requested(s) {
    return s.villaGuards ? Object.keys(labels).reduce((n,k)=>n+s[k+"Count"],s.airfieldCount??0) : 0;
  }

  function deploy(m,s,random,ray,player=m.playerSpawn) {
    const guards = [];
    if (!s.villaGuards) return guards;
    const z=m.estate, l=z.x, r=l+z.w, t=z.y, b=t+z.h, x=(l+r)/2, y=(t+b)/2;
    const pick = list => list[Math.floor(random()*list.length)];
    const jitter = n => (random()*2-1)*n;
    const clear = (a,p) => !(m.pass.gap && ray(a.x,a.y,p.x-a.x,p.y-a.y,m.pass.gap,1,7)!==null) &&
      !m.covers.some(box => ray(a.x,a.y,p.x-a.x,p.y-a.y,box,1,7)!==null);
    const [entry,wait,tail]=m.tailRoute.slice(-3);
    const lane=[entry,point((entry.x+wait.x)/2,wait.y),wait,point((wait.x+tail.x)/2,wait.y),tail];
    const reach=s.sight+Math.max(dist(wait,entry),dist(wait,tail));
    // Keep unrelated patrol loops from permanently covering the service gap.
    // Responders, investigating guards and combat sight use normal perception.
    function overlooks(u,v) {
      if(Math.hypot(u-wait.x,v-wait.y)>reach) return false;
      return lane.some(q=>Math.hypot(u-q.x,v-q.y)<=s.sight &&
        !m.covers.some(box=>!box.seeThrough && ray(u,v,q.x-u,q.y-v,box,1,0)!==null));
    }
    const safe = (a,p,airfield=false) => {
      if (!clear(a,p)) return false;
      const steps=Math.ceil(dist(a,p)/8)||1;
      for (let i=0;i<=steps;i++) {
        const u=a.x+(p.x-a.x)*i/steps, v=a.y+(p.y-a.y)*i/steps;
        if (m.summit.distance(u,v)<s.guardCliff || Math.hypot(u-m.playerSpawn.x,v-m.playerSpawn.y)<s.guardBuffer) return false;
        if (!airfield && overlooks(u,v)) return false;
      }
      return true;
    };
    const available = p => safe(p,p) && dist(p,m.playerSpawn)>=s.guardSafe &&
      dist(p,player)>=s.guardSafe && guards.every(g=>dist(g.home,p)>=s.guardSpacing);
    function post(kind,home,angle,stops=[]) {
      const route=[home];
      for (const p of stops) {
        if (safe(route.at(-1),p) && safe(p,home)) route.push(p);
      }
      if (dist(home,player)<=s.sight) angle=Math.atan2(home.y-player.y,home.x-player.x);
      guards.push({kind,home,angle,route,label:labels[kind]});
    }
    // One outward post and two staggered passes across the north/south rim.
    // Extra debug posts retain the same clearance and extraction affiliation.
    const posts=[[68,0],[-36,-53],[-36,53],[0,-68],[0,68],[-68,0]];
    for(let i=0;i<s.airfieldCount;i++) {
      const [dx,dy]=posts[i], home=point(m.pickup.x+dx,m.pickup.y+dy);
      if(!safe(home,home,true) || dist(home,player)<=36) continue;
      const route=[home];
      const end=point(m.pickup.x+36,home.y);
      const mobile=(i===1 || i===2) && safe(home,end,true);
      if(mobile) route.push(end);
      const angle=mobile?Math.atan2(-dy,-9):Math.atan2(dy,dx);
      guards.push({kind:"airfield",home,angle,route,label:mobile?(i===1?"北巡":"南巡"):"机场岗",
        offset:mobile && i===2?1.4:0});
    }
    // Fill constrained posts first, then distribute patrols across sectors.
    for (const kind of ["front","side"]) {
      const front=kind==="front";
      const gate=(a,d)=>front?point(x+a,b+d):point(r+d,y+60+a);
      for (let i=0;i<(front?s.frontCount:s.sideCount);i++) {
        const sign=i%2?1:-1;
        // A nearby airfield can rule out one shoulder of the gate.
        const choices=[sign,-sign].flatMap(side=>
          [34,-38,-74,80,-112].flatMap(d=>[44,80,122,0].map(a=>gate(a*side,d))));
        const home=choices.find(p=>available(p)&&!m.buildings.some(h=>inside(p,h)));
        if (home) post(kind,home,(front?Math.PI/2:0)-sign*.42,
          [point(home.x+sign*s.postRadius,home.y),point(home.x,home.y+s.postRadius)]);
      }
    }
    const rooms=m.buildings.slice();
    for (let i=1;i<rooms.length;i++) {
      const j=1+Math.floor(random()*i);
      [rooms[i],rooms[j]]=[rooms[j],rooms[i]];
    }
    for (let i=0;i<s.indoorCount;i++) {
      for (let k=0;k<rooms.length;k++) {
        const room=rooms[(i+k)%rooms.length], center=room.waypoints[0];
        const home=[center,point(center.x-92,center.y),point(center.x+92,center.y)].find(p=>inside(p,room,-12)&&available(p));
        if (!home) continue;
        const stops=room.doors.map(d=>{
          const scale=Math.min(s.indoorRadius,dist(home,d)-14)/dist(home,d);
          return point(home.x+(d.x-home.x)*scale,home.y+(d.y-home.y)*scale);
        });
        if (stops.length===1) stops.push(point(center.x,center.y+18));
        post("indoor",home,Math.atan2(stops[0].y-home.y,stops[0].x-home.x),stops);
        break;
      }
    }
    const along=[
      a=>point(l+a*z.w,t-42), a=>point(r+42,t+a*z.h),
      a=>point(l-42,t+a*z.h), a=>point(l+a*z.w,b+42),
    ];
    const start=Math.floor(random()*4);
    for(let i=0;i<s.wallCount;i++) {
      for(let j=0;j<40;j++) {
        const side=along[(start+i+Math.floor(j/10))%4];
        const f=.5+jitter(.29), home=side(f);
        if (!available(home)) continue;
        const ends=[side(.08),side(.92)].filter(p=>safe(home,p));
        if (!ends.length) continue;
        if (random()<.5) ends.reverse();
        post("wall",home,Math.atan2(ends[0].y-home.y,ends[0].x-home.x),ends);
        break;
      }
    }
    for(let i=0;i<s.sniperCount;i++) {
      const spots=[point(x+155,y+28),point(x-155,y+28),point(x,y+36),point(x+145,b-90)];
      const options=spots.filter(p=>available(p)&&clear(p,point(x,b-25)));
      if (options.length) {
        const home=pick(options);
        post("sniper",home,Math.atan2(b-home.y,x-home.x));
      }
    }
    for (const kind of ["yard","outer"]) {
      const outer=kind==="outer";
      const region=p=>(outer?!inside(p,z,64):inside(p,z,-26))&&!m.buildings.some(h=>inside(p,h,12));
      for(let i=0;i<(outer?s.outerCount:s.yardCount);i++) {
        for(let attempt=0;attempt<160;attempt++) {
          const a=(start+i+attempt%2*.25)*Math.PI/2+jitter(.47);
          const home=outer && attempt<40 ? point(x+Math.cos(a)*(z.w/2+212),y+Math.sin(a)*(z.h/2+210))
            : point(x+jitter(outer?770:z.w/2),y+jitter(outer?740:z.h/2));
          if (!region(home)||!available(home)) continue;
          const stops=[], count=2+Math.floor(random()*3);
          for (let j=0;j<90 && stops.length<count;j++) {
            const angle=random()*Math.PI*2, radius=(outer?s.outerRadius:160)*(.4+.6*random());
            const p=point(home.x+Math.cos(angle)*radius,home.y+Math.sin(angle)*radius);
            if (region(p)&&stops.every(q=>dist(q,p)>28)&&safe(home,p)&&safe(stops.at(-1)??home,p)) stops.push(p);
          }
          if(stops.length<2) continue;
          post(kind,home,a,stops);
          break;
        }
      }
    }
    return guards;
  }

  // Connect portals on both sides of each opening. A corner waypoint gives
  // the soldier's full body room to turn before taking the next leg.
  function plan(m,open,random) {
    const nodes=[];
    const clear=(a,b)=>open(a.x,a.y,b);
    function add(x,y) {
      const p=point(x,y);
      if (clear(p,p)) nodes.push(p);
    }
    function portal(p,lateral) {
      for(const d of [-20,0,20]) add(p.x+(lateral?d:0),p.y+(lateral?0:d));
    }
    function corners(b,margin) {
      for(const x of [b.x-margin,b.x+b.w+margin])
        for(const y of [b.y-margin,b.y+b.h+margin]) add(x,y);
    }
    const z=m.estate;
    corners(z,21);
    corners(z,-23);
    for(const g of m.gaps) portal(g,g.x===z.x);
    portal(point(z.x+z.w/2,z.y+z.h),false);
    portal(point(z.x+z.w,z.y+z.h/2+60),true);
    // The coarse forest grid can miss the lane between the guardrails.
    for (const d of [-74,74]) add(m.pass.x,m.pass.y+d);
    corners(m.helicopter,14);
    for(const b of m.padCovers) corners(b,9);
    for(const p of m.tailRoute.slice(-3)) add(p.x,p.y);
    for(const b of m.buildings) {
      corners(b,13);
      nodes.push(...b.waypoints);
      for(const d of b.doors) portal(d,d.lateral);
      if (b.main) for (const dx of [-82,-35,35,82]) add(b.x+b.w/2+dx,b.y+b.h/2);
    }
    for (let y=240;y<1900;y+=190) for(let x=240;x<1900;x+=190) add(x,y);
    const edges=new Map();
    function neighbors(p) {
      if(!edges.has(p)) edges.set(p,nodes.filter(q=>q!==p&&dist(p,q)<330&&clear(p,q)));
      return edges.get(p);
    }
    function investigationPath(e,goal,penalty) {
      if (e===goal) return [];
      if (clear(e,goal) && !penalty?.(e,goal)) return [goal];
      const queue=new Set([e]), cost=new Map([[e,0]]), prev=new Map();
      let closest=e;
      while(queue.size) {
        let p, score=Infinity;
        for (const q of queue) {
          const f=cost.get(q)+dist(q,goal);
          if (f<score) {score=f; p=q;}
        }
        queue.delete(p);
        if (p===goal) {closest=p;break;}
        const direct=clear(p,goal);
        if (direct && !penalty) {prev.set(goal,p);closest=goal;break;}
        if (dist(p,goal)<dist(closest,goal)) closest=p;
        const choices=p===e ? nodes.filter(q=>open(e.x,e.y,q,4.98)) : neighbors(p);
        // Under fire a clear straight line can be worse than a detour.
        for (const q of direct ? [...choices,goal] : choices) {
          const next=cost.get(p)+dist(p,q)+(penalty?penalty(p,q):0);
          if (next >= (cost.get(q)??Infinity)) continue;
          prev.set(q,p);cost.set(q,next);queue.add(q);
        }
      }
      const path=[];
      for(let p=closest;p!==e;p=prev.get(p)) path.push(p);
      return path.reverse();
    }
    function listen(enemies,sounds,s,search) {
      const assigned=new Map();
      if (!sounds.length) return assigned;
      const candidates=[];
      const busy=enemies.filter(e=>e.hp>0 && e.search);
      for (const e of enemies) {
        if (e.hp<=0 || (e.duty.retake && dist(e,e.duty.route[0])>(e.duty.site?64:12))) continue;
        const cue=search.listen(e,sounds,s,e.state==="engage" || !!e.order);
        // Fixed posts also hear gunfire, even when they stay at their station.
        if (cue?.kind==="gun" || cue?.kind==="blast") e.combatT=3;
        if (cue) candidates.push({e,cue,range:dist(e,cue)});
      }
      candidates.sort((a,b)=>a.range-b.range);
      for (const {e,cue} of candidates) {
        const nearby=busy.filter(g=>dist(assigned.get(g)??g.search.origin,cue)<90);
        if (e.duty.kind!=="airfield" && e.duty.kind!=="sniper" && (nearby.includes(e) || nearby.length<s.guardResponders)) {
          assigned.set(e,cue);
          if (!e.search) busy.push(e);
        } else if (!e.search) {
          e.duty.watch={angle:Math.atan2(cue.y-e.y,cue.x-e.x),remaining:s.listenTime+1};
        }
      }
      return assigned;
    }

    // Dispatch nearby idle patrols to a reported position, never the current
    // player position. Fixed posts and counterattack orders stay in place.
    function reinforce(enemies,point,s,search) {
      const nearby=enemies.filter(e=>e.hp>0 && dist(e,point)<=s.radioRange);
      const busy=nearby.filter(e=>e.search || e.order).length;
      const free=nearby.filter(e=>["outer","wall","yard"].includes(e.duty.kind) &&
        !e.duty.retake && !e.order && !e.stagger && !e.dodge && e.state==="patrol" && !e.recognizing);
      free.sort((a,b)=>dist(a,point)-dist(b,point));
      for(const e of free.slice(0,Math.max(0,s.guardResponders-busy))) {
        search.investigate(e,{...point,rank:3,kind:"radio"},0);
      }
    }

    function tick(e,dt,s,level) {
      const d=e.duty;
      if (d.resume) {
        d.resume=false;d.index=0;d.path=null;d.wait=0;d.watch=null;
      }
      if (d.watch) {
        e.angle=d.watch.angle;
        d.watch.remaining-=dt;
        if (d.watch.remaining<=0) d.watch=null;
        return e;
      }
      const goal=d.route[d.index];
      if (dist(e,goal)>1.2) {
        if (!d.path || !d.path.length) d.path=investigationPath(e,goal);
        while(d.path.length && dist(e,d.path[0])<1) d.path.shift();
        return d.path[0]??e;
      }
      if (!d.wait) {
        d.elapsed=0;
        d.facing=d.retake || ["front","side","sniper","airfield"].includes(d.kind)?d.angle:e.angle;
        d.wait=s.guardMin+random()*(s.guardMax-s.guardMin);
        if(d.kind==="airfield" && d.route.length>1) {
          // Sweep the tail together, then turn to the approaches. Delay only
          // the first south watch so the patrols do not drift apart each lap.
          d.wait=d.index===0?2.6+d.offset:s.padWatch;
          d.offset=0;
          d.facing=d.index===0?d.angle:Math.sign(d.home.y-m.pickup.y)*.58;
        }
      }
      d.elapsed+=dt*(1+level*.12);
      const sweep=d.kind==="airfield" && d.route.length>1?Math.min(s.lookAngle,22):s.lookAngle;
      e.angle=d.facing+Math.sin(d.elapsed*2*Math.PI/s.postCycle)*sweep*Math.PI/180;
      if (d.elapsed>=d.wait && d.route.length>1) {
        d.wait=0;d.index=(d.index+1)%d.route.length;d.path=null;
      }
      return e;
    }
    return {tick,investigationPath,listen,reinforce,clear,invalidate:()=>edges.clear()};
  }

  function draw(c,m,enemies,s) {
    c.save();
    c.lineJoin="round";
    c.textAlign="center";
    c.font="bold 28px sans-serif";
    const markers=[];
    const reserves=enemies?.filter(e=>e.duty.kind==="reserve").map(e=>e.duty) ?? [];
    for (const d of [...m.guards,...reserves]) {
      const e=enemies?.find(g=>g.duty.home===d.home && g.hp>0);
      const retake=e?.duty.retake;
      const color=retake?colors.reserve:colors[d.kind];
      if (s.guardRoutes && (retake || d.route.length>1)) {
        c.strokeStyle=color;
        c.lineWidth=4;
        c.setLineDash([12,8]);
        c.beginPath();
        const points=retake?[e,...(e.duty.path??e.duty.route)]:d.route;
        for (const p of points) c.lineTo(p.x,p.y);
        if (!retake) c.closePath();
        c.stroke();
        c.setLineDash([]);
      }
      if (s.guardHomes) {
        c.strokeStyle=color;c.lineWidth=4;
        c.strokeRect(d.home.x-16,d.home.y-16,32,32);
      }
      if ((enemies && !e) || !s.guardLive) continue;
      const {x,y,angle}=e??{...d.home,angle:d.angle};
      c.save();c.translate(x,y);c.rotate(angle);
      c.strokeStyle="#101922";c.lineWidth=5;c.fillStyle=color;
      c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.fill();c.stroke();
      if (s.guardFacing) {
        c.beginPath();c.moveTo(12,-9);c.lineTo(39,0);c.lineTo(12,9);c.closePath();c.stroke();c.fill();
      }
      c.restore();
      const status=e?.state==="engage"?"交战":e?.order?"协同":e?.search?"搜索":
        e?.recognizing || e?.duty.watch?"警觉":e?.duty.wait || d.route.length===1?"观察":"巡逻";
      const job=retake?(e.duty.site?"围攻 "+e.duty.wave:e.duty.wave?"反攻 "+e.duty.wave:"调查"):d.label;
      const label=[s.guardJobs && job,s.guardStates && e && status].filter(Boolean).join("·");
      if (label) markers.push({x,y,label,color});
    }
    const placed=[];
    for(const {x,y,label,color} of markers) {
      let baseline=y-30;
      const width=c.measureText(label).width;
      while(placed.some(p=>Math.abs(x-p.x)<(p.width+width)/2+6 && Math.abs(baseline-p.baseline)<34)) baseline-=36;
      placed.push({x,width,baseline});
      c.lineWidth=8;c.strokeStyle="#071619";c.fillStyle=color;
      c.strokeText(label,x,baseline);c.fillText(label,x,baseline);
    }
    c.restore();
  }
  return {deploy,plan,draw,requested};
})();
