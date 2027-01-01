"use strict";

// Local aircraft axes: nose along +X, starboard along +Y.
window.portTransport = (() => {
  const tau = Math.PI*2;
  const engines = [164, 362];
  const surface = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1120;
    canvas.height = 1360;
    const c = canvas.getContext("2d");
    c.translate(560,680);
    return c;
  };
  function gradient(c,x,y,u,v,...colors) {
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function panel(c,fill,...xy) {
    c.beginPath();
    for(let i=0;i<xy.length;i+=2) c.lineTo(xy[i],xy[i+1]);
    c.closePath();c.fillStyle=fill;c.fill();c.stroke();
  }
  function oval(c,x,y,w,h,color) {
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill();
  }

  function aircraft() {
    const c=surface();
    for(const side of [-1,1]) {
      c.save();c.scale(1,side);
      c.strokeStyle="#212b2d";c.lineWidth=2;
      panel(c,"#4b5b58",-277,22,-361,220,-430,218,-410,16);
      panel(c,"#9da697",-277,22,-361,220,-368,220,-295,22);
      c.save();
      panel(c,gradient(c,-150,0,100,55,"#283539","#657369","#859084","#4e605b","#b5bba6"),
        -110,28,-169,566,-156,588,-74,588,106,34);
      c.clip();
      c.lineWidth=1.5;
      for(let i=0;i<12;i++) {
        const y=54+46*i;
        c.fillStyle=i%3===0?"#d4d9ca13":"#0d202418";
        c.fillRect(-180,y,300,45);
        c.fillStyle="#15212088";c.fillRect(-180,y,300,1);
        c.fillStyle="#e9ebd99c";
        for(let x=-170;x<110;x+=7)c.fillRect(x,y+2,1.25,1.25);
      }
      c.strokeStyle="#1b2b2ac9";
      panel(c,"#2839396b",-104,58,-163,580,-128,580,-52,58);
      panel(c,"#273b3f66",75,38,-93,590,-71,590,110,38);
      c.fillStyle="#c5b268";c.fillRect(-190,518,175,9);c.fillRect(-190,533,175,3);
      c.fillStyle="#263836";c.fillRect(-190,559,175,15);
      c.fillStyle="#dae0c3";c.font="bold 28px monospace";c.fillText("07",-112,287);
      for(const y of [104,220,321,448,492]){
        const x=-26-y*.14;
        oval(c,x,y,9,9,"#313e3c");oval(c,x,y-1,7,7,"#879387");
        c.fillStyle="#192a2b";c.fillRect(x-3,y,6,2);
      }
      c.restore();
      for(const y of engines) {
        c.save();c.translate(114-y*.31,y);
        oval(c,-89,6,97,36,"#10191f70");
        c.strokeStyle="#243133";c.lineWidth=2;
        panel(c,gradient(c,0,-31,0,31,"#283232","#abb2a2","#78857a","#495b55","#1a2627"),
          -168,-11,-117,-28,1,-30,18,-21,18,21,1,30,-117,28,-168,11);
        c.fillStyle="#1b2929";c.fillRect(-8,-30,18,60);c.fillRect(-103,-28,3,56);
        c.fillStyle="#d4b86a";c.fillRect(-13,-29,4,58);
        c.fillStyle="#253432";
        for(let i=0;i<6;i++) c.fillRect(-75+i*5,-12,3,24);
        oval(c,19,0,17,12,"#263333");oval(c,23,-2,11,8,"#aeb5a0");
        c.restore();
      }
      c.restore();
    }
    c.strokeStyle="#182628";c.lineWidth=3;
    c.fillStyle=gradient(c,0,-69,0,69,"#293536","#75837a","#a8afa1","#879589","#465856","#1b282c");
    c.beginPath();c.moveTo(-427,0);c.lineTo(-150,-60);
    c.bezierCurveTo(105,-75,428,-84,428,0);
    c.bezierCurveTo(428,84,105,75,-150,60);c.closePath();c.fill();c.stroke();
    panel(c,"#172c36",324,-49,364,-32,383,0,364,32,324,49,346,0);
    panel(c,"#384b47",-447,0,-264,-11,-240,0,-264,11);
    c.fillStyle="#1c292e";
    for(let i=-118;i<300;i+=28)for(const side of [-1,1])c.fillRect(i,side*51-4,14,8);
    c.fillStyle="#bd9242";c.fillRect(-208,-45,10,90);
    return c.canvas;
  }

  // Bake defocus and directional exposure once per setting, not once per frame.
  let body,shadow,blurred,key;
  function textures(s) {
    const next=[s.airFocus,s.airBlur,s.airSpeed].join("/");
    if(next===key) return;
    body??=aircraft();
    if(!shadow) {
      const mask=surface();
      mask.filter="blur(22px)";
      mask.drawImage(body,-560,-680);
      mask.globalCompositeOperation="source-in";
      mask.fillStyle="#0c151c";mask.fillRect(-560,-680,1120,1360);
      shadow=mask.canvas;
    }
    const focus=surface();
    if(s.airFocus) focus.filter="blur("+s.airFocus+"px)";
    focus.drawImage(body,-560,-680);
    const spread=s.airBlur*s.airSpeed/100;
    const motion=surface();
    const n=spread?9:1;
    motion.globalCompositeOperation="lighter";motion.globalAlpha=1/n;
    for(let i=0;i<n;i++)motion.drawImage(focus.canvas,-560-spread*i/n,-680);
    blurred=motion.canvas;key=next;
  }

  function create(settings,bearing) {
    const s = { ...settings };
    textures(s);
    const heading=s.airDirection==="跟随空投" ? bearing :
      ({"左上至右下":34,"右上至左下":146,"左下至右上":-34,"右下至左上":-146})[s.airDirection]*Math.PI/180;
    const peak=s.airFlyTime*.62, pace=Math.max(s.airSpeed/100,.79/peak);
    const side=Math.sin(heading)>=0?1:-1;
    const speed=1420*pace, scaleFactor=s.airPlaneScale/120;
    const ux=Math.cos(heading), uy=Math.sin(heading);
    // Project the two propeller paths into the same coordinates as the painted wing.
    const propellers=engines.map(y=>({x:131-y*.31,y,across:side*(y-312)}));
    function paint(c,w,h,t,ground=false) {
      const scale=Math.hypot(w,h)/600*scaleFactor;
      const along=(t-peak)*speed;
      if(Math.abs(along)>1260 || (ground && !s.airShadow))return;
      textures(s);
      c.save();
      c.translate(w*.5,h*.5);
      c.rotate(heading);
      c.scale(scale,scale);
      c.translate(along+(ground?210:0),-side*(ground?176:312));
      if(ground) {
        c.scale(.68,.68);
        c.globalAlpha=s.airShadow/100;
        c.drawImage(shadow,-560,-680);
      } else {
        c.drawImage(blurred,-560,-680);
        c.scale(1,side);
        for(const {x,y} of propellers) {
          oval(c,x,y,8,81,"#d0dcd334");
          for(let i=0;i<3;i++){
            const r=79*Math.cos(t*74+i*tau/6);
            oval(c,x,y,3,Math.abs(r)+1,"#ebf1e04a");
          }
          oval(c,x+6,y,12,8,"#394645");
          oval(c,x+8,y-1,8,5,"#b5b8a0");
        }
        c.shadowColor=side>0?"#4dff9a":"#ff513e";c.shadowBlur=16;
        oval(c,-85,582,6,5,c.shadowColor);
        if(t%.7<.12)oval(c,-96,582,6,5,"#ffffff");
      }
      c.restore();
    }
    return {paint,pass(t) {
      const delta=t-peak;
      const proximity=Math.exp(-Math.abs(delta)*1.65);
      return {age:t,shake:Math.abs(delta)<.36?s.airShake*(1-Math.abs(delta)/.36):0,offset:5.8+delta-.085*Math.abs(delta),gain:proximity,
        wake:{delta,ux,uy,pace,speed,scaleFactor,propellers},
        pan:ux*Math.tanh(delta*pace*3),rate:1-.085*Math.tanh(delta*pace*4)};
    },duration:peak+2.5};
  }
  return {create};
})();
