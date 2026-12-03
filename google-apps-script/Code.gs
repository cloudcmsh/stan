/**
 * 高三戊 明佑行蹤紀錄 - Google Apps Script 後端 API
 *
 * 使用方式：
 * 1. 開啟一個新的 Google 試算表（Google Sheets）。
 * 2. 點選上方選單「擴充功能」→「Apps Script」。
 * 3. 將此檔案所有內容複製貼上，取代原本的 Code.gs 內容並存檔。
 * 4. 點選右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」。
 *    - 執行身分：我
 *    - 誰可以存取：所有人（或您學校的網域內所有人）
 * 5. 點選「部署」，完成授權後複製「網頁應用程式網址」，貼到網頁的設定中（或 config.js）即可！
 */

const SHEET_SUMMARY = '每日行蹤總表';
const SHEET_LOG = '異動日誌';
const SHEET_DATA = '_系統資料';

const PERIOD_IDS = [
  'morning_self',
  'p1',
  'p2',
  'p3',
  'p4',
  'lunch',
  'p5',
  'p6',
  'p7',
  'p8',
];

const PERIOD_LABEL_TO_ID = {
  自主時間: 'morning_self',
  第一節: 'p1',
  第二節: 'p2',
  第三節: 'p3',
  第四節: 'p4',
  午休: 'lunch',
  第五節: 'p5',
  第六節: 'p6',
  第七節: 'p7',
  第八節: 'p8',
};

const SUMMARY_HEADERS = [
  '日期',
  '星期',
  '出缺席狀態',
  '狀態備註',
  '自主時間\n(07:30-08:00)',
  '第一節\n(08:10-09:00)',
  '第二節\n(09:10-10:00)',
  '第三節\n(10:10-11:00)',
  '第四節\n(11:10-12:00)',
  '午休\n(12:35-13:05)',
  '第五節\n(13:10-14:00)',
  '第六節\n(14:10-15:00)',
  '第七節\n(15:10-16:00)',
  '第八節\n(16:10-17:00)',
  '最後更新時間',
];

const LOG_HEADERS = [
  '紀錄時間',
  '日期',
  '星期',
  '動作類型',
  '時段',
  '課程名稱',
  '任課老師',
  '狀態 / 空間',
  '補充說明',
  '登錄人員',
];

const DATA_HEADERS = ['日期', 'JSON資料', '最後更新時間'];

/**
 * 確保三個工作表與標題列皆已建立
 */
function ensureSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. 每日行蹤總表
  let summarySheet = ss.getSheetByName(SHEET_SUMMARY);
  if (!summarySheet) {
    summarySheet = ss.insertSheet(SHEET_SUMMARY);
    summarySheet.appendRow(SUMMARY_HEADERS);
    const headerRange = summarySheet.getRange(1, 1, 1, SUMMARY_HEADERS.length);
    headerRange
      .setBackground('#1e293b')
      .setFontColor('#ffffff')
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle')
      .setWrap(true);
    summarySheet.setFrozenRows(1);
    summarySheet.setRowHeight(1, 38);
    summarySheet.setColumnWidth(1, 110);
    summarySheet.setColumnWidth(2, 55);
    summarySheet.setColumnWidth(3, 95);
    summarySheet.setColumnWidth(4, 150);
    for (let c = 5; c <= 14; c++) {
      summarySheet.setColumnWidth(c, 115);
    }
    summarySheet.setColumnWidth(15, 160);
  }

  // 2. 異動日誌
  let logSheet = ss.getSheetByName(SHEET_LOG);
  if (!logSheet) {
    logSheet = ss.insertSheet(SHEET_LOG);
    logSheet.appendRow(LOG_HEADERS);
    const logHeaderRange = logSheet.getRange(1, 1, 1, LOG_HEADERS.length);
    logHeaderRange
      .setBackground('#334155')
      .setFontColor('#ffffff')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    logSheet.setFrozenRows(1);
    logSheet.setColumnWidth(1, 160);
    logSheet.setColumnWidth(2, 105);
    logSheet.setColumnWidth(3, 55);
    logSheet.setColumnWidth(4, 100);
    logSheet.setColumnWidth(5, 95);
    logSheet.setColumnWidth(6, 140);
    logSheet.setColumnWidth(7, 90);
    logSheet.setColumnWidth(8, 105);
    logSheet.setColumnWidth(9, 180);
    logSheet.setColumnWidth(10, 100);
  }

  // 3. _系統資料 (保存完整 JSON，確保網頁讀取時 100% 還原)
  let dataSheet = ss.getSheetByName(SHEET_DATA);
  if (!dataSheet) {
    dataSheet = ss.insertSheet(SHEET_DATA);
    dataSheet.appendRow(DATA_HEADERS);
    dataSheet.setFrozenRows(1);
  }

  return { summarySheet, logSheet, dataSheet };
}

