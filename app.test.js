import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { request as rawRequest } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { createApp } from "./app.js";
import { fromCsv, toCsv } from "./csv.js";
import { openStore } from "./store.js";

const SAMPLE = readFileSync(new URL("samples/videos.csv", import.meta.url), "utf8");
let store, server, base;

beforeEach(async () => {
  store = openStore(":memory:");
  server = createApp(store);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}/api/videos`;
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
  store.close();
});

const send = (method, url, body, headers) => fetch(url, { method, body: JSON.stringify(body), headers });
const add = async (video) => (await send("POST", base, video)).json();
const list = async () => (await fetch(base)).json();

test("a new video gets default values", async () => {
  const response = await send("POST", base, { title: " Temple story ", post_date: "2027-01-05" });
  assert.equal(response.status, 201);
  const { id, ...video } = await response.json();
  assert.deepEqual(video, {
    title: "Temple story", status: "idea", post_date: "2027-01-05", platform: "Instagram", notes: "",
  });
});

test("an edit changes only the fields that were sent", async () => {
  const video = await add({ title: "Reel", notes: "Keep me", post_date: "2027-01-05" });
  const response = await send("PATCH", `${base}/${video.id}`, { status: "editing", post_date: "" });
  assert.deepEqual(await response.json(), { ...video, status: "editing", post_date: null });
});

test("a deleted video is gone", async () => {
  const keep = await add({ title: "Keep" });
  const video = await add({ title: "Remove" });
  assert.equal((await send("DELETE", `${base}/${video.id}`)).status, 200);
  assert.deepEqual(await list(), [keep]);
  assert.equal((await send("DELETE", `${base}/${video.id}`)).status, 404);
});

test("dated videos come first, in date order", async () => {
  await add({ title: "No date" });
  await add({ title: "Later", post_date: "2027-01-05" });
  await add({ title: "Earlier", post_date: "2027-01-01" });
  assert.deepEqual((await list()).map((video) => video.title), ["Earlier", "Later", "No date"]);
});

test("bad input is refused and nothing is saved", async () => {
  const bad = [
    { title: "  " }, { title: 5 }, { title: "a".repeat(121) }, { title: "A", post_date: "soon" },
    { title: "A", post_date: "2027-02-30" }, { title: "A", status: "lost" }, { title: "A", platform: "Radio" },
    { title: "A", notes: 5 }, null, "text",
  ];
  for (const body of bad) assert.equal((await send("POST", base, body)).status, 400, JSON.stringify(body));
  assert.equal((await fetch(base, { method: "POST", body: "{" })).status, 400);
  assert.equal((await fetch(base, { method: "POST", body: "x".repeat(1_000_001) })).status, 400);
  assert.deepEqual(await list(), []);
});

test("an unknown video or page gives 404", async () => {
  assert.equal((await send("PATCH", `${base}/999`, { status: "ready" })).status, 404);
  assert.equal((await fetch(new URL("/server.js", base))).status, 404);
});

test("other websites cannot use the planner", async () => {
  const response = await send("POST", base, { title: "Spam" }, { Origin: "https://example.com" });
  assert.equal(response.status, 403);
  // A website can point its own name at this computer, so the Host header is checked too.
  const status = await new Promise((resolve) =>
    rawRequest(base, { headers: { Host: "example.com" } }, (r) => { r.resume(); resolve(r.statusCode); }).end());
  assert.equal(status, 403);
  assert.deepEqual(await list(), []);
});

test("the sample data survives import and export unchanged", async () => {
  const response = await fetch(`${base}.csv`, { method: "POST", body: SAMPLE });
  assert.deepEqual(await response.json(), { added: 40 });
  const exported = await (await fetch(`${base}.csv`)).text();
  const sorted = (videos) => videos.map((video) => JSON.stringify(video)).sort();
  assert.deepEqual(sorted(fromCsv(exported)), sorted(fromCsv(SAMPLE)));
});

test("one bad row stops the whole import and names the row", async () => {
  const response = await fetch(`${base}.csv`, { method: "POST", body: "title,status\nGood,idea\nBad,lost\n" });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /^Video 2: Status/);
  assert.deepEqual(await list(), []);
});

test("CSV keeps commas, quotes, line breaks and Tamil, and never exports a formula", () => {
  const video = {
    title: '=SUM(1), "மழை"', status: "idea", post_date: null, platform: "YouTube", notes: "one\ntwo",
  };
  const csv = toCsv([video]);
  assert.match(csv, /"'=SUM/);
  assert.deepEqual(fromCsv(csv), [video]);
  assert.throws(() => fromCsv('title\n"open'), /never closed/);
  assert.throws(() => fromCsv("name\nA"), /title/);
});

test("the summary counts late and coming videos", () => {
  store.addAll(fromCsv(`title,status,post_date
Posted,posted,2027-01-01
Late,editing,2027-01-04
Today,ready,2027-01-05
Sixth day,idea,2027-01-11
Next week,idea,2027-01-12
No date,idea,`));
  assert.deepEqual({ ...store.summary("2027-01-05") }, { total: 6, posted: 1, late: 1, this_week: 2 });
});

test("a version 1 database keeps its videos", () => {
  const folder = mkdtempSync(join(tmpdir(), "planner-"));
  const file = join(folder, "old.db");
  const old = new DatabaseSync(file);
  old.exec("CREATE TABLE videos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'idea', post_date TEXT)");
  old.exec("INSERT INTO videos (title, status) VALUES ('Old', 'ready')");
  old.close();
  const upgraded = openStore(file);
  assert.deepEqual({ ...upgraded.list()[0] },
    { id: 1, title: "Old", status: "ready", post_date: null, platform: "Instagram", notes: "" });
  upgraded.close();
  rmSync(folder, { recursive: true });
});
