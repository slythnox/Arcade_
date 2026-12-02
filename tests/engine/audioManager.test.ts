import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AudioManager } from "@/engine/audio/AudioManager";

function createFakeAudioContext() {
  const createdOscillators: Array<{
    type: OscillatorType;
    frequency: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> };
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];

  const createdGains: Array<{
    gain: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      linearRampToValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const compressor = {
    threshold: { setValueAtTime: vi.fn() },
    knee: { setValueAtTime: vi.fn() },
    ratio: { setValueAtTime: vi.fn() },
    attack: { setValueAtTime: vi.fn() },
    release: { setValueAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  };

  const createdBufferSources: Array<{
    buffer: unknown;
    loop: boolean;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];

  class FakeAudioContext {
    public currentTime = 10.0;
    public sampleRate = 8000;
    public state: AudioContextState = "running";
    public destination = {};
    public resume = vi.fn();
    public close = vi.fn();

    public createBuffer(_channels: number, length: number) {
      const arr = new Float32Array(length);
      return { getChannelData: () => arr };
    }

    public createBufferSource() {
      const src = {
        buffer: null as unknown,
        loop: false,
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        onended: null as (() => void) | null,
      };
      createdBufferSources.push(src);
      return src;
    }

    public createBiquadFilter() {
      return {
        type: "lowpass",
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }

    public createGain() {
      const g = {
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdGains.push(g);
      return g;
    }

    public createDynamicsCompressor() {
      return compressor;
    }

    public createOscillator() {
      const osc = {
        type: "square" as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        start: vi.fn(),
        stop: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        onended: null as (() => void) | null,
      };
      createdOscillators.push(osc);
      return osc;
    }
  }

  return { FakeAudioContext, createdOscillators, createdGains, createdBufferSources, compressor };
}

describe("AudioManager — Web Audio scheduling, envelope clamping, compressor & voice cap", () => {
  let fake: ReturnType<typeof createFakeAudioContext>;

  beforeEach(() => {
    fake = createFakeAudioContext();
    vi.stubGlobal("window", { AudioContext: fake.FakeAudioContext });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("schedules multi-note sequences via ctx.currentTime offsets without setTimeout", () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    const audio = new AudioManager();

    audio.playLineClear();

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    expect(fake.createdOscillators).toHaveLength(4);
    expect(fake.createdOscillators[0].start).toHaveBeenCalledWith(10.0);
    expect(fake.createdOscillators[1].start).toHaveBeenCalledWith(10.06);
    expect(fake.createdOscillators[2].start).toHaveBeenCalledWith(10.12);
    expect(fake.createdOscillators[3].start).toHaveBeenCalledWith(10.18);

    audio.destroy();
  });

  it("clamps attack time so ultra-short tones (durationMs <= 10) never invert envelope timestamps", () => {
    const audio = new AudioManager();
    audio.playTone(440, "sine", 5, 0.25);

    // Gains[0] is masterGain, Gains[1] is note envelope gain
    const envGain = fake.createdGains[1];
    const attackCallTime = envGain.gain.linearRampToValueAtTime.mock.calls[0][1];
    const decayCallTime = envGain.gain.exponentialRampToValueAtTime.mock.calls[0][1];

    expect(attackCallTime).toBeLessThan(decayCallTime);
    expect(decayCallTime).toBeCloseTo(10.005);

    audio.destroy();
  });

  it("routes voices through DynamicsCompressorNode, caps polyphony at 20 voices, and cleans up on stopAllVoices()", () => {
    const audio = new AudioManager();

    for (let i = 0; i < 25; i++) {
      audio.playTone(200 + i * 10, "square", 500, 0.1);
    }

    // Master compressor was connected to masterGain
    expect(fake.compressor.connect).toHaveBeenCalledTimes(1);
    // Voice limit capped active voices to 20, stopping the oldest 5
    expect(audio.getActiveVoiceCount()).toBe(20);
    expect(fake.createdOscillators[0].stop).toHaveBeenCalled();
    expect(fake.createdOscillators[4].stop).toHaveBeenCalled();

    audio.stopAllVoices();
    expect(audio.getActiveVoiceCount()).toBe(0);
    expect(fake.createdOscillators[24].stop).toHaveBeenCalled();

    audio.destroy();
  });

  it("supports playNoise() and playFM() tracked inside voice cap & stopAllVoices()", () => {
    const audio = new AudioManager();

    audio.playNoise(120, "bandpass", 1200, 0.2);
    expect(fake.createdBufferSources).toHaveLength(1);
    expect(audio.getActiveVoiceCount()).toBe(1);

    audio.playFM(440, 110, 80, 150, "sine", 0.25);
    expect(fake.createdOscillators).toHaveLength(2); // carrier + modulator
    expect(audio.getActiveVoiceCount()).toBe(2);

    audio.stopAllVoices();
    expect(audio.getActiveVoiceCount()).toBe(0);
    expect(fake.createdBufferSources[0].stop).toHaveBeenCalled();

    audio.destroy();
  });
});
