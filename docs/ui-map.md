# UI map: AutoQuest

Updated: 2026-12-15. Exact labels are in **bold**, copied from the code.
Before telling the user where to click, find the label here. A label that
is missing here: grep the code, then add it here in the same commit.

The screen is read-only. It has no button that writes data. Start it with
`autoquest serve`, then open the address it prints (`http://127.0.0.1:8090`, or the next free port up to 8099). Add `?demo=1` to the
address to see made-up demo data instead of the real game. During
development `pnpm web:dev` serves it on `http://127.0.0.1:8091`.

## Every view: the top bar

- Title: the Skyline logo (three rising blocks) and **autoquest://hud**. The same logo is the browser tab icon.
- Nav links (the address after `#` is the view): **Main** (`#/`),
  **World** (`#/world`), **Bounties** (`#/bounties`), **Session** (`#/session`), **Character**
  (`#/character`). The open one is
  highlighted. When tasks wait for you, **Bounties** carries a small pink count of the open bounties (screen readers hear
  "Bounties, N open").
- Connection mark on the right, one of: **live** (the screen follows the
  data), **reconnecting** (the server cannot be reached; it retries by
  itself), **no data** (no game data yet), **demo data** (`?demo=1`),
  **connecting**.
- When there is no game data the page shows the panel **No game data yet**
  with the hint to run `autoquest sync run`.

## Main (`#/`)

Panels from top to bottom:

- The world panel at the top (about 420 px high): the same 3D world as on
  the World view, see below.
- The player bar: the small figure tile (aria-label **Open the Character view**),
  drawn at the last revealed level. When the character has an upgrade or an item this
  browser has not revealed yet, a small pink mark **new upgrade** sits on the
  tile (aria-label **Open the Character view, new upgrade**). **Level N**, the XP bar with **x / y XP to level N**, **next upgrade: ???**, the
  streak tag **N-day streak**, and the count of groups and projects.
- **Today's three** (under the player bar, only when today has picks): the same header line and tiles as on the Bounties
  screen (see below). A tile opens its card on the Bounties screen (`#/bounties?open=<project>:<number>`).
- **Effects** (left): the player's effects, for example **In the Zone**, and
  one line per **Rusty** project.
- **Groups**: one box per group with its name, **Level N**, project count,
  **Signal** value, and **Idle for N days** when the group is idle.
