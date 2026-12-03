import { dailyScheduleDocumentKey, isInAutomaticPlanningWindow, resolveWorkerDailyTasks, shouldTaskAppearOn } from './dailyTaskSchedule';

const local = (month, day, hour = 12) => new Date(2026, month - 1, day, hour);
const fixture = { id: 'fixed', startDate: '2026-12-03', repeatRule: { type: 'daily' } };
const choose = (savedTasks, date, today = local(12, 3)) =>
    resolveWorkerDailyTasks({ savedTasks, templates: [fixture, { ...fixture, isOneOff: true }], date, today });

test('an unpublished day uses fixed templates today and up to 14 days ahead', () => {
    expect(choose(null, local(12, 3))).toEqual([fixture]);
    expect(choose(null, local(12, 17))).toEqual([fixture]);
    expect(choose(null, local(12, 18))).toEqual([]);
    expect(choose(null, local(12, 2))).toEqual([]);
});

test('the planning window advances each day, even across months', () => {
    expect(isInAutomaticPlanningWindow(local(12, 18), local(12, 4))).toBe(true);
    expect(isInAutomaticPlanningWindow(new Date(2027, 0, 10), local(12, 27))).toBe(true);
});

test('saved schedules win, including intentionally empty days and old extras', () => {
    const saved = [{ id: 'legacy', isOneOff: true }];
    expect(choose(saved, local(12, 20))).toBe(saved);
    expect(choose([], local(12, 3))).toEqual([]);
});

test('the tablet and admin use the same previously published day document', () => {
    expect(dailyScheduleDocumentKey(local(12, 3))).toBe(local(12, 3, 0).toISOString().slice(0, 10));
    expect(dailyScheduleDocumentKey(local(12, 3, 1))).toBe(dailyScheduleDocumentKey(local(12, 3, 23)));
});

test('one-offs and recurring schedules use calendar days across daylight saving', () => {
    const task = type => ({ startDate: '2026-03-27', repeatRule: { type } });
    expect(shouldTaskAppearOn(task('none'), local(3, 27))).toBe(true);
    expect(shouldTaskAppearOn(task('none'), local(3, 28))).toBe(false);
    expect(shouldTaskAppearOn(task('daily'), local(3, 26))).toBe(false);
    expect(shouldTaskAppearOn(task('bi-daily'), local(3, 29))).toBe(true);
    expect(shouldTaskAppearOn(task('bi-weekly'), local(4, 10))).toBe(true);
    expect(shouldTaskAppearOn(task('bi-monthly'), local(5, 27))).toBe(true);
});
