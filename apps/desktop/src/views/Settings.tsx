// biome-ignore-all lint/a11y/useSemanticElements: custom styled radio/button groups use ARIA roles.
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Theme, useApp } from "../app-context";
import { BrandMark, Icon } from "../components/Icons";
import { ProviderManager } from "../components/ProviderManager";
import { Badge, Button, Field, Segmented, Spinner, Switch } from "../components/ui";
import { LANGUAGES, type Lang, useI18n } from "../i18n";
import { api, isTauri } from "../lib/api";
import { errorDetail, errorText } from "../lib/errors";
import type { ConfigUpdate, ConfigView, OcrStatus, ToggleName } from "../types";

type Tab = "general" | "processing" | "naming" | "about";

const DATE_FORMATS = ["%Y%m%d", "%Y-%m-%d", "%d.%m.%Y", "%Y-%m-%d_%H%M"];

const OUTPUT_LANGUAGES = ["English", "French", "Arabic", "German", "Spanish", "Dutch"];

function draftFromConfig(c: ConfigView): ConfigUpdate {
  return {
    provider: c.provider,
    model: c.model,
    baseUrl: c.baseUrl,
    temperature: c.temperature,
    maxRetries: c.maxRetries,
    privacy: c.privacy,
    profile: c.profile,
    companyNames: [...c.companyNames],
    outputLanguage: c.outputLanguage,
    dateFormat: c.dateFormat,
    amountFormat: c.amountFormat,
    decimalSeparator: c.decimalSeparator,
    enrichEnabled: c.enrichEnabled,
    autoLearn: c.autoLearn,
    decider: c.decider,
    promptExtension: c.promptExtension,
    ocr: c.ocr,
    vision: c.vision,
    maxPages: c.maxPages,
    incomingInvoice: c.incomingInvoice,
    outgoingInvoice: c.outgoingInvoice,
    textQualityThreshold: c.textQualityThreshold,
    ocrLanguage: c.ocrLanguage,
    ocrThreads: c.ocrThreads,
  };
}

