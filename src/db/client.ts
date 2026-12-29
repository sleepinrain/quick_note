import Database from "@tauri-apps/plugin-sql";
import { getWindowKind } from "../platform/runtime";
import { DATABASE_SCHEMA } from "./schema";

type SqlDatabase = Awaited<ReturnType<typeof Database.load>>;

const DATABASE_PATH = "sqlite:quick_note.db";
const SCHEMA_WAIT_ATTEMPTS = 50;
const SCHEMA_WAIT_MS = 100;

let databasePromise: Promise<SqlDatabase> | null = null;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Quick Search and Note Preview have read-only SQL permissions (`sql:default`
 * without `sql:allow-execute`). Only the main window creates the schema. These
 * windows load their SQLite connections in parallel with the main window at
 * startup, so wait for the `notes` table to exist before allowing queries.
 */
async function waitForNotesTable(db: SqlDatabase): Promise<void> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt < SCHEMA_WAIT_ATTEMPTS; attempt += 1) {
    try {
      const rows = await db.select<Array<{ name: string }>>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'notes'",
      );

      if (rows.length > 0) {
        return;
      }
    } catch (error) {
      // The database can be briefly busy while the main window creates tables.
      lastError = error;
    }

    await wait(SCHEMA_WAIT_MS);
  }

  throw new Error(
    lastError instanceof Error
      ? `Timed out waiting for the notes table: ${lastError.message}`
      : "Timed out waiting for the notes table to be created",
  );
}

async function initializeDatabase() {
  const db = await Database.load(DATABASE_PATH);

  if (getWindowKind() !== "main") {
    await waitForNotesTable(db);
    return db;
  }

  await db.execute("PRAGMA foreign_keys = ON");

  for (const statement of DATABASE_SCHEMA) {
    await db.execute(statement);
  }

  return db;
}

export function getDatabase() {
  databasePromise ??= initializeDatabase();
  return databasePromise;
}
