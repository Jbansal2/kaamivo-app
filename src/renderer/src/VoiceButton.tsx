import { useEffect, useRef, useState } from "react";
import type { VoiceStatus } from "@shared/types";
import { api } from "./api";

type Phase = "idle" | "downloading" | "listening" | "working";

/** how many bars the live waveform shows */
const BARS = 28;
const QUIET = Array<number>(BARS).fill(0);

/** Recording → 16 kHz mono samples, which is what Whisper wants. */
async function toSamples(blob: Blob): Promise<Float32Array> {
  const ctx = new AudioContext();
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const length = Math.max(1, Math.ceil(audio.duration * 16000));
    const off = new OfflineAudioContext(1, length, 16000);
    const src = off.createBufferSource();
    src.buffer = audio;
    src.connect(off.destination);
    src.start();
    return (await off.startRendering()).getChannelData(0);
  } finally {
    void ctx.close();
  }
}

/** Follows the mic's loudness so the waveform moves with your voice. */
function meter(stream: MediaStream, onLevel: (level: number) => void) {
  let ctx: AudioContext | null = null;
  let raf = 0;
  try {
    ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 70) return;
      last = t;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += ((v - 128) / 128) ** 2;
      // speech is quiet in raw RMS; lift it so normal talking fills the bars
      onLevel(Math.min(1, Math.sqrt(sum / data.length) * 5));
    };
    raf = requestAnimationFrame(tick);
  } catch {
    // no audio graph (old WebView, tests): the waveform just stays still
  }
  return () => {
    cancelAnimationFrame(raf);
    void ctx?.close();
  };
}

/**
 * The mic in the message box, like OpenBot: the first press downloads the
 * voice model once; then talk while the waveform moves, press ✓ and the
 * words appear in the box (× throws the recording away). Speech never
 * leaves this PC.
 */
export default function VoiceButton({
  disabled,
  onText,
}: {
  disabled?: boolean;
  onText: (text: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [levels, setLevels] = useState<number[]>(QUIET);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const discard = useRef(false);
  const stopMeter = useRef<() => void>(() => {});

  useEffect(
    () =>
      api().voice.onProgress((s: VoiceStatus) => {
        if (s.downloading) setProgress(s.progress);
      }),
    [],
  );
  // let go of the mic if the chat closes mid-recording
  useEffect(
    () => () => {
      stopMeter.current();
      const r = recorder.current;
      if (r && r.state !== "inactive") {
        r.onstop = null;
        r.stop();
        r.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  const fail = (message: string) => {
    setPhase("idle");
    setError(message);
    window.setTimeout(() => setError(""), 4000);
  };

  const listen = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return fail(
        "Can't use the microphone. Allow it in Windows Settings → Privacy → Microphone.",
      );
    }
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream);
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      stopMeter.current();
      if (discard.current) return setPhase("idle");
      setPhase("working");
      try {
        const samples = await toSamples(new Blob(chunks, { type: r.mimeType }));
        const text = await api().voice.transcribe(samples);
        setPhase("idle");
        if (text) onText(text);
        else fail("Didn't catch that. Try again a little louder.");
      } catch {
        fail("Couldn't turn that into text. Try again.");
      }
    };
    recorder.current = r;
    discard.current = false;
    setLevels(QUIET);
    stopMeter.current = meter(stream, (level) =>
      setLevels((l) => [...l.slice(1), level]),
    );
    r.start();
    setPhase("listening");
  };

  const start = async () => {
    setError("");
    if (phase !== "idle") return;
    const status = await api().voice.status();
    if (!status.ready) {
      setProgress(status.progress);
      setPhase("downloading");
    }
    try {
      // downloads the model the first time; later it just warms the engine up
      await api().voice.prepare();
    } catch {
      return fail("Couldn't download the voice model. Check your internet.");
    }
    await listen();
  };

  const finish = (keep: boolean) => {
    discard.current = !keep;
    recorder.current?.stop();
  };

  if (phase === "listening" || phase === "working")
    return (
      <div className="voice-pill" role="group" aria-label="Voice typing">
        <div
          className={`voice-wave${phase === "working" ? " is-working" : ""}`}
          aria-hidden="true"
        >
          {levels.map((level, i) => (
            <span
              key={i}
              style={{ height: `${Math.round(3 + level * 17)}px` }}
            />
          ))}
        </div>
        {phase === "listening" ? (
          <span className="sr-only" role="status">
            Listening
          </span>
        ) : (
          <span className="sr-only" role="status">
            Typing what you said
          </span>
        )}
        <button
          type="button"
          className="voice-cancel"
          aria-label="Cancel voice typing"
          title="Cancel"
          disabled={phase === "working"}
          onClick={() => finish(false)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 7l10 10M17 7 7 17" />
          </svg>
        </button>
        <button
          type="button"
          className="voice-done"
          aria-label="Stop and type what I said"
          title="Done"
          disabled={phase === "working"}
          onClick={() => finish(true)}
        >
          {phase === "working" ? (
            <span className="voice-spin" aria-hidden="true" />
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 12.5 4 4 8-9" />
            </svg>
          )}
        </button>
      </div>
    );

  return (
    <div className="voice">
      {(phase === "downloading" || error) && (
        <span className={`voice-note${error ? " is-error" : ""}`} role="status">
          {error || `Downloading voice model ${progress}%`}
        </span>
      )}
      <button
        type="button"
        className="voice-btn"
        aria-label={
          phase === "downloading" ? "Downloading voice model" : "Voice typing"
        }
        title="Speak instead of typing"
        disabled={disabled || phase === "downloading"}
        onClick={() => void start()}
      >
        {phase === "downloading" ? (
          <span className="voice-spin" aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        )}
      </button>
    </div>
  );
}
