import "server-only";
import type { ChatMessage, ChatThread, Order } from "@/types";
import { formatPrice } from "@/lib/utils";
import { regionName } from "@/lib/regions";
import { brandConfig } from "@/lib/brand/config";

/**
 * Telegram Bot API notification. Server-only: the bot token never reaches
 * the browser. Failure here must NOT invalidate an already saved order.
 */

export interface TelegramResult {
  ok: boolean;
  error?: string;
  skipped?: boolean;
}

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function buildOrderMessage(order: Order): string {
  const items = (order.items ?? [])
    .map(
      (i) =>
        `• ${escapeHtml(i.product_name_snapshot)} — ${escapeHtml(i.size_snapshot)} / ${escapeHtml(i.color_snapshot)} × ${i.quantity} = ${formatPrice(i.line_total_uzs)}`
    )
    .join("\n");

  const delivery =
    order.delivery_fee_uzs == null ? "уточняется" : formatPrice(order.delivery_fee_uzs);

  return [
    `<b>${brandConfig.name} — НОВЫЙ ЗАКАЗ</b>`,
    ``,
    `<b>Номер:</b> #${order.order_number}`,
    `<b>Клиент:</b> ${escapeHtml(order.customer_name)}`,
    `<b>Телефон:</b> ${escapeHtml(order.customer_phone)}`,
    ``,
    items,
    ``,
    `<b>Товары:</b> ${formatPrice(order.subtotal_uzs)}`,
    `<b>Доставка:</b> ${delivery}`,
    `<b>Итого:</b> ${formatPrice(order.total_uzs)}`,
    ``,
    `<b>Регион:</b> ${escapeHtml(regionName(order.delivery_region, "ru"))}`,
    `<b>Город:</b> ${escapeHtml(order.delivery_city)}`,
    `<b>Адрес:</b> ${escapeHtml(order.delivery_address)}`,
    order.customer_comment ? `<b>Комментарий:</b> ${escapeHtml(order.customer_comment)}` : null,
    ``,
    `<b>Статус:</b> Новый`,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

async function sendTelegramText(text: string): Promise<TelegramResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return { ok: false, skipped: true, error: "telegram_not_configured" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `telegram_http_${res.status}: ${body.slice(0, 200)}` };
    }
    const data = (await res.json()) as { ok?: boolean; description?: string };
    if (!data.ok) return { ok: false, error: data.description ?? "telegram_api_error" };
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    return { ok: false, error: message.slice(0, 200) };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendOrderNotification(order: Order): Promise<TelegramResult> {
  return sendTelegramText(buildOrderMessage(order));
}

export function buildChatMessage(thread: ChatThread, message: ChatMessage): string {
  const product = thread.productSnapshot;
  return [
    `<b>${brandConfig.name} — НОВОЕ СООБЩЕНИЕ В ЧАТЕ</b>`,
    ``,
    `<b>Клиент:</b> ${escapeHtml(thread.customerName)}`,
    `<b>Телефон:</b> ${escapeHtml(thread.customerPhone)}`,
    product ? `<b>Товар:</b> ${escapeHtml(product.name)}` : null,
    product?.size ? `<b>Размер:</b> ${escapeHtml(product.size)}` : null,
    ``,
    escapeHtml(message.body).slice(0, 3600),
    ``,
    `<a href="/admin/chats">Открыть чат в админке</a>`,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

/** Best-effort notification about a new customer chat message. */
export async function sendChatNotification(
  thread: ChatThread,
  message: ChatMessage
): Promise<TelegramResult> {
  return sendTelegramText(buildChatMessage(thread, message));
}
