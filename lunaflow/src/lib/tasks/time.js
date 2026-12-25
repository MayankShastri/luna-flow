/** Local date as YYYY-MM-DD. @param {Date} d */
export const localYmd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Monday of d's week as YYYY-MM-DD. @param {Date} d */
export const weekStart = (d) => localYmd(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));

/** "just now" / "5m ago" / "3h ago" / "Yesterday" / "4d ago" / "17 Jun" for a local 'YYYY-MM-DD HH:MM:SS'. @param {string | null} ts */
export function ago(ts, now = new Date()) {
	if (!ts) return '';
	const t = new Date(ts.replace(' ', 'T'));
	const mins = Math.round((now.getTime() - t.getTime()) / 60000);
	if (mins < 1) return 'just now';
	if (mins < 60) return `${mins}m ago`;
	const days = Math.round((Date.parse(localYmd(now)) - Date.parse(ts.slice(0, 10))) / 864e5);
	if (days === 0) return `${Math.floor(mins / 60)}h ago`;
	if (days === 1) return 'Yesterday';
	if (days < 7) return `${days}d ago`;
	return t.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(t.getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
}
