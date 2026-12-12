import type { MetadataRoute } from "next";
import { getStore } from "@/lib/db";
import { locales } from "@/lib/i18n/config";

const STATIC_PATHS = ["", "/women", "/men", "/catalog", "/about", "/delivery", "/returns", "/contact", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  let products: Awaited<ReturnType<ReturnType<typeof getStore>["listProducts"]>>["products"] = [];
  try {
    // A missing/not-yet-migrated database must not break the whole build.
    products = (await getStore().listProducts({ perPage: 48 })).products.filter((product) => !product.is_demo);
  } catch {
    // Static URLs are still valid; product URLs appear once the DB is reachable.
  }

  const entries: MetadataRoute.Sitemap = [];

  for (const path of STATIC_PATHS) {
    for (const locale of locales) {
      entries.push({
        url: `${siteUrl}/${locale}${path}`,
        lastModified: new Date(),
        changeFrequency: path === "" ? "daily" : "weekly",
        priority: path === "" ? 1 : 0.7,
        alternates: {
          languages: Object.fromEntries(locales.map((l) => [l, `${siteUrl}/${l}${path}`])),
        },
      });
    }
  }

  for (const product of products) {
    for (const locale of locales) {
      entries.push({
        url: `${siteUrl}/${locale}/product/${product.slug}`,
        lastModified: new Date(product.updated_at),
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: {
          languages: Object.fromEntries(
            locales.map((l) => [l, `${siteUrl}/${l}/product/${product.slug}`])
          ),
        },
      });
    }
  }

  return entries;
}
