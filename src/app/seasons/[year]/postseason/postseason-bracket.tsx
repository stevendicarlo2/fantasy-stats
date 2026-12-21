import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import type {
  BracketRound,
  BracketSlot,
  PostseasonMatchup,
  PostseasonTeam,
  SeasonPostseasonBracket,
} from "@/application/services/postseason-bracket";

const bracketLanes = [
  {
    key: "playoff",
    title: "Championship bracket",
    description: "Playoff matchups for the league title.",
    final: "Championship",
  },
  {
    key: "consolation",
    title: "Consolation bracket",
    description:
      "Matchups for teams that did not qualify for the championship bracket.",
    final: "Consolation final",
  },
] as const;

function teamLabel(team: PostseasonTeam) {
  return team.displayName ?? team.ownerName ?? team.teamName ?? "Unknown person";
}

function describeTeam(team: PostseasonTeam | null) {
  if (!team) {
    return "TBD";
  }

  return team.seed === null
    ? teamLabel(team)
    : `#${team.seed} ${teamLabel(team)}`;
}

function TeamRow({ team }: { team: PostseasonTeam | null }) {
  if (!team) {
    return (
      <div className="bracket-team bracket-team-tbd">
        <span className="bracket-seed" aria-hidden="true" />
        <div>
          <strong>TBD</strong>
        </div>
      </div>
    );
  }

  const label = teamLabel(team);

  return (
    <div className="bracket-team">
      <span className="bracket-seed">
        {team.seed === null ? null : `#${team.seed}`}
      </span>
      <div>
        <strong>{label}</strong>
        {team.teamName && team.teamName !== label ? (
          <small>{team.teamName}</small>
        ) : null}
      </div>
      {team.effectiveScore === null ? (
        <span className="bracket-score" aria-hidden="true">&mdash;</span>
      ) : (
        <span className="bracket-score">{team.effectiveScore.toFixed(2)}</span>
      )}
    </div>
  );
}

function MatchupCard({
  matchup,
  year,
}: {
  matchup: PostseasonMatchup;
  year: number;
}) {
  const eliminated =
    matchup.phase === "playoff_eliminated" ||
    matchup.phase === "consolation_eliminated";
  const isBye = matchup.teams.length === 1;
  const scheduled = matchup.teams[0].effectiveScore === null;
  const matchupLabel = isBye
    ? `${describeTeam(matchup.teams[0])} (bye)`
    : matchup.teams.map(describeTeam).join(" vs. ");

  return (
    <article
      className={`bracket-card${eliminated ? " bracket-card-eliminated" : ""}`}
      aria-label={matchupLabel}
    >
      {eliminated || scheduled || isBye ? (
        <header className="bracket-card-status">
          {eliminated ? (
            <span className="phase bracket-non-counting">Does not count</span>
          ) : null}
          {isBye ? <span className="phase">Bye</span> : null}
          {scheduled ? <span className="phase">Scheduled</span> : null}
        </header>
      ) : null}
      {matchup.teams.map((team, index) => (
        <TeamRow team={team} key={index} />
      ))}
      <footer>
        <Link
          href={`/seasons/${year}/matchups/${matchup.id}`}
          aria-label={`View rosters: ${matchupLabel}`}
        >
          View rosters
        </Link>
        {eliminated ? (
          <span>
            {matchup.phase === "playoff_eliminated"
              ? "Championship"
              : "Consolation"}
          </span>
        ) : null}
      </footer>
    </article>
  );
}

function Slot({ slot, year }: { slot: BracketSlot; year: number }) {
  if (slot.kind === "empty") {
    return <div className="bracket-slot-empty" aria-hidden="true" />;
  }

  if (slot.kind === "matchup") {
    return <MatchupCard matchup={slot.matchup} year={year} />;
  }

  return (
    <article
      className="bracket-card bracket-card-pending"
      aria-label={slot.teams.map(describeTeam).join(" vs. ")}
    >
      {slot.teams.map((team, index) => (
        <TeamRow team={team} key={index} />
      ))}
    </article>
  );
}

