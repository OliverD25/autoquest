# Tasks on you: AutoQuest

Updated: 2026-12-14. Kept by the my-tasks skill. `/my-tasks` shows this
list; say "done 2" to close task 2. Secret values never go here, only names.

Next number: 7
Done tasks: [my-tasks-done.md](my-tasks-done.md)

## Open

### 6. Test the AutoQuest chat tools and run the judge once

- **State:** Ready to test
- **Kind:** test · **Added:** 2026-12-14
- **Why:** the three done-when points of roadmap stage 3 'Judge and MCP tools' need one real check in a chat and one real judge run. A session cannot do them: chat tools load only when a chat starts, and Claude Code with no chat window gives no answer when another session starts it.

**Steps**

1. In the Claude desktop app, open the "Code" tab and start a new chat in any project. It must be a new chat: an open chat does not get the new tools.
2. Type: `Use the AutoQuest tools: what should I do for the next 45 minutes?` You should see about three quests from your tracked projects, each with its links.
3. Ask it to track a folder with the AutoQuest tools, then to show the project list. You should see one project more. Then ask it to stop tracking that project. You should see the old count again.
4. Open a PowerShell window and run the judge command for yesterday. The exact command, with your private paths, is in the AutoQuest chat of 2026-12-14 (it is not written here, because this repo is public). It takes up to 5 minutes. You should see `"ok":true`, a recap text and a bonus inside the limit.
5. Tell the AutoQuest chat what you saw, or paste an error.

**Done when:** steps 2, 3 and 4 gave the results above, and the session ticked the three stage points.
