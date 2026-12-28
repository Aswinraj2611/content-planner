// Fills a separate database with sample videos, so the app can be tried without typing.
import { readFileSync, rmSync } from "node:fs";
import { fromCsv } from "./csv.js";
import { openStore } from "./store.js";

for (const end of ["", "-wal", "-shm"]) rmSync(`sample.db${end}`, { force: true });
const store = openStore("sample.db");
const added = store.addAll(fromCsv(readFileSync(new URL("samples/videos.csv", import.meta.url), "utf8")));
store.close();
console.log(`Added ${added} sample videos to sample.db`);
