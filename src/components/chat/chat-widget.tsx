"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import {
  Loader2,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import type { ChatMessage, ChatProductSnapshot, ChatState, ChatThread } from "@/types";
import { savedNumber, sessionGet, sessionSet } from "@/lib/chat/client-storage";
import { mergeMessages } from "@/lib/chat/client-sync";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { cn, formatPrice } from "@/lib/utils";
import { brandConfig } from "@/lib/brand/config";
import { Modal } from "@/components/ui/modal";
import { watchFavoritesDrawer } from "@/lib/customer/ui-events";

type WidgetState = ChatState & { loading: boolean; error?: string };

const OPEN_KEY = "clothes:customer-chat:open";
const DRAFT_KEY = "clothes:customer-chat:draft";
const SCROLL_KEY = "clothes:customer-chat:scroll";

async function readJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? "request_failed");
  return body;
}

function formatTime(value: string, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale === "uz" ? "uz-UZ" : "ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "";
  }
}

export function ChatWidget({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const t = dict.chat;
  const [open, setOpen] = useState(false);
  const [favoritesDrawerOpen, setFavoritesDrawerOpen] = useState(false);
  const [chat, setChat] = useState<WidgetState>({
    thread: null,
    messages: [],
    hasSession: false,
    demoMode: false,
    loading: true,
  });
  const [pendingProduct, setPendingProduct] = useState<ChatProductSnapshot | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryStep, setRecoveryStep] = useState<"phone" | "code">("phone");
  const [recoveryPhone, setRecoveryPhone] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesPaneRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<ChatThread | null>(null);
  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);
  const refreshTimerRef = useRef<number | null>(null);
  const readInFlightRef = useRef(false);
  const atBottomRef = useRef(true);
  const loadStateRef = useRef<(showLoading?: boolean) => Promise<ChatState | null>>(async () => null);
  const threadId = chat.thread?.id;
  const unreadCount = chat.thread?.customerUnread ?? 0;

  useEffect(() => {
    mountedRef.current = true;
    setOpen(sessionGet(OPEN_KEY) === "1");
    setDraft(sessionGet(DRAFT_KEY) ?? "");
    atBottomRef.current = savedNumber(sessionGet(SCROLL_KEY)) === 0;
    return () => {
      mountedRef.current = false;
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  useEffect(() => {
    threadRef.current = chat.thread;
  }, [chat.thread]);

  const loadState = useCallback(async (showLoading = false): Promise<ChatState | null> => {
    const seq = ++loadSeqRef.current;
    try {
      if (showLoading) setChat((prev) => ({ ...prev, loading: true }));
      const state = await readJson<ChatState>("/api/chat/state");
      if (!mountedRef.current || seq !== loadSeqRef.current) return state;
      // Keep messages that are already rendered; a poll or a stale response
      // must never clear the conversation.
      setChat((prev) => ({
        ...state,
        messages: mergeMessages(prev.messages, state.messages),
        loading: false,
      }));
      return state;
    } catch {
      if (seq === loadSeqRef.current && mountedRef.current) {
        setChat((prev) => ({ ...prev, loading: false }));
      }
      return null;
    }
  }, []);

  useEffect(() => {
    loadStateRef.current = loadState;
  }, [loadState]);

  useEffect(() => {
    void loadState(true);
  }, [loadState]);

  useEffect(() => {
    if (!threadId) return;
    const source = new EventSource("/api/chat/events");
    source.onmessage = () => {
      if (refreshTimerRef.current !== null) return;
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        void loadStateRef.current(false);
      }, 120);
    };
    // EventSource reconnects by itself after a temporary network failure.
    return () => {
      source.close();
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, [threadId]);

  useEffect(() => {
    if (!open || !threadId || unreadCount === 0 || readInFlightRef.current) return;
    readInFlightRef.current = true;
    void readJson<{ ok: boolean; thread: ChatThread | null }>("/api/chat/read", { method: "POST" })
      .then((body) => {
        if (body.thread && mountedRef.current) {
          setChat((prev) => (prev.thread?.id === body.thread?.id ? { ...prev, thread: body.thread } : prev));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        readInFlightRef.current = false;
      });
  }, [open, threadId, unreadCount]);

  useEffect(() => {
    sessionSet(OPEN_KEY, open ? "1" : "0");
  }, [open]);

  useEffect(() => {
    const pane = messagesPaneRef.current;
    if (!open || !pane) return;
    const saved = savedNumber(sessionGet(SCROLL_KEY));
    requestAnimationFrame(() => {
      if (!mountedRef.current) return;
      pane.scrollTop = atBottomRef.current ? pane.scrollHeight : saved;
    });
  }, [chat.messages.length, open]);

  function saveScroll() {
    const pane = messagesPaneRef.current;
    if (!pane) return;
    atBottomRef.current = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 48;
    sessionSet(SCROLL_KEY, String(pane.scrollTop));
  }

  const attachProduct = useCallback(async (snapshot: ChatProductSnapshot) => {
    // The product button can be clicked before the initial state fetch resolves.
    let thread = threadRef.current;
    if (!thread) {
      const state = await loadState(false);
      thread = state?.thread ?? null;
    }
    if (!thread) return;
    try {
      const body = await readJson<{ ok: boolean; thread: ChatThread }>("/api/chat/product", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(snapshot),
      });
      if (body.thread) setChat((prev) => ({ ...prev, thread: body.thread }));
    } catch {
      // the product card remains visible in the widget even if attaching fails
    }
  }, [loadState]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<ChatProductSnapshot>).detail;
      if (!detail?.productId) return;
      setPendingProduct(detail);
      setOpen(true);
      void attachProduct(detail);
    };
    window.addEventListener("clothes:ask-seller", handler);
    return () => window.removeEventListener("clothes:ask-seller", handler);
  }, [attachProduct]);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("clothes:open-chat", handler);
    return () => window.removeEventListener("clothes:open-chat", handler);
  }, []);

  // Hide only the floating launcher while the favourites drawer is open; chat
  // state, session storage and the chat panel itself are left untouched.
  useEffect(() => watchFavoritesDrawer(setFavoritesDrawerOpen), []);

  const activeProduct = chat.thread?.productSnapshot ?? pendingProduct;
  const unread = unreadCount;

  const statusLabel = useMemo(() => {
    if (!chat.thread) return t.subtitle;
    if (chat.thread.status === "pending") return t.statusPending;
    if (chat.thread.status === "closed") return t.statusClosed;
    return t.statusOpen + " · " + t.subtitle;
  }, [chat.thread, t]);

  async function startChat(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = await readJson<ChatState>("/api/chat/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          locale,
          productSnapshot: pendingProduct,
        }),
      });
      loadSeqRef.current += 1;
      setChat({ ...body, loading: false });
    } catch (err) {
      setError(err instanceof Error && err.message === "validation" ? t.error : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await readJson<{ ok: boolean; message: ChatMessage; thread: ChatThread }>(
        "/api/chat/messages",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body }),
        }
      );
      loadSeqRef.current += 1;
      setChat((prev) => ({
        ...prev,
        thread: result.thread ?? prev.thread,
        messages: mergeMessages(prev.messages, [result.message]),
      }));
      setDraft("");
      sessionSet(DRAFT_KEY, "");
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  async function requestCode() {
    setRecoveryBusy(true);
    setRecoveryError("");
    try {
      const result = await readJson<{ ok: boolean; devCode?: string }>("/api/chat/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: recoveryPhone }),
      });
      setDevCode(result.devCode ?? "");
      setRecoveryStep("code");
    } catch {
      setRecoveryError(t.error);
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function verifyCode() {
    setRecoveryBusy(true);
    setRecoveryError("");
    try {
      const result = await readJson<ChatState>("/api/chat/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: recoveryPhone, code: recoveryCode }),
      });
      loadSeqRef.current += 1;
      setChat((prev) => ({
        ...result,
        messages: mergeMessages(prev.messages, result.messages),
        loading: false,
      }));
      setRecoveryOpen(false);
      setRecoveryStep("phone");
      setRecoveryCode("");
      setDevCode("");
      setOpen(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      setRecoveryError(message === "no_thread" ? t.noThread : t.invalidCode);
    } finally {
      setRecoveryBusy(false);
    }
  }

  return (
    <>
      {!open && !favoritesDrawerOpen && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="chat-launcher group border-2 border-bronze bg-pistachio text-bronze shadow-none hover:bg-pistachio-deep hover:text-chocolate"
          aria-label={`${t.launcher}${unread > 0 ? ` — ${unread}` : ""}`}
        >
          <MessageCircle className="h-[22px] w-[22px] transition-transform duration-500 ease-silk group-hover:scale-110" aria-hidden />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-cream/60 bg-chocolate px-1 text-[10px] font-semibold text-cream">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
          <span className="pointer-events-none absolute right-full mr-3 hidden whitespace-nowrap border border-line bg-paper px-3 py-2 text-[12px] text-espresso opacity-0 transition-all duration-300 ease-silk group-hover:-translate-x-1 group-hover:opacity-100 sm:block">
            {t.launcher}
          </span>
        </button>
      )}

      {open && (
        <section className="chat-panel border border-line bg-cream shadow-none" aria-label={t.title}>
          <header className="relative flex items-start justify-between gap-3 border-b border-bronze/50 bg-chocolate px-5 py-4 text-cream sm:px-6 sm:py-5">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-bronze bg-chocolate-deep/50 text-champagne">
                <MessageCircle className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-light leading-tight tracking-wideish text-cream">{t.title}</h2>
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] tracking-wide text-pistachio/80">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-champagne" aria-hidden />
                  <span className="truncate">{statusLabel}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="-mr-1 -mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border border-bronze/50 text-pistachio/80 transition-colors duration-300 hover:bg-bronze/20 hover:text-cream"
              aria-label={t.close}
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </header>

          {activeProduct && (
            <div className="mx-3 mt-3 flex animate-fade-in items-center gap-3 border border-line border-l-2 border-l-bronze bg-paper p-2.5 sm:mx-4">
              <div className="img-frame h-16 w-12 shrink-0 border border-line/70">
                {activeProduct.image ? (
                  <Image src={activeProduct.image} alt={activeProduct.name} fill sizes="48px" className="object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-luxe text-chocolate">{t.attachedProduct}</p>
                <p className="mt-0.5 truncate text-[13px] text-espresso">{activeProduct.name}</p>
                <p className="mt-0.5 truncate text-[11px] text-chocolate/90">
                  {[activeProduct.size, activeProduct.color].filter(Boolean).join(" · ") || t.aboutProduct}
                  {activeProduct.price ? ` · ${formatPrice(activeProduct.price, locale)}` : ""}
                </p>
              </div>
            </div>
          )}

          {chat.thread ? (
            <>
              <div
                ref={messagesPaneRef}
                onScroll={saveScroll}
                className="chat-messages flex-1 space-y-3 overflow-y-auto bg-cream px-4 py-5 sm:px-5"
                aria-live="polite"
              >
                <div className="mx-auto max-w-[92%] text-center">
                  <span className="mx-auto mb-3 block h-px w-10 bg-bronze" aria-hidden />
                  <p className="font-display text-[15px] leading-relaxed text-chocolate">{t.greeting}</p>
                  <span className="mt-1 block text-[10px] tracking-luxe text-chocolate/90">{brandConfig.name}</span>
                </div>
                {chat.messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      "max-w-[86%] animate-fade-in px-3.5 py-2.5 text-[13px] leading-relaxed",
                      message.senderType === "customer"
                        ? "ml-auto border border-bronze/35 bg-cream text-espresso"
                        : message.senderType === "system"
                          ? "mx-auto bg-transparent px-0 py-0 text-center text-[11px] text-chocolate/90"
                          : "mr-auto border border-pistachio-deep/60 bg-pistachio/60 text-espresso"
                    )}
                  >
                    <p className="whitespace-pre-wrap break-words">{message.body}</p>
                    <span className="mt-1 block text-right text-[10px] text-chocolate/90">
                      {formatTime(message.createdAt, locale)}
                    </span>
                  </div>
                ))}
                {chat.loading && (
                  <div className="flex justify-center py-2" aria-hidden>
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-bronze [animation-delay:-0.3s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-bronze [animation-delay:-0.15s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-bronze" />
                    </span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {error && (
                <p className="border-y border-chocolate/25 bg-chocolate/5 px-5 py-2 text-center text-[11px] text-chocolate">
                  {error} <button type="button" onClick={() => setError("")} className="underline underline-offset-2 transition-opacity hover:opacity-70">{t.retry}</button>
                </p>
              )}

              <form onSubmit={sendMessage} className="border-t border-line bg-cream px-3 py-3 sm:px-4">
                <div className="flex items-center gap-2 border border-line bg-paper px-3 py-2 transition-colors duration-300 focus-within:border-bronze">
                  <input
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      sessionSet(DRAFT_KEY, e.target.value);
                    }}
                    placeholder={t.messagePlaceholder}
                    aria-label={t.messagePlaceholder}
                    maxLength={4000}
                    className="min-w-0 flex-1 bg-transparent text-[13px] text-espresso placeholder:text-chocolate/80 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || busy}
                    className="flex h-9 w-9 shrink-0 items-center justify-center border border-bronze bg-chocolate text-cream transition-colors duration-300 hover:bg-bronze disabled:pointer-events-none disabled:opacity-40"
                    aria-label={t.send}
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 px-1">
                  <button
                    type="button"
                    onClick={() => setRecoveryOpen(true)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-chocolate transition-colors duration-300 hover:text-bronze"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden />
                    {t.recovery}
                  </button>
                  {chat.demoMode && <span className="text-[10px] text-chocolate/90">{t.demoNote}</span>}
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 space-y-5 overflow-y-auto bg-cream px-5 py-6 sm:px-6">
              <div className="border-l-2 border-bronze bg-paper/60 py-1 pl-4">
                <p className="font-display text-xl font-light leading-snug text-chocolate">{t.greeting}</p>
              </div>
              {pendingProduct && (
                <p className="border border-line bg-paper px-3 py-2 text-[12px] text-chocolate/90">
                  <span className="text-chocolate">{t.aboutProduct}:</span> {pendingProduct.name}
                </p>
              )}
              <form onSubmit={startChat} className="space-y-4">
                <div>
                  <label htmlFor="chat-name" className="field-label">{t.name}</label>
                  <input
                    id="chat-name"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="field"
                    placeholder={locale === "uz" ? "Ismingiz" : "Например, Азиза"}
                  />
                </div>
                <div>
                  <label htmlFor="chat-phone" className="field-label">{t.phone}</label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-bronze" aria-hidden />
                    <input
                      id="chat-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="field pl-10"
                      placeholder={t.phonePlaceholder}
                    />
                  </div>
                </div>
                {error && <p className="field-error">{error}</p>}
                <button type="submit" disabled={busy} className="btn btn-md w-full bg-chocolate text-cream hover:bg-bronze hover:tracking-wideish">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <MessageCircle className="h-4 w-4" aria-hidden />}
                  {t.start}
                </button>
                <p className="text-[11px] leading-relaxed text-chocolate/90">{t.privacyNote}</p>
              </form>
              <button
                type="button"
                onClick={() => setRecoveryOpen(true)}
                className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-chocolate transition-colors duration-300 hover:text-bronze"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                {t.recovery}
              </button>
              {chat.demoMode && <p className="text-[10px] text-chocolate/90">{t.demoNote}</p>}
            </div>
          )}
        </section>
      )}

      <Modal open={recoveryOpen} onClose={() => setRecoveryOpen(false)} title={t.recoveryTitle} closeLabel={dict.common.close}>
        <p className="text-[13px] leading-relaxed text-chocolate/90">{t.recoveryText}</p>
        <div className="mt-5 space-y-4">
          {recoveryStep === "phone" ? (
            <div>
              <label htmlFor="recovery-phone" className="field-label">{t.phone}</label>
              <input
                id="recovery-phone"
                type="tel"
                inputMode="tel"
                value={recoveryPhone}
                onChange={(e) => setRecoveryPhone(e.target.value)}
                className="field"
                placeholder={t.phonePlaceholder}
              />
            </div>
          ) : (
            <div>
              <label htmlFor="recovery-code" className="field-label">{t.code}</label>
              <input
                id="recovery-code"
                inputMode="numeric"
                maxLength={6}
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.replace(/\D/g, ""))}
                className="field text-center text-xl tracking-[0.5em]"
                placeholder="000000"
              />
              {devCode && (
                <p className="mt-2 border border-bronze/40 bg-pistachio/20 px-3 py-2 text-center text-[12px] text-chocolate">
                  {t.devCode} <span className="font-bold tracking-widest">{devCode}</span>
                </p>
              )}
            </div>
          )}
          {recoveryError && <p className="field-error">{recoveryError}</p>}
          <button
            type="button"
            disabled={recoveryBusy || (recoveryStep === "phone" ? recoveryPhone.trim().length < 9 : recoveryCode.length !== 6)}
            onClick={recoveryStep === "phone" ? requestCode : verifyCode}
            className="btn btn-md w-full bg-chocolate text-cream hover:bg-bronze hover:tracking-wideish"
          >
            {recoveryBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {recoveryStep === "phone" ? t.requestCode : t.verify}
          </button>
          {recoveryStep === "code" && (
            <button type="button" onClick={() => setRecoveryStep("phone")} className="btn btn-sm w-full text-chocolate hover:text-bronze">
              {t.recovery}
            </button>
          )}
        </div>
      </Modal>
    </>
  );
}
