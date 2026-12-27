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

## Amendment — 27 Dec 2026: three chance games on one flow (QB-114, D-037, D-038)

- G02 Scratch & Win and G04 Mystery Box are definitions like G01: integer odds totalling 10,000 basis points, one
  `cryptoRandom` draw, the declared no-prize fallback when the drawn prize is out of stock, never a re-roll. The shared
  checks (unique ids, odds total, no-prize fallback, a winnable prize) live in `validateChanceSlots`.
- `AssignedOutcome.display` is game-neutral: `{ resultId, resultIndex, drawnResultId }`. In the database,
  `game_outcomes.slice_id`, `slice_index` and `drawn_slice_id` keep their names and hold the result for every game.
- A game where the customer picks something declares `choiceCount(config)`. The pick is stored in
  `game_outcomes.choice` (0–7) and never passed to `assignOutcome`, so it cannot change the result. The first valid
  call decides; later calls, whatever they pick, get the stored outcome.
- One public route finishes every chance game: `POST /v1/public/q/{code}/sessions/{sessionId}/complete` with `{}` or
  `{ "choice": n }`. Mystery Box needs a choice on offer (422 `choice_required`, `choice_out_of_range`); other games
  refuse one (422 `choice_not_allowed`).
- Campaign contracts are unions by `gameType`, with settings under the game's name. Play looks the definition up in the
  registry by `game_type` and `game_schema_version`, so a saved campaign keeps the rules it was checked against.

