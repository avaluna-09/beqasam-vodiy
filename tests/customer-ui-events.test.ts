import { afterEach, describe, expect, it, vi } from "vitest";
import {
  broadcastFavoritesDrawer,
  FAVORITES_DRAWER_EVENT,
  watchFavoritesDrawer,
} from "@/lib/customer/ui-events";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("favourites drawer / chat launcher coordination", () => {
  it("uses a stable shared event name", () => {
    expect(FAVORITES_DRAWER_EVENT).toBe("clothes:favorites-drawer");
  });

  it("reports open and close through the same channel and unsubscribes cleanly", () => {
    vi.stubGlobal("window", new EventTarget());
    const seen: boolean[] = [];
    const stop = watchFavoritesDrawer((open) => seen.push(open));

    broadcastFavoritesDrawer(true);
    broadcastFavoritesDrawer(false);
    expect(seen).toEqual([true, false]);

    stop();
    broadcastFavoritesDrawer(true);
    expect(seen).toEqual([true, false]);
  });

  it("ignores unrelated events", () => {
    vi.stubGlobal("window", new EventTarget());
    const onChange = vi.fn();
    const stop = watchFavoritesDrawer(onChange);
    window.dispatchEvent(new CustomEvent("clothes:open-chat"));
    expect(onChange).not.toHaveBeenCalled();
    stop();
  });
});
