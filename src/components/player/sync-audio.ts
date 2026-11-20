"use client";

/**
 * Colector VAD (Voice Activity Detection) pentru Sync to Audio.
 * Folosește MediaElementAudioSourceNode + AudioWorklet pentru a preleva
 * enveloapa RMS a audio-ului DIN video element (sursa HLS este same-origin
 * prin proxy — deci nu există taint CORS pentru sursele native Wing).
 */

export interface VadSession {
  stop(): void;
  getEnvelope(): Float32Array;
  hopMs: number;
}

const WORKLET_CODE = `
class VadTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this._sum = 0;
    this._count = 0;
    this._samplesPerHop = Math.floor(sampleRate / 20); // hop 50ms
    this.port.onmessage = (e) => {
      if (e.data === 'stop') this.port.postMessage({ done: true });
    };
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0]) {
      const channel = input[0];
      for (let i = 0; i < channel.length; i++) {
        this._sum += channel[i] * channel[i];
        this._count++;
        if (this._count >= this._samplesPerHop) {
          const rms = Math.sqrt(this._sum / this._count);
          this.port.postMessage({ rms }, []);
          this._sum = 0;
          this._count = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('vad-tap', VadTap);
`;

export async function startVadCapture(
  video: HTMLVideoElement,
  maxSeconds: number,
  onProgress: (ratio: number) => void
): Promise<VadSession | null> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    await ctx.resume();

    const source = ctx.createMediaElementSource(video);
    const workletUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: "application/javascript" }));
    await ctx.audioWorklet.addModule(workletUrl);
    URL.revokeObjectURL(workletUrl);

    const node = new AudioWorkletNode(ctx, "vad-tap");
    const envelope: number[] = [];
    const startTime = performance.now();

    node.port.onmessage = (event: MessageEvent) => {
      const data = event.data as { rms?: number };
      if (typeof data.rms === "number") {
        envelope.push(data.rms);
        const elapsed = (performance.now() - startTime) / 1000;
        onProgress(Math.min(1, elapsed / maxSeconds));
      }
    };

    // audio-ul rămâne audibil: source → worklet (tap) și source → destination
    const muteGain = ctx.createGain();
    muteGain.gain.value = 1;
    source.connect(node);
    source.connect(muteGain);
    muteGain.connect(ctx.destination);

    const interval = window.setInterval(() => {
      const elapsed = (performance.now() - startTime) / 1000;
      if (elapsed >= maxSeconds) {
        node.port.postMessage("stop");
      }
    }, 250);

    return {
      hopMs: 50,
      getEnvelope() {
        window.clearInterval(interval);
        try {
          node.disconnect();
          source.disconnect();
          muteGain.disconnect();
        } catch {
          // deja deconectat
        }
        ctx.close().catch(() => undefined);
        return Float32Array.from(envelope);
      },
      stop() {
        window.clearInterval(interval);
        node.port.postMessage("stop");
        window.setTimeout(() => {
          try {
            node.disconnect();
            source.disconnect();
            muteGain.disconnect();
            ctx.close().catch(() => undefined);
          } catch {
            // ignori
          }
        }, 150);
      },
    };
  } catch {
    // Browsere care blochează MediaElementSource (de ex. HLS nativ Safari):
    // semnalăm indisponibilitatea, nu blocăm playerul.
    return null;
  }
}