/**
 * 取得試算表設定的時區（避免與儲存格自動日期轉換時區不一致）
 */
function getSheetTimeZone_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Taipei';
}

/**
 * 格式化時間
 */
function nowString_() {
  return Utilities.formatDate(new Date(), getSheetTimeZone_(), 'yyyy-MM-dd HH:mm:ss');
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * 寫入「異動日誌」一筆紀錄（時間與日期欄強制純文字，避免自動轉日期格式）
 */
function appendLogRow_(logSheet, rowValues) {
  const targetRow = logSheet.getLastRow() + 1;
  logSheet.getRange(targetRow, 1, 1, 2).setNumberFormat('@');
  logSheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
}

/**
 * 將試算表儲存格（Date 物件或各種格式字串）統一標準化為 yyyy-MM-dd
 */
function normalizeDateKey_(val, tz) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz || getSheetTimeZone_(), 'yyyy-MM-dd');
  }
  const s = String(val).trim().replace(/^'/, '');
  const m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (m) {
    const yyyy = m[1];
    const mm = ('0' + m[2]).slice(-2);
    const dd = ('0' + m[3]).slice(-2);
    return yyyy + '-' + mm + '-' + dd;
  }
  return s;
}

/**
 * 依日期查找工作表所有相符列號（相容 Date 物件與純文字日期）
 */
function findRowsByDate_(sheet, dateStr) {
  const tz = getSheetTimeZone_();
  const target = normalizeDateKey_(dateStr, tz);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const matched = [];
  for (let i = 0; i < values.length; i++) {
    if (normalizeDateKey_(values[i][0], tz) === target) {
      matched.push(i + 2);
    }
  }
  return matched;
}

/**
 * 將時間欄位（Date 物件或字串）標準化為 yyyy-MM-dd HH:mm:ss
 */
function normalizeTimestamp_(val, tz) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz || getSheetTimeZone_(), 'yyyy-MM-dd HH:mm:ss');
  }
  return String(val).trim().replace(/^'/, '');
}

/**
 * 讀取某一天的完整資料（若存在多筆同日重複列，將所有列合併，同節次與出缺席狀態皆取最新一筆，
 * 並比對 clearedPeriods 與異動日誌的「清除紀錄」，避免舊重複列讓已清除節次復活）
 */
