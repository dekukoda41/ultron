import type { ProviderInfo } from "../types";

// The backend's `provider_catalog` command is the source of truth at runtime
// (labels, default models, key variables and key URLs). This copy is only the
// first-paint fallback while that command loads and for the browser demo.
export const FALLBACK_PROVIDERS: ProviderInfo[] = [
  {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-6-luna",
    defaultBaseUrl: "https://api.openai.com/v1",
    keyVar: "OPENAI_API_KEY",
    keyUrl: "https://platform.openai.com/api-keys",
    local: false,
  },
  {
    id: "anthropic",
    label: "Anthropic",
    defaultModel: "claude-haiku-5-5",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    keyVar: "ANTHROPIC_API_KEY",
    keyUrl: "https://console.anthropic.com/settings/keys",
    local: false,
  },
  {
    id: "gemini",
    label: "Google Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    keyVar: "GEMINI_API_KEY",
    keyUrl: "https://aistudio.google.com/apikey",
    local: false,
  },
  {
    id: "xai",
    label: "xAI",
    defaultModel: "grok-4.7",
    defaultBaseUrl: "https://api.x.ai/v1",
    keyVar: "XAI_API_KEY",
    keyUrl: "https://console.x.ai/",
    local: false,
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    defaultModel: "gemma4",
    defaultBaseUrl: "http://localhost:11434",
    keyVar: null,
    keyUrl: "https://ollama.com/download",
    local: true,
  },
];

// Kept as aliases for existing imports while callers migrate to catalog data.
export const PROVIDERS = FALLBACK_PROVIDERS;
export type ProviderMeta = ProviderInfo;

export function providerMeta(
  id: string,
  catalog: ProviderInfo[] = FALLBACK_PROVIDERS,
): ProviderInfo {
  const known = catalog.find((p) => p.id === id) ?? FALLBACK_PROVIDERS.find((p) => p.id === id);
  if (known) return known;
  // Never silently alias an unknown provider to an unrelated one: a stale
  // config should surface the missing entry instead of showing OpenAI's
  // endpoint, key hint and default model.
  return {
    id,
    label: id || "Provider",
    defaultModel: "",
    defaultBaseUrl: "",
    keyVar: null,
    keyUrl: null,
    local: id === "ollama",
  };
}

export const DEFAULT_OLLAMA_URL = "http://localhost:11434";
