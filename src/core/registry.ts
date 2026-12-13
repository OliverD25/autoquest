import type { ActionEntry } from "./action.js";
import { groupAdd } from "./actions/group-add.js";
import { groupList } from "./actions/group-list.js";
import { groupRemove } from "./actions/group-remove.js";
import { groupRename } from "./actions/group-rename.js";
import { projectList } from "./actions/project-list.js";
import { projectTrack } from "./actions/project-track.js";
import { projectUntrack } from "./actions/project-untrack.js";
import { projectUpdate } from "./actions/project-update.js";

export const registry: ActionEntry[] = [
  projectTrack,
  projectUntrack,
  projectList,
  projectUpdate,
  groupAdd,
  groupList,
  groupRename,
  groupRemove,
];
