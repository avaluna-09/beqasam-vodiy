import { requirePermission } from "@/lib/admin/auth";
import { adjustInventoryAction, releaseExpiredReservationsAction } from "@/lib/admin/actions";
import { getStore } from "@/lib/db";
import { formatDateTime } from "@/lib/admin/labels";

export const dynamic = "force-dynamic";

async function adjustAction(formData: FormData) {
  "use server";
  const variantId = String(formData.get("variantId") ?? "");
  const delta = Number(formData.get("delta") ?? 0);
  await adjustInventoryAction(variantId, delta, "manual_adjustment");
}

async function releaseAction() {
  "use server";
  await releaseExpiredReservationsAction();
}

export default async function AdminInventoryPage() {
  await requirePermission("inventory");
  const store = getStore();
  const [products, movements, reservations] = await Promise.all([
    store.adminListProducts(),
    store.getInventoryMovements(),
    store.getInventoryReservations(),
  ]);
  const variants = products.flatMap((product) =>
    (product.variants ?? []).map((variant) => ({ product, variant }))
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-light text-ivory">Остатки и резервы</h1>
          <p className="mt-1 text-[13px] text-muted">
            Каждое изменение записывается в журнал. Отрицательный остаток недоступен.
          </p>
        </div>
        <form action={releaseAction}>
          <button type="submit" className="btn-outline btn-md">
            Освободить истёкшие резервы
          </button>
        </form>
      </div>

      <section className="mt-8 overflow-x-auto border border-line">
        <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
          <thead className="bg-surface text-[11px] uppercase tracking-wideish text-muted">
            <tr>
              <th className="px-4 py-3 font-semibold">Товар</th>
              <th className="px-4 py-3 font-semibold">SKU</th>
              <th className="px-4 py-3 font-semibold">Размер / цвет</th>
              <th className="px-4 py-3 text-right font-semibold">Остаток</th>
              <th className="px-4 py-3 text-right font-semibold">Корректировка</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {variants.map(({ product, variant }) => (
              <tr key={variant.id} className="text-muted-dark">
                <td className="px-4 py-3 text-ivory">{product.name_ru}</td>
                <td className="px-4 py-3 font-mono text-[11px]">{variant.sku}</td>
                <td className="px-4 py-3">
                  {variant.size} / {variant.color_name}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-ivory">{variant.stock_quantity}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <form action={adjustAction}>
                      <input type="hidden" name="variantId" value={variant.id} />
                      <input type="hidden" name="delta" value="-1" />
                      <button type="submit" className="border border-line px-2.5 py-1 text-[12px] hover:border-bronze">
                        −1
                      </button>
                    </form>
                    <form action={adjustAction}>
                      <input type="hidden" name="variantId" value={variant.id} />
                      <input type="hidden" name="delta" value="1" />
                      <button type="submit" className="border border-line px-2.5 py-1 text-[12px] hover:border-bronze">
                        +1
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="mt-10 grid gap-8 xl:grid-cols-2">
        <section className="border border-line">
          <h2 className="border-b border-line bg-surface px-5 py-3 text-[12px] font-semibold uppercase tracking-luxe text-muted">
            Журнал движений
          </h2>
          <ul className="divide-y divide-line">
            {movements.slice(0, 40).map((movement) => (
              <li key={movement.id} className="flex justify-between gap-3 px-5 py-3 text-[12px]">
                <span className="min-w-0 text-muted-dark">
                  <span className="block truncate font-mono text-[11px]">{movement.variant_id}</span>
                  {movement.reason} · {formatDateTime(movement.created_at)}
                </span>
                <span className={movement.delta > 0 ? "tabular-nums text-pistachio" : "tabular-nums text-champagne"}>
                  {movement.delta > 0 ? "+" : ""}
                  {movement.delta}
                </span>
              </li>
            ))}
            {!movements.length && <li className="px-5 py-3 text-[12px] text-muted-dark">Движений пока нет</li>}
          </ul>
        </section>

        <section className="border border-line">
          <h2 className="border-b border-line bg-surface px-5 py-3 text-[12px] font-semibold uppercase tracking-luxe text-muted">
            Активные резервы
          </h2>
          <ul className="divide-y divide-line">
            {reservations
              .filter((r) => r.status === "active")
              .slice(0, 40)
              .map((reservation) => (
                <li key={reservation.id} className="flex justify-between gap-3 px-5 py-3 text-[12px]">
                  <span className="min-w-0 text-muted-dark">
                    <span className="block truncate font-mono text-[11px]">{reservation.variant_id}</span>
                    {reservation.expires_at ? formatDateTime(reservation.expires_at) : "без срока"}
                  </span>
                  <span className="tabular-nums text-ivory">{reservation.quantity} шт.</span>
                </li>
              ))}
            {!reservations.some((r) => r.status === "active") && (
              <li className="px-5 py-3 text-[12px] text-muted-dark">Активных резервов нет</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
