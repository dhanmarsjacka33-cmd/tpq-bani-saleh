/**
 * Mengambil ID spreadsheet tanpa menyimpan ID rahasia di source code.
 * Prioritas: Script Properties. Untuk project yang terikat ke spreadsheet,
 * gunakan spreadsheet aktif sebagai fallback dan simpan otomatis.
 */
function getSpreadsheetId_() {
  const props = PropertiesService.getScriptProperties();
  let id = String(props.getProperty('SPREADSHEET_ID') || '').trim();

  if (!id) {
    try {
      const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
      if (activeSpreadsheet) {
        id = String(activeSpreadsheet.getId() || '').trim();
        if (id) props.setProperty('SPREADSHEET_ID', id);
      }
    } catch (error) {
      // Project standalone tidak memiliki active spreadsheet; lanjut ke pesan konfigurasi.
    }
  }

  if (!id) {
    throw new Error(
      'Spreadsheet belum terhubung. Atur Script Property SPREADSHEET_ID di Apps Script > Project Settings > Script Properties. Isi nilainya dengan ID dari URL Google Spreadsheet TPQ Bani Saleh (bagian setelah /d/). Jangan masukkan ID ke source code publik.'
    );
  }
  return id;
}

/**
 * Jalankan sekali dari editor untuk project Apps Script yang terikat langsung
 * ke spreadsheet. ID akan disimpan sebagai Script Property, bukan di source.
 */
function configureSpreadsheetIdFromActive() {
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!activeSpreadsheet) {
    throw new Error('Project GAS ini tidak terikat ke spreadsheet. Atur SPREADSHEET_ID melalui Project Settings > Script Properties.');
  }
  const id = String(activeSpreadsheet.getId() || '').trim();
  if (!id) throw new Error('ID spreadsheet aktif tidak ditemukan.');
  // Validasi akses sebelum menyimpan konfigurasi.
  const spreadsheet = SpreadsheetApp.openById(id);
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', id);
  invalidateCache();
  return 'SPREADSHEET_ID tersimpan untuk spreadsheet: ' + spreadsheet.getName();
}
const SESSION_TTL_SECONDS = 2592000; // 30 hari
const LOCK_TIMEOUT_MS = 15000;
const CACHE_TTL_SECONDS = 300;
const INITIAL_DATA_CACHE_KEY = 'initial_data_v5';
const DASHBOARD_CACHE_KEY = 'dashboard_data_v2';
const DASHBOARD_CACHE_TTL = 90;
const DASHBOARD_SCOPE_INDEX_KEY = 'dashboard_scope_cache_keys_v1';
const ATTENDANCE_DATE_CACHE_INDEX_KEY = 'attendance_date_cache_keys_v1';
const ATTENDANCE_DATE_CACHE_TTL_SECONDS = 60;
const POIN_HADIR_OTOMATIS = 2;
const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, message: 'TPQ API v6' })).setMimeType(ContentService.MimeType.JSON);
}

function setupDatabase() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId_());
  const configs = {
    SANTRI: ['ID', 'Nama', 'Poin', 'Gelar', 'PIN', 'Kelas'],
    ATURAN_POIN: ['ID', 'Nama', 'Poin', 'Tipe', 'IsMultiplier'],
    LOG_POIN: ['Waktu', 'ID_Santri', 'Nama_Santri', 'Aktivitas', 'Perubahan_Poin'],
    LOG_KEHADIRAN: ['Waktu', 'Tanggal', 'ID_Santri', 'Nama_Santri', 'Kelas', 'Status', 'Keterangan', 'Oleh'],
    LOG_SETORAN: ['Waktu', 'ID_Santri', 'Nama_Santri', 'Tipe', 'SubTipe', 'Detail', 'Status', 'Catatan'],
    LOG_KEHADIRAN_GURU: ['Waktu', 'Tanggal', 'Username', 'Status'],
    USERS: ['Username', 'Password', 'Nama']
  };
  Object.keys(configs).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.appendRow(configs[name]);
      sheet.getRange(1, 1, 1, configs[name].length).setFontWeight('bold').setBackground('#fef3c7');
      sheet.setFrozenRows(1);
    }
  });
  // Do not create a public/default admin password. Create named accounts manually.
  ensureAppSchema();
  const rules = ss.getSheetByName('ATURAN_POIN');
  if (rules.getLastRow() < 2) {
    const defaults = [['Mengaji', 1, 'positive', false], ['Menulis', 1, 'positive', false], ['Hafalan', 2, 'positive', false], ['Adzan', 2, 'positive', false], ['Bertengkar', -5, 'negative', false], ['Bolos', -5, 'negative', false]];
    const rows = defaults.map((row, i) => [i + 1].concat(row));
    rules.getRange(2, 1, rows.length, 5).setValues(rows);
  }
  invalidateCache();
  return 'Setup selesai. Tidak ada akun admin atau PIN bawaan yang dibuat.';
}

function getSheetOrThrow(name) { const s = SpreadsheetApp.openById(getSpreadsheetId_()).getSheetByName(name); if(!s) throw new Error('Sheet '+name+' tidak ada'); return s; }
function safeStr(v) { return v === null || v === undefined ? '' : String(v); }
function safeInt(v, fb) { const n = parseInt(v, 10); return isNaN(n) ? (fb||0) : n; }

function ensureColumn(sheet, header) {
  const lastCol = Math.max(1, sheet.getLastColumn());
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(safeStr);
  const found = headers.indexOf(header);
  if (found >= 0) return found + 1;
  const col = lastCol + 1;
  sheet.getRange(1, col).setValue(header);
  return col;
}

// Resolve several headers with one read and append any missing headers in one write.
function ensureColumns_(sheet, requiredHeaders) {
  const lastCol=Math.max(1,sheet.getLastColumn());
  const headers=sheet.getRange(1,1,1,lastCol).getValues()[0].map(safeStr);
  const columns={};
  const missing=[];
  (requiredHeaders||[]).forEach(header=>{
    const name=safeStr(header);
    const found=headers.indexOf(name);
    if(found>=0) columns[name]=found+1;
    else if(!Object.prototype.hasOwnProperty.call(columns,name)) {
      columns[name]=lastCol+missing.length+1;
      missing.push(name);
    }
  });
  if(missing.length) sheet.getRange(1,lastCol+1,1,missing.length).setValues([missing]);
  return columns;
}
function getHeaderIndexFromData_(data, sheet, header) {
  const headers=data&&data.length&&Array.isArray(data[0])?data[0].map(safeStr):[];
  const found=headers.indexOf(header);
  return found>=0?found:ensureColumn(sheet,header)-1;
}

// Read only columns used by attendance and point transactions. Optional
// profile fields live farther to the right and are not needed for these writes.
function readStudentCoreRows_(sheet) {
  const statusColumn=ensureColumn(sheet,'Status');
  const lastRow=sheet.getLastRow();
  const width=Math.max(6,statusColumn);
  const data=lastRow>0?sheet.getRange(1,1,lastRow,width).getValues():[];
  return {data,statusCol:statusColumn-1};
}
// Read only the SANTRI columns needed to validate setoran targets.
// Avoid fetching unrelated profile/custom columns at the far right of the sheet.
function readStudentSetoranRows_(sheet, columns) {
  const lastRow=sheet.getLastRow();
  const width=Math.max(6,safeInt(columns.status),safeInt(columns.program),safeInt(columns.iqraType),safeInt(columns.iqraLevel));
  return lastRow>0?sheet.getRange(1,1,lastRow,width).getValues():[];
}

// Locate a SANTRI record by ID without loading every profile column for every student.
function findStudentRowNumberById_(sheet, studentId) {
  const target = safeInt(studentId);
  const lastRow = sheet.getLastRow();
  if (!target || lastRow < 2) return 0;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (safeInt(ids[i][0]) === target) return i + 2;
  }
  return 0;
}

// Read only the requested learner row. Formulas are fetched only by row-preserving
// admin mutations; ordinary profile reads need values only.
function readStudentRowById_(sheet, studentId, includeFormulas) {
  const rowNumber = findStudentRowNumberById_(sheet, studentId);
  if (!rowNumber) return null;
  const width = Math.max(6, sheet.getLastColumn());
  const range = sheet.getRange(rowNumber, 1, 1, width);
  const result = { rowNumber, values: range.getValues()[0] };
  if (includeFormulas === true) result.formulas = range.getFormulas()[0];
  return result;
}

// Raport needs only the active-student count, not every profile field.
function countActiveStudents_(statusColumn) {
  const sheet = getSheetOrThrow('SANTRI');
  const column = safeInt(statusColumn) || ensureColumn(sheet, 'Status');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const values = sheet.getRange(2, column, lastRow - 1, 1).getValues();
  let count = 0;
  values.forEach(row => {
    const status = safeStr(row[0]).trim().toLowerCase();
    if (status !== 'nonaktif') count++;
  });
  return count;
}

function invalidateStudentDashboardCache_() {
  const cache=CacheService.getScriptCache();
  cache.remove(INITIAL_DATA_CACHE_KEY);
  cache.remove(DASHBOARD_CACHE_KEY);
  cache.remove('dashboard_data_v2_admin');
  const props=PropertiesService.getScriptProperties();
  const rawKeys=props.getProperty(DASHBOARD_SCOPE_INDEX_KEY);
  if(rawKeys) {
    try {
      const keys=JSON.parse(rawKeys);
      if(Array.isArray(keys)) keys.forEach(key=>cache.remove(safeStr(key)));
    } catch(e) {}
    props.deleteProperty(DASHBOARD_SCOPE_INDEX_KEY);
  }
}
const SANTRI_SCHEMA_HEADERS_ = [
  'Status','Tanggal_Masuk','Tanggal_Nonaktif','Alasan_Nonaktif','Program',
  'Jenis_Kelamin','Tanggal_Lahir','Nama_Wali','WhatsApp_Wali',
  'Jenis_Iqra','Jilid_Iqra','Halaman_Iqra'
];
function mapSantriColumns_(columns) {
  return {
    status:columns.Status, masuk:columns.Tanggal_Masuk,
    nonaktif:columns.Tanggal_Nonaktif, alasan:columns.Alasan_Nonaktif,
    program:columns.Program, gender:columns.Jenis_Kelamin,
    birthDate:columns.Tanggal_Lahir, guardianName:columns.Nama_Wali,
    guardianPhone:columns.WhatsApp_Wali, iqraType:columns.Jenis_Iqra,
    iqraLevel:columns.Jilid_Iqra, iqraPage:columns.Halaman_Iqra
  };
}
function ensureAppSchema() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId_());
  const santri = ss.getSheetByName('SANTRI');
  const users = ss.getSheetByName('USERS');
  const setoran = ss.getSheetByName('LOG_SETORAN');
  const santriCols=santri?mapSantriColumns_(ensureColumns_(santri,SANTRI_SCHEMA_HEADERS_)):null;
  if (users) ensureColumns_(users,['Role','Kelas']);
  if (setoran) ensureColumn(setoran, 'Tanggal_Kegiatan');
  return {santri:santriCols};
}
function santriColumns() {
  const sheet = getSheetOrThrow('SANTRI');
  return mapSantriColumns_(ensureColumns_(sheet,SANTRI_SCHEMA_HEADERS_));
}
function sessionDateKey(value, fallback) {
  if (value instanceof Date && !isNaN(value.getTime())) return formatDateKey(value);
  const text = safeStr(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  if (fallback instanceof Date && !isNaN(fallback.getTime())) return formatDateKey(fallback);
  return '';
}
function parseDateRange(startDateStr, endDateStr) {
  const startText = safeStr(startDateStr).trim();
  const endText = safeStr(endDateStr).trim();
  if (!startText && !endText) {
    const now = new Date();
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth()+1, 0, 23, 59, 59, 999), startKey: formatDateKey(new Date(now.getFullYear(), now.getMonth(), 1)), endKey: formatDateKey(new Date(now.getFullYear(), now.getMonth()+1, 0)) };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startText) || !/^\d{4}-\d{2}-\d{2}$/.test(endText) || startText > endText) throw new Error('Rentang tanggal tidak valid.');
  const sp = startText.split('-').map(Number), ep = endText.split('-').map(Number);
  const start = new Date(sp[0], sp[1]-1, sp[2], 0, 0, 0, 0);
  const end = new Date(ep[0], ep[1]-1, ep[2], 23, 59, 59, 999);
  if (formatDateKey(start) !== startText || formatDateKey(end) !== endText) throw new Error('Tanggal tidak valid.');
  return { start, end, startKey: startText, endKey: endText };
}
function authPepper() {
  const props = PropertiesService.getScriptProperties();
  let pepper = props.getProperty('TPQ_AUTH_PEPPER');
  if (!pepper) { pepper = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('TPQ_AUTH_PEPPER', pepper); }
  return pepper;
}
function secretHash(secret, salt) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, authPepper() + '|' + safeStr(salt) + '|' + safeStr(secret), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(digest);
}
function verifyAndUpgradeSecret(sheet, row, col, stored, entered) {
  const value = safeStr(stored);
  const parts = value.split('$');
  if (parts.length === 3 && parts[0] === 'sha256p') return parts[2] === secretHash(entered, parts[1]);
  if (!value || value !== String(entered)) return false;
  const salt = Utilities.getUuid();
  sheet.getRange(row, col).setValue('sha256p$' + salt + '$' + secretHash(entered, salt));
  return true;
}
function loginIsThrottled(key) {
  const cache = CacheService.getScriptCache();
  return safeInt(cache.get('login_block_' + key)) > 0;
}
function recordLoginFailure(key) {
  const cache = CacheService.getScriptCache();
  const count = safeInt(cache.get('login_fail_' + key)) + 1;
  cache.put('login_fail_' + key, String(count), 600);
  if (count >= 6) cache.put('login_block_' + key, '1', 600);
}
function clearLoginFailures(key) {
  const cache = CacheService.getScriptCache();
  cache.remove('login_fail_' + key);
  cache.remove('login_block_' + key);
}
function verifyStaffSession(token) {
  const session = verifySession(token);
  if (session.role !== 'admin' && session.role !== 'guru') throw new Error('Akses ditolak.');
  return session;
}
function allowedClassMap(session) {
  if (session.role === 'admin') return null;
  const classes = Array.isArray(session.data.allowedClasses) ? session.data.allowedClasses : [];
  const map = {};
  classes.map(v => safeStr(v).trim().toLowerCase()).filter(Boolean).forEach(v => map[v] = true);
  return map;
}
function assertStudentAccess(session, student) {
  if (session.role === 'admin') return;
  const allowed = allowedClassMap(session);
  const key = safeStr(student && student.kelas).trim().toLowerCase();
  if (!allowed || !allowed[key]) throw new Error('Akses santri di luar kelas tugas Anda ditolak.');
}
function assertStudentIdsAccess(session, studentMap, ids) {
  ids.forEach(id => {
    const student = studentMap[safeInt(id)];
    if (!student) throw new Error('Ada santri yang tidak ditemukan. Muat ulang data.');
    assertStudentAccess(session, student);
  });
}
function getAllStudentRecords(columns) {
  const sheet = getSheetOrThrow('SANTRI');
  const cols = columns || santriColumns();
  const values = sheet.getDataRange().getValues();
  const result = [];
  for (let i = 1; i < values.length; i++) {
    const id = safeInt(values[i][0]);
    if (!id) continue;
    result.push({
      id,
      name: safeStr(values[i][1]),
      points: safeInt(values[i][2]),
      badge: safeStr(values[i][3]) || 'Berkembang',
      kelas: safeStr(values[i][5]),
      status: safeStr(values[i][cols.status - 1]) || 'Aktif',
      program: safeStr(values[i][cols.program - 1]),
      jenisIqra: safeStr(values[i][cols.iqraType - 1]),
      jilidIqra: safeStr(values[i][cols.iqraLevel - 1]),
      halamanIqra: safeStr(values[i][cols.iqraPage - 1]),
      jenisKelamin: safeStr(values[i][cols.gender - 1]),
      tanggalLahir: sessionDateKey(values[i][cols.birthDate - 1], ''),
      namaWali: safeStr(values[i][cols.guardianName - 1]),
      whatsappWali: safeStr(values[i][cols.guardianPhone - 1])
    });
  }
  return result;
}
function getActiveStudentRecords() {
  return getAllStudentRecords().filter(student => safeStr(student.status).trim().toLowerCase() !== 'nonaktif');
}

