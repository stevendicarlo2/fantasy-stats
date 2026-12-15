# Read-Only SQL Console

The web application exposes an advanced SQL console at `/sql` for ad hoc
inspection of imported and derived fantasy data.

The console uses the application-owned database provider. Browser code never
connects directly to local libSQL or Turso.

## Copilot query generation

The console can send a natural-language data question to the GitHub Copilot
CLI installed on the same machine as the Next.js server. **Generate query**
fills the SQL and parameter editors for review. **Generate & run** also sends
the generated query through the existing read-only console service and
database transaction.

Generation starts a fresh non-interactive `copilot` process with a fixed schema
and scoring rules in its prompt. Unless the user requests other seasons, the
prompt restricts results to season_year 2019 or later, and it always excludes
scores from franchises already eliminated from the postseason (matchups.phase
`playoff_eliminated` or `consolation_eliminated`; see docs/playoffs.md).
Postseason itself covers the playoff, consolation, and bye weeks. The process
receives read-only access to the
repository and is directed to the SQL console, storage, analytics, playoff,
libSQL persistence, scoring-view, and migration documentation before writing
the query. Custom instructions, built-in MCP servers, temporary directory
access, file writes, shell commands, web access, and subagents are disabled.
Session-history syncing is disabled with `--sync-session=off`; generation
does not enable incoming remote control. The subprocess also receives only the
operating-system, user-profile,
certificate, and Copilot configuration variables needed to start; application
credentials such as Turso and ESPN environment variables are not inherited.
Generation requests require same-origin JSON posts. Leaving the page aborts the
browser stream and terminates the Copilot subprocess before a generated query
can be executed.
The browser keeps the submitted question visible as read-only text while
generation is running. It streams sanitized progress messages for Copilot
assistant updates, repository file reads, and migration discovery without
exposing file contents or absolute local paths. Copilot's conversational
explanation is streamed separately as it arrives. When generation finishes,
the question editor is restored, the progress history and final explanation
remain visible, and the generated SQL and parameters are loaded into their
existing editors. **Generate & run** continues to execute the validated query
and display its result table.

Generated statements and manually submitted queries are formatted with the
SQLite dialect before they are loaded into the editor or executed. Keywords
are uppercased and clauses, selected columns, joins, and conditions are split
across indented lines for readability.

The CLI uses JSONL streaming events internally. Its final model response is a
strict JSON object containing a user-facing explanation, SQL statement, and
parameter object; provider events and the machine-readable JSON are parsed at
the server adapter boundary and are not displayed in the browser. The process
is limited to 180 seconds and 2 MiB of JSONL protocol output. The final
machine-readable response is still schema-validated, and malformed output is
reported as an error.

This feature is local-only. The `copilot` executable must be available on the
server process's `PATH` and authenticated for the local user. A remotely hosted
Next.js server cannot invoke a Copilot CLI installation on a user's computer.
The page runs `copilot --version` once per server runtime before displaying the
query-generation form. This verifies that the executable can start; login and
service availability errors are still reported when generation is attempted.
Safe operational errors remain recognizable across Next.js server bundles,
so cached runtime failures retain their user-facing messages. Unexpected
generation failures still receive a generic message rather than exposing
internal diagnostics.

The Copilot request and SQL editor use separate forms, so generating a query
does not require the existing SQL statement or parameter fields to be valid.

## Supported queries

The console accepts one statement beginning with:

- `SELECT`
- `WITH`
- `EXPLAIN`

The validator rejects these mutation and database-management keywords:

- `ALTER`
- `ANALYZE`
- `ATTACH`
- `BEGIN`
- `COMMIT`
- `CREATE`
- `DELETE`
- `DETACH`
- `DROP`
- `INSERT`
- `PRAGMA`
- `REINDEX`
- `RELEASE`
- `ROLLBACK`
- `SAVEPOINT`
- `UPDATE`
- `VACUUM`

Generated queries must avoid those keywords. Multiple statements are also
rejected. Keywords inside quoted values, quoted identifiers, and comments do
not count.

SQLite scalar functions remain available. In particular,
`REPLACE(value, pattern, replacement)` is allowed for formatting query output,
while mutating uses of `REPLACE` are rejected.

Query parameters use `$name` placeholders. Enter parameter values as a JSON
object keyed by name (without the `$`):

```sql
SELECT *
FROM regular_season_anp_standings
WHERE season_year = $year;
```

```json
{ "year": 2017 }
```

Parameter names may contain only letters, numbers, and underscores, and must
not start with a number. Parameters may contain strings, finite numbers, and
`null`. The console accepts at most 50 parameters and displays at most the
first 500 result rows.

Submitting a query immediately replaces any previous result or error in the
results panel. Copilot requests show **Generating...** while the query is being
created, then **Running query...** once a generated query begins execution.
Manual submissions show **Running query...** immediately. Database syntax and
execution failures are returned in the results panel so the statement can be
corrected directly.

## Starter queries

The page includes editable examples for:

- Imported seasons
- Regular-season ANP standings
- Weekly effective scores, NP, head-to-head bonuses, and ANP
- Manual matchup score adjustments

The console is intentionally read-only. Imports, refreshes, and matchup
adjustments must continue to use their validated application workflows.
