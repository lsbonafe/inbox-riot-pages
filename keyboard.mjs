import {
  DEFAULT_TYPING_SOUND,
  TypingSound,
  nextSoundProfile,
  soundProfile,
} from "./typing-sounds.mjs";

export class KeyboardAudio {
  constructor({
    enabled = true,
    volume = 0.28,
    profile = DEFAULT_TYPING_SOUND,
    keyboard = new TypingSound(profile),
  } = {}) {
    this.keyboard = keyboard;
    this.desired = enabled;
    this.volume = volume;
    this.hidden = false;
    this.played = 0;
    this.profile = soundProfile(profile).id;
    this.keyboard.setProfile?.(this.profile);
  }
  async unlock() {
    if (!this.desired || this.hidden) return;
    try {
      await this.keyboard.enable();
      if (this.keyboard.output) this.keyboard.output.gain.value = this.volume;
      if (!this.desired || this.hidden) this.keyboard.disable();
    } catch {
      /* A browser audio restriction must not block the reading experience. */
    }
  }
  toggle() {
    this.desired = !this.desired;
    if (this.desired) void this.unlock();
    else this.keyboard.disable();
  }
  cycleProfile() {
    this.profile = nextSoundProfile(this.profile).id;
    this.keyboard.setProfile?.(this.profile);
    return soundProfile(this.profile);
  }
  setHidden(hidden) {
    this.hidden = hidden;
    if (hidden) this.keyboard.disable();
    else if (this.desired) void this.unlock();
  }
  tap(event) {
    if (
      !this.desired ||
      this.hidden ||
      !this.keyboard.enabled ||
      this.keyboard.context?.state !== "running"
    )
      return;
    this.keyboard.click(event);
    this.played++;
  }
  get state() {
    return {
      enabled: this.desired,
      running:
        this.keyboard.enabled && this.keyboard.context?.state === "running",
      played: this.played,
      profile: this.profile,
    };
  }
}
