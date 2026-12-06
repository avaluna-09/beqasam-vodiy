import type { Metadata } from "next";
import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { LooksManager } from "@/components/admin/looks-manager";

export const metadata: Metadata = {
  title: "Образы — Админ-панель",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLooksPage() {
  await requirePermission("looks");
  const store = getStore();
  const [outfits, allProducts] = await Promise.all([
    store.adminListOutfits(),
    store.adminListProducts(),
  ]);
  const products = allProducts.filter((product) => product.is_active);

  return (
    <div className="animate-fade-in">
      <div className="mb-8 border-b border-line pb-6">
        <p className="eyebrow">Каталог</p>
        <h1 className="mt-3 font-display text-3xl font-light uppercase tracking-wideish text-ivory md:text-4xl">
          Образы
        </h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
          Создавайте и редактируйте реальные образы из активных товаров. Активные образы видны на витрине.
        </p>
      </div>

      <LooksManager outfits={outfits} products={products} />
    </div>
  );
}
