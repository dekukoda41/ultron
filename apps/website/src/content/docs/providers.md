---
title: Providers & models
description: Configure AI providers, validate connections, discover models dynamically and keep document processing local when needed.
---

ULTRON works with the AI provider and model you choose. The desktop provider manager and the CLI share the same configuration in `config.yaml`; credentials are stored separately in a private `.env` file beside it (mode `0600` on Unix) and are never written to the main configuration or logs.

## Supported providers

| Provider | Protocol | Default API root | Credential variable | Model discovery |
|---|---|---|---|---|
| OpenAI | OpenAI Responses API | `https://api.openai.com/v1` | `OPENAI_API_KEY` | `GET /models` |
| Anthropic | Anthropic Messages API | `https://api.anthropic.com/v1` | `ANTHROPIC_API_KEY` | `GET /models` |
| Google Gemini | Gemini `generateContent` API | `https://generativelanguage.googleapis.com/v1beta` | `GEMINI_API_KEY` | `GET /models` |
| xAI | OpenAI-compatible API | `https://api.x.ai/v1` | `XAI_API_KEY` | `GET /language-models`, falling back to `/models` |
| Ollama | Local Ollama API | `http://localhost:11434` | optional Bearer token | `GET /api/tags` |

Each provider has its own request format, authentication header and model-list shape. A custom base URL can be used for proxies or self-hosted endpoints that speak the same protocol; xAI and Ollama accept an optional key.

## Configure in the desktop app

Open **Settings → Processing** (or the first-run setup wizard) and use the provider manager:

1. Pick **Cloud** or **Offline** privacy mode.
2. Choose a provider and enter its API key. Stored keys are never shown again; type a new key only when rotating or changing provider.
3. Optionally adjust the base URL. Model discovery runs again when the endpoint changes.
4. Choose a model from the discovered list or type a model ID manually. The picker filters by model ID and label, shows vision capability when the provider reports it, and supports keyboard navigation.
5. Select **Test connection** to validate the credential and model. A successful test refreshes the model list.
6. Save the settings. Invalid combinations are validated before `config.yaml` and `.env` are written.

Models are discovered dynamically whenever the provider API supports it. Discovery is cached for five minutes per provider, endpoint, privacy mode and credential revision, and is triggered automatically for local Ollama and for a provider with a stored key. Discovery also reports the exact endpoint being queried and offers a retry action after an error.

## Configure from the CLI

```bash
# Cloud provider, key read from the environment (recommended)
ultron setup --provider anthropic --api-key-env ANTHROPIC_API_KEY \
  --company "Northwind Trading"

# Check the current configuration
ultron setup --check -o json

# Offline mode with a local Ollama model
ultron setup --offline --ollama-model gemma4 --company "Northwind Trading"
```

`ultron --help` and `ultron setup --help` list every provider and flag. In agent workflows, read keys from `--api-key-env` or `--api-key-stdin`; never place them on the command line.

## Connection testing and verification

- **Connection test** sends one small structured request using the selected provider, model, base URL, key, privacy mode, temperature and retry settings. It validates the full request/response path, not just port reachability, and reports the model and latency.
- The test request contains a fixed instruction (`ULTRON connection test. Return empty values for every field.`) and no document content. It may count as a provider API call.
- The test uses a 45-second timeout and disables retries so an unreachable endpoint fails promptly.
- For Ollama, start the server first (`ollama serve`) and pull the model (`ollama pull <model>`).

## Offline and local processing

`privacy: offline` (or `--offline` for one CLI run) keeps every request on your machine or local network:

- Only a local or LAN Ollama endpoint is accepted; cloud providers, remote deciders, proxies and redirects are rejected instead of silently falling back.
- Local OCR models can be downloaded once while online or imported on air-gapped machines.
- The provider manager switches to Ollama when you choose Offline and restores your previous cloud provider when you switch back.

See [Guide → Offline mode](../guide/#offline-mode) for the full checklist and the [examples directory](https://github.com/dekukoda41/ultron/tree/main/examples) for ready-made configuration recipes.

## Credentials and privacy

- API keys are written only to `.env` through `config_edit::write_env`; `config.yaml` stores a `${VARIABLE}` reference.
- Credentials are never logged, printed in diagnostics or included in PDF metadata.
- Document text, and page images only when local reading is insufficient, are sent to the selected provider. Use offline mode when documents must not leave the machine.
- Whitespace-only keys are rejected. Changing provider clears the previous provider's model and base URL overrides and points the configuration at the new provider's default key variable.

## Troubleshooting

| Symptom | What to check |
|---|---|
| `auth` error | Key is present, active and allowed to call the selected model; check the provider console for billing or spend limits. |
| `rate_limited` / `quota` | Wait for the provider limit window or check quota/billing. Retry-After is respected when the provider sends it. |
| Connection error or timeout | Base URL is reachable, proxy/firewall permits the host, and Ollama is running locally. |
| Model list is empty or discovery returns 404 | The API root or custom base URL may not expose a model-list endpoint. Type a model ID manually or restore the provider's default URL. |
| Model not found on generation | The provider may have retired or renamed the model. Refresh discovery and pick a current model. |
| Offline mode rejects the provider | Offline mode only permits a local/LAN Ollama endpoint. Switch provider or leave offline mode. |
| Vision not used | The selected model must be multimodal. ULTRON falls back to text-only extraction or local OCR when vision is unavailable. |
