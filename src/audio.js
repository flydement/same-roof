// 程序生成的背景音乐与音效(Web Audio),无需音频文件。
// 浏览器要求用户先点一下才能出声,所以 init() 必须在点击事件里调用。

const SEASONS = {
  // 每小节一个和弦(MIDI 音高),bpm 为四分音符速度
  1: { bpm: 74, chords: [[48, 60, 64, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [43, 55, 59, 62, 67]], wave: 'triangle' },
  2: { bpm: 82, chords: [[50, 62, 66, 69, 73], [47, 59, 62, 66, 69], [43, 59, 62, 67, 71], [45, 57, 61, 64, 69]], wave: 'triangle' },
  3: { bpm: 66, chords: [[45, 57, 60, 64, 67], [41, 57, 60, 64, 65], [38, 57, 62, 65, 69], [40, 56, 59, 64, 69]], wave: 'sine' },
  4: { bpm: 60, chords: [[40, 55, 59, 62, 64], [36, 55, 59, 64, 67], [43, 59, 62, 67, 71], [42, 57, 62, 66, 69]], wave: 'sine' },
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createAudio() {
  let ctx = null;
  let master, musicBus, sfxBus, musicFilter, reverb, noise;
  let timer = 0;
  let nextTime = 0;
  let step = 0;
  let chapter = 1;
  let night = false;
  let busy = false; // 对话或弹窗时音乐压低
  const vol = { music: 0.6, sfx: 0.8 };

  function makeReverb() {
    const len = ctx.sampleRate * 2.2;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const cv = ctx.createConvolver();
    cv.buffer = buf;
    return cv;
  }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    reverb = makeReverb();
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    reverb.connect(wet).connect(master);
    musicBus = ctx.createGain();
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 2600;
    musicBus.connect(musicFilter);
    musicFilter.connect(master);
    musicFilter.connect(reverb);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    noise = nb;
    applyVolumes();
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 60);
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else ctx.resume();
    });
  }

  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const m = vol.music * 0.22 * (busy ? 0.55 : 1) * (night ? 0.7 : 1);
    musicBus.gain.setTargetAtTime(m, t, 0.4);
    sfxBus.gain.setTargetAtTime(vol.sfx * 0.5, t, 0.05);
    musicFilter.frequency.setTargetAtTime(night ? 1100 : 2600, t, 1.2);
  }

  function voice(freq, start, dur, { type = 'sine', gain = 0.2, attack = 0.01, release = 0.3, bus = musicBus, detune = 0 } = {}) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + attack);
    g.gain.setValueAtTime(gain, start + Math.max(attack, dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(bus);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  function schedule() {
    if (!ctx || ctx.state !== 'running' || vol.music <= 0) { if (ctx) nextTime = Math.max(nextTime, ctx.currentTime + 0.05); return; }
    const S = SEASONS[chapter] || SEASONS[1];
    const eighth = 60 / S.bpm / 2;
    while (nextTime < ctx.currentTime + 0.35) {
      const bar = Math.floor(step / 8) % S.chords.length;
      const pos = step % 8;
      const ch = S.chords[bar];
      const t = nextTime;
      if (pos === 0) {
        // 柔和的长音铺底
        for (const m of ch.slice(1, 4)) voice(hz(m), t, eighth * 8.4, { type: 'sine', gain: 0.05, attack: 0.9, release: 1.2, detune: (Math.random() - 0.5) * 8 });
        voice(hz(ch[0]), t, eighth * 3.6, { type: 'triangle', gain: 0.11, attack: 0.02, release: 0.8 });
      }
      if (pos === 4) voice(hz(ch[0] + (Math.random() < 0.5 ? 7 : 12)), t, eighth * 3, { type: 'triangle', gain: 0.07, attack: 0.02, release: 0.6 });
      // 拨弦式的旋律
      const p = night ? 0.22 : chapter === 2 ? 0.6 : 0.45;
      if (Math.random() < p && pos !== 7) {
        const pool = ch.slice(1);
        const m = pool[Math.floor(Math.random() * pool.length)] + (Math.random() < 0.55 ? 12 : 0);
        voice(hz(m), t, eighth * (Math.random() < 0.3 ? 3 : 1.6), { type: S.wave, gain: 0.06, attack: 0.008, release: eighth * 1.2 });
      }
      // 冬天偶尔有铃声
      if (chapter === 4 && pos === 6 && Math.random() < 0.18) voice(hz(ch[4] + 24), t, 1.6, { type: 'sine', gain: 0.03, attack: 0.005, release: 1.4 });
      nextTime += eighth;
      step++;
    }
  }

  /* ---------------- 音效 ---------------- */
  function noiseHit(start, dur, freq, gain) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f).connect(g).connect(sfxBus);
    src.start(start, Math.random() * 0.3);
    src.stop(start + dur + 0.02);
  }
  const notes = (list, gap, opts) => {
    const t = ctx.currentTime + 0.01;
    list.forEach((m, i) => voice(hz(m), t + i * gap, opts.dur || 0.35, { bus: sfxBus, ...opts }));
  };
  const SFX = {
    click: () => voice(1250, ctx.currentTime, 0.05, { bus: sfxBus, type: 'sine', gain: 0.08, attack: 0.002, release: 0.04 }),
    select: () => notes([76, 83], 0.06, { type: 'triangle', gain: 0.09, attack: 0.004, release: 0.2, dur: 0.22 }),
    step: () => noiseHit(ctx.currentTime, 0.06, 420 + Math.random() * 160, 0.05),
    blip: (pitch = 72) => voice(hz(pitch + Math.floor(Math.random() * 3)), ctx.currentTime, 0.045, { bus: sfxBus, type: 'square', gain: 0.018, attack: 0.002, release: 0.03 }),
    notify: () => notes([84, 88], 0.11, { type: 'sine', gain: 0.07, attack: 0.004, release: 0.5, dur: 0.6 }),
    good: () => notes([72, 76, 79], 0.07, { type: 'triangle', gain: 0.08, attack: 0.004, release: 0.25, dur: 0.3 }),
    bad: () => notes([67, 63], 0.12, { type: 'triangle', gain: 0.08, attack: 0.004, release: 0.3, dur: 0.4 }),
    secret: () => notes([62, 65, 69, 72], 0.09, { type: 'sine', gain: 0.07, attack: 0.01, release: 0.6, dur: 0.8 }),
    sleep: () => notes([79, 76, 72, 67, 64], 0.16, { type: 'sine', gain: 0.07, attack: 0.01, release: 0.6, dur: 0.9 }),
    chapter: () => notes([60, 64, 67, 72, 76, 79], 0.12, { type: 'triangle', gain: 0.07, attack: 0.01, release: 0.8, dur: 1.2 }),
    door: () => { noiseHit(ctx.currentTime, 0.12, 220, 0.12); voice(110, ctx.currentTime, 0.12, { bus: sfxBus, type: 'sine', gain: 0.08, attack: 0.002, release: 0.1 }); },
    locked: () => { noiseHit(ctx.currentTime, 0.05, 900, 0.08); noiseHit(ctx.currentTime + 0.08, 0.05, 900, 0.08); },
  };

  return {
    init,
    play(name, arg) {
      if (!ctx || ctx.state !== 'running' || vol.sfx <= 0 || !SFX[name]) return;
      try { SFX[name](arg); } catch (e) { /* 忽略单个音效错误 */ }
    },
    setMood(c, hour, isBusy) {
      const n = hour < 6 || hour >= 20;
      if (c !== chapter) { chapter = c; step = 0; }
      if (n !== night || isBusy !== busy) { night = n; busy = isBusy; applyVolumes(); }
    },
    setVolume(kind, v) { vol[kind] = v; applyVolumes(); },
    get ready() { return !!ctx; },
  };
}
