// biome-ignore-all lint/a11y/useSemanticElements: provider/privacy pickers are custom radio groups and the model picker is an ARIA combobox.
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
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
// and connection tests bypass it. Credential material is hashed so raw keys
// never sit in cache keys, and a changed key still gets its own entry.
const MODEL_CACHE_TTL = 5 * 60 * 1000;
const modelCache = new Map<string, { at: number; models: ModelInfo[] }>();

function pruneModelCache(now = Date.now()) {
  for (const [key, entry] of modelCache) {
    if (now - entry.at >= MODEL_CACHE_TTL) modelCache.delete(key);
  }
}

function hashKey(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function describeError(t: Translate, err: unknown): ErrorNote {
  // Prefer a localized message for known backend error codes; unknown errors
  // fall back to their own message inside errorText rather than leaking raw
  // provider strings when a translation exists.
  const message = errorText(t, err);
  const hint = errorDetail(err);
  return { message, hint };
}

function discoveryPath(provider: string): string {
  return provider === "ollama" ? "/api/tags" : "/models";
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
  const listboxId = useId();
  const refreshId = useRef(0);
  const testId = useRef(0);
  const modelInputRef = useRef<HTMLInputElement>(null);
  const lastCloudProvider = useRef<string>("openai");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsAttempted, setModelsAttempted] = useState(false);
  const [modelsError, setModelsError] = useState<ErrorNote | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testError, setTestError] = useState<ErrorNote | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const provider = draft.provider ?? config.provider;
  const privacy = draft.privacy ?? config.privacy;
  const baseUrl = draft.baseUrl ?? "";
  const modelValue = draft.model ?? "";
  const meta = providerMeta(provider, catalog);
  const local = meta.local;
  const isOffline = privacy === "offline";
  const eligible = isOffline ? catalog.filter((p) => p.local) : catalog;
  const hasStoredKey = config.provider === provider && config.hasApiKey;
  const trimmedKey = apiKey.trim();
  const hasTypedKey = trimmedKey.length > 0;
  const hasKey = local || hasStoredKey || hasTypedKey;
  const effectiveBase = (baseUrl.trim() || meta.defaultBaseUrl).replace(/\/+$/, "");
  const discoveryUrl = effectiveBase ? `${effectiveBase}${discoveryPath(provider)}` : "";
  const credentialKey = hasTypedKey
    ? `typed-${hashKey(trimmedKey)}`
    : hasStoredKey
      ? "stored"
      : "none";
  const cacheKey = `${provider}|${privacy}|${effectiveBase}|${credentialKey}`;
  // Discover automatically for local servers, saved keys and newly entered
  // keys once they are long enough to be plausible. Debouncing below keeps
  // typing from firing a request per keystroke.
  // Never probe a partially typed key: auto-discovery is for saved
  // credentials and local runtimes. A freshly typed key uses the explicit
  // Refresh action or the connection test once the user is ready.
  const autoDiscover = local || (hasStoredKey && !hasTypedKey);

  useEffect(() => {
    if (!local) lastCloudProvider.current = provider;
  }, [local, provider]);

  const probe = useMemo<ProviderProbe>(
    () => ({
      provider,
      model: draft.model ?? "",
      baseUrl,
      ...(trimmedKey ? { apiKey: trimmedKey } : {}),
      privacy,
      temperature: draft.temperature ?? config.temperature,
      maxRetries: draft.maxRetries ?? config.maxRetries,
    }),
    [
      provider,
      draft.model,
      baseUrl,
      trimmedKey,
      privacy,
      draft.temperature,
      draft.maxRetries,
      config.temperature,
      config.maxRetries,
    ],
  );
  const probeRef = useRef(probe);
  probeRef.current = probe;
  // Explicit signature: never serialize the secret API key on every render.
  const probeSignature = `${probe.provider}|${probe.model ?? ""}|${probe.baseUrl ?? ""}|${
    probe.privacy
  }|${probe.temperature ?? ""}|${probe.maxRetries ?? ""}|${credentialKey}`;
  const cacheKeyRef = useRef(cacheKey);
  cacheKeyRef.current = cacheKey;

  const loadModels = useCallback(
    async (force = false) => {
      const key = cacheKeyRef.current;
      pruneModelCache();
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
        pruneModelCache();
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

  // Provider, policy or endpoint changes invalidate in-flight discovery and
  // results. The endpoint is the normalized value so typing trailing slashes
  // does not clear a useful list.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these fields intentionally reset local discovery state.
  useEffect(() => {
    refreshId.current += 1;
    setModels([]);
    setModelsAttempted(false);
    setModelsError(null);
    setModelsLoading(false);
    setModelOpen(false);
    setActiveIndex(-1);
  }, [provider, privacy, effectiveBase, credentialKey]);

  // Auto-discover when a saved key is available or the provider is local.
  // Endpoint changes are debounced so typing a gateway URL does not fire one
  // request per keystroke, and cached endpoints render immediately.
  useEffect(() => {
    if (!autoDiscover) return;
    pruneModelCache();
    const cached = modelCache.get(cacheKey);
    if (cached && Date.now() - cached.at < MODEL_CACHE_TTL) {
      setModels(cached.models);
      setModelsAttempted(true);
      setModelsError(null);
      setModelsLoading(false);
      return;
    }
    const timer = window.setTimeout(
      () => {
        void loadModels();
      },
      hasTypedKey ? 500 : 250,
    );
    return () => window.clearTimeout(timer);
  }, [autoDiscover, cacheKey, hasTypedKey, loadModels]);

  // Any edit invalidates a previous test verdict and ignores stale responses.
  // biome-ignore lint/correctness/useExhaustiveDependencies: probeSignature covers all probe inputs.
  useEffect(() => {
    testId.current += 1;
    setTesting(false);
    setTestResult(null);
    setTestError(null);
  }, [probeSignature]);

  useEffect(() => {
    return () => {
      refreshId.current += 1;
      testId.current += 1;
    };
  }, []);

  const normalizedQuery = modelValue.trim().toLowerCase();
  const filteredModels = useMemo(() => {
    if (!normalizedQuery) return models;
    return models.filter(
      (model) =>
        model.id.toLowerCase().includes(normalizedQuery) ||
        model.label.toLowerCase().includes(normalizedQuery),
    );
  }, [models, normalizedQuery]);
  const showDefaultOption = normalizedQuery.length === 0 && Boolean(meta.defaultModel);
  const optionOffset = showDefaultOption ? 1 : 0;
  const optionCount = optionOffset + filteredModels.length;
  const dropdownOpen =
    modelOpen && hasKey && (optionCount > 0 || normalizedQuery.length > 0 || modelsLoading);
  const hasExactMatch = models.some((model) => model.id.toLowerCase() === normalizedQuery);

  function chooseProvider(next: string) {
    if (next === provider) return;
    const nextMeta = providerMeta(next, catalog);
    setShowKey(false);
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
    } else if (local) {
      const remembered = lastCloudProvider.current;
      const nextProvider =
        catalog.find((p) => !p.local && p.id === remembered) ?? catalog.find((p) => !p.local);
      if (nextProvider && nextProvider.id !== provider) {
        onApiKeyChange("");
        patch({
          privacy: "cloud",
          provider: nextProvider.id,
          model: nextProvider.defaultModel,
          baseUrl: "",
        });
      } else {
        patch({ privacy: "cloud" });
      }
    } else {
      patch({ privacy: "cloud" });
    }
  }

  function handleProviderKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const key = event.key;
    if (
      key !== "ArrowRight" &&
      key !== "ArrowLeft" &&
      key !== "ArrowDown" &&
      key !== "ArrowUp" &&
      key !== "Home" &&
      key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    const rtl = document.documentElement.dir === "rtl";
    let next = index;
    if (key === "Home") next = 0;
    else if (key === "End") next = eligible.length - 1;
    else {
      const forward = key === "ArrowRight" || key === "ArrowDown";
      const delta = forward ? 1 : -1;
      const direction = rtl && (key === "ArrowRight" || key === "ArrowLeft") ? -delta : delta;
      next = (index + direction + eligible.length) % eligible.length;
    }
    const group = event.currentTarget.parentElement;
    group?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
    const item = eligible[next];
    if (item) chooseProvider(item.id);
  }

  function selectModel(next: string) {
    patch({ model: next });
    setModelOpen(false);
    setActiveIndex(-1);
    modelInputRef.current?.focus();
  }

  function handleModelKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (optionCount === 0) {
        setModelOpen(true);
        return;
      }
      setModelOpen(true);
      setActiveIndex((current) => {
        if (!modelOpen || current < 0) return 0;
        return current + 1 >= optionCount ? 0 : current + 1;
      });
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (optionCount === 0) return;
      setModelOpen(true);
      setActiveIndex((current) => {
        if (!modelOpen || current <= 0) return optionCount - 1;
        return current - 1;
      });
      return;
    }
    if (event.key === "Enter" && dropdownOpen) {
      if (activeIndex >= 0 && activeIndex < optionCount) {
        event.preventDefault();
        if (showDefaultOption && activeIndex === 0) {
          selectModel("");
        } else {
          const model = filteredModels[activeIndex - optionOffset];
          if (model) selectModel(model.id);
        }
        return;
      }
      if (normalizedQuery.length > 0) {
        // Keep the custom value already stored in the draft and dismiss the list.
        event.preventDefault();
        setModelOpen(false);
        setActiveIndex(-1);
      }
      return;
    }
    if (event.key === "Escape" && dropdownOpen) {
      event.preventDefault();
      setModelOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === "Home" && dropdownOpen && optionCount > 0) {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === "End" && dropdownOpen && optionCount > 0) {
      event.preventDefault();
      setActiveIndex(optionCount - 1);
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
    void openUrl(meta.keyUrl).catch((e) => {
      toast(errorText(t, e), "error");
    });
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
              disabled={disabled}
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
              disabled={disabled}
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
          {eligible.map((p, index) => {
            const selected = p.id === provider;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                className={`provider-card ${selected ? "is-selected" : ""}`}
                onClick={() => chooseProvider(p.id)}
                onKeyDown={(event) => handleProviderKeyDown(event, index)}
                disabled={disabled}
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
              {hasTypedKey ? (
                <span className="field-ok">
                  <Icon name="checkCircle" size={13} /> {t("settings.apiKeyNew")}
                </span>
              ) : hasStoredKey ? (
                <span className="field-ok">
                  <Icon name="checkCircle" size={13} /> {t("settings.apiKeyStored")}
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
          <div
            className={`input-affix-group ${hasTypedKey ? "has-two-actions" : "has-one-action"}`}
          >
            <input
              id={`${idPrefix}-key`}
              className="input has-actions"
              type={showKey ? "text" : "password"}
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
            <div className="input-affix-actions">
              {hasTypedKey && (
                <button
                  type="button"
                  className="input-affix-btn"
                  onClick={() => {
                    onApiKeyChange("");
                    setShowKey(false);
                  }}
                  aria-label={t("settings.apiKeyClear")}
                  title={t("settings.apiKeyClear")}
                  disabled={disabled}
                >
                  <Icon name="x" size={15} />
                </button>
              )}
              <button
                type="button"
                className="input-affix-btn"
                onClick={() => setShowKey((visible) => !visible)}
                aria-label={showKey ? t("settings.apiKeyHide") : t("settings.apiKeyShow")}
                aria-pressed={showKey}
                title={showKey ? t("settings.apiKeyHide") : t("settings.apiKeyShow")}
                disabled={disabled}
              >
                <Icon name={showKey ? "eyeOff" : "eye"} size={16} />
              </button>
            </div>
          </div>
        </Field>
      ) : (
        <div className="callout callout-info">
          <Icon name="cpu" size={18} />
          <p>
            {t("onboarding.ollamaHint", {
              url: effectiveBase,
              model: modelValue.trim() || meta.defaultModel,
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
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <div className="provider-model">
        <div className="provider-model-head">
          <div>
            <label className="field-label" htmlFor={`${idPrefix}-model`}>
              {t("settings.model")}
            </label>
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
        <div className="model-combobox">
          <div className={`input-affix-group ${modelValue ? "has-one-action" : ""}`}>
            <input
              ref={modelInputRef}
              id={`${idPrefix}-model`}
              className="input has-actions"
              role="combobox"
              aria-expanded={dropdownOpen}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={
                dropdownOpen && activeIndex >= 0 && activeIndex < optionCount
                  ? `${listboxId}-opt-${activeIndex}`
                  : undefined
              }
              aria-label={t("settings.model")}
              value={modelValue}
              onChange={(e) => {
                patch({ model: e.target.value });
                setModelOpen(true);
                setActiveIndex(-1);
              }}
              onFocus={() => setModelOpen(true)}
              onClick={() => setModelOpen(true)}
              onBlur={() => {
                setModelOpen(false);
                setActiveIndex(-1);
              }}
              onKeyDown={handleModelKeyDown}
              placeholder={meta.defaultModel || t("settings.modelSearchPlaceholder")}
              disabled={disabled}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
            />
            {modelValue && (
              <div className="input-affix-actions">
                <button
                  type="button"
                  className="input-affix-btn"
                  onClick={() => selectModel("")}
                  aria-label={t("settings.modelUseDefault")}
                  title={t("settings.modelUseDefault")}
                  disabled={disabled}
                >
                  <Icon name="x" size={15} />
                </button>
              </div>
            )}
          </div>
          {dropdownOpen && (
            <div
              id={listboxId}
              className="model-options model-options-popover"
              role="listbox"
              aria-label={t("settings.modelSearchAria")}
            >
              {showDefaultOption && (
                <button
                  type="button"
                  id={`${listboxId}-opt-0`}
                  role="option"
                  aria-selected={modelValue === ""}
                  tabIndex={-1}
                  className={`model-option is-default ${
                    activeIndex === 0 ? "is-active" : ""
                  } ${modelValue === "" ? "is-selected" : ""}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(0)}
                  onClick={() => selectModel("")}
                  disabled={disabled}
                >
                  <span className="model-option-text">
                    <strong>{t("settings.modelUseDefault")}</strong>
                    <small>{meta.defaultModel}</small>
                  </span>
                  {modelValue === "" && <Icon name="check" size={14} />}
                </button>
              )}
              {filteredModels.map((model, index) => {
                const optionIndex = index + optionOffset;
                const selected = modelValue === model.id;
                return (
                  <button
                    key={model.id}
                    id={`${listboxId}-opt-${optionIndex}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={-1}
                    className={`model-option ${activeIndex === optionIndex ? "is-active" : ""} ${
                      selected ? "is-selected" : ""
                    }`}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(optionIndex)}
                    onClick={() => selectModel(model.id)}
                    disabled={disabled}
                    title={model.id}
                  >
                    <span className="model-option-text">
                      <strong>{model.label}</strong>
                      {model.label !== model.id && <small>{model.id}</small>}
                    </span>
                    {model.vision === true && (
                      <span className="model-cap">{t("settings.visionCapability")}</span>
                    )}
                    {selected && <Icon name="check" size={14} />}
                  </button>
                );
              })}
              {normalizedQuery.length > 0 && !hasExactMatch && (
                <div className="model-options-empty" role="status">
                  {filteredModels.length === 0 && (
                    <p>{t("settings.modelSearchEmpty", { query: modelValue.trim() })}</p>
                  )}
                  <p className="model-options-hint">{t("settings.modelCustomHint")}</p>
                </div>
              )}
              {normalizedQuery.length === 0 &&
                filteredModels.length === 0 &&
                !showDefaultOption && (
                  <div className="model-options-empty" role="status">
                    <p>{modelsLoading ? t("settings.modelsLoading") : t("settings.modelsEmpty")}</p>
                  </div>
                )}
            </div>
          )}
        </div>
        <div className="provider-model-meta" aria-live="polite">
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
            <div className="provider-callout-body">
              <p>{modelsError.message}</p>
              {modelsError.hint && <p className="callout-sub">{modelsError.hint}</p>}
            </div>
            <Button
              size="sm"
              variant="ghost"
              icon="refresh"
              loading={modelsLoading}
              disabled={disabled || testing}
              onClick={() => void loadModels(true)}
            >
              {t("settings.modelsRetry")}
            </Button>
          </div>
        )}
        {discoveryUrl && (
          <p className="provider-endpoint">
            {t("settings.discoveryEndpoint", { url: discoveryUrl })}
          </p>
        )}
      </div>

      <div className="provider-actions">
        <Button
          variant="secondary"
          icon="sparkles"
          onClick={() => void handleTest()}
          loading={testing}
          disabled={disabled || !hasKey}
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
            <div className="provider-callout-body">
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
