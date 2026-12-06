"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { deleteSizeGuideAction, saveSizeGuideAction } from "@/lib/admin/actions";
import type { Category, Product, SizeGuide, SizeGuideMeasurement } from "@/types";

type Row = {
  size_label: string;
  garment_chest_cm: string;
  garment_waist_cm: string;
  garment_hips_cm: string;
  garment_length_cm: string;
  height_min_cm: string;
  height_max_cm: string;
};

const EMPTY_ROW: Row = {
  size_label: "",
  garment_chest_cm: "",
  garment_waist_cm: "",
  garment_hips_cm: "",
  garment_length_cm: "",
  height_min_cm: "",
  height_max_cm: "",
};

function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function asInput(value: number | null | undefined): string {
  return value == null ? "" : String(value);
}

function toRow(measurement: SizeGuideMeasurement): Row {
  return {
    size_label: measurement.size_label,
    garment_chest_cm: asInput(measurement.garment_chest_cm),
    garment_waist_cm: asInput(measurement.garment_waist_cm),
    garment_hips_cm: asInput(measurement.garment_hips_cm),
    garment_length_cm: asInput(measurement.garment_length_cm),
    height_min_cm: asInput(measurement.height_min_cm),
    height_max_cm: asInput(measurement.height_max_cm),
  };
}

