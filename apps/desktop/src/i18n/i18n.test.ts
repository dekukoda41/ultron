import { describe, expect, it } from "vitest";
import ar from "./ar";
import en from "./en";
import fr from "./fr";
import { directionOf, interpolate } from "./index";

describe("localization", () => {
  const baseKeys = Object.keys(en).sort();

  it("English has no empty strings", () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim(), key).not.toBe("");
    }
  });

  it.each([
    ["fr", fr],
    ["ar", ar],
  ] as const)("%s has the exact same keys as English", (_lang, dict) => {
    expect(Object.keys(dict).sort()).toEqual(baseKeys);
  });

  it.each([
    ["fr", fr],
    ["ar", ar],
  ] as const)("%s keeps every interpolation placeholder", (_lang, dict) => {
    const vars = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of baseKeys) {
      expect(vars(dict[key as keyof typeof dict]), key).toEqual(vars(en[key as keyof typeof en]));
    }
  });

  it.each([
    ["fr", fr],
    ["ar", ar],
  ] as const)("%s translations are not left in English", (_lang, dict) => {
    let same = 0;
    for (const key of baseKeys) {
      if (dict[key as keyof typeof dict] === en[key as keyof typeof en]) same += 1;
    }
    // Product names, formats and placeholders legitimately match (ULTRON, PDF,
    // Word, Excel, etc.), so only a small share should be identical.
    expect(same).toBeLessThan(baseKeys.length * 0.12);
  });

  it("interpolates variables and leaves unknown placeholders intact", () => {
    expect(interpolate("Analyze {count} file(s)", { count: 3 })).toBe("Analyze 3 file(s)");
    expect(interpolate("Hello {missing}", { count: 1 })).toBe("Hello {missing}");
  });

  it("translates every backend error code the UI can receive", () => {
    const codes = [
      "busy",
      "no_paths",
      "no_content",
      "unsupported_format",
      "config_error",
      "auth_error",
      "provider_error",
      "ocr_models_missing",
      "pdfium_missing",
      "network_error",
      "offline_blocked",
      "image_decode",
      "ocr_failed",
      "ocr_language_unsupported",
      "ocr_model_download",
      "ocr_model_download_cancelled",
      "ocr_model_integrity",
      "ocr_unavailable",
      "pdf_preview_failed",
      "source_changed",
      "unknown",
    ];
    for (const [lang, dict] of Object.entries({ en, fr, ar })) {
      for (const code of codes) {
        const key = `errors.${code}` as keyof typeof en;
        expect(dict[key], `${lang}: ${key}`).toBeTruthy();
      }
    }
  });

  it("Arabic is right-to-left", () => {
    expect(directionOf("ar")).toBe("rtl");
    expect(directionOf("en")).toBe("ltr");
    expect(directionOf("fr")).toBe("ltr");
  });
});
