# US-018: My tasks from all projects are bounties I can see and claim

Status: active
Area: bounties
Source: the owner's words in the chat, 2026-12-15 ("give XP to each task and evaluate each task on how high value it would be ... so I will be more motivated to finish tasks and not forget about them")

**Story:** As the owner, I want every task that waits for me in my tracked projects shown as a rated bounty, so that I see what is worth doing now and do not forget tasks.

## Acceptance criteria

- [ ] Each open task of a tracked project's `docs/my-tasks.md` is one bounty card with its project, value (1 to 5), XP, minutes and reason.
- [ ] A click on a card shows the task's full steps and the project's jump links.
- [ ] A finished task (it appears in the project's done file) pays its bounty once; a dropped task pays nothing.
- [ ] A task open for more than 3 days pays more, up to +50%.
- [ ] A waiting task is shown as locked and is never in "Today's three".
- [ ] "Today's three" shows one quick, one high value and one old task; all three in a day give a bonus.
- [ ] AutoQuest never writes into another project's files.

## History

- 2026-12-15 — created as draft while planning stage 9 — approved by user: no
- 2026-12-15 — set to active after the owner's yes ("Yes to both") — approved by user: yes
