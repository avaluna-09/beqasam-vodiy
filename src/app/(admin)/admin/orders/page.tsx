import Link from "next/link";
import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import type { OrderStatus } from "@/types";
import { formatPrice } from "@/lib/utils";
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS, PAYMENT_STATUS_LABELS, formatDateTime } from "@/lib/admin/labels";
import { cn } from "@/lib/utils";

const STATUSES: OrderStatus[] = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

function isStatus(v: string | undefined): v is OrderStatus {
  return Boolean(v && (STATUSES as string[]).includes(v));
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requirePermission("orders");
  const { status } = await searchParams;
  const filter = isStatus(status) ? status : undefined;
  const orders = await getStore().adminListOrders(filter);

  return (
    <div>
      <h1 className="font-display text-3xl font-light text-ivory">Заказы</h1>
      <p className="mt-1 text-[13px] text-muted">Всего: {orders.length}</p>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link
          href="/admin/orders"
          className={cn(
            "border px-3.5 py-2 text-[12px] transition-colors",
            !filter ? "border-champagne text-champagne" : "border-line text-muted hover:text-ivory"
          )}
        >
          Все
        </Link>
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/orders?status=${s}`}
            className={cn(
              "border px-3.5 py-2 text-[12px] transition-colors",
              filter === s ? "border-champagne text-champagne" : "border-line text-muted hover:text-ivory"
            )}
          >
            {ORDER_STATUS_LABELS[s]}
          </Link>
        ))}
      </div>

      {orders.length === 0 ? (
        <p className="py-16 text-center text-[14px] text-muted-dark">Заказов с таким статусом нет.</p>
      ) : (
        <div className="mt-6 overflow-x-auto border border-line">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="bg-surface text-[11px] uppercase tracking-wideish text-muted-dark">
              <tr>
                <th className="px-4 py-3 font-medium">Номер</th>
                <th className="px-4 py-3 font-medium">Клиент</th>
                <th className="px-4 py-3 font-medium">Дата</th>
                <th className="px-4 py-3 font-medium">Статус</th>
                <th className="px-4 py-3 font-medium">Оплата</th>
                <th className="px-4 py-3 font-medium">Telegram</th>
                <th className="px-4 py-3 text-right font-medium">Сумма</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {orders.map((order) => (
                <tr key={order.id} className="transition-colors hover:bg-surface/50">
                  <td className="px-4 py-3">
                    <Link href={`/admin/orders/${order.id}`} className="font-medium tabular-nums text-champagne hover:underline">
                      #{order.order_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="block text-ivory">{order.customer_name}</span>
                    <span className="text-[12px] text-muted-dark">{order.customer_phone}</span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">{formatDateTime(order.created_at)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2.5 py-1 text-[11px] font-medium ${ORDER_STATUS_COLORS[order.order_status]}`}>
                      {ORDER_STATUS_LABELS[order.order_status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted">{PAYMENT_STATUS_LABELS[order.payment_status]}</td>
                  <td className="px-4 py-3">
                    {order.telegram_notified ? (
                      <span className="text-[#8FBF8F]">Отправлено</span>
                    ) : order.telegram_error ? (
                      <span className="text-[#E0A4A4]" title={order.telegram_error}>Ошибка</span>
                    ) : (
                      <span className="text-muted-dark">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-ivory">{formatPrice(order.total_uzs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}