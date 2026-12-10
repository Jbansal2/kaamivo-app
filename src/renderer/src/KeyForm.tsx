import { useState } from "react";
import { providerById, type ProviderId } from "@shared/models";
import type { KeyStatus } from "@shared/types";
import { api } from "./api";

/** Add, replace or remove the API key for one provider. */
export default function KeyForm({
  provider,
  keys,
  onKeys,
  onSaved,
}: {
  provider: ProviderId;
  keys: KeyStatus;
  onKeys: (keys: KeyStatus) => void;
  onSaved?: () => void;
}) {
  const info = providerById(provider)!;
  const saved = keys[provider];
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputId = `key-${provider}`;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      onKeys(await api().keys.set(provider, value.trim()));
      setValue("");
      setEditing(false);
      onSaved?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace(
              /^Error invoking remote method '[^']+': (Error: )?/,
              "",
            )
          : "Couldn't save the key.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (saved && !editing)
    return (
      <div className="key-row">
        <span className="key-saved">
          <i className="ok-dot" /> Key saved · encrypted on this PC
        </span>
        <button type="button" className="btn" onClick={() => setEditing(true)}>
          Replace
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={async () => onKeys(await api().keys.remove(provider))}
        >
          Remove
        </button>
      </div>
    );

  return (
    <form
      className="key-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) void save();
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        {info.name} API key
      </label>
      <input
        id={inputId}
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder={`Paste your ${info.name.split(" ")[0]} key (${info.keyHint})`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="submit"
        className="btn btn-primary"
        disabled={!value.trim() || busy}
      >
        {busy ? "Saving…" : "Save key"}
      </button>
      {saved && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setEditing(false)}
        >
          Cancel
        </button>
      )}
      <button
        type="button"
        className="link-btn"
        onClick={() => void api().openExternal(info.keyUrl)}
      >
        Get a key ↗
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
