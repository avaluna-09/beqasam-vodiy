import { describe, expect, it } from "vitest";
import { ru } from "@/lib/i18n/dictionaries/ru";
import { uz } from "@/lib/i18n/dictionaries/uz";
import { defaultLocale, locales } from "@/lib/i18n/config";
import { middleware } from "@/middleware";
import { NextRequest } from "next/server";

type DictObject = Record<string, unknown>;

function asObject(value: unknown): DictObject | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as DictObject)
    : null;
}

function paths(value: unknown, prefix = ""): string[] {
  const object = asObject(value);
  if (!object) return [prefix].filter(Boolean);
  return Object.entries(object).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return asObject(child) ? paths(child, path) : [path];
  });
}

function get(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    const object = asObject(acc);
    return object ? object[key] : undefined;
  }, value);
}

function placeholders(value: unknown): string[] {
  return [...String(value ?? "").matchAll(/\{[A-Za-z0-9_]+\}/g)]
    .map((match) => match[0])
    .sort();
}

describe("RU/UZ dictionaries", () => {
  it("prefers Uzbek Latin and redirects unlocalized storefront paths to /uz", () => {
    expect(defaultLocale).toBe("uz");
    expect(locales[0]).toBe("uz");
    const response = middleware(new NextRequest("https://beqasam.test/catalog?sort=newest"));
    expect(response?.headers.get("location")).toBe("https://beqasam.test/uz/catalog?sort=newest");
  });

  it("has identical key paths", () => {
    expect(paths(uz).sort()).toEqual(paths(ru).sort());
  });

  it("uses the same placeholders for every key", () => {
    for (const path of paths(ru)) {
      expect(placeholders(get(uz, path))).toEqual(placeholders(get(ru, path)));
    }
  });

  it("has no empty translations", () => {
    for (const path of paths(ru)) {
      expect(String(get(ru, path) ?? "").trim().length).toBeGreaterThan(0);
      expect(String(get(uz, path) ?? "").trim().length).toBeGreaterThan(0);
    }
  });

  it("uses unitless size-guide headers in both locales", () => {
    for (const key of ["heightShort", "chestShort", "waistShort", "hipsShort"] as const) {
      expect(ru.product[key]).not.toMatch(/, см$/u);
      expect(uz.product[key]).not.toMatch(/, sm$/u);
    }
  });

  it("uses the correct recently-viewed heading in Uzbek", () => {
    expect(uz.recent.title).toBe("Yaqinda koʻrganlaringiz");
    expect(uz.recent.title).not.toMatch(/yaqqol/iu);
    expect(ru.recent.title).toBe("Вы недавно смотрели");
  });
});
