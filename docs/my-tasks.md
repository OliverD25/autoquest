# Tasks on you: AutoQuest

Updated: 2026-12-14. Kept by the my-tasks skill. `/my-tasks` shows this
list; say "done 2" to close task 2. Secret values never go here, only names.

Next number: 8
Done tasks: [my-tasks-done.md](my-tasks-done.md)

## Open

### 7. Review the growing city board in the design artifact

- **State:** Ready
- **Kind:** decision · **Added:** 2026-12-14
- **Why:** roadmap stage 4 'Web screen' is planned and built only after you approve how the growing picture looks (your rule "design first").

**Steps**

1. Open the design artifact "AutoQuest Design" (the link is in docs/roadmap.md, under stage 1). Find the board "Cyberpunk terminal: growing world, Neon city (3D, animated)", at the bottom right of the canvas.
2. Look at the three scenes: the life map, the group scene and the project scene. Windows blink, the crane moves and dots drive on the roads.
3. Say in the AutoQuest chat "city approved, plan stage 4", or say what to change.

**Done when:** you approved the board or named the changes.

### 6. Run the judge once from a plain terminal

- **State:** Ready to test
- **Kind:** test · **Added:** 2026-12-14
- **Why:** the last done-when point of roadmap stage 3 'Judge and MCP tools' needs one real judge run. A session cannot do it: Claude Code with no chat window gives no answer when another session starts it. Not urgent; the game works without it.

**Steps**

1. Open a PowerShell window and run the judge command for yesterday. The exact command, with your private paths, is in the AutoQuest chat of 2026-12-14 (it is not written here, because this repo is public). It takes up to 5 minutes. You should see `"ok":true`, a recap text and a bonus inside the limit.
2. Tell the AutoQuest chat what you saw, or paste an error.

**Done when:** the run gave `"ok":true` and the session ticked the stage point.
