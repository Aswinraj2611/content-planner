// Checks what a user sends before it reaches the database.
import { PLATFORMS, STATUSES } from "./store.js";

export class BadRequest extends Error {}

export const COLUMNS = ["title", "status", "post_date", "platform", "notes"];
const DEFAULTS = { title: "", status: "idea", post_date: null, platform: "Instagram", notes: "" };

function isRealDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  // JavaScript turns 31 February into 3 March, so compare with what was sent.
  return !Number.isNaN(date.valueOf()) && date.toISOString().startsWith(text);
}

// Returns a complete video. Fields that were not sent keep their current or default value.
export function checkVideo(input, current = DEFAULTS) {
  if (typeof input !== "object" || input === null) throw new BadRequest("Send the video as an object");
  const video = { ...current };
  for (const name of COLUMNS) if (input[name] !== undefined) video[name] = input[name];

  if (typeof video.title !== "string" || !video.title.trim()) throw new BadRequest("Title is required");
  if (typeof video.notes !== "string") throw new BadRequest("Notes must be text");
  video.title = video.title.trim();
  video.notes = video.notes.trim();
  video.post_date ||= null;
  if (video.title.length > 120) throw new BadRequest("Title can have at most 120 characters");
  if (video.notes.length > 2000) throw new BadRequest("Notes can have at most 2000 characters");
  if (!STATUSES.includes(video.status)) throw new BadRequest(`Status must be one of: ${STATUSES.join(", ")}`);
  if (!PLATFORMS.includes(video.platform)) throw new BadRequest(`Platform must be one of: ${PLATFORMS.join(", ")}`);
  if (video.post_date !== null && !isRealDate(String(video.post_date))) {
    throw new BadRequest("Date must be a real date such as 2026-12-31");
  }
  return video;
}
