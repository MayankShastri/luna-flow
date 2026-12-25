// Small formatting + scale helpers shared by the SVG charts. Dates are YYYY-MM-DD strings.

/** @param {string} ymd @param {Intl.DateTimeFormatOptions} opts */
export const fmtDate = (ymd, opts = { day: 'numeric', month: 'short' }) =>
	new Date(ymd + 'T12:00:00').toLocaleDateString(undefined, opts);

/** Minutes → "1h 20m" / "45m". @param {number} m */
export const fmtMins = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${Math.round(m % 60)}m` : ''}` : `${Math.round(m)}m`);

/** Hours with one decimal, dropping ".0". @param {number} h */
export const fmtHours = (h) => `${+h.toFixed(1)}h`;


/**
 * Clean axis ticks from 0 to at least max (steps of 1/2/2.5/5 × 10^k, ~4 intervals).
 * @param {number} max @param {boolean} [integer] never step below 1
 */
export function ticks(max, integer = false) {
	if (!(max > 0)) max = integer ? 4 : 1;
	const raw = max / 4;
	const p = 10 ** Math.floor(Math.log10(raw));
	let step = /** @type {number} */ ([1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw));
	if (integer) step = Math.max(1, Math.ceil(step));
	return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => +(i * step).toFixed(6));
}