- **Projects**: the group filter chips, then one card per project.
  - Chips: **All N** and one chip per group, for example **Software 4**.
    Click a chip to show only that group, in the project cards, the
    bosses and the tasks. Click **All N** to clear it.
  - **Priority only** (after the group chips, only when at least one project has the priority mark): shows only the
    priority projects. It lives in the address (`#/?priority=1`), so Back undoes it. Priority projects come first inside
    their group.
  - Card: the badge **L<level>**, the name, **Level N · <group> · N XP**,
    **Grows as: <thing>** (Tower, Tree, Rocket, Castle or Ship), in the world's side card one more line under it:
    **Next extra: ??? at level N** (N is the next extra level above the project's level), **Every extra found** when none is left,
    or **Next extra: ???** in demo mode (`?demo=1`), effect tags (**In the Zone**, **Rusty**), **Signal** with a bar, one
    block per current stage (**Stage**, **Stage points** with **N of M
    done**), **Next step**, and the foot line (**Idle for N days** or
    **Last: <event>**).
  - Jump links on a card, shown only when the link exists: **Roadmap
    board**, **Notion desk**, **Chat**, **Repo**.
  - Marks on a card from the project's my-tasks file: the amber tag **priority** (right of the name) when the project has
    the priority mark; in the foot line **{n} tasks on you** (or **1 task on you**), a link to the Bounties screen
    filtered to that project (`#/bounties?project=<id>`), or the green tag **clean desk** when no task waits there.
- **Bosses** (right): one block per active goal plan: project name, plan
  name, goal, bar, **N of M points**, **N of M tasks**. When there is none:
  **No boss fight is active**.
- **Tasks** (right): sections **Now**, **Next**, **Done today**. A done task
  on a code project shows the same marks: **Proof**, **by word**, **judge**.
- **Log** (right): the latest events with **+N XP**. A win on a code project
  also shows its proof: a chip **Proof** (opens the link) when it has one, the
  mark **by word** with **+0 XP** on a note (a win with no link), and the mark
  **judge** with its XP on a note the judge rewarded.
- **Judge recap · <day>**: the judge's recap and **+N XP bonus**. Shown only
  when a recap exists.

## Main in the Dashboard look (`#/?theme=dashboard`)

The Dashboard look has its own Main: tables and numbers, no 3D world. Every table scrolls sideways on a narrow screen.
From top to bottom:

- A small line: the figure tile (very small; a dot on it means a new upgrade), **Level N** (opens the World), **next upgrade: ???**,
  and the count of groups and projects.
- Five number tiles: **XP today** (with **N-day streak**), **XP 7 days** (with **N XP in all**), **To next level** (with
  **x / y XP to level N**), **Momentum** (the plain average of the groups, **average of the groups**) and **On you**
  (open bounties, with **N waiting**).
- **XP per day, last 14 days**: one bar per day, today last. Pointing at a bar shows **date: N XP**. With no history:
  **No XP history yet**.
- The group filter chips and **Priority only**, as on the card Main.
- **Projects** table: **Project** (name, the badge **priority**, effect badges such as **Rusty**, **Idle for N days**),
  **Group**, **Lvl**, **XP**, **XP 7d**, **Trend** (the last 7 days against the 7 before: a signed percent, **new** or
  **–**), **Momentum**, **Stage** (name and points, **tasks only** or **none**), **On you** (**N tasks on you**, a link to the
  project's bounties; **clean desk**), **Next step** (the reason shows on pointing), **Links** (**Roadmap board**,
  **Notion desk**, **Chat**, **Repo**). Empty: **No project is tracked yet** or **No project matches this filter**.
- **Today's three** table, only when today has picks: **Slot**, **Title** (opens the card on Bounties), **Project**,
  **Minutes**, **Reward XP**, **Done** (**open** or **claimed +N XP**).
- **Groups** table: **Group** (the name is a button that filters; press again to clear), **Lvl**, **XP**, **Momentum**,
  **Idle days**, **Projects**, **Open tasks**.
- **Tasks** table: **Lane** (**Now**, **Next**, **Done today**), **Task**, **Project or group**, **Minutes**, **Due**, **XP**,
  **Proof**.
- **Bosses** table: **Boss** (the goal shows on pointing), **Project**, **Points**, **Tasks**. Empty: **No boss fight is active**.
- **Log** table: **When**, **Project**, **What**, **Proof**, **XP**. Empty: **No events yet**.
- **Effects** table: **Effect**, **Detail**. Empty: **No effects right now**.
- **Judge recap · <day>**, as on the card Main.

## Bounties (`#/bounties`)

Read only: nothing here changes data. Setting a priority, swapping a pick and rating a task happen in the chat or the CLI.

- Top line: **Bounties**, then **{N} open · {M} waiting · {X} XP on the board**.
- Filter toggles on the right (pressed = accent border): **Priority only**, **5 min** (at most 5 minutes), **15 min**
  (at most 15), **30+ min** (30 and more). One minutes filter at a time; pressing it again clears it. With a project filter
  a chip **Project: {name} ×** comes first; pressing it removes that filter. The filters live in the address
  (`#/bounties?priority=1&min=15&project=<id>`), so Back undoes them.
- **Today's three**: header line **{d} of {n} done · all three: +30 XP · {s} swap left** (the bonus part only with three
  picks; **swaps left** when not one). Three tiles: the slot (**Quick · {m} min**, **High value · {m} min**,
  **Old · open {d} days**), the title and the reward (**{n} XP**). A done pick has its title struck through and
  **claimed +{xp} XP**. With no picks: **No task waits for you today.**
- The cards, two columns (one under about 700 px), highest reward first: open cards, then waiting ones. A card shows the
  project name (with the tag **priority**), the reward large on the right, the title, the line
  **Value {v} of 5**, the kind and the minutes (for example **Value 4 of 5 · test · 15 min**) with **open {d} days, +{p}%** when the age bonus applies and **+25% priority** for a
  priority project, five small dots for the value, then **Reason: {reason}**, or the muted **first guess, not rated yet**
  when only the rule has rated it. A key task has an amber frame and the line **Key task · unlocks {what}** (just
  **Key task** when nothing is named).
