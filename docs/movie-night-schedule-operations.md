# Schedule Movie Night — operational boundary

The implementation extends the existing Movie Night board, invitation acceptance and Watch Party creation dialog. It does not create rooms automatically or change participant entitlements.

- Only an authenticated owner with current Ultra can schedule/reschedule/activate. Cancellation, archive and deletion remain available after downgrade.
- A selected film is required. Input is device-local time converted to UTC epoch milliseconds. Technical bounds: 15 minutes to 90 days ahead. Internal reminder lead: 10 minutes; actual timing depends on cron cadence.
- Schedule token is the board revision at creation. Board transactions reject stale revisions; reopening/archiving invalidates the schedule. Activation sets active once and exposes existing room preparation. It does not claim that a Watch Party room exists.
- Existing friend invitations happen during planning; participants accept explicitly before voting. Scheduling uses that accepted member set and current friendship/block checks for notifications. No email or new notification provider.
- Jobs at movieNightScheduleJobs are server-only, indexed by dueAt, processed in batches of 50. Write-before-CAS can leave inert jobs; worker checks the board token and discards them. Notification IDs contain owner, board, schedule token and phase. Transactions preserve read state on retry. Queue postponement cannot recreate a job another worker removed.
- Downgrade pauses activation/delivery and postpones the job by one hour. The saved time is retained. Owners can cancel or manually activate a due schedule after restoring Ultra. Failed notification delivery leaves the job for retry; already-active boards do not activate twice.
- A previously delivered notification may remain as history after reschedule/cancel; its link reads current authorized board state. It never grants room access. Current-token notifications and jobs are included in existing board/account cleanup; obsolete jobs self-prune.

Deployment follow-up (NOT performed in this task): deploy Firebase rules/index, configure an authenticated periodic GET to /api/cron/movie-nights using the existing CRON_SECRET, typically every minute, and monitor non-200 responses/backlog. Without this, automatic reminders/activation do not run; the owner can activate a due schedule manually. Do not expose CRON_SECRET to the browser.

NOT RUN: Firebase emulator/rules, deployed cron, live-account scheduling, Redis multi-instance and LiveKit UAT. Local mock/unit/component tests do not prove provider or production readiness.
