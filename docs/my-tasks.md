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

1. Open a PowerShell window in this repo folder: in File Explorer open the repo folder, click the address bar, type `powershell` and press Enter.
2. Paste this line and press Enter. It starts the ready-made command file in the private `_io` folder next to the repo; it judges yesterday and takes up to 5 minutes:

   ```powershell
   powershell -ExecutionPolicy Bypass -File ..\_io\run-judge.ps1
   ```

3. You should see `"ok":true`, a short recap text, a bonus inside the limit, and the line "Exit code: 0".
4. Tell the AutoQuest chat "judge ok", or paste the error.

**Done when:** the run gave `"ok":true` and the session ticked the stage point.
