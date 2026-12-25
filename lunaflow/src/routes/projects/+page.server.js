import { instances } from '$lib/server/widgets.js';

export const load = () => ({ trackers: instances('tracker') });
