# ADR-0001: Record architecture decisions

- Status: Accepted · Date: 2026-12-26

## Context
The project will be built over many sessions, partly by AI coding agents. Decisions must survive hand-overs.

## Decision
Record significant decisions as ADRs in this folder (short MADR style: context, decision, consequences, alternatives).
Smaller product/engineering decisions go in the [decision log](../../planning/decision-log.md). An ADR is never edited
after acceptance except to change its status; a new ADR supersedes it.

## Consequences
Reviewers can trace why the code looks the way it does. Every PR that changes a recorded decision adds or supersedes an ADR.
