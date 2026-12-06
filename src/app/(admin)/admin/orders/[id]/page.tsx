import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { formatPrice } from "@/lib/utils";
import { regionName } from "@/lib/regions";
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS, PAYMENT_STATUS_LABELS, formatDateTime } from "@/lib/admin/labels";
import { OrderControls } from "@/components/admin/order-controls";

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("orders");
  const { id } = await params;
  const store = getStore();
  const order = await store.adminGetOrder(id);
  if (!order) notFound();
  const [settings, statusHistory, reservations] = await Promise.all([
    store.getSettings(),
    store.getOrderStatusHistory(id),
    store.getInventoryReservations(id),
  ]);
  const method = settings.shipping_methods.find((m) => m.id === order.delivery_type);

  return (
    <div>
      <Link href="/admin/orders" className="inline-flex items-center gap-2 text-[12px] uppercase tracking-wideish text-muted hover:text-ivory">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Все заказы
      </Link>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <h1 className="font-display text-3xl font-light text-ivory">Заказ #{order.order_number}</h1>
        <span className={`px-3 py-1.5 text-[12px] font-medium ${ORDER_STATUS_COLORS[order.order_status]}`}>
          {ORDER_STATUS_LABELS[order.order_status]}
        </span>
        <span className="text-[12px] text-muted-dark">{formatDateTime(order.created_at)}</span>
      </div>

      <div className="mt-8 grid gap-8 xl:grid-cols-[1fr_400px]">
        <div className="space-y-8">
          {/* Items */}
          <section className="border border-line">
            <h2 className="border-b border-line bg-surface px-5 py-3 text-[12px] font-semibold uppercase tracking-luxe text-muted">
              Состав заказа
            </h2>
            <ul className="divide-y divide-line">
              {(order.items ?? []).map((item) => (
                <li key={item.id} className="flex items-center gap-4 px-5 py-4">
                  <div className="img-frame relative h-16 w-12 shrink-0">
                    {item.image_snapshot && (
                      <Image src={item.image_snapshot} alt={item.product_name_snapshot} fill sizes="48px" className="object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] text-ivory">{item.product_name_snapshot}</p>
                    <p className="mt-0.5 text-[12px] text-muted-dark">
                      {item.size_snapshot} / {item.color_snapshot} · SKU {item.sku_snapshot}
                    </p>
                  </div>
                  <div className="text-right text-[13px]">
                    <p className="tabular-nums text-muted">{item.quantity} × {formatPrice(item.unit_price_uzs)}</p>
                    <p className="mt-0.5 font-medium tabular-nums text-ivory">{formatPrice(item.line_total_uzs)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t border-line bg-surface px-5 py-4 text-[14px]">
              <div className="flex justify-between text-muted">
                <span>Товары</span>
                <span className="tabular-nums">{formatPrice(order.subtotal_uzs)}</span>
              </div>
              <div className="flex justify-between text-muted">
                <span>Доставка {method ? `(${method.name_ru})` : ""}</span>
                <span className="tabular-nums">
                  {order.delivery_fee_uzs == null ? "после подтверждения" : formatPrice(order.delivery_fee_uzs)}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-[15px]">
                <span className="uppercase tracking-wideish text-muted">Итого</span>
                <span className="font-medium tabular-nums text-champagne">{formatPrice(order.total_uzs)}</span>
              </div>
            </div>
          </section>

          {/* Customer */}
          <section className="border border-line bg-surface p-5">
            <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Клиент и доставка</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-3 text-[14px] sm:grid-cols-2">
              <div>
                <dt className="text-[11px] uppercase tracking-wideish text-muted-dark">Имя</dt>
                <dd className="mt-0.5 text-ivory">{order.customer_name}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wideish text-muted-dark">Телефон</dt>
                <dd className="mt-0.5">
                  <a href={`tel:${order.customer_phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 text-champagne hover:underline">
                    <Phone className="h-3.5 w-3.5" aria-hidden /> {order.customer_phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wideish text-muted-dark">Регион / город</dt>
                <dd className="mt-0.5 text-ivory">{regionName(order.delivery_region, "ru")}, {order.delivery_city}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wideish text-muted-dark">Адрес</dt>
                <dd className="mt-0.5 text-ivory">{order.delivery_address}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wideish text-muted-dark">Оплата</dt>
                <dd className="mt-0.5 text-ivory">{PAYMENT_STATUS_LABELS[order.payment_status]}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wideish text-muted-dark">Язык заказа</dt>
                <dd className="mt-0.5 text-ivory">{order.locale === "uz" ? "Oʻzbekcha" : "Русский"}</dd>
              </div>
              {order.customer_comment && (
                <div className="sm:col-span-2">
                  <dt className="text-[11px] uppercase tracking-wideish text-muted-dark">Комментарий клиента</dt>
                  <dd className="mt-0.5 text-ivory">{order.customer_comment}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="border border-line bg-surface p-5">
            <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">История статусов</h2>
            <ol className="mt-4 space-y-3 border-l border-line pl-5">
              {statusHistory.map((event) => (
                <li key={event.id} className="relative">
                  <span className="absolute -left-[23px] top-1.5 h-2 w-2 rounded-full border border-bronze bg-ink" aria-hidden />
                  <p className="text-[13px] text-ivory">
                    {ORDER_STATUS_LABELS[event.to_status as keyof typeof ORDER_STATUS_LABELS] ??
                      PAYMENT_STATUS_LABELS[event.to_status as keyof typeof PAYMENT_STATUS_LABELS] ??
                      event.to_status}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-dark">
                    {formatDateTime(event.created_at)} · {event.actor_name}
                    {event.note ? ` · ${event.note}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          <section className="border border-line bg-surface p-5">
            <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Резервы SKU</h2>
            <ul className="mt-4 divide-y divide-line">
              {reservations.map((reservation) => (
                <li key={reservation.id} className="flex justify-between gap-3 py-2 text-[12px]">
                  <span className="text-muted-dark">{reservation.variant_id}</span>
                  <span className="tabular-nums text-ivory">
                    {reservation.quantity} · {reservation.status}
                  </span>
                </li>
              ))}
              {!reservations.length && <li className="py-2 text-[12px] text-muted-dark">Резервов нет</li>}
            </ul>
          </section>
        </div>

        <OrderControls order={order} />
      </div>
    </div>
  );
}