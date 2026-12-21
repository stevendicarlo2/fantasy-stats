import type { WeeklyTeamResult } from "@/application/ports/database-provider";

export interface SeedingTotals {
  franchiseId: string;
  adjustedNascarPoints: number;
  fantasyPoints: number;
}

export type SeedTiebreaker = (
  left: SeedingTotals,
  right: SeedingTotals,
) => number;

// Applied in order when franchises finish with equal regular-season ANP. A
// negative result ranks `left` ahead. See docs/playoffs.md.
export const seedTiebreakers: readonly SeedTiebreaker[] = [
  (left, right) => right.fantasyPoints - left.fantasyPoints,
];

export function rankPlayoffSeeds(
  results: readonly WeeklyTeamResult[],
  tiebreakers: readonly SeedTiebreaker[] = seedTiebreakers,
): Map<string, number> {
  const totals = new Map<string, SeedingTotals>();

  for (const result of results) {
    if (result.phase !== "regular") {
      continue;
    }

    const total = totals.get(result.franchiseId) ?? {
      franchiseId: result.franchiseId,
      adjustedNascarPoints: 0,
      fantasyPoints: 0,
    };
    total.adjustedNascarPoints += result.adjustedNascarPoints ?? 0;
    total.fantasyPoints += result.effectiveScore;
    totals.set(result.franchiseId, total);
  }

  const ranked = [...totals.values()]
    .map((total) => ({
      ...total,
      fantasyPoints: Math.round(total.fantasyPoints * 100) / 100,
    }))
    .sort(
      (left, right) =>
        right.adjustedNascarPoints - left.adjustedNascarPoints ||
        tiebreakers.reduce(
          (result, tiebreaker) => result || tiebreaker(left, right),
          0,
        ) ||
        left.franchiseId.localeCompare(right.franchiseId),
    );

  return new Map(
    ranked.map((total, index) => [total.franchiseId, index + 1]),
  );
}
