const dayMs = 86_400_000;
const dateKeyFormat = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit'
});
const parseDateKey = (key) => Date.parse(key + 'T00:00:00Z');

export const amsterdamDateKey = (date = new Date()) => dateKeyFormat.format(date);

export const addCalendarDays = (key, days) =>
    new Date(parseDateKey(key) + days * dayMs).toISOString().slice(0, 10);

export const mondayOf = (key) => {
    const weekday = new Date(parseDateKey(key)).getUTCDay();
    return addCalendarDays(key, -(weekday + 6) % 7);
};

// A task has one shared record, not a fresh copy each Monday. The selected
// week determines where to display it, even if nobody opened the app last week.
export function buildWeeklySchedule(tasks, selectedMonday, currentMonday) {
    const days = Array.from({ length: 7 }, (_, index) => ({
        date: addCalendarDays(selectedMonday, index), tasks: []
    }));
    for (const task of tasks) {
        const originalMonday = mondayOf(task.scheduledDate);
        if (originalMonday > selectedMonday) continue;
        if (selectedMonday > currentMonday && originalMonday !== selectedMonday) continue;

        const completionMonday = task.completedDate ? mondayOf(task.completedDate) : null;
        if (completionMonday && completionMonday < selectedMonday) continue;

        const weekday = (parseDateKey(task.scheduledDate) - parseDateKey(originalMonday)) / dayMs;
        days[weekday].tasks.push({
            ...task,
            doneThisWeek: completionMonday === selectedMonday,
            carriedOver: originalMonday !== selectedMonday
        });
    }
    const priority = { high: 0, medium: 1, low: 2 };
    days.forEach(({ tasks }) => tasks.sort((a, b) =>
        Number(a.doneThisWeek) - Number(b.doneThisWeek) ||
        (priority[a.priority] ?? 1) - (priority[b.priority] ?? 1) ||
        a.title.localeCompare(b.title, 'nl') ||
        a.id.localeCompare(b.id)
    ));
    return days;
}
