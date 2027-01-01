"use strict";

// This layer owns only a paused snapshot and a draft. Nothing reaches the
// soldiers until execute, including changes to their rules of engagement.
window.createPortOrders = function createPortOrders(toggle) {
  const map = document.createElement("canvas");
  map.id = "orders-map";
  map.setAttribute("aria-label", "战术指挥地图");
  const c = map.getContext("2d");
  const terrain = document.createElement("canvas");
  const side = document.createElement("aside");
  side.id = "orders-side";
  side.className = "card";
  side.hidden = map.hidden = true;
  document.querySelector("#game-wrap").append(map);
  document.querySelector(".layout").append(side);
  const button = document.querySelector("#orders-toggle");
  button.onclick = () => toggle(true);
  const modes = { auto:"智能", move:"移动", hold:"坚守", cover:"掩护", focus:"集火", follow:"跟随", retreat:"交替撤退" };
  const rules = { silent:"保持静默", return:"允许还击", free:"自由开火" };
  const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const clamp = (v,max) => Math.max(0, Math.min(max,v));
  let view, selected, mode, draft, undo, start, hover, preview, error, pan, frame;
  let width, height, left, top, cx, cy;
  const live = () => view.allies.members.filter(a => a.hp > 0);
  const active = a => selected.includes(a);
  const casualties = () => view.allies.team.filter(a => a.down);
  const rescueTarget = a => casualties().find(p => (p.id ?? "01") === a.aid?.id);
  function chosen(a) {
    if (draft.get(a)?.order) return draft.get(a).order;
    const p = a.aid && rescueTarget(a);
    const redirected = [...draft.values()].some(v => v.stop || v.order?.kind === "rescue");
    if (p && !redirected) return {kind:"rescue",x:p.x,y:p.y};
    return (a.focus && { ...a.focus, kind:"focus" }) ?? a.order;
  }
  const actualRule = a => draft.get(a)?.rule ?? a.rule;
  const clock = n => String(Math.floor(n)).padStart(2,"0");
  const unitAt = p => live().find(a => dist(a,p) < 18);
  const enemyAt = p => view.enemies.find(e => dist(e,p) < 17);
  const hint = () => !selected.length ? "选择队友后下令" : ({
    auto:"点地面移动，点敌人集火，拖拽指定掩护方向",
    move:"推进至目标附近的掩体，到位后自主作战",
    hold:"守住指定地点，环视警戒，不追击",
    cover:"从阵地向掩护方向拖拽，优先压制扇区内目标",
    retreat:"左键拖向集结点，松开确认 · 双人交替掩护，单人后撤坚守",
    focus:"点击敌人，授权集中开火，结束后恢复原任务",
  })[mode];

  function rescuePlan(p, choices) {
    const units = choices.filter(a => a.hp > 0 && view.rescue.canPay(a,p));
    if (!units.length) { error = "伤员和救援者都没有医疗包"; return; }
    if (view.player.down && p !== view.player) { error = "先抢救队长"; return; }
    for (const a of units.sort((a,b)=>dist(a,p)-dist(b,p))) {
      const path = view.rescue.approach(a,p);
      if (!path) continue;
      const order = {kind:"rescue", patient:p, x:p.x, y:p.y, path};
      preview = {changes:[[a,{order}]],label:a.id+" 抢救 "+(p.id ?? "01")+" · 医疗包 ×1"};
      return;
    }
    error = "无法抵达伤员";
  }

  function casualty(p) {
    const id = p.id ?? "01";
    const stopped = draft.get(view.player)?.stop ?? p.down.manual;
    const buttons = live().map(a => '<button data-rescue="'+id+'" data-helper="'+a.id+'" '+
      (!view.rescue.canPay(a,p) || (view.player.down && p !== view.player) ? "disabled":"")+'>'+a.id+' 救援</button>').join("");
    return '<div class="casualty"><b>✚ '+id+' · '+Math.ceil(p.down.left)+'s</b>'+buttons+
      (p === view.player ? '<button data-do="autoAid">'+(stopped?"恢复自动救援":"取消自动救援")+'</button>' : "")+'</div>';
  }

  function controls() {
    const buttons = (items, field, check) => Object.entries(items).map(([k,v]) =>
      '<button data-'+field+'="'+k+'" class="'+(check(k)?"active":"")+'" '+(!selected.length?"disabled":"")+'>'+v+'</button>').join("");
    side.innerHTML = '<header><strong>Ⅱ　战术暂停</strong><small>'+clock(view.time/60)+':'+clock(view.time%60)+'　1.75×</small></header>'+
      casualties().map(casualty).join("")+
      '<div class="stack">'+view.allies.members.map((a,i) => {
        const o = chosen(a);
        const action = o?.kind === "rescue" ? "抢救" : o ? modes[o.kind] : "跟随";
        const m = a.med, queued = draft.get(a)?.heal ?? m.requested;
        const medLabel = m.duration ? "包扎中 " + Math.ceil(m.elapsed / m.duration * 100) + "%" :
          queued ? "取消治疗申请" : m.cooldown > 0 ? "预约治疗" : "使用医疗包";
        const disabled = !a.hp || a.hp >= 100 || !m.kits || m.duration;
        return '<div><button class="unit '+(active(a)?"active":"")+'" style="--unit:'+a.color+'" data-unit="'+i+'" '+(!a.hp?"disabled":"")+'>'+
          '<span>'+a.hp+' HP</span><b>'+a.id+'　'+a.name+(a.support?' · 支援手':' · 突击手')+'</b><small>['+(i+1)+']</small><div>'+
          (a.hp ? (draft.has(a)?"待执行 · ":"")+action+"　/　"+rules[actualRule(a)] : a.down ? "重伤倒地" : "阵亡")+'</div></button>'+
          '<div class="med-row"><span>✚ '+m.kits+'　烟 '+a.smokes+(m.cooldown>0?"　冷却 "+Math.ceil(m.cooldown)+"s":"")+'</span>'+
          '<button data-heal="'+i+'" '+(disabled?"disabled":"")+' class="'+(queued?"active":"")+'">'+medLabel+'</button></div></div>';
      }).join("")+'<button data-unit="2" class="wide">全选队友　[3]</button></div>'+
      '<div class="caption">战术指令</div><div class="group">'+buttons(modes,"mode",k=>k===mode)+'</div>'+
      '<div class="caption">交战规则</div><div class="group">'+buttons(rules,"rule",k=>selected.length && selected.every(a=>actualRule(a)===k))+'</div>'+
      '<output></output><div class="keys">左键确认　·　右键取消当前操作<br>WASD / 中键拖动平移　·　Esc 放弃<br>实线为当前路线，虚线为待执行路线<br><span style="color:#ffae48">◇ 队友报点</span>　虚线为最后目击位置</div>'+
      '<footer><button data-do="undo" '+(!undo.length?"disabled":"")+'>撤销</button><button data-do="execute">执行　Tab</button></footer>';
    message();
  }
  function message() {
    const out = side.querySelector("output");
    out.style.color = error ? "#ff9982" : "#93efd7";
    out.textContent = error || (preview ? preview.label : hint());
  }
  function resetPointer() { start = hover = preview = pan = null; error = ""; }
  function select(index) {
    resetPointer();
    selected = index === 2 ? live() : [view.allies.members[index]].filter(a=>a?.hp);
    mode = "auto";
    controls();
    draw();
  }
  function save(changes) {
    undo.push(new Map(draft));
    for (const [a, change] of changes) {
      if (change.order?.kind === "rescue" || change.stop != null) {
        for (const [unit, v] of draft) {
          if (v.order?.kind === "rescue") draft.set(unit,{...v,order:null});
        }
        draft.delete(view.player);
      }
      draft.set(a, { ...draft.get(a), ...change });
    }
    resetPointer();
    mode = "auto";
    controls();
    draw();
  }
  function revert() {
    if (undo.length) draft = undo.pop();
    resetPointer();
    mode = "auto";
    controls();
    draw();
  }
  function cancel() {
    if (start || mode !== "auto") {
      resetPointer();
      mode = "auto";
      controls();
      draw();
    } else if (undo.length) revert();
    else select(-1);
  }
  side.onclick = ev => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    const data = b.dataset;
    if (data.rescue) {
      resetPointer();
      rescuePlan(casualties().find(p => (p.id ?? "01") === data.rescue),live().filter(a => a.id === data.helper));
      if (preview) save(preview.changes);
      else message();
    } else if (data.do === "autoAid") {
      save([[view.player,{stop:!(draft.get(view.player)?.stop ?? view.player.down.manual)}]]);
    } else if (data.unit != null) select(+data.unit);
    else if (data.heal != null) {
      const a = view.allies.members[+data.heal];
      save([[a,{heal:!(draft.get(a)?.heal ?? a.med.requested)}]]);
    } else if (data.rule) save(selected.map(a=>[a,{ rule:data.rule }]));
    else if (data.mode === "follow") save(selected.map(a=>[a,{order:{kind:"follow"}}]));
    else if (data.mode) {
      resetPointer();
      mode = data.mode;
      controls();
      draw();
    } else if (data.do === "undo") revert();
    else if (data.do === "execute") toggle(true);
  };

  function plan(p) {
    preview = null;
    error = "";
    if (!selected.length) return;
    const origin = start ?? p;
    const drag = start && dist(start,p) >= 12;
    const enemy = enemyAt(origin);
    let kind = mode;
    if (kind === "auto") {
      const patient = casualties().find(a => dist(a,origin)<18);
      if (patient && !drag) return rescuePlan(patient, selected);
      if (drag) kind = "cover";
      else if (enemy) kind = "focus";
      else if (dist(origin,view.player)<15) kind = "follow";
      else if (active(unitAt(origin))) kind = "hold";
      else kind = "move";
    }
    if (kind === "focus" && !enemy) { error = "请选择可见敌人"; return; }
    if ((kind === "cover" || kind === "retreat") && !drag) return;
    let rally;
    if (kind === "retreat") {
      const from = { x:0, y:0 };
      for (const a of selected) {
        from.x += a.x / selected.length;
        from.y += a.y / selected.length;
      }
      const length = dist(from,p);
      if (length < 60 || length > view.settings.withdrawRange) {
        error = "集结点距所选队员中心应为 60～" + view.settings.withdrawRange;
        return;
      }
      rally = { ...p, from, length, radius: view.settings.withdrawRadius };
    }
    const base = rally?.from ?? origin;
    const angle = Math.atan2(p.y-base.y,p.x-base.x);
    const changes = [];
    let length = 0, snapped = false;
    for (const a of selected) {
      let o = { kind };
      if (kind === "focus") Object.assign(o,{ id:enemy.id, x:enemy.x, y:enemy.y });
      else if (kind !== "follow") {
        const here = kind === "hold" && active(unitAt(origin));
        const dest = rally ?? (here ? a : origin);
        const offset = selected.length > 1 && !here ? a.side * 15 : 0;
        const dir = rally || kind === "cover" ? angle : Math.atan2(origin.y-view.player.y,origin.x-view.player.x);
        const goal = { x:dest.x - Math.sin(dir)*offset, y:dest.y + Math.cos(dir)*offset };
        const result = view.destination(a, goal, here, kind === "cover" ? angle : null, kind);
        if (!result || changes.some(([,v])=>dist(v.order,result)<13)) {
          error = a.id+" · 目标未探索或没有可达路线";
          return;
        }
        snapped ||= result.snapped;
        if (rally) {
          if (dist(result,rally) > rally.radius) { error = "集结区域没有可用站位"; return; }
          o.rally = rally;
        }
        Object.assign(o,result,{angle});
        let last = a, len = 0;
        for (const node of o.path) { len += dist(last,node); last = node; }
        length = Math.max(length,len);
      }
      changes.push([a,{order:o}]);
    }
    const label = rally ? (selected.length === 2 ? "交替掩护" : "后撤坚守") +
      "　距离 " + Math.round(rally.length) + "　最长路线 " + Math.round(length) : modes[kind]+(snapped?"至掩体":"")+(length ?
      "　距离 "+Math.round(length)+"　约 "+(length/(view.player.sneaking?23:45)).toFixed(1)+" 秒":"");
    preview = { changes,label };
  }

  function line(a,b,color,dash=[]) {
    c.strokeStyle=color;
    c.setLineDash(dash);
    c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke();
    c.setLineDash([]);
  }
  function circle(p,r,fill,stroke) {
    c.beginPath(); c.arc(p.x,p.y,r,0,Math.PI*2);
    if (fill) { c.fillStyle=fill; c.fill(); }
    if (stroke) { c.strokeStyle=stroke; c.stroke(); }
  }
  function path(a,o,pending) {
    if (!o || o.kind==="follow") return;
    if (o.kind === "retreat") {
      const r = o.rally, amber = "#ffb55c";
      circle(r,r.radius,amber+"15",amber);
      line(r.from,r,amber,pending ? [8,4] : []);
      for (const offset of [-.5,.5]) {
        line(r,{x:r.x-17*Math.cos(o.angle+offset),y:r.y-17*Math.sin(o.angle+offset)},amber);
      }
    }
    const color = o.kind==="rescue" ? "#80fabe" : o.kind==="focus" ? "#ff856c" : a.color;
    const dash = pending ? [7,5] : [];
    if (o.kind==="cover") {
      c.beginPath(); c.moveTo(o.x,o.y); c.arc(o.x,o.y,120,o.angle-Math.PI/3,o.angle+Math.PI/3); c.closePath();
      c.fillStyle=color+"24"; c.fill(); c.strokeStyle=color+"99"; c.stroke();
      line(o,{x:o.x+120*Math.cos(o.angle),y:o.y+120*Math.sin(o.angle)},color,[4,4]);
    }
    let prev=a;
    for (const node of o.path?.length ? o.path : [o]) {
      line(prev,node,color,dash);
      prev=node;
    }
    circle(o,9,"#071627bb",color);
    line({x:o.x-5,y:o.y},{x:o.x+5,y:o.y},color);
    line({x:o.x,y:o.y-5},{x:o.x,y:o.y+5},color);
  }
  function draw() {
    if (!view) return;
    const scale=map.width/width;
    c.setTransform(scale,0,0,scale,0,0);
    c.drawImage(terrain,left-cx,top-cy,width,height,0,0,width,height);
    c.save();
    c.translate(-left,-top);
    c.lineWidth=1;
    for(let x=0;x<view.w;x+=60) line({x,y:top},{x,y:top+height},"#a0deff12");
    for(let y=0;y<view.h;y+=60) line({x:left,y},{x:left+width,y},"#a0deff12");
    c.lineWidth=1.8;
    c.setLineDash([3,3]);
    for (const e of view.memory) circle(e,10,null,"#ffad8099");
    c.setLineDash([]);
    for (const r of view.contacts) view.allies.reportMarker(c, r, r.x, r.y, 10, 2);
    for (const e of view.enemies) {
      circle(e,10,"#431d24","#ff8774");
      line({x:e.x-4,y:e.y},{x:e.x+4,y:e.y},"#ff8774");
    }
    for (const a of live()) path(a,chosen(a),!!draft.get(a)?.order);
    if (preview) for (const [a,v] of preview.changes) path(a,v.order,true);
    if (hover && error) circle(hover,9,"#ff685939","#ff8268");
    for (const a of view.allies.team) {
      if (a.down) {
        circle(a,16,"#541924","#ff817c");
        c.fillStyle="#ffe3e1"; c.font="bold 14px monospace"; c.textAlign="center";
        c.fillText("✚",a.x,a.y+5);
        c.fillText((a.id ?? "01")+" · "+Math.ceil(a.down.left)+"s",a.x,a.y-21);
      }
      if (!a.hp) continue;
      const color=a.color??"#ffdc88";
      if (active(a)) circle(a,19,color+"22",color);
      c.save(); c.translate(a.x,a.y); c.rotate(a.angle);
      c.beginPath(); c.moveTo(22,0); c.lineTo(12,-5); c.lineTo(12,5); c.closePath();
      c.fillStyle=color; c.fill(); c.restore();
      circle(a,13,"#0a1c29",color);
      c.fillStyle=color; c.font="bold 13px monospace"; c.textAlign="center"; c.textBaseline="middle";
      c.fillText(a.id??"01",a.x,a.y+.5);
    }
    c.restore();
    message();
  }
  function center(x,y) {
    left= Math.round(Math.max(cx, Math.min(cx+terrain.width-width,x)));
    top= Math.round(Math.max(cy, Math.min(cy+terrain.height-height,y)));
    draw();
  }
  function coords(ev) {
    const rect=map.getBoundingClientRect();
    return {x:Math.round(left+(ev.clientX-rect.left)*width/rect.width),
      y:Math.round(top+(ev.clientY-rect.top)*height/rect.height)};
  }
  map.onpointerdown = ev => {
    ev.preventDefault();
    if (ev.button===2) { cancel(); return; }
    if (ev.button===1) pan={x:ev.clientX,y:ev.clientY,left,top};
    else if (ev.button===0) start=coords(ev);
    map.setPointerCapture(ev.pointerId);
  };
  map.onpointermove = ev => {
    if (pan) {
      const scale=width/map.getBoundingClientRect().width;
      center(pan.left+(pan.x-ev.clientX)*scale,pan.top+(pan.y-ev.clientY)*scale);
      return;
    }
    hover=coords(ev);
    if (!frame) frame=window.requestAnimationFrame(()=>{
      frame=0;
      if (!view || !hover || pan) return;
      plan(hover);
      draw();
    });
  };
  map.onpointerup = ev => {
    if (ev.button===1) { pan=null; return; }
    if (!start || ev.button!==0) return;
    const p=coords(ev);
    const a=unitAt(start);
    if (mode==="auto" && a && !active(a) && dist(start,p)<12) { select(view.allies.members.indexOf(a)); return; }
    plan(p);
    start=null;
    if (preview) save(preview.changes);
    else draw();
  };
  map.onpointercancel = () => { resetPointer(); draw(); };
  side.oncontextmenu = map.oncontextmenu = ev => {
    ev.preventDefault();
    if (start) cancel();
  };
  side.onpointerdown = ev => { if (ev.button===2) cancel(); };
  map.onpointerleave = () => { if (!start && !pan) { resetPointer(); draw(); } };

  function open(snapshot) {
    view=snapshot;
    draft=new Map();
    undo=[];
    width=view.width*1.75;
    height=view.height*1.75;
    map.width=view.width*3;
    map.height=view.height*3;
    terrain.width=Math.min(view.w,Math.ceil(width*1.6));
    terrain.height=Math.min(view.h,Math.ceil(height*1.6));
    cx=Math.round(clamp(view.player.x-terrain.width/2,view.w-terrain.width));
    cy=Math.round(clamp(view.player.y-terrain.height/2,view.h-terrain.height));
    view.paint(terrain,cx,cy);
    document.body.classList.add("planning");
    map.hidden=side.hidden=false;
    button.textContent="执行指令 Tab";
    left=clamp(view.player.x-width/2,view.w-width);
    top=clamp(view.player.y-height/2,view.h-height);
    select(-1);
  }
  function close(commit) {
    if (commit) for (const [a,v] of draft) {
      if (a === view.player) {
        if (v.stop) view.rescue.cancel();
        else view.rescue.resume();
        continue;
      }
      if (v.order?.kind === "rescue") {
        if (v.rule) view.allies.command(a,null,v.rule);
        view.rescue.order(a,v.order.patient);
      } else if (v.order || v.rule) {
        if (v.order) view.rescue.redirect(a);
        view.allies.command(a,v.order,v.rule);
      }
      if (v.heal != null) view.allies.requestTreatment(a,v.heal);
    }
    view=null;
    side.hidden=map.hidden=true;
    document.body.classList.remove("planning");
    button.textContent="战术暂停 Tab";
  }
  function key(code) {
    if (code==="Tab" || code==="Escape") toggle(code==="Tab");
    else if (["Digit1","Digit2","Digit3"].includes(code)) select(Number(code.slice(-1))-1);
    else if (["KeyA","KeyD","KeyW","KeyS"].includes(code)) {
      resetPointer();
      center(left+(code==="KeyA"?-36:code==="KeyD"?36:0),top+(code==="KeyW"?-36:code==="KeyS"?36:0));
    }
  }
  return {open,close,key,get active(){return !!view;}};
};
