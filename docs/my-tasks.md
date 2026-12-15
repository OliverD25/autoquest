# Tasks on you: AutoQuest

Updated: 2026-12-15. Kept by the my-tasks skill. `/my-tasks` shows this
list; say "done 2" to close task 2. Secret values never go here, only names.

Next number: 15
Done tasks: [my-tasks-done.md](my-tasks-done.md)

## Open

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
