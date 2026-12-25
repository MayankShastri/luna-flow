const LUNAR_HUES = [215, 232, 255, 195, 174, 156, 282, 340, 16, 38];

/** Deterministic lunar hue per class/event name, so a subject keeps its calm colour everywhere. @param {string} s */
export const hue = (s) => {
	let h = 2166136261; // FNV-1a: short names like "ML"/"DSA" spread evenly across the lunar palette
	for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
	return LUNAR_HUES[(h >>> 0) % LUNAR_HUES.length];
};
