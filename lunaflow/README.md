# Mycelial Hub

Personal dashboard. Local only. Data lives in `data/hub.db` (SQLite) — back that file up.

```bash
npm install
npm run dev            # http://localhost:5173 while developing
npm run build && node build   # daily use, http://localhost:3000
```

- **Edit** (top right): add/remove/reorder widgets, set width, rename, set your items (habit names, tags, prompts…).
- Learning widget reads `../learning/progress.jsonl`, written by Pi Learn (`../.pi`).
- Quick-add uses TypeSafe (`TYPESAFE_API_KEY` in `../.env`); without it everything lands in your first To-do.

Add a widget type: create `src/lib/widgets/<type>/server.js` (`load`, `ops`) and `Widget.svelte` (`{ widget, call }`), then list it in `src/lib/widgets/types.js`.
