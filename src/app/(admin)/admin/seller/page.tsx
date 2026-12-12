import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Headset, Inbox, MessageSquare } from "lucide-react";
import { requirePermission } from "@/lib/admin/auth";
import { formatDateTime } from "@/lib/admin/labels";
import { selectSellerDashboardData, type SellerRecentMessage } from "@/lib/admin/seller-dashboard";
import { getAdminChatIdentity } from "@/lib/chat/admin";
import { brandConfig } from "@/lib/brand/config";
import { getChatStore } from "@/lib/chat/store";
import type { ChatThread, ChatThreadStatus } from "@/types";

export const metadata: Metadata = {
  title: `Панель продавца — ${brandConfig.name}`,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<ChatThreadStatus, string> = {
  open: "Открыт",
  pending: "Ожидает",
  closed: "Закрыт",
};

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="shrink-0 rounded-full bg-chocolate px-2 py-0.5 text-[10px] font-semibold tabular-nums text-cream">
      {count > 9 ? "9+" : count} непрочитано
    </span>
  );
}

function ThreadCard({ thread }: { thread: ChatThread }) {
  return (
    <Link
      href="/admin/chats"
      className="block border border-line bg-cream px-4 py-4 transition-colors duration-300 hover:border-bronze hover:bg-paper"
      aria-label={`Открыть чаты: диалог с ${thread.customerName}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-[14px] font-medium text-espresso">{thread.customerName}</p>
          <p className="mt-0.5 break-words text-[11px] text-chocolate/90">{thread.customerPhone}</p>
        </div>
        <UnreadBadge count={thread.sellerUnread} />
      </div>
      {thread.productSnapshot && (
        <p className="mt-2 truncate text-[11px] text-chocolate">{thread.productSnapshot.name}</p>
      )}
      <p className="mt-2 break-words text-[12px] leading-relaxed text-chocolate/90">
        {thread.lastMessage ? thread.lastMessage.body : "Сообщений пока нет"}
      </p>
      <p className="mt-2 text-[10px] font-semibold uppercase tracking-wideish text-chocolate">
        {STATUS_LABELS[thread.status]} · {formatDateTime(thread.lastMessageAt)}
      </p>
    </Link>
  );
}

function MessageRow({ message }: { message: SellerRecentMessage }) {
  const author = message.senderType === "customer" ? "Покупатель" : message.senderType === "seller" ? "Сотрудник" : "Система";
  return (
    <li className="border-b border-line px-4 py-4 last:border-b-0">
      <Link href="/admin/chats" className="block group" aria-label={`Открыть чаты: сообщение от ${message.customerName}`}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-semibold uppercase tracking-wideish text-chocolate">
          <span className="text-bronze">{message.customerName}</span>
          <span>· {author}</span>
          {message.senderName && <span>· {message.senderName}</span>}
          <span className="ml-auto tabular-nums text-chocolate/90">{formatDateTime(message.createdAt)}</span>
        </div>
        <p className="mt-2 break-words text-[13px] leading-relaxed text-espresso transition-colors duration-300 group-hover:text-bronze">
          {message.body}
        </p>
      </Link>
    </li>
  );
}

export default async function SellerDashboardPage() {
  // Sellers have only the chats capability: guarding with "products" or
  // "orders" would lock them out of their own dashboard.
  await requirePermission("chats");

  const identity = await getAdminChatIdentity();
  if (!identity) redirect("/admin/login");

  const store = getChatStore();
  const threads = await store.listThreads({ limit: 200 });
  const data = selectSellerDashboardData(threads, identity.userId);

  const cards = [
    { label: "Мои диалоги", value: data.counts.assigned, icon: Headset, note: "Назначены на вас" },
    { label: "Ожидают ответа", value: data.counts.waiting, icon: Inbox, note: "Без ответственного" },
    { label: "Непрочитано", value: data.counts.unread, icon: MessageSquare, note: "Сообщения покупателей" },
  ];

  return (
    <div className="animate-fade-in">
      <div className="mb-8 border-b border-line pb-6">
        <p className="eyebrow">Поддержка</p>
        <h1 className="mt-3 font-display text-3xl font-light uppercase tracking-wideish text-ivory md:text-4xl">
          Панель продавца
        </h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
          Ответственный: {identity.displayName}. Диалоги, ожидающие покупатели и непрочитанные сообщения
          берутся из переписок; для ответа откройте раздел чатов.
        </p>
        <Link href="/admin/chats" className="btn btn-primary btn-sm mt-5">
          Открыть чаты <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="min-w-0 border border-line bg-paper p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] uppercase tracking-wideish text-chocolate">{card.label}</p>
              <card.icon className="h-4 w-4 shrink-0 text-bronze" aria-hidden strokeWidth={1.4} />
            </div>
            <p className="mt-3 text-2xl font-medium tabular-nums text-espresso">{card.value}</p>
            <p className="mt-1 text-[11px] text-chocolate/90">{card.note}</p>
          </div>
        ))}
      </div>

      <section className="mt-4 border border-line bg-cream p-4 sm:p-5" aria-labelledby="seller-chat-summary">
        <h2 id="seller-chat-summary" className="text-[11px] font-semibold uppercase tracking-luxe text-chocolate">
          Сводка переписок
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          {[
            { label: "Открыто", value: data.summary.byStatus.open },
            { label: "Ожидают", value: data.summary.byStatus.pending },
            { label: "Закрыто", value: data.summary.byStatus.closed },
            { label: "Всего диалогов", value: data.summary.total },
            { label: "С ответственным", value: data.summary.assigned },
            { label: "Без ответственного", value: data.summary.unassigned },
            { label: "Непрочитано", value: data.summary.unread },
          ].map((item) => (
            <div key={item.label}>
              <dt className="text-[10px] uppercase tracking-wideish text-chocolate/90">{item.label}</dt>
              <dd className="mt-0.5 text-[16px] tabular-nums text-espresso">{item.value}</dd>
            </div>
          ))}
          <div>
            <dt className="text-[10px] uppercase tracking-wideish text-chocolate/90">Последняя активность</dt>
            <dd className="mt-0.5 text-[13px] text-espresso">
              {data.summary.lastMessageAt ? formatDateTime(data.summary.lastMessageAt) : "—"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
          <h2 className="text-[13px] font-semibold uppercase tracking-luxe text-chocolate">Мои диалоги</h2>
          <Link href="/admin/chats" className="text-[12px] text-bronze hover:underline">
            Все чаты →
          </Link>
        </div>
        {data.assigned.length === 0 ? (
          <p className="border border-line bg-paper px-4 py-8 text-center text-[13px] text-chocolate/90">
            Назначенных вам диалогов пока нет.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.assigned.map((thread) => <ThreadCard key={thread.id} thread={thread} />)}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="border-b border-line pb-4 text-[13px] font-semibold uppercase tracking-luxe text-chocolate">
          Ожидают ответа
        </h2>
        {data.waiting.length === 0 ? (
          <p className="border border-line bg-paper px-4 py-8 text-center text-[13px] text-chocolate/90">
            Сейчас нет открытых диалогов без ответственного.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.waiting.map((thread) => <ThreadCard key={thread.id} thread={thread} />)}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="border-b border-line pb-4 text-[13px] font-semibold uppercase tracking-luxe text-chocolate">
          Последние сообщения
        </h2>
        {data.recentMessages.length === 0 ? (
          <p className="border border-line bg-paper px-4 py-8 text-center text-[13px] text-chocolate/90">
            Сообщений в этих диалогах пока нет.
          </p>
        ) : (
          <ul className="mt-4 border border-line bg-cream">
            {data.recentMessages.map((message) => <MessageRow key={message.id} message={message} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
