"use strict";

// Villa-only itinerary. Preview and simulation use the same collision-tested legs.
window.villaVip = (() => {
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const spot=(x,y,name)=>({x,y,name});
  const pos=p=>({x:p.x,y:p.y});
  const gold="#ffdb61", blue="#72eaff";
  const liftTime=1.8;
  const boardingTime=kind=>kind==="air"?6:5;
  const assembled=(team,e)=>!e.down && dist(team.vip,e)<=42;
  const roadSpeed=76;
  const driveSpeed=p=>p.reverse?32:p.court?55:roadSpeed;

  // The clock uses the same turn points, speeds and bridge crossing as the SUV.
  function drivePath(car,road,pass) {
    const x=car.x+12,y=car.y+car.h/2,cx=road[0].x;
    return [{x,y:y+42,reverse:true},{x:x-6,y:y+28,court:true},{x:x-22,y:y+20,court:true},
      {x:cx+32,y:y+20,court:true},{x:cx+9,y:y+30,court:true},{x:cx,y:y+54,court:true},
      ...road.slice(0,-1),{x:pass.x,y:pass.y+46}];
  }

  function duration(from,path,speed) {
    let total=0;
    for(const p of path) {
      total+=dist(from,p)/(speed ?? driveSpeed(p));
      from=p;
    }
    return total;
  }

  function build(m,s,random,ray) {
    if (!s.vipEnabled) return null;
    const {x,y}=m.buildings[0].waypoints[0];
    const room=m.buildings[1+Math.floor(random()*(m.buildings.length-1))];
    const center=room.waypoints[0];
    const stops=[spot(x-88,y,"办公"),spot(x-150,y+245,"散步"),
      spot(center.x+22,center.y,room.name+"会面"),spot(x+110,y+175,"休息")];
    if (random()<.5) stops.push(...stops.splice(1).reverse());
    // Include a turn margin even on the first edge of a planned leg.
    const open=(u,v,p,pad=7)=>!(m.pass.gap && ray(u,v,p.x-u,p.y-v,m.pass.gap,1,pad)!==null) &&
      !m.covers.some(b=>ray(u,v,p.x-u,p.y-v,b,1,pad)!==null);
    const planner=window.villaGuards.plan(m,(u,v,p)=>open(u,v,p),random);
    const legs=stops.map((p,i)=>planner.investigationPath(p,stops[(i+1)%stops.length]));
    const members=[{kind:"vip",label:"VIP",home:stops[0],angle:0}];
    for(let i=0;i<s.escortCount;i++) {
      const side=i%2?1:-1;
      members.push({kind:"escort",label:"保镖",home:spot(x-104+Math.floor(i/2)*30,y+side*24),angle:side*1.1,slot:i});
    }
    // The outer road can approach the cliff. Validate the full segment.
    const escapePlanner=window.villaGuards.plan(m,(u,v,p,pad=7)=>{
      const margin=pad<7 && !open(u,v,{x:u,y:v}) ? pad : 7;
      if (!open(u,v,p,margin)) return false;
      const n=Math.ceil(Math.hypot(p.x-u,p.y-v)/4)||1;
      for(let i=0;i<=n;i++) {
        if(m.summit.distance(u+(p.x-u)*i/n,v+(p.y-v)*i/n)<margin) return false;
      }
      return true;
    },random);
    const {escapeCar:car,helicopter,pass,pickupAccess}=m;
    const exits=[
      {...spot(car.x-10,car.y+26,"庄园 SUV"),kind:"car"},
      {...spot(pickupAccess.x,pickupAccess.y,"私人直升机"),kind:"air"},
    ];
    // Stay off the straight sightline between the main doors. In annexes
    // favor the back wall opposite the only entrance.
    const rooms=m.buildings.map(b=>{
      const p=b.waypoints[0];
      const cover=b.main?{x:p.x+99,y:p.y+17}:{x:p.x+Math.sign(p.x-b.doors[0].x)*24,y:p.y};
      return {...(escapePlanner.clear(p,cover)?cover:p),name:b.name,kind:"room"};
    });
    const road=m.roads[0].points.slice(1).map(([x,y])=>({x,y}));
    const drive=drivePath(car,road,pass);
    return {stops,legs,members,exits,rooms,road,drive,car,pass,helicopter,escapePlanner};
  }

  function start(plan,enemies,s,random) {
    if (!plan) return null;
    const vip=enemies.find(e=>e.duty.kind==="vip");
    const escorts=enemies.filter(e=>e.duty.kind==="escort");
    for(const e of [vip,...escorts]) {
      e.party=true;
      e.hp=e.profile.hp=e===vip?s.vipHp:s.escortHp;
    }
    return {vip,escorts,plan,phase:"routine",phaseTime:0,index:0,leg:0,wait:s.vipMin+random()*(s.vipMax-s.vipMin),
      random,trail:[pos(vip)],heading:0,reports:[],replan:0,security:0};
  }

  function available(plan,exit) {
    if(exit.kind==="car") return !plan.pass.destroyed && !plan.car.cleared;
    if(exit.kind==="air") return !plan.helicopter.destroyed && !plan.helicopter.cleared;
    return true;
  }

  // Integrate exposure along each edge. A detour through a different door
  // can outweigh the shorter route right past a reported attacker.
  function exposure(reports) {
    if(!reports.length) return null;
    return (a,b)=>{
      const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
      let risk=0;
      for(const p of reports) {
        const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(length*length||1)));
        const d=Math.hypot(a.x+dx*t-p.x,a.y+dy*t-p.y);
        if(d<155) risk=Math.max(risk,Math.min(length,220)*6*(1-d/155)**2);
      }
      return risk;
    };
  }

  function routes(plan,from,reports=[]) {
    const choices=plan.exits.filter(exit=>available(plan,exit));
    const penalty=exposure(reports);
    function pathTo(exit) {
      const path=plan.escapePlanner.investigationPath(from,exit,penalty);
      if(path.at(-1)!==exit) return null;
      let risk=0,length=0,previous=from;
      for(const p of path) {
        risk+=penalty?.(previous,p)??0;
        length+=dist(previous,p);
        previous=p;
      }
      if(exit.kind==="car" && penalty) {
        for(const p of plan.road) {
          risk+=penalty(previous,p)*.4;
          previous=p;
        }
      }
      // Boarding takes longer than passing the same position on foot.
      for(const p of reports) risk+=600*Math.max(0,1-dist(exit,p)/155)**2;
      return {exit,path,risk,length};
    }
    if(choices.length) return choices.map(pathTo).filter(Boolean);
    // Retreat to a reachable interior, favoring rooms outside the attack.
    const rooms=plan.rooms.slice().sort((a,b)=>dist(from,a)-dist(from,b));
    let best;
    for(const room of rooms) {
      const route=pathTo(room);
      if(!route) continue;
      if(!best || route.risk+route.length<best.risk+best.length) best=route;
      if(best.risk===0) break;
    }
    return best?[best]:[];
  }

  function report(team,contact) {
    const id=contact.id??"player";
    const recent=team.reports.find(p=>p.id===id);
    if(!recent || dist(recent,contact)>40) {
      team.reports.unshift({...pos(contact),id,ttl:12});
      if(team.reports.length>6) team.reports.pop();
      team.changed=true;
    } else recent.ttl=12;
    team.threat=pos(contact);
  }

  // Direct threats and full alarms bypass the perimeter radio delay.
  function warn(team,source,contact,s,radio) {
    if(team.vip.hp<=0 || team.phase==="escaped") return;
    const escort=source?.duty?.kind==="escort";
    if(escort && (!s.escortWarn || dist(source,team.vip)>s.escortRadio)) return;
    if(contact) report(team,contact);
    if(source===team.vip && team.vip.hitT>0 && !team.rushed) {
      team.rushed=true;
      if(team.phase==="gather") team.phaseTime=Math.min(2,team.phaseTime);
      if(team.phase==="prepare") team.phaseTime=Math.min(team.phaseTime,team.stageTime*.6);
    }
    if(!["routine","observe"].includes(team.phase)) return;
    team.diversion=null;
    team.phase="alarm";
    team.stageTime=team.phaseTime=s.vipReaction;
    team.gatherTime=s.vipGather;
    team.airStart=s.vipAirStart;
    team.carStart=s.vipCarStart;
    team.wait=0;
    team.vip.recognition=0;
    team.vip.recognizing=false;
    radio.send("urgent",escort?"保镖正在通知 VIP 撤离。":"VIP 已警觉，准备撤离。");
  }

  // Precautions are reversible. Only a real evacuation selects a vehicle.
  function secure(team,level,s,radio) {
    const previous=team.security;
    team.security=level;
    if(team.vip.hp<=0 || !["routine","observe"].includes(team.phase)) return;
    if(level===4) return warn(team,null,null,s,radio);
    if(level===previous) return;
    if(level===3 || previous===3) {
      // Rejoin the checked itinerary at the office, never across a wall.
      const goal=level===3 ? team.plan.rooms[0] : team.plan.stops[0];
      team.diversion={goal,path:null,retry:0};
      radio.send("alert",level===3?"庄园加强戒备，VIP 正退往主楼安全室。":"警戒下降，VIP 解除避险。");
    } else if(level===2) radio.send("alert","庄园开始搜索，保镖向 VIP 集结。");
  }

  function observe(team,contact,dt,s,radio) {
    const e=team.vip;
    const exposure=dt*(contact?.recognition??1);
    if(e.hitT>0) warn(team,e,null,s,radio);
    if(!["routine","observe"].includes(team.phase)) {
      if(!contact) {team.tracking=null;return;}
      const id=contact.actor.id??"player";
      if(team.tracking!==id) {team.tracking=id;team.confirming=0;}
      team.confirming+=exposure;
      if(team.confirming>=s.vipConfirm) warn(team,e,contact.actor,s,radio);
      return;
    }
    e.recognition=Math.max(0,Math.min(1,(e.recognition||0)+(contact?exposure/s.vipConfirm:-dt/s.vipForget)));
    e.recognizing=e.recognition>0;
    team.phase=e.recognizing?"observe":"routine";
    if(contact) e.angle=Math.atan2(contact.actor.y-e.y,contact.actor.x-e.x);
    if(e.recognition>=1) warn(team,e,contact.actor,s,radio);
  }

  function selectRoute(team,radio) {
    const routesNow=routes(team.plan,team.vip,team.reports);
    const previous=team.route?.exit;
    let route=routesNow.find(r=>r.exit===previous);
    if(!route && routesNow.length) route=routesNow[Math.floor(team.random()*routesNow.length)];
    if(!route) {
      team.phase="alarm";team.phaseTime=.8;
      return;
    }
    for(const other of routesNow) {
      if(other.risk+100<route.risk) route=other;
    }
    const changed=route.exit!==previous;
    if(changed || team.phase!=="prepare") team.phase="run";
    team.route=route;
    team.stuck=0;
    team.last=pos(team.vip);
    team.changed=false;
    team.replan=1.6;
    if(!changed) return;
    team.driver=null;
    team.engine=null;
    const {kind,name}=route.exit;
    if(kind==="room") {
      radio.send("urgent","撤离路线已断，VIP 退守"+name+"。");
      return;
    }
    const air=kind==="air";
    team.phase="prepare";
    team.stageTime=team.phaseTime=(air?team.airStart:team.carStart)*(team.rushed ? .6 : 1);
    team.engine={air,age:0,power:0,turn:0};
    if(!air) {
      // Send a real escort ahead. A lost or delayed driver never blocks a
      // departure: the SUV can be started remotely and driven by the VIP.
      const door={x:team.plan.car.x-10,y:team.plan.car.y+9};
      const driver=team.escorts.filter(e=>e.hp>0 && !e.down).sort((a,b)=>dist(a,door)-dist(b,door))[0];
      if(driver) {
        team.driver=driver;
        team.driverDoor=door;
        driver.path=null;
      }
    }
    radio.send("urgent",(previous?"VIP 改道，":"撤离路线确认，")+(air?"私人直升机开始预热。":
      team.driver?"保镖前往启动庄园 SUV。":"庄园 SUV 正在远程启动。"));
  }

  function depart(team,radio,clearCover) {
    const {vip,plan,route}=team;
    const air=route.exit.kind==="air";
    const b=air?plan.helicopter:plan.car;
    clearCover(b);
    plan.escapePlanner.invalidate();
    const x=b.x+(air?23:12),y=b.y+b.h/2;
    team.phase=air?"lift":"drive";
    team.vehicle={x,y,air,age:0,heading:-Math.PI/2,turn:team.engine.turn};
    if(!air && team.driver?.hp>0 && !team.driver.down && dist(team.driver,team.driverDoor)<10) {
      // The driver and VIP share the moving SUV, never leave a second
      // target or a casualty at the vacated parking spot.
      team.vehicle.driver=team.driver;
      team.escorts=team.escorts.filter(e=>e!==team.driver);
    }
    team.engine=team.driver=null;
    vip.x=x;vip.y=y;vip.walk=0;
    if(!air) {
      // Reverse out, turn between the planter and fountain, then join the
      // actual mountain road. The bridge is the last intercept point.
      route.path=plan.drive.slice();
    }
    radio.send("urgent",air?"VIP 专机正在起飞！":"VIP 已乘车驶向公路桥！");
  }

  function travel(team,dt,radio) {
    const {vip,vehicle:v,route,plan}=team;
    v.age+=dt;
    if(v.air) {
      vip.x=v.x+44*v.age*v.age;
      vip.y=v.y-16*Math.min(1,v.age);
      if(v.age<liftTime) return;
    } else {
      if(plan.pass.destroyed) {
        team.stopped={...v,x:vip.x,y:vip.y};
        team.vehicle=null;
        team.trail=[pos(vip)];
        selectRoute(team,radio);
        return;
      }
      const goal=route.path[0], d=dist(vip,goal);
      const angle=Math.atan2(goal.y-vip.y,goal.x-vip.x);
      const turn=angle+(goal.reverse?Math.PI:0)-v.heading;
      v.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*11);
      const speed=driveSpeed(goal);
      const step=Math.min(d,speed*dt);
      vip.x+=Math.cos(angle)*step;vip.y+=Math.sin(angle)*step;
      if(step>=d) route.path.shift();
      if(route.path.length) return;
    }
    team.phase="escaped";
    radio.send("urgent",v.air?"VIP 已乘直升机逃离。":"VIP 已越过公路桥逃离。");
  }

  function retreat(team,dt,radio,clearCover) {
    const {vip,plan}=team;
    if(team.phase==="observe" || team.phase==="escaped") return vip;
    if(team.phase==="alarm" || team.phase==="gather") {
      team.phaseTime=Math.max(0,team.phaseTime-dt);
      const transport=plan.exits.some(exit=>available(plan,exit));
      const guards=team.escorts.filter(e=>e.hp>0);
      if(transport && team.phaseTime>1e-8 && (team.phase==="alarm" || guards.length)) return vip;
      if(transport && team.phase==="alarm" && !team.route && guards.length) {
        team.phase="gather";
        team.stageTime=team.phaseTime=team.rushed?2:team.gatherTime;
        radio.send("urgent","VIP 正召集保镖，撤离路线尚未确认。");
        return vip;
      }
      if(transport && team.phase==="gather" && !team.rushed && !team.regroupWait &&
        guards.some(e=>!assembled(team,e))) {
        team.regroupWait=true;
        team.stageTime=team.phaseTime=2;
        return vip;
      }
      selectRoute(team,radio);
      return vip;
    }
    const exit=team.route?.exit;
    if(team.phase==="hold") {
      if(!team.changed || team.replan>0) return vip;
    }
    if(team.phase==="board" && available(plan,exit)) {
      if(dist(vip,exit)>6) {team.phase="run";team.route.path=[exit];return exit;}
      team.phaseTime=Math.max(0,team.phaseTime-dt);
      if(team.phaseTime>1e-8) return vip;
      depart(team,radio,clearCover);
      return vip;
    }
    if(!available(plan,exit) || team.stuck>.5 || (team.changed && team.replan<=0)) {
      selectRoute(team,radio);
      if(team.phase==="alarm") return vip;
    }
    if(team.phase==="prepare") {
      team.phaseTime=Math.max(0,team.phaseTime-dt);
      if(team.phaseTime>1e-8) return vip;
      team.phase="run";
      radio.send("urgent",team.engine.air?"专机已就绪，VIP 正赶往机场。":"车辆已就绪，VIP 正赶往庄园 SUV。");
    }
    team.stuck=dist(vip,team.last)<.01?team.stuck+dt:0;
    team.last=pos(vip);
    const {path,exit:goal}=team.route;
    while(path.length && dist(vip,path[0])<.05) path.shift();
    if(!path.length) {
      if(goal.kind==="room") {
        team.phase="hold";
        team.heading=team.threat?Math.atan2(team.threat.y-vip.y,team.threat.x-vip.x):vip.angle;
      } else {
        team.phase="board";
        team.stageTime=team.phaseTime=boardingTime(goal.kind);
        radio.send("urgent",goal.kind==="air"?"VIP 正在登机，立即拦截！":"VIP 正在上车，立即拦截！");
      }
      return vip;
    }
    team.heading=Math.atan2(path[0].y-vip.y,path[0].x-vip.x);
    return path[0];
  }

  function assignCover(team,dt,s) {
    team.runSpeed=s.vipRun*team.vip.profile.speed;
    if(team.driver?.hp<=0) team.driver=null;
    const engine=team.engine;
    if(engine && dt>0 && team.vip.hp>0) {
      engine.age+=dt;
      const atDoor=team.driver && dist(team.driver,team.driverDoor)<5;
      if(engine.air) {
        const left=Math.max(dt,team.phaseTime);
        engine.power+=(1-engine.power)*dt/left;
        engine.turn+=dt*19*engine.power;
      } else if(atDoor || !team.driver || team.phaseTime<=2 || team.phase!=="prepare") {
        engine.power=Math.min(1,engine.power+dt*.65);
      }
    }
    team.replan=Math.max(0,team.replan-dt);
    for(const p of team.reports) p.ttl-=dt;
    team.reports=team.reports.filter(p=>p.ttl>0);
    if(!team.reports.length) team.threat=null;
    const alive=team.escorts.filter(e=>e.hp>0);
    for(const e of alive) e.rear=false;
    if(team.vip.hp<=0 || !["alarm","prepare","run","board","hold"].includes(team.phase)) return;
    team.coverTime=(team.coverTime||0)-dt;
    if(team.coverTime<=0 || team.rear===team.driver || !alive.includes(team.rear) || team.rear.ammo?.reload || team.rear.dodge) {
      const ready=alive.filter(e=>e!==team.driver && !e.dodge && !e.ammo?.reload && e.ammo?.rounds!==0);
      team.rear=ready.length ? ready[(ready.indexOf(team.rear)+1)%ready.length] : null;
      team.coverTime=s.escortHold;
    }
    if(team.rear) team.rear.rear=true;
    for(const e of alive) if(!e.rear) e.regroup=false;
  }

  function advance(team,dt,s,radio,clearCover) {
    const {vip,plan,trail}=team;
    if (dist(vip,trail[0])>=2) {
      trail.unshift(pos(vip));
      if (trail.length>100) trail.pop();
    }
    if(team.phase!=="routine") return retreat(team,dt,radio,clearCover);
    if(team.diversion) {
      const d=team.diversion;
      if(dist(vip,d.goal)<.05) {
        if(team.security===3) return vip;
        team.diversion=null;
        team.index=team.leg=0;
        team.wait=s.vipMin;
        return vip;
      }
      d.retry-=dt;
      if(!d.path || d.retry<=0) {
        d.path=plan.escapePlanner.investigationPath(vip,d.goal);
        d.retry=1;
      }
      while(d.path.length && dist(vip,d.path[0])<.05) d.path.shift();
      if(!d.path.length) return vip;
      const p=d.path[0];
      team.heading=Math.atan2(p.y-vip.y,p.x-vip.x);
      return p;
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
    if(team.vehicle) return e;
    if(e===team.driver && vip.hp>0) {
      const door=team.driverDoor;
      if(dist(e,door)<1) {e.angle=0;return e;}
      e.repath=(e.repath||0)-dt;
      if(!e.path?.length || e.repath<=0) {
        e.path=team.plan.escapePlanner.investigationPath(e,door);
        e.repath=1;
      }
      while(e.path.length && dist(e,e.path[0])<1) e.path.shift();
      return e.path[0]??e;
    }
    if (e.rear && team.threat) {
      e.angle=Math.atan2(team.threat.y-e.y,team.threat.x-e.x);
      const gap=dist(e,vip);
      if(gap>s.escortLeash) e.regroup=true;
      if(gap<s.escortLeash*.6) e.regroup=false;
      if(!e.regroup && open(e.x,e.y,vip)) return e;
    }
    const i=e.duty.slot, side=i%2?1:-1, row=Math.floor(i/2);
    const cos=Math.cos(heading),sin=Math.sin(heading);
    const screening=team.phase==="run" && !e.rear && row===0;
    const close=["gather","prepare"].includes(team.phase) ||
      (team.security>=2 && ["routine","observe"].includes(team.phase));
    const gap=close?Math.min(17,s.escortGap):s.escortGap;
    const back=gap*(screening?-.65:.55+row), across=side*gap*.8;
    let goal={x:vip.x-cos*back-sin*across,y:vip.y-sin*back+cos*across};
    const clear=(a,b)=>open(a.x,a.y,b);
    if (!clear(vip,goal) || !clear(e,goal)) {
      let remaining=gap+i*16;
      goal=trail[0];
      for (const p of trail) {
        remaining-=dist(goal,p);
        goal=p;
        if(remaining<=0) break;
      }
      if (!close && team.phase==="routine" && remaining>0 && dist(goal,vip)<12) goal=e.duty.home;
    }
    if(vip.hp<=0 || team.phase==="escaped") goal=dist(e,vip)<s.escortGap*1.5?e:vip;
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
      e.angle=close?heading+side*(1.9+row*.7+.3*Math.sin(team.phaseTime*2+i)):
        heading+side*(1.3+row+.65*Math.sin(team.wait*1.5+i));
      return e;
    }
    return goal;
  }

  function status(team) {
    switch(team.phase) {
      case "observe": return "VIP ?";
      case "alarm": return "VIP 已警觉";
      case "gather": return team.regroupWait?"等待归队":"保镖集结";
      case "prepare": return team.engine.air?"旋翼预热":
        team.driver && !team.engine.power?"司机就位中":"车辆启动";
      case "run": return team.route.exit.kind==="room"?"VIP 退守":"VIP 赶往"+team.route.exit.name;
      case "board": return team.route.exit.kind==="air"?"VIP 登机":"VIP 上车";
      case "hold": return "VIP 固守";
      case "drive": return "VIP 乘车逃离中";
      case "lift": return "VIP 专机起飞中";
      case "escaped": return "VIP 已逃离";
      default:
        if(team.security===3) return dist(team.vip,team.plan.rooms[0])<.05?"VIP 主楼避险":"VIP 返回主楼";
        return team.security===2?"保镖集结":"VIP";
    }
  }

  // Only visible members participate in label placement. Keep the doorway
  // and the principal readable when the escort column closes ranks.
  function labels(c,team,people,s) {
    const placed=[];
    c.save();
    c.font="bold 9px sans-serif";c.textAlign="center";c.textBaseline="middle";
    c.lineWidth=3;c.strokeStyle="#101822";
    for(const {e,x,y} of people) {
      const main=e===team.vip;
      const text=main?(team.route && !team.vehicle?"VIP":status(team)):
        e===team.driver?"司机":e.rear?"掩护":team.phase==="run"?"护送":e.duty.label;
      const half=text.length*4.5;
      const top=e.recognition && s.detectionCue?46:main && team.vehicle?38:30;
      const side=x<people[0].x?-1:1;
      for(const [dx,dy] of [[0,-top],[0,19],[side*24,-7],[-side*24,-7],[0,-top-14]]) {
        const u=x+dx,v=y+dy;
        if(people.some(p=>p.e!==e && Math.abs(u-p.x)<half+11 && v>p.y-28 && v<p.y+15) ||
           placed.some(p=>Math.abs(p.x-u)<half+p.half && Math.abs(p.y-v)<13)) continue;
        c.fillStyle=main?gold:blue;
        c.strokeText(text,u,v);c.fillText(text,u,v);
        placed.push({x:u,y:v,half});
        break;
      }
    }
    c.restore();
  }

  // A projection only. A new path, a hit, or a disabled exit changes the ETA.
  // Only travel() can finish an escape.
  function remaining(team) {
    if(team.vip.hp<=0 || !team.route) return null;
    const {vip,route,plan,phase,vehicle}=team;
    if(phase==="drive") return duration(vip,route.path);
    if(phase==="lift") return Math.max(0,liftTime-vehicle.age);
    if(!["prepare","run","board"].includes(phase) || route.exit.kind==="room" ||
      !available(plan,route.exit)) return null;
    const air=route.exit.kind==="air";
    const ride=air?liftTime:duration({x:plan.car.x+12,y:plan.car.y+plan.car.h/2},plan.drive);
    if(phase==="board") return team.phaseTime+ride;
    return (phase==="prepare"?team.phaseTime:0)+duration(vip,route.path,team.runSpeed)+
      boardingTime(route.exit.kind)+ride;
  }

  function hud(c,width,team,y=79) {
    if(team.vip.hp<=0 || (team.phase==="routine" && team.security<2) || ["observe","escaped"].includes(team.phase)) return;
    const x=width-116;
    const timed=["gather","prepare","board"].includes(team.phase);
    const eta=remaining(team);
    const h=eta!==null?43:timed?29:17;
    const ink=eta!==null && eta<10?"#ff8571":gold;
    c.save();
    c.fillStyle="#121a22f5";c.fillRect(x,y,110,h);
    c.fillStyle=ink;c.fillRect(x,y,2,h);
    c.font="bold 8px sans-serif";c.textAlign="left";c.textBaseline="middle";
    if(eta!==null) {
      const sec=Math.max(1,Math.ceil(eta));
      const two=n=>String(n).padStart(2,"0");
      c.fillText("VIP 紧急撤离",x+6,y+8);
      c.textAlign="right";c.font="bold 10px monospace";
      c.fillText(two(Math.floor(sec/60))+":"+two(sec%60),x+104,y+8);
      c.font="bold 8px sans-serif";c.textAlign="left";
      c.fillStyle="#afc3d1";
      c.fillText(team.route.exit.kind==="air"?"机场  /  预计起飞":"公路  /  预计越桥",x+6,y+20);
    } else if(timed) {
      const guards=team.escorts.filter(e=>e.hp>0);
      c.fillText("VIP 撤离准备",x+6,y+8);
      c.textAlign="right";
      c.fillText(guards.filter(e=>assembled(team,e)).length+"/"+guards.length+" 到位",x+104,y+8);
      c.textAlign="left";
    }
    c.fillStyle="#f5f8ff";
    c.fillText(status(team),x+6,y+h-9);
    if(timed) {
      c.textAlign="right";
      c.fillText(team.phaseTime.toFixed(1)+" 秒",x+104,y+h-9);
      c.fillStyle=ink;c.fillRect(x,y+h-2,110*(1-team.phaseTime/team.stageTime),2);
    }
    c.restore();
  }

  function drawPickup(c,m,s,from,chosen) {
    if(chosen?.sled) return drawSite(c,m,s,from,chosen,true);
    for(const goal of [m.pickup,m.roadPickup]) {
      drawSite(c,m,s,from,goal,!chosen || chosen.id===goal.id);
    }
  }

  function drawSite(c,m,s,from,goal,available) {
    const lost=goal.sled ? false : goal.road ? m.pass.destroyed : m.helicopter.destroyed;
    const start=from??m.playerSpawn;
    c.save();
    if(s.pickupRoute && available && !lost && (from || !goal.road)) {
      // Drafts show both checked drop routes. Live guidance starts at the player.
      const access=goal.sled || goal.road || m.helicopter.cleared ? goal : m.pickupAccess;
      const paths=from ? [m.vipPlan?.escapePlanner.investigationPath(start,access)] : m.pickupRoutes;
      paths.forEach((path,i)=>{
        if (!path?.length || dist(path.at(-1),access)>0 || dist(start,goal)<=s.pickupRadius) return;
        c.beginPath();c.moveTo(start.x,start.y);
        let prev=start;
        for(const p of path) {
          if (dist(p,goal)<=36) {
            const length=dist(prev,goal);
            if(length>36) c.lineTo(goal.x+36*(prev.x-goal.x)/length,goal.y+36*(prev.y-goal.y)/length);
            break;
          }
          c.lineTo(p.x,p.y);
          prev=p;
        }
        c.lineJoin="round";
        c.lineWidth=10;c.strokeStyle="#0e2823";c.stroke();
        c.lineWidth=6;c.strokeStyle=goal.sled?"#ffcb58":i || goal.road?"#89caff":"#73ffbc";c.setLineDash([18,10]);c.stroke();c.setLineDash([]);
      });
      c.beginPath();c.arc(start.x,start.y,12,0,Math.PI*2);
      c.fillStyle="#fff";c.fill();c.strokeStyle="#195b4c";c.lineWidth=4;c.stroke();
    }
    if(s.pickupView && available) {
      c.translate(goal.x,goal.y);
      if(goal.sled) {
        c.lineWidth=6;c.strokeStyle="#ffcb58";
        c.beginPath();c.arc(0,0,goal.radius,0,Math.PI*2);c.stroke();
        c.restore();
        return;
      }
      if(goal.road) {
        c.lineWidth=6;c.strokeStyle=lost?"#ff8065":"#72dbff";
        c.beginPath();c.arc(0,0,34,0,Math.PI*2);c.stroke();
        c.fillStyle="#092439";c.fillRect(-92,-86,184,44);
        c.fillStyle=c.strokeStyle;c.font="bold 30px sans-serif";c.textAlign="center";
        c.fillText(lost?"公路已毁":"接应车 "+goal.id,0,-54);
        c.restore();
        return;
      }
      c.lineWidth=6;c.strokeStyle=lost?"#ff8065":"#78ffb4";
      c.beginPath();c.arc(0,0,48,0,Math.PI*2);c.stroke();
      c.fillStyle="#092f28";c.fillRect(-92,53,184,44);
      c.fillStyle=lost?"#ff987b":"#99ffce";c.font="bold 30px sans-serif";c.textAlign="center";
      c.fillText(lost?"机场已毁":"汇合点 "+goal.id,0,85);
    }
    c.restore();
  }

  function draw(c,m,live,s,team) {
    const plan=m.vipPlan;
    if(!plan) return;
    c.save();
    c.textAlign="center";c.font="bold 30px sans-serif";c.lineJoin="round";
    function label(text,x,y,color) {
      c.lineWidth=8;c.strokeStyle="#101720";c.fillStyle=color;
      c.strokeText(text,x,y);c.fillText(text,x,y);
    }
    const fleeing=!!team?.route, ended=team && (team.vip.hp<=0 || team.phase==="escaped");
    if(s.vipEscapeView && !ended) {
      const from=team?.vip ?? plan.stops[0];
      const choices=fleeing?[team.route]:routes(plan,from,team?.reports);
      for(const route of choices) {
        const color=fleeing?"#ff6756":"#ffa365";
        c.beginPath();c.moveTo(from.x,from.y);
        for(const p of route.path) c.lineTo(p.x,p.y);
        if(route.exit.kind==="car" && team?.phase!=="drive") {
          for(const p of plan.road) c.lineTo(p.x,p.y);
        }
        c.strokeStyle="#251821";c.lineWidth=10;c.stroke();
        c.strokeStyle=color;c.lineWidth=6;c.setLineDash(fleeing?[]:[15,13]);c.stroke();c.setLineDash([]);
        const exit=route.exit;
        c.beginPath();c.arc(exit.x,exit.y,42,0,2*Math.PI);c.stroke();
      }
    }
    if(s.vipRoute && !fleeing && !ended) {
      c.beginPath();c.moveTo(plan.stops[0].x,plan.stops[0].y);
      for(const leg of plan.legs) for(const p of leg) c.lineTo(p.x,p.y);
      c.strokeStyle="#121824";c.lineWidth=9;c.stroke();
      c.strokeStyle=gold;c.lineWidth=5;c.setLineDash([20,9]);c.stroke();c.setLineDash([]);
      plan.stops.forEach((p,i)=>label((i+1)+"·"+p.name,p.x,p.y+60,gold));
    }
    const tags=[];
    const people=live?live.filter(e=>e.party):plan.members.map(d=>({...d.home,duty:d,angle:d.angle}));
    for(const e of people) {
      const main=e.duty.kind==="vip";
      if(main?!s.vipMarker:!s.escortMarkers) continue;
      c.save();c.translate(e.x,e.y);c.rotate(e.angle);
      c.beginPath();c.moveTo(main?27:21,0);c.lineTo(-13,-14);c.lineTo(-9,0);c.lineTo(-13,14);c.closePath();
      c.fillStyle=main?gold:blue;c.strokeStyle="#05141c";c.lineWidth=7;c.stroke();c.fill();
      c.restore();
      if(main) label(team?status(team):"VIP",e.x,e.y-34,gold);
      else if(s.escortMarkers && s.vipCoverView && !ended && (fleeing || team?.phase==="alarm"))
      {
        const side=e.duty.slot%2?1:-1;
        const x=e.x+side*64;
        let y=e.y+30;
        while(tags.some(p=>Math.abs(p.x-x)<70 && Math.abs(p.y-y)<36)) y+=36;
        tags.push({x,y});
        c.strokeStyle=e.rear?"#ff9975":blue;c.lineWidth=3;
        c.beginPath();c.moveTo(e.x,e.y);c.lineTo(x-side*30,y-10);c.stroke();
        label(e.rear?"掩护":"护送",x,y,c.strokeStyle);
      }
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
    if(!fall && e.hp>0) {
      c.strokeStyle="#ffda9ec4";c.lineWidth=.65;
      c.beginPath();c.arc(0,0,4.3,Math.PI*1.04,Math.PI*1.43);c.stroke();
    }
    if(e.hitT>0) oval(0,0,8,6,"#ff53465e");
    c.restore();
  }
  return {build,start,advance,travel,follow,draw,portrait,observe,warn,report,secure,assignCover,drawPickup,status,remaining,hud,labels,roadSpeed};
})();
