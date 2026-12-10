import { useState } from "react";
import { suggestions } from "@shared/agents";
import { providers, type ProviderId } from "@shared/models";
import type { KeyStatus } from "@shared/types";
import AgentIcon from "./bots/AgentIcon";
import KeyForm from "./KeyForm";
import ProviderLogo from "./ProviderLogo";

/** First run: meet the crew and add an API key. */
export default function Welcome({
  keys,
  onKeys,
  onDone,
}: {
  keys: KeyStatus;
  onKeys: (keys: KeyStatus) => void;
  onDone: () => void;
}) {
  const [provider, setProvider] = useState<ProviderId>("anthropic");
  const hasAny = Object.values(keys).some(Boolean);

  return (
    <div className="welcome">
      <div className="titlebar" />
      <div className="welcome-inner">
        <div className="welcome-bots" aria-hidden="true">
          {suggestions.map((a, i) => (
            <span
              key={a.name}
              className="welcome-bot"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <AgentIcon color={a.color} shape={a.shape} active />
            </span>
          ))}
        </div>
        <h1>
          Meet your crew<span className="brand-dot">.</span>
        </h1>
        <p className="welcome-lead">
          Create AI teammates for the work you do. Put them in a team and they
          hand work to each other, with your OK.
        </p>

        <div className="card welcome-card">
          <h2>Connect your AI account</h2>
          <p className="card-sub">
            Kaamivo runs on your own API key. It's encrypted with Windows and
            stays on this PC.
          </p>
          <div className="segmented" role="tablist" aria-label="AI provider">
            {providers
              .filter((p) => p.api !== "cli")
              .slice(0, 3)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={provider === p.id}
                  className={provider === p.id ? "is-active" : ""}
                  onClick={() => setProvider(p.id)}
                >
                  <ProviderLogo id={p.id} />
                  {p.name}
                  {keys[p.id] && <span className="tab-check"> ✓</span>}
                </button>
              ))}
            <select
              aria-label="More AI providers"
              className="segmented-more"
              value={
                providers
                  .filter((p) => p.api !== "cli")
                  .slice(0, 3)
                  .some((p) => p.id === provider)
                  ? ""
                  : provider
              }
              onChange={(e) =>
                e.target.value && setProvider(e.target.value as typeof provider)
              }
            >
              <option value="">More…</option>
              {providers
                .filter((p) => p.api !== "cli")
                .slice(3)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {keys[p.id] ? " ✓" : ""}
                  </option>
                ))}
            </select>
          </div>
          <KeyForm
            key={provider}
            provider={provider}
            keys={keys}
            onKeys={onKeys}
          />
        </div>

        <div className="welcome-actions">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={onDone}
            disabled={!hasAny}
          >
            Start working
          </button>
          {!hasAny && (
            <button type="button" className="link-btn" onClick={onDone}>
              Skip for now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
