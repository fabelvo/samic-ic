// Optional Web Audio API industrial piezo alarm synthesizer (muted by default)
class BuzzerAudio {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private enabled = false;
  private active = false;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.stopLoop();
    } else if (this.active) {
      this.startLoop();
    }
  }

  public setAlarmActive(active: boolean) {
    this.active = active;
    if (active && this.enabled) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  private playBeep() {
    if (!this.enabled || !this.active) return;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.setValueAtTime(1820, now + 0.14);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } catch {
      // Ignore browser autoplay restrictions until user gesture
    }
  }

  private startLoop() {
    if (this.timer !== null) return;
    this.playBeep();
    this.timer = window.setInterval(() => {
      this.playBeep();
    }, 950);
  }

  private stopLoop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const buzzerAudio = new BuzzerAudio();
