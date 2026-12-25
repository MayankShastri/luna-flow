import { instances } from '$lib/server/widgets.js';
import { today } from '$lib/server/db.js';

export const load = () => ({ learning: instances('learning')[0], notes: instances('notes')[0], today: today() });
