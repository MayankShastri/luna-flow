# Mycelial Hub — design brief

Personal dashboard for a uni student (classes, uni projects, art courses, habits, focus, Pi Learn).
Feedback so far: the widget-grid version felt **lacklustre and cramped**. Goal now: a polished app
(Linear / Things / Obsidian quality) with a real **Home** overview and roomy **dedicated pages**.

## Look

- Obsidian's default palette: neutral greys + purple accent, Inter, dark first (light must work too).
- Each app section has its own hue (`src/lib/nav.js`). Inside `<Page hue>` use `--tint` / `--tint-soft`
  for section colour; `--accent` stays the global accent. Never hardcode colours — tokens only
  (in `src/routes/+layout.svelte`), plus `hsl(var(--hue) …)` derivations.
- Hierarchy, not uniformity: one hero element per page, big numbers for key metrics, generous spacing
  (24px between blocks, 20px card padding), type scale `--fs-xs … --fs-3xl`. Avoid walls of equal cards.
- Depth: `Card` has a soft shadow and a hover border; `Card hero` adds a tinted radial glow. Use it once per page.
- Motion: subtle (150–250ms), reduced-motion safe (global rule covers CSS; JS transitions must check it).
- Phone (≤700px) is a first-class layout: single column, big tap targets, no page-level horizontal scroll.

## Building blocks

- `src/lib/ui/`: `Page` (header + content column, sets hue), `Card` (title/icon/action, `hero`, `pad={false}`),
  `Stat` (KPI tile), `Empty`, `Tabs` (segmented control, `bind:value`).
- `src/lib/charts/`: `Heatmap` (`head`, `maxCell` props), `WeekChart` (`height`), `Sparkline`, `Ring`, `SemesterSummary`, `format.js`.
- Data: `src/lib/server/metrics.js` (daily/weekly/heatmap/streaks/semester), `src/lib/server/widgets.js`:
  `instances(type)` = every widget of a type with its data (auto-creates one), `runOp`, `getSettings`.
  Mutations from the browser: `api({ id, op, args })` from `src/lib/api.js` (re-loads page data).
  New list/tracker from a page: `api({ op: 'create', args: { type, title } })`.
- Existing widget bodies (`src/lib/widgets/<type>/Widget.svelte`, props `{ widget, call }`) can be reused
  inside pages; you may add an optional `size` prop (`'compact' | 'full'`) for a roomier variant.

## What goes where

| Page | Content (top → bottom) |
|---|---|
| **Home** `/` | Hero: greeting, date + moon, one-line summary ("3 classes · 2 due · 29-day streak") and the **semester progress bar**. Then the **GitHub-style activity heatmap** (full width) and **stat tiles**. Then *Today* (now/next + timeline + due) beside a column of *habits check-in*, *quick focus timer*, *focus-this-week chart*. Then *Deadlines* + *learning snapshot*. |
| **Tasks** `/tasks` | Quick add; Today / This week / This month as a 3-column board (per list, list switcher if several); "done this week" count; completed log. |
| **Calendar** `/calendar` | Big week time-grid (hero) with Month toggle; side column: upcoming, deadlines; attendance per subject (meters); manage classes/events. |
| **Projects** `/projects` | Trackers (Course Tracker, uni projects…) as Table or Board-by-status toggle; per-tracker progress (done/total); due soon. |
| **Habits** `/habits` | Today check-in (big chips) as hero; month grid; per-habit streak cards with mini heatmaps; weekly completion trend; multiple habit groups. |
| **Focus** `/focus` | Big timer (hero); today/week totals; weekly focus chart; time by label; session log. |
| **Learning** `/learning` | Pi Learn topics + nodes (progress bars, struggled markers); concepts per week; study-day heatmap; recent Obsidian notes. |
| **Journal** `/journal` | Today's prompts + mood (hero); mood trend over time; reflections lanes; past entries timeline. |
| **Progress** `/progress` | Semester hero (ring, week N of M, dates); year heatmap; all weekly charts; semester chapters table; attendance by subject. `/semester` redirects here. |
| **Boards** `/p/[id]` | Optional user-made widget grids (existing). |
