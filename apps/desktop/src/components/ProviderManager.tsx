// biome-ignore-all lint/a11y/useSemanticElements: provider and privacy pickers are custom radio groups.
import { openUrl } from "@tauri-apps/plugin-opener";
import { type MouseEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useApp } from "../app-context";
import { type Translate, useI18n } from "../i18n";
import { api, isTauri } from "../lib/api";
import { errorDetail, errorText } from "../lib/errors";
import { providerMeta } from "../lib/providers";
import type {
  ConfigUpdate,
  ConfigView,
  ModelInfo,
  ProviderInfo,
  ProviderProbe,
  TestResult,
} from "../types";
import { Icon } from "./Icons";
import { Button, Field } from "./ui";

interface ErrorNote {
  message: string;
  hint: string | null;
}

// Short-lived per-session discovery cache avoids repeating network requests
// whenever Settings/Onboarding remount for the same endpoint. Manual refresh
// and connection tests bypass it.
const MODEL_CACHE_TTL = 5 * 60 * 1000;
const modelCache = new Map<string, { at: number; models: ModelInfo[] }>();

function describeError(t: Translate, err: unknown): ErrorNote {
  const detail =
    err && typeof err === "object" ? (err as { message?: string; hint?: string | null }) : null;
  const message = detail?.message?.trim() || errorText(t, err);
  const hint = detail?.hint ?? errorDetail(err);
  return { message, hint };
}

/**
 * Shared provider manager used by Settings and Onboarding. Connection tests
 * and model discovery run against the current draft (including an unsaved key
 * or endpoint) through the backend probe command, so validating a provider
 * never has to write credentials to disk first.
 */
