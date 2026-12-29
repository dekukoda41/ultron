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
  FileReport,
  ModelInfo,
  NamesView,
  OcrStatus,
  Plan,
  PlanEvent,
  PlanItem,
  PlanRequest,
  PreviewData,
  ProviderInfo,
  ProviderProbe,
  TestResult,
  UndoReport,
} from "../types";
import { FALLBACK_PROVIDERS } from "./providers";

export const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (isTauri()) return invoke<T>(cmd, args);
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

// ---------------------------------------------------------------------------
// Browser demo backend
// ---------------------------------------------------------------------------

const nowIso = () => new Date().toISOString();

const demoConfig = (): ConfigView => ({
  version: "0.0.1-beta",
  schemaVersion: 4,
  configExists: true,
  configPath: "~/.config/ultron/config.yaml",
  envPath: "~/.config/ultron/.env",
  dataDir: "~/.local/share/ultron",
  nameListsDir: "~/.config/ultron/name-lists",
  provider: "openai",
  model: "gpt-6-luna",
  baseUrl: "",
  temperature: 0.0,
  maxRetries: 2,
  hasApiKey: true,
  apiKeyVar: "OPENAI_API_KEY",
  privacy: "cloud",
  profile: "business",
  profiles: [
    { id: "business", builtin: true },
    { id: "academic", builtin: true },
  ],
  companyNames: ["Northwind Trading"],
  outputLanguage: "English",
  dateFormat: "%Y%m%d",
  amountFormat: "{currency} {amount}",
  decimalSeparator: ".",
  enrichEnabled: true,
  autoLearn: true,
  decider: "ai",
  promptExtension: "",
  hasDeciderApiKey: false,
  deciderApiKeyVar: null,
  ocr: "auto",
  vision: "auto",
  maxPages: 3,
  incomingInvoice: "AP",
  outgoingInvoice: "AR",
  textQualityThreshold: 0.8,
  ocrLanguage: "auto",
  ocrThreads: 4,
  valid: true,
  ready: true,
  issues: [],
  providerIssue: null,
  ocrEngine: true,
});

const mock = {
  config: demoConfig(),
  names: [
    {
      canonical: "ACME Corporation",
      aliases: [],
      learned: ["ACME Corp"],
      source: "auto" as const,
      added: "2026-10-02",
      review: false,
      evidence: null,
    },
    {
      canonical: "Globex",
      aliases: ["Globex Inc"],
      learned: [],
      source: "user" as const,
      added: "2026-09-14",
      review: false,
      evidence: null,
    },
    {
      canonical: "Initech Solutions",
      aliases: [],
      learned: ["Initech Sol."],
      source: "auto" as const,
      added: "2026-11-21",
      review: true,
      evidence: {
        reason: "close match, ambiguous without decider",
        candidates: [{ name: "Initech", score: 0.78 }],
        source: "initech-invoice.pdf",
        batch: "20261121T091400-a1b2c3",
      },
    },
  ] as NamesView["entries"],
  history: [
    {
      batch_id: "20261121T091400-a1b2c3",
      timestamp: "2026-11-21T09:14:00Z",
      file_count: 4,
      metadata_count: 4,
      name_count: 1,
      undone: false,
    },
    {
      batch_id: "20261002T163000-9f8e7d",
      timestamp: "2026-10-02T16:30:00Z",
      file_count: 7,
      metadata_count: 7,
      name_count: 2,
      undone: true,
    },
  ] as BatchSummary[],
  plan: null as Plan | null,
};

