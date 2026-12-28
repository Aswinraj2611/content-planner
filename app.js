// The HTTP server: a small REST API plus the web page.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fromCsv, toCsv } from "./csv.js";
import { BadRequest, checkVideo } from "./videos.js";

const PAGES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/page.js": ["page.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
};
const MAX_BYTES = 1_000_000;

// There is no login, so stop other websites from using the planner through the user's browser.
function isFromAnotherSite(request) {
  const { host = "", origin } = request.headers;
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return !isLocal || (origin !== undefined && origin !== `http://${host}`);
}

async function readText(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new BadRequest("Request is too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readJson(request) {
  try {
    return JSON.parse(await readText(request));
  } catch (error) {
    if (error instanceof BadRequest) throw error;
    throw new BadRequest("Body must be JSON");
  }
}

function today() {
  const now = new Date();
  const two = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function createApp(store) {
  async function handle(request, send) {
    if (isFromAnotherSite(request)) return send(403, { error: "Not allowed from another site" });
    const { pathname } = new URL(request.url, "http://localhost");

    switch (`${request.method} ${pathname}`) {
      case "GET /api/videos":
        return send(200, store.list());
      case "POST /api/videos":
        return send(201, store.add(checkVideo(await readJson(request))));
      case "GET /api/summary":
        return send(200, store.summary(today()));
      case "GET /api/videos.csv":
        return send(200, toCsv(store.list()), "text/csv; charset=utf-8");
      case "POST /api/videos.csv":
        return send(201, { added: store.addAll(fromCsv(await readText(request))) });
    }

    const id = Number(pathname.match(/^\/api\/videos\/(\d{1,15})$/)?.[1]);
    if (id && (request.method === "PATCH" || request.method === "DELETE")) {
      const video = store.find(id);
      if (!video) return send(404, { error: "Video not found" });
      if (request.method === "PATCH") return send(200, store.update(checkVideo(await readJson(request), video)));
      store.remove(id);
      return send(200, video);
    }

    if (request.method === "GET" && Object.hasOwn(PAGES, pathname)) {
      const [file, type] = PAGES[pathname];
      return send(200, await readFile(new URL(`public/${file}`, import.meta.url)), type);
    }
    send(404, { error: "Not found" });
  }

  return createServer(async (request, response) => {
    const send = (code, body, type = "application/json") => {
      response.writeHead(code, { "Content-Type": type, "X-Content-Type-Options": "nosniff" });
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
