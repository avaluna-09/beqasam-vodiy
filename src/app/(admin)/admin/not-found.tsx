import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="py-20 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 font-display text-3xl font-light text-ivory">Страница не найдена</h1>
      <Link href="/admin" className="btn-outline btn-sm mt-6">
        Вернуться в дашборд
      </Link>
    </div>
  );
}