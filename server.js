import { createApp } from "./app.js";
import { openStore } from "./store.js";

const port = Number(process.env.PORT) || 3000;
const store = openStore(process.env.DB_FILE || "planner.db");

createApp(store).listen(port, "127.0.0.1", () => {
  console.log(`Content Planner is running at http://localhost:${port}`);
});
