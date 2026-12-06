"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { deleteOutfitAction, saveOutfitAction } from "@/lib/admin/actions";
import type { Outfit, Product } from "@/types";

interface FormState {
  id?: string;
  slug: string;
  title_ru: string;
  title_uz: string;
  description_ru: string;
  description_uz: string;
  gender: "" | "women" | "men";
  season: string;
  style: string;
  is_active: boolean;
  product_ids: string[];
}

const EMPTY_FORM: FormState = {
  slug: "",
  title_ru: "",
  title_uz: "",
  description_ru: "",
  description_uz: "",
  gender: "",
  season: "",
  style: "",
  is_active: true,
  product_ids: [],
};

const inputClass =
  "h-10 w-full border border-line bg-surface px-2 text-[12px] text-ivory outline-none focus:border-bronze";
const labelClass = "mb-1.5 block text-[11px] text-muted-dark";

/** Minimal CRUD over real outfits. All persistence goes through guarded server actions. */
export function LooksManager({ outfits, products }: { outfits: Outfit[]; products: Product[] }) {
  const router = useRouter();
  const [items, setItems] = useState(outfits);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setItems(outfits), [outfits]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function edit(outfit: Outfit) {
    setForm({
      id: outfit.id,
      slug: outfit.slug,
      title_ru: outfit.title_ru,
      title_uz: outfit.title_uz,
      description_ru: outfit.description_ru,
      description_uz: outfit.description_uz,
      gender: outfit.gender ?? "",
      season: outfit.season,
      style: outfit.style,
      is_active: outfit.is_active,
      product_ids: (outfit.items ?? []).map((item) => item.product_id).slice(0, 12),
    });
    setMessage(null);
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await saveOutfitAction({
        ...(form.id ? { id: form.id } : {}),
        slug: form.slug.trim(),
        title_ru: form.title_ru.trim(),
        title_uz: form.title_uz.trim(),
        description_ru: form.description_ru.trim(),
        description_uz: form.description_uz.trim(),
        gender: form.gender === "" ? null : form.gender,
        season: form.season.trim(),
        style: form.style.trim(),
        is_active: form.is_active,
        product_ids: form.product_ids.slice(0, 12),
      });
      setMessage(result.ok ? (form.id ? "Образ обновлён" : "Образ создан") : result.error ?? "Не удалось сохранить образ");
      if (result.ok) {
        setForm(EMPTY_FORM);
        router.refresh();
      }
    } catch {
      setMessage("Не удалось сохранить образ");
    } finally {
      setBusy(false);
    }
  }

  async function remove(outfit: Outfit) {
    if (!window.confirm(`Удалить образ «${outfit.title_ru}»?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await deleteOutfitAction(outfit.id);
      setMessage(result.ok ? "Образ удалён" : result.error ?? "Не удалось удалить образ");
      if (result.ok && form.id === outfit.id) setForm(EMPTY_FORM);
      if (result.ok) router.refresh();
    } catch {
      setMessage("Не удалось удалить образ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-10">
      <section className="border border-line bg-paper/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">
            {form.id ? "Редактировать образ" : "Новый образ"}
          </h2>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              className="text-[11px] uppercase tracking-luxe text-muted hover:text-bronze"
            >
              Отменить правку
            </button>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className={labelClass}>Slug (латиница, цифры, дефис)</span>
            <input value={form.slug} onChange={(e) => update("slug", e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Название RU</span>
            <input value={form.title_ru} onChange={(e) => update("title_ru", e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Название UZ</span>
            <input value={form.title_uz} onChange={(e) => update("title_uz", e.target.value)} className={inputClass} />
          </label>
          <label className="block sm:col-span-2">
            <span className={labelClass}>Описание RU</span>
            <textarea
              value={form.description_ru}
              onChange={(e) => update("description_ru", e.target.value)}
              className="min-h-[76px] w-full border border-line bg-surface px-2 py-2 text-[12px] text-ivory outline-none focus:border-bronze"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className={labelClass}>Описание UZ</span>
            <textarea
              value={form.description_uz}
              onChange={(e) => update("description_uz", e.target.value)}
              className="min-h-[76px] w-full border border-line bg-surface px-2 py-2 text-[12px] text-ivory outline-none focus:border-bronze"
            />
          </label>
          <label className="block">
            <span className={labelClass}>Пол</span>
            <select
              value={form.gender}
              onChange={(e) => update("gender", e.target.value as FormState["gender"])}
              className={inputClass}
            >
              <option value="">Без ограничения</option>
              <option value="women">women</option>
              <option value="men">men</option>
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>Сезон</span>
            <input value={form.season} onChange={(e) => update("season", e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Стиль</span>
            <input value={form.style} onChange={(e) => update("style", e.target.value)} className={inputClass} />
          </label>
          <label className="block sm:col-span-2 lg:col-span-3">
            <span className={labelClass}>Товары образа (до 12, только активные)</span>
            <select
              multiple
              value={form.product_ids}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions).map((option) => option.value);
                if (selected.length > 12) {
                  setMessage("В образе можно выбрать не более 12 товаров");
                  return;
                }
                setMessage(null);
                update("product_ids", selected);
              }}
              className="min-h-[140px] w-full border border-line bg-surface px-2 py-2 text-[12px] text-ivory outline-none focus:border-bronze"
            >
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name_ru} · {product.gender}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[10px] text-muted-dark">
              Выбрано: {form.product_ids.length} / 12 · доступно товаров: {products.length}
            </span>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-[12px] text-ivory">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => update("is_active", e.target.checked)}
              className="h-4 w-4 accent-bronze"
            />
            Активен на витрине
          </label>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => void save()} disabled={busy} className="btn-primary btn-md disabled:opacity-50">
            {busy ? "Сохраняем…" : form.id ? "Сохранить образ" : "Создать образ"}
          </button>
          {message && (
            <p className="text-[12px] leading-relaxed text-chocolate" role="status">
              {message}
            </p>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">
          Список образов ({items.length})
        </h2>
        {items.length === 0 ? (
          <p className="mt-4 border border-line bg-paper px-4 py-8 text-center text-[12px] text-chocolate/90">
            Образов пока нет.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((outfit) => (
              <li key={outfit.id} className="min-w-0 border border-line bg-paper p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-display text-xl font-light text-espresso">{outfit.title_ru}</h3>
                  <span className={`text-[10px] font-semibold uppercase tracking-wideish ${outfit.is_active ? "text-bronze" : "text-chocolate/80"}`}>
                    {outfit.is_active ? "Активен" : "Скрыт"}
                  </span>
                </div>
                <p className="mt-1 break-words text-[11px] text-chocolate/90">/{outfit.slug}</p>
                {outfit.description_ru && (
                  <p className="mt-3 break-words text-[12px] leading-relaxed text-chocolate/90">
                    {outfit.description_ru}
                  </p>
                )}
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-wideish text-chocolate">
                  {[outfit.gender, outfit.season, outfit.style].filter(Boolean).join(" · ") || "Без атрибутов"}
                </p>
                <p className="mt-2 text-[12px] text-espresso">
                  Товаров в образе: <span className="tabular-nums">{outfit.items?.length ?? 0}</span>
                </p>
                {outfit.items && outfit.items.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-chocolate/90">
                    {outfit.items.map((item) => (
                      <li key={item.id} className="break-words">
                        {item.product?.name_ru ?? item.product_id}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-5 flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => edit(outfit)}
                    className="flex items-center gap-1.5 text-[10px] uppercase tracking-luxe text-muted hover:text-bronze"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden strokeWidth={1.4} />
                    Изменить
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(outfit)}
                    disabled={busy}
                    className="flex items-center gap-1.5 text-[10px] uppercase tracking-luxe text-muted hover:text-bronze disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden strokeWidth={1.4} />
                    Удалить
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
