import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { ProductEditor } from "@/components/admin/product-editor";

export default async function NewProductPage() {
  await requirePermission("products");
  const categories = await getStore().adminListCategories();

  return (
    <div>
      <Link href="/admin/products" className="inline-flex items-center gap-2 text-[12px] uppercase tracking-wideish text-muted hover:text-ivory">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Все товары
      </Link>
      <h1 className="mt-4 font-display text-3xl font-light text-ivory">Новый товар</h1>
      <p className="mt-1 text-[13px] text-muted">
        Фотографии можно добавить после первого сохранения. Slug создаётся автоматически из названия.
      </p>
      <div className="mt-8">
        <ProductEditor product={null} categories={categories} />
      </div>
    </div>
  );
}