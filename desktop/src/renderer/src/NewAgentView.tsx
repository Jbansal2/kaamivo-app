import { useId, useState, type CSSProperties, type FormEvent } from "react";
import {
  AGENT_COLORS,
  AGENT_SHAPES,
  NAME_MAX,
  TITLE_MAX,
  PURPOSE_MAX,
  type Agent,
  type AgentShape,
} from "@shared/agents";
import { api } from "./api";
import AgentIcon from "./bots/AgentIcon";
import { Spinner } from "./Login";

const SHAPE_NAMES: Record<AgentShape, string> = {
  square: "Square",
  circle: "Round",
  wide: "Wide",
  tall: "Tall",
  hex: "Hexagon",
  ghost: "Ghost",
  antenna: "Antenna",
  cat: "Cat",
  bear: "Bear",
  shield: "Shield",
  cloud: "Cloud",
  bunny: "Bunny",
};

const RANDOM_NAMES = {
  female: [
    "Aria",
    "Maya",
    "Zoe",
    "Luna",
    "Nora",
    "Iris",
    "Ava",
    "Leah",
    "Tara",
    "Isha",
    "Nina",
    "Elena",
    "Kiara",
    "Sofia",
    "Diya",
    "Naina",
  ],
  male: [
    "Leo",
    "Milo",
    "Atlas",
    "Noah",
    "Finn",
    "Oscar",
    "Theo",
    "Liam",
    "Kabir",
    "Arjun",
    "Rohan",
    "Ishaan",
    "Aarav",
    "Dev",
    "Omar",
    "Felix",
  ],
};

const cleanError = (err: unknown) =>
  err instanceof Error
    ? err.message.replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        "",
      )
    : "Couldn't create the agent. Try again.";

/** Make a new agent: look, name, title and what it helps with. */
export default function NewAgentView({
  first,
  taken = [],
  onCreated,
}: {
  first: boolean;
  /** names already used by other agents: never suggested */
  taken?: string[];
  onCreated: (agent: Agent) => void;
}) {
  const id = useId();
  const [color, setColor] = useState<string>(AGENT_COLORS[6]);
  const [shape, setShape] = useState<AgentShape>("square");
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const randomName = (group: keyof typeof RANDOM_NAMES) => {
    const used = new Set(taken.map((n) => n.trim().toLowerCase()));
    const fresh = RANDOM_NAMES[group].filter(
      (candidate) => candidate !== name && !used.has(candidate.toLowerCase()),
    );
    const choices = fresh.length
      ? fresh
      : RANDOM_NAMES[group].filter((candidate) => candidate !== name);
    setName(choices[Math.floor(Math.random() * choices.length)]);
    setError("");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give your agent a name.");
    setError("");
    setBusy(true);
    try {
      const agent = await api().agents.create({
        name,
        title,
        purpose,
        color,
        shape,
      });
      onCreated(agent);
    } catch (err) {
      setError(cleanError(err));
      setBusy(false);
    }
  };

  return (
    <section
      className="new-agent"
      aria-label={first ? "Create your first agent" : "Create a new agent"}
    >
      <form className="new-agent-form" onSubmit={submit} noValidate>
        <span className="new-agent-preview">
          <AgentIcon color={color} shape={shape} active />
        </span>

        <div className="swatches" role="radiogroup" aria-label="Colour">
          {AGENT_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={`Colour ${i + 1}`}
              className={`swatch${color === c ? " is-on" : ""}`}
              style={{ "--swatch": c } as CSSProperties}
              onClick={() => setColor(c)}
            />
          ))}
        </div>

        <div className="shapes na-shapes" role="radiogroup" aria-label="Shape">
          {AGENT_SHAPES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={shape === s}
              aria-label={SHAPE_NAMES[s]}
              className={`shape-pick${shape === s ? " is-on" : ""}`}
              onClick={() => setShape(s)}
            >
              <AgentIcon color={color} shape={s} />
            </button>
          ))}
        </div>

        <div className="na-name-heading">
          <label className="na-label" htmlFor={`${id}-name`}>
            Name <span className="na-required">*</span>
          </label>
          <div className="na-random-names">
            <button type="button" onClick={() => randomName("female")}>
              Random female name
            </button>
            <button type="button" onClick={() => randomName("male")}>
              Random male name
            </button>
          </div>
        </div>
        <input
          id={`${id}-name`}
          className={`na-input${error && !name.trim() ? " has-error" : ""}`}
          value={name}
          maxLength={NAME_MAX}
          placeholder="e.g. Writing Partner"
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          autoFocus
        />

        <label className="na-label" htmlFor={`${id}-title-input`}>
          Job title
        </label>
        <input
          id={`${id}-title-input`}
          className="na-input"
          value={title}
          maxLength={TITLE_MAX}
          placeholder="e.g. Writing assistant"
          onChange={(e) => setTitle(e.target.value)}
        />

        <label className="na-label" htmlFor={`${id}-purpose`}>
          Role description
        </label>
        <input
          id={`${id}-purpose`}
          className="na-input"
          value={purpose}
          maxLength={PURPOSE_MAX}
          placeholder="e.g. Draft and improve my messages, keeping them clear and natural"
          onChange={(e) => setPurpose(e.target.value)}
        />

        {error && (
          <p className="login-error na-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="na-create" disabled={busy}>
          {busy ? (
            <>
              <Spinner /> Creating…
            </>
          ) : (
            "Create agent"
          )}
        </button>
      </form>
    </section>
  );
}
