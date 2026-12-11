// Fond sonore de bataille, entièrement synthétisé (Web Audio) et volontairement très discret :
// grondement lointain, canon, fusillade, clameur, tambours et trompettes au loin.
const KEY = 'abeilles.sound.v1';
const MASTER = 0.32;

let ctx = null, master = null, far = null, verb = null, noiseBuf = null, bed = null;
let enabled = localStorage.getItem(KEY) !== '0';
let intensity = 0; // activité récente du combat (0..1)
let lastCannon = 0, lastMusket = 0, lastClamor = 0, nextAmbient = 0;
let active = false; // vrai en partie

function makeNoise(c) {
  const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function makeImpulse(c, secs = 2.6) {
  const len = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return b;
}

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  // « au loin » : passe-bas + réverbération
  far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 1800; far.Q.value = 0.3;
  verb = ctx.createConvolver(); verb.buffer = makeImpulse(ctx);
  const dry = ctx.createGain(); dry.gain.value = 0.55;
  const wet = ctx.createGain(); wet.gain.value = 0.6;
  far.connect(dry).connect(master);
  far.connect(verb).connect(wet).connect(master);
  noiseBuf = makeNoise(ctx);
  // grondement de fond (bruit brun filtré, lentement modulé)
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 110;
  const g = ctx.createGain(); g.gain.value = 0.25;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lg = ctx.createGain(); lg.gain.value = 0.12; lfo.connect(lg).connect(g.gain);
  src.connect(lp).connect(g).connect(master);
  src.start(); lfo.start();
  bed = g;
}

function apply() {
  if (!ctx) return;
  const on = enabled && active && !document.hidden;
  if (on && ctx.state === 'suspended') ctx.resume();
  master.gain.setTargetAtTime(on ? MASTER : 0, ctx.currentTime, 0.6);
}

function noiseHit(t, { freq = 200, q = 0.7, type = 'lowpass', gain = 0.5, attack = 0.005, decay = 0.6, rate = 1 }) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rate;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + attack + decay);
  s.connect(f).connect(g).connect(far);
  s.start(t, Math.random() * 1.5, attack + decay + 0.1);
}

function cannon(vol) {
  const t = ctx.currentTime + Math.random() * 0.08;
  noiseHit(t, { freq: 140 + Math.random() * 60, gain: 1.1 * vol, decay: 1.6 + Math.random() * 0.8, rate: 0.6 });
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.5);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.9 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
  o.connect(g).connect(far); o.start(t); o.stop(t + 0.8);
}

function musketry(vol) {
  // salve : une poignée de détonations sèches éparpillées
  const n = 5 + Math.floor(Math.random() * 9), t0 = ctx.currentTime;
  for (let i = 0; i < n; i++) {
    const t = t0 + Math.random() * 0.9;
    noiseHit(t, { type: 'bandpass', freq: 700 + Math.random() * 700, q: 0.9, gain: 0.35 * vol, attack: 0.002, decay: 0.12 + Math.random() * 0.12 });
  }
}

function clamor(vol) {
  // « hourra » lointain : bruit filtré en voyelle qui enfle puis retombe
  const t = ctx.currentTime, d = 2.5 + Math.random() * 2;
  for (const f of [450, 800, 1200]) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * (0.9 + Math.random() * 0.2); bp.Q.value = 6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5 * vol, t + d * 0.35);
    g.gain.linearRampToValueAtTime(0.0001, t + d);
    s.connect(bp).connect(g).connect(far); s.start(t); s.stop(t + d + 0.1);
  }
}

function drums() {
  // roulement puis pas de charge, caisse claire étouffée
  const t0 = ctx.currentTime, beat = 0.42;
  const hit = (t, v) => noiseHit(t, { type: 'bandpass', freq: 260, q: 1.2, gain: v, attack: 0.003, decay: 0.16 });
  for (let i = 0; i < 18; i++) hit(t0 + i * 0.055, 0.05 + 0.1 * (i / 18));
  const pattern = [1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0];
  const bars = 2 + Math.floor(Math.random() * 3);
  for (let b = 0; b < bars; b++) pattern.forEach((p, i) => { if (p) hit(t0 + 1.1 + (b * 16 + i) * beat * 0.5, i % 4 === 0 ? 0.2 : 0.12); });
}

