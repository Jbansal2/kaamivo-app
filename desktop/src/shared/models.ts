// AI providers and suggested models. Any model ID can be typed in Settings,
// so new models work without an app update.

export type ProviderId =
  | "claudecode"
  | "anthropic"
  | "openai"
  | "gemini"
  | "xai"
  | "mistral"
  | "openrouter"
  | "deepseek"
  | "moonshot"
  | "groq"
  | "together"
  | "perplexity"
  | "ollama"
  | "codex"
  | "geminicli"
  | "lmstudio";

/** Which wire format a provider speaks. Most speak OpenAI's chat format. */
export type ProviderApi = "anthropic" | "openai" | "gemini" | "cli";

export type Provider = {
  id: ProviderId;
  name: string;
  /** short name for chips and menus */
  short: string;
  api: ProviderApi;
  /**
   * Base URL for OpenAI-style providers, up to (not including)
   * "/chat/completions". Left out for the three built-in APIs.
   */
  base?: string;
  keyHint: string;
  keyUrl: string;
  models: string[];
  /** shown in the main list; the rest sit under "More providers" */
  featured?: boolean;
  /** can sign in with the provider's own account instead of pasting a key */
  login?: boolean;
  /** brand-neutral badge colour for the provider's letter */
  color: string;
  /** runs on this computer (Ollama, LM Studio): no key, models found live */
  local?: boolean;
  /** one line on what it's for, shown under its name */
  purpose?: string;
  /** commands for the setup steps (account and local providers) */
  setup?: {
    install?: string;
    signIn?: string;
    /** for local servers: how to start it */
    start?: string;
    /** a first model to download (local servers) */
    pull?: string;
    download?: string;
    needsNode?: boolean;
  };
};

