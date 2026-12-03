// Procedural Web Audio API synthesizer for engine RPM, tire screech, and race cues.

export function createAudioEngine() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function startEngine() {
    const audio = ensureContext();
    if (!audio || engineOsc) return;

    engineOsc = audio.createOscillator();
    engineGain = audio.createGain();
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 65;
    engineGain.gain.value = 0.04;

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(audio.destination);
    engineOsc.start();
  }

  function updateEngine(speed, topSpeed, active) {
    if (!enabled || !engineOsc || !engineGain || !ctx) return;
    const ratio = Math.min(1, speed / (topSpeed || 700));
    const targetFreq = active ? 62 + ratio * 155 : 48;
    engineOsc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.05);
    engineGain.gain.setTargetAtTime(active ? 0.045 + ratio * 0.03 : 0.015, ctx.currentTime, 0.08);
  }

  function playTone(freq, duration, type = 'sine', volume = 0.08) {
    const audio = ensureContext();
    if (!audio) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + duration);
  }

  return {
    setEnabled(val) {
      enabled = val;
      if (!enabled && engineGain && ctx) {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      }
    },
    isEnabled: () => enabled,
    startEngine,
    updateEngine,
    playCountdownBeep: () => playTone(440, 0.14, 'square', 0.06),
    playGoBeep: () => playTone(880, 0.32, 'triangle', 0.09),
    playLapChime: () => playTone(660, 0.22, 'triangle', 0.07),
    playFinishFanfare: () => {
      playTone(523.25, 0.15, 'triangle', 0.08);
      setTimeout(() => playTone(659.25, 0.15, 'triangle', 0.08), 110);
      setTimeout(() => playTone(783.99, 0.32, 'triangle', 0.09), 220);
    },
  };
}