const CALLS = [
  [[0, 0.3], [2, 0.3], [3, 0.3], [4, 0.9], [3, 0.3], [4, 1.1]],
  [[2, 0.25], [2, 0.25], [3, 0.25], [4, 0.6], [2, 0.6], [3, 0.3], [1, 1.0]],
  [[1, 0.5], [2, 0.5], [3, 0.5], [4, 0.5], [3, 0.3], [2, 0.3], [1, 1.2]],
];
function bugle() {
  // série harmonique d'un clairon (do, sol, do, mi, sol)
  const base = 130.8 * (Math.random() < 0.5 ? 1 : 1.12);
  const H = [2, 3, 4, 5, 6];
  let t = ctx.currentTime;
  const call = CALLS[Math.floor(Math.random() * CALLS.length)];
  for (const [n, d] of call) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = base * H[n];
    const vib = ctx.createOscillator(); vib.frequency.value = 5.5; const vg = ctx.createGain(); vg.gain.value = 3;
    vib.connect(vg).connect(o.frequency);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 1.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.04); g.gain.setValueAtTime(0.06, t + d * 0.8); g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(lp).connect(g).connect(far);
    o.start(t); vib.start(t); o.stop(t + d + 0.05); vib.stop(t + d + 0.05);
    t += d + 0.04;
  }
}

// grattement de plume, tout près : bruit aigu filtré, en traits courts et irréguliers
function quillStrokes(t0, dur, out) {
  let t = t0;
  while (t < t0 + dur) {
    const len = 0.05 + Math.random() * 0.13;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.5;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 2600; bp.Q.value = 1.8;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    const g = ctx.createGain(); const v = 0.25 + Math.random() * 0.3;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + len * 0.25);
    g.gain.linearRampToValueAtTime(v * 0.6, t + len * 0.7);
    g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(bp).connect(hp).connect(g).connect(out);
    s.start(t, Math.random() * 1.5, len + 0.02);
    t += len + (Math.random() < 0.15 ? 0.12 + Math.random() * 0.2 : 0.01 + Math.random() * 0.05);
  }
}

export const Sound = {
  // la plume court sur le papier pendant `dur` secondes ; renvoie une fonction pour l'interrompre
  quill(dur) {
    if (!ctx || !enabled || ctx.state !== 'running') return () => {};
    const out = ctx.createGain(); out.gain.value = 0.55; out.connect(master);
    quillStrokes(ctx.currentTime + 0.02, dur, out);
    return () => { out.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => out.disconnect(), 300); };
  },
  // cachet de cire : un petit choc mat
  seal() {
    if (!ctx || !enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 0.7; out.connect(master);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.8, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    s.connect(lp).connect(g).connect(out); s.start(t, 0.3, 0.15);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.1);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.2);
  },
  get enabled() { return enabled; },
  setEnabled(v) { enabled = v; localStorage.setItem(KEY, v ? '1' : '0'); if (v) init(); apply(); },
  // à appeler sur un geste de l'utilisateur (le navigateur l'exige)
  unlock() { if (!enabled) return; init(); apply(); },
  setActive(v) { active = v; apply(); },
  // fx : événements de la simulation ; hq : position de la tente
  update(dt, fx, hq) {
    if (!ctx || !enabled || !active || document.hidden) return;
    const now = ctx.currentTime;
    let cannons = 0, muskets = 0, melee = 0, cv = 0, mv = 0, cheer = 0;
    for (const e of fx || []) {
      if (e.x === undefined) continue;
      const d = hq ? Math.hypot(e.x - hq.x, e.z - hq.z) : 2500;
      const v = Math.max(0.25, Math.min(1, 1600 / (d + 600)));
      if (e.type === 'fire') { if (e.kind === 'art' || e.kind === 'ship' || e.kind === 'frigate') { cannons++; cv = Math.max(cv, v); } else { muskets++; mv = Math.max(mv, v); } }
      if (e.type === 'melee') melee++;
      if (e.type === 'cheer') cheer = Math.max(cheer, v);
    }
    intensity = Math.min(1, intensity * Math.exp(-dt / 20) + (cannons + muskets * 0.5 + melee) * 0.02);
    if (bed) bed.gain.setTargetAtTime(0.2 + intensity * 0.35, now, 2);
    if (cannons && now - lastCannon > 0.35 + Math.random() * 0.5) { lastCannon = now; cannon(cv); }
    if (muskets && now - lastMusket > 0.8 + Math.random()) { lastMusket = now; musketry(mv); }
    if (melee && now - lastClamor > 6) { lastClamor = now; clamor(0.8); }
    if (cheer) { lastClamor = now; clamor(1.3 * cheer + 0.4); setTimeout(() => { if (ctx) clamor(1.0 * cheer + 0.3); }, 1600); drums(); }
    // ambiance de fond, même quand le temps est suspendu
    if (!nextAmbient) nextAmbient = now + 6;
    if (now > nextAmbient) {
      const r = Math.random();
      if (r < 0.35) drums(); else if (r < 0.6) bugle(); else if (r < 0.8) cannon(0.35); else clamor(0.45);
      nextAmbient = now + 14 + Math.random() * 22;
    }
  },
};

document.addEventListener('visibilitychange', apply);
