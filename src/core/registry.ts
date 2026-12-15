import type { ActionEntry } from "./action.js";
import { appInit } from "./actions/app-init.js";
import { createDescribe } from "./actions/app-describe.js";
import { auditList } from "./actions/audit-list.js";
import { groupAdd } from "./actions/group-add.js";
import { groupList } from "./actions/group-list.js";
import { groupRemove } from "./actions/group-remove.js";
import { groupRename } from "./actions/group-rename.js";
import { groupUpdate } from "./actions/group-update.js";
import { characterChoose } from "./actions/character-choose.js";
import { characterList } from "./actions/character-list.js";
import { characterShow } from "./actions/character-show.js";
import { worldList } from "./actions/world-list.js";
import { stateShow } from "./actions/state-show.js";
import { syncRun } from "./actions/sync-run.js";
import { taskAdd } from "./actions/task-add.js";
import { taskDone } from "./actions/task-done.js";
import { taskDrop } from "./actions/task-drop.js";
import { taskList } from "./actions/task-list.js";
import { taskUpdate } from "./actions/task-update.js";
import { toolAdd } from "./actions/tool-add.js";
import { toolList } from "./actions/tool-list.js";
import { toolRemove } from "./actions/tool-remove.js";
import { toolShow } from "./actions/tool-show.js";
import { toolUpdate } from "./actions/tool-update.js";
import { toolUse } from "./actions/tool-use.js";
import { winLog } from "./actions/win-log.js";
import { judgeApply } from "./actions/judge-apply.js";
import { judgeList } from "./actions/judge-list.js";
import { judgeRun } from "./actions/judge-run.js";
import { judgePrepare } from "./actions/judge-prepare.js";
import { questNext } from "./actions/quest-next.js";
import { projectList } from "./actions/project-list.js";
import { projectTrack } from "./actions/project-track.js";
import { projectUntrack } from "./actions/project-untrack.js";
import { projectUpdate } from "./actions/project-update.js";
import { projectPriority } from "./actions/project-priority.js";
import { bountyList } from "./actions/bounty-list.js";
import { bountyRate } from "./actions/bounty-rate.js";
import { bountyShow } from "./actions/bounty-show.js";
import { bountyToday } from "./actions/bounty-today.js";
// nudge
import { nudgeRun } from "./actions/nudge-run.js";
// end nudge

// Readers
import { readerList } from "./actions/reader-list.js";

export const registry: ActionEntry[] = [
  appInit,
  projectTrack,
  projectUntrack,
  projectList,
  projectUpdate,
  projectPriority,
  groupAdd,
  groupList,
  groupRename,
  groupUpdate,
  groupRemove,
  taskAdd,
  taskList,
  taskUpdate,
  taskDone,
  taskDrop,
  syncRun,
  stateShow,
  questNext,
  bountyList,
  bountyShow,
  bountyRate,
  bountyToday,
  judgePrepare,
  judgeApply,
  judgeList,
  judgeRun,
  worldList,
  characterList,
  characterShow,
  characterChoose,
  toolAdd,
  toolList,
  toolShow,
  toolUpdate,
  toolRemove,
  toolUse,
  winLog,
  auditList,
  // Readers
  readerList,
  // nudge
  nudgeRun,
  // end nudge
  createDescribe(() => registry),
];
