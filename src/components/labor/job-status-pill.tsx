import { Pill } from "@/components/ui/pill";
import type { Language } from "@/lib/i18n";
import { laborWords } from "@/lib/i18n/words/labor";
import { openPause, type LaborJob } from "@/lib/labor/types";

/** Ongoing (pulsing), Paused, or Complete. */
export function JobStatusPill({ job, lang, size }: { job: LaborJob; lang: Language; size?: "sm" | "md" }) {
  const t = laborWords[lang];
  if (openPause(job)) {
    return (
      <Pill size={size} tone="waiting">
        {t.pause.status}
      </Pill>
    );
  }
  const ongoing = job.status === "ongoing";
  return (
    <Pill size={size} tone={ongoing ? "done" : "muted"} live={ongoing} icon={ongoing ? undefined : "check"}>
      {t.jobStatus[job.status]}
    </Pill>
  );
}
