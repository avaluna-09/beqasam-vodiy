"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import type { ShippingMethod, StoreSettings } from "@/types";
import { saveSettingsAction } from "@/lib/admin/actions";

interface MethodRow extends Omit<ShippingMethod, "fee_uzs" | "sort_order"> {
  fee: string; // empty = "после подтверждения"
  sort_order: string;
}

function toRow(m: ShippingMethod): MethodRow {
  return { ...m, fee: m.fee_uzs == null ? "" : String(m.fee_uzs), sort_order: String(m.sort_order) };
}

export function SettingsForm({ settings }: { settings: StoreSettings }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [form, setForm] = useState({
    tagline: settings.tagline,
    announcement_ru: settings.announcement_ru,
    announcement_uz: settings.announcement_uz,
    announcement_enabled: settings.announcement_enabled,
    contact_phone: settings.contact_phone,
    telegram_url: settings.telegram_url,
    instagram_url: settings.instagram_url,
    business_address: settings.business_address,
    working_hours: settings.working_hours,
    size_guide_enabled: settings.size_guide_enabled,
    size_guide_ru: settings.size_guide_ru,
    size_guide_uz: settings.size_guide_uz,
  });
  const [methods, setMethods] = useState<MethodRow[]>(settings.shipping_methods.map(toRow));
  const [payments, setPayments] = useState(settings.payment_methods);

  const set = (key: keyof typeof form, value: string | boolean) =>
    setForm((f) => ({ ...f, [key]: value }));

  const setMethod = (index: number, patch: Partial<MethodRow>) =>
    setMethods((ms) => ms.map((m, i) => (i === index ? { ...m, ...patch } : m)));

  function handleSave() {
    setMessage(null);
    const shipping: ShippingMethod[] = [];
    for (const m of methods) {
      const fee = m.fee.trim() === "" ? null : Number(m.fee);
      if (fee != null && (!Number.isInteger(fee) || fee < 0)) {
        setMessage({ ok: false, text: "Тариф доставки — целое число сумов от 0, либо пусто («после подтверждения»)" });
        return;
      }
      if (!m.name_ru.trim() || !m.name_uz.trim()) {
        setMessage({ ok: false, text: "У каждого способа доставки нужны названия RU и UZ" });
        return;
      }
      shipping.push({
        id: m.id,
        name_ru: m.name_ru.trim(),
        name_uz: m.name_uz.trim(),
        description_ru: m.description_ru.trim(),
        description_uz: m.description_uz.trim(),
        fee_uzs: fee,
        is_active: m.is_active,
        sort_order: Number(m.sort_order) || 0,
      });
    }

    startTransition(async () => {
      const result = await saveSettingsAction({
        ...form,
        shipping_methods: shipping,
        payment_methods: payments,
      });
      if (result.ok) {
        setMessage({ ok: true, text: "Настройки сохранены" });
        router.refresh();
      } else {
        setMessage({ ok: false, text: result.error ?? "Ошибка сохранения" });
      }
    });
  }

  return (
    <div className="space-y-8">
      {/* General */}
      <section className="border border-line bg-surface p-6">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Магазин</h2>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <label htmlFor="tagline" className="field-label">Слоган (латиница, в шапке/подвале)</label>
            <input id="tagline" className="field" value={form.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={120} />
          </div>
          <div>
            <label htmlFor="working_hours" className="field-label">Часы работы</label>
            <input id="working_hours" className="field" value={form.working_hours} onChange={(e) => set("working_hours", e.target.value)} maxLength={120} placeholder="Ежедневно 10:00–20:00" />
          </div>
          <div>
            <label htmlFor="announcement_ru" className="field-label">Анонс в шапке (RU)</label>
            <input id="announcement_ru" className="field" value={form.announcement_ru} onChange={(e) => set("announcement_ru", e.target.value)} maxLength={200} />
          </div>
          <div>
            <label htmlFor="announcement_uz" className="field-label">Анонс в шапке (UZ)</label>
            <input id="announcement_uz" className="field" value={form.announcement_uz} onChange={(e) => set("announcement_uz", e.target.value)} maxLength={200} />
          </div>
        </div>
        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
          <input type="checkbox" className="h-4 w-4 accent-bronze" checked={form.announcement_enabled} onChange={(e) => set("announcement_enabled", e.target.checked)} />
          Показывать анонс
        </label>
      </section>

      {/* Contacts */}
      <section className="border border-line bg-surface p-6">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Контакты</h2>
        <p className="mt-2 text-[11px] text-muted-dark">Пустые поля на витрине показывают «уточняется» — не выдумывайте данные.</p>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <label htmlFor="contact_phone" className="field-label">Телефон</label>
            <input id="contact_phone" className="field" value={form.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} placeholder="+998 XX XXX XX XX" maxLength={40} />
          </div>
          <div>
            <label htmlFor="business_address" className="field-label">Адрес</label>
            <input id="business_address" className="field" value={form.business_address} onChange={(e) => set("business_address", e.target.value)} maxLength={300} />
          </div>
          <div>
            <label htmlFor="telegram_url" className="field-label">Telegram (ссылка)</label>
            <input id="telegram_url" className="field" value={form.telegram_url} onChange={(e) => set("telegram_url", e.target.value)} placeholder="https://t.me/…" maxLength={200} />
          </div>
          <div>
            <label htmlFor="instagram_url" className="field-label">Instagram (ссылка)</label>
            <input id="instagram_url" className="field" value={form.instagram_url} onChange={(e) => set("instagram_url", e.target.value)} placeholder="https://instagram.com/…" maxLength={200} />
          </div>
        </div>
      </section>

      {/* Shipping */}
      <section className="border border-line bg-surface p-6">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Способы доставки и тарифы</h2>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-dark">
          Тариф в сумах. Пустое поле = «рассчитывается после подтверждения заказа». 0 = бесплатно.
          Тарифы применяются к новым заказам сразу после сохранения.
        </p>
        <div className="mt-4 space-y-4">
          {methods.map((m, i) => (
            <div key={m.id} className="border border-line/60 p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="field-label text-[10px]">Название RU</label>
                  <input className="field px-2 py-2 text-[13px]" value={m.name_ru} onChange={(e) => setMethod(i, { name_ru: e.target.value })} maxLength={100} />
                </div>
                <div>
                  <label className="field-label text-[10px]">Название UZ</label>
                  <input className="field px-2 py-2 text-[13px]" value={m.name_uz} onChange={(e) => setMethod(i, { name_uz: e.target.value })} maxLength={100} />
                </div>
                <div>
                  <label className="field-label text-[10px]">Тариф, сум (пусто = TBD)</label>
                  <input type="number" min={0} className="field px-2 py-2 text-[13px]" value={m.fee} onChange={(e) => setMethod(i, { fee: e.target.value })} placeholder="после подтверждения" />
                </div>
                <div>
                  <label className="field-label text-[10px]">Порядок</label>
                  <input type="number" min={0} className="field px-2 py-2 text-[13px]" value={m.sort_order} onChange={(e) => setMethod(i, { sort_order: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <label className="field-label text-[10px]">Описание RU</label>
                  <input className="field px-2 py-2 text-[13px]" value={m.description_ru} onChange={(e) => setMethod(i, { description_ru: e.target.value })} maxLength={300} />
                </div>
                <div className="sm:col-span-2">
                  <label className="field-label text-[10px]">Описание UZ</label>
                  <input className="field px-2 py-2 text-[13px]" value={m.description_uz} onChange={(e) => setMethod(i, { description_uz: e.target.value })} maxLength={300} />
                </div>
              </div>
              <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[12px] text-muted">
                <input type="checkbox" className="h-4 w-4 accent-bronze" checked={m.is_active} onChange={(e) => setMethod(i, { is_active: e.target.checked })} />
                Доступен при оформлении
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* Payment */}
      <section className="border border-line bg-surface p-6">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Способы оплаты</h2>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-dark">
          MVP: оплата подтверждается продавцом вручную. Онлайн-оплата (Click/Payme) подключается отдельно — не включайте заглушки.
        </p>
        <div className="mt-4 space-y-2">
          {payments.map((p, i) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-3 border border-line/60 px-4 py-3 text-[13px] text-muted">
              <input
                type="checkbox"
                className="h-4 w-4 accent-bronze"
                checked={p.enabled}
                onChange={(e) => setPayments((ps) => ps.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))}
              />
              <span className="text-ivory">{p.name_ru}</span>
              <span className="text-muted-dark">/ {p.name_uz}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Size guide */}
      <section className="border border-line bg-surface p-6">
        <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Размерная сетка</h2>
        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
          <input type="checkbox" className="h-4 w-4 accent-bronze" checked={form.size_guide_enabled} onChange={(e) => set("size_guide_enabled", e.target.checked)} />
          Показывать на странице товара
        </label>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div>
            <label htmlFor="size_guide_ru" className="field-label">Текст (RU)</label>
            <textarea id="size_guide_ru" className="field min-h-32 resize-y" value={form.size_guide_ru} onChange={(e) => set("size_guide_ru", e.target.value)} maxLength={4000} />
          </div>
          <div>
            <label htmlFor="size_guide_uz" className="field-label">Текст (UZ)</label>
            <textarea id="size_guide_uz" className="field min-h-32 resize-y" value={form.size_guide_uz} onChange={(e) => set("size_guide_uz", e.target.value)} maxLength={4000} />
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={handleSave} disabled={pending} className="btn-primary btn-md">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
          Сохранить настройки
        </button>
        {message && (
          <p
            role="status"
            className={
              message.ok
                ? "border border-[#8FBF8F]/40 bg-[#8FBF8F]/10 px-3 py-2 text-[13px] text-[#8FBF8F]"
                : "border border-[#E0A4A4]/40 bg-[#E0A4A4]/10 px-3 py-2 text-[13px] text-[#E0A4A4]"
            }
          >
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}