function loadDayData_(dataSheet, dateStr, logSheet) {
  const tz = getSheetTimeZone_();
  const targetDate = normalizeDateKey_(dateStr, tz);
  const rows = findRowsByDate_(dataSheet, targetDate);
  const merged = {
    date: targetDate,
    attendance: '',
    attendanceNote: '',
    attendanceUpdatedAt: '',
    attendanceUpdatedBy: '',
    periods: {},
    clearedPeriods: {},
    updatedAt: '',
  };

  if (rows.length === 0) {
    return merged;
  }

  // 一次讀取第 2 欄所有 JSON，避免迴圈內重複呼叫 getRange
  const minRow = rows[0];
  const maxRow = rows[rows.length - 1];
  const jsonColValues = dataSheet.getRange(minRow, 2, maxRow - minRow + 1, 1).getValues();

  let latestAttTime = '';

  for (let i = 0; i < rows.length; i++) {
    const rawJson = jsonColValues[rows[i] - minRow][0];
    if (!rawJson) continue;
    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch (err) {
      continue;
    }
    if (!parsed || typeof parsed !== 'object') continue;

    // 合併出缺席狀態：以 attendanceUpdatedAt（或 updatedAt）較新者為準
    if (parsed.attendance) {
      const attTime = String(parsed.attendanceUpdatedAt || parsed.updatedAt || '');
      if (!merged.attendance || attTime >= latestAttTime) {
        merged.attendance = parsed.attendance;
        merged.attendanceNote = parsed.attendanceNote || '';
        merged.attendanceUpdatedAt = parsed.attendanceUpdatedAt || parsed.updatedAt || '';
        merged.attendanceUpdatedBy = parsed.attendanceUpdatedBy || '';
        latestAttTime = attTime;
      }
    }

    // 合併各節次行蹤：同一節次取 updatedAt 較新者
    if (parsed.periods && typeof parsed.periods === 'object') {
      const pids = Object.keys(parsed.periods);
      for (let j = 0; j < pids.length; j++) {
        const pid = pids[j];
        const rec = parsed.periods[pid];
        if (!rec || !rec.location) continue;
        const existing = merged.periods[pid];
        const recTime = String(rec.updatedAt || parsed.updatedAt || '');
        const existingTime = existing ? String(existing.updatedAt || '') : '';
        if (!existing || recTime >= existingTime) {
          merged.periods[pid] = rec;
        }
      }
    }

    // 合併已清除紀錄的時間戳記
    if (parsed.clearedPeriods && typeof parsed.clearedPeriods === 'object') {
      const cpids = Object.keys(parsed.clearedPeriods);
      for (let j = 0; j < cpids.length; j++) {
        const pid = cpids[j];
        const cTime = String(parsed.clearedPeriods[pid] || '');
        if (cTime && (!merged.clearedPeriods[pid] || cTime >= merged.clearedPeriods[pid])) {
          merged.clearedPeriods[pid] = cTime;
        }
      }
    }

    const rowUpdatedAt = String(parsed.updatedAt || '');
    if (rowUpdatedAt >= merged.updatedAt) {
      merged.updatedAt = rowUpdatedAt;
    }
  }

  // 若存在舊版留下的多筆同日重複列，補查「異動日誌」中的「清除紀錄」避免已清除節次復活
  if (rows.length > 1 && logSheet) {
    const logLastRow = logSheet.getLastRow();
    if (logLastRow >= 2) {
      const logValues = logSheet.getRange(2, 1, logLastRow - 1, 5).getValues();
      for (let i = 0; i < logValues.length; i++) {
        const logDate = normalizeDateKey_(logValues[i][1], tz);
        const logAction = String(logValues[i][3] || '').trim();
        if (logDate === targetDate && logAction === '清除紀錄') {
          const periodLabel = String(logValues[i][4] || '').trim();
          const pid = PERIOD_LABEL_TO_ID[periodLabel] || periodLabel;
          const clearTime = normalizeTimestamp_(logValues[i][0], tz);
          if (pid && clearTime && (!merged.clearedPeriods[pid] || clearTime >= merged.clearedPeriods[pid])) {
            merged.clearedPeriods[pid] = clearTime;
          }
        }
      }
    }
  }

  // 若某節次的最後清除時間 >= 該節次的最後登錄時間，則維持已清除狀態
  const mergedPids = Object.keys(merged.periods);
  for (let i = 0; i < mergedPids.length; i++) {
    const pid = mergedPids[i];
    const clearTime = merged.clearedPeriods[pid];
    if (clearTime) {
      const recTime = String((merged.periods[pid] && merged.periods[pid].updatedAt) || '');
      if (clearTime >= recTime) {
        delete merged.periods[pid];
      }
    }
  }

  return merged;
}

/**
 * 寫入 _系統資料 與 每日行蹤總表（日期欄強制純文字，並自動合併清理同日重複列）
 */
