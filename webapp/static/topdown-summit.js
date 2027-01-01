"use strict";

// Positive distances are on the plateau. Both physics and the GPU sample
// the same two-unit grid, including at the rounded joins between faces.
window.villaSummit = (() => {
  const N = 1000, SIZE = N * 2;
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const mix = (a, b, u) => a + (b - a) * u;
  function generator(seed) {
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  }
  function smoothMin(a, b, k) {
    const t = Math.max(k - Math.abs(a - b), 0);
    return Math.min(a, b) - t * t / (4 * k);
  }

  function create(seed, settings, points, roads, pass) {
    const rng = generator(seed ^ 0x683acd17);
    const margin = settings.summitMargin ?? 150;
    const amplitude = settings.summitRelief ?? 85;
    // Project the clearance disks onto each bank. Long sloping shoulders
    // allow the approach roads to terminate safely above the drop.
    const reserve = points.map(p => ({...p, r: 112}));
    for (const road of roads) {
      if (road.width <= 32) continue;
      for (const [x, y] of road.points) {
        reserve.push({x, y, r: road.width / 2 + 22});
      }
    }
    const profiles = [];
    for (let side = 0; side < 4; side++) {
      const profile = new Float32Array(N);
      const phase = Array.from({length: 7}, () => rng() * Math.PI * 2);
      const limits = reserve.map(p => {
        const along = side < 2 ? p.y : p.x;
        const across = side < 2 ? p.x : p.y;
        return [along, (side % 2 ? SIZE - across : across) - p.r - 12];
      });
      for (let i = 0; i < N; i++) {
        const t = 2 * i + 1;
        let v = 0;
        for (let j = 0; j < phase.length; j++) {
          v += Math.sin(t * (1 << j) / 86 + phase[j]) * .61 * Math.pow(.53, j);
        }
        let depth = margin + amplitude * v;
        for (const [at, cap] of limits) {
          depth = smoothMin(depth, cap + Math.max(0, Math.abs(at - t) - 120) * .53, 38);
        }
        profile[i] = Math.max(46, depth);
      }
      profiles.push(profile);
    }
    const [west, east, north, south] = profiles;
    const grid = new Float32Array(N * N);
    for (let y = 0, i = 0; y < N; y++) {
      const v = y * 2 + 1;
      for (let x = 0; x < N; x++, i++) {
        const u = x * 2 + 1;
        const dx = Math.min(u - west[y], SIZE - u - east[y]);
        const dy = Math.min(v - north[x], SIZE - v - south[x]);
        grid[i] = smoothMin(dx, dy, 245);
      }
    }
    // Rounded corners must never shave off part of a landing clearing.
    for (const {x,y,r} of reserve) {
      const pad = r+20;
      for (let j=Math.max(0,Math.floor((y-pad)/2)); j<N && j*2<y+pad; j++) {
        for (let i=Math.max(0,Math.floor((x-pad)/2)); i<N && i*2<x+pad; i++) {
          const disk = r - Math.hypot(i*2+1-x,j*2+1-y);
          if (disk >= -20 && grid[j*N+i] < disk+20)
            grid[j*N+i] = -smoothMin(-grid[j*N+i],-disk,20);
        }
      }
    }
    // Propagate the nearest edge through steep bends for even-width strata.
    for (const dir of [1,-1]) {
      for (let j = 0; j < grid.length; j++) {
        const i = dir === 1 ? j : grid.length - j - 1;
        const sign = grid[i] >= 0 ? 1 : -1;
        let d = Math.abs(grid[i]);
        if ((dir === 1 ? i % N : (i + 1) % N) !== 0) d = Math.min(d, Math.abs(grid[i-dir]) + 2);
        if (j >= N) d = Math.min(d, Math.abs(grid[i-dir*N]) + 2);
        grid[i] = sign * d;
      }
    }
    function distance(x, y) {
      const u = clamp((x-1)/2,0,N-1.001), v = clamp((y-1)/2,0,N-1.001);
      const i = (u|0) + N * (v|0), f = u % 1;
      return mix(mix(grid[i], grid[i+1], f), mix(grid[i+N], grid[i+N+1], f), v % 1);
    }
    function constrain(x, y, nx, ny, radius) {
      const steps = Math.max(1, Math.ceil(Math.hypot(nx-x,ny-y)/2));
      const dx = (nx-x)/steps, dy = (ny-y)/steps;
      for (let i=0; i<steps; i++) {
        let u=x+dx, v=y+dy;
        const d = distance(u,v);
        if (d < radius) {
          const a = distance(u+1,v)-distance(u-1,v);
          const b = distance(u,v+1)-distance(u,v-1);
          const k = Math.min(0, dx*a+dy*b) / Math.max(.001, a*a+b*b);
          u -= a*k;
          v -= b*k;
          if (distance(u,v) < radius) break;
        }
        x=u; y=v;
      }
      return {x,y};
    }
    return {grid, distance, constrain, pass};
  }

  function canvas(size) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = size;
    return tile;
  }

  // Periodic fractal texture. Independent channels provide cloud density,
  // folded rock strata and the roughness of the near rock faces.
  let noiseTile, noisePixels;
  function noise() {
    if (noiseTile) return noiseTile;
    const n = 512, rand = generator(531904);
    noiseTile = canvas(n);
    const c = noiseTile.getContext("2d"), pixels = c.createImageData(n,n);
    for (let channel = 0; channel < 3; channel++) {
      const out = new Float32Array(n*n);
      for (let cells = 4; cells <= 256; cells *= 2) {
        const values = Float32Array.from({length:cells*cells}, () => rand()-.5);
        const amplitude = 167 * Math.pow(4/cells, channel === 2 ? .38 : .71);
        for (let y=0, i=0; y<n; y++) {
          const v=y*cells/n, row=(v|0)*cells, next=(row+cells)%values.length;
          const fy=(v%1)**2*(3-2*(v%1));
          for (let x=0; x<n; x++,i++) {
            const u=x*cells/n, a=u|0, b=(a+1)%cells;
            const fx=(u%1)**2*(3-2*(u%1));
            const value=mix(mix(values[row+a],values[row+b],fx),mix(values[next+a],values[next+b],fx),fy);
            out[i]+=amplitude*(channel===1 ? Math.abs(value)*1.8-.34 : value);
          }
        }
      }
      for (let i=0; i<out.length; i++) {
        pixels.data[4*i+channel]=128+out[i];
        pixels.data[4*i+3]=255;
      }
    }
    noisePixels=pixels.data;
    c.putImageData(pixels,0,0);
    return noiseTile;
  }

  // A repeatable aerial plate, baked once. Bends meet at tile seams.
  let cityTile;
  function city() {
    if (cityTile) return cityTile;
    const n = 1024, rand = generator(71598);
    cityTile = canvas(n);
    const c = cityTile.getContext("2d");
    const fill = (color,x,y,w,h) => {
      c.fillStyle = color;
      c.fillRect(x,y,w,h);
    };
    function stroke(path, width, color) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke(path);
    }
    const tau = Math.PI*2/n;
    const river = y => 464 + 122*Math.sin(y*tau) + 47*Math.sin(3*y*tau+.7);
    const arterial = x => 550 + 135*Math.sin(x*tau+.8) - 36*Math.sin(3*x*tau);
    const water = new Path2D(), freeway = new Path2D();
    for (let i=-16; i<=n+16; i+=4) {
      water.lineTo(river(i),i);
      freeway.lineTo(i,arterial(i));
    }
    fill("#cac7b6",0,0,n,n);
    const xs=[0,103,229,321,440,553,680,816,938,n];
    const ys=[0,90,199,313,401,543,654,750,871,952,n];
    for (const [i,x] of xs.slice(1).entries()) {
      for (const [j,y] of ys.slice(1).entries()) {
        const u=xs[i]+4, v=ys[j]+4, w=x-u-4, h=y-v-4;
        const zone=rand();
        if (zone<.14) {
          fill("#365949",u,v,w,h);
          continue;
        }
        fill(zone>.78 ? "#767b78" : "#596362",u,v,w,h);
        const cols=zone>.78?2:4+Math.floor(rand()*3);
        const rows=zone>.78?3:4+Math.floor(rand()*3);
        for (let a=0; a<cols; a++) for (let b=0; b<rows; b++) {
          const px=u+w*a/cols, py=v+h*b/rows;
          const bw=(w/cols-4)*(.66+rand()*.34), bh=(h/rows-5)*(.7+rand()*.3);
          if (rand()<.08) continue;
          fill("#152633",px+4,py+6,bw,bh);
          fill(["#afa796","#909799","#b9c3c3","#a27e65","#dbd5c1"][Math.floor(rand()*5)],px,py,bw,bh);
        }
        if (w>96) fill("#c0beae",u+w*.5-2,v,4,h);
      }
    }
    stroke(water,84,"#485f51");
    stroke(water,64,"#abb39e");
    stroke(water,57,"#24536b");
    for (const y of [90,313,750,952]) {
      const x=river(y);
      fill("#293542",x-60,y-6,120,13);
      fill("#dfd8c2",x-60,y-4,120,8);
    }
    for (const [width,color] of [[27,"#3a4342"],[18,"#e2dec8"],[3,"#66706b"]]) {
      stroke(freeway,width,color);
    }
    // Break up broad roofs and parks without introducing street-level features.
    for (let i=0; i<22000; i++) {
      fill(rand()<.5?"#0617282e":"#f2ecd51c",rand()*n,rand()*n,2+rand()*5,2+rand()*5);
    }
    return cityTile;
  }

  function driftClock() {
    let last=0, travel=0;
    return (time,s) => {
      if (time<last) travel=0;
      if (!s.cloudFreeze) travel += Math.max(0,time-last)*s.cloudSpeed;
      last=time;
      return travel;
    };
  }

  const previews = ["正常渲染","仅显示城市远景","隐藏全部云层","显示完整岩壁"];

  function field(summit) {
    const tile=canvas(N), c=tile.getContext("2d"), img=c.createImageData(N,N);
    for (let i=0; i<summit.grid.length; i++) {
      const value=clamp(Math.round(32768+summit.grid[i]*64),0,65535);
      img.data[i*4]=value>>8;
      img.data[i*4+1]=value&255;
      img.data[i*4+3]=255;
    }
    c.putImageData(img,0,0);
    return tile;
  }

  const shader = `
    uniform sampler2D summitField;
    uniform sampler2D summitNoise;
    uniform sampler2D cityMap;
    uniform vec4 rock;
    uniform vec4 sea;       // cloud scale, drift, opening threshold, rock coverage
    uniform vec4 densities; // deep, middle, near, land haze
    uniform vec4 rates;     // city, deep, middle, near
    uniform vec4 cityGrade; // saturation, contrast, brightness, aerial haze
    uniform vec4 layers;    // preview, urban scale, blur, wall detail
    uniform float roadPan; // reveal the descent only after the round ends
    uniform vec3 passRoad;  // bridge centre and lane half-width
    uniform vec2 lip;       // haze reach, collision guide
    float bank(vec2 p) {
      return dot(texture2D(summitField,p/2000.).rg,vec2(1020.,3.984375))-512.;
    }
    vec3 hills(vec2 uv) { return texture2D(summitNoise,uv).rgb; }

    vec3 urban(vec2 screen) {
      vec3 haze = vec3(.49,.61,.71);
      if (layers.y<=0.) return haze;
      vec2 p = (screen-viewport*.5) + (camera+viewport*.5-1000.)*rates.x;
      vec2 uv = .5 + mat2(.935,.355,-.355,.935)*p/(780.*layers.y);
      vec2 r = vec2(layers.z/(780.*layers.y),0.);
      vec3 base = texture2D(cityMap,uv).rgb*.32;
      base += .17*(texture2D(cityMap,uv+r.xy).rgb+texture2D(cityMap,uv-r.xy).rgb
                  +texture2D(cityMap,uv+r.yx).rgb+texture2D(cityMap,uv-r.yx).rgb);
      float grey = dot(base,vec3(.213,.715,.072));
      base = mix(vec3(grey),base,cityGrade.x);
      base = ((base-.5)*cityGrade.y+.5)*cityGrade.z;
      return mix(base,haze,cityGrade.w);
    }

    vec3 wall(vec2 screen, vec2 p, float d, float depth) {
      vec2 normal = vec2(bank(p+vec2(2.,0.))-bank(p-vec2(2.,0.)),
                         bank(p+vec2(0.,2.))-bank(p-vec2(0.,2.)));
      normal /= max(.05,length(normal));
      // Upper rim follows the terrain; at full depth the strata scroll at 85%.
      vec2 faceUV = p+(screen-viewport*.5)*(.17647*depth);
      vec2 anchor = faceUV-normal*d*min(.84,.58*rock.w);
      vec3 cracks = hills(anchor/142.);
      vec3 chips = hills(faceUV/78.+hills(faceUV/310.).rg*.04);
      float strata = hills((anchor + 5.*cracks.rb)/43.).b;
      float bedding = fract(d*.072 + chips.r*1.1 + cracks.r*.38);
      float detail = smoothstep(.05,.31,abs(cracks.r-.49))*.28 + strata*.3 + cracks.b*.35
        + chips.b*.36 - .15*smoothstep(.78,1.,bedding);
      float face = dot(normal,vec2(.58,.49)) + .39*(cracks.g-.5);
      vec3 stone = mix(vec3(.115,.133,.152),vec3(.53,.49,.41),
                       clamp(.39+layers.w*(detail-.61)+.38*face,0.,1.));
      return stone*(1.-rock.z*(.21+.46*depth+.16*sin(14.*cracks.r+strata*3.)));
    }

    vec3 abyss(vec2 screen, vec2 p, float d) {
      float depth = clamp(-d/rock.x,0.,1.);
      vec2 margin = min(p,2000.-p);
      float span = min(rock.x,(min(margin.x,margin.y)-d)*.62);
      float foot = span*(.91+.09*(hills(p/295.).r-.5));
      bool cliff = -d<foot || layers.x>2.5;
      vec3 base = cliff ? wall(screen,p,d,depth) : urban(screen);
      if (layers.x>1.5 || dot(densities.xyz,vec3(1.))<.001) return base;

      vec2 farUV = (screen+camera*rates.y-sea.y*vec2(.33,.12))/(sea.x*3.6);
      vec2 midUV = (screen+camera*rates.z-sea.y*vec2(.83,.31))/(sea.x*2.7);
      vec2 nearUV = (screen+camera*rates.w-sea.y*vec2(1.33,-.24))/(sea.x*1.85);
      vec3 high = hills(nearUV);
      vec3 mid = hills(midUV+.085*(high.rb-.5));
      vec3 low = hills(farUV+.07*(mid.rb-.5));
      // A shared low-frequency opening passes through all three cloud decks.
      float mass = dot(vec3(low.r,mid.r,high.r),vec3(.26,.58,.16));
      float blanket = smoothstep(sea.z-.03,sea.z+.126,mass);
      vec3 pale = vec3(.94,.965,.98), shade = vec3(.39,.51,.63);
      float light = hills(midUV+.085*(high.rb-.5)+vec2(.024,.016)).r-mid.r;
      vec3 cloud = mix(shade,pale,clamp(.18+.83*mid.r+light*.95+.21*(high.b-.5),0.,1.));
      // Let low clouds billow across the foot so no seam cuts through the mist.
      float height = -d/max(1.,span);
      float crest = smoothstep(.32,.76,height+.22*(low.r-.5));
      float deep = cliff ? min(1.,sea.w*1.15)*crest : 1.;
      base = mix(base,mix(shade,pale,low.r),densities.x*blanket*deep);
      float front = cliff ? min(1.,sea.w*(1.+.14*crest))*smoothstep(.035,.48,height+.43*(mid.r-.5)) : 1.;
      float middle = blanket*front*densities.y*(.8+.54*mid.r);
      float close = blanket*front*densities.z*smoothstep(.13,.64,high.r);
      base = mix(base,cloud,clamp(middle,0.,1.));
      return mix(base,mix(shade,pale,.33+.66*high.r),close);
    }
    vec3 rimColor(vec2 screen, vec2 p, vec3 land, float exposure, float actorAlpha, float d) {
      if (d > max(rock.y,lip.x)+3.) return land;
      vec3 n = hills(p/83.);
      float grain = hills(p/21.).b;
      float edge = d + (n.b-.5)*3. + grain-.5;
      vec3 color = land;
      if (d < 3.) {
        vec3 below = abyss(screen,p,min(d,0.));
        color = mix(below,land,smoothstep(-1.,.7,edge));
      }
      if (d > -3.) {
        float earth = (1.-smoothstep(0.,rock.y,d+(n.r-.5)*22.))*.83;
        vec3 rim = mix(vec3(.235,.216,.18),vec3(.70,.633,.48),n.b*.64+grain*.36);
        rim = mix(rim,vec3(.71,.79,.85),snow*smoothstep(.29,.65,n.b*.75+grain*.25));
        float sunlit = 1.-smoothstep(.2,3.8,abs(edge-1.5));
        rim += sunlit*.26;
        color = mix(color,rim*exposure,earth*smoothstep(-2.,1.,edge)*(1.-actorAlpha));
        float wisps = hills((screen+camera*rates.w-sea.y*vec2(1.33,-.24))/(sea.x*1.85)).r;
        color += vec3(.63,.73,.81)*densities.w*smoothstep(.19,.75,wisps)
          * (1.-smoothstep(0.,max(lip.x,.1),abs(d)))*exposure*(1.-actorAlpha);
      }
      return color;
    }

    vec3 summitColor(vec2 screen, vec2 p, vec3 land, float exposure, float actorAlpha) {
      if (layers.x==1.) return urban(screen);
      float d = bank(p);
      // Open the visual rim only. The collision overlay still shows the real bank.
      vec2 q = p-passRoad.xy;
      float lateral = abs(q.x)-passRoad.z-.18*q.y;
      float opening = smoothstep(26.,100.,q.y)*(1.-smoothstep(38.,146.,lateral));
      vec3 color = land;
      if (opening<1.) color = mix(rimColor(screen,p,land,exposure,actorAlpha,d),land,opening);
      if (opening>0. && q.y>58. && layers.x==0. && dot(densities.xyz,vec3(1.))>0.) {
        // The plume is anchored to the road. Its two decks shear across it
        // at different speeds, independent of player and camera rotation.
        vec2 uv = (p-vec2(sea.y*1.24,-sea.y*.18))/vec2(331.,212.);
        vec3 low = hills(uv);
        vec3 wisp = hills((p-vec2(sea.y*2.15,sea.y*.33))/vec2(158.,81.)+.16*low.rb);
        float roll = (low.r-.5)*78.+(wisp.r-.5)*42.;
        float depth = smoothstep(61.,232.,q.y+roll+max(0.,lateral)*.48);
        float fog = max(depth,smoothstep(164.,246.,q.y))*smoothstep(58.,96.,q.y);
        float light = clamp(.68*low.r+.32*wisp.r+.15*(wisp.b-.5),0.,1.);
        vec3 mist = mix(vec3(.46,.57,.69),vec3(.94,.97,1.),light);
        mist *= mix(.4+.6*exposure,1.,smoothstep(75.,202.,q.y));
        color = mix(color,mist,opening*fog*(1.-actorAlpha));
      }
      if (lip.y>.5) color = mix(color,vec3(1.,.29,.065),1.-smoothstep(.6,1.6,abs(d)));
      return color;
    }
  `;

  function uniforms() {
    const summitNoise = PIXI.Texture.from(noise()), cityMap = PIXI.Texture.from(city());
    for (const tex of [summitNoise,cityMap]) tex.baseTexture.wrapMode = PIXI.WRAP_MODES.REPEAT;
    const u = {summitNoise,cityMap,roadPan:0,passRoad:new Float32Array(3),lip:new Float32Array(2)};
    for (const name of ["rock","sea","densities","rates","cityGrade","layers"]) u[name]=new Float32Array(4);
    return u;
  }

  const drift = driftClock();
  function gapThreshold(percent) {
    // Approximate quantiles of the weighted noise field.
    return percent ? .163+.132*Math.sqrt(percent/7) : -.13;
  }
  function update(u,s,time) {
    const preview = previews.indexOf(s.summitPreview);
    const enabled = s.cloudSea && preview===0;
    u.rock.set([s.cliffDepth,s.cliffApron,s.cliffShade/100,s.cliffHeight/100]);
    u.sea.set([s.cloudScale,drift(time,s),gapThreshold(s.cloudGaps),s.wallCloud/100]);
    u.rates.set([s.cityRate,s.deepRate,s.midRate,s.nearRate]);
    u.layers.set([preview,s.cityEnabled || preview===1 ? s.cityScale/100 : 0,s.cityBlur,s.wallDetail/100]);
    u.cityGrade.set([s.citySaturation/100,s.cityContrast/100,s.cityBrightness/100,s.cityHaze/100]);
    u.lip.set([s.mistReach,Number(s.showCliff)]);
    if (enabled) u.densities.set([s.deepCloud/100,s.midCloud/100,s.nearCloud/100,s.landHaze/100]);
    else u.densities.fill(0);
  }

  const smooth=(lo,hi,t)=>{
    const f=clamp((t-lo)/(hi-lo),0,1);
    return f*f*(3-2*f);
  };

  // Bodies and lamps are composited above the terrain. Sample the same
  // world-space plume as summitColor without reading the framebuffer.
  const cloudsOn=s=>s.cloudSea!==false && (!s.summitPreview || s.summitPreview===previews[0]) &&
    (s.deepCloud!==0 || s.midCloud!==0 || s.nearCloud!==0);
  function plume(v,lateral,low,wisp) {
    const roll=(low-.5)*78+(wisp-.5)*42;
    const depth=smooth(61,232,v+roll+Math.max(0,lateral)*.48);
    return Math.max(depth,smooth(164,246,v))*smooth(58,96,v);
  }
  function roadMist(pass,s,time,x,y) {
    const v=y-pass.y;
    if(v<=58 || !cloudsOn(s)) return 0;
    const t=drift(time,s);
    const sample=(u,v,k=0)=>noisePixels ?
      noisePixels[4*((Math.floor(u*512)&511)+512*(Math.floor(v*512)&511))+k]/255 : .5;
    const u=(x-t*1.24)/331, w=(y+t*.18)/212;
    const low=sample(u,w);
    const wisp=sample((x-t*2.15)/158+.16*low,(y-t*.33)/81+.16*sample(u,w,2));
    return smooth(26,100,v)*plume(v,0,low,wisp);
  }

  // Compose a translucent layer over the ground for the chart and Canvas.
  // Restrict CPU sampling to the visible part of the southern mountain pass.
  function passMist(data,w,h,x,y,step,summit,s,tex,time) {
    const pass=summit.pass;
    if(!pass || y+h*step<pass.y+26 || Math.abs(x+w*step/2-pass.x)>w*step/2+245) return;
    const sample=(u,v,k=0)=>tex[4*((Math.floor(u*512)&511)+512*(Math.floor(v*512)&511))+k]/255;
    const clouds=cloudsOn(s);
    const left=Math.max(0,Math.floor((pass.x-245-x)/step)), right=Math.min(w,(pass.x+245-x)/step);
    for(let j=Math.max(0,Math.floor((pass.y+26-y)/step));j<h;j++) {
      const py=y+j*step, v=py-pass.y;
      for(let i=left;i<right;i++) {
        const px=x+i*step, lateral=Math.abs(px-pass.x)-pass.width/2-.18*v;
        const opening=smooth(26,100,v)*(1-smooth(38,146,lateral));
        if(!opening) continue;
        const index=4*(j*w+i);
        if(s.showCliff && Math.abs(summit.distance(px,py))<(step===2?1.8:1)) continue;
        const wall=data[index+3]/255*(1-opening);
        if(!clouds || v<=58) { data[index+3]=255*wall;continue; }
        const low=sample((px-time*1.24)/331,(py+time*.18)/212);
        const wisp=sample((px-time*2.15)/158+.16*low,(py-time*.33)/81+.16*low);
        const fog=opening*plume(v,lateral,low,wisp);
        const alpha=fog+wall*(1-fog);
        if(alpha) {
          const light=.68*low+.32*wisp;
          data[index]=mix(data[index],117+122*light,fog/alpha);
          data[index+1]=mix(data[index+1],145+102*light,fog/alpha);
          data[index+2]=mix(data[index+2],176+79*light,fog/alpha);
        }
        data[index+3]=255*alpha;
      }
    }
  }

  // The F2 chart and the Canvas renderer share the same edge raster.
  function raster(summit, s) {
    const tile=canvas(N), c=tile.getContext("2d"), image=c.createImageData(N,N);
    const tex=noise().getContext("2d").getImageData(0,0,512,512).data;
    const span=s.cliffDepth ?? 120;
    const shade=(s.cliffShade ?? 70)/100;
    for (let i=0; i<summit.grid.length;i++) {
      const d=summit.grid[i];
      if (s.showCliff && Math.abs(d)<1.8) {
        image.data.set([255,78,20,255],4*i);
        continue;
      }
      if (d>0) continue;
      const j=4*((i%N)%512+512*((i/N|0)%512));
      const t=clamp(-d/span,0,1);
      const l=(tex[j+2]*.72+tex[j+1]*.24)*(1-shade*t);
      const air=t*t, cloud=116+tex[j]*.65;
      image.data[i*4]=mix(l,cloud*.86,air);
      image.data[i*4+1]=mix(l*.93,cloud*.94,air);
      image.data[i*4+2]=mix(l*.84,cloud,air);
      image.data[i*4+3]=255;
    }
    passMist(image.data,N,N,1,1,2,summit,s,tex,0);
    c.putImageData(image,0,0);
    return tile;
  }

  // Canvas fallback uses the same distance grid and independent layer clocks.
  function fallback(summit) {
    const air=canvas(1), a=air.getContext("2d",{willReadFrequently:true});
    const tex=noise().getContext("2d").getImageData(0,0,512,512).data;
    const sample=(u,v,k=0)=>tex[4*((Math.floor(u*512)&511)+512*(Math.floor(v*512)&511))+k]/255;
    return (c,x,y,w,h,time,s) => {
      const t=drift(time,s), mode=previews.indexOf(s.summitPreview);
      if (air.width!==w || air.height!==h) { air.width=w; air.height=h; }
      a.fillStyle="#7d9cb5";
      a.fillRect(0,0,w,h);
      if (s.cityEnabled || mode===1) {
        a.save();
        a.translate(w/2-(x+w/2-1000)*s.cityRate,h/2-(y+h/2-1000)*s.cityRate);
        a.rotate(-.363);
        const scale=780*s.cityScale/102400;
        a.scale(scale,scale);
        a.translate(-512,-512);
        a.filter="saturate("+s.citySaturation+"%) contrast("+s.cityContrast+"%) brightness("+s.cityBrightness+"%) blur("+s.cityBlur+"px)";
        a.globalAlpha=1-s.cityHaze/100;
        a.fillStyle=a.createPattern(city(),"repeat");
        const size=(w+h+1000)/scale;
        a.fillRect(512-size,512-size,2*size,2*size);
        a.restore();
      }
      if (mode===1) return c.drawImage(air,0,0);
      const img=a.getImageData(0,0,w,h), data=img.data;
      const threshold=gapThreshold(s.cloudGaps), span=s.cliffDepth;
      for (let v=0,i=0;v<h;v++) for (let u=0;u<w;u++,i+=4) {
        const px=x+u, py=y+v, d=summit.distance(px,py);
        if (s.showCliff && Math.abs(d)<1) { data.set([255,78,20,255],i); continue; }
        if (d>0) { data[i+3]=0; continue; }
        const depth=-d/span;
        const height=-d/Math.max(1,Math.min(span,.62*(Math.min(px,py,SIZE-px,SIZE-py)-d)));
        const cliff=mode===3 || height<.91;
        if (cliff) {
          const k=Math.min(depth,1)*.17647;
          const detail=sample((px+u*k)/105,(py+v*k)/105,2);
          const tone=(115+(detail-.5)*s.wallDetail)*(1-s.cliffShade/100*(.2+.55*Math.min(1,depth)));
          data[i]=tone; data[i+1]=tone*.94; data[i+2]=tone*.87;
        }
        if (mode!==0 || !s.cloudSea) continue;
        const low=sample((u+x*s.deepRate-t*.33)/(s.cloudScale*3.6),(v+y*s.deepRate-t*.12)/(s.cloudScale*3.6));
        const mid=sample((u+x*s.midRate-t*.83)/(s.cloudScale*2.7),(v+y*s.midRate-t*.31)/(s.cloudScale*2.7));
        const near=sample((u+x*s.nearRate-t*1.33)/(s.cloudScale*1.85),(v+y*s.nearRate+t*.24)/(s.cloudScale*1.85));
        const cover=smooth(threshold-.03,threshold+.126,.26*low+.58*mid+.16*near);
        const crest=smooth(.32,.76,height+.22*(low-.5));
        const deep=cliff?Math.min(1,s.wallCloud*.0115)*crest:1;
        const front=cliff?smooth(.035,.48,height+.43*(mid-.5))*Math.min(1,s.wallCloud*(1+.14*crest)/100):1;
        const opacity=1-(1-deep*cover*s.deepCloud/100)*(1-cover*front*s.midCloud/100)*(1-cover*front*s.nearCloud/100);
        const tone=110+mid*110+near*25;
        for (let j=0;j<3;j++) data[i+j]=mix(data[i+j],tone+j*14,opacity);
      }
      passMist(data,w,h,x,y,1,summit,s,tex,t);
      a.putImageData(img,0,0);
      c.drawImage(air,0,0);
    };
  }
  return {create,field,shader,uniforms,update,fallback,roadMist,
    overview(c,m,s={}) { c.drawImage(raster(m.summit,s),0,0,SIZE,SIZE); }};
})();