- A waiting card is grey, shows **locked** in place of the reward and **Waits: {when}** (**another step first** when the
  file names nothing). It still opens.
- An open card (one at a time) adds **Why**, the steps, **Done when:** and the project's jump links (**Roadmap board**,
  **Notion desk**, **Chat**, **Repo**). With no steps: **No steps written yet.**
- When the filters hide every card: **No task matches these filters.** With no open or waiting task at all:
  **No open task right now.**
- **Claimed lately**: up to 10 lines with title, project, **+{xp} XP** (or **claimed**) and the day.
- One tile per project whose my-tasks file has no open task: **{project} · clean desk** and
  **No task waits for you here.**
- With no bounties at all (or a state from before them): **No tasks wait for you in your tracked projects.** and
  **AutoQuest reads docs/my-tasks.md of each tracked project at every sync.**

## Session (`#/session`)

- Hint line: **Nothing to type here. Tell your agent in the chat and it appears on this screen.**
- The group filter chips (**All N**, **Software 4**, ...), same as on Main.
- **Tasks**: sections **Now**, **Next**, **Done today** (with **+N XP**).
- **Next step per project**: per group, one block per project with its next
  step, its stage point count and the same jump links.

## World (`#/world`)

The 3D world fills the screen. The same world also sits at the top of Main.

- Breadcrumb at the top left, each part is a button: **Life map** (everything),
  then the group name (for example **Software**), then the project name.
  The last part is the level you are on. Press Esc to go one level up.
- District label over each group plate: **<GROUP> · LEVEL N**, for example
  **SOFTWARE · LEVEL 9**. Click it, or click the plate, to go to that group.
  A group with no projects has a small plate and the label **<GROUP> · LEVEL N · empty**.
- Label over each project: **<name> L<level>**, for example
  **Demo Shop L17**. Click it, or click the thing, to go to that project.
  With more than 12 projects the project labels are hidden on the life map.
- Side panel at the project level (right side): the project card, the same
  as on Main.
- Moving the map: left drag moves the map (the ground under the pointer stays under it), right drag turns it, the wheel
  zooms toward the pointer. On a touch screen one finger moves, two fingers zoom and turn. A press and release without
  moving (under 5 px) is a click and opens what is under it. A double click on the floor (not on a thing) glides there.
  The view centre cannot leave the plates by more than about a fifth of their size.
- Keys, on the World screen only (not in the world on Main): **W A S D** or the arrow keys move, **Q** and **E** turn
  around the view centre, **Home** goes back to the full view of the level you are on. Esc goes one level up, as above.
- Edge scrolling, on the World screen only: rest the pointer for 0.3 s within 24 px of an edge of the 3D view and the map
  scrolls that way until the pointer leaves the edge. Not over the overview map, a label or another control, and not
  while dragging.
- **Overview map** (bottom right corner, World screen only; hidden on screens under 480 px wide, on Main, and on a phone
  while the project card is open; it moves left of the project card at the project level): each plate as an outline in its
  group colour, things as dots, and a frame for the part of the ground you see. Click or drag on it to move the view there.
- Hint line at the bottom left, World screen only: **Drag to move · right drag to rotate · wheel to zoom · Home for the
  full view**.
- A group whose projects are all idle is drawn dim.
- Marks on top of a thing (no text, not clickable): a project with the priority mark has a beacon, a thin column of light
  in the accent colour that pulses gently (still with reduced motion; a plain thin line in the Minimal look). A project
  whose my-tasks file has no open task has a small green flag.
- What a tower shows (no text on it): one floor per level, lit windows follow
  the stage points met, a pulsing light on the roof means high **Signal**, a
  tower that is completely dark with grey edges is **Rusty** (idle 7 days or
  more), and a turning crane with a dashed next floor means an active boss.

- **Lines of shared tools**: a trace flat on the floor, like a circuit trace, from a small round pad at the base of the thing
  where a tool was born to a pad at the base of each thing with a proven use of it, in the tool's colour. It runs in straight
  pieces with 45° corners around the other things; traces that share a stretch lie side by side. Between two plates it
  crosses the gap as a flat bridge: a wider strip on a thin deck. In the Cyberpunk look it glows and a small light dot
  travels along it (no dot with reduced motion); in the Minimal look it is thin and plain. A use whose proof is lost is a
  grey dashed line on the same kind of route. A use with no proof, or of a project that is not tracked, has no line. Lines
  are not clickable.
