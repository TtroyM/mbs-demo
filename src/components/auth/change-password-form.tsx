"use client";

import { useActionState, useEffect, useRef } from "react";
import { changeMyPassword } from "@/lib/auth/actions";
import { useLanguage } from "@/lib/i18n/client";
import { accountWords } from "@/lib/i18n/words/account";
import { authWords } from "@/lib/i18n/words/auth";

/**
 * The hidden "username" field holds the person's email so the phone's password
 * keeper knows which saved sign-in to update with the new password.
 */
export function ChangePasswordForm({ email }: { email: string }) {
  const lang = useLanguage();
  const t = accountWords[lang];
  const a = authWords[lang];
  const [state, action, pending] = useActionState(changeMyPassword, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  const field = "field mt-1";
  return (
    <form ref={form} action={action} className="space-y-4">
      {state && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`rounded-md border px-3 py-2 text-sm ${
            state.ok ? "border-brand-green/30 bg-brand-green/10 text-brand-green-dark" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {state.ok ? state.message : state.error}
        </p>
      )}
      <input type="text" name="username" value={email} autoComplete="username" readOnly hidden />
      <label className="block text-sm font-medium text-slate-700">
        {t.currentPassword}
        <input className={field} name="currentPassword" type="password" autoComplete="current-password" required />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        {t.newPassword}
        <input className={field} name="password" type="password" autoComplete="new-password" minLength={10} required />
        <span className="mt-1 block font-normal text-slate-500">{a.passwordHint}</span>
      </label>
      <label className="block text-sm font-medium text-slate-700">
        {t.confirmNewPassword}
        <input className={field} name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? t.saving : t.save}
      </button>
    </form>
  );
}
