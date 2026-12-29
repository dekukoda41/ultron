// biome-ignore-all lint/suspicious/noArrayIndexKey: warnings and page texts are static ordered lists.
import { useRef } from "react";
import { type Translate, type TranslationKey, useI18n } from "../i18n";
import type { PlanItem } from "../types";
import { formatIcon, Icon } from "./Icons";
import { Badge, Button, IconButton, useDialogLifecycle } from "./ui";

function skipReason(t: Translate, reason: string): string {
  const key = `details.skip.${reason}` as TranslationKey;
  const text = t(key);
  if (text !== key) return text;
  return t("details.skip.other", { reason });
}

function warningText(t: Translate, warning: string): string {
  const code = warning.split(":", 1)[0]?.trim() ?? warning;
  const key = `details.warn.${code}` as TranslationKey;
  const text = t(key);
  if (text !== key) return text;
  return warning;
}

function fieldLabel(t: Translate, key: string): string {
  const map: Record<string, TranslationKey> = {
    document_date: "details.date",
    company_name: "details.company",
    document_type: "details.type",
    total_amount: "details.amount",
    currency: "details.currency",
    description: "details.description",
    issuer: "details.source",
    recipient: "details.recipient",
  };
  if (map[key]) return t(map[key]);
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const ORDER = [
  "document_date",
  "company_name",
  "document_type",
  "total_amount",
  "currency",
  "description",
  "issuer",
  "recipient",
];

export function DetailsDrawer({
  item,
  onClose,
  onPreview,
}: {
  item: PlanItem | null;
  onClose: () => void;
  onPreview: (item: PlanItem) => void;
}) {
  const { t } = useI18n();
  const drawerRef = useRef<HTMLElement>(null);
  useDialogLifecycle(Boolean(item), onClose, drawerRef);
  if (!item) return null;
  const fields = item.fields ?? {};
  const keys = [
    ...ORDER.filter((k) => k in fields),
    ...Object.keys(fields).filter((k) => !ORDER.includes(k)),
  ];
  const name = item.source.split(/[\\/]/).pop() ?? item.source;

  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: clicking the scrim closes the drawer. */}
      <div className="drawer-scrim" onClick={onClose} role="presentation" />
      <aside
        ref={drawerRef}
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={t("details.title")}
        tabIndex={-1}
      >
        <header className="drawer-head">
          <div className="drawer-title-wrap">
            <span className={`file-badge file-badge-${item.format ?? "file"}`}>
              <Icon name={formatIcon(item.format)} size={18} />
            </span>
            <div>
              <p className="eyebrow">{t("details.title")}</p>
              <h2 className="drawer-title" title={name}>
                {name}
              </h2>
            </div>
          </div>
          <IconButton icon="x" label={t("common.close")} onClick={onClose} />
        </header>

        <div className="drawer-body">
          {item.status === "failed" && item.error && (
            <div className="callout callout-error">
              <Icon name="alertCircle" size={18} />
              <div>
                <p>{item.error.message}</p>
                {item.error.hint && <p className="callout-sub">{item.error.hint}</p>}
              </div>
            </div>
          )}

          {item.warnings.length > 0 && (
            <section className="drawer-section">
              <h3>
                <Icon name="alert" size={15} /> {t("details.warnings")}
              </h3>
              <ul className="warning-list">
                {item.warnings.map((w, i) => (
                  <li key={`${w}-${i}`} title={w}>
                    {warningText(t, w)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="drawer-section">
            <h3>{t("details.fields")}</h3>
            {keys.length === 0 ? (
              <p className="muted">{t("details.noFields")}</p>
            ) : (
              <dl className="field-grid">
                {keys.map((k) => {
                  const value = String(fields[k] ?? "").trim();
                  return (
                    <div key={k} className={`field-row ${value ? "" : "is-empty"}`}>
                      <dt>{fieldLabel(t, k)}</dt>
                      <dd>{value || "—"}</dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </section>

          {item.company_match && (
            <section className="drawer-section">
              <h3>{t("details.companyMatch")}</h3>
              <div className="match-card">
                <div className="match-head">
                  <span className="match-name">{item.company ?? item.company_match.extracted}</span>
                  <Badge
                    tone={
                      item.company_match.outcome === "review"
                        ? "warning"
                        : item.company_match.outcome === "new"
                          ? "info"
                          : "success"
                    }
                  >
                    {item.company_match.outcome === "known"
                      ? t("details.matchKnown")
                      : item.company_match.outcome === "alias"
                        ? t("details.matchAlias")
                        : item.company_match.outcome === "decider"
                          ? t("details.matchDecider")
                          : item.company_match.outcome === "review"
                            ? t("details.matchReview")
                            : t("details.matchNew")}
                  </Badge>
                </div>
                {item.company_match.extracted &&
                  item.company_match.extracted !== item.company_match.normalized && (
                    <p className="muted small">
                      {t("details.source")}: {item.company_match.extracted}
                    </p>
                  )}
                {item.company_match.score != null && item.company_match.score < 1 && (
                  <p className="muted small">
                    {t("details.score", { score: item.company_match.score.toFixed(2) })}
                  </p>
                )}
                {(item.company_match.candidates?.length ?? 0) > 0 && (
                  <ul className="candidate-list">
                    {(item.company_match.candidates ?? []).map((c) => (
                      <li key={c.name}>
                        <span>{c.name}</span>
                        <span className="mono">{c.score.toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          <section className="drawer-section">
            <h3>{t("details.enrichment")}</h3>
            <p className="drawer-line">
              {item.enrich.action === "will"
                ? t("details.enrichWill")
                : t("details.enrichSkip", { reason: skipReason(t, item.enrich.reason) })}
            </p>
            {item.learn && (
              <p className="drawer-line">
                <strong>{t("details.learn")}:</strong>{" "}
                {item.learn.action === "add_alias"
                  ? t("details.learnAlias", {
                      alias: item.learn.alias,
                      canonical: item.learn.canonical,
                    })
                  : t("details.learnNew", { name: item.learn.name })}
              </p>
            )}
          </section>

          {(item.tier || item.quality != null) && (
            <section className="drawer-section">
              <h3>{t("details.extraction")}</h3>
              <div className="meta-pills">
                {item.tier && (
                  <Badge tone={item.tier === "vision_needed" ? "accent" : "neutral"}>
                    {item.tier === "text"
                      ? t("details.tierText")
                      : item.tier === "ocr"
                        ? t("details.tierOcr")
                        : t("details.tierVision")}
                  </Badge>
                )}
                {item.quality != null && (
                  <Badge tone={item.quality >= 0.8 ? "success" : "warning"}>
                    {t("details.quality", { value: `${Math.round(item.quality * 100)}%` })}
                  </Badge>
                )}
              </div>
              {item.partial && (
                <p className="drawer-line">
                  {t("details.pagesUsed", {
                    used: item.pages.length,
                    total: item.page_quality.length,
                  })}{" "}
                  — {t("details.partial")}
                </p>
              )}
              {item.model && (
                <p className="drawer-line muted small">
                  {t("details.model")}: <span className="mono">{item.model}</span>
                </p>
              )}
            </section>
          )}

          <section className="drawer-section">
            <h3>{t("details.pagesText")}</h3>
            {item.pages.length === 0 ? (
              <p className="muted">{t("details.noText")}</p>
            ) : (
              item.pages.map((text, i) => (
                <details
                  key={`page-${i + 1}`}
                  className="page-text"
                  open={i === 0 && item.pages.length === 1}
                >
                  <summary>{t("details.page", { n: i + 1 })}</summary>
                  <pre>{text}</pre>
                </details>
              ))
            )}
          </section>
        </div>

        <footer className="drawer-foot">
          <Button icon="eye" onClick={() => onPreview(item)}>
            {t("workspace.preview")}
          </Button>
        </footer>
      </aside>
    </>
  );
}
