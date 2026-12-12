"use client";

import { useActionState } from "react";
import { Loader2, Lock } from "lucide-react";
import { loginAction } from "@/lib/admin/actions";
import { brandConfig } from "@/lib/brand/config";

export function LoginForm({ supabaseMode }: { supabaseMode: boolean }) {
  const [state, formAction, pending] = useActionState(loginAction, null);

  return (
    <div className="flex min-h-dvh items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <p className="text-center font-display text-3xl font-medium uppercase tracking-[0.3em] text-ivory">
          {brandConfig.name}
        </p>
        <p className="mt-2 text-center text-[11px] uppercase tracking-luxe text-muted-dark">
          Панель управления магазином
        </p>

        <form action={formAction} className="mt-10 space-y-5 border border-line bg-surface p-7">
          <div className="flex items-center gap-2 text-champagne">
            <Lock className="h-4 w-4" aria-hidden />
            <span className="text-[12px] font-semibold uppercase tracking-wideish">Вход для администратора</span>
          </div>

          {supabaseMode && (
            <div>
              <label htmlFor="email" className="field-label">Email</label>
              <input id="email" name="email" type="email" required autoComplete="username" className="field" />
            </div>
          )}

          <div>
            <label htmlFor="password" className="field-label">Пароль</label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="field"
            />
          </div>

          {!supabaseMode && (
            <p className="text-[11px] leading-relaxed text-muted-dark">
              Демо-режим: пароль задаётся переменной ADMIN_DEMO_PASSWORD в .env.local.
            </p>
          )}

          {state?.error && (
            <p className="border border-[#E0A4A4]/40 bg-[#E0A4A4]/10 px-3 py-2 text-[12px] text-[#E0A4A4]" role="alert">
              {state.error}
            </p>
          )}

          <button type="submit" disabled={pending} className="btn-primary btn-md w-full">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Войти
          </button>
        </form>
      </div>
    </div>
  );
}
