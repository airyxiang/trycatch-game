"use strict";

// Villa-only itinerary. Preview and simulation use the same collision-tested legs.
window.villaVip = (() => {
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const spot=(x,y,name)=>({x,y,name});
  const pos=p=>({x:p.x,y:p.y});
  const gold="#ffdb61", blue="#72eaff";

  function build(m,s,random,ray) {
    if (!s.vipEnabled) return null;
    const {x,y}=m.buildings[0].waypoints[0];
    const room=m.buildings[1+Math.floor(random()*(m.buildings.length-1))];
    const center=room.waypoints[0];
    const stops=[spot(x-88,y,"办公"),spot(x-150,y+245,"散步"),
      spot(center.x+22,center.y,room.name+"会面"),spot(x+110,y+175,"休息")];
    if (random()<.5) stops.push(...stops.splice(1).reverse());
    // Include a turn margin even on the first edge of a planned leg.
    const open=(u,v,p)=>!m.covers.some(b=>ray(u,v,p.x-u,p.y-v,b,1,7)!==null);
    const planner=window.villaGuards.plan(m,open,random);
    const legs=stops.map((p,i)=>planner.investigationPath(p,stops[(i+1)%stops.length]));
    const members=[{kind:"vip",label:"VIP",home:stops[0],angle:0}];
    for(let i=0;i<s.escortCount;i++) {
      const side=i%2?1:-1;
      members.push({kind:"escort",label:"保镖",home:spot(x-104+Math.floor(i/2)*30,y+side*24),angle:side*1.1,slot:i});
    }
    return {stops,legs,members};
  }

  function start(plan,enemies,s,random) {
    if (!plan) return null;
    const vip=enemies.find(e=>e.duty.kind==="vip");
    const escorts=enemies.filter(e=>e.duty.kind==="escort");
    for(const e of [vip,...escorts]) {
      e.party=true;
      e.hp=e.profile.hp=e===vip?s.vipHp:s.escortHp;
    }
    return {vip,escorts,plan,index:0,leg:0,wait:s.vipMin+random()*(s.vipMax-s.vipMin),random,trail:[pos(vip)],heading:0};
  }

  function advance(team,dt,s) {
    const {vip,plan,trail}=team;
    if (dist(vip,trail[0])>=2) {
      trail.unshift(pos(vip));
      if (trail.length>100) trail.pop();
    }
    if (team.wait>0) {
      team.wait=Math.max(0,team.wait-dt);
      vip.angle=team.heading+.55*Math.sin(team.wait*1.2);
      return vip;
    }
    const path=plan.legs[team.index];
    while(team.leg<path.length && dist(vip,path[team.leg])<.05) team.leg++;
    if(team.leg===path.length) {
      team.index=(team.index+1)%plan.stops.length;
      team.leg=0;
      team.wait=s.vipMin+(s.vipMax-s.vipMin)*team.random();
      return vip;
    }
    const p=path[team.leg];
    team.heading=Math.atan2(p.y-vip.y,p.x-vip.x);
    return p;
  }

  // Follow the actual trail through a doorway before widening into formation.
  function follow(team,e,dt,s,open,planner) {
    const {vip,trail,heading}=team;
    const i=e.duty.slot, side=i%2?1:-1, row=Math.floor(i/2);
    const cos=Math.cos(heading),sin=Math.sin(heading);
    const back=s.escortGap*(.55+row), across=side*s.escortGap*.8;
    let goal={x:vip.x-cos*back-sin*across,y:vip.y-sin*back+cos*across};
    const clear=(a,b)=>open(a.x,a.y,b);
    if (!clear(vip,goal) || !clear(e,goal)) {
      let remaining=s.escortGap+i*16;
      goal=trail[0];
      for (const p of trail) {
        remaining-=dist(goal,p);
        goal=p;
        if(remaining<=0) break;
      }
      if (remaining>0 && dist(goal,vip)<12) goal=e.duty.home;
    }
    if(vip.hp<=0) goal=dist(e,vip)<s.escortGap*1.5?e:vip;
    if (!clear(e,goal)) {
      e.repath=(e.repath||0)-dt;
      if(e.repath<=0 || !e.path?.length) {
        e.path=planner.investigationPath(e,goal);
        e.repath=.45;
      }
      while(e.path.length && dist(e,e.path[0])<1) e.path.shift();
      goal=e.path[0]??e;
    } else e.path=null;
    // Yield to the principal and earlier slots, steering around them on turns.
    for (const other of [vip,...team.escorts]) {
      if (other===e) break;
      const gap=dist(e,other);
      if (gap>=16 || other.hp<=0) continue;
      const ux=(e.x-other.x)/(gap||1), uy=(e.y-other.y)/(gap||1);
      const ahead=Math.min(1,5/(dist(e,goal)||1));
      let dx=(goal.x-e.x)*ahead, dy=(goal.y-e.y)*ahead;
      const push=14-gap-dx*ux-dy*uy;
      if (push<=0) continue;
      const steer=dx*uy-dy*ux>=0?1:-1;
      dx+=push*ux+steer*uy*2;
      dy+=push*uy-steer*ux*2;
      const detour={x:e.x+dx,y:e.y+dy};
      if (clear(e,detour)) goal=detour;
    }
    if (dist(e,goal)<1) {
      e.angle=heading+side*(1.3+row+.65*Math.sin(team.wait*1.5+i));
      return e;
    }
    return goal;
  }

  function draw(c,m,live,s) {
    const plan=m.vipPlan;
    if(!plan) return;
    c.save();
    c.textAlign="center";c.font="bold 30px sans-serif";c.lineJoin="round";
    function label(text,x,y,color) {
      c.lineWidth=8;c.strokeStyle="#101720";c.fillStyle=color;
      c.strokeText(text,x,y);c.fillText(text,x,y);
    }
    if(s.vipRoute) {
      c.beginPath();c.moveTo(plan.stops[0].x,plan.stops[0].y);
      for(const leg of plan.legs) for(const p of leg) c.lineTo(p.x,p.y);
      c.strokeStyle="#121824";c.lineWidth=9;c.stroke();
      c.strokeStyle=gold;c.lineWidth=5;c.setLineDash([20,9]);c.stroke();c.setLineDash([]);
      plan.stops.forEach((p,i)=>label((i+1)+"·"+p.name,p.x,p.y+60,gold));
    }
    const people=live?live.filter(e=>e.party):plan.members.map(d=>({...d.home,duty:d,angle:d.angle}));
    for(const e of people) {
      const main=e.duty.kind==="vip";
      if(main?!s.vipMarker:!s.escortMarkers) continue;
      c.save();c.translate(e.x,e.y);c.rotate(e.angle);
      c.beginPath();c.moveTo(main?27:21,0);c.lineTo(-13,-14);c.lineTo(-9,0);c.lineTo(-13,14);c.closePath();
      c.fillStyle=main?gold:blue;c.strokeStyle="#05141c";c.lineWidth=7;c.stroke();c.fill();
      c.restore();
      if(main) label("VIP",e.x,e.y-34,gold);
    }
    c.restore();
  }

  function portrait(c,e,x,y,fall=0) {
    c.save();c.translate(x,y);c.rotate(e.angle+Math.PI/2);
    const stride=fall?7:Math.sin(e.walk||0)*3;
    function oval(u,v,w,h,color) {
      c.fillStyle=color;c.beginPath();c.ellipse(u,v,w,h,0,0,Math.PI*2);c.fill();
    }
    oval(0,2,9,7,"#07122166");
    for(const side of [-1,1]) {
      oval(side*2.7,fall?fall*11:side*stride,2.1,3.8+fall*4,"#151c29");
      oval(side*(6+fall*3),-1-side*stride*.38,2.2,4.5,"#172338");
      oval(side*(6+fall*3),-5-side*stride*.38,1.4,1.6,"#d8a27a");
    }
    oval(0,0,7,5,"#30435d");oval(0,-4,2.4,2.6,"#f4eee1");
    oval(0,-5,1,1.8,"#aa3233");oval(4,-2,.9,.9,gold);
    oval(0,0,4.7,4.6,"#131b28");oval(0,-1,4.1,4.1,"#cd956e");
    oval(0,.6,4.3,3.7,"#adb0ab");oval(-.5,1,3.6,2.8,"#6e747b");
    if(e.hitT>0) oval(0,0,8,6,"#ff53465e");
    c.restore();
  }
  return {build,start,advance,follow,draw,portrait};
})();
