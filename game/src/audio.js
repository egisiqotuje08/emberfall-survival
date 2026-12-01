// audio.js — Emberfall's procedural sound: every chop, pickup, wraith hiss
// and campfire crackle is synthesized with WebAudio. No audio files, no
// network — the ash world hums on its own. Starts on first player input.

export function createSfx() {
  let ctx = null;
  let master = null;
  let fireGain = null;
  let noiseBuf = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Looping fire crackle: filtered noise with slow random swells.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 420;
    fireGain = ctx.createGain();
    fireGain.gain.value = 0;
    src.connect(filt).connect(fireGain).connect(master);
    src.start();
    return true;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, freq, type = 'bandpass') {
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt).connect(g).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    setFireLevel(level) {
      if (fireGain) fireGain.gain.setTargetAtTime(level * 0.16, ctx.currentTime, 0.4);
    },
    swing() { noise(0.12, 0.12, 900); },
    chop() { noise(0.09, 0.3, 300, 'lowpass'); tone(90, 0.08, 'sine', 0.25, 55); },
    clink() { tone(1400 + Math.random() * 500, 0.07, 'square', 0.06); noise(0.05, 0.1, 2600, 'highpass'); },
    pick() { tone(520, 0.09, 'sine', 0.14, 780); },
    pickup() { tone(660, 0.07, 'sine', 0.12); setTimeout(() => tone(990, 0.09, 'sine', 0.1), 45); },
    hit() { noise(0.1, 0.22, 700); tone(160, 0.09, 'sawtooth', 0.1, 90); },
    hurt() { tone(220, 0.16, 'sawtooth', 0.16, 110); noise(0.12, 0.14, 500); },
    thud() { tone(70, 0.12, 'sine', 0.3, 45); },
    craft() { tone(440, 0.08, 'triangle', 0.14); setTimeout(() => tone(660, 0.1, 'triangle', 0.12), 60); noise(0.08, 0.08, 1200); },
    deny() { tone(180, 0.12, 'square', 0.07, 140); },
    dawn() { [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sine', 0.1), i * 110)); },
    night() { tone(196, 0.5, 'sine', 0.12, 147); noise(0.6, 0.05, 2400, 'highpass'); },
    wraith() { noise(0.7, 0.07, 3200, 'highpass'); tone(880, 0.4, 'sine', 0.035, 620); },
    // The Matriarch announces herself with a low ember roar.
    boss() {
      tone(82, 0.9, 'sawtooth', 0.2, 49);
      tone(123, 0.7, 'triangle', 0.14, 65);
      noise(0.9, 0.1, 500, 'lowpass');
      setTimeout(() => noise(0.6, 0.07, 2800, 'highpass'), 180);
    },
    storm() { noise(1.4, 0.09, 900); noise(1.1, 0.05, 2400, 'highpass'); },
    snare() { noise(0.08, 0.25, 1600); tone(300, 0.1, 'square', 0.08, 180); },
    drink() { tone(340, 0.12, 'sine', 0.08, 460); noise(0.1, 0.05, 1100); },
  };
}
