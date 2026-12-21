import type { WeeklyTeamResult } from "@/application/ports/database-provider";
import type {
  FranchiseDisplayName,
  MatchupPhase,
  SeasonImportSnapshot,
} from "@/domain/types";

import { rankPlayoffSeeds } from "./playoff-seeding";

export interface PostseasonTeam {
  seed: number | null;
  displayName: string | null;
  ownerName: string | null;
  teamName: string | null;
  effectiveScore: number | null;
}

export interface PostseasonMatchup {
  id: string;
  phase: Exclude<MatchupPhase, "regular">;
  // Ordered best seed first. A single team is a bye.
  teams: PostseasonTeam[];
}

export type BracketSlot =
  | { kind: "matchup"; matchup: PostseasonMatchup }
  // A future matchup; null is a team that has not been determined yet.
  | { kind: "pending"; teams: (PostseasonTeam | null)[] }
  | { kind: "empty" };

interface RoundTiming {
  roundNumber: number;
  matchupPeriod: number;
  scoringPeriods: number[];
}

export interface BracketRound extends RoundTiming {
  projected: boolean;
  slots: BracketSlot[];
}

export interface EliminatedRound extends RoundTiming {
  matchups: PostseasonMatchup[];
}

export interface SeasonPostseasonBracket {
  year: number;
  playoff: BracketRound[];
  consolation: BracketRound[];
  eliminated: EliminatedRound[];
}

interface LaneRound {
  timing: RoundTiming;
  matchups: PostseasonMatchup[];
}

const seedValue = ({ seed }: { seed: number | null }) =>
  seed ?? Number.MAX_SAFE_INTEGER;

const bestSeed = (matchup: PostseasonMatchup) =>
  Math.min(...matchup.teams.map(seedValue));

const byBestSeed = (left: PostseasonMatchup, right: PostseasonMatchup) =>
  bestSeed(left) - bestSeed(right) || left.id.localeCompare(right.id);

const nextPowerOfTwo = (count: number) =>
  2 ** Math.ceil(Math.log2(Math.max(count, 1)));

// Seed number expected at each position, top to bottom, so the best seed is
// first, the second best is last, and they can only meet in the final.
export function standardBracketOrder(positions: number): number[] {
  let order = [1];

  while (order.length < positions) {
    const size = order.length * 2;
    order = order.flatMap((seed, index) =>
      index % 2 === 0 ? [seed, size + 1 - seed] : [size + 1 - seed, seed],
    );
  }

  return order;
}

function placeBySeed(matchups: PostseasonMatchup[], positions: number) {
  const order = standardBracketOrder(positions);
  const placed: (PostseasonMatchup | null)[] = Array(positions).fill(null);

  [...matchups].sort(byBestSeed).forEach((matchup, rank) => {
    placed[order.indexOf(rank + 1)] = matchup;
  });

  return placed;
}

function nextTiming(previous: RoundTiming): RoundTiming {
  const lastWeek =
    previous.scoringPeriods.at(-1) ?? previous.matchupPeriod;

  return {
    roundNumber: previous.roundNumber + 1,
    matchupPeriod: previous.matchupPeriod + 1,
    scoringPeriods: Array.from(
      { length: previous.scoringPeriods.length || 1 },
      (_, offset) => lastWeek + 1 + offset,
    ),
  };
}

function arrangeLane(
  rounds: LaneRound[],
  projectFrom: RoundTiming | null,
): BracketRound[] {
  let positions = 0;
  const placements = rounds.map((round, index) => {
    positions = Math.max(
      nextPowerOfTwo(round.matchups.length),
      index === 0 ? 1 : positions / 2,
    );
    return placeBySeed(round.matchups, positions);
  });
  const last = placements.at(-1);
  const lastTiming = rounds.at(-1)?.timing;
  // Future rounds are only predictable when the latest round fills its
  // bracket; otherwise how teams pair up depends on unknown league rules.
  const projecting =
    projectFrom !== null &&
    last !== undefined &&
    last.length > 1 &&
    last.every((matchup) => matchup !== null);
  // A bye always advances, so its team still moves into the next round even
  // when later rounds cannot be projected.
  const forwardingByes =
    !projecting &&
    last !== undefined &&
    last.length > 1 &&
    last.some((matchup) => matchup?.teams.length === 1);

  const arranged: BracketRound[] = rounds.map((round, index) => ({
    ...round.timing,
    projected: false,
    slots: placements[index].map(
      (matchup): BracketSlot =>
        matchup ? { kind: "matchup", matchup } : { kind: "empty" },
    ),
  }));

  if ((!projecting && !forwardingByes) || !last || !lastTiming) {
    return arranged;
  }

  // A bye team advances as itself, a played matchup as an undecided winner,
  // and an unused position contributes nothing.
  let feeders = last.map((matchup) =>
    matchup === null
      ? undefined
      : matchup.teams.length === 1
        ? matchup.teams[0]
        : null,
  );
  let timing = projectFrom ?? lastTiming;

  while (feeders.length > 1) {
    timing = nextTiming(timing);
    const slots: BracketSlot[] = [];

    for (let index = 0; index < feeders.length; index += 2) {
      const pair = [feeders[index], feeders[index + 1]];
      slots.push(
        pair.every((feeder) => feeder === undefined)
          ? { kind: "empty" }
          : {
              kind: "pending",
              teams: pair
                .map((feeder) => feeder ?? null)
                .sort(
                  (left, right) =>
                    Number(left === null) - Number(right === null),
                ),
            },
      );
    }

    arranged.push({ ...timing, projected: true, slots });

    if (!projecting) {
      break;
    }

    feeders = slots.map(() => null);
  }

  return arranged;
}

