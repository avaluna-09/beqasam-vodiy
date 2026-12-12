import type { Metadata } from "next";
import { requirePermission } from "@/lib/admin/auth";
import { AdminChatsView } from "@/components/chat/admin-chats-view";
import { brandConfig } from "@/lib/brand/config";

export const metadata: Metadata = {
  title: `Чаты — ${brandConfig.name}`,
  robots: { index: false, follow: false },
};

export default async function AdminChatsPage() {
  await requirePermission("chats");

  return (
    <div>
      <div className="mb-8 border-b border-line pb-6">
        <p className="eyebrow">Поддержка</p>
        <h1 className="mt-3 font-display text-3xl font-light uppercase tracking-wideish text-ivory md:text-4xl">
          Чаты покупателей
        </h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
          Переписки доступны только авторизованным сотрудникам. Поиск, статусы, назначение ответственного
          и ответы покупателям — в одном окне.
        </p>
      </div>
      <AdminChatsView />
    </div>
  );
}
