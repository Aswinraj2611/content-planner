# Content Planner

[![Tests](https://github.com/Aswinraj2611/content-planner/actions/workflows/tests.yml/badge.svg)](https://github.com/Aswinraj2611/content-planner/actions/workflows/tests.yml)

A web app for planning social media videos. Each video moves from idea to editing, ready and posted.

Built with Node.js, SQLite and plain JavaScript. Needs Node.js 24 or later and no other packages.

![The calendar, filled with the sample videos](docs/calendar.jpg)

## What it does

- **Board:** one column per status. Late videos are marked.
- **Calendar:** see a month at a glance, and click a day to plan a video for it.
- **Edit and delete:** title, date, status, platform and notes.
- **Search and filter:** by words or platform.
- **CSV import and export:** works with Excel and Google Sheets, including Tamil text. If one row is wrong, nothing is imported and the message names the row.

## Run

    npm start

Open http://localhost:3000. Videos are saved in `planner.db`.

To try it with 40 sample videos, run `npm run sample` instead. It uses its own file, `sample.db`, and starts fresh each time. The videos in `samples/videos.csv` are made up for this project.

## Test

    npm test

The tests use the real server and database code, and send the sample videos through import and export to check that nothing changes. GitHub runs them on every push.

## API

| Request | What it does |
|---|---|
| `GET /api/videos` | List all videos |
| `POST /api/videos` | Add a video: `{"title": "...", "post_date": "2027-01-05"}` |
| `PATCH /api/videos/:id` | Change any fields: `{"status": "editing"}` |
| `DELETE /api/videos/:id` | Delete a video |
| `GET /api/summary` | Count total, posted, late and coming videos |
| `GET /api/videos.csv` | Export |
| `POST /api/videos.csv` | Import |

## Code

| File | Job |
|---|---|
| `app.js` | Web server and API |
| `videos.js` | Checks input |
| `csv.js` | Reads and writes CSV |
| `store.js` | SQLite storage |
| `public/` | The web page |

## Limits

There is no login. The server accepts connections only from this computer and refuses requests that come from other websites.
