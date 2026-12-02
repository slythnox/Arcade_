interface ScheduledNote {
  frequency: number;
  type: OscillatorType;
  durationMs: number;
  gainLevel?: number;
  delayMs: number;
  frequencySlideTo?: number;
}

/**
 * Procedural Retro Audio Synthesizer utilizing HTML5 Web Audio API.
 * Synthesizes 8-bit chip tunes and SFX in real time without external audio files.
 */
export class AudioManager {
  private static readonly MAX_VOICES = 20;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices: AudioScheduledSourceNode[] = [];
  private auxVoices: WeakMap<AudioScheduledSourceNode, AudioScheduledSourceNode[]> = new WeakMap();
  private lastPresetTime: Map<string, number> = new Map();
  private isMuted: boolean = false;
  private volume: number = 0.7;

  constructor() {
    // Lazy AudioContext initialization on first user interaction to comply with browser autoplay policies
  }

  private initContext(): AudioContext | null {
    if (typeof window === "undefined") return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);

        if (typeof this.ctx.createDynamicsCompressor === "function") {
          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold?.setValueAtTime?.(-14, this.ctx.currentTime);
          this.compressor.knee?.setValueAtTime?.(12, this.ctx.currentTime);
          this.compressor.ratio?.setValueAtTime?.(8, this.ctx.currentTime);
          this.compressor.attack?.setValueAtTime?.(0.003, this.ctx.currentTime);
          this.compressor.release?.setValueAtTime?.(0.15, this.ctx.currentTime);
          this.compressor.connect(this.masterGain);
        }
      }
    }

    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume?.();
    }

    return this.ctx;
  }

  private getOutputNode(): AudioNode | null {
    return this.compressor ?? this.masterGain;
  }

  private muteListeners: Set<(muted: boolean) => void> = new Set();

  public subscribeMuteChange(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    listener(this.isMuted);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  private notifyMuteListeners(): void {
    this.muteListeners.forEach((listener) => listener(this.isMuted));
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && !this.isMuted) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.stopAllVoices();
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : this.volume, this.ctx.currentTime);
    }
    this.notifyMuteListeners();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getActiveVoiceCount(): number {
    return this.activeVoices.length;
  }

  public stopAllVoices(): void {
    this.lastPresetTime.clear();
    const voices = this.activeVoices.splice(0, this.activeVoices.length);
    for (const osc of voices) {
      const aux = this.auxVoices.get(osc);
      if (aux) {
        this.auxVoices.delete(osc);
        for (const sub of aux) {
          try {
            sub.stop();
            sub.disconnect();
          } catch {}
        }
      }
      try {
        osc.onended = null;
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already-stopped oscillator cleanup
      }
    }
  }

  /**
   * Generates custom retro tone with sample-accurate scheduling and clamped envelope.
   */
  public playTone(
    frequency: number,
    type: OscillatorType,
    durationMs: number,
    gainLevel: number = 0.3,
    frequencySlideTo?: number,
    delayMs: number = 0
  ): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    const output = this.getOutputNode();
    if (!ctx || !output) return;

    try {
      while (this.activeVoices.length >= AudioManager.MAX_VOICES) {
        const oldest = this.activeVoices.shift();
        if (oldest) {
          try {
            oldest.onended = null;
            oldest.stop();
            oldest.disconnect();
          } catch {}
        }
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const startTime = ctx.currentTime + Math.max(0, delayMs / 1000);
      const durationSec = Math.max(0.005, durationMs / 1000);
      const attackSec = Math.min(0.01, durationSec * 0.3);
      const attackEnd = startTime + attackSec;
      const endTime = startTime + durationSec;
      const safeGain = Math.max(0.002, gainLevel);

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(1, frequency), startTime);

      if (frequencySlideTo !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, frequencySlideTo),
          endTime
        );
      }

      // Clamped envelope ensures attackEnd < endTime even for ultra-short SFX (durationMs <= 10ms)
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(safeGain, attackEnd);
      gain.gain.exponentialRampToValueAtTime(0.001, endTime);

      osc.connect(gain);
      gain.connect(output);

      this.activeVoices.push(osc);
      osc.onended = () => {
        const idx = this.activeVoices.indexOf(osc);
        if (idx !== -1) {
          this.activeVoices.splice(idx, 1);
        }
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };

      osc.start(startTime);
      osc.stop(endTime + 0.02);
    } catch {
      // Ignore Web Audio context errors
    }
  }

  private playSequence(notes: readonly ScheduledNote[]): void {
    for (const n of notes) {
      this.playTone(n.frequency, n.type, n.durationMs, n.gainLevel ?? 0.25, n.frequencySlideTo, n.delayMs);
    }
  }

  private evictIfNeeded(): void {
    while (this.activeVoices.length >= AudioManager.MAX_VOICES) {
      const oldest = this.activeVoices.shift();
      if (oldest) {
        try {
          oldest.onended = null;
          oldest.stop();
          oldest.disconnect();
        } catch {}
      }
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer) return this.noiseBuffer;
    if (typeof ctx.createBuffer !== "function") return null;

    const length = Math.max(1, Math.floor(ctx.sampleRate || 44100));
    const buffer = ctx.createBuffer(1, length, length);
    const data = buffer.getChannelData(0);
    // Deterministic LCG noise fill so buffer creation avoids Math.random
    let state = 0x9e3779b9;
    for (let i = 0; i < length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      data[i] = (state / 4294967296) * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Plays filtered white noise burst (explosions, percussion, wind, static).
   */
  public playNoise(
    durationMs: number,
    filterType: BiquadFilterType = "lowpass",
    filterFreq: number = 800,
    gainLevel: number = 0.25,
    delayMs: number = 0
  ): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    const output = this.getOutputNode();
    if (!ctx || !output || typeof ctx.createBufferSource !== "function") return;

    const buffer = this.getNoiseBuffer(ctx);
    if (!buffer) return;

    try {
      this.evictIfNeeded();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = ctx.createGain();
      const startTime = ctx.currentTime + Math.max(0, delayMs / 1000);
      const durationSec = Math.max(0.005, durationMs / 1000);
      const attackSec = Math.min(0.01, durationSec * 0.3);
      const attackEnd = startTime + attackSec;
      const endTime = startTime + durationSec;
      const safeGain = Math.max(0.002, gainLevel);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(safeGain, attackEnd);
      gain.gain.exponentialRampToValueAtTime(0.001, endTime);

      if (typeof ctx.createBiquadFilter === "function") {
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(Math.max(20, filterFreq), startTime);
        source.connect(filter);
        filter.connect(gain);
      } else {
        source.connect(gain);
      }

      gain.connect(output);
      this.activeVoices.push(source);

      source.onended = () => {
        const idx = this.activeVoices.indexOf(source);
        if (idx !== -1) this.activeVoices.splice(idx, 1);
        try {
          source.disconnect();
          gain.disconnect();
        } catch {}
      };

      source.start(startTime);
      source.stop(endTime + 0.02);
    } catch {
      // Ignore Web Audio context errors
    }
  }

  /**
   * Plays 2-operator FM synthesis tone (bells, metallic impacts, harmonic sweeps).
   */
  public playFM(
    carrierFreq: number,
    modFreq: number,
    modIndex: number,
    durationMs: number,
    type: OscillatorType = "sine",
    gainLevel: number = 0.25,
    delayMs: number = 0
  ): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    const output = this.getOutputNode();
    if (!ctx || !output) return;

    try {
      this.evictIfNeeded();
      const carrier = ctx.createOscillator();
      const modulator = ctx.createOscillator();
      const modGain = ctx.createGain();
      const envGain = ctx.createGain();

      const startTime = ctx.currentTime + Math.max(0, delayMs / 1000);
      const durationSec = Math.max(0.005, durationMs / 1000);
      const attackSec = Math.min(0.01, durationSec * 0.3);
      const attackEnd = startTime + attackSec;
      const endTime = startTime + durationSec;
      const safeGain = Math.max(0.002, gainLevel);

      carrier.type = type;
      carrier.frequency.setValueAtTime(Math.max(1, carrierFreq), startTime);

      modulator.type = "sine";
      modulator.frequency.setValueAtTime(Math.max(0.1, modFreq), startTime);
      modGain.gain.setValueAtTime(Math.max(0, modIndex), startTime);

      envGain.gain.setValueAtTime(0.001, startTime);
      envGain.gain.linearRampToValueAtTime(safeGain, attackEnd);
      envGain.gain.exponentialRampToValueAtTime(0.001, endTime);

      modulator.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(envGain);
      envGain.connect(output);

      this.activeVoices.push(carrier);
      this.auxVoices.set(carrier, [modulator]);
      carrier.onended = () => {
        this.auxVoices.delete(carrier);
        const idx = this.activeVoices.indexOf(carrier);
        if (idx !== -1) this.activeVoices.splice(idx, 1);
        try {
          modulator.stop();
        } catch {}
        try {
          modulator.disconnect();
          modGain.disconnect();
          carrier.disconnect();
          envGain.disconnect();
        } catch {}
      };

      modulator.start(startTime);
      carrier.start(startTime);
      modulator.stop(endTime + 0.02);
      carrier.stop(endTime + 0.02);
    } catch {
      // Ignore Web Audio context errors
    }
  }

  // --- Retro Sound Presets ---

  private canTriggerPreset(key: string, minIntervalMs: number = 28): boolean {
    if (this.isMuted) return false;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const prev = this.lastPresetTime.get(key) ?? -Infinity;
    if (now - prev < minIntervalMs) return false;
    this.lastPresetTime.set(key, now);
    return true;
  }

  public playMove(): void {
    if (!this.canTriggerPreset("move", 25)) return;
    this.playTone(220, "square", 40, 0.15);
  }

  public playRotate(): void {
    if (!this.canTriggerPreset("rotate", 25)) return;
    this.playTone(330, "triangle", 60, 0.2, 440);
  }

  public playDrop(): void {
    if (!this.canTriggerPreset("drop", 30)) return;
    this.playTone(150, "square", 80, 0.25, 80);
  }

  public playJump(): void {
    if (!this.canTriggerPreset("jump", 35)) return;
    this.playTone(280, "square", 80, 0.2, 540);
  }

  public playCoin(): void {
    if (!this.canTriggerPreset("coin", 35)) return;
    this.playSequence([
      { frequency: 987.77, type: "square", durationMs: 70, gainLevel: 0.2, delayMs: 0 },
      { frequency: 1318.51, type: "square", durationMs: 120, gainLevel: 0.25, delayMs: 70 },
    ]);
  }

  public playLineClear(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    this.playSequence(
      notes.map((frequency, i) => ({
        frequency,
        type: "square" as const,
        durationMs: 90,
        gainLevel: 0.25,
        delayMs: i * 60,
      }))
    );
  }

  public playHit(): void {
    if (!this.canTriggerPreset("hit", 32)) return;
    this.playTone(400, "square", 50, 0.2, 100);
  }

  public playExplosion(): void {
    if (!this.canTriggerPreset("explosion", 45)) return;
    this.playTone(180, "sawtooth", 200, 0.3, 30);
  }

  public playGameOver(): void {
    const notes = [440, 415.3, 392, 349.23];
    this.playSequence(
      notes.map((frequency, i) => ({
        frequency,
        type: "sawtooth" as const,
        durationMs: 180,
        gainLevel: 0.3,
        delayMs: i * 150,
      }))
    );
  }

  public playLaser(): void {
    if (!this.canTriggerPreset("laser", 35)) return;
    this.playTone(880, "sawtooth", 70, 0.2, 110);
  }

  public playPowerUp(): void {
    const notes = [330, 392, 659, 523, 587, 784];
    this.playSequence(
      notes.map((frequency, i) => ({
        frequency,
        type: "triangle" as const,
        durationMs: 60,
        gainLevel: 0.2,
        delayMs: i * 45,
      }))
    );
  }

  public playVictory(): void {
    const notes = [587.33, 587.33, 587.33, 880];
    this.playSequence(
      notes.map((frequency, i) => ({
        frequency,
        type: "square" as const,
        durationMs: 100,
        gainLevel: 0.25,
        delayMs: i * 100,
      }))
    );
  }

  public destroy(): void {
    this.stopAllVoices();
    try {
      this.compressor?.disconnect();
      this.masterGain?.disconnect();
      this.ctx?.close();
    } catch {
      // Best-effort cleanup
    }
    // Null out refs so GC can collect
    (this as any).compressor = null;
    (this as any).ctx = null;
    (this as any).masterGain = null;
  }
}

let sharedAudio: AudioManager | null = null;

export function getAudioManager(): AudioManager {
  if (!sharedAudio) {
    sharedAudio = new AudioManager();
  }
  return sharedAudio;
}
