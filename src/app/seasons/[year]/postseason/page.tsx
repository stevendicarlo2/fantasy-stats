import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { SafeOperationalError } from "@/application/errors";
import { getWebRuntime } from "@/server/runtime/web-runtime";

import { DataSyncIndicator } from "../../../data-sync-indicator";
import { SeasonYearSelector } from "../season-year-selector";
import { PostseasonBracket } from "./postseason-bracket";

interface PostseasonPageProps {
  params: Promise<{ year: string }>;
}

async function loadPostseason(year: number) {
  try {
    const runtime = await getWebRuntime();
    const { data, sync } =
      await runtime.seasonDataQueryService.getPostseasonPage(year);
    const { bracket, availableYears } = data;
    return bracket
      ? { status: "ready" as const, bracket, availableYears, sync }
      : { status: "missing" as const };
  } catch (error) {
    return {
      status: "error" as const,
      message:
        error instanceof SafeOperationalError
          ? error.message
          : "The postseason bracket could not be loaded.",
    };
  }
}

export default async function PostseasonPage({ params }: PostseasonPageProps) {
  await connection();
  const year = Number((await params).year);
  if (!Number.isInteger(year)) {
    notFound();
  }

  const page = await loadPostseason(year);
  if (page.status === "missing") {
    notFound();
  }

  return (
    <main className="shell season-shell postseason-shell">
      <Link className="back-link" href={`/seasons/${year}`}>
        &larr; Season {year}
      </Link>
      {page.status === "error" ? (
        <section className="panel">
          <h1>Postseason bracket unavailable</h1>
          <p>{page.message}</p>
        </section>
      ) : (
        <>
          <header className="hero compact season-hero">
            <div>
              <p className="eyebrow">{year} season</p>
              <h1>Postseason bracket</h1>
              <p className="summary">
                Championship and consolation matchups from the imported ESPN
                schedule.
              </p>
            </div>
            <SeasonYearSelector
              availableYears={page.availableYears}
              currentYear={year}
              pathSuffix="/postseason"
            />
          </header>
          <DataSyncIndicator
            key={`${page.sync.revision}:${page.sync.isSyncing}`}
            initialState={page.sync}
            seasonYear={year}
            view="season"
          />
          <PostseasonBracket bracket={page.bracket} />
        </>
      )}
    </main>
  );
}
