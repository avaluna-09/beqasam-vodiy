"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { CheckCheck, Loader2, MessageSquare, Search, Send } from "lucide-react";
import type { ChatMessage, ChatOperator, ChatThread, ChatThreadStatus } from "@/types";
import { EMPTY_CHAT_SUMMARY, type ChatSummary } from "@/lib/admin/seller-dashboard";
import { sessionGet, sessionSet, savedNumber } from "@/lib/chat/client-storage";
import { mergeMessages, mergeThreadPatch, mergeThreads, upsertThread } from "@/lib/chat/client-sync";
import { cn, formatPrice } from "@/lib/utils";

interface ThreadsResponse {
  ok: boolean;
  threads: ChatThread[];
  operators: ChatOperator[];
  summary: ChatSummary;
  demoMode: boolean;
}
interface ConversationResponse {
  ok: boolean;
  thread: ChatThread;
  messages: ChatMessage[];
}

const SELECTED_KEY = "clothes:admin-chat:selected";
const draftKey = (id: string) => `clothes:admin-chat:draft:${id}`;
const scrollKey = (id: string) => `clothes:admin-chat:scroll:${id}`;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? "request_failed");
  return body;
}

function time(value: string): string {
  try {
    return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
  } catch {
    return "";
  }
}

const STATUS: Record<ChatThreadStatus, string> = {
  open: "Открыт",
  pending: "Ожидает",
  closed: "Закрыт",
};

