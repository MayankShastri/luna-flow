const SYNODIC = 29.530588853;
const KNOWN_NEW = Date.UTC(2000, 0, 6, 18, 14); // a reference new moon

const NAMES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];

/** Moon phase for a date: age in days, 0..1 cycle position, illuminated fraction, name. */
export function moonPhase(date = new Date()) {
	const age = (((date.getTime() - KNOWN_NEW) / 86400000) % SYNODIC + SYNODIC) % SYNODIC;
	const cycle = age / SYNODIC;
	const lit = (1 - Math.cos(2 * Math.PI * cycle)) / 2;
	return { age, cycle, lit, name: NAMES[Math.round(cycle * 8) % 8] };
}
