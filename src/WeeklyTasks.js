import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle, Circle } from 'lucide-react';
import { addDoc, collection, doc, onSnapshot, query, runTransaction, serverTimestamp, Timestamp, where } from 'firebase/firestore';
import { addCalendarDays, amsterdamDateKey, buildWeeklySchedule, isoWeekOf, mondayOf } from './weeklyTaskSchedule';

const formatDay = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'UTC' });
const labelDate = (key) => formatDay.format(new Date(key + 'T00:00:00Z'));
const labelWeek = (monday) => {
    const { year, week } = isoWeekOf(monday);
    return 'Week ' + week + ' · ' + year;
};
const priorities = { low: 'Laag', medium: 'Normaal', high: 'Hoog' };
const linkClass = 'px-2 py-2 text-sm font-semibold text-sky-700 dark:text-sky-300 disabled:opacity-50';

export default function WeeklyTasks({ db, appId, user, admin = false, initialWeek }) {
    const path = 'artifacts/' + appId + '/public/data/weekly_tasks';
    const [today, setToday] = useState(amsterdamDateKey);
    const currentMonday = mondayOf(today);
    const [selectedWeek, setSelectedWeek] = useState(() => initialWeek || null);
    const monday = (admin && selectedWeek) || currentMonday;
    const [loaded, setLoaded] = useState({});
    const [loadError, setLoadError] = useState(false);
    const [actionError, setActionError] = useState('');
    const [pending, setPending] = useState(false);
    const [form, setForm] = useState(null);
    const [removeId, setRemoveId] = useState(null);

    useEffect(() => {
        const refresh = () => setToday(amsterdamDateKey());
        const timer = setInterval(refresh, 15_000);
        window.addEventListener('focus', refresh);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', refresh);
        };
    }, []);

    useEffect(() => {
        setLoadError(false);
        // Include all records closed during or after the viewed week so past
        // weeks can show work that was still open then. Filter the exact local
        // week in buildWeeklySchedule; the query cutoff is safely before midnight.
        const earliest = Timestamp.fromDate(new Date(addCalendarDays(monday, -1) + 'T00:00:00Z'));
        const taskCollection = collection(db, path);
        const snapshotTasks = (snapshot) => snapshot.docs.map(record => {
            const data = record.data({ serverTimestamps: 'estimate' });
            return { ...data, id: record.id, completedDate: data.completedAt ? amsterdamDateKey(data.completedAt.toDate()) : null };
        });
        const onError = () => setLoadError(true);
        const stopOpen = onSnapshot(query(taskCollection, where('completedAt', '==', null)), snapshot => {
            setLoaded(previous => ({ ...previous, open: snapshotTasks(snapshot) }));
        }, onError);
        const stopCompleted = onSnapshot(query(taskCollection, where('completedAt', '>=', earliest)), snapshot => {
            setLoaded(previous => ({ ...previous, completed: { monday, tasks: snapshotTasks(snapshot) } }));
        }, onError);
        return () => { stopOpen(); stopCompleted(); };
    }, [db, path, monday]);

    const schedule = useMemo(() => {
        const byId = new Map((loaded.open || []).map(task => [task.id, task]));
        if (loaded.completed?.monday === monday) loaded.completed.tasks.forEach(task => byId.set(task.id, task));
        return buildWeeklySchedule([...byId.values()], monday, currentMonday);
    }, [loaded, monday, currentMonday]);
    const ready = Boolean(loaded.open && loaded.completed?.monday === monday && !loadError);

    const changeWeek = (offset) => {
        const next = addCalendarDays(monday, offset * 7);
        setSelectedWeek(next === currentMonday ? null : next);
        setForm(null);
        setRemoveId(null);
    };

    const perform = async (action, failure) => {
        if (pending) return;
        setPending(true);
        setActionError('');
        try { await action(); } catch { setActionError(failure); } finally { setPending(false); }
    };

    const save = (event) => {
        event.preventDefault();
        if (!form.title.trim()) return;
        const changes = { title: form.title.trim(), scheduledWeek: form.scheduledWeek, priority: form.priority };
        perform(async () => {
            if (form.id) {
                const ref = doc(db, path, form.id);
                await runTransaction(db, async tx => {
                    const snapshot = await tx.get(ref);
                    if (!snapshot.exists() || snapshot.data().completedAt) throw new Error('Task is no longer open');
                    tx.update(ref, changes);
                });
            } else {
                await addDoc(collection(db, path), {
                    ...changes, createdBy: user.uid, createdAt: serverTimestamp(),
                    completedAt: null, completedByUid: null, completedByName: null
                });
            }
            const week = changes.scheduledWeek;
            if (!form.id || week !== form.originalWeek) setSelectedWeek(week === currentMonday ? null : week);
            setForm(null);
        }, 'De weektaak kon niet worden opgeslagen. Probeer het opnieuw.');
    };

    const toggle = (task) => {
        if (monday !== mondayOf(amsterdamDateKey())) return;
        perform(async () => {
            const ref = doc(db, path, task.id);
            await runTransaction(db, async tx => {
                const snapshot = await tx.get(ref);
                if (!snapshot.exists()) throw new Error('Task was removed');
                const latest = snapshot.data();
                if (task.doneThisWeek) {
                    if (latest.completedByUid !== user.uid || !latest.completedAt ||
                        mondayOf(amsterdamDateKey(latest.completedAt.toDate())) !== monday) return;
                    tx.update(ref, { completedAt: null, completedByUid: null, completedByName: null });
                } else if (!latest.completedAt && latest.scheduledWeek && latest.scheduledWeek <= monday) {
                    tx.update(ref, {
                        completedAt: serverTimestamp(), completedByUid: user.uid,
                        completedByName: typeof user.name === 'string' && user.name.length > 0 && user.name.length <= 120 ? user.name : 'Medewerker'
                    });
                }
            });
        }, 'Afvinken is niet gelukt. Controleer je verbinding en probeer het opnieuw.');
    };

    const remove = (id) => perform(async () => {
        const ref = doc(db, path, id);
        await runTransaction(db, async tx => {
            const snapshot = await tx.get(ref);
            if (!snapshot.exists() || snapshot.data().completedAt) throw new Error('Task is no longer open');
            tx.delete(ref);
        });
        setRemoveId(null);
    }, 'De weektaak kon niet worden verwijderd.');

    return (
        <section className="min-w-0 rounded-xl border border-indigo-100 bg-white p-3 shadow-lg dark:border-indigo-900/40 dark:bg-slate-800 sm:p-5" aria-label="Weektaken">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h2 className="text-xl font-bold text-slate-800 dark:text-white">Weektaken</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-300">Taken kunnen de hele week worden afgevinkt. Open taken schuiven door naar de volgende week.</p>
                </div>
                {admin && <button type="button" className="btn-primary" disabled={pending || !ready} onClick={() => {
                    setRemoveId(null);
                    setForm({
                        title: '', priority: 'medium',
                        scheduledWeek: monday
                    });
                }}>+ Weektaak</button>}
            </div>
            {admin && <div className="my-3 flex flex-wrap items-center gap-x-3">
                <button type="button" className={linkClass} disabled={pending} aria-label="Vorige week" onClick={() => changeWeek(-1)}>‹</button>
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-100">{labelWeek(monday)} <span className="block font-normal">{labelDate(monday)} t/m {labelDate(addCalendarDays(monday, 6))}</span></span>
                <button type="button" className={linkClass} disabled={pending} aria-label="Volgende week" onClick={() => changeWeek(1)}>›</button>
                {monday !== currentMonday && <button type="button" className={linkClass} disabled={pending} onClick={() => {
                    setSelectedWeek(null); setForm(null); setRemoveId(null);
                }}>Deze week</button>}
            </div>}
            {loadError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">Weektaken konden niet worden geladen.</p>}
            {actionError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{actionError}</p>}
            {admin && form && <form onSubmit={save} className="mb-4 flex flex-wrap items-end gap-3 rounded-lg bg-slate-100 p-3 dark:bg-slate-700">
                <label className="min-w-0 grow text-sm">Taak<input className="input-style block w-full" required maxLength={200} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
                <fieldset className="text-sm">
                    <legend>Ingeplande week</legend>
                    <div className="flex items-center gap-2">
                        <button type="button" className={linkClass} disabled={pending} aria-label="Plan een week eerder"
                            onClick={() => setForm({ ...form, scheduledWeek: addCalendarDays(form.scheduledWeek, -7) })}>‹</button>
                        <output aria-live="polite">{labelWeek(form.scheduledWeek)}</output>
                        <button type="button" className={linkClass} disabled={pending} aria-label="Plan een week later"
                            onClick={() => setForm({ ...form, scheduledWeek: addCalendarDays(form.scheduledWeek, 7) })}>›</button>
                    </div>
                </fieldset>
                <label className="text-sm">Prioriteit<select className="input-style block" value={form.priority} onChange={event => setForm({ ...form, priority: event.target.value })}>{Object.entries(priorities).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
                <button type="submit" className="btn-primary" disabled={pending || !ready}>Opslaan</button>
                <button type="button" className={linkClass} disabled={pending} onClick={() => setForm(null)}>Annuleren</button>
            </form>}
            {!ready && !loadError && <p role="status" className="text-sm text-slate-500">Weektaken laden…</p>}
            {ready && (schedule.length === 0 ?
                <p className="text-sm text-slate-500 dark:text-slate-400">Geen taken voor deze week.</p> :
                <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700" aria-label="Taken voor deze week">
                    {schedule.map(task => <li key={task.id} className="flex flex-wrap items-center gap-x-2 py-1 text-slate-800 dark:text-slate-100">
                        {admin ? <WeeklyTaskDetails task={task} /> :
                            <button type="button" role="checkbox" aria-checked={task.doneThisWeek} aria-label={task.title}
                                className="group flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-left enabled:hover:bg-slate-50 enabled:dark:hover:bg-slate-700/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-default"
                                disabled={pending || monday !== currentMonday || (task.doneThisWeek && task.completedByUid !== user.uid)}
                                onClick={() => toggle(task)}>
                                {task.doneThisWeek ?
                                    <CheckCircle aria-hidden="true" size={24} className="shrink-0 text-green-500" /> :
                                    <Circle aria-hidden="true" size={24} className="shrink-0 text-slate-400 dark:text-slate-500 group-enabled:group-hover:text-sky-500" />}
                                <WeeklyTaskDetails task={task} />
                            </button>}
                        {admin && !task.completedDate && <>
                            <button type="button" className={linkClass} disabled={pending} onClick={() => {
                                setRemoveId(null); setForm({ ...task, originalWeek: task.scheduledWeek });
                            }}>Bewerken</button>
                            <button type="button" className={linkClass} disabled={pending} onClick={() => setRemoveId(task.id)}>Verwijderen</button>
                        </>}
                        {removeId === task.id && <div className="w-full text-sm">Weektaak verwijderen?{' '}
                            <button type="button" className={linkClass} disabled={pending} onClick={() => remove(task.id)}>Ja, verwijderen</button>
                            <button type="button" className={linkClass} disabled={pending} onClick={() => setRemoveId(null)}>Annuleren</button>
                        </div>}
                    </li>)}
                </ul>)}
        </section>
    );
}


function WeeklyTaskDetails({ task }) {
    return (
        <span className="min-w-0 grow break-words">
            <span className={task.doneThisWeek ? 'line-through' : ''}>{task.title}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-300">
                {task.doneThisWeek ? 'Afgevinkt door ' + task.completedByName :
                    (task.carriedOver ? 'Doorgeschoven · ' : '') + (priorities[task.priority] || priorities.medium)}
            </span>
        </span>
    );
}
