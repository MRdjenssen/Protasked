import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { addDoc, onSnapshot, runTransaction } from 'firebase/firestore';
import WeeklyTasks from './WeeklyTasks';

jest.mock('firebase/firestore', () => ({
    addDoc: jest.fn().mockResolvedValue({}),
    collection: (db, path) => path,
    doc: (db, path, id) => path + '/' + id,
    onSnapshot: jest.fn(),
    query: (path, condition) => condition,
    runTransaction: jest.fn(),
    serverTimestamp: () => 'server-time',
    Timestamp: { fromDate: (date) => date },
    where: (field, comparison) => comparison
}));

const record = (data) => ({ id: data.testId || 'one', data: () => data });
const task = { title: 'Reinig de stofzuigers', scheduledWeek: '2026-11-30', priority: 'medium', completedAt: null };
const worker = { uid: 'worker-1', name: 'Testwerker' };
let container;
let root;

beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-03T13:00:00Z'));
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.clearAllMocks();
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    jest.useRealTimers();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function mockTasks(open, completed = []) {
    onSnapshot.mockImplementation((comparison, handleSnapshot) => {
        handleSnapshot({ docs: (comparison === '==' ? open : completed).map(record) });
        return () => {};
    });
}
function render(user = worker, admin = false, initialWeek) {
    act(() => root.render(<WeeklyTasks db={{}} appId="demo" user={user} admin={admin} initialWeek={initialWeek} />));
}
function button(label) {
    return [...container.querySelectorAll('button')].find(item => item.textContent === label);
}

test('admin schedules a task for an entire week without selecting a day', async () => {
    mockTasks([]);
    render({ uid: 'admin' }, true, '2026-11-30');
    act(() => button('+ Weektaak').click());
    const input = container.querySelector('input[maxlength]');
    expect(container.querySelector('input[type=date]')).toBeNull();
    expect(container.querySelector('output').textContent).toBe('Week 49 · 2026');
    act(() => container.querySelector('[aria-label="Plan een week later"]').click());
    expect(container.querySelector('output').textContent).toBe('Week 50 · 2026');
    act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Wasstraat inspecteren');
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(addDoc).toHaveBeenCalledWith('artifacts/demo/public/data/weekly_tasks', expect.objectContaining({
        createdBy: 'admin', scheduledWeek: '2026-12-07', title: 'Wasstraat inspecteren', completedAt: null
    }));
});

test('clicking the task title checks off the shared task with the worker identity', async () => {
    mockTasks([task]);
    const tx = {
        get: jest.fn().mockResolvedValue({ exists: () => true, data: () => task }),
        update: jest.fn()
    };
    runTransaction.mockImplementation((db, action) => action(tx));
    render();
    await act(async () => [...container.querySelector('[role=checkbox]').querySelectorAll('span')].find(
        span => span.textContent === task.title
    ).click());
    expect(tx.update).toHaveBeenCalledWith('artifacts/demo/public/data/weekly_tasks/one', {
        completedAt: 'server-time', completedByUid: worker.uid, completedByName: worker.name
    });
});

test('another worker sees the shared completion but cannot undo it', () => {
    mockTasks([], [{ ...task, completedAt: { toDate: () => new Date() }, completedByUid: worker.uid, completedByName: worker.name }]);
    render({ uid: 'worker-2' });
    const checkbox = container.querySelector('[role=checkbox]');
    expect(checkbox.getAttribute('aria-checked')).toBe('true');
    expect(checkbox.disabled).toBe(true);
    expect(container.textContent).toContain('Afgevinkt door Testwerker');
});

test('the checklist stays available through Sunday and rolls over on Amsterdam Monday', () => {
    jest.setSystemTime(new Date('2026-12-06T22:59:50Z'));
    mockTasks([task]);
    render();
    expect(container.querySelector('[aria-label="Taken voor deze week"] li')).not.toBeNull();
    expect(container.querySelector('[role=checkbox]').disabled).toBe(false);
    expect(container.textContent).not.toContain('Doorgeschoven');
    act(() => jest.advanceTimersByTime(15_000));
    expect(container.querySelectorAll('[role=checkbox]')).toHaveLength(1);
    expect(container.textContent).toContain('Doorgeschoven');
});

test('clicking the round icon calls the same checkoff action once', async () => {
    mockTasks([task]);
    runTransaction.mockResolvedValue(undefined);
    render();
    const button = container.querySelector('[role=checkbox]');
    expect(button.getAttribute('aria-checked')).toBe('false');
    expect(button.querySelector('svg circle')).not.toBeNull();
    await act(async () => button.querySelector('svg').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(runTransaction).toHaveBeenCalledTimes(1);
});

test('workers see only this week, without the week number or navigation', () => {
    mockTasks([task, { ...task, title: 'Volgende week', scheduledWeek: '2026-12-07', testId: 'future' }]);
    render(worker, false, '2026-12-07');
    expect(container.querySelectorAll('[role=checkbox]')).toHaveLength(1);
    expect(container.querySelector('[role=checkbox]').textContent).toContain(task.title);
    expect(container.textContent).not.toContain('Week 49');
    expect(container.querySelector('[aria-label="Vorige week"]')).toBeNull();
    expect(container.querySelector('[aria-label="Volgende week"]')).toBeNull();
});

test('admins can still navigate weeks', () => {
    mockTasks([]);
    render({ uid: 'admin' }, true);
    expect(container.textContent).toContain('Week 49');
    act(() => container.querySelector('[aria-label="Volgende week"]').click());
    expect(container.textContent).toContain('Week 50');
});
