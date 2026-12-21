import { expect, it } from "vitest";

import type { WeeklyTeamResult } from "@/application/ports/database-provider";

import { rankPlayoffSeeds, type SeedTiebreaker } from "./playoff-seeding";

function result(
  franchiseId: string,
  adjustedNascarPoints: number | null,
  effectiveScore: number,
  phase: WeeklyTeamResult["phase"] = "regular",
) {
  return {
    franchiseId,
    adjustedNascarPoints,
    effectiveScore,
    phase,
  } as WeeklyTeamResult;
}

const results = [
  result("tied-low-points", 20, 90),
  result("tied-low-points", 10, 90.1),
  result("leader", 40, 80),
  result("tied-high-points", 15, 100),
  result("tied-high-points", 15, 100),
  result("tied-high-points", null, 500, "playoff"),
  result("tied-low-points", null, 500, "playoff"),
];

it("ranks regular-season ANP and breaks ties with total fantasy points", () => {
  expect([...rankPlayoffSeeds(results)]).toEqual([
    ["leader", 1],
    ["tied-high-points", 2],
    ["tied-low-points", 3],
  ]);
});

it("accepts replacement tiebreakers", () => {
  const fewestPoints: SeedTiebreaker = (left, right) =>
    left.fantasyPoints - right.fantasyPoints;

  expect([...rankPlayoffSeeds(results, [fewestPoints])]).toEqual([
    ["leader", 1],
    ["tied-low-points", 2],
    ["tied-high-points", 3],
  ]);
});
