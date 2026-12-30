import Database from "@tauri-apps/plugin-sql";
import { getWindowKind } from "../platform/runtime";
import { runMigrations } from "./migrate";
import { CURRENT_SCHEMA_VERSION, DATABASE_SCHEMA } from "./schema";

type SqlDatabase = Awaited<ReturnType<typeof Database.load>>;

const DATABASE_PATH = "sqlite:quick_note.db";
const SCHEMA_WAIT_ATTEMPTS = 100;
const SCHEMA_WAIT_MS = 100;

let databasePromise: Promise<SqlDatabase> | null = null;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Quick Search and Note Preview have read-only SQL permissions (`sql:default`
 * without `sql:allow-execute`). Only the main window creates the schema and
 * runs migrations. These windows load their SQLite connections in parallel
 * with the main window at startup, so wait until the schema AND migration have
 * finished before allowing reads.
 */
async function waitForDatabaseReady(db: SqlDatabase): Promise<void> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt < SCHEMA_WAIT_ATTEMPTS; attempt += 1) {
    try {
      const tables = await db.select<Array<{ name: string }>>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('notes', 'app_meta')",
      );

      if (tables.length === 2) {
        const meta = await db.select<Array<{ value: string }>>(
          "SELECT value FROM app_meta WHERE key = 'schema_version'",
        );
        const version = Number.parseInt(meta[0]?.value ?? "", 10);

        if (Number.isFinite(version) && version >= CURRENT_SCHEMA_VERSION) {
          return;
        }
      }
    } catch (error) {
      // The database can be briefly busy while the main window migrates it.
      lastError = error;
    }

    await wait(SCHEMA_WAIT_MS);
  }

  throw new Error(
    lastError instanceof Error
      ? `Timed out waiting for the database to be ready: ${lastError.message}`
      : "Timed out waiting for the database schema and migration to be ready",
  );
}

async function initializeDatabase() {
  const db = await Database.load(DATABASE_PATH);

  if (getWindowKind() !== "main") {
    await waitForDatabaseReady(db);
    return db;
  }

  await db.execute("PRAGMA foreign_keys = ON");

  for (const statement of DATABASE_SCHEMA) {
    await db.execute(statement);
  }

  await runMigrations(db);

  return db;
}

export function getDatabase() {
  databasePromise ??= initializeDatabase();
  return databasePromise;
}