- In the side panel at the project level, under **Grows as: <thing>**, up to two more lines: **Tools born here: <name> LVL n, ...**
  and **Uses tools: <name>, ...** (only proven uses). A line with nothing to say is left out.

What the other four things show (no text on them), by the same signals:

- **Tree**: a taller trunk with every level, one more ring of branches every
  4 levels, pink fruit for the stage points met, a slow sway with high
  **Signal**, bare grey branches when **Rusty**, and an amber bud on top while
  a boss is active.
- **Rocket on a launch pad**: one more stage every 4 levels, a higher launch
  tower with every level, lights on the launch tower for the stage points
  met, an amber beacon on the tower, all dark with no beacon when **Rusty**,
  steam at the pad while a boss is active.
- **Castle**: a tent up to level 7, a keep from level 8, one more corner
  tower every 4 levels (up to four), flags on the towers for the stage points
  met, grey with no flags when **Rusty**, and a dashed next tower floor while
  a boss is active.
- **Ship in a dock**: one more container with the level (two layers at most),
  one more bridge deck every 5 levels, coloured containers for the stage
  points met, a slight bob with high **Signal**, grey with no light when
  **Rusty**, and a dock crane with a moving arm while a boss is active.

## Character (`#/character`)

Read-only. Nothing on it changes data. On a phone (about 600 px wide or less)
the figure is on top and the panels are under it.

- Left, the figure on its plate. Caption **Your character** and the figure's
  name in capitals (for example **ENGINEER**), the hint **drag to turn**.
  Drag turns the figure, the wheel zooms a little. It also turns slowly by
  itself, unless reduced motion is on; it stops while you drag.
- **Level**: **LVL n**, the XP bar and **x / y XP**.
- **Upgrades by level**: a row of slots: the last three revealed levels, each
  with **LVL n** and the upgrade name, then the next slot, pink with **???**,
  then three dim slots with **???**. A slot for every fifth level is wider and
  reads **LVL n · BIG**. Under the row: **Next upgrade at level N. Nobody tells
  you what it is. Every fifth level changes the whole figure.** When every
  level that exists is revealed: **You have every upgrade that exists today.
  More will come.**
- The reveal: when the character's level is above what this browser has
  revealed, opening the view plays the missing levels one after another. The
  new part appears on the figure, its slot flips from **???** to its name, and
  a line at the bottom of the figure shows **LVL n · <name>** (pink and larger
  for a big level, which also flashes and turns the figure once). While it
  plays, a small text button **Skip** (bottom right of the figure) jumps to the
  end. Skip changes no game data, only what this browser shows. A reload does
  not play it again. With reduced motion there is no animation: the view shows
  the end at once. A level up that arrives while the view is open plays at
  once.
- **Items from how you work**: one row per line of the character. A line
  with a revealed item shows a small picture of it, the item name, and
  **<Line> · item N** (for example **Build · item 2**). Under it, **next: ???
  at <Line> level N**, or **every item found** when nothing is left. A line
  with no item yet shows a dashed **???** square, the line name and **first
  item at <Line> level 1**. The panel never says how many items exist.
- **Shared tools**: under the items panel, one row per tool you told the chat about: a small picture of its module, its name, **LVL n**
  (with **next look: ???** from level 1 up, while a higher look exists), **born in <project>**, and **used by** with one chip per use:
  **<project> · proven**, **<project> · no proof, no XP**, **<name> · not tracked**, **<project> · proof lost**. A tool with no
  use yet says **nobody yet**. With more than 8 tools the 8 with the highest level are listed, then **+N more**. With no tool:
  **No shared tools yet. Tell the chat about a tool you reuse.** Nothing in the panel is clickable. The same tools stand on the
  figure's plate as small modules: a dark outline at level 0, a solid module with a lit stripe and a lit top at level 1 and up, in
  the tool's own colour. A tool level that this browser has not revealed yet plays like an item: the new look drops in and a
  line shows **<tool name> · LVL n**.
- Hint under the panels: **Nothing to click here. Change the figure in the
  chat: "make my character a Robot". You keep your level and every item.**