export function Settings() {
  const { t, lang, setLang } = useI18n();
  const app = useApp();
  const { config, appInfo, providers, setConfig, theme, setTheme, toast, setDirtyGuard } = app;
  const [tab, setTab] = useState<Tab>("general");
  const [draft, setDraft] = useState<ConfigUpdate | null>(config ? draftFromConfig(config) : null);
  const [apiKey, setApiKey] = useState("");
  const [deciderKey, setDeciderKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formHint, setFormHint] = useState<string | null>(null);
  const [ocr, setOcr] = useState<OcrStatus | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<{ message: string; hint: string | null } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [companyDraft, setCompanyDraft] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const ocrRequest = useRef(0);
  const saveInFlight = useRef(false);
  const copyTimer = useRef<number | null>(null);

  const dirty = useMemo(() => {
    if (!config || !draft) return false;
    if (apiKey.trim() || deciderKey.trim()) return true;
    return JSON.stringify(draft) !== JSON.stringify(draftFromConfig(config));
  }, [config, draft, apiKey, deciderKey]);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    setDirtyGuard(() => dirty || saving);
    return () => setDirtyGuard(null);
  }, [dirty, saving, setDirtyGuard]);

  // Sync from external config updates (onboarding, refresh) without discarding
  // edits the user has not saved yet.
  useEffect(() => {
    if (!config || dirtyRef.current) return;
    setDraft(draftFromConfig(config));
    setApiKey("");
    setDeciderKey("");
  }, [config]);

  const loadOcr = useCallback(async () => {
    const id = ++ocrRequest.current;
    setOcrLoading(true);
    setOcrError(null);
    try {
      const status = await api.ocrStatus();
      if (id === ocrRequest.current) setOcr(status);
    } catch (e) {
      if (id !== ocrRequest.current) return;
      const detail = e && typeof e === "object" ? (e as { message?: string; hint?: string }) : null;
      setOcrError({
        message: detail?.message || errorText(t, e),
        hint: detail?.hint ?? errorDetail(e),
      });
    } finally {
      if (id === ocrRequest.current) setOcrLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (tab === "processing" && !ocr && !ocrLoading && !ocrError) void loadOcr();
  }, [tab, ocr, ocrLoading, ocrError, loadOcr]);

  useEffect(() => {
    return () => {
      ocrRequest.current += 1;
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const patch = useCallback((partial: Partial<ConfigUpdate>) => {
    setDraft((prev) => (prev ? { ...prev, ...partial } : prev));
    setFormError(null);
    setFormHint(null);
  }, []);

  const provider = draft?.provider ?? "openai";
  const offline = draft?.privacy === "offline" || provider === "ollama";

  // Deciders are cloud-only; when the draft switches to local/offline mode,
  // drop a hidden cloud decider selection so it is not saved by accident.
  useEffect(() => {
    if (offline && draft && (draft.decider === "jev" || draft.decider === "openai-decisions")) {
      setDraft((prev) => (prev ? { ...prev, decider: "ai" } : prev));
      setDeciderKey("");
    }
  }, [offline, draft]);

  async function saveDraft(showToast = true): Promise<boolean> {
    if (!draft || !config || saveInFlight.current) return false;
    setFormError(null);
    setFormHint(null);
    const base = draftFromConfig(config);
    const payload: ConfigUpdate = {};
    for (const key of Object.keys(draft) as (keyof ConfigUpdate)[]) {
      if (JSON.stringify(draft[key]) !== JSON.stringify(base[key])) {
        (payload as Record<string, unknown>)[key] = draft[key];
      }
    }
    if (apiKey.trim()) payload.apiKey = apiKey.trim();
    if (deciderKey.trim()) payload.deciderApiKey = deciderKey.trim();
    if (Object.keys(payload).length === 0) return config.valid;
    saveInFlight.current = true;
    setSaving(true);
    try {
      const view = await api.saveConfig(payload);
      setConfig(view);
      setDraft(draftFromConfig(view));
      setApiKey("");
      setDeciderKey("");
      const issue = view.issues.find((i) => i.level === "error");
      if (!view.valid || issue) {
        setFormError(issue?.message ?? view.providerIssue?.message ?? t("settings.saveFailed"));
        setFormHint(issue?.hint ?? view.providerIssue?.hint ?? null);
        if (showToast) toast(t("settings.saveFailed"), "error");
        return false;
      }
      setFormError(null);
      setFormHint(null);
      if (showToast) toast(t("settings.saved"), "success");
      return true;
    } catch (e) {
      setFormError(errorText(t, e));
      setFormHint(errorDetail(e));
      if (showToast) toast(t("settings.saveFailed"), "error");
      return false;
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  async function ensureSaved(): Promise<boolean> {
    // OCR pack selection and offline downloads use the saved settings, so
    // persist pending edits before starting a model operation.
    if (saveInFlight.current) return false;
    if (!dirty) return true;
    return saveDraft(false);
  }

  function discardChanges() {
    if (!config) return;
    setDraft(draftFromConfig(config));
    setApiKey("");
    setDeciderKey("");
    setFormError(null);
    setFormHint(null);
  }

  async function downloadOcr() {
    if (!(await ensureSaved())) return;
    setDownloading(true);
    try {
      const next = await api.fetchOcrModels();
      setOcr(next);
      toast(t("settings.ocrDownloaded"), "success");
    } catch (e) {
      toast(errorText(t, e), "error");
    } finally {
      setDownloading(false);
    }
  }

  async function importOcr() {
    try {
      const picked = await open({
        multiple: false,
        directory: true,
        title: t("settings.ocrImportTitle"),
      });
      if (typeof picked !== "string") return;
      if (!(await ensureSaved())) return;
      setImporting(true);
      const next = await api.importOcrModels(picked);
      setOcr(next);
      toast(t("settings.ocrImported"), "success");
    } catch (e) {
      toast(errorText(t, e), "error");
    } finally {
      setImporting(false);
    }
  }

  function chooseInterfaceLanguage(next: Lang) {
    setLang(next);
  }

  function addCompany() {
    const value = companyDraft.trim();
    if (!value || !draft) return;
    const list = draft.companyNames ?? [];
    if (!list.some((c) => c.toLowerCase() === value.toLowerCase())) {
      patch({ companyNames: [...list, value] });
    }
    setCompanyDraft("");
  }

  function removeCompany(name: string) {
    if (!draft) return;
    patch({ companyNames: (draft.companyNames ?? []).filter((c) => c !== name) });
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        copyTimer.current = null;
        setCopied((cur) => (cur === key ? null : cur));
      }, 1500);
    } catch {
      // clipboard not available
    }
  }

  async function reveal(path: string) {
    if (!isTauri()) return;
    try {
      // reveal_item_in_dir is covered by opener:default and works for both
      // files and folders; open_path would need broad filesystem scopes.
      await revealItemInDir(path);
    } catch {
      // Path may not exist yet (for example before the first save).
    }
  }

  if (!config || !draft) {
    return (
      <div className="view">
        <div className="center-loading">
          <Spinner size={22} />
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: "sliders" | "cpu" | "tag" | "info" }[] = [
    { id: "general", label: t("settings.tabGeneral"), icon: "sliders" },
    { id: "processing", label: t("settings.tabProcessing"), icon: "cpu" },
    { id: "naming", label: t("settings.tabNaming"), icon: "tag" },
    { id: "about", label: t("settings.tabAbout"), icon: "info" },
  ];

  const toggleOptions: { value: ToggleName; label: string }[] = [
    { value: "auto", label: t("settings.toggleAuto") },
    { value: "on", label: t("settings.toggleOn") },
    { value: "off", label: t("settings.toggleOff") },
  ];
  // Only the offline privacy mode blocks downloads; a cloud-mode Ollama setup
  // is still allowed to fetch OCR models.
  const ocrOfflineBlocked = draft?.privacy === "offline";
  const ocrDownloadBytes = (ocr?.packs ?? []).reduce((sum, pack) => sum + pack.totalSize, 0);

  return (
    <div className="view view-settings">
      <header className="view-head">
        <div>
          <p className="eyebrow">{t("nav.settings")}</p>
          <h1>{t("settings.title")}</h1>
          <p className="view-subtitle">{t("settings.subtitle")}</p>
        </div>
        {config.valid ? (
          <Badge
            tone={config.ready ? "success" : "warning"}
            icon={config.ready ? "checkCircle" : "alert"}
          >
            {config.ready ? t("header.aiReady") : t("header.aiNotReady")}
          </Badge>
        ) : (
          <Badge tone="warning" icon="alert">
            {t("header.aiNotReady")}
          </Badge>
        )}
      </header>

      <div className="settings-layout">
        <nav className="settings-tabs" aria-label={t("settings.title")}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`settings-tab ${tab === item.id ? "is-active" : ""}`}
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? "page" : undefined}
            >
              <Icon name={item.icon} size={17} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="settings-panel">
          {formError && (
            <div className="callout callout-error" role="alert">
              <Icon name="alertCircle" size={18} />
              <div>
                <p>{formError}</p>
                {formHint && <p className="callout-sub">{formHint}</p>}
              </div>
            </div>
          )}
          {!formError && config.issues.some((issue) => issue.level === "error") && (
            <div className="callout callout-error" role="alert">
              <Icon name="alertCircle" size={18} />
              <div>
                {config.issues
                  .filter((issue) => issue.level === "error")
                  .slice(0, 3)
                  .map((issue) => (
                    <p key={`${issue.field}:${issue.message}`}>
                      {issue.message}
                      {issue.hint ? ` — ${issue.hint}` : ""}
                    </p>
                  ))}
              </div>
            </div>
          )}

          {tab === "general" && (
            <div className="settings-sections">
              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.languageSection")}</h2>
                </div>
                <div className="field">
                  <span className="field-label">{t("settings.interfaceLanguage")}</span>
                  <p className="field-hint">{t("settings.interfaceLanguageHint")}</p>
                  <div
                    className="language-cards"
                    role="radiogroup"
                    aria-label={t("settings.interfaceLanguage")}
                  >
                    {LANGUAGES.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        role="radio"
                        aria-checked={lang === l.id}
                        className={`language-card ${lang === l.id ? "is-selected" : ""}`}
                        onClick={() => chooseInterfaceLanguage(l.id)}
                      >
                        <span className="language-code">{l.id.toUpperCase()}</span>
                        <span className="language-native">{l.native}</span>
                        <span className="language-dir">{l.dir.toUpperCase()}</span>
                        {lang === l.id && (
                          <span className="mode-check">
                            <Icon name="check" size={14} />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
                <Field
                  label={t("settings.outputLanguage")}
                  hint={t("settings.outputLanguageHint")}
                  htmlFor="set-output-lang"
                >
                  <select
                    id="set-output-lang"
                    className="input select"
                    value={draft.outputLanguage ?? "English"}
                    onChange={(e) => patch({ outputLanguage: e.target.value })}
                  >
                    {OUTPUT_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                    {draft.outputLanguage && !OUTPUT_LANGUAGES.includes(draft.outputLanguage) && (
                      <option value={draft.outputLanguage}>{draft.outputLanguage}</option>
                    )}
                  </select>
                </Field>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.appearance")}</h2>
                </div>
                <Field label={t("settings.theme")} hint={t("settings.themeHint")}>
                  <Segmented<Theme>
                    ariaLabel={t("settings.theme")}
                    value={theme}
                    onChange={setTheme}
                    options={[
                      { value: "light", label: t("theme.light"), icon: "sun" },
                      { value: "dark", label: t("theme.dark"), icon: "moon" },
                      { value: "system", label: t("theme.system"), icon: "monitor" },
                    ]}
                  />
                </Field>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.namingSection")}</h2>
                </div>
                <Field
                  label={t("settings.defaultProfile")}
                  hint={t("settings.defaultProfileHint")}
                  htmlFor="set-profile"
                >
                  <select
                    id="set-profile"
                    className="input select"
                    value={draft.profile ?? "business"}
                    onChange={(e) => patch({ profile: e.target.value })}
                  >
                    {config.profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id === "business"
                          ? `${p.id} — ${t("onboarding.profileBusiness")}`
                          : p.id === "academic"
                            ? `${p.id} — ${t("onboarding.profileAcademic")}`
                            : p.id}
                      </option>
                    ))}
                  </select>
                </Field>
              </section>
            </div>
          )}

          {tab === "processing" && (
            <div className="settings-sections">
              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.providerSection")}</h2>
                </div>
                <ProviderManager
                  config={config}
                  draft={draft}
                  apiKey={apiKey}
                  onApiKeyChange={setApiKey}
                  catalog={providers}
                  patch={patch}
                  disabled={saving}
                />
                <div className="provider-tuning">
                  <div className="form-grid">
                    <Field
                      label={t("settings.temperature")}
                      hint={t("settings.temperatureHint")}
                      htmlFor="set-temperature"
                    >
                      <input
                        id="set-temperature"
                        className="input"
                        type="number"
                        min={0}
                        max={2}
                        step={0.1}
                        value={draft.temperature ?? 0}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n))
                            patch({ temperature: Math.min(2, Math.max(0, n)) });
                        }}
                      />
                    </Field>
                    <Field
                      label={t("settings.maxRetries")}
                      hint={t("settings.maxRetriesHint")}
                      htmlFor="set-max-retries"
                    >
                      <input
                        id="set-max-retries"
                        className="input"
                        type="number"
                        min={0}
                        max={10}
                        step={1}
                        value={draft.maxRetries ?? 2}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (Number.isFinite(n)) {
                            patch({ maxRetries: Math.min(10, Math.max(0, Math.round(n))) });
                          }
                        }}
                      />
                    </Field>
                  </div>

                  <Field label={t("settings.decider")} htmlFor="set-decider">
                    <select
                      id="set-decider"
                      className="input select"
                      value={draft.decider ?? "ai"}
                      onChange={(e) => {
                        const next = e.target.value;
                        patch({ decider: next });
                        if (next === "ai" || next === "off") setDeciderKey("");
                      }}
                    >
                      <option value="ai">{t("settings.deciderAi")}</option>
                      <option value="off">{t("settings.deciderOff")}</option>
                      {!offline && (
                        <option value="openai-decisions">{t("settings.deciderOpenai")}</option>
                      )}
                      {!offline && <option value="jev">{t("settings.deciderJev")}</option>}
                    </select>
                  </Field>

                  {!offline &&
                    (draft.decider === "jev" ||
                      (draft.decider === "openai-decisions" && provider !== "openai")) && (
                      <Field
                        label={
                          <span className="label-row">
                            {t("settings.deciderKey")}
                            {config.hasDeciderApiKey ? (
                              <span className="field-ok">
                                <Icon name="checkCircle" size={13} />{" "}
                                {t("settings.deciderKeyStored")}
                              </span>
                            ) : (
                              <span className="field-warn">
                                <Icon name="alert" size={13} /> {t("settings.deciderKeyMissing")}
                              </span>
                            )}
                          </span>
                        }
                        hint={t("settings.deciderKeyHint")}
                        htmlFor="set-decider-key"
                      >
                        <input
                          id="set-decider-key"
                          className="input"
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          value={deciderKey}
                          onChange={(e) => setDeciderKey(e.target.value)}
                          placeholder={t("settings.apiKeyPlaceholder")}
                          dir="ltr"
                        />
                      </Field>
                    )}
                </div>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.readingSection")}</h2>
                </div>
                <div className="setting-rows">
                  <div className="setting-row">
                    <div>
                      <strong>{t("settings.ocr")}</strong>
                      <p>{t("settings.ocrHint")}</p>
                    </div>
                    <Segmented<ToggleName>
                      ariaLabel={t("settings.ocr")}
                      value={draft.ocr ?? "auto"}
                      onChange={(v) => patch({ ocr: v })}
                      options={toggleOptions}
                      size="sm"
                    />
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>{t("settings.vision")}</strong>
                      <p>{t("settings.visionHint")}</p>
                    </div>
                    <Segmented<ToggleName>
                      ariaLabel={t("settings.vision")}
                      value={draft.vision ?? "auto"}
                      onChange={(v) => patch({ vision: v })}
                      options={toggleOptions}
                      size="sm"
                    />
                  </div>
                </div>

                <div className="form-grid">
                  <Field
                    label={t("settings.maxPages")}
                    hint={t("settings.maxPagesHint")}
                    htmlFor="set-pages"
                  >
                    <input
                      id="set-pages"
                      className="input"
                      type="number"
                      min={1}
                      max={50}
                      value={draft.maxPages ?? 3}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n >= 1)
                          patch({ maxPages: Math.min(50, Math.round(n)) });
                      }}
                    />
                  </Field>
                  <Field
                    label={t("settings.threshold")}
                    hint={t("settings.thresholdHint")}
                    htmlFor="set-threshold"
                  >
                    <div className="range-row">
                      <input
                        id="set-threshold"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={draft.textQualityThreshold ?? 0.8}
                        onChange={(e) => patch({ textQualityThreshold: Number(e.target.value) })}
                      />
                      <span className="range-value mono">
                        {(draft.textQualityThreshold ?? 0.8).toFixed(2)}
                      </span>
                    </div>
                  </Field>
                  <Field
                    label={t("settings.ocrLanguage")}
                    hint={t("settings.ocrLanguageHint")}
                    htmlFor="set-ocr-lang"
                  >
                    <input
                      id="set-ocr-lang"
                      className="input"
                      value={draft.ocrLanguage ?? "auto"}
                      onChange={(e) => patch({ ocrLanguage: e.target.value })}
                      placeholder="auto"
                      dir="ltr"
                    />
                  </Field>
                  <Field label={t("settings.ocrThreads")} htmlFor="set-ocr-threads">
                    <input
                      id="set-ocr-threads"
                      className="input"
                      type="number"
                      min={1}
                      max={64}
                      value={draft.ocrThreads ?? 4}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n >= 1)
                          patch({ ocrThreads: Math.min(64, Math.round(n)) });
                      }}
                    />
                  </Field>
                  <Field
                    label={t("settings.incomingInvoice")}
                    hint={t("settings.incomingInvoiceHint")}
                    htmlFor="set-incoming-invoice"
                  >
                    <input
                      id="set-incoming-invoice"
                      className="input mono-input"
                      value={draft.incomingInvoice ?? "AP"}
                      onChange={(e) => patch({ incomingInvoice: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                  <Field
                    label={t("settings.outgoingInvoice")}
                    hint={t("settings.outgoingInvoiceHint")}
                    htmlFor="set-outgoing-invoice"
                  >
                    <input
                      id="set-outgoing-invoice"
                      className="input mono-input"
                      value={draft.outgoingInvoice ?? "AR"}
                      onChange={(e) => patch({ outgoingInvoice: e.target.value })}
                      dir="ltr"
                    />
                  </Field>
                </div>

                {!config.ocrEngine ? (
                  <div className="callout callout-warning">
                    <Icon name="alert" size={18} />
                    <p>{t("settings.ocrNoEngine")}</p>
                  </div>
                ) : (
                  <div className="ocr-card">
                    <div className="ocr-card-head">
                      <span className="mode-icon">
                        <Icon name="cpu" size={20} />
                      </span>
                      <div className="ocr-card-title">
                        <strong>{t("settings.ocrModels")}</strong>
                        <p className="muted small">{ocr?.root ?? "—"}</p>
                      </div>
                      <div className="ocr-card-action">
                        {ocrLoading && !ocr ? (
                          <Spinner size={16} />
                        ) : ocrError && !ocr ? (
                          <Button size="sm" variant="secondary" icon="refresh" onClick={loadOcr}>
                            {t("common.retry")}
                          </Button>
                        ) : ocr ? (
                          ocr.packs.length > 0 && ocr.packs.every((p) => p.installed) ? (
                            <Badge tone="success" icon="checkCircle">
                              {t("settings.ocrInstalled")}
                            </Badge>
                          ) : (
                            <>
                              <Badge tone="warning">{t("settings.ocrNotInstalled")}</Badge>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon="upload"
                                onClick={importOcr}
                                loading={importing}
                                disabled={downloading || saving}
                              >
                                {importing ? t("settings.ocrImporting") : t("settings.ocrImport")}
                              </Button>
                              <Button
                                size="sm"
                                icon="download"
                                onClick={downloadOcr}
                                loading={downloading}
                                disabled={ocrOfflineBlocked || importing || saving}
                              >
                                {downloading
                                  ? t("settings.ocrDownloading")
                                  : t("settings.ocrDownload", {
                                      size: Math.ceil(ocrDownloadBytes / 1_000_000 || 42),
                                    })}
                              </Button>
                            </>
                          )
                        ) : null}
                      </div>
                    </div>
                    {ocrError && (
                      <div className="callout callout-error ocr-card-note" role="alert">
                        <Icon name="alertCircle" size={17} />
                        <div>
                          <p>{ocrError.message}</p>
                          {ocrError.hint && <p className="callout-sub">{ocrError.hint}</p>}
                        </div>
                      </div>
                    )}
                    {ocrOfflineBlocked &&
                      ocr &&
                      ocr.packs.length > 0 &&
                      !ocr.packs.every((p) => p.installed) && (
                        <p className="muted small ocr-card-note">{t("settings.ocrOfflineHint")}</p>
                      )}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === "naming" && (
            <div className="settings-sections">
              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.namingSection")}</h2>
                </div>
                <div className="form-grid">
                  <Field
                    label={t("settings.dateFormat")}
                    hint={t("settings.dateFormatHint")}
                    htmlFor="set-datefmt"
                  >
                    <select
                      id="set-datefmt"
                      className="input select"
                      value={draft.dateFormat ?? "%Y%m%d"}
                      onChange={(e) => patch({ dateFormat: e.target.value })}
                    >
                      {DATE_FORMATS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                      {draft.dateFormat && !DATE_FORMATS.includes(draft.dateFormat) && (
                        <option value={draft.dateFormat}>{draft.dateFormat}</option>
                      )}
                    </select>
                  </Field>
                  <Field label={t("settings.decimalSeparator")} htmlFor="set-decimal">
                    <select
                      id="set-decimal"
                      className="input select"
                      value={draft.decimalSeparator ?? "."}
                      onChange={(e) => patch({ decimalSeparator: e.target.value })}
                    >
                      <option value=".">{t("settings.dot")}</option>
                      <option value=",">{t("settings.comma")}</option>
                    </select>
                  </Field>
                </div>
                <Field
                  label={t("settings.amountFormat")}
                  hint={t("settings.amountFormatHint")}
                  htmlFor="set-amountfmt"
                >
                  <input
                    id="set-amountfmt"
                    className="input mono-input"
                    value={draft.amountFormat ?? "{currency} {amount}"}
                    onChange={(e) => patch({ amountFormat: e.target.value })}
                    dir="ltr"
                  />
                </Field>
                <Field
                  label={t("settings.promptExtension")}
                  hint={t("settings.promptExtensionHint")}
                  htmlFor="set-prompt-extension"
                >
                  <textarea
                    id="set-prompt-extension"
                    className="input"
                    rows={3}
                    value={draft.promptExtension ?? ""}
                    onChange={(e) => patch({ promptExtension: e.target.value })}
                    dir="auto"
                  />
                </Field>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.behaviorSection")}</h2>
                </div>
                <div className="setting-rows">
                  <div className="setting-row">
                    <div>
                      <strong>{t("settings.enrich")}</strong>
                      <p>{t("settings.enrichHint")}</p>
                    </div>
                    <Switch
                      checked={draft.enrichEnabled ?? true}
                      onChange={(v) => patch({ enrichEnabled: v })}
                      label={t("settings.enrich")}
                    />
                  </div>
                  <div className="setting-row">
                    <div>
                      <strong>{t("settings.autoLearn")}</strong>
                      <p>{t("settings.autoLearnHint")}</p>
                    </div>
                    <Switch
                      checked={draft.autoLearn ?? true}
                      onChange={(v) => patch({ autoLearn: v })}
                      label={t("settings.autoLearn")}
                    />
                  </div>
                </div>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.companyNames")}</h2>
                </div>
                <p className="field-hint">{t("settings.companyNamesHint")}</p>
                <div className="tag-input">
                  {(draft.companyNames ?? []).map((name) => (
                    <span key={name} className="tag-chip">
                      {name}
                      <button
                        type="button"
                        aria-label={`${t("common.remove")} ${name}`}
                        onClick={() => removeCompany(name)}
                      >
                        <Icon name="x" size={12} />
                      </button>
                    </span>
                  ))}
                  <input
                    value={companyDraft}
                    onChange={(e) => setCompanyDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        addCompany();
                      }
                    }}
                    onBlur={addCompany}
                    placeholder={t("settings.addCompanyName")}
                  />
                </div>
              </section>
            </div>
          )}

          {tab === "about" && (
            <div className="settings-sections">
              <section className="about-hero">
                <BrandMark size={52} />
                <div>
                  <h2>
                    {t("settings.aboutTitle", { version: appInfo?.version ?? config.version })}
                  </h2>
                  <p>{t("settings.aboutDesc")}</p>
                </div>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.privacyTitle")}</h2>
                </div>
                <div className="callout callout-info">
                  <Icon name="shield" size={18} />
                  <p>{t("settings.privacyBody")}</p>
                </div>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.supportedTitle")}</h2>
                </div>
                <div className="format-row">
                  {(
                    [
                      ["filePdf", "PDF"],
                      ["fileImage", t("format.images")],
                      ["fileDoc", t("format.docx")],
                      ["fileSheet", t("format.xlsx")],
                    ] as const
                  ).map(([icon, label]) => (
                    <span key={label} className="format-chip">
                      <Icon name={icon} size={16} /> {label}
                    </span>
                  ))}
                </div>
                <p className="muted small">{t("settings.supportedBody")}</p>
              </section>

              <section className="settings-section">
                <div className="section-head">
                  <h2>{t("settings.paths")}</h2>
                </div>
                <div className="path-list">
                  {(
                    [
                      ["config", t("settings.configPath"), config.configPath],
                      ["env", t("settings.envPath"), config.envPath],
                      ["names", t("settings.nameListsDir"), config.nameListsDir],
                      ["data", t("settings.dataDir"), appInfo?.dataDir ?? config.dataDir],
                      ["journal", t("settings.journalPath"), appInfo?.journalPath ?? ""],
                    ] as const
                  )
                    .filter(([, , path]) => Boolean(path))
                    .map(([key, label, path]) => (
                      <div key={key} className="path-row">
                        <div className="path-text">
                          <span className="path-label">{label}</span>
                          <code dir="ltr">{path}</code>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={copied === key ? "check" : "copy"}
                          onClick={() => copyText(key, path)}
                        >
                          {copied === key ? t("common.copied") : t("common.copy")}
                        </Button>
                        {isTauri() && (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon="folderOpen"
                            onClick={() => reveal(path)}
                          >
                            {t("settings.reveal")}
                          </Button>
                        )}
                      </div>
                    ))}
                </div>
              </section>

              <section className="settings-section">
                <div className="meta-grid">
                  <div>
                    <span className="path-label">{t("settings.version")}</span>
                    <strong className="mono">{appInfo?.version ?? config.version}</strong>
                  </div>
                  <div>
                    <span className="path-label">{t("settings.license")}</span>
                    <strong>MIT</strong>
                  </div>
                  {appInfo && (
                    <div>
                      <span className="path-label">{t("settings.platform")}</span>
                      <strong>
                        {appInfo.os} · {appInfo.arch}
                      </strong>
                    </div>
                  )}
                </div>
              </section>

              {config.issues.length > 0 && (
                <section className="settings-section">
                  <div className="section-head">
                    <h2>{t("settings.issues")}</h2>
                  </div>
                  <ul className="issue-list">
                    {config.issues.map((issue) => (
                      <li
                        key={`${issue.level}:${issue.field}:${issue.message}`}
                        className={`issue issue-${issue.level}`}
                      >
                        <Icon name={issue.level === "error" ? "alertCircle" : "alert"} size={16} />
                        <div>
                          <p>{issue.message}</p>
                          {issue.hint && <p className="callout-sub">{issue.hint}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      <footer className={`save-bar ${dirty ? "is-dirty" : ""}`}>
        <span className="save-state">
          {dirty ? (
            <>
              <span className="save-dot" /> {t("settings.unsaved")}
            </>
          ) : (
            <>
              <Icon name="checkCircle" size={15} /> {t("common.saved")}
            </>
          )}
        </span>
        <div className="save-actions">
          {dirty && (
            <Button variant="ghost" icon="reset" onClick={discardChanges} disabled={saving}>
              {t("settings.discard")}
            </Button>
          )}
          <Button
            variant="primary"
            icon="check"
            onClick={() => saveDraft(true)}
            loading={saving}
            disabled={!dirty || saving}
          >
            {saving ? t("common.saving") : t("settings.save")}
          </Button>
        </div>
      </footer>
    </div>
  );
}
