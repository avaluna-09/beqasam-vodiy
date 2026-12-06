"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, Upload } from "lucide-react";
import type { ProductImage } from "@/types";
import { deleteImageAction, uploadImageAction } from "@/lib/admin/actions";

export function ProductImages({ productId, images }: { productId: string; images: ProductImage[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setMessage({ ok: false, text: "Выберите файл (JPEG, PNG или WebP, до 5 МБ)" });
      return;
    }
    setMessage(null);
    const formData = new FormData();
    formData.set("productId", productId);
    formData.set("file", file);
    startTransition(async () => {
      const result = await uploadImageAction(formData);
      setMessage(result.ok ? { ok: true, text: "Фото загружено" } : { ok: false, text: result.error ?? "Ошибка загрузки" });
      if (result.ok) {
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      }
    });
  }

  function handleDelete(imageId: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await deleteImageAction(productId, imageId);
      if (!result.ok) setMessage({ ok: false, text: result.error ?? "Ошибка удаления" });
      else router.refresh();
    });
  }

  return (
    <section className="border border-line bg-surface p-6">
      <h2 className="text-[12px] font-semibold uppercase tracking-luxe text-muted">Фотографии</h2>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-dark">
        Первое фото — основное в каталоге. JPEG / PNG / WebP до 5 МБ.
        {images.length === 0 && " Пока нет ни одного фото."}
      </p>

      {images.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-3">
          {images.map((img, i) => (
            <li key={img.id} className="group relative">
              <div className="img-frame relative h-32 w-24">
                <Image src={img.url} alt={img.alt_ru} fill sizes="96px" className="object-cover" />
              </div>
              {i === 0 && (
                <span className="absolute left-1 top-1 bg-cream/90 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-bronze">
                  главное
                </span>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => handleDelete(img.id)}
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center bg-cream/90 text-muted opacity-0 transition-opacity hover:text-chocolate group-hover:opacity-100 focus-visible:opacity-100"
                aria-label={`Удалить фото ${i + 1}`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="text-[12px] text-muted file:mr-3 file:border file:border-line file:bg-cream file:px-3 file:py-2 file:text-[12px] file:text-espresso hover:file:border-bronze"
        />
        <button type="button" onClick={handleUpload} disabled={pending} className="btn-outline btn-sm">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
          Загрузить
        </button>
      </div>

      {message && (
        <p
          role="status"
          className={
            message.ok
              ? "mt-3 border border-[#8FBF8F]/40 bg-[#8FBF8F]/10 px-3 py-2 text-[12px] text-[#8FBF8F]"
              : "mt-3 border border-[#E0A4A4]/40 bg-[#E0A4A4]/10 px-3 py-2 text-[12px] text-[#E0A4A4]"
          }
        >
          {message.text}
        </p>
      )}
    </section>
  );
}