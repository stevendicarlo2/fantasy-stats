# Matchup Score Adjustments

Manual corrections remain separate from imported ESPN scores. An adjustment
targets one franchise in one matchup and stores:

- An additive score adjustment with at most two decimal places
- A required human-readable reason

The effective score is:

```text
imported ESPN score + manual adjustment
```

Effective scores feed the existing NP and ANP SQL views immediately. A season
refresh updates imported scores without deleting its manual adjustments.

## Web workflow

Adjustments are managed from each season's **Manage score adjustments** page.
Each matchup franchise has at most one adjustment: saving again updates it, and
deleting it restores the current imported ESPN score.

Adjustments may affect weekly score rank, head-to-head results, NP, ANP, and
regular-season qualification standings. Imported ESPN rows are never edited by
this workflow.
