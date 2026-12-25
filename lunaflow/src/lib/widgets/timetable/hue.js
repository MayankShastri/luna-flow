/** Deterministic hue per class/event name, so a subject keeps its colour everywhere. @param {string} s */
export const hue = (s) => {
	let h = 2166136261; // FNV-1a: short names like "ML"/"DSA" still spread across the wheel
	for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
	return Math.round(((h >>> 0) % 14) * (360 / 14)); // 14 well-separated hues
};
