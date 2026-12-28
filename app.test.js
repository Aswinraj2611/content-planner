import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "./app.js";
import { openStore } from "./store.js";

const store = openStore(":memory:");
const server = createApp(store);
let base;

before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}/api/videos`;
});
after(() => {
  server.closeAllConnections();
  server.close();
  store.close();
});

const send = (method, url, body) => fetch(url, { method, body: JSON.stringify(body) });

test("a new video starts as an idea", async () => {
  const response = await send("POST", base, { title: " Temple story ", post_date: "2027-01-05" });
  assert.equal(response.status, 201);
  const video = await response.json();
  assert.equal(video.title, "Temple story");
  assert.equal(video.status, "idea");
});

test("a video can move to another status", async () => {
  const video = await (await send("POST", base, { title: "Reel" })).json();
  const response = await send("PATCH", `${base}/${video.id}`, { status: "editing" });
  assert.equal((await response.json()).status, "editing");
});

test("dated videos come first, in date order", async () => {
  await send("POST", base, { title: "Earlier", post_date: "2027-01-01" });
  const titles = (await (await fetch(base)).json()).map((video) => video.title);
  assert.deepEqual(titles, ["Earlier", "Temple story", "Reel"]);
});

test("bad input is refused", async () => {
  assert.equal((await send("POST", base, { title: "  " })).status, 400);
  assert.equal((await send("POST", base, { title: "A", post_date: "soon" })).status, 400);
  assert.equal((await send("PATCH", `${base}/1`, { status: "lost" })).status, 400);
  assert.equal((await fetch(base, { method: "POST", body: "{" })).status, 400);
});

test("an unknown video gives 404", async () => {
  assert.equal((await send("PATCH", `${base}/999`, { status: "ready" })).status, 404);
});
