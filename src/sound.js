/**
 * Bruitages synthétisés : le « clac » du tube qui chauffe et la neige
 * à l'allumage, le « pop » à l'extinction. Le contexte audio est créé au
 * premier clic, comme l'exigent les navigateurs.
 */
export function createSound() {
  let ctx = null;
  let noise = null;

  function init() {
    if (ctx) return;
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  // Enveloppe : attaque très courte puis décroissance exponentielle.
  function envelope(peak, duration, at = ctx.currentTime) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.connect(ctx.destination);
    return gain;
  }

  function thump(from, to, peak, duration) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(from, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + duration);
    osc.connect(envelope(peak, duration));
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  function hiss(peak, duration, frequency) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.8;
    src.connect(filter).connect(envelope(peak, duration));
    src.start();
    src.stop(ctx.currentTime + duration);
  }

  return {
    powerOn() {
      init();
      ctx.resume();
      thump(90, 40, 0.35, 0.18);
      hiss(0.08, 1.6, 2500);
    },
    powerOff() {
      init();
      thump(220, 60, 0.2, 0.12);
      hiss(0.05, 0.15, 4000);
    },
    glitch() {
      if (!ctx) return;
      hiss(0.05, 0.6, 2500);
    },
  };
}
