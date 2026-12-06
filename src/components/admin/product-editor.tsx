"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import type { Category, Gender, Product } from "@/types";
import { saveProductAction } from "@/lib/admin/actions";
import { cn } from "@/lib/utils";

interface VariantRow {
  key: string;
  size: string;
  color_name: string;
  color_hex: string;
  sku: string;
  stock: string;
}

let rowCounter = 0;
function newRow(partial?: Partial<VariantRow>): VariantRow {
  rowCounter += 1;
  return {
    key: `row-${rowCounter}`,
    size: "",
    color_name: "",
    color_hex: "#1A1A1A",
    sku: "",
    stock: "0",
    ...partial,
  };
}

export function ProductEditor({
  product,
  categories,
}: {
  product: Product | null;
  categories: Category[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [form, setForm] = useState({
    name_ru: product?.name_ru ?? "",
    name_uz: product?.name_uz ?? "",
    description_ru: product?.description_ru ?? "",
    description_uz: product?.description_uz ?? "",
    gender: (product?.gender ?? "women") as Gender,
    category_id: product?.category_id ?? "",
    base_price: product ? String(product.base_price_uzs) : "",
    sale_price: product?.sale_price_uzs != null ? String(product.sale_price_uzs) : "",
    is_active: product?.is_active ?? true,
    is_featured: product?.is_featured ?? false,
  });

  const [variants, setVariants] = useState<VariantRow[]>(
    product?.variants?.length
      ? product.variants.map((v) =>
          newRow({ size: v.size, color_name: v.color_name, color_hex: v.color_hex, sku: v.sku, stock: String(v.stock_quantity) })
        )
      : [newRow({ size: "M" })]
  );

  const genderCategories = categories.filter((c) => c.gender === form.gender);

  const set = (key: keyof typeof form, value: string | boolean) =>
    setForm((f) => ({ ...f, [key]: value }));

  const setVariant = (key: string, patch: Partial<VariantRow>) =>
    setVariants((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function handleSave() {
    setMessage(null);
    const basePrice = Number(form.base_price);
    const salePrice = form.sale_price.trim() === "" ? null : Number(form.sale_price);

    if (!form.name_ru.trim() || !form.name_uz.trim()) {
      setMessage({ ok: false, text: "Укажите название на русском и узбекском" });
      return;
    }
    if (!form.category_id) {
      setMessage({ ok: false, text: "Выберите категорию" });
      return;
    }
    if (!Number.isInteger(basePrice) || basePrice <= 0) {
      setMessage({ ok: false, text: "Базовая цена должна быть целым положительным числом (сум)" });
      return;
    }
    if (salePrice != null && (!Number.isInteger(salePrice) || salePrice <= 0 || salePrice >= basePrice)) {
      setMessage({ ok: false, text: "Цена со скидкой должна быть целой, положительной и ниже базовой" });
      return;
    }
    for (const v of variants) {
      if (!v.size.trim() || !v.color_name.trim() || !/^#[0-9a-fA-F]{6}$/.test(v.color_hex)) {
        setMessage({ ok: false, text: "У каждого варианта нужны размер, название цвета и корректный HEX-цвет" });
        return;
      }
      const stock = Number(v.stock);
      if (!Number.isInteger(stock) || stock < 0) {
        setMessage({ ok: false, text: "Остаток — целое число от 0" });
        return;
      }
    }

    startTransition(async () => {
      const result = await saveProductAction({
        id: product?.id,
        name_ru: form.name_ru.trim(),
        name_uz: form.name_uz.trim(),
        description_ru: form.description_ru.trim(),
        description_uz: form.description_uz.trim(),
        category_id: form.category_id,
        gender: form.gender,
        base_price_uzs: basePrice,
        sale_price_uzs: salePrice,
        is_active: form.is_active,
        is_featured: form.is_featured,
        variants: variants.map((v) => ({
          size: v.size.trim(),
          color_name: v.color_name.trim(),
          color_hex: v.color_hex,
          sku: v.sku.trim(),
          stock_quantity: Number(v.stock),
        })),
      });
      if (result.ok) {
        setMessage({ ok: true, text: "Товар сохранён" });
        if (!product && result.id) {
          router.push(`/admin/products/${result.id}`);
        } else {
          router.refresh();
        }
      } else {
        setMessage({ ok: false, text: result.error ?? "Ошибка сохранения" });
      }
    });
  }

  return (
    <div className="space-y-8">
      {/* Names & descriptions */}
      <section className="border border-line bg-surface p-6">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Основное</h2>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <label htmlFor="name_ru" className="field-label">Название (RU) *</label>
            <input id="name_ru" className="field" value={form.name_ru} onChange={(e) => set("name_ru", e.target.value)} maxLength={160} />
          </div>
          <div>
            <label htmlFor="name_uz" className="field-label">Название (UZ) *</label>
            <input id="name_uz" className="field" value={form.name_uz} onChange={(e) => set("name_uz", e.target.value)} maxLength={160} />
          </div>
          <div>
            <label htmlFor="description_ru" className="field-label">Описание (RU)</label>
            <textarea id="description_ru" className="field min-h-28 resize-y" value={form.description_ru} onChange={(e) => set("description_ru", e.target.value)} maxLength={4000} />
          </div>
          <div>
            <label htmlFor="description_uz" className="field-label">Описание (UZ)</label>
            <textarea id="description_uz" className="field min-h-28 resize-y" value={form.description_uz} onChange={(e) => set("description_uz", e.target.value)} maxLength={4000} />
          </div>
        </div>
      </section>

      {/* Classification & price */}
      <section className="border border-line bg-surface p-6">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Раздел и цена</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="gender" className="field-label">Раздел *</label>
            <select
              id="gender"
              className="field cursor-pointer"
              value={form.gender}
              onChange={(e) => {
                set("gender", e.target.value);
                set("category_id", "");
              }}
            >
              <option value="women">Women</option>
              <option value="men">Men</option>
            </select>
          </div>
          <div>
            <label htmlFor="category_id" className="field-label">Категория *</label>
            <select id="category_id" className="field cursor-pointer" value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
              <option value="">— выберите —</option>
              {genderCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name_ru}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="base_price" className="field-label">Цена, сум *</label>
            <input id="base_price" type="number" min={1} className="field" value={form.base_price} onChange={(e) => set("base_price", e.target.value)} placeholder="349000" />
          </div>
          <div>
            <label htmlFor="sale_price" className="field-label">Цена со скидкой (пусто = нет)</label>
            <input id="sale_price" type="number" min={1} className="field" value={form.sale_price} onChange={(e) => set("sale_price", e.target.value)} placeholder="299000" />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-6">
          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
            <input type="checkbox" className="h-4 w-4 accent-bronze" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
            Показывать на витрине
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
            <input type="checkbox" className="h-4 w-4 accent-bronze" checked={form.is_featured} onChange={(e) => set("is_featured", e.target.checked)} />
            В подборке на главной
          </label>
        </div>
      </section>

      {/* Variants */}
      <section className="border border-line bg-surface p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Варианты (размер × цвет) и остатки</h2>
          <button type="button" onClick={() => setVariants((r) => [...r, newRow()])} className="btn-outline btn-sm">
            <Plus className="h-4 w-4" aria-hidden /> Добавить
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-dark">
          Сохранение заменяет список вариантов целиком. Артикулы (SKU) должны быть уникальными; если оставить пустым — сгенерируется автоматически.
        </p>

        <div className="mt-4 space-y-3">
          {variants.map((v) => (
            <div key={v.key} className="grid grid-cols-2 items-end gap-3 border border-line/60 p-3 sm:grid-cols-[80px_1fr_130px_1fr_90px_40px]">
              <div>
                <label className="field-label text-[10px]">Размер</label>
                <input className="field px-2 py-2 text-[13px]" value={v.size} onChange={(e) => setVariant(v.key, { size: e.target.value })} placeholder="M" maxLength={12} />
              </div>
              <div>
                <label className="field-label text-[10px]">Цвет (название)</label>
                <input className="field px-2 py-2 text-[13px]" value={v.color_name} onChange={(e) => setVariant(v.key, { color_name: e.target.value })} placeholder="Графит" maxLength={60} />
              </div>
              <div>
                <label className="field-label text-[10px]">HEX</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Выбор цвета"
                    className="h-9 w-9 shrink-0 cursor-pointer border border-line bg-transparent p-0.5"
                    value={/^#[0-9a-fA-F]{6}$/.test(v.color_hex) ? v.color_hex : "#1A1A1A"}
                    onChange={(e) => setVariant(v.key, { color_hex: e.target.value })}
                  />
                  <input className="field px-2 py-2 text-[12px]" value={v.color_hex} onChange={(e) => setVariant(v.key, { color_hex: e.target.value })} maxLength={7} />
                </div>
              </div>
              <div>
                <label className="field-label text-[10px]">SKU</label>
                <input className="field px-2 py-2 text-[13px]" value={v.sku} onChange={(e) => setVariant(v.key, { sku: e.target.value })} placeholder="авто" maxLength={60} />
              </div>
              <div>
                <label className="field-label text-[10px]">Остаток</label>
                <input type="number" min={0} className="field px-2 py-2 text-[13px]" value={v.stock} onChange={(e) => setVariant(v.key, { stock: e.target.value })} />
              </div>
              <button
                type="button"
                onClick={() => setVariants((rows) => rows.filter((r) => r.key !== v.key))}
                disabled={variants.length <= 1}
                className="flex h-9 w-9 items-center justify-center text-muted-dark transition-colors hover:text-[#E0A4A4] disabled:opacity-30"
                aria-label="Удалить вариант"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Save */}
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={handleSave} disabled={pending} className="btn-primary btn-md">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
          Сохранить товар
        </button>
        {message && (
          <p
            role="status"
            className={cn(
              "px-3 py-2 text-[13px]",
              message.ok ? "border border-[#8FBF8F]/40 bg-[#8FBF8F]/10 text-[#8FBF8F]" : "border border-[#E0A4A4]/40 bg-[#E0A4A4]/10 text-[#E0A4A4]"
            )}
          >
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}