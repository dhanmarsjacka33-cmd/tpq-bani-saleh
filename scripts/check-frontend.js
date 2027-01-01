'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const backend = fs.readFileSync(path.join(root, 'Code.gs'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
if (!scripts.length) throw new Error('Tidak ditemukan script inline di index.html.');
const appScript = scripts[scripts.length - 1][1];
new Function(appScript);
const requiredFunctions = [
  'viewSession', 'viewDashboard', 'loadStudentHomeSummary', 'viewProgress', 'loadTodayAttendance', 'getTodayHadirIds', 'updateSetoranMassalSelection', 'clearVisibleSetoranMassalSelection', 'clearAllSetoranMassalSelection', 'selectSetoranMassalPresent', 'syncSetoranMassalSelection', 'syncIndividualSetoranSelectionScope', 'clearVisibleIndividualSetoran', 'replaceAllIndividualSetoran', 'getSetoranMassalDetail', 'loadStudentProgress', 'isProgressFollowUpStudent', 'openProgressFollowUpFilter', 'clearProgressFollowUpFilter',
  'submitSessionAttendance', 'submitSessionSetoran',
  'archiveStudent', 'restoreStudent', 'loadUsers',
  'saveUserAccount', 'deleteUserAccount', 'openStudentEditor',
  'openUserEditor', 'loadReportData',
  'canonicalStudentProgram', 'isIqraStudent', 'isQuranStudent',
  'getFilteredSantriManagementRows', 'openSantriQualityFilter', 'clearSantriQualityFilter', 'renderIqraDistribution', 'markAttendanceForProgram',
  'sessionDraftKey', 'persistSessionDraft', 'restoreSessionDraft', 'changeClassFilter',
  'changeSessionDate', 'isSessionMaterialMatch', 'getSessionMaterialCandidates',
  'applySessionMaterialToPresent', 'discardSessionDraft',
  'setSessionRating', 'clearSessionRating', 'getSessionMaterialDetailValue',
  'getSessionMaterialSubType', 'sessionMaterialSubtypeControl'
];
for (const name of requiredFunctions) {
  if (!new RegExp('function\\s+' + name + '\\s*\\(').test(appScript)) {
    throw new Error('Fungsi penting belum tersedia: ' + name);
  }
}
// Point recipient selections survive search changes but remain scoped to the active class.
if (!appScript.includes('const recipientPreview = recipientNames.length <= 8') ||
    !appScript.includes('const confirmation =') || !appScript.includes('Penerima:')) {
  throw new Error('Konfirmasi poin harus menampilkan nama penerima sebelum penyimpanan.');
}
if (!appScript.includes('function getPointEligibleStudents()') ||
    !appScript.includes('const eligibleIds = new Set(getPointEligibleStudents().map(student => String(student.id)))') ||
    !appScript.includes('pilihan tetap tersimpan saat pencarian diubah')) {
  throw new Error('Pemilihan penerima poin harus bertahan saat pencarian berubah dan tetap dibatasi kelas.');
}
// Session persistence is class-scoped; search only affects which students are currently visible.
if (!appScript.includes('function getSessionStudents()') ||
    !appScript.includes('const target=getSessionStudents()') ||
    !appScript.includes("const present=getSessionStudents().filter(student=>S.absenData[student.id]?.status==='Hadir')") ||
    !appScript.includes("const allPresent=classStudents.filter(student=>S.absenData[student.id]&&S.absenData[student.id].status==='Hadir')") ||
    !appScript.includes('Pilih materi sekali, lalu ketuk hasil setiap santri')) {
  throw new Error('Sesi harus menyimpan seluruh kelas dan mempertahankan pilihan catatan lintas pencarian.');
}
// The inactive-student archive must honor the shared name and class filters.
if (!appScript.includes('function getFilteredSantriArchiveRows()') ||
    !appScript.includes('archiveMode?getFilteredSantriArchiveRows():getFilteredSantriManagementRows()') ||
    !appScript.includes("const query=String(S.searchTerm||'').trim().toLocaleLowerCase('id')") ||
    !appScript.includes('const quickGroups=!archiveMode&&iqraRows.length?')) {
  throw new Error('Direktori santri nonaktif harus mengikuti pencarian dan filter kelas tanpa pintasan Iqra aktif.');
}
// Ignore stale attendance responses so a slow previous date cannot overwrite the current session.
if (!appScript.includes('let attendanceLoadVersion = 0') ||
    !appScript.includes('const loadVersion=++attendanceLoadVersion') ||
    !appScript.includes('const requestedDate=S.absenTanggal') ||
    !appScript.includes("api('getAttendanceByDate', requestedDate)") ||
    !appScript.includes('if(loadVersion!==attendanceLoadVersion || requestedDate!==S.absenTanggal) return false;')) {
  throw new Error('Pemuatan presensi harus mengabaikan respons usang dari tanggal sesi sebelumnya.');
}
// Do not allow date, class or route scope changes while a session write is in flight.
if (!appScript.includes("if (S.view==='sesi' && (S.submitting || S.sessionSaving))") ||
    !appScript.includes("if(S.view==='sesi'&&(S.submitting||S.sessionSaving))") ||
    !appScript.includes("S.view==='sesi'&&(S.submitting||S.sessionSaving)?'disabled':''")) {
  throw new Error('Tanggal, kelas, dan halaman sesi tidak boleh berganti saat penyimpanan sedang berlangsung.');
}
// Session data-entry controls and mutation handlers lock while a write is in flight.
if (!appScript.includes('const busy=!!(S.submitting||S.sessionSaving)') ||
    !appScript.includes("function setSessionEntry(id,field,value) {\n  if(S.submitting||S.sessionSaving) return;") ||
    !appScript.includes("function toggleSessionEntryEdit(id) {\n  if(S.submitting||S.sessionSaving) return;") ||
    !appScript.includes("function applySessionMaterialToPresent() {\n  if(S.submitting||S.sessionSaving) return;") ||
    !appScript.includes("S.submitting||S.sessionSaving?'disabled':'')+' class=\"app-session-discard\"") ||
    !appScript.includes('function sessionMaterialFields()') ||
    !appScript.includes('function sessionMaterialGroupSelector(present)') ||
    !appScript.includes("S.submitting||S.sessionSaving?'disabled':'')+' placeholder=\"Keterangan opsional\"")) {
  throw new Error('Kontrol input dan perubahan sesi harus terkunci saat penyimpanan berlangsung.');
}
// Session pagination always restarts at page 1 when date, draft, roster load or session step changes.
if (!appScript.includes("S.sessionStep='attendance'; S.sessionAttendanceSaved=false; S.sessionEntries={}; S.sessionDraftDirty=false;") ||
    !appScript.includes("S.sessionPage=0;S.sessionAttendanceSaved=false;S.sessionEntries={};S.sessionResultCount=0;") ||
    !appScript.includes("S.sessionPage=0;markSessionDraftDirty();render()") ||
    !appScript.includes("S.sessionPage=0;render()") ||
    !appScript.includes("S.sessionEntries={}; S.sessionStep='attendance'; S.sessionAttendanceSaved=false; S.sessionResultCount=0; S.sessionPage=0;")) {
  throw new Error('Nomor halaman sesi harus kembali ke awal ketika tanggal, draft, atau langkah sesi berubah.');
}
// Search must explicitly communicate that the standalone Absensi page saves only matching students.
const absensiSearchView = appScript.slice(appScript.indexOf('function viewAbsensi(fS)'), appScript.indexOf('function getPointEligibleStudents'));
if (!absensiSearchView.includes('const searchActive=String(S.searchTerm||\'\').trim();') ||
    !absensiSearchView.includes('Pencarian aktif: “') ||
    !absensiSearchView.includes('simpan presensi hanya mencakup ') ||
    !absensiSearchView.includes('Hapus pencarian untuk kembali ke seluruh daftar sesuai filter kelas.')) {
  throw new Error('Saat pencarian aktif, Absensi harus menjelaskan cakupan aksi dan simpan yang terbatas pada hasil cocok.');
}
// The separate Absensi page locks attendance/date controls while loading or saving.
const absensiView = appScript.slice(appScript.indexOf('function viewAbsensi(fS)'), appScript.indexOf('function getPointEligibleStudents'));
if (!absensiView.includes("S.absenLoading||S.submitting ? 'disabled' : ''") ||
    !absensiView.includes("S.absenLoading||S.submitting?'disabled':''") ||
    !absensiView.includes('if(S.absenLoading||S.submitting)return;') ||
    !absensiView.includes("S.absenLoading||S.submitting||S.absenError ? 'disabled' : ''")) {
  throw new Error('Kontrol pada halaman Absensi harus terkunci selama pemuatan dan penyimpanan.');
}
// The separate Absensi page must never overwrite existing attendance with bulk "Hadir".
const bulkAttendanceHelper = appScript.slice(appScript.indexOf('function markRemainingAttendancePresent'), appScript.indexOf('function renderIqraDistribution'));
if (!bulkAttendanceHelper.includes("const pending=target.filter(student=>!['Hadir','Sakit','Izin','Alfa'].includes((S.absenData[student.id]||{}).status||''))") ||
    !bulkAttendanceHelper.includes("const pending=matches.filter(student=>!['Hadir','Sakit','Izin','Alfa'].includes((S.absenData[student.id]||{}).status||''))") ||
    !bulkAttendanceHelper.includes('Status yang sudah dipilih tidak diubah.') ||
    !bulkAttendanceHelper.includes('Status Sakit, Izin, dan Alfa tetap.') ||
    !appScript.includes('onclick="markRemainingAttendancePresent()"') ||
    !appScript.includes('function markAttendanceForProgram(program)')) {
  throw new Error('Aksi massal pada halaman Absensi hanya boleh mengisi status kosong dan mempertahankan status yang sudah dipilih.');
}
// "Hadir hari ini" must never read attendance state loaded for a different date.
const hadirHelper = appScript.slice(appScript.indexOf('function getHadirIds()'), appScript.indexOf('function renderMainView'));
if (!hadirHelper.includes('const today=todayLocalISO();') ||
    !hadirHelper.includes('S.absenTanggal===today&&!S.absenLoading&&!S.absenError') ||
    !hadirHelper.includes('if(hasCurrentAttendance)') ||
    !hadirHelper.includes('S.dashboard&&Array.isArray(S.dashboard.belumHadir)') ||
    hadirHelper.indexOf('if(hasCurrentAttendance)') > hadirHelper.indexOf('S.dashboard&&Array.isArray(S.dashboard.belumHadir)')) {
  throw new Error('Penerima poin Hadir hari ini harus memakai presensi bertanggal hari ini atau fallback Dashboard, bukan data tanggal lama.');
}
// Main-only rerenders must preserve both document and nested roster scroll positions.
const mainOnlyRenderer = appScript.slice(appScript.indexOf('function renderMainOnly()'), appScript.indexOf('let lastView'));
if (!mainOnlyRenderer.includes('const pageScroll=window.scrollY;') ||
    !mainOnlyRenderer.includes("main.querySelectorAll('[data-scroll]')") ||
    !mainOnlyRenderer.includes('listScroll[el.dataset.scroll]=el.scrollTop;') ||
    !mainOnlyRenderer.includes('el.scrollTop=listScroll[el.dataset.scroll];') ||
    !mainOnlyRenderer.includes("if(!active||!main.contains(active)) window.scrollTo(0,pageScroll);")) {
  throw new Error('Render ulang bagian utama harus mempertahankan posisi gulir daftar dan halaman.');
}
// Selected students are marked through a one-tap result, without a redundant checkbox.
if (!appScript.includes("return '<article class=\"app-session-student-card '+(value.include?'is-selected':'')+'\" data-session-student-card=\"'+student.id+'\">'") ||
    !appScript.includes("card.classList.toggle('is-selected',!!S.sessionEntries[id].include)") ||
    !appScript.includes('aria-pressed=') ||
    !appScript.includes("onclick=\"setSessionRating('+student.id+") ||
    appScript.slice(appScript.indexOf('function renderSessionStudentCard'),appScript.indexOf('function refreshSessionAttendanceActions')).includes('type="checkbox"') ||
    !css.includes('.app-session-student-card.is-selected{') ||
    !css.includes('inset 3px 0 var(--tpq-primary)')) {
  throw new Error('Penilaian sesi harus bisa dipilih langsung melalui tombol hasil tanpa checkbox tambahan.');
}
// Editing a non-present attendance remark invalidates the saved-presence checkpoint and blocks continuing.
if (!appScript.includes('function refreshSessionAttendanceActions()') ||
    !appScript.includes('S.sessionAttendanceSaved=false;markSessionDraftDirty();refreshSessionAttendanceActions()') ||
    !appScript.includes('data-session-next-step') ||
    !appScript.includes('next.disabled=!S.sessionAttendanceSaved||S.submitting||S.sessionSaving;')) {
  throw new Error('Perubahan keterangan presensi harus meminta simpan ulang dan mengunci tombol lanjut.');
}
// Advanced per-student editing remains available but is not the default path.
if (!appScript.includes("const subLabel=value.tipe==='Bacaan'?'Jenis bacaan':'Jenis hafalan'") ||
    !appScript.includes("'+subLabel+")) {
  throw new Error('Label jenis bacaan/hafalan pada editor lanjutan harus sesuai konteks.');
}
// Opening an individual note editor should place focus directly in the detail input.
const cardRenderer = appScript.slice(appScript.indexOf('function renderSessionStudentCard'), appScript.indexOf('function refreshSessionAttendanceActions'));
const cardEditor = cardRenderer.slice(cardRenderer.indexOf('const editor=value.editing'), cardRenderer.indexOf("    : '';", cardRenderer.indexOf('const editor=value.editing')));
if (!cardRenderer.includes('data-session-student-card=') ||
    !cardRenderer.includes('data-session-entry-summary=') ||
    !cardRenderer.includes('data-session-entry-toggle-label=') ||
    !cardEditor.includes("'<input id=\"session-detail-'+student.id+'\"") ||
    cardEditor.indexOf('Detail setoran') > cardEditor.indexOf('Jenis materi')) {
  throw new Error('Kartu santri harus menyediakan detail khusus secara opsional dengan fokus pada kolom detail.');
}
const toggleHandler = appScript.slice(appScript.indexOf('function toggleSessionEntryEdit'), appScript.indexOf('function markRemainingSessionAttendancePresent'));
if (!toggleHandler.includes("const shouldFocus=!!S.sessionEntries[id].editing;") ||
    !toggleHandler.includes("input.focus({preventScroll:true})") ||
    !toggleHandler.includes("input.setSelectionRange(input.value.length,input.value.length)")) {
  throw new Error('Membuka detail santri harus langsung memfokuskan kolom input dan menempatkan kursor di akhir teks.');
}
// Live readiness updates after typing without re-rendering the active input (preserves keyboard focus).
if (!appScript.includes('function refreshSessionSaveReadiness()') ||
    !appScript.includes('refreshSessionSaveReadiness();') ||
    !appScript.includes('[data-session-save-hint]') ||
    !appScript.includes('[data-session-save-button]') ||
    !appScript.includes("hint.classList.toggle('ready',ready)") ||
    !appScript.includes('button.disabled=!ready||S.submitting||S.sessionSaving;') ||
    !appScript.includes('data-session-save-hint aria-live="polite"') ||
    !appScript.includes('data-session-save-button type="button"')) {
  throw new Error('Indikator kelengkapan dan tombol simpan harus diperbarui langsung saat detail diketik tanpa kehilangan fokus input.');
}
// Session attendance bulk completion only fills unmarked students and reset requires explicit confirmation.
if (!appScript.includes('function markRemainingSessionAttendancePresent()') ||
    !appScript.includes('function clearVisibleSessionAttendance()') ||
    !appScript.includes("const pending=target.filter(student=>!['Hadir','Sakit','Izin','Alfa'].includes((S.absenData[student.id]||{}).status||''))") ||
    !appScript.includes("if(!confirm('Kosongkan status '+changed.length+' santri yang tampil?") ||
    !appScript.includes("Tandai '+unmarkedVisible+' yang belum sebagai Hadir") ||
    !appScript.includes('Reset status yang tampil')) {
  throw new Error('Aksi massal presensi harus menjaga status yang sudah dipilih dan mengonfirmasi reset.');
}
// Session notes cannot be saved while any selected student lacks material detail or an individual rating.
if (!appScript.includes('const selectedNeedsDetail=selected.filter(') ||
    !appScript.includes('const selectedNeedsRating=selected.filter(') ||
    !appScript.includes('const canSaveSessionNotes=selected.length>0&&!selectedNeedsDetail.length&&!selectedNeedsRating.length') ||
    !appScript.includes('Belum siap · ') ||
    !appScript.includes("!canSaveSessionNotes||S.submitting||S.sessionSaving?'disabled':''") ||
    !css.includes('.app-session-save-hint.needs-work') ||
    !css.includes('.app-session-bulk-actions{')) {
  throw new Error('Validasi materi dan penilaian sesi harus terlihat sebelum tombol simpan diaktifkan.');
}
// Progres page should not auto-fetch an empty selection and must ignore stale student/period responses.
if (!appScript.includes("if (S.progressStudent) await loadStudentProgress();") ||
    !appScript.includes('let progressLoadVersion=0;') ||
    !appScript.includes('if(requestVersion!==progressLoadVersion || id!==') ||
    !appScript.includes('function selectProgressStudent(value,loadNow)') ||
    !appScript.includes('function changeProgressPeriod(which,value)') ||
    !appScript.includes('S.progressPage=Math.min(Math.max(0,Number(S.progressPage)||0),pageCount-1)') ||
    !appScript.includes('const selectableBase=isStudentSession()?[]:') ||
    !appScript.includes('const selectableStudents=S.progressFollowUpFilter?selectableBase.filter(isProgressFollowUpStudent):selectableBase;')) {
  throw new Error('Navigasi dan pemuatan progres harus aman untuk pilihan santri, periode, dan filter kelas.');
}
// Dashboard follow-ups should prioritize the most recent learning notes and explain active search scope.
if (!appScript.includes("String(b.lastSetoran.tanggal||'').localeCompare(String(a.lastSetoran.tanggal||''))") ||
    !appScript.includes("const scopeStudents=chosen?getSessionStudents():S.students;") ||
    !appScript.includes("const scopeCaption=searchActive") ||
    !appScript.includes("Pencarian: '+String(S.searchTerm||'').trim()") ||
    !appScript.includes("student.lastSetoran.tanggal?' · '+esc(student.lastSetoran.tanggal):''")) {
  throw new Error('Dashboard harus memprioritaskan tindak lanjut terbaru dan menjelaskan cakupan angka saat pencarian aktif.');
}
// Reports and rapors: quick periods, class scope and stale-response protection.
if (!appScript.includes('let reportLoadVersion=0;') ||
    !appScript.includes('let raporLoadVersion=0;') ||
    !appScript.includes('function setQuickDateRange(target,preset)') ||
    !appScript.includes('function changeReportDate(which,value)') ||
    !appScript.includes('function changeRaporPeriod(which,value)') ||
    !appScript.includes('function selectRaporStudent(value,loadNow)') ||
    !appScript.includes("if(requestVersion!==reportLoadVersion||tab!==S.rekapTab") ||
    !appScript.includes("if(requestVersion!==raporLoadVersion||studentId!==String(S.raporStudent||'')") ||
    !appScript.includes('const raporStudents=isStudentSession()?[]:') ||
    !appScript.includes("setQuickDateRange('laporan','7d')") ||
    !appScript.includes("setQuickDateRange('rapor','7d')") ||
    !appScript.includes('app-report-results') ||
    !appScript.includes('Hadir ${r.hadir}') ||
    !appScript.includes('Memuat kalender kehadiran…') ||
    !appScript.includes('Memuat rekap kehadiran…') ||
    !appScript.includes('Memuat catatan pembelajaran…')) {
  throw new Error('Laporan dan Rapor harus memiliki periode cepat, filter yang jelas, kontrol mobile dan proteksi respons usang.');
}
// Calendar data is aggregated across all accessible classes; never label it as a single selected class.
if (!appScript.includes("const reportScope=S.rekapTab==='kehadiran'&&S.rekapView==='kalender'") ||
    !appScript.includes('Lingkup: <b>${esc(reportScope)}</b>')) {
  throw new Error('Lingkup kalender kehadiran harus menjelaskan bahwa datanya merupakan gabungan semua kelas yang dapat diakses.');
}
// Student admin entry should reuse existing class names, allow new groups and keep save actions reachable.
if (!appScript.includes('function getStudentClassOptions()') ||
    !appScript.includes('list="tpq-student-class-options"') ||
    !appScript.includes('id="tpq-student-class-options"') ||
    !appScript.includes('Pilih kelompok yang sudah ada agar penulisan konsisten.') ||
    !appScript.includes("!data.id?'autofocus':''") ||
    !appScript.includes('class="app-student-editor-footer"') ||
    !css.includes('.app-student-editor-footer{') ||
    !css.includes('env(safe-area-inset-bottom)') ||
    !appScript.includes('inputmode="tel" autocomplete="tel"')) {
  throw new Error('Form santri harus mendukung pilihan kelompok cepat, fokus awal, input sesuai jenis data, dan tombol simpan yang selalu terjangkau.');
}
// Teacher account class assignment should be selectable and serialized without changing the backend contract.
if (!appScript.includes('function prepareUserEditor(user)') ||
    !appScript.includes('function toggleUserClassAssignment(value,checked)') ||
    !appScript.includes('function clearUserClassAssignments()') ||
    !appScript.includes('function updateUserExtraClasses(value)') ||
    !appScript.includes('const userClassOptions=getStudentClassOptions()') ||
    !appScript.includes('app-user-class-chip') ||
    !appScript.includes('Kelompok lain (opsional)') ||
    !appScript.includes('dari daftar dipilih') ||
    !appScript.includes('Kosongkan semua pilihan') ||
    !appScript.includes('payload.kelas=[...uniqueClasses.values()].join(\'; \')') ||
    !css.includes('.app-user-class-grid{') ||
    !css.includes('.app-user-class-chip.selected{') ||
    !html.includes('class="app-user-editor bg-white dark:bg-gray-800 rounded-2xl p-4 w-full max-w-md max-h-[90vh] overflow-y-auto overscroll-contain space-y-3"') ||
    !html.includes('class="app-user-editor-actions"') ||
    !css.includes('.app-user-editor-actions{')) {
  throw new Error('Penugasan kelas guru harus dapat dipilih secara visual dan tetap dikirim sebagai daftar kelas yang kompatibel.');
}
const knownApi = new Set([
  'loginAdmin','loginSantri','logoutUser','getInitialData','getDashboardData','getHomeData',
  'saveAttendance','getAttendanceByDate','getRekapKehadiran','getCalendarData',
  'savePointsMulti','saveCustomPoints','savePointsBatch','saveSetoranMassal','saveSetoranBatch',
  'getSetoranHistory','getRekapSetoran','getRaporSantri','getStudentProgress','generateRaporText',
  'addSantri','updateSantri','archiveSantri','restoreSantri','getSantriArchive',
  'getUsers','addUser','updateUser','deleteUser','addAturan','deleteAturan',
  'getLogPoin','saveAttendanceGuru','getAttendanceGuru'
]);
const calledApi = [...new Set([...appScript.matchAll(/\bapi(?:Login)?\(\s*['"]([^'"]+)['"]/g)].map(match => match[1]))];
const unknownApi = calledApi.filter(name => !knownApi.has(name));
if (unknownApi.length) throw new Error('Endpoint frontend tidak dikenal backend: ' + unknownApi.join(', '));
for (const route of ['sesi','progres','laporan']) {
  if (!html.includes("S.view==='" + route + "'")) throw new Error('Route tidak terpasang: ' + route);
}
if (!html.includes("idempotencyKey('session_setoran'") ||
    (!html.includes("idempotencyKey('points_multi'") || !html.includes("idempotencyKey('points_custom'")) ||
    !html.includes("idempotencyKey('setoran_individual'")) {
  throw new Error('Perlindungan retry transaksi belum lengkap.');
}
if (html.includes('google.script.run')) throw new Error('Frontend GitHub Pages tidak boleh memakai google.script.run.');
if (!html.includes("api('getHomeData')")) throw new Error('Endpoint dashboard gabungan tidak digunakan.');
const leakedPinPattern = "pin:'" + "$" + "{esc(s.pin)}'";
if (html.includes(leakedPinPattern)) throw new Error('PIN tidak boleh dimasukkan ke form edit dari data roster.');

// Production styling and rendering safeguards.
if (html.includes('cdn.tailwindcss.com')) throw new Error('Tailwind runtime CDN must not be loaded in production.');
if (!/<link rel="stylesheet" href="\.\/styles\.css(?:\?[^"]*)?">/.test(html)) throw new Error('Local stylesheet is not linked.');
const stylesheetUrl = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
if (!/^const CACHE_NAME = 'tpq-bani-saleh-v\d+';$/m.test(serviceWorker) ||
    !stylesheetUrl || !serviceWorker.includes("'" + stylesheetUrl + "'")) {
  throw new Error('Service worker must precache the exact versioned local stylesheet used by the page.');
}
if (!html.includes('setTimeout(() => renderMainOnly(), 120)')) throw new Error('Search must update only the main content region.');
if (!html.includes('S.rosterVersion || 0')) throw new Error('App shell reuse key must use roster version.');
if (!appScript.includes('changeClassFilter(this.value)') || !appScript.includes("S.view==='sesi'?'disabled':''")) {
  throw new Error('Sesi wajib meminta satu kelas dan tidak boleh menawarkan Semua kelas.');
}
if (!appScript.includes('localStorage.setItem(sessionDraftKey()') || !appScript.includes("window.addEventListener('beforeunload'") || !appScript.includes("document.addEventListener('visibilitychange'")) {
  throw new Error('Draft sesi harus disimpan dan dipulihkan ketika aplikasi ditinggalkan atau disembunyikan.');
}
if (!appScript.includes('student&&student.jenisIqra') ||
    !appScript.includes('student?student.jilidIqra:d.jilid') ||
    !appScript.includes('return isIqraStudent(student)') ||
    !appScript.includes('sessionMaterialSubtypeControl()') ||
    !appScript.includes('S.sessionGroupProgram')) {
  throw new Error('Materi Iqra harus memakai jenis dan jilid dari profil santri, bukan pilihan global berulang.');
}
if (!appScript.includes("const unrated=selected.filter") || !appScript.includes("status:value.status")) {
  throw new Error('Hasil penilaian wajib dipilih dan tidak boleh default Lancar.');
}
if (/getSheetOrThrow\('LOG_(?:KEHADIRAN|SETORAN|POIN)'\)\.getDataRange\(\)\.getValues\(\)/.test(backend)) {
  throw new Error('Pembacaan log harus membatasi kolom yang diperlukan, bukan seluruh rentang sheet.');
}
if (!backend.includes("beginIdempotentAction('setoran_batch', requestId, {entries, sessionClass:expectedClass})")) {
  throw new Error('Idempotency batch harus mengikat request ke kelas sesi.');
}
if (!backend.includes('function normalizeStudentProgram_(value)') ||
    !backend.includes('normalizeStudentProgram_(p.program)') ||
    !backend.includes('if(!program) throw new Error(\'Pilih program belajar santri.\')')) {
  throw new Error('Backend harus memvalidasi program santri yang terstruktur.');
}
if (!backend.includes('payload.kelas') || !backend.includes('safeStr(student.kelas).trim()!==expectedClass') || !backend.includes('function saveSetoranBatch(token, entries, requestId, sessionClass)')) {
  throw new Error('Backend belum mengunci transaksi sesi pada satu kelas.');
}
if (!backend.includes("const rating=safeStr(entry.status).trim()") || !backend.includes("includes(rating)")) {
  throw new Error('Backend harus menolak penilaian kosong atau tidak dikenal.');
}
if (!manifest.shortcuts || manifest.shortcuts.length!==2 || !manifest.shortcuts.some(item=>item.url==='./index.html#sesi') || !manifest.shortcuts.some(item=>item.url==='./index.html#laporan')) {
  throw new Error('Pintasan PWA harus sesuai dengan halaman Sesi dan Laporan.');
}
if (!html.includes('class="app-session-attendance-card"') || !css.includes('.app-session-attendance-card .status-btn{min-height:44px')) {
  throw new Error('Tombol presensi sesi harus memiliki target sentuh minimal 44 px.');
}
if (!css.includes('font-size:12px !important') || !css.includes('min-height:44px')) {
  throw new Error('Ukuran teks dan target sentuh sesi perlu memenuhi batas minimum.');
}
const clearButtonRule=css.match(/\.app-entry-clear\s*\{([^}]*)\}/);
if(!clearButtonRule||!/min-height:\s*44px/.test(clearButtonRule[1])) {
  throw new Error('Tombol Batalkan catatan santri harus memiliki target sentuh minimal 44 px.');
}
if (!appScript.includes("programOptions=[['','Belum diatur']") ||
    !appScript.includes("const showIqra=programValue==='Iqra'") ||
    !appScript.includes("const iqraForm=showIqra?") ||
    !appScript.includes("Informasi tambahan dan wali santri") ||
    !appScript.includes('changeEditingSantriProgram(this.value)')) {
  throw new Error('Form santri harus memakai pilihan program, penempatan Iqra kondisional, dan detail wali progresif.');
}
if (!html.includes('function renderSessionStudentCard') || !html.includes('function toggleSessionEntryEdit') ||
    !html.includes("value.editing?'Tutup':value.detail?'Ubah materi':'Isi detail khusus'") ||
    !html.includes('aria-label="Ubah materi dan catatan ') ||
    !html.includes('function setSessionRating(id,status)') ||
    !html.includes('function clearSessionRating(id)')) {
  throw new Error('Kartu setoran harus menggunakan hasil sekali ketuk dan menyediakan editor lanjutan yang jelas.');
}
if (html.includes('const ayatOptions=value=>')) throw new Error('Quran ayat form must not build large option dropdowns.');
if ((css.match(/\{/g) || []).length !== (css.match(/\}/g) || []).length) throw new Error('Stylesheet braces are unbalanced.');
for (const token of ['--tpq-page:', '--tpq-surface:', '--tpq-text-strong:', '--tpq-text-secondary:', '--tpq-border:', '.dark{', '.app-session-student-card{']) {
  if (!css.includes(token)) throw new Error('Required semantic theme token/component missing: ' + token);
}
new Function(backend);
const updateSantriStart=backend.indexOf('function updateSantri(token, id, p) {');
const updateSantriEnd=backend.indexOf('\nfunction deleteSantri(',updateSantriStart);
const updateSantriSource=backend.slice(updateSantriStart,updateSantriEnd);
const validationEnd=Math.max(updateSantriSource.indexOf('validateIqraPlacement_(nextProgram, nextBook, nextLevel, nextPage)'),updateSantriSource.indexOf('birthDate && !/'));
const writerCall=updateSantriSource.indexOf('writeRowUpdates_(sheet, studentRow.rowNumber, updates, data, formulas)');
if(updateSantriStart<0||updateSantriEnd<0 ||
   updateSantriSource.indexOf('validateIqraPlacement_(nextProgram, nextBook, nextLevel, nextPage)')<0 ||
   updateSantriSource.indexOf('birthDate && !/')<0 ||
   !updateSantriSource.includes('const formulas = studentRow.formulas;') ||
   !updateSantriSource.includes('readStudentRowById_(sheet, id, true)') ||
   writerCall<validationEnd) {
  throw new Error('Profil santri harus divalidasi penuh sebelum satu pun sel ditulis dan rumus sela harus dipertahankan.');
}
const updateUserStart=backend.indexOf('function updateUser(token, username, payload) {');
const updateUserEnd=backend.indexOf('\nfunction deleteUser(',updateUserStart);
const updateUserSource=backend.slice(updateUserStart,updateUserEnd);
const updateUserWriter=updateUserSource.indexOf('writeRowUpdates_(sheet, i + 1, updates, data[i], formulas[i])');
const userValidationMarkers=[
  'nextRole !== \'admin\' && nextRole !== \'guru\'',
  'nextRole === \'guru\' && !nextClass',
  'password && password.length < 8'
];
if(updateUserStart<0||updateUserEnd<0||updateUserWriter<0||
   userValidationMarkers.some(marker=>updateUserSource.indexOf(marker)<0||updateUserSource.indexOf(marker)>updateUserWriter)||
   updateUserSource.indexOf('const formulas = dataRange.getFormulas();')<0) {
  throw new Error('Password, role, dan kelas akun harus divalidasi sebelum mutasi serta rumus sela harus dipertahankan.');
}
const rowWriterStart=backend.indexOf('function writeRowUpdates_(sheet, rowNumber, updates, existingRow, existingFormulas) {');
const rowWriterEnd=backend.indexOf('\nfunction updateSantri(',rowWriterStart);
if(rowWriterStart<0||rowWriterEnd<0) throw new Error('Helper batch penulisan profil tidak tersedia.');
const rowWriter=new Function('safeStr',backend.slice(rowWriterStart,rowWriterEnd)+'\nreturn writeRowUpdates_;')(value=>String(value==null?'':value));
const rangeCalls=[];
const fakeSheet={getRange:(row,col,rowCount,colCount)=>({
  setValues:values=>rangeCalls.push({row,col,rowCount,colCount,values})
})};
const existingRow=Array.from({length:13},(_,index)=>'KEEP_'+(index+1));
const existingFormulas=Array(13).fill(''); existingFormulas[2]='=A1+1'; existingFormulas[5]='=SUM(B2:B3)';
const writeCount=rowWriter(fakeSheet,7,{2:'Nama',4:'PIN',5:'Kelas',11:'Program',12:'Buku',13:'Jilid'},existingRow,existingFormulas);
if(writeCount!==1||rangeCalls.length!==1||
   rangeCalls[0].col!==2||rangeCalls[0].colCount!==12||
   rangeCalls[0].row!==7||rangeCalls[0].rowCount!==1||
   rangeCalls[0].values[0].join('|')!=='Nama|=A1+1|PIN|Kelas|=SUM(B2:B3)|KEEP_7|KEEP_8|KEEP_9|KEEP_10|Program|Buku|Jilid') {
  throw new Error('Penulisan profil harus menggunakan satu setValues dan mempertahankan kolom yang tidak diubah.');
}
const summaryStart=backend.indexOf('function buildAdminRosterSummary_(allStudents) {');
const summaryEnd=backend.indexOf('\nfunction getInitialData(',summaryStart);
if(summaryStart<0||summaryEnd<0) throw new Error('Pembentuk ringkasan operasional admin tidak tersedia.');
const buildAdminSummary=new Function('safeStr',backend.slice(summaryStart,summaryEnd)+'\nreturn buildAdminRosterSummary_;')(value=>String(value==null?'':value));
const overview=buildAdminSummary([
  {id:1,status:'Aktif',kelas:'Iqra Pagi',program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'2'},
  {id:2,status:'Aktif',kelas:'Iqra Pagi',program:'Iqra',jenisIqra:'Iqra Hijau',jilidIqra:'3'},
  {id:3,status:'Aktif',kelas:'Tahsin A',program:'Tahsin'},
  {id:4,status:'Nonaktif',kelas:'Tahsin A',program:'Tahsin'},
  {id:5,status:'Aktif',kelas:'',program:''},
  {id:6,status:'Aktif',kelas:'Iqra Siang',program:'Iqra'}
]);
if(overview.totalAktif!==5||overview.totalNonaktif!==1||overview.totalKelompok!==3||
   overview.distribusiProgram.find(item=>item.program==='Iqra')?.jumlah!==3||
   overview.distribusiIqra.length!==3||overview.kualitasData.tanpaKelas!==1||
   overview.kualitasData.tanpaProgram!==1||overview.kualitasData.iqraBelumLengkap!==1) {
  throw new Error('Ringkasan admin harus menghitung status, program, kelompok, dan penempatan Iqra dari data terstruktur.');
}
const adminInitialStart=backend.indexOf('function getInitialData(token) {');
const adminInitialEnd=backend.indexOf('\nfunction getDashboardData(',adminInitialStart);
const adminInitialSource=backend.slice(adminInitialStart,adminInitialEnd);
if(!adminInitialSource.includes("if (session.role === 'admin') return base;") ||
   adminInitialSource.includes('return { students, pointRules: base.pointRules, adminOverview: base.adminOverview }')) {
  throw new Error('Ringkasan lembaga tidak boleh diberikan kepada sesi guru.');
}
if(!appScript.includes("if (e && /^Sesi (?:hilang|habis)$/i.test(String(e.message || '').trim()))") ||
   appScript.includes("if (e && /sesi|session/i.test(e.message || ''))")) {
  throw new Error('Hanya error sesi yang benar-benar hilang/kedaluwarsa boleh mengakhiri login.');
}
if(!appScript.includes("if (isAdminSession()) {")||
   !appScript.includes('const overview = d.adminOverview || {};')||
   !appScript.includes('Ringkasan operasional')||
   !appScript.includes('Distribusi program')||
   !appScript.includes('Penempatan Iqra')) {
  throw new Error('Dashboard admin harus menampilkan ringkasan operasional berbasis data aktual.');
}
if(!appScript.includes('Server belum mengonfirmasi penyimpanan setoran.')||
   !appScript.includes('student.lastSetoran={tipo:saved.tipe,subTipe:saved.subTipe,detail:saved.detail,status:saved.status,tanggal:saved.tanggal}')||
   appScript.includes("S.sessionStep='done'; await loadData()")) {
  throw new Error('Setoran harus memperbarui ringkasan lokal hanya setelah konfirmasi server tanpa memuat ulang seluruh roster.');
}
if(appScript.includes("if(!confirm('Simpan presensi seluruh kelas ")) {
  throw new Error('Presensi upsert tidak boleh menambah konfirmasi yang tidak diperlukan sebelum penyimpanan.');
}
if(!css.includes('.app-admin-hero{') ||
   !css.includes('.app-admin-metric-grid{') ||
   !css.includes('.app-admin-attendance-grid{') ||
   !css.includes('.app-admin-quality-list{')) {
  throw new Error('Dashboard Admin harus memiliki komponen desain yang responsif dan konsisten.');
}
const setoranSubmitStart=appScript.indexOf('async function submitSessionSetoran() {');
const setoranSubmitEnd=appScript.indexOf('\nlet progressLoadVersion',setoranSubmitStart);
const setoranSubmitSource=appScript.slice(setoranSubmitStart,setoranSubmitEnd);
const serverGuard=setoranSubmitSource.indexOf("if(!result||result.success!==true)");
if(setoranSubmitStart<0||setoranSubmitEnd<0||serverGuard<0||
   serverGuard>setoranSubmitSource.indexOf("clearIdempotencyKey('session_setoran')")||
   serverGuard>setoranSubmitSource.indexOf('clearSessionDraft()')) {
  throw new Error('Draft/idempotency key hanya boleh dibersihkan setelah server mengonfirmasi penyimpanan setoran.');
}
const homeStart=backend.indexOf('function getHomeData(token) {');
const homeEnd=backend.indexOf('\nfunction saveAttendance(',homeStart);
const homeSource=backend.slice(homeStart,homeEnd);
if(homeStart<0||homeEnd<0||
   !homeSource.includes('const initial = getInitialData(token);')||
   !homeSource.includes('getDashboardData_(session, token, initial)')||
   homeSource.includes('getDashboardData(token, initial)')) {
  throw new Error('getHomeData harus menggunakan hasil initial data yang sama dan helper internal dashboard.');
}
const dashboardStart=backend.indexOf('function getDashboardData(token) {');
const dashboardEnd=backend.indexOf('\nfunction getDashboardData_(',dashboardStart);
if(dashboardStart<0||dashboardEnd<0||
   !backend.slice(dashboardStart,dashboardEnd).includes('getDashboardData_(session, token, null)')||
   !backend.includes('function getDashboardData_(session, token, initialData) {')) {
  throw new Error('Data dashboard tambahan hanya boleh diteruskan melalui helper internal, bukan argumen API publik.');
}
const apiMapStart=backend.indexOf('const API_FUNCTIONS = {');
const apiMapEnd=backend.indexOf('\n};',apiMapStart);
if(apiMapStart<0||apiMapEnd<0||backend.slice(apiMapStart,apiMapEnd).includes('getDashboardData_')) {
  throw new Error('Helper dashboard internal tidak boleh ditambahkan ke whitelist API.');
}


