# US-003: Tasks I give in the chat are kept and scored

Status: active
Area: tasks
Source: the owner's words in the chat, 2026-12-13 (planning of roadmap stage 2)

**Story:** As the owner, I want the agent to write down the life and project tasks I mention, so that I see them on the screen and get XP when I finish them.

## Acceptance criteria

- [ ] `task add` stores a task with a tag (life or a tracked project), and optional due date and time estimate.
- [ ] `task done` closes it and its XP shows in the game state after the next sync.
- [ ] `task list` shows open tasks grouped as Now and Next. (added)
- [ ] Tasks are stored in the private data folder, never in the repo.

## History

- 2026-12-13 — created as draft while planning stage 2 — approved by user: no
- 2026-12-13 — set to active after the owner's yes ("3 approve all three") — approved by user: yes
