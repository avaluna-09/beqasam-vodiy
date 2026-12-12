import Link from "next/link";
import "@/styles/globals.css";
import { brandConfig } from "@/lib/brand/config";

/** Root fallback for URLs outside both route groups. */
export default function RootNotFound() {
  return (
    <html lang="uz-Latn">
      <body className="flex min-h-dvh flex-col items-center justify-center bg-cream px-6 text-center text-chocolate">
        <p className="font-display text-2xl font-medium uppercase tracking-[0.12em]">{brandConfig.name}</p>
        <span className="mt-6 block h-px w-12 bg-bronze" aria-hidden />
        <h1 className="editorial-title mt-6 text-5xl">Страница не найдена</h1>
        <Link href="/ru" className="btn-primary btn-md mt-9">
          На главную
        </Link>
      </body>
    </html>
  );
}
