const dayMs = 86_400_000;
export const automaticDailyPlanningDays = 14;

const dayNumber = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs;

// Preserve the admin calendar's existing Firestore document IDs: they were
// generated from local midnight, not the current time on the tablet.
export function dailyScheduleDocumentKey(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).toISOString().slice(0, 10);
}

export function isInAutomaticPlanningWindow(date, today) {
    const daysAhead = dayNumber(date) - dayNumber(today);
    return daysAhead >= 0 && daysAhead <= automaticDailyPlanningDays;
}

export function shouldTaskAppearOn(task, date) {
    const start = new Date(task.startDate + 'T00:00:00');
    const days = dayNumber(date) - dayNumber(start);
    if (!Number.isFinite(days) || days < 0) return false;

    const months = (date.getFullYear() - start.getFullYear()) * 12 + date.getMonth() - start.getMonth();
    const sameDayOfMonth = date.getDate() === start.getDate();
    switch (task.repeatRule?.type) {
        case 'daily': return true;
        case 'bi-daily': return days % 2 === 0;
        case 'weekly': return days % 7 === 0;
        case 'bi-weekly': return days % 14 === 0;
        case 'monthly': return sameDayOfMonth;
        case 'bi-monthly': return sameDayOfMonth && months % 2 === 0;
        case 'yearly': return sameDayOfMonth && months % 12 === 0;
        case 'bi-yearly': return sameDayOfMonth && months % 24 === 0;
        default: return days === 0;
    }
}

export function resolveWorkerDailyTasks({ savedTasks, templates, date, today }) {
    // Even an intentionally empty day is an override, not a missing schedule.
    if (savedTasks !== null) return savedTasks;
    if (!isInAutomaticPlanningWindow(date, today)) return [];
    return templates.filter(task => task.isOneOff !== true && shouldTaskAppearOn(task, date));
}
