import Link from "next/link";
import { AlertTriangle, ArrowRight, Package, ShoppingCart, TrendingUp, Wallet } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { formatPrice } from "@/lib/utils";
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS, formatDateTime } from "@/lib/admin/labels";

export default async function AdminDashboardPage() {
  // Order metrics are not part of the seller role — send sellers to their own
  // chats-only landing page instead of rendering this dashboard.
  await requirePermission("products", "/admin/seller");
  const store = getStore();
  const [stats, recentOrders] = await Promise.all([
    store.getDashboardStats(),
    store.adminListOrders(),
  ]);
  const recent = recentOrders.slice(0, 8);

  const cards = [
    { label: "Новые заказы", value: String(stats.newOrders), icon: ShoppingCart, href: "/admin/orders?status=new", accent: true },
    { label: "Всего заказов", value: String(stats.totalOrders), icon: Package, href: "/admin/orders" },
    { label: "Выручка (доставленные)", value: formatPrice(stats.revenueUzs), icon: Wallet },
    { label: "Активные товары", value: String(stats.activeProducts), icon: TrendingUp, href: "/admin/products" },
  ];

  return (
    <div>
      <h1 className="font-display text-3xl font-light text-ivory">Дашборд</h1>
      <p className="mt-1 text-[13px] text-muted">Сводка по магазину в реальном времени</p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="border border-line bg-surface p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-wideish text-muted-dark">{card.label}</p>
              <card.icon className={card.accent ? "h-4 w-4 text-champagne" : "h-4 w-4 text-muted-dark"} aria-hidden />
            </div>
            <p className="mt-3 text-2xl font-medium tabular-nums text-ivory">{card.value}</p>
            {card.href && (
              <Link href={card.href} className="mt-2 inline-flex items-center gap-1 text-[11px] uppercase tracking-wideish text-champagne hover:underline">
                Открыть <ArrowRight className="h-3 w-3" aria-hidden />
              </Link>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="border border-line bg-surface p-5 text-[13px] text-muted">
          Подтверждено: <span className="tabular-nums text-ivory">{stats.confirmedOrders}</span>
          <span className="mx-2 text-line">·</span>
          Доставлено: <span className="tabular-nums text-ivory">{stats.deliveredOrders}</span>
          <span className="mx-2 text-line">·</span>
          Отменено: <span className="tabular-nums text-ivory">{stats.cancelledOrders}</span>
        </div>
        <div className="border border-line bg-surface p-5 text-[13px] text-muted sm:col-span-2">
          {stats.lowStockVariants > 0 ? (
            <span className="flex items-center gap-2 text-champagne">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              Заканчивается stock: {stats.lowStockVariants} вариант(ов) с остатком 1–2 шт. Проверьте товары.
            </span>
          ) : (
            "Остатки в норме — позиций с критическим остатком нет."
          )}
        </div>
      </div>

      <section className="mt-10">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <h2 className="text-[13px] font-semibold uppercase tracking-luxe text-muted">Последние заказы</h2>
          <Link href="/admin/orders" className="text-[12px] text-champagne hover:underline">Все заказы →</Link>
        </div>
        {recent.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-muted-dark">Заказов пока нет.</p>
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((order) => (
              <li key={order.id}>
                <Link href={`/admin/orders/${order.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4 transition-colors hover:bg-surface/50">
                  <span className="font-medium tabular-nums text-champagne">#{order.order_number}</span>
                  <span className="text-[13px] text-ivory">{order.customer_name}</span>
                  <span className="text-[12px] text-muted-dark">{formatDateTime(order.created_at)}</span>
                  <span className={`ml-auto px-2.5 py-1 text-[11px] font-medium ${ORDER_STATUS_COLORS[order.order_status]}`}>
                    {ORDER_STATUS_LABELS[order.order_status]}
                  </span>
                  <span className="w-32 text-right text-[13px] tabular-nums text-ivory">{formatPrice(order.total_uzs)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}