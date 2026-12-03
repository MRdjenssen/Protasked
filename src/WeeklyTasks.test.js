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

const record = (data) => ({ id: 'one', data: () => data });
const task = { title: 'Reinig de stofzuigers', scheduledDate: '2026-12-03', priority: 'medium', completedAt: null };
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
function render(user = worker, admin = false, initialDate) {
    act(() => root.render(<WeeklyTasks db={{}} appId="demo" user={user} admin={admin} initialDate={initialDate} />));
}
function button(label) {
    return [...container.querySelectorAll('button')].find(item => item.textContent === label);
}

test('admin can add a weekly task from an existing calendar day', async () => {
    mockTasks([]);
    render({ uid: 'admin' }, true, '2026-12-04');
    act(() => button('+ Weektaak').click());
    const input = container.querySelector('input[maxlength]');
    expect(container.querySelector('input[type=date]').value).toBe('2026-12-04');
    act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Wasstraat inspecteren');
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(addDoc).toHaveBeenCalledWith('artifacts/demo/public/data/weekly_tasks', expect.objectContaining({
        createdBy: 'admin', scheduledDate: '2026-12-04', title: 'Wasstraat inspecteren', completedAt: null
    }));
});

test('worker checkoff updates a shared record with the worker identity', async () => {
    mockTasks([task]);
    const tx = {
        get: jest.fn().mockResolvedValue({ exists: () => true, data: () => task }),
        update: jest.fn()
    };
    runTransaction.mockImplementation((db, action) => action(tx));
    render();
    await act(async () => container.querySelector('input[type=checkbox]').click());
    expect(tx.update).toHaveBeenCalledWith('artifacts/demo/public/data/weekly_tasks/one', {
        completedAt: 'server-time', completedByUid: worker.uid, completedByName: worker.name
    });
});

test('another worker sees the shared completion but cannot undo it', () => {
    mockTasks([], [{ ...task, completedAt: { toDate: () => new Date() }, completedByUid: worker.uid, completedByName: worker.name }]);
    render({ uid: 'worker-2' });
    const checkbox = container.querySelector('input[type=checkbox]');
    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(true);
    expect(container.textContent).toContain('Afgevinkt door Testwerker');
});
