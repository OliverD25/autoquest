# US-004: I ask the chat what to do next and get real quests

Status: active
Area: quests
Source: the owner's words in the chat, 2026-12-14 (planning of roadmap stage 3)

**Story:** As the owner, I want to ask "what should I do for the next 45 minutes?" in any Claude Code chat, so that I get a short list of real next steps from my tracked projects and my own tasks.

## Acceptance criteria

- [ ] `quest next --minutes 45` returns quests taken only from tracked projects and the owner's own tasks.
- [ ] Each quest fits the asked time and carries the jump links of its project.
- [ ] A neglected group or an idle project comes first.
- [ ] The same answer is reachable from the chat through the MCP tool `quest_next`.

## History

- 2026-12-14 — created as draft while planning stage 3 — approved by user: no
- 2026-12-14 — set to active after the owner's yes ("Approve all") — approved by user: yes
