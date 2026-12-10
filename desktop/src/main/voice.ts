import {
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { VoiceStatus } from "@shared/types";

/**
 * Voice typing, like OpenBot: the first time the mic is used, a Whisper
 * model is downloaded once; after that speech becomes text on this PC
 * (nothing is sent anywhere). Whisper Small understands Hindi and English.
 */
const BASE =
  "https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/main/";
export const VOICE_FILES = [
  { name: "small-encoder.int8.onnx", size: 112_442_483 },
  { name: "small-decoder.int8.onnx", size: 262_226_114 },
  { name: "small-tokens.txt", size: 816_730 },
];
const TOTAL = VOICE_FILES.reduce((n, f) => n + f.size, 0);

type Recognizer = {
  createStream(): {
    acceptWaveform(w: { samples: Float32Array; sampleRate: number }): void;
  };
  decodeAsync(stream: unknown): Promise<unknown>;
  getResult(stream: unknown): { text: string };
};

export function createVoice(
  dataDir: string,
  onProgress: (status: VoiceStatus) => void,
  load: () => {
    OfflineRecognizer: { createAsync(c: unknown): Promise<Recognizer> };
  } = () =>
    // native addon; loaded only when someone actually uses the mic
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("sherpa-onnx-node"),
  download: typeof fetch = fetch,
) {
  const dir = join(dataDir, "voice", "whisper-small");
  let downloading: Promise<void> | null = null;
  let progress = 0;
  let recognizer: Promise<Recognizer> | null = null;

  const ready = () => VOICE_FILES.every((f) => existsSync(join(dir, f.name)));
  const status = (): VoiceStatus => ({
    ready: ready(),
    downloading: !!downloading,
    progress: ready() ? 100 : Math.floor((progress / TOTAL) * 100),
  });

  async function fetchAll() {
    mkdirSync(dir, { recursive: true });
    progress = 0;
    for (const f of VOICE_FILES) {
      const target = join(dir, f.name);
      if (existsSync(target)) {
        progress += f.size;
        continue;
      }
      const part = `${target}.part`;
      const res = await download(BASE + f.name);
      if (!res.ok || !res.body)
        throw new Error(
          "Couldn't download the voice model. Check your internet.",
        );
      const body = Readable.fromWeb(res.body as never);
      let last = 0;
      body.on("data", (chunk: Buffer) => {
        progress += chunk.length;
        const pct = Math.floor((progress / TOTAL) * 100);
        if (pct !== last) {
          last = pct;
          onProgress(status());
        }
      });
      await pipeline(body, createWriteStream(part));
      renameSync(part, target);
    }
  }

  return {
    status,
    /** download the model once; resolves when it's ready */
    prepare() {
      if (ready()) {
        // start loading the engine while the person is still talking
        getRecognizer().catch(() => {});
        return Promise.resolve(status());
      }
      downloading ??= fetchAll().finally(() => {
        downloading = null;
        onProgress(status());
      });
      return downloading.then(status);
    },
    /** 16 kHz mono samples → text */
    async transcribe(samples: Float32Array): Promise<string> {
      if (!ready()) throw new Error("The voice model isn't downloaded yet.");
      if (!samples.length) return "";
      const r = await getRecognizer();
      const stream = r.createStream();
      stream.acceptWaveform({ samples, sampleRate: 16000 });
      await r.decodeAsync(stream);
      return r.getResult(stream).text.trim();
    },
    /** throw away a broken download */
    reset() {
      rmSync(dir, { recursive: true, force: true });
    },
  };

  function getRecognizer() {
    recognizer ??= load()
      .OfflineRecognizer.createAsync({
        featConfig: { sampleRate: 16000, featureDim: 80 },
        modelConfig: {
          whisper: {
            encoder: join(dir, "small-encoder.int8.onnx"),
            decoder: join(dir, "small-decoder.int8.onnx"),
            language: "", // detect: Hindi, English, …
            task: "transcribe",
          },
          tokens: join(dir, "small-tokens.txt"),
          numThreads: Math.max(2, Math.min(4, cpus().length - 1)),
          provider: "cpu",
          debug: 0,
        },
      })
      .catch((err) => {
        recognizer = null;
        throw err;
      });
    return recognizer;
  }
}
