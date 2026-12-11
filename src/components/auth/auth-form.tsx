"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword, signIn, signUp, type AuthFormState } from "@/lib/auth/actions";
import { useLanguage } from "@/lib/i18n/client";
import { authWords } from "@/lib/i18n/words/auth";

const inputClass =
  "field mt-1";

function Field(props: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {props.label}
      <input
        className={inputClass}
        name={props.name}
        type={props.type ?? "text"}
        autoComplete={props.autoComplete}
        defaultValue={props.defaultValue}
        autoFocus={props.autoFocus}
        required
      />
    </label>
  );
}

function ErrorMessage({ state }: { state: AuthFormState }) {
  if (!state?.error) return null;
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {state.error}
    </p>
  );
}

function SubmitButton({ pending, children }: { pending: boolean; children: string }) {
  const t = authWords[useLanguage()];
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-primary w-full"
    >
      {pending ? t.pleaseWait : children}
    </button>
  );
}

export function LoginForm({ next, expired = false }: { next?: string; expired?: boolean }) {
  const [state, action, pending] = useActionState(signIn, null);
  const t = authWords[useLanguage()];
  return (
    <form action={action} className="space-y-4">
      <h1 className="text-lg font-semibold">{t.signInTitle}</h1>
      {expired && !state?.error && (
        <p role="status" className="rounded-md border border-brand-yellow bg-brand-yellow/20 px-3 py-2 text-sm text-brand-brown">
          {t.signedOutNotice}
        </p>
      )}
      <ErrorMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      {/* "username" + "current-password" is what tells iPhone and Android to offer saving and filling this sign-in (with Face ID or fingerprint). */}
      <Field label={t.email} name="email" type="email" autoComplete="username" defaultValue={state?.email} autoFocus />
      <Field label={t.password} name="password" type="password" autoComplete="current-password" />
      <SubmitButton pending={pending}>{t.signInTitle}</SubmitButton>
      <details className="group text-center text-sm text-slate-600">
        <summary className="mx-auto w-fit cursor-pointer list-none rounded font-semibold text-brand-green hover:underline [&::-webkit-details-marker]:hidden">
          {t.forgotPassword}
        </summary>
        <p className="mt-2">{t.forgotPasswordHelp}</p>
      </details>
      <p className="text-center text-sm text-slate-600">
        {t.needAccount}
      </p>
    </form>
  );
}

/**
 * invite: accepting an invite (email and role come from the invite).
 * setup: creating the first account (the Owner) on a new install.
 */
export function SignupForm(
  props:
    | { mode: "invite"; token: string; name: string; email: string; roleLabel: string }
    | { mode: "setup"; needsCode: boolean },
) {
  const [state, action, pending] = useActionState(signUp, null);
  const t = authWords[useLanguage()];
  return (
    <form action={action} className="space-y-4">
      <h1 className="text-lg font-semibold">{props.mode === "invite" ? t.setUpYourAccount : t.setUpOwner}</h1>
      {props.mode === "invite" ? (
        <p className="text-sm text-slate-600">
          {t.joiningAs} <strong className="text-slate-900">{props.roleLabel}</strong> {t.joiningWith}{" "}
          <strong className="text-slate-900 [overflow-wrap:anywhere]">{props.email}</strong>. {t.choosePassword}
        </p>
      ) : (
        <p className="text-sm text-slate-600">
          {t.firstAccount}
        </p>
      )}
      <ErrorMessage state={state} />
      {props.mode === "invite" && <input type="hidden" name="invite" value={props.token} />}
      <Field
        label={t.fullName}
        name="name"
        autoComplete="name"
        defaultValue={state?.name ?? (props.mode === "invite" ? props.name : undefined)}
        autoFocus
      />
      {props.mode === "setup" && (
        <Field label={t.email} name="email" type="email" autoComplete="email" defaultValue={state?.email} />
      )}
      {props.mode === "invite" && <input type="hidden" name="username" value={props.email} autoComplete="username" />}
      <Field label={t.password} name="password" type="password" autoComplete="new-password" />
      <Field label={t.confirmPassword} name="confirmPassword" type="password" autoComplete="new-password" />
      <p className="text-sm text-slate-600">{t.passwordHint}</p>
      {props.mode === "setup" && props.needsCode && (
        <Field label={t.setupCode} name="setupCode" type="password" autoComplete="off" />
      )}
      <SubmitButton pending={pending}>{props.mode === "invite" ? t.createMyAccount : t.createOwner}</SubmitButton>
      <p className="text-center text-sm text-slate-600">
        {t.haveAccount}{" "}
        <Link href="/login" className="font-medium text-brand-green hover:underline">
          {t.signInTitle}
        </Link>
      </p>
    </form>
  );
}

/** New password from a one-time reset link. */
export function ResetPasswordForm({ token, name, email }: { token: string; name: string; email: string }) {
  const [state, action, pending] = useActionState(resetPassword, null);
  const t = authWords[useLanguage()];
  return (
    <form action={action} className="space-y-4">
      <h1 className="text-lg font-semibold">{t.resetTitle}</h1>
      <p className="text-sm text-slate-600">
        {t.resetFor} <strong className="text-slate-900">{name}</strong>,{" "}
        <strong className="text-slate-900 [overflow-wrap:anywhere]">{email}</strong>. {t.resetBody}
      </p>
      <ErrorMessage state={state} />
      <input type="hidden" name="token" value={token} />
      {/* Lets password managers save the new password under the right account. */}
      <input type="hidden" name="username" value={email} autoComplete="username" />
      <Field label={t.password} name="password" type="password" autoComplete="new-password" autoFocus />
      <Field label={t.confirmPassword} name="confirmPassword" type="password" autoComplete="new-password" />
      <p className="text-sm text-slate-600">{t.passwordHint}</p>
      <SubmitButton pending={pending}>{t.saveNewPassword}</SubmitButton>
    </form>
  );
}
