# ESPN Fantasy Source Adapter

The ESPN adapter implements the application-owned core, roster, and
transaction fantasy-source interfaces. It retrieves private league data,
validates the undocumented responses, and returns canonical snapshots.

## Endpoints

For 2018 and later:

```text
/apis/v3/games/ffl/seasons/{year}/segments/0/leagues/{leagueId}
```

For 2017 and earlier:

```text
/apis/v3/games/ffl/leagueHistory/{leagueId}?seasonId={year}
```

Legacy responses are arrays containing one league object. The adapter requests
settings, teams, matchups, matchup scores, and scoreboard views.

For 2018 and later, weekly roster snapshots use `mRoster` for each scoring
period. `mDraftDetail` supplies draft results and `mTransactions2` supplies
completed roster changes and failed waiver claims. The 2017 legacy endpoint
does not expose reliable historical weekly rosters or structured transactions,
so roster, transaction, and draft imports explicitly report unavailable.

## Authentication

Private-league requests send `espn_s2` and `SWID` cookies from validated
server-only environment configuration. Cookies are never returned from the
adapter, sent to browser code, or written to diagnostics.

## Canonical identity

Provider mappings use league-scoped external IDs:

- League: `{leagueId}`
- Season: `{leagueId}:{year}`
- Franchise: `{leagueId}:{teamId}`
- Matchup: `{leagueId}:{year}:{matchupId}`
- Player: ESPN's global numeric athlete ID
- Team defense player: `team-defense:{proTeamId}`
- NFL team: ESPN's numeric `proTeamId`

Live verification across 2017–2025 confirmed that ESPN team IDs remain stable
for continuing franchises, including the league's expansion from 10 to 14
teams. Existing canonical mappings are reused; new provider entities receive
application UUIDs.

## Playoff interpretation

ESPN-generated playoff seeds are ignored.

Regular-season ANP standings determine the league's actual qualification and
seeding. The actual postseason schedule in ESPN is authoritative because it is
manually curated and may reflect opponent selection rather than a standard
seed-based bracket.

ESPN's matchup `playoffTierType` classifies postseason records:

- `WINNERS_BRACKET` maps to `playoff`
- `WINNERS_CONSOLATION_LADDER` maps to `consolation`
- `LOSERS_CONSOLATION_LADDER` maps to `consolation`

Postseason records may omit an away team to represent a bye.

## Validation and failures

The adapter rejects:

- Authentication failures
- Non-success HTTP responses
- Non-JSON responses
- Unexpected modern or legacy payload shapes
- Mismatched league or season IDs
- Unknown team references
- Unrecognized postseason bracket tiers
- Canonically inconsistent season snapshots

Successful raw ESPN payloads are discarded. When payload validation fails, the
adapter writes only a redacted structural diagnostic containing validation
paths, top-level keys, and record counts under the gitignored
`.diagnostics/espn/` directory. It does not write team names, owner names,
scores, cookies, or raw payload content.

Weekly roster mapping treats `statSourceId = 0` as actual points,
`statSourceId = 1` as projected points, and `statSplitTypeId = 1` as the
weekly split. Missing projections remain `null`. Weekly snapshots are the
authority for fantasy ownership; player NFL-team and position observations are
collapsed into season-scoped ranges and split across observation gaps.

Transaction mapping includes executed free-agent moves, waivers, trades, and
ownership-changing administrative actions, plus failed waiver attempts.
Pending or canceled waivers, incomplete trade negotiation records, and
slot-only lineup activity are excluded. Linked trade workflow records collapse
to one canonical executed trade.

ESPN nightly roster processing may return a transaction with
`scoringPeriodId = 0`. The adapter uses the scoring period requested from the
transactions endpoint as the effective period while retaining internally that
the source value was inferred. A zero-period transaction returned for multiple
requested periods is rejected as ambiguous.

Historical trade workflow records are not shape-consistent: accepted trades
may omit `status`, and declined-trade items may contain a null action type.
Boundary validation accepts those nullable fields because they are not needed
for those workflow records. Any item included in a persisted transaction must
still map to a recognized add, drop, or trade action.

ESPN player ID `100001` is a no-player sentinel used to pad some asymmetric
historical transaction records. It is excluded from player-catalog lookup and
canonical transaction items; real player items in the same trade are retained.

## Verification

Synthetic tests cover modern and legacy responses, canonical mapping,
postseason byes, authentication rejection, and diagnostic redaction.

The opt-in live smoke test runs when the four ESPN environment values are
available to the test process. It maps every season from the configured
earliest year through 2025 without storing raw or canonical private data.
