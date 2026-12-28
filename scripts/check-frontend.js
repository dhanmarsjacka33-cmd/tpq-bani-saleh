'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
if (!scripts.length) throw new Error('Tidak ditemukan script inline di index.html.');
const appScript = scripts[scripts.length - 1][1];
new Function(appScript);
const requiredFunctions = [
  'viewSession', 'viewProgress', 'loadStudentProgress',
  'submitSessionAttendance', 'submitSessionSetoran',
  'archiveStudent', 'restoreStudent', 'loadUsers',
  'saveUserAccount', 'deleteUserAccount', 'openStudentEditor',
  'openUserEditor', 'loadReportData'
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
console.log('PASS: frontend syntax, key routes, required workflows, and API contract (' + calledApi.length + ' endpoints).');
