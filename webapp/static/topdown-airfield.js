"use strict";

window.villaAirfield = (() => {
  function control(point,enemies,radius) {
    let guards=0, others=0;
    for(const e of enemies) {
      if(e.hp<=0) continue;
      if(!point.road && e.duty?.kind==="airfield") guards++;
      else if(Math.hypot(e.x-point.x,e.y-point.y)<=radius) others++;
    }
    return {guards,others,blocked:guards+others>0};
  }

  function check(ex,enemies,s) {
    Object.assign(ex,control(ex,enemies,s.airfieldRadius));
    return !ex.blocked;
  }

  // Orders contain a fixed post at the pad. Only normal perception and squad
  // reports can give a responder a target after it leaves its starting point.
  function defense(map, random, planner, spawn) {
    if (!map.guards.some(g=>g.kind==="airfield")) return null;
    const pad=map.pickup, z=map.estate;
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const at=(angle,r)=>({x:pad.x+Math.cos(angle)*r,y:pad.y+Math.sin(angle)*r});
    const roll=(lo,hi)=>lo+Math.floor(random()*(hi-lo+1));
    const controlRadius=51;
    let capture;
    let phase="guarded", held=0, wave=0, delay=0, occupied=false, blocked=false;

    function dispatch(enemies, count, s, hidden) {
      const directions=[];
      const spread=a=>directions.every(b=>Math.cos(a-b)<.75);
      const mobile=enemies.filter(e=>e.hp>0 && !e.party && !e.duty.retake &&
        ["outer","wall"].includes(e.duty.kind) && !e.confirmed && !e.order &&
        !e.shelter && !e.dodge && !e.stagger && dist(e,pad)<650)
        .sort((a,b)=>dist(a,pad)-dist(b,pad));
      for (const e of mobile) {
        if (directions.length>=Math.min(2,count)) break;
        const angle=Math.atan2(e.y-pad.y,e.x-pad.x);
        if (!spread(angle)) continue;
        const goal=at(angle,52);
        const path=planner.investigationPath(e,goal);
        if (path.at(-1)!==goal) continue;
        e.duty={...e.duty,retake:true,wave,route:[goal],index:0,path,angle,
          wait:0,watch:null,resume:false};
        e.search=e.lastSeen=null;
        e.aware=0;
        e.state="patrol";
        directions.push(angle);
      }
      // Fill missing positions from off-screen reserves. Check the complete
      // approach, not just a spawn point on the opposite side of a ridge.
      const origin=random()*Math.PI*2;
      let sent=directions.length;
      const fronts=wave===2 ? 3 : 2;
      function reserve(angle,radius) {
        const home=at(angle,radius), goal=at(angle,42+sent*5);
        if (home.x>z.x-25 && home.x<z.x+z.w+25 && home.y>z.y-25 && home.y<z.y+z.h+25) return false;
        if (map.summit.distance(home.x,home.y)<s.guardCliff || !hidden(home) ||
            enemies.some(e=>e.hp>0 && dist(e,home)<32)) return false;
        const path=planner.investigationPath(home,goal);
        if (path.at(-1)!==goal) return false;
        spawn({kind:"reserve",label:wave?"反攻":"调查",retake:true,wave,home,
          angle:angle+Math.PI,route:[goal],path});
        return true;
      }
      // Try distinct directions first, then share the available approaches.
      function fill(separate) {
        for (const radius of [350,430,520,620]) {
          for (let j=0;j<32;j++) {
            if (sent===count || (separate && directions.length>=fronts)) return;
            const angle=origin+(j*13%32)*Math.PI/16;
            if (spread(angle)!==separate || !reserve(angle,radius)) continue;
            if (separate) directions.push(angle);
            sent++;
          }
        }
      }
      fill(true);
      fill(false);
      return sent;
    }

    function tick(dt,enemies,team,s,hidden,radio,mounting) {
      if (phase==="secured") return;
      capture=s.padCapture;
      const zone=control(pad,enemies,s.airfieldRadius);
      if (zone.guards) return;
      occupied=team.some(a=>a.hp>0 && !a.down && dist(a,pad)<=controlRadius);
      blocked=zone.blocked;
      if (phase==="guarded") {
        phase="search";
        const sent=dispatch(enemies,1,s,hidden);
        radio.send("alert",sent ? "机场守军失联，敌方已派人调查。" : "机场守军失联，庄园进入警觉状态。");
      }
      if (phase==="search") {
        held=occupied && !blocked && !mounting ? held+dt : 0;
        if (held<capture-1e-9) return;
        phase="defend";
        delay=roll(8,12);
        radio.send("urgent","提前占领机场，庄园高度警戒！敌军将在 "+delay+" 秒后出动。");
        return;
      }
      if (wave<2) {
        delay-=dt;
        if (delay>1e-9) return;
        wave++;
        const sent=dispatch(enemies,wave===1?roll(3,4):roll(4,5),s,hidden);
        delay=wave===1 ? roll(15,20) : 0;
        if (sent) radio.send("urgent","第 "+wave+"/2 波反攻已出动，敌军正向机场集结。");
      }
      if (wave===2 && occupied && !blocked && !enemies.some(e=>e.hp>0 && e.duty.retake)) {
        phase="secured";
        radio.send("command","反攻已击退，机场已控制。庄园仍在戒备，继续执行刺杀任务。");
      }
    }

    function status() {
      if (phase==="guarded") return "";
      if (phase==="secured") return "机场已控制";
      if (phase==="search") return held ? "控制 H 圈  "+held.toFixed(1)+" / "+capture+" 秒" :
        blocked ? "机场争夺中" : occupied ? "安装中 · 不计占领" : "机场守军已清除";
      if (wave<2) return "反攻 "+(wave+1)+"/2  ·  "+Math.ceil(delay)+" 秒后出动";
      return blocked ? "反攻 2/2 · 清空机场" : occupied ? "反攻 2/2 · 守住机场" : "反攻 2/2 · 返回机场";
    }

    function draw(c,width,camX,camY,radius) {
      if (phase==="guarded" || phase==="secured" || (phase==="search" && !occupied)) return;
      const ink=blocked || phase==="defend" ? "#ffad68" : "#8afaca";
      const x=width/2-64, y=width<370?34:7;
      c.save();
      c.strokeStyle=ink;c.lineWidth=1;c.globalAlpha=.65;
      c.beginPath();c.arc(pad.x-camX,pad.y-camY,blocked?radius:controlRadius,0,Math.PI*2);c.stroke();
      c.globalAlpha=1;
      c.fillStyle="#07131ff0";c.fillRect(x,y,128,20);
      c.fillStyle=ink;c.font="bold 9px sans-serif";c.textAlign="center";c.textBaseline="middle";
      c.fillText(status(),width/2,y+10);
      if (phase==="search") c.fillRect(x,y+18,128*held/capture,2);
      c.restore();
    }
    return {tick,draw,status,get phase(){return phase;},get wave(){return wave;},
      get level(){return phase==="guarded"?0:phase==="search"?1:3;}};
  }

  // Sabotage supersedes the two-wave capture event. Dispatch to the damaged
  // sites, leaving target acquisition to the same senses as regular guards.
  function siege(map,random,planner,spawn) {
    const sites=[], cap=14, z=map.estate;
    const goldenAngle=Math.PI*(3-Math.sqrt(5));
    const roll=(lo,hi)=>lo+Math.floor(random()*(hi-lo+1));
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const at=(p,a,r)=>({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r});
    let wave=0, delay=roll(15,20), full=false;
    function join(point,label) {
      sites.push({point,label});
    }
    function post(site,approach,home,taken) {
      // Some pads have only a narrow approach between the cliff and estate.
      // Fan out around the objective even when sharing an approach.
      for (let i=0;i<12;i++) {
        const angle=approach+i*goldenAngle;
        const goal=at(site.point,angle,roll(65,88));
        if (taken.some(p=>dist(p,goal)<18) || !planner.clear(goal,goal)) continue;
        const path=planner.investigationPath(home,goal);
        if (path.at(-1)!==goal) return;
        const flank=at(site.point,angle+.52,94);
        const route=planner.clear(goal,flank)?[goal,flank]:[goal];
        return {site:site.label,route,path,angle:angle+Math.PI,index:0,wait:0,watch:null};
      }
    }
    function dispatch(site,enemies,s,hidden,taken) {
      const start=random()*Math.PI*2;
      for (let i=0;i<48;i++) {
        const angle=start+i*goldenAngle;
        const home=at(site.point,angle,355+(i%4)*75);
        if (home.x>z.x-25 && home.x<z.x+z.w+25 && home.y>z.y-25 && home.y<z.y+z.h+25) continue;
        if (map.summit.distance(home.x,home.y)<s.guardCliff || !hidden(home) ||
            enemies.some(e=>e.hp>0 && dist(e,home)<38) || !planner.clear(home,home)) continue;
        const order=post(site,angle,home,taken);
        if (!order) continue;
        spawn({kind:"reserve",label:"围攻",retake:true,wave:wave+1,home,...order});
        taken.push(order.route[0]);
        return true;
      }
      return false;
    }
    function tick(dt,enemies,s,hidden,radio) {
      if (!s.villaGuards) return;
      delay=Math.max(0,delay-dt);
      if (delay>1e-9) return;
      const active=enemies.filter(e=>e.hp>0 && e.duty?.site);
      const taken=active.map(e=>e.duty.route[0]);
      const fronts=sites.map(site=>({...site,count:active.filter(e=>e.duty.site===site.label).length}));
      // If a second site is destroyed after the cap is reached, divert a
      // patrol on foot. Never remove living enemies to make room for a wave.
      const empty=fronts.find(f=>!f.count);
      if (empty && active.length>=cap) {
        let diverted=0;
        for (const e of active) {
          if (e.state!=="patrol" || e.order || e.search) continue;
          const order=post(empty,random()*Math.PI*2,e,taken);
          if (!order) continue;
          Object.assign(e.duty,order);
          taken.push(order.route[0]);
          if (++diverted===4) break;
        }
      }
      full=active.length>=cap;
      if (full) { delay=2; return; }
      const count=Math.min(roll(3,5),cap-active.length);
      const sent=new Set();
      let total=0;
      for (let i=0;i<count;i++) {
        fronts.sort((a,b)=>a.count-b.count);
        const front=fronts.find(f=>dispatch(f,enemies,s,hidden,taken));
        if (!front) break;
        sent.add(front.label);
        front.count++;
        total++;
      }
      if (!total) { delay=2; return; }
      wave++;
      full=active.length+total>=cap;
      delay=roll(30,45);
      radio.send("urgent","第 "+wave+" 波增援已出动，"+total+" 人正赶往"+[...sent].join("、")+"。");
    }
    function status() {
      return full ? "持续围攻 · 第 "+wave+" 波" : "第 "+(wave+1)+" 波  ·  "+Math.ceil(delay)+" 秒后出动";
    }
    return {join,tick,status,get wave(){return wave;},get delay(){return delay;}};
  }

  function advance(ex,enemies,s,dt) {
    if(ex.phase==="landed") return;
    check(ex,enemies,s);
    if(ex.phase==="hold") {
      ex.held=Math.min(ex.holdSeconds,ex.held+dt);
      if(ex.held>=ex.holdSeconds-1e-9) ex.phase=ex.blocked?"orbit":"approach";
    } else if(ex.phase==="approach" || ex.phase==="orbit") {
      if(ex.blocked) {
        ex.phase="orbit";
        if(!ex.road) ex.approach=Math.max(0,ex.approach-dt/ex.landingSeconds);
        return;
      }
      ex.phase="approach";
      ex.approach+=dt/ex.landingSeconds;
      if(ex.approach>=1-1e-9) {
        ex.approach=1;
        ex.phase="landed";
      }
    }
  }

  function preview(c,m,s) {
    c.save();
    c.textAlign="center";
    if(s.airfieldView) {
      c.fillStyle="#ffba5420";c.strokeStyle="#ffc16c";c.lineWidth=5;
      for(const p of [m.pickup,m.roadPickup]) {
        if(p.road ? m.pass.destroyed : m.helicopter.destroyed) continue;
        c.beginPath();c.arc(p.x,p.y,s.airfieldRadius,0,2*Math.PI);c.fill();c.stroke();
      }
      if(!m.helicopter.destroyed && !m.helicopter.cleared) {
        const [entry,wait,tail]=m.tailRoute.slice(-3);
        c.beginPath();c.moveTo(entry.x-36,entry.y);c.lineTo(wait.x,wait.y);c.lineTo(tail.x,tail.y);
        c.strokeStyle="#0a2026";c.lineWidth=11;c.stroke();
        c.strokeStyle="#7df9e1";c.lineWidth=6;c.stroke();
        c.beginPath();c.arc(tail.x,tail.y,9,0,Math.PI*2);c.stroke();
        c.fillStyle="#0a2026";c.fillRect(entry.x-109,entry.y-22,74,42);
        c.fillStyle="#7df9e1";c.font="bold 27px sans-serif";c.fillText("机尾",entry.x-72,entry.y+9);
      }
    }
    if(s.jumpView) m.drops.forEach(({x,y},i)=>{
      c.strokeStyle=i?"#95ecff":"#ffffff";c.fillStyle="#102025";c.lineWidth=4;
      c.beginPath();c.arc(x,y,28,0,2*Math.PI);c.fill();c.stroke();
      c.fillStyle=c.strokeStyle;c.font="bold 30px monospace";c.fillText("0"+(i+1),x,y+10);
    });
    c.restore();
  }

  // All positions are relative to the real landing sites. Only the preview
  // continues past touchdown; in play the squad AI takes over at that point.
  function sequence(settings,drops) {
    const s={...settings};
    const direction=drops[0].x<1000?1:-1;
    const plane=window.portTransport.create({...s,airFlyTime:s.jumpFly,airDirection:"跟随空投"},
      direction>0 ? .67:Math.PI-.67);
    const start=s.jumpFly;
    const touchdowns=drops.map((_,i)=>start+s.jumpSeconds+i*s.jumpDelay);
    const end=touchdowns.at(-1)+s.jumpFold;
    const clamp=x=>Math.max(0,Math.min(1,x));
    function ease(a,b,x) {
      const f=clamp((x-a)/(b-a));
      return f*f*(3-2*f);
    }
    // Sample a driven pendulum at fixed intervals. Playback can seek to any
    // time without integrating again or advancing the simulation clock.
    const hz=90;
    const phase=(drops[0].x+drops[0].y)*.029;
    const directionX=Math.sin(s.windAngle*Math.PI/180);
    const tracks=drops.map((_,i)=>{
      const samples=[];
      let angle=0,velocity=0,previous=0,speed=0;
      const length=39+i*1.6;
      for(let n=0;n<=Math.ceil(s.jumpSeconds*hz)+1;n++) {
        const age=n/hz, t=age+i*s.jumpDelay;
        const gust=t*2*Math.PI/s.jumpGust+phase;
        const wave=Math.sin(gust)+.36*Math.sin(gust*1.81+.3);
        const local=Math.sin(gust*1.45+i*2.3);
        const gustSpeed=s.jumpWind/100*(directionX+wave*(.28+s.windChange*.008)+.12*local);
        const wind=1.6*Math.tanh(gustSpeed/1.6);
        const bank=.15*Math.sin(age*8/s.jumpSeconds+i*2)+wind*.19;
        const offset=wind*15+bank*20;
        const nextSpeed=n ? (offset-previous)*hz : 0;
        const acceleration=n>1 ? (nextSpeed-speed)*hz : 0;
        velocity+=(-23*Math.sin(angle)-3.3*velocity-acceleration/length)/hz;
        angle+=velocity/hz;
        samples.push({wind,lag:length*Math.sin(angle),load:velocity*velocity/23});
        previous=offset;
        speed=nextSpeed;
      }
      return samples;
    });
    function pose(time,i,height) {
      const age=time-start-i*s.jumpDelay;
      const u=clamp(age/s.jumpSeconds);
      const contact=time-touchdowns[i];
      const remaining=clamp(-contact/s.jumpFlare);
      // Match the approach speed at flare entry and brake to zero at contact.
      const h=(1-u)*(1-.32*u)*remaining*(2-remaining);
      const flare=ease(-s.jumpFlare,0,contact);
      const swing=Math.sin(u*8+i*2);
      const frame=u*s.jumpSeconds*hz, n=Math.floor(frame);
      const a=tracks[i][n],b=tracks[i][n+1];
      const sample=key=>a[key]+(b[key]-a[key])*(frame-n);
      const fade=clamp((1-u)*4);
      const airborne=fade*fade*(3-2*fade);
      const wind=sample("wind")*airborne;
      // Limit extreme debug combinations to the available suspension length.
      const lag=14*Math.tanh(sample("lag")*s.jumpInertia/1400)*airborne;
      const lift=lag*lag/80;
      const fold=clamp(contact/s.jumpFold);
      const brace=flare*(1-ease(0,.28,fold));
      const sink=contact/Math.min(s.jumpCushion,s.jumpFold*.46);
      const clip=s.jumpUnclip/100;
      const unstrap=ease(clip-.17,clip+.04,fold)*(1-ease(clip+.07,1,fold));
      const unload=ease(clip-.06,.93,fold);
      const bend=s.jumpKnee/100*(.3*brace+.74*ease(0,.32,sink)*(1-ease(.32,1,sink))+.46*unstrap);
      const step=s.jumpStep*flare*(1-ease(.08,1,sink));
      const reach=ease(clip-.22,clip-.05,fold)*(1-ease(clip+.06,clip+.24,fold));
      const release=ease(clip,clip+.21,fold);
      const drift=directionX*s.jumpWind/100;
      const fallSide=Math.abs(drift)>.08 ? Math.sign(drift) : i===1?-1:1;
      const spill=fallSide*s.jumpSpill*(.78+.32*Math.abs(drift))*ease(.02,.82,fold);
      const side=i===1?-1:i===2?1:0;
      const walk=side?clamp((time-end)/1.55):0;
      const dx=drops[0].x+side*40-drops[i].x,dy=drops[0].y+22-drops[i].y;
      const distance=Math.hypot(dx,dy)*walk;
      const angle=Math.atan2(dy,dx);
      // Start clearing as the jumper enters the viewport, independent of terrain.
      // Invert the descent curve to exclude the initial off-screen travel.
      const travel=height/2+36+drops[i].y-drops[0].y;
      const entry=72/travel/(1.32+Math.sqrt(1.32**2-1.28*36/travel));
      const elapsed=age-entry*s.jumpSeconds;
      const available=s.jumpSeconds*(1-entry);
      function haze(delay) {
        const f=clamp((elapsed-delay)/Math.min(s.jumpCloudTime,available-delay));
        return s.jumpCloud ? 1-f*f*(3-2*f) : 0;
      }
      const mist=haze(Math.min(s.jumpLayerDelay,available*.48));
      const top=haze(0);
      return {visible:age>=0,h,fold,brace,bend,step,reach,release,spill,fallSide,unload,
        slack:ease(0,.27,fold),collapse:ease(.04,.82,fold),
        fabric:1-ease(.8,1,fold),tilt:swing*.15*(1-fold)+wind*.19,
        wind,lag,lift,load:sample("load")*airborne*s.jumpInertia/100,
        flex:airborne*s.jumpWind/100,phase:time*5.8+i*2.1+phase,
        wingOpacity:top*s.jumpOpacity/100,wingBlur:top*s.jumpBlur,
        x:h*(swing*s.jumpSway-direction*s.jumpGlide-side*26)+dx*walk+wind*15+lag,
        y:-h*travel+dy*walk-lift-step,
        opacity:mist*s.jumpOpacity/100, blur:mist*s.jumpBlur,
        shadow:s.jumpShadow/100, drift:elapsed*22+i*17+wind*9,
        angle:walk>0?angle:Math.PI/2+h*(swing*.24-direction*.23)+lag*.026-.38*unstrap,
        stride:walk>0?{angle,phase:distance/36%1,weight:Math.min(1,walk*10,(1-walk)*10)}:null,
        scale:s.jumpScale/100};
    }
    function wing(p,i) {
      return p.visible && p.fold<1 ? window.villaWing.mesh(s,p,i) : null;
    }
    return {...plane,pose,wing,end,duration:end+1.95,drops,touchdowns};
  }

  return {control,check,advance,preview,sequence,defense,siege};
})();
