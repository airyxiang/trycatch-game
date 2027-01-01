"use strict";

// Injection's establishing shots use the live map but no simulation actors,
// mission timers, visibility queries or gameplay random numbers.
window.villaArrival = (() => {
  const cut=8.2, duration=14.4, tau=2*Math.PI;
  const pickupTime=3.55, escapeTime=1.72;
  const clamp=t=>Math.max(0,Math.min(1,t));
  function ease(a,b,t) {
    const p=clamp((t-a)/(b-a));
    return p*p*(3-2*p);
  }
  const rotorGain=t=>(.25+.75*ease(0,2,t))*(1-ease(3,7.6,t));
  function shot(t) {
    const pad=t<cut;
    const travel=clamp((t-6.82)/1.6);
    const approach=clamp((10.36-t)/2.28);
    // Match the SUV heading to the tangent of its decelerating driveway turn.
    const turn=Math.atan(.793*clamp(1-approach/.84))*ease(0,.17,approach);
    const lift=1-ease(.62,2.76,t);
    return {
      pad, lift,
      heliX:-124*(1-clamp(t/2.63))**2,
      heliY:24*(1-ease(0,2.42,t)),
      wash:ease(.35,2.12,t)*(1-ease(2.74,6.4,t)),
      carX:pad ? 4+169*travel**2 : 177*approach**2,
      carY:pad ? 78 : 24+33*ease(0,.84,approach),
      heading:pad ? 0 : Math.PI+turn,
      door:pad ? ease(4.16,4.56,t)*(1-ease(6.36,6.72,t)) :
        ease(10.35,10.69,t)*(1-ease(11.75,12.12,t)),
      x:pad ? -45*(1-ease(0,2.5,t))+67*travel**2 : 92*approach**2,
      y:pad ? 19+25*ease(2.6,5.9,t)+22*travel : 21+29*approach-49*ease(10.52,13.87,t),
      zoom:pad ? 1.51+.69*ease(.72,5.8,t)-.29*travel : 1.72+.76*ease(9,13.6,t),
    };
  }
  function panel(c,ink,...points) {
    c.beginPath();
    for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
    c.fillStyle=ink;
    c.fill();
  }
  function oval(c,x,y,rx,ry,ink) {
    c.fillStyle=ink;
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau); c.fill();
  }
  function glow(c,x,y,r,ink) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+"00");
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function lamp(c,x,y,ink,r) {
    glow(c,x,y,r,ink+"bc");
    oval(c,x,y,1.55,.94,"#fffbe8");
  }

  // Painted in local aircraft space with a separate pass for the turning blades.
  function helicopter(c,p,t,blades) {
    c.save();
    c.translate(p.heliX,p.heliY);
    const yaw=-.21*p.lift;
    if(!blades) {
      c.save();
      c.translate(4+24*p.lift,6+25*p.lift);
      c.rotate(yaw);
      c.globalAlpha=.53-.31*p.lift;
      oval(c,1,0,29,13,"#0b1725");
      panel(c,"#0b1725",-12,-5,-54,-2,-54,2,-12,5);
      c.restore();
    }
    c.translate(0,-16*p.lift+.46*Math.sin(t*14)*p.lift);
    c.rotate(yaw);
    c.scale(1+.43*p.lift,1+.43*p.lift);
    if(blades) {
      // Integrate a gradual spool-down after touchdown.
      const stop=Math.min(3.7,Math.max(0,t-2.8));
      const turn=19*(Math.min(2.8,t)+stop-stop*stop/7.4)+(p.turn??0);
      c.save();c.translate(-50,0);c.rotate(-turn*2.3);
      c.fillStyle="#d5e2e9";c.fillRect(-6,-.8,12,1.6);c.restore();
      c.rotate(turn);
      for(let i=0;i<4;i++) {
        c.rotate(tau/4);
        for(let j=6;j>=0;j--) {
          c.save();c.rotate(-j*.071*(p.power??(1-stop/3.7)));
          c.globalAlpha=j ? .082 : 1;
          panel(c,"#111e28e8",2,-.9,43,-2,45,.8,6,1.2);
          c.fillStyle="#ffce6e";c.fillRect(40,-1.65,1.7,2.55);
          c.restore();
        }
      }
      oval(c,0,0,3.6,3.6,"#070f19");oval(c,0,-.5,2.4,2.4,"#9faeb6");
      oval(c,0,-.5,1.35,1.35,"#364557");
      c.restore();return;
    }
    panel(c,"#101e2b",-52,-2,-6,-6,-6,6,-52,2);
    panel(c,"#61727f",-52,-1.8,-12,-4,-17,0,-51,-.2);
    c.fillStyle="#c79f5d";c.fillRect(-48,-1.3,27,.8);
    panel(c,"#223341",-41,-11,-36,-10,-35,10,-41,11);
    for(const side of [-1,1]) {
      c.save();c.scale(1,side);
      c.fillStyle="#131e2a";c.fillRect(-15,13,33,1.65);
      for(const x of [-10,10]) c.fillRect(x,8,2,6);
      panel(c,"#0d1823",-23,0,-19,8,-9,11.5,15,11,24,7,28,1,28,-.3);
      panel(c,side<0?"#405565":"#243747",-22,0,-16,7,-8,10,14,10,25,5,27,0);
      panel(c,"#0a1b29",8,.55,11,9,18,8,25,4,26,.55);
      panel(c,"#5b8ca1",11,1.2,13,7.5,18,6.5,24,3.6,24.5,1.2);
      panel(c,"#c8e7edb3",16,1.2,14,7.3,16,7,20,1.2);
      c.fillStyle="#d4b26e";c.fillRect(-16,7,24,.85);
      for(const x of [-11,-5,1]) {
        c.fillStyle="#0c1c29";c.fillRect(x,4,5,2.7);
        c.fillStyle="#8eafba";c.fillRect(x,4,5,.55);
      }
      c.fillStyle="#0c1821";c.fillRect(-17,1.4,9,2.1);
      for(let i=0;i<5;i++){c.fillStyle="#708089";c.fillRect(-16+1.5*i,1.5,.55,2);}
      lamp(c,5,10,side>0?"#fe574b":"#4dffac",4);
      c.restore();
    }
    const door=ease(2.55,2.96,t)*(1-ease(4.64,5.02,t));
    c.fillStyle="#060e16";c.fillRect(-4,5,12*door,6.3);
    c.fillStyle="#a68e68";c.fillRect(-4,10.2,12*door,1.1);
    if(t%.91<.14) lamp(c,-43,0,"#ff3421",9);
    c.restore();
  }

  function suv(c,p,t) {
    c.save();c.translate(p.carX,p.carY);c.rotate(p.heading);
    c.fillStyle="#0f233169";c.fillRect(-23,-8,53,24);
    c.fillStyle="#0a121a";c.fillRect(-24,-10,49,20);
    c.fillStyle="#313e49";c.fillRect(-23,-9,47,18);
    c.fillStyle="#09161f";c.fillRect(-16,-9,30,18);
    c.fillStyle="#1d2d39";c.fillRect(-13,-7.5,21,15);
    c.fillStyle="#344550";c.fillRect(-12,-6,19,12);
    panel(c,"#678b9e",8,-7.6,14,-8.5,14,8.5,8,7.6);
    panel(c,"#d2f5ffa6",8,-5,14,-2,14,0,8,-3);
    c.fillStyle="#18242d";c.fillRect(15,-8,8,16);
    c.fillStyle="#82969f";c.fillRect(24,-8,1.1,16);
    c.fillStyle="#435861";c.fillRect(-20,-8,3.2,16);
    for(const side of [-1,1]) {
      c.save();c.scale(1,side);
      if(!p.parked && !p.road) {
        const light=c.createLinearGradient(24,0,97,0);
        light.addColorStop(0,"#fff5c2bd");light.addColorStop(1,"#fff3cb00");
        panel(c,light,24,4,96,-8,96,29,24,9);
      }
      if(!p.road) {
        lamp(c,24,7,"#fff1be",p.parked?4:9);
        lamp(c,-23,7,"#ff3427",p.pad&&t>6.8?4:7);
      }
      c.fillStyle="#070f16";
      for(const x of [-20,12]) c.fillRect(x,9,9,2.2);
      c.fillStyle="#96a5af";c.fillRect(-13,6.5,21,.8);
      c.fillStyle="#1c2b35";c.fillRect(8,9,3,3.1);
      c.restore();
    }
    if (p.rescue) {
      c.fillStyle="#a7c8d4";c.fillRect(-12,-7,19,14);
      c.fillStyle="#294358";c.fillRect(-10,-6,11,12);
      c.fillStyle="#698798";
      for(let x=-9;x<1;x+=4) c.fillRect(x,-6,1.5,12);
      c.fillStyle="#154c70";c.fillRect(3,-7,3,14);
      for(const side of [-1,1]) lamp(c,4,side*4,"#53daff",side*Math.sin(t*17)>0?10:4);
    } else {
      c.fillStyle="#d6b06b";
      c.fillRect(-12,-7,19,1);c.fillRect(-12,6,19,1);
      panel(c,"#e4c380",3,0,-1,3,-5,0,-1,-3);
      panel(c,"#253a48",1,0,-1,1.4,-3,0,-1,-1.4);
    }
    const side=p.pad?-1:1;
    c.translate(-1,side*9.7);c.rotate(-side*p.door*1.06);
    c.fillStyle="#101d28";c.fillRect(-12,-1.2,12,2.4);
    c.fillStyle="#9cb5bf";c.fillRect(-12,-.8,11,.6);
    c.restore();
  }

  // Fade the assembled vehicle, so the undercarriage cannot show through
  // the roof. Only the small car layer needs a mask, and only in the pass.
  let body;
  function roadCar(c,p,time,road) {
    const {pass,settings,cx,cy}=road;
    const x=p.carX+cx, y=p.carY+cy, depth=y-pass.y;
    const sin=Math.sin(p.heading), cos=Math.cos(p.heading);
    const mist=offset=>window.villaSummit.roadMist(pass,settings,time,x+cos*offset,y+sin*offset);
    const front=mist(24), rear=mist(-23), air=mist(0);
    const visibility=f=>1-ease(.03,.85,f);
    const inbound=sin<0;
    c.save();
    c.translate(p.carX,p.carY);c.rotate(p.heading);
    // Two overlapping lobes per lamp: the pool on the road and a broader
    // scattering halo. The near end stays visible through deeper fog.
    for(const side of [-1,1]) {
      c.save();c.translate(24,side*7);c.rotate(side*.065);
      const beam=(reach,width,alpha)=>{
        c.save();c.scale(reach,width);
        const light=c.createRadialGradient(.28,0,0,.43,0,.57);
        light.addColorStop(0,"#fff3be");light.addColorStop(.52,"#ffefba77");light.addColorStop(1,"#ffe6a800");
        c.globalAlpha*=alpha;
        c.fillStyle=light;c.fillRect(0,-.6,1,1.2);c.restore();
      };
      const power=inbound?1-.42*front:1-ease(.07,.93,front);
      if(inbound && depth>0) beam(174,21,.26*ease(0,84,depth));
      beam(108-23*front,21,.49*power);
      beam(65,48,.36*front*power);
      c.restore();
    }
    if(p.spray) {
      c.save();c.globalAlpha*=visibility(rear);
      for(let i=0;i<22;i++) {
        const age=(time*2.2+i*.381)%1;
        c.fillStyle="rgba(221,241,255,"+(.42*(1-age))+")";
        c.beginPath();c.arc(-19-age*32,(i%2?1:-1)*(9+Math.sin(i)*age*9),1+age*4,0,tau);c.fill();
      }
      c.restore();
    }
    if(front || rear || air) {
      if(!body) {
        const layer=document.createElement("canvas");
        layer.width=layer.height=160;
        body=layer.getContext("2d");
        body.setTransform(2,0,0,2,80,80);
      }
      body.clearRect(-40,-40,80,80);
      suv(body,{...p,carX:0,carY:0,heading:0},time);
      const fade=body.createLinearGradient(-23,0,24,0);
      for(const [u,f] of [[0,rear],[.5,air],[1,front]]) fade.addColorStop(u,"rgba(0,0,0,"+visibility(f)+")");
      body.globalCompositeOperation="destination-in";
      body.fillStyle=fade;body.fillRect(-40,-40,80,80);
      body.globalCompositeOperation="source-over";
      c.drawImage(body.canvas,-40,-40,80,80);
    } else suv(c,{...p,carX:0,carY:0,heading:0},time);

    for(const side of [-1,1]) {
      c.save();
      c.globalAlpha*=inbound ? 1-.42*front : 1-ease(.08,.87,front);
      glow(c,24,side*7,10+11*front,"#ffde88bd");
      oval(c,24,side*7,1.5,1.35,"#fffce4");
      c.restore();
      c.save();
      // At the far end the glass disappears first, then the red glow.
      c.globalAlpha*=inbound ? visibility(rear) : 1-ease(209,281,depth);
      glow(c,-23,side*7,8+6*rear,"#ff27169c");
      glow(c,-23,side*7,4+2*rear,"#ff2b10ed");
      oval(c,-23,side*7,1.2,1.8,"#ff7048");
      oval(c,-23,side*7,.65,1.3,"#ffdeb1");
      c.restore();
    }
    c.restore();
  }

  // Cross the narrow span in lane and turn around on the north shoulder.
  function pickup(c,x,y,time,progress,road,elapsed=0,player=null,waiting=false) {
    const drive=clamp(progress/.7), turn=Math.PI*ease(.7,1,progress);
    const away=Math.max(0,elapsed-.7);
    const offset=357*(1-drive*drive*(2.45-1.45*drive));
    const carX=x+14*(Math.cos(turn)+1-ease(0,48,offset));
    const carY=y+offset-14*Math.sin(turn)+172*(away<.9?away*away/1.8:away-.45);
    const heading=-Math.PI/2-turn, door=ease(.91,1,progress)*(1-ease(.35,.7,elapsed));
    c.save();
    c.globalAlpha*=ease(0,.13,progress)*(1-ease(pickupTime-.23,pickupTime,elapsed));
    if(player && Math.hypot(player.x-carX,player.y-carY)<26) c.globalAlpha*=.55;
    roadCar(c,{carX,carY,heading,door,rescue:true,road:true,spray:(progress<1 && !waiting) || away>0},time,road);
    c.restore();
  }

  function escape(c,exit,road,time,elapsed) {
    c.save();
    c.globalAlpha*=1-ease(escapeTime-.22,escapeTime,elapsed);
    roadCar(c,{carX:exit.x-road.cx,carY:exit.y-road.cy+window.villaVip.roadSpeed*elapsed,
      heading:Math.PI/2,door:0,road:true,spray:true},time,road);
    c.restore();
  }

  function parkedCar(c) {
    suv(c,{carX:12,carY:26,heading:-Math.PI/2,door:0,parked:true},0);
  }

  function boarding(c,team,cx,cy) {
    const air=team.route.exit.kind==="air";
    const b=air?team.plan.helicopter:team.plan.car;
    const open=ease(0,.48,team.stageTime-team.phaseTime)*ease(0,.34,team.phaseTime);
    c.save();c.translate(b.x-cx,b.y-cy);
    if(air) {
      c.fillStyle="#0b1015";c.fillRect(19,18,12*open,6);
      c.fillStyle="#ffc76b";c.fillRect(19,23,12*open,1);
    } else {
      c.translate(2,27);c.rotate(open*1.1);
      c.fillStyle="#09151f";c.fillRect(-1,0,3,12);
      c.fillStyle="#d6ad5e";c.fillRect(0,1,1,10);
    }
    c.restore();
  }

  function departure(c,v,x,y,road=null) {
    if(!v.air) {
      if(road && y+road.cy>road.pass.y-130) {
        roadCar(c,{carX:x,carY:y,heading:v.heading,door:0,road:true,spray:true},road.time,road);
        return;
      }
      suv(c,{carX:x,carY:y,heading:v.heading,door:0,parked:!road},v.age);
      return;
    }
    const lift=clamp(v.age);
    // Touchdown rotates for 2.8 seconds at full speed, then coasts for 3.7.
    const pose={heliX:x,heliY:y+16*lift,lift,turn:(v.turn??0)+19*(2.8+3.7/2)};
    helicopter(c,pose,v.age,false);
    helicopter(c,pose,v.age,true);
  }

  function parkedHeli(c,b) {
    c.save();c.translate(23,13);
    if(b.destroyed) {
      glow(c,0,0,57,"#171519ff");
      for(let i=0;i<46;i++) {
        const a=i*2.4, r=13+31*Math.sin(i*7)**2;
        const x=r*Math.cos(a),y=r*Math.sin(a)*.84;
        panel(c,i%3?"#18191c":"#666e73",x,y,x+1,y+2,x+5*Math.cos(a),y+5*Math.sin(a));
      }
      panel(c,"#13191e",-54,7,-32,-2,-12,0,-10,6,-29,2,-50,12);
      panel(c,"#494e51",-51,7,-33,-2,-24,-1,-43,7);
      panel(c,"#11161b",-23,-7,-10,-13,16,-10,28,2,14,11,-13,9);
      panel(c,"#514a44",-19,-6,-10,-11,4,-9,-3,-5,-9,5);
      panel(c,"#46515b",11,-9,21,-5,26,3,19,1,13,7,7,3);
      panel(c,"#222832",0,-2,22,-28,29,-29,22,-23,2,1,-19,22,-37,26,-19,18);
      for(let i=0;i<7;i++) {
        const x=15*Math.sin(i*4),y=7*Math.cos(i*5);
        glow(c,x,y,7,"#fc481790");oval(c,x,y,1.5,.8,"#ffa042");
      }
    } else {
      const pose={heliX:0,heliY:0,lift:0};
      helicopter(c,pose,7,false);
      if(b.hp<b.maxHp) {
        glow(c,-9,0,16,"#070a0eff");
        panel(c,"#111517",7,-4,18,-9,13,-3,16,3);
        if(b.hp<=b.maxHp/2) glow(c,-10,1,7,"#f6641bda");
      }
    }
    c.restore();
  }

  // The fixed hull stays in the terrain cache. Render just one rotor above it,
  // carrying its angle and angular speed through startup and takeoff.
  function standby(c,world,team,cx,cy) {
    const engine=team?.vip.hp>0 ? team.engine : null;
    const h=world.helicopter;
    if(!h.destroyed && !h.cleared) {
      const pose={heliX:h.x+23-cx,heliY:h.y+13-cy,lift:0};
      if(engine?.air) {
        pose.turn=engine.turn;
        pose.power=engine.power;
        if(world.snow) {
          pose.wash=.6*engine.power**2;
          plume(c,engine.age,pose);
        }
        if(engine.age%.91<.14) lamp(c,pose.heliX-43,pose.heliY,"#ff3421",10);
        glow(c,pose.heliX+22,pose.heliY,8+engine.power*14,"#fff1b994");
      }
      helicopter(c,pose,7,true);
    }
    if(!engine || engine.air || world.escapeCar.cleared) return;
    const {power,age}=engine;
    c.save();c.translate(world.escapeCar.x+12-cx,world.escapeCar.y+26-cy);
    for(const side of [-1,1]) {
      if(power<1 && age%.92<.35) lamp(c,side*8,-24,"#ffab38",10);
      if(!power) continue;
      c.globalAlpha=power;
      const light=c.createLinearGradient(0,-24,0,-93);
      light.addColorStop(0,"#fff5c2bd");light.addColorStop(1,"#fff3cb00");
      panel(c,light,side*4,-24,-side*8,-93,side*29,-93,side*9,-24);
      lamp(c,side*7,-24,"#fff1be",10);
      lamp(c,side*7,23,"#ff3427",9);
    }
    for(let i=0;i<9 && power;i++) {
      const a=(age*1.4+i/9)%1;
      c.globalAlpha=power*(1-a);
      glow(c,6+a*(14+Math.sin(age*5+i)*4),24+22*a,4+10*a,"#ffffffb8");
    }
    c.restore();
  }

  function plume(c,t,p) {
    if(!p.wash) return;
    c.save();c.translate(p.heliX,p.heliY);
    for(let i=0;i<164;i++) {
      const phase=(i*.61803+t*(.49+.36*Math.sin(i*5)**2))%1;
      const a=i*2.4+phase*.68+Math.sin(i+t*3)*.09;
      const r=18+phase*(60+22*Math.sin(3*i));
      const x=r*Math.cos(a), y=r*Math.sin(a);
      c.globalAlpha=p.wash*Math.sin(Math.PI*phase);
      if(i<32) glow(c,x,y,19+phase*23,"#eefaff70");
      else {
        c.save();c.translate(x,y);c.rotate(a+.27);
        oval(c,0,0,.75+2*phase,.48,"#faffffce");c.restore();
      }
    }
    c.restore();
  }

  function entrance(c,house,t) {
    const half=house.doors.find(d=>!d.lateral).width/2;
    const gap=half*ease(10.55,11.46,t)*(1-ease(13.37,13.93,t));
    c.save();c.translate(0,-33);
    c.fillStyle="#17232e";c.fillRect(-half-3,0,2*half+6,5);
    c.fillStyle="#ffdb94";c.fillRect(-gap,0,2*gap,5);
    const light=c.createLinearGradient(0,4,0,39);
    light.addColorStop(0,"#ffcf76cf");light.addColorStop(1,"#ffdfa600");
    panel(c,light,-gap,4,gap,4,1.6*gap,39,-1.6*gap,39);
    for(const side of [-1,1]) {
      c.save();c.scale(side,1);
      c.fillStyle="#6b4433";c.fillRect(gap,1,half-gap,3);
      c.fillStyle="#ae8254";c.fillRect(gap,1,half-gap,.8);
      glow(c,half+4,5,16,"#ffbc4cba");
      lamp(c,half+4,3,"#ffc052",6);
      c.restore();
    }
    c.restore();
  }

  // Timed waypoints are relative to the actual pad or the villa's front door.
  // Route lengths determine foot phase, so waiting guards plant their feet.
  const passenger=[
    [[3.96,2,6],[4.42,2,19],[5.81,-5,57],[6.32,-4,73]],
    [[10.87,7,18],[11.35,8,3],[12.69,0,-31],[13.27,0,-46]],
  ];
  function escort(i,pad) {
    const side=i%2?1:-1, wing=i>1;
    const x=side*(wing?49:34);
    return pad ? [
      [2.77+i*.36,0,6],[3.13+i*.36,side*7,19],
      [4.12+i*.29,x,wing?27:40],[5.23+i*.11,x,wing?27:40],
      [6.12+i*.1,side*21+4,64],[6.57+i*.06,side*14+4,76],
    ] : [
      [10.38+i*.19,side*16,19],[10.95+i*.17,side*22,5],
      [11.96+i*.19,x,wing?-7:-23],[duration,x,wing?-7:-23],
    ];
  }
  function walk(c,t,route,guard,soldier) {
    if(t<route[0][0] || t>=route.at(-1)[0]) return;
    let distance=0;
    for(let i=1;i<route.length;i++) {
      const [start,x,y]=route[i-1], [end,u,v]=route[i];
      const length=Math.hypot(u-x,v-y);
      if(t>=end) {distance+=length;continue;}
      const f=(t-start)/(end-start), a=x+(u-x)*f, b=y+(v-y)*f;
      const angle=length ? Math.atan2(v-y,u-x) : (x<0?-2.68:-.46)+.23*Math.sin(t*3+x);
      const phase=(distance+length*f)/32;
      const weight=length ? 1 : 0;
      oval(c,a+2,b+3,9,7,"#0c253657");
      if(guard) {
        soldier.draw(c,{...guard,angle,shootT:0},a,b,null,{angle,phase:phase%1,weight});
      } else {
        window.villaVip.portrait(c,{angle,hp:1,walk:phase*tau},a,b);
      }
      break;
    }
  }

  function transition(c,w,h,age,snow) {
    c.save();
    const amount=1-ease(0,.48,Math.abs(age));
    c.globalAlpha=amount;
    c.fillStyle=snow?"#dceaf4":"#869b9b";
    c.fillRect(0,0,w,h);
    c.restore();
  }

  function caption(c,w,h,t,focused) {
    const pad=t<cut;
    const bar=h*.086;
    c.fillStyle="#06101bf2";
    c.fillRect(0,0,w,bar); c.fillRect(0,h-bar,w,bar);
    const size=Math.min(w/480,h/300);
    c.save();c.translate(15*size,bar/2);c.scale(size,size);
    c.textBaseline="middle";
    c.font="bold 10px monospace";c.fillStyle="#9fe3d5";c.fillText("Injection",0,0);
    c.fillStyle="#637585";c.fillRect(69,-5,1,10);
    c.font="bold 9px sans-serif";c.fillStyle="#edf5ff";
    c.fillText(pad?"私人停机坪":"山顶庄园",80,0);
    c.restore();
    c.save();c.translate(15*size,h-bar/2);c.scale(size,size);
    c.textBaseline="middle";c.font="bold 9px sans-serif";c.fillStyle="#edf5ff";
    const line=pad ? (t<4.55?"直升机抵达，等待确认目标。":"确认目标。VIP 正在前往主楼。") :
      t<13?"目标车辆进入庄园。":"目标已进入主楼。准备伞降。";
    c.fillText(focused?line:t?"点击画面继续":"点击画面开始行动",0,0);
    c.textAlign="right";c.fillStyle="#9fe3d5";c.font="8px monospace";
    c.fillText("SPACE  /  跳过",w/size-30,0);c.restore();
  }

  function draw(c,w,h,t,focused,world,floor,weather,soldier,team,trees) {
    const p=shot(t), house=world.buildings[0];
    const origin=p.pad ? world.pickup : {x:house.x+house.w/2,y:house.y+house.h+33};
    const zoom=p.zoom*Math.min(w/480,h/320);
    const cx=origin.x+p.x-w/(2*zoom), cy=origin.y+p.y-h/(2*zoom);
    c.save();
    c.fillStyle="#aec3d2";c.fillRect(0,0,w,h);
    c.save();c.scale(zoom,zoom);
    c.drawImage(floor,-cx,-cy);
    const focus={x:-1000,y:-1000};
    if(world.snow) trees(c,cx,cy,focus,true);
    c.translate(origin.x-cx,origin.y-cy);
    if(world.snow && p.pad) {
      for(const side of [-1,1]) {
        c.fillStyle="#42596851";
        c.fillRect(-300,78+side*9-1.4,288+p.carX,2.8);
        c.fillStyle="#f1fbffe0";c.fillRect(-300,78+side*9-1.7,288+p.carX,.65);
      }
    }
    if(p.pad) {
      if(world.snow) plume(c,t,p);
      helicopter(c,p,t,false);
    } else entrance(c,house,t);
    // Draw the passengers beneath the roof and the car as they cross each sill.
    for(let i=0;i<team.escorts.length;i++) walk(c,t,escort(i,p.pad),team.escorts[i],soldier);
    walk(c,t,passenger[p.pad?0:1],null,soldier);
    suv(c,p,t);
    if(p.pad) helicopter(c,p,t,true);
    else {
      for(const b of world.covers) {
        if(!b.prop || b.escape || b.x+b.w<cx || b.x>cx+w/zoom || b.y+b.h<cy || b.y>cy+h/zoom) continue;
        if(b.x>house.x && b.x<house.x+house.w && b.y<house.y+house.h) continue;
        c.save();c.translate(b.x-origin.x,b.y-origin.y);
        window.villaArt.cover(c,b,world.snow);c.restore();
      }
      c.save();c.translate(house.x-origin.x,house.y-origin.y);
      c.fillStyle="#09182844";c.fillRect(5,10,house.w,house.h);
      window.villaArt.roof(c,house,world.snow);
      c.restore();
    }
    c.translate(cx-origin.x,cy-origin.y);
    trees(c,cx,cy,focus,false);
    c.restore();
    c.fillStyle="#16365321";c.fillRect(0,0,w,h);
    if(world.snow) {
      const rotor=p.wash ? {
        x:w/2+(p.heliX-p.x)*zoom, y:h/2+(p.heliY-p.y)*zoom,
        radius:91*zoom, power:p.wash*zoom,
      } : null;
      const x=origin.x+p.x*zoom, y=origin.y+p.y*zoom;
      c.save();c.translate(-x,-y);
      weather.flakes(c,x,y,t,false,null,rotor);
      c.restore();
    }
    const vignette=c.createRadialGradient(w/2,h/2,h*.18,w/2,h/2,Math.hypot(w,h)*.52);
    vignette.addColorStop(0,"#07162500");vignette.addColorStop(1,"#07162598");
    c.fillStyle=vignette;c.fillRect(0,0,w,h);
    transition(c,w,h,t-cut,world.snow);
    caption(c,w,h,t,focused);
    transition(c,w,h,t-duration,world.snow);
    c.restore();
  }
  return {draw,duration,pickupTime,escapeTime,rotorGain,shot,transition,pickup,escape,parkedCar,parkedHeli,standby,boarding,departure};
})();
