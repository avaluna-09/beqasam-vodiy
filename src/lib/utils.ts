import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format integer UZS amount: 349000 -> "349 000 so'm" */
export function formatPrice(amount: number, locale: "ru" | "uz" = "ru"): string {
  const formatted = new Intl.NumberFormat("ru-RU").format(Math.round(amount));
  return `${formatted} ${locale === "uz" ? "so\u2018m" : "so\u2018m"}`;
}

/** Normalize Uzbek phone digits to +998 XX XXX XX XX */
export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "").replace(/^998/, "");
  const d = digits.slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return `+998${parts.length ? " " + parts.join(" ") : ""}`;
}

export function isValidUzPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  return /^998\d{9}$/.test(digits);
}

export function slugify(text: string): string {
  const map: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z",
    и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
    с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh",
    щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
    ў: "o", қ: "q", ғ: "g", ҳ: "h",
  };
  return text
    .toLowerCase()
    .split("")
    .map((ch) => map[ch] ?? ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function generateOrderNumber(sequence: number): string {
  return `CL-${String(sequence).padStart(6, "0")}`;
}