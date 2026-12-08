// Sound, synthesised in WebAudio: no audio files. A kick thump, a pass tick,
// a referee's whistle, a save thud and a crowd that swells when the ball
// crosses the line. The crowd bed is looped filtered noise whose gain follows
// the match's excitement.
export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdFilter = null;
  let enabled = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      // The crowd bed: looping brown noise through a low-pass, quiet by default.
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = 'lowpass';
      crowdFilter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.0;
      source.connect(crowdFilter).connect(crowdGain).connect(ctx.destination);
      source.start();
      enabled = true;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t);
  }

  return {
    /** Call once from a user gesture so the browser unlocks audio. */
    unlock() { ensure(); },
    /** The crowd bed follows the match: 0 is a murmur, 1 is a roar. */
    setCrowd(level) {
      if (!ensure() || !crowdGain) return;
      crowdGain.gain.setTargetAtTime(0.015 + level * 0.05, ctx.currentTime, 0.4);
    },
    kick() { tone(110, 0.09, 'sine', 0.5, 55); noiseBurst(0.05, 0.25, 900); },
    pass() { tone(220, 0.06, 'triangle', 0.22, 180); },
    save() { tone(90, 0.14, 'sine', 0.5, 45); noiseBurst(0.1, 0.3, 500); },
    steal() { noiseBurst(0.07, 0.2, 1400); },
    whistle(long) {
      if (!ensure()) return;
      // Two-peep for a goal, one long blast for full time.
      tone(2350, 0.16, 'square', 0.12);
      setTimeout(() => tone(2350, long ? 0.7 : 0.16, 'square', 0.12), long ? 220 : 200);
    },
    cheer() {
      if (!ensure()) return;
      // The crowd rises and stays loud for a few seconds.
      crowdGain.gain.setTargetAtTime(0.16, ctx.currentTime, 0.1);
      setTimeout(() => crowdGain.gain.setTargetAtTime(0.04, ctx.currentTime, 1.2), 2600);
      noiseBurst(0.5, 0.35, 1100);
      tone(523, 0.5, 'triangle', 0.08, 784);
    },
    enabled() { return enabled; },
  };
}
