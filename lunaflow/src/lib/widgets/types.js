// Fixed widget menu. `items` = what the user may customize (one per line), or null.
// `icon` is a key in $lib/icons.js; `width` is the default column span (1-3).
export const TYPES = {
	agenda: { label: 'Today', icon: 'sun', desc: 'Classes, events and deadlines for today and tomorrow', items: null },
	stats: { label: 'Stats', icon: 'gauge', desc: 'Key numbers: habits, focus, attendance, learning', items: null, width: 3 },
	heatmap: { label: 'Activity', icon: 'grid', desc: 'GitHub-style year of activity', items: null, width: 3 },
	charts: { label: 'Charts', icon: 'chart', desc: 'Focus, habits and attendance over time', items: null, width: 2 },
	deadlines: { label: 'Deadlines', icon: 'alarm', desc: 'Everything due in the next two weeks', items: null },
	semester: { label: 'Semester', icon: 'moon', desc: 'How far through the semester you are', items: null },
	habits: { label: 'Habit grid', icon: 'flame', desc: 'Daily checkboxes with streaks', items: 'Habits', defaults: ['Drink water', 'Exercise', 'Meditate'], width: 2 },
	todo: { label: 'To-do', icon: 'check', desc: 'Today / this week / this month', items: null },
	tracker: { label: 'Tracker table', icon: 'table', desc: 'Projects and courses with status', items: 'Tags', defaults: [], width: 2 },
	timetable: { label: 'Timetable', icon: 'calendar', desc: 'Weekly classes and attendance', items: null },
	learning: { label: 'Learning', icon: 'cap', desc: 'Progress from Pi Learn', items: null },
	notes: { label: 'Obsidian notes', icon: 'file', desc: 'Recently edited notes in your vault', items: null },
	timer: { label: 'Timer', icon: 'timer', desc: 'Pomodoro and stopwatch', items: null },
	journal: { label: 'Journal', icon: 'pen', desc: 'Daily prompts and mood', items: 'Prompts', defaults: ['What was my most positive moment today?'] },
	reflections: { label: 'Reflections', icon: 'sparkles', desc: 'Grateful / intentions / goals', items: 'Columns', defaults: ['Grateful', 'Intentions', 'Goals'] },
	embed: { label: 'Embed', icon: 'link', desc: 'Spotify, YouTube or any page', items: 'URL', defaults: [] }
};