function invalidateCache() {
  const cache = CacheService.getScriptCache();
  clearAttendanceDateCache_();
  cache.remove(INITIAL_DATA_CACHE_KEY);
  cache.remove(DASHBOARD_CACHE_KEY);
  cache.remove('dashboard_data_v2_admin');

  // Hapus seluruh cache dashboard berbasis kelompok saat ada perubahan data.
  const props = PropertiesService.getScriptProperties();
  const rawKeys = props.getProperty(DASHBOARD_SCOPE_INDEX_KEY);
  if (rawKeys) {
    try {
      const keys = JSON.parse(rawKeys);
      if (Array.isArray(keys)) keys.forEach(key => cache.remove(safeStr(key)));
    } catch (e) {
      // Jika indeks rusak, cache berbasis scope tetap akan kedaluwarsa sesuai TTL.
    }
    props.deleteProperty(DASHBOARD_SCOPE_INDEX_KEY);
  }
}

function attendanceDateCacheKey_(session, tanggal) {
  const classes=session&&session.role==='admin'
    ? 'admin'
    : Object.keys(allowedClassMap(session)||{}).sort().join('|');
  const raw=String(tanggal)+'|'+String(session&&session.role||'staff')+'|'+classes;
  const digest=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,raw,Utilities.Charset.UTF_8);
  return 'attendance_date_'+Utilities.base64EncodeWebSafe(digest).replace(/=+$/g,'').slice(0,36);
}
function registerAttendanceDateCacheKey_(cacheKey) {
  if(!cacheKey) return;
  const props=PropertiesService.getScriptProperties();
  let keys=[];
  try {
    const stored=JSON.parse(props.getProperty(ATTENDANCE_DATE_CACHE_INDEX_KEY)||'[]');
    if(Array.isArray(stored)) keys=stored;
  } catch(error) {}
  if(!keys.includes(cacheKey)) {
    keys.push(cacheKey);
    if(keys.length>100) keys=keys.slice(-100);
    props.setProperty(ATTENDANCE_DATE_CACHE_INDEX_KEY,JSON.stringify(keys));
  }
}
function clearAttendanceDateCache_() {
  const props=PropertiesService.getScriptProperties();
  const cache=CacheService.getScriptCache();
  try {
    const keys=JSON.parse(props.getProperty(ATTENDANCE_DATE_CACHE_INDEX_KEY)||'[]');
    if(Array.isArray(keys)) keys.forEach(key=>cache.remove(safeStr(key)));
  } catch(error) {}
  props.deleteProperty(ATTENDANCE_DATE_CACHE_INDEX_KEY);
}

function getDashboardScopeCacheKey_(session) {
  if (!session || session.role === 'admin') return DASHBOARD_CACHE_KEY;
  const classes = (Array.isArray(session.data && session.data.allowedClasses) ? session.data.allowedClasses : [])
    .map(value => safeStr(value).trim().toLowerCase())
    .filter(Boolean);
  const scope = 'guru|' + [...new Set(classes)].sort().join('|');
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, scope, Utilities.Charset.UTF_8);
  return 'dashboard_scope_' + Utilities.base64EncodeWebSafe(digest).replace(/=+$/g, '').slice(0, 32);
}

function registerDashboardScopeCacheKey_(cacheKey) {
  if (!cacheKey || cacheKey === DASHBOARD_CACHE_KEY) return;
  const props = PropertiesService.getScriptProperties();
  let keys = [];
  try {
    const stored = JSON.parse(props.getProperty(DASHBOARD_SCOPE_INDEX_KEY) || '[]');
    if (Array.isArray(stored)) keys = stored;
  } catch (e) {}
  if (!keys.includes(cacheKey)) {
    keys.push(cacheKey);
    // Batasi indeks agar Script Properties tetap kecil pada lembaga dengan banyak kelas.
    if (keys.length > 40) keys = keys.slice(-40);
    props.setProperty(DASHBOARD_SCOPE_INDEX_KEY, JSON.stringify(keys));
  }
}
function withLock(fn) {
  const lock = LockService.getScriptLock();
  const acquired = lock.tryLock(LOCK_TIMEOUT_MS);
  if (!acquired) throw new Error('Server sedang memproses data lain. Silakan coba lagi.');
  try { return fn(); } finally { lock.releaseLock(); }
}
function makeIdempotencyFingerprint(payload) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(payload), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(digest);
}
function beginIdempotentAction(action, requestId, payload) {
  const id = safeStr(requestId).trim();
  if (!id) return { enabled: false, cacheHit: false };
  if (id.length > 100 || !/^[A-Za-z0-9._:-]+$/.test(id)) throw new Error('ID transaksi tidak valid.');
  const props = PropertiesService.getScriptProperties();
  const cache = CacheService.getScriptCache();
  const today = formatDateKey(new Date());
  if (cache.get('txn_cleanup_on') !== today) {
    const all = props.getProperties();
    const cutoff = Date.now() - IDEMPOTENCY_TTL_MS;
    Object.keys(all).forEach(key => {
      if (!key.startsWith('txn_')) return;
      try {
        const record = JSON.parse(all[key]);
        if (record.state === 'pending') return;
        if (!record.ts || record.ts < cutoff) props.deleteProperty(key);
      } catch (e) { props.deleteProperty(key); }
    });
    cache.put('txn_cleanup_on', today, 86400);
  }
  const propertyKey = 'txn_' + action + '_' + id;
  const fingerprint = makeIdempotencyFingerprint(payload);
  const stored = props.getProperty(propertyKey);
  if (stored) {
    let record;
    try { record = JSON.parse(stored); } catch (e) { throw new Error('Catatan transaksi sebelumnya tidak dapat dibaca. Hubungi admin.'); }
    if (record.state !== 'pending' && record.ts && Date.now() - record.ts > IDEMPOTENCY_TTL_MS) {
      props.deleteProperty(propertyKey);
    } else {
      if (record.fingerprint !== fingerprint) throw new Error('ID transaksi ini pernah dipakai untuk data berbeda. Periksa riwayat sebelum mengirim ulang.');
      if (record.state === 'pending') throw new Error('Transaksi sebelumnya belum memiliki konfirmasi akhir. Jangan kirim ulang dahulu. Periksa riwayat pada menu terkait atau hubungi admin untuk rekonsiliasi.');
      return { enabled: true, cacheHit: true, result: record.result };
    }
  }
  return { enabled: true, cacheHit: false, propertyKey, fingerprint };
}
function markIdempotentActionPending(transaction) {
  if (!transaction || !transaction.enabled || transaction.cacheHit) return;
  PropertiesService.getScriptProperties().setProperty(transaction.propertyKey, JSON.stringify({
    fingerprint: transaction.fingerprint, state: 'pending', ts: Date.now()
  }));
}

function completeIdempotentAction(transaction, result) {
  if (!transaction || !transaction.enabled || transaction.cacheHit) return;
  PropertiesService.getScriptProperties().setProperty(transaction.propertyKey, JSON.stringify({
    fingerprint: transaction.fingerprint, state: 'completed', result, ts: Date.now()
  }));
}