export function AdminChatsView() {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [summary, setSummary] = useState<ChatSummary>(EMPTY_CHAT_SUMMARY);
  const [operators, setOperators] = useState<ChatOperator[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | ChatThreadStatus>("");
  const [draft, setDraft] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingChat, setLoadingChat] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const selectedRef = useRef<string | null>(null);
  const messagesPaneRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const mountedRef = useRef(true);
  const listSeqRef = useRef(0);
  const convSeqRef = useRef(0);
  const refreshTimerRef = useRef<number | null>(null);
  const readInFlightRef = useRef(false);
  const loadersRef = useRef<{
    loadThreads: (background?: boolean) => Promise<void>;
    loadConversation: (id: string, background?: boolean) => Promise<void>;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    const saved = sessionGet(SELECTED_KEY);
    if (saved) {
      selectedRef.current = saved;
      setSelectedId(saved);
      atBottomRef.current = savedNumber(sessionGet(scrollKey(saved))) === 0;
    }
    return () => {
      mountedRef.current = false;
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const loadThreads = useCallback(async (background = false) => {
    const seq = ++listSeqRef.current;
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      const body = await api<ThreadsResponse>(`/api/admin/chats${params.size ? `?${params}` : ""}`);
      if (!mountedRef.current || seq !== listSeqRef.current) return;
      setThreads((prev) => mergeThreads(prev, body.threads));
      setSummary(body.summary ?? EMPTY_CHAT_SUMMARY);
      setOperators(body.operators);
      setDemoMode(body.demoMode);
    } catch {
      // A transient failure must never clear the list that is already visible.
      if (!background && seq === listSeqRef.current && mountedRef.current) {
        setError("Не удалось загрузить список чатов");
      }
    } finally {
      if (seq === listSeqRef.current && mountedRef.current) setLoadingList(false);
    }
  }, [search, status]);

  const loadConversation = useCallback(async (id: string, background = false) => {
    const seq = ++convSeqRef.current;
    if (!background) setLoadingChat(true);
    try {
      const body = await api<ConversationResponse>(`/api/admin/chats/${id}`);
      if (!mountedRef.current || seq !== convSeqRef.current || selectedRef.current !== id) return;

      // Merge, never replace: a refresh cannot remove messages already on screen.
      setThread((prev) =>
        prev?.id === id && prev.updatedAt > body.thread.updatedAt ? prev : body.thread
      );
      setMessages((prev) => mergeMessages(prev, body.messages));
      setThreads((prev) => upsertThread(prev, body.thread));

      const pane = messagesPaneRef.current;
      const savedScroll = savedNumber(sessionGet(scrollKey(id)));
      if (pane) {
        requestAnimationFrame(() => {
          if (!mountedRef.current || selectedRef.current !== id) return;
          pane.scrollTop = atBottomRef.current ? pane.scrollHeight : savedScroll;
        });
      }

      if (
        document.visibilityState === "visible" &&
        body.thread.sellerUnread > 0 &&
        !readInFlightRef.current
      ) {
        readInFlightRef.current = true;
        void api<{ ok: boolean; thread: ChatThread }>(`/api/admin/chats/${id}/read`, {
          method: "POST",
        })
          .then((read) => {
            if (!mountedRef.current || selectedRef.current !== id) return;
            setThread((prev) => (prev?.id === id ? read.thread : prev));
            setThreads((prev) => mergeThreadPatch(prev, read.thread));
          })
          .catch(() => undefined)
          .finally(() => {
            readInFlightRef.current = false;
          });
      }
    } catch {
      if (!background && seq === convSeqRef.current && mountedRef.current) {
        setError("Не удалось загрузить переписку");
      }
    } finally {
      if (seq === convSeqRef.current && mountedRef.current) setLoadingChat(false);
    }
  }, []);

  useEffect(() => {
    loadersRef.current = { loadThreads, loadConversation };
  }, [loadThreads, loadConversation]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadThreads(), 250);
    return () => window.clearTimeout(timer);
  }, [loadThreads]);

  // One EventSource for the page. Filter changes must not tear it down.
  useEffect(() => {
    const source = new EventSource("/api/admin/chats/events");
    source.onmessage = () => {
      // Supabase Realtime and the 2.5s safety poll can fire together; coalesce.
      if (refreshTimerRef.current !== null) return;
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        void loadersRef.current?.loadThreads(true);
        const current = selectedRef.current;
        if (current) void loadersRef.current?.loadConversation(current, true);
      }, 120);
    };
    // EventSource reconnects by itself after a temporary network failure.
    return () => {
      source.close();
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setDraft(selectedId ? sessionGet(draftKey(selectedId)) ?? "" : "");
  }, [selectedId]);

  useEffect(() => {
    if (selectedId && !thread) void loadConversation(selectedId);
  }, [selectedId, thread, loadConversation, loadAttempt]);

  useEffect(() => {
    const pane = messagesPaneRef.current;
    if (!pane || !selectedRef.current) return;
    const id = selectedRef.current;
    const frame = requestAnimationFrame(() => {
      if (!mountedRef.current || selectedRef.current !== id) return;
      if (atBottomRef.current) pane.scrollTop = pane.scrollHeight;
      else pane.scrollTop = savedNumber(sessionGet(scrollKey(id)), pane.scrollTop);
    });
    return () => cancelAnimationFrame(frame);
  }, [messages, selectedId]);

  function saveScroll() {
    const pane = messagesPaneRef.current;
    if (!pane || !selectedRef.current) return;
    atBottomRef.current = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 48;
    sessionSet(scrollKey(selectedRef.current), String(pane.scrollTop));
  }

  function select(id: string) {
    selectedRef.current = id;
    setSelectedId(id);
    sessionSet(SELECTED_KEY, id);
    setError("");
    setThread(null);
    setMessages([]);
    atBottomRef.current = savedNumber(sessionGet(scrollKey(id))) === 0;
    // The effect below owns the initial load. Calling it here as well would
    // start two concurrent requests on every thread switch; the counter lets
    // a failed load be retried by clicking the same thread again.
    setLoadAttempt((n) => n + 1);
  }

  function patchThread(updated: ChatThread) {
    setThread((prev) => (prev?.id === updated.id ? updated : prev));
    setThreads((prev) => mergeThreadPatch(prev, updated));
  }

  async function reply(e: FormEvent) {
    e.preventDefault();
    if (!thread || !draft.trim() || sending) return;
    const threadId = thread.id;
    setSending(true);
    try {
      const body = await api<{ ok: boolean; thread: ChatThread; message: ChatMessage }>(
        `/api/admin/chats/${threadId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: draft.trim() }),
        }
      );
      setMessages((prev) => mergeMessages(prev, [body.message]));
      patchThread(body.thread);
      if (selectedRef.current === threadId) {
        setDraft("");
        sessionSet(draftKey(threadId), null);
      }
    } catch {
      setError("Не удалось отправить ответ");
    } finally {
      setSending(false);
    }
  }

  async function changeStatus(next: ChatThreadStatus) {
    if (!thread) return;
    try {
      const body = await api<{ ok: boolean; thread: ChatThread }>(`/api/admin/chats/${thread.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      patchThread(body.thread);
    } catch {
      setError("Не удалось изменить статус");
    }
  }

  async function changeAssignee(next: string) {
    if (!thread) return;
    try {
      const body = await api<{ ok: boolean; thread: ChatThread }>(`/api/admin/chats/${thread.id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatorUserId: next || null }),
      });
      patchThread(body.thread);
    } catch {
      setError("Не удалось назначить сотрудника");
    }
  }

  return (
    <div className="animate-fade-in bg-cream">
      {error && <p className="mb-4 border border-chocolate/25 bg-chocolate/5 px-4 py-3 text-[13px] text-chocolate">{error}</p>}
      {demoMode && (
        <p className="mb-4 border border-line bg-paper px-4 py-3 text-[12px] leading-relaxed text-chocolate/90">
          Демо-режим: переписки сохраняются в локальном файле <code className="font-mono text-[11px] text-chocolate">.data/chat-db.json</code>.
        </p>
      )}

      <section className="mb-4 border border-line bg-paper px-4 py-3" aria-label="Сводка переписок">
        <p className="text-[10px] font-semibold uppercase tracking-luxe text-chocolate">Сводка переписок</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] leading-relaxed text-chocolate/90">
          <span>Всего: <span className="font-medium tabular-nums text-espresso">{summary.total}</span></span>
          <span>Открыто: <span className="font-medium tabular-nums text-espresso">{summary.byStatus.open}</span></span>
          <span>Ожидают: <span className="font-medium tabular-nums text-espresso">{summary.byStatus.pending}</span></span>
          <span>Закрыто: <span className="font-medium tabular-nums text-espresso">{summary.byStatus.closed}</span></span>
          <span>Непрочитано: <span className="font-medium tabular-nums text-espresso">{summary.unread}</span></span>
          <span>С ответственным: <span className="font-medium tabular-nums text-espresso">{summary.assigned}</span></span>
          <span>Без ответственного: <span className="font-medium tabular-nums text-espresso">{summary.unassigned}</span></span>
          <span>Последняя активность: <span className="font-medium text-espresso">{summary.lastMessageAt ? time(summary.lastMessageAt) : "—"}</span></span>
        </div>
      </section>

      <div className="grid min-h-[70vh] overflow-hidden border border-line bg-cream lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Thread list */}
        <div className="flex min-h-0 flex-col border-b border-line bg-cream lg:border-b-0 lg:border-r">
          <div className="space-y-3 border-b border-line bg-paper p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-bronze" aria-hidden />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Имя, телефон, товар…"
                className="field py-2.5 pl-10 text-[13px]"
                aria-label="Поиск переписок"
              />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value as "" | ChatThreadStatus)} className="field py-2.5 text-[13px]" aria-label="Статус переписки">
              <option value="">Все статусы</option>
              <option value="open">Открытые</option>
              <option value="pending">Ожидают</option>
              <option value="closed">Закрытые</option>
            </select>
          </div>

          <div className="max-h-64 flex-1 overflow-y-auto lg:max-h-none">
            {loadingList ? (
              <div className="flex justify-center py-10 text-bronze"><Loader2 className="h-5 w-5 animate-spin" aria-hidden /></div>
            ) : threads.length === 0 ? (
              <p className="px-5 py-10 text-center text-[13px] text-chocolate/90">Переписок пока нет</p>
            ) : (
              threads.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => select(item.id)}
                  className={cn(
                    "relative w-full border-b border-line px-4 py-4 text-left transition-colors duration-300",
                    selectedId === item.id
                      ? "bg-pistachio/60"
                      : "hover:bg-paper"
                  )}
                >
                  {selectedId === item.id && <span className="absolute inset-y-0 left-0 w-[3px] bg-bronze" aria-hidden />}
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-[14px] font-medium text-espresso">{item.customerName}</p>
                    {item.sellerUnread > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-chocolate px-1 text-[10px] font-semibold text-cream">
                        {item.sellerUnread > 9 ? "9+" : item.sellerUnread}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-chocolate/90">{item.customerPhone}</p>
                  {item.productSnapshot && (
                    <p className="mt-1 truncate text-[11px] text-chocolate">{item.productSnapshot.name}</p>
                  )}
                  <p className="mt-1.5 truncate text-[12px] text-chocolate/90">
                    {item.lastMessage ? `${item.lastMessage.senderType === "seller" ? "Вы: " : ""}${item.lastMessage.body}` : "Сообщений пока нет"}
                  </p>
                  <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-wide text-chocolate/90">
                    {STATUS[item.status]} · {time(item.lastMessageAt)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Conversation */}
        <div className="flex h-[70vh] min-w-0 flex-col bg-paper">
          {!thread ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-cream px-6 text-center">
              {selectedId ? (
                <Loader2 className="h-6 w-6 animate-spin text-bronze" aria-label="Загрузка переписки" />
              ) : (
                <>
                  <span className="flex h-14 w-14 items-center justify-center border border-bronze/50 bg-pistachio/30 text-chocolate">
                    <MessageSquare className="h-6 w-6" aria-hidden />
                  </span>
                  <p className="font-display text-2xl font-light text-chocolate">Выберите переписку</p>
                  <p className="max-w-sm text-[13px] leading-relaxed text-chocolate/90">
                    Слева — все диалоги покупателей. Откройте чат, чтобы прочитать сообщения и ответить.
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="border-b border-line bg-cream px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-light text-chocolate">{thread.customerName}</h2>
                    <p className="mt-0.5 text-[12px] text-chocolate/90">{thread.customerPhone}</p>
                    <p className="mt-1 text-[11px] text-chocolate/90">
                      {thread.identityVerified ? "Личность подтверждена по OTP" : "Гостевая сессия"}
                      {thread.productSnapshot?.size ? ` · размер ${thread.productSnapshot.size}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-luxe text-chocolate">Статус</span>
                      <select
                        value={thread.status}
                        onChange={(e) => void changeStatus(e.target.value as ChatThreadStatus)}
                        className="border border-line bg-paper px-3 py-2 text-[12px] text-espresso transition-colors duration-300 focus:border-bronze focus:outline-none"
                        aria-label="Статус диалога"
                      >
                        <option value="open">Открыт</option>
                        <option value="pending">Ожидает</option>
                        <option value="closed">Закрыт</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-luxe text-chocolate">Сотрудник</span>
                      <select
                        value={thread.assignedTo ?? ""}
                        onChange={(e) => void changeAssignee(e.target.value)}
                        className="border border-line bg-paper px-3 py-2 text-[12px] text-espresso transition-colors duration-300 focus:border-bronze focus:outline-none"
                        aria-label="Назначить сотрудника"
                      >
                        <option value="">Не назначен</option>
                        {operators.map((operator) => (
                          <option key={operator.userId} value={operator.userId}>{operator.displayName}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => void loadConversation(thread.id)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center border border-line bg-paper text-bronze transition-colors duration-300 hover:border-bronze hover:bg-pistachio/40 hover:text-chocolate"
                      aria-label="Отметить прочитанным и обновить"
                      title="Отметить прочитанным"
                    >
                      <CheckCheck className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>

                {thread.productSnapshot && (
                  <div className="mt-4 flex animate-fade-in items-center gap-3 border border-line border-l-2 border-l-bronze bg-paper p-2.5">
                    <div className="img-frame h-14 w-11 shrink-0 border border-line/70">
                      {thread.productSnapshot.image && (
                        <Image src={thread.productSnapshot.image} alt={thread.productSnapshot.name} fill sizes="44px" className="object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] text-espresso">{thread.productSnapshot.name}</p>
                      <p className="mt-0.5 truncate text-[11px] text-chocolate/90">
                        {[thread.productSnapshot.size, thread.productSnapshot.color].filter(Boolean).join(" · ")}
                        {thread.productSnapshot.price ? ` · ${formatPrice(thread.productSnapshot.price)}` : ""}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div
                ref={messagesPaneRef}
                onScroll={saveScroll}
                className="flex-1 space-y-3 overflow-y-auto bg-cream px-5 py-5"
              >
                {loadingChat ? (
                  <div className="flex justify-center py-10 text-bronze"><Loader2 className="h-5 w-5 animate-spin" aria-hidden /></div>
                ) : (
                  messages.map((message) => (
                    <div
                      key={message.id}
                      className={cn(
                        "max-w-[78%] animate-fade-in px-3.5 py-2.5 text-[13px] leading-relaxed",
                        message.senderType === "customer"
                          ? "mr-auto border border-bronze/35 bg-paper text-espresso"
                          : message.senderType === "system"
                            ? "mx-auto bg-transparent px-0 py-0 text-center text-[11px] text-chocolate/90"
                            : "ml-auto border border-pistachio-deep/60 bg-pistachio/60 text-espresso"
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words">{message.body}</p>
                      <p className="mt-1 text-right text-[10px] text-chocolate/90">
                        {message.senderName ? `${message.senderName} · ` : ""}{time(message.createdAt)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={reply} className="border-t border-line bg-paper p-4">
                <div className="flex items-end gap-2 border border-line bg-cream px-3 py-2 transition-colors duration-300 focus-within:border-bronze focus-within:bg-paper">
                  <textarea
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (selectedId) sessionSet(draftKey(selectedId), e.target.value);
                    }}
                    rows={2}
                    maxLength={4000}
                    placeholder="Ответить покупателю…"
                    aria-label="Ответ покупателю"
                    className="max-h-32 min-h-[48px] flex-1 resize-y bg-transparent py-1 text-[13px] text-espresso placeholder:text-chocolate/90 focus:outline-none"
                  />
                  <button type="submit" disabled={!draft.trim() || sending} className="btn btn-sm shrink-0 bg-chocolate px-4 text-cream hover:bg-bronze hover:tracking-wideish">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                    Ответить
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
