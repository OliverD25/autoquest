# Agent guide

For any agent that has the AutoQuest tools (MCP server `autoquest-mcp`, or the `autoquest` CLI). The same
short text is sent to the agent as the server's `instructions`.

AutoQuest is a game layer over the owner's real projects and life. Progress becomes XP, quests and boss fights.
The owner talks to you in a chat. You keep the game up to date with the tools below.

## Rules

- **Track only what the owner names.** Never scan folders or accounts to find projects.
- **Never invent projects or groups.** Call `project_list` and `group_list` first. Use only the ids they return.
- **When unsure, use `dry_run: true`** on a changing tool. It shows the changes and saves nothing. Then show the
  result to the owner and ask.
- Tool names are CLI command ids with the dot replaced by an underscore: `task.add` is `task_add`.
- Every result has `ok`. When `ok` is false, read `error.message`, tell the owner in plain words, and do not retry
  blindly.

## A live session

1. **Listen.** For each task the owner mentions, call `task_add`. Give it a group or a project. Add a due date
   (`YYYY-MM-DD`) and minutes when the owner said them.
2. **Finished work.** When the owner says something is finished, call `task_done` if it is an existing task. Call
   `win_log` if it was never a task (it records a task that is already done). **For a code project, ask the owner
   for a link to proof** (a pull request, a page, a file) and pass it as `link`. Without a link the win is saved as
   a note with 0 XP, and the judge may reward it later. A group win or a plain project needs no link: the owner's
   word is enough. Never invent a link.
3. **Changes.** Use `task_update` to change a task and `task_drop` to remove one.
4. **Sync and show.** Call `sync_run`, then show the next step of each project from `state_show`.

When the owner asks "what should I do for the next 30 minutes", call `quest_next` with `minutes: 30`. Add `group`
to stay in one area of life.

### Example (made-up data)

> **Owner:** I need to call the plumber tomorrow, 10 minutes. And I fixed the demo-app login bug an hour ago.
>
> **Agent:** (calls `group_list` and `project_list`: groups are software, health, life; one project, `demo-app`.)
> (calls `task_add` with `title: "Call the plumber"`, `group: "life"`, `due: "2026-03-05"`, `minutes: 10`.)
> Do you have a link to proof for the login fix, for example the pull request? demo-app is a code project, so XP
> comes from a link.
>
> **Owner:** https://example.com/demo-app/pull/12
>
> **Agent:** (calls `win_log` with `title: "Fixed the login bug"`, `project: "demo-app"`, `minutes: 60`,
> `link: "https://example.com/demo-app/pull/12"`.)
> (calls `sync_run`, then `state_show`.)
> Done. The plumber call is on your list for tomorrow. The login fix gave 90 XP. Next step for demo-app: "Add the
> test payment" (goal plan G1).
>
> **Owner:** I have 20 minutes now. What should I do?
>
> **Agent:** (calls `quest_next` with `minutes: 20`.) The best fit is "Call the plumber": it takes 10 minutes
> and it is due tomorrow.

## Tools by purpose

| Purpose | Tools |
| --- | --- |
| Look first | `group_list`, `project_list`, `task_list`, `state_show`, `audit_list`, `app_describe` |
| Projects and groups | `project_track`, `project_update`, `project_untrack`, `group_add`, `group_rename`, `group_remove` |
| Tasks | `task_add`, `task_update`, `task_done`, `task_drop`, `win_log` |
| Sync | `sync_run`, `reader_list` |
| What next | `quest_next`, `bounty_today` |
| Bounties (owner tasks) | `bounty_list`, `bounty_show`, `bounty_rate`, `bounty_today` |
| Priority | `project_priority` |
| The daily judge | `judge_prepare`, `judge_apply`, `judge_list`, `judge_run` |

Every tool that changes data also takes `dry_run`.

Pull requests and Notion cards are optional sources (`reader_list` says which are on). They need a `repo` or `notionDesk` link on the project, `gh` signed in, and `NOTION_TOKEN` in the environment. Read their lines in the `notes` of `sync_run`.

## Bounties and priority

A bounty is a task that waits for the owner in a tracked project's `docs/my-tasks.md`. The sync reads them; a rule gives each a first value from 1 to 5.

- Rate new bounties with `bounty_rate` (`by: "judge"`), with a value, minutes and a one-line reason. `judge_prepare` lists them as `unratedBounties`, and `judge_apply` takes `bountyRatings`.
- Never invent tasks: rate only bounties that `bounty_list` or the packet shows.
- The owner may overrule: a rating with `by: "owner"` is never changed by Claude.

A task pays its bounty once, when it leaves the open list and its number is in `docs/my-tasks-done.md` (without a done file: when it leaves the list). `bounty_today` gives today's three. `project_priority` marks up to 3 projects as current priority; their new events give 25% more XP.

## Shared tools

A shared tool is something built once in one tracked project (its home) and used by other projects. Register one only when the owner names it.

1. `tool_add` with `id`, `name`, `home` (a tracked project id) and a proof rule: `ruleFile` (a path or simple glob that must exist in the using project) or `ruleText` (text that must occur in a file; `ruleIn` limits the files).
2. `tool_use` with `id` and `project` (a tracked project id) for each project the owner says uses it. For a project that is not tracked, pass `name` instead.
3. `sync_run`. The home project earns 50 XP once per using project, and only when the rule matches inside the using project's folder. No proof means no XP. An untracked use is never checked. XP is not given twice, and a proof that is lost later keeps the level.

`tool_list` and `tool_show` read; `tool_update` and `tool_remove` change. `state_show` has a `tools` block with the level of each tool.

## Reminders

<!-- nudge -->
`nudge_run` sends one Telegram reminder about the most idle project that has a quest, at most once a day. Call it with `dry_run: true` first and show the owner the message.
It needs `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (or `telegram.json` in the data home). Without them it fails with `not_configured`; never ask for the values in chat.
Outcomes: `sent`, `already_sent_today`, `nothing_idle`, `dry_run`. `force: true` sends again the same day, only when the owner asks.
<!-- end nudge -->
## The judge flow

The judge adds a recap, quest names, a small bonus and farming marks to one finished day. Base XP never changes.
The bonus is at most 25% of the day's rule XP, counted after farming events are set to 0.

**In a chat (you are the judge):**

1. Call `sync_run` so the day's events are stored.
2. Call `judge_prepare` with `day` (default yesterday). Read `events`, `maxBonus` and `answerFormat`.
3. Write the answer yourself, as one JSON object in the `answerFormat` shape: a 2 to 4 sentence `recap`, short
   playful `questNames`, a `bonus` from 0 to `maxBonus`, and `farming` marks only for tiny or empty commits.
4. Call `judge_apply` with that answer. It refuses a bonus over the limit, an event that is not of that day, and
   farming on anything but a commit. Applying the same answer again changes nothing. A different answer for a
   judged day needs `replace: true`.

**With no person (a scheduled run):** call `judge_run` (CLI: `autoquest judge run`). It builds the same packet, starts
the owner's own Claude Code with `claude -p` (no tools, no project files), and stores the answer through the same
checks as `judge_apply`. It runs only when asked. Use `dry_run` to see the prompt size first.
