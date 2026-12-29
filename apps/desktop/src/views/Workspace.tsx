import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../app-context";
import { DetailsDrawer } from "../components/DetailsDrawer";
import { formatIcon, Icon } from "../components/Icons";
import { PreviewModal } from "../components/PreviewModal";
import { Badge, Button, EmptyState, IconButton, Segmented, Switch } from "../components/ui";
import { useI18n } from "../i18n";
import { api, isTauri, onPlanEvent } from "../lib/api";
import { errorText } from "../lib/errors";
import type { ApplyReport, FileReport, Plan, PlanItem, PlanRequest, PlanStatus } from "../types";

type Phase = "select" | "planning" | "review" | "applying" | "result";
type Filter = "all" | "rename" | "review" | "failed";

interface WorkspaceSession {
  phase: Phase;
  paths: string[];
  recursive: boolean;
  plan: Plan | null;
  originalNames: Record<string, string>;
  selected: Set<string>;
  report: ApplyReport | null;
  filter: Filter;
  query: string;
}

// The workspace keeps an in-memory session so switching to History, Companies
// or Settings and coming back does not silently discard a review plan.
let workspaceSession: WorkspaceSession | null = null;

function readWorkspaceSession(): WorkspaceSession {
  const empty: WorkspaceSession = {
    phase: "select",
    paths: [],
    recursive: false,
    plan: null,
    originalNames: {},
    selected: new Set(),
    report: null,
    filter: "all",
    query: "",
  };
  if (!workspaceSession) return empty;
  const saved = workspaceSession;
  if (saved.phase === "planning" || saved.phase === "applying") {
    return { ...empty, paths: saved.paths, recursive: saved.recursive };
  }
  if (saved.phase === "review" && !saved.plan) {
    return { ...empty, paths: saved.paths, recursive: saved.recursive };
  }
  if (saved.phase === "result" && !saved.report) {
    return { ...saved, phase: saved.plan ? "review" : "select", report: null };
  }
  return { ...saved, selected: new Set(saved.selected) };
}

const basename = (p: string) => p.split(/[\\/]/).pop() || p;
const dirname = (p: string) => {
  const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  return i > 0 ? p.slice(0, i) : "";
};
const extOf = (name: string) => {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : "";
};

const FILE_EXTENSIONS = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "tif",
  "tiff",
  "bmp",
  "gif",
  "docx",
  "xlsx",
];

const REVIEW_WARNINGS = [
  "needs_review",
  "counterparty_missing",
  "direction_uncertain",
  "low_quality",
  "ocr_models_missing",
  "file_needs_review",
  "partial_text",
];

function needsReview(item: PlanItem): boolean {
  if (item.status !== "rename") return false;
  if (item.company_match?.outcome === "review") return true;
  if (item.learn?.action === "new_entry" && item.learn.review) return true;
  return item.warnings.some((w) =>
    REVIEW_WARNINGS.some((code) => w.toLowerCase().startsWith(code)),
  );
}

