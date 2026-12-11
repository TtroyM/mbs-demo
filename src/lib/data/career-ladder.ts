import "server-only";
import type { CareerLadder, CareerLevel } from "@/lib/types";
import { mockCareerLadder } from "./mock/career-levels";
import { mockCareerLadderEs } from "./mock/career-levels-es";

export type CareerLadderLanguage = "en" | "es";

/** The published ladder, in English or in the Spanish crew version. */
export async function getCareerLadder(language: CareerLadderLanguage = "en"): Promise<CareerLadder> {
  const ladder = language === "es" ? mockCareerLadderEs : mockCareerLadder;
  return { ...ladder, levels: [...ladder.levels].sort((a, b) => a.rank - b.rank) };
}

export async function getCareerLevels(): Promise<CareerLevel[]> {
  return [...mockCareerLadder.levels].sort((a, b) => a.rank - b.rank);
}

export async function getCareerLevelById(id: string): Promise<CareerLevel | null> {
  return mockCareerLadder.levels.find((l) => l.id === id) ?? null;
}