const setoranDraftStart=appScript.indexOf('function getSetoranDraft(student) {');
const setoranDraftEnd=appScript.indexOf('\nfunction getSetoranEligibleStudents()',setoranDraftStart);
const setoranDraftSource=appScript.slice(setoranDraftStart,setoranDraftEnd);
if(setoranDraftStart<0||setoranDraftEnd<0||
   !setoranDraftSource.includes("status:''")||
   setoranDraftSource.includes("status:validRatings.includes(last.status)?last.status:'Lancar'")) {
  throw new Error('Draft setoran individual harus dimulai dengan Belum Dinilai, bukan menyalin Lancar dari setoran lama.');
}
const massalSetoranStart=appScript.indexOf('async function submitSetoran(e) {');
const massalSetoranEnd=appScript.indexOf('\nfunction renderMainView',massalSetoranStart);
const massalSetoranSource=appScript.slice(massalSetoranStart,massalSetoranEnd);
if(massalSetoranStart<0||massalSetoranEnd<0||
   !massalSetoranSource.includes("!['Lancar','Ada Koreksi','Perlu Ulang'].includes(S.setoranData.status)")||
   !massalSetoranSource.includes("if(!result||result.success!==true)")||
   massalSetoranSource.indexOf("if(!result||result.success!==true)")>massalSetoranSource.indexOf("clearIdempotencyKey('setoran_massal')")) {
  throw new Error('Setoran massal harus menolak hasil kosong dan memeriksa konfirmasi server sebelum membersihkan idempotency.');
}
const individualBatchStart=appScript.indexOf('async function submitSetoranIndividualBatch() {');
const individualBatchEnd=appScript.indexOf('\nfunction viewSetoran(fS)',individualBatchStart);
const individualBatchSource=appScript.slice(individualBatchStart,individualBatchEnd);
if(individualBatchStart<0||individualBatchEnd<0||
   !individualBatchSource.includes("!['Lancar','Ada Koreksi','Perlu Ulang'].includes(getSetoranDraft(s).status)")||
   !individualBatchSource.includes("if(!result||result.success!==true)")||
   individualBatchSource.indexOf("if(!result||result.success!==true)")>individualBatchSource.indexOf("clearIdempotencyKey('setoran_individual')")) {
  throw new Error('Setoran individual harus meminta penilaian eksplisit dan konfirmasi server.');
}
const individualViewStart=appScript.indexOf('function viewSetoranIndividual(fS) {');
const individualViewEnd=appScript.indexOf('\nasync function submitSetoranIndividualBatch()',individualViewStart);
const individualView=appScript.slice(individualViewStart,individualViewEnd);
if(!individualView.includes('Belum dinilai')||
   !individualView.includes('const unrated=selected.filter')||
   !individualView.includes('invalid||unrated||placementIncomplete||S.submitting')) {
  throw new Error('UI setoran individual harus menampilkan penilaian Belum Dinilai dan mencegah simpan jika kosong.');
}
const massalViewStart=appScript.indexOf('function viewSetoran(fS) {');
const massalViewEnd=appScript.indexOf('\nfunction viewRekap(fS)',massalViewStart);
const massalView=appScript.slice(massalViewStart,massalViewEnd);
if(!massalView.includes('const ayatMax = d.surah')||
   massalView.includes('ayatOptsStart')||
   !massalView.includes('max=')||
   !massalView.includes('Belum dinilai')||
   !massalView.includes("!['Lancar','Ada Koreksi','Perlu Ulang'].includes(d.status)")) {
  throw new Error('Form massal Al-Quran tidak boleh membangun ratusan opsi ayat dan harus meminta hasil penilaian eksplisit.');
}
const setoranMassalStart=backend.indexOf('function saveSetoranMassal(token, data, requestId) {');
const setoranMassalEnd=backend.indexOf('\nfunction saveSetoranBatch(',setoranMassalStart);
const setoranMassalSource=backend.slice(setoranMassalStart,setoranMassalEnd);
if(setoranMassalStart<0||setoranMassalEnd<0||
   setoranMassalSource.includes("safeStr(data.status).trim()||'Lancar'")||
   !setoranMassalSource.includes("const rating=safeStr(data.status).trim()")||
   !setoranMassalSource.includes("'Perlu Ulang'")) {
  throw new Error('Backend setoran massal harus menolak rating kosong dan menerima Perlu Ulang.');
}
if (!html.includes('S.santriProgramFilter') || !html.includes('S.santriJilidFilter') ||
    !html.includes('jenisIqra:student.jenisIqra') || !html.includes('jilidIqra:student.jilidIqra')) {
  throw new Error('Filter program/jilid dan penempatan Iqra pada form santri belum lengkap.');
}
if (/\/(?:iqra|qur)\/i\.test\(s\.kelas\)/.test(html)) {
  throw new Error('Program Iqra/Al-Quran tidak boleh ditebak dari nama kelas.');
}
for (const field of ['Jenis_Iqra','Jilid_Iqra','Halaman_Iqra','validateIqraPlacement_']) {
  if (!backend.includes(field)) throw new Error('Backend belum mendukung penempatan Iqra terstruktur: ' + field);
}
if (!css.includes('.app-iqra-overview{') || !css.includes('.app-student-status.active{')) {
  throw new Error('Komponen distribusi Iqra/status santri belum memiliki styling.');
}