export function SizeGuideManager({
  products,
  categories,
  guides,
}: {
  products: Product[];
  categories: Category[];
  guides: SizeGuide[];
}) {
  const [target, setTarget] = useState("");
  const [nameRu, setNameRu] = useState("");
  const [nameUz, setNameUz] = useState("");
  const [garmentType, setGarmentType] = useState("");
  const [fitPreference, setFitPreference] = useState<"relaxed" | "regular" | "fitted">("regular");
  const [stretch, setStretch] = useState("");
  const [rows, setRows] = useState<Row[]>([{ ...EMPTY_ROW }]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  function updateRow(index: number, key: keyof Row, value: string) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  }

  function resetForm() {
    setEditingId(null);
    setTarget("");
    setNameRu("");
    setNameUz("");
    setGarmentType("");
    setFitPreference("regular");
    setStretch("");
    setRows([{ ...EMPTY_ROW }]);
    setMessage(null);
  }

  function startEdit(guide: SizeGuide) {
    setEditingId(guide.id);
    setTarget(
      guide.product_id ? `product:${guide.product_id}` : `category:${guide.category_id ?? ""}`
    );
    setNameRu(guide.name_ru);
    setNameUz(guide.name_uz);
    setGarmentType(guide.garment_type);
    setFitPreference(guide.fit_preference ?? "regular");
    setStretch(asInput(guide.stretch_percent));
    setRows((guide.measurements ?? []).map(toRow));
    setMessage(null);
  }

  async function save() {
    if (!target) {
      setMessage("Выберите товар или категорию");
      return;
    }
    const [kind, id] = target.split(":");
    const stretchValue = stretch.trim() === "" ? null : Number(stretch);
    if (stretchValue !== null && (!Number.isFinite(stretchValue) || stretchValue < 0 || stretchValue > 50)) {
      setMessage("Эластичность ткани: укажите число от 0 до 50 или оставьте пустым");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await saveSizeGuideAction({
        // Editing updates the existing row in place. Never create a second
        // guide with the same owner while the form is in edit mode.
        id: editingId ?? undefined,
        product_id: kind === "product" ? id : null,
        category_id: kind === "category" ? id : null,
        name_ru: nameRu || "Таблица размеров",
        name_uz: nameUz || "Oʻlchamlar jadvali",
        garment_type: garmentType,
        fit_preference: fitPreference,
        stretch_percent: stretchValue,
        fit_notes_ru: "",
        fit_notes_uz: "",
        is_active: true,
        measurements: rows
          .filter((row) => row.size_label.trim())
          .map((row, index) => ({
            size_label: row.size_label.trim(),
            garment_chest_cm: numberOrNull(row.garment_chest_cm),
            garment_waist_cm: numberOrNull(row.garment_waist_cm),
            garment_hips_cm: numberOrNull(row.garment_hips_cm),
            garment_length_cm: numberOrNull(row.garment_length_cm),
            height_min_cm: numberOrNull(row.height_min_cm),
            height_max_cm: numberOrNull(row.height_max_cm),
            sort_order: index,
          })),
      });
      if (result.ok) {
        const wasEditing = Boolean(editingId);
        resetForm();
        setMessage(wasEditing ? "Изменения сохранены" : "Таблица сохранена");
      } else {
        setMessage(result.error ?? "Ошибка сохранения");
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const result = await deleteSizeGuideAction(id);
    if (result.ok && editingId === id) resetForm();
    setMessage(result.ok ? "Таблица удалена" : result.error ?? "Ошибка удаления");
  }

  const inputClass = "h-10 w-full border border-line bg-surface px-2 text-[12px] text-ivory outline-none focus:border-bronze";

  return (
    <div className="space-y-10">
      <section className="border border-line p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">
            {editingId ? "Редактирование таблицы размеров" : "Новая таблица размеров"}
          </h2>
          {editingId && (
            <span className="text-[11px] text-bronze">
              ID: {editingId} — привязка и ID сохраняются при записи
            </span>
          )}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[11px] text-muted-dark">Товар или категория</span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              disabled={Boolean(editingId)}
              className={inputClass}
            >
              <option value="">— выберите —</option>
              <optgroup label="Товары">
                {products.map((p) => (
                  <option key={p.id} value={`product:${p.id}`}>
                    {p.name_ru}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Категории">
                {categories.map((c) => (
                  <option key={c.id} value={`category:${c.id}`}>
                    {c.name_ru} ({c.gender})
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] text-muted-dark">Название RU</span>
            <input value={nameRu} onChange={(e) => setNameRu(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] text-muted-dark">Название UZ</span>
            <input value={nameUz} onChange={(e) => setNameUz(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] text-muted-dark">Тип изделия</span>
            <input value={garmentType} onChange={(e) => setGarmentType(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] text-muted-dark">Посадка по умолчанию</span>
            <select
              value={fitPreference}
              onChange={(e) => setFitPreference(e.target.value as typeof fitPreference)}
              className={inputClass}
            >
              <option value="relaxed">Свободная</option>
              <option value="regular">Обычная</option>
              <option value="fitted">Плотная</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] text-muted-dark">
              Эластичность ткани, % (необязательно)
            </span>
            <input
              type="number"
              min={0}
              max={50}
              step="0.5"
              value={stretch}
              onChange={(e) => setStretch(e.target.value)}
              placeholder="Не указана — не учитывается"
              className={inputClass}
            />
          </label>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-[11px]">
            <thead className="text-muted-dark">
              <tr>
                {["Размер", "Грудь", "Талия", "Бёдра", "Длина", "Рост min", "Рост max", ""].map((label) => (
                  <th key={label} className="pb-2 pr-2 font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {(["size_label", "garment_chest_cm", "garment_waist_cm", "garment_hips_cm", "garment_length_cm", "height_min_cm", "height_max_cm"] as const).map(
                    (key) => (
                      <td key={key} className="pr-2 pb-2">
                        <input
                          value={row[key]}
                          onChange={(e) => updateRow(index, key, e.target.value)}
                          className={inputClass}
                          inputMode={key === "size_label" ? "text" : "numeric"}
                        />
                      </td>
                    )
                  )}
                  <td className="pb-2">
                    <button
                      type="button"
                      aria-label="Удалить строку"
                      onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                      className="p-2 text-muted-dark hover:text-champagne"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-outline btn-md" onClick={() => setRows((current) => [...current, { ...EMPTY_ROW }])}>
            <Plus className="h-4 w-4" aria-hidden /> Добавить размер
          </button>
          <button type="button" className="btn-primary btn-md" onClick={save} disabled={busy}>
            {busy ? "Сохранение…" : editingId ? "Сохранить изменения" : "Сохранить таблицу"}
          </button>
          {editingId && (
            <button type="button" className="line-link text-[11px]" onClick={resetForm}>
              Отмена редактирования
            </button>
          )}
          {message && <span className="text-[12px] text-muted-dark">{message}</span>}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Сохранённые таблицы</h2>
        {guides.map((guide) => (
          <div key={guide.id} className="flex flex-wrap items-center justify-between gap-3 border border-line p-4">
            <div>
              <p className="text-[13px] text-ivory">{guide.name_ru}</p>
              <p className="mt-1 text-[11px] text-muted-dark">
                {guide.product_id ? `Товар: ${guide.product_id}` : `Категория: ${guide.category_id}`} ·{" "}
                {guide.measurements?.length ?? 0} размеров
                {guide.stretch_percent != null
                  ? ` · эластичность ${guide.stretch_percent}%`
                  : " · эластичность не указана"}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                className={editingId === guide.id ? "text-[11px] text-bronze" : "line-link text-[11px]"}
                onClick={() => startEdit(guide)}
              >
                {editingId === guide.id ? "Редактируется" : "Редактировать"}
              </button>
              <button type="button" className="line-link text-[11px]" onClick={() => remove(guide.id)}>
                Удалить
              </button>
            </div>
          </div>
        ))}
        {!guides.length && <p className="text-[12px] text-muted-dark">Таблиц пока нет.</p>}
      </section>
    </div>
  );
}
