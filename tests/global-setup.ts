import { Client } from "pg";

/**
 * Fails fast, with a clear message, if the local Supabase stack isn't up —
 * rather than letting every test time out individually against a closed port.
 */
export async function setup() {
  const { readFileSync, existsSync } = await import("node:fs");
  const { resolve } = await import("node:path");

  const envPath = resolve(process.cwd(), ".env.local");
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match && !(match[1] in process.env)) process.env[match[1]] = match[2];
    }
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not set. Run `npm run db:start && npm run env:local` first.",
    );
  }

  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    await client.query("select 1");
  } catch (error) {
    throw new Error(
      "Could not reach the local Postgres database. These are integration tests against " +
        "the real local Supabase stack — run `npm run db:start` (and `npm run db:reset` for a " +
        `clean seed) before \`npm test\`.\n\nUnderlying error: ${(error as Error).message}`,
    );
  } finally {
    await client.end();
  }
}