const demoUrl = (label: string, sub: string, tone = "#4f46e5", bg = "#f8fafc") => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="800" viewBox="0 0 620 800">
  <rect width="620" height="800" fill="${bg}"/>
  <rect x="48" y="48" width="524" height="704" rx="10" fill="#ffffff" stroke="#d7dce5"/>
  <rect x="84" y="96" width="188" height="20" rx="4" fill="${tone}"/>
  <text x="84" y="176" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#0f172a">${label}</text>
  <text x="84" y="214" font-family="Arial, sans-serif" font-size="18" fill="#64748b">${sub}</text>
  <rect x="84" y="270" width="452" height="1" fill="#e2e8f0"/>
  <text x="84" y="316" font-family="Arial, sans-serif" font-size="17" fill="#334155">Bill to: Northwind Trading</text>
  <text x="84" y="352" font-family="Arial, sans-serif" font-size="17" fill="#334155">Invoice date: 15 March 2024</text>
  <text x="84" y="388" font-family="Arial, sans-serif" font-size="17" fill="#334155">Invoice number: INV-2024-0184</text>
  <rect x="84" y="450" width="452" height="44" fill="#f1f5f9"/>
  <text x="100" y="478" font-family="Arial, sans-serif" font-size="16" fill="#475569">Description</text>
  <text x="470" y="478" font-family="Arial, sans-serif" font-size="16" fill="#475569">Amount</text>
  <text x="100" y="530" font-family="Arial, sans-serif" font-size="17" fill="#334155">Consulting services — Q1</text>
  <text x="470" y="530" font-family="Arial, sans-serif" font-size="17" fill="#334155">4,000.00</text>
  <text x="100" y="566" font-family="Arial, sans-serif" font-size="17" fill="#334155">Support retainer</text>
  <text x="470" y="566" font-family="Arial, sans-serif" font-size="17" fill="#334155">258.80</text>
  <rect x="84" y="620" width="452" height="1" fill="#e2e8f0"/>
  <text x="330" y="662" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="#0f172a">Total due</text>
  <text x="440" y="662" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${tone}">EUR 4,258.80</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

interface DemoItem {
  source: string;
  format: "pdf" | "image" | "docx" | "xlsx";
  proposed: string | null;
  status: "rename" | "failed";
  company: string | null;
  fields: Record<string, string>;
  warnings: string[];
  quality: number | null;
  tier: "text" | "ocr" | null;
  formatLabel: string;
}

const demoItems = (): DemoItem[] => [
  {
    source: "/home/demo/Scans/acme-invoice.pdf",
    format: "pdf" as const,
    proposed: "20240315 ACME AP EUR 4258.80.pdf",
    status: "rename" as const,
    company: "ACME",
    fields: {
      document_date: "2024-03-15",
      company_name: "ACME",
      issuer: "ACME Corporation",
      recipient: "Northwind Trading",
      document_type: "AP",
      total_amount: "4258.80",
      currency: "EUR",
      description: "Consulting services",
    },
    warnings: [],
    quality: 0.98,
    tier: "text" as const,
    formatLabel: "PDF",
  },
  {
    source: "/home/demo/Scans/scan-contract.png",
    format: "image" as const,
    proposed: "20250122 Globex Letter.pdf",
    status: "rename" as const,
    company: "Globex",
    fields: {
      document_date: "2025-01-22",
      company_name: "Globex",
      issuer: "Globex Inc",
      recipient: "Northwind Trading",
      document_type: "Letter",
      total_amount: "",
      currency: "",
      description: "Notice of address change",
    },
    warnings: ["ocr_used"],
    quality: 0.82,
    tier: "ocr" as const,
    formatLabel: "PNG",
  },
  {
    source: "/home/demo/Scans/supplier-quote.docx",
    format: "docx" as const,
    proposed: "20250208 Mustermann AP EUR 1320.00.docx",
    status: "rename" as const,
    company: "Mustermann Consulting",
    fields: {
      document_date: "2025-02-08",
      company_name: "Mustermann Consulting",
      issuer: "Mustermann Consulting",
      recipient: "Northwind Trading",
      document_type: "AP",
      total_amount: "1320.00",
      currency: "EUR",
      description: "Quarterly maintenance",
    },
    warnings: [],
    quality: 0.94,
    tier: "text" as const,
    formatLabel: "DOCX",
  },
  {
    source: "/home/demo/Scans/expenses-2024.xlsx",
    format: "xlsx" as const,
    proposed: "20241231 Initech Receipt.xlsx",
    status: "rename" as const,
    company: "Initech Solutions",
    fields: {
      document_date: "2024-12-31",
      company_name: "Initech Solutions",
      issuer: "Initech Solutions",
      recipient: "Northwind Trading",
      document_type: "Receipt",
      total_amount: "",
      currency: "USD",
      description: "Travel expenses",
    },
    warnings: ["needs_review"],
    quality: 0.68,
    tier: "text" as const,
    formatLabel: "XLSX",
  },
  {
    source: "/home/demo/Scans/empty-scan.pdf",
    format: "pdf" as const,
    proposed: null,
    status: "failed" as const,
    company: null,
    fields: {},
    warnings: [],
    quality: null,
    tier: null,
    formatLabel: "PDF",
  },
];

