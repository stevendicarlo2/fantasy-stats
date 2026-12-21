import { describe, expect, it, vi } from "vitest";

import type { WeeklyTeamResult } from "@/application/ports/database-provider";
import type { Matchup, SeasonImportSnapshot } from "@/domain/types";

import type { BracketSlot } from "./postseason-bracket";

import { SeasonStatsService } from "./season-stats-service";

describe("SeasonStatsService", () => {
  it("returns null without running derived queries for a missing season", async () => {
    const database = {
      getSeasonImportSnapshot: vi.fn().mockResolvedValue(null),
      listImportedSeasonYears: vi.fn(),
      listFranchiseDisplayNames: vi.fn(),
      listWeeklyTeamResults: vi.fn(),
    };
    const service = new SeasonStatsService(database);

    await expect(service.getSeasonStats(2025)).resolves.toBeNull();
    expect(database.listWeeklyTeamResults).not.toHaveBeenCalled();
  });

  it("combines season metadata with derived scoring results", async () => {
    const database = {
      getSeasonImportSnapshot: vi.fn().mockResolvedValue({
        season: {
          year: 2025,
          teamCount: 12,
          playoffTeamCount: 6,
          regularSeasonStartWeek: 1,
          regularSeasonEndWeek: 14,
          isActive: true,
        },
      }),
      listImportedSeasonYears: vi.fn(),
      listFranchiseDisplayNames: vi.fn(),
      listWeeklyTeamResults: vi.fn().mockResolvedValue([
        {
          matchupId: "11111111-1111-4111-8111-111111111111",
          matchupSide: "home",
          week: 1,
          phase: "regular",
          franchiseId: "22222222-2222-4222-8222-222222222222",
          displayName: "Person One",
          teamName: "Team One",
          ownerName: null,
          effectiveScore: 101,
          nascarPoints: 2,
          headToHeadBonus: 2,
          adjustedNascarPoints: 4,
        },
        {
          matchupId: "11111111-1111-4111-8111-111111111111",
          matchupSide: "away",
          week: 1,
          phase: "regular",
          franchiseId: "33333333-3333-4333-8333-333333333333",
          displayName: "Person Two",
          teamName: "Team Two",
          ownerName: null,
          effectiveScore: 99,
          nascarPoints: 1,
          headToHeadBonus: 0,
          adjustedNascarPoints: 1,
        },
      ]),
    };
    const service = new SeasonStatsService(database);

    await expect(service.getSeasonStats(2025)).resolves.toEqual({
      year: 2025,
      teamCount: 12,
      playoffTeamCount: 6,
      regularSeasonStartWeek: 1,
      regularSeasonEndWeek: 14,
      matchups: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          week: 1,
          phase: "regular",
          home: expect.objectContaining({ matchupSide: "home" }),
          away: expect.objectContaining({ matchupSide: "away" }),
        },
      ],
      analytics: [
        expect.objectContaining({
          franchiseId: "22222222-2222-4222-8222-222222222222",
          opponentFranchiseId:
            "33333333-3333-4333-8333-333333333333",
          week: 1,
          team: { score: 101, np: 2, anp: 4 },
          opponent: { score: 99, np: 1, anp: 1 },
        }),
        expect.objectContaining({
          franchiseId: "33333333-3333-4333-8333-333333333333",
          opponentFranchiseId:
            "22222222-2222-4222-8222-222222222222",
          week: 1,
          team: { score: 99, np: 1, anp: 1 },
          opponent: { score: 101, np: 2, anp: 4 },
        }),
      ],
    });
  });

  it("rejects derived results without a home team", async () => {
    const database = {
      getSeasonImportSnapshot: vi.fn().mockResolvedValue({
        season: {
          year: 2025,
          teamCount: 2,
          playoffTeamCount: 1,
          regularSeasonStartWeek: 1,
          regularSeasonEndWeek: 1,
          isActive: true,
        },
      }),
      listImportedSeasonYears: vi.fn(),
      listFranchiseDisplayNames: vi.fn(),
      listWeeklyTeamResults: vi.fn().mockResolvedValue([
        {
          matchupId: "11111111-1111-4111-8111-111111111111",
          matchupSide: "away",
          week: 1,
          phase: "regular",
        },
      ]),
    };
    const service = new SeasonStatsService(database);

    await expect(service.getSeasonStats(2025)).rejects.toThrow(
      "has inconsistent team results",
    );
  });

  it("excludes postseason results from analytics", async () => {
    const database = {
      getSeasonImportSnapshot: vi.fn().mockResolvedValue({
        season: {
          year: 2025,
          teamCount: 2,
          playoffTeamCount: 1,
          regularSeasonStartWeek: 1,
          regularSeasonEndWeek: 1,
          isActive: true,
        },
      }),
      listImportedSeasonYears: vi.fn(),
      listFranchiseDisplayNames: vi.fn(),
      listWeeklyTeamResults: vi.fn().mockResolvedValue([
        {
          matchupId: "11111111-1111-4111-8111-111111111111",
          matchupSide: "home",
          week: 2,
          phase: "playoff",
          franchiseId: "22222222-2222-4222-8222-222222222222",
          displayName: "Person One",
          teamName: "Team One",
          ownerName: null,
          effectiveScore: 101,
          nascarPoints: 2,
          headToHeadBonus: 2,
          adjustedNascarPoints: 4,
        },
        {
          matchupId: "11111111-1111-4111-8111-111111111111",
          matchupSide: "away",
          week: 2,
          phase: "playoff",
          franchiseId: "33333333-3333-4333-8333-333333333333",
          displayName: "Person Two",
          teamName: "Team Two",
          ownerName: null,
          effectiveScore: 99,
          nascarPoints: 1,
          headToHeadBonus: 0,
          adjustedNascarPoints: 1,
        },
      ]),
    };
    const service = new SeasonStatsService(database);

    await expect(service.getSeasonStats(2025)).resolves.toMatchObject({
      analytics: [],
      matchups: [expect.objectContaining({ phase: "playoff" })],
    });
  });

  it("drops scheduled weeks that have not been played yet", async () => {
    const database = {
      getSeasonImportSnapshot: vi.fn().mockResolvedValue({
        season: {
          year: 2026,
          teamCount: 2,
          playoffTeamCount: 1,
          regularSeasonStartWeek: 1,
          regularSeasonEndWeek: 14,
          isActive: true,
        },
      }),
      listImportedSeasonYears: vi.fn(),
      listFranchiseDisplayNames: vi.fn(),
      listWeeklyTeamResults: vi.fn().mockResolvedValue([
        {
          matchupId: "11111111-1111-4111-8111-111111111111",
          matchupSide: "home",
          week: 1,
          phase: "regular",
          franchiseId: "22222222-2222-4222-8222-222222222222",
          displayName: "Person One",
          teamName: "Team One",
          ownerName: null,
          effectiveScore: 37.42,
          nascarPoints: 2,
          headToHeadBonus: 2,
          adjustedNascarPoints: 4,
        },
        {
          matchupId: "11111111-1111-4111-8111-111111111111",
          matchupSide: "away",
          week: 1,
          phase: "regular",
          franchiseId: "33333333-3333-4333-8333-333333333333",
          displayName: "Person Two",
          teamName: "Team Two",
          ownerName: null,
          effectiveScore: 0,
          nascarPoints: 1,
          headToHeadBonus: 0,
          adjustedNascarPoints: 1,
        },
        {
          matchupId: "44444444-4444-4444-8444-444444444444",
          matchupSide: "home",
          week: 2,
          phase: "regular",
          franchiseId: "22222222-2222-4222-8222-222222222222",
          displayName: "Person One",
          teamName: "Team One",
          ownerName: null,
          effectiveScore: 0,
          nascarPoints: 0,
          headToHeadBonus: 0,
          adjustedNascarPoints: 0,
        },
        {
          matchupId: "44444444-4444-4444-8444-444444444444",
          matchupSide: "away",
          week: 2,
          phase: "regular",
          franchiseId: "33333333-3333-4333-8333-333333333333",
          displayName: "Person Two",
          teamName: "Team Two",
          ownerName: null,
          effectiveScore: 0,
          nascarPoints: 0,
          headToHeadBonus: 0,
          adjustedNascarPoints: 0,
        },
      ]),
    };
    const service = new SeasonStatsService(database);

    const result = await service.getSeasonStats(2026);

    expect(result?.matchups.map((matchup) => matchup.week)).toEqual([1]);
    expect(
      result?.analytics.every((record) => record.week === 1),
    ).toBe(true);
  });

  it("lists imported seasons for overview navigation", async () => {
    const database = {
      getSeasonImportSnapshot: vi.fn(),
      listImportedSeasonYears: vi
        .fn()
        .mockResolvedValue([2025, 2023, 2021]),
      listFranchiseDisplayNames: vi.fn(),
      listWeeklyTeamResults: vi.fn(),
    };
    const service = new SeasonStatsService(database);

    await expect(service.getAvailableSeasonYears()).resolves.toEqual([
      2025, 2023, 2021,
    ]);
  });
});

