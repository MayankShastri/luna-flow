import { House, ListChecks, CalendarDays, FolderKanban, Flame, Timer, GraduationCap, BookOpen, NotebookPen, ChartNoAxesCombined, Waypoints } from '@lucide/svelte';

// App sections. `hue` gives each section its own colour (see --section-* in +layout.svelte and <PageHeader hue>).
export const NAV = [
	{ group: null, items: [{ href: '/', label: 'Home', icon: House, hue: 224 }] },
	{
		group: 'Plan',
		items: [
			{ href: '/tasks', label: 'Tasks', icon: ListChecks, hue: 212 },
			{ href: '/calendar', label: 'Calendar', icon: CalendarDays, hue: 196 },
			{ href: '/projects', label: 'Projects', icon: FolderKanban, hue: 258 }
		]
	},
	{
		group: 'Grow',
		items: [
			{ href: '/habits', label: 'Habits', icon: Flame, hue: 172 },
			{ href: '/focus', label: 'Focus', icon: Timer, hue: 238 },
			{ href: '/learning', label: 'Learning', icon: GraduationCap, hue: 186 },
			{ href: '/books', label: 'Books', icon: BookOpen, hue: 216 },
			{ href: '/journal', label: 'Journal', icon: NotebookPen, hue: 40 }
		]
	},
	{
		group: 'Review',
		items: [
			{ href: '/progress', label: 'Progress', icon: ChartNoAxesCombined, hue: 204 },
			{ href: '/graph', label: 'Graph', icon: Waypoints, hue: 266 }
		]
	}
];

export const SECTIONS = NAV.flatMap((g) => g.items);
/** The section an app path belongs to (for its hue/icon). */
export const sectionFor = (path) => SECTIONS.find((s) => (s.href === '/' ? path === '/' : path.startsWith(s.href)));