function formatDateKey(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function generateToken() { return Utilities.getUuid() + '-' + Date.now(); }
function generateRandomPin() { return String(Math.floor(1000 + Math.random() * 9000)); }
function getNextId(s) { const l = s.getLastRow(); if(l<2) return 1; const ids = s.getRange(2,1,l-1,1).getValues(); let m=0; ids.forEach(r=>{const n=parseInt(r[0],10); if(n>m)m=n;}); return m+1; }

function createSession(role, data) {
  const t = generateToken();
  const props = PropertiesService.getScriptProperties();
  // Hindari scan semua properti pada setiap login. Cleanup maksimal sekali sehari.
  try {
    const cache = CacheService.getScriptCache();
    const today = formatDateKey(new Date());
    if (cache.get('sessions_cleaned_on') !== today) {
      cleanupExpiredSessions();
      cache.put('sessions_cleaned_on', today, 86400);
    }
  } catch(e) {}
  props.setProperty('sess_' + t, JSON.stringify({ role, data, ts: Date.now() }));
  return { token: t, role, data };
}
function verifySession(token, role) {
  if (!token) throw new Error('Sesi hilang');
  const props = PropertiesService.getScriptProperties();
  const c = props.getProperty('sess_' + token);
  if (!c) throw new Error('Sesi habis');
  const s = JSON.parse(c);
  if (s.ts && (Date.now() - s.ts) / 1000 > SESSION_TTL_SECONDS) {
    props.deleteProperty('sess_' + token);
    throw new Error('Sesi habis');
  }
  if (role && s.role !== role) throw new Error('Akses ditolak');
  return s;
}
function destroySession(token) { if (token) PropertiesService.getScriptProperties().deleteProperty('sess_' + token); }
function cleanupExpiredSessions() {
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  const now = Date.now();
  Object.keys(all).forEach(k => {
    if (k.startsWith('sess_')) {
      try {
        const s = JSON.parse(all[k]);
        if (!s.ts || (now - s.ts) / 1000 > SESSION_TTL_SECONDS) props.deleteProperty(k);
      } catch(e) {}
    }
  });
}

function loginAdmin(username, password) {
  ensureAppSchema();
  const key = 'admin_' + safeStr(username).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
  if (loginIsThrottled(key)) throw new Error('Terlalu banyak percobaan masuk. Coba lagi 10 menit.');
  const sheet = getSheetOrThrow('USERS');
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(safeStr);
  const roleCol = headers.indexOf('Role') + 1;
  const classCol = headers.indexOf('Kelas') + 1;
  for (let i = 1; i < data.length; i++) {
    if (safeStr(data[i][0]).trim().toLowerCase() !== safeStr(username).trim().toLowerCase()) continue;
    if (!verifyAndUpgradeSecret(sheet, i + 1, 2, data[i][1], password)) {
      recordLoginFailure(key);
      throw new Error('Username atau password salah.');
    }
    clearLoginFailures(key);
    const role = roleCol ? (safeStr(data[i][roleCol - 1]).trim().toLowerCase() || 'admin') : 'admin';
    if (role !== 'admin' && role !== 'guru') throw new Error('Peran akun tidak valid. Hubungi admin.');
    const allowedClasses = classCol ? safeStr(data[i][classCol - 1]).split(/[;,]/).map(v => v.trim()).filter(Boolean) : [];
    if (role === 'guru' && !allowedClasses.length) throw new Error('Akun guru belum diberi kelas tugas. Hubungi admin.');
    return createSession(role, { name: safeStr(data[i][2]) || safeStr(data[i][0]), username: safeStr(data[i][0]), allowedClasses });
  }
  recordLoginFailure(key);
  throw new Error('Username atau password salah.');
}
function loginSantri(id, pin) {
  const key = 'santri_' + safeStr(id).replace(/[^0-9]/g, '').slice(0, 16);
  if (loginIsThrottled(key)) throw new Error('Terlalu banyak percobaan masuk. Coba lagi 10 menit.');
  const sheet = getSheetOrThrow('SANTRI');
  const rowNumber = findStudentRowNumberById_(sheet, id);
  if (!rowNumber) {
    recordLoginFailure(key);
    throw new Error('ID atau PIN santri salah.');
  }
  const statusCol = ensureColumn(sheet, 'Status');
  const data = sheet.getRange(rowNumber, 1, 1, Math.max(6, sheet.getLastColumn())).getValues()[0];
  const status = safeStr(data[statusCol - 1]).trim().toLowerCase();
  if (status && status !== 'aktif') throw new Error('Akun santri tidak aktif. Hubungi admin.');
  if (!verifyAndUpgradeSecret(sheet, rowNumber, 5, data[4], pin)) {
    recordLoginFailure(key);
    throw new Error('ID atau PIN santri salah.');
  }
  clearLoginFailures(key);
  return createSession('santri', { id: safeInt(data[0]), name: safeStr(data[1]), points: safeInt(data[2]), badge: safeStr(data[3]), kelas: safeStr(data[5]) });
}
function logoutUser(token) { destroySession(token); return {success:true}; }

function buildAdminRosterSummary_(allStudents) {
  const active = (allStudents || []).filter(student => safeStr(student.status).trim().toLowerCase() !== 'nonaktif');
  const classes = {};
  const programs = {};
  const iqra = {};
  let withoutClass = 0;
  let withoutProgram = 0;
  let incompleteIqra = 0;
  let studentsNeedingReview = 0;

  active.forEach(student => {
    const className = safeStr(student.kelas).trim();
    const program = safeStr(student.program).trim();
    const programKey = program || 'Belum diatur';
    const isIqraProgram = program.toLowerCase() === 'iqra';
    const book = isIqraProgram ? safeStr(student.jenisIqra).trim() : '';
    const level = isIqraProgram ? safeStr(student.jilidIqra).trim() : '';
    const incompletePlacement = isIqraProgram && (!book || !/^[1-6]$/.test(level));
    programs[programKey] = (programs[programKey] || 0) + 1;
    if (className) classes[className.toLowerCase()] = className;
    else withoutClass++;

    if (!program) withoutProgram++;
    if (incompletePlacement) incompleteIqra++;
    if (!className || !program || incompletePlacement) studentsNeedingReview++;

    if (isIqraProgram) {
      const key = (book || 'Belum ditempatkan') + '|' + (level || '—');
      if (!iqra[key]) iqra[key] = { jenisIqra: book || 'Belum ditempatkan', jilid: level || '—', jumlah: 0 };
      iqra[key].jumlah++;
    }
  });

  return {
    totalAktif: active.length,
    totalNonaktif: (allStudents || []).length - active.length,
    totalKelompok: Object.keys(classes).length,
    distribusiProgram: Object.keys(programs).map(program => ({ program, jumlah: programs[program] })).sort((a,b) => b.jumlah - a.jumlah || a.program.localeCompare(b.program, 'id')),
    distribusiIqra: Object.values(iqra).sort((a,b) => a.jenisIqra.localeCompare(b.jenisIqra, 'id') || String(a.jilid).localeCompare(String(b.jilid), 'id', { numeric: true })),
    kualitasData: { tanpaKelas: withoutClass, tanpaProgram: withoutProgram, iqraBelumLengkap: incompleteIqra, perluDitindaklanjuti: studentsNeedingReview }
  };
}
function getInitialData(token) {
  const session = verifyStaffSession(token);
  const schema = ensureAppSchema();
  const cache = CacheService.getScriptCache();
  const cached = cache.get(INITIAL_DATA_CACHE_KEY);
  let base;
  if (cached) base = JSON.parse(cached);
  else {
    const allStudents = getAllStudentRecords(schema && schema.santri);
    const students = allStudents.filter(student => safeStr(student.status).trim().toLowerCase() !== 'nonaktif');
    const studentIds = {};
    students.forEach(student => studentIds[student.id] = true);
    const logSheet = getSheetOrThrow('LOG_SETORAN');
    const logLastRow = logSheet.getLastRow();
    const lastSetoranMap = {};
    if (logLastRow > 1) {
      const logs = logSheet.getRange(2, 1, logLastRow - 1, Math.min(9, logSheet.getLastColumn())).getValues();
      for (let i = logs.length - 1; i >= 0; i--) {
        const sid = safeInt(logs[i][1]);
        if (!sid || !studentIds[sid] || lastSetoranMap[sid]) continue;
        lastSetoranMap[sid] = { tipo: safeStr(logs[i][3]), subTipe: safeStr(logs[i][4]), detail: safeStr(logs[i][5]), status: safeStr(logs[i][6]), tanggal: sessionDateKey(logs[i][8], logs[i][0]) };
      }
    }
    students.forEach(student => student.lastSetoran = lastSetoranMap[student.id] || null);
    const rd = getSheetOrThrow('ATURAN_POIN').getDataRange().getValues();
    const rules = [];
    for (let i = 1; i < rd.length; i++) {
      if (!rd[i][0]) continue;
      rules.push({ id: safeInt(rd[i][0]), name: safeStr(rd[i][1]), points: safeInt(rd[i][2]), type: safeStr(rd[i][3]) || 'positive', isMultiplier: rd[i][4] === true || rd[i][4] === 'TRUE' });
    }
    base = { students, pointRules: rules, adminOverview: buildAdminRosterSummary_(allStudents) };
    try { cache.put(INITIAL_DATA_CACHE_KEY, JSON.stringify(base), CACHE_TTL_SECONDS); } catch (e) {}
  }
  if (session.role === 'admin') return base;
  const allowed = allowedClassMap(session) || {};
  const students = base.students.filter(student => allowed[safeStr(student.kelas).trim().toLowerCase()]).map(student => ({
    id: student.id, name: student.name, points: student.points, badge: student.badge,
    kelas: student.kelas, status: student.status, program: student.program,
    jenisIqra: student.jenisIqra, jilidIqra: student.jilidIqra, halamanIqra: student.halamanIqra,
    lastSetoran: student.lastSetoran
  }));
  return { students, pointRules: base.pointRules };
}

function getDashboardData(token) {
  const session = verifyStaffSession(token);
  return getDashboardData_(session, token, null);
}

function getDashboardData_(session, token, initialData) {
  const cache = CacheService.getScriptCache();
  const cacheKey = getDashboardScopeCacheKey_(session);
  const cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  const initial = initialData || getInitialData(token);
  const students = initial.students || [];
  const dateKey = formatDateKey(new Date());
  const attendanceSheet=getSheetOrThrow('LOG_KEHADIRAN');
  const log=readAttendanceRowsForDate_(attendanceSheet,dateKey,3,4);
  const latest = {};
  for (let i = 0; i < log.length; i++) {
    const id = safeInt(log[i][0]);
    if (id) latest[id] = safeStr(log[i][3]);
  }

  const counts = { Hadir: 0, Sakit: 0, Izin: 0, Alfa: 0, Belum: 0 };
  const belumHadir = [];
  const kelasBreakdown = {};
  students.forEach(student => {
    const status = latest[student.id] || '';
    if (counts[status] !== undefined) counts[status]++;
    else counts.Belum++;
    if (!status) belumHadir.push({ id: student.id, name: student.name, kelas: student.kelas });
    const kelas = student.kelas || 'Tanpa Kelas';
    if (!kelasBreakdown[kelas]) kelasBreakdown[kelas] = { kelas, total: 0, hadir: 0, sakit: 0, izin: 0, alfa: 0, belum: 0 };
    kelasBreakdown[kelas].total++;
    if (status === 'Hadir') kelasBreakdown[kelas].hadir++;
    else if (status === 'Sakit') kelasBreakdown[kelas].sakit++;
    else if (status === 'Izin') kelasBreakdown[kelas].izin++;
    else if (status === 'Alfa') kelasBreakdown[kelas].alfa++;
    else kelasBreakdown[kelas].belum++;
  });
  const result = {
    totalSantri: students.length,
    totalHadir: counts.Hadir,
    totalSakit: counts.Sakit,
    totalIzin: counts.Izin,
    totalAlfa: counts.Alfa,
    totalBelum: counts.Belum,
    statusCounts: counts,
    belumHadir,
    belumDicatat: belumHadir,
    breakdown: Object.values(kelasBreakdown).sort((a,b) => a.kelas.localeCompare(b.kelas, 'id', { sensitivity: 'base' }))
  };
  if (session.role === 'admin') result.adminOverview = initial.adminOverview || null;

  try {
    cache.put(cacheKey, JSON.stringify(result), DASHBOARD_CACHE_TTL);
    registerDashboardScopeCacheKey_(cacheKey);
  } catch (e) {
    // Dashboard tetap dikirim meskipun cache penuh atau tidak tersedia.
  }
  return result;
}


function getHomeData(token) {
  const initial = getInitialData(token);
  const session = verifyStaffSession(token);
  const dashboard = getDashboardData_(session, token, initial);
  return { initial, dashboard };
}

function saveAttendance(token, payload) {
  const session = verifyStaffSession(token);
  if (!payload || !/^\d{4}-\d{2}-\d{2}$/.test(String(payload.tanggal || ''))) throw new Error('Tanggal presensi tidak valid.');
  const expectedClass=safeStr(payload.kelas).trim();
  if (Object.prototype.hasOwnProperty.call(payload,'kelas') && !expectedClass) throw new Error('Pilih satu kelas untuk sesi presensi.');
  if (!Array.isArray(payload.records) || !payload.records.length || payload.records.length > 1000) throw new Error('Daftar presensi tidak valid.');
  const validStatuses = { Hadir: true, Sakit: true, Izin: true, Alfa: true };

  return withLock(() => {
    const attendanceSheet = getSheetOrThrow('LOG_KEHADIRAN');
    const pointLogSheet = getSheetOrThrow('LOG_POIN');
    const studentSheet = getSheetOrThrow('SANTRI');
    const studentRead = readStudentCoreRows_(studentSheet);
    const studentRows = studentRead.data;
    const statusCol = studentRead.statusCol;
    const studentMap = {};
    for (let i = 1; i < studentRows.length; i++) {
      const id = safeInt(studentRows[i][0]);
      const status = safeStr(studentRows[i][statusCol]).trim().toLowerCase();
      if (id && (!status || status === 'aktif')) studentMap[id] = { row: i + 1, name: safeStr(studentRows[i][1]), kelas: safeStr(studentRows[i][5]), points: safeInt(studentRows[i][2]) };
    }

    // Read the narrow date index first, then load student/status values only
    // from rows belonging to this session date rather than the full history.
    const existing = readAttendanceEntriesForDate_(attendanceSheet,payload.tanggal,3,4);
    const rowByKey = {};
    existing.forEach(entry => {
      const studentId=safeInt(entry.values[0]);
      if(studentId) rowByKey[payload.tanggal+'|'+studentId]={row:entry.row,status:safeStr(entry.values[3])};
    });

    const now = new Date();
    const toUpdate = {};
    const newRows = [];
    const pointDelta = {};
    const pointLogs = [];
    const seen = {};

    payload.records.forEach(record => {
      const id = safeInt(record.studentId);
      const student = studentMap[id];
      const status = safeStr(record.status);
      if (!student) throw new Error('Ada santri aktif yang tidak ditemukan. Muat ulang data santri.');
      assertStudentAccess(session, student);
      if (expectedClass && safeStr(student.kelas).trim()!==expectedClass) throw new Error('Presensi sesi hanya boleh berisi santri dari kelas '+expectedClass+'.');
      if (!validStatuses[status]) throw new Error('Status presensi tidak valid untuk ' + student.name + '.');
      if (seen[id]) throw new Error('Data presensi ganda untuk ' + student.name + '.');
      seen[id] = true;

      const key = payload.tanggal + '|' + id;
      const prior = rowByKey[key];
      const oldStatus = prior ? prior.status : '';
      const delta = (status === 'Hadir' ? POIN_HADIR_OTOMATIS : 0) - (oldStatus === 'Hadir' ? POIN_HADIR_OTOMATIS : 0);

      if (prior) {
        toUpdate[prior.row] = [status, safeStr(record.keterangan), safeStr(session.data.username || session.data.name)];
      } else {
        newRows.push([now, payload.tanggal, id, student.name, student.kelas, status, safeStr(record.keterangan), safeStr(session.data.username || session.data.name)]);
      }

      if (delta) {
        pointDelta[id] = (pointDelta[id] || 0) + delta;
        pointLogs.push([now, id, student.name, delta > 0 ? 'Hadir otomatis' : 'Koreksi poin kehadiran', delta]);
      }
    });

    // Update only changed rows, grouped into contiguous ranges to reduce Spreadsheet calls.
    const rowNumbers = Object.keys(toUpdate).map(Number).sort((a,b)=>a-b);
    let i = 0;
    while (i < rowNumbers.length) {
      const start = rowNumbers[i];
      const values = [toUpdate[start]];
      let j = i + 1;
      while (j < rowNumbers.length && rowNumbers[j] === rowNumbers[j - 1] + 1) { values.push(toUpdate[rowNumbers[j]]); j++; }
      attendanceSheet.getRange(start, 6, values.length, 3).setValues(values);
      i = j;
    }
    if (newRows.length) attendanceSheet.getRange(attendanceSheet.getLastRow() + 1, 1, newRows.length, 8).setValues(newRows);

    const pointIds = Object.keys(pointDelta);
    if (pointIds.length) {
      // SANTRI was already read above. Update only balances that changed,
      // grouped into contiguous row ranges; do not re-read/rewrite all balances.
      const pointUpdates = {};
      pointIds.forEach(id => {
        const student=studentMap[id];
        pointUpdates[student.row]=student.points+pointDelta[id];
      });
      const fullPointValues=studentRows.slice(1).map(row=>[safeInt(row[2])]);
      writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues);
      pointLogSheet.getRange(pointLogSheet.getLastRow() + 1, 1, pointLogs.length, 5).setValues(pointLogs);
    }

    invalidateCache();
    return { success: true, jumlah: Object.keys(seen).length, poinDisesuaikan: pointLogs.reduce((sum, row) => sum + row[4], 0) };
  });
}

