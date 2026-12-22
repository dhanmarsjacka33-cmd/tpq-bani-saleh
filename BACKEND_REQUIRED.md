# Backend work required to complete the Mutabaah improvements

The GitHub repository currently contains only the static frontend (`index.html`), PWA manifest, and service worker. The frontend calls a Google Apps Script deployment through `API_URL`, but the Apps Script source and spreadsheet schema are not present here. The following items therefore cannot be safely implemented or verified from this repository alone.

## P0 — data safety and access control

1. **Server-side role authorization**
   - Enforce teacher/admin/student permissions inside every Apps Script action.
   - A student session must only read that student's own profile, attendance, points, setoran, and report.
   - Do not rely on hidden frontend menu items as an authorization boundary.
2. **Credential handling**
   - Do not return a student's PIN in `getInitialData` or any roster response.
   - Store/verify credentials using an appropriate one-way hash and rate-limit PIN attempts.
3. **Attendance integrity**
   - Validate the teacher's allowed class/assignment on the server.
   - Upsert only the submitted roster records for the selected date/session; a filtered class save must never overwrite another class.
   - Prevent duplicate attendance by a stable key such as student ID + date + session.
   - Record who made or corrected each attendance entry.
4. **Student archival**
   - Add a soft-archive/deactivate action with a status and effective date.
   - Never hard-delete student rows that are referenced by attendance, setoran, points, or reports.
   - Keep historical class/group assignments so past reports do not change when a student moves.

## P1 — complete student and learning data

1. **Student profile fields**
   - Keep a permanent student ID.
   - Add gender, date/place of birth, parent/guardian names, guardian WhatsApp, enrollment date, academic year, status, and assigned class/group/teacher as appropriate.
   - Make optional fields explicitly optional and validate required fields server-side.
2. **Setoran entries**
   - Accept a learning date, student ID, teacher ID, type/subtype, structured material details, fluency result, notes, and an idempotency key.
   - Add a true batch endpoint that accepts different setoran details for different students in one request.
   - Validate Iqra page/jilid and Quran surah/ayat ranges on the server.
3. **Points**
   - Provide one batch operation for per-student point entries.
   - Make repeated submits idempotent so a retry after a timeout cannot duplicate points.
4. **Reports**
   - Add date-range, class, group, student, and learning-type filters to setoran recaps.
   - Return complete period history rather than only a latest-entry summary.
   - Include structured learning progress for Iqra, Quran, memorization, murajaah, and teacher evaluation where those records exist.
   - Distinguish missing assessments from a numeric score of zero.
5. **Audit trail**
   - Record actor, timestamp, action, target ID, and before/after values for profile changes, attendance corrections, point changes, setoran edits, and archival.

## P2 — offline and performance

1. Add a server endpoint that accepts batched records and returns success/failure for each record.
2. Use idempotency keys before enabling offline write queues.
3. Add a reconciliation endpoint for safely syncing queued attendance/setoran after connectivity returns.
4. Apply pagination or date windows to large report queries.

## Verification required after the Apps Script source is available

- Verify the exact response shape and role names returned by `loginAdmin` and `loginSantri`.
- Verify whether `saveAttendance` performs an upsert or appends duplicates.
- Verify whether `saveSetoranMassal`, `savePointsMulti`, and `saveCustomPoints` accept multiple student IDs and are safe to retry.
- Verify the profile update API does not clear a PIN when the PIN field is omitted.
- Verify server-side permissions for every exposed action.
- Run test cases against a copy of the production spreadsheet before deploying any backend change.

**Important:** Until the Apps Script code and schema are reviewed, do not claim that server-side authorization, soft deletion, new profile fields, offline writes, or full report filtering are complete.
