import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { CategoriesManager } from "@/components/admin/categories-manager";

export default async function AdminCategoriesPage() {
  await requirePermission("products");
  // Admin needs ALL categories, including inactive ones
  const categories = await getStore().adminListCategories();

  return (
    <div>
      <h1 className="font-display text-3xl font-light text-ivory">Категории</h1>
      <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted">
        Slug используется в фильтрах каталога и должен быть уникальным внутри раздела (Women/Men).
        Категорию с товарами удалить нельзя — сначала перенесите товары.
      </p>
      <div className="mt-8">
        <CategoriesManager categories={categories} />
      </div>
    </div>
  );
}