export const providers: Provider[] = [
  {
    // the person's own Claude plan, through the Claude Code app they signed in to
    id: "claudecode",
    name: "Claude (your account)",
    short: "Claude",
    api: "cli",
    keyHint: "",
    keyUrl: "https://claude.com/product/claude-code",
    models: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"],
    featured: true,
    color: "#d97757",
    purpose: "Use your Claude subscription. No key needed.",
    setup: {
      install: "irm https://claude.ai/install.ps1 | iex",
      signIn: "claude",
    },
  },
  {
    // the person's ChatGPT plan, through the Codex app they signed in to
    id: "codex",
    name: "ChatGPT (your plan)",
    short: "ChatGPT",
    api: "cli",
    keyHint: "",
    keyUrl: "https://developers.openai.com/codex/cli",
    models: ["auto", "gpt-5"],
    featured: true,
    color: "#10a37f",
    purpose: "Use your ChatGPT plan with Codex. No key needed.",
    setup: {
      install: "npm install -g @openai/codex",
      signIn: "codex login",
      needsNode: true,
    },
  },
  {
    // the person's Google account, through the Gemini CLI they signed in to
    id: "geminicli",
    name: "Gemini (Google account)",
    short: "Gemini",
    api: "cli",
    keyHint: "",
    keyUrl: "https://github.com/google-gemini/gemini-cli",
    models: ["auto", "gemini-2.5-pro", "gemini-2.5-flash"],
    featured: true,
    color: "#4285f4",
    purpose: "Sign in with Google. Free daily limit, no key needed.",
    setup: {
      install: "npm install -g @google/gemini-cli",
      signIn: "gemini",
      needsNode: true,
    },
  },
  {
    id: "anthropic",
    name: "Claude (Anthropic)",
    short: "Claude",
    api: "anthropic",
    keyHint: "sk-ant-…",
    keyUrl: "https://console.anthropic.com/settings/keys",
    models: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"],
    featured: true,
    color: "#d97757",
  },
  {
    id: "openai",
    name: "OpenAI",
    short: "OpenAI",
    api: "openai",
    keyHint: "sk-…",
    keyUrl: "https://platform.openai.com/api-keys",
    models: ["gpt-5", "gpt-5-mini"],
    featured: true,
    color: "#e5e5e5",
  },
  {
    id: "gemini",
    name: "Gemini (Google)",
    short: "Gemini",
    api: "gemini",
    keyHint: "AIza…",
    keyUrl: "https://aistudio.google.com/apikey",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
    featured: true,
    color: "#6d9cf2",
  },
  {
    id: "xai",
    name: "Grok (xAI)",
    short: "Grok",
    api: "openai",
    base: "https://api.x.ai/v1",
    keyHint: "xai-…",
    keyUrl: "https://console.x.ai",
    models: ["grok-4", "grok-3-mini"],
    featured: true,
    color: "#a3a3a3",
  },
  {
    id: "mistral",
    name: "Mistral",
    short: "Mistral",
    api: "openai",
    base: "https://api.mistral.ai/v1",
    keyHint: "your Mistral key",
    keyUrl: "https://console.mistral.ai/api-keys",
    models: ["mistral-large-latest", "mistral-small-latest"],
    featured: true,
    color: "#f2702a",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    short: "DeepSeek",
    api: "openai",
    base: "https://api.deepseek.com/v1",
    keyHint: "sk-…",
    keyUrl: "https://platform.deepseek.com/api_keys",
    models: ["deepseek-chat", "deepseek-reasoner"],
    featured: true,
    color: "#4d6bfe",
  },
  {
    id: "moonshot",
    name: "Kimi (Moonshot)",
    short: "Kimi",
    api: "openai",
    base: "https://api.moonshot.ai/v1",
    keyHint: "sk-…",
    keyUrl: "https://platform.moonshot.ai/console/api-keys",
    models: ["kimi-latest"],
    featured: true,
    color: "#5b8def",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    short: "OpenRouter",
    api: "openai",
    base: "https://openrouter.ai/api/v1",
    keyHint: "sk-or-…",
    keyUrl: "https://openrouter.ai/keys",
    models: ["openrouter/auto"],
    featured: true,
    login: true,
    color: "#8b8fa3",
  },
  {
    id: "groq",
    name: "Groq",
    short: "Groq",
    api: "openai",
    base: "https://api.groq.com/openai/v1",
    keyHint: "gsk_…",
    keyUrl: "https://console.groq.com/keys",
    models: ["llama-3.3-70b-versatile"],
    color: "#f55036",
  },
  {
    id: "together",
    name: "Together AI",
    short: "Together",
    api: "openai",
    base: "https://api.together.xyz/v1",
    keyHint: "your Together key",
    keyUrl: "https://api.together.ai/settings/api-keys",
    models: ["meta-llama/Llama-3.3-70B-Instruct-Turbo"],
    color: "#0f6fff",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    short: "Perplexity",
    api: "openai",
    base: "https://api.perplexity.ai",
    keyHint: "pplx-…",
    keyUrl: "https://www.perplexity.ai/settings/api",
    models: ["sonar", "sonar-pro"],
    color: "#20b8cd",
  },
  {
    id: "ollama",
    name: "Ollama (on this PC)",
    short: "Ollama",
    api: "openai",
    base: "http://localhost:11434/v1",
    keyHint: "",
    keyUrl: "https://ollama.com/download",
    models: ["llama3.2"],
    color: "#d4d4d4",
    local: true,
    featured: true,
    purpose: "Models you run with Ollama on this computer. No key needed.",
    setup: {
      download: "https://ollama.com/download",
      start: "ollama serve",
      pull: "ollama pull llama3.2",
    },
  },
  {
    id: "lmstudio",
    name: "LM Studio (on this PC)",
    short: "LM Studio",
    api: "openai",
    base: "http://localhost:1234/v1",
    keyHint: "",
    keyUrl: "https://lmstudio.ai/download",
    models: ["local-model"],
    color: "#6b5cff",
    local: true,
    purpose: "Models from the LM Studio app. Start its local server first.",
    setup: {
      download: "https://lmstudio.ai/download",
      start: "lms server start",
    },
  },
];

export const providerById = (id: string) => providers.find((p) => p.id === id);

/** Signs in on its own (an account app) or runs on this PC: no key to paste. */
export const noKeyNeeded = (id: string) => {
  const p = providerById(id);
  return !!p && (p.api === "cli" || !!p.local);
};

/** Replaces a provider's model list with what was found live (Ollama, LM Studio). */
export function setLiveModels(id: string, models: string[]) {
  const p = providerById(id);
  if (!p || !models.length) return;
  p.models.splice(0, p.models.length, ...models);
}

export type ModelChoice = { provider: ProviderId; model: string };

export const defaultModel: ModelChoice = {
  provider: "anthropic",
  model: "claude-sonnet-5-5",
};