describe("SeasonStatsService postseason bracket", () => {
  const season = {
    id: "season",
    leagueId: "league",
    year: 2026,
    teamCount: 10,
    playoffTeamCount: 6,
    regularSeasonStartWeek: 1,
    regularSeasonEndWeek: 14,
    isActive: true,
  };
  const franchiseIds = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];

  function createMatchup(
    id: string,
    phase: Matchup["phase"],
    week: number,
    homeFranchiseId: string,
    awayFranchiseId: string | null,
  ): Matchup {
    return {
      id,
      seasonId: season.id,
      phase,
      week,
      homeFranchiseId,
      awayFranchiseId,
    };
  }

  // Seeds follow the franchise list order: a is #1, j is #10.
  function regularSeasonResults(
    anpByFranchise: Record<string, number> = Object.fromEntries(
      franchiseIds.map((id, index) => [id, 100 - index]),
    ),
    pointsByFranchise: Record<string, number> = {},
  ) {
    return franchiseIds.map(
      (franchiseId) =>
        ({
          matchupId: `regular-${franchiseId}`,
          franchiseId,
          phase: "regular",
          effectiveScore: pointsByFranchise[franchiseId] ?? 100,
          adjustedNascarPoints: anpByFranchise[franchiseId],
        }) as WeeklyTeamResult,
    );
  }

  function createDatabase(
    matchups: Matchup[],
    results: WeeklyTeamResult[] = regularSeasonResults(),
    matchupScoringPeriods: SeasonImportSnapshot["matchupScoringPeriods"] = [],
  ) {
    const snapshot: SeasonImportSnapshot = {
      league: { id: season.leagueId, name: "Test league" },
      season,
      franchises: franchiseIds.map((id) => ({
        id,
        leagueId: season.leagueId,
        ownerName: `Owner ${id.toUpperCase()}`,
      })),
      franchiseNames: [],
      seasonFranchiseNames: [{ franchiseId: "a", name: "Season Team A" }],
      matchups,
      matchupScoringPeriods,
      scores: [],
      sourceMappings: [],
    };
    return {
      getSeasonImportSnapshot: vi.fn().mockResolvedValue(snapshot),
      listImportedSeasonYears: vi.fn(),
      listFranchiseDisplayNames: vi.fn().mockResolvedValue([
        { franchiseId: "a", displayName: "Person A" },
      ]),
      listWeeklyTeamResults: vi.fn().mockResolvedValue(results),
    };
  }

  const describeSlot = (slot: BracketSlot) =>
    slot.kind === "empty"
      ? "empty"
      : (slot.kind === "matchup" ? slot.matchup.teams : slot.teams)
          .map((team) => (team ? `#${team.seed}` : "TBD"))
          .join(" v ");

  it("shows byes in their round and prefills them into the next round, laid out like a standard bracket", async () => {
    const database = createDatabase([
      createMatchup("bye-2", "playoff", 15, "b", null),
      createMatchup("game-3-6", "playoff", 15, "f", "c"),
      createMatchup("bye-1", "playoff", 15, "a", null),
      createMatchup("game-4-5", "playoff", 15, "d", "e"),
      createMatchup("game-7-10", "consolation", 15, "g", "j"),
      createMatchup("game-8-9", "consolation", 15, "h", "i"),
    ]);

    const bracket = await new SeasonStatsService(database).getPostseasonBracket(
      2026,
    );

    expect(
      bracket?.playoff.map((round) => [
        round.roundNumber,
        round.projected,
        round.scoringPeriods,
        round.slots.map(describeSlot),
      ]),
    ).toEqual([
      [1, false, [15], ["#1", "#4 v #5", "#3 v #6", "#2"]],
      [2, true, [16], ["#1 v TBD", "#2 v TBD"]],
      [3, true, [17], ["TBD v TBD"]],
    ]);
    expect(bracket?.playoff[1]?.slots[0]).toMatchObject({
      teams: [{ displayName: "Person A", teamName: "Season Team A" }, null],
    });
    expect(
      bracket?.consolation.map((round) => round.slots.map(describeSlot)),
    ).toEqual([["#7 v #10", "#8 v #9"], ["TBD v TBD"]]);
  });

  it("orders imported rounds by best seed even when pairings are not standard", async () => {
    const database = createDatabase([
      createMatchup("bye-1", "playoff", 15, "a", null),
      createMatchup("game-3-5", "playoff", 15, "c", "e"),
      createMatchup("game-4-6", "playoff", 15, "d", "f"),
      createMatchup("bye-2", "playoff", 15, "b", null),
      createMatchup("semi-4-6", "playoff", 16, "f", "d"),
      createMatchup("semi-1-2", "playoff", 16, "a", "b"),
      createMatchup("placement", "playoff_eliminated", 16, "e", "c"),
      createMatchup("rematch", "consolation_eliminated", 16, "j", "h"),
    ]);

    const bracket = await new SeasonStatsService(database).getPostseasonBracket(
      2026,
    );

    expect(bracket?.playoff.map((round) => round.slots.map(describeSlot)))
      .toEqual([
        ["#1", "#4 v #6", "#3 v #5", "#2"],
        ["#1 v #2", "#4 v #6"],
        ["TBD v TBD"],
      ]);
    expect(
      bracket?.eliminated.map((round) => [
        round.roundNumber,
        round.matchups.map((matchup) => matchup.id),
      ]),
    ).toEqual([[2, ["placement", "rematch"]]]);
  });

  it("does not project rounds when the latest round leaves the bracket uneven", async () => {
    const database = createDatabase(
      [
        createMatchup("semi-1", "playoff", 14, "a", "d"),
        createMatchup("semi-2", "playoff", 14, "b", "c"),
        createMatchup("consolation-1", "consolation", 14, "e", "j"),
        createMatchup("consolation-2", "consolation", 14, "f", "i"),
        createMatchup("consolation-3", "consolation", 14, "g", "h"),
      ],
      undefined,
      [
        { matchupId: "semi-1", scoringPeriod: 14 },
        { matchupId: "semi-1", scoringPeriod: 15 },
      ],
    );

    const bracket = await new SeasonStatsService(database).getPostseasonBracket(
      2026,
    );

    expect(bracket?.playoff.at(-1)).toMatchObject({
      projected: true,
      scoringPeriods: [16, 17],
    });
    expect(bracket?.consolation.map((round) => round.slots.map(describeSlot)))
      .toEqual([["#5 v #10", "empty", "#7 v #8", "#6 v #9"]]);
  });

  it("prefills a bye into the next round even when the bracket cannot be projected further", async () => {
    const database = createDatabase([
      createMatchup("bye-1", "playoff", 15, "a", null),
      createMatchup("game-2-3", "playoff", 15, "b", "c"),
      createMatchup("game-4-5", "playoff", 15, "d", "e"),
    ]);

    const bracket = await new SeasonStatsService(database).getPostseasonBracket(
      2026,
    );

    expect(
      bracket?.playoff.map((round) => [
        round.projected,
        round.slots.map(describeSlot),
      ]),
    ).toEqual([
      [false, ["#1", "empty", "#4 v #5", "#2 v #3"]],
      [true, ["#1 v TBD", "TBD v TBD"]],
    ]);
  });

  it("returns an empty bracket for an imported season without a postseason schedule", async () => {
    const database = createDatabase([
      createMatchup("regular", "regular", 14, "a", "b"),
    ]);

    await expect(
      new SeasonStatsService(database).getPostseasonBracket(2026),
    ).resolves.toEqual({
      year: 2026,
      playoff: [],
      consolation: [],
      eliminated: [],
    });
  });
});
