const STATUSES = ["idea", "editing", "ready", "posted"];
const PLATFORMS = ["Instagram", "YouTube", "Facebook", "Other"];
const $ = (selector) => document.querySelector(selector);
const dialog = $("dialog");
const form = $("dialog form");

let videos = [];
let view = "board";
let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let editing = null; // the video open in the dialog, or null for a new one

async function api(method, path, body, type = "application/json") {
  const response = await fetch(path, { method, body, headers: body === undefined ? {} : { "Content-Type": type } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

const isoDate = (date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
const isLate = (video) => video.status !== "posted" && video.post_date && video.post_date < isoDate(new Date());

function readable(date) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function shownVideos() {
  const words = $("#search").value.trim().toLowerCase();
  const platform = $("#platform").value;
  return videos.filter((video) =>
    (!platform || video.platform === platform) && `${video.title} ${video.notes}`.toLowerCase().includes(words));
}

function titleButton(video) {
  const button = element("button", video.title, "title");
  button.addEventListener("click", () => openDialog(video));
  return button;
}

function card(video) {
  const node = element("article");
  const select = element("select");
  select.setAttribute("aria-label", `Status of ${video.title}`);
  for (const status of STATUSES) select.add(new Option(status, status, false, status === video.status));
  select.addEventListener("change", () =>
    run(() => api("PATCH", `/api/videos/${video.id}`, JSON.stringify({ status: select.value }))));
  const date = video.post_date ? readable(video.post_date) : "No date";
  node.append(titleButton(video), element("p", `${video.platform}, ${date}`));
  if (isLate(video)) node.append(element("p", "Late", "late"));
  node.append(select);
  return node;
}

function drawBoard(shown) {
  const board = element("div", "", "board");
  for (const status of STATUSES) {
    const column = element("section");
    const matching = shown.filter((video) => video.status === status);
    column.append(element("h2", `${status} (${matching.length})`), ...matching.map(card));
    board.append(column);
  }
  return [board];
}

function drawCalendar(shown) {
  const bar = element("div", "", "month");
  const move = (text, label, step) => {
    const button = element("button", text);
    button.setAttribute("aria-label", label);
    button.addEventListener("click", () => {
      month = new Date(month.getFullYear(), month.getMonth() + step, 1);
      draw();
    });
    return button;
  };
  const name = month.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  bar.append(move("‹", "Previous month", -1), element("h2", name), move("›", "Next month", 1));

  const grid = element("div", "", "calendar");
  for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) grid.append(element("div", day, "weekday"));
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let number = 1; number <= days; number++) {
    const date = isoDate(new Date(month.getFullYear(), month.getMonth(), number));
    const planned = shown.filter((video) => video.post_date === date);
    const day = element("div", "", planned.length ? "day" : "day empty");
    if (number === 1) day.style.gridColumnStart = ((month.getDay() + 6) % 7) + 1;
    if (date === isoDate(new Date())) day.classList.add("today");
    const add = element("button", String(number), "number");
    add.setAttribute("aria-label", `Add a video on ${readable(date)}`);
    add.addEventListener("click", () => openDialog(null, date));
    day.append(add, ...planned.map((video) => {
      const button = titleButton(video);
      button.classList.add(video.status);
      return button;
    }));
    grid.append(day);
  }
  return [bar, grid];
}

function draw() {
  const shown = shownVideos();
  $("#view").replaceChildren(...(view === "board" ? drawBoard(shown) : drawCalendar(shown)));
}

async function refresh() {
  let summary;
  [videos, summary] = await Promise.all([api("GET", "/api/videos"), api("GET", "/api/summary")]);
  $("#summary").textContent =
    `${summary.total} videos, ${summary.posted} posted, ${summary.this_week} due in the next 7 days, ${summary.late} late`;
  draw();
}

// Do one action, then redraw. Show the reason if it fails.
async function run(action) {
  $("#message").textContent = "";
  try {
    const text = await action();
    if (typeof text === "string") $("#message").textContent = text;
  } catch (error) {
    $("#message").textContent = error.message;
  }
  await refresh();
}

function openDialog(video, date = "") {
  editing = video;
  $("#dialog-title").textContent = video ? "Edit video" : "New video";
  $("#delete").hidden = !video;
  $("#form-error").textContent = "";
  const values = video ?? { title: "", post_date: date, status: "idea", platform: "Instagram", notes: "" };
  for (const name of ["title", "post_date", "status", "platform", "notes"]) form.elements[name].value = values[name] ?? "";
  dialog.showModal();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = JSON.stringify(Object.fromEntries(new FormData(form)));
  try {
    await (editing ? api("PATCH", `/api/videos/${editing.id}`, body) : api("POST", "/api/videos", body));
  } catch (error) {
    $("#form-error").textContent = error.message;
    return;
  }
  dialog.close();
  await refresh();
});

$("#delete").addEventListener("click", () => {
  if (!confirm(`Delete "${editing.title}"? This cannot be undone.`)) return;
  dialog.close();
  run(() => api("DELETE", `/api/videos/${editing.id}`));
});
$("#cancel").addEventListener("click", () => dialog.close());
$("#new").addEventListener("click", () => openDialog(null));
$("#search").addEventListener("input", draw);
$("#platform").addEventListener("change", draw);
$("#import").addEventListener("click", () => $("#file").click());
$("#file").addEventListener("change", () => {
  const [file] = $("#file").files;
  if (file) {
    run(async () => {
      const { added } = await api("POST", "/api/videos.csv", await file.text(), "text/csv");
      return `Added ${added} videos`;
    });
  }
  $("#file").value = "";
});
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => {
    view = button.dataset.view;
    for (const other of document.querySelectorAll("[data-view]")) other.setAttribute("aria-pressed", other === button);
    draw();
  });
}

for (const status of STATUSES) form.elements.status.add(new Option(status, status));
for (const platform of PLATFORMS) {
  form.elements.platform.add(new Option(platform, platform));
  $("#platform").add(new Option(platform, platform));
}
run(() => {});
