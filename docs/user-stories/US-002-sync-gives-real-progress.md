# US-002: One sync turns real progress into the game state

Status: active
Area: sync
Source: the owner's words in the chat, 2026-12-13 (planning of roadmap stage 2)

**Story:** As the owner, I want one command to read my tracked projects and write the game state, so that my level, XP and next steps reflect real work without manual entry.

## Acceptance criteria

- [ ] `sync` writes a game state file that passes the published schema.
- [ ] Each tracked project shows its level, momentum, current roadmap stage, done-when points and one next step.
- [ ] A second `sync` with no new events changes nothing. (added)
- [ ] After days with the PC off, one `sync` catches up on everything missed. (added)
- [ ] A project with no roadmap or task files still syncs, from git alone. (added)

## History

- 2026-12-13 — created as draft while planning stage 2 — approved by user: no
- 2026-12-13 — set to active after the owner's yes ("3 approve all three") — approved by user: yes
