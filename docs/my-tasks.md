# Tasks on you: AutoQuest

Updated: 2026-12-14. Kept by the my-tasks skill. `/my-tasks` shows this
list; say "done 2" to close task 2. Secret values never go here, only names.

Next number: 9
Done tasks: [my-tasks-done.md](my-tasks-done.md)

## Open

### 6. Run the judge once from a plain terminal

- **State:** Ready to test
- **Kind:** test · **Added:** 2026-12-14
- **Why:** the last done-when point of roadmap stage 3 'Judge and MCP tools' needs one real judge run. A session cannot do it: Claude Code with no chat window gives no answer when another session starts it. Not urgent; the game works without it.

**Steps**

1. Open a PowerShell window and run the judge command for yesterday. The exact command, with your private paths, is in the AutoQuest chat of 2026-12-14 (it is not written here, because this repo is public). It takes up to 5 minutes. You should see `"ok":true`, a recap text and a bonus inside the limit.
2. Tell the AutoQuest chat what you saw, or paste an error.

**Done when:** the run gave `"ok":true` and the session ticked the stage point.