const mockCall = async <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
  await new Promise((r) => setTimeout(r, cmd === "plan_documents" ? 900 : 180));
  const out = (v: unknown) => v as T;
  switch (cmd) {
    case "app_info":
      return out({
        version: "0.0.1-beta",
        configPath: mock.config.configPath,
        envPath: mock.config.envPath,
        dataDir: mock.config.dataDir,
        journalPath: `${mock.config.dataDir}/journal.json`,
        nameListsDir: mock.config.nameListsDir,
        ocrEngine: true,
        os: "linux",
        arch: "x86_64",
      } satisfies AppInfo);
    case "get_config":
    case "current_config":
      return out(mock.config);
    case "save_config": {
      const u = (args?.update ?? {}) as ConfigUpdate;
      const { apiKey, deciderApiKey, ...patch } = u;
      const nextProvider = patch.provider ?? mock.config.provider;
      const meta = FALLBACK_PROVIDERS.find((p) => p.id === nextProvider) ?? FALLBACK_PROVIDERS[0];
      const switched = nextProvider !== mock.config.provider;
      mock.config = {
        ...mock.config,
        ...patch,
        model: u.model?.trim() ? u.model.trim() : switched ? meta.defaultModel : mock.config.model,
        baseUrl: switched ? (patch.baseUrl ?? "") : (patch.baseUrl ?? mock.config.baseUrl),
        apiKeyVar: switched ? (meta.keyVar ?? null) : mock.config.apiKeyVar,
        hasApiKey: switched ? Boolean(apiKey) || meta.local : apiKey ? true : mock.config.hasApiKey,
        hasDeciderApiKey: deciderApiKey ? true : mock.config.hasDeciderApiKey,
        valid: true,
        ready: true,
        issues: [],
        providerIssue: null,
      } as ConfigView;
      return out(mock.config);
    }
    case "provider_catalog":
      return out(FALLBACK_PROVIDERS satisfies ProviderInfo[]);
    case "discover_models": {
      const probe = (args?.probe ?? null) as ProviderProbe | null;
      const provider = probe?.provider ?? mock.config.provider;
      const models: Record<string, string[]> = {
        openai: ["gpt-6-luna", "gpt-6-nova", "gpt-5.6-mini"],
        anthropic: ["claude-haiku-5-5", "claude-sonnet-5-5"],
        gemini: ["gemini-3.5-flash-lite", "gemini-3.5-pro"],
        xai: ["grok-4.7", "grok-4.7-fast"],
        ollama: ["gemma4:latest", "llama4:latest", "qwen3:8b"],
      };
      if (mock.config.privacy === "offline" && provider !== "ollama") {
        throw { code: "offline_blocked", message: "Offline mode only allows local Ollama." };
      }
      return out(
        (models[provider] ?? []).map(
          (id) =>
            ({
              id,
              label: id,
              provider,
              vision: provider === "openai" || provider === "anthropic" ? true : null,
            }) satisfies ModelInfo,
        ),
      );
    }
    case "test_connection": {
      const probe = (args?.probe ?? null) as ProviderProbe | null;
      return out({
        ok: true,
        model: probe?.model?.trim() || mock.config.model,
        latencyMs: 640,
      } satisfies TestResult);
    }
    case "ocr_status":
    case "fetch_ocr_models":
    case "import_ocr_models":
      return out({
        engineAvailable: true,
        root: `${mock.config.dataDir}/models`,
        packs: [
          {
            pack: "latin",
            description: "Latin script (PP-OCRv6)",
            dir: `${mock.config.dataDir}/models/latin`,
            installed: true,
            totalSize: 42_000_000,
            files: [],
          },
        ],
      } satisfies OcrStatus);
    case "plan_documents": {
      const req = args?.request as PlanRequest;
      const items: PlanItem[] = demoItems().map((it) => ({
        source:
          req.paths[0]?.startsWith("/") && !req.paths[0].startsWith("/home/demo")
            ? `${req.paths[0]}/${it.source.split("/").pop()}`
            : it.source,
        format: it.format,
        source_sha256: "demo",
        status: it.status,
        proposed_name: it.proposed,
        target: null,
        fields: Object.fromEntries(Object.entries(it.fields).map(([k, v]) => [k, v])),
        company: it.company,
        company_match: it.company
          ? {
              extracted: it.company,
              normalized: it.company,
              outcome: it.warnings.includes("needs_review") ? "review" : "known",
              score: 1,
              band: null,
            }
          : null,
        date: it.fields.document_date || null,
        tier: it.tier,
        quality: it.quality,
        page_quality: it.quality
          ? [{ page: 1, text: it.quality, visual: false, ocr: null, image: false }]
          : [],
        model: mock.config.model,
        warnings: it.warnings,
        enrich:
          it.format === "pdf"
            ? { action: "will" }
            : { action: "skip", reason: "unsupported_format" },
        learn:
          it.company && !it.warnings.includes("needs_review")
            ? { action: "new_entry", name: it.company, review: false }
            : null,
        error:
          it.status === "failed"
            ? {
                code: "no_content",
                message: "No content extracted",
                hint: "The document has no usable text.",
                retryable: false,
              }
            : null,
        pages: it.fields.description
          ? [`Page 1:\nDemo extracted text for ${it.fields.description}`]
          : [],
        partial: false,
      }));
      const plan: Plan = {
        schema_version: 4,
        created: nowIso(),
        profile: mock.config.profile,
        provider: mock.config.provider,
        model: mock.config.model,
        privacy: mock.config.privacy,
        warnings: [],
        summary: {
          total: items.length,
          rename: items.filter((i) => i.status === "rename").length,
          unchanged: 0,
          failed: items.filter((i) => i.status === "failed").length,
          cancelled: 0,
        },
        items,
      };
      mock.plan = plan;
      return out(plan);
    }
    case "cancel_operation":
      return out(undefined);
    case "apply_plan": {
      const req = args?.request as { plan: Plan; noEnrich: boolean; noLearn: boolean };
      const batch = `demo-${Date.now()}`;
      const files: FileReport[] = req.plan.items.map((it) => ({
        source: it.source,
        target:
          it.status === "rename"
            ? `${it.source.slice(0, it.source.lastIndexOf("/"))}/${it.proposed_name}`
            : it.source,
        name: it.proposed_name,
        rename_status:
          it.status === "rename" ? "renamed" : it.status === "failed" ? "failed" : "unchanged",
        enrich_status:
          it.enrich.action === "will" && !req.noEnrich ? "enriched" : "skipped:disabled",
        learn_status: it.learn && !req.noLearn ? "entry_added" : "disabled",
        fields: it.fields,
        company: it.company,
        date: it.date,
        tier: it.tier,
        model: it.model,
        warnings: it.warnings,
        error: it.error,
        enrich_error: null,
        learn_error: null,
      }));
      const renamed = files.filter((f) => f.rename_status === "renamed").length;
      const failed = files.filter((f) => f.rename_status === "failed").length;
      const report: ApplyReport = {
        schema_version: 4,
        batch_id: renamed > 0 ? batch : null,
        profile: req.plan.profile,
        provider: req.plan.provider,
        model: req.plan.model,
        warnings: [],
        summary: {
          total: files.length,
          renamed,
          unchanged: 0,
          failed,
          incomplete: 0,
          cancelled: 0,
          enriched: files.filter((f) => f.enrich_status === "enriched").length,
          learned: files.filter((f) => f.learn_status === "entry_added").length,
        },
        files,
      };
      if (renamed > 0) {
        mock.history.unshift({
          batch_id: batch,
          timestamp: nowIso(),
          file_count: renamed,
          metadata_count: report.summary.enriched,
          name_count: report.summary.learned,
          undone: false,
        });
      }
      return out(report);
    }
    case "preview_file": {
      const req = args?.request as { path: string; maxPages: number };
      const path = req.path;
      const ext = path.split(".").pop()?.toLowerCase() ?? "pdf";
      const base = path.split("/").pop() ?? path;
      if (ext === "docx" || ext === "xlsx") {
        return out({
          path,
          format: ext,
          name: base,
          pages: [
            {
              kind: "text",
              dataUrl: null,
              text:
                ext === "docx"
                  ? "QUOTATION\n\nSupplier: Mustermann Consulting\nCustomer: Northwind Trading\n\nDate: 08 February 2025\nSubject: Quarterly maintenance\n\nDescription\tAmount\nPreventive maintenance — Q1\t1,100.00\nEmergency call-out\t220.00\n\nTotal EUR\t1,320.00\n\nPayment terms: 30 days net."
                  : "## Sheet: Summary\nA1: INVOICE | B1: Initech Solutions\nA3: Date | B3: 2024-12-31\nA4: Bill to | B4: Northwind Trading\nA6: Item | B6: Amount\nA7: Travel expenses | B7: 892.50\nA8: Total | B8: 892.50",
            },
          ],
          truncated: false,
          note: null,
        } satisfies PreviewData);
      }
      if (ext === "pdf") {
        return out({
          path,
          format: "pdf",
          name: base,
          pages: [
            {
              kind: "image",
              dataUrl: demoUrl("INVOICE", "ACME Corporation · No. INV-2024-0184"),
              text: null,
            },
            {
              kind: "image",
              dataUrl: demoUrl("TERMS", "Payment within 30 days", "#0f766e"),
              text: null,
            },
          ],
          truncated: true,
          note: null,
        } satisfies PreviewData);
      }
      return out({
        path,
        format: "image",
        name: base,
        pages: [
          {
            kind: "image",
            dataUrl: demoUrl("GLOBEX INC", "Notice of address change", "#b45309"),
            text: null,
          },
        ],
        truncated: false,
        note: null,
      } satisfies PreviewData);
    }
    case "list_history":
      return out(mock.history);
    case "undo_operation": {
      const a = args as { batchId?: string | null; all?: boolean };
      let count = 0;
      for (const b of mock.history) {
        if (a.all || (a.batchId ? b.batch_id === a.batchId : !b.undone)) {
          if (!b.undone) {
            b.undone = true;
            count += b.file_count;
          }
          if (!a.all && a.batchId) break;
          if (!a.all && !a.batchId) break;
        }
      }
      return out({
        batch_ids: [],
        restored: count,
        failed: 0,
        files: [],
        enrich: [],
        aliases: [],
      } satisfies UndoReport);
    }
    case "list_names":
      return out({
        field: "company_name",
        label: "Company",
        file: `${mock.config.nameListsDir}/company_name.yaml`,
        entries: mock.names,
      } satisfies NamesView);
    case "add_name": {
      const r = args?.request as { name: string; aliases: string[] };
      mock.names.push({
        canonical: r.name,
        aliases: r.aliases,
        learned: [],
        source: "user",
        added: new Date().toISOString().slice(0, 10),
        review: false,
        evidence: null,
      });
      return out({
        field: "company_name",
        label: "Company",
        file: "",
        entries: mock.names,
      } satisfies NamesView);
    }
    case "rename_name": {
      const r = args?.request as { old: string; new: string };
      const e = mock.names.find((x) => x.canonical === r.old);
      if (e) e.canonical = r.new;
      return out({
        field: "company_name",
        label: "Company",
        file: "",
        entries: mock.names,
      } satisfies NamesView);
    }
    case "merge_name": {
      const r = args?.request as { from: string; into: string };
      mock.names = mock.names.filter((x) => x.canonical !== r.from);
      return out({
        field: "company_name",
        label: "Company",
        file: "",
        entries: mock.names,
      } satisfies NamesView);
    }
    case "accept_review": {
      const r = args?.request as { names: string[]; all: boolean };
      for (const e of mock.names) {
        if (r.all ? e.review : r.names.includes(e.canonical)) {
          e.review = false;
          e.source = "user";
        }
      }
      return out({
        field: "company_name",
        label: "Company",
        file: "",
        entries: mock.names,
      } satisfies NamesView);
    }
    default:
      throw { code: "unknown_command", message: `Unknown command: ${cmd}`, hint: null };
  }
};