function validateName(source: string, name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "empty";
  if (trimmed === "." || trimmed === "..") return "invalid";
  if (/[\\/]/.test(trimmed)) return "invalid";
  if (/[<>:"|?*]/.test(trimmed)) return "invalid";
  if ([...trimmed].some((c) => c.charCodeAt(0) < 0x20)) return "invalid";
  if (/^[. ]|[. ]$/.test(trimmed)) return "invalid";
  const srcExt = extOf(basename(source));
  if (extOf(trimmed) !== srcExt) return "ext";
  if (new TextEncoder().encode(trimmed).length > 255) return "long";
  return null;
}

function statusTone(status: PlanStatus): "success" | "warning" | "danger" | "neutral" | "accent" {
  switch (status) {
    case "rename":
      return "accent";
    case "unchanged":
      return "neutral";
    case "failed":
      return "danger";
    default:
      return "neutral";
  }
}

export function Workspace() {
  const { t, formatDate } = useI18n();
  const app = useApp();
  const { config, toast, refreshConfig, setBusy } = app;

  const [session] = useState(readWorkspaceSession);
  const [phase, setPhase] = useState<Phase>(session.phase);
  const [paths, setPaths] = useState<string[]>(session.paths);
  const [recursive, setRecursive] = useState(session.recursive);
  const [plan, setPlan] = useState<Plan | null>(session.plan);
  const [originalNames, setOriginalNames] = useState<Record<string, string>>(session.originalNames);
  const [selected, setSelected] = useState<Set<string>>(new Set(session.selected));
  const [report, setReport] = useState<ApplyReport | null>(session.report);
  const [progress, setProgress] = useState({ total: 0, done: 0, current: "" });
  const [cancelling, setCancelling] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [filter, setFilter] = useState<Filter>(session.filter);
  const [query, setQuery] = useState(session.query);
  const [detailsSource, setDetailsSource] = useState<string | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [editingSource, setEditingSource] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editError, setEditError] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const cancelEditRef = useRef(false);
  const dragDepth = useRef(0);
  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Tell the shell that an operation is running so navigation cannot unmount
  // this view and lose its progress while the backend is still working.
  const operationActive = phase === "planning" || phase === "applying";
  useEffect(() => {
    setBusy(operationActive);
    return () => setBusy(false);
  }, [operationActive, setBusy]);

  // Preserve the current review/result when another view is opened.
  useEffect(() => {
    workspaceSession = {
      phase,
      paths,
      recursive,
      plan,
      originalNames,
      selected,
      report,
      filter,
      query,
    };
  }, [phase, paths, recursive, plan, originalNames, selected, report, filter, query]);

  useEffect(() => {
    if (editingSource) editInputRef.current?.focus();
  }, [editingSource]);

  // Progress events from the Rust backend.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    onPlanEvent((event) => {
      if (disposed) return;
      switch (event.event) {
        case "plan_started":
          setProgress({ total: event.total, done: 0, current: "" });
          break;
        case "file_started":
          setProgress((p) => ({ ...p, current: basename(event.source) }));
          break;
        case "file_analyzed":
          // Workers finish out of order, so count completed files instead of
          // trusting the event index (which would stall progress).
          setProgress((p) => ({ ...p, done: Math.min(p.total, p.done + 1) }));
          break;
        case "apply_started":
          setProgress({ total: event.total, done: 0, current: "" });
          break;
        case "file_applied":
          setProgress((p) => ({
            ...p,
            done: Math.min(p.total, p.done + 1),
            current: basename(event.source),
          }));
          break;
      }
    })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const addPaths = useCallback((incoming: string[]) => {
    const cleaned = incoming.map((p) => p.replace(/^"|"$/g, "").trim()).filter(Boolean);
    if (!cleaned.length) return;
    setPaths((prev) => {
      const seen = new Set(prev);
      return [...prev, ...cleaned.filter((p) => !seen.has(p))];
    });
  }, []);

  // Native drag and drop (Tauri webview).
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((event) => {
          const payload = event.payload as { type: string; paths?: string[] };
          const selecting = phaseRef.current === "select";
          if (payload.type === "enter" || payload.type === "over") {
            if (selecting) setDragOver(true);
          }
          if (payload.type === "leave") setDragOver(false);
          if (payload.type === "drop") {
            setDragOver(false);
            if (selecting && payload.paths?.length) addPaths(payload.paths);
          }
        }),
      )
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [addPaths]);

  async function pickFiles() {
    if (!isTauri()) {
      addPaths(["/home/demo/Scans"]);
      return;
    }
    try {
      const picked = await open({
        multiple: true,
        directory: false,
        title: t("workspace.chooseFiles"),
        filters: [
          {
            name: t("settings.supportedTitle"),
            extensions: FILE_EXTENSIONS,
          },
        ],
      });
      if (picked) addPaths(Array.isArray(picked) ? picked : [picked]);
    } catch (e) {
      toast(errorText(t, e), "error");
    }
  }

  async function pickFolder() {
    if (!isTauri()) {
      addPaths(["/home/demo/Scans/Invoices"]);
      return;
    }
    try {
      const picked = await open({
        multiple: false,
        directory: true,
        title: t("workspace.chooseFolder"),
      });
      if (typeof picked === "string") addPaths([picked]);
    } catch (e) {
      toast(errorText(t, e), "error");
    }
  }

  async function runPlan(list: string[]) {
    if (!list.length) return;
    if (config && !config.ready) {
      toast(t("workspace.providerNotReady"), "error");
      app.openOnboarding();
      return;
    }
    const hadPlan = plan !== null;
    setPhase("planning");
    setCancelling(false);
    setProgress({ total: list.length, done: 0, current: "" });
    setDetailsSource(null);
    try {
      const req: PlanRequest = { paths: list, recursive, profile: null };
      const result = await api.planDocuments(req);
      setPlan(result);
      const originals: Record<string, string> = {};
      for (const item of result.items) {
        if (item.proposed_name) originals[item.source] = item.proposed_name;
      }
      setOriginalNames(originals);
      setSelected(
        new Set(
          result.items
            .filter((i) => i.status === "rename" || i.status === "unchanged")
            .map((i) => i.source),
        ),
      );
      setFilter("all");
      setQuery("");
      setCancelling(false);
      setPhase("review");
      if (result.summary.failed > 0 && result.summary.rename === 0) {
        toast(t("workspace.summaryFailed", { n: result.summary.failed }), "error");
      }
    } catch (e) {
      setCancelling(false);
      toast(errorText(t, e), "error");
      // Keep the previous review available if re-analysis fails.
      setPhase(hadPlan ? "review" : "select");
    }
  }

  async function addMoreFiles() {
    if (!isTauri()) {
      toast(t("workspace.noMatches"), "info");
      return;
    }
    try {
      const picked = await open({
        multiple: true,
        directory: false,
        title: t("workspace.chooseFiles"),
        filters: [
          {
            name: t("settings.supportedTitle"),
            extensions: FILE_EXTENSIONS,
          },
        ],
      });
      if (!picked) return;
      const more = Array.isArray(picked) ? picked : [picked];
      const merged = Array.from(new Set([...pathsRef.current, ...more]));
      setPaths(merged);
      await runPlan(merged);
    } catch (e) {
      toast(errorText(t, e), "error");
    }
  }

  function cancelCurrent() {
    setCancelling(true);
    api.cancelOperation().catch((e) => {
      setCancelling(false);
      toast(errorText(t, e), "error");
    });
  }

  function startOver() {
    setPlan(null);
    setReport(null);
    setPaths([]);
    setSelected(new Set());
    setDetailsSource(null);
    setEditingSource(null);
    setFilter("all");
    setQuery("");
    setPhase("select");
  }

  function updateItem(source: string, patch: Partial<PlanItem>) {
    setPlan((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((it) => (it.source === source ? { ...it, ...patch } : it)),
          }
        : prev,
    );
  }

  function beginEdit(item: PlanItem) {
    cancelEditRef.current = false;
    setEditingSource(item.source);
    setEditValue(item.proposed_name ?? "");
    setEditError(false);
  }

  function cancelEdit() {
    cancelEditRef.current = true;
    setEditingSource(null);
    setEditError(false);
  }

  function commitEdit(item: PlanItem) {
    cancelEditRef.current = false;
    const value = editValue.trim();
    if (value === (item.proposed_name ?? "")) {
      setEditingSource(null);
      return;
    }
    const problem = validateName(item.source, value);
    if (problem) {
      setEditError(true);
      return;
    }
    updateItem(item.source, { proposed_name: value });
    setEditingSource(null);
    setEditError(false);
  }

  function resetName(item: PlanItem) {
    const original = originalNames[item.source];
    if (original) updateItem(item.source, { proposed_name: original });
  }

  function toggleSelected(source: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(source)) next.delete(source);
      else next.add(source);
      return next;
    });
  }

  const actionable = useMemo(
    () => (plan ? plan.items.filter((i) => i.status === "rename" || i.status === "unchanged") : []),
    [plan],
  );
  const selectedItems = useMemo(
    () => actionable.filter((i) => selected.has(i.source)),
    [actionable, selected],
  );
  async function applySelected() {
    if (!plan || selectedItems.length === 0) return;
    if (selectedItems.some((i) => validateName(i.source, i.proposed_name ?? ""))) {
      toast(t("workspace.invalidName"), "error");
      return;
    }
    const items = selectedItems;
    const summary = {
      total: items.length,
      rename: items.filter((i) => i.status === "rename").length,
      unchanged: items.filter((i) => i.status === "unchanged").length,
      failed: 0,
      cancelled: 0,
    };
    const applyPlan: Plan = { ...plan, items, summary };
    setPhase("applying");
    setCancelling(false);
    setProgress({ total: items.length, done: 0, current: "" });
    try {
      const result = await api.applyPlan(applyPlan, false, false);
      setReport(result);
      setCancelling(false);
      setPhase("result");
      refreshConfig().catch(() => {});
      const partial =
        result.summary.failed > 0 || result.summary.cancelled > 0 || result.summary.incomplete > 0;
      if (partial) {
        toast(t("result.titlePartial"), "error");
      } else {
        toast(t("result.title"), "success");
      }
    } catch (e) {
      setCancelling(false);
      toast(errorText(t, e), "error");
      setPhase("review");
    }
  }

  async function undoRun() {
    if (!report) return;
    setUndoing(true);
    try {
      const result = await api.undoOperation(report.batch_id);
      refreshConfig().catch(() => {});
      if (result.failed > 0) {
        toast(t("result.undoFailed"), "error");
      } else {
        toast(t("result.undoDone", { n: result.restored }), "success");
        startOver();
      }
    } catch (e) {
      toast(errorText(t, e), "error");
    } finally {
      setUndoing(false);
    }
  }

  const counts = useMemo(() => {
    const items = plan?.items ?? [];
    const rename = items.filter((i) => i.status === "rename").length;
    const unchanged = items.filter((i) => i.status === "unchanged").length;
    return {
      all: items.length,
      rename,
      unchanged,
      ready: rename + unchanged,
      review: items.filter(needsReview).length,
      failed: items.filter((i) => i.status === "failed" || i.status === "cancelled").length,
    };
  }, [plan]);

  const visibleItems = useMemo(() => {
    const items = plan?.items ?? [];
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "rename" && !(item.status === "rename" || item.status === "unchanged"))
        return false;
      if (filter === "failed" && !(item.status === "failed" || item.status === "cancelled"))
        return false;
      if (filter === "review" && !needsReview(item)) return false;
      if (!q) return true;
      return (
        basename(item.source).toLowerCase().includes(q) ||
        (item.proposed_name ?? "").toLowerCase().includes(q) ||
        (item.company ?? "").toLowerCase().includes(q)
      );
    });
  }, [plan, filter, query]);

  const detailsItem = plan?.items.find((i) => i.source === detailsSource) ?? null;

  const applySelectedRef = useRef(applySelected);
  applySelectedRef.current = applySelected;

  // Keyboard shortcuts in review mode. Only Ctrl/Cmd+Enter applies; plain
  // Enter stays with whatever control is focused, and shortcuts never fire
  // while a dialog/drawer or inline editor is open.
  useEffect(() => {
    if (phase !== "review") return;
    const onKey = (e: KeyboardEvent) => {
      if (detailsSource || previewPath || editingSource) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      const interactive = target?.closest(
        "input, textarea, select, button, a, [contenteditable='true'], [role='button'], [role='radio'], [role='switch'], [role='textbox'], [role='option']",
      );
      if (interactive) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        applySelectedRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, detailsSource, previewPath, editingSource]);

  // -------------------------------------------------------------------------
  // Render: selecting files
  // -------------------------------------------------------------------------
  if (phase === "select") {
    return (
      <div className="view view-workspace">
        <header className="view-head workspace-hero">
          <div>
            <p className="eyebrow">{t("workspace.title")}</p>
            <h1>{t("workspace.heroTitle")}</h1>
            <p className="view-subtitle">{t("workspace.heroSubtitle")}</p>
          </div>
          {config && !config.ready && (
            <div className="setup-banner">
              <Icon name="alertCircle" size={18} />
              <span>{t("workspace.providerNotReady")}</span>
              <Button size="sm" variant="primary" onClick={app.openOnboarding}>
                {t("workspace.openSetup")}
              </Button>
            </div>
          )}
        </header>

        {/* biome-ignore lint/a11y/noStaticElementInteractions: drag-and-drop target for files. */}
        <section
          className={`dropzone ${dragOver ? "is-dragover" : ""}`}
          onDragEnter={(e) => {
            e.preventDefault();
            dragDepth.current += 1;
            setDragOver(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => {
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (dragDepth.current === 0) setDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            dragDepth.current = 0;
            setDragOver(false);
            if (!isTauri()) {
              addPaths(["/home/demo/Scans"]);
            }
          }}
        >
          <div className="dropzone-art" aria-hidden="true">
            <span className="drop-file drop-file-1">
              <Icon name="filePdf" size={22} />
            </span>
            <span className="drop-file drop-file-2">
              <Icon name="fileImage" size={22} />
            </span>
            <span className="drop-file drop-file-3">
              <Icon name="fileDoc" size={22} />
            </span>
            <span className="drop-file drop-file-4">
              <Icon name="fileSheet" size={22} />
            </span>
            <span className="drop-arrow">
              <Icon name="arrowRight" size={22} />
            </span>
            <span className="drop-result">
              <Icon name="sparkles" size={22} />
            </span>
          </div>
          <h2>{t("workspace.dropTitle")}</h2>
          <p className="dropzone-hint">{t("workspace.dropHint")}</p>
          <div className="dropzone-actions">
            <Button variant="primary" icon="upload" onClick={pickFiles}>
              {t("workspace.chooseFiles")}
            </Button>
            <Button icon="folder" onClick={pickFolder}>
              {t("workspace.chooseFolder")}
            </Button>
          </div>
          <div className="dropzone-privacy">
            <Icon name="shield" size={15} />
            <span>{t("workspace.privacyNote")}</span>
          </div>
        </section>

        <div className="select-options">
          <div className="inline-switch">
            <Switch
              checked={recursive}
              onChange={setRecursive}
              label={t("workspace.includeSubfolders")}
            />
            <span>
              {t("workspace.includeSubfolders")}
              <small>{recursive ? t("workspace.recursiveOn") : t("workspace.recursiveOff")}</small>
            </span>
          </div>
        </div>

        {paths.length > 0 && (
          <section className="selected-panel">
            <header className="selected-head">
              <h3>{t("workspace.selectedCount", { count: paths.length })}</h3>
              <button type="button" className="link-btn" onClick={() => setPaths([])}>
                {t("workspace.clearList")}
              </button>
            </header>
            <ul className="selected-list">
              {paths.map((p) => (
                <li key={p}>
                  <span className="selected-file-icon">
                    <Icon name="file" size={16} />
                  </span>
                  <span className="selected-path">
                    <strong>{basename(p)}</strong>
                    <small>{dirname(p)}</small>
                  </span>
                  <IconButton
                    icon="x"
                    label={`${t("common.remove")} ${basename(p)}`}
                    onClick={() => setPaths((prev) => prev.filter((x) => x !== p))}
                  />
                </li>
              ))}
            </ul>
            <footer className="selected-foot">
              <span className="selected-foot-hint">{t("workspace.privacyNote")}</span>
              <Button variant="primary" size="lg" icon="sparkles" onClick={() => runPlan(paths)}>
                {paths.length === 1
                  ? t("workspace.analyzeOne")
                  : t("workspace.analyze", { count: paths.length })}
              </Button>
            </footer>
          </section>
        )}
        <PreviewModal path={previewPath} onClose={() => setPreviewPath(null)} />
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render: planning / applying progress
  // -------------------------------------------------------------------------
  if (phase === "planning" || phase === "applying") {
    const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    return (
      <div className="view view-workspace">
        <div className="progress-screen">
          <div className="progress-orb" aria-hidden="true">
            <Icon name={phase === "planning" ? "sparkles" : "checkCircle"} size={30} />
          </div>
          <h1>{phase === "planning" ? t("workspace.analyzing") : t("workspace.applyingTitle")}</h1>
          <p className="progress-current">
            {progress.current
              ? phase === "planning"
                ? t("workspace.analyzingFile", { name: progress.current })
                : progress.current
              : phase === "planning"
                ? t("workspace.dropHint")
                : ""}
          </p>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div className="progress-fill" style={{ width: `${Math.max(4, pct)}%` }} />
          </div>
          <div className="progress-meta">
            <span>
              {progress.done} / {progress.total}
            </span>
            <span>{pct}%</span>
          </div>
          {cancelling ? (
            <p className="muted">{t("workspace.cancelling")}</p>
          ) : (
            <Button icon="x" onClick={cancelCurrent}>
              {t("workspace.cancel")}
            </Button>
          )}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render: result
  // -------------------------------------------------------------------------
  if (phase === "result" && report) {
    const s = report.summary;
    const incomplete =
      s.failed > 0 || s.cancelled > 0 || s.incomplete > 0 || report.warnings.length > 0;
    const failedFiles = report.files.filter(
      (f) => (f.error || f.enrich_error || f.learn_error) && f.rename_status !== "cancelled",
    );
    const cancelledFiles = report.files.filter((f) => f.rename_status === "cancelled");
    const changedFiles = report.files.filter((f) => f.rename_status === "renamed");
    return (
      <div className="view view-result">
        <header className="result-hero">
          <div className={`result-mark ${incomplete ? "has-warnings" : ""}`}>
            <Icon name={incomplete ? "check" : "checkCircle"} size={34} />
          </div>
          <div className="result-heading">
            <p className="eyebrow">{t("workspace.title")}</p>
            <h1>{incomplete ? t("result.titlePartial") : t("result.title")}</h1>
            <p className="view-subtitle">{t("result.subtitle")}</p>
          </div>
          <div className="result-actions">
            <Button
              variant="primary"
              icon="undo"
              onClick={undoRun}
              loading={undoing}
              disabled={!report.batch_id}
            >
              {undoing ? t("result.undoing") : t("result.undoRun")}
            </Button>
            <Button icon="plus" onClick={startOver}>
              {t("result.newRun")}
            </Button>
          </div>
        </header>

        <section className="stat-grid">
          <div className="stat-card stat-accent">
            <span className="stat-label">{t("result.renamed")}</span>
            <span className="stat-value">{s.renamed}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">{t("result.unchanged")}</span>
            <span className="stat-value">{s.unchanged}</span>
          </div>
          <div className={`stat-card ${s.failed > 0 ? "stat-danger" : ""}`}>
            <span className="stat-label">{t("result.failed")}</span>
            <span className="stat-value">{s.failed}</span>
          </div>
          {s.incomplete > 0 && (
            <div className="stat-card stat-danger">
              <span className="stat-label">{t("result.incomplete")}</span>
              <span className="stat-value">{s.incomplete}</span>
            </div>
          )}
          {s.cancelled > 0 && (
            <div className="stat-card">
              <span className="stat-label">{t("result.cancelled")}</span>
              <span className="stat-value">{s.cancelled}</span>
            </div>
          )}
          <div className="stat-card">
            <span className="stat-label">{t("result.enriched")}</span>
            <span className="stat-value">{s.enriched}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">{t("result.learned")}</span>
            <span className="stat-value">{s.learned}</span>
          </div>
        </section>

        {report.batch_id && (
          <p className="batch-id">
            {t("result.batch", { id: "" })}
            <code>{report.batch_id}</code>
          </p>
        )}

        {report.warnings.length > 0 && (
          <div className="callout callout-warning result-warnings">
            <Icon name="alert" size={18} />
            <ul>
              {[...new Set(report.warnings)].map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        {failedFiles.length > 0 && (
          <section className="result-section">
            <h2>{t("result.failedList")}</h2>
            <ul className="result-files">
              {failedFiles.map((file) => (
                <ResultFile key={file.source} file={file} />
              ))}
            </ul>
          </section>
        )}

        {changedFiles.length > 0 && (
          <section className="result-section">
            <h2>{t("result.renamed")}</h2>
            <ul className="result-files">
              {changedFiles.map((file) => (
                <ResultFile key={file.source} file={file} showReveal />
              ))}
            </ul>
          </section>
        )}

        {cancelledFiles.length > 0 && (
          <section className="result-section">
            <h2>{t("result.cancelled")}</h2>
            <ul className="result-files">
              {cancelledFiles.map((file) => (
                <ResultFile key={file.source} file={file} />
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render: review table
  // -------------------------------------------------------------------------
  const showing = visibleItems;
  const filtersActive = filter !== "all" || query.trim().length > 0;
  return (
    <div className="view view-workspace">
      <header className="view-head review-head">
        <div>
          <p className="eyebrow">{t("workspace.title")}</p>
          <h1>{t("workspace.reviewTitle")}</h1>
          <p className="view-subtitle">
            {formatDate(plan?.created ?? new Date())} · {plan?.profile} · {plan?.model}
          </p>
        </div>
        <div className="review-head-actions">
          <Button icon="plus" size="sm" onClick={addMoreFiles}>
            {t("workspace.chooseFiles")}
          </Button>
          <Button icon="refresh" size="sm" onClick={() => runPlan(paths)}>
            {t("workspace.reanalyze")}
          </Button>
          <Button icon="reset" size="sm" variant="ghost" onClick={startOver}>
            {t("workspace.startOver")}
          </Button>
        </div>
      </header>

      <section className="summary-strip" aria-label={t("workspace.title")}>
        <div className="summary-pill summary-accent">
          <span className="summary-dot" />
          {t("workspace.summaryRename", { n: counts.rename })}
        </div>
        <div className="summary-pill">
          <span className="summary-dot" />
          {t("workspace.summaryUnchanged", { n: counts.unchanged })}
        </div>
        {counts.review > 0 && (
          <div className="summary-pill summary-warning">
            <span className="summary-dot" />
            {t("workspace.summaryReview", { n: counts.review })}
          </div>
        )}
        {counts.failed > 0 && (
          <div className="summary-pill summary-danger">
            <span className="summary-dot" />
            {t("workspace.summaryFailed", { n: counts.failed })}
          </div>
        )}
        <div className="summary-spacer" />
        <div className="summary-actions">
          <Button
            variant="primary"
            icon="check"
            onClick={applySelected}
            disabled={selectedItems.length === 0}
          >
            {selectedItems.length > 0
              ? t("workspace.renameSelected", { count: selectedItems.length })
              : t("workspace.renameAll")}
          </Button>
        </div>
      </section>

      <section className="review-toolbar">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("workspace.searchPlaceholder")}
            aria-label={t("workspace.searchPlaceholder")}
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setQuery("")}
              aria-label={t("common.close")}
            >
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
        <Segmented<Filter>
          ariaLabel={t("workspace.filterAll")}
          value={filter}
          onChange={setFilter}
          size="sm"
          options={[
            { value: "all", label: `${t("workspace.filterAll")} ${counts.all}` },
            { value: "rename", label: `${t("workspace.filterRename")} ${counts.ready}` },
            { value: "review", label: `${t("workspace.filterReview")} ${counts.review}` },
            { value: "failed", label: `${t("workspace.filterFailed")} ${counts.failed}` },
          ]}
        />
        <div className="select-all">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={actionable.length > 0 && selectedItems.length === actionable.length}
              onChange={(e) =>
                setSelected(e.target.checked ? new Set(actionable.map((i) => i.source)) : new Set())
              }
            />
            <span>{t("workspace.selectAll")}</span>
          </label>
        </div>
      </section>

      {showing.length === 0 ? (
        <EmptyState
          icon="search"
          title={t("workspace.noMatches")}
          description={filtersActive ? t("workspace.noMatchesDesc") : t("workspace.noPlanDesc")}
          action={
            filtersActive ? (
              <Button
                size="sm"
                icon="x"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
              >
                {t("workspace.clearFilters")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="plan-list">
          {showing.map((item) => {
            const canSelect = item.status === "rename" || item.status === "unchanged";
            const checked = selected.has(item.source);
            const editing = editingSource === item.source;
            const review = needsReview(item);
            const changedFromOriginal =
              originalNames[item.source] != null &&
              originalNames[item.source] !== item.proposed_name;
            return (
              <li
                key={item.source}
                className={`plan-row ${detailsSource === item.source ? "is-active" : ""} ${
                  review ? "needs-review" : ""
                } ${item.status === "failed" ? "is-failed" : ""}`}
              >
                <div className="plan-row-check">
                  <label className="checkbox checkbox-only">
                    <input
                      type="checkbox"
                      disabled={!canSelect}
                      checked={checked}
                      onChange={() => toggleSelected(item.source)}
                      aria-label={t("workspace.selectRow", { name: basename(item.source) })}
                    />
                  </label>
                </div>

                <div className="plan-source">
                  <span className={`file-badge file-badge-${item.format ?? "file"}`}>
                    <Icon name={formatIcon(item.format)} size={19} />
                  </span>
                  <div className="plan-source-text">
                    <span className="plan-source-name" title={item.source}>
                      {basename(item.source)}
                    </span>
                    <span className="plan-source-dir" title={dirname(item.source)}>
                      {dirname(item.source) || "—"}
                    </span>
                  </div>
                </div>

                <div className="plan-arrow" aria-hidden="true">
                  <Icon name="arrowRight" size={16} />
                </div>

                <div className="plan-target">
                  {editing ? (
                    <div className="name-edit">
                      <input
                        ref={editInputRef}
                        className={`input input-sm ${editError ? "has-error" : ""}`}
                        value={editValue}
                        dir="auto"
                        onChange={(e) => {
                          setEditValue(e.target.value);
                          setEditError(false);
                        }}
                        onBlur={() => {
                          if (cancelEditRef.current) {
                            cancelEditRef.current = false;
                            return;
                          }
                          commitEdit(item);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitEdit(item);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            cancelEdit();
                          }
                        }}
                        aria-label={t("workspace.newName")}
                        aria-invalid={editError}
                      />
                      {editError && (
                        <span className="inline-error">{t("workspace.invalidName")}</span>
                      )}
                    </div>
                  ) : item.proposed_name ? (
                    <div className="name-display">
                      <button
                        type="button"
                        className="name-text"
                        dir="auto"
                        title={item.proposed_name}
                        onDoubleClick={() => beginEdit(item)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === "F2") {
                            e.preventDefault();
                            beginEdit(item);
                          }
                        }}
                      >
                        {item.proposed_name}
                      </button>
                      {canSelect && (
                        <div className="row-actions-inline">
                          {changedFromOriginal && (
                            <IconButton
                              icon="reset"
                              label={t("workspace.resetName")}
                              size={14}
                              onClick={() => resetName(item)}
                            />
                          )}
                          <IconButton
                            icon="edit"
                            label={t("workspace.editName")}
                            size={14}
                            onClick={() => beginEdit(item)}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="muted">—</span>
                  )}
                  <div className="plan-badges">
                    <Badge tone={statusTone(item.status)}>
                      {item.status === "rename"
                        ? t("workspace.statusRename")
                        : item.status === "unchanged"
                          ? t("workspace.statusUnchanged")
                          : item.status === "failed"
                            ? t("workspace.statusFailed")
                            : t("workspace.statusCancelled")}
                    </Badge>
                    {review && (
                      <Badge tone="warning" icon="alert">
                        {t("workspace.filterReview")}
                      </Badge>
                    )}
                    {item.status === "failed" && item.error && (
                      <span className="row-error" title={item.error.hint ?? item.error.message}>
                        {item.error.message}
                      </span>
                    )}
                    {item.status === "rename" && !review && item.company && (
                      <span className="row-company">
                        <Icon name="companies" size={12} /> {item.company}
                      </span>
                    )}
                  </div>
                </div>

                <div className="plan-row-actions">
                  <IconButton
                    icon="eye"
                    label={t("workspace.preview")}
                    onClick={() => setPreviewPath(item.source)}
                  />
                  <button
                    type="button"
                    className="details-btn"
                    onClick={() => setDetailsSource(item.source)}
                    aria-label={t("workspace.details")}
                  >
                    <Icon name="info" size={16} />
                    <span>{t("workspace.details")}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <DetailsDrawer
        item={detailsItem}
        onClose={() => setDetailsSource(null)}
        onPreview={(item) => setPreviewPath(item.source)}
      />
      <PreviewModal path={previewPath} onClose={() => setPreviewPath(null)} />
    </div>
  );
}

function ResultFile({ file, showReveal }: { file: FileReport; showReveal?: boolean }) {
  const { t } = useI18n();
  const target = file.target ?? file.source;
  const renamed = file.rename_status === "renamed";
  const oldName = basename(file.source);
  const newName = basename(target);
  const hasProblem = Boolean(file.error || file.enrich_error || file.learn_error);
  return (
    <li className={`result-file ${hasProblem ? "is-failed" : ""}`}>
      <span className={`file-badge file-badge-${extOf(oldName) === "pdf" ? "pdf" : "file"}`}>
        <Icon name={hasProblem ? "alertCircle" : "checkCircle"} size={18} />
      </span>
      <div className="result-file-text">
        {renamed ? (
          <>
            <span className="result-old">{oldName}</span>
            <Icon name="arrowRight" size={13} className="result-arrow" />
            <span className="result-new" dir="auto">
              {newName}
            </span>
          </>
        ) : (
          <span className="result-new" dir="auto">
            {oldName}
          </span>
        )}
        <div className="result-file-meta">
          {file.enrich_status === "enriched" && (
            <Badge tone="success">{t("result.enriched")}</Badge>
          )}
          {file.learn_status === "entry_added" && <Badge tone="info">{t("result.learned")}</Badge>}
          {file.rename_status === "cancelled" && (
            <Badge tone="neutral">{t("workspace.statusCancelled")}</Badge>
          )}
          {file.error && <span className="row-error">{file.error.message}</span>}
          {file.enrich_error && (
            <span className="row-error">
              {t("result.enrichFailed")}: {file.enrich_error.message}
            </span>
          )}
          {file.learn_error && (
            <span className="row-error">
              {t("result.learnFailed")}: {file.learn_error.message}
            </span>
          )}
        </div>
      </div>
      {showReveal && isTauri() && (
        <IconButton
          icon="folderOpen"
          label={t("result.showInFolder")}
          onClick={() => revealItemInDir(target).catch(() => {})}
        />
      )}
    </li>
  );
}
