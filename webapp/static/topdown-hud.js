"use strict";

window.createPortHud = function({player, mission, state, map, toggleMark, toggleLog}) {
  const get = id => document.getElementById(id);
  const log = get("objective-lines"), dialog = get("radio-log"), filters = get("radio-filters");
  const captions = get("squad-subtitles"), district = get("district-name");
  const mark = get("mark-point"), bearing = get("bearing");
  let point = null, marking = false, width, height, tasksOpen = true;
  const rows = [], live = [];
  const groups = {"02":"team", "03":"team", raven:"team", intel:"intel", supply:"intel",
    alert:"alert", urgent:"alert", flight:"command", road:"command", command:"command"};

  function messageRow(entry, [name,color]) {
    const row = document.createElement("div"), label = document.createElement("strong");
    row.style.setProperty("--ink",color);
    label.textContent = name + "   " + entry.time;
    const text = document.createElement("span");
    text.textContent = entry.message;
    row.append(label,text);
    return row;
  }

  function subtitle(entry, channel, speaker) {
    if (state.gameOver) return;
    const urgent = entry.channel === "urgent";
    if (live.length === 2) {
      const replace = live.findIndex(item => !item.urgent);
      if (replace < 0 && !urgent) return;
      live.splice(Math.max(0,replace),1)[0].row.remove();
    }
    const row = messageRow(entry,channel);
    const duration = urgent ? 6 : entry.channel === "alert" ? 4 : groups[entry.channel] === "team" ? 3 : 5;
    live.push({row,urgent,speaker,until:state.time+duration});
    captions.append(row);
  }

  function tickSubtitles() {
    for (let i=live.length-1;i>=0;i--) {
      const {row,speaker,until} = live[i];
      const left = until-state.time;
      if (state.gameOver || left<=0 || speaker?.actor.hp<=0 || speaker?.cancelled) {
        row.remove();
        live.splice(i,1);
      } else if (left<.35) row.style.opacity = left/.35;
    }
  }

  function openLog(radio) {
    function show(group) {
      for (const button of filters.children) {
        button.setAttribute("aria-pressed",String(button.dataset.group===group));
      }
      log.textContent="";
      for (const entry of radio.entries) {
        if (group==="all" || groups[entry.channel]===group) log.append(messageRow(entry,radio.channels[entry.channel]));
      }
      if (!log.children.length) log.textContent="暂无通讯记录";
      log.scrollTop=log.scrollHeight;
    }
    filters.onclick = ev => {
      if (ev.target.dataset.group) show(ev.target.dataset.group);
    };
    dialog.showModal();
    show("all");
  }
  get("radio-open").onclick = get("radio-close").onclick = toggleLog;
  dialog.oncancel = ev => { ev.preventDefault(); toggleLog(); };

  function updateDistrict(name) {
    district.hidden = !name;
    if (name && district.textContent !== name) {
      district.textContent = name;
      district.animate([{color:"#fff6be",background:"#67552b"}, {color:"#e0f3eb",background:"transparent"}],
        {duration:1200,easing:"ease-out"});
    }
  }

  function updateTasks(files) {
    rows.length = 0;
    const add = (text,style="",detail="") => rows.push({text,style,detail});
    const goal = (text,done) => add(text,done?"done":"");
    if (files) {
      add("文件回收","heading",mission.collected+" / "+mission.safes.length);
      files.list().forEach(line => goal(line.slice(2),line.startsWith("✓")));
      const hint = files.hint();
      if (hint) add(hint,"warn");
    } else if (mission.vipActive) {
      add("主要任务","heading");
      goal(mission.vipEscaped ? "VIP 已逃脱" : "击毙 VIP",mission.vipKilled);
    }
    if (files || mission.vipActive) goal(mission.extract?.sled ? "乘雪橇撤离" : "撤离行动区域",state.win);
    const optional = mission.charges?.objectives();
    if (optional) {
      add("可选任务","optional",optional.timer);
      for (const row of optional.rows) {
        add(row.name,row.done ? "done" : row.armed ? "armed" : "",row.status);
      }
    }
  }

  // Return the first free row for C4, siege and VIP prompts, even when collapsed.
  function drawTasks(c,w,top) {
    if (!tasksOpen || !rows.length) return top;
    const x=w-116;
    let y=top;
    c.save();
    c.textBaseline="middle";
    c.shadowColor="#000";
    c.shadowBlur=2;
    const bg=c.createLinearGradient(x-10,0,w,0);
    bg.addColorStop(0,"#08171600"); bg.addColorStop(.14,"#081716ac"); bg.addColorStop(1,"#081716d4");
    for (const {text,style,detail} of rows) {
      const heading = style==="heading" || style==="optional";
      if (heading && y!==top) y+=4;
      const h = heading ? 15 : 12;
      const ink = style==="done" ? "#9ab6ae" : style==="heading" ? "#93f4d1" :
        style ? "#ffcf83" : "#edf4ef";
      c.fillStyle=bg; c.fillRect(x-10,y,120,h);
      c.fillStyle=ink;
      c.font=heading ? "bold 8.5px sans-serif" : "bold 8px sans-serif";
      c.textAlign="left";
      if (heading) {
        c.fillRect(x+5,y+h-1,100,.45);
        c.fillText((style==="optional"?"◇  ":"◆  ")+text,x+5,y+7);
      } else {
        const icon=style==="done" ? "✓" : style==="armed" ? "▣" : style==="warn" ? "!" : "□";
        c.fillText(icon,x+5,y+6);
        c.fillText(text,x+15,y+6,detail?44:91);
      }
      c.textAlign="right";
      if (detail) c.fillText(detail,x+105,y+h/2,heading?48:45);
      if (y===top && !detail) c.fillText("[J]",x+105,y+7);
      y+=h;
    }
    c.restore();
    return y+3;
  }

  function updateBearing() {
    if (point && Math.hypot(point.x-player.x,point.y-player.y) <= 18) point = null;
    bearing.hidden = !point && !marking;
    if (marking) bearing.textContent = "左键选点 · 右键清除 · Esc 取消";
    else if (point) {
      const dx = point.x-player.x, dy = point.y-player.y;
      const angle = (Math.round(Math.atan2(dx,-dy)*180/Math.PI)+360)%360;
      bearing.textContent = "◇ 目标  " + String(angle).padStart(3,"0") + "°   " +
        Math.round(Math.hypot(dx,dy)) + " px";
    }
  }
  function setMarking(active) {
    marking = active;
    document.body.classList[active ? "add" : "remove"]("marking");
    mark.setAttribute("aria-pressed",String(active));
    mark.innerHTML = "<kbd>M</kbd> " + (active ? "取消" : "标记");
    updateBearing();
  }
  mark.onclick = () => toggleMark();
  map.oncontextmenu = ev => ev.preventDefault();
  map.onmousedown = ev => {
    ev.preventDefault();
    ev.stopPropagation();
    if (!marking || (ev.button !== 0 && ev.button !== 2)) return;
    const r = map.getBoundingClientRect();
    point = ev.button === 2 ? null : {
      x:(ev.clientX-r.left)*width/r.width,
      y:(ev.clientY-r.top)*height/r.height,
    };
    toggleMark();
  };

  function diamond(c,x,y,r) {
    c.beginPath();
    c.moveTo(x,y-r); c.lineTo(x+r,y); c.lineTo(x,y+r); c.lineTo(x-r,y);
    c.closePath();
    c.lineWidth=3; c.strokeStyle="#20190d"; c.stroke();
    c.lineWidth=1.5; c.strokeStyle="#ffd075"; c.stroke();
  }
  function minimap(c,sx,sy) {
    c.save();
    c.strokeStyle="#a0d8cc88";
    c.lineWidth=1;
    for (let i=1;i<16;i++) {
      const x=Math.round(map.width*i/16)+.5, tick=i%4 ? 3 : 7;
      c.beginPath();
      c.moveTo(x,0); c.lineTo(x,tick); c.moveTo(x,map.height); c.lineTo(x,map.height-tick);
      c.moveTo(0,x); c.lineTo(tick,x); c.moveTo(map.width,x); c.lineTo(map.width-tick,x);
      c.stroke();
    }
    updateBearing();
    if (point) {
      const x=point.x*sx, y=point.y*sy;
      c.strokeStyle="#ffd075cb";
      c.setLineDash([3,3]);
      c.beginPath(); c.moveTo(player.x*sx,player.y*sy); c.lineTo(x,y); c.stroke();
      c.setLineDash([]);
      diamond(c,x,y,6);
    }
    c.restore();
  }
  function guide(c,cx,cy,w,h,visible) {
    if (!point || state.gameOver) return;
    const x=point.x-cx, y=point.y-cy;
    c.save();
    if (x>=0 && y>=0 && x<w && y<h && visible(point.x,point.y)) {
      diamond(c,x,y,5);
    } else {
      const px=player.x-cx, py=player.y-cy;
      const dx=x-px, dy=y-py;
      const t=Math.min(dx ? ((dx>0?w-10:10)-px)/dx : Infinity,
        dy ? ((dy>0?h-10:10)-py)/dy : Infinity);
      const ex=px+t*dx, ey=py+t*dy;
      if (ex<125 && ey<36) {
        if (ey<11) c.translate(130,10);
        else c.translate(10,42);
      } else if (ex>w-120 && ey<11 && tasksOpen) c.translate(w-130,10);
      else c.translate(ex,ey);
      c.rotate(Math.atan2(dy,dx));
      c.beginPath(); c.moveTo(5,0); c.lineTo(-4,-4); c.lineTo(-2,0); c.lineTo(-4,4);
      c.closePath(); c.strokeStyle="#20190d"; c.lineWidth=2; c.stroke();
      c.fillStyle="#ffd075"; c.fill();
    }
    c.restore();
  }
  function reset(w,h) {
    width=w; height=h; point=null;
    rows.length=live.length=0;
    captions.textContent=log.textContent="";
    tasksOpen=true;
    setMarking(false);
  }
  return {reset,updateTasks,drawTasks,updateDistrict,minimap,guide,setMarking,subtitle,tickSubtitles,
    openLog,closeLog:()=>dialog.close(),toggleTasks:()=>{tasksOpen=!tasksOpen;},
    get tasksOpen(){return tasksOpen;}, get logOpen(){return dialog.open;},
    get paused(){return marking || dialog.open;}, get marking(){return marking;}};
};
