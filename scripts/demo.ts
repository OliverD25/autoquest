import { tierForLevel } from "../src/core/looks.js";
import { runDemo } from "./demo-run.js";

const { home, state, readers } = await runDemo();
console.log(`Demo data folder (temporary): ${home}`);
console.log(`Player: level ${state.player.level}, ${state.player.xp} XP, streak ${state.player.streakDays} days`);

console.log(`XP today ${state.player.xpToday ?? 0}, last 7 days ${state.player.xp7d ?? 0}`);
console.log(`XP per day, last 14 days: ${(state.xpByDay ?? []).map((d) => d.xp).join(" ")}`);

console.log("Groups (areas of life):");
for (const g of state.groups) {
  console.log(`  ${g.name}: level ${g.level}, ${g.xp} XP, grows a ${g.grows}, ${g.projectCount} projects, ${g.openTasks} open tasks`);
}

console.log("Projects, their stage and next step (priority projects first, marked *):");
for (const p of state.projects) {
  const next = p.nextStep ? `${p.nextStep.text} (${p.nextStep.reason})` : "nothing planned";
  const stage = p.currentStage ? `stage "${p.currentStage.name}" ${p.currentStage.pointsMet} of ${p.currentStage.pointsTotal} points` : "no stage";
  console.log(`  ${p.priority ? "* " : ""}${p.name} [${p.group}, ${p.kind}]: level ${p.level}, ${p.xp} XP, ${stage}. Next: ${next}`);
}

const bounties = state.bounties;
console.log(`Bounties (tasks that wait for you): ${bounties?.totals.open ?? 0} open worth ${bounties?.totals.xpOpen ?? 0} XP, ${bounties?.totals.waiting ?? 0} waiting`);
for (const b of [...(bounties?.open ?? []), ...(bounties?.waiting ?? [])]) {
  const marks = [b.key ? "key" : "", b.waiting ? `waiting: ${b.waitText ?? ""}` : "", `rated by ${b.by}`].filter(Boolean).join(", ");
  console.log(`  ${b.projectName} #${b.number} ${b.title}: value ${b.value}, ${b.reward} XP, ${b.minutes} min, ${b.ageDays} days old (${marks})`);
}
console.log("Today's three:");
if (!bounties?.today.picks.length) console.log("  none");
for (const p of bounties?.today.picks ?? []) console.log(`  ${p.slot}: ${p.projectName} #${p.number} ${p.title}, ${p.reward} XP${p.done ? " (done)" : ""}`);

console.log("Bosses (goal plans):");
if (state.bosses.length === 0) console.log("  none");
for (const b of state.bosses) {
  console.log(`  ${b.name} (${b.planId}, ${b.projectId}): ${b.pointsMet} of ${b.pointsTotal} points, ${b.tasksDone} of ${b.tasksTotal} tasks`);
}

console.log("Your own tasks:");
for (const [lane, tasks] of [["now", state.tasks.now], ["next", state.tasks.next], ["done today", state.tasks.doneToday]] as const) {
  console.log(`  ${lane}: ${tasks.length === 0 ? "none" : tasks.map((t) => t.title).join("; ")}`);
}

const character = state.character;
console.log(`Character: ${character?.figure ?? "none"}, level ${character?.level ?? 0}`);
console.log("Habit lines and the item tier each has earned (tier 0 means no item yet):");
for (const line of character?.lines ?? []) {
  console.log(`  ${line.name} (${line.source}): level ${line.level}, item tier ${tierForLevel(line.level)}`);
}

console.log("Shared tools:");
if (!state.tools?.length) console.log("  none");
for (const t of state.tools ?? []) {
  const uses = t.uses.map((u) => `${u.project ?? u.name} (${u.lost ? "proof lost" : u.proven ? "proven" : u.tracked ? "no proof" : "not tracked"})`).join(", ");
  console.log(`  ${t.name} [born in ${t.home}]: level ${t.level}. Used by: ${uses || "nobody yet"}`);
}

console.log("Readers (the sources a sync reads):");
for (const r of readers) console.log(`  ${r.title} [${r.id}]: ${r.on ? "on" : `off (${r.reason ?? "not available"})`}. Needs: ${r.needs}`);
