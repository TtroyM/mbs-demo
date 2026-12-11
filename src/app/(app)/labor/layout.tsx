import type { ReactNode } from "react";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { PageHeader } from "@/components/ui/page-header";
import { sectionPhotos } from "@/lib/photos";
import { AccessDenied } from "@/components/ui/access-denied";
import { LaborTabs } from "@/components/labor/labor-tabs";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";

export async function generateMetadata() {
  return { title: laborWords[await getLanguage()].title };
}

export default async function LaborLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!can(user, "labor:view")) return <AccessDenied />;
  const t = laborWords[await getLanguage()];

  const tabs: { href: string; label: string; short?: string }[] = [
    { href: "/labor", label: t.tabs.jobs },
    { href: "/labor/hours", label: t.tabs.hours, short: t.tabs.hoursShort },
    { href: "/labor/calendar", label: t.tabs.calendar },
  ];
  if (can(user, "labor:manage_crew")) tabs.push({ href: "/labor/crew", label: t.tabs.crew, short: t.tabs.crewShort });

  return (
    <>
      <PageHeader
        photo={sectionPhotos.labor}
        title={t.title}
        description={
          can(user, "labor:view_financials")
            ? t.descriptionMoney
            : t.descriptionHours
        }
      />
      <LaborTabs tabs={tabs} />
      {children}
    </>
  );
}
