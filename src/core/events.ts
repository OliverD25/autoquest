export type EventKind =
  | "commit"
  | "merge"
  | "stage_point_ticked"
  | "stage_done"
  | "queue_task_done"
  | "owner_task_closed"
  | "task_done"
  | "goal_point_met"
  | "goal_plan_finished"
  | "tool_use_proven"
  | "pr_merged"
  | "card_done"
  | "desk_cleared"
  | "daily_three";

export type GameEvent = {
  /** Stable: the same real-world fact always gives the same id, so a fact is counted once. */
  id: string;
  projectId: string | null;
  kind: EventKind;
  /** ISO time */
  at: string;
  title: string;
  data: Record<string, unknown>;
};
