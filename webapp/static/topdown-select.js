"use strict";

(() => {
  document.title = "选择地图 · Out of Map";
  const style = document.createElement("style");
  style.textContent = `
    body.preview {background:radial-gradient(ellipse at 50% 30%,#182a30,transparent 65%),#091115;color:#edf5f3}
    #operations {max-width:1080px;margin:auto;padding:clamp(32px,10vh,112px) 5vw 40px;font:15px system-ui}
    #operations header,#operations footer {display:flex;align-items:center;justify-content:space-between}
    #operations a {color:inherit;text-decoration:none}
    #operations small {font:600 12px monospace;letter-spacing:.16em;color:#8bb5b6}
    #operations h1 {font-size:32px;margin:9px 0 26px;letter-spacing:.08em}
    #operations nav {display:grid;grid-template-columns:1fr 1fr;gap:24px}
    #operations nav a {--accent:#90e4df;display:block;overflow:hidden;border:1px solid #36494e;
      border-radius:12px;background:#101c21;transition:.2s;min-width:0}
    #operations nav a+a {--accent:#c1df98}
    #operations nav a:is(:hover,:focus-visible) {border-color:var(--accent);transform:translateY(-4px)}
    #operations figure {margin:0;position:relative;background:#17282e}
    #operations canvas {display:block;width:100%;height:auto}
    #operations figure:after {content:"";position:absolute;inset:0;background:linear-gradient(0deg,#101c21,transparent 38%),
      repeating-linear-gradient(0deg,#0001 0 1px,transparent 1px 4px)}
    #operations article {padding:0 24px 24px}
    #operations h2 {font-size:25px;letter-spacing:.06em;margin:6px 0 10px;color:#fff}
    #operations p {margin:0 0 24px;color:#adc1c5;line-height:1.7}
    #operations footer {padding-top:18px;border-top:1px solid #ffffff21;color:var(--accent);font-weight:600}
    #operations article small {color:var(--accent)}
    #operations footer span {font:13px monospace;color:#9eb1b7}
    @media(max-width:720px){#operations nav{grid-template-columns:1fr}#operations{padding-top:28px}}
  `;
  document.head.append(style);
  const main = document.querySelector("main");
  main.className = "";
  main.id = "operations";
  main.innerHTML = `<header><small>OOM　 /　 TACTICAL OPS</small><a href="/">← 返回首页</a></header>
    <h1>Out of Map</h1><nav></nav>`;
  main.hidden = false;
  const cards = [
    ["port", "01 / INDUSTRIAL PORT", "Garbage Collection", "工业港口<br>搜索机密文件，突破围攻，呼叫直升机撤离。", "战前整备"],
    ["villa", "02 / MOUNTAIN ESTATE", "Injection", "山区别墅<br>伞降潜入庄园，击毙 VIP，从机场、公路桥或雪橇坡口撤离。", "战前整备"],
  ];
  const s = window.createPortDebug().settings;
  let seed = 7183;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (const [id, label, title, description, action] of cards) {
    const link = document.createElement("a");
    link.href = "?prepare=" + id;
    link.innerHTML = `<figure><canvas width="1000" height="590"></canvas></figure>
      <article><small>${label}</small><h2>${title}</h2><p>${description}</p>
      <footer><span>2000 × 2000</span>${action}　→</footer></article>`;
    main.querySelector("nav").append(link);
    const c = link.querySelector("canvas").getContext("2d");
    if (id === "port") {
      const world = window.createPortDistricts(random, s);
      c.scale(.56,.56);
      c.translate(-110,0);
      window.portDistrictArt.overview(c, {...world,safes:[]}, "none");
    } else {
      c.scale(.57,.57);
      c.translate(-125,-370);
      window.villaArt.overview(c,window.createVillaMap(7183,random,{
        villaWidth:900,villaHeight:750,villaRoad:62,villaForest:35,villaAnnex:6,
        villaDrops:3,villaPickups:3,villaExits:2,villaBreach:38,villaDoor:34,
      }),false);
    }
  }
})();
