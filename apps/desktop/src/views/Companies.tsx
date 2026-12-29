import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../app-context";
import { Icon } from "../components/Icons";
import { Badge, Button, EmptyState, Field, Modal, Spinner } from "../components/ui";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { errorText } from "../lib/errors";
import type { NameEntry, NamesView } from "../types";

export function Companies() {
  const { t, formatDate } = useI18n();
  const { toast, refreshConfig } = useApp();
  const request = useRef(0);
  const [view, setView] = useState<NamesView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAliases, setNewAliases] = useState("");
  const [renameEntry, setRenameEntry] = useState<NameEntry | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [mergeEntry, setMergeEntry] = useState<NameEntry | null>(null);
  const [mergeTarget, setMergeTarget] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const next = await api.listNames(null);
      if (id === request.current) setView(next);
    } catch (e) {
      if (id === request.current) setError(e);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const entries = useMemo(() => view?.entries ?? [], [view]);
  const pending = useMemo(() => entries.filter((e) => e.review), [entries]);
  const confirmed = useMemo(() => entries.filter((e) => !e.review), [entries]);

  async function run(action: () => Promise<NamesView>, successMessage: string) {
    if (busy) return;
    const actionId = ++request.current;
    setBusy(true);
    setFormError(null);
    try {
      const next = await action();
      if (actionId !== request.current) return;
      setView(next);
      toast(successMessage, "success");
      void refreshConfig();
      setAddOpen(false);
      setRenameEntry(null);
      setMergeEntry(null);
      setFormError(null);
      setNewName("");
      setNewAliases("");
    } catch (e) {
      if (actionId !== request.current) return;
      const message = errorText(t, e);
      setFormError(message);
      toast(message, "error");
    } finally {
      if (actionId === request.current) setBusy(false);
    }
  }

  function submitAdd() {
    if (busy) return;
    const name = newName.trim();
    if (!name) return;
    const aliases = newAliases
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);
    run(() => api.addName(name, aliases, view?.field), t("companies.added"));
  }

  function submitRename() {
    if (busy || !renameEntry) return;
    const next = renameValue.trim();
    if (!next) return;
    run(() => api.renameName(renameEntry.canonical, next, view?.field), t("companies.renamed"));
  }

  function submitMerge() {
    const target = mergeTarget.trim();
    if (busy || !mergeEntry || !target) return;
    run(() => api.mergeName(mergeEntry.canonical, target, view?.field), t("companies.merged"));
  }

  function accept(entry: NameEntry) {
    if (busy) return;
    run(
      () => api.acceptReview([entry.canonical], false, view?.field),
      t("companies.reviewAccepted"),
    );
  }

  function acceptAll() {
    if (busy) return;
    run(() => api.acceptReview([], true, view?.field), t("companies.reviewAccepted"));
  }

  return (
    <div className="view view-companies">
      <header className="view-head">
        <div>
          <p className="eyebrow">{t("nav.companies")}</p>
          <h1>{t("companies.title")}</h1>
          <p className="view-subtitle">{t("companies.subtitle")}</p>
        </div>
        <Button
          variant="primary"
          icon="plus"
          onClick={() => {
            setFormError(null);
            setNewName("");
            setNewAliases("");
            setAddOpen(true);
          }}
        >
          {t("companies.addCompany")}
        </Button>
      </header>

      {formError && !addOpen && !renameEntry && !mergeEntry && (
        <div className="callout callout-error" role="alert">
          <Icon name="alertCircle" size={18} />
          <p>{formError}</p>
        </div>
      )}

      {loading ? (
        <div className="center-loading">
          <Spinner size={22} />
          <span>{t("common.loading")}</span>
        </div>
      ) : error ? (
        <div className="callout callout-error">
          <Icon name="alertCircle" size={18} />
          <div>
            <p>{t("companies.actionFailed")}</p>
            <p className="callout-sub">{errorText(t, error)}</p>
          </div>
          <Button size="sm" onClick={() => void load()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon="companies"
          title={t("companies.empty")}
          description={t("companies.emptyDesc")}
          action={
            <Button variant="primary" icon="plus" onClick={() => setAddOpen(true)}>
              {t("companies.addCompany")}
            </Button>
          }
        />
      ) : (
        <>
          {pending.length > 0 && (
            <section
              className="review-banner"
              aria-label={t("companies.needsReview", { n: pending.length })}
            >
              <div className="review-banner-head">
                <span className="review-banner-icon">
                  <Icon name="alert" size={18} />
                </span>
                <div>
                  <h2>{t("companies.needsReview", { n: pending.length })}</h2>
                  <p>{t("companies.reviewHint")}</p>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  icon="check"
                  onClick={acceptAll}
                  disabled={busy}
                >
                  {t("companies.acceptAll")}
                </Button>
              </div>
              <ul className="review-list">
                {pending.map((entry) => (
                  <li key={entry.canonical} className="review-card">
                    <div className="review-card-main">
                      <div className="review-card-title">
                        <strong>{entry.canonical}</strong>
                        <Badge tone="warning">{t("details.matchReview")}</Badge>
                      </div>
                      {entry.evidence && (
                        <div className="review-evidence">
                          <p>{t("companies.reason", { reason: entry.evidence.reason })}</p>
                          {entry.evidence.source && (
                            <p className="muted small">
                              {t("companies.fromFile", { file: entry.evidence.source })}
                            </p>
                          )}
                          {entry.evidence.candidates.length > 0 && (
                            <div className="review-candidates">
                              <span className="muted small">{t("companies.candidates")}:</span>
                              {entry.evidence.candidates.map((c) => (
                                <span key={c.name} className="candidate-chip">
                                  {c.name} <span className="mono">{c.score.toFixed(2)}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      {(entry.aliases.length > 0 || entry.learned.length > 0) && (
                        <div className="alias-row">
                          {entry.aliases.map((a) => (
                            <span key={`alias:${a}`} className="alias-chip">
                              {a}
                            </span>
                          ))}
                          {entry.learned.map((a) => (
                            <span key={`learned:${a}`} className="alias-chip alias-chip-learned">
                              {a}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="review-card-actions">
                      <Button
                        size="sm"
                        variant="primary"
                        icon="check"
                        onClick={() => accept(entry)}
                        disabled={busy}
                      >
                        {t("companies.accept")}
                      </Button>
                      <Button
                        size="sm"
                        icon="edit"
                        onClick={() => {
                          setFormError(null);
                          setRenameValue(entry.canonical);
                          setRenameEntry(entry);
                        }}
                      >
                        {t("companies.rename")}
                      </Button>
                      <Button
                        size="sm"
                        icon="merge"
                        onClick={() => {
                          setFormError(null);
                          setMergeTarget("");
                          setMergeEntry(entry);
                        }}
                      >
                        {t("companies.merge")}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {confirmed.length > 0 && (
            <section className="companies-grid">
              {confirmed.map((entry) => (
                <article key={entry.canonical} className="company-card">
                  <header className="company-card-head">
                    <span className="company-avatar" aria-hidden="true">
                      {entry.canonical.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="company-card-title">
                      <h3 dir="auto">{entry.canonical}</h3>
                      <div className="company-card-meta">
                        <Badge
                          tone={entry.source === "user" ? "info" : "neutral"}
                          icon={entry.source === "user" ? "check" : "sparkles"}
                        >
                          {entry.source === "user"
                            ? t("companies.sourceUser")
                            : t("companies.sourceAuto")}
                        </Badge>
                        {entry.added && (
                          <span className="muted small">
                            {t("companies.addedOn", { date: formatDate(entry.added) })}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="company-card-actions">
                      <button
                        type="button"
                        className="mini-action"
                        onClick={() => {
                          setFormError(null);
                          setRenameValue(entry.canonical);
                          setRenameEntry(entry);
                        }}
                        title={t("companies.rename")}
                      >
                        <Icon name="edit" size={15} />
                        <span>{t("companies.rename")}</span>
                      </button>
                      <button
                        type="button"
                        className="mini-action"
                        onClick={() => {
                          setFormError(null);
                          setMergeTarget("");
                          setMergeEntry(entry);
                        }}
                        title={t("companies.merge")}
                      >
                        <Icon name="merge" size={15} />
                        <span>{t("companies.merge")}</span>
                      </button>
                    </div>
                  </header>
                  {(entry.aliases.length > 0 || entry.learned.length > 0) && (
                    <div className="company-card-aliases">
                      {entry.aliases.length > 0 && (
                        <div>
                          <span className="alias-label">{t("companies.aliases")}</span>
                          <div className="alias-row">
                            {entry.aliases.map((a) => (
                              <span key={`alias:${a}`} className="alias-chip">
                                {a}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {entry.learned.length > 0 && (
                        <div>
                          <span className="alias-label">{t("companies.learnedAliases")}</span>
                          <div className="alias-row">
                            {entry.learned.map((a) => (
                              <span key={`learned:${a}`} className="alias-chip alias-chip-learned">
                                {a}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}
        </>
      )}

      {/* Add name */}
      <Modal
        open={addOpen}
        onClose={() => {
          if (busy) return;
          setFormError(null);
          setAddOpen(false);
        }}
        title={t("companies.addCompany")}
        icon="plus"
        footer={
          <>
            <Button
              onClick={() => {
                setFormError(null);
                setAddOpen(false);
              }}
              disabled={busy}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              onClick={submitAdd}
              loading={busy}
              disabled={!newName.trim()}
              data-autofocus
            >
              {t("common.add")}
            </Button>
          </>
        }
      >
        <Field label={t("companies.nameLabel")} htmlFor="company-name">
          <input
            id="company-name"
            className="input"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("companies.namePlaceholder")}
            data-autofocus
            dir="auto"
            onKeyDown={(e) => e.key === "Enter" && submitAdd()}
          />
        </Field>
        <Field
          label={
            <>
              {t("companies.aliasesLabel")} <span className="muted">({t("common.optional")})</span>
            </>
          }
          hint={t("companies.aliasesHint")}
          htmlFor="company-aliases"
        >
          <input
            id="company-aliases"
            className="input"
            value={newAliases}
            onChange={(e) => setNewAliases(e.target.value)}
            placeholder={t("companies.aliasesPlaceholder")}
            dir="auto"
            onKeyDown={(e) => e.key === "Enter" && submitAdd()}
          />
        </Field>
        {formError && <p className="field-error">{formError}</p>}
      </Modal>

      {/* Rename */}
      <Modal
        open={renameEntry !== null}
        onClose={() => {
          if (busy) return;
          setFormError(null);
          setRenameEntry(null);
        }}
        title={t("companies.renameTitle", { name: renameEntry?.canonical ?? "" })}
        icon="edit"
        tone="accent"
        footer={
          <>
            <Button
              onClick={() => {
                setFormError(null);
                setRenameEntry(null);
              }}
              disabled={busy}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              onClick={submitRename}
              loading={busy}
              disabled={!renameValue.trim()}
            >
              {t("common.save")}
            </Button>
          </>
        }
      >
        <Field label={t("companies.renameNew")} htmlFor="rename-company">
          <input
            id="rename-company"
            className="input"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            data-autofocus
            dir="auto"
            onKeyDown={(e) => e.key === "Enter" && submitRename()}
          />
        </Field>
        {formError && <p className="field-error">{formError}</p>}
      </Modal>

      {/* Merge */}
      <Modal
        open={mergeEntry !== null}
        onClose={() => {
          if (busy) return;
          setFormError(null);
          setMergeEntry(null);
        }}
        title={t("companies.mergeTitle", { name: mergeEntry?.canonical ?? "" })}
        icon="merge"
        tone="accent"
        footer={
          <>
            <Button
              onClick={() => {
                setFormError(null);
                setMergeEntry(null);
              }}
              disabled={busy}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              onClick={submitMerge}
              loading={busy}
              disabled={!mergeTarget.trim()}
            >
              {t("companies.mergeAction")}
            </Button>
          </>
        }
      >
        <p className="modal-text">{t("companies.mergeDesc")}</p>
        <Field label={t("companies.mergeInto")} htmlFor="merge-target">
          <select
            id="merge-target"
            className="input select"
            value={mergeTarget}
            onChange={(e) => setMergeTarget(e.target.value)}
            data-autofocus
          >
            <option value="">—</option>
            {entries
              .filter((e) => e.canonical !== mergeEntry?.canonical)
              .map((e) => (
                <option key={e.canonical} value={e.canonical}>
                  {e.canonical}
                </option>
              ))}
          </select>
        </Field>
        {formError && <p className="field-error">{formError}</p>}
      </Modal>
    </div>
  );
}
