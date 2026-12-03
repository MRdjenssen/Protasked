const fs = require('fs');
const path = require('path');
const appPath = path.join(__dirname, '..', 'src', 'App.js');
let app = fs.readFileSync(appPath, 'utf8');
if (app.includes('const WEEKLY_TASK_LAYOUT = true;')) process.exit(0);

function replace(before, after) {
  if (!app.includes(before)) throw new Error('Weekly layout anchor missing: ' + before.slice(0, 100));
  app = app.replace(before, after);
}

replace('const DAILY_TASK_TABLET_TWEAKS = true;', 'const DAILY_TASK_TABLET_TWEAKS = true;\nconst WEEKLY_TASK_LAYOUT = true;');
replace('    const allTasksEmpty = !isLoading && dailyTasks.length === 0;',
  '    const regularTasksEmpty = !isLoading && regularTasks.length === 0;');
replace(
  '                    {isLoading ? <div className="p-8 text-center">Taken laden...</div> : allTasksEmpty ? (',
  `                    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:gap-6" data-weekly-layout={WEEKLY_TASK_LAYOUT}>
                        <div className="min-w-0 space-y-4">
                            <WeeklyTasks db={db} appId={appId} user={user} />
                            {extraTasks.length > 0 && <div className="rounded-xl bg-white p-4 shadow-lg dark:bg-slate-800">
                                <TaskSection title="Eerder ingeplande losse taken" tasks={extraTasks} icon={<Flag size={20}/>} onToggle={toggleCompletion} highlight />
                            </div>}
                        </div>
                        {isLoading ? <div className="p-8 text-center">Taken laden...</div> : regularTasksEmpty ? (`
);
replace(
  `                        <div className="grid grid-cols-2 gap-4 lg:gap-6">
                            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-indigo-100 dark:border-indigo-900/40 p-4 sm:p-6">
                                <TaskSection title="Taken voor vandaag" subtitle="Extra losse taken voor deze datum" tasks={extraTasks} icon={<Flag size={20}/>} onToggle={toggleCompletion} emptyText="Geen extra losse taken." highlight />
                            </div>
                            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg p-4 sm:p-6 space-y-6">`,
  '                            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg p-4 sm:p-6 space-y-6">'
);
replace(
  '                            </div>\n                        </div>\n                    )}\n                </>',
  '                            </div>\n                        )}\n                    </div>\n                </>'
);
replace('const DailyTaskEditorModal = ({ db, user, selectedDate, closeModal, setError }) => {',
  'const DailyTaskEditorModal = ({ db, user, selectedDate, openWeekly, closeModal, setError }) => {');
replace(`    const handleAddOneOffTask = () => {
        const newTask = { id: crypto.randomUUID(), text: '', priority: 'medium', isOneOff: true };
        setDailyData(prev => ({ ...prev, tasks: [...prev.tasks, newTask] }));
        setEditingTaskId(newTask.id);
    };

`, '');
replace('Extra losse taken</h3>', 'Eerder ingeplande losse taken</h3>');
replace('Eenmalige taken voor deze specifieke dag. Geen dagdeel nodig.',
  'Bestaande losse taken blijven hier staan. Nieuwe taken plan je bij Weektaken.');
replace('<button onClick={handleAddOneOffTask} className="btn-primary flex items-center gap-2 flex-shrink-0"><Plus size={16}/> Losse taak</button>',
  '<button onClick={openWeekly} className="btn-primary flex items-center gap-2 flex-shrink-0"><ListOrdered size={16}/> Weektaken</button>');

fs.writeFileSync(appPath, app);
