// Acoustic sketches, not recordings or exact reproductions of particular switches.
// Sound depends on the complete build, not just keycap material or switch feel:
// https://www.keychron.com/collections/thocky-keyboard
// https://www.cherry.de/en-us/products/switches
export const DEFAULT_TYPING_SOUND = "clacky";
export const SOUND_PROFILES = Object.freeze([
  Object.freeze({
    id: "thocky",
    label: "Thocky",
    description: "Deep, rounded taps",
    body: 185,
    ring: 510,
    lowpass: 0.91,
    noise: 0.4,
    bright: 0.035,
    resonance: 0.24,
    decay: 0.023,
    attack: 0.001,
    release: 0.065,
    level: 0.9,
  }),
  Object.freeze({
    id: "clacky",
    label: "Clacky",
    description: "Bright, hard clacks",
    body: 1050,
    ring: 2450,
    lowpass: 0.4,
    noise: 0.15,
    bright: 0.29,
    resonance: 0.13,
    decay: 0.01,
    attack: 0.0003,
    release: 0.048,
    level: 0.75,
  }),
  Object.freeze({
    id: "creamy",
    label: "Creamy",
    description: "Soft, smooth, blended taps",
    body: 350,
    ring: 780,
    lowpass: 0.94,
    noise: 0.5,
    bright: 0.018,
    resonance: 0.1,
    decay: 0.028,
    attack: 0.0025,
    release: 0.057,
    level: 0.95,
  }),
  Object.freeze({
    id: "clicky",
    label: "Clicky",
    description: "Distinct dry mechanical clicks",
    body: 640,
    ring: 3150,
    lowpass: 0.55,
    noise: 0.18,
    bright: 0.11,
    resonance: 0.09,
    decay: 0.008,
    attack: 0.0003,
    release: 0.05,
    level: 0.74,
  }),
  Object.freeze({
    id: "silent",
    label: "Silent",
    description: "Very quiet, damped taps",
    body: 160,
    ring: 420,
    lowpass: 0.96,
    noise: 0.3,
    bright: 0.006,
    resonance: 0.08,
    decay: 0.009,
    attack: 0.0018,
    release: 0.039,
    level: 0.6,
  }),
]);

export function soundProfile(id) {
  const profile = SOUND_PROFILES.find((profile) => profile.id === id);
  if (!profile) throw Error("Unknown typing sound: " + id);
  return profile;
}

export function nextSoundProfile(id) {
  const index = SOUND_PROFILES.indexOf(soundProfile(id));
  return SOUND_PROFILES[(index + 1) % SOUND_PROFILES.length];
}

export function makeTypingSample(
  rate,
  seed = 1,
  profileId = DEFAULT_TYPING_SOUND,
) {
  const profile = soundProfile(profileId);
  let state = seed >>> 0,
    low = 0,
    previous = 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const variation = 0.88 + random() * 0.24;
  const release = profile.release + random() * 0.012;
  const data = new Float32Array(Math.ceil(rate * 0.16));
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      noise = random() * 2 - 1;
    low = low * profile.lowpass + noise * (1 - profile.lowpass);
    const high = noise - previous * 0.83;
    previous = noise;
    const down =
      low * profile.noise * Math.exp(-t / profile.decay) +
      high * profile.bright * Math.exp(-t / 0.0024);
    const body =
      Math.sin(2 * Math.PI * profile.body * variation * t) *
        profile.resonance *
        Math.exp(-t / (profile.decay * 0.65)) +
      Math.sin(2 * Math.PI * profile.ring * variation * t) *
        profile.resonance *
        0.18 *
        Math.exp(-t / 0.004);
    const u = t - release;
    const up =
      u < 0
        ? 0
        : (low * 0.16 + high * profile.bright * 0.4) *
          Math.exp(-u / (profile.decay * 0.4));
    // A separate short snap distinguishes the click mechanism from bottoming out.
    const snapTime = t - 0.008,
      returnTime = u - 0.003;
    const snap =
      profile.id !== "clicky"
        ? 0
        : (snapTime < 0 ? 0 : high * 0.46 * Math.exp(-snapTime / 0.0016)) +
          (returnTime < 0 ? 0 : high * 0.22 * Math.exp(-returnTime / 0.0014));
    data[i] = Math.max(
      -0.95,
      Math.min(
        0.95,
        (down + body + up + snap) *
          Math.min(1, t / profile.attack) *
          profile.level,
      ),
    );
  }
  return data;
}

export class TypingSound {
  constructor(profile = DEFAULT_TYPING_SOUND) {
    this.profile = soundProfile(profile).id;
    this.context = null;
    this.enabled = false;
    this.cache = new Map();
  }
  prepare() {
    if (!this.context) return;
    if (!this.cache.has(this.profile)) {
      const buffers = Array.from({ length: 12 }, (_, i) => {
        const samples = makeTypingSample(
          this.context.sampleRate,
          193 + i * 47,
          this.profile,
        );
        const buffer = this.context.createBuffer(
          1,
          samples.length,
          this.context.sampleRate,
        );
        buffer.getChannelData(0).set(samples);
        return buffer;
      });
      this.cache.set(this.profile, buffers);
    }
    this.samples = this.cache.get(this.profile);
  }
  setProfile(id) {
    this.profile = soundProfile(id).id;
    this.prepare();
  }
  async enable() {
    this.context ??= new AudioContext();
    if (!this.output) {
      this.output = this.context.createGain();
      this.output.connect(this.context.destination);
    }
    this.prepare();
    await this.context.resume();
    this.enabled = this.context.state === "running";
    return this.enabled;
  }
  disable() {
    this.enabled = false;
  }
  click({ strength = 0.36, hand = 0, finger = 1 } = {}) {
    if (!this.enabled || this.context?.state !== "running" || !this.samples)
      return;
    const source = this.context.createBufferSource(),
      gain = this.context.createGain(),
      pan = this.context.createStereoPanner();
    source.buffer =
      this.samples[
        (hand * 6 + finger * 2 + Math.floor(Math.random() * 2)) %
          this.samples.length
      ];
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    gain.gain.value = Math.max(0.05, Math.min(1, strength));
    pan.pan.value = hand ? -0.1 : 0.1;
    source.connect(gain).connect(pan).connect(this.output);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      pan.disconnect();
    };
    source.start();
  }
}
