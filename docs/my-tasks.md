# Tasks on you: AutoQuest

Updated: 2026-12-14. Kept by the my-tasks skill. `/my-tasks` shows this
list; say "done 2" to close task 2. Secret values never go here, only names.

Next number: 9
Done tasks: [my-tasks-done.md](my-tasks-done.md)

## Open

### 8. Approve the plan of roadmap stage 4 'Web screen'

- **State:** Ready
- **Kind:** decision · **Added:** 2026-12-14
- **Why:** the build of the screen and the 3D growing things starts only after your yes.

**Options**

1. "Approve all": the plan, the three user story drafts (US-007, US-008, US-009) and the Notion desk cards. The build starts.
2. "Approve the plan only": the build starts; the stories stay drafts and no cards are made.
3. Say what to change.

The plan in short: the choice of what grows, a local screen on port 8090 that updates by itself, the two approved Cyberpunk screens from the real state, a 3D scene with three zoom levels, five growing things (tower, tree, rocket, castle, ship), a build animation on new XP, phone width, a second theme. About 48 hours of agent work in 4 pull requests.

**Done when:** you answered in the AutoQuest chat.

### 6. Run the judge once from a plain terminal

- **State:** Ready to test
- **Kind:** test · **Added:** 2026-12-14
- **Why:** the last done-when point of roadmap stage 3 'Judge and MCP tools' needs one real judge run. A session cannot do it: Claude Code with no chat window gives no answer when another session starts it. Not urgent; the game works without it.

**Steps**

1. Open a PowerShell window and run the judge command for yesterday. The exact command, with your private paths, is in the AutoQuest chat of 2026-12-14 (it is not written here, because this repo is public). It takes up to 5 minutes. You should see `"ok":true`, a recap text and a bonus inside the limit.
2. Tell the AutoQuest chat what you saw, or paste an error.

**Done when:** the run gave `"ok":true` and the session ticked the stage point.
