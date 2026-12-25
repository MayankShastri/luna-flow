import { getSettings } from '$lib/server/widgets.js';
import { semester } from '$lib/server/metrics.js';

export const load = () => semester(getSettings());
