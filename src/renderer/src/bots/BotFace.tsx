import { useEffect, useState, type ReactNode } from "react";
import "./bot-face.css";

export const moods = [
  "neutral",
  "happy",
  "wink",
  "surprised",
  "thinking",
  "love",
  "sleepy",
  "sad",
] as const;
export type Mood = (typeof moods)[number];

/** A friendly loop of expressions for bots that are "alive" on the page. */
export const cheerfulMoods: Mood[] = [
  "neutral",
  "happy",
  "thinking",
  "wink",
  "neutral",
  "surprised",
  "love",
  "happy",
];

const EYE_X = 4.5;

// Each eye is drawn around (0, 0) in a unit box roughly 4 wide and 5 tall.
const pill = <rect x={-1.3} y={-2.5} width={2.6} height={5} rx={1.3} />;
const arcUp = <path className="bot-eye-line" d="M-2 1.3Q0-2.7 2 1.3" />;
const arcDown = <path className="bot-eye-line" d="M-2-.2Q0 1.9 2-.2" />;
const heart = <path d="M0 2.5C-3.3.3-2.7-2.6 0-1.1 2.7-2.6 3.3.3 0 2.5Z" />;

function eye(mood: Mood, side: -1 | 1): { shape: ReactNode; blink: boolean } {
  switch (mood) {
    case "happy":
      return { shape: arcUp, blink: false };
    case "wink":
      return side < 0
        ? { shape: pill, blink: false }
        : { shape: arcUp, blink: false };
    case "surprised":
      return { shape: <circle r={2.35} />, blink: true };
    case "thinking":
      return {
        shape: <rect x={-0.4} y={-3} width={2.4} height={3.8} rx={1.2} />,
        blink: true,
      };
    case "love":
      return { shape: heart, blink: false };
    case "sleepy":
      return { shape: arcDown, blink: false };
    case "sad":
      return {
        shape: (
          <>
            <rect x={-1.2} y={-0.9} width={2.4} height={3.4} rx={1.2} />
            <path
              className="bot-eye-line"
              d={side < 0 ? "M-2.1-2.4 1.6-3.6" : "M2.1-2.4-1.6-3.6"}
            />
          </>
        ),
        blink: true,
      };
    default:
      return { shape: pill, blink: true };
  }
}

/**
 * Glowing visor eyes. Draws both eyes centred on (cx, cy); `scale` 1 puts the
 * eyes 9 units apart, which suits a 40-unit icon.
 */
export function BotEyes({
  mood,
  cx,
  cy,
  scale = 1,
  color = "#bff4ff",
}: {
  mood: Mood;
  cx: number;
  cy: number;
  scale?: number;
  color?: string;
}) {
  return (
    <g
      className={`bot-eyes bot-mood-${mood}`}
      transform={`translate(${cx} ${cy}) scale(${scale})`}
      fill={color}
      style={{ color }}
      stroke={color}
    >
      {([-1, 1] as const).map((side) => {
        const { shape, blink } = eye(mood, side);
        return (
          <g key={`${mood}${side}`} transform={`translate(${side * EYE_X} 0)`}>
            <g className="bot-eye-pop">
              <g className={blink ? "bot-eye-blink" : undefined}>
                <g className="bot-eye-glow">{shape}</g>
                {shape}
              </g>
            </g>
          </g>
        );
      })}
      {mood === "sleepy" && (
        <text className="bot-zzz" x={EYE_X + 2.6} y={-2.4}>
          z
        </text>
      )}
    </g>
  );
}

const reducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Steps through `sequence` every `interval` ms. Returns the first mood and
 * stays still when the visitor prefers reduced motion or `enabled` is false.
 */
export function useMoodCycle(
  sequence: readonly Mood[],
  { interval = 2600, offset = 0, enabled = true } = {},
): Mood {
  const [step, setStep] = useState(0);
  const length = sequence.length;
  useEffect(() => {
    if (!enabled || length < 2 || reducedMotion()) return;
    let timer: number | undefined;
    const start = window.setTimeout(() => {
      setStep((s) => s + 1);
      timer = window.setInterval(() => setStep((s) => s + 1), interval);
    }, interval + offset);
    return () => {
      window.clearTimeout(start);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [length, interval, offset, enabled]);
  if (!enabled || reducedMotion()) return sequence[0];
  return sequence[step % sequence.length];
}
