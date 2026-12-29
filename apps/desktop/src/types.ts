// Shared types mirroring the Rust backend's JSON output (serde).

export type Lang = "en" | "fr" | "ar";

export interface AppInfo {
  version: string;
  configPath: string;
  envPath: string;
  dataDir: string;
  journalPath: string;
  nameListsDir: string;
  ocrEngine: boolean;
  os: string;
  arch: string;
}

export interface IssueView {
  field: string;
  level: "error" | "warning";
  message: string;
  hint: string | null;
}

export interface ProfileOption {
  id: string;
  builtin: boolean;
}

export interface ConfigView {
  version: string;
  schemaVersion: number;
  configExists: boolean;
  configPath: string;
  envPath: string;
  dataDir: string;
  nameListsDir: string;
  provider: string;
  model: string;
  baseUrl: string;
  temperature: number;
  maxRetries: number;
  hasApiKey: boolean;
  apiKeyVar: string | null;
  privacy: "cloud" | "offline";
  profile: string;
  profiles: ProfileOption[];
  companyNames: string[];
  outputLanguage: string;
  dateFormat: string;
  amountFormat: string;
  decimalSeparator: string;
  enrichEnabled: boolean;
  autoLearn: boolean;
  decider: string;
  promptExtension: string;
  hasDeciderApiKey: boolean;
  deciderApiKeyVar: string | null;
  ocr: ToggleName;
  vision: ToggleName;
  maxPages: number;
  incomingInvoice: string;
  outgoingInvoice: string;
  textQualityThreshold: number;
  ocrLanguage: string;
  ocrThreads: number;
  valid: boolean;
  ready: boolean;
  issues: IssueView[];
  providerIssue: IssueView | null;
  ocrEngine: boolean;
}

export type ToggleName = "auto" | "on" | "off";

export interface ConfigUpdate {
  provider?: string;
  model?: string;
  baseUrl?: string;
  temperature?: number;
  maxRetries?: number;
  apiKey?: string;
  privacy?: string;
  profile?: string;
  companyNames?: string[];
  outputLanguage?: string;
  dateFormat?: string;
  amountFormat?: string;
  decimalSeparator?: string;
  enrichEnabled?: boolean;
  autoLearn?: boolean;
  decider?: string;
  deciderApiKey?: string;
  promptExtension?: string;
  ocr?: ToggleName;
  vision?: ToggleName;
  maxPages?: number;
  incomingInvoice?: string;
  outgoingInvoice?: string;
  textQualityThreshold?: number;
  ocrLanguage?: string;
  ocrThreads?: number;
}

export interface ProviderProbe {
  provider?: string;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  privacy?: string;
  temperature?: number;
  maxRetries?: number;
}

export interface TestResult {
  ok: boolean;
  model: string;
  latencyMs: number;
}

export interface ProviderInfo {
  id: string;
  label: string;
  defaultModel: string;
  defaultBaseUrl: string;
  keyVar: string | null;
  keyUrl: string | null;
  local: boolean;
}

export interface ModelInfo {
  id: string;
  label: string;
  provider: string;
  vision: boolean | null;
}

export interface OcrFileStatus {
  name: string;
  size: number;
  present: boolean;
}

export interface OcrPackStatus {
  pack: string;
  description: string;
  dir: string;
  installed: boolean;
  totalSize: number;
  files: OcrFileStatus[];
}

export interface OcrStatus {
  engineAvailable: boolean;
  root: string | null;
  packs: OcrPackStatus[];
}

export type FileFormat = "pdf" | "image" | "docx" | "xlsx";
export type PlanStatus = "rename" | "unchanged" | "failed" | "cancelled";
export type Tier = "text" | "ocr" | "vision_needed";

export interface ErrorInfo {
  code: string;
  message: string;
  hint: string | null;
  retryable: boolean;
}

export type EnrichPlan = { action: "will" } | { action: "skip"; reason: string };

export type LearnAction =
  | { action: "add_alias"; canonical: string; alias: string }
  | { action: "new_entry"; name: string; review: boolean };

