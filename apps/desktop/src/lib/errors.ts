import type { Translate, TranslationKey } from "../i18n";
import type { ApiErrorShape } from "../types";

/** Render a backend error in the active language, falling back to its raw message. */
export function errorText(t: Translate, err: unknown): string {
  if (typeof err === "string") return err;
  const e = (err ?? {}) as Partial<ApiErrorShape>;
  const code = e.code ?? "unknown";
  const key = `errors.${code}` as TranslationKey;
  const translated = t(key);
  if (translated !== key) return translated;
  if (e.message) return e.message;
  return t("errors.unknown");
}

export function errorDetail(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const e = err as Partial<ApiErrorShape>;
  return e.hint ?? null;
}

export function errorCode(err: unknown): string {
  if (!err || typeof err !== "object") return "unknown";
  return (err as Partial<ApiErrorShape>).code ?? "unknown";
}
