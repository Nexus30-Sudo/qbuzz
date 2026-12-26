# ADR-0011: Shared game engine contract and chance-outcome policy

- Status: Accepted · Date: 2026-12-26

## Context
18 games must reuse one reward/campaign backend (brief; plan §4). Prize allocation must never be decided by client
animation; chance outcomes need a cryptographic RNG and auditable integer weights; exhausted pools must not be silently
re-weighted.

## Decision
- `@qbuzz/game-sdk` defines `GameDefinition` (type, catalogue id, schema version, outcome mode, Zod config schema,
  semantic validation, public view, `assignOutcome` for chance games) and a `GameRegistry`.
- Games never touch wallets, coupons or the database; the engine owns sessions, limits and transactional issuance.
- Chance outcomes: `cryptoRandom` (node:crypto `randomInt`), integer weights (Spin & Win uses basis points summing to
  exactly 10,000 = 100 %); if the drawn prize has no stock, return the declared **no-prize fallback**; never re-roll.
  The draw happens once and is stored; retries return the stored result.
- Odds are disclosed in the public view; prize ids stay server-side.
- `seededRandom` (HMAC-SHA256 DRBG) is for reproducible puzzles/challenges and tests only.

## Consequences
Adding a game is adding a definition plus renderer; the 18-entry catalogue is tracked in code with honest status.
