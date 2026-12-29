// Typed bridge to the Rust backend. When the UI runs in a plain browser
// (`npm run dev` without Tauri) an in-memory demo backend is used instead so
// the interface can be reviewed without a native shell.
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppInfo,
  ApplyReport,
  BatchSummary,
  ConfigUpdate,
  ConfigView,
  ModelInfo,
  NamesView,
  OcrStatus,
  Plan,
  PlanEvent,
  PlanRequest,
  PreviewData,
  ProviderInfo,
  ProviderProbe,
  TestResult,
  UndoReport,
} from "../types";

export const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let demoBackend: Promise<typeof import("./demo-backend")> | null = null;

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (isTauri()) return invoke<T>(cmd, args);
  demoBackend ??= import("./demo-backend");
  const { mockCall } = await demoBackend;
  return mockCall<T>(cmd, args);
}

export const api = {
  appInfo: () => call<AppInfo>("app_info"),
  getConfig: () => call<ConfigView>("get_config"),
  saveConfig: (update: ConfigUpdate) => call<ConfigView>("save_config", { update }),
  providerCatalog: () => call<ProviderInfo[]>("provider_catalog"),
  discoverModels: (probe?: ProviderProbe | null) =>
    call<ModelInfo[]>("discover_models", { probe: probe ?? null }),
  testConnection: (probe?: ProviderProbe | null) =>
    call<TestResult>("test_connection", { probe: probe ?? null }),
  ocrStatus: () => call<OcrStatus>("ocr_status"),
  fetchOcrModels: (pack?: string) => call<OcrStatus>("fetch_ocr_models", { pack }),
  importOcrModels: (source: string, pack?: string) =>
    call<OcrStatus>("import_ocr_models", { source, pack }),
  planDocuments: (request: PlanRequest) => call<Plan>("plan_documents", { request }),
  cancelOperation: () => call<void>("cancel_operation"),
  applyPlan: (plan: Plan, noEnrich: boolean, noLearn: boolean) =>
    call<ApplyReport>("apply_plan", { request: { plan, noEnrich, noLearn } }),
  previewFile: (path: string, maxPages = 4) =>
    call<PreviewData>("preview_file", { request: { path, maxPages } }),
  listHistory: () => call<BatchSummary[]>("list_history"),
  undoOperation: (batchId?: string | null, all = false) =>
    call<UndoReport>("undo_operation", { batchId: batchId ?? null, all }),
  listNames: (field?: string | null) => call<NamesView>("list_names", { field: field ?? null }),
  addName: (name: string, aliases: string[], field?: string | null) =>
    call<NamesView>("add_name", { request: { name, aliases, field: field ?? null } }),
  renameName: (oldName: string, newName: string, field?: string | null) =>
    call<NamesView>("rename_name", {
      request: { old: oldName, new: newName, field: field ?? null },
    }),
  mergeName: (from: string, into: string, field?: string | null) =>
    call<NamesView>("merge_name", { request: { from, into, field: field ?? null } }),
  acceptReview: (names: string[], all = false, field?: string | null) =>
    call<NamesView>("accept_review", { request: { names, all, field: field ?? null } }),
};

export async function onPlanEvent(handler: (event: PlanEvent) => void): Promise<UnlistenFn> {
  if (!isTauri()) return () => {};
  const a = await listen<PlanEvent>("plan-progress", (e) => handler(e.payload));
  const b = await listen<PlanEvent>("apply-progress", (e) => handler(e.payload));
  return () => {
    a();
    b();
  };
}