export function buildPostseasonBracket(
  snapshot: SeasonImportSnapshot,
  weeklyResults: readonly WeeklyTeamResult[],
  displayNames: readonly FranchiseDisplayName[],
): SeasonPostseasonBracket {
  const seeds = rankPlayoffSeeds(weeklyResults);
  const displayNameByFranchise = new Map(
    displayNames.map(({ franchiseId, displayName }) => [
      franchiseId,
      displayName,
    ]),
  );
  const ownerByFranchise = new Map(
    snapshot.franchises.map(({ id, ownerName }) => [id, ownerName]),
  );
  const teamNameByFranchise = new Map(
    snapshot.seasonFranchiseNames.map(({ franchiseId, name }) => [
      franchiseId,
      name,
    ]),
  );
  const scoreByParticipant = new Map(
    weeklyResults.map(({ matchupId, franchiseId, effectiveScore }) => [
      `${matchupId}:${franchiseId}`,
      effectiveScore,
    ]),
  );
  const periodsByMatchup = new Map<string, number[]>();

  for (const { matchupId, scoringPeriod } of
    snapshot.matchupScoringPeriods ?? []) {
    const periods = periodsByMatchup.get(matchupId) ?? [];
    periods.push(scoringPeriod);
    periodsByMatchup.set(matchupId, periods);
  }

  const matchupsByPeriod = new Map<number, PostseasonMatchup[]>();
  const scoringPeriodsByPeriod = new Map<number, Set<number>>();

  for (const matchup of snapshot.matchups) {
    const { phase } = matchup;
    if (phase === "regular") {
      continue;
    }

    const team = (franchiseId: string): PostseasonTeam => ({
      seed: seeds.get(franchiseId) ?? null,
      displayName: displayNameByFranchise.get(franchiseId) ?? null,
      ownerName: ownerByFranchise.get(franchiseId) ?? null,
      teamName: teamNameByFranchise.get(franchiseId) ?? null,
      effectiveScore:
        scoreByParticipant.get(`${matchup.id}:${franchiseId}`) ?? null,
    });
    const franchiseIds = [matchup.homeFranchiseId, matchup.awayFranchiseId]
      .filter((id): id is string => id !== null);
    const matchups = matchupsByPeriod.get(matchup.week) ?? [];
    matchups.push({
      id: matchup.id,
      phase,
      teams: franchiseIds
        .map(team)
        .sort((left, right) => seedValue(left) - seedValue(right)),
    });
    matchupsByPeriod.set(matchup.week, matchups);

    const scoringPeriods =
      scoringPeriodsByPeriod.get(matchup.week) ?? new Set<number>();
    for (const period of periodsByMatchup.get(matchup.id) ?? []) {
      scoringPeriods.add(period);
    }
    scoringPeriodsByPeriod.set(matchup.week, scoringPeriods);
  }

  const lanes: Record<"playoff" | "consolation", LaneRound[]> = {
    playoff: [],
    consolation: [],
  };
  const eliminated: EliminatedRound[] = [];
  let lastTiming: RoundTiming | null = null;

  [...matchupsByPeriod.keys()]
    .sort((left, right) => left - right)
    .forEach((matchupPeriod, index) => {
      const scoringPeriods = [
        ...scoringPeriodsByPeriod.get(matchupPeriod)!,
      ].sort((left, right) => left - right);
      const timing: RoundTiming = {
        roundNumber: index + 1,
        matchupPeriod,
        scoringPeriods: scoringPeriods.length
          ? scoringPeriods
          : [matchupPeriod],
      };
      const matchups = matchupsByPeriod.get(matchupPeriod)!;

      for (const lane of ["playoff", "consolation"] as const) {
        const laneMatchups = matchups.filter(
          (matchup) => matchup.phase === lane,
        );
        if (laneMatchups.length) {
          lanes[lane].push({ timing, matchups: laneMatchups });
        }
      }

      const eliminatedMatchups = matchups
        .filter(
          (matchup) =>
            matchup.phase === "playoff_eliminated" ||
            matchup.phase === "consolation_eliminated",
        )
        .sort(byBestSeed);
      if (eliminatedMatchups.length) {
        eliminated.push({ ...timing, matchups: eliminatedMatchups });
      }

      lastTiming = timing;
    });

  const arrange = (rounds: LaneRound[]) =>
    arrangeLane(
      rounds,
      rounds.at(-1)?.timing === lastTiming ? lastTiming : null,
    );

  return {
    year: snapshot.season.year,
    playoff: arrange(lanes.playoff),
    consolation: arrange(lanes.consolation),
    eliminated,
  };
}
