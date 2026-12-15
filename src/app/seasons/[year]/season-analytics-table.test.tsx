// @vitest-environment jsdom

import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  analyticsMetrics,
  createDefaultAnalyticsFilters,
  findAnalyticsValueRange,
  summarizeAnalytics,
  type AnalyticsFilters,
} from "@/application/analytics/season-analytics";

import { analyticsHeatColor } from "./season-analytics-presentation";
import { SeasonAnalyticsTable } from "./season-analytics-table";
import { createAnalyticsTestRecords } from "./season-analytics-test-data";

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "",
    measureText: (text: string) => ({ width: text.length * 8 }),
  } as unknown as CanvasRenderingContext2D);
});

afterEach(cleanup);

describe("SeasonAnalyticsTable", () => {
  it.each(analyticsMetrics)(
    "uses one season-wide %s scale across weeks, filters, and perspectives",
    (metric) => {
      const records = createAnalyticsTestRecords(3, 3).map((record) => {
        const franchiseIndex = Number(
          record.franchiseId.split("-")[1],
        );
        const value =
          record.week === 3
            ? franchiseIndex * 50
            : (franchiseIndex + record.week) * 10;

        return {
          ...record,
          team: { ...record.team, [metric]: value },
          opponent: { ...record.opponent, [metric]: value + 5 },
        };
      });
      const filters: AnalyticsFilters = {
        ...createDefaultAnalyticsFilters(records, 1, 3),
        tableMetric: metric,
      };
      const rows = summarizeAnalytics(records, filters);
      const view = render(
        <SeasonAnalyticsTable
          mode="filtered"
          onModeChange={vi.fn()}
          filters={filters}
          rows={rows}
          heatRows={rows}
          records={records}
          playoffTeamCount={null}
        />,
      );
      const colorFor = (person: string, weekIndex: number) => {
        const row = Array.from(
          view.container.querySelectorAll("tbody tr"),
        ).find(
          (row) =>
            row.querySelector(".sticky-person")?.textContent === person,
        );
        return row?.querySelectorAll<HTMLElement>(
          ".analytics-week-cell",
        )[weekIndex]?.style.backgroundColor;
      };
      const expectedColor = (value: number) => {
        const element = document.createElement("td");
        element.style.backgroundColor = analyticsHeatColor(value, {
          minimum: 0,
          maximum: 105,
        });
        return element.style.backgroundColor;
      };

      expect(colorFor("Person 0", 1)).toBe(expectedColor(20));
      expect(colorFor("Person 1", 0)).toBe(expectedColor(20));
      expect(colorFor("Person 1", 1)).toBe(expectedColor(30));

      const filtered: AnalyticsFilters = {
        ...filters,
        selectedFranchiseIds: ["franchise-0"],
        startWeek: 2,
        endWeek: 2,
      };
      for (const tablePerspective of ["team", "opponent"] as const) {
        const nextFilters = { ...filtered, tablePerspective };
        view.rerender(
          <SeasonAnalyticsTable
            mode="filtered"
            onModeChange={vi.fn()}
            filters={nextFilters}
            rows={summarizeAnalytics(records, nextFilters)}
            heatRows={summarizeAnalytics(records, {
              ...nextFilters,
              selectedFranchiseIds: filters.selectedFranchiseIds,
            })}
            records={records}
            playoffTeamCount={null}
          />,
        );
        expect(colorFor("Person 0", 0)).toBe(
          expectedColor(tablePerspective === "team" ? 20 : 25),
        );
      }
    },
  );

  it.each(analyticsMetrics)(
    "shares the %s total scale across team and opponent columns",
    (metric) => {
      const records = createAnalyticsTestRecords(3, 2).map((record) => ({
        ...record,
        opponent: {
          ...record.opponent,
          [metric]: record.opponent[metric] + 10,
        },
      }));
      const filters: AnalyticsFilters = {
        ...createDefaultAnalyticsFilters(records, 1, 2),
        metrics: [metric],
        perspectives: ["team", "opponent"],
      };
      const heatRows = summarizeAnalytics(records, filters);
      const range = findAnalyticsValueRange(
        heatRows.flatMap((row) => [
          row.totals.team[metric],
          row.totals.opponent[metric],
        ]),
      );
      const view = render(
        <SeasonAnalyticsTable
          mode="filtered"
          onModeChange={vi.fn()}
          filters={filters}
          rows={heatRows}
          heatRows={heatRows}
          records={records}
          playoffTeamCount={null}
        />,
      );
      const assertTotalColors = (
        perspectives: AnalyticsFilters["perspectives"],
      ) => {
        const tableRows = view.container.querySelectorAll("tbody tr");
        heatRows.forEach((row, rowIndex) => {
          const cells = tableRows[rowIndex].querySelectorAll<HTMLElement>(
            "td.sticky-total",
          );
          perspectives.forEach((perspective, columnIndex) => {
            const element = document.createElement("td");
            element.style.backgroundColor = analyticsHeatColor(
              row.totals[perspective][metric],
              range,
            );
            expect(cells[columnIndex].style.backgroundColor).toBe(
              element.style.backgroundColor,
            );
          });
        });
      };

      assertTotalColors(["team", "opponent"]);
      view.rerender(
        <SeasonAnalyticsTable
          mode="filtered"
          onModeChange={vi.fn()}
          filters={{ ...filters, perspectives: ["team"] }}
          rows={heatRows}
          heatRows={heatRows}
          records={records}
          playoffTeamCount={null}
        />,
      );
      assertTotalColors(["team"]);
    },
  );

  it("shows the configured cutoff only for default standings order", () => {
    const records = createAnalyticsTestRecords();
    const filters: AnalyticsFilters = {
      ...createDefaultAnalyticsFilters(records, 1, 2),
      metrics: ["np", "anp"],
      perspectives: ["team", "opponent"],
    };
    const rows = summarizeAnalytics(records, filters);
    const view = render(
      <SeasonAnalyticsTable
        mode="default"
        onModeChange={vi.fn()}
        filters={filters}
        rows={rows}
        heatRows={rows}
        records={records}
        playoffTeamCount={3}
      />,
    );

    expect(view.container.querySelectorAll(".playoff-cutoff")).toHaveLength(
      1,
    );
    expect(
      view.container.querySelector(".playoff-cutoff .sticky-person")
        ?.textContent,
    ).toBe(rows[2].displayName);

    fireEvent.click(
      view.getByRole("button", { name: "Sort by Opp NP" }),
    );
    expect(view.container.querySelectorAll(".playoff-cutoff")).toHaveLength(
      0,
    );

    fireEvent.click(
      view.getByRole("button", { name: /^Sort by ANP$/ }),
    );
    expect(view.container.querySelectorAll(".playoff-cutoff")).toHaveLength(
      1,
    );

    const fallbackFilters: AnalyticsFilters = {
      ...filters,
      perspectives: ["team"],
    };
    const fallbackRows = summarizeAnalytics(
      records,
      fallbackFilters,
    );

    view.rerender(
      <SeasonAnalyticsTable
        mode="filtered"
        onModeChange={vi.fn()}
        filters={fallbackFilters}
        rows={fallbackRows}
        heatRows={fallbackRows}
        records={records}
        playoffTeamCount={3}
      />,
    );
    expect(view.container.querySelectorAll(".playoff-cutoff")).toHaveLength(
      0,
    );
    expect(
      view.container.querySelector(
        ".analytics-table tbody tr:first-child .sticky-person",
      )?.textContent,
    ).toBe(fallbackRows[0].displayName);

    view.rerender(
      <SeasonAnalyticsTable
        mode="default"
        onModeChange={vi.fn()}
        filters={fallbackFilters}
        rows={fallbackRows}
        heatRows={fallbackRows}
        records={records}
        playoffTeamCount={null}
      />,
    );
    expect(view.container.querySelectorAll(".playoff-cutoff")).toHaveLength(
      0,
    );
  });
});