function saveAttendanceGuru(token) {
  const sess = verifyStaffSession(token);
  return withLock(() => {
    const sheet = getSheetOrThrow('LOG_KEHADIRAN_GURU');
    const today = formatDateKey(new Date());
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const rk = data[i][1] instanceof Date ? formatDateKey(data[i][1]) : String(data[i][1]);
      if (rk === today && safeStr(data[i][2]) === safeStr(sess.data.username)) {
        return { success: false, message: 'Anda sudah absen hari ini' };
      }
    }
    sheet.appendRow([new Date(), today, sess.data.username, 'Hadir']);
    return { success: true, message: 'Absen berhasil disimpan' };
  });
}

function getAttendanceGuru(token) {
  const sess = verifyStaffSession(token);
  try {
    const sheet = getSheetOrThrow('LOG_KEHADIRAN_GURU');
    const data = sheet.getDataRange().getValues();
    const username = safeStr(sess.data.username);
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();
    let totalAll = 0, totalMonth = 0, hadirHariIni = false;
    const todayKey = formatDateKey(now);
    const daily = {};
    for (let i = 1; i < data.length; i++) {
      if (safeStr(data[i][2]) !== username) continue;
      if (safeStr(data[i][3]) !== 'Hadir') continue;
      const w = data[i][0];
      if (!(w instanceof Date)) continue;
      totalAll++;
      if (w.getMonth() === thisMonth && w.getFullYear() === thisYear) totalMonth++;
      const dk = formatDateKey(w);
      daily[dk] = 'Hadir';
      if (dk === todayKey) hadirHariIni = true;
    }
    const honorPerMeeting = Math.round(1000000 / 16);
    return { totalAll, totalMonth, hadirHariIni, daily, honorPerMeeting, honorMonth: totalMonth * honorPerMeeting };
  } catch(e) {
    return { totalAll: 0, totalMonth: 0, hadirHariIni: false, daily: {}, honorPerMeeting: 62500, honorMonth: 0 };
  }
}

function getAttendanceRowNumbersForDate_(sheet, dateKey) {
  const lastRow=sheet.getLastRow();
  if(lastRow<=1) return [];
  // Scan only timestamp + date, so older rows with an empty/invalid date
  // remain discoverable through their original Waktu timestamp.
  const dateValues=sheet.getRange(2,1,lastRow-1,2).getValues();
  const matchingRows=[];
  for(let i=0;i<dateValues.length;i++) {
    if(sessionDateKey(dateValues[i][1],dateValues[i][0])===dateKey) matchingRows.push(i+2);
  }
  return matchingRows;
}

function readAttendanceEntriesForDate_(sheet, dateKey, dataStartColumn, dataWidth) {
  const matchingRows=getAttendanceRowNumbersForDate_(sheet,dateKey);
  const result=[];
  let index=0;
  while(index<matchingRows.length) {
    const startRow=matchingRows[index];
    let next=index+1;
    while(next<matchingRows.length&&matchingRows[next]===matchingRows[next-1]+1) next++;
    const block=sheet.getRange(startRow,dataStartColumn,next-index,dataWidth).getValues();
    block.forEach((values,offset)=>result.push({row:startRow+offset,values}));
    index=next;
  }
  return result;
}

function readAttendanceRowsForDate_(sheet, dateKey, dataStartColumn, dataWidth) {
  return readAttendanceEntriesForDate_(sheet,dateKey,dataStartColumn,dataWidth).map(entry=>entry.values);
}

function writeSparseColumnUpdates_(sheet, column, updates, fullValues) {
  const rowNumbers=Object.keys(updates).map(Number).filter(row=>Number.isInteger(row)&&row>=2).sort((a,b)=>a-b);
  const ranges=[];
  let index=0;
  while(index<rowNumbers.length) {
    const start=rowNumbers[index];
    let next=index+1;
    while(next<rowNumbers.length&&rowNumbers[next]===rowNumbers[next-1]+1) next++;
    ranges.push({start,count:next-index,values:rowNumbers.slice(index,next).map(row=>[updates[row]])});
    index=next;
  }

  // A few sparse writes are cheaper for a small recipient set. When recipients
  // are scattered across many rows, use one batch write based on the already
  // loaded point snapshot instead of making dozens of Spreadsheet service calls.
  if(fullValues&&fullValues.length&&ranges.length>12) {
    rowNumbers.forEach(row=>{
      const offset=row-2;
      if(offset>=0&&offset<fullValues.length) fullValues[offset][0]=updates[row];
    });
    sheet.getRange(2,column,fullValues.length,1).setValues(fullValues);
    return rowNumbers.length;
  }

  ranges.forEach(range=>{
    sheet.getRange(range.start,column,range.count,1).setValues(range.values);
  });
  return rowNumbers.length;
}

function getAttendanceByDate(token, tanggal) {
  const session = verifyStaffSession(token);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tanggal || ''))) throw new Error('Tanggal presensi tidak valid.');
  const cache=CacheService.getScriptCache();
  const cacheKey=attendanceDateCacheKey_(session,tanggal);
  const cached=cache.get(cacheKey);
  if(cached) {
    try { return JSON.parse(cached); } catch(error) { cache.remove(cacheKey); }
  }
  const allowedStudents = getInitialData(token).students.reduce((map, student) => { map[student.id] = true; return map; }, {});
  const sheet=getSheetOrThrow('LOG_KEHADIRAN');
  const data=readAttendanceRowsForDate_(sheet,tanggal,3,5);
  const latest = {};
  for (let i = 0; i < data.length; i++) {
    const studentId = safeInt(data[i][0]);
    if (!studentId || !allowedStudents[studentId]) continue;
    latest[studentId] = { studentId, status: safeStr(data[i][3]), keterangan: safeStr(data[i][4]) };
  }
  const result=Object.values(latest);
  try {
    cache.put(cacheKey,JSON.stringify(result),ATTENDANCE_DATE_CACHE_TTL_SECONDS);
    registerAttendanceDateCacheKey_(cacheKey);
  } catch(error) {}
  return result;
}

function getCalendarData(token, startDateStr, endDateStr) {
  const session = verifyStaffSession(token);
  const range = parseDateRange(startDateStr, endDateStr);
  const allowed = allowedClassMap(session) || {};
  const accessible = {};
  getAllStudentRecords().forEach(student => {
    const classKey = safeStr(student.kelas).trim().toLowerCase();
    if (session.role === 'admin' || !!allowed[classKey]) accessible[student.id] = true;
  });
  const attendanceSheet=getSheetOrThrow('LOG_KEHADIRAN');
  const lastRow=attendanceSheet.getLastRow();
  const data=lastRow>1?attendanceSheet.getRange(2,1,lastRow-1,8).getValues():[];
  const latest = {};
  for (let i = 0; i < data.length; i++) {
    const dateKey = sessionDateKey(data[i][1], data[i][0]);
    const id = safeInt(data[i][2]);
    if (!id || !accessible[id] || dateKey < range.startKey || dateKey > range.endKey) continue;
    latest[dateKey + '|' + id] = { dateKey, id, status: safeStr(data[i][5]) };
  }
  const cal = {};
  Object.keys(latest).forEach(key => {
    const rec = latest[key];
    if (!cal[rec.dateKey]) cal[rec.dateKey] = { hadir: 0, sakit: 0, izin: 0, alfa: 0 };
    const status = rec.status.toLowerCase();
    if (status === 'hadir') cal[rec.dateKey].hadir++;
    else if (status === 'sakit') cal[rec.dateKey].sakit++;
    else if (status === 'izin') cal[rec.dateKey].izin++;
    else if (status === 'alfa') cal[rec.dateKey].alfa++;
  });
  return cal;
}

function getRekapKehadiran(token, startDateStr, endDateStr, kelas) {
  const session = verifyStaffSession(token);
  const range = parseDateRange(startDateStr, endDateStr);
  const allowed = allowedClassMap(session) || {};
  if (kelas && session.role !== 'admin' && !allowed[safeStr(kelas).trim().toLowerCase()]) throw new Error('Rekap kelas di luar penugasan Anda tidak dapat dibuka.');
  let students = getAllStudentRecords().filter(student => {
    if (kelas && student.kelas !== kelas) return false;
    if (session.role === 'admin') return true;
    return !!allowed[safeStr(student.kelas).trim().toLowerCase()];
  });
  const recap = {};
  students.forEach(student => recap[student.id] = { id: student.id, name: student.name, kelas: student.kelas, hadir: 0, sakit: 0, izin: 0, alfa: 0 });
  const attendanceSheet=getSheetOrThrow('LOG_KEHADIRAN');
  const attendanceLastRow=attendanceSheet.getLastRow();
  const data=attendanceLastRow>1?attendanceSheet.getRange(2,1,attendanceLastRow-1,8).getValues():[];
  const latest = {};
  for (let i = 0; i < data.length; i++) {
    const dateKey = sessionDateKey(data[i][1], data[i][0]);
    const id = safeInt(data[i][2]);
    if (!id || dateKey < range.startKey || dateKey > range.endKey || !recap[id]) continue;
    latest[dateKey + '|' + id] = safeStr(data[i][5]).toLowerCase();
  }
  Object.keys(latest).forEach(key => {
    const id = safeInt(key.split('|')[1]);
    const status = latest[key];
    if (recap[id] && ['hadir','sakit','izin','alfa'].includes(status)) recap[id][status]++;
  });
  // Do not infer absent/unrecorded days from calendar days: TPQ sessions do not necessarily run daily.
  // Only return observed attendance statuses; session schedules can supply true expected-session counts later.
  return Object.values(recap).sort((a,b) => b.hadir - a.hadir || a.name.localeCompare(b.name, 'id'));
}

