import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { ProductEditor } from "@/components/admin/product-editor";
import { ProductImages } from "@/components/admin/product-images";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("products");
  const { id } = await params;
  const store = getStore();
  const [product, categories] = await Promise.all([
    store.adminGetProduct(id),
    store.adminListCategories(),
  ]);
  if (!product) notFound();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/products" className="inline-flex items-center gap-2 text-[12px] uppercase tracking-wideish text-muted hover:text-ivory">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Все товары
        </Link>
        <Link
          href={`/ru/product/${product.slug}`}
          target="_blank"
          className="inline-flex items-center gap-1.5 text-[12px] text-champagne hover:underline"
        >
          Открыть на витрине <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
      <h1 className="mt-4 font-display text-3xl font-light text-ivory">{product.name_ru}</h1>
      <p className="mt-1 text-[13px] text-muted-dark">
        /{product.slug} {product.is_demo && "· демо-товар (замените реальными данными)"}
      </p>

      <div className="mt-8 space-y-8">
        <ProductEditor product={product} categories={categories} />
        <ProductImages productId={product.id} images={product.images ?? []} />
      </div>
    </div>
  );
}