// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import type { PostseasonTeam } from "@/application/services/postseason-bracket";

import { PostseasonBracket } from "./postseason-bracket";

afterEach(cleanup);

function team(
  seed: number,
  name: string,
  effectiveScore: number | null = null,
): PostseasonTeam {
  return { seed, displayName: name, ownerName: null, teamName: null, effectiveScore };
}

it("shows seeds, carries byes forward, and keeps eliminated games separate", () => {
  render(
    <PostseasonBracket
      bracket={{
        year: 2026,
        playoff: [
          {
            roundNumber: 1,
            matchupPeriod: 15,
            scoringPeriods: [15],
            projected: false,
            slots: [
              { kind: "empty" },
              {
                kind: "matchup",
                matchup: {
                  id: "game-4-5",
                  phase: "playoff",
                  teams: [team(4, "Team D", 89.7), team(5, "Team E", 88.98)],
                },
              },
              {
                kind: "matchup",
                matchup: {
                  id: "game-3-6",
                  phase: "playoff",
                  teams: [team(3, "Team C"), team(6, "Team F")],
                },
              },
              { kind: "empty" },
            ],
          },
          {
            roundNumber: 2,
            matchupPeriod: 16,
            scoringPeriods: [16],
            projected: true,
            slots: [
              { kind: "pending", teams: [team(1, "Team A"), null] },
              { kind: "pending", teams: [team(2, "Team B"), null] },
            ],
          },
          {
            roundNumber: 3,
            matchupPeriod: 17,
            scoringPeriods: [17],
            projected: true,
            slots: [{ kind: "pending", teams: [null, null] }],
          },
        ],
        consolation: [],
        eliminated: [
          {
            roundNumber: 2,
            matchupPeriod: 16,
            scoringPeriods: [16],
            matchups: [
              {
                id: "placement-game",
                phase: "playoff_eliminated",
                teams: [team(3, "Team C", 110), team(5, "Team E", 102)],
              },
            ],
          },
        ],
      }}
    />,
  );

  const championship = within(
    screen.getByRole("region", { name: "Championship bracket" }),
  );
  const firstRound = within(championship.getByRole("region", { name: "Round 1" }));
  expect(firstRound.queryByText("Team A")).toBeNull();
  expect(
    firstRound.getByRole("article", { name: "#4 Team D vs. #5 Team E" }),
  ).toBeTruthy();
  expect(
    within(
      firstRound.getByRole("article", { name: "#3 Team C vs. #6 Team F" }),
    ).getByText("Scheduled"),
  ).toBeTruthy();

  const secondRound = within(
    championship.getByRole("region", { name: "Round 2" }),
  );
  expect(secondRound.getByText("Est. Week 16")).toBeTruthy();
  expect(secondRound.getByRole("article", { name: "#1 Team A vs. TBD" }))
    .toBeTruthy();
  expect(secondRound.getByRole("article", { name: "#2 Team B vs. TBD" }))
    .toBeTruthy();
  expect(secondRound.queryByText(/projected/i)).toBeNull();
  expect(secondRound.queryByRole("link")).toBeNull();
  expect(
    championship.getByRole("region", { name: "Championship" }),
  ).toBeTruthy();

  const eliminated = within(
    screen.getByRole("region", { name: "Eliminated teams" }),
  );
  expect(eliminated.getByText("Does not count")).toBeTruthy();
  expect(
    eliminated
      .getByRole("link", { name: "View rosters: #3 Team C vs. #5 Team E" })
      .getAttribute("href"),
  ).toBe("/seasons/2026/matchups/placement-game");
  expect(screen.getAllByText("Does not count")).toHaveLength(1);
});
