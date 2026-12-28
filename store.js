// All database work lives here. The rest of the app never writes SQL.
import { DatabaseSync } from "node:sqlite";

export const STATUSES = ["idea", "editing", "ready", "posted"];
export const PLATFORMS = ["Instagram", "YouTube", "Facebook", "Other"];

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idea',
      post_date TEXT
    )
  `);
  // Version 1 had only the columns above. Add the newer ones without losing its videos.
  const columns = db.prepare("PRAGMA table_info(videos)").all().map((column) => column.name);
  if (!columns.includes("platform")) {
    db.exec("ALTER TABLE videos ADD COLUMN platform TEXT NOT NULL DEFAULT 'Instagram'");
  }
  if (!columns.includes("notes")) db.exec("ALTER TABLE videos ADD COLUMN notes TEXT NOT NULL DEFAULT ''");

  const find = (id) => db.prepare("SELECT * FROM videos WHERE id = ?").get(id);

  function add({ title, status, post_date, platform, notes }) {
    const result = db
      .prepare("INSERT INTO videos (title, status, post_date, platform, notes) VALUES (?, ?, ?, ?, ?)")
      .run(title, status, post_date, platform, notes);
    return find(result.lastInsertRowid);
  }

  return {
    find,
    add,

    list: () =>
      db.prepare("SELECT * FROM videos ORDER BY post_date IS NULL, post_date, id").all(),

    // Add all the videos or, if anything fails, none of them.
    addAll(videos) {
      db.exec("BEGIN");
      try {
        videos.forEach(add);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return videos.length;
    },

    update({ id, title, status, post_date, platform, notes }) {
      db.prepare("UPDATE videos SET title = ?, status = ?, post_date = ?, platform = ?, notes = ? WHERE id = ?")
        .run(title, status, post_date, platform, notes, id);
      return find(id);
    },

    remove: (id) => db.prepare("DELETE FROM videos WHERE id = ?").run(id).changes > 0,

    // today is a date such as "2027-01-05".
    summary: (today) =>
      db.prepare(`
        SELECT count(*) AS total,
          count(*) FILTER (WHERE status = 'posted') AS posted,
          count(*) FILTER (WHERE status != 'posted' AND post_date < :today) AS late,
          count(*) FILTER (WHERE status != 'posted' AND post_date BETWEEN :today AND date(:today, '+6 days')) AS this_week
        FROM videos`).get({ today }),

    close: () => db.close(),
  };
}
