// Creates the database tables from supabase/schema.sql.
// Run: npm run db:setup   (reads DATABASE_URL from .env.local)
// Safe to run again: it only adds what is missing.

import { readFileSync } from "node:fs";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Put the Supabase connection string in .env.local first.");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
try {
  await sql.unsafe(readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8"));
  const tables = await sql`
    select table_name from information_schema.tables where table_schema = 'public' order by table_name`;
  console.log(`Database ready. Tables: ${tables.map((t) => t.table_name).join(", ")}`);
} catch (err) {
  console.error("Setup failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