function getPointRulesForWrite_() {
  const cache=CacheService.getScriptCache();
  const cached=cache.get(INITIAL_DATA_CACHE_KEY);
  if(cached) {
    try {
      const parsed=JSON.parse(cached);
      if(parsed&&Array.isArray(parsed.pointRules)) return parsed.pointRules;
    } catch(e) { cache.remove(INITIAL_DATA_CACHE_KEY); }
  }
  const data=getSheetOrThrow('ATURAN_POIN').getDataRange().getValues();
  const rules=[];
  for(let i=1;i<data.length;i++) {
    if(!data[i][0]) continue;
    rules.push({id:safeInt(data[i][0]),name:safeStr(data[i][1]),points:safeInt(data[i][2]),type:safeStr(data[i][3])||'positive',isMultiplier:data[i][4]===true||data[i][4]==='TRUE'});
  }
  return rules;
}
function savePointsMulti(token, studentIds, rulesList, requestId) {
  const session = verifyStaffSession(token);
  if (!Array.isArray(studentIds) || !studentIds.length || !Array.isArray(rulesList) || !rulesList.length) throw new Error('Pilih santri dan aktivitas terlebih dahulu.');
  return withLock(() => {
    const transaction = beginIdempotentAction('points_multi', requestId, { studentIds, rulesList });
    if (transaction.cacheHit) return transaction.result;
    const studentSheet = getSheetOrThrow('SANTRI');
    const logSheet = getSheetOrThrow('LOG_POIN');
    const rules = getPointRulesForWrite_();
    let total = 0;
    const applied = [];
    rulesList.forEach(item => {
      const rule = rules.find(entry => entry.id === safeInt(item.ruleId));
      if (!rule) throw new Error('Ada aturan poin yang tidak ditemukan. Muat ulang aplikasi.');
      const multiplier = item.multiplier ? Math.max(1, safeInt(item.multiplier, 1)) : 1;
      const points = rule.points * (rule.isMultiplier ? multiplier : 1);
      total += points;
      applied.push({ rule, points, multiplier });
    });

    const studentRead=readStudentCoreRows_(studentSheet);
    const data=studentRead.data;
    const statusCol=studentRead.statusCol;
    const ids = {};
    studentIds.forEach(id => { const value = safeInt(id); if (value) ids[value] = true; });
    const studentMap = {};
    for (let i = 1; i < data.length; i++) {
      const id = safeInt(data[i][0]);
      const status = safeStr(data[i][statusCol]).trim().toLowerCase();
      if (id && (!status || status === 'aktif')) {
        studentMap[id] = {row:i+1,name:safeStr(data[i][1]),kelas:safeStr(data[i][5]),points:safeInt(data[i][2])};
      }
    }
    assertStudentIdsAccess(session, studentMap, Object.keys(ids));

    const fullPointValues=data.slice(1).map(row=>[safeInt(row[2])]);
    const pointUpdates={}, logs=[];
    let updated=0;
    const now=new Date();
    // Iterate sheet order to preserve the existing history ordering.
    for(let i=1;i<data.length;i++) {
      const id=safeInt(data[i][0]);
      if(!ids[id]) continue;
      const student=studentMap[id];
      pointUpdates[student.row]=student.points+total;
      fullPointValues[i-1][0]=pointUpdates[student.row];
      updated++;
      applied.forEach(item=>{
        const label=item.rule.name+(item.rule.isMultiplier&&item.multiplier>1?' (x'+item.multiplier+')':'');
        logs.push([now,id,student.name,label,item.points]);
      });
    }
    if(!updated) throw new Error('Santri yang dipilih tidak ditemukan.');
    markIdempotentActionPending(transaction);
    writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues);
    if(logs.length) logSheet.getRange(logSheet.getLastRow()+1,1,logs.length,5).setValues(logs);
    invalidateStudentDashboardCache_();
    const result={success:true,updated,totalPoints:total};
    completeIdempotentAction(transaction,result);
    return result;
  });
}
function saveCustomPoints(token, ids, amt, note, requestId) {
  const session = verifyStaffSession(token);
  const points = Number(amt);
  if (!Array.isArray(ids) || !ids.length || !Number.isInteger(points)) throw new Error('Santri dan jumlah poin harus diisi dengan benar.');
  return withLock(() => {
    const transaction = beginIdempotentAction('points_custom', requestId, { ids, points, note: safeStr(note) });
    if (transaction.cacheHit) return transaction.result;
    const studentSheet = getSheetOrThrow('SANTRI');
    const logSheet = getSheetOrThrow('LOG_POIN');
    const studentRead=readStudentCoreRows_(studentSheet);
    const data=studentRead.data;
    const statusCol=studentRead.statusCol;
    const selected = {};
    ids.forEach(id => { const value = safeInt(id); if (value) selected[value] = true; });
    const studentMap = {};
    for (let i = 1; i < data.length; i++) {
      const id = safeInt(data[i][0]);
      const status = safeStr(data[i][statusCol]).trim().toLowerCase();
      if (id && (!status || status === 'aktif')) {
        studentMap[id]={row:i+1,name:safeStr(data[i][1]),kelas:safeStr(data[i][5]),points:safeInt(data[i][2])};
      }
    }
    assertStudentIdsAccess(session, studentMap, Object.keys(selected));
    const fullPointValues=data.slice(1).map(row=>[safeInt(row[2])]);
    const pointUpdates={},logs=[];
    const now=new Date();
    let updated=0;
    // Keep the same sheet-order log sequence as the existing implementation.
    for(let i=1;i<data.length;i++) {
      const id=safeInt(data[i][0]);
      if(!selected[id]) continue;
      const student=studentMap[id];
      pointUpdates[student.row]=student.points+points;
      fullPointValues[i-1][0]=pointUpdates[student.row];
      logs.push([now,id,student.name,safeStr(note)||'Custom',points]);
      updated++;
    }
    if(!updated) throw new Error('Santri yang dipilih tidak ditemukan.');
    markIdempotentActionPending(transaction);
    writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues);
    logSheet.getRange(logSheet.getLastRow()+1,1,logs.length,5).setValues(logs);
    invalidateStudentDashboardCache_();
    const result={success:true,updated};
    completeIdempotentAction(transaction,result);
    return result;
  });
}
function savePointsBatch(token, entries, requestId) {
  const session = verifyStaffSession(token);
  if (!Array.isArray(entries) || !entries.length || entries.length > 2000) throw new Error('Data poin tidak valid.');
  return withLock(() => {
    const transaction = beginIdempotentAction('points_batch', requestId, entries);
    if (transaction.cacheHit) return transaction.result;
    const studentSheet = getSheetOrThrow('SANTRI');
    const logSheet = getSheetOrThrow('LOG_POIN');
    const studentRead=readStudentCoreRows_(studentSheet);
    const data=studentRead.data;
    const statusCol=studentRead.statusCol;
    const studentMap = {};
    for (let i = 1; i < data.length; i++) {
      const id = safeInt(data[i][0]);
      const status = safeStr(data[i][statusCol]).trim().toLowerCase();
      if (id && (!status || status === 'aktif')) {
        studentMap[id]={row:i+1,name:safeStr(data[i][1]),kelas:safeStr(data[i][5]),points:safeInt(data[i][2])};
      }
    }
    const fullPointValues=data.slice(1).map(row=>[safeInt(row[2])]);
    const pointUpdates={},logs=[];
    const now=new Date();
    entries.forEach(entry=>{
      const id=safeInt(entry.studentId);
      const student=studentMap[id];
      const points=Number(entry.points);
      const activity=safeStr(entry.activity).trim();
      if(!student) throw new Error('Ada santri yang tidak ditemukan. Muat ulang data.');
      assertStudentAccess(session,student);
      if(!Number.isInteger(points)||!activity) throw new Error('Aktivitas dan nilai poin harus diisi dengan benar.');
      const current=Object.prototype.hasOwnProperty.call(pointUpdates,student.row)
        ? pointUpdates[student.row]
        : student.points;
      pointUpdates[student.row]=current+points;
      fullPointValues[student.row-2][0]=pointUpdates[student.row];
      logs.push([now,id,student.name,activity,points]);
    });
    markIdempotentActionPending(transaction);
    writeSparseColumnUpdates_(studentSheet,3,pointUpdates,fullPointValues);
    logSheet.getRange(logSheet.getLastRow()+1,1,logs.length,5).setValues(logs);
    invalidateCache();
    const result={success:true,jumlah:logs.length};
    completeIdempotentAction(transaction,result);
    return result;
  });
}
function validateIqraSetoranTarget_(student, tipe, subTipe, detail) {
  const book = safeStr(subTipe).trim();
  if (!/^Iqra\s+(Hitam|Hijau)$/i.test(book)) return true;
  if (safeStr(tipe).trim() !== 'Bacaan') throw new Error('Materi Iqra harus dicatat sebagai Bacaan.');
  const program = safeStr(student && student.program).trim().toLowerCase();
  if (!program.includes('iqra')) throw new Error('Materi Iqra hanya dapat dicatat kepada santri berprogram Iqra.');
  if (safeStr(student && student.jenisIqra).trim().toLowerCase() !== book.toLowerCase()) {
    throw new Error('Jenis buku tidak sesuai dengan penempatan santri: ' + safeStr(student && student.name) + '.');
  }
  const match = safeStr(detail).trim().match(/^Jilid\s*([1-6])\s*,\s*Hal(?:aman)?\.?\s*(\d+)$/i);
  if (!match || Number(match[1]) !== Number(student && student.jilidIqra) || Number(match[2]) < 1) {
    throw new Error('Jilid atau halaman pada detail setoran tidak sesuai dengan penempatan santri: ' + safeStr(student && student.name) + '.');
  }
  return true;
}

function saveSetoranMassal(token, data, requestId) {
  const session = verifyStaffSession(token);
  if (!data || !Array.isArray(data.studentIds) || !data.studentIds.length || data.studentIds.length > 1000) throw new Error('Pilih santri yang akan dicatat setorannya.');
  if (!safeStr(data.tipe).trim() || !safeStr(data.subTipe).trim() || !safeStr(data.detail).trim()) throw new Error('Jenis, materi, dan detail setoran wajib diisi.');
  const tanggal = safeStr(data.tanggal).trim() || formatDateKey(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) throw new Error('Tanggal kegiatan tidak valid.');
  return withLock(() => {
    const transaction = beginIdempotentAction('setoran_massal', requestId, { ...data, tanggal });
    if (transaction.cacheHit) return transaction.result;
    const sheet = getSheetOrThrow('LOG_SETORAN');
    const studentSheet = getSheetOrThrow('SANTRI');
    const studentCols = santriColumns();
    const studentData = readStudentSetoranRows_(studentSheet,studentCols);
    const names = {}, studentMap = {};
    for (let i = 1; i < studentData.length; i++) {
      const id = safeInt(studentData[i][0]);
      const status = safeStr(studentData[i][studentCols.status - 1]).trim().toLowerCase();
      if (id && (!status || status === 'aktif')) {
        names[id] = safeStr(studentData[i][1]);
        studentMap[id] = {
          name: names[id],
          kelas: safeStr(studentData[i][5]),
          program: safeStr(studentData[i][studentCols.program - 1]),
          jenisIqra: safeStr(studentData[i][studentCols.iqraType - 1]),
          jilidIqra: safeStr(studentData[i][studentCols.iqraLevel - 1])
        };
      }
    }
    const ids = [...new Set(data.studentIds.map(safeInt).filter(Boolean))];
    assertStudentIdsAccess(session, studentMap, ids);
    const tipe=safeStr(data.tipe).trim();
    const subTipe=safeStr(data.subTipe).trim();
    const detail=safeStr(data.detail).trim();
    ids.forEach(id=>validateIqraSetoranTarget_(studentMap[id],tipe,subTipe,detail));
    const rating=safeStr(data.status).trim();
    if(!['Lancar','Ada Koreksi','Perlu Ulang','Tidak Lancar'].includes(rating)) throw new Error('Hasil penilaian setoran wajib dipilih: Lancar, Ada Koreksi, atau Perlu Ulang.');
    const rows = ids.map(id => [new Date(), id, names[id], tipe, subTipe, detail, rating, safeStr(data.catatan), tanggal]);
    if (!rows.length) throw new Error('Santri yang dipilih tidak ditemukan.');
    markIdempotentActionPending(transaction);
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
    invalidateStudentDashboardCache_();
    const result = { success: true, jumlah: rows.length, tanggal };
    completeIdempotentAction(transaction, result);
    return result;
  });
}


