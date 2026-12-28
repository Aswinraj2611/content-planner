const STATUSES = ["idea", "editing", "ready", "posted"];
const board = document.querySelector("#board");
const form = document.querySelector("#add-form");
const message = document.querySelector("#message");

async function api(method, path, body) {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function element(tag, text, className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

function card(video) {
  const node = element("article", "");
  const select = element("select", "");
  select.setAttribute("aria-label", `Status of ${video.title}`);
  for (const status of STATUSES) {
    select.add(new Option(status, status, false, status === video.status));
  }
  select.addEventListener("change", () =>
    run(() => api("PATCH", `/api/videos/${video.id}`, { status: select.value }))
  );
  node.append(element("h3", video.title), element("p", video.post_date ?? "No date"), select);
  return node;
}

async function refresh() {
  const videos = await api("GET", "/api/videos");
  board.replaceChildren(
    ...STATUSES.map((status) => {
      const column = element("section", "");
      const matching = videos.filter((video) => video.status === status);
      column.append(element("h2", `${status} (${matching.length})`), ...matching.map(card));
      return column;
    })
  );
}

// Do one action, then redraw the board. Show the reason if it fails.
async function run(action) {
  message.textContent = "";
  try {
    await action();
    await refresh();
  } catch (error) {
    message.textContent = error.message;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    await api("POST", "/api/videos", Object.fromEntries(new FormData(form)));
    form.reset();
  });
});

run(() => {});