function saveDayData_(sheets, dayData, weekdayLabel) {
  const { summarySheet, dataSheet } = sheets;
  const now = nowString_();
  const dateKey = normalizeDateKey_(dayData.date);
  dayData.date = dateKey;
  dayData.updatedAt = now;

  // 1. 寫入 _系統資料
  const dataRows = findRowsByDate_(dataSheet, dateKey);
  const serialized = JSON.stringify(dayData);
  let targetDataRow;
  if (dataRows.length === 0) {
    targetDataRow = dataSheet.getLastRow() + 1;
  } else {
    targetDataRow = dataRows[0];
    // 清理過去產生的同日重複列（由下往上刪）
    for (let i = dataRows.length - 1; i >= 1; i--) {
      dataSheet.deleteRow(dataRows[i]);
    }
  }
  dataSheet.getRange(targetDataRow, 1).setNumberFormat('@');
  dataSheet.getRange(targetDataRow, 1, 1, 3).setValues([[dateKey, serialized, now]]);

  // 2. 更新 每日行蹤總表
  const attendanceDisplay =
    dayData.attendance === 'present'
      ? '到校'
      : dayData.attendance === 'leave'
      ? '請假'
      : '未登錄';

  const periodCells = PERIOD_IDS.map(function (pid) {
    const rec = dayData.periods && dayData.periods[pid];
    if (!rec || !rec.location) return '';
    if (rec.location === '其他' && rec.note) {
      return '其他（' + rec.note + '）';
    }
    return rec.location;
  });

  const summaryRowValues = [
    dateKey,
    weekdayLabel || '',
    attendanceDisplay,
    dayData.attendanceNote || '',
  ]
    .concat(periodCells)
    .concat([now]);

  const summaryRows = findRowsByDate_(summarySheet, dateKey);
  let targetRow;
  if (summaryRows.length === 0) {
    targetRow = summarySheet.getLastRow() + 1;
  } else {
    targetRow = summaryRows[0];
    // 清理過去產生的同日重複列（由下往上刪）
    for (let i = summaryRows.length - 1; i >= 1; i--) {
      summarySheet.deleteRow(summaryRows[i]);
    }
  }
  summarySheet.getRange(targetRow, 1).setNumberFormat('@');
  summarySheet
    .getRange(targetRow, 1, 1, summaryRowValues.length)
    .setValues([summaryRowValues]);

  // 簡單色彩標示出缺席欄
  const statusCell = summarySheet.getRange(targetRow, 3);
  if (dayData.attendance === 'present') {
    statusCell.setBackground('#dcfce7').setFontColor('#166534').setFontWeight('bold');
  } else if (dayData.attendance === 'leave') {
    statusCell.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold');
  } else {
    statusCell.setBackground('#f1f5f9').setFontColor('#475569').setFontWeight('normal');
  }
  summarySheet.getRange(targetRow, 1, 1, summaryRowValues.length).setHorizontalAlignment('center');
  summarySheet.getRange(targetRow, 4).setHorizontalAlignment('left');
}

