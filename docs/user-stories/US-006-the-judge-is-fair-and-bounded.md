# US-006: The judge scores a day fairly and inside fixed limits

Status: active
Area: judge
Source: the owner's words in the chat, 2026-12-14 (planning of roadmap stage 3)

**Story:** As the owner, I want a Claude Code run to name my quests, write a recap of the day and reward real progress, so that the game feels alive but XP stays honest.

## Acceptance criteria

- [ ] Fixed rules in code give the base XP; the judge cannot change it, except to set a "farming" event to 0.
- [ ] The judge's bonus for a day is never more than 25% of that day's rule XP; a larger one is refused.
- [ ] Judging the same day twice changes nothing.
- [ ] `judge run --day` works with no person present, on the owner's Claude Code subscription, and only when asked.
- [ ] Every judge change is written to the change log with its reason.

## History

- 2026-12-14 — created as draft while planning stage 3 — approved by user: no
- 2026-12-14 — set to active after the owner's yes ("Approve all") — approved by user: yes
