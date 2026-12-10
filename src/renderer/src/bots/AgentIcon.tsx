import { useId } from "react";
import type { AgentShape } from "@shared/agents";
import { BotEyes, cheerfulMoods, useMoodCycle, type Mood } from "./BotFace";

// Small stagger so a row of bots doesn't change expression in unison.
const offsetFor = (seed: string) =>
  ([...seed].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 7) * 330;

/** The body outline for each shape, on a 40 × 40 grid. */
function Body({ shape, fill }: { shape: AgentShape; fill: string }) {
  switch (shape) {
    case "circle":
      return <circle cx="20" cy="20.5" r="16.5" fill={fill} />;
    case "wide":
      return (
        <rect x="1.5" y="8.5" width="37" height="24" rx="12" fill={fill} />
      );
    case "tall":
      return <rect x="7" y="3" width="26" height="35" rx="9" fill={fill} />;
    case "hex":
      return (
        <path
          d="M20 3.5 34.5 11.75v17.5L20 37.5 5.5 29.25v-17.5Z"
          fill={fill}
          stroke={fill}
          strokeWidth="4"
          strokeLinejoin="round"
        />
      );
    case "ghost":
      return (
        <path
          d="M4.5 20a15.5 15.5 0 0 1 31 0v14.5q-2.6 3-5.2 0t-5.2 0-5.1 0-5.2 0-5.1 0-5.2 0Z"
          fill={fill}
        />
      );
    case "antenna":
      return (
        <path
          d="M18.6 4.6a3.2 3.2 0 1 1 2.8 0V9.5H26a9 9 0 0 1 9 9v8.5a9 9 0 0 1-9 9H14a9 9 0 0 1-9-9v-8.5a9 9 0 0 1 9-9h4.6Z"
          fill={fill}
        />
      );
    case "cat":
      return (
        <path
          d="M7.5 13 8.6 4.2q.4-1.8 2-.8L17 8.5h6l6.4-5.1q1.6-1 2 .8l1.1 8.8q3.5 3 3.5 8.5v4.5a10 10 0 0 1-10 10H14A10 10 0 0 1 4 26v-4.5q0-5.5 3.5-8.5Z"
          fill={fill}
        />
      );
    case "bear":
      return (
        <path
          d="M8 6.2a5.4 5.4 0 0 1 7.6 1.9 15.5 15.5 0 0 1 8.8 0A5.4 5.4 0 1 1 32 15.3 15.3 15.3 0 1 1 8 15.3 5.4 5.4 0 0 1 8 6.2Z"
          fill={fill}
        />
      );
    case "shield":
      return (
        <path
          d="M20 3.5 34 8.2V20q0 11-14 17Q6 31 6 20V8.2Z"
          fill={fill}
          stroke={fill}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      );
    case "cloud":
      return (
        <path
          d="M11 35.5a7.5 7.5 0 0 1-2.6-14.5A9.5 9.5 0 0 1 20.5 9.4a8.5 8.5 0 0 1 14 9.4A8.4 8.4 0 0 1 30 35.5Z"
          fill={fill}
        />
      );
    case "bunny":
      return (
        <path
          d="M10 13.6V4.5a3 3 0 0 1 6 0v8h8v-8a3 3 0 0 1 6 0v9.1a9.5 9.5 0 0 1 5 8.4v5a10 10 0 0 1-10 10H15A10 10 0 0 1 5 27v-5a9.5 9.5 0 0 1 5-8.4Z"
          fill={fill}
        />
      );
    default:
      return <rect x="4" y="5.5" width="32" height="30" rx="10" fill={fill} />;
  }
}

/**
 * A Kaamivo bot: glossy body, dark visor and glowing eyes.
 * Pass `mood` for a fixed expression, or `moods` to cycle through a set.
 * Active bots without either cycle through a cheerful default set.
 */
export default function AgentIcon({
  color,
  shape = "square",
  active = false,
  mood,
  moods,
  face,
}: {
  color: string;
  shape?: AgentShape;
  active?: boolean;
  mood?: Mood;
  moods?: readonly Mood[];
  /** the face the user picked for this agent: kept when nothing else is going on */
  face?: Mood;
}) {
  const id = useId().replace(/:/g, "");
  const sequence = mood
    ? [mood]
    : (moods ?? (face ? [face] : active ? cheerfulMoods : ["neutral"]));
  const current = useMoodCycle(sequence, { offset: offsetFor(color + id) });
  return (
    <svg
      className={`agent-icon${active ? " agent-icon-active" : ""}`}
      viewBox="0 0 40 40"
      aria-hidden="true"
      data-mood={current}
      data-shape={shape}
    >
      <defs>
        <radialGradient id={`${id}-shine`} cx="28%" cy="16%" r="80%">
          <stop stopColor="#fff" stopOpacity=".55" />
          <stop offset=".45" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".22" />
        </linearGradient>
      </defs>
      <g className="agent-icon-body">
        <Body shape={shape} fill={color} />
        <Body shape={shape} fill={`url(#${id}-shade)`} />
        <Body shape={shape} fill={`url(#${id}-shine)`} />
        <rect x="9" y="14" width="22" height="12" rx="6" fill="#121218" />
        <BotEyes mood={current} cx={20} cy={20} />
      </g>
    </svg>
  );
}