/**
 * GET API:
 * - ?action=ping
 * - ?action=getDay&date=2026-12-03
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'ping';

    if (action === 'ping') {
      ensureSheets_();
      return jsonResponse_({
        ok: true,
        message: 'Google Sheet API 連線正常',
        timestamp: nowString_(),
      });
    }

    if (action === 'getDay') {
      const dateStr = params.date;
      if (!dateStr) {
        return jsonResponse_({ ok: false, error: '缺少 date 參數' });
      }
      const sheets = ensureSheets_();
      const dayData = loadDayData_(sheets.dataSheet, dateStr, sheets.logSheet);
      return jsonResponse_({ ok: true, data: dayData });
    }

    return jsonResponse_({ ok: false, error: '未知的 action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

/**
 * POST API (使用 text/plain 傳送 JSON 以避免 CORS preflight):
 * - action: "setAttendance" -> { date, weekday, attendance: "present"|"leave", note, recorder }
 * - action: "setPeriod" -> { date, weekday, periodId, periodLabel, course, teacher, location, note, recorder }
 * - action: "clearPeriod" -> { date, weekday, periodId, periodLabel, course, teacher, recorder }
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    const action = body.action;
    const dateStr = body.date;

    if (!dateStr) {
      return jsonResponse_({ ok: false, error: '缺少 date 欄位' });
    }

    const sheets = ensureSheets_();
    const dayData = loadDayData_(sheets.dataSheet, dateStr, sheets.logSheet);
    const now = nowString_();
    const weekdayLabel = body.weekday || '';
    const recorder = String(body.recorder || '').trim();

    if (action === 'setAttendance') {
      // 更動到校或請假狀態，既有節次紀錄完整保留不刪除！
      const nextStatus = body.attendance; // 'present' | 'leave'
      if (nextStatus !== 'present' && nextStatus !== 'leave') {
        return jsonResponse_({ ok: false, error: '無效的出缺席狀態' });
      }

      const nextNote = body.note !== undefined ? String(body.note) : dayData.attendanceNote || '';
      // 伺服器端去重：若出缺席狀態與備註皆與目前完全相同，不重複寫入異動日誌
      if (dayData.attendance === nextStatus && (dayData.attendanceNote || '') === nextNote) {
        return jsonResponse_({ ok: true, unchanged: true, data: dayData });
      }

      dayData.attendance = nextStatus;
      dayData.attendanceNote = nextNote;
      dayData.attendanceUpdatedAt = now;
      dayData.attendanceUpdatedBy = recorder;

      saveDayData_(sheets, dayData, weekdayLabel);

      appendLogRow_(sheets.logSheet, [
        now,
        dayData.date,
        weekdayLabel,
        '出缺席變更',
        '全日狀態',
        '—',
        '—',
        nextStatus === 'present' ? '到校' : '請假',
        dayData.attendanceNote || '',
        recorder,
      ]);

      return jsonResponse_({ ok: true, data: dayData });
    }

    if (action === 'setPeriod') {
      // 伺服器端也強制驗證：若為請假狀態，禁止登錄或修改節次行蹤
      if (dayData.attendance === 'leave') {
        return jsonResponse_({
          ok: false,
          error: '目前為請假狀態，無法登錄行蹤。若需登錄請先切換為「到校」。',
          data: dayData,
        });
      }

      const periodId = body.periodId;
      if (!periodId) {
        return jsonResponse_({ ok: false, error: '缺少 periodId' });
      }

      const nextLocation = body.location || '';
      const nextNote = body.note || '';
      dayData.periods = dayData.periods || {};
      const existingRec = dayData.periods[periodId];

      // 伺服器端去重：若該節次空間與說明已完全相同（且出缺席狀態已設定），不重複寫入異動日誌
      if (
        dayData.attendance &&
        existingRec &&
        existingRec.location === nextLocation &&
        (existingRec.note || '') === nextNote
      ) {
        return jsonResponse_({ ok: true, unchanged: true, data: dayData });
      }

      // 若尚未設定出缺席狀態，登錄行蹤時自動設為到校
      if (!dayData.attendance) {
        dayData.attendance = 'present';
        dayData.attendanceUpdatedAt = now;
        dayData.attendanceUpdatedBy = recorder;
      }

      dayData.periods[periodId] = {
        location: nextLocation,
        note: nextNote,
        course: body.course || '',
        teacher: body.teacher || '',
        updatedAt: now,
        updatedBy: recorder,
      };
      if (dayData.clearedPeriods && dayData.clearedPeriods[periodId]) {
        delete dayData.clearedPeriods[periodId];
      }

      saveDayData_(sheets, dayData, weekdayLabel);

      appendLogRow_(sheets.logSheet, [
        now,
        dayData.date,
        weekdayLabel,
        '行蹤登錄',
        body.periodLabel || periodId,
        body.course || '',
        body.teacher || '',
        body.location || '',
        body.note || '',
        recorder,
      ]);

      return jsonResponse_({ ok: true, data: dayData });
    }

    if (action === 'clearPeriod') {
      if (dayData.attendance === 'leave') {
        return jsonResponse_({
          ok: false,
          error: '目前為請假狀態，已鎖定既有紀錄，無法清除或修改。',
          data: dayData,
        });
      }

      const periodId = body.periodId;
      if (!dayData.periods || !dayData.periods[periodId]) {
        return jsonResponse_({ ok: true, unchanged: true, data: dayData });
      }
      delete dayData.periods[periodId];
      dayData.clearedPeriods = dayData.clearedPeriods || {};
      dayData.clearedPeriods[periodId] = now;

      saveDayData_(sheets, dayData, weekdayLabel);

      appendLogRow_(sheets.logSheet, [
        now,
        dayData.date,
        weekdayLabel,
        '清除紀錄',
        body.periodLabel || periodId,
        body.course || '',
        body.teacher || '',
        '（已清除）',
        '',
        recorder,
      ]);

      return jsonResponse_({ ok: true, data: dayData });
    }

    return jsonResponse_({ ok: false, error: '未知的 action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {}
  }
}