const helperStart = appScript.indexOf('function canonicalStudentProgram(');
const helperEnd = appScript.indexOf('function getFilteredStudents(', helperStart);
if (helperStart < 0 || helperEnd < 0) throw new Error('Fungsi pengelompokan santri tidak dapat diuji.');
const helperSource = appScript.slice(helperStart, helperEnd);
const sampleStudents = [
  { id: 1, program: 'Iqra', jenisIqra: 'Iqra Hitam', jilidIqra: '2', halamanIqra: '10' },
  { id: 2, program: 'Iqra Hijau', jenisIqra: 'Iqra Hijau', jilidIqra: '3', halamanIqra: '8' },
  { id: 3, program: 'Tahsin', jenisIqra: '', jilidIqra: '' },
  { id: 4, program: '', jenisIqra: '', jilidIqra: '' }
];
const testState = { santriProgramFilter: 'Iqra', santriBookFilter: 'Semua', santriJilidFilter: '2', absenData: {} };
let confirmCalls = 0;
const helpers = new Function('S','getFilteredStudents','showToast','confirm','render','esc',
  helperSource + '\nreturn {canonicalStudentProgram,isIqraStudent,isQuranStudent,getFilteredSantriManagementRows,markAttendanceForProgram,renderIqraDistribution};'
)(testState, () => sampleStudents, () => {}, () => { confirmCalls++; return true; }, () => {}, value => String(value));
if (helpers.canonicalStudentProgram(sampleStudents[0]) !== 'Iqra' ||
    helpers.canonicalStudentProgram(sampleStudents[2]) !== 'Tahsin' ||
    !helpers.isQuranStudent(sampleStudents[2])) {
  throw new Error('Normalisasi program santri gagal.');
}
const filteredIqra = helpers.getFilteredSantriManagementRows();
if (filteredIqra.length !== 1 || filteredIqra[0].id !== 1) {
  throw new Error('Filter program dan jilid Iqra tidak menghasilkan kelompok yang benar.');
}
if (!helpers.renderIqraDistribution(sampleStudents).includes('Iqra Hijau · Jilid 3')) {
  throw new Error('Ringkasan distribusi jilid Iqra tidak terbentuk.');
}
helpers.markAttendanceForProgram('Iqra');
if (confirmCalls !== 1 || Object.keys(testState.absenData).length !== 2 ||
    testState.absenData[1].status !== 'Hadir' || testState.absenData[2].status !== 'Hadir') {
  throw new Error('Aksi massal Iqra tidak memilih santri berdasarkan Program.');
}

const sessionMatchStart=appScript.indexOf('function isSessionMaterialMatch(');
const sessionMatchEnd=appScript.indexOf('function sessionMaterialGroupSelector(',sessionMatchStart);
if(sessionMatchStart<0||sessionMatchEnd<0) throw new Error('Filter materi sesi tidak dapat diuji.');
const sessionMatchSource=appScript.slice(sessionMatchStart,sessionMatchEnd);
const sessionState={
  sessionMaterial:{tipe:'Bacaan',subTipe:'Iqra Hitam'},
  setoranData:{jilid:'1',halaman:'8'},
  sessionGroupProgram:''
};
const sessionMatchHelpers=new Function('S','isIqraStudent','isQuranStudent','canonicalStudentProgram',
  sessionMatchSource+'\nreturn {isSessionMaterialMatch,getSessionMaterialCandidates,getSessionMaterialSubType};'
)(sessionState,helpers.isIqraStudent,helpers.isQuranStudent,helpers.canonicalStudentProgram);
const sampleSessionStudents=[
  {id:11,program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'2'},
  {id:12,program:'Iqra',jenisIqra:'Iqra Hijau',jilidIqra:'2'},
  {id:13,program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'3'},
  {id:14,program:'Tahsin'}
];
const allPlacedIqra=sessionMatchHelpers.getSessionMaterialCandidates(sampleSessionStudents);
if(allPlacedIqra.length!==3||allPlacedIqra.map(student=>student.id).join(',')!=='11,12,13') {
  throw new Error('Materi Iqra sesi harus mencakup santri dengan berbagai jenis buku dan jilid.');
}
if(sessionMatchHelpers.getSessionMaterialSubType(sampleSessionStudents[1])!=='Iqra Hijau' ||
   sessionMatchHelpers.getSessionMaterialSubType(sampleSessionStudents[2])!=='Iqra Hitam') {
  throw new Error('Jenis buku harus diambil dari profil masing-masing santri.');
}
const materialDetailStart=appScript.indexOf('function getSessionMaterialDetailValue(student) {');
const materialDetailEnd=appScript.indexOf('\nfunction buildSessionMaterialDetail()',materialDetailStart);
if(materialDetailStart<0||materialDetailEnd<0) throw new Error('Pembentuk detail materi per santri tidak ditemukan.');
const materialDetail=new Function('S','SURAH_AYAT',
  appScript.slice(materialDetailStart,materialDetailEnd)+'\nreturn getSessionMaterialDetailValue;'
)({sessionMaterial:{tipe:'Bacaan',subTipe:'Iqra Hitam'},setoranData:{jilid:'1',halaman:'8'}},{});
if(materialDetail(sampleSessionStudents[0])!=='Jilid 2, Hal 8' ||
   materialDetail(sampleSessionStudents[2])!=='Jilid 3, Hal 8') {
  throw new Error('Jilid pada detail Iqra harus mengikuti penempatan setiap santri.');
}
if(materialDetail({jenisIqra:'Iqra Hitam'})!=='') {
  throw new Error('Jilid Iqra yang belum diatur tidak boleh ditebak dari nilai default sesi.');
}
sessionState.sessionMaterial={tipe:'Bacaan',subTipe:'Al-Quran'};
sessionState.sessionGroupProgram='';
const quranCandidates=sessionMatchHelpers.getSessionMaterialCandidates([{id:21,program:'Tahsin'}]);
if(quranCandidates.length!==1||quranCandidates[0].id!==21||sessionState.sessionGroupProgram!=='Tahsin') {
  throw new Error('Program awal Al-Quran harus dipilih sebelum jumlah kandidat dihitung.');
}
sessionState.sessionGroupProgram='Tahsin';
const quranCandidatesScoped=sessionMatchHelpers.getSessionMaterialCandidates([
  {id:21,program:'Tahsin'},
  {id:22,program:'Tahfidz'},
  {id:23,program:'Iqra'}
]);
if(quranCandidatesScoped.length!==1||quranCandidatesScoped[0].id!==21) {
  throw new Error('Materi Al-Quran massal harus dibatasi ke program yang dipilih.');
}

const iqraSetoranStart=backend.indexOf('function validateIqraSetoranTarget_(student, tipe, subTipe, detail) {');
const iqraSetoranEnd=backend.indexOf('\nfunction saveSetoranMassal(',iqraSetoranStart);
if(iqraSetoranStart<0||iqraSetoranEnd<0) throw new Error('Validasi penempatan pada catatan setoran tidak tersedia.');
const validateIqraSetoran=new Function('safeStr',backend.slice(iqraSetoranStart,iqraSetoranEnd)+'\nreturn validateIqraSetoranTarget_;')(value=>String(value==null?'':value));
const correctIqra={name:'Santri A',program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'2'};
validateIqraSetoran(correctIqra,'Bacaan','Iqra Hitam','Jilid 2, Hal 12');
for(const invalid of [
  [{name:'Santri B',program:'Iqra',jenisIqra:'Iqra Hijau',jilidIqra:'2'},'Bacaan','Iqra Hitam','Jilid 2, Hal 12'],
  [{name:'Santri C',program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'3'},'Bacaan','Iqra Hitam','Jilid 2, Hal 12'],
  [{name:'Santri D',program:'Tahsin',jenisIqra:'',jilidIqra:''},'Bacaan','Iqra Hitam','Jilid 2, Hal 12'],
  [correctIqra,'Bacaan','Iqra Hitam','Jilid 3, Hal 12'],
  [correctIqra,'Hafalan','Iqra Hitam','Jilid 2, Hal 12']
]) {
  let rejected=false;
  try{validateIqraSetoran(...invalid);}catch(error){rejected=true;}
  if(!rejected) throw new Error('Backend harus menolak buku, jilid, program, atau jenis materi Iqra yang tidak cocok.');
}
const massalSaveStart=backend.indexOf('function saveSetoranMassal(token, data, requestId) {');
const massalSaveEnd=backend.indexOf('\nfunction saveSetoranBatch(',massalSaveStart);
const massalSaveSource=backend.slice(massalSaveStart,massalSaveEnd);
const batchSaveStart=backend.indexOf('function saveSetoranBatch(token, entries, requestId, sessionClass) {');
const batchSaveEnd=backend.indexOf('\nfunction getSetoranHistory(',batchSaveStart);
const batchSaveSource=backend.slice(batchSaveStart,batchSaveEnd);
if(!massalSaveSource.includes('validateIqraSetoranTarget_(studentMap[id],tipe,subTipe,detail)')||
   !batchSaveSource.includes('validateIqraSetoranTarget_(student,tipe,subTipe,detail)')) {
  throw new Error('Setoran massal dan batch individual/sesi harus sama-sama memvalidasi profil Iqra dari server.');
}
const massalEligibilityStart=appScript.indexOf('function getSetoranMassalEligibleStudents() {');
const massalEligibilityEnd=appScript.indexOf('\nfunction viewSetoran(fS)',massalEligibilityStart);
if(massalEligibilityStart<0||massalEligibilityEnd<0) throw new Error('Filter kelompok Setoran massal tidak tersedia.');
const eligibilitySource=appScript.slice(massalEligibilityStart,massalEligibilityEnd);
const eligibilityState={
  filterKelas:'Kelompok A',
  students:[
    {id:1,kelas:'Kelompok A',program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'2'},
    {id:2,kelas:'Kelompok A',program:'Iqra',jenisIqra:'Iqra Hijau',jilidIqra:'2'},
    {id:3,kelas:'Kelompok A',program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'3'},
    {id:4,kelas:'Kelompok A',program:'Tahsin'},
    {id:5,kelas:'Kelompok B',program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'2'}
  ],
  setoranData:{tipe:'Bacaan',subTipe:'Iqra Hitam',jilid:'2'}
};
const eligibleHelper=new Function('S','isIqraStudent','isQuranStudent',eligibilitySource+'\nreturn getSetoranMassalEligibleStudents;')(
  eligibilityState,student=>String(student.program||'').toLowerCase()==='iqra',student=>String(student.program||'').toLowerCase()==='tahsin'
);
if(eligibleHelper().map(student=>student.id).join(',')!=='1') {
  throw new Error('Pilihan Setoran Iqra Hitam Jilid 2 harus mengecualikan buku, jilid, dan kelompok yang berbeda.');
}
eligibilityState.setoranData.subTipe='Iqra Hijau';
if(eligibleHelper().map(student=>student.id).join(',')!=='2') {
  throw new Error('Mengganti jenis buku harus menghasilkan kelompok santri yang sesuai.');
}
eligibilityState.setoranData.subTipe='Iqra Hitam';
eligibilityState.setoranData.jilid='3';
if(eligibleHelper().map(student=>student.id).join(',')!=='3') {
  throw new Error('Mengganti jilid harus menghasilkan kelompok santri yang sesuai.');
}
eligibilityState.setoranData={tipe:'Bacaan',subTipe:'Al-Quran',jilid:'3'};
if(eligibleHelper().map(student=>student.id).join(',')!=='4') {
  throw new Error('Materi Al-Quran harus membatasi pilihan ke program Al-Quran/Tahsin.');
}
const s2_iqraHelperStart=appScript.indexOf('function hasCompleteIqraPlacement(student) {');
const s2_iqraHelperEnd=appScript.indexOf('\nfunction changeIndividualSetoranSubType(',s2_iqraHelperStart);
if(s2_iqraHelperStart<0||s2_iqraHelperEnd<0) throw new Error('Helper penempatan Iqra untuk input individual tidak tersedia.');
const s2_hasIqraPlacement=new Function(appScript.slice(s2_iqraHelperStart,s2_iqraHelperEnd)+'\nreturn hasCompleteIqraPlacement;')();
if(!s2_hasIqraPlacement({jenisIqra:'Iqra Hijau',jilidIqra:'4'})||
   s2_hasIqraPlacement({jenisIqra:'Iqra Hijau',jilidIqra:''})||
   s2_hasIqraPlacement({jenisIqra:'Kitab lain',jilidIqra:'2'})||
   s2_hasIqraPlacement({jenisIqra:'Iqra Hitam',jilidIqra:'7'})) {
  throw new Error('Input individual harus mengenali penempatan Iqra valid dan menolak profil yang belum lengkap.');
}
const s2_draftStart=appScript.indexOf('function getSetoranDraft(student) {');
const s2_draftEnd=appScript.indexOf('\nfunction changeIndividualSetoranType(',s2_draftStart);
if(s2_draftStart<0||s2_draftEnd<0) throw new Error('Draft individual setoran tidak tersedia.');
const s2_draftState={setoranDrafts:{}};
const s2_getDraft=new Function('S','isIqraStudent',appScript.slice(s2_draftStart,s2_draftEnd)+'\nreturn getSetoranDraft;')(
  s2_draftState,student=>String(student.program||'').toLowerCase()==='iqra'
);
const s2_greenDraft=s2_getDraft({id:71,program:'Iqra',jenisIqra:'Iqra Hijau',jilidIqra:'3',lastSetoran:{tipe:'Bacaan',subTipe:'Iqra Hitam',status:'Lancar'}});
if(s2_greenDraft.tipe!=='Bacaan'||s2_greenDraft.subTipe!=='Iqra Hijau'||s2_greenDraft.status!=='') {
  throw new Error('Draft individual Iqra harus mengikuti buku pada profil dan tetap mulai Belum Dinilai.');
}
const s2_incompleteDraft=s2_getDraft({id:72,program:'Iqra',jenisIqra:'',jilidIqra:'',lastSetoran:{subTipe:'Iqra Hitam',status:'Lancar'}});
if(s2_incompleteDraft.subTipe!==''||s2_incompleteDraft.status!=='') {
  throw new Error('Penempatan Iqra yang kosong tidak boleh diisi dari data setoran lama.');
}
const s2_individualViewStart=appScript.indexOf('function viewSetoranIndividual(fS) {');
const s2_individualViewEnd=appScript.indexOf('\nasync function submitSetoranIndividualBatch()',s2_individualViewStart);
const s2_individualViewSource=appScript.slice(s2_individualViewStart,s2_individualViewEnd);
if(!s2_individualViewSource.includes('const subtypeControl=lockedIqra')||
   !s2_individualViewSource.includes('const detailPlaceholder=lockedIqra&&hasPlacement')||
   !s2_individualViewSource.includes('needsPlacement?')||
   !s2_individualViewSource.includes('placementIncomplete||S.submitting')||
   !s2_individualViewSource.includes("Simpan '+selected.length+' setoran")) {
  throw new Error('Kartu individual harus memakai penempatan profil Iqra dan mengunci penyimpanan bila penempatan belum lengkap.');
}
const validatorStart = backend.indexOf('function validateIqraPlacement_(');
const validatorEnd = backend.indexOf('\nfunction addSantri(', validatorStart);
if (validatorStart < 0 || validatorEnd < 0) throw new Error('Validasi penempatan Iqra backend tidak ditemukan.');
const validator = new Function('safeStr', backend.slice(validatorStart, validatorEnd) +
  '\nreturn validateIqraPlacement_;')(value => String(value == null ? '' : value));
