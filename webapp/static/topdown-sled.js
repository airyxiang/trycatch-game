"use strict";

// The run below S1 is a presentation layer. It has its own clock and never
// extends the playable plateau or advances the mission's random stream.
window.villaSled = (() => {
  const launch=2.8, duration=8.7, tau=Math.PI*2;
  const colors=["#ff8c39","#55d9b6","#6fafff"];
  const mix=(a,b,t)=>a+(b-a)*t;
  function ease(a,b,t) {
    const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
    return u*u*(3-2*u);
  }
  function line(c,color,width,...xy) {
    c.beginPath();c.strokeStyle=color;c.lineWidth=width;
    for(let i=0;i<xy.length;i+=2) c.lineTo(xy[i],xy[i+1]);
    c.stroke();
  }
  function patch(c,color,...xy) {
    c.beginPath();c.fillStyle=color;
    for(let i=0;i<xy.length;i+=2) c.lineTo(xy[i],xy[i+1]);
    c.fill();
  }
  function oval(c,ink,x,y,a,b) {
    c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fillStyle=ink;c.fill();
  }

  const bend=y=>ease(0,160,y)*(48*Math.sin(y/92)-19*Math.sin(y/49));
  function slope(gate,rand) {
    const tile=document.createElement("canvas");
    tile.width=960;tile.height=1740;
    const c=tile.getContext("2d");
    c.fillStyle="#c4d8e7";c.fillRect(0,0,tile.width,tile.height);
    window.villaArt.snowRelief(c,gate.x*31+gate.y,true);
    c.translate(480,280);
    const brush=[];
    for(const side of [-1,1]) {
      for(let y=43;y<1440;y+=6+rand()*12) {
        const x=bend(y)+side*(87+29*Math.sin(y/58+side)+rand()*18);
        const d=22+rand()*39;
        patch(c,"#45698342",x,y,x+side*d,y-d,x+side*d*2,y+14,x+side*7,y+17);
        patch(c,"#546c80",x,y,x+side*d,y-d,x+side*d*2,y,x+side*8,y+8);
        patch(c,"#90a9bd",x,y,x+side*d,y-d,x+side*d*.75,y-7);
        patch(c,"#e7f4fa",x,y-2,x+side*d,y-d,x+side*d*2,y-8,x+side*d,y-13);
      }
      for(let y=-126;y<1430;y+=29) {
        for(let k=0;k<4;k++) {
          const offset=(y<65?118:96)+k*63+rand()*41;
          const x=bend(y)+side*offset;
          brush.push({x:x-34,y:y-34+rand()*29,w:68,h:68});
          oval(c,"#253c5540",x+6,y+25,35,32);
        }
      }
    }
    for(let i=0;i<2500;i++) {
      const y=57+rand()*1350,x=bend(y)+(rand()-.5)*196;
      line(c,i%2?"#39587625":"#ffffff70",.7,x,y,x+1+rand()*6,y-1);
    }
    const grove=window.portGroves({villa:true,snow:true,brush},rand);
    const trees={treeDensity:8,treeScale:124,treeAlpha:100};
    const focus={x:-1000,y:-1000};
    c.resetTransform();
    grove(c,-480,-280,focus,tile.width,tile.height,trees,true);
    grove(c,-480,-280,focus,tile.width,tile.height,trees);
    return tile;
  }

  // The packed shell becomes the centre seat. Telescoping rails spread
  // first, then the two hinged end panels lock into the runners.
  function sled(c,open,ink) {
    const wide=ease(0,.43,open), span=4+15*ease(.23,1,open);
    const w=4+3.6*wide;
    c.save();
    oval(c,"#122d475e",1.6,2.5,w+3,span+1);
    for(const side of [-1,1]) {
      const x=side*w;
      line(c,"#122234",2.7,x,-span,x,span,x*.75,span+2);
      line(c,"#b8dbec",.8,x-.4,-span,x-.4,span);
      line(c,ink,1.5,x,-span,x,-span+3);
    }
    for(const side of [-1,1]) {
      c.save();c.scale(1,side);
      patch(c,"#1c2c39",-w,0,w,0,w,span-2,w-2,span+1,2-w,span+1,-w,span-2);
      patch(c,ink,1-w,1,w-1,1,w-1,span-2,w-3,span,3-w,span,1-w,span-2);
      line(c,"#fce4bd",.9,2-w,1,2-w,span-2);
      for(let i=1;i<=2;i++) line(c,"#172933ab",1.2,1-w,span*i/3,w-1,span*i/3);
      c.restore();
    }
    c.fillStyle="#202f3b";c.fillRect(-w+1,-6,w*2-2,12);
    for(const x of [-2,2]) line(c,"#526976",1.6,x,-5,x,5);
    line(c,"#e1e4cf",1,-w,-4,w,-4);
    c.restore();
  }

  function rider(c,t,lean,ink,operator) {
    const mount=ease(2.06,2.63,t), reach=ease(.46,1.2,t)*(1-mount);
    const stride=Math.sin(t*19)*3*(1-ease(.24,.68,t));
    c.save();c.rotate(-lean*.24);
    // Operator parts use a north-facing local frame.
    c.rotate(Math.PI);
    for(const side of [-1,1]) {
      const foot=5+mount*9+side*stride;
      operator.leg(side,-foot*.53,-foot,side*3,side*4,side*.13);
    }
    c.translate(-lean*3,0);
    for(const side of [-1,1]) {
      const grip=side*(5.5+mount*2), y=-5-reach*6-mount*3;
      const wrist=operator.arm(side,side*5,1,side*8,-3,grip,y);
      operator.glove(grip,y,side,wrist,"grip");
    }
    oval(c,"#162432",0,1,6.5,6);
    oval(c,"#405864",0,1,5.9,5.5);
    for(const side of [-1,1]) line(c,"#131f2a",1.7,side*4.6,-2,side*3.6,5);
    line(c,"#111d27",2.4,-5,5,6,1);
    line(c,ink,1.4,-5,5,-1,3.6);
    c.translate(0,-1.8);
    if(ink===colors[0]) operator.head(lean*.34);
    else {
      oval(c,"#101923",0,0,5.2,5);
      oval(c,"#495c58",0,.5,4.6,4.3);
      oval(c,"#768378",1,1.3,3.3,2.9);
      line(c,ink,1.1,-4,-1,4,-1);
    }
    c.restore();
  }

  // Integrate a constant downhill acceleration, easing into a faster glide.
  function distance(t) {
    if(t<1.6) return 64*t*t;
    const u=t-1.6;
    return 163.84+204.8*u+11*u*u;
  }
  function lane(y,side) {
    return bend(y)+side*(21+ease(35,120,y)*Math.sin(y/57)*7);
  }
  function slide(c,t,y,side,ink,operator) {
    const x=lane(y,side);
    const tangent=(lane(y+3,side)-lane(y-3,side))/6;
    const lean=Math.sin(y/78)*.7;
    for(const rail of [-6,6]) {
      const track=[];
      for(let v=Math.max(side?-100:0,y-350);v<y;v+=4) track.push(lane(v,side)+rail,v);
      track.push(x+rail,y);
      if(track.length>=4) {
        line(c,"#52759287",2.2,...track);
        line(c,"#ffffffb8",.86,...track);
      }
    }
    c.save();c.translate(x,y);c.rotate(-Math.atan(tangent));
    for(let i=0;i<48;i++) {
      const a=(i*.618+t*(2.1+i%7*.15))%1, dir=i%2?1:-1;
      c.globalAlpha=(1-a)*.79*ease(0,48,y);
      oval(c,"#f0fbff",dir*(7+a*(3+i%13))-lean*9*a,4-a*(19+i%26),.6+a*2,.8+a*3);
    }
    c.globalAlpha=1;
    sled(c,1,ink);rider(c,launch,lean,ink,operator);
    c.restore();
  }

  function create(player,gate,members,operator) {
    let seed=gate.x*97+gate.y;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const plate=slope(gate,rand);
    const origin={x:0,y:0};
    const gateSeed=seed;
    const party=(members??[]).filter(a=>a.hp>0 && !a.down);
    const start={x:player.x-gate.x,y:player.y-gate.y};
    return (c,w,h,t)=>{
      const run=t-launch,y=distance(Math.max(0,run));
      const pan=Math.min(949,y), scale=Math.min(w/480,h/360);
      const zoom=Math.max(w/810,h/500,scale*(1.12+2.5*ease(0,1.08,t)-2.24*ease(2.25,4.33,t)-.55*ease(5.5,8.3,t)));
      const vx=bend(pan)*.78, vy=pan-5+(party.length?-18:36)*ease(2.6,4.5,t);
      c.save();
      c.lineCap="round";c.lineJoin="round";
      c.translate(w/2,h/2);c.scale(zoom,zoom);c.translate(-vx,-vy);
      c.imageSmoothingEnabled=true;
      c.drawImage(plate,-480,-280);
      if(pan<330) {
        seed=gateSeed;
        window.villaArt.sledGate(c,origin,true,rand);
      }
      if(t<launch) {
        const walk=ease(0,.68,t), mount=ease(2,2.63,t), unpack=ease(.58,1.2,t);
        const a=mix(start.x,0,walk), b=mix(start.y,-14,walk)+mount*14;
        const packX=a+Math.sin(unpack*Math.PI)*10, packY=mix(b-5,0,unpack);
        oval(c,"#16263542",a+1,b+2,9,9);
        if(unpack>.5) { c.save();c.translate(packX,packY);sled(c,ease(1.2,2.06,t),colors[0]);c.restore(); }
        c.save();c.translate(a,b);rider(c,t,0,colors[0],operator);c.restore();
        if(unpack<=.5) { c.save();c.translate(packX,packY);sled(c,0,colors[0]);c.restore(); }
      } else {
        slide(c,t,y,0,colors[0],operator);
        party.forEach((a,i)=>{
          const v=y-100-i*34+ease(3,5,t)*42;
          if(v>vy-235) slide(c,t,v,i?1:-1,colors[i+1],operator);
        });
      }
      c.restore();
      // Wind-blown snow crosses the lens as the camera loses the team.
      const cloud=ease(6.4,8.62,t);
      c.save();
      c.globalAlpha=cloud;c.fillStyle="#b7cfe1";c.fillRect(0,0,w,h);
      if(cloud>0) for(let i=0;i<38;i++) {
        const x=w*((i*.381+t*.08)%1), v=h*(1.25-cloud*.92+.36*Math.sin(i*3.9));
        const r=h*(.27+.13*Math.sin(i*11));
        const fog=c.createRadialGradient(x,v,0,x,v,r);
        fog.addColorStop(0,i%3?"#edf7ff9c":"#6893bc59");fog.addColorStop(1,"#dceffe00");
        c.fillStyle=fog;c.fillRect(x-r,v-r,2*r,2*r);
      }
      for(let i=0;i<125;i++) {
        const depth=(i*.75487)%1, flutter=Math.sin(t*(1.8+depth)+i*7);
        const x=w*((1+i*.618+t*(.018+depth*.056)+flutter*.013)%1);
        const v=h*((i*.413+4+t*(.04+.12*depth)-pan*(.00041+depth*.0011))%1);
        c.globalAlpha=.18+depth*.43+flutter*.09;
        line(c,"#f5fcff",.5+depth*.96,x,v,x+1.3,v+1-ease(2.9,5,t)*(2+depth*5));
      }
      c.restore();
      const shade=c.createRadialGradient(w/2,h/2,h*.14,w/2,h/2,w*.66);
      shade.addColorStop(0,"#16345100");shade.addColorStop(1,"#081d37ab");
      c.fillStyle=shade;c.fillRect(0,0,w,h);
      const bar=h*.078*ease(0,.48,t);
      c.fillStyle="#08121cf7";c.fillRect(0,0,w,bar);c.fillRect(0,h-bar,w,bar);
      if(t>.38) {
        c.save();c.translate(14,bar/2);c.scale(scale,scale);
        c.textBaseline="middle";c.textAlign="left";c.font="bold 10px monospace";
        c.fillStyle="#9fe3d5";c.fillText("Injection",0,0);
        c.fillStyle="#edf5ff";c.fillText("S1  /  雪橇坡口",78,0);
        c.restore();
      }
    };
  }
  return {duration,create};
})();
