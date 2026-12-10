import { Loading } from "./Login";
import { useEffect, useState } from "react";
import type { McpServer } from "@shared/types";
import { api } from "./api";

const cleanError = (err: unknown) =>
  err instanceof Error
    ? err.message.replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        "",
      )
    : "That didn't work.";

/** Marketplace → Apps → MCP servers: the user's own MCP servers. */
export default function McpServersPanel({ onBack }: { onBack: () => void }) {
  const [servers, setServers] = useState<McpServer[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<"http" | "stdio">("http");
  const [form, setForm] = useState({
    name: "",
    url: "",
    headers: "",
    command: "",
    args: "",
    env: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  useEffect(() => {
    void api().mcp.list().then(setServers);
  }, []);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      setServers(await api().mcp.add({ kind, ...form }));
      setAdding(false);
      setForm({
        name: "",
        url: "",
        headers: "",
        command: "",
        args: "",
        env: "",
      });
    } catch (err) {
      setError(cleanError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mcp-panel" aria-label="MCP servers">
      <div className="mcp-head">
        <button type="button" className="mcp-back" onClick={onBack}>
          ‹ Apps
        </button>
        <h2>MCP servers</h2>
        {!adding && (
          <button
            type="button"
            className="pill-btn pill-light"
            onClick={() => {
              setError("");
              setAdding(true);
            }}
          >
            + Add server
          </button>
        )}
      </div>
      <p className="mcp-intro">
        Add any MCP server. Agents on <strong>Claude (your account)</strong> get
        its tools, and you approve every tool call first. Tokens and secrets are
        encrypted with Windows on this PC.
      </p>

      {adding && (
        <form
          className="card mcp-form"
          aria-label="Add MCP server"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="mcp-kind" role="radiogroup" aria-label="Server type">
            {(
              [
                ["http", "URL (remote)"],
                ["stdio", "Command (on this PC)"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={kind === value}
                className={kind === value ? "is-on" : ""}
                onClick={() => setKind(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <label>
            <span>Name</span>
            <input
              autoFocus
              value={form.name}
              placeholder="e.g. notion"
              onChange={set("name")}
            />
          </label>
          {kind === "http" ? (
            <>
              <label>
                <span>Server URL</span>
                <input
                  value={form.url}
                  placeholder="https://example.com/mcp"
                  spellCheck={false}
                  onChange={set("url")}
                />
              </label>
              <label>
                <span>Headers (optional)</span>
                <textarea
                  rows={2}
                  spellCheck={false}
                  value={form.headers}
                  placeholder="Authorization: Bearer your-token"
                  onChange={set("headers")}
                />
                <small>One per line. Kept encrypted.</small>
              </label>
            </>
          ) : (
            <>
              <label>
                <span>Command</span>
                <input
                  value={form.command}
                  placeholder="npx"
                  spellCheck={false}
                  onChange={set("command")}
                />
              </label>
              <label>
                <span>Arguments</span>
                <input
                  value={form.args}
                  placeholder='-y @modelcontextprotocol/server-filesystem "C:\Users\me\Documents"'
                  spellCheck={false}
                  onChange={set("args")}
                />
              </label>
              <label>
                <span>Environment (optional)</span>
                <textarea
                  rows={2}
                  spellCheck={false}
                  value={form.env}
                  placeholder="API_KEY=…"
                  onChange={set("env")}
                />
                <small>
                  KEY=value, one per line. Kept encrypted. This command runs on
                  your PC when an agent replies, so only add servers you trust.
                </small>
              </label>
            </>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="vault-form-actions">
            <button
              type="button"
              className="btn"
              onClick={() => setAdding(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Adding…" : "Add server"}
            </button>
          </div>
        </form>
      )}

      <div className="card settings-list">
        {servers === null ? (
          <Loading />
        ) : servers.length === 0 ? (
          <div className="settings-row vault-empty">No MCP servers yet.</div>
        ) : (
          servers.map((s) => (
            <div key={s.id} className="settings-row mcp-row">
              <span className="settings-row-text">
                <span>
                  {s.name}
                  {s.hasSecret && <small className="mcp-lock"> · 🔒</small>}
                </span>
                <small
                  title={s.url ?? `${s.command} ${(s.args ?? []).join(" ")}`}
                >
                  {s.kind === "http"
                    ? s.url
                    : `${s.command} ${(s.args ?? []).join(" ")}`}
                </small>
              </span>
              <label className="ap-switch mcp-switch">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={`Use ${s.name}`}
                  checked={s.enabled}
                  onChange={async (e) =>
                    setServers(
                      await api().mcp.setEnabled(s.id, e.target.checked),
                    )
                  }
                />
              </label>
              {confirm === s.id ? (
                <span className="vault-confirm">
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={async () => {
                      setServers(await api().mcp.remove(s.id));
                      setConfirm(null);
                    }}
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setConfirm(null)}
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="pill-btn"
                  aria-label={`Remove ${s.name}`}
                  onClick={() => setConfirm(s.id)}
                >
                  Remove
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
