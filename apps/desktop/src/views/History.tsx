// biome-ignore-all lint/a11y/useSemanticElements: CSS-grid table keeps the existing layout.
// biome-ignore-all lint/a11y/useFocusableInteractive: static history table, not an interactive grid widget.
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../app-context";
import { Icon } from "../components/Icons";
import { Badge, Button, ConfirmDialog, EmptyState, IconButton, Spinner } from "../components/ui";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { errorText } from "../lib/errors";
import type { BatchSummary } from "../types";

export function History() {
  const { t, formatDate, formatNumber } = useI18n();
  const { toast, refreshConfig } = useApp();
  const request = useRef(0);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [confirm, setConfirm] = useState<{ id?: string; all?: boolean } | null>(null);
  const [undoing, setUndoing] = useState(false);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const next = await api.listHistory();
      if (id === request.current) setBatches(next);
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

  const activeCount = batches.filter((b) => !b.undone).length;

  async function runUndo() {
    if (undoing || !confirm) return;
    setUndoing(true);
    try {
      const result = await api.undoOperation(confirm.id ?? null, Boolean(confirm.all));
      if (result.failed > 0) toast(t("history.undoFailed"), "error");
      else toast(t("history.undoDone"), "success");
      setConfirm(null);
      await load();
      void refreshConfig();
    } catch (e) {
      toast(errorText(t, e), "error");
      setConfirm(null);
    } finally {
      setUndoing(false);
    }
  }

  return (
    <div className="view view-history">
      <header className="view-head">
        <div>
          <p className="eyebrow">{t("nav.history")}</p>
          <h1>{t("history.title")}</h1>
          <p className="view-subtitle">{t("history.subtitle")}</p>
        </div>
        {activeCount > 0 && (
          <Button icon="undo" onClick={() => setConfirm({ all: true })}>
            {t("history.undoAll")}
          </Button>
        )}
      </header>

      {loading ? (
        <div className="center-loading">
          <Spinner size={22} />
          <span>{t("common.loading")}</span>
        </div>
      ) : error ? (
        <div className="callout callout-error">
          <Icon name="alertCircle" size={18} />
          <div>
            <p>{t("history.loadFailed")}</p>
            <p className="callout-sub">{errorText(t, error)}</p>
          </div>
          <Button size="sm" onClick={() => void load()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : batches.length === 0 ? (
        <EmptyState
          icon="history"
          title={t("history.empty")}
          description={t("history.emptyDesc")}
        />
      ) : (
        <div className="table-card">
          <div className="data-table history-table" role="table" aria-label={t("history.title")}>
            <div className="data-row data-head" role="row">
              <span role="columnheader">{t("history.date")}</span>
              <span role="columnheader">{t("history.files")}</span>
              <span role="columnheader">{t("history.metadata")}</span>
              <span role="columnheader">{t("history.names")}</span>
              <span role="columnheader">{t("history.status")}</span>
              <span role="columnheader" className="align-end">
                {t("history.actions")}
              </span>
            </div>
            {batches.map((batch) => (
              <div
                key={batch.batch_id}
                className={`data-row ${batch.undone ? "is-muted" : ""}`}
                role="row"
              >
                <span className="cell-date" role="cell">
                  <span className="date-main">{formatDate(batch.timestamp, true)}</span>
                  <code className="batch-code" title={batch.batch_id}>
                    {batch.batch_id.slice(-12)}
                  </code>
                </span>
                <span role="cell" className="cell-number">
                  {formatNumber(batch.file_count)}
                </span>
                <span role="cell" className="cell-number">
                  {formatNumber(batch.metadata_count)}
                </span>
                <span role="cell" className="cell-number">
                  {formatNumber(batch.name_count)}
                </span>
                <span role="cell">
                  <Badge
                    tone={batch.undone ? "neutral" : "success"}
                    icon={batch.undone ? undefined : "check"}
                  >
                    {batch.undone ? t("history.undone") : t("history.active")}
                  </Badge>
                </span>
                <span role="cell" className="align-end">
                  {!batch.undone && (
                    <IconButton
                      icon="undo"
                      label={`${t("history.undo")} ${batch.batch_id}`}
                      onClick={() => setConfirm({ id: batch.batch_id })}
                    />
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.all ? t("history.undoAll") : t("history.confirmUndoTitle")}
        description={confirm?.all ? t("history.confirmUndoAllDesc") : t("history.confirmUndoDesc")}
        confirmLabel={t("history.undo")}
        cancelLabel={t("common.cancel")}
        onConfirm={runUndo}
        onCancel={() => setConfirm(null)}
        icon="undo"
        busy={undoing}
      />
    </div>
  );
}
