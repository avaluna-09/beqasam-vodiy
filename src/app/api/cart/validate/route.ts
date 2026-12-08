import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { MAX_CART_QUANTITY } from "@/lib/cart/stock";
import { cartValidateSchema } from "@/lib/validation/checkout";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";

/**
 * Re-validates cart items against current database prices and stock.
 * The client never decides prices — this endpoint is the source of truth
 * for cart display, and checkout re-checks everything again server-side.
 */
export async function POST(request: NextRequest) {
  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);

  const parsed = cartValidateSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation" }, { status: 400 });
  }

  try {
    const store = getStore();
    const snapshots = await store.getVariantSnapshots(parsed.data.items.map((i) => i.variantId));
    const byId = new Map(snapshots.map((s) => [s.variantId, s]));

    const results = parsed.data.items.map((item) => {
      const snap = byId.get(item.variantId);
      if (!snap || !snap.active) {
        return {
          variantId: item.variantId,
          available: false,
          stock: 0,
          maxQuantity: 0,
          sufficient: false,
          unitPrice: null,
        };
      }
      const maxQuantity = Math.max(0, Math.min(MAX_CART_QUANTITY, Math.floor(snap.stock)));
      return {
        variantId: item.variantId,
        available: snap.stock > 0,
        stock: snap.stock,
        maxQuantity,
        sufficient: item.quantity <= maxQuantity,
        unitPrice: snap.unitPrice,
        name_ru: snap.name_ru,
        name_uz: snap.name_uz,
        image: snap.image,
        slug: snap.slug,
        size: snap.size,
        color_name: snap.color_name,
        color_hex: snap.color_hex,
      };
    });

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
