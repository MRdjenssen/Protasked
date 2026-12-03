import { addCalendarDays, amsterdamDateKey, buildWeeklySchedule, isoWeekOf, mondayOf } from './weeklyTaskSchedule';

const task = (id, scheduledWeek, completedDate = null) =>
    ({ id, title: id, priority: 'medium', scheduledWeek, completedDate });

test('resolves weekly boundaries in Amsterdam and ISO week numbers across years', () => {
    expect(mondayOf('2026-12-06')).toBe('2026-11-30');
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(amsterdamDateKey(new Date('2026-12-06T22:59:59Z'))).toBe('2026-12-06');
    expect(amsterdamDateKey(new Date('2026-12-06T23:00:00Z'))).toBe('2026-12-07');
    expect(amsterdamDateKey(new Date('2026-03-29T22:00:00Z'))).toBe('2026-03-30');
    expect(addCalendarDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(isoWeekOf('2026-12-28')).toEqual({ year: '2026', week: 53 });
    expect(isoWeekOf('2027-01-04')).toEqual({ year: '2027', week: 1 });
    expect(isoWeekOf('2025-12-29')).toEqual({ year: '2026', week: 1 });
});

test('one checklist includes all tasks for the week, even with repeated titles', () => {
    const monday = '2026-11-30';
    const tasks = [task('a', monday), { ...task('b', monday), title: 'a' }, task('c', '2026-12-07')];
    const week = buildWeeklySchedule(tasks, monday, monday);
    expect(week.map(item => item.id)).toEqual(['a', 'b']);
    expect(week[0]).toMatchObject({ carriedOver: false, doneThisWeek: false });
});

test('unfinished work rolls forward once even after skipped weeks', () => {
    expect(buildWeeklySchedule([task('clean', '2026-11-23')], '2026-12-14', '2026-12-14'))
        .toMatchObject([{ id: 'clean', carriedOver: true }]);
});

test('completed work stays in its completion week without rolling again', () => {
    const tasks = [task('clean', '2026-11-23', '2026-12-06')];
    expect(buildWeeklySchedule(tasks, '2026-11-23', '2026-12-07')[0].doneThisWeek).toBe(false);
    expect(buildWeeklySchedule(tasks, '2026-11-30', '2026-12-07')[0].doneThisWeek).toBe(true);
    expect(buildWeeklySchedule(tasks, '2026-12-07', '2026-12-07')).toEqual([]);
});

test('planning ahead shows scheduled work but not speculative rollover', () => {
    const tasks = [task('open', '2026-11-30'), task('planned', '2026-12-07')];
    const week = buildWeeklySchedule(tasks, '2026-12-07', '2026-11-30');
    expect(week.map(item => item.id)).toEqual(['planned']);
});
