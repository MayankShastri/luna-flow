import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';

mkdirSync('data', { recursive: true });
// ponytail: typed as any — node:sqlite's strict row types fight plain JS; add JSDoc row types if bugs appear
/** @type {any} */
export const db = new DatabaseSync('data/hub.db');

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS widgets (
	id INTEGER PRIMARY KEY,
	type TEXT NOT NULL,
	title TEXT NOT NULL,
	position INTEGER NOT NULL DEFAULT 0,
	width INTEGER NOT NULL DEFAULT 1 CHECK (width BETWEEN 1 AND 3),
	config TEXT NOT NULL DEFAULT '{}'
);

-- habits: config.items = habit names
CREATE TABLE IF NOT EXISTS habit_checks (
	widget_id INTEGER NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
	habit TEXT NOT NULL,
	day TEXT NOT NULL,
	PRIMARY KEY (widget_id, habit, day)
);

CREATE TABLE IF NOT EXISTS todos (
	id INTEGER PRIMARY KEY,
	widget_id INTEGER NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
	text TEXT NOT NULL,
	bucket TEXT NOT NULL DEFAULT 'today' CHECK (bucket IN ('today','week','month')),
	done INTEGER NOT NULL DEFAULT 0,
	created TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- tracker: config.items = tag options
CREATE TABLE IF NOT EXISTS tracker_items (
	id INTEGER PRIMARY KEY,
	widget_id INTEGER NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
	name TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','done','dropped')),
	priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high','medium','low')),
	tags TEXT NOT NULL DEFAULT '[]',
	progress TEXT NOT NULL DEFAULT '',
	due TEXT,
	completed TEXT
);

-- timetable: recurring weekly classes (weekday 0=Sun..6=Sat) + one-off events
CREATE TABLE IF NOT EXISTS classes (
	id INTEGER PRIMARY KEY,
	widget_id INTEGER NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
	name TEXT NOT NULL,
	weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
	start TEXT NOT NULL,
	end TEXT NOT NULL,
	from_date TEXT,
	to_date TEXT,
	kind TEXT NOT NULL DEFAULT 'lecture'
);
CREATE TABLE IF NOT EXISTS attendance (
	class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
	day TEXT NOT NULL,
	attended INTEGER NOT NULL,
	PRIMARY KEY (class_id, day)
);
CREATE TABLE IF NOT EXISTS events (
	id INTEGER PRIMARY KEY,
	widget_id INTEGER NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
	title TEXT NOT NULL,
	day TEXT NOT NULL,
	time TEXT
);

-- journal: config.items = prompts
CREATE TABLE IF NOT EXISTS journal (
	id INTEGER PRIMARY KEY,
	widget_id INTEGER NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
	day TEXT NOT NULL,
	prompt TEXT NOT NULL,
	mood TEXT,
	text TEXT NOT NULL DEFAULT ''
);

-- reflections: config.items = column names
CREATE TABLE IF NOT EXISTS reflections (
	id INTEGER PRIMARY KEY,
	widget_id INTEGER NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
	col TEXT NOT NULL,
	text TEXT NOT NULL
);

-- timer: pomodoro ('structured') and stopwatch ('freerun') share one record
CREATE TABLE IF NOT EXISTS sessions (
	id INTEGER PRIMARY KEY,
	widget_id INTEGER REFERENCES widgets(id) ON DELETE SET NULL,
	label TEXT NOT NULL DEFAULT '',
	mode TEXT NOT NULL CHECK (mode IN ('structured','freerun')),
	start TEXT NOT NULL,
	end TEXT
);
`);

// Pages: each is its own widget grid in the sidebar.
db.exec(`CREATE TABLE IF NOT EXISTS pages (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL,
	icon TEXT NOT NULL DEFAULT 'home',
	cover TEXT NOT NULL DEFAULT '',
	position INTEGER NOT NULL DEFAULT 0
)`);

// Additive migrations for databases created before a column existed.
const hasCol = (t, c) => db.prepare(`PRAGMA table_info(${t})`).all().some((r) => r.name === c);
if (!hasCol('widgets', 'page_id'))
	db.exec('ALTER TABLE widgets ADD COLUMN page_id INTEGER REFERENCES pages(id) ON DELETE CASCADE');
if (!hasCol('todos', 'done_at')) db.exec('ALTER TABLE todos ADD COLUMN done_at TEXT');
if (!hasCol('events', 'end_time')) db.exec('ALTER TABLE events ADD COLUMN end_time TEXT');
if (!hasCol('events', 'description')) db.exec("ALTER TABLE events ADD COLUMN description TEXT NOT NULL DEFAULT ''");
if (!hasCol('events', 'reminder_mins')) db.exec('ALTER TABLE events ADD COLUMN reminder_mins INTEGER');
if (!hasCol('events', 'repeat')) db.exec("ALTER TABLE events ADD COLUMN repeat TEXT NOT NULL DEFAULT 'none'");
if (!hasCol('events', 'color')) db.exec('ALTER TABLE events ADD COLUMN color INTEGER');
if (!hasCol('events', 'until_date')) db.exec('ALTER TABLE events ADD COLUMN until_date TEXT');
if (!hasCol('events', 'exdates')) db.exec("ALTER TABLE events ADD COLUMN exdates TEXT NOT NULL DEFAULT ''");
if (!hasCol('classes', 'color')) db.exec('ALTER TABLE classes ADD COLUMN color INTEGER');
if (!hasCol('classes', 'exdates')) db.exec("ALTER TABLE classes ADD COLUMN exdates TEXT NOT NULL DEFAULT ''");
if (!hasCol('classes', 'repeat')) db.exec("ALTER TABLE classes ADD COLUMN repeat TEXT NOT NULL DEFAULT 'weekly'");
if (!hasCol('classes', 'kind')) {
	db.exec("ALTER TABLE classes ADD COLUMN kind TEXT NOT NULL DEFAULT 'lecture'");
	db.exec("UPDATE classes SET kind = 'lab' WHERE LOWER(name) LIKE '%lab%'");
	db.exec("UPDATE classes SET kind = 'other' WHERE LOWER(name) IN ('recess', 'break', 'lunch')");
}

if (!hasCol('pages', 'hidden')) db.exec('ALTER TABLE pages ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0');

db.exec(`
CREATE TABLE IF NOT EXISTS book_sections (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL,
	position INTEGER NOT NULL DEFAULT 0,
	source_group TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS book_sources (
	id INTEGER PRIMARY KEY,
	section_id INTEGER NOT NULL REFERENCES book_sections(id) ON DELETE CASCADE,
	path TEXT NOT NULL,
	title TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS book_recent (
	book_id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	group_name TEXT NOT NULL DEFAULT '',
	chapter TEXT NOT NULL DEFAULT '',
	opened_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS book_placements (
	book_id TEXT PRIMARY KEY,
	section_key TEXT NOT NULL,
	position INTEGER NOT NULL DEFAULT 0
);
`);
if (!hasCol('book_sections', 'source_group')) db.exec("ALTER TABLE book_sections ADD COLUMN source_group TEXT NOT NULL DEFAULT ''");

if (!db.prepare('SELECT 1 FROM pages').get()) {
	const cover = db.prepare("SELECT value FROM settings WHERE key = 'cover'").get()?.value ?? '';
	db.prepare("INSERT INTO pages (name, icon, cover) VALUES ('My board', 'layout', ?)").run(cover);
}
db.exec('UPDATE widgets SET page_id = (SELECT MIN(id) FROM pages) WHERE page_id IS NULL');

// The hidden Library page owns the widgets behind the app's own pages (Tasks, Habits, …).
// Boards (visible pages) are optional layouts; on first run existing widgets move into the Library.
let library = db.prepare('SELECT id FROM pages WHERE hidden = 1').get()?.id;
if (!library) {
	library = Number(db.prepare("INSERT INTO pages (name, icon, hidden, position) VALUES ('Library', 'layout', 1, 999)").run().lastInsertRowid);
	db.prepare('UPDATE widgets SET page_id = ?').run(library);
	db.exec("UPDATE pages SET name = 'My board', icon = 'layout' WHERE name = 'Home' AND hidden = 0");
}
export const LIBRARY = library;

/** Local date as YYYY-MM-DD. */
export const today = (d = new Date()) =>
	new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
