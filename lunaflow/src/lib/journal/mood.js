// Moods are stored as "emoji word" (same values the journal widget writes); score 5 = great … 1 = bad.
export const MOODS = ['😄 Great', '🙂 Good', '😐 Normal', '😔 Sad', '😣 Bad'];

/** @param {string | null | undefined} m */
export const score = (m) => (m ? 5 - MOODS.indexOf(m) : 0) % 6; // unknown mood → 0 (no colour)
/** @param {string | null | undefined} m */
export const face = (m) => m?.split(' ')[0] ?? '';
/** @param {string | null | undefined} m */
export const word = (m) => m?.split(' ').slice(1).join(' ') ?? '';
/** Nearest mood for an average score. @param {number} s */
export const moodFor = (s) => MOODS[5 - Math.min(5, Math.max(1, Math.round(s)))];
