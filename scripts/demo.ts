import { runDemo } from "./demo-run.js";

const { home, state } = await runDemo();
console.log(`Demo data folder (temporary): ${home}`);
console.log(`Player: level ${state.player.level}, ${state.player.xp} XP, streak ${state.player.streakDays} days`);
console.log("Projects and their next step:");
for (const p of state.projects) {
  const next = p.nextStep ? `${p.nextStep.text} (${p.nextStep.reason})` : "nothing planned";
  console.log(`  ${p.name} [${p.group}]: level ${p.level}, ${p.xp} XP. Next: ${next}`);
}
console.log("Shared tools:");
if (!state.tools?.length) console.log("  none");
for (const t of state.tools ?? []) {
  const uses = t.uses.map((u) => `${u.project ?? u.name} (${u.lost ? "proof lost" : u.proven ? "proven" : u.tracked ? "no proof" : "not tracked"})`).join(", ");
  console.log(`  ${t.name} [born in ${t.home}]: level ${t.level}. Used by: ${uses || "nobody yet"}`);
}
console.log("Bosses:");
if (state.bosses.length === 0) console.log("  none");
for (const b of state.bosses) {
  console.log(`  ${b.name} (${b.planId}, ${b.projectId}): ${b.pointsMet} of ${b.pointsTotal} points, ${b.tasksDone} of ${b.tasksTotal} tasks`);
}