function RoundColumn({
  title,
  scoringPeriods,
  projected = false,
  positions,
  children,
}: {
  title: string;
  scoringPeriods: number[];
  projected?: boolean;
  positions?: number;
  children: ReactNode;
}) {
  return (
    <section className="bracket-round" aria-label={title}>
      <header>
        <h3>{title}</h3>
        <span>
          {projected ? "Est. " : ""}
          {scoringPeriods.length === 1 ? "Week" : "Weeks"}{" "}
          {scoringPeriods.join(", ")}
        </span>
      </header>
      <div
        className={`bracket-round-cards${positions ? " positioned" : ""}`}
        style={
          positions
            ? ({ "--bracket-positions": positions } as CSSProperties)
            : undefined
        }
      >
        {children}
      </div>
    </section>
  );
}

function roundTitle(
  round: BracketRound,
  isLast: boolean,
  final: string,
) {
  return isLast && round.slots.length === 1
    ? final
    : `Round ${round.roundNumber}`;
}

export function PostseasonBracket({
  bracket,
}: {
  bracket: SeasonPostseasonBracket;
}) {
  if (
    !bracket.playoff.length &&
    !bracket.consolation.length &&
    !bracket.eliminated.length
  ) {
    return (
      <section className="panel">
        <h2>No postseason matchups yet</h2>
        <p>
          The bracket will appear once a postseason schedule is imported for
          this season.
        </p>
      </section>
    );
  }

  return (
    <div className="postseason-bracket">
      {bracketLanes.map(({ key, title, description, final }) => {
        const rounds = bracket[key];

        return (
          <section
            className="panel bracket-lane"
            data-lane={key}
            aria-labelledby={`bracket-${key}`}
            key={key}
          >
            <header className="bracket-lane-heading">
              <h2 id={`bracket-${key}`}>{title}</h2>
              <p>{description}</p>
              {rounds.length > 1 ? (
                <p className="bracket-scroll-hint">
                  Scroll sideways to see later rounds.
                </p>
              ) : null}
            </header>
            {rounds.length ? (
              <div
                className="bracket-rounds"
                role="group"
                aria-label={`${title} rounds`}
                tabIndex={0}
              >
                {rounds.map((round, index) => (
                  <RoundColumn
                    key={round.matchupPeriod}
                    title={roundTitle(round, index === rounds.length - 1, final)}
                    scoringPeriods={round.scoringPeriods}
                    projected={round.projected}
                    positions={round.slots.length}
                  >
                    {round.slots.map((slot, position) => (
                      <Slot slot={slot} year={bracket.year} key={position} />
                    ))}
                  </RoundColumn>
                ))}
              </div>
            ) : (
              <p className="bracket-empty-round">No matchups in this section</p>
            )}
          </section>
        );
      })}
      <section
        className="panel bracket-lane"
        data-lane="eliminated"
        aria-labelledby="bracket-eliminated"
      >
        <header className="bracket-lane-heading">
          <h2 id="bracket-eliminated">Eliminated teams</h2>
          <p>These games do not count toward either bracket.</p>
        </header>
        {bracket.eliminated.length ? (
          <div className="bracket-rounds">
            {bracket.eliminated.map((round) => (
              <RoundColumn
                key={round.matchupPeriod}
                title={`Round ${round.roundNumber}`}
                scoringPeriods={round.scoringPeriods}
              >
                {round.matchups.map((matchup) => (
                  <MatchupCard
                    matchup={matchup}
                    year={bracket.year}
                    key={matchup.id}
                  />
                ))}
              </RoundColumn>
            ))}
          </div>
        ) : (
          <p className="bracket-empty-round">No matchups in this section</p>
        )}
      </section>
    </div>
  );
}
