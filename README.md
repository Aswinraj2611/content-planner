# Content Planner

A small web app for planning social media videos. Each video moves from idea to editing, ready and posted.

Built with Node.js, SQLite and plain JavaScript. Needs Node.js 24 or later and no other packages.

## Run

    npm start

Open http://localhost:3000. Videos are saved in `planner.db`.

## Test

    npm test

## API

| Request | What it does |
|---|---|
| `GET /api/videos` | List all videos |
| `POST /api/videos` | Add a video: `{"title": "...", "post_date": "2027-01-05"}` |
| `PATCH /api/videos/:id` | Change the status: `{"status": "editing"}` |

## Limits

There is no login, so the server accepts connections only from this computer.
