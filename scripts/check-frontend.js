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
  'viewSession', 'viewProgress', 'loadStudentProgress',
  'submitSessionAttendance', 'submitSessionSetoran',
  'archiveStudent', 'restoreStudent', 'loadUsers',
  'saveUserAccount', 'deleteUserAccount', 'openStudentEditor',
  'openUserEditor', 'loadReportData',
  'canonicalStudentProgram', 'isIqraStudent', 'isQuranStudent',
  'getFilteredSantriManagementRows', 'renderIqraDistribution', 'markAttendanceForProgram'
];
for (const name of requiredFunctions) {
  if (!new RegExp('function\\s+' + name + '\\s*\\(').test(appScript)) {
    throw new Error('Fungsi penting belum tersedia: ' + name);
  }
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
    !html.includes("idempotencyKey('points_individual'") ||
    !html.includes("idempotencyKey('setoran_individual'")) {
  throw new Error('Perlindungan retry transaksi belum lengkap.');
}
if (html.includes('google.script.run')) throw new Error('Frontend GitHub Pages tidak boleh memakai google.script.run.');
if (!html.includes("api('getHomeData')")) throw new Error('Endpoint dashboard gabungan tidak digunakan.');
const leakedPinPattern = "pin:'" + "$" + "{esc(s.pin)}'";
if (html.includes(leakedPinPattern)) throw new Error('PIN tidak boleh dimasukkan ke form edit dari data roster.');

// Production styling and rendering safeguards.
if (html.includes('cdn.tailwindcss.com')) throw new Error('Tailwind runtime CDN must not be loaded in production.');
if (!html.includes('href="./styles.css"')) throw new Error('Local stylesheet is not linked.');
if (serviceWorker.includes('tpq-bani-saleh-v7') === false || !serviceWorker.includes("'./styles.css'")) {
  throw new Error('Service worker must cache the local stylesheet with cache v7.');
}
if (!html.includes('setTimeout(() => renderMainOnly(), 120)')) throw new Error('Search must update only the main content region.');
if (!html.includes('S.rosterVersion || 0')) throw new Error('App shell reuse key must use roster version.');
if (!html.includes('function renderSessionStudentCard') || !html.includes('function toggleSessionEntryEdit')) {
  throw new Error('Compact session cards and on-demand detail editor are required.');
}
if (html.includes('const ayatOptions=value=>')) throw new Error('Quran ayat form must not build large option dropdowns.');
if ((css.match(/\{/g) || []).length !== (css.match(/\}/g) || []).length) throw new Error('Stylesheet braces are unbalanced.');
for (const token of ['--tpq-page:', '--tpq-surface:', '--tpq-text-strong:', '--tpq-text-secondary:', '--tpq-border:', '.dark{', '.app-session-student-card{']) {
  if (!css.includes(token)) throw new Error('Required semantic theme token/component missing: ' + token);
}
new Function(backend);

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
console.log('PASS: syntax, API contract (' + calledApi.length + ' endpoints), local CSS, light/dark contrast, session form and PWA cache.');

