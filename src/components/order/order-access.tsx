"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";

interface Labels {
  token: string;
  button: string;
  error: string;
  submitting: string;
}

async function exchangeToken(token: string): Promise<boolean> {
  const response = await fetch("/api/order/track-access", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  return response.ok;
}

/** Manual token entry that exchanges the secret for an httpOnly cookie. */
export function OrderAccessForm({
  labels,
  initialError,
}: {
  labels: Labels;
  initialError?: string;
}) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = token.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    const ok = await exchangeToken(value);
    setBusy(false);
    if (!ok) {
      setError(labels.error);
      return;
    }
    setToken("");
    router.refresh();
  }

  return (
    <div>
      <form onSubmit={submit} className="mt-9 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="tracking-token">
          {labels.token}
        </label>
        <input
          id="tracking-token"
          name="token"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoComplete="off"
          placeholder={labels.token}
          className="h-12 min-w-0 flex-1 border border-line bg-cream px-4 text-[13px] text-espresso outline-none transition-colors duration-300 focus:border-bronze"
        />
        <button
          type="submit"
          disabled={busy}
          className="btn-primary btn-md inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Search className="h-4 w-4" aria-hidden />
          {busy ? labels.submitting : labels.button}
        </button>
      </form>
      {error && (
        <p className="mt-8 border-l-2 border-chocolate bg-pistachio/40 px-4 py-3 text-[13px] text-chocolate" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Success-page button: moves the token straight into an httpOnly cookie. */
export function OrderAccessButton({
  token,
  locale,
  label,
  errorLabel,
  submittingLabel,
}: {
  token: string;
  locale: Locale;
  label: string;
  errorLabel: string;
  submittingLabel: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openTracking() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const ok = await exchangeToken(token);
    setBusy(false);
    if (!ok) {
      setError(errorLabel);
      return;
    }
    router.push(`/${locale}/order/track`);
    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void openTracking()}
        disabled={busy}
        className="line-link mt-2 break-all text-left text-[12px] disabled:opacity-60"
      >
        {busy ? submittingLabel : `${label} →`}
      </button>
      {error && (
        <p className="mt-3 text-[11px] text-chocolate" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
