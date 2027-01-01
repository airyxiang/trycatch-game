"use strict";

window.createPortDebug = function createPortDebug() {
  const villa = window.operationMap === "villa";
  const key = villa ? "topdown-v2.villa.settings.v1" : "topdown-v2.settings.v1";
  // Numeric rows: identifier, label, default, minimum, maximum, step.
  const mapRows = [
    ["districts", "启用港区分区", true],
    ["mapSeed", "地形种子 · 0 随机", 0, 0, 999999, 1],
    ["roadLayout", "主干道布局", "随机", ["随机", "十字", "T 型", "环形", "双主干道", "错位", "折线"]],
    ["zoneCount", "功能区域数量", 6, 4, 6, 1],
    ["verticalChance", "纵向排列概率 %", 40, 0, 100, 1],
    ["groupChance", "组合排列概率 %", 35, 0, 100, 1],
    ["stackOffset", "集装箱偏移 ±", 12, 0, 26, 1],
    ["terrainDensity", "地形密度 %", 100, 25, 150, 5],
    ["blockChance", "路段阻断概率 %", 15, 0, 100, 1],
    ["minRoutes", "重要区域最少通路", 2, 1, 4, 1],
    ["roadWidth", "主干道宽度", 80, 48, 96, 4],
    ["warehouses", "仓库数量", 3, 1, 4, 1],
    ["offices", "办公楼数量", 2, 1, 4, 1],
    ["doorWidth", "外门宽度", 36, 28, 48, 2],
    ["loadingWidth", "仓库装卸门宽度", 64, 48, 80, 2],
    ["rackLayout", "仓库货架布局", "混合", ["混合", "横向", "纵向"]],
    ["dispatchRoom", "仓库调度室", true],
    ["officeRooms", "每栋办公楼房间", 6, 4, 6, 1],
    ["innerDoor", "房间内门宽度", 26, 20, 34, 2],
    ["stackDensity", "堆场占用率 %", 88, 20, 100, 1],
    ["trucks", "装卸区卡车", 5, 0, 8, 1],
    ["forklifts", "装卸区叉车", 4, 0, 8, 1],
    ["defenses", "沙袋与路障", 9, 0, 12, 1],
  ];
  const harborRows = [
    ["waterfront", "北岸码头", true],
    ["shipCount", "停泊货轮", 3, 0, 5, 1],
    ["craneCount", "码头吊机", 3, 0, 5, 1],
    ["pierCount", "栈桥数量", 3, 0, 4, 1],
    ["pierWidth", "栈桥宽度", 44, 32, 64, 2],
    ["pierLength", "栈桥长度", 90, 50, 108, 2],
  ];
  const siteRows = [
    ["fuelCount", "油罐区 · 储油罐", 4, 0, 4, 1],
    ["serviceCount", "维修区 · 工位", 3, 0, 4, 1],
    ["parkingCount", "停车场 · 车辆", 8, 0, 12, 1],
    ["powerCount", "变电站 · 机组", 3, 0, 4, 1],
    ["checkpointCount", "检查站 · 岗亭", 2, 0, 4, 1],
  ];
  const coverRows = [
    ["fenceCount", "铁丝网段数", 8, 0, 12, 1],
    ["brushCount", "树林区域数量", 12, 0, 16, 1],
    ["woodCount", "可破坏木箱数量", 8, 0, 12, 1],
    ["woodHP", "木箱耐久", 60, 10, 200, 5],
  ];
  const villaRows = [
    mapRows[1],
    ["summitMargin", "山体边缘平均宽度", 150, 100, 240, 5],
    ["summitRelief", "悬崖轮廓起伏", 85, 0, 150, 5],
    ["villaWidth", "庄园宽度", 900, 800, 1040, 20],
    ["villaHeight", "庄园高度", 750, 700, 860, 10],
    ["villaRoad", "山路宽度", 62, 44, 76, 2],
    ["villaForest", "可植林区覆盖率 %", 35, 0, 85, 5],
    ["villaAnnex", "附楼数量 · 0 随机 4–6", 0, 0, 6, 1],
    ["villaGaps", "缺口数量 · 0 随机 2–3", 0, 0, 4, 1],
    ["villaBreach", "围墙缺口宽度", 38, 24, 62, 2],
    ["villaDoor", "建筑门宽", 34, 22, 46, 2],
    ["jumpSide", "伞降区域", "随机", ["随机", "左上", "右上"]],
    ["jumpSpread", "左右落点间距", 110, 80, 145, 5],
    ["villaPickup", "指定汇合点 R · 0 随机", 0, 0, 3, 1],
    ["villaPickups", "汇合候选点", 3, 1, 3, 1],
    ["villaExits", "外围公路预留点", 2, 1, 2, 1],
  ];
  const generation = villa ? villaRows : [...mapRows, ...harborRows, ...siteRows, ...coverRows];
  const taskRows = [
    ["mixedTasks", "随机任务组合", true],
    ["paperWeight", "纸质文件权重", 30, 0, 100, 1],
    ["driveWeight", "加密硬盘权重", 25, 0, 100, 1],
    ["serverWeight", "服务器权重", 20, 0, 100, 1],
    ["officerWeight", "军官情报权重", 10, 0, 100, 1],
    ["vaultWeight", "保险箱权重", 15, 0, 100, 1],
    ["cardDistance", "门禁卡最远距离", 90, 40, 150, 5],
  ];
  const summitRows = [
    ["cliffDepth", "岩壁可见深度", 120, 25, 165, 5],
    ["wallDetail", "岩壁纹理强度 %", 100, 0, 180, 5],
    ["cliffApron", "边缘地表过渡距离", 80, 10, 160, 5],
    ["cliffShade", "悬崖阴影强度 %", 70, 0, 100, 5],
    ["cliffHeight", "地形高度感 %", 100, 40, 160, 5],
    ["showCliff", "显示悬崖判定线", false],
  ];
  const cloudRows = [
    ["cloudSea", "启用动态云海", true],
    ["deepCloud", "底层云海浓度 %", 90, 0, 100, 5],
    ["midCloud", "中层云团浓度 %", 80, 0, 100, 5],
    ["nearCloud", "近景云雾浓度 %", 65, 0, 100, 5],
    ["cloudGaps", "云层间隙比例 %", 7, 0, 40, 1],
    ["cloudScale", "云团大小", 220, 60, 360, 10],
    ["cloudSpeed", "云层移动速度", 6, 0, 30, 1],
    ["wallCloud", "岩壁云雾遮挡强度 %", 90, 0, 100, 5],
    ["mistReach", "薄雾侵入距离", 35, 0, 150, 5],
    ["landHaze", "地表薄雾浓度 %", 25, 0, 100, 5],
  ];
  const cityRows = [
    ["cityEnabled", "启用城市远景", true],
    ["cityRate", "城市视差倍率", .08, 0, 1, .01],
    ["deepRate", "深层云海视差倍率", .25, 0, 1, .01],
    ["midRate", "中层云团视差倍率", .45, 0, 1, .01],
    ["nearRate", "近景云雾视差倍率", .72, 0, 1, .01],
    ["cityScale", "城市缩放 %", 100, 40, 220, 5],
    ["citySaturation", "城市饱和度 %", 28, 0, 100, 1],
    ["cityContrast", "城市对比度 %", 45, 0, 150, 5],
    ["cityBrightness", "城市亮度 %", 60, 0, 120, 5],
    ["cityHaze", "大气雾化强度 %", 55, 0, 100, 5],
    ["cityBlur", "远景模糊 px", 1.5, 0, 5, .1],
  ];
  const layerRows = [
    ["summitPreview", "分层预览", "正常渲染", ["正常渲染","仅显示城市远景","隐藏全部云层","显示完整岩壁"]],
    ["cloudFreeze", "暂停云层流动", false],
  ];
  const guardRows = [
    ["villaGuards", "部署守卫", true],
    ["airfieldCount", "机场守军 · 固定岗与巡逻岗", 3, 0, 6, 1],
    ["outerCount", "外围巡逻", 4, 0, 8, 1],
    ["wallCount", "围墙巡逻", 3, 0, 6, 1],
    ["frontCount", "正门岗", 2, 0, 4, 1],
    ["sideCount", "侧门岗", 1, 0, 4, 1],
    ["yardCount", "庭院巡逻", 3, 0, 8, 1],
    ["indoorCount", "室内守卫", 3, 0, 7, 1],
    ["sniperCount", "狙击岗", 1, 0, 3, 1],
    ["outerRadius", "外围巡逻半径", 220, 80, 360, 10],
    ["postRadius", "门岗活动半径", 18, 0, 50, 2],
    ["indoorRadius", "室内巡逻半径", 80, 20, 120, 5],
    ["guardCliff", "距崖边最小距离", 35, 15, 100, 5],
    ["guardBuffer", "空降点巡逻禁区", 220, 100, 350, 10],
    ["guardSafe", "部署安全距离", 350, 200, 500, 10],
    ["guardSpacing", "岗位最小间距", 65, 35, 120, 5],
  ];
  const guardView = [
    ["guardHomes", "初始岗位 · 方框", true],
    ["guardLive", "守卫位置 · 圆点", true],
    ["guardFacing", "朝向", true],
    ["guardJobs", "岗位名称", true],
    ["guardStates", "行动状态", false],
    ["guardRoutes", "巡逻路线", true],
  ];
  const vipSetup = [
    ["vipEnabled", "启用 VIP 与保镖", true],
    ["escortCount", "贴身保镖人数", 2, 0, 4, 1],
  ];
  const vipView = [
    ["vipMarker", "VIP 位置 · 金色", true],
    ["escortMarkers", "保镖位置 · 蓝色", true],
    ["vipEscapeView", "逃离路线与出口", true],
    ["vipCoverView", "保镖掩护分工", true],
    ["airfieldView", "接应区与机尾潜入入口", true],
    ["jumpView", "三人伞降落点", true],
    ["pickupView", "突出指定汇合点", true],
    ["pickupRoute", "撤离路线 · 预览双线 / 本局导航", true],
    ["vipRoute", "日常路线与停留点", true],
  ];
  const jumpRows = [
    ["jumpFly", "运输机飞越 秒", 2.5, 2, 5, .25],
    ["jumpSeconds", "单人滑降 秒", 5, 3, 10, .5],
    ["jumpDelay", "三人入场间隔 秒", .35, 0, .9, .05],
    ["jumpGlide", "横向滑翔距离", 64, 0, 120, 4],
    ["jumpSway", "伞降摆幅", 16, 0, 36, 2],
    ["jumpScale", "伞面大小 %", 110, 75, 140, 5],
    ["jumpFlare", "着陆减速 秒", .85, .3, 1.5, .05],
    ["jumpBrake", "拉平后仰 °", 14, 0, 22, 1],
    ["jumpFold", "落地至解除完成 秒", 1.6, .8, 3, .1],
    ["jumpCushion", "屈膝缓冲 秒", .42, .2, .65, .01],
    ["jumpKnee", "屈膝幅度 %", 85, 0, 100, 5],
    ["jumpStep", "着陆前移距离", 5, 0, 10, 1],
    ["jumpSlack", "触地松绳幅度", 12, 0, 24, 1],
    ["jumpSpill", "伞面侧飘距离", 32, 12, 52, 2],
    ["jumpCrumple", "塌落褶皱 %", 80, 0, 120, 5],
    ["jumpUnclip", "解扣时点 %", 58, 40, 74, 1],
    ["jumpCloud", "启用穿云效果", true],
    ["jumpCloudTime", "穿云持续时间 秒", 1.2, .2, 3, .1],
    ["jumpOpacity", "初始云雾遮挡 %", 85, 0, 100, 5],
    ["jumpBlur", "穿云模糊 px", 2.5, 0, 6, .5],
    ["jumpLayerDelay", "人物穿云延迟 秒", .55, 0, 1.2, .05],
    ["jumpWind", "环境风强度 %", 65, 0, 150, 5],
    ["jumpGust", "阵风周期 秒", 2.8, 1.5, 6, .1],
    ["wingFlex", "气室变形 %", 70, 0, 140, 5],
    ["wingFlutter", "翼尖振幅", 2.4, 0, 5, .2],
    ["jumpInertia", "悬挂惯性 %", 75, 0, 130, 5],
    ["jumpTension", "伞绳张力 %", 80, 30, 100, 5],
    ["wingCells", "翼伞气室数量", 9, 5, 13, 2],
    ["wingRise", "伞面隆起高度", 18, 6, 28, 1],
    ["wingTip", "翼尖下弯幅度", 14, 0, 22, 1],
    ["wingPitch", "俯视倾角 °", 32, 12, 55, 1],
    ["wingZoom", "高空伞面大小 %", 175, 100, 210, 5],
    ["wingLight", "伞面光照强度 %", 85, 0, 120, 5],
    ["wingFabric", "织物纹理强度 %", 30, 0, 100, 5],
    ["wingFarBlur", "高空投影模糊 px", 9, 0, 15, .5],
    ["wingNearBlur", "低空投影模糊 px", 1.5, 0, 6, .5],
    ["jumpShadow", "伞降投影浓度 %", 42, 0, 80, 1],
  ];
  const summitGroups = [
    ["三人伞降 · 回放或下局生效", jumpRows],
    ["VIP 部署 · 重置队伍或下局生效", vipSetup],
    ["VIP 与保镖 · 实时", [
      ["vipSpeed", "VIP 步行速度", 19, 10, 32, 1],
      ["vipMin", "最短停留 秒", 6, 1, 20, 1],
      ["vipMax", "最长停留 秒", 14, 1, 40, 1],
      ["escortGap", "跟随间距", 24, 16, 36, 1],
      ["escortSpeed", "保镖追赶速度", 38, 24, 65, 1],
      ["vipHp", "VIP 生命值", 80, 10, 300, 5],
      ["escortHp", "保镖生命值", 100, 10, 300, 5],
      ["vipLabels", "显示视野内身份", true],
    ]],
    ["VIP 警戒与撤退 · 实时", [
      ["vipSight", "VIP 视距", 185, 60, 360, 5],
      ["vipFov", "视野角度 °", 110, 45, 180, 5],
      ["vipConfirm", "连续目视确认 秒", .8, .1, 3, .1],
      ["vipForget", "警觉消退 秒", 1.5, .2, 5, .1],
      ["vipReaction", "确认威胁延迟 秒", .7, 0, 3, .1],
      ["vipGather", "撤离集合 秒", 6, 2, 12, .5],
      ["vipCarStart", "车辆准备 秒", 10, 3, 20, .5],
      ["vipAirStart", "专机预热 秒", 17, 5, 30, .5],
      ["vipRun", "VIP 逃跑速度", 52, 35, 85, 1],
      ["escortWarn", "允许保镖报信", true],
      ["escortRadio", "报信距离", 140, 30, 320, 5],
      ["escortRun", "保镖撤退速度", 72, 45, 115, 1],
      ["escortHold", "掩护轮换 秒", 1.6, .5, 4, .1],
      ["escortLeash", "掩护脱离距离", 85, 40, 160, 5],
    ]],
    ["C4 遥控引爆 · 实时", [
      ["c4Range", "遥控距离 · px", 350, 50, 1200, 10],
      ["c4Hold", "长按 G 引爆 · 秒", .8, .2, 3, .1],
    ]],
    ["机场与公路撤离", [
      ["airfieldRadius", "接应区清场半径 · 实时", 100, 70, 150, 5],
      ["padCapture", "清场后连续控制 H 圈 · 秒", 12, 8, 30, 1],
      ["pickupRadius", "呼叫与登乘半径 · 实时", 26, 14, 38, 1],
      ["pickupWait", "呼叫等待 秒 · 呼叫时生效", 15, 1, 60, 1],
      ["pickupLanding", "接应进场 秒 · 呼叫时生效", 2, 1, 8, .5],
    ]],
    ["VIP 与汇合点图层", vipView],
    ["守卫部署 · 重新部署或下局生效", guardRows], ["守卫图层", guardView],
    ["守卫行为 · 实时", [
      ["guardMin", "最短停留 秒", 2, .5, 8, .5],
      ["guardMax", "最长停留 秒", 5, .5, 12, .5],
      ["guardResponders", "每处声源调查人数上限", 2, 1, 5, 1],
      ["padWatch", "机场巡逻岗向外观察 · 秒", 7, 3, 10, .5],
    ]],
    ["山区别墅 · 下局生效", villaRows], ["分层预览", layerRows],
    ["悬崖与高度", summitRows], ["云海与遮挡", cloudRows], ["城市远景与视差", cityRows],
  ];
  const entryGroups = [
    ["危险感知与避险 · 实时", [
      ["dangerEnabled","累计受击与擦弹压力",true],
      ["dangerHit","受击危险值",45,0,100,5],
      ["dangerMiss","每发擦弹危险值",25,0,100,5],
      ["dangerDecay","每秒衰减",20,5,80,5],
      ["dangerThreshold","主动隐蔽阈值",60,10,100,5],
      ["pressureHold","低于阈值后继续隐蔽 · 秒",.75,.1,3,.05],
      ["fragRoll","主动翻滚避雷",true],
      ["fragUrgency","距爆炸不足时翻滚 · 秒",1.1,.2,3,.1],
      ["fragRollDepth","进入爆炸范围深度",15,0,60,1],
      ["allyWithdrawHp","队友撤退血量 %（0 关闭）",35,0,80,5],
      ["reloadCover","换弹优先入掩体",true],
      ["reloadWait","换弹最多等候掩体 · 秒",1.2,0,3,.1],
      ["showDanger","显示危险值、原因、路线与爆炸范围",false]
    ]],
    ["掩体机动 · 实时", [
      ["aiAllyRoll","队友翻滚",true], ["aiAllySlide","队友滑铲",true],
      ["aiEnemyRoll","敌人翻滚",true], ["aiEnemySlide","敌人滑铲",true],
      ["aiSlideFire","滑铲射击",true], ["aiSpread","滑铲散射倍率",1.5,1,4,.1],
      ["aiMin","最短距离",12,6,40,1], ["aiMax","最远距离",58,12,90,1],
      ["aiReaction","反应下限 · 秒",.15,0,1,.05], ["aiDelay","反应上限 · 秒",.35,0,1,.05],
      ["aiCone","滑铲前后无回避半角 °",15,0,60,1],
      ["aiShow","显示路线、落点、占位和冷却",false]
    ]],
    ...[
      ["02","02 Stack",54,56,75,65,2.2,70],
      ["03","03 Heap",48,48,65,55,2.8,40],
      ["regular","普通士兵",44,44,50,40,4.5,35],
      ["assault","突击兵",52,54,65,55,3,70],
      ["sniper","狙击手",40,0,45,0,5,0],
      ["escort","贴身保镖",50,50,65,55,3.5,55]
    ].filter(([id])=>villa || id!=="escort").map(([id,label,roll,slide,r,s,cd,bias])=>[
      "掩体机动 · "+label,[
        ["ai"+id+"Roll","翻滚距离上限",roll,12,90,1],
        ["ai"+id+"Evade","翻滚回避 %",r,0,100,5],
        ["ai"+id+"Cd","共享冷却 · 秒",cd,.5,10,.1],
        ...(slide ? [["ai"+id+"Slide","滑铲距离上限",slide,12,90,1],
          ["ai"+id+"Side","滑铲最大回避 %",s,0,100,5],
          ["ai"+id+"Bias","斜向滑铲倾向 %",bias,0,100,5]] : [])
      ]
    ])
  ];
  const weapons = Object.values(window.portWeaponCatalog);
  const primaryIds = weapons.filter(gun => gun.slot === "primary").map(gun => gun.id);
  const weaponRates = new Set(weapons.map(gun => gun.prefix + "Rate"));

  const parts = window.portAttachments;
  const throwables = window.portThrowables;
  const throwRows = [
    ["throwA", "3 · 投掷物 A", "frag", Object.keys(throwables)],
    ["throwB", "4 · 投掷物 B", "smoke", Object.keys(throwables)],
  ];
  const loadoutRows = [["primaryWeapon", "主武器", "MP5", primaryIds]];
  for (const slot of ["primary", "secondary"]) {
    const guns = weapons.filter(gun => gun.slot === slot);
    for (const [mount, label] of Object.entries(window.portMountLabels)) {
      const options = Object.keys(parts).filter(id =>
        parts[id].mount === mount && guns.some(gun => gun.parts.includes(id)));
      if (options.length) loadoutRows.push([
        slot + mount, (slot === "primary" ? "主武器" : "副武器") + " · " + label, "无", ["无", ...options],
      ]);
    }
  }

  // Keep the saved smg* and pistol* keys, including exact shot intervals.
  function weaponGroup(gun) {
    const key = gun.prefix;
    const primary = gun.slot === "primary";
    const controls = [
      [key + "Rate", "射速 · 发/秒", gun.rate, primary ? 1 : 0.5, primary ? 30 : 15, 0.01],
      [key + "Damage", "单发伤害", gun.damage, 1, 200, 1],
      [key + "DrawTime", "切换到此武器 · 秒", gun.drawTime, 0.1, 1.2, 0.05],
      [key + "ReloadTime", "换弹时间 · 秒", gun.reloadTime, 0.5, 4, 0.05],
    ];
    for (const [mode, stats] of Object.entries(gun.modes)) {
      const id = key + mode;
      const label = mode === "Auto" ? "连发" : "单发";
      controls.push(
        [id + "Hip", label + "腰射半角 °", stats.hip, 0, 15, 0.1],
        [id + "Aim", label + "瞄准半角 °", stats.aim, 0, 3, 0.01],
        [id + "Settle", label + "收束时间 · 秒", stats.settle, 0.1, 2, 0.05],
      );
      if (stats.drift != null) controls.push([id + "Drift", label + "弹道漂移 °", stats.drift, 0, 20, 0.1]);
      if (gun.recoveryRate) controls.push(
        [id + "Bloom", label + "每发增加半角 °", stats.bloom, 0, 1, 0.01],
        [id + "Limit", label + "额外半角上限 °", stats.limit, 0, mode === "Auto" ? 5 : 3, 0.05],
      );
    }
    if (gun.recoveryRate) controls.push(
      [key + "RecoveryDelay", "停火后恢复延迟 · 秒", gun.recoveryDelay, 0, 1, 0.01],
      [key + "RecoveryRate", "半角恢复速度 · °/秒", gun.recoveryRate, 0.1, 15, 0.1],
    );
    return ["玩家武器 · " + gun.name, controls];
  }

  const groups = [
    ...(villa ? summitGroups : []),
    ["自然环境 · 实时", [
      ["treeDensity", "每片树林树木数量", 6, 1, 10, 1],
      ["treeScale", "树冠大小 %", 100, 60, 140, 5],
      ["treeAlpha", "林下树冠不透明度 %", 32, 0, 90, 1],
      ["trackDensity", "车辙密度 %", 80, 0, 100, 5],
      ["trackAlpha", "车辙深度 %", 55, 0, 100, 5],
    ]],
    ["运输机近景 · 下次飞越生效", [
      ["airPlaneScale", "飞机大小 %", 120, 85, 180, 5],
      ["airSpeed", "掠过速度 %", 100, 50, 200, 5],
      ["airDirection", "飞越方向", "跟随空投", ["跟随空投","左上至右下","右上至左下","左下至右上","右下至左上"]],
      ["airFocus", "景深模糊 px", 1.2, 0, 5, .2],
      ["airBlur", "运动拖影 px", 9, 0, 30, 1],
      ["airShadow", "投影浓度 %", 38, 0, 80, 1],
      ["airShake", "镜头震动", .7, 0, 3, .1],
    ]],
    ["空投与通讯", [
      ["airEnabled", "启用动态空投", true],
      ["airFlyTime", "运输机投放前飞行 秒", 3, 1, 8, 0.5],
      ["airDescent", "降落伞下降 秒", 8, 2, 20, 0.5],
      ["airSwing", "降落伞摆幅", 14, 0, 32, 1],
      ["airSettle", "落地缓冲 秒", 1, 0.5, 3, 0.1],
      ["airFirstMin", "首次最早 秒", 90, 5, 300, 5],
      ["airFirstMax", "首次最晚 秒", 150, 5, 300, 5],
      ["airMin", "间隔最短 秒", 120, 5, 360, 5],
      ["airMax", "间隔最长 秒", 180, 5, 360, 5],
      ["airLimit", "每局空投上限", 3, 0, 10, 1],
      ["airLife", "空投保留 秒", 120, 5, 300, 5],
      ["airError", "空投坐标误差上限", 50, 0, 120, 5],
    ]],
    ["天气与环境 · 实时", [
      ["weather", "天气模式", villa ? "大雪" : "雷暴", ["随机", "晴天", "阴天", "小雨", "大雨", "雷暴", ...(villa ? ["小雪", "大雪"] : [])]],
      ...(villa ? [
        ["heavySnowAmount", "大雪密度 %", 180, 0, 200, 5],
        ["heavySnowWind", "大雪阵风强度 %", 40, 0, 100, 5],
        ["snowSight", "大雪 · 室外敌人视距 %", 75, 50, 100, 5],
        ["snowRecognition", "大雪 · 远处识别速度 %", 65, 40, 100, 5],
        ["snowHearing", "大雪 · 室外脚步听距 %", 70, 40, 100, 5],
        ["snowWake", "运输机扰雪强度 %", 100, 0, 160, 5],
        ["snowWakeTime", "运输机尾流消散 秒", 2, .5, 3, .1],
        ["heavySnowFar", "大雪远景速度 px/s", 30, 10, 80, 1],
        ["heavySnowNear", "大雪近景速度 px/s", 48, 10, 100, 1],
        ["snowAmount", "小雪密度 %", 100, 0, 200, 5],
        ["footprintAlpha", "雪地脚印深度 %", 35, 0, 70, 5],
        ["footprintHold", "脚印清晰时间 秒", 1.5, 0, 5, .1],
        ["heavySnowLife", "大雪脚印存留 秒", 5, 0, 15, .5],
        ["snowLife", "小雪脚印存留 秒", 10, 0, 15, .5],
      ] : []),
      ["rainAmount", "雨量倍率 %", 100, 0, 200, 5],
      ["rainSpeed", "雨滴速度", 520, 100, 1000, 10],
      ["rainLength", "雨丝长度", 14, 4, 32, 1],
      ["windAngle", "风向角度 °", 18, -60, 60, 1],
      ["windChange", "风力变化 %", 20, 0, 100, 5],
      ["splashes", "溅水密度 %", 65, 0, 100, 5],
      ["puddles", "积水覆盖率 %", 12, 0, 40, 1],
      ["wetGloss", "湿润反光 %", 45, 0, 100, 5],
      ["boltLight", "闪电亮度 %", 65, 0, 100, 5],
      ["boltMin", "雷暴最短间隔 秒", 8, 3, 60, 1],
      ["boltMax", "雷暴最长间隔 秒", 22, 3, 90, 1],
      ["boltTime", "闪电持续 秒", 0.22, 0.1, 1, 0.01],
      ["boltRepeat", "多次闪光概率 %", 45, 0, 100, 5],
      ["softFlash", "减弱闪光模式", false],
    ]],
    ["港区地图 · 下局生效", mapRows],
    ["障碍布置 · 下局生效", coverRows],
    ["掩体与遮挡", [
      ["lowProtection", "低掩体减伤 %", 50, 0, 100, 5],
      ["brushDepth", "灌木视线穿透距离", 24, 12, 60, 2],
    ]],
    ["配套区域 · 0 关闭 · 下局生效", siteRows],
    ["码头布局 · 下局生效", harborRows],
    ["海面效果 · 实时", [
      ["waveSpeed", "波浪速度 %", 80, 0, 200, 5],
      ["waterGlints", "水面反光 %", 68, 0, 100, 1],
      ["shoreFoam", "岸边浪花 %", 75, 0, 100, 1],
      ["shipMotion", "货轮浮动 %", 55, 0, 100, 1],
    ]],
    ["画面与辅助线", [
      ["operatorStyle", "人物渲染方式", "美术贴图 V2", ["美术贴图 V2", "美术贴图 V1", "程序化"]],
      ["ratio", "画面比例", "4:3", ["16:9", "4:3", "1:1"]],
      ["width", "视野宽度", 640, 360, 720, 8],
      ["inset", "屏幕安全边距", 16, 0, 60, 1],
      ["maxFps", "渲染帧率上限", 60, 30, 60, 15],
      ["fps", "显示 FPS 与性能耗时", false],
      ["visionLines", "视野与探索边界", false],
      ["fireLines", "交战范围与安全边距", false],
      ["boxes", "碰撞边界", false],
    ]],
    ["文件任务 · 下局生效", taskRows],
    ["文件任务 · 交互与提示", [
      ["driveTime", "硬盘解密 · 秒", 5, 0.5, 15, 0.5],
      ["serverTime", "服务器下载 · 秒", 8, 1, 20, 0.5],
      ["serverAlarm", "下载触发警报 %", 40, 0, 100, 5],
      ["alertServer", "警报额外警戒值", 25, 0, 100, 5],
      ["vaultTime", "保险箱解锁 · 秒", 2, 0.5, 10, 0.5],
      ["radioHint", "最后一份方向提示", true],
      ["hintDelay", "提示等待 · 秒", 45, 5, 180, 5],
    ]],
    ["地形画面 · 实时", [
      ["groundWear", "地面磨损与轮迹 %", 55, 0, 100, 1],
      ["lanePaint", "道路标线强度 %", 82, 0, 100, 1],
      ["relief", "立体边缘强度 %", 100, 0, 100, 1],
      ["castShadow", "掩体投影强度 %", 80, 0, 100, 1],
      ["debris", "环境装饰强度 %", 65, 0, 100, 1],
    ]],
    [villa ? "庄园显示" : "港区显示", [
      ["districtLabel", "显示所在区域", true],
      ["roofFade", "屋顶渐隐距离", 24, 0, 48, 2],
      ["roomLight", "室内灯光强度 %", 72, 0, 100, 1],
      ["roofDistance", "屋顶隐藏提前距离", 32, 0, 100, 1],
    ]],
    ["战争迷雾", [
      ["fog", "启用战争迷雾", true],
      ["near", "清晰视野距离", 260, 50, 500, 1],
      ["far", "环境探索距离", 360, 100, 800, 1],
      ["fov", "视野夹角 °", 120, 30, 360, 1],
      ["clear", "周围可见半径", 32, 0, 150, 1],
      ["brightness", "已探索亮度 %", 48, 0, 100, 1],
      ["radius", "开火暴露半径", 36, 5, 150, 1],
      ["hold", "暴露时间 · 秒", 1.2, 0, 5, 0.05],
      ["fade", "渐隐时间 · 秒", 0.6, 0, 3, 0.05],
    ]],
    ["视野渐变", [
      ["softVision", "启用视野渐变", true],
      ["frontFeather", "正前方渐变宽度", 60, 1, 250, 1],
      ["sideFeather", "单侧渐变角度 °", 20, 1, 60, 1],
      ["closeFeather", "周围渐变宽度", 10, 1, 100, 1],
      ["coverFeather", "遮挡边缘柔化宽度", 3, 0, 8, 0.5],
      ["shotFeather", "开火暴露渐变宽度", 15, 1, 100, 1],
    ]],
    ["避雷与撤退 · 实时", [
      ["dodgeFrag", "躲避手榴弹", true],
      ["dodgeDelay", "避雷反应 · 秒", 0.25, 0, 1.5, 0.05],
      ["dodgeMargin", "爆炸半径外安全距离", 12, 0, 40, 2],
      ["dodgeSpeed", "避险速度 %", 190, 100, 300, 5],
      ["withdrawHp", "敌人撤退血量 %（0 关闭）", 30, 0, 80, 5],
      ["withdrawTime", "撤退持续 秒", 2.5, 0.5, 6, 0.1],
      ["withdrawDistance", "无掩体后撤距离", 75, 20, 150, 5],
      ["withdrawSpeed", "后撤速度 %", 140, 80, 220, 5],
      ["showSurvival", "显示可见敌人状态和弹药", true],
    ]],
    ["敌人弹药 · 调整容量或备弹会补满", [
      ["enemyAmmo", "启用有限弹药", true],
      ["regularMag", "普通兵弹匣", 12, 1, 60, 1],
      ["assaultMag", "突击兵弹匣", 20, 1, 60, 1],
      ["heavyMag", "重装兵弹匣", 30, 1, 80, 1],
      ["sniperMag", "狙击兵弹匣", 5, 1, 20, 1],
      ["reserveMags", "携带备用弹匣数", 3, 0, 8, 1],
      ["enemyReload", "换弹耗时 秒", 1.8, 0.3, 5, 0.1],
      ["topOff", "隐蔽时提前换弹余量 %", 25, 0, 75, 5],
    ]],
    ["小队协同进攻 · 实时", [
      ["squads", "启用小队协同", true],
      ["squadSize", "小队人数上限", 4, 2, 6, 1],
      ["radioRange", "情报共享距离", 360, 100, 700, 10],
      ["radioDelay", "通信延迟 秒", 0.4, 0, 1.5, 0.05],
      ["radioInterval", "报告间隔 秒", 0.8, 0.3, 3, 0.1],
      ["intelLife", "情报有效期 秒", 6, 2, 15, 0.5],
      ["frontDistance", "正面压制距离", 145, 60, 220, 5],
      ["suppressShots", "压制每轮发数", 4, 2, 8, 1],
      ["suppressPause", "压制轮间停顿 秒", 1.2, 0.5, 3, 0.1],
      ["flankWidth", "侧翼展开距离", 125, 50, 210, 5],
      ["showAllyAI", "显示队友阵地、路线和目标", false],
      ["showSquad", "显示可见敌人小队分工", true],
    ]],
    ["小队倒地与抢救", [
      ["reviveLimit", "每人每局可获救次数", 1, 0, 3, 1],
      ["rescueSmoke", "自动投烟掩护抢救", true],
      ["smoke02", "02 救援烟雾弹 · 每局", 1, 0, 9, 1],
      ["smoke03", "03 救援烟雾弹 · 每局", 2, 0, 9, 1],
      ["bleedTime", "倒地窗口 · 秒", 30, 5, 60, 5],
      ["reviveTime", "抢救耗时 · 秒", 5, 1, 10, .5],
      ["reviveHp", "抢救后 HP", 30, 10, 100, 5],
      ["reviveShield", "获救保护 · 秒", 1.5, 0, 5, .5],
      ["reserveKit", "队友最后一包留至重伤", true],
    ]],
    ["队友个人医疗", [
      ["allyKits", "每人医疗包 · 每局", 2, 0, 9, 1],
      ["allyHeal", "每次恢复 HP", 40, 5, 100, 5],
      ["allyHealTime", "包扎时间 · 秒", 3, .5, 8, .1],
      ["allyHealAt", "自动治疗血量", 60, 0, 95, 5],
      ["allyCritical", "重伤血量", 30, 0, 60, 5],
      ["allySafeTime", "受伤后等待 · 秒", 3, 0, 10, .5],
      ["allyHealCooldown", "治疗冷却 · 秒", 8, 0, 30, 1],
    ]],
    ["队友交替撤退", [
      ["withdrawStep", "每段后撤距离", 70, 55, 85, 5],
      ["withdrawRange", "最大撤退距离", 300, 120, 450, 10],
      ["withdrawRadius", "集结区域半径", 30, 20, 45, 5],
      ["withdrawCover", "沿途掩体搜索范围", 35, 0, 45, 5],
      ["withdrawWait", "单轮掩护上限 秒", 3, 2, 5, .5],
      ["withdrawSwap", "交接时间 秒", .6, .4, .8, .1],
      ["withdrawClear", "脱离接触 秒", 4, 2, 8, .5],
      ["withdrawLead", "等待队长距离", 120, 90, 180, 10],
    ]],
    ...entryGroups,
    ["敌人掩体战术 · 实时", [
      ["useCover", "启用掩体战术", true],
      ["coverRange", "寻找掩体最大路程", 120, 40, 180, 5],
      ["slotGap", "掩体站位间距", 28, 12, 80, 2],
      ["breakDistance", "近身放弃掩体距离", 38, 10, 80, 2],
      ["nearMiss", "擦弹躲避半径", 22, 0, 50, 1],
      ["coverSpeed", "进出掩体速度 %", 155, 100, 220, 5],
      ["hideTime", "隐蔽停留 秒", 0.85, 0.25, 3, 0.05],
      ["peekBurst", "每次探头射击发数", 3, 1, 6, 1],
      ["showCover", "显示可见敌人掩体状态", true],
    ]],
    ["敌人听觉 · 实时", [
      ["hearing", "听觉上限", 340, 50, 800, 1],
      ["hearThreshold", "非脚步声阈值 %", 22, 5, 60, 1],
      ["aimHearing", "举枪慢行听距", 14, 0, 100, 2],
      ["walkHearing", "行走听距", 48, 0, 180, 2],
      ["runHearing", "奔跑听距", 110, 0, 300, 5],
      ["soundBlock", "高掩体听距衰减 %", 45, 0, 100, 5],
    ]],
    ["声音调查与搜索 · 实时", [
      ["listenTime", "辨别声源 秒", 0.35, 0, 1.5, 0.05],
      ["travelLimit", "单段赶路上限 秒", 18, 3, 40, 1],
      ["inspectTime", "每处观察 秒", 1.6, 0.5, 5, 0.1],
      ["searchArc", "左右各搜索 °", 85, 30, 150, 5],
      ["searchRadius", "周边搜索半径", 60, 20, 140, 5],
      ["soundStops", "声音调查额外搜索点", 1, 0, 4, 1],
      ["lostStops", "丢失目标额外搜索点", 3, 0, 6, 1],
      ["showSearch", "显示可见敌人搜索状态", true],
    ]],
    ["敌人视觉感知 · 实时", [
      ["gradualSight", "逐渐发现玩家", true],
      ["detectionCue", "显示可见敌人识别进度", true],
      ["detectNear", "近距离确认 秒", villa ? 0.6 : 1.2, 0.1, 2, 0.05],
      ["detectFar", "视野尽头确认 秒", villa ? 2 : 3.2, 0.2, 5, 0.05],
      ["observeAt", "进入观察进度 %", villa ? 35 : 45, 10, 90, 5],
      ["edgeGain", "视野边缘识别速度 %", villa ? 55 : 35, 10, 100, 5],
      ["sneakGain", "潜行识别速度 %", 30, 10, 100, 5],
      ["stillGain", "静止识别速度 %", villa ? 75 : 50, 20, 100, 5],
      ["sprintGain", "跑动识别速度 %", villa ? 150 : 160, 100, 250, 5],
      ["observeTurn", "观察转速 °/秒", 70, 30, 360, 10],
      ["forgetTime", "满进度消退 秒", 1.4, 0.2, 5, 0.1],
    ]],
    ["交战规则", [
      ["screenOnly", "仅允许屏幕内开火", true],
      ["circle", "限制圆形交战范围", false],
      ["circleRadius", "交战半径", 160, 50, 400, 1],
      ["range", "敌人开火距离", 260, 50, 600, 1],
      ["readyTime", "首枪准备 · 秒", villa ? 0.35 : 0.6, 0, 3, 0.05],
    ]],
    ["区域巡逻 · 下局生效", [
      ["areaRadius", "区域巡逻半径", 320, 200, 600, 10],
      ["fixedGuards", "固定岗上限", 1, 0, 6, 1],
      ["fileGuards", "文件守卫上限", 2, 0, 5, 1],
      ["fileRadius", "文件巡逻半径", 60, 32, 100, 2],
    ]],
    ["原地观察 · 实时", [
      ["lookTime", "巡逻停留 秒 ±20%", 2.4, 1, 6, 0.1],
      ["lookAngle", "左右各观察 °", 55, 0, 100, 5],
      ["postCycle", "固定岗扫视周期 秒", 5, 2, 12, 0.5],
      ["showDuty", "显示可见敌人岗位", false],
    ]],
    ["战术动作 · 翻滚与滑铲", [
      ["rollDistance", "翻滚距离", 58, 20, 100, 1],
      ["rollDuration", "翻滚时间 秒", .38, .2, .85, .01],
      ["rollEvade", "翻滚回避率 %", 85, 0, 100, 1],
      ["slideDistance", "滑铲距离", 58, 20, 100, 1],
      ["slideDuration", "滑铲时间 秒", .52, .25, 1, .01],
      ["slideEvade", "横向滑铲回避率 %", 75, 0, 100, 1],
      ["slideCone", "正反向无回避半角 °", 15, 0, 60, 1],
      ["slideSpread", "滑铲腰射散射倍率", 1.35, 1, 3, .05],
      ["dodgeCooldown", "动作结束后共享冷却 秒", 1.2, .1, 5, .1],
      ["slideFire", "允许滑铲射击", true],
      ["dodgeMeter", "显示回避冷却", true],
    ]],
    ["玩家武器 · 下局生效", loadoutRows],
    ...weapons.map(weaponGroup),
    [villa ? "守卫基础属性" : "敌人与增援", [
      ["hp", "敌人生命值", 60, 10, 300, 1],
      ["sight", "巡逻视距", 170, 50, 600, 1],
      ["damage", "基础伤害", 14, 1, 100, 1],
      ["rate", "射速 · 发/秒", 2, 0.5, 10, 0.1],
      ["spread", "基础散射 °", 6.5, 0, 45, 0.5],
      ["limit", "普通敌人上限", 8, 0, 50, 1],
      ["interval", "普通增援间隔 · 秒", 4, 0.5, 30, 0.5],
    ]],
    ["战场缴获 · E 键", [
      ["lootTap", "短按上限 · 秒", .25, .1, .45, .05],
      ["lootHold", "完成换枪 · 秒", 1, .5, 3, .05],
    ]],
    ["武器配件 · 装备效果", [
      ["compensatorReduction", "补偿器 · 连射散布增幅降低 %", 35, 0, 90, 5],
      ["quickMagReduction", "快速弹匣 · 换弹时间缩短 %", 25, 0, 75, 5],
      ["laserReduction", "激光 · 腰射散射降低 %", 40, 0, 90, 5],
      ["quietRange", "消音 · 传播半径降低 %", 60, 0, 95, 5],
      ["quietAlert", "消音 · 开枪警戒降低 %", 70, 0, 100, 5],
      ["quietAudio", "消音 · 枪声音量降低 %", 45, 0, 90, 5],
      ["smgMag", "主武器扩容 · 发", 15, 1, 30, 1],
      ["pistolMag", "手枪扩容 · 发", 5, 1, 15, 1],
      ["gripSpread", "握把 · 腰射散射降低 %", 20, 0, 80, 5],
      ["gripDrift", "握把 · 弹道漂移降低 %", 35, 0, 90, 5],
      ["opticFocus", "红点 · 收束时间缩短 %", 30, 0, 80, 5],
    ]],
    ["最终围攻 · 集齐文件时生效", [
      ["easyExtract", "轻松撤离 · 到点自动登机", false],
      ["siegeLimit", "突围敌人上限", 12, 4, 30, 1],
      ["siegeInterval", "突围增援间隔 秒", 2, 0.5, 6, 0.1],
      ["defenseLimit", "呼叫后敌人上限", 16, 4, 30, 1],
      ["defenseInterval", "呼叫后增援间隔 秒", 1.5, 0.5, 6, 0.1],
      ["holdSeconds", "呼叫等待 秒", 15, 3, 45, 1],
      ["landingSeconds", "飞入降落 秒", 2, 1, 6, 0.5],
      ["escapeBuffer", "撤离额外余量 秒", 10, 0, 60, 5],
    ]],
    ["直升机 · 撤离掩护", [
      ["heliScale", "直升机倍率", 1.8, 1, 2.5, 0.1],
      ["gunnerEnabled", "舱门机枪手", true],
      ["gunnerStart", "进场至多少 % 开火", 55, 35, 100, 5],
      ["gunnerRange", "机枪射程", 260, 60, 500, 10],
      ["gunnerDamage", "单发伤害", 18, 1, 80, 1],
      ["gunnerBurst", "每轮发数", 3, 1, 8, 1],
      ["gunnerRate", "点射速度 · 发/秒", 8, 2, 15, 1],
      ["gunnerPause", "轮间停顿 · 秒", 0.8, 0.2, 3, 0.1],
      ["gunnerVolume", "机枪音量 %", 42, 0, 100, 1],
    ]],
    ["警戒等级 · 触发与消退", [
      ["alertEnabled", "启用警戒等级", true],
      ["alertStep", "每级所需警戒值", 25, 10, villa ? 25 : 33, 1],
      ...(villa ? [
        ["alertTransmit", "守卫向庄园报信 · 秒", 3, 1, 8, .5],
        ["alertVolley", "小队枪声合并窗口 · 秒", 3, 1, 8, .5],
      ] : []),
      ["alertGun", villa ? "每轮交火" : "每次开枪", 3, 0, 25, 1],
      ["alertBlast", "每次爆炸", 15, 0, 100, 1],
      ["alertFile", "每份文件", 20, 0, 100, 1],
      ["alertSpot", villa ? "报信成功" : "被发现", 25, 0, 100, 1],
      ["alertContact", villa ? "报信后持续接敌 · 每秒" : "持续暴露 · 每秒", 3, 0, 15, 0.5],
      ["alertRearm", villa ? "脱离后再次报信间隔 · 秒" : "重新发现间隔 · 秒", 4, 0.5, 20, 0.5],
      ["alertDelay", "消退前等待 · 秒", 8, 0, 30, 0.5],
      ["alertDecay", "每秒消退", 2, 0, 20, 0.5],
    ]],
    ["警戒等级 · 每级效果", [
      ["alertExtra", "敌人上限增加", 1, 0, 5, 1],
      ["alertFaster", "增援间隔缩短 %", 12.5, 0, 25, 0.5],
      ["alertSearch", "搜索延长 · 秒", 1, 0, 5, 0.5],
    ]],
    ["兵种权重 · 新生成时生效", [
      ["regularWeight", "普通兵", 55, 0, 100, 1],
      ["assaultWeight", "突击兵", 25, 0, 100, 1],
      ["heavyWeight", "重装兵", 12, 0, 100, 1],
      ["sniperWeight", "狙击兵", 8, 0, 100, 1],
    ]],
    ...[
      ["assault", "突击兵", 75, 145, 65, 150, 145, 45],
      ["heavy", "重装兵", 200, 65, 125, 80, 110, 95],
      ["sniper", "狙击兵", 85, 85, 200, 30, 20, 0],
    ].map(([role, name, hp, speed, damage, rate, spread, distance]) => [name + " · 相对基础值", [
      [role + "Hp", "生命值 %", hp, 25, 400, 5],
      [role + "Speed", "移动速度 %", speed, 25, 200, 5],
      [role + "Damage", "单发伤害 %", damage, 10, 300, 5],
      [role + "Rate", "射速 %", rate, 10, 250, 5],
      [role + "Spread", "散射 %", spread, 0, 300, 5],
      distance ? [role + "Distance", "停止推进距离", distance, 20, 220, 5]
        : ["sniperAim", "每枪瞄准 · 秒", 1, 0.2, 3, 0.05],
    ]]),
    ["地图补给与情报", [
      ["useRange", "交互距离", 26, 12, 36, 1],
      ["depotAmmo", "武器库弹药箱上限", 3, 0, 4, 1],
      ["depotMed", "武器库可随机出现医疗箱", true],
      ["looseAmmo", "零散弹药箱上限", 2, 0, 10, 1],
      ["supplyChance", "击杀普通补给概率 %", 25, 0, 100, 1],
      ["supplyLimit", "击杀普通补给上限", 6, 0, 20, 1],
      ["refill9mm", "9mm 备弹补充", 45, 5, 120, 5],
      ["refill762", "7.62×39mm 备弹补充", 30, 5, 90, 5],
      ["looseMed", "零散医疗箱上限", 2, 0, 10, 1],
      ["boxHeal", "医疗箱恢复生命", 40, 5, 100, 5],
      ["terminals", "情报终端数量", 2, 0, 6, 1],
      ["intelTime", "情报持续 · 秒", 45, 5, 180, 5],
      ["intelRadius", "文件搜索半径", 100, 40, 200, 5],
    ]],
    ["爆炸油桶", [
      ["barrels", "油桶数量", 10, 0, 20, 1],
      ["barrelRadius", "爆炸半径", 75, 20, 150, 5],
      ["barrelDamage", "爆炸中心伤害", 120, 10, 300, 5],
    ]],
    ["投掷物 · 下局生效", throwRows],
    ["战术道具", [
      ["throwRange", "投掷距离上限", 180, 30, 320, 5],
      ["fragCount", "手榴弹数量", 2, 0, 9, 1],
      ["fragDamage", "爆炸中心伤害", 100, 10, 300, 5],
      ["fragRadius", "手榴弹伤害半径", 60, 10, 140, 5],
      ["fragFuse", "松开握片至爆炸 · 秒", 3, 0.2, 5, 0.1],
      ["smokeCount", "烟雾弹数量", 2, 0, 9, 1],
      ["smokeRadius", "烟雾半径", 55, 15, 140, 5],
      ["smokeTime", "烟雾持续 · 秒", 12, 2, 30, 0.5],
      ["flashCount", "震撼弹数量", 2, 0, 9, 1],
      ["flashRadius", "震撼弹效果半径", 85, 15, 180, 5],
      ["flashPlayerTime", "玩家视听恢复 · 秒", 2, 0.2, 5, 0.1],
      ["flashAiTime", "敌军与队友失能 · 秒", 3, 0.2, 8, 0.1],
      ["flashBrightness", "震撼白屏强度 %", 100, 0, 100, 5],
      ["flashRingVolume", "震撼耳鸣音量 %", 35, 0, 100, 5],
      ["medCount", "医疗包数量", 2, 0, 9, 1],
      ["medHeal", "医疗包恢复量", 40, 5, 100, 5],
      ["medTime", "治疗时间 · 秒", 2, 0.5, 8, 0.1],
    ]],
    ["玩家移动", [
      ["aimMode", "瞄准操作模式", "单击切换", ["单击切换", "按住瞄准"]],
      ["aimSpeed", "举枪移动速度", 8, 0, 30, 1],
    ]],
    ["声音感知与提示", [
      ["hearingCues", "敌人声音指示", true],
      ["selfFootRing", "自身脚步扩散圆圈", false],
      ["noiseMeter", "显示自身噪声条", true],
      ["hideVisibleFeet", "隐藏可见敌人的脚步", true],
      ["footRange", "敌人脚步感知距离", 150, 10, 600, 5],
      ["gunRange", "敌人枪声感知距离", 420, 10, 800, 5],
      ["callRange", "敌人呼叫感知距离", 320, 10, 800, 5],
      ["blastRange", "爆炸感知距离", 520, 10, 1000, 5],
      ["cueRadius", "指示环半径", 42, 20, 90, 1],
      ["cueArc", "弧线角度 °", 35, 10, 90, 1],
      ["cueLife", "持续时间 · 秒", 0.8, 0.2, 3, 0.1],
    ]],
    ["脚步音效", [
      ["playerStepVolume", "玩家脚步音量 %", 55, 0, 100, 1],
      ["enemyStepVolume", "敌人脚步音量 %", 45, 0, 100, 1],
      ["runStepGain", "奔跑音量倍率 %", 155, 0, 250, 5],
      ["aimStepGain", "举枪移动音量倍率 %", 35, 0, 100, 5],
      ["waterTake", "踩水素材", "新版", ["新版", "原版"]],
      ["waterStepGain", "踩水音量倍率 %", 120, 0, 250, 5],
      ["enemyStepRange", "敌人脚步可听距离", 150, 10, 600, 5],
      ["blockedStepGain", "障碍物后音量保留 %", 35, 0, 100, 5],
      ["stepPitch", "随机音调变化 ±%", 5, 0, 15, 1],
      ["indoorSteps", "室内使用干燥脚步声", true],
    ]],
    ["投掷与武器反馈音效", [
      ["pinVolume", "手雷拉环音量 %", 70, 0, 100, 1],
      ["grenadeVolume", "手雷爆炸音量 %", 75, 0, 100, 1],
      ["emptyVolume", "空仓挂机音量 %", 55, 0, 100, 1],
      ["metalVolume", "金属命中音量 %", 45, 0, 100, 1],
    ]],
    ["战斗与动作音效", [
      ["flybyVolume", "子弹擦耳音量 %", 55, 0, 100, 1],
      ["bodyHitVolume", "人体中弹音量 %", 55, 0, 100, 1],
      ["woodHitVolume", "木材命中音量 %", 55, 0, 100, 1],
      ["snowHitVolume", "积雪命中音量 %", 45, 0, 100, 1],
      ["bodyFallVolume", "人物倒地音量 %", 60, 0, 100, 1],
      ["rollVolume", "战术翻滚音量 %", 55, 0, 100, 1],
      ["slideVolume", "普通滑铲音量 %", 55, 0, 100, 1],
      ["snowSlideVolume", "雪地滑铲音量 %", 55, 0, 100, 1],
      ["kickVolume", "正面踹击音量 %", 70, 0, 100, 1],
      ["bounceVolume", "手雷弹跳音量 %", 60, 0, 100, 1],
      ["smokeHissVolume", "烟雾弹喷射音量 %", 35, 0, 100, 1],
      ["medkitVolume", "使用医疗包音量 %", 55, 0, 100, 1],
    ]],
    ["人物语音", [
      ["voicesEnabled", "启用人物语音", true],
      ["voiceVolume", "语音总音量 %", 100, 0, 150, 5],
      ["ravenVolume", "Pointer 音量 %", 100, 0, 150, 5],
      ["soldierVolume", "敌人士兵音量 %", 85, 0, 150, 5],
      ["commandVolume", "OOM 指挥部音量 %", 95, 0, 150, 5],
      ["pilotVolume", "飞行员音量 %", 100, 0, 150, 5],
      ["voiceDuck", "通讯时环境音保留 %", 65, 0, 100, 5],
      ["voiceHealth", "受伤语音血量阈值 %", 50, 0, 100, 5],
      ["voiceHitDelay", "受伤语音冷却 秒", 20, 0, 60, 1],
      ["voiceRange", "敌人语音可听距离", 320, 20, 800, 10],
      ["voiceInvestigate", "调查喊话概率 %", 30, 0, 100, 5],
      ["voiceReload", "换弹喊话概率 %", 35, 0, 100, 5],
      ["voiceGrenade", "手雷警告概率 %", 85, 0, 100, 5],
      ["voiceEnemyDelay", "单人喊话冷却 秒", 12, 0, 60, 1],
      ["voiceGlobalDelay", "敌军喊话间隔 秒", 3, 0, 15, .5],
    ]],
    ["载具与天气音效", [
      ["windVolume", "风声音量 %", 42, 0, 100, 1],
      ["transportVolume", "运输机音量 %", 55, 0, 100, 1],
      ["chopperVolume", "直升机音量 %", 48, 0, 100, 1],
      ["rainVolume", "雨声音量 %", 45, 0, 100, 1],
      ["thunderVolume", "雷声音量 %", 65, 0, 100, 1],
      ["thunderMin", "最短雷声延迟 秒", .3, 0, 4, .1],
      ["thunderMax", "最长雷声延迟 秒", 1.5, 0, 6, .1],
    ]],
    ["音频调试", [
      ["pistolVolume", "手枪音量 %", 85, 0, 100, 1],
      ["smgVolume", "MP5 音量 %", 70, 0, 100, 1],
      ["akmVolume", "AKM 音量 %", 70, 0, 100, 1],
      ["enemyVolume", "敌人枪声音量 %", 60, 0, 100, 1],
      ["shellVolume", "弹壳音量 %", 20, 0, 100, 1],
      ["pistolReloadVolume", "手枪换弹音量 %", 60, 0, 100, 1],
      ["smgReloadVolume", "MP5 换弹音量 %", 50, 0, 100, 1],
      ["akmReloadVolume", "AKM 换弹音量 %", 50, 0, 100, 1],
      // The old fireOffsetMs setting compensated for the lead-in of fire.mp3.
      ["shotOffsetMs", "枪声起始偏移 · ms", 0, 0, 250, 1],
    ]],
  ];
  const rows = groups.flatMap(group => group[1]);
  const defaults = list => Object.fromEntries(list.map(([name,, value]) => [name, value]));
  const patrolDefaults = defaults(rows);
  let settings = { ...patrolDefaults };

  // Preserve explicit F2 overrides when switching from patrol to combat.
  function combatSettings() {
    const result = { ...settings };
    const combat = { near: 210, sight: 260, detectNear: .35, detectFar: 1.65, observeTurn: 150,
      edgeGain: 55, stillGain: 75, sneakGain: 60, readyTime: .35 };
    for (const [name, value] of Object.entries(combat)) {
      if (settings[name] === patrolDefaults[name]) result[name] = value;
    }
    return result;
  }
  let opened = false;
  let resumePending = false;
  let start = 0, frames = 0, fps = 0;

  function normalize(values) {
    const result = defaults(rows);
    for (const [name,, initial, min, max, step] of rows) {
      const value = values?.[name];
      if (name === "operatorStyle" && value === "美术贴图") {
        result[name] = "美术贴图 V1";
        continue;
      }
      if (typeof value !== typeof initial) continue;
      if (typeof value === "number") {
        if (!Number.isFinite(value)) continue;
        // Persist only the rate, retaining the exact reciprocal of a typed interval.
        if (weaponRates.has(name)) {
          result[name] = Math.max(min, Math.min(max, value));
          continue;
        }
        const n = min + Math.round((value - min) / step) * step;
        result[name] = Number(Math.max(min, Math.min(max, n)).toFixed(2));
      } else if (typeof value === "boolean" || min.includes(value)) result[name] = value;
    }
    if (result.throwA === result.throwB) result.throwB = result.throwA === "smoke" ? "frag" : "smoke";
    if (villa) {
      result.escortRun = Math.max(result.escortRun, result.vipRun + 10);
      result.villaPickup = Math.min(result.villaPickup, result.villaPickups);
      result.vipMax = Math.max(result.vipMin, result.vipMax);
      result.escortSpeed = Math.max(result.escortSpeed, result.vipSpeed + 4);
      result.guardMax = Math.max(result.guardMin, result.guardMax);
    }
    result.aiMax = Math.max(result.aiMin, result.aiMax);
    result.aiDelay = Math.max(result.aiReaction, result.aiDelay);
    result.detectFar = Math.max(result.detectNear, result.detectFar);
    result.airFirstMax = Math.max(result.airFirstMin, result.airFirstMax);
    result.airMax = Math.max(result.airMin, result.airMax);
    result.thunderMax = Math.max(result.thunderMin, result.thunderMax);
    result.boltMax = Math.max(result.boltMin, result.boltMax);
    result.far = Math.max(result.far, result.near, result.clear);
    return result;
  }

  try {
    if (window.localStorage) {
      const saved = JSON.parse(window.localStorage.getItem(key));
      // The former MP5 refill setting now applies to the shared 9mm pool.
      if (saved?.smgRefill !== undefined && saved.refill9mm === undefined) saved.refill9mm = saved.smgRefill;
      // F2 persisted the entire profile, including unchanged defaults.
      if (saved?.ratio && saved.sight !== undefined && !saved.patrolVision) {
        const previous = { near: 210, sight: villa ? 260 : 210, observeTurn: villa ? 150 : 85,
          sneakGain: villa ? 60 : 40 };
        if (villa) Object.assign(previous, { detectNear: .35, detectFar: 1.65 });
        // The former port default of 85 rounded to 90 on the F2 slider.
        else if (saved.observeTurn === 90) previous.observeTurn = 90;
        if (saved.ratio === "4:3") previous.width = 480;
        for (const [name, value] of Object.entries(previous)) {
          if (saved[name] === value) saved[name] = patrolDefaults[name];
        }
      }
      settings = normalize(saved);
      // Old profiles saved the landing delay even if the user never changed it.
      if (saved?.fragFuse === 1.2 && !saved.fuseFromRelease) settings.fragFuse = 3;
      if (saved?.smokeTime === 8 && saved.rescueSmoke === undefined) settings.smokeTime = 12;
    }
  } catch {
    // Corrupt or inaccessible settings must not prevent a round from loading.
  }

  function update(patch, change) {
    const previous = settings;
    // Picking the other slot's item swaps the pair in a single edit.
    if (patch.throwA === settings.throwB && patch.throwB === undefined) patch = { ...patch, throwB: settings.throwA };
    if (patch.throwB === settings.throwA && patch.throwA === undefined) patch = { ...patch, throwA: settings.throwB };
    settings = normalize({ ...settings, ...patch });
    if (settings.fps !== previous.fps || settings.maxFps !== previous.maxFps) start = frames = fps = 0;
    change(settings, previous);
    return previous;
  }

  function dimensions() {
    const [x, y] = settings.ratio.split(":").map(Number);
    return [settings.width, Math.round(settings.width * y / x)];
  }

  function mount(pause, change, latency, createPortrait, maps) {
    const host = document.querySelector(".preview .layout");
    const toggle = document.querySelector("#debug-toggle");
    if (!host || !toggle) return;
    const panel = document.createElement("aside");
    panel.id = "port-debug";
    panel.className = "card";
    panel.hidden = true;
    panel.innerHTML = `<div class="debug-title">调试参数 <span>暂停中</span></div>
      <div class="debug-scroll"></div>
      <div class="debug-foot"><output aria-live="polite"></output>
      <button type="button" data-save>保存配置</button><button type="button" data-reset>全部恢复默认</button></div>`;
    host.append(panel);
    const scroll = panel.querySelector(".debug-scroll");
    const message = panel.querySelector("output");
    const gearHint = maps.deployed ? "当前任务使用战前整备配置，武器、配件和投掷物请在整备页面调整。" : "";
    const controls = new Map();
    const intervals = new Map();

    function sync() {
      for (const [name, elements] of controls) {
        for (const el of elements) {
          if (el.type === "checkbox") el.checked = settings[name];
          else if (weaponRates.has(name)) el.value = Number(settings[name].toFixed(3));
          else el.value = settings[name];
          if (name === "circleRadius") el.disabled = !settings.circle;
        }
      }
      for (const [name, input] of intervals) {
        input.value = Number((1000 / settings[name]).toFixed(1));
      }
      const [w, h] = dimensions();
      document.body.style.setProperty("--port-ratio", w / h);
      document.querySelector("#status-ui").height = 2 * (settings.noiseMeter ? 208 : 188);
      document.querySelector("#aim-mode-help").textContent =
        settings.aimMode === "单击切换" ? "单击瞄准，再次单击取消" : "按住瞄准，松开取消";
      document.querySelector("#port-size").textContent = settings.ratio + " · " + w + " × " + h;
    }

    function apply(patch) {
      const previous = update(patch, change);
      sync();
      if (throwRows.some(([name]) => previous[name] !== settings[name])) {
        message.textContent = gearHint || "投掷物下局生效 · 选择相同类型会互换槽位";
        return;
      }
      if (loadoutRows.some(([name]) => previous[name] !== settings[name])) {
        message.textContent = gearHint || "武器和配件下局生效 · 可保存配置后刷新";
        return;
      }
      if (villa && vipSetup.some(([name]) => previous[name] !== settings[name])) {
        if (draft) draft = maps.generate(draft.seed);
        display();
        message.textContent = "在全地图预览中重置本局 VIP 队伍，或下局生效";
        return;
      }
      if (villa && guardRows.some(([name]) => previous[name] !== settings[name])) {
        if (draft) draft = maps.generate(draft.seed);
        display();
        message.textContent = "守卫部署已调整 · 全地图预览中可重新部署";
        return;
      }
      if (villa && draft && previous.weather !== settings.weather) draft.snow = ["小雪", "大雪"].includes(settings.weather);
      if (villa && overview.open && [...summitRows, ...guardView, ...vipView, ["airfieldRadius"], ["weather"]].some(([name]) => previous[name] !== settings[name])) display();
      if (generation.some(([name]) => previous[name] !== settings[name])) {
        draft = null;
        if (overview.open) generate();
      }
      if ([...generation, ...taskRows].some(([name]) => previous[name] !== settings[name])) {
        message.textContent = draft ? "预览已更新 · 本局不变" : "生成参数下局生效 · 可重新生成预览";
        return;
      }
      message.textContent = settings.far !== patch.far && (patch.far !== undefined || previous.far !== settings.far)
        ? "探索距离须覆盖清晰视野" : "已应用 · 保存后下次沿用";
    }

    const portrait = document.createElement("details");
    portrait.innerHTML = "<summary>人物预览 · Pointer</summary>";
    scroll.append(portrait);
    const surface = document.createElement("canvas");
    surface.id = "port-portrait";
    surface.hidden = true;
    document.getElementById("game-wrap").append(surface);
    const showPortrait = createPortrait(portrait, surface);
    const overview = document.createElement("details");
    overview.innerHTML = `<summary>全地图预览</summary>
      <div class="portrait-row"><strong data-info></strong><output data-seed></output></div>
      <div class="portrait-row"><button data-current>查看本局</button><button data-generate>重新生成</button></div>
      <div class="portrait-row">撤离路线<select aria-label="撤离路线" data-route></select></div>
      <div class="portrait-row"><button data-start>用此图开局（重置本局）</button></div>
      <div class="portrait-hint">2000 × 2000 · H 停机坪 · 数字为任务点<br>青色铁丝网 · 绿色灌木 · 橙棕木箱<br>红色路障 · 橙色移动军官不绘制固定路线<br>选择单个文件查看备用路线（蓝色虚线）。<br>展开下方港区地图调整参数，种子为 0 时每次随机。</div>`;
    scroll.append(overview);
    const find = selector => overview.querySelector(selector);
    const map = document.createElement("canvas");
    map.width = map.height = 2000;
    map.id = "port-map";
    map.hidden = true;
    surface.after(map);
    const route = find("[data-route]");
    route.add(new Option("全部文件", "all"));
    route.add(new Option("隐藏路线", "none"));
    if (villa) {
      route.parentElement.hidden = true;
      route.parentElement.style.display = "none";
      find(".portrait-hint").innerHTML = "2000 × 2000 · 01 Pointer · 02 Stack · 03 Heap<br>绿色 R 机场 · 蓝色 G1 桥北 · 金色 S1 雪橇坡口<br>重新生成后，绿线和蓝线分别标出两条进场路线<br>查看本局时，从当前位置导航至可用撤离点<br>V 逃离候选点 · ◇ 围墙缺口 · 方框为初始岗位<br>箭头为朝向，虚线为巡逻路线。";
      const deploy = document.createElement("button");
      deploy.textContent = "重新部署本局守卫";
      deploy.onclick = () => {
        maps.redeploy();
        draft = null;
        display();
        const total = window.villaGuards.requested(settings);
        const count = maps.enemies().filter(e => !e.party).length;
        message.textContent = count < total ? "已部署 " + count + "/" + total + " 人 · 其余岗位无安全位置" :
          "已重新部署 " + count + " 名守卫";
      };
      const status = document.createElement("div");
      status.className = "portrait-hint";
      status.dataset.vip = "";
      const reset = document.createElement("button");
      reset.textContent = "重置本局 VIP 队伍";
      reset.onclick = () => {
        maps.resetVip();
        draft = null;
        display();
        message.textContent = "VIP 队伍已重置 · 其他守卫不变";
      };
      const pickup = document.createElement("div");
      pickup.className = "portrait-hint";
      pickup.dataset.pickup = "";
      reset.dataset.resetVip = "";
      overview.append(status, pickup, reset, deploy);
    }
    let draft = null;
    function display() {
      map.hidden = !opened || !overview.open;
      if (map.hidden) return;
      const data = draft ?? maps.current();
      const blocks = data.covers.filter(b => b.roadblock).length;
      find("[data-info]").textContent = (draft ? "预览" : "本局") + " · " + (data.layout ?? "旧堆场") + " · " + (villa ? data.buildings.length + " 栋建筑" : blocks + " 路障");
      find("[data-seed]").textContent = data.seed ? "#" + data.seed : "";
      find("[data-start]").disabled = !draft;
      find("[data-generate]").disabled = !villa && !settings.districts;
      if (villa) {
        const c = map.getContext("2d");
        window.villaArt.overview(c, data, true, settings);
        const live = draft ? null : maps.enemies();
        const reserves=live?.filter(e=>e.duty.kind==="reserve").length??0;
        find("[data-info]").textContent += " · 守卫 " + (live ? live.filter(e => !e.party && e.duty.kind!=="reserve").length + "/" : "") + data.guards.length +
          (reserves ? " · 增援 "+reserves : "");
        window.villaAirfield.preview(c, data, settings);
        window.villaGuards.draw(c, data, live, settings);
        const team = draft ? null : maps.team();
        window.villaVip.draw(c, data, live, settings, team);
        const ex = draft ? null : maps.pickup();
        const chosen = ex && ex.phase !== "return" ? ex : null;
        window.villaVip.drawPickup(c, data, settings, draft ? null : maps.position(), chosen);
        c.save();
        c.textAlign="center";c.textBaseline="middle";c.font="bold 29px sans-serif";
        const car=data.escapeCar;
        for(const [p,title] of [[data.pass,data.pass.destroyed?"公路已断":"公路桥"],[data.sled,ex?.sled?"S1 雪橇坡口":"雪橇坡口"],
          [{x:car.x+car.w/2,y:car.y+car.h/2},"逃生车"]]) {
          c.fillStyle="#0f2533ef";c.fillRect(p.x-80,p.y-76,160,40);
          c.fillStyle="#ffd485";c.fillText(title,p.x,p.y-55);
        }
        c.restore();
        const phase = !team ? "预览" : team.phase === "escaped" ? "VIP 已逃离" :
          !ex ? team.vip.hp<=0 ? "暂无撤离路线" : maps.airfield()?.status() || "等待刺杀" :
          ex.sled ? (ex.active?"按 E 展开雪橇":"雪橇撤离") : !ex.active ? "已登乘" : ex.phase === "return" ? "等待呼叫" :
          ex.phase === "orbit" ? "等待清场" : ex.phase === "hold" ? "抵达倒计时 " + (ex.holdSeconds - ex.held).toFixed(1) + " 秒" :
          ex.phase === "approach" ? "进场中" : "等待登乘";
        const units = live ?? data.guards.map(d => ({...d.home,duty:d,hp:1}));
        const sites = (chosen ? [chosen] : [data.pickup,data.roadPickup]).map(p => {
          if (p.sled) return "坡口 "+p.id+" ("+p.x+", "+p.y+")";
          const name = (p.road ? "桥北 " : "机场 ") + p.id;
          if (p.road ? data.pass.destroyed : data.helicopter.destroyed) return name+" 已毁";
          const zone = window.villaAirfield.control(p,units,settings.airfieldRadius);
          return name+" ("+p.x+", "+p.y+") · 待清除 "+(zone.guards+zone.others)+" 人";
        });
        find("[data-pickup]").textContent = (data.vipPlan ? phase : "训练")+" ｜ "+sites.join(" ｜ ");
        find("[data-reset-vip]").disabled = maps.finished();
        const count = team ? team.escorts.filter(e => e.hp > 0).length : data.vipPlan?.members.length - 1;
        const activity = !team ? "主楼办公" : team.vip.hp <= 0 ? "已倒地" :
          team.route || team.phase==="gather" || (team.security>=2 && team.phase==="routine") ? window.villaVip.status(team) :
          team.phase === "alarm" ? "撤退准备 " + team.phaseTime.toFixed(1) + " 秒" :
          team.phase === "observe" ? "警觉 " + Math.round(team.vip.recognition * 100) + "%" : team.wait > 0 ?
          team.plan.stops[team.index].name + " · 剩余 " + Math.ceil(team.wait) + " 秒" :
          "前往 " + team.plan.stops[(team.index + 1) % team.plan.stops.length].name;
        find("[data-vip]").textContent = data.vipPlan ? "VIP · " + activity + " ｜ 保镖 " + count + " 人" : "VIP 未部署";
        return;
      }
      while (route.length < data.safes.length + 2) route.add(new Option("文件 " + (route.length - 1), route.length - 2));
      window.portDistrictArt.overview(map.getContext("2d"), data, route.value);
    }
    function generate() {
      draft = villa || settings.districts ? maps.generate(settings.mapSeed || 1 + Math.floor(Math.random() * 999999)) : null;
      display();
    }
    find("[data-current]").onclick = () => { draft = null; display(); };
    find("[data-generate]").onclick = generate;
    find("[data-start]").onclick = () => {
      if (!draft) return;
      maps.start(draft);
      draft = null;
      display();
      message.textContent = "新地图已载入 · 关闭 F2 后点击画面";
    };
    route.onchange = display;
    overview.ontoggle = () => {
      if (overview.open) portrait.open = false;
      display();
    };
    portrait.ontoggle = () => {
      if (portrait.open) overview.open = false;
      showPortrait(opened && portrait.open);
    };

    let refreshLatency;
    for (const [title, list] of groups) {
      if (villa && !weaponRates.has(list[0][0]) && !entryGroups.some(([,rows]) => list === rows) && !summitGroups.some(([,rows]) => list === rows) && !["reviveLimit", "allyKits", "withdrawStep", "dodgeFrag", "enemyAmmo", "squads", "useCover", "hearing", "listenTime", "gradualSight",
        "screenOnly", "lookTime", "rollDistance", "primaryWeapon", "lootTap", "compensatorReduction", "hp", "alertEnabled", "alertExtra", "sniperHp", "hearingCues", "treeDensity", "weather", "lowProtection", "operatorStyle",
        "groundWear", "districtLabel", "fog", "softVision", "heliScale", "throwA", "throwRange", "aimMode",
        "playerStepVolume", "pinVolume", "flybyVolume", "voicesEnabled", "windVolume", "pistolVolume"].includes(list[0][0])) continue;
      const section = document.createElement("details");
      section.open = title === "画面与辅助线";
      const prepared = gearHint && (list === loadoutRows || list === throwRows);
      section.innerHTML = "<summary>" + (prepared ? title.replace("下局生效", "战前整备优先") : title) + "</summary>";
      if (prepared) {
        const hint = document.createElement("p");
        hint.textContent = gearHint;
        section.append(hint);
      }
      (list === guardView || list === vipView ? overview : scroll).append(section);
      for (const [name, label, initial, min, max, step] of list) {
        if (villa && ["lookTime", "limit", "interval", "alertExtra", "alertFaster", "alertFile", "alertServer", "heavyMag", "assaultMag", "trackAlpha", "trackDensity", "groundWear", "lanePaint", "debris"].includes(name)) continue;
        const row = document.createElement("div");
        row.className = "debug-row";
        const numeric = typeof initial === "number";
        const id = "port-" + name;
        row.innerHTML = '<label for="' + id + '">' + label + '</label>';
        if (numeric) {
          for (const type of ["number", "range"]) {
            if (name === "mapSeed" && type === "range") continue;
            const el = document.createElement("input");
            Object.assign(el, { type, min, max, step });
            if (type === "number") {
              el.id = id;
              if (weaponRates.has(name)) el.step = "any";
            }
            el.setAttribute("aria-label", label);
            row.append(el);
            el.addEventListener(type === "range" ? "input" : "change", () => {
              if (el.value === "") sync();
              else apply({ [name]: el.valueAsNumber });
            });
            if (type === "number") el.addEventListener("keydown", ev => {
              if (ev.code === "Enter") el.blur();
            });
          }
        } else if (typeof initial === "boolean") {
          const el = document.createElement("input");
          Object.assign(el, { type: "checkbox", id });
          row.append(el);
          el.onchange = () => apply({ [name]: el.checked });
        } else {
          const el = document.createElement("select");
          el.id = id;
          if (name === "summitPreview") {
            row.style.gridTemplateColumns = "1fr";
            row.querySelector("label").hidden = true;
          }
          if (list === loadoutRows || list === throwRows) row.style.gridTemplateColumns = "1fr 106px";
          for (const choice of min) {
            const item = list === throwRows ? throwables[choice] : list === loadoutRows && parts[choice];
            el.add(new Option(item ? item.name : choice, choice));
          }
          row.append(el);
          el.onchange = () => apply({ [name]: el.value });
        }
        controls.set(name, row.querySelectorAll("input,select"));
        section.append(row);
        if (weaponRates.has(name)) {
          const interval = document.createElement("div");
          interval.className = "debug-row";
          interval.innerHTML = '<label for="' + id + '-ms">开火间隔 · ms</label><input type="number" step="any">';
          const input = interval.querySelector("input");
          Object.assign(input, { id: id + "-ms", min: +(1000 / max).toFixed(1), max: 1000 / min });
          input.onchange = () => {
            if (input.valueAsNumber > 0) apply({ [name]: 1000 / input.valueAsNumber });
            else sync();
          };
          input.onkeydown = ev => { if (ev.code === "Enter") input.blur(); };
          intervals.set(name, input);
          section.append(interval);
        }
      }
      if (list === jumpRows || list[0][0] === "airPlaneScale") {
        const buttons = document.createElement("div");
        buttons.className = "portrait-row";
        buttons.innerHTML = "<button>单独回放运输机</button><button>停止回放</button>";
        if (list === jumpRows) buttons.firstChild.textContent = "单独回放三人伞降";
        buttons.firstChild.onclick = () => {
          portrait.open = overview.open = false;
          maps.replay(true);
          message.textContent = villa ? "独立回放 · 按本局落点预览，不改变进度" : "独立回放 · 本局暂停，不投放物资";
        };
        buttons.lastChild.onclick = () => maps.replay(false);
        section.append(buttons);
      }
      if (list.some(([name]) => name === "shotOffsetMs")) {
        const stats = document.createElement("div");
        stats.innerHTML = '<div class="debug-row">音频基础延迟<output></output></div>' +
          '<div class="debug-row">设备输出延迟<output></output></div>';
        section.append(stats);
        const [base, output] = stats.querySelectorAll("output");
        refreshLatency = () => {
          const info = latency?.();
          const format = seconds => {
            if (!Number.isFinite(seconds)) return "不支持";
            if (info.state !== "running") return "待激活";
            return (seconds * 1000).toFixed(1) + " ms";
          };
          base.value = format(info?.base);
          output.value = format(info?.output);
        };
        section.ontoggle = refreshLatency;
      }
      if (list[0][0] === "voicesEnabled") {
        for (const [id, [label]] of Object.entries(window.portVoiceLines ?? {})) {
          const button = document.createElement("button");
          button.textContent = "试听 " + id + " " + label;
          button.onclick = async () => {
            const ok = await maps.voices?.listen(id);
            message.textContent = ok ? "正在试听 · " + label : "请检查语音开关、音量和素材";
          };
          section.append(button);
        }
      }
      const steps = list[0][0] === "playerStepVolume";
      const combatSounds = list[0][0] === "flybyVolume";
      const effects = combatSounds || list[0][0] === "pinVolume";
      if (steps || effects || list[0][0] === "windVolume") {
        const listen = steps ? maps.listenStep : effects ? maps.listenEffect : maps.listen;
        const previews = steps ? { concreteStep: "水泥地", waterStep: "踩水" } :
          combatSounds ? Object.fromEntries(list.map(([key, label]) =>
            [key.replace(/Volume$/, ""), label.replace("音量 %", "")])) :
          effects ? { pin: "拉环", grenade: "爆炸", empty: "空仓", metal: "金属命中" } :
          { wind: "风声", transport: "运输机", chopper: "直升机", rain: "雨声",
          thunder1: "雷声 1", thunder2: "雷声 2", thunder3: "雷声 3" };
        for (const [name, label] of Object.entries(previews)) {
          const button = document.createElement("button");
          button.textContent = "试听 " + label;
          button.onclick = async () => {
            message.textContent = await listen?.(name, settings) ? "正在试听 · " + label : "音效不可用";
          };
          section.append(button);
        }
      }
      if (list[0][0] === "weather") {
        if (villa) {
          const preview = document.createElement("div");
          preview.className = "portrait-row";
          for (const [kind, label] of [[true, "回放开场运输机"], ["supply", "回放物资空投"], [false, "停止回放"]]) {
            const button = document.createElement("button");
            button.textContent = label;
            button.onclick = () => {
              portrait.open = overview.open = false;
              maps.replay(kind);
              message.textContent = kind ? "独立回放 · 不改变进度或发放物资" : "";
            };
            preview.append(button);
          }
          section.append(preview);
        }
        for (const [name, label] of [["strike", "立即触发闪电"], ["roll", "重新随机天气"]]) {
          const button = document.createElement("button");
          button.textContent = label;
          button.onclick = () => {
            if (!maps.weather) { message.textContent = "天气效果需要 WebGL"; return; }
            if (name === "roll") apply({ weather: "随机" });
            message.textContent = "当前天气 · " + maps.weather[name]();
            maps.redraw(name === "strike" ? 1000 * Math.max(.48, settings.boltTime) : 0);
          };
          section.append(button);
        }
      }
      const reset = document.createElement("button");
      reset.textContent = list === layerRows ? "恢复正常渲染" : "恢复本组默认值";
      reset.onclick = () => apply(defaults(list));
      section.append(reset);
    }
    panel.querySelector("[data-reset]").onclick = () => apply(defaults(rows));
    panel.querySelector("[data-save]").onclick = () => {
      try {
        const saved = villa ? { ...settings, ...defaults(layerRows) } : settings;
        window.localStorage.setItem(key, JSON.stringify({ ...saved, fuseFromRelease: true, patrolVision: true }));
        message.textContent = "已保存到当前浏览器";
      } catch {
        message.textContent = "浏览器禁止保存 · 本页仍有效";
      }
    };
    function show(open) {
      if (open) {
        pause();
        refreshLatency();
        resumePending = true;
      }
      if (!open) { maps.voices?.stopPreview(); maps.stopEffectPreview?.(); maps.replay(false); }
      opened = open;
      panel.hidden = !open;
      showPortrait(open && portrait.open);
      display();
      host.querySelector(".panel").hidden = open;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "关闭调试  F2" : "调试参数  F2";
    }
    toggle.onclick = () => show(!opened);
    window.addEventListener("keydown", ev => {
      if (ev.code !== "F2" && !(opened && ev.code === "Escape")) return;
      ev.preventDefault();
      if (!ev.repeat) show(!opened);
    });
    document.getElementById("game").addEventListener("mousedown", () => {
      if (opened) show(false);
    });
    sync();
    message.textContent = "实时预览 · 点击画面继续";
  }

  function draw(c, ts, player, state, covers, camX, camY, playerRadius, enemyRadius, stats) {
    const s = settings;
    if (!s.fps && !s.visionLines && !s.fireLines && !s.boxes) return;
    const [w, h] = dimensions();
    c.save();
    c.lineWidth = 0.85;
    const x = player.x - camX, y = player.y - camY;
    function ring(cx, cy, r, color) {
      c.strokeStyle = color;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.stroke();
    }
    if (s.boxes) {
      c.strokeStyle = "#ffffffbb";
      for (const b of covers) c.strokeRect(b.x - camX, b.y - camY, b.w, b.h);
      for (const e of state.enemies) ring(e.x - camX, e.y - camY, enemyRadius, "#ffffff");
      ring(x, y, playerRadius, "#ffffff");
    }
    if (s.visionLines) {
      ring(x, y, s.far, "#55afff");
      ring(x, y, s.clear, "#60ffad");
      c.strokeStyle = "#60ffad";
      c.beginPath();
      c.moveTo(x, y);
      for (const p of state.nearPts) c.lineTo(p.x - camX, p.y - camY);
      c.closePath();
      c.stroke();
    }
    if (s.fireLines) {
      const pad = s.screenOnly ? s.inset : 0;
      if (s.screenOnly) {
        c.strokeStyle = "#ffe16a";
        c.strokeRect(pad, pad, w - 2 * pad, h - 2 * pad);
      }
      c.beginPath();
      c.rect(pad, pad, w - 2 * pad, h - 2 * pad);
      c.clip();
      const radius = Math.min(s.range, combatSettings().sight, s.circle ? s.circleRadius : Infinity);
      ring(x, y, radius, "#ff6464");
      c.fillStyle = "#ff595910";
      c.fill();
    }
    c.restore();
    if (s.fps) {
      if (!start || ts - start > 1500) { start = ts; frames = 0; }
      else frames++;
      if (ts - start >= 500) {
        fps = Math.round(1000 * frames / (ts - start));
        start = ts;
        frames = 0;
      }
      c.save();
      c.fillStyle = "#081424cc";
      c.fillRect(6, 6, stats ? 344 : 51, 13);
      c.fillStyle = "#97f8cd";
      c.font = "bold 8px monospace";
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.fillText((fps || "…") + " FPS", 11, 13);
      if (stats) c.fillText(stats, 55, 13, 290);
      c.restore();
    }
  }

  return { consumeResume() { const pending = resumePending; resumePending = false; return pending; },
    get settings() { return settings; }, get opened() { return opened; },
    dimensions, update, mount, draw, combatSettings };
};
