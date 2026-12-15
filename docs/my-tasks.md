# Tasks on you: AutoQuest

Updated: 2026-12-15. Kept by the my-tasks skill. `/my-tasks` shows this
list; say "done 2" to close task 2. Secret values never go here, only names.

Next number: 15
Done tasks: [my-tasks-done.md](my-tasks-done.md)

## Open

### 13. Let the agent delete the old public repo on GitHub (one command)

- **State:** Ready
- **Kind:** command · **Added:** 2026-12-15
- **Why:** You chose "New repo" to remove the readable hidden looks and the Notion ids from GitHub's old commits and pull request pages. On 2026-12-15 you chose "Give me the right": the GitHub login on this PC may not delete a repo yet, so you add that right once. A fresh full backup exists. The release of version 1.0.0 waits for this step.

**Steps**

1. Open a new PowerShell window (Start menu, type "PowerShell", press Enter).
2. Paste this line and press Enter: `gh auth refresh -h github.com -s delete_repo`
3. The window shows a code of 8 characters ("XXXX-XXXX"). Press Enter; your browser opens https://github.com/login/device.
4. Type the code there, click "Continue", then click "Authorize github". You should see "Congratulations, you're all set!".
5. The PowerShell window should show "Authentication complete."
6. Write "right given" in the AutoQuest chat. The agent then deletes `OliverD25/autoquest`, creates it again as a public repo with the cleaned history, and pushes.

The other way, with no new right: open https://github.com/OliverD25/autoquest/settings, scroll to "Danger Zone", click "Delete this repository", follow the prompts, then write "deleted".

**Done when:** the public repo `OliverD25/autoquest` has the cleaned history, and `pnpm check:personal --history` finds nothing in it.

### 14. Put the Notion token into the secret box

- **State:** Ready
- **Kind:** secret · **Added:** 2026-12-15
- **Why:** Roadmap stage 5 'More sources and nudges' has a Notion reader. It gives XP for cards you move to Done on the Notion desks of your tracked projects. It needs a Notion token (a key that lets a program read your Notion pages), and the secret box has none for this chat. Without it the reader stays off, and the stage point "a closed Notion card gives XP" cannot be proved.

**Steps**

1. If you have no Notion token yet: open https://www.notion.so/profile/integrations , click "New integration", give it a name, choose your workspace, type "Internal", and click "Save". On the next page click "Show" next to "Internal Integration Secret" and copy the value.
2. Give the integration access to the desks: on the same page open the tab "Access", click "Edit access", and tick the Notion desk of each tracked project. Click "Save".
3. In the AutoQuest chat type `/secrets`.
4. Choose "set", type the name `NOTION_TOKEN`, paste the value, press Enter. The value never appears in the chat.
5. Write "token set" in the AutoQuest chat.

**Done when:** the chat reports that the Notion reader is on and reads the desks.
