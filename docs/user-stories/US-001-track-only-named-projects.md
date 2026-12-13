# US-001: Track only the projects I name

Status: active
Area: tracking
Source: the owner's words in the chat, 2026-12-13 (planning of roadmap stage 2)

**Story:** As the owner, I want AutoQuest to read only the projects I put on the tracked list, so that nothing else on my disk or accounts is ever touched.

## Acceptance criteria

- [ ] `project track` adds a project with its name, folder and jump links; `project list` shows it.
- [ ] `project untrack` removes it; the next sync reads nothing from its folder.
- [ ] A read of any path outside the tracked projects is refused, and a test proves it. (added)
- [ ] The tracked list is stored in the private data folder, never in the repo.

## History

- 2026-12-13 — created as draft while planning stage 2 — approved by user: no
- 2026-12-13 — set to active after the owner's yes ("3 approve all three") — approved by user: yes