function saveSetoranBatch(token, entries, requestId, sessionClass) {
  const session = verifyStaffSession(token);
  const expectedClass=safeStr(sessionClass).trim();
  if (sessionClass!==undefined && !expectedClass) throw new Error('Pilih satu kelas untuk sesi pembelajaran.');
  if (!Array.isArray(entries) || !entries.length || entries.length > 1000) throw new Error('Data setoran tidak valid.');
  return withLock(() => {
    const transaction = beginIdempotentAction('setoran_batch', requestId, {entries, sessionClass:expectedClass});
    if (transaction.cacheHit) return transaction.result;
    const sheet = getSheetOrThrow('LOG_SETORAN');
    const studentSheet = getSheetOrThrow('SANTRI');
    const studentCols = santriColumns();
    const studentData = readStudentSetoranRows_(studentSheet,studentCols);
    const studentMap = {};
    for (let i = 1; i < studentData.length; i++) {
      const id = safeInt(studentData[i][0]);
      const status = safeStr(studentData[i][studentCols.status - 1]).trim().toLowerCase();
      if (id && (!status || status === 'aktif')) studentMap[id] = {
        name: safeStr(studentData[i][1]),
        kelas: safeStr(studentData[i][5]),
        program: safeStr(studentData[i][studentCols.program - 1]),
        jenisIqra: safeStr(studentData[i][studentCols.iqraType - 1]),
        jilidIqra: safeStr(studentData[i][studentCols.iqraLevel - 1])
      };
    }
    const seen = {};
    const rows = entries.map(entry => {
      const id = safeInt(entry.studentId);
      const student = studentMap[id];
      if (!student) throw new Error('Ada santri aktif yang tidak ditemukan. Muat ulang data.');
      assertStudentAccess(session, student);
      if (expectedClass && safeStr(student.kelas).trim()!==expectedClass) throw new Error('Catatan pembelajaran sesi hanya boleh berisi santri dari kelas '+expectedClass+'.');
      if (seen[id]) throw new Error('Data setoran ganda untuk satu santri.');
      seen[id] = true;
      const tipe = safeStr(entry.tipe).trim();
      const subTipe = safeStr(entry.subTipe).trim();
      const detail = safeStr(entry.detail).trim();
      const tanggal = safeStr(entry.tanggal).trim() || formatDateKey(new Date());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) throw new Error('Tanggal kegiatan tidak valid.');
      if (!tipe || !subTipe || !detail) throw new Error('Jenis, materi, dan detail setiap setoran wajib diisi.');
      validateIqraSetoranTarget_(student,tipe,subTipe,detail);
      const rating=safeStr(entry.status).trim();
      if (!['Lancar','Ada Koreksi','Perlu Ulang'].includes(rating)) throw new Error('Hasil penilaian setiap santri wajib dipilih.');
      return [new Date(), id, student.name, tipe, subTipe, detail, rating, safeStr(entry.catatan), tanggal];
    });
    markIdempotentActionPending(transaction);
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
    invalidateStudentDashboardCache_();
    const result = { success: true, jumlah: rows.length };
    completeIdempotentAction(transaction, result);
    return result;
  });
}

function getSetoranHistory(token, sid, startDateStr, endDateStr) {
  const session = verifySession(token);
  const studentId = safeInt(sid || (session.role === 'santri' ? session.data.id : 0));
  if (!studentId) throw new Error('Pilih santri yang valid.');
  if (session.role === 'santri' && safeInt(session.data.id) !== studentId) throw new Error('Santri hanya dapat melihat riwayatnya sendiri.');
  const studentRow = readStudentRowById_(getSheetOrThrow('SANTRI'), studentId);
  if (!studentRow) throw new Error('Data santri tidak ditemukan.');
  const student = { name: safeStr(studentRow.values[1]), kelas: safeStr(studentRow.values[5]) };
  if (session.role !== 'santri') assertStudentAccess(session, student);
  const range = parseDateRange(startDateStr, endDateStr);
  const setoranSheet=getSheetOrThrow('LOG_SETORAN');
  const setoranLastRow=setoranSheet.getLastRow();
  const data=setoranLastRow>1?setoranSheet.getRange(2,1,setoranLastRow-1,9).getValues():[];
  const result = [];
  for (let i = data.length - 1; i >= 0; i--) {
    if (safeInt(data[i][1]) !== studentId) continue;
    const dateKey = sessionDateKey(data[i][8], data[i][0]);
    if (dateKey < range.startKey || dateKey > range.endKey) continue;
    result.push({ waktu: data[i][0] instanceof Date ? data[i][0].toISOString() : safeStr(data[i][0]), tanggal: dateKey, studentId, studentName: safeStr(data[i][2]), tipe: safeStr(data[i][3]), subTipe: safeStr(data[i][4]), detail: safeStr(data[i][5]), status: safeStr(data[i][6]), catatan: safeStr(data[i][7]) });
    if (result.length >= 250) break;
  }
  return result;
}

function getRekapSetoran(token, startDateStr, endDateStr, kelas) {
  const session = verifyStaffSession(token);
  const range = parseDateRange(startDateStr, endDateStr);
  const allowed = allowedClassMap(session) || {};
  if (kelas && session.role !== 'admin' && !allowed[safeStr(kelas).trim().toLowerCase()]) throw new Error('Rekap kelas di luar penugasan Anda tidak dapat dibuka.');
  const students = getAllStudentRecords();
  const byId = {};
  students.forEach(student => {
    if (kelas && student.kelas !== kelas) return;
    if (session.role !== 'admin' && !allowed[safeStr(student.kelas).trim().toLowerCase()]) return;
    byId[student.id] = student;
  });
  const setoranSheet=getSheetOrThrow('LOG_SETORAN');
  const setoranLastRow=setoranSheet.getLastRow();
  const data=setoranLastRow>1?setoranSheet.getRange(2,1,setoranLastRow-1,9).getValues():[];
  const result = [];
  for (let i = data.length - 1; i >= 0; i--) {
    const id = safeInt(data[i][1]);
    const student = byId[id];
    if (!student) continue;
    const dateKey = sessionDateKey(data[i][8], data[i][0]);
    if (dateKey < range.startKey || dateKey > range.endKey) continue;
    result.push({ tanggal: dateKey, waktu: data[i][0] instanceof Date ? data[i][0].toISOString() : safeStr(data[i][0]), studentId: id, studentName: student.name, kelas: student.kelas, tipe: safeStr(data[i][3]), subTipe: safeStr(data[i][4]), detail: safeStr(data[i][5]), status: safeStr(data[i][6]), catatan: safeStr(data[i][7]) });
  }
  return result;
}

function getRaporSantri(token, sid, startDateStr, endDateStr) {
  const session = verifySession(token);
  const studentId = safeInt(sid);
  if (!studentId) throw new Error('ID Santri tidak valid.');
  if (session.role === 'santri' && safeInt(session.data.id) !== studentId) throw new Error('Santri hanya dapat melihat rapornya sendiri.');
  if (session.role !== 'admin' && session.role !== 'guru' && session.role !== 'santri') throw new Error('Akses ditolak.');
  const studentCols = santriColumns();
  const studentRow = readStudentRowById_(getSheetOrThrow('SANTRI'), studentId);
  if (!studentRow) throw new Error('Data santri tidak ditemukan.');
  const studentData = studentRow.values;
  const student = { id: studentId, name: safeStr(studentData[1]), points: safeInt(studentData[2]), badge: safeStr(studentData[3]) || 'Berkembang', kelas: safeStr(studentData[5]) || '', program: safeStr(studentData[studentCols.program - 1]) };
  if (session.role !== 'santri') assertStudentAccess(session, student);
  const range = parseDateRange(startDateStr, endDateStr);

  const pointSheet=getSheetOrThrow('LOG_POIN');
  const pointLastRow=pointSheet.getLastRow();
  const pointLog=pointLastRow>1?pointSheet.getRange(2,1,pointLastRow-1,5).getValues():[];
  let totalPoints = 0;
  const pointLogs = [];
  const dailyPoints = {};
  for (let i = 0; i < pointLog.length; i++) {
    const stamp = pointLog[i][0];
    if (!(stamp instanceof Date) || stamp < range.start || stamp > range.end || safeInt(pointLog[i][1]) !== studentId) continue;
    const points = safeInt(pointLog[i][4]);
    totalPoints += points;
    const dateKey = formatDateKey(stamp);
    dailyPoints[dateKey] = (dailyPoints[dateKey] || 0) + points;
    pointLogs.push({ waktu: stamp.toISOString(), activity: safeStr(pointLog[i][3]), points });
  }

  const attendanceSheet=getSheetOrThrow('LOG_KEHADIRAN');
  const attendanceLastRow=attendanceSheet.getLastRow();
  const attendanceRows=attendanceLastRow>1?attendanceSheet.getRange(2,1,attendanceLastRow-1,8).getValues():[];
  const attendanceLatest = {};
  for (let i = 0; i < attendanceRows.length; i++) {
    if (safeInt(attendanceRows[i][2]) !== studentId) continue;
    const dateKey = sessionDateKey(attendanceRows[i][1], attendanceRows[i][0]);
    if (dateKey < range.startKey || dateKey > range.endKey) continue;
    attendanceLatest[dateKey] = safeStr(attendanceRows[i][5]);
  }
  const attendanceCounts = { Hadir: 0, Sakit: 0, Izin: 0, Alfa: 0 };
  Object.keys(attendanceLatest).forEach(key => { if (attendanceCounts[attendanceLatest[key]] !== undefined) attendanceCounts[attendanceLatest[key]]++; });

  const setoranSheet=getSheetOrThrow('LOG_SETORAN');
  const setoranLastRow=setoranSheet.getLastRow();
  const setoranRows=setoranLastRow>1?setoranSheet.getRange(2,1,setoranLastRow-1,9).getValues():[];
  const setoranPeriod = [];
  for (let i = setoranRows.length - 1; i >= 0; i--) {
    if (safeInt(setoranRows[i][1]) !== studentId) continue;
    const dateKey = sessionDateKey(setoranRows[i][8], setoranRows[i][0]);
    if (dateKey < range.startKey || dateKey > range.endKey) continue;
    setoranPeriod.push({ waktu: setoranRows[i][0] instanceof Date ? setoranRows[i][0].toISOString() : safeStr(setoranRows[i][0]), tanggal: dateKey, tipe: safeStr(setoranRows[i][3]), subTipe: safeStr(setoranRows[i][4]), detail: safeStr(setoranRows[i][5]), status: safeStr(setoranRows[i][6]), catatan: safeStr(setoranRows[i][7]) });
  }
  const allActive = countActiveStudents_(studentCols.status);
  const chartData = Object.keys(dailyPoints).sort().map(key => ({ date: key, points: dailyPoints[key] }));
  const dailyAttendance = attendanceLatest;
  return {
    student,
    periode: { start: range.startKey, end: range.endKey },
    totalPoinBulan: totalPoints,
    rank: null,
    totalSantri: allActive,
    hadir: attendanceCounts.Hadir,
    sakit: attendanceCounts.Sakit,
    izin: attendanceCounts.Izin,
    alfa: attendanceCounts.Alfa,
    logs: pointLogs,
    setoranTerakhir: setoranPeriod.slice(0, 10),
    setoranPeriode: setoranPeriod,
    dailyAttendance,
    chartData
  };
}

function getStudentProgress(token, sid, startDateStr, endDateStr) {
  const session = verifySession(token);
  const studentId = safeInt(sid || (session.role === 'santri' ? session.data.id : 0));
  if (!studentId) throw new Error('Pilih santri terlebih dahulu.');
  if (session.role === 'santri' && safeInt(session.data.id) !== studentId) throw new Error('Santri hanya dapat melihat progresnya sendiri.');
  const studentCols = santriColumns();
  const studentRow = readStudentRowById_(getSheetOrThrow('SANTRI'), studentId);
  if (!studentRow) throw new Error('Data santri tidak ditemukan.');
  const studentData = studentRow.values;
  const student = { id: studentId, name: safeStr(studentData[1]), kelas: safeStr(studentData[5]), program: safeStr(studentData[studentCols.program - 1]) };
  if (session.role !== 'santri') assertStudentAccess(session, student);
  const range = parseDateRange(startDateStr, endDateStr);
  const setoranSheet=getSheetOrThrow('LOG_SETORAN');
  const setoranLastRow=setoranSheet.getLastRow();
  const data=setoranLastRow>1?setoranSheet.getRange(2,1,setoranLastRow-1,9).getValues():[];
  const timeline = [];
  const byType = {};
  const byStatus = { Lancar: 0, 'Ada Koreksi': 0, 'Perlu Ulang': 0, 'Tidak Lancar': 0 };
  for (let i = data.length - 1; i >= 0; i--) {
    if (safeInt(data[i][1]) !== studentId) continue;
    const dateKey = sessionDateKey(data[i][8], data[i][0]);
    if (dateKey < range.startKey || dateKey > range.endKey) continue;
    const item = { tanggal: dateKey, tipe: safeStr(data[i][3]), subTipe: safeStr(data[i][4]), detail: safeStr(data[i][5]), status: safeStr(data[i][6]), catatan: safeStr(data[i][7]) };
    timeline.push(item);
    const key = item.tipe + ' · ' + item.subTipe;
    byType[key] = (byType[key] || 0) + 1;
    if (byStatus[item.status] !== undefined) byStatus[item.status]++;
  }
  const byTypeList = Object.keys(byType).map(key => ({ materi: key, jumlah: byType[key] })).sort((a,b) => b.jumlah - a.jumlah);
  return { student, periode: { start: range.startKey, end: range.endKey }, totalSetoran: timeline.length, byType: byTypeList, byStatus, timeline };
}

function generateRaporText(token, sid, startDateStr, endDateStr) {
  const report = getRaporSantri(token, sid, startDateStr, endDateStr);
  let text = `Assalamu'alaikum,\n\n📋 *LAPORAN MUTABAAH TPQ BANI SALEH*\nPeriode: ${report.periode.start} s/d ${report.periode.end}\n\n👤 *${report.student.name}*\n🎓 Kelas: ${report.student.kelas || '-'}\n\n📊 *Kehadiran*\n✅ Hadir: ${report.hadir}\n🤒 Sakit: ${report.sakit}\n📝 Izin: ${report.izin}\n❌ Alfa: ${report.alfa}\n\n🎯 Total poin periode: ${report.totalPoinBulan}\n\n📖 *Catatan pembelajaran periode ini*\n`;
  if (!report.setoranPeriode.length) text += '- Belum ada catatan setoran.\n';
  else {
    report.setoranPeriode.slice(0, 20).forEach(item => text += `• ${item.tanggal}: ${item.tipe} (${item.subTipe}) ${item.detail} — ${item.status}${item.catatan ? ' · ' + item.catatan : ''}\n`);
    if (report.setoranPeriode.length > 20) text += `\nMenampilkan 20 dari ${report.setoranPeriode.length} catatan pada periode ini. Rapor lengkap tersedia di aplikasi.\n`;
  }
  text += '\nTerima kasih. 🙏\n— TPQ Bani Saleh';
  return { text, student: report.student };
}

