import { instances } from '$lib/server/widgets.js';

export const load = () => ({ lists: instances('todo') });
