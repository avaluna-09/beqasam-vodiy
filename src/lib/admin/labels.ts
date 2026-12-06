import type { OrderStatus, PaymentStatus } from "@/types";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Новый",
  confirmed: "Подтверждён",
  packed: "Упакован",
  shipped: "Отправлен",
  delivered: "Доставлен",
  cancelled: "Отменён",
};

export const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  new: "bg-champagne/15 text-champagne",
  confirmed: "bg-[#A9BCC9]/15 text-[#A9BCC9]",
  packed: "bg-[#B99B72]/15 text-[#B99B72]",
  shipped: "bg-[#9BB89A]/15 text-[#9BB89A]",
  delivered: "bg-[#8FBF8F]/20 text-[#8FBF8F]",
  cancelled: "bg-[#E0A4A4]/15 text-[#E0A4A4]",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Ожидает",
  awaiting_confirmation: "Ждёт подтверждения",
  processing: "Обрабатывается",
  paid: "Оплачен",
  failed: "Ошибка оплаты",
  cancelled: "Отменён",
  refunded: "Возврат",
  partially_refunded: "Частичный возврат",
};

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}