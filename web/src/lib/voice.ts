export type VoicePhase = "idle" | "connecting" | "listening" | "speaking" | "failed";

type Handlers = {
  onPhase: (phase: VoicePhase) => void;
  onUserText: (text: string) => void;
  onAssistantText: (text: string) => void;
};

function floatTo16(input: Float32Array) {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const sample = Math.max(-1, Math.min(1, input[i] ?? 0));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return out;
}

function resample(input: Float32Array, fromRate: number, toRate: number) {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const length = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const index = i * ratio;
    const left = Math.floor(index);
    const right = Math.min(input.length - 1, left + 1);
    const mix = index - left;
    out[i] = (input[left] ?? 0) * (1 - mix) + (input[right] ?? 0) * mix;
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export class VoiceSession {
  private ws: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private playAt = 0;
  private closed = false;
  private assistant = "";

  constructor(private handlers: Handlers) {}

  async start(token: string, instructions: string) {
    this.handlers.onPhase("connecting");
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.context = new AudioContext();
    const ws = new WebSocket("wss://api.grok.com/v1/realtime?model=grok-voice-latest", [
      `xai-client-secret.${token}`,
    ]);
    this.ws = ws;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("timeout")), 15000);
      ws.onopen = () => {
        ws.send(JSON.stringify({
          type: "session.update",
          session: {
            voice: "celeste",
            instructions,
            turn_detection: { type: "server_vad" },
            audio: {
              input: {
                format: { type: "audio/pcm", rate: 24000 },
                transcription: { language_hint: "ru" },
              },
              output: { format: { type: "audio/pcm", rate: 24000 } },
            },
          },
        }));
      };
      ws.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("socket"));
      };
      ws.onmessage = (event) => {
        const payload = JSON.parse(String(event.data)) as { type?: string; delta?: string; transcript?: string; error?: { message?: string } };
        if (payload.type === "session.updated") {
          window.clearTimeout(timer);
          this.handlers.onPhase("listening");
          this.capture();
          resolve();
        }
        if (payload.type === "error" && payload.error?.message?.toLowerCase().includes("voice")) {
          ws.send(JSON.stringify({ type: "session.update", session: { voice: "eve" } }));
        }
        if (payload.type === "input_audio_buffer.speech_started") this.handlers.onPhase("listening");
        if (payload.type === "conversation.item.input_audio_transcription.completed" && payload.transcript) {
          this.handlers.onUserText(payload.transcript);
        }
        if (payload.type === "response.output_audio.delta" || payload.type === "response.audio.delta") {
          if (payload.delta) {
            this.handlers.onPhase("speaking");
            this.play(payload.delta);
          }
        }
        if (payload.type === "response.output_audio_transcript.delta" && payload.delta) {
          this.assistant += payload.delta;
        }
        if (payload.type === "response.done") {
          if (this.assistant.trim()) this.handlers.onAssistantText(this.assistant.trim());
          this.assistant = "";
          this.handlers.onPhase("listening");
        }
      };
      ws.onclose = () => {
        if (!this.closed) this.handlers.onPhase("failed");
      };
    });
  }

  stop() {
    this.closed = true;
    this.processor?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.ws?.close();
    void this.context?.close();
    this.handlers.onPhase("idle");
  }

  private capture() {
    if (!this.context || !this.stream) return;
    const source = this.context.createMediaStreamSource(this.stream);
    const processor = this.context.createScriptProcessor(4096, 1, 1);
    this.processor = processor;
    processor.onaudioprocess = (event) => {
      if (this.ws?.readyState !== WebSocket.OPEN || !this.context) return;
      const input = event.inputBuffer.getChannelData(0);
      const resampled = resample(input, this.context.sampleRate, 24000);
      const pcm = floatTo16(resampled);
      const bytes = new Uint8Array(pcm.buffer);
      this.ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: bytesToBase64(bytes) }));
    };
    const mute = this.context.createGain();
    mute.gain.value = 0;
    source.connect(processor);
    processor.connect(mute);
    mute.connect(this.context.destination);
  }

  private play(delta: string) {
    if (!this.context) return;
    const bytes = base64ToBytes(delta);
    const samples = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    const buffer = this.context.createBuffer(1, samples.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = (samples[i] ?? 0) / 0x8000;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    const startAt = Math.max(this.context.currentTime, this.playAt);
    source.start(startAt);
    this.playAt = startAt + buffer.duration;
  }
}

export async function recordClip(maxMs: number, signal: AbortSignal) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
  });
  recorder.start();
  const timer = window.setTimeout(() => {
    if (recorder.state !== "inactive") recorder.stop();
  }, maxMs);
  const onAbort = () => {
    if (recorder.state !== "inactive") recorder.stop();
  };
  signal.addEventListener("abort", onAbort);
  const blob = await stopped;
  window.clearTimeout(timer);
  signal.removeEventListener("abort", onAbort);
  stream.getTracks().forEach((track) => track.stop());
  return blob;
}

export async function blobToBase64(blob: Blob) {
  const buffer = await blob.arrayBuffer();
  return bytesToBase64(new Uint8Array(buffer));
}
