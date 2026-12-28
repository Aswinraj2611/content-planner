// All database work lives here. The rest of the app never writes SQL.
import { DatabaseSync } from "node:sqlite";

export const STATUSES = ["idea", "editing", "ready", "posted"];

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

  const find = (id) => db.prepare("SELECT * FROM videos WHERE id = ?").get(id);

  return {
    list: () =>
      db.prepare("SELECT * FROM videos ORDER BY post_date IS NULL, post_date, id").all(),

    add({ title, post_date }) {
      const result = db
        .prepare("INSERT INTO videos (title, post_date) VALUES (?, ?)")
        .run(title, post_date);
      return find(result.lastInsertRowid);
    },

    setStatus(id, status) {
      db.prepare("UPDATE videos SET status = ? WHERE id = ?").run(status, id);
      return find(id);
    },

    close: () => db.close(),
  };
}
