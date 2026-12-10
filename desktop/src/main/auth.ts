import { randomInt } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Account, CodeRequest, VerifyResult } from "@shared/types";
import type { Store } from "./store";

/** Digits in a sign-in code. */
export const CODE_LENGTH = 8;
/** How long a code works for. */
export const CODE_TTL_MS = 10 * 60_000;
/** Wait this long before sending another code to the same email. */
export const RESEND_AFTER_MS = 60_000;
/** Wrong guesses allowed before a code stops working. */
export const MAX_ATTEMPTS = 5;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Pending = {
  code: string;
  expires: number;
  sentAt: number;
  attempts: number;
};
type SavedAccount = Account & { createdAt: string };

/** "jitendra.bansal@x.com" → "Jitendra Bansal" */
export function nameFromEmail(email: string) {
  const local = email.split("@")[0].replace(/\d+$/, "");
  const words = local.split(/[._\-+]+/).filter(Boolean);
  if (!words.length) return email.split("@")[0];
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

/**
 * Email sign-in with one-time codes. There is no mail service yet, so this
 * runs in demo mode: the code is handed back to the window to show on screen
 * instead of being emailed. Swap `deliver` for a real sender later.
 */
export function createAuth({
  dir,
  store,
  now = () => Date.now(),
  newCode = () => String(randomInt(0, 100_000_000)).padStart(CODE_LENGTH, "0"),
}: {
  dir: string;
  store: Store;
  now?: () => number;
  newCode?: () => string;
}) {
  const file = join(dir, "accounts.json");
  let accounts: Record<string, SavedAccount> = {};
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) accounts = raw;
  } catch {
    accounts = {};
  }
  const save = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(accounts, null, 2), "utf8");
    renameSync(`${file}.tmp`, file);
  };
  const pending = new Map<string, Pending>();
  const clean = (email: unknown) =>
    typeof email === "string" ? email.trim().toLowerCase() : "";

  return {
    requestCode(rawEmail: unknown): CodeRequest {
      const email = clean(rawEmail);
      if (!EMAIL.test(email) || email.length > 254)
        throw new Error("Enter a valid email address.");
      const t = now();
      const existing = pending.get(email);
      // asking again too soon re-shows the same code instead of a new one
      if (
        existing &&
        t - existing.sentAt < RESEND_AFTER_MS &&
        t < existing.expires
      )
        return {
          email,
          isNew: !accounts[email],
          demoCode: existing.code,
          resendInMs: RESEND_AFTER_MS - (t - existing.sentAt),
        };
      const code = newCode();
      pending.set(email, {
        code,
        expires: t + CODE_TTL_MS,
        sentAt: t,
        attempts: 0,
      });
      return {
        email,
        isNew: !accounts[email],
        demoCode: code,
        resendInMs: RESEND_AFTER_MS,
      };
    },

    verifyCode(rawEmail: unknown, rawCode: unknown): VerifyResult {
      const email = clean(rawEmail);
      const code =
        typeof rawCode === "string" ? rawCode.replace(/\s/g, "") : "";
      const entry = pending.get(email);
      if (!entry) return { ok: false, error: "Ask for a code first." };
      if (now() > entry.expires) {
        pending.delete(email);
        return { ok: false, error: "That code has expired. Send a new one." };
      }
      if (code !== entry.code) {
        entry.attempts += 1;
        if (entry.attempts >= MAX_ATTEMPTS) {
          pending.delete(email);
          return { ok: false, error: "Too many wrong tries. Send a new code." };
        }
        const left = MAX_ATTEMPTS - entry.attempts;
        return {
          ok: false,
          error: `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.`,
        };
      }
      pending.delete(email);
      // no account for this email yet: create one now
      const created = !accounts[email];
      if (created) {
        accounts[email] = {
          email,
          name: nameFromEmail(email),
          createdAt: new Date(now()).toISOString(),
        };
        save();
      }
      const { name } = accounts[email];
      const settings = store.updateSettings({ account: { name, email } });
      return { ok: true, created, settings };
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;
