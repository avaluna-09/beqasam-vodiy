"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import type { Category, Gender } from "@/types";
import { deleteCategoryAction, saveCategoryAction } from "@/lib/admin/actions";

interface Row {
  id?: string;
  slug: string;
  gender: Gender;
  name_ru: string;
  name_uz: string;
  sort_order: string;
  is_active: boolean;
}

function toRow(c: Category): Row {
  return {
    id: c.id,
    slug: c.slug,
    gender: c.gender,
    name_ru: c.name_ru,
    name_uz: c.name_uz,
    sort_order: String(c.sort_order),
    is_active: c.is_active,
  };
}

const EMPTY: Row = { slug: "", gender: "women", name_ru: "", name_uz: "", sort_order: "10", is_active: true };

export function CategoriesManager({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [rows, setRows] = useState<Row[]>(categories.map(toRow));
  const [creating, setCreating] = useState<Row | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const setRow = (index: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  function save(row: Row, isNew: boolean) {
    setMessage(null);
    startTransition(async () => {
      const result = await saveCategoryAction({
        id: row.id,
        slug: row.slug.trim(),
        gender: row.gender,
        name_ru: row.name_ru.trim(),
        name_uz: row.name_uz.trim(),
        sort_order: Number(row.sort_order) || 0,
        is_active: row.is_active,
      });
      if (result.ok) {
        setMessage({ ok: true, text: "Категория сохранена" });
        if (isNew) setCreating(null);
        router.refresh();
      } else {
        setMessage({ ok: false, text: result.error ?? "Ошибка" });
      }
    });
  }

  function remove(id: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await deleteCategoryAction(id);
      if (result.ok) {
        setRows((rs) => rs.filter((r) => r.id !== id));
        router.refresh();
      } else {
        setMessage({ ok: false, text: result.error ?? "Ошибка" });
      }
    });
  }

  const renderFields = (row: Row, onChange: (patch: Partial<Row>) => void) => (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-[90px_1fr_1fr_1fr_80px_90px]">
      <div>
        <label className="field-label text-[10px]">Раздел</label>
        <select className="field cursor-pointer px-2 py-2 text-[13px]" value={row.gender} onChange={(e) => onChange({ gender: e.target.value as Gender })}>
          <option value="women">Women</option>
          <option value="men">Men</option>
        </select>
      </div>
      <div>
        <label className="field-label text-[10px]">Slug (латиница)</label>
        <input className="field px-2 py-2 text-[13px]" value={row.slug} onChange={(e) => onChange({ slug: e.target.value })} placeholder="dresses" maxLength={60} />
      </div>
      <div>
        <label className="field-label text-[10px]">Название RU</label>
        <input className="field px-2 py-2 text-[13px]" value={row.name_ru} onChange={(e) => onChange({ name_ru: e.target.value })} maxLength={80} />
      </div>
      <div>
        <label className="field-label text-[10px]">Название UZ</label>
        <input className="field px-2 py-2 text-[13px]" value={row.name_uz} onChange={(e) => onChange({ name_uz: e.target.value })} maxLength={80} />
      </div>
      <div>
        <label className="field-label text-[10px]">Порядок</label>
        <input type="number" min={0} className="field px-2 py-2 text-[13px]" value={row.sort_order} onChange={(e) => onChange({ sort_order: e.target.value })} />
      </div>
      <div className="flex items-end pb-1">
        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" className="h-4 w-4 accent-bronze" checked={row.is_active} onChange={(e) => onChange({ is_active: e.target.checked })} />
          Активна
        </label>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {rows.map((row, i) => (
        <div key={row.id ?? i} className="border border-line bg-surface p-4">
          {renderFields(row, (patch) => setRow(i, patch))}
          <div className="mt-3 flex items-center gap-3">
            <button type="button" disabled={pending} onClick={() => save(row, false)} className="btn-outline btn-sm">
              <Save className="h-3.5 w-3.5" aria-hidden /> Сохранить
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => row.id && remove(row.id)}
              className="inline-flex items-center gap-1.5 text-[12px] text-muted-dark transition-colors hover:text-[#E0A4A4]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Удалить
            </button>
          </div>
        </div>
      ))}

      {creating ? (
        <div className="border border-champagne/40 bg-surface p-4">
          <p className="mb-3 text-[11px] uppercase tracking-luxe text-champagne">Новая категория</p>
          {renderFields(creating, (patch) => setCreating((c) => (c ? { ...c, ...patch } : c)))}
          <div className="mt-3 flex items-center gap-3">
            <button type="button" disabled={pending} onClick={() => save(creating, true)} className="btn-primary btn-sm">
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
              Создать
            </button>
            <button type="button" onClick={() => setCreating(null)} className="text-[12px] text-muted hover:text-ivory">
              Отмена
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setCreating({ ...EMPTY })} className="btn-outline btn-sm">
          <Plus className="h-4 w-4" aria-hidden /> Добавить категорию
        </button>
      )}

      {message && (
        <p
          role="status"
          className={
            message.ok
              ? "border border-[#8FBF8F]/40 bg-[#8FBF8F]/10 px-3 py-2 text-[12px] text-[#8FBF8F]"
              : "border border-[#E0A4A4]/40 bg-[#E0A4A4]/10 px-3 py-2 text-[12px] text-[#E0A4A4]"
          }
        >
          {message.text}
        </p>
      )}
    </div>
  );
}