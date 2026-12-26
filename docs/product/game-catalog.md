# Game catalogue

All 18 games from the [plan](master-development-plan.md) §4 stay in scope. Each game is an independent module that
implements the shared [`GameDefinition`](../../packages/game-sdk/src/definition.ts) contract; the platform engine owns
sessions, limits and rewards, so **no game has its own reward or campaign backend**. The machine-readable catalogue is
[`packages/games/src/catalog.ts`](../../packages/games/src/catalog.ts) (a test keeps it at 18 unique entries).

## Common requirements (every game)

| Requirement | How it is met |
| --- | --- |
| Configurable branding and themes | Game renderers read tenant theme tokens (CSS variables) and per-game config (colours, art references, labels). |
| Campaign settings | Schedules, quotas, limits and terms live in the campaign (M04), not the game. |
| Server-validated outcomes | `assignOutcome` (chance) or challenge/transcript validation (skill) runs only on the server; the client animation only reveals. |
| Reward configuration | Prize ids map to reward rules in M07; the game returns a prize id or none. |
| Participation limits | Enforced by the engine before a session is created and again in the completion transaction. |
| Analytics | Engine emits `game_started`, `game_finished`, `outcome_assigned` through the outbox. |
| Mobile responsiveness | Mobile-first renderers; tested at 360–414 px widths. |
| Accessibility | Keyboard and screen-reader alternatives; tap alternative for gestures; no colour-only outcomes; reduced motion. |
| Fraud prevention | Opaque session ids, nonces, expiry, idempotent completion, rate limits, plausibility checks for timing games. |
| Preview mode | Preview sessions use simulated rewards and never touch inventory or analytics. |
| Automated testing | Unit/property tests for rules (as for G01), engine integration tests, E2E per game. |

Chance-based promotional games must be free, disclose odds, offer no cash-out and be switchable off per jurisdiction or
tenant. They need regional promotional-rules review before production launch (RAID R-03).

## Catalogue

Outcome mode: **chance** = server assigns the result (`assigned-chance`); **skill** = server validates a challenge;
**check-in** = repeat-engagement mechanic.

| ID | Game | Release | Mode | Chance-based | Authoritative rule / distinctive tests (plan) | Accessibility alternative | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G01 | Spin & Win | R1 | chance | yes | Server chooses eligible outcome; wheel stops on assigned slice; retry returns same result; test full and exhausted stock | Button to spin; result announced via `accessibleLabel` | **demo-playable** (Sprint 1: QR → session → server outcome with simulated stock → animated wheel; retries replay; exhausted stock lands on the fallback; no real rewards yet) |
| G02 | Scratch & Win | R1 | chance | yes | Outcome assigned once; reveal cannot change prize; accessible reveal and reload | Tap/keyboard "reveal" button | planned |
| G03 | Memory Games | R2 | skill | no | Validate matched card ids and move sequence against seeded board; duplicate moves ignored; timeout | Keyboard grid navigation, announced cards | planned |
| G04 | Mystery Box | R1 | chance | yes | First valid choice finalises outcome; concurrent taps cannot issue multiple prizes | Buttons per box | planned |
| G05 | Quiz Challenge | R2 | skill | no | Answers never sent before submission; server grades; duplicate/late answers; shuffle | Native form controls | planned |
| G06 | Daily Streaks | R2 | check-in | no | One check-in per local day; timezone boundary; missed day; idempotent milestones | Plain button | planned |
| G07 | Symbol Match (slot-style) | R3 | chance | yes | Server generates outcome and symbols consistently; no wager or paid spins; brand/region review | Button; announced symbols | planned (needs approval) |
| G08 | Tap Challenge | R3 | skill | no | Validate event sequence/rate; reject automation | Keyboard alternative | planned |
| G09 | Jigsaw Puzzle | R3 | skill | no | Validate final arrangement; no rewards for malformed/duplicate pieces | Keyboard piece selection | planned |
| G10 | Word Search | R3 | skill | no | Validate coordinates/words; prevent reuse; multilingual layout | Word list with keyboard selection | planned |
| G11 | Treasure Hunt | R3 | skill | no | Signed checkpoints and sequence; expiry; avoid unsafe locations | Text clues | planned |
| G12 | Lucky Envelope | R3 | chance | yes | First selection final; same result on retry; inventory caps | Buttons | planned |
| G13 | Balloon Pop | R3 | chance | yes | Outcome server-side; each permitted pop counted once | Accessible button equivalent | planned |
| G14 | Rock Paper Scissors | R3 | skill | partly | Server commits computer move before evaluating player move; ties; repeated rounds | Buttons | planned |
| G15 | Guess the Product | R3 | skill | no | Server grades; no answer leakage | Text alternative for images | planned |
| G16 | Sliding Puzzle | R3 | skill | no | Generate solvable board; validate legal moves and win state | Keyboard moves | planned |
| G17 | Reaction Challenge | R3 | skill | no | Timed server challenge; reject impossible timing; fair to jitter | Non-timed alternative experience | planned |
| G18 | Tic-Tac-Toe | R3 | skill | no | Validate each move and terminal state; reject moves after completion | Keyboard grid | planned |

## Adding a game (engineering checklist)

1. Add the definition in `packages/games/src/<type>/` implementing `GameDefinition` (config schema, `validateConfig`,
   `publicView`, and `assignOutcome` or skill validation).
2. Property tests for rules; tests for each "distinctive test" in the table above.
3. Register it in `createGameRegistry()` and set its catalogue `status`.
4. Renderer in the customer app (Phase 1+), config editor in the dashboard, E2E test, accessibility check, rollout flag.
No change to the session, reward or campaign modules should be needed — if it is, raise an ADR.
