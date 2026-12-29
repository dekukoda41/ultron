// biome-ignore-all lint/suspicious/noArrayIndexKey: preview pages are an ordered snapshot of one document.
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { errorText } from "../lib/errors";
import type { PreviewData } from "../types";
import { Icon } from "./Icons";
import { Button, Modal, Spinner } from "./ui";

export function PreviewModal({ path, onClose }: { path: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const [data, setData] = useState<PreviewData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: preview is loaded once per path/retry; errors are translated when rendered.
  useEffect(() => {
    let alive = true;
    if (!path) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setData(null);
    setError(null);
    api
      .previewFile(path, 4)
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((e) => {
        if (alive) setError(e);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [path, attempt]);

  const title = data?.name ?? path?.split(/[\\/]/).pop() ?? t("preview.title");

  return (
    <Modal open={path !== null} onClose={onClose} title={title} size="xl" icon="eye">
      <div className="preview-body">
        {loading && (
          <div className="preview-loading">
            <Spinner size={22} />
            <span>{t("preview.loading")}</span>
          </div>
        )}
        {error !== null && (
          <div className="callout callout-error">
            <Icon name="alertCircle" size={18} />
            <div>
              <p>{t("preview.failed")}</p>
              <p className="callout-sub">{errorText(t, error)}</p>
            </div>
            <Button size="sm" onClick={() => setAttempt((value) => value + 1)}>
              {t("common.retry")}
            </Button>
          </div>
        )}
        {data && (
          <>
            {data.note && (
              <div className="callout callout-info">
                <Icon name="info" size={18} />
                <p>{data.note}</p>
              </div>
            )}
            {data.truncated && (
              <p className="preview-note">
                <Icon name="info" size={14} /> {t("preview.truncated")}
              </p>
            )}
            <div className="preview-pages">
              {data.pages.map((page, index) => (
                <figure key={`page-${index + 1}`} className="preview-page">
                  {page.kind === "image" && page.dataUrl ? (
                    <img
                      src={page.dataUrl}
                      alt={`${title} — ${t("preview.page", { n: index + 1 })}`}
                    />
                  ) : (
                    <pre className="preview-text">{page.text || "—"}</pre>
                  )}
                  <figcaption>
                    {data.format === "pdf" || data.format === "image"
                      ? t("preview.page", { n: index + 1 })
                      : t("preview.textPage")}
                  </figcaption>
                </figure>
              ))}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