- Demo only: `?demo=1&figure=robot&flevel=2` shows another figure or level,
  never above the approved levels 1 to 3. Demo shows no items: every line shows
  a dashed **???** square, its name and **grows with your <name> work**.
  Demo shows three made-up shared tools (**Pocket kit**, **Sign-in module**,
  **Chart widget**) at level 0 or 1, in the panel, on the plate and as lines
  in the World.

## When XP arrives

Shown on every screen, only for an update that arrives while the page is
open. The first state after a page load never animates.

- **Toast** in the bottom right corner for about 6 seconds, one line per
  change, at most 4 lines and then **and N more**. Wording:
  **<project>: +N XP**, **<project> reached level N**, **Stage point met:
  <project>**, **N stage points met: <project>**, **<project> is now
  <effect>** (for example **Rusty**), **<project> is no longer <effect>**,
  **New project: <project>**, **Project removed: <project>**,
  **<project>: a new extra appeared** (when the world shows a hidden extra for the first time; several in a row give one line).
  XP that belongs to a group and to no project shows as **<group>: +N XP**;
  XP with no group (for example a judge bonus) as **+N XP**. A player level
  up shows first as **You reached level N**.
- **+N XP** floats up from the project's thing in the world and fades after
  about 1.5 seconds.
- A level up rebuilds the thing at the new level: it rises into place for
  about 1.2 seconds with a brief glow.
- On Main, the XP bar of the player (**Level N**) grows to its new value.
- With reduced motion on in the system, only the toast shows.
- Demo only: open `/?demo=1&play=1` and the screen replays an XP gain, a
  level up and a stage point every few seconds.

## Theme switch

- Header, between the menu and the status: **Theme** with a list of the looks:
  **Cyberpunk**, **Dashboard** and **Minimal**. Picking one reloads the page with that look.
  The choice is saved in this browser. `?theme=minimal` in the address does the
  same. It is a display setting only and changes no game data.
- On a phone (about 600 px wide or less): the menu is one full-width row of
  three buttons under the brand; the world on Main is about 300 px high; at the
  project level the project card is a sheet at the bottom of the world.

## What a click does

A click only moves around or filters. It never writes game data. Every pane
that goes somewhere is a real link (middle click and "open in new tab" work)
or, for the group tile, a button you can press with Enter or Space. Tab
reaches each one; it gets an accent border on hover and an outline on focus.
On a phone each one is at least 40 px high.

- **World addresses**: `#/world` is the life map, `#/world/group/<id>` zooms
  to a group, `#/world/project/<id>` zooms to a project and shows its card.
  An id that does not exist opens the life map. On the World screen the
  address follows every zoom (breadcrumb, a click in the scene, Esc), so the
  browser Back button goes one level up.
- **Main, project card**: a click anywhere on it opens that project in the
  world. The link chips inside it (**Roadmap board**, **Notion desk**,
  **Chat**, **Repo**) open their own address as before.
- **Main, group tile** (under **Groups**): a click filters the project list to
  that group, like its chip, and zooms the world at the top to that group. A
  second click on the active tile (accent border) shows all again and zooms
  the world back to the life map. Enter or Space does the same.
- **Main, Bosses**: a click on a boss block opens its project in the world.
- **Main, Effects**: a line that names a project (**Rusty: <project>**) opens
  that project. Effects of the player are not links.
- **Main, Log**: an entry that has a project opens it. An entry with no
  project is not a link.
- **Tasks** (Main and Session, all three sections): a task opens its project,
  or its group when it belongs only to a group.
- **Main, player level strip** (**Level N**): opens the life map (`#/world`).
- **Main, small figure tile** (left of the player bar): opens the Character
  view (`#/character`). Enter or Space does the same.
- **Character, Skip** (bottom right of the figure, only while a reveal plays):
  shows the end of the reveal at once.
- Bounties, a card: a click, Enter or Space opens it and adds `&open=<project>:<number>` to the address; Back
  closes it again. A second press closes it. The link buttons inside open their own address.
- Bounties and Main, Today's three tile: opens that card on the Bounties screen and scrolls to it.
- Main, **{n} tasks on you** (project card foot): opens the Bounties screen filtered to that project.
- **Session, Next step per project**: the project block and its name open the
  project in the world. The link chips inside keep their own addresses.
