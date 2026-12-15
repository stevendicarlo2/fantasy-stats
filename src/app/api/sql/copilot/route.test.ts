import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/runtime/web-runtime", () => ({
  getWebRuntime: vi.fn(),
}));

import { getWebRuntime } from "@/server/runtime/web-runtime";
import { SafeOperationalError } from "@/application/errors";
import { POST } from "./route";

describe("POST /api/sql/copilot", () => {
  it("rejects cross-origin requests", async () => {
    const response = await POST(
      new Request("http://localhost/api/sql/copilot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://example.com",
        },
        body: JSON.stringify({
          request: "Show data",
          runGeneratedQuery: false,
        }),
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      message: "Cross-origin Copilot requests are not allowed",
    });
  });

  it("requires an application/json request body", async () => {
    const response = await POST(
      new Request("http://localhost/api/sql/copilot", {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
          Origin: "http://localhost",
        },
        body: JSON.stringify({
          request: "Show data",
          runGeneratedQuery: false,
        }),
      }),
    );

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toEqual({
      message: "Copilot requests must use application/json",
    });
  });

  it("preserves safe errors from separately loaded runtime modules", async () => {
    vi.resetModules();
    const { SafeOperationalError: RuntimeError } = await import(
      "@/application/errors"
    );
    const error = new RuntimeError(
      "Copilot did not finish generating the query within 180 seconds",
    );
    expect(error).not.toBeInstanceOf(SafeOperationalError);
    vi.mocked(getWebRuntime).mockResolvedValue({
      sqlQueryAssistantService: {
        generate: vi.fn().mockRejectedValue(error),
      },
    } as unknown as Awaited<ReturnType<typeof getWebRuntime>>);

    const response = await POST(
      new Request("http://localhost/api/sql/copilot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost",
        },
        body: JSON.stringify({
          request: "Show data",
          runGeneratedQuery: false,
        }),
      }),
    );

    expect(JSON.parse((await response.text()).trim())).toEqual({
      type: "error",
      message: error.message,
    });
  });

  it.each([
    new Error("Internal diagnostic must not be exposed"),
    { safeForAudit: true, message: "Untrusted error-shaped value" },
  ])("does not expose unexpected generation errors: %j", async (error) => {
    vi.mocked(getWebRuntime).mockResolvedValue({
      sqlQueryAssistantService: {
        generate: vi.fn().mockRejectedValue(error),
      },
    } as unknown as Awaited<ReturnType<typeof getWebRuntime>>);

    const response = await POST(
      new Request("http://localhost/api/sql/copilot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost",
        },
        body: JSON.stringify({
          request: "Show data",
          runGeneratedQuery: false,
        }),
      }),
    );

    expect(JSON.parse((await response.text()).trim())).toEqual({
      type: "error",
      message: "Copilot query generation failed unexpectedly",
    });
  });

  it("streams generated SQL execution errors to the client", async () => {
    vi.mocked(getWebRuntime).mockResolvedValue({
      sqlQueryAssistantService: {
        generate: vi.fn().mockResolvedValue({
          response: "I generated a waiver query.",
          statement: "SELECT missing_column FROM fantasy_transactions",
          parameters: {},
        }),
      },
      sqlConsoleService: {
        execute: vi
          .fn()
          .mockRejectedValue(
            new Error("no such column: missing_column"),
          ),
      },
    } as unknown as Awaited<ReturnType<typeof getWebRuntime>>);
    const response = await POST(
      new Request("http://localhost/api/sql/copilot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost",
        },
        body: JSON.stringify({
          request: "Show Steven's waiver claims",
          runGeneratedQuery: true,
        }),
      }),
    );
    const events = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));

    expect(events).toContainEqual(
      expect.objectContaining({
        type: "query-running",
      }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "complete",
        state: expect.objectContaining({
          status: "error",
          message: "no such column: missing_column",
        }),
      }),
    );
  });
});
