// Quick-add: Jev picks the widget + closed-set args in one request; code parses dates/times.
// Pure module (no $lib imports) so the date parser is testable with plain node.

// Key lives in the parent folder's .env (shared with Pi Learn). Vite/$env only read
// mycelial-hub/.env, so load ../.env into process.env ourselves (cwd = mycelial-hub).
try {
	process.loadEnvFile?.('../.env');
} catch {}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);

const PREP = String.raw`(?:\b(?:due|on|by|at|for)\s+)?`;
const DATE_RES = [
	/\b(\d{4})-(\d{2})-(\d{2})\b/,
	/\b(today|tonight|tomorrow|tmrw|tmr)\b/,
	/\bin\s+(\d+)\s+(day|week)s?\b/,
	/\b(this\s+|next\s+)?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday)?\b/,
	/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/,
	/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/
];
const TIME_RE = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b|\b(noon|midnight)\b/;

/** @param {RegExpMatchArray} m @param {number} i @param {Date} now */
function toDate(m, i, now) {
	if (i === 0) return `${m[1]}-${m[2]}-${m[3]}`;
	if (i === 1) return iso(plus(now, m[1] === 'today' || m[1] === 'tonight' ? 0 : 1));
	if (i === 2) return iso(plus(now, Number(m[1]) * (m[2] === 'week' ? 7 : 1)));
	if (i === 3) {
		const off = (DAYS.findIndex((d) => d.startsWith(m[2])) - now.getDay() + 7) % 7;
		return iso(plus(now, m[1]?.startsWith('next') ? off || 7 : off));
	}
	const [day, mon] = i === 4 ? [m[1], m[2]] : [m[2], m[1]];
	let d = new Date(now.getFullYear(), MONTHS.indexOf(mon), Number(day));
	if (d < plus(now, 0)) d = new Date(now.getFullYear() + 1, d.getMonth(), d.getDate());
	return iso(d);
}

/**
 * Find a date and/or time phrase; return them plus the text with those phrases removed.
 * @param {string} text @param {Date} [now]
 * @returns {{ date?: string, time?: string, rest: string }}
 */
export function parseWhen(text, now = new Date()) {
	let rest = text;
	/** @type {{ date?: string, time?: string, rest: string }} */
	const out = { rest };
	const lower = () => rest.toLowerCase();
	for (const [i, re] of DATE_RES.entries()) {
		const m = lower().match(new RegExp(PREP + re.source));
		if (!m) continue;
		const inner = /** @type {RegExpMatchArray} */ (m[0].match(re));
		out.date = toDate(inner, i, now);
		rest = rest.slice(0, m.index) + rest.slice(/** @type {number} */ (m.index) + m[0].length);
		break;
	}
	const t = lower().match(new RegExp(PREP + TIME_RE.source));
	if (t) {
		const [, h, min, ap, h24, m24, word] = /** @type {RegExpMatchArray} */ (t[0].match(TIME_RE));
		let hh = word ? (word === 'noon' ? 12 : 0) : h24 ? Number(h24) : Number(h) % 12 + (ap === 'pm' ? 12 : 0);
		out.time = `${String(hh).padStart(2, '0')}:${word ? '00' : (min ?? m24 ?? '00')}`;
		rest = rest.slice(0, t.index) + rest.slice(/** @type {number} */ (t.index) + t[0].length);	}
	out.rest = rest.replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').trim().replace(/[\s,;-]+$/, '') || text.trim();
	return out;
}

const PRIORITY_RE = /\b(?:(high|medium|low)[\s-]+priority|priority[\s:]+(high|medium|low))\b/i;
const DESCRIBE = {
	todo: 'a to-do list of quick tasks and errands (buckets: today, this week, this month)',
	tracker: 'a tracker table for ongoing projects, assignments, courses and deadlines, with priority and due date',
	timetable: 'a calendar/timetable for events, classes, meetings and appointments on a specific day and time'
};

/** @typedef {{ id: number, type: string, title: string }} Candidate */

