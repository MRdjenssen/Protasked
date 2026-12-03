import { addCalendarDays, amsterdamDateKey, buildWeeklySchedule, mondayOf } from './weeklyTaskSchedule';

const task = (id, scheduledDate, completedDate = null) =>
    ({ id, title: id, priority: 'medium', scheduledDate, completedDate });

test('resolves Monday and the Amsterdam Sunday–Monday boundary', () => {
    expect(mondayOf('2026-12-06')).toBe('2026-11-30');
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(amsterdamDateKey(new Date('2026-12-06T22:59:59Z'))).toBe('2026-12-06');
    expect(amsterdamDateKey(new Date('2026-12-06T23:00:00Z'))).toBe('2026-12-07');
    expect(amsterdamDateKey(new Date('2026-03-29T22:00:00Z'))).toBe('2026-03-30');
    expect(addCalendarDays('2026-12-28', 7)).toBe('2027-01-04');
});

test('lists tasks on their exact weekday without merging same-title tasks', () => {
    const monday = '2026-11-30';
    const tasks = [task('mon', monday), task('thu', '2026-12-03'), task('thu-2', '2026-12-03'), task('sun', '2026-12-06')];
    const week = buildWeeklySchedule(tasks, monday, monday);
    expect(week.map(day => day.tasks.length)).toEqual([1, 0, 0, 2, 0, 0, 1]);
    expect(week[3].tasks[0]).toMatchObject({ carriedOver: false, doneThisWeek: false });
});

test('unfinished work rolls forward once on the same weekday after skipped weeks', () => {
    const week = buildWeeklySchedule([task('clean', '2026-11-26')], '2026-12-14', '2026-12-14');
    expect(week.flatMap(day => day.tasks)).toHaveLength(1);
    expect(week[3]).toMatchObject({ date: '2026-12-17', tasks: [{ id: 'clean', carriedOver: true }] });
});

test('completed work stays in its completion week without rolling again', () => {
    const tasks = [task('clean', '2026-11-26', '2026-12-05')];
    expect(buildWeeklySchedule(tasks, '2026-11-23', '2026-12-07')[3].tasks[0].doneThisWeek).toBe(false);
    expect(buildWeeklySchedule(tasks, '2026-11-30', '2026-12-07')[3].tasks[0].doneThisWeek).toBe(true);
    expect(buildWeeklySchedule(tasks, '2026-12-07', '2026-12-07').flatMap(day => day.tasks)).toEqual([]);
});

test('planning ahead shows scheduled work but not speculative rollover', () => {
    const tasks = [task('open', '2026-12-03'), task('planned', '2026-12-12')];
    const week = buildWeeklySchedule(tasks, '2026-12-07', '2026-11-30');
    expect(week.flatMap(day => day.tasks).map(item => item.id)).toEqual(['planned']);
    expect(week[5].tasks[0].id).toBe('planned');
});
