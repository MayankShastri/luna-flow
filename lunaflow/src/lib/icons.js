import {
	Sun, Gauge, Grid3x3, ChartColumn, AlarmClock, Moon, Flame, ListChecks, Table2, CalendarDays,
	GraduationCap, FileText, Timer, NotebookPen, Sparkles, Link, House, LayoutDashboard, BookOpen,
	Briefcase, Palette, Code, Heart, Settings, Plus, Search, Menu, X, GripVertical, Trash, Pencil
} from '@lucide/svelte';

// Keyed by the short names stored in the DB (pages.icon) and widgets/types.js.
export const ICONS = {
	sun: Sun, gauge: Gauge, grid: Grid3x3, chart: ChartColumn, alarm: AlarmClock, moon: Moon,
	flame: Flame, check: ListChecks, table: Table2, calendar: CalendarDays, cap: GraduationCap,
	file: FileText, timer: Timer, pen: NotebookPen, sparkles: Sparkles, link: Link,
	home: House, layout: LayoutDashboard, book: BookOpen, work: Briefcase, art: Palette, code: Code, heart: Heart
};
export const PAGE_ICONS = ['home', 'layout', 'book', 'cap', 'work', 'art', 'code', 'heart', 'calendar', 'flame', 'moon', 'sparkles'];
export { Settings, Plus, Search, Menu, X, GripVertical, Trash, Pencil };