function validateIqraPlacement_(program, jenisIqra, jilidIqra, halamanIqra) {
  const programText = safeStr(program).trim();
  const bookType = safeStr(jenisIqra).trim();
  const level = safeStr(jilidIqra).trim();
  const page = safeStr(halamanIqra).trim();
  if (bookType && !['Iqra Hitam', 'Iqra Hijau'].includes(bookType)) throw new Error('Jenis buku Iqra harus Iqra Hitam atau Iqra Hijau.');
  if (level && !/^[1-6]$/.test(level)) throw new Error('Jilid Iqra harus antara 1 sampai 6.');
  if (page && !/^[1-9]\d*$/.test(page)) throw new Error('Halaman Iqra harus berupa angka lebih dari 0.');
  if (page && !level) throw new Error('Pilih jilid Iqra sebelum mengisi halaman.');
  if ((bookType || level || page) && !/iqra/i.test(programText)) throw new Error('Penempatan Iqra hanya dapat diisi bila Program santri adalah Iqra.');
}
function normalizeStudentProgram_(value) {
  const program=safeStr(value).trim().toLocaleLowerCase('id');
  if(!program) throw new Error('Pilih program belajar santri.');
  if(program.includes('iqra')) return 'Iqra';
  if(program.includes('tahsin')) return 'Tahsin';
  if(program.includes('tahfidz')||program.includes('tahfiz')) return 'Tahfidz';
  if(program.includes('quran')||program.includes("qur'an")) return 'Al-Quran';
  return 'Lainnya';
}

function addSantri(token, p, requestId) {
  verifySession(token, 'admin');
  if (!p || !safeStr(p.name).trim() || !safeStr(p.kelas).trim()) throw new Error('Nama dan kelas santri wajib diisi.');
  return withLock(() => {
    const sheet = getSheetOrThrow('SANTRI');
    const cols = santriColumns();
    const program = normalizeStudentProgram_(p.program);
    const jenisIqra = safeStr(p.jenisIqra).trim();
    const jilidIqra = safeStr(p.jilidIqra).trim();
    const halamanIqra = safeStr(p.halamanIqra).trim();
    validateIqraPlacement_(program, jenisIqra, jilidIqra, halamanIqra);
    const transactionPayload = {
      name: safeStr(p.name).trim(), kelas: safeStr(p.kelas).trim(),
      badge: safeStr(p.badge) || 'Berkembang', pin: safeStr(p.pin).trim(),
      program, jenisIqra, jilidIqra, halamanIqra,
      jenisKelamin: safeStr(p.jenisKelamin).trim(),
      tanggalLahir: safeStr(p.tanggalLahir).trim(),
      namaWali: safeStr(p.namaWali).trim(),
      whatsappWali: safeStr(p.whatsappWali).trim()
    };
    const transaction = beginIdempotentAction('santri_add', requestId, transactionPayload);
    if (transaction.cacheHit) return transaction.result;
    const id = getNextId(sheet);
    const pin = transactionPayload.pin || generateRandomPin();
    const salt = Utilities.getUuid();
    const storedPin = 'sha256p$' + salt + '$' + secretHash(pin, salt);
    const row = new Array(sheet.getLastColumn()).fill('');
    row[0] = id; row[1] = safeStr(p.name).trim(); row[2] = 0; row[3] = safeStr(p.badge) || 'Berkembang'; row[4] = storedPin; row[5] = safeStr(p.kelas).trim();
    row[cols.status - 1] = 'Aktif'; row[cols.masuk - 1] = formatDateKey(new Date());
    row[cols.program - 1] = program;
    row[cols.iqraType - 1] = jenisIqra;
    row[cols.iqraLevel - 1] = jilidIqra;
    row[cols.iqraPage - 1] = halamanIqra;
    row[cols.gender - 1] = safeStr(p.jenisKelamin).trim();
    row[cols.birthDate - 1] = safeStr(p.tanggalLahir).trim();
    row[cols.guardianName - 1] = safeStr(p.namaWali).trim();
    row[cols.guardianPhone - 1] = safeStr(p.whatsappWali).trim();
    markIdempotentActionPending(transaction);
    sheet.appendRow(row);
    invalidateCache();
    const result = { success: true, id, pin };
    completeIdempotentAction(transaction, { success: true, id });
    return result;
  });
}
function writeRowUpdates_(sheet, rowNumber, updates, existingRow, existingFormulas) {
  const columns = Object.keys(updates).map(Number).filter(column => Number.isInteger(column) && column > 0).sort((a,b) => a-b);
  if (!columns.length) return 0;
  const startColumn = columns[0];
  const endColumn = columns[columns.length - 1];
  const values = Array.from({length:endColumn-startColumn+1}, (_,offset) => {
    const sourceIndex = startColumn + offset - 1;
    const formula = Array.isArray(existingFormulas) ? safeStr(existingFormulas[sourceIndex]).trim() : '';
    if (formula) return formula;
    const existing = Array.isArray(existingRow) ? existingRow[sourceIndex] : '';
    return existing === undefined ? '' : existing;
  });
  columns.forEach(column => { values[column-startColumn] = updates[column]; });
  sheet.getRange(rowNumber, startColumn, 1, values.length).setValues([values]);
  return 1;
}

function updateSantri(token, id, p) {
  verifySession(token, 'admin');
  const payload = p && typeof p === 'object' ? p : {};
  return withLock(() => {
    const sheet = getSheetOrThrow('SANTRI');
    const cols = santriColumns();
    const studentRow = readStudentRowById_(sheet, id, true);
    if (!studentRow) throw new Error('Santri tidak ditemukan.');
    const data = studentRow.values;
    const formulas = studentRow.formulas;
    const nextProgram = payload.program !== undefined ? normalizeStudentProgram_(payload.program) : safeStr(data[cols.program - 1]);
    const nextBook = payload.jenisIqra !== undefined ? safeStr(payload.jenisIqra).trim() : safeStr(data[cols.iqraType - 1]);
    const nextLevel = payload.jilidIqra !== undefined ? safeStr(payload.jilidIqra).trim() : safeStr(data[cols.iqraLevel - 1]);
    const nextPage = payload.halamanIqra !== undefined ? safeStr(payload.halamanIqra).trim() : safeStr(data[cols.iqraPage - 1]);
    const birthDate = payload.tanggalLahir !== undefined ? safeStr(payload.tanggalLahir).trim() : null;

    // Validate the complete payload before making the first spreadsheet write.
    validateIqraPlacement_(nextProgram, nextBook, nextLevel, nextPage);
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) throw new Error('Tanggal lahir tidak valid.');

    const updates = {};
    if (payload.name !== undefined) updates[2] = safeStr(payload.name).trim();
    if (payload.badge !== undefined) updates[4] = payload.badge;
    if (payload.pin !== undefined && safeStr(payload.pin).trim()) {
      const salt = Utilities.getUuid();
      updates[5] = 'sha256p$' + salt + '$' + secretHash(payload.pin, salt);
    }
    if (payload.kelas !== undefined) updates[6] = safeStr(payload.kelas).trim();
    if (payload.program !== undefined) updates[cols.program] = nextProgram;
    if (payload.jenisIqra !== undefined) updates[cols.iqraType] = nextBook;
    if (payload.jilidIqra !== undefined) updates[cols.iqraLevel] = nextLevel;
    if (payload.halamanIqra !== undefined) updates[cols.iqraPage] = nextPage;
    if (payload.jenisKelamin !== undefined) updates[cols.gender] = safeStr(payload.jenisKelamin).trim();
    if (payload.tanggalLahir !== undefined) updates[cols.birthDate] = birthDate;
    if (payload.namaWali !== undefined) updates[cols.guardianName] = safeStr(payload.namaWali).trim();
    if (payload.whatsappWali !== undefined) updates[cols.guardianPhone] = safeStr(payload.whatsappWali).trim();

    writeRowUpdates_(sheet, studentRow.rowNumber, updates, data, formulas);
    invalidateCache();
    return { success: true, updatedFields: Object.keys(updates).length };
  });
}

function deleteSantri(token, id) {
  verifySession(token, 'admin');
  throw new Error('Penghapusan permanen dinonaktifkan. Gunakan archiveSantri agar riwayat belajar tetap tersimpan.');
}
function archiveSantri(token, id, alasan, tanggal) {
  verifySession(token, 'admin');
  return withLock(() => {
    const sheet = getSheetOrThrow('SANTRI');
    const cols = santriColumns();
    const studentRow = readStudentRowById_(sheet, id, true);
    if (!studentRow) throw new Error('Santri tidak ditemukan.');
    const effective = safeStr(tanggal).trim() || formatDateKey(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(effective)) throw new Error('Tanggal nonaktif tidak valid.');
    writeRowUpdates_(sheet, studentRow.rowNumber, {
      [cols.status]: 'Nonaktif',
      [cols.nonaktif]: effective,
      [cols.alasan]: safeStr(alasan)
    }, studentRow.values, studentRow.formulas);
    invalidateCache();
    return { success: true, id: safeInt(id), tanggalNonaktif: effective };
  });
}

function restoreSantri(token, id) {
  verifySession(token, 'admin');
  return withLock(() => {
    const sheet = getSheetOrThrow('SANTRI');
    const cols = santriColumns();
    const studentRow = readStudentRowById_(sheet, id, true);
    if (!studentRow) throw new Error('Santri tidak ditemukan.');
    writeRowUpdates_(sheet, studentRow.rowNumber, {
      [cols.status]: 'Aktif',
      [cols.nonaktif]: '',
      [cols.alasan]: ''
    }, studentRow.values, studentRow.formulas);
    invalidateCache();
    return { success: true, id: safeInt(id) };
  });
}

function getSantriArchive(token) {
  verifySession(token, 'admin');
  const sheet = getSheetOrThrow('SANTRI');
  const cols = santriColumns();
  const data = sheet.getDataRange().getValues();
  const result = [];
  for (let i = 1; i < data.length; i++) {
    if (safeStr(data[i][cols.status - 1]).trim().toLowerCase() !== 'nonaktif') continue;
    result.push({ id: safeInt(data[i][0]), name: safeStr(data[i][1]), kelas: safeStr(data[i][5]), program: safeStr(data[i][cols.program - 1]), jenisIqra: safeStr(data[i][cols.iqraType - 1]), jilidIqra: safeStr(data[i][cols.iqraLevel - 1]), halamanIqra: safeStr(data[i][cols.iqraPage - 1]), tanggalMasuk: sessionDateKey(data[i][cols.masuk - 1], ''), tanggalNonaktif: sessionDateKey(data[i][cols.nonaktif - 1], ''), alasan: safeStr(data[i][cols.alasan - 1]) });
  }
  return result;
}

function revokeUserSessions(username) {
  const target = safeStr(username).trim().toLowerCase();
  if (!target) return;
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  Object.keys(all).forEach(key => {
    if (!key.startsWith('sess_')) return;
    try {
      const record = JSON.parse(all[key]);
      const current = safeStr(record && record.data && record.data.username).trim().toLowerCase();
      if (current && current === target) props.deleteProperty(key);
    } catch (e) { props.deleteProperty(key); }
  });
}

