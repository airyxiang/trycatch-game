"use strict";

window.createPortAmbience = function createPortAmbience(ctx, master, buffers, load) {
  const files = {
    wind: "wind.mp3", transport: "vehicle/airdrop.mp3", chopper: "vehicle/chopper.mp3", rain: "nature/heavy rain.mp3",
    thunder1: "nature/thunder_1.mp3", thunder2: "nature/thunder_2.mp3", thunder3: "nature/thunder_3.mp3",
  };
  const offsets = { transport: 5, chopper: 1.8, thunder1: .56 };
  const tracks = new Map();
  let lastBolt, lastThunder, preview, missionView, currentFlight;
  const ready = Promise.allSettled(Object.entries(files).map(([name, file]) => load(name, "/resources/sound/" + file)));
  function volume(name, s) {
    if (name.startsWith("thunder")) return s.thunderVolume / 100 * (name === "thunder1" ? .38 : 1);
    return s[name + "Volume"] / 100;
  }

  function play(name, gain, delay = 0, loop = false, offset = 0, duration) {
    const buffer = buffers.get(name);
    if (!buffer || ctx.state !== "running") return null;
    const source = ctx.createBufferSource(), level = ctx.createGain();
    const start = ctx.currentTime + delay;
    source.buffer = buffer;
    source.loop = loop;
    if (loop && name === "chopper") {
      source.loopStart = 2.1;
      source.loopEnd = 7.05;
    }
    const pan = name === "transport" && ctx.createStereoPanner?.();
    if (pan) { source.connect(pan); pan.connect(level); }
    else source.connect(level);
    level.connect(master);
    level.gain.value = 0;
    level.gain.setTargetAtTime(gain, start, name.startsWith("thunder") ? .008 : .12);
    source.start(start, (offsets[name] || 0) + offset);
    if (duration) {
      level.gain.setTargetAtTime(0, start + duration, .09);
      source.stop(start + duration + .45);
    }
    return { source, level, gain, name, pan };
  }

  function stop(track) {
    if (!track) return;
    const now = ctx.currentTime;
    track.level.gain.cancelScheduledValues(now);
    track.level.gain.setTargetAtTime(0, now, .055);
    track.source.stop(now + .3);
  }

  function remove(key) {
    stop(tracks.get(key));
    tracks.delete(key);
  }

  function sustain(name, gain, offset = 0) {
    if (gain <= 0) return remove(name);
    const track = tracks.get(name);
    if (!track) {
      const next = play(name, gain, 0, name !== "transport", offset);
      if (next) tracks.set(name, next);
    } else if (Math.abs(gain - track.gain) > .002) {
      track.level.gain.setTargetAtTime(gain, ctx.currentTime, .1);
      track.gain = gain;
    }
  }

  function sync(active, view, ex, player, flight, weather, s, buildings, team) {
    if (missionView !== view || !active) {
      for (const key of tracks.keys()) if(key!=="flyover") remove(key);
      missionView = view;
      lastBolt = weather?.lastBolt;
      if (!active) return;
    }
    if (preview) {
      stop(preview);
      preview = null;
    }
    const rain = weather?.rainIntensity || 0;
    sustain("rain", rain * volume("rain", s));
    const inside = !rain && buildings?.some(b => player.x >= b.x && player.x <= b.x + b.w &&
      player.y >= b.y && player.y <= b.y + b.h);
    sustain("wind", rain || !weather ? 0 : volume("wind", s) * (inside ? .25 : 1));
    if (weather && lastBolt !== weather.lastBolt) {
      lastBolt = weather.lastBolt;
      remove("thunder");
      if (Number.isFinite(lastBolt)) {
        const choices = ["thunder1", "thunder2", "thunder3"].filter(n => n !== lastThunder);
        lastThunder = choices[Math.floor(Math.random() * choices.length)];
        const delay = s.thunderMin + Math.random() * (s.thunderMax - s.thunderMin);
        const track = play(lastThunder, volume(lastThunder, s), delay);
        if (track) {
          tracks.set("thunder", track);
          track.source.onended = () => {
            if (tracks.get("thunder") === track) tracks.delete("thunder");
          };
        }
      }
    }
    let rotor = 0;
    if (view.introducing) rotor = view.arrival.light;
    else if (team?.vip.hp>0 && (team.engine?.air || team.phase==="lift")) {
      const p=team.vehicle ? team.vip : team.plan.helicopter;
      rotor=Math.max(0,1-Math.hypot(p.x-player.x,p.y-player.y)/650)*(team.engine?.power??1);
    }
    else if (view.flying && !ex?.road && !ex?.sled) rotor = 1 - view.follow;
    else if (ex && !ex.road && (ex.phase === "approach" || ex.phase === "landed")) {
      const range = Math.hypot(ex.x - player.x, ex.y - player.y);
      rotor = Math.max(0, 1 - range / 650) * (ex.phase === "landed" ? 1 : .18 + .82 * (ex.approach || 0));
    }
    sustain("chopper", rotor * volume("chopper", s));
    if (flight !== currentFlight) {
      remove("transport");
      currentFlight = flight;
    }
    const pass = flight?.pass;
    transport("transport",pass,s);
  }

  function transport(key,pass,s) {
    if (!pass || pass.gain<.015 || !s.transportVolume) return remove(key);
    const gain=pass.gain*volume("transport",s);
    let track=tracks.get(key);
    if(!track) {
      track=play("transport",gain,0,false,pass.offset-offsets.transport);
      if(!track) return;
      tracks.set(key,track);
    }
    const now=ctx.currentTime;
    track.level.gain.setTargetAtTime(gain,now,.028);
    track.pan?.pan.setTargetAtTime(pass.pan,now,.04);
    track.source.playbackRate.setTargetAtTime(pass.rate,now,.045);
  }

  async function listen(name, s) {
    await Promise.all([ready, ctx.resume()]);
    stop(preview);
    preview = play(name, volume(name, s), 0, false, 0, 4);
    return !!preview;
  }
  return { sync, listen, ready, previewPass: (pass,s) => transport("flyover",pass,s) };
};
