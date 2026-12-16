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

1. Open https://www.notion.so/profile/integrations . You see the page "Developer tools". Stay on the tab "Developer connections" and click the blue button "New connection" (older Notion screens call it "New integration").
2. Give it the name `AutoQuest`, choose your workspace, and choose the type "Internal" (auth type "API token"). Click "Create connection". The rights (capabilities) stay as Notion ticks them (the owner's choice, 2026-12-16: kept for later features; AutoQuest itself only reads).
3. On the page of the new connection, give it access to the desks: open "Access" (or "Content access"), click "Edit access", and tick the Notion desk of each tracked project. Save.
4. On the same page click "Show" next to the secret (it starts with `ntn_`), then "Copy". Do not paste it into the chat.
5. In the AutoQuest chat type `/secrets`.
6. Choose "set", type the name `NOTION_TOKEN`, paste the value, press Enter. The value never appears in the chat.
7. Write "token set" in the AutoQuest chat.

**Done when:** the chat reports that the Notion reader is on and reads the desks.