function getUsers(token) {
  verifySession(token, 'admin');
  ensureAppSchema();
  const data = getSheetOrThrow('USERS').getDataRange().getValues();
  const headers = data[0].map(safeStr);
  const roleIndex = headers.indexOf('Role');
  const classIndex = headers.indexOf('Kelas');
  return data.slice(1).filter(row => safeStr(row[0]).trim()).map(row => ({
    username: safeStr(row[0]),
    name: safeStr(row[2]),
    role: roleIndex >= 0 ? safeStr(row[roleIndex]).toLowerCase() || 'admin' : 'admin',
    kelas: classIndex >= 0 ? safeStr(row[classIndex]) : ''
  }));
}
function addUser(token, payload, requestId) {
  verifySession(token, 'admin');
  ensureAppSchema();
  const username = safeStr(payload && payload.username).trim();
  const password = safeStr(payload && payload.password);
  const name = safeStr(payload && payload.name).trim();
  const role = safeStr(payload && payload.role).trim().toLowerCase();
  const kelas = safeStr(payload && payload.kelas).trim();
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) throw new Error('Username harus 3–40 karakter tanpa spasi.');
  if (password.length < 8) throw new Error('Password minimal 8 karakter.');
  if (!name || (role !== 'admin' && role !== 'guru')) throw new Error('Nama dan peran akun harus diisi.');
  if (role === 'guru' && !kelas) throw new Error('Pilih minimal satu kelas untuk akun guru.');
  return withLock(() => {
    const transactionPayload = { username, password, name, role, kelas };
    const transaction = beginIdempotentAction('user_add', requestId, transactionPayload);
    if (transaction.cacheHit) return transaction.result;
    const sheet = getSheetOrThrow('USERS');
    const data = sheet.getDataRange().getValues();
    if (data.slice(1).some(row => safeStr(row[0]).toLowerCase() === username.toLowerCase())) throw new Error('Username sudah digunakan.');
    const salt = Utilities.getUuid();
    const row = new Array(sheet.getLastColumn()).fill('');
    const headers = data[0].map(safeStr);
    row[headers.indexOf('Username')] = username;
    row[headers.indexOf('Password')] = 'sha256p$' + salt + '$' + secretHash(password, salt);
    row[headers.indexOf('Nama')] = name;
    row[headers.indexOf('Role')] = role;
    row[headers.indexOf('Kelas')] = kelas;
    markIdempotentActionPending(transaction);
    sheet.appendRow(row);
    const result = { success: true, username };
    completeIdempotentAction(transaction, result);
    return result;
  });
}
function updateUser(token, username, payload) {
  const session = verifySession(token, 'admin');
  const input = payload && typeof payload === 'object' ? payload : {};
  ensureAppSchema();
  return withLock(() => {
    const sheet = getSheetOrThrow('USERS');
    const dataRange = sheet.getDataRange();
    const data = dataRange.getValues();
    const formulas = dataRange.getFormulas();
    const headers = data[0].map(safeStr);
    const roleCol = headers.indexOf('Role') + 1;
    const classCol = headers.indexOf('Kelas') + 1;
    if (!roleCol || !classCol) throw new Error('Kolom peran dan kelas akun belum tersedia.');

    for (let i = 1; i < data.length; i++) {
      if (safeStr(data[i][0]).toLowerCase() !== safeStr(username).toLowerCase()) continue;
      const nextRole = safeStr(input.role).trim().toLowerCase() || safeStr(data[i][roleCol - 1]).toLowerCase() || 'admin';
      const nextClass = input.kelas !== undefined ? safeStr(input.kelas).trim() : safeStr(data[i][classCol - 1]);
      const password = safeStr(input.password);
      const nextName = safeStr(input.name).trim();

      if (nextRole !== 'admin' && nextRole !== 'guru') throw new Error('Peran akun tidak valid.');
      if (nextRole === 'guru' && !nextClass) throw new Error('Akun guru harus memiliki kelas tugas.');
      if (safeStr(session.data.username).toLowerCase() === safeStr(username).toLowerCase() && nextRole !== 'admin') throw new Error('Akun admin yang sedang digunakan tidak dapat diubah menjadi guru.');
      if (password && password.length < 8) throw new Error('Password minimal 8 karakter.');

      // All validations pass. Group adjacent cell changes into a small number of writes.
      const updates = {};
      if (nextName) updates[3] = nextName;
      updates[roleCol] = nextRole;
      updates[classCol] = nextClass;
      if (password) {
        const salt = Utilities.getUuid();
        updates[2] = 'sha256p$' + salt + '$' + secretHash(password, salt);
      }
      writeRowUpdates_(sheet, i + 1, updates, data[i], formulas[i]);
      revokeUserSessions(username);
      return { success: true, sessionsRevoked: true, updatedFields: Object.keys(updates).length };
    }
    throw new Error('Akun tidak ditemukan.');
  });
}

function deleteUser(token, username) {
  const session = verifySession(token, 'admin');
  if (safeStr(session.data.username).toLowerCase() === safeStr(username).toLowerCase()) throw new Error('Akun yang sedang digunakan tidak dapat dihapus.');
  return withLock(() => {
    const sheet = getSheetOrThrow('USERS');
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(safeStr);
    const roleIndex = headers.indexOf('Role');
    const adminCount = data.slice(1).filter(row => (roleIndex >= 0 ? safeStr(row[roleIndex]).toLowerCase() || 'admin' : 'admin') === 'admin').length;
    for (let i = 1; i < data.length; i++) {
      if (safeStr(data[i][0]).toLowerCase() !== safeStr(username).toLowerCase()) continue;
      const role = roleIndex >= 0 ? safeStr(data[i][roleIndex]).toLowerCase() || 'admin' : 'admin';
      if (role === 'admin' && adminCount <= 1) throw new Error('Admin terakhir tidak dapat dihapus.');
      sheet.deleteRow(i + 1);
      revokeUserSessions(username);
      return { success: true, sessionsRevoked: true };
    }
    throw new Error('Akun tidak ditemukan.');
  });
}

function addAturan(token, p) { verifySession(token, 'admin'); return withLock(()=>{ const s=getSheetOrThrow('ATURAN_POIN'); const id=getNextId(s); s.appendRow([id,p.name,parseInt(p.points,10),(parseInt(p.points,10)>=0?'positive':'negative'),!!p.isMultiplier]); invalidateCache(); return {success:true}; }); }
function deleteAturan(token, id) { verifySession(token, 'admin'); return withLock(()=>{ const s=getSheetOrThrow('ATURAN_POIN'), d=s.getDataRange().getValues(); for(let i=1; i<d.length; i++){ if(parseInt(d[i][0],10)===parseInt(id,10)){ s.deleteRow(i+1); invalidateCache(); return {success:true}; } } throw new Error('Not found'); }); }
function getLogPoin(token, limit) {
  const session = verifySession(token);
  const targetId = session.role === 'santri' ? safeInt(session.data.id) : 0;
  const allowedStudents = session.role === 'admin' || session.role === 'santri' ? null : getInitialData(token).students.reduce((map, student) => { map[student.id] = true; return map; }, {});
  const pointSheet = getSheetOrThrow('LOG_POIN');
  const pointLastRow = pointSheet.getLastRow();
  const result = [];
  const max = Math.min(Math.max(safeInt(limit, 50), 1), 500);
  const chunkSize = 500;
  let endRow = pointLastRow;

  // Read newest entries first; stop once enough records in the user's scope are found.
  while (endRow >= 2 && result.length < max) {
    const startRow = Math.max(2, endRow - chunkSize + 1);
    const data = pointSheet.getRange(startRow, 1, endRow - startRow + 1, 5).getValues();
    for (let i = data.length - 1; i >= 0; i--) {
      const id = safeInt(data[i][1]);
      if (!data[i][0] || (targetId && id !== targetId) || (allowedStudents && !allowedStudents[id])) continue;
      const stamp = data[i][0];
      result.push({ waktu: stamp instanceof Date ? stamp.toISOString() : safeStr(stamp), studentId: id, studentName: safeStr(data[i][2]), activity: safeStr(data[i][3]), points: safeInt(data[i][4]) });
      if (result.length >= max) break;
    }
    endRow = startRow - 1;
  }
  return result;
}

const API_FUNCTIONS = {
  loginAdmin, loginSantri, logoutUser, getInitialData, getDashboardData, getHomeData,
  saveAttendance, getAttendanceByDate, getRekapKehadiran, getCalendarData,
  savePointsMulti, saveCustomPoints, savePointsBatch, saveSetoranMassal, saveSetoranBatch,
  getSetoranHistory, getRekapSetoran, getRaporSantri, getStudentProgress, generateRaporText,
  addSantri, updateSantri, archiveSantri, restoreSantri, getSantriArchive, getUsers, addUser, updateUser, deleteUser, addAturan, deleteAturan,
  getLogPoin, saveAttendanceGuru, getAttendanceGuru
};
function getIdempotentRecoveryForRequest_(functionName, args) {
  const map = {
    savePointsMulti: { action: 'points_multi', requestIdIndex: 3 },
    saveCustomPoints: { action: 'points_custom', requestIdIndex: 4 },
    savePointsBatch: { action: 'points_batch', requestIdIndex: 2 },
    saveSetoranMassal: { action: 'setoran_massal', requestIdIndex: 2 },
    saveSetoranBatch: { action: 'setoran_batch', requestIdIndex: 2 },
    addSantri: { action: 'santri_add', requestIdIndex: 2, adminOnly: true },
    addUser: { action: 'user_add', requestIdIndex: 2, adminOnly: true }
  };
  const config = map[safeStr(functionName)];
  if (!config || !Array.isArray(args)) return null;
  // Never expose a cached result unless the original operation's role is still authorized.
  if (config.adminOnly) verifySession(args[0], 'admin');
  else verifyStaffSession(args[0]);

  const requestId = safeStr(args[config.requestIdIndex]).trim();
  if (!requestId) return null;

  // Rebuild precisely the payload used by beginIdempotentAction(). A request ID alone
  // is not enough to prove that a previously completed write belongs to this payload.
  let payload;
  try {
    switch (safeStr(functionName)) {
      case 'savePointsMulti':
        payload = { studentIds: args[1], rulesList: args[2] };
        break;
      case 'saveCustomPoints':
        payload = { ids: args[1], points: Number(args[2]), note: safeStr(args[3]) };
        break;
      case 'savePointsBatch':
        payload = args[1];
        break;
      case 'saveSetoranMassal': {
        const data = args[1] && typeof args[1] === 'object' ? args[1] : {};
        const tanggal = safeStr(data.tanggal).trim() || formatDateKey(new Date());
        payload = { ...data, tanggal };
        break;
      }
      case 'saveSetoranBatch':
        payload = { entries: args[1], sessionClass: safeStr(args[3]).trim() };
        break;
      case 'addSantri': {
        const p = args[1] && typeof args[1] === 'object' ? args[1] : {};
        payload = {
          name: safeStr(p.name).trim(), kelas: safeStr(p.kelas).trim(),
          badge: safeStr(p.badge) || 'Berkembang', pin: safeStr(p.pin).trim(),
          program: normalizeStudentProgram_(p.program),
          jenisIqra: safeStr(p.jenisIqra).trim(),
          jilidIqra: safeStr(p.jilidIqra).trim(),
          halamanIqra: safeStr(p.halamanIqra).trim(),
          jenisKelamin: safeStr(p.jenisKelamin).trim(),
          tanggalLahir: safeStr(p.tanggalLahir).trim(),
          namaWali: safeStr(p.namaWali).trim(),
          whatsappWali: safeStr(p.whatsappWali).trim()
        };
        break;
      }
      case 'addUser': {
        const p = args[1] && typeof args[1] === 'object' ? args[1] : {};
        payload = {
          username: safeStr(p.username).trim(),
          password: safeStr(p.password),
          name: safeStr(p.name).trim(),
          role: safeStr(p.role).trim().toLowerCase(),
          kelas: safeStr(p.kelas).trim()
        };
        break;
      }
      default:
        return null;
    }
  } catch (e) {
    return null;
  }
  const fingerprint = makeIdempotencyFingerprint(payload);
  const propertyKey = 'txn_' + config.action + '_' + requestId;
  const stored = PropertiesService.getScriptProperties().getProperty(propertyKey);
  if (!stored) return null;
  let record;
  try { record = JSON.parse(stored); }
  catch (e) { return { state: 'pending', error: 'Catatan transaksi tidak dapat dibaca.' }; }

  // Refuse to recover either pending or completed records for a different request body.
  if (!record || record.fingerprint !== fingerprint) return null;
  if (record.state === 'pending') return { state: 'pending' };
  if (record.state === 'completed' && Object.prototype.hasOwnProperty.call(record, 'result')) {
    return { state: 'completed', result: record.result };
  }
  return null;
}

function doPost(e) {
  let requestBody = null;
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error('Permintaan tidak valid.');
    requestBody = JSON.parse(e.postData.contents);
    if (!requestBody || typeof requestBody.fn !== 'string' || !Array.isArray(requestBody.args)) throw new Error('Format permintaan tidak valid.');
    const fn = API_FUNCTIONS[requestBody.fn];
    if (typeof fn !== 'function') throw new Error('Fungsi tidak tersedia.');
    const result = fn.apply(null, requestBody.args);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, data: result })).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    let recoveryState = null;
    try {
      if (requestBody) recoveryState = getIdempotentRecoveryForRequest_(requestBody.fn, requestBody.args);
    } catch (recoveryError) {}
    if (recoveryState && recoveryState.state === 'completed') {
      return ContentService.createTextOutput(JSON.stringify({ ok: true, data: recoveryState.result, recovered: true })).setMimeType(ContentService.MimeType.JSON);
    }
    if (recoveryState && recoveryState.state === 'pending') {
      return ContentService.createTextOutput(JSON.stringify({
        ok: false, code: 'TRANSACTION_PENDING',
        error: 'Transaksi belum memiliki konfirmasi akhir. Jangan kirim ulang atau ubah datanya dahulu. Periksa riwayat dan minta admin melakukan rekonsiliasi.'
      })).setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput(JSON.stringify({
      ok: false, code: 'SERVER_ERROR',
      error: error && error.message ? error.message : 'Terjadi kesalahan server.'
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
function doOptions(e) { return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT); }