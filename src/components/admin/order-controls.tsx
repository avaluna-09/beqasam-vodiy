"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import type { Order, OrderStatus, PaymentStatus } from "@/types";
import {
  retryTelegramAction,
  saveOrderNotesAction,
  setOrderStatusAction,
  setPaymentStatusAction,
} from "@/lib/admin/actions";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/admin/labels";

const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];
const PAYMENT_STATUSES = Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[];

export function OrderControls({ order }: { order: Order }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [notes, setNotes] = useState(order.internal_notes ?? "");
  const [status, setStatus] = useState<OrderStatus>(order.order_status);
  const [payment, setPayment] = useState<PaymentStatus>(order.payment_status);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await fn();
      setMessage(result.ok ? { ok: true, text: okText } : { ok: false, text: result.error ?? "Ошибка" });
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6 border border-line bg-surface p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="order-status" className="field-label">Статус заказа</label>
          <select
            id="order-status"
            className="field cursor-pointer"
            value={status}
            disabled={pending}
            onChange={(e) => {
              const next = e.target.value as OrderStatus;
              setStatus(next);
              run(() => setOrderStatusAction(order.id, next), "Статус заказа обновлён");
            }}
          >
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-dark">
            При отмене остатки товаров возвращаются автоматически (один раз).
          </p>
        </div>
        <div>
          <label htmlFor="payment-status" className="field-label">Статус оплаты</label>
          <select
            id="payment-status"
            className="field cursor-pointer"
            value={payment}
            disabled={pending}
            onChange={(e) => {
              const next = e.target.value as PaymentStatus;
              setPayment(next);
              run(() => setPaymentStatusAction(order.id, next), "Статус оплаты обновлён");
            }}
          >
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>{PAYMENT_STATUS_LABELS[s]}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="order-notes" className="field-label">Внутренняя заметка</label>
        <textarea
          id="order-notes"
          className="field min-h-20 resize-y"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={2000}
          placeholder="Например: клиент просил позвонить после 18:00"
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => saveOrderNotesAction(order.id, notes), "Заметка сохранена")}
          className="btn-outline btn-sm mt-3"
        >
          Сохранить заметку
        </button>
      </div>

      <div className="border-t border-line pt-5">
        <p className="field-label">Telegram-уведомление</p>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px]">
            {order.telegram_notified ? (
              <span className="text-[#8FBF8F]">Отправлено владельцу</span>
            ) : order.telegram_error ? (
              <span className="text-[#E0A4A4]">Ошибка: {order.telegram_error}</span>
            ) : (
              <span className="text-muted-dark">Не отправлялось (Telegram не настроен)</span>
            )}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => retryTelegramAction(order.id), "Уведомление отправлено")}
            className="btn-outline btn-sm"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            Отправить повторно
          </button>
        </div>
      </div>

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