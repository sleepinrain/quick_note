import type Database from "@tauri-apps/plugin-sql";
import { deriveTitle } from "../markdown/deriveTitle";
import { migrateLegacyContent } from "../markdown/legacyMigration";
import { CURRENT_SCHEMA_VERSION } from "./schema";

type SqlDatabase = Awaited<ReturnType<typeof Database.load>>;

const SCHEMA_VERSION_KEY = "schema_version";

async function readSchemaVersion(db: SqlDatabase): Promise<number> {
  try {
    const rows = await db.select<Array<{ value: string }>>(
      "SELECT value FROM app_meta WHERE key = $1",
      [SCHEMA_VERSION_KEY],
    );
    const version = Number.parseInt(rows[0]?.value ?? "", 10);

    return Number.isFinite(version) ? version : 0;
  } catch (error) {
    console.error("Failed to read schema version", error);
    return 0;
  }
}

async function writeSchemaVersion(
  db: SqlDatabase,
  version: number,
): Promise<void> {
  await db.execute(
    `
    INSERT INTO app_meta (key, value)
    VALUES ($1, $2)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `,
    [SCHEMA_VERSION_KEY, String(version)],
  );
}

/**
 * v2: Quick Note moved from "separate title + plain text" to "Markdown content
 * only". Move each old title into a leading H1 and derive the cached title
 * column from the new Markdown content. Tags (note_tags) are untouched.
 * The migration is idempotent and only bumps the version after it succeeds.
 */
async function migrateToV2(db: SqlDatabase): Promise<void> {
  const rows = await db.select<
    Array<{ id: string; title: string; content: string }>
  >("SELECT id, title, content FROM notes");

  for (const row of rows) {
    const content = migrateLegacyContent(row.title ?? "", row.content ?? "");
    const title = deriveTitle(content);

    if (content !== row.content || title !== row.title) {
      await db.execute(
        "UPDATE notes SET title = $1, content = $2 WHERE id = $3",
        [title, content, row.id],
      );
    }
  }
}

export async function runMigrations(db: SqlDatabase): Promise<void> {
  const version = await readSchemaVersion(db);

  if (version >= CURRENT_SCHEMA_VERSION) {
    return;
  }

  if (version < 2) {
    await migrateToV2(db);
  }

  await writeSchemaVersion(db, CURRENT_SCHEMA_VERSION);
}
