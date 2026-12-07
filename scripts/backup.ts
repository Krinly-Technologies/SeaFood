/**
 * Manual database backup.
 *
 * The Supabase free plan does not include automatic backups, so this is the
 * documented procedure. Writes a timestamped schema + data pair into ./backups.
 *
 *   npm run db:backup                 # local stack
 *   npm run db:backup -- --linked     # the linked hosted project
 *
 * Restore (destructive — it replaces the target database's contents):
 *   psql "$DATABASE_URL" -f backups/<stamp>-schema.sql
 *   psql "$DATABASE_URL" -f backups/<stamp>-data.sql
 *
 * See README · Backup and restore.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const linked = process.argv.includes("--linked");
const target = linked ? "--linked" : "--local";

const dir = resolve(process.cwd(), "backups");
mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

function dump(label: string, extraArgs: string[]) {
  const file = resolve(dir, `${stamp}-${label}.sql`);
  console.log(`Dumping ${label} -> ${file}`);
  execFileSync(npx, ["supabase", "db", "dump", target, "-f", file, ...extraArgs], {
    stdio: "inherit",
  });
}

dump("schema", []);
dump("data", ["--data-only"]);

console.log(`\nBackup complete: backups/${stamp}-{schema,data}.sql`);
console.log("Store these off-machine. They contain customer data.");
