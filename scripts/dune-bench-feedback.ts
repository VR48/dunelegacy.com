// What the AIs say about the game's interface in Dune Bench, as players' games sent it: the private list behind the leaderboard.
// usage: bun scripts/dune-bench-feedback.ts [--since YYYY-MM-DD] [--json]
// The key is in 1Password (Agent-Operator, "Dune Bench feedback"); metaserver/dune-bench.php knows only its SHA-256.
import { $ } from "bun";

type Row = { category: string; severity: string; intent: string; obstacle: string; suggestion: string; seconds: number; after_game: boolean };
type Game = { suite: string; model: string; effort: string; game: string; outcome: string; started_at: string; version: string; live: boolean; feedback: Row[] };
const since = Bun.argv.includes("--since") ? Bun.argv[Bun.argv.indexOf("--since") + 1]! : "";
const key = (await $`agent-op read ${"op://Agent-Operator/Dune Bench feedback/password"}`.quiet().text()).trim();
const site = process.env.BENCH_SITE ?? "https://dunelegacy.com";
const reply = await fetch(`${site}/metaserver/dune-bench.php?feedback=1`, { headers: { "X-Bench-Key": key }, signal: AbortSignal.timeout(20_000) });
if (!reply.ok) throw new Error(`HTTP ${reply.status}: ${(await reply.text()).slice(0, 200)}`);
const games = ((await reply.json()) as { games: Game[] }).games.filter((game) => game.started_at >= since);
if (Bun.argv.includes("--json")) {
  console.log(JSON.stringify(games, null, 1));
} else {
  const rows = games.flatMap((game) => game.feedback.map((row) => ({ ...row, from: game })));
  const weight = (row: Row) => ["game-changing", "significant", "minor"].indexOf(row.severity);
  const groups = Object.entries(Object.groupBy(rows, (row) => row.category ?? "other")).sort((a, b) => b[1]!.length - a[1]!.length);
  console.log(`${rows.length} remarks from ${games.length} games${since && ` since ${since}`}`);
  for (const [category, list] of groups) {
    console.log(`\n${category} (${list!.length})`);
    for (const row of list!.sort((a, b) => weight(a) - weight(b))) {
      const { model, effort, game, outcome, version, live } = row.from;
      console.log(`- [${row.severity}] ${row.suggestion}\n    ${row.obstacle}\n    ${model} ${effort}, ${game}${live ? " live" : ""}, ${outcome}, minute ${Math.round(row.seconds / 60)}${row.after_game ? " (after the game)" : ""}, Dune City ${version}`);
    }
  }
}
