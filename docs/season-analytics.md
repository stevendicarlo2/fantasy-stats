# Season Analytics

Each imported season page includes an interactive regular-season analytics
dashboard that replaces the static standings table.

## Data loading

The server loads and validates the complete regular-season analytics dataset
for the selected season. Each record contains one franchise's weekly:

- Effective fantasy score
- NASCAR Points (NP)
- Adjusted NASCAR Points (ANP)
- Opponent score, NP, and ANP

The dataset is sent to the season-page client component once. Team, week,
metric, perspective, total, rank, table, and chart changes are then calculated
in the browser without additional database requests.

The season header includes a year selector containing every imported season.
Changing the selection navigates directly to that season's overview.

Playoff and consolation weeks are excluded. Manual score adjustments are
already included through the effective-score SQL views.

## Filters, table, and chart

Users filter by people, an inclusive week range, metrics (NP, ANP, fantasy
score), and team or opponent perspective. Filters live only in client state
and reset on reload, season change, or navigation.

One sortable table shows either default standings (everyone, full regular
season, with a cutoff line after the configured number of playoff teams) or
filtered values. A weekly line chart plots the same filtered records; the
table and chart share pure filtering and series-generation functions so they
stay consistent.

## Heat-scale colors

Each metric has its own color scale, shared by team and opponent values, so
equal values always get equal colors:

- Weekly cells scale across every franchise and every regular-season week.
- Totals scale across every franchise's totals for the selected week range.

Hiding people or perspectives never changes either scale.

The application analytics module returns semantic rows, ranks, ranges, and
chart-series identities. React components own interaction and rendering, while
the season-page presentation module owns colors, heat values, dash patterns,
opacity, labels, and number formatting.
