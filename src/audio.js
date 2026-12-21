let context;
let master;
let compressor;
let muted = localStorage.getItem('ascension-sound-muted') === 'true';

const AudioContextClass = window.AudioContext || window.webkitAudioContext;

function getAudio() {
  if (!AudioContextClass) return null;
  if (!context) {
    context = new AudioContextClass();
    master = context.createGain();
    compressor = context.createDynamicsCompressor();
    master.gain.value = muted ? 0 : 0.72;
    compressor.threshold.value = -18;
    compressor.knee.value = 14;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.24;
    master.connect(compressor).connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone({ frequency, endFrequency = frequency, gain = 0.1, duration = 0.4, delay = 0, type = 'sine', attack = 0.015 }) {
  const audio = getAudio();
  if (!audio || muted) return;
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope).connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

function noise({ gain = 0.1, duration = 0.6, delay = 0, frequency = 700, endFrequency = 90, attack = 0.01, brown = false }) {
  const audio = getAudio();
  if (!audio || muted) return;
  const start = audio.currentTime + delay;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
  const data = buffer.getChannelData(0);
  let previous = 0;
  for (let index = 0; index < data.length; index += 1) {
    const white = Math.random() * 2 - 1;
    previous = brown ? (previous + 0.025 * white) / 1.025 : white;
    data[index] = (brown ? previous * 3.5 : white) * (1 - index / data.length);
  }
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const envelope = audio.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(frequency, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(envelope).connect(master);
  source.start(start);
}

function gong({ base = 72, gain = 0.1, duration = 1.2, delay = 0 }) {
  [1, 1.48, 2.03, 2.61].forEach((partial, index) => {
    const frequency = base * partial;
    tone({
      frequency,
      endFrequency: frequency * (0.982 - index * 0.002),
      gain: gain / (1 + index * 0.78),
      duration: duration * (1 - index * 0.08),
      delay: delay + index * 0.008,
      type: 'sine',
      attack: 0.006,
    });
  });
}

function playToggle() {
  noise({ gain: 0.035, duration: 0.12, frequency: 380, endFrequency: 85, brown: true });
  tone({ frequency: 96, endFrequency: 68, gain: 0.095, duration: 0.16, type: 'triangle' });
}

function playStart() {
  noise({ gain: 0.18, duration: 1.15, frequency: 520, endFrequency: 58, brown: true });
  tone({ frequency: 48, endFrequency: 31, gain: 0.34, duration: 1.08 });
  tone({ frequency: 82, endFrequency: 59, gain: 0.14, duration: 0.86, type: 'triangle', delay: 0.025 });
  gong({ base: 68, gain: 0.105, duration: 1.35, delay: 0.11 });
}

function playClaim(isPersonalRecord = false) {
  const lift = isPersonalRecord ? 1.18 : 1;
  noise({ gain: 0.3 * lift, duration: 1.65, frequency: 620, endFrequency: 42, brown: true });
  noise({ gain: 0.15 * lift, duration: 0.5, delay: 0.045, frequency: 1200, endFrequency: 115, brown: true });
  noise({ gain: 0.09 * lift, duration: 0.95, delay: 0.28, frequency: 350, endFrequency: 48, brown: true });
  tone({ frequency: 46, endFrequency: 24, gain: 0.39 * lift, duration: 1.38 });
  tone({ frequency: 72, endFrequency: 42, gain: 0.19 * lift, duration: 0.76, type: 'triangle' });
  gong({ base: 62, gain: 0.12 * lift, duration: 1.5, delay: 0.065 });
  if (isPersonalRecord) {
    tone({ frequency: 55, endFrequency: 34, gain: 0.24, duration: 1.1, type: 'triangle', delay: 0.24 });
    gong({ base: 78, gain: 0.065, duration: 1.35, delay: 0.3 });
  }
}

function playFinish() {
  noise({ gain: 0.17, duration: 2.15, frequency: 650, endFrequency: 62, attack: 0.06, brown: true });
  tone({ frequency: 42, endFrequency: 30, gain: 0.28, duration: 1.75 });
  [73.42, 110, 146.83].forEach((frequency, index) => {
    tone({ frequency, endFrequency: frequency * 0.992, gain: 0.12 - index * 0.022, duration: 1.95, type: 'triangle', delay: 0.18 + index * 0.025, attack: 0.09 });
  });
  gong({ base: 58, gain: 0.11, duration: 2.05, delay: 0.06 });
}

export const olympusAudio = {
  isMuted: () => muted,
  setMuted(value) {
    muted = value;
    localStorage.setItem('ascension-sound-muted', String(value));
    if (master && context) master.gain.setTargetAtTime(value ? 0 : 0.72, context.currentTime, 0.025);
  },
  playToggle,
  playStart,
  playClaim,
  playFinish,
};
