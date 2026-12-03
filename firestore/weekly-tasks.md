# Enabling Weektaken

The app stores shared tasks at
`artifacts/{appId}/public/data/weekly_tasks/{taskId}`. Admins schedule each
task on a date. Workers see a Monday–Sunday list in **Taken**, and any one
worker can mark a task done for everyone. One open record rolls forward on the
same weekday in Europe/Amsterdam. No background job, document copy, or
database migration is needed. The screen refreshes the week even on a tablet
left open. Existing daily tasks and already scheduled extras are unchanged.

Before enabling this build in production:

1. Back up the current rules and merge the adjacent `weekly-tasks.rules`
   fragment into the existing rules. Do not deploy the fragment by itself.
   Firestore combines matching allow clauses with OR: check all overlapping
   rules for broader access and ensure that users cannot self-assign an admin
   role in their profiles.
2. On staging, verify with an admin and two worker accounts that the admin can
   schedule a task, one worker can check it off, both see the result and the
   second worker cannot overwrite or undo it. Confirm existing schedules,
   orders, manuals and the separate /todo page still work.
3. Deploy the app only after permissions are verified. No production Firestore
   rules or records are changed by opening this PR.
