import { describe, expect, it } from "vitest";
import en from "./en";
import fr from "./fr";
import ar from "./ar";
import { interpolate, directionOf } from "./index";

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

  it("Arabic is right-to-left", () => {
    expect(directionOf("ar")).toBe("rtl");
    expect(directionOf("en")).toBe("ltr");
    expect(directionOf("fr")).toBe("ltr");
  });
});
