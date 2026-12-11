import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/current-user";
import { getInviteByToken, hasAnyUsers } from "@/lib/auth/local/user-store";
import { SignupForm } from "@/components/auth/auth-form";
import { getLanguage } from "@/lib/i18n/server";
import { authWords } from "@/lib/i18n/words/auth";
import { commonWords } from "@/lib/i18n/words/common";

export async function generateMetadata(): Promise<Metadata> {
  return { title: authWords[await getLanguage()].createAccountMeta };
}

// Sign-up is by invitation only: an invite link, or the very first (Owner) account on a new install.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  if (await getSessionUser()) redirect("/dashboard");
  const { invite: token = "" } = await searchParams;
  const lang = await getLanguage();
  const t = authWords[lang];

  if (token) {
    const invite = await getInviteByToken(token);
    if (invite) {
      return (
        <SignupForm
          mode="invite"
          token={token}
          name={invite.name}
          email={invite.email}
          roleLabel={commonWords[lang].roles[invite.role]}
        />
      );
    }
    return (
      <Closed
        title={t.inviteBrokenTitle}
        body={t.inviteBrokenBody}
        action={t.goToSignIn}
      />
    );
  }

  if (!(await hasAnyUsers())) {
    return <SignupForm mode="setup" needsCode={process.env.NODE_ENV === "production"} />;
  }

  return (
    <Closed
      title={t.inviteOnlyTitle}
      body={t.inviteOnlyBody}
      action={t.goToSignIn}
    />
  );
}

function Closed({ title, body, action }: { title: string; body: string; action: string }) {
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-[15px] text-slate-600">{body}</p>
      <Link href="/login" className="btn-primary w-full">
        {action}
      </Link>
    </div>
  );
}
