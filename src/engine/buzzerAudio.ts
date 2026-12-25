// Always-on loud industrial piezo alarm synthesizer (cannot be muted)
class BuzzerAudio {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private active = false;
  private unlockBound = false;

  constructor() {
    this.bindAutoUnlock();
  }

  private bindAutoUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      try {
        if (!this.ctx) {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
        if (this.active && this.timer === null) {
          this.startLoop();
        }
      } catch {
        // Ignore until gesture succeeds
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public setAlarmActive(active: boolean) {
    this.active = active;
    if (active) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  private playBeep() {
    if (!this.active) return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const now = this.ctx.currentTime;

      // Dual-tone loud industrial piezo alarm
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(0.32, now + 0.025);
      master.gain.setValueAtTime(0.32, now + 0.34);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      master.connect(this.ctx.destination);

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(1680, now);
      osc1.frequency.setValueAtTime(2280, now + 0.17);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(840, now);
      osc2.frequency.setValueAtTime(1140, now + 0.17);

      const mix2 = this.ctx.createGain();
      mix2.gain.value = 0.42;

      osc1.connect(master);
      osc2.connect(mix2);
      mix2.connect(master);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.44);
      osc2.stop(now + 0.44);
    } catch {
      // Waiting for first user gesture
    }
  }

  private startLoop() {
    if (this.timer !== null) return;
    this.playBeep();
    this.timer = window.setInterval(() => {
      this.playBeep();
    }, 780);
  }

  private stopLoop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const buzzerAudio = new BuzzerAudio();