validator('Iqra', 'Iqra Hitam', '4', '25');
for (const invalid of [
  ['Iqra', 'Kitab lain', '2', '10'],
  ['Iqra', 'Iqra Hijau', '7', '10'],
  ['Iqra', 'Iqra Hijau', '2', '0'],
  ['Iqra', 'Iqra Hijau', '', '10'],
  ['Tahsin', 'Iqra Hitam', '2', '10']
]) {
  let rejected = false;
  try { validator(...invalid); } catch (error) { rejected = true; }
  if (!rejected) throw new Error('Backend menerima penempatan Iqra yang tidak valid: ' + invalid.join('/'));
}

if (!manifest.theme_color || !manifest.background_color) throw new Error('PWA theme colors are missing.');

function relativeLuminance(hex) {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map(index => parseInt(value.slice(index, index + 2), 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrastRatio(foreground, background) {
  const a = relativeLuminance(foreground), b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const contrastPairs = [
  ['light primary', '#26344d', '#f5f7fb'],
  ['light secondary', '#53627a', '#ffffff'],
  ['light muted', '#5e6c82', '#ffffff'],
  ['light faint', '#617086', '#ffffff'],
  ['dark primary', '#e6edf8', '#111a2a'],
  ['dark secondary', '#c2cde0', '#1a263a'],
  ['dark muted', '#aab7cc', '#1a263a'],
  ['dark faint', '#91a1bb', '#1a263a'],
  ['light amber status', '#805000', '#fff4d9'],
  ['light green status', '#12634b', '#e7f6ef'],
  ['light red status', '#a33b43', '#fff0ef'],
  ['dark amber status', '#ffdfa0', '#423722'],
  ['dark green status', '#a4e8ce', '#1d403b'],
  ['dark red status', '#ffc2c7', '#482b36'],
  ['white text on blue action', '#ffffff', '#304da9'],
  ['white text on green action', '#ffffff', '#12634b'],
  ['white text on amber action', '#ffffff', '#805000'],
  ['white text on danger action', '#ffffff', '#a33b43']
];
for (const [label, foreground, background] of contrastPairs) {
  if (contrastRatio(foreground, background) < 4.5) {
    throw new Error('Kontras warna belum memenuhi 4.5:1: ' + label);
  }
}
for (const selector of ['.bg-blue-500{background-color:#304da9}', '.bg-green-500,.bg-emerald-600{background-color:#12634b}', '.bg-amber-400,.bg-amber-500{background-color:#805000}']) {
  if (!css.includes(selector)) throw new Error('Warna tombol aksi belum memakai warna kontras tinggi.');
}

const pointSubmitStart=appScript.indexOf('async function submitPoin() {');
const pointSubmitEnd=appScript.indexOf('async function submitSetoran(e) {',pointSubmitStart);
if(pointSubmitStart<0||pointSubmitEnd<0) throw new Error('Alur penyimpanan poin cepat tidak ditemukan.');
const pointSubmitSource=appScript.slice(pointSubmitStart,pointSubmitEnd);
if(pointSubmitSource.includes('loadData(')) throw new Error('Penyimpanan poin tidak boleh memuat ulang seluruh roster.');
for (const label of ['togglePointStudent','selectPointStudents','selectPointRule','openPointsForStudent','Hadir hari ini','Berikan poin']) {
  if (!appScript.includes(label)) throw new Error('Kontrol poin cepat tidak tersedia: '+label);
}
if (!pointSubmitSource.includes('api(action, ...args)') ||
    !pointSubmitSource.includes("idempotencyKey('points_multi'") ||
    !pointSubmitSource.includes("idempotencyKey('points_custom'")) {
  throw new Error('Poin harus memakai endpoint batch dan idempotensi.');
}
const pointUiStart = appScript.indexOf('function viewPoin(fS) {');
const pointUiEnd = appScript.indexOf('function getSetoranDraft(student) {', pointUiStart);
if (pointUiStart < 0 || pointUiEnd < 0) throw new Error('UI apresiasi poin tidak ditemukan.');
const pointUiSource = appScript.slice(pointUiStart, pointUiEnd);
if (appScript.includes('function viewPoinIndividual(') || pointUiSource.includes('Massal (Lama)')) {
  throw new Error('Tampilan input poin lama masih aktif.');
}
if (!html.includes("navBtn('sesi','Sesi')") ||
    !html.includes("navBtn('progres','Progres')") ||
    !html.includes("navBtn('poin','Poin')") ||
    !html.includes("navBtn('laporan','Laporan')") ||
    !html.includes("bottomNavBtn('poin','Poin')") ||
    !html.includes('const navIconSvg = v =>')) {
  throw new Error('Navigasi utama harus menampilkan Sesi, Progres, Poin, dan Laporan dengan ikon konsisten.');
}
if (!appScript.includes('function openPointsForStudent(') || !appScript.includes('Beri poin')) {
  throw new Error('Aksi poin cepat dari profil santri tidak tersedia.');
}
if (!backend.includes('const chunkSize = 500;') ||
    !backend.includes('let endRow = pointLastRow;') ||
    !backend.includes('getRange(startRow, 1, endRow - startRow + 1, 5)') ||
    !backend.includes('for (let i = data.length - 1; i >= 0; i--)')) {
  throw new Error('Riwayat poin belum memakai pembacaan bertahap dari baris terbaru.');
}
if (!appScript.includes('function updateCustomPointPreview(')) {
  throw new Error('Ringkasan input poin khusus harus diperbarui langsung saat mengetik.');
}
const attendanceSubmitStart=appScript.indexOf('async function submitAbsen() {');
const attendanceSubmitEnd=appScript.indexOf('async function submitPoin() {',attendanceSubmitStart);
if(attendanceSubmitStart<0||attendanceSubmitEnd<0) throw new Error('Penyimpanan absensi tidak ditemukan.');
const attendanceSubmitSource=appScript.slice(attendanceSubmitStart,attendanceSubmitEnd);
if(attendanceSubmitSource.includes('loadAbsensi(')||!attendanceSubmitSource.includes("api('saveAttendance'")) {
  throw new Error('Penyimpanan absensi harus menyimpan sekali dan mempertahankan data lokal tanpa fetch ulang.');
}
const individualSetoranStart=appScript.indexOf('function viewSetoranIndividual(fS) {');
const individualSetoranEnd=appScript.indexOf('function viewSetoran(fS)',individualSetoranStart);
const individualSetoranSource=appScript.slice(individualSetoranStart,individualSetoranEnd);
const individualSubmitStart=appScript.indexOf('async function submitSetoranIndividualBatch() {');
const individualSubmitEnd=appScript.indexOf('function viewSetoran(fS)',individualSubmitStart);
const individualSubmitSource=appScript.slice(individualSubmitStart,individualSubmitEnd);
if(!appScript.includes('function getSetoranEligibleStudents()')||
   !individualSubmitSource.includes('getSetoranEligibleStudents()')||
   individualSubmitSource.includes('loadData(')||
   !individualSubmitSource.includes('student.lastSetoran={')||
   !individualSetoranSource.includes('value="Ada Koreksi"')||
   !individualSetoranSource.includes('value="Perlu Ulang"')) {
  throw new Error('Setoran detail harus mendukung pencarian lintas daftar, hasil penilaian backend, dan pembaruan lokal tanpa fetch roster.');
}
if(!appScript.includes("setoranMode: 'massal'")||
   !appScript.includes('Satu materi untuk kelompok')||
   !appScript.includes('Detail berbeda per santri')) {
  throw new Error('Input setoran harus mendahulukan satu materi untuk kelompok dan tetap menyediakan detail per santri.');
}
const saveAttendanceStart=backend.indexOf('function saveAttendance(token, payload) {');
const saveAttendanceEnd=backend.indexOf('\nfunction ',saveAttendanceStart+20);
const saveAttendanceSource=backend.slice(saveAttendanceStart,saveAttendanceEnd);
if(!saveAttendanceSource.includes('readStudentCoreRows_(studentSheet)')||
   saveAttendanceSource.includes('studentSheet.getDataRange()')||
   !saveAttendanceSource.includes('readAttendanceEntriesForDate_(attendanceSheet,payload.tanggal,3,4)')||
   saveAttendanceSource.includes('getRange(2, 2, lastRow - 1, 5)')||
   !saveAttendanceSource.includes('writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues)')) {
  throw new Error('Penyimpanan presensi harus membaca kolom operasional yang diperlukan dan memperbarui saldo yang berubah saja.');
}
const pointMultiStart=backend.indexOf('function savePointsMulti(token, studentIds, rulesList, requestId) {');
const pointMultiEnd=backend.indexOf('\nfunction ',pointMultiStart+20);
const pointMultiSource=backend.slice(pointMultiStart,pointMultiEnd);
const pointCustomStart=backend.indexOf('function saveCustomPoints(token, ids, amt, note, requestId) {');
const pointCustomEnd=backend.indexOf('\nfunction ',pointCustomStart+20);
const pointCustomSource=backend.slice(pointCustomStart,pointCustomEnd);
if(!backend.includes('function getPointRulesForWrite_()')||
   pointMultiSource.includes('getInitialData(token)')||
   !pointMultiSource.includes('getPointRulesForWrite_()')||
   !pointMultiSource.includes('invalidateStudentDashboardCache_()')||
   !pointCustomSource.includes('invalidateStudentDashboardCache_()')) {
  throw new Error('Penyimpanan poin harus mengambil aturan secara langsung dan tidak menghapus cache absensi.');
}
const setoranBatchStart=backend.indexOf('function saveSetoranBatch(token, entries, requestId, sessionClass) {');
const setoranBatchEnd=backend.indexOf('\nfunction ',setoranBatchStart+20);
const setoranBatchSource=backend.slice(setoranBatchStart,setoranBatchEnd);
const setoranMassStart=backend.indexOf('function saveSetoranMassal(token, data, requestId) {');
const setoranMassEnd=backend.indexOf('\nfunction ',setoranMassStart+20);
const setoranMassSource=backend.slice(setoranMassStart,setoranMassEnd);
if(!setoranBatchSource.includes('invalidateStudentDashboardCache_()')||
   !setoranMassSource.includes('invalidateStudentDashboardCache_()')||
   setoranMassSource.includes("safeStr(data.status).trim()||'Lancar'")||
   !setoranMassSource.includes('const rating=safeStr(data.status).trim()')||
   !setoranMassSource.includes("'Perlu Ulang'")) {
  throw new Error('Penyimpanan setoran harus memakai invalidasi cache terarah, menolak rating kosong, dan menerima Perlu Ulang.');
}
if(!setoranBatchSource.includes('readStudentSetoranRows_(studentSheet,studentCols)')||
   !setoranMassSource.includes('readStudentSetoranRows_(studentSheet,studentCols)')||
   setoranBatchSource.includes('studentSheet.getDataRange()')||
   setoranMassSource.includes('studentSheet.getDataRange()')) {
  throw new Error('Setoran massal/batch harus memakai pembacaan SANTRI yang dibatasi sampai kolom validasi terakhir.');
}
{
  const readerStart=backend.indexOf('function readStudentSetoranRows_(sheet, columns) {');
  const readerEnd=backend.indexOf('\nfunction ',readerStart+20);
  const readerSource=backend.slice(readerStart,readerEnd);
  if(readerStart<0||readerEnd<0||!readerSource.includes('Math.max(6,safeInt(columns.status),safeInt(columns.program),safeInt(columns.iqraType),safeInt(columns.iqraLevel))')) {
    throw new Error('Pembaca roster setoran harus menghitung lebar berdasarkan kolom yang benar-benar diperlukan.');
  }
  const reader=new Function('safeInt',readerSource+'\nreturn readStudentSetoranRows_;')(value=>Number(value)||0);
  let requested=null;
  const fakeSheet={getLastRow:()=>8,getRange:(...args)=>{requested=args;return {getValues:()=>[['header'],['row']]};}};
  const rows=reader(fakeSheet,{status:9,program:13,iqraType:17,iqraLevel:18});
  if(JSON.stringify(requested)!==JSON.stringify([1,1,8,18])||rows.length!==2) throw new Error('Pembaca roster setoran harus membaca satu rentang hingga kolom Iqra terakhir yang diperlukan.');
  let unexpectedRead=false;
  const empty=reader({getLastRow:()=>0,getRange:()=>{unexpectedRead=true;throw new Error('should not read empty sheet');}},{status:9,program:13,iqraType:17,iqraLevel:18});
  if(empty.length!==0||unexpectedRead) throw new Error('Pembaca roster setoran harus aman pada sheet tanpa baris.');
}

const attendanceReaderStart=backend.indexOf('function getAttendanceRowNumbersForDate_(sheet, dateKey) {');
const attendanceReaderEnd=backend.indexOf('\nfunction getAttendanceByDate(',attendanceReaderStart);
const attendanceReaderSource=backend.slice(attendanceReaderStart,attendanceReaderEnd);
if(attendanceReaderStart<0||
   !attendanceReaderSource.includes('getRange(2,1,lastRow-1,2)')||
   !attendanceReaderSource.includes('sessionDateKey(dateValues[i][1],dateValues[i][0])')||
   !attendanceReaderSource.includes('getRange(startRow,dataStartColumn,next-index,dataWidth)')||
   !attendanceReaderSource.includes('result.push({row:startRow+offset,values})')||
   !backend.includes('readAttendanceEntriesForDate_(attendanceSheet,payload.tanggal,3,4)')||
   !backend.includes('readAttendanceRowsForDate_(sheet,tanggal,3,5)')||
   !backend.includes('readAttendanceRowsForDate_(attendanceSheet,dateKey,3,4)')) {
  throw new Error('Pembacaan presensi harus memakai tanggal dengan fallback timestamp dan hanya membaca detail pada baris yang cocok.');
}
const attendanceReaderFactory=new Function('safeStr','formatDateKey','sessionDateKey',attendanceReaderSource+'\nreturn {readAttendanceRowsForDate_,readAttendanceEntriesForDate_,writeSparseColumnUpdates_};');
const testSessionDateKey=(value,fallback)=>{
  if(value instanceof Date&&!isNaN(value.getTime())) return value.toISOString().slice(0,10);
  const text=String(value==null?'':value).trim();
  if(/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  if(fallback instanceof Date&&!isNaN(fallback.getTime())) return fallback.toISOString().slice(0,10);
  return '';
};
const attendanceReaders=attendanceReaderFactory(
  value=>String(value==null?'':value),
  value=>value instanceof Date?value.toISOString().slice(0,10):String(value).slice(0,10),
  testSessionDateKey
);
const attendanceReader=attendanceReaders.readAttendanceRowsForDate_;
const attendanceRows=[
  [new Date('2026-12-29T10:00:00Z'),'2026-12-29',11,'A','K1','Hadir','-','G1'],
  [new Date('2026-12-30T10:00:00Z'),'2026-12-30',12,'B','K1','Izin','izin','G1'],
  [new Date('2026-12-29T10:00:00Z'),'2026-12-29',13,'C','K1','Hadir','-','G1'],
  [new Date('2026-12-30T10:00:00Z'),'invalid-date',14,'D','K2','Alfa','-','G2'],
  [new Date('2026-12-30T10:00:00Z'),'2026-12-30',15,'E','K2','Sakit','sakit','G2']
];
const readCalls=[];
const fakeAttendanceSheet={
  getLastRow:()=>attendanceRows.length+1,
  getRange:(row,col,count,width)=>{
    readCalls.push({row,col,count,width});
    return {getValues:()=>{
      const values=attendanceRows.slice(row-2,row-2+count);
      if(col===1&&width===2) return values.map(item=>[item[0],item[1]]);
      return values.map(item=>item.slice(col-1,col-1+width));
    }};
  }
};
const readMatchingAttendance=attendanceReader(fakeAttendanceSheet,'2026-12-30',3,5);
if(readMatchingAttendance.map(row=>row[0]).join(',')!=='12,14,15'||
   readCalls.length!==3||
   readCalls[0].col!==1||readCalls[0].width!==2||
   readCalls[1].row!==3||readCalls[1].count!==1||
   readCalls[2].row!==5||readCalls[2].count!==2) {
  throw new Error('Fixture presensi harus memasukkan baris bertanggal rusak dari timestamp Waktu, tanpa membaca seluruh log.');
}
const readCallsWithRows=[];
const fakeAttendanceSheetWithRows={
  getLastRow:()=>attendanceRows.length+1,
  getRange:(row,col,count,width)=>{
    readCallsWithRows.push({row,col,count,width});
    return {getValues:()=>{
      const values=attendanceRows.slice(row-2,row-2+count);
      if(col===1&&width===2) return values.map(item=>[item[0],item[1]]);
      return values.map(item=>item.slice(col-1,col-1+width));
    }};
  }
};
const attendanceEntries=attendanceReaders.readAttendanceEntriesForDate_(fakeAttendanceSheetWithRows,'2026-12-30',3,4);
if(attendanceEntries.map(entry=>entry.row).join(',')!=='3,5,6'||
   attendanceEntries.map(entry=>entry.values[0]).join(',')!=='12,14,15'||
   attendanceEntries[0].values[3]!=='Izin'||
   readCallsWithRows.length!==3) {
  throw new Error('Indeks presensi harus mempertahankan nomor baris dan status lama untuk tanggal target.');
}
const sparseWrites=[];
const fakeWriteSheet={getRange:(row,column,count,width)=>({
  setValues:values=>sparseWrites.push({row,column,count,width,values})
})};
const sparseUpdateCount=attendanceReaders.writeSparseColumnUpdates_(fakeWriteSheet,3,{4:20,5:22,8:25,10:31,11:32});
if(sparseUpdateCount!==5||sparseWrites.length!==3||
   sparseWrites.map(item=>item.row).join(',')!=='4,8,10'||
   sparseWrites.map(item=>item.count).join(',')!=='2,1,2'||
   sparseWrites.some(item=>item.column!==3||item.width!==1)) {
  throw new Error('Saldo poin harus ditulis hanya pada baris berubah dan dikelompokkan menjadi rentang berurutan.');
}
const fallbackWrites=[];
const fallbackValues=Array.from({length:30},(_,index)=>[index+100]);
const fallbackUpdates={};
for(let row=2;row<=30;row+=2) fallbackUpdates[row]=900+row;
const fallbackSheet={getRange:(row,column,count,width)=>({
  setValues:values=>fallbackWrites.push({row,column,count,width,values})
})};
const fallbackCount=attendanceReaders.writeSparseColumnUpdates_(fallbackSheet,3,fallbackUpdates,fallbackValues);
if(fallbackCount!==15||fallbackWrites.length!==1||
   fallbackWrites[0].row!==2||fallbackWrites[0].count!==30||
   fallbackWrites[0].values[0][0]!==902||
   fallbackWrites[0].values[1][0]!==101||
   fallbackWrites[0].values[28][0]!==930) {
  throw new Error('Pembaruan poin yang tersebar harus beralih ke satu penulisan kolom berdasarkan snapshot yang sudah dibaca.');
}
const pointWriteFunctions=['savePointsMulti','saveCustomPoints','savePointsBatch'];
for(const functionName of pointWriteFunctions) {
  const start=backend.indexOf('function '+functionName+'(');
  const end=backend.indexOf('\nfunction ',start+20);
  const source=backend.slice(start,end);
  if(start<0||!source.includes('readStudentCoreRows_(studentSheet)')||
     !source.includes('writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues)')||
     source.includes('studentSheet.getDataRange()')||
     !source.includes('markIdempotentActionPending(transaction)')) {
    throw new Error(functionName+' harus membaca kolom inti dan memperbarui hanya saldo penerima dengan idempotensi tetap aktif.');
  }
}
const readCoreStart=backend.indexOf('function readStudentCoreRows_(sheet) {');
const readCoreEnd=backend.indexOf('\nfunction ',readCoreStart+20);
const readCoreSource=backend.slice(readCoreStart,readCoreEnd);
const coreCalls=[];
const fakeCoreSheet={
  getLastRow:()=>4,
  getRange:(row,column,count,width)=>{
    coreCalls.push({row,column,count,width});
    return {getValues:()=>[['ID','Nama','Poin','Gelar','PIN','Kelas','Status'],[1,'A',3,'B','1234','K1','Aktif'],[2,'B',5,'B','1234','K1','Aktif'],[3,'C',7,'B','1234','K1','Nonaktif']]};
  }
};
const readCore=new Function('ensureColumn',readCoreSource+'\nreturn readStudentCoreRows_;')(()=>7);
const coreResult=readCore(fakeCoreSheet);
if(coreCalls.length!==1||coreCalls[0].row!==1||coreCalls[0].column!==1||coreCalls[0].count!==4||coreCalls[0].width!==7||coreResult.statusCol!==6) {
  throw new Error('Transaksi poin/absensi harus membaca hanya kolom A sampai Status, bukan seluruh kolom profil.');
}
if (!/^const CACHE_NAME = 'tpq-bani-saleh-v\d+';$/m.test(serviceWorker)) throw new Error('Service worker cache harus menggunakan versi yang eksplisit.');

{
const pointSubmitStart2=appScript.indexOf('async function submitPoin() {');
const pointSubmitEnd2=appScript.indexOf('\nasync function submitSetoran',pointSubmitStart2);
const pointSubmitSource2=appScript.slice(pointSubmitStart2,pointSubmitEnd2);
if(!attendanceSubmitSource.includes('if(!result||result.success!==true)')) throw new Error('Presensi harus menunggu konfirmasi server.');
const sessionAttendanceStart2=appScript.indexOf('async function submitSessionAttendance() {');
const sessionAttendanceEnd2=appScript.indexOf('\nfunction applySessionMaterialToPresent()',sessionAttendanceStart2);
const sessionAttendanceSource2=appScript.slice(sessionAttendanceStart2,sessionAttendanceEnd2);
const sessionAttendanceAck2=sessionAttendanceSource2.indexOf('if(!result||result.success!==true)');
const sessionAttendanceSaved2=sessionAttendanceSource2.indexOf('S.sessionAttendanceSaved=true');
if(sessionAttendanceStart2<0||sessionAttendanceAck2<0||sessionAttendanceSaved2<0||sessionAttendanceAck2>sessionAttendanceSaved2) throw new Error('Sesi tidak boleh menandai presensi tersimpan sebelum server mengonfirmasi success.');
const pointLockAt2=pointSubmitSource2.indexOf('S.submitting = true;');
const pointIdemAt2=pointSubmitSource2.indexOf('await idempotencyKey(');
const pointTryAt2=pointSubmitSource2.indexOf('try {');
if(pointLockAt2<0||pointIdemAt2<0||pointTryAt2<0||pointLockAt2>pointIdemAt2||pointTryAt2>pointIdemAt2) throw new Error('Poin harus mengunci tombol dan menangkap error sebelum membuat request ID secara asynchronous.');
const sessionSetoranStart2=appScript.indexOf('async function submitSessionSetoran() {');
const sessionSetoranEnd2=appScript.indexOf('\nlet progressLoadVersion=0;',sessionSetoranStart2);
const sessionSetoranSource2=appScript.slice(sessionSetoranStart2,sessionSetoranEnd2);
const sessionSetoranLock2=sessionSetoranSource2.indexOf('S.sessionSaving=true; S.submitting=true; render();');
const sessionSetoranIdem2=sessionSetoranSource2.indexOf('await idempotencyKey(\'session_setoran\'');
const sessionSetoranTry2=sessionSetoranSource2.indexOf('try {');
if(sessionSetoranStart2<0||sessionSetoranLock2<0||sessionSetoranIdem2<0||sessionSetoranTry2<0||sessionSetoranLock2>sessionSetoranIdem2||sessionSetoranTry2>sessionSetoranIdem2) throw new Error('Simpan hasil Sesi harus mengunci UI dan menangkap kegagalan sebelum membuat request ID.');
if(!pointSubmitSource2.includes('if(!result||result.success!==true)') || pointSubmitSource2.indexOf('if(!result||result.success!==true)')>pointSubmitSource2.indexOf('clearIdempotencyKey(actionKey)')) throw new Error('Poin hanya boleh menghapus idempotency setelah server mengonfirmasi.');
for(const handlerName2 of ['function togglePointStudent(id)','function selectPointRule(id)','function selectPointStudents(mode)']) { const at=appScript.indexOf(handlerName2); const stop=appScript.indexOf('\nfunction ',at+handlerName2.length); const body=at>=0?appScript.slice(at,stop):''; if(!body.includes('if(S.submitting) return;')) throw new Error('Kontrol Poin harus terkunci selama penyimpanan: '+handlerName2); }
const archiveLoadStart2=appScript.indexOf('async function loadSantriArchive() {');
const archiveLoadEnd2=appScript.indexOf('\nasync function archiveStudent(',archiveLoadStart2);
const archiveLoadSource2=appScript.slice(archiveLoadStart2,archiveLoadEnd2);
if(!archiveLoadSource2.includes('S.archiveLoading=true') || !archiveLoadSource2.includes('S.archiveError=')) throw new Error('Arsip santri harus menampilkan status loading dan error.');
const santriSaveStart2=appScript.indexOf('async function saveSantri() {');
const santriSaveEnd2=appScript.indexOf('\nfunction viewPengaturan()',santriSaveStart2);
const santriSaveSource2=appScript.slice(santriSaveStart2,santriSaveEnd2);
if(!santriSaveSource2.includes('S.submitting=true') || !santriSaveSource2.includes('result.success!==true') || !santriSaveSource2.includes('finally')) throw new Error('Form santri harus mencegah submit ganda dan menunggu server.');
const userLoadStart2=appScript.indexOf('async function loadUsers() {');
const userLoadEnd2=appScript.indexOf('\nasync function saveUserAccount()',userLoadStart2);
const userLoadSource2=appScript.slice(userLoadStart2,userLoadEnd2);
if(!userLoadSource2.includes('S.usersLoading=true') || !userLoadSource2.includes('S.usersError=')) throw new Error('Daftar akun harus mempunyai status loading dan error.');
const userSaveStart2=appScript.indexOf('async function saveUserAccount() {');
const userSaveEnd2=appScript.indexOf('\nasync function deleteUserAccount(',userSaveStart2);
const userSaveSource2=appScript.slice(userSaveStart2,userSaveEnd2);
if(!userSaveSource2.includes('S.submitting=true') || !userSaveSource2.includes('result.success!==true') || !userSaveSource2.includes('finally')) throw new Error('Penyimpanan akun harus mencegah submit ganda dan menunggu konfirmasi.');
if(!appScript.includes("async function saveAturan() {\n  if(!isAdminSession()||S.submitting) return;") || !appScript.includes("api('addAturan',payload)") || !appScript.includes('result.success!==true')) throw new Error('Pengaturan aturan poin harus divalidasi dan dikonfirmasi backend.');
const reportLoadStart2=appScript.indexOf('async function loadReportData() {');
const reportLoadEnd2=appScript.indexOf('\n// PWA:',reportLoadStart2);
const reportLoadSource2=appScript.slice(reportLoadStart2,reportLoadEnd2);
const reportViewStart2=appScript.indexOf('function viewRekap() {');
const reportViewEnd2=appScript.indexOf('\nfunction viewKlasemen()',reportViewStart2);
const reportViewSource2=appScript.slice(reportViewStart2,reportViewEnd2);
if(!reportLoadSource2.includes('S.reportError=') || !reportViewSource2.includes('S.reportError?') || !reportViewSource2.includes('onclick="loadReportData()"')) throw new Error('Laporan harus menunjukkan error dan menyediakan coba lagi.');
if(!serviceWorker.includes("CACHE_NAME = 'tpq-bani-saleh-v32'") || !html.includes('href="./styles.css?v=32"') || !serviceWorker.includes("'./styles.css?v=32'")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell yang sama.');
if(!css.includes('.app-error-state{')) throw new Error('Komponen error state belum mendapat style.');
}

{
const clientFingerprintStart3=appScript.indexOf('function clientPayloadFingerprint(payload) {');
const idempotencyHelperStart3=appScript.indexOf('function idempotencyKey(action, payload) {',clientFingerprintStart3);
const idempotencyHelperEnd3=appScript.indexOf('\nfunction clearIdempotencyKey(',idempotencyHelperStart3);
const clientFingerprintSource3=appScript.slice(clientFingerprintStart3,idempotencyHelperStart3);
const idempotencyHelperSource3=appScript.slice(idempotencyHelperStart3,idempotencyHelperEnd3);
if(clientFingerprintStart3<0||idempotencyHelperStart3<0||idempotencyHelperEnd3<0||!idempotencyHelperSource3.includes('fingerprint=await clientPayloadFingerprint(payload)')||clientFingerprintSource3.includes('localStorage')||!idempotencyHelperSource3.includes('JSON.stringify({id,fingerprint,createdAt:Date.now()})')||idempotencyHelperSource3.includes('JSON.stringify({id,serialized')) throw new Error('Fingerprint idempotency browser harus berupa SHA-256 dan hanya menyimpan hash, bukan payload sensitif mentah.');
if(!appScript.includes("api('addSantri',p,requestId)")||!appScript.includes("clearIdempotencyKey('santri_add')")||!appScript.includes('Tetapkan PIN baru melalui Edit Profil')) throw new Error('Pembuatan santri harus memakai idempotency dan memulihkan alur bila respons awal hilang tanpa menyimpan PIN di storage.');
if(!appScript.includes("api('addUser',payload,requestId)")||!appScript.includes("clearIdempotencyKey('user_add')")) throw new Error('Pembuatan akun harus memakai idempotency dan mempertahankan request ID sampai sukses.');
const addSantriStart3=backend.indexOf('function addSantri(token, p, requestId) {');
const addSantriEnd3=backend.indexOf('\nfunction ',addSantriStart3+20);
const addSantriSource3=backend.slice(addSantriStart3,addSantriEnd3);
if(addSantriStart3<0||!addSantriSource3.includes("beginIdempotentAction('santri_add', requestId, transactionPayload)")||!addSantriSource3.includes('if (transaction.cacheHit) return transaction.result;')||!addSantriSource3.includes('completeIdempotentAction(transaction, { success: true, id })')||!addSantriSource3.includes('const result = { success: true, id, pin }')) throw new Error('Backend addSantri harus menghindari duplikasi dan tidak menyimpan PIN di hasil idempotency.');
const addUserStart3=backend.indexOf('function addUser(token, payload, requestId) {');
const addUserEnd3=backend.indexOf('\nfunction ',addUserStart3+20);
const addUserSource3=backend.slice(addUserStart3,addUserEnd3);
if(addUserStart3<0||!addUserSource3.includes("beginIdempotentAction('user_add', requestId, transactionPayload)")||!addUserSource3.includes('if (transaction.cacheHit) return transaction.result;')||!addUserSource3.includes('completeIdempotentAction(transaction, result)')) throw new Error('Backend addUser harus menghindari pembuatan akun ganda saat retry.');
const props3={}; const cacheValues3={};
const scriptProperties3={getProperties:()=>({...props3}),getProperty:key=>props3[key]||null,setProperty:(key,value)=>{props3[key]=value;},deleteProperty:key=>{delete props3[key];}};
const scriptCache3={get:key=>cacheValues3[key]||null,put:(key,value)=>{cacheValues3[key]=value;}};
const idempotencyParts3=backend.slice(backend.indexOf('function beginIdempotentAction('),backend.indexOf('\nfunction ',backend.indexOf('function completeIdempotentAction(')+20));
const idempotencyFns3=new Function('PropertiesService','CacheService','formatDateKey','makeIdempotencyFingerprint','safeStr','IDEMPOTENCY_TTL_MS',idempotencyParts3+'\nreturn {beginIdempotentAction,markIdempotentActionPending,completeIdempotentAction};')( {getScriptProperties:()=>scriptProperties3}, {getScriptCache:()=>scriptCache3}, ()=> '2026-12-30', value=>JSON.stringify(value), value=>String(value==null?'':value), 30*24*60*60*1000);
const idempotencyPayload3={name:'Santri Retry',kelas:'Kelompok A',program:'Iqra'};
const firstTransaction3=idempotencyFns3.beginIdempotentAction('santri_add','retry-create-001',idempotencyPayload3);
if(firstTransaction3.cacheHit) throw new Error('Transaksi pembuatan pertama tidak boleh menjadi cache hit.');
idempotencyFns3.markIdempotentActionPending(firstTransaction3);
let pendingRetryRejected3=false; try{idempotencyFns3.beginIdempotentAction('santri_add','retry-create-001',idempotencyPayload3);}catch(e){pendingRetryRejected3=String(e.message||e).includes('belum memiliki konfirmasi akhir');}
if(!pendingRetryRejected3) throw new Error('Retry transaksi yang masih pending harus ditolak untuk mencegah mutasi ganda.');
const pendingPropertyKey3='txn_santri_add_retry-create-001';
const pendingRecord3=JSON.parse(props3[pendingPropertyKey3]);
pendingRecord3.ts=1; props3[pendingPropertyKey3]=JSON.stringify(pendingRecord3);
delete cacheValues3.txn_cleanup_on;
let agedPendingRejected3=false; try{idempotencyFns3.beginIdempotentAction('santri_add','retry-create-001',idempotencyPayload3);}catch(e){agedPendingRejected3=String(e.message||e).includes('belum memiliki konfirmasi akhir');}
if(!agedPendingRejected3||!props3[pendingPropertyKey3]) throw new Error('Pending yang belum pasti tidak boleh dihapus otomatis oleh housekeeping TTL.');
idempotencyFns3.completeIdempotentAction(firstTransaction3,{success:true,id:901});
const retryTransaction3=idempotencyFns3.beginIdempotentAction('santri_add','retry-create-001',idempotencyPayload3);
if(!retryTransaction3.cacheHit||retryTransaction3.result.id!==901) throw new Error('Retry identik pada transaksi completed harus mengembalikan hasil pertama.');
let mismatchRejected3=false; try{idempotencyFns3.beginIdempotentAction('santri_add','retry-create-001',{...idempotencyPayload3,name:'Nama Berbeda'});}catch(e){mismatchRejected3=true;}
if(!mismatchRejected3) throw new Error('Request ID yang sama dengan payload berbeda harus ditolak backend.');
const idempotentMutations3=[
 ['savePointsMulti','writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues)'],
 ['saveCustomPoints','writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues)'],
 ['savePointsBatch','writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues)'],
 ['saveSetoranMassal','sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 9).setValues(rows)'],
 ['saveSetoranBatch','sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 9).setValues(rows)'],
 ['addSantri','sheet.appendRow(row)'],
 ['addUser','sheet.appendRow(row)']
];
for(const [functionName,writeMarker] of idempotentMutations3) {
 const functionStart=backend.indexOf('function '+functionName+'(');
 const functionEnd=backend.indexOf('\nfunction ',functionStart+20);
 const functionSource=backend.slice(functionStart,functionEnd);
 const pendingAt=functionSource.indexOf('markIdempotentActionPending(transaction)');
 const writeAt=functionSource.indexOf(writeMarker);
 if(functionStart<0||pendingAt<0||writeAt<0||pendingAt>writeAt||
    (functionSource.match(/markIdempotentActionPending\(transaction\)/g)||[]).length!==1) {
   throw new Error(functionName+' harus menulis satu marker pending sebelum mutasi spreadsheet.');
 }
}
}
{
const clientIdemStart4=appScript.indexOf('async function clientPayloadFingerprint(payload) {');
const clientIdemEnd4=appScript.indexOf('\nfunction clearIdempotencyKey(',clientIdemStart4);
const clientIdemSource4=appScript.slice(clientIdemStart4,clientIdemEnd4);
if(clientIdemStart4<0||!clientIdemSource4.includes("window.crypto.subtle.digest('SHA-256'")||!clientIdemSource4.includes('fingerprint=await clientPayloadFingerprint(payload)')||clientIdemSource4.includes('fingerprint=JSON.stringify(payload)')) throw new Error('Fingerprint browser harus menggunakan SHA-256 dan tidak menyimpan payload sensitif mentah.');
const awaitedIdempotencyCalls4=(appScript.match(/await idempotencyKey\(/g)||[]).length;
if(awaitedIdempotencyCalls4!==7) throw new Error('Semua tujuh operasi transaksi harus menunggu pembuatan idempotency key secara asynchronous.');
const addSantriStart4=backend.indexOf('function addSantri(token, p, requestId) {');
const addSantriEnd4=backend.indexOf('\nfunction ',addSantriStart4+20);
const addSantriSource4=backend.slice(addSantriStart4,addSantriEnd4);
if(addSantriStart4<0||!addSantriSource4.includes("beginIdempotentAction('santri_add', requestId, transactionPayload)")||!addSantriSource4.includes('if (transaction.cacheHit) return transaction.result;')||!addSantriSource4.includes('completeIdempotentAction(transaction, { success: true, id })')||!addSantriSource4.includes('const result = { success: true, id, pin }')) throw new Error('Pembuatan santri harus retry-safe tanpa menyimpan PIN pada hasil idempotensi.');
const addUserStart4=backend.indexOf('function addUser(token, payload, requestId) {');
const addUserEnd4=backend.indexOf('\nfunction ',addUserStart4+20);
const addUserSource4=backend.slice(addUserStart4,addUserEnd4);
if(addUserStart4<0||!addUserSource4.includes("beginIdempotentAction('user_add', requestId, transactionPayload)")||!addUserSource4.includes('if (transaction.cacheHit) return transaction.result;')||!addUserSource4.includes('completeIdempotentAction(transaction, result)')) throw new Error('Pembuatan akun harus retry-safe.');
const idempotencySource5=appScript.slice(appScript.indexOf('async function idempotencyKey('),appScript.indexOf('\nfunction clearIdempotencyKey(',appScript.indexOf('async function idempotencyKey('))); if(!idempotencySource5.includes('saved.fingerprint===serialized')||!idempotencySource5.includes('localStorage.setItem(key,JSON.stringify({id:saved.id,fingerprint,createdAt:saved.createdAt||Date.now()}))')) throw new Error('Kunci transaksi versi lama harus dimigrasikan tanpa mengubah request ID yang belum terselesaikan.');
}

{
const setoranMassalViewStart5=appScript.indexOf('function viewSetoran(fS) {');
const setoranMassalViewEnd5=appScript.indexOf('\nfunction viewRekap',setoranMassalViewStart5);
const setoranMassalView5=appScript.slice(setoranMassalViewStart5,setoranMassalViewEnd5);
if(!setoranMassalView5.includes('rosterPager(eligibleVisible.length') || setoranMassalView5.includes('rosterPager(fS.length') || !setoranMassalView5.includes('Tambah semua hasil (${eligibleVisible.length})') || !setoranMassalView5.includes('Ganti dengan hasil filter') || !setoranMassalView5.includes('role="checkbox" tabindex="0" aria-checked="${isSel}"')) throw new Error('Setoran massal harus memakai pager berdasarkan materi yang cocok, membedakan tambah/ganti, dan mempertahankan kartu pilihan aksesibel.');
const massalContextStart=appScript.indexOf('function changeSetoranMassalContext(field,value) {');
const massalContextEnd=appScript.indexOf('\nfunction ',massalContextStart+20);
const massalContext=appScript.slice(massalContextStart,massalContextEnd);
if(!appScript.includes('function toggleSetoranMassalStudent(studentId)') || !appScript.includes('function resetSetoranMassalDetail()') || !massalContext.includes('resetSetoranMassalDetail()') || !massalContext.includes('syncSetoranMassalSelection(true)')) throw new Error('Perubahan materi Setoran massal harus mereset detail dan menyaring pilihan yang tidak lagi cocok.');
}
{
const attendanceSaveStart6=appScript.indexOf('async function submitAbsen() {');
const attendanceSaveEnd6=appScript.indexOf('\nasync function submitPoin()',attendanceSaveStart6);
const attendanceSaveSource6=appScript.slice(attendanceSaveStart6,attendanceSaveEnd6);
if(attendanceSaveSource6.includes('if (!confirm(`Simpan presensi')||!attendanceSaveSource6.includes('result.success!==true')||!appScript.includes("'Simpan presensi · '+fS.length+' santri'")) throw new Error('Presensi harus mengurangi konfirmasi ekstra dan hanya berhasil setelah konfirmasi server.');
const pointViewStart6=appScript.indexOf('function viewPoin(fS) {');
const pointViewEnd6=appScript.indexOf('\nfunction viewProgress(fS)',pointViewStart6);
const pointViewSource6=appScript.slice(pointViewStart6,pointViewEnd6);
if(!pointViewSource6.includes("(S.submitting?'disabled':'')+' onclick=\"selectPointRule")||!pointViewSource6.includes("(S.submitting?'disabled':'')+' onclick=\"selectPointStudents")||!pointViewSource6.includes("aria-label=\"Pilih '+esc(student.name)+' untuk poin\"")||!pointViewSource6.includes("(S.submitting?'disabled':'')+' oninput=\"updateCustomPointPreview")) throw new Error('Seluruh kontrol Poin harus terkunci saat penyimpanan berlangsung.');
const progressLoadStart6=appScript.indexOf('async function loadStudentProgress() {');
const progressLoadEnd6=appScript.indexOf('\nasync function loadSantriArchive()',progressLoadStart6);
const progressLoadSource6=appScript.slice(progressLoadStart6,progressLoadEnd6);
const progressViewStart6=appScript.indexOf('function viewProgress(fS) {');
const progressViewEnd6=appScript.indexOf('\nasync function loadReportData()',progressViewStart6);
const progressViewSource6=appScript.slice(progressViewStart6,progressViewEnd6);
if(!progressLoadSource6.includes('S.progressLoading=true')||!progressLoadSource6.includes('S.progressError=')||progressLoadSource6.includes('S.reportLoading')||!progressViewSource6.includes('S.progressLoading')||!progressViewSource6.includes('S.progressError?')||!progressViewSource6.includes('onclick=\"loadStudentProgress()\"')) throw new Error('Progres harus memiliki state loading/error/retry sendiri, terpisah dari laporan.');
const raporLoadStart6=appScript.indexOf('async function loadRapor() {');
const raporLoadEnd6=appScript.indexOf('\nasync function doLogin()',raporLoadStart6);
const raporLoadSource6=appScript.slice(raporLoadStart6,raporLoadEnd6);
const raporViewStart6=appScript.indexOf('function viewRapor() {');
const raporViewEnd6=appScript.indexOf('\nasync function shareWA()',raporViewStart6);
const raporViewSource6=appScript.slice(raporViewStart6,raporViewEnd6);
if(!raporLoadSource6.includes('S.raporLoading=true')||!raporLoadSource6.includes('S.raporError=')||raporLoadSource6.includes('S.reportLoading')||!raporViewSource6.includes('S.raporLoading')||!raporViewSource6.includes('S.raporError?')||!raporViewSource6.includes('onclick=\"loadRapor()\"')) throw new Error('Rapor harus memiliki state loading/error/retry sendiri, terpisah dari laporan.');
const sundayHeader6='<div>M</div><div>S</div><div>S</div><div>R</div><div>K</div><div>J</div><div>S</div>';
if((appScript.split(sundayHeader6).length-1)<2) throw new Error('Header kalender rekap dan rapor harus konsisten dengan kolom Minggu–Sabtu.');
if(!appScript.includes('await loadSantriArchive();\n    showToast(\'Santri diarsipkan')||!appScript.includes('await loadSantriArchive();\n    showToast(\'Santri diaktifkan')) throw new Error('Daftar arsip harus dimuat ulang setelah santri diarsipkan atau dipulihkan.');
if(!appScript.includes('async function removeAturan(id)')||!appScript.includes("api('deleteAturan',id)")||!appScript.includes('Server belum mengonfirmasi penghapusan aturan.')) throw new Error('Penghapusan aturan poin harus memiliki pengunci dan konfirmasi server.');
}

{
  const draftStart=appScript.indexOf('function getSetoranDraft(student) {');
  const draftEnd=appScript.indexOf('\nfunction changeIndividualSetoranType(',draftStart);
  const draftSource=appScript.slice(draftStart,draftEnd);
  if(draftStart<0||draftEnd<0||
     !draftSource.includes('hasValidLastSubType')||
     !draftSource.includes("isQuranStudent(student)?'Bacaan':'Hafalan'")||
     !draftSource.includes("defaultType==='Bacaan'?'Al-Quran':'Hafalan Surah'")) {
    throw new Error('Default setoran non-Iqra harus memakai jenis bacaan yang tidak ditolak validator.');
  }
  const draftState={setoranDrafts:{}};
  const makeDraft=new Function('S','isIqraStudent','isQuranStudent',draftSource+'\nreturn getSetoranDraft;')(draftState,()=>false,student=>Number(student.id)===2);
  const hafalanDraft=makeDraft({id:1,lastSetoran:null});
  if(hafalanDraft.tipe!=='Hafalan'||hafalanDraft.subTipe!=='Hafalan Surah') throw new Error('Santri non-Iqra tanpa riwayat harus mendapat default Hafalan Surah.');
  const quranDraft=makeDraft({id:2,lastSetoran:{tipe:'Bacaan',subTipe:'Iqra Hitam'}});
  if(quranDraft.tipe!=='Bacaan'||quranDraft.subTipe!=='Al-Quran') throw new Error('Riwayat Iqra lama tidak boleh menjadi default untuk santri non-Iqra.');

  const individualChangeStart=appScript.indexOf('function syncIndividualSetoranSubmitState() {');
  const individualChangeEnd=appScript.indexOf('\nfunction changeIndividualSetoranRating(',individualChangeStart);
  const individualChangeSource=appScript.slice(individualChangeStart,individualChangeEnd);
  if(individualChangeStart<0||individualChangeEnd<0||
     !individualChangeSource.includes("draft.status=''")||
     !individualChangeSource.includes("rating.value=''")||
     !individualChangeSource.includes('button.disabled=!selected.length||invalid||unrated||placementIncomplete')) {
    throw new Error('Perubahan detail harus mengosongkan penilaian yang terlihat dan mengunci tombol simpan sampai dinilai ulang.');
  }
  const student={id:7};
  const draft={include:true,saved:false,detail:'Halaman 2',status:'Lancar',tipe:'Hafalan'};
  const ratingControl={value:'Lancar'};
  const saveControl={disabled:false};
  const card={querySelector:()=>ratingControl};
  const mockDocument={querySelector:selector=>selector.includes('data-setoran-individual-submit')?saveControl:card};
  const individualState={submitting:false,students:[student]};
  const individualChange=new Function('S','document','getSetoranEligibleStudents','getSetoranDraft','isIqraStudent','hasCompleteIqraPlacement',individualChangeSource+'\nreturn changeIndividualSetoranDetail;')(
    individualState,mockDocument,()=>[student],()=>draft,()=>false,()=>true
  );
  individualChange(7,'Halaman 3');
  if(draft.status!==''||ratingControl.value!==''||saveControl.disabled!==true) throw new Error('Tes perilaku: detail baru harus membatalkan rating lama dan menonaktifkan simpan.');
  
  if(!appScript.includes('data-setoran-student-card=')||
     !appScript.includes('data-setoran-rating ')||
     !appScript.includes('data-setoran-individual-submit')) throw new Error('Kontrol setoran individual harus memiliki selector stabil untuk sinkronisasi UI.');
}

{
  const massalStart=appScript.indexOf('function changeMassalSetoranRating(value) {');
  const massalEnd=appScript.indexOf('\nfunction viewSetoran(fS)',massalStart);
  const massalSource=appScript.slice(massalStart,massalEnd);
  if(massalStart<0||massalEnd<0||!massalSource.includes("S.setoranData.status=value")||!massalSource.includes('button.disabled=!!S.submitting||!S.setoranData.studentIds.length')) {
    throw new Error('Rating setoran massal harus memperbarui status tombol simpan langsung.');
  }
  const button={disabled:true};
  const state={submitting:false,setoranData:{studentIds:[1],status:''}};
  const handler=new Function('S','document',massalSource+'\nreturn changeMassalSetoranRating;')(state,{querySelector:()=>button});
  handler('Lancar');
  if(button.disabled||state.setoranData.status!=='Lancar') throw new Error('Tes perilaku: rating setelah memilih santri harus langsung mengaktifkan tombol simpan.');
  state.setoranData.studentIds=[];
  handler('Ada Koreksi');
  if(!button.disabled) throw new Error('Tombol simpan massal harus tetap nonaktif tanpa penerima.');

  const progress=appScript.slice(appScript.indexOf('function changeProgressPeriod(which,value)'),appScript.indexOf('\nasync function loadStudentProgress()',appScript.indexOf('function changeProgressPeriod(which,value)')));
  const rapor=appScript.slice(appScript.indexOf('function changeRaporPeriod(which,value)'),appScript.indexOf('\nfunction setQuickDateRange',appScript.indexOf('function changeRaporPeriod(which,value)')));
  if(!progress.includes('S.progressLoading=false')||progress.includes('S.reportLoading=false')||!rapor.includes('S.raporLoading=false')||rapor.includes('S.reportLoading=false')) {
    throw new Error('Perubahan periode harus menghapus flag loading Progress dan Rapor yang sesuai.');
  }
}

{
  const applyStart=appScript.indexOf('function applySessionMaterialToPresent() {');
  const applyEnd=appScript.indexOf('\nasync function submitSessionSetoran()',applyStart);
  const applySource=appScript.slice(applyStart,applyEnd);
  if(applyStart<0||applyEnd<0||
     !applySource.includes('getSessionMaterialDetailValue(student)')||
     !applySource.includes('subTipe:getSessionMaterialSubType(student)')||
     !applySource.includes('details[String(student.id)]')) {
    throw new Error('Materi sesi Iqra harus menghasilkan detail berdasarkan jilid dan buku masing-masing santri.');
  }
  const detailStart=appScript.indexOf('function getSessionMaterialDetailValue(student) {');
  const detailEnd=appScript.indexOf('\nfunction buildSessionMaterialDetail()',detailStart);
  const detailSource=appScript.slice(detailStart,detailEnd);
  const getDetail=new Function('S','SURAH_AYAT',detailSource+'\nreturn getSessionMaterialDetailValue;')(
    {sessionMaterial:{tipe:'Bacaan',subTipe:'Iqra Hitam'},setoranData:{jilid:'1',halaman:'12'}},{}
  );
  if(getDetail({jilidIqra:4})!=='Jilid 4, Hal 12') throw new Error('Tes perilaku: santri jilid 4 harus menerima detail Jilid 4 walau kontrol halaman dipakai bersama.');
}

{
  const recoveryStart=backend.indexOf('function getIdempotentRecoveryForRequest_(functionName, args) {');
  const recoveryEnd=backend.indexOf('\nfunction doPost(e)',recoveryStart);
  const recoverySource=backend.slice(recoveryStart,recoveryEnd);
  if(recoveryStart<0||recoveryEnd<0||
     !recoverySource.includes('makeIdempotencyFingerprint(payload)')||
     !recoverySource.includes('record.fingerprint !== fingerprint')||
     !recoverySource.includes('case \'saveSetoranBatch\'')) {
    throw new Error('Recovery transaksi harus membandingkan fingerprint payload sebelum mengembalikan hasil tersimpan.');
  }
  const recoveryProps={};
  const recoveryFn=new Function('safeStr','verifySession','verifyStaffSession','makeIdempotencyFingerprint','PropertiesService','normalizeStudentProgram_',recoverySource+'\nreturn getIdempotentRecoveryForRequest_;')(
    value=>String(value==null?'':value),()=>true,()=>true,value=>JSON.stringify(value),
    {getScriptProperties:()=>({getProperty:key=>recoveryProps[key]||null})},
    value=>String(value==null?'':value).trim()
  );
  const entries=[{studentId:22,tipe:'Bacaan',subTipe:'Al-Quran',detail:'Juz 30',status:'Lancar'}];
  const fingerprintPayload={entries,sessionClass:'Kelas A'};
  recoveryProps['txn_setoran_batch_recovery-1']=JSON.stringify({
    state:'completed',fingerprint:JSON.stringify(fingerprintPayload),result:{success:true,jumlah:1}
  });
  const valid=recoveryFn('saveSetoranBatch',['token',entries,'recovery-1','Kelas A']);
  if(!valid||valid.state!=='completed'||valid.result.jumlah!==1) throw new Error('Retry dengan fingerprint yang sama harus dapat memulihkan hasil selesai.');
  const changed=recoveryFn('saveSetoranBatch',['token',[{...entries[0],detail:'Juz 29'}],'recovery-1','Kelas A']);
  if(changed!==null) throw new Error('Request ID yang sama dengan payload berbeda tidak boleh menerima hasil lama.');
}

{
  const htmlBytes=Buffer.byteLength(html,'utf8');
  const cssBytes=Buffer.byteLength(css,'utf8');
  if(htmlBytes>250000||cssBytes>90000) {
    throw new Error('Initial frontend payload melewati budget source: HTML '+htmlBytes+' byte, CSS '+cssBytes+' byte.');
  }
  if(/<script\b[^>]*\bsrc\s*=/i.test(html)||
     /tailwindcss\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com/i.test(html+'\n'+css)||
     /@import\s+(?:url\()?\s*['"]?https?:/i.test(css)) {
    throw new Error('Runtime UI harus tetap memakai aset lokal; jangan menambahkan CDN CSS/JavaScript yang memperlambat initial load.');
  }
  if(!/<html[^>]*\blang=["']id["']/i.test(html)||
     !/<meta[^>]*name=["']viewport["'][^>]*content=["'][^"']*width=device-width/i.test(html)) {
    throw new Error('Dokumen harus mempertahankan bahasa Indonesia dan viewport responsif mobile.');
  }

  const stylesheetRefs=[...html.matchAll(/<link[^>]*href=["']([^"']*styles\.css(?:\?[^"']*)?)["'][^>]*>/gi)].map(match=>match[1]);
  if(stylesheetRefs.length!==1) throw new Error('Aplikasi harus memakai satu stylesheet lokal untuk menjaga urutan dan cache yang konsisten.');
  const versionMatch=stylesheetRefs[0].match(/[?&]v=(\d+)/);
  const cacheMatch=serviceWorker.match(/const CACHE_NAME = ['"]tpq-bani-saleh-v(\d+)['"]/);
  if(!versionMatch||!cacheMatch||versionMatch[1]!==cacheMatch[1]) {
    throw new Error('Versi stylesheet index.html harus sama dengan versi cache service worker.');
  }
  const shellMatch=serviceWorker.match(/const APP_SHELL = \[(.*?)\];/s);
  const shellSource=shellMatch?shellMatch[1]:'';
  if(!shellSource.includes("'./'")||
     !shellSource.includes("'./index.html'")||
     !shellSource.includes("'./styles.css?v='+versionMatch[1]")&&
       !shellSource.includes("'./styles.css?v="+versionMatch[1]+"'")||
     !shellSource.includes("'./manifest.json'")) {
    throw new Error('App shell PWA harus mem-precache root, HTML, CSS versi aktif, dan manifest.');
  }
  if(!serviceWorker.includes("url.hostname === 'script.google.com'")||
     !serviceWorker.includes("url.hostname === 'script.googleusercontent.com'")||
     !serviceWorker.includes("if (request.method !== 'GET') return;")) {
    throw new Error('Service worker tidak boleh meng-cache request GAS atau request non-GET.');
  }
  if(!serviceWorker.includes('self.skipWaiting()')||!serviceWorker.includes('self.clients.claim()')) {
    throw new Error('Pembaruan service worker harus mengaktifkan cache versi baru dan mengambil kendali client.');
  }
  if(manifest.display!=='standalone'||manifest.scope!=='./'||
     !String(manifest.start_url||'').startsWith('./')||
     !Array.isArray(manifest.icons)||manifest.icons.length<2||
     !manifest.icons.some(icon=>icon.sizes==='192x192')||
     !manifest.icons.some(icon=>icon.sizes==='512x512')||
     !Array.isArray(manifest.shortcuts)||manifest.shortcuts.length<2) {
    throw new Error('Manifest harus memiliki identitas installable, dua ukuran ikon, dan pintasan inti.');
  }
  if(!/register\(['"]\.\/sw\.js['"]\)/.test(appScript)) {
    throw new Error('Frontend harus mendaftarkan service worker lokal.');
  }
}

{
  const schemaHeaderStart=backend.indexOf('function ensureColumns_(sheet, requiredHeaders) {');
  const schemaHeaderEnd=backend.indexOf('\nfunction ',schemaHeaderStart+20);
  const schemaHeaderSource=backend.slice(schemaHeaderStart,schemaHeaderEnd);
  if(schemaHeaderStart<0||schemaHeaderEnd<0||!schemaHeaderSource.includes('getRange(1,1,1,lastCol).getValues()')||
     !schemaHeaderSource.includes('setValues([missing])')) {
    throw new Error('Pemeriksaan skema harus membaca header sekali dan menambah semua header yang hilang dalam satu operasi.');
  }
  const headerCalls=[];
  const headerWrites=[];
  const fakeHeaderSheet={
    getLastColumn:()=>6,
    getRange:(row,column,count,width)=>({
      getValues:()=>{headerCalls.push({row,column,count,width});return [['ID','Nama','Poin','Gelar','PIN','Kelas']];},
      setValues:values=>headerWrites.push({row,column,count,width,values})
    })
  };
  const ensureHeaders=new Function('safeStr',schemaHeaderSource+'\nreturn ensureColumns_;')(value=>String(value==null?'':value));
  const newColumns=ensureHeaders(fakeHeaderSheet,['Status','Tanggal_Masuk','Program']);
  if(newColumns.Status!==7||newColumns.Tanggal_Masuk!==8||newColumns.Program!==9||
     headerCalls.length!==1||headerCalls[0].row!==1||headerCalls[0].width!==6||
     headerWrites.length!==1||headerWrites[0].column!==7||
     headerWrites[0].values[0].join(',')!=='Status,Tanggal_Masuk,Program') {
    throw new Error('Penambahan header yang hilang harus memakai satu pembacaan dan satu penulisan berurutan.');
  }
  const existingCalls=[];
  const fakeExistingSheet={
    getLastColumn:()=>5,
    getRange:(row,column,count,width)=>({
      getValues:()=>{existingCalls.push({row,column,count,width});return [['ID','Nama','Poin','Status','Program']];},
      setValues:values=>existingCalls.push({write:true,row,column,count,width,values})
    })
  };
  const existingColumns=ensureHeaders(fakeExistingSheet,['Status','Program','Jenis_Iqra']);
  if(existingColumns.Status!==4||existingColumns.Program!==5||existingColumns.Jenis_Iqra!==6||
     existingCalls.length!==2||!existingCalls[1].write||existingCalls[1].column!==6) {
    throw new Error('Pemetaan header lama harus dipertahankan tanpa membuat kolom duplikat.');
  }
  if(!backend.includes('const SANTRI_SCHEMA_HEADERS_ = [')||
     !backend.includes('ensureColumns_(santri,SANTRI_SCHEMA_HEADERS_)')||
     !backend.includes("ensureColumns_(users,['Role','Kelas'])")||
     !backend.includes('return {santri:santriCols};')||
     !backend.includes('getAllStudentRecords(schema && schema.santri)')) {
    throw new Error('Pemuatan awal harus memakai pemetaan kolom hasil pemeriksaan skema yang sama, bukan memindai header ulang.');
  }
}


{
  const findStudentRowStart=backend.indexOf('function findStudentRowNumberById_(sheet, studentId) {');
  const findStudentRowEnd=backend.indexOf('\nfunction ',findStudentRowStart+20);
  const readStudentRowStart=backend.indexOf('function readStudentRowById_(sheet, studentId, includeFormulas) {');
  const readStudentRowEnd=backend.indexOf('\nfunction ',readStudentRowStart+20);
  const countActiveStart=backend.indexOf('function countActiveStudents_(statusColumn) {');
  const countActiveEnd=backend.indexOf('\nfunction ',countActiveStart+20);
  if(findStudentRowStart<0||findStudentRowEnd<0||readStudentRowStart<0||readStudentRowEnd<0||countActiveStart<0||countActiveEnd<0) {
    throw new Error('Helper pembacaan satu baris santri dan hitung santri aktif belum tersedia.');
  }
  const lookupSource=backend.slice(findStudentRowStart,findStudentRowEnd);
  const readSource=backend.slice(readStudentRowStart,readStudentRowEnd);
  const countSource=backend.slice(countActiveStart,countActiveEnd);
  const helpers=new Function('safeInt','safeStr','ensureColumn','getSheetOrThrow',lookupSource+'\n'+readSource+'\n'+countSource+'\nreturn {findStudentRowNumberById_,readStudentRowById_,countActiveStudents_};')(
    value=>{const n=Number.parseInt(value,10);return Number.isFinite(n)?n:0;},
    value=>String(value==null?'':value),
    ()=>9,
    ()=>fakeSheet
  );
  const calls=[];
  const rows=[
    [101,'Santri A',10,'Berkembang','PIN-A','Kelas 1','Aktif'],
    [202,'Santri B',20,'Berkembang','PIN-B','Kelas 2','Aktif'],
    [303,'Santri C',30,'Berkembang','PIN-C','Kelas 3','Nonaktif']
  ];
  const fakeSheet={
    getLastRow:()=>4,
    getLastColumn:()=>7,
    getRange:(row,column,numRows,numColumns)=>({
      getValues:()=>{
        calls.push({row,column,numRows,numColumns,method:'values'});
        if(row===2&&column===1&&numColumns===1) return rows.map(item=>[item[0]]);
        if(row===2&&column===7&&numRows===3&&numColumns===1) return [['Aktif'],['Aktif'],['Nonaktif']];
        if(row>=2&&row<=4&&numRows===1) return [rows[row-2].slice(0,numColumns)];
        return [];
      },
      getFormulas:()=>{
        calls.push({row,column,numRows,numColumns,method:'formulas'});
        return [Array(numColumns).fill('')];
      }
    })
  };
  const found=helpers.readStudentRowById_(fakeSheet,202,true);
  if(!found||found.rowNumber!==3||found.values[1]!=='Santri B'||!Array.isArray(found.formulas)) {
    throw new Error('Pembacaan baris santri harus menemukan ID tepat dan tetap menyediakan formula saat mutasi admin.');
  }
  if(calls.length!==3||calls[0].row!==2||calls[0].numColumns!==1||calls[1].row!==3||calls[1].numRows!==1||calls[1].numColumns!==7||calls[2].method!=='formulas') {
    throw new Error('Pencarian santri harus membaca kolom ID lalu hanya satu baris profil, bukan seluruh tabel.');
  }
  calls.length=0;
  const missing=helpers.readStudentRowById_(fakeSheet,999,false);
  if(missing!==null||calls.length!==1||calls[0].numColumns!==1) {
    throw new Error('ID santri yang tidak ditemukan tidak boleh memicu pembacaan seluruh profil.');
  }
  const activeCount=helpers.countActiveStudents_(7);
  if(activeCount!==2) throw new Error('Hitung santri aktif harus memakai satu kolom status dan tetap menerima status kosong/aktif.');
  const getHistorySource=backend.slice(backend.indexOf('function getSetoranHistory('),backend.indexOf('\nfunction getRekapSetoran('));
  const getRaporSource=backend.slice(backend.indexOf('function getRaporSantri('),backend.indexOf('\nfunction getStudentProgress('));
  const getProgressSource=backend.slice(backend.indexOf('function getStudentProgress('),backend.indexOf('\nfunction generateRaporText('));
  const loginSantriSource=backend.slice(backend.indexOf('function loginSantri('),backend.indexOf('\nfunction logoutUser('));
  const updateStudentSource=backend.slice(backend.indexOf('function updateSantri('),backend.indexOf('\nfunction deleteSantri('));
  const archiveSource=backend.slice(backend.indexOf('function archiveSantri('),backend.indexOf('\nfunction restoreSantri('));
  const restoreSource=backend.slice(backend.indexOf('function restoreSantri('),backend.indexOf('\nfunction getSantriArchive('));
  for(const [name,source] of [['getSetoranHistory',getHistorySource],['getRaporSantri',getRaporSource],['getStudentProgress',getProgressSource]]) {
    if(!source.includes('readStudentRowById_(')||source.includes("getSheetOrThrow('SANTRI').getDataRange()")) throw new Error(name+' harus membaca profil santri per ID, bukan seluruh sheet.');
  }
  if(!loginSantriSource.includes('findStudentRowNumberById_(')||loginSantriSource.includes("getSheetOrThrow('SANTRI').getDataRange()")) throw new Error('Login santri harus mencari ID melalui kolom pertama dan membaca baris yang cocok saja.');
  for(const [name,source] of [['updateSantri',updateStudentSource],['archiveSantri',archiveSource],['restoreSantri',restoreSource]]) {
    if(!source.includes('readStudentRowById_(sheet, id, true)')||source.includes('getDataRange()')) throw new Error(name+' harus membaca dan mempertahankan formula pada baris santri yang dituju saja.');
  }
  if(!getRaporSource.includes('countActiveStudents_(studentCols.status)')) throw new Error('Rapor tidak boleh membaca ulang seluruh profil hanya untuk menghitung santri aktif.');
}
{
  const touchTargets=[
    ['.app-entry-edit{min-height:44px','aksi edit catatan sesi'],
    ['.app-point-shortcuts button,.app-iqra-quick-groups button{min-height:44px','pintasan aktivitas'],
    ['.app-icon-button{width:44px;height:44px;min-height:44px','tombol toolbar'],
    ['.app-logout-button{min-height:44px','tombol keluar'],
    ['.app-error-state button{min-height:44px','aksi coba ulang']
  ];
  for(const [marker,label] of touchTargets) if(!css.includes(marker)) throw new Error('Target sentuh minimal 44px belum terpenuhi untuk '+label+'.');
  if(!serviceWorker.includes("CACHE_NAME = 'tpq-bani-saleh-v32'")||!html.includes('href="./styles.css?v=32"')||!serviceWorker.includes("'./styles.css?v=32'")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell v32 yang sama.');
}


{
  const getManagementStart=appScript.indexOf('function getFilteredSantriManagementRows() {');
  const getManagementEnd=appScript.indexOf('\nfunction ',getManagementStart+20);
  const openIssueStart=appScript.indexOf('function openSantriQualityFilter(issue) {');
  const openIssueEnd=appScript.indexOf('\nfunction ',openIssueStart+20);
  const clearIssueStart=appScript.indexOf('function clearSantriQualityFilter() {');
  const clearIssueEnd=appScript.indexOf('\nfunction ',clearIssueStart+20);
  if(getManagementStart<0||getManagementEnd<0||openIssueStart<0||openIssueEnd<0||clearIssueStart<0||clearIssueEnd<0) throw new Error('Aksi tindak lanjut kualitas data belum tersedia.');
  const students=[
    {id:1,name:'Santri tanpa kelas dan program',kelas:'',program:''},
    {id:2,name:'Iqra lengkap',kelas:'A',program:'Iqra',jenisIqra:'Iqra Hitam',jilidIqra:'2'},
    {id:3,name:'Iqra belum lengkap',kelas:'A',program:'Iqra',jenisIqra:'Iqra Hijau',jilidIqra:''},
    {id:4,name:'Tahsin lengkap',kelas:'B',program:'Tahsin'}
  ];
  const state={santriProgramFilter:'Semua',santriBookFilter:'Semua',santriJilidFilter:'Semua',santriIssueFilter:'',filterKelas:'',searchTerm:''};
  const filterFn=new Function('S','getFilteredStudents','canonicalStudentProgram','isIqraStudent',appScript.slice(getManagementStart,getManagementEnd)+'\nreturn getFilteredSantriManagementRows;')(
    state,()=>students,student=>String(student.program||'').toLowerCase()==='iqra'?'Iqra':(student.program?'Tahsin':'Belum diatur'),student=>String(student.program||'').toLowerCase()==='iqra'
  );
  state.santriIssueFilter='kelas';
  if(filterFn().map(row=>row.id).join(',')!=='1') throw new Error('Filter dashboard Tanpa kelas harus hanya menampilkan santri tanpa kelas.');
  state.santriIssueFilter='program';
  if(filterFn().map(row=>row.id).join(',')!=='1') throw new Error('Filter dashboard Tanpa program harus hanya menampilkan santri tanpa program.');
  state.santriIssueFilter='iqra';
  if(filterFn().map(row=>row.id).join(',')!=='3') throw new Error('Filter dashboard Iqra harus hanya menampilkan penempatan yang belum lengkap.');
  let rendered=0,mainRendered=0;
  const openIssue=new Function('S','isAdminSession','render',appScript.slice(openIssueStart,openIssueEnd)+'\nreturn openSantriQualityFilter;')(state,()=>true,()=>rendered++);
  openIssue('iqra');
  if(state.view!=='santri'||state.santriIssueFilter!=='iqra'||state.searchTerm!==''||state.filterKelas!==''||state.santriPage!==0||rendered!==1) throw new Error('Pintasan kualitas data harus membuka direktori aktif dengan filter bersih yang tepat.');
  const clearIssue=new Function('S','renderMainOnly',appScript.slice(clearIssueStart,clearIssueEnd)+'\nreturn clearSantriQualityFilter;')(state,()=>mainRendered++);
  clearIssue();
  if(state.santriIssueFilter!==''||state.santriPage!==0||mainRendered!==1) throw new Error('Filter tindak lanjut harus dapat dihapus tanpa memuat ulang data.');
  const dashboardStart=appScript.indexOf('function viewDashboard(fS) {');
  const dashboardEnd=appScript.indexOf('\nfunction ',dashboardStart+20);
  const dashboardSource=appScript.slice(dashboardStart,dashboardEnd);
  if(!dashboardSource.includes('openSantriQualityFilter(')||!dashboardSource.includes('qualityRows')||!dashboardSource.includes('openSantriQualityFilter(&quot;')) throw new Error('Setiap temuan kualitas data pada dashboard admin harus menjadi pintasan dengan handler klik yang valid.');
  const santriStart=appScript.indexOf('function viewSantri() {');
  const santriEnd=appScript.indexOf('\nasync function saveSantri()',santriStart);
  const santriViewSource=appScript.slice(santriStart,santriEnd);
  if(!santriViewSource.includes('issueFilterNotice')||!santriViewSource.includes('clearSantriQualityFilter()')) throw new Error('Direktori santri harus menjelaskan filter tindak lanjut yang sedang aktif dan menyediakan reset.');
}
{
  const summaryStart=backend.indexOf('function buildAdminRosterSummary_(allStudents) {');
  const summaryEnd=backend.indexOf('\nfunction getInitialData(',summaryStart);
  if(summaryStart<0||summaryEnd<0) throw new Error('Ringkasan kualitas data admin tidak ditemukan.');
  const buildSummary=new Function('safeStr',backend.slice(summaryStart,summaryEnd)+'\nreturn buildAdminRosterSummary_;')(value=>String(value==null?'':value));
  const summary=buildSummary([
    {id:1,status:'Aktif',kelas:'',program:''},
    {id:2,status:'Aktif',kelas:'A',program:'Iqra',jenisIqra:'Iqra Hijau',jilidIqra:''},
    {id:3,status:'Aktif',kelas:'B',program:'Tahsin'},
    {id:4,status:'Nonaktif',kelas:'',program:'Iqra',jenisIqra:'',jilidIqra:''}
  ]);
  const q=summary.kualitasData||{};
  if(q.tanpaKelas!==1||q.tanpaProgram!==1||q.iqraBelumLengkap!==1||q.perluDitindaklanjuti!==2) {
    throw new Error('Jumlah santri terdampak pada ringkasan kualitas harus unik dan tidak menghitung santri nonaktif.');
  }
}
{
  if(!/\.app-admin-quality-list button\s*\{[^}]*min-height:\s*44px/.test(css)||!css.includes('.app-quality-filter-note button{')||!css.includes('.app-admin-quality-list button:focus-visible')) throw new Error('Tindak lanjut kualitas data harus aksesibel dan memiliki target sentuh 44px.');
  if(!serviceWorker.includes("CACHE_NAME = 'tpq-bani-saleh-v32'")||!html.includes('href="./styles.css?v=32"')||!serviceWorker.includes("'./styles.css?v=32'")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell v32 yang sama.');
}

{
  if(!backend.includes("const INITIAL_DATA_CACHE_KEY = 'initial_data_v5';")) throw new Error('Cache ringkasan admin harus dinaikkan ketika kontrak cache berubah.');
}

{
  const followFnStart=appScript.indexOf('function isProgressFollowUpStudent(student) {');
  const followFnEnd=appScript.indexOf('\nfunction ',followFnStart+20);
  const openFnStart=appScript.indexOf('function openProgressFollowUpFilter() {');
  const openFnEnd=appScript.indexOf('\nfunction ',openFnStart+20);
  const clearFnStart=appScript.indexOf('function clearProgressFollowUpFilter() {');
  const clearFnEnd=appScript.indexOf('\nfunction ',clearFnStart+20);
  if(followFnStart<0||followFnEnd<0||openFnStart<0||openFnEnd<0||clearFnStart<0||clearFnEnd<0) throw new Error('Filter tindak lanjut progres belum tersedia.');
  const isFollow=new Function(appScript.slice(followFnStart,followFnEnd)+'\nreturn isProgressFollowUpStudent;')();
  if(!isFollow({lastSetoran:{status:'Ada Koreksi'}})||!isFollow({lastSetoran:{status:'Perlu Ulang'}})||!isFollow({lastSetoran:{status:'Tidak Lancar'}})||isFollow({lastSetoran:{status:'Lancar'}})||isFollow({lastSetoran:null})) {
    throw new Error('Daftar tindak lanjut harus mencakup Ada Koreksi, Perlu Ulang, dan Tidak Lancar saja.');
  }
  const state={progressFollowUpFilter:false,progressStudent:'12',progressData:{},progressError:'error',progressPage:4};
  let navigated='',mainRendered=0;
  const open=new Function('S','isStudentSession','goto',appScript.slice(openFnStart,openFnEnd)+'\nreturn openProgressFollowUpFilter;')(state,()=>false,value=>navigated=value);
  open();
  if(!state.progressFollowUpFilter||state.progressStudent!==''||state.progressData!==null||state.progressError!==''||state.progressPage!==0||navigated!=='progres') throw new Error('Tombol tindak lanjut harus membuka daftar terfilter tanpa memuat profil lama.');
  const clear=new Function('S','renderMainOnly',appScript.slice(clearFnStart,clearFnEnd)+'\nreturn clearProgressFollowUpFilter;')(state,()=>mainRendered++);
  clear();
  if(state.progressFollowUpFilter||state.progressPage!==0||mainRendered!==1) throw new Error('Filter tindak lanjut harus bisa dikembalikan ke daftar umum.');
  const dashboardStart=appScript.indexOf('function viewDashboard(fS) {');
  const dashboardEnd=appScript.indexOf('\nfunction ',dashboardStart+20);
  const dashboardSource=appScript.slice(dashboardStart,dashboardEnd);
  if(!dashboardSource.includes('followUpStudents.length')||!dashboardSource.includes('openProgressFollowUpFilter()')||!dashboardSource.includes("openStudentProgress('+student.id+')")) throw new Error('Angka tindak lanjut dashboard harus menghitung seluruh santri, membuka daftar yang sesuai, dan mempertahankan tautan ke santri individual.');
  const progressStart=appScript.indexOf('function viewProgress(fS) {');
  const progressEnd=appScript.indexOf('\nfunction ',progressStart+20);
  const progressSource=appScript.slice(progressStart,progressEnd);
  if(!progressSource.includes('sourceRows.filter(isProgressFollowUpStudent)')||!progressSource.includes('followUpFilterNote')||!progressSource.includes('selectableBase.filter(isProgressFollowUpStudent)')||!progressSource.includes('app-progress-followup-meta')) throw new Error('Halaman progres harus memfilter roster, pilihan santri, dan menampilkan alasan tindak lanjut.');
  const openIndividualStart=appScript.indexOf('function openStudentProgress(id) {');
  const openIndividualEnd=appScript.indexOf('\nfunction ',openIndividualStart+20);
  if(!appScript.slice(openIndividualStart,openIndividualEnd).includes('S.progressFollowUpFilter=false')) throw new Error('Pintasan santri individual harus menghapus filter tindak lanjut global.');
}


{
  const loaderStart=appScript.indexOf('async function loadStudentHomeSummary(force) {');
  const loaderEnd=appScript.indexOf('\nasync function doLogin()',loaderStart);
  if(loaderStart<0||loaderEnd<0) throw new Error('Loader ringkasan dashboard santri belum tersedia.');
  const loader=appScript.slice(loaderStart,loaderEnd);
  if(!loader.includes("if (!isStudentSession()) return;")||
     !loader.includes("api('getRaporSantri',studentId,firstDayOfMonthLocalISO(),todayLocalISO())")||
     !loader.includes('requestVersion!==S.studentHomeRequestVersion')||
     !loader.includes("studentId!==String(currentStudentId()||'')")) {
    throw new Error('Ringkasan santri harus memakai endpoint rapor yang terotorisasi dan mengabaikan respons yang sudah kedaluwarsa.');
  }
  const dashboardStart=appScript.indexOf('function viewDashboard(fS) {');
  const dashboardEnd=appScript.indexOf('\nfunction ',dashboardStart+20);
  const dashboard=appScript.slice(dashboardStart,dashboardEnd);
  for(const marker of ['studentHomeStudentId','data.hadir','data.sakit','data.izin','data.alfa','data.totalPoinBulan','setoranTerakhir','Catatan guru','Riwayat belajar','Rapor saya','bukan persentase jadwal']) {
    if(!dashboard.includes(marker)) throw new Error('Dashboard santri belum menampilkan informasi pribadi: '+marker);
  }
  if(!dashboard.includes('loadStudentHomeSummary(true)')||!dashboard.includes("String(S.studentHomeStudentId||'')===String(currentStudentId()||'')")) {
    throw new Error('Dashboard santri harus menyediakan retry dan memisahkan data berdasarkan ID akun aktif.');
  }
  const loginStart=appScript.indexOf('async function doLogin() {');
  const loginEnd=appScript.indexOf('\nasync function doLogout()',loginStart);
  if(!appScript.slice(loginStart,loginEnd).includes('await loadStudentHomeSummary(true)')) throw new Error('Login santri harus memuat ringkasan pribadinya.');
  const gotoStart=appScript.indexOf('async function goto(v) {');
  const gotoEnd=appScript.indexOf('\nfunction renderLogin()',gotoStart);
  if(!appScript.slice(gotoStart,gotoEnd).includes('await loadStudentHomeSummary(false)')) throw new Error('Kembali ke dashboard santri harus memakai cache pendek dan memuat ulang saat kedaluwarsa.');
  if(!appScript.includes("else if (S.user && token() && isStudentSession())")||!appScript.includes("await loadStudentHomeSummary(true);")) throw new Error('Sesi santri yang dipulihkan saat reload harus memuat dashboard pribadinya.');
  if(!appScript.includes("S.studentHomeRequestVersion=(S.studentHomeRequestVersion||0)+1")) throw new Error('Logout harus membatalkan respons ringkasan santri yang masih berjalan.');
}
{
  if(!css.includes('.app-student-home-stat{min-height:76px}')||!css.includes('.app-student-teacher-note{')) throw new Error('Kartu ringkasan dan catatan guru harus memiliki styling khusus yang mudah dibaca.');
  if(!html.includes('href="./styles.css?v=32"')||!serviceWorker.includes("'./styles.css?v=32'")||!serviceWorker.includes("tpq-bani-saleh-v32")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell v32 yang sama.');
}


{
  const eligibleIds=Array.from({length:80},(_,i)=>i+1);
  const state={setoranData:{studentIds:[]}};
  let renders=0;
  const updateStart=appScript.indexOf('function updateSetoranMassalSelection(visibleIds,selectedIds,mode) {');
  const updateEnd=appScript.indexOf('\nfunction ',updateStart+20);
  const update=new Function('S','getSetoranMassalEligibleStudents','renderMainOnly',appScript.slice(updateStart,updateEnd)+'\nreturn updateSetoranMassalSelection;')(state,()=>eligibleIds.map(id=>({id})),()=>renders++);
  const first=Array.from({length:30},(_,i)=>i+1),second=Array.from({length:30},(_,i)=>i+31),search=Array.from({length:15},(_,i)=>i+61);
  update(first,first.slice(0,5),'add');
  update(second,second.slice(0,5),'add');
  update(search,[61,62],'add');
  if(state.setoranData.studentIds.length!==12||new Set(state.setoranData.studentIds).size!==12) throw new Error('Setoran harus mempertahankan 5+5 pilihan lintas halaman dan penerima hasil pencarian tanpa duplikasi.');
  update(search,[61,63],'replace');
  if(state.setoranData.studentIds.join(',')!=='61,63') throw new Error('Ganti hasil filter harus mengganti seluruh penerima lama dengan pilihan hasil filter baru.');
  const clearVisibleStart=appScript.indexOf('function clearVisibleSetoranMassalSelection(visibleIds) {');
  const clearVisibleEnd=appScript.indexOf('\nfunction ',clearVisibleStart+20);
  const clearVisible=new Function('S','renderMainOnly',appScript.slice(clearVisibleStart,clearVisibleEnd)+'\nreturn clearVisibleSetoranMassalSelection;')(state,()=>renders++);
  clearVisible([61]);
  if(state.setoranData.studentIds.join(',')!=='63') throw new Error('Kosongkan halaman Setoran hanya menghapus penerima dari halaman tersebut.');
  const clearAllStart=appScript.indexOf('function clearAllSetoranMassalSelection() {');
  const clearAllEnd=appScript.indexOf('\nfunction ',clearAllStart+20);
  const clearAll=new Function('S','renderMainOnly',appScript.slice(clearAllStart,clearAllEnd)+'\nreturn clearAllSetoranMassalSelection;')(state,()=>renders++);
  clearAll();
  if(state.setoranData.studentIds.length!==0||renders!==6) throw new Error('Kosongkan semua harus menghapus seluruh pilihan transaksi.');
}
{
  const syncStart=appScript.indexOf('function syncSetoranMassalSelection(showNotice) {');
  const syncEnd=appScript.indexOf('\nfunction ',syncStart+20);
  const state={setoranData:{studentIds:[101,102,103]}};
  let notice='';
  const sync=new Function('S','getSetoranMassalEligibleStudents','showToast',appScript.slice(syncStart,syncEnd)+'\nreturn syncSetoranMassalSelection;')(state,()=>[{id:101},{id:103}],value=>notice=value);
  if(sync(true)!==1||state.setoranData.studentIds.join(',')!=='101,103'||!notice.includes('materi aktif')) throw new Error('Pergantian materi atau kelas harus mengeluarkan hanya pilihan yang tidak lagi valid dan memberi tahu guru.');
  const draftState={setoranDrafts:{'1':{include:true,saved:false,detail:'Halaman 8'},'2':{include:true,saved:true,detail:'Selesai'},'3':{include:true,saved:false,detail:'Surah'}}};
  let draftNotice='';
  const draftStart=appScript.indexOf('function syncIndividualSetoranSelectionScope(showNotice) {');
  const draftEnd=appScript.indexOf('\nfunction ',draftStart+20);
  const syncDraft=new Function('S','getSetoranEligibleStudents','showToast',appScript.slice(draftStart,draftEnd)+'\nreturn syncIndividualSetoranSelectionScope;')(draftState,()=>[{id:1}],value=>draftNotice=value);
  if(syncDraft(true)!==1||draftState.setoranDrafts['1'].include!==true||draftState.setoranDrafts['2'].include!==true||draftState.setoranDrafts['3'].include!==false||draftState.setoranDrafts['3'].detail!=='Surah'||!draftNotice.includes('Draft detail')) throw new Error('Pergantian kelas harus membatalkan pilihan dari kelas lama tanpa menghapus draft per ID.');
}
{
  const detailStart=appScript.indexOf('function getSetoranMassalDetail(d) {');
  const detailEnd=appScript.indexOf('\nasync function submitSetoran(e)',detailStart);
  if(detailStart<0||detailEnd<0) throw new Error('Validasi detail Setoran massal tidak ditemukan.');
  const detailFn=new Function('SURAH_AYAT',appScript.slice(detailStart,detailEnd)+'\nreturn getSetoranMassalDetail;')({'An-Nas':6,'Al-Ikhlas':4});
  if(!detailFn({tipe:'Bacaan',subTipe:'Iqra Hitam',jilid:'2',halaman:'12'}).ok||
     !detailFn({tipe:'Bacaan',subTipe:'Al-Quran',juz:'30',surah:'An-Nas',ayatStart:'1',ayatEnd:'6'}).ok||
     detailFn({tipe:'Bacaan',subTipe:'Iqra Hijau',jilid:'1',halaman:'0'}).ok||
     detailFn({tipe:'Bacaan',subTipe:'Al-Quran',juz:'30',surah:'An-Nas',ayatStart:'2',ayatEnd:'8'}).ok||
     !detailFn({tipe:'Hafalan',detailManual:'An-Nas'}).ok||
     detailFn({tipe:'Hafalan',detailManual:'   '}).ok) throw new Error('Validasi detail Setoran massal gagal untuk Iqra, Al-Quran, atau Hafalan.');
}
{
  const todayIdsStart=appScript.indexOf('function getTodayHadirIds() {');
  const todayIdsEnd=appScript.indexOf('\nfunction getHadirIds()',todayIdsStart);
  const todayIdsSource=appScript.slice(todayIdsStart,todayIdsEnd);
  const getToday=new Function('S','todayLocalISO',todayIdsSource+'\nreturn getTodayHadirIds;');
  const state={todayAttendanceDate:'2026-12-30',todayAttendanceData:[{studentId:1,status:'Hadir'},{studentId:2,status:'Izin'},{studentId:3,status:'Hadir'}]};
  if(getToday(state,()=> '2026-12-30')().join(',')!=='1,3'||getToday(state,()=> '2026-12-31')().length!==0) throw new Error('Aksi Hadir hanya boleh memilih status yang berasal dari tanggal hari ini.');
  const todayLoader=appScript.slice(appScript.indexOf('async function loadTodayAttendance(force) {'),todayIdsStart);
  if(!todayLoader.includes("api('getAttendanceByDate',requestedDate)")||!todayLoader.includes('requestedDate!==todayLocalISO()')) throw new Error('Presensi Hadir harus mengambil data endpoint untuk tanggal lokal hari ini.');
}
{
  const submitStart=appScript.indexOf('async function submitSetoran(e) {');
  const submitEnd=appScript.indexOf('\nfunction toggleDarkMode()',submitStart);
  const submit=appScript.slice(submitStart,submitEnd);
  if(!submit.includes("idempotencyKey('setoran_massal',payload)")||!submit.includes("clearIdempotencyKey('setoran_massal')")||!submit.includes('result.success!==true')||!submit.includes('if(!confirm(')||!submit.includes('S.setoranData.studentIds=[]')) throw new Error('Simpan Setoran massal harus meminta konfirmasi dan hanya mengosongkan pilihan setelah sukses server.');
  const idemStart=appScript.indexOf('async function idempotencyKey(action, payload) {');
  const idemEnd=appScript.indexOf('\nfunction clearIdempotencyKey',idemStart);
  const idem=appScript.slice(idemStart,idemEnd);
  if(!idem.includes('Masih ada transaksi ')||!idem.includes('saved.fingerprint===fingerprint')) throw new Error('Kunci transaksi pending tidak boleh diganti oleh payload baru sebelum rekonsiliasi.');
}
{
  const massalStart=appScript.indexOf('function viewSetoran(fS) {');
  const massalEnd=appScript.indexOf('\nfunction viewRekap()',massalStart);
  const massal=appScript.slice(massalStart,massalEnd);
  if(!massal.includes("updateSetoranMassalSelection(eligibleVisible.map(s=>s.id),eligibleVisible.map(s=>s.id),'add')")||!massal.includes("updateSetoranMassalSelection(eligibleVisible.map(s=>s.id),eligibleVisible.map(s=>s.id),'replace')")||!massal.includes("selectSetoranMassalPresent(eligibleVisible.map(s=>s.id),'all','add')")||!massal.includes('clearVisibleSetoranMassalSelection(visible.map(s=>s.id))')||!massal.includes('selectedMassalStudents.length')) throw new Error('UI Setoran massal belum menjelaskan tambah/ganti/hapus dan ringkasan penerimanya.');
  const individualStart=appScript.indexOf('function viewSetoranIndividual(fS) {');
  const individualEnd=appScript.indexOf('\nfunction submitSetoranIndividualBatch()',individualStart);
  const individual=appScript.slice(individualStart,individualEnd);
  if(!individual.includes('selectAllIndividualSetoran()')||!individual.includes('replaceAllIndividualSetoran()')||!individual.includes('clearVisibleIndividualSetoran(visible.map(s=>s.id))')||!individual.includes('clearAllIndividualSetoran()')||!individual.includes('app-setoran-selection-summary')) throw new Error('UI Setoran individual belum membedakan lingkup pilihan dan menampilkan ringkasan.');
}
{
  if(!/\.app-setoran-quick-action\s*\{[^}]*min-height:\s*44px/.test(css)||!css.includes('.app-setoran-selection-summary{')||!css.includes('.app-setoran-save-sticky')) throw new Error('Aksi Setoran harus memiliki target sentuh dan ringkasan transaksi yang memadai.');
  if(!html.includes('href="./styles.css?v=32"')||!serviceWorker.includes("'./styles.css?v=32'")||!serviceWorker.includes("tpq-bani-saleh-v32")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell v32 yang sama.');
}


{
  const updateStart=appScript.indexOf('function updatePointRecipientSelection(candidateIds,mode) {');
  const updateEnd=appScript.indexOf('\nfunction ',updateStart+20);
  const clearStart=appScript.indexOf('function clearVisiblePointStudents() {');
  const clearEnd=appScript.indexOf('\nfunction ',clearStart+20);
  if(updateStart<0||updateEnd<0||clearStart<0||clearEnd<0) throw new Error('Helper lingkup penerima poin belum tersedia.');
  const state={selectedStudents:[1,2,3]};
  const allowed=Array.from({length:80},(_,i)=>i+1);
  const update=new Function('S','getPointEligibleStudents','renderMainOnly',appScript.slice(updateStart,updateEnd)+'\nreturn updatePointRecipientSelection;')(state,()=>allowed.map(id=>({id})),()=>{});
  update([4,5],'add');update([31,32],'add');
  if(state.selectedStudents.length!==7||new Set(state.selectedStudents).size!==7) throw new Error('Poin harus mempertahankan penerima lintas halaman/pencarian tanpa duplikasi.');
  update([61,62],'replace');
  if(state.selectedStudents.join(',')!=='61,62') throw new Error('Ganti hasil filter Poin harus mengganti seluruh penerima.');
  const clear=new Function('S','getFilteredStudents','renderMainOnly',appScript.slice(clearStart,clearEnd)+'\nreturn clearVisiblePointStudents;')(state,()=>Array.from({length:25},(_,i)=>({id:i+50})),()=>{});
  clear();
  if(state.selectedStudents.includes(61)||state.selectedStudents.includes(62)) throw new Error('Kosongkan halaman Poin harus menghapus penerima yang terlihat pada halaman aktif.');
}
{
  const selectStart=appScript.indexOf('async function selectPointStudents(mode) {');
  const selectEnd=appScript.indexOf('\nfunction selectPointRule(',selectStart);
  const selectSource=appScript.slice(selectStart,selectEnd);
  for(const marker of ['loadTodayAttendance(false)','getTodayHadirIds()',"mode==='replacePresent'","mode==='replaceAll'","mode==='clearVisible'","mode==='clearAll'"]) if(!selectSource.includes(marker)) throw new Error('Aksi pemilihan Poin belum mencakup mode: '+marker);
  const submitStart=appScript.indexOf('function submitPoin() {');
  const submitEnd=appScript.indexOf('\nasync function getSetoranMassalDetail(',submitStart);
  const submit=appScript.slice(submitStart,submitEnd);
  if(!submit.includes('Total perubahan saldo: ')||!submit.includes("idempotencyKey('points_multi', transactionPayload)")||!submit.includes('result.success!==true')||!submit.includes('clearIdempotencyKey(actionKey)')) throw new Error('Konfirmasi dan penyimpanan Poin harus mencakup total, idempotency, dan konfirmasi sukses server.');
  const pointViewStart=appScript.indexOf('function viewPoin(fS) {');
  const pointViewEnd=appScript.indexOf('\nfunction getSetoranDraft(',pointViewStart);
  const pointView=appScript.slice(pointViewStart,pointViewEnd);
  for(const marker of ["selectPointStudents(\\'present\\')","selectPointStudents(\\'replacePresent\\')","selectPointStudents(\\'replaceAll\\')","selectPointStudents(\\'clearVisible\\')","selectPointStudents(\\'clearAll\\')",'selectedPointPreview','totalAmountLabel']) if(!pointView.includes(marker)) throw new Error('UI Poin belum memperlihatkan aksi/ringkasan '+marker);
}
{
  if(!/\.app-point-shortcuts button\s*\{[^}]*min-height:\s*44px/.test(css)||!css.includes('.app-point-selected-preview{')) throw new Error('Shortcut dan ringkasan penerima Poin harus memiliki target sentuh dan keterbacaan yang sesuai.');
  if(!html.includes('href="./styles.css?v=32"')||!serviceWorker.includes("'./styles.css?v=32'")||!serviceWorker.includes("tpq-bani-saleh-v32")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell v32 yang sama.');
}


{
  const strictStart=appScript.indexOf('function parseStrictLocalDateKey(value) {');
  const strictEnd=appScript.indexOf('\nfunction ',strictStart+20);
  const rangeStart=appScript.indexOf('function getCalendarDateKeys(startKey,endKey) {');
  const rangeEnd=appScript.indexOf('\nfunction ',rangeStart+20);
  const offsetStart=appScript.indexOf('function mondayFirstCalendarOffset(value) {');
  const offsetEnd=appScript.indexOf('\nfunction ',offsetStart+20);
  if(strictStart<0||strictEnd<0||rangeStart<0||rangeEnd<0||offsetStart<0||offsetEnd<0) throw new Error('Helper tanggal lokal kalender belum tersedia.');
  const parseLocal=value=>new Date(value+'T00:00:00');
  const localKey=value=>value.getFullYear()+'-'+String(value.getMonth()+1).padStart(2,'0')+'-'+String(value.getDate()).padStart(2,'0');
  const strict=new Function('parseLocalDate','localDateKey',appScript.slice(strictStart,strictEnd)+'\nreturn parseStrictLocalDateKey;')(parseLocal,localKey);
  const range=new Function('parseStrictLocalDateKey','localDateKey',appScript.slice(rangeStart,rangeEnd)+'\nreturn getCalendarDateKeys;')(strict,localKey);
  const offset=new Function('parseStrictLocalDateKey',appScript.slice(offsetStart,offsetEnd)+'\nreturn mondayFirstCalendarOffset;')(strict);
  if(offset('2024-01-01')!==0||offset('2024-02-01')!==3||offset('2024-02-29')!==3||offset('2024-03-01')!==4) throw new Error('Kalender harus menempatkan Senin pada kolom pertama, termasuk tahun kabisat.');
  if(range('2024-02-27','2024-03-02').join(',')!=='2024-02-27,2024-02-28,2024-02-29,2024-03-01,2024-03-02') throw new Error('Rentang kalender harus mencakup 29 Februari pada tahun kabisat.');
  if(range('2026-12-30','2027-01-05').length!==7||range('2026-12-01','2026-12-30').length!==30||range('2026-12-30','2026-12-30').length!==1||range('2026-12-31','2026-12-30').length!==0||range('2026-02-30','2026-03-01').length!==0||range('','2026-01-01').length!==0) throw new Error('Fixture satu hari, 7 hari, 30 hari, lintas tahun, periode kosong, dan tanggal invalid harus akurat.');
  if((appScript.match(/mondayFirstCalendarOffset\(start\)/g)||[]).length!==2||(appScript.match(/getCalendarDateKeys\(S\.(?:rekap|rapor)/g)||[]).length!==2) throw new Error('Kalender Rekap dan Rapor harus memakai helper kalender bersama.');
}
{
  const calendarStart=backend.indexOf('function getCalendarData(token, startDateStr, endDateStr) {');
  const calendarEnd=backend.indexOf('\nfunction ',calendarStart+20);
  const calendarSource=backend.slice(calendarStart,calendarEnd);
  if(!calendarSource.includes('getAllStudentRecords()')||!calendarSource.includes('allowedClassMap(session)')||calendarSource.includes('getInitialData(token).students')) throw new Error('Kalender harus mempertahankan histori santri nonaktif sekaligus membatasi kelas guru.');
  const rekapStart=backend.indexOf('function getRekapSetoran(token, startDateStr, endDateStr, kelas) {');
  const rekapEnd=backend.indexOf('\nfunction ',rekapStart+20);
  const rekapSource=backend.slice(rekapStart,rekapEnd);
  const raporStart=backend.indexOf('function getRaporSantri(token, sid, startDateStr, endDateStr) {');
  const raporEnd=backend.indexOf('\nfunction ',raporStart+20);
  const raporSource=backend.slice(raporStart,raporEnd);
  if(rekapSource.includes('result.length >= 5000')||raporSource.includes('setoranPeriod.length >= 250')) throw new Error('Histori tidak boleh terpotong oleh batas keras baris laporan.');
  if(!backend.includes('Menampilkan 20 dari')) throw new Error('Share WA harus mengungkapkan ketika riwayat diringkas.');
}
{
  const selectStart=appScript.indexOf('function selectRaporStudent(value,loadNow) {');
  const selectEnd=appScript.indexOf('\nfunction ',selectStart+20);
  const selectSource=appScript.slice(selectStart,selectEnd);
  if(!selectSource.includes('S.raporLoading=false')||!selectSource.includes("S.raporError=''")) throw new Error('Mengganti santri harus membatalkan spinner/error request rapor sebelumnya.');
  const classStart=appScript.indexOf('function changeClassFilter(nextClass) {');
  const classEnd=appScript.indexOf('\nfunction ',classStart+20);
  const classSource=appScript.slice(classStart,classEnd);
  if(!classSource.includes("if(S.view==='rapor')")||!classSource.includes('S.raporLoading=false')) throw new Error('Mengubah kelas harus membatalkan loading rapor yang kedaluwarsa.');
  const calendarStart=appScript.indexOf('function loadCalendar() {');
  const calendarEnd=appScript.indexOf('\nfunction ',calendarStart+20);
  const calendarSource=appScript.slice(calendarStart,calendarEnd);
  if(!calendarSource.includes("S.reportError=''")||!calendarSource.includes('S.reportError=e.message')) throw new Error('Kalender harus memiliki state error dan retry.');
}
{
  if(!css.includes('.print-rapor .no-print button{min-height:44px}')||!css.includes('.app-report-period input[type="date"]{min-height:44px}')) throw new Error('Kontrol periode dan Print/Share laporan harus memiliki target sentuh 44px.');
  if(!html.includes('href="./styles.css?v=32"')||!serviceWorker.includes("'./styles.css?v=32'")||!serviceWorker.includes("tpq-bani-saleh-v32")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell v32 yang sama.');
}


{
 const start=appScript.indexOf('function updateCustomPointPreview(value) {');
 const end=appScript.indexOf('\nfunction viewPoin(',start);
 const source=appScript.slice(start,end);
 if(!source.includes("document.querySelector('[data-point-total]')")||!source.includes('amount * (S.selectedStudents||[]).length')||!source.includes('totalSummary.textContent = totalLabel')) throw new Error('Poin khusus harus memperbarui total perubahan saat angka diketik.');
 const pointStart=appScript.indexOf('function viewPoin(fS) {');
 const pointEnd=appScript.indexOf('\nfunction getSetoranDraft(',pointStart);
 if(!appScript.slice(pointStart,pointEnd).includes('data-point-total')) throw new Error('Pratinjau total Poin harus tersedia di ringkasan sticky.');
}
{
 if(!html.includes('href="./styles.css?v=32"')||!serviceWorker.includes("'./styles.css?v=32'")||!serviceWorker.includes("tpq-bani-saleh-v32")) throw new Error('Cache PWA dan stylesheet harus menggunakan versi shell v32 yang sama.');
}

console.log('PASS: syntax, API contract (' + calledApi.length + ' endpoints), local CSS, light/dark contrast, session form and PWA cache.');

