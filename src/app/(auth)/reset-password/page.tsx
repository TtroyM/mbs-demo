import type { Metadata } from "next";
import Link from "next/link";
import { getPasswordReset } from "@/lib/auth/local/user-store";
import { ResetPasswordForm } from "@/components/auth/auth-form";
import { getLanguage } from "@/lib/i18n/server";
import { authWords } from "@/lib/i18n/words/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: authWords[await getLanguage()].resetMeta };
}

// Opened from a one-time link the Owner or an Admin made in Settings.
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const t = authWords[await getLanguage()];
  const reset = await getPasswordReset(token);

  if (!reset) {
    return (
      <div className="space-y-3">
        <h1 className="text-lg font-semibold">{t.resetBrokenTitle}</h1>
        <p className="text-[15px] text-slate-600">{t.resetBrokenBody}</p>
        <Link href="/login" className="btn-primary w-full">
          {t.goToSignIn}
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} name={reset.name} email={reset.email} />;
}
