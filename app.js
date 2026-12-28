// The HTTP server: a small REST API plus the web page.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { STATUSES } from "./store.js";

const PAGES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/page.js": ["page.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
};

class BadRequest extends Error {}

async function readJson(request) {
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 10_000) throw new BadRequest("Request is too large");
  }
  try {
    return JSON.parse(text) ?? {};
  } catch {
    throw new BadRequest("Body must be JSON");
  }
}

function checkVideo(body) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const post_date = body.post_date || null;
  if (!title) throw new BadRequest("Title is required");
  if (post_date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(post_date)) {
    throw new BadRequest("Date must look like 2026-12-31");
  }
  return { title, post_date };
}

export function createApp(store) {
  async function handle(request, send) {
    const { pathname } = new URL(request.url, "http://localhost");
    const route = `${request.method} ${pathname}`;

    if (route === "GET /api/videos") return send(200, store.list());

    if (route === "POST /api/videos") {
      return send(201, store.add(checkVideo(await readJson(request))));
    }

    const match = route.match(/^PATCH \/api\/videos\/(\d+)$/);
    if (match) {
      const { status } = await readJson(request);
      if (!STATUSES.includes(status)) throw new BadRequest("Unknown status");
      const video = store.setStatus(Number(match[1]), status);
      return video ? send(200, video) : send(404, { error: "Video not found" });
    }

    if (request.method === "GET" && Object.hasOwn(PAGES, pathname)) {
      const [file, type] = PAGES[pathname];
      return send(200, await readFile(new URL(`public/${file}`, import.meta.url)), type);
    }
    send(404, { error: "Not found" });
  }

  return createServer(async (request, response) => {
    const send = (code, body, type = "application/json") => {
      response.writeHead(code, { "Content-Type": type });
      response.end(type === "application/json" ? JSON.stringify(body) : body);
    };
    try {
      await handle(request, send);
    } catch (error) {
      if (error instanceof BadRequest) return send(400, { error: error.message });
      console.error(error);
      send(500, { error: "Something went wrong" });
    }
  });
}