export interface CompanyMatch {
  extracted: string;
  normalized: string;
  outcome: "known" | "alias" | "decider" | "new" | "review";
  score: number | null;
  band: string | null;
  candidates?: { name: string; score: number }[];
  decider?: string | null;
  reason?: string | null;
  learned?: string | null;
}

export interface PageQuality {
  page: number;
  text: number;
  visual: boolean;
  ocr: number | null;
  image: boolean;
}

export interface PlanItem {
  source: string;
  format: FileFormat | null;
  source_sha256: string;
  status: PlanStatus;
  proposed_name: string | null;
  target: string | null;
  fields: Record<string, string>;
  company: string | null;
  company_match: CompanyMatch | null;
  date: string | null;
  tier: Tier | null;
  quality: number | null;
  page_quality: PageQuality[];
  model: string | null;
  warnings: string[];
  enrich: EnrichPlan;
  learn: LearnAction | null;
  error: ErrorInfo | null;
  pages: string[];
  partial: boolean;
}

export interface PlanSummary {
  total: number;
  rename: number;
  unchanged: number;
  failed: number;
  cancelled: number;
}

export interface Plan {
  schema_version: number;
  created: string;
  profile: string;
  provider: string;
  model: string;
  privacy: string;
  warnings: string[];
  summary: PlanSummary;
  items: PlanItem[];
}

export interface PlanRequest {
  paths: string[];
  recursive: boolean;
  profile?: string | null;
}

export type PlanEvent =
  | { event: "plan_started"; total: number }
  | { event: "file_started"; index: number; total: number; source: string }
  | {
      event: "file_analyzed";
      index: number;
      total: number;
      source: string;
      proposed_name: string | null;
      error: ErrorInfo | null;
    }
  | { event: "apply_started"; total: number }
  | {
      event: "file_applied";
      index: number;
      total: number;
      source: string;
      target: string | null;
      rename_status: string;
      enrich_status: string;
      learn_status: string;
      error: ErrorInfo | null;
    };

export interface FileReport {
  source: string;
  target: string | null;
  name: string | null;
  rename_status: "renamed" | "unchanged" | "failed" | "cancelled";
  enrich_status: string;
  learn_status: string;
  fields: Record<string, string>;
  company: string | null;
  date: string | null;
  tier: Tier | null;
  model: string | null;
  warnings: string[];
  error: ErrorInfo | null;
  enrich_error: ErrorInfo | null;
  learn_error: ErrorInfo | null;
}

export interface ApplySummary {
  total: number;
  renamed: number;
  unchanged: number;
  failed: number;
  incomplete: number;
  cancelled: number;
  enriched: number;
  learned: number;
}

export interface ApplyReport {
  schema_version: number;
  batch_id: string | null;
  profile: string;
  provider: string;
  model: string;
  warnings: string[];
  summary: ApplySummary;
  files: FileReport[];
}

export interface BatchSummary {
  batch_id: string;
  timestamp: string;
  file_count: number;
  metadata_count: number;
  name_count: number;
  undone: boolean;
}

export interface UndoReport {
  batch_ids: string[];
  restored: number;
  failed: number;
  files?: unknown[];
  enrich?: unknown[];
  aliases?: unknown[];
}

export interface PreviewPage {
  kind: "image" | "text";
  dataUrl: string | null;
  text: string | null;
}

export interface PreviewData {
  path: string;
  format: FileFormat;
  name: string;
  pages: PreviewPage[];
  truncated: boolean;
  note: string | null;
}

export interface ReviewCandidate {
  name: string;
  score: number;
}

export interface ReviewEvidence {
  reason: string;
  candidates: ReviewCandidate[];
  source: string;
  batch: string;
}

export type NameSource = "user" | "auto";

export interface NameEntry {
  canonical: string;
  aliases: string[];
  learned: string[];
  source: NameSource;
  added: string | null;
  review: boolean;
  evidence: ReviewEvidence | null;
}

export interface NamesView {
  field: string;
  label: string;
  file: string;
  entries: NameEntry[];
}

export interface ApiErrorShape {
  code: string;
  message: string;
  hint: string | null;
}
