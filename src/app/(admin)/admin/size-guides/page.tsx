import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { SizeGuideManager } from "@/components/admin/size-guide-manager";

export const dynamic = "force-dynamic";

export default async function AdminSizeGuidesPage() {
  await requirePermission("size_guides");
  const store = getStore();
  const [guides, products, categories] = await Promise.all([
    store.adminListSizeGuides(),
    store.adminListProducts(),
    store.adminListCategories(),
  ]);

  return (
    <div>
      <h1 className="font-display text-3xl font-light text-ivory">Таблицы размеров</h1>
      <p className="mt-1 max-w-2xl text-[13px] text-muted">
        Реальные измерения изделия. Подбор размера на витрине работает только по заполненным строкам; если данных
        недостаточно, покупатель видит предупреждение.
      </p>
      <div className="mt-8">
        <SizeGuideManager products={products} categories={categories} guides={guides} />
      </div>
    </div>
  );
}
