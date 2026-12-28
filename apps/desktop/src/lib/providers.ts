export interface ProviderMeta {
  id: string;
  label: string;
  defaultModel: string;
  keyVar: string | null;
  keyUrl: string | null;
}

export const PROVIDERS: ProviderMeta[] = [
  {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-6-luna",
    keyVar: "OPENAI_API_KEY",
    keyUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "anthropic",
    label: "Anthropic",
    defaultModel: "claude-haiku-5-5",
    keyVar: "ANTHROPIC_API_KEY",
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    keyVar: "GEMINI_API_KEY",
    keyUrl: "https://aistudio.google.com/apikey",
  },
  {
    id: "xai",
    label: "xAI",
    defaultModel: "grok-4.7",
    keyVar: "XAI_API_KEY",
    keyUrl: "https://console.x.ai/",
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    defaultModel: "gemma4",
    keyVar: null,
    keyUrl: "https://ollama.com/download",
  },
];

export function providerMeta(id: string): ProviderMeta {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
}

export const DEFAULT_OLLAMA_URL = "http://localhost:11434";
