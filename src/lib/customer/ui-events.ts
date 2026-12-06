/**
 * Small window-event bridge between storefront overlays.
 *
 * The favourites drawer is owned by the header, while the floating chat button
 * lives in a separate widget mounted for the whole storefront. Keeping the
 * coordination in a tiny module avoids either component owning the other's
 * React state (and avoids adding global UI state for one boolean).
 */

export const FAVORITES_DRAWER_EVENT = "clothes:favorites-drawer";

interface FavoritesDrawerDetail {
  open: boolean;
}

export function broadcastFavoritesDrawer(open: boolean): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<FavoritesDrawerDetail>(FAVORITES_DRAWER_EVENT, { detail: { open } })
  );
}

export function watchFavoritesDrawer(onChange: (open: boolean) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<Partial<FavoritesDrawerDetail>>).detail;
    onChange(detail?.open === true);
  };
  window.addEventListener(FAVORITES_DRAWER_EVENT, handler);
  return () => window.removeEventListener(FAVORITES_DRAWER_EVENT, handler);
}
