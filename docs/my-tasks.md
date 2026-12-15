# Tasks on you: AutoQuest

Updated: 2026-12-15. Kept by the my-tasks skill. `/my-tasks` shows this
list; say "done 2" to close task 2. Secret values never go here, only names.

Next number: 15
Done tasks: [my-tasks-done.md](my-tasks-done.md)

## Open

### 13. Delete the old public repo on GitHub, so I can create the clean one

- **State:** Ready
- **Kind:** click · **Added:** 2026-12-15
- **Why:** You chose "New repo" to remove the readable hidden looks from GitHub's old pages. My access to GitHub may not delete a repo or change its settings, so this one step is yours. A full backup is ready, and a cleaned copy of the history was checked: same files, no hidden look in any commit. The new check also found Notion ids in old commits; the same new repo removes them. The release of version 1.0.0 waits for this step too.

**Steps**

1. Open https://github.com/OliverD25/autoquest/settings in the browser where you are signed in to GitHub.
2. Scroll to the bottom of the page, to the red box "Danger Zone".
3. Click "Delete this repository".
4. Click "I want to delete this repository", then "I have read and understand these effects".
5. Type `OliverD25/autoquest` in the field and click "Delete this repository". GitHub may ask for your password or a code.
6. You should land on your repositories list, and https://github.com/OliverD25/autoquest should show "404".
7. Write "deleted" in the AutoQuest chat. I then create the repo again under the same name and push the cleaned history.

**Done when:** https://github.com/OliverD25/autoquest answers "not found" and you told the chat.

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
