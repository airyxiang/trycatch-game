"use strict";

// Local coordinates: X across the span, Y from trailing edge to intakes,
// Z above the suspension points. Project the same ribs onto camera and ground.
window.villaWing = (() => {
  const pi = Math.PI;
  const slices = 8;
  const chords = [0,.09,.29,.56,.78,.92,1];
  const clamp = x => Math.max(0,Math.min(1,x));
  function mesh(s,p,index) {
    const cells = s.wingCells;
    const bank = p.tilt, pitch = (s.wingPitch-5*p.h+p.brace*s.jumpBrake)*pi/180;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cb = Math.cos(bank), sb = Math.sin(bank);
    const scale = p.scale*(1+p.h*(s.wingZoom/100-1));
    const fold = 1-.42*p.collapse;
    const dx = bank*40-p.lag+p.spill;
    const dy = -34-16*p.h+21*p.collapse+p.lift-4*p.brace;
    const turn = bank*.6+p.collapse*p.fallSide*.51;
    const cs = Math.cos(turn), sn = Math.sin(turn);
    // The lip, upper skin and shadow sample the same pressure wave.
    const pressure=p.flex*s.wingFlex/100;
    function project(x,y,z,u,v) {
      const wave=Math.sin(p.phase-3.6*u-2*v);
      const tip=p.flex*s.wingFlutter*u**4*Math.sin(p.phase*2.35+u*4.8-v);
      z+=pressure*(1.35*wave+1.7*p.wind*u)+tip;
      y+=pressure*(.95*wave-.65*p.wind*u)+tip*.28;
      x+=pressure*u*.65*Math.cos(p.phase+v*2);

      // Pressure drains from the windward tip across successive ribs.
      const loss=clamp((p.fold-.04-.16*(1+u*p.fallSide)-.09*v)/.38);
      const deflate=loss*loss*(3-2*loss);
      const wrinkle=deflate*s.jumpCrumple/100;
      const pleat=Math.sin(17*u+3*v+6*loss);
      x=x*(1-.44*deflate)+wrinkle*pleat*1.2;
      y=y*(1-.31*deflate)+wrinkle*(3*pleat+1.4*Math.sin(28*u-v));
      z=z*(1-.94*deflate)+wrinkle*(2.2*Math.cos(22*u+5*v)+1.2*pleat);
      const across = x*cb-z*sb, up = z*cb+x*sb;
      const depth = y*sp+up*cp;
      const k = scale*230/(230-depth);
      const projectedY = (y*cp-up*sp)*fold;
      const X = x*cs-y*sn, Y = x*sn+y*cs;
      const lift = (up+15)*(1-deflate);
      return {x:dx+k*(across*cs-projectedY*sn),y:dy+k*(across*sn+projectedY*cs),
        X:across*cs-y*sn,Y:across*sn+y*cs,Z:up,
        sx:dx+p.scale*(X+.36*lift),
        sy:dy+p.scale*(Y*fold+.46*lift)};
    }
    const rows = chords.map(v => Array.from({length:cells*slices+1},(_,j) => {
      const u = j/(cells*slices)*2-1;
      const rib = Math.sin(pi*(j%slices)/slices);
      const x = 36*u*(.96+.04*Math.sin(pi*v));
      const y = (v-.5)*29*(1-.17*u*u)+3*u*u;
      const z = s.wingRise*(.42+.32*Math.sin(pi*v)) - s.wingTip*u*u
        + rib**.72*(.55+.085*s.wingRise)*(.55+.45*v);
      return project(x,y,z,u,v);
    }));
    const mouth = rows.at(-1).map((q,j) => {
      const u = j/(cells*slices)*2-1;
      return project(34.56*u,14.5*(1-.17*u*u)+3*u*u,
        s.wingRise*.42-s.wingTip*u*u-2.5-1.6*Math.sin(pi*(j%slices)/slices),u,1);
    });
    const outline = [...rows[0],...rows.slice(1).map(row=>row.at(-1)),
      ...rows.at(-1).slice(0,-1).reverse(),...rows.slice(1,-1).reverse().map(row=>row[0])];
    // Estimate load transfer between risers from bank and harness displacement.
    const lines=[];
    const lean=clamp(.5+bank*1.1-p.lag*.022)-.5;
    for(let j=0;j<=cells;j++) {
      const side=j<cells/2?-1:1;
      const tension=clamp(s.jumpTension/100+side*lean*.6+p.load+.15*p.brace)*(1-p.slack);
      const end=mouth[j*slices];
      const sag=(1-tension)**2*Math.min(16,Math.hypot(end.x,end.y)*.3)*(1-p.slack)+p.slack*s.jumpSlack*(.78+.22*Math.cos(j*2));
      const harness=side*4*(1+p.h*.45);
      const yaw=p.h>0 ? p.angle-pi/2 : 0;
      const x=harness*Math.cos(yaw), y=-2+harness*Math.sin(yaw);
      lines.push({x:x+(end.x*.74-x)*p.release,y:y+(end.y*.64-y)*p.release,end,tension,sag});
    }
    return {rows,mouth,outline,cells,s,index,lines};
  }

  function path(c,points,ground=false) {
    c.beginPath();
    for(const q of points) c.lineTo(ground?q.sx:q.x,ground?q.sy:q.y);
  }

  function shade(a,b,d,rgb,s,climate,crease) {
    const x=b.X-a.X,y=b.Y-a.Y,z=b.Z-a.Z;
    const u=d.X-a.X,v=d.Y-a.Y,w=d.Z-a.Z;
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    const norm=Math.hypot(nx,ny,nz)||1;
    const direct=clamp((-.48*nx-.61*ny+.63*nz)/norm);
    const [sky,wet,bolt]=climate;
    const gloss=clamp((-.26*nx-.34*ny+.9*nz)/norm)**18;
    const strength=s.wingLight/100;
    const l=(.92+strength*((direct-.5)*(.24+.96*sky)+.12*gloss-.14*wet))
      *(1-crease*.23);
    const sheen=strength*(gloss*(7+wet*50)+bolt*120);
    return 'rgb('+rgb.map((base,i)=>Math.round(base*l*(1-(1-sky)*[1.14,.88,.56][i])
      +sheen*(.8+i*.1)+(1-sky)*i*12)).join(',')+')';
  }

  let weave;
  function textile(c,outline,amount) {
    if(!amount) return;
    if(!weave) {
      const tile=document.createElement("canvas");
      tile.width=tile.height=48;
      const g=tile.getContext("2d");
      for(let j=0;j<48;j++) {
        g.fillStyle=j%12===0?"#0e191bc0":j%2?"#fff9cf42":"#0a120c42";
        g.fillRect(j,0,1,48);
        g.fillRect(0,j,48,1);
      }
      weave=c.createPattern(tile,"repeat");
    }
    c.save();
    path(c,outline); c.clip();
    c.scale(.38,.38);
    c.globalAlpha*=amount/100;
    c.fillStyle=weave;
    c.fillRect(-520,-600,1040,980);
    c.restore();
  }

  function harness(c,p) {
    // The parachute container swings past the left shoulder, drops beside
    // the canopy and settles. The tactical pack stays on the soldier.
    const u=p.unload;
    if(p.fold>0 && p.fold<1) {
      c.save();
      c.globalAlpha=Math.min(1,p.fold*8,(1-p.fold)*10);
      const x=15*u, y=-5+5*u-3*Math.sin(Math.PI*u);
      c.fillStyle="#07162455";
      c.beginPath();c.ellipse(x+1,-3+6*u,6,3,0,0,2*pi);c.fill();
      if(u>.01 && u<.8) {
        c.strokeStyle="#252f31";c.lineWidth=1.1;
        c.beginPath();c.moveTo(5,0);c.quadraticCurveTo(x-3,y+4,x,y);c.stroke();
        const hand=Math.min(10,x+2);
        c.lineWidth=3.1;c.strokeStyle="#43503c";
        c.beginPath();c.moveTo(5,.4);c.lineTo(hand,y+2);c.stroke();
        c.fillStyle="#202b29";c.beginPath();c.arc(hand,y+2,1.55,0,2*pi);c.fill();
      }
      c.translate(x,y);
      c.rotate(.24*p.reach+1.17*u);
      c.fillStyle="#1a2729";c.fillRect(-5,-3.4,10,6.8);
      c.fillStyle="#80755c";c.fillRect(-4.4,-2.9,8.8,5.3);
      c.fillStyle="#bcab85";c.fillRect(-4,-2.6,8,1);
      c.fillStyle="#323b37";
      for(const side of [-1,1]) c.fillRect(side*2.7-.6,-3.3,1.2,6.5);
      c.fillStyle="#e8cc87";c.fillRect(-1,-.9,2,1.5);
      c.restore();
    }
    if(p.release>=1 || (!p.fold && !p.brace)) return;
    c.save();
    c.globalAlpha=(1-p.release)*Math.max(p.brace,p.slack);
    c.rotate(p.angle-pi/2);
    for(const side of [-1,1]) {
      const x=side*4.6;
      c.strokeStyle="#252921";c.lineWidth=1.5;
      c.beginPath();c.moveTo(x,-2);c.lineTo(x*1.14,2.8);c.stroke();
      c.fillStyle="#bba271";c.fillRect(x-1,.1,2,1.8);
    }
    if(p.reach) {
      c.fillStyle="#343c2e";
      c.beginPath();c.arc(5.3,1.4,1.65*p.reach,0,2*pi);c.fill();
    }
    c.restore();
  }

  function suspension(c,p) {
    if(!p.wing) return;
    c.save();
    c.globalAlpha=p.fabric;
    const tint=c.createLinearGradient(0,0,0,-38);
    tint.addColorStop(0,"rgba(220,225,209,"+(.84*(1-p.opacity))+")");
    tint.addColorStop(1,"rgba(220,225,209,"+(.84*(1-p.wingOpacity))+")");
    c.strokeStyle=tint;
    for(const {x,y,end,tension,sag} of p.wing.lines) {
      c.lineWidth=.28+.22*tension;
      c.beginPath();c.moveTo(x,y);
      c.quadraticCurveTo((x+end.x)/2+sag*(p.wind+.4*p.slack*p.fallSide),(y+end.y)/2+sag,end.x,end.y);
      c.stroke();
    }
    c.restore();
  }

  function draw(c,p,climate) {
    if(!p.wing) return;
    const {rows,mouth,outline,cells,s,index}=p.wing;
    c.save();
    c.globalAlpha=p.fabric;
    c.lineJoin="round";
    path(c,outline);c.closePath();
    c.fillStyle="#36402d";c.fill();
    c.lineWidth=.32;
    for(let k=0;k<cells;k++) {
      const band=k===1 || k===cells-2;
      const base=band?(index?[79,126,120]:[184,152,87]):[124,139,92];
      for(let j=k*slices;j<(k+1)*slices;j++) {
        const edge=j%slices===0||j%slices===slices-1;
        // Interpolate lighting along the curved chord; keep seams across ribs.
        const first=rows[0][j],last=rows.at(-1)[j];
        const gradient=c.createLinearGradient(first.x,first.y,last.x,last.y);
        for(let r=0;r<rows.length-1;r++) {
          const color=shade(rows[r][j],rows[r][j+1],rows[r+1][j],base,s,climate,edge);
          gradient.addColorStop((chords[r]+chords[r+1])*.5,color);
        }
        c.fillStyle=c.strokeStyle=gradient;
        c.beginPath();
        for(const row of rows) c.lineTo(row[j].x,row[j].y);
        for(let r=rows.length-1;r>=0;r--) c.lineTo(rows[r][j+1].x,rows[r][j+1].y);
        c.closePath();c.fill();c.stroke();
      }
    }
    textile(c,outline,s.wingFabric);
    c.lineWidth=.38;
    c.strokeStyle="#18221bc9";
    for(let j=0;j<=cells;j++) {
      path(c,rows.map(row=>row[j*slices]));c.stroke();
    }
    for(const row of [rows[1],rows[4]]) {
      c.strokeStyle="#222f225e";path(c,row);c.stroke();
    }
    for(let k=0;k<cells;k++) {
      const a=k*slices,b=a+slices+1;
      const upper=rows.at(-1).slice(a,b), lower=mouth.slice(a,b);
      path(c,[...upper,...lower.reverse()]);c.closePath();
      c.fillStyle="#202b25";c.fill();
      c.strokeStyle="#101916";c.stroke();
      path(c,upper);c.strokeStyle="#e0e6bd9a";c.stroke();
      path(c,lower);c.strokeStyle="#838d66";c.stroke();
    }
    c.restore();
  }

  function shadow(c,x,y,p,climate) {
    if(!p.wing || !p.shadow) return;
    const {outline,s}=p.wing;
    const altitude=75*p.h;
    const blur=s.wingNearBlur+(s.wingFarBlur-s.wingNearBlur)*p.h;
    c.save();
    c.globalAlpha=p.fabric*p.shadow*(1-.66*p.h)*(1-p.opacity)*climate[0];
    c.fillStyle="#06121b";
    c.translate(x+p.x+.78*altitude,y+p.y*.78+altitude);
    if(blur) c.filter="blur("+blur*c.getTransform().a+"px)";
    c.scale(1+.23*p.h,1+.23*p.h);
    path(c,outline,true);c.closePath();
    c.moveTo(7,1);c.ellipse(0,1,7,10,p.tilt,0,2*pi);
    for(const {x,y,end,sag} of p.wing.lines) {
      const mx=(x+end.sx)/2+sag*(p.wind+.4*p.slack*p.fallSide),my=(y+end.sy)/2+sag;
      c.moveTo(x-.22,y);c.quadraticCurveTo(mx,my,end.sx,end.sy);
      c.quadraticCurveTo(mx+.4,my,x+.22,y);c.closePath();
    }
    c.fill();
    c.restore();
  }
  return {mesh,draw,harness,suspension,shadow};
})();