/**
 * Decide where `text` goes. Never throws: falls back to the first todo widget.
 * @param {string} text @param {Candidate[]} candidates @param {Date} [now]
 * @returns {Promise<{ target: Candidate, op: string, args: Record<string, any>, via: string, note?: string }>}
 */
export async function decide(text, candidates, now = new Date()) {
	const when = parseWhen(text, now);
	const todo = candidates.find((c) => c.type === 'todo');
	const fallback = (/** @type {string} */ via) => {
		if (!todo) throw new Error('No to-do widget to fall back to — add a To-do widget first.');
		return { target: todo, op: 'add', args: { text: when.rest, bucket: 'today' }, via };
	};

	const key = process.env.TYPESAFE_API_KEY;
	if (!key) return fallback('fallback: no TYPESAFE_API_KEY');

	// Speculative fan-out: route + every branch's closed-set args in one request.
	// https://docs.typesafe.ai/cookbooks/function_calling.md, https://docs.typesafe.ai/api.md
	const body = {
		model: 'jev-latest',
		state: {
			entry: text,
			today: iso(now),
			weekday: DAYS[now.getDay()],
			widgets: candidates.map((c) => ({ key: `w${c.id}`, title: c.title, kind: c.type }))
		},
		questions: {
			target: {
				type: 'choice',
				instructions:
					'The user typed `entry` into a quick-add bar on their personal dashboard. Which of the `widgets` should this entry be added to?',
				criteria: Object.fromEntries(
					candidates.map((c) => [`w${c.id}`, `"${c.title}" — ${DESCRIBE[/** @type {keyof DESCRIBE} */ (c.type)]}`])
				)
			},
			bucket: {
				type: 'choice',
				instructions:
					'Suppose `entry` is added as a to-do item. Given `today`, by when does the user intend to do it?',
				criteria: {
					today: 'today, or urgent / no timeframe given',
					week: 'within the next few days or this week',
					month: 'later this month or further out'
				}
			},
			priority: {
				type: 'choice',
				instructions: 'Suppose `entry` is tracked as a project or assignment. What priority does the user give it?',
				criteria: {
					high: 'explicitly high priority, urgent or important',
					medium: 'explicitly medium or normal priority',
					low: 'explicitly low priority, someday, not important',
					unstated: 'the entry says nothing about priority or urgency'
				}
			},
			has_when: {
				type: 'noul',
				instructions: 'Does `entry` mention a specific date, day or time?'
			}
		}
	};

	let res;
	try {
		const r = await fetch('https://api.typesafe.ai/v1/systemone', {
			method: 'POST',
			headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(8000)
		});
		if (!r.ok) return fallback(`fallback: TypeSafe ${r.status}`);
		res = await r.json();
	} catch (e) {
		return fallback(`fallback: ${/** @type {Error} */ (e).name}`);
	}

	const a = res.answers;
	const target = candidates.find((c) => `w${c.id}` === a.target?.choice);
	// ponytail: 0.3 threshold taken from the Choice docs example; tune on real entries.
	if (!target || a.target.confidence < 0.3) return fallback('fallback: low confidence');

	const note = a.has_when?.noul > 0.5 && !when.date && !when.time ? 'date mentioned but not understood' : undefined;
	const via = `jev ${a.target.confidence.toFixed(2)}`;
	if (target.type === 'timetable') {
		return { target, op: 'addEvent', via, note, args: { title: when.rest, day: when.date ?? iso(now), ...(when.time && { time: when.time }) } };
	}
	if (target.type === 'tracker') {
		const p = a.priority?.choice;
		return {
			target, op: 'add', via, note,
			args: {
				name: when.rest.replace(PRIORITY_RE, '').replace(/\s{2,}/g, ' ').trim() || when.rest,
				...(p && p !== 'unstated' && { priority: p }),
				...(when.date && { due: when.date })
			}
		};
	}
	// todo: a parsed date beats the model's bucket guess.
	const days = when.date ? (Date.parse(when.date) - Date.parse(iso(now))) / 864e5 : null;
	const bucket = days == null ? (a.bucket?.choice ?? 'today') : days <= 0 ? 'today' : days <= 7 ? 'week' : 'month';
	return { target, op: 'add', via, note, args: { text: when.rest, bucket } };
}
