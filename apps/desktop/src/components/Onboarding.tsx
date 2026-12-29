// biome-ignore-all lint/a11y/useSemanticElements: custom styled radio/button groups use ARIA roles.
import { useRef, useState } from "react";
import { useApp } from "../app-context";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { errorDetail, errorText } from "../lib/errors";
import { providerMeta } from "../lib/providers";
import type { ConfigUpdate } from "../types";
import { BrandMark, Icon } from "./Icons";
import { ProviderManager } from "./ProviderManager";
import { Button, Spinner, useDialogLifecycle } from "./ui";

export function Onboarding({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const { config, providers, setConfig, toast } = useApp();
  const shellRef = useRef<HTMLDivElement>(null);
  const cloudProvider = config && config.provider !== "ollama" ? config.provider : "openai";

  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<"cloud" | "offline">(
    config?.privacy === "offline" || config?.provider === "ollama" ? "offline" : "cloud",
  );
  const [provider, setProvider] = useState(mode === "offline" ? "ollama" : cloudProvider);
  const [model, setModel] = useState(
    config?.model &&
      (mode === "offline" ? config.provider === "ollama" : config.provider !== "ollama")
      ? config.model
      : providerMeta(provider, providers).defaultModel,
  );
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(config?.baseUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);

  const [companies, setCompanies] = useState<string[]>(config?.companyNames ?? []);
  const [companyDraft, setCompanyDraft] = useState("");
  const [profile, setProfile] = useState(config?.profile ?? "business");
  const savingRef = useRef(saving);
  savingRef.current = saving;
  useDialogLifecycle(
    true,
    () => {
      if (!savingRef.current) onClose();
    },
    shellRef,
  );

  const hasSavedKey = Boolean(config?.hasApiKey) && config?.provider === provider;
  const isOffline = mode === "offline";

  function resetFeedback() {
    setError(null);
    setErrorHint(null);
  }

  function chooseMode(next: "cloud" | "offline") {
    setMode(next);
    resetFeedback();
    if (next === "offline") {
      setProvider("ollama");
      setModel(providerMeta("ollama", providers).defaultModel);
      setBaseUrl("");
    } else {
      const p = provider === "ollama" ? cloudProvider : provider;
      setProvider(p);
      setModel(providerMeta(p, providers).defaultModel);
      setBaseUrl("");
    }
  }

  function patchProvider(partial: Partial<ConfigUpdate>) {
    resetFeedback();
    if (partial.provider !== undefined) setProvider(partial.provider);
    if (partial.model !== undefined) setModel(partial.model);
    if (partial.baseUrl !== undefined) setBaseUrl(partial.baseUrl);
  }

  function providerUpdate(): ConfigUpdate {
    const update: ConfigUpdate = {
      provider,
      model: model.trim() || providerMeta(provider, providers).defaultModel,
      baseUrl: baseUrl.trim(),
      privacy: isOffline ? "offline" : "cloud",
    };
    if (!isOffline && apiKey.trim()) update.apiKey = apiKey.trim();
    return update;
  }

  async function saveProvider(): Promise<boolean> {
    if (!isOffline && provider !== "ollama" && !hasSavedKey && !apiKey.trim()) {
      setError(t("onboarding.keyRequired"));
      setErrorHint(null);
      return false;
    }
    setSaving(true);
    setError(null);
    setErrorHint(null);
    try {
      const view = await api.saveConfig(providerUpdate());
      setConfig(view);
      setApiKey("");
      const issue = view.issues.find((i) => i.level === "error");
      if (!view.valid || issue) {
        setError(issue?.message ?? t("onboarding.testFailed"));
        setErrorHint(issue?.hint ?? null);
        return false;
      }
      return true;
    } catch (e) {
      setError(errorText(t, e));
      setErrorHint(errorDetail(e));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleProviderNext() {
    if (saving) return;
    const saved = await saveProvider();
    if (saved) {
      resetFeedback();
      setStep(2);
    }
  }

  function addCompany(raw?: string) {
    const value = (raw ?? companyDraft).trim();
    if (!value) return;
    setCompanies((prev) =>
      prev.some((c) => c.toLowerCase() === value.toLowerCase()) ? prev : [...prev, value],
    );
    setCompanyDraft("");
  }

  async function handleFinish() {
    if (saving) return;
    setSaving(true);
    setError(null);
    setErrorHint(null);
    try {
      const pending = [...companies];
      const typed = companyDraft.trim();
      if (typed && !pending.some((name) => name.toLowerCase() === typed.toLowerCase())) {
        pending.push(typed);
      }
      const update: ConfigUpdate = {
        ...providerUpdate(),
        profile,
        companyNames: pending,
      };
      const view = await api.saveConfig(update);
      setConfig(view);
      const issue = view.issues.find((i) => i.level === "error");
      if (view.valid && view.ready) {
        toast(t("settings.saved"), "success");
        onClose();
      } else {
        setError(issue?.message ?? t("onboarding.setupIncomplete"));
        setErrorHint(issue?.hint ?? null);
      }
    } catch (e) {
      setError(errorText(t, e));
      setErrorHint(errorDetail(e));
    } finally {
      setSaving(false);
    }
  }

  const steps = [
    t("onboarding.stepMode"),
    t("onboarding.stepProvider"),
    t("onboarding.stepProfile"),
  ];

  return (
    <div className="onboarding-backdrop">
      <div
        ref={shellRef}
        className="onboarding-shell"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        tabIndex={-1}
      >
        <aside className="onboarding-aside">
          <div className="onboarding-brand">
            <BrandMark size={36} />
            <span>ULTRON</span>
          </div>
          <div className="onboarding-aside-copy">
            <p className="eyebrow">{t("onboarding.badge")}</p>
            <h1 id="onboarding-title">{t("onboarding.title")}</h1>
            <p>{t("onboarding.subtitle")}</p>
          </div>
          <ol className="onboarding-steps">
            {steps.map((label, index) => (
              <li
                key={label}
                className={index === step ? "is-current" : index < step ? "is-done" : ""}
              >
                <span className="step-dot">
                  {index < step ? <Icon name="check" size={13} /> : index + 1}
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
          <div className="onboarding-aside-foot">
            <Icon name={isOffline ? "cpu" : "shield"} size={16} />
            <span>{isOffline ? t("onboarding.offlineNote") : t("onboarding.cloudNote")}</span>
          </div>
        </aside>

        <section className="onboarding-main">
          <header className="onboarding-main-head">
            <span className="onboarding-progress-label">
              {t("onboarding.stepOf", { current: step + 1, total: 3 })}
            </span>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                if (!saving) onClose();
              }}
              disabled={saving}
            >
              {t("common.skip")}
            </button>
          </header>

          <div className="onboarding-content">
            {step === 0 && (
              <div className="onboarding-step">
                <h2>{t("onboarding.stepMode")}</h2>
                <div className="mode-grid">
                  <button
                    type="button"
                    className={`mode-card ${mode === "cloud" ? "is-selected" : ""}`}
                    onClick={() => chooseMode("cloud")}
                    aria-pressed={mode === "cloud"}
                  >
                    <span className="mode-icon">
                      <Icon name="cloud" size={24} />
                    </span>
                    <span className="mode-title">
                      {t("onboarding.modeCloud")}
                      <span className="mode-recommended">{t("onboarding.recommended")}</span>
                    </span>
                    <span className="mode-desc">{t("onboarding.modeCloudDesc")}</span>
                    <span className="mode-check">
                      {mode === "cloud" && <Icon name="check" size={15} />}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`mode-card ${mode === "offline" ? "is-selected" : ""}`}
                    onClick={() => chooseMode("offline")}
                    aria-pressed={mode === "offline"}
                  >
                    <span className="mode-icon">
                      <Icon name="cpu" size={24} />
                    </span>
                    <span className="mode-title">{t("onboarding.modeOffline")}</span>
                    <span className="mode-desc">{t("onboarding.modeOfflineDesc")}</span>
                    <span className="mode-check">
                      {mode === "offline" && <Icon name="check" size={15} />}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="onboarding-step">
                <h2>{t("onboarding.stepProvider")}</h2>
                {config && (
                  <ProviderManager
                    config={config}
                    draft={{
                      provider,
                      model,
                      baseUrl,
                      privacy: isOffline ? "offline" : "cloud",
                      temperature: config.temperature,
                      maxRetries: config.maxRetries,
                    }}
                    apiKey={apiKey}
                    onApiKeyChange={(value) => {
                      setApiKey(value);
                      resetFeedback();
                    }}
                    catalog={providers}
                    patch={patchProvider}
                    showPrivacy={false}
                    disabled={saving}
                    idPrefix="ob"
                  />
                )}
                {error && (
                  <div className="callout callout-error" role="alert">
                    <Icon name="alertCircle" size={18} />
                    <div>
                      <p>{error}</p>
                      {errorHint && <p className="callout-sub">{errorHint}</p>}
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="onboarding-step">
                <h2>{t("onboarding.stepProfile")}</h2>
                <div className="field">
                  <label className="field-label" htmlFor="ob-company">
                    {t("onboarding.companyTitle")}
                  </label>
                  <p className="field-hint">{t("onboarding.companyDesc")}</p>
                  <div className="tag-input">
                    {companies.map((name) => (
                      <span key={name} className="tag-chip">
                        {name}
                        <button
                          type="button"
                          aria-label={`${t("common.remove")} ${name}`}
                          onClick={() => setCompanies((prev) => prev.filter((c) => c !== name))}
                        >
                          <Icon name="x" size={12} />
                        </button>
                      </span>
                    ))}
                    <input
                      id="ob-company"
                      value={companyDraft}
                      onChange={(e) => setCompanyDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addCompany();
                        } else if (e.key === "Backspace" && !companyDraft && companies.length) {
                          setCompanies((prev) => prev.slice(0, -1));
                        }
                      }}
                      onBlur={() => addCompany()}
                      placeholder={
                        companies.length
                          ? t("onboarding.companyAdd")
                          : t("onboarding.companyPlaceholder")
                      }
                    />
                  </div>
                  <p className="field-hint">{t("onboarding.companyHint")}</p>
                </div>

                <div className="field">
                  <span className="field-label">{t("onboarding.profile")}</span>
                  <div className="profile-grid">
                    {(["business", "academic"] as const).map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={`profile-card ${profile === id ? "is-selected" : ""}`}
                        onClick={() => setProfile(id)}
                        aria-pressed={profile === id}
                      >
                        <span className="profile-card-title">
                          {id === "business"
                            ? t("onboarding.profileBusiness")
                            : t("onboarding.profileAcademic")}
                        </span>
                        <span className="profile-card-desc">
                          {id === "business"
                            ? t("onboarding.profileBusinessDesc")
                            : t("onboarding.profileAcademicDesc")}
                        </span>
                        <span className="mode-check">
                          {profile === id && <Icon name="check" size={15} />}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <div className="callout callout-error" role="alert">
                    <Icon name="alertCircle" size={18} />
                    <div>
                      <p>{error}</p>
                      {errorHint && <p className="callout-sub">{errorHint}</p>}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <footer className="onboarding-foot">
            <span className="onboarding-foot-hint">{t("onboarding.skipHint")}</span>
            <div className="onboarding-actions">
              {step > 0 && (
                <Button
                  onClick={() => {
                    resetFeedback();
                    setStep((s) => s - 1);
                  }}
                  disabled={saving}
                >
                  {t("common.back")}
                </Button>
              )}
              {step === 0 && (
                <Button variant="primary" iconAfter="arrowRight" onClick={() => setStep(1)}>
                  {t("common.next")}
                </Button>
              )}
              {step === 1 && (
                <Button
                  variant="primary"
                  iconAfter="arrowRight"
                  onClick={handleProviderNext}
                  loading={saving}
                  disabled={saving}
                >
                  {t("onboarding.saveAndContinue")}
                </Button>
              )}
              {step === 2 && (
                <Button variant="primary" icon="sparkles" onClick={handleFinish} loading={saving}>
                  {saving ? t("onboarding.finishing") : t("onboarding.finish")}
                </Button>
              )}
            </div>
          </footer>
          {saving && step !== 2 && (
            <div className="onboarding-saving">
              <Spinner size={14} /> {t("common.saving")}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
