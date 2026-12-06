/** Regions of Uzbekistan — selectable at checkout. */
export const regions = [
  { id: "tashkent-city", ru: "Ташкент (город)", uz: "Toshkent (shahar)" },
  { id: "tashkent-region", ru: "Ташкентская область", uz: "Toshkent viloyati" },
  { id: "andijan", ru: "Андижанская область", uz: "Andijon viloyati" },
  { id: "bukhara", ru: "Бухарская область", uz: "Buxoro viloyati" },
  { id: "fergana", ru: "Ферганская область", uz: "Fargʻona viloyati" },
  { id: "jizzakh", ru: "Джизакская область", uz: "Jizzax viloyati" },
  { id: "namangan", ru: "Наманганская область", uz: "Namangan viloyati" },
  { id: "navoiy", ru: "Навоийская область", uz: "Navoiy viloyati" },
  { id: "kashkadarya", ru: "Кашкадарьинская область", uz: "Qashqadaryo viloyati" },
  { id: "samarkand", ru: "Самаркандская область", uz: "Samarqand viloyati" },
  { id: "sirdaryo", ru: "Сырдарьинская область", uz: "Sirdaryo viloyati" },
  { id: "surkhandarya", ru: "Сурхандарьинская область", uz: "Surxondaryo viloyati" },
  { id: "khorezm", ru: "Хорезмская область", uz: "Xorazm viloyati" },
  { id: "karakalpakstan", ru: "Республика Каракалпакстан", uz: "Qoraqalpogʻiston Respublikasi" },
] as const;

export type RegionId = (typeof regions)[number]["id"];

export function isRegionId(value: string): value is RegionId {
  return regions.some((r) => r.id === value);
}

export function regionName(id: string, locale: "ru" | "uz"): string {
  const region = regions.find((r) => r.id === id);
  return region ? region[locale] : id;
}