import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { effectivePrice, totalStock } from "@/types";
import { formatPrice } from "@/lib/utils";
import { ProductToggle } from "@/components/admin/product-toggle";

export default async function AdminProductsPage() {
  await requirePermission("products");
  const products = await getStore().adminListProducts();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-light text-ivory">Товары</h1>
          <p className="mt-1 text-[13px] text-muted">Всего: {products.length}</p>
        </div>
        <Link href="/admin/products/new" className="btn-primary btn-sm">
          <Plus className="h-4 w-4" aria-hidden /> Добавить товар
        </Link>
      </div>

      {products.length === 0 ? (
        <p className="py-16 text-center text-[14px] text-muted-dark">Товаров пока нет — добавьте первый.</p>
      ) : (
        <div className="mt-6 overflow-x-auto border border-line">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="bg-surface text-[11px] uppercase tracking-wideish text-muted-dark">
              <tr>
                <th className="px-4 py-3 font-medium">Товар</th>
                <th className="px-4 py-3 font-medium">Раздел</th>
                <th className="px-4 py-3 font-medium">Цена</th>
                <th className="px-4 py-3 font-medium">Остаток</th>
                <th className="px-4 py-3 font-medium">Видимость</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {products.map((p) => {
                const stock = totalStock(p);
                return (
                  <tr key={p.id} className="transition-colors hover:bg-surface/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="img-frame relative h-14 w-11 shrink-0">
                          {p.images?.[0] && (
                            <Image src={p.images[0].url} alt="" fill sizes="44px" className="object-cover" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link href={`/admin/products/${p.id}`} className="block truncate text-ivory hover:text-champagne">
                            {p.name_ru}
                          </Link>
                          <span className="text-[11px] text-muted-dark">
                            {p.slug} {p.is_demo && "· демо"} {p.is_featured && "· подборка"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {p.gender === "women" ? "Women" : "Men"}
                      {p.category && <span className="block text-[11px] text-muted-dark">{p.category.name_ru}</span>}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ivory">
                      {formatPrice(effectivePrice(p))}
                      {p.sale_price_uzs != null && p.sale_price_uzs < p.base_price_uzs && (
                        <span className="block text-[11px] text-muted-dark line-through">{formatPrice(p.base_price_uzs)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={stock === 0 ? "font-semibold text-chocolate" : stock <= 3 ? "text-bronze" : "text-espresso"}>
                        {stock} шт.
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <ProductToggle id={p.id} active={p.is_active} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/admin/products/${p.id}`} className="text-[12px] text-champagne hover:underline">
                        Изменить
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}