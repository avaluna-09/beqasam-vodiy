"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleProductActiveAction } from "@/lib/admin/actions";
import { cn } from "@/lib/utils";

export function ProductToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await toggleProductActiveAction(id, !active);
          router.refresh();
        })
      }
      aria-pressed={active}
      className={cn(
        "border px-3 py-1.5 text-[11px] font-medium uppercase tracking-wideish transition-colors",
        active ? "border-pistachio-deep/60 text-chocolate" : "border-line text-muted-dark hover:text-chocolate"
      )}
    >
      {active ? "Виден" : "Скрыт"}
    </button>
  );
}