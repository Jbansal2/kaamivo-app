import { Loading } from "./Login";
import { useCallback, useEffect, useRef, useState } from "react";
import type { VaultItem } from "@shared/types";
import { api } from "./api";
import { useDismiss } from "./useDismiss";

type Adding = "login" | "secret" | "env" | null;

const cleanError = (err: unknown) =>
  err instanceof Error
    ? err.message.replace(
        /^Error invoking remote method '[^']+': (Error: )?/,
        "",
      )
    : "That didn't work.";

/** Settings → Vault: logins and secrets agents can type but never read. */
export default function VaultPanel({ onOpenAi }: { onOpenAi: () => void }) {
  const [items, setItems] = useState<VaultItem[] | null>(null);
  const [adding, setAdding] = useState<Adding>(null);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    site: "",
    username: "",
    secret: "",
    env: "",
  });
  const menuWrap = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenu(false), []);
  useDismiss(menuWrap, menu, closeMenu);

  useEffect(() => {
    void api().vault.list().then(setItems);
  }, []);

  const start = (kind: Adding) => {
    setMenu(false);
    setError("");
    setForm({ name: "", site: "", username: "", secret: "", env: "" });
    setAdding(kind);
  };
  const save = async () => {
    setError("");
    setBusy(true);
    try {
      const next =
        adding === "env"
          ? await api().vault.addEnv(form.env)
          : await api().vault.add({
              kind: adding === "login" ? "login" : "secret",
              name: form.name,
              site: form.site,
              username: form.username,
              secret: form.secret,
            });
      setItems(next);
      setAdding(null);
    } catch (err) {
      setError(cleanError(err));
    } finally {
      setBusy(false);
      // never keep a typed secret around longer than needed
      setForm((f) => ({ ...f, secret: "", env: "" }));
    }
  };
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <>
      <div className="settings-group-row">
        <h2 className="settings-group">Saved logins and secrets</h2>
        <div className="vault-add" ref={menuWrap}>
          <button
            type="button"
            className="pill-btn"
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            Add ⌄
          </button>
          {menu && (
            <div className="vault-menu" role="menu" aria-label="Add to Vault">
              <button
                type="button"
                role="menuitem"
                onClick={() => start("login")}
              >
                Add a login
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => start("secret")}
              >
                Add a secret
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => start("env")}
              >
                Paste a .env file
              </button>
            </div>
          )}
        </div>
      </div>

      {adding && (
        <form
          className="card vault-form"
          aria-label={
            adding === "login"
              ? "New login"
              : adding === "secret"
                ? "New secret"
                : "Paste a .env file"
          }
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {adding === "env" ? (
            <label>
              <span>.env text</span>
              <textarea
                rows={6}
                spellCheck={false}
                placeholder={"API_KEY=...\nDATABASE_URL=..."}
                value={form.env}
                onChange={set("env")}
              />
              <small>
                Each KEY=value line becomes a secret with that name.
              </small>
            </label>
          ) : (
            <>
              <label>
                <span>Name</span>
                <input
                  autoFocus
                  value={form.name}
                  placeholder={
                    adding === "login" ? "e.g. Gmail" : "e.g. Stripe key"
                  }
                  onChange={set("name")}
                />
              </label>
              {adding === "login" && (
                <>
                  <label>
                    <span>Website or app</span>
                    <input
                      value={form.site}
                      placeholder="e.g. mail.google.com"
                      onChange={set("site")}
                    />
                  </label>
                  <label>
                    <span>Username or email</span>
                    <input
                      value={form.username}
                      autoComplete="off"
                      onChange={set("username")}
                    />
                  </label>
                </>
              )}
              <label>
                <span>{adding === "login" ? "Password" : "Secret"}</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.secret}
                  onChange={set("secret")}
                />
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
              onClick={() => setAdding(null)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}

      <div className="card settings-list">
        {items === null ? (
          <Loading />
        ) : items.length === 0 ? (
          <div className="settings-row vault-empty">Nothing saved yet.</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="settings-row vault-row">
              <span className="provider-logo" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  {item.kind === "login" ? (
                    <path d="M14.5 9.5a4 4 0 1 1-1.2-2.8M13.3 6.7 21 14.4V17h-2.5v2H16v-2.5l-4.2-4.2" />
                  ) : (
                    <>
                      <rect x="5" y="10" width="14" height="11" rx="2" />
                      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                    </>
                  )}
                </svg>
              </span>
              <span className="settings-row-text">
                <span>{item.name}</span>
                <small>
                  {item.kind === "login"
                    ? [item.username, item.site].filter(Boolean).join(" · ") ||
                      "Login"
                    : "Secret"}
                </small>
              </span>
              {confirm === item.id ? (
                <span className="vault-confirm">
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={async () => {
                      setItems(await api().vault.remove(item.id));
                      setConfirm(null);
                    }}
                  >
                    Delete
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
                  aria-label={`Delete ${item.name}`}
                  onClick={() => setConfirm(item.id)}
                >
                  Delete
                </button>
              )}
            </div>
          ))
        )}
      </div>
      <p className="vault-note">
        Agents get passwords typed into the page, never as text. Each one is
        encrypted with Windows and stays on this PC.
      </p>

      <h2 className="settings-group">More</h2>
      <div className="card settings-list">
        <button type="button" className="settings-row" onClick={onOpenAi}>
          <span className="settings-row-text">
            <span>AI and app keys</span>
            <small>Keys Kaamivo uses itself are in AI.</small>
          </span>
          <span className="settings-row-end">›</span>
        </button>
        <div className="settings-row">
          <span className="settings-row-text">
            <span>Connect a password manager</span>
            <small>Let agents use logins from your password manager.</small>
          </span>
          <button type="button" className="btn" disabled>
            Coming soon
          </button>
        </div>
      </div>
    </>
  );
}