export function ProviderManager({
  config,
  draft,
  apiKey,
  onApiKeyChange,
  catalog,
  patch,
  showPrivacy = true,
  disabled = false,
  idPrefix = "set",
}: {
  config: ConfigView;
  draft: ConfigUpdate;
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  catalog: ProviderInfo[];
  patch: (partial: Partial<ConfigUpdate>) => void;
  showPrivacy?: boolean;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const { t } = useI18n();
  const { toast } = useApp();
  const modelListId = useId();
  const refreshId = useRef(0);
  const testId = useRef(0);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsAttempted, setModelsAttempted] = useState(false);
  const [modelsError, setModelsError] = useState<ErrorNote | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testError, setTestError] = useState<ErrorNote | null>(null);

  const provider = draft.provider ?? config.provider;
  const privacy = draft.privacy ?? config.privacy;
  const baseUrl = draft.baseUrl ?? "";
  const meta = providerMeta(provider, catalog);
  const local = meta.local;
  const isOffline = privacy === "offline";
  const eligible = isOffline ? catalog.filter((p) => p.local) : catalog;
  const hasStoredKey = config.provider === provider && config.hasApiKey;
  const hasKey = local || hasStoredKey || apiKey.trim().length > 0;
  const effectiveBase = (baseUrl.trim() || meta.defaultBaseUrl).replace(/\/+$/, "");
  const discoveryUrl = `${effectiveBase}${provider === "ollama" ? "/api/tags" : "/models"}`;

  const probe = useMemo<ProviderProbe>(
    () => ({
      provider,
      model: draft.model ?? "",
      baseUrl,
      ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      privacy,
      temperature: draft.temperature ?? config.temperature,
      maxRetries: draft.maxRetries ?? config.maxRetries,
    }),
    [
      provider,
      draft.model,
      baseUrl,
      apiKey,
      privacy,
      draft.temperature,
      draft.maxRetries,
      config.temperature,
      config.maxRetries,
    ],
  );
  const probeRef = useRef(probe);
  probeRef.current = probe;
  const probeSignature = JSON.stringify(probe);
  const cacheKey = `${provider}|${privacy}|${effectiveBase}`;
  const cacheKeyRef = useRef(cacheKey);
  cacheKeyRef.current = cacheKey;

  const loadModels = useCallback(
    async (force = false) => {
      const key = cacheKeyRef.current;
      if (!force) {
        const cached = modelCache.get(key);
        if (cached && Date.now() - cached.at < MODEL_CACHE_TTL) {
          setModels(cached.models);
          setModelsAttempted(true);
          setModelsError(null);
          setModelsLoading(false);
          return;
        }
      }
      const id = ++refreshId.current;
      setModelsLoading(true);
      setModelsAttempted(true);
      setModelsError(null);
      try {
        const list = await api.discoverModels(probeRef.current);
        if (id !== refreshId.current) return;
        setModels(list);
        modelCache.set(key, { at: Date.now(), models: list });
      } catch (e) {
        if (id !== refreshId.current) return;
        // Keep any previously discovered list; a transient failure must never
        // wipe the model picker or silently change the selected model.
        setModelsError(describeError(t, e));
      } finally {
        if (id === refreshId.current) setModelsLoading(false);
      }
    },
    [t],
  );

  // Provider or policy changes invalidate in-flight discovery and results.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these fields intentionally reset local discovery state.
  useEffect(() => {
    refreshId.current += 1;
    setModels([]);
    setModelsAttempted(false);
    setModelsError(null);
    setModelsLoading(false);
  }, [provider, privacy, baseUrl]);

  // Auto-discover when a saved key is available or the provider is local.
  // Typed keys are discovered on request (or automatically after a successful
  // connection test) so partial keys never trigger spurious requests.
  // biome-ignore lint/correctness/useExhaustiveDependencies: probe details are read through probeRef.
  useEffect(() => {
    if (!(local || hasStoredKey)) return;
    const cached = modelCache.get(cacheKey);
    if (cached && Date.now() - cached.at < MODEL_CACHE_TTL) {
      setModels(cached.models);
      setModelsAttempted(true);
      setModelsError(null);
    } else {
      void loadModels();
    }
  }, [provider, privacy, local, hasStoredKey, loadModels]);

  // Any edit invalidates a previous test verdict and ignores stale responses.
  // biome-ignore lint/correctness/useExhaustiveDependencies: probeSignature covers all probe inputs.
  useEffect(() => {
    testId.current += 1;
    setTestResult(null);
    setTestError(null);
  }, [probeSignature]);

  useEffect(() => {
    return () => {
      refreshId.current += 1;
      testId.current += 1;
    };
  }, []);

  function chooseProvider(next: string) {
    if (next === provider) return;
    const nextMeta = providerMeta(next, catalog);
    onApiKeyChange("");
    patch({
      provider: next,
      model: nextMeta.defaultModel,
      baseUrl: "",
    });
  }

  function choosePrivacy(next: "cloud" | "offline") {
    if (next === privacy) return;
    if (next === "offline") {
      const localProvider =
        catalog.find((p) => p.local && p.id === provider) ?? catalog.find((p) => p.local);
      if (localProvider) {
        if (localProvider.id !== provider) onApiKeyChange("");
        patch({
          privacy: "offline",
          provider: localProvider.id,
          model: localProvider.defaultModel,
          baseUrl: "",
        });
      } else {
        patch({ privacy: "offline" });
      }
    } else {
      patch({ privacy: "cloud" });
    }
  }

  async function handleTest() {
    if (disabled || testing || !hasKey) return;
    const id = ++testId.current;
    setTesting(true);
    setTestError(null);
    setTestResult(null);
    try {
      const result = await api.testConnection(probeRef.current);
      if (id !== testId.current) return;
      setTestResult(result);
      toast(t("onboarding.testOk", { model: result.model, ms: result.latencyMs }), "success");
      void loadModels(true);
    } catch (e) {
      if (id !== testId.current) return;
      setTestError(describeError(t, e));
    } finally {
      if (id === testId.current) setTesting(false);
    }
  }

  function openKeyPage(event: MouseEvent<HTMLAnchorElement>) {
    if (!meta.keyUrl || !isTauri()) return;
    event.preventDefault();
    void openUrl(meta.keyUrl).catch(() => {});
  }

  return (
    <div className="provider-manager">
      {showPrivacy && (
        <Field label={t("settings.privacy")}>
          <div className="choice-row">
            <button
              type="button"
              className={`choice-card ${!isOffline ? "is-selected" : ""}`}
              onClick={() => choosePrivacy("cloud")}
              aria-pressed={!isOffline}
            >
              <Icon name="cloud" size={18} />
              <span>
                <strong>{t("settings.privacyCloud")}</strong>
                <small>{t("settings.privacyCloudDesc")}</small>
              </span>
            </button>
            <button
              type="button"
              className={`choice-card ${isOffline ? "is-selected" : ""}`}
              onClick={() => choosePrivacy("offline")}
              aria-pressed={isOffline}
            >
              <Icon name="cpu" size={18} />
              <span>
                <strong>{t("settings.privacyOffline")}</strong>
                <small>{t("settings.privacyOfflineDesc")}</small>
              </span>
            </button>
          </div>
        </Field>
      )}

      <Field label={t("settings.provider")}>
        <div className="provider-cards" role="radiogroup" aria-label={t("settings.provider")}>
          {eligible.map((p) => {
            const selected = p.id === provider;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`provider-card ${selected ? "is-selected" : ""}`}
                onClick={() => chooseProvider(p.id)}
              >
                <span className="provider-monogram" data-provider={p.id} aria-hidden="true">
                  {p.label.slice(0, 1)}
                </span>
                <span className="provider-card-text">
                  <strong>{p.label}</strong>
                  <small>{p.local ? t("settings.providerLocal") : p.id}</small>
                </span>
                {selected && (
                  <span className="provider-card-check">
                    <Icon name="check" size={13} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Field>

      {!local ? (
        <Field
          label={
            <span className="label-row">
              {t("settings.apiKey")}
              {hasStoredKey ? (
                <span className="field-ok">
                  <Icon name="checkCircle" size={13} /> {t("settings.apiKeyStored")}
                </span>
              ) : apiKey.trim() ? (
                <span className="field-ok">
                  <Icon name="checkCircle" size={13} /> {t("settings.apiKeyNew")}
                </span>
              ) : (
                <span className="field-warn">
                  <Icon name="alert" size={13} /> {t("settings.apiKeyMissing")}
                </span>
              )}
              {meta.keyUrl && (
                <a
                  className="field-link"
                  href={meta.keyUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={openKeyPage}
                >
                  {t("onboarding.getKey")} <Icon name="external" size={12} />
                </a>
              )}
            </span>
          }
          hint={t("settings.apiKeyHint")}
          htmlFor={`${idPrefix}-key`}
        >
          <input
            id={`${idPrefix}-key`}
            className="input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            onChange={(e) => onApiKeyChange(e.target.value)}
            placeholder={
              hasStoredKey ? t("settings.apiKeyPlaceholder") : t("onboarding.apiKeyPlaceholder")
            }
            disabled={disabled}
            dir="ltr"
          />
        </Field>
      ) : (
        <div className="callout callout-info">
          <Icon name="cpu" size={18} />
          <p>
            {t("onboarding.ollamaHint", {
              url: effectiveBase,
              model: (draft.model ?? "").trim() || meta.defaultModel,
            })}
          </p>
        </div>
      )}

      <Field
        label={t("settings.baseUrl")}
        hint={isOffline ? t("settings.baseUrlOfflineHint") : t("settings.baseUrlHint")}
        htmlFor={`${idPrefix}-url`}
      >
        <input
          id={`${idPrefix}-url`}
          className="input"
          value={baseUrl}
          onChange={(e) => patch({ baseUrl: e.target.value })}
          placeholder={meta.defaultBaseUrl}
          disabled={disabled}
          dir="ltr"
        />
      </Field>

      <div className="provider-model">
        <div className="provider-model-head">
          <div>
            <span className="field-label">{t("settings.model")}</span>
            <p className="field-hint">{t("settings.modelPickerHint")}</p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon="refresh"
            loading={modelsLoading}
            disabled={!hasKey || disabled || testing}
            onClick={() => void loadModels(true)}
          >
            {modelsLoading ? t("settings.modelsLoading") : t("settings.modelsRefresh")}
          </Button>
        </div>
        <input
          id={`${idPrefix}-model`}
          className="input"
          list={modelListId}
          value={draft.model ?? ""}
          onChange={(e) => patch({ model: e.target.value })}
          placeholder={meta.defaultModel}
          disabled={disabled}
          dir="ltr"
        />
        <datalist id={modelListId}>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label !== m.id ? m.label : m.id}
            </option>
          ))}
        </datalist>
        <div className="provider-model-meta">
          {!hasKey ? (
            <span>{t("settings.modelsNeedKey")}</span>
          ) : modelsLoading ? (
            <span>{t("settings.modelsLoading")}</span>
          ) : modelsError ? null : models.length > 0 ? (
            <span className="field-ok">
              <Icon name="checkCircle" size={13} />{" "}
              {t("settings.modelsFound", { count: models.length })}
            </span>
          ) : modelsAttempted ? (
            <span>{t("settings.modelsEmpty")}</span>
          ) : (
            <span>{t("settings.modelsAuto")}</span>
          )}
        </div>
        {modelsError && (
          <div className="callout callout-error provider-callout" role="alert">
            <Icon name="alertCircle" size={17} />
            <div>
              <p>{modelsError.message}</p>
              {modelsError.hint && <p className="callout-sub">{modelsError.hint}</p>}
            </div>
          </div>
        )}
        {models.length > 0 && (
          <div className="model-options" role="listbox" aria-label={t("settings.model")}>
            {models.map((m) => {
              const selected = (draft.model ?? "") === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`model-option ${selected ? "is-selected" : ""}`}
                  onClick={() => patch({ model: m.id })}
                  disabled={disabled}
                  title={m.id}
                >
                  <span className="model-option-text">
                    <strong>{m.label}</strong>
                    {m.label !== m.id && <small>{m.id}</small>}
                  </span>
                  {m.vision === true && (
                    <span className="model-cap">{t("settings.visionCapability")}</span>
                  )}
                  {selected && <Icon name="check" size={14} />}
                </button>
              );
            })}
          </div>
        )}
        <p className="provider-endpoint">
          {t("settings.discoveryEndpoint", { url: discoveryUrl })}
        </p>
      </div>

      <div className="provider-actions">
        <Button
          variant="secondary"
          icon="sparkles"
          onClick={() => void handleTest()}
          loading={testing}
          disabled={disabled || !hasKey || modelsLoading}
        >
          {testing ? t("common.testing") : t("common.test")}
        </Button>
        {testResult && (
          <div className="callout callout-success provider-callout" role="status">
            <Icon name="checkCircle" size={17} />
            <p>
              {t("onboarding.testOk", {
                model: testResult.model,
                ms: testResult.latencyMs,
              })}
            </p>
          </div>
        )}
        {testError && (
          <div className="callout callout-error provider-callout" role="alert">
            <Icon name="alertCircle" size={17} />
            <div>
              <p>{t("settings.testFailedTitle")}</p>
              <p className="callout-sub">{testError.message}</p>
              {testError.hint && <p className="callout-sub">{testError.hint}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
