# US-016: An idle project sends me one quest

Status: active
Area: nudges
Source: the owner's words in the chat, 2026-12-15 (planning of roadmap stage 5)

**Story:** As the owner, I want one short Telegram message with a quest when a tracked project stands still, so that no project is forgotten.

## Acceptance criteria

- [ ] A tracked project with no progress for 3 days is idle.
- [ ] `nudge run` sends one Telegram message that names the most idle project and one quest for it.
- [ ] At most one message is sent a day, however often the command runs.
- [ ] When nothing is idle, nothing is sent.
- [ ] `nudge run --dry-run` shows the message and sends nothing.

## History

- 2026-12-15 — created as draft while planning stage 5 — approved by user: no
- 2026-12-15 — set to active after the owner's yes ("all approve") — approved by user: yes
