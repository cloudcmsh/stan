(() => {
  const STORAGE_KEY_API = 'mingyou_api_url';
  const STORAGE_KEY_RECORDER = 'mingyou_recorder_name';
  const STORAGE_KEY_LOCAL_DB = 'mingyou_local_records_v1';

  const OTHER_PRESETS = ['圖書館', '學務處', '教官室', '洗手間', '家長接回', '校外'];

  const state = {
    selectedDate: getTodayDateString(),
    dayData: createEmptyDay(getTodayDateString()),
    openOtherPeriodId: null,
    isSyncing: false,
    loadRequestSeq: 0,
  };

  // DOM 元素
  const el = {
    liveClockText: document.getElementById('liveClockText'),
    connStatusBtn: document.getElementById('connStatusBtn'),
    connStatusLabel: document.getElementById('connStatusLabel'),
    openTimetableBtn: document.getElementById('openTimetableBtn'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    prevDayBtn: document.getElementById('prevDayBtn'),
    nextDayBtn: document.getElementById('nextDayBtn'),
    todayBtn: document.getElementById('todayBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    dateInput: document.getElementById('dateInput'),
    weekdayPill: document.getElementById('weekdayPill'),
    btnPresent: document.getElementById('btnPresent'),
    btnLeave: document.getElementById('btnLeave'),
    latestStatusValue: document.getElementById('latestStatusValue'),
    recordedCountValue: document.getElementById('recordedCountValue'),
    attMetaChip: document.getElementById('attMetaChip'),
    attMetaValue: document.getElementById('attMetaValue'),
    attendanceNoteInput: document.getElementById('attendanceNoteInput'),
    saveAttNoteBtn: document.getElementById('saveAttNoteBtn'),
    leaveBanner: document.getElementById('leaveBanner'),
    weekendBanner: document.getElementById('weekendBanner'),
    loadingBar: document.getElementById('loadingBar'),
    loadingText: document.getElementById('loadingText'),
    scheduleContainer: document.getElementById('scheduleContainer'),
    settingsModal: document.getElementById('settingsModal'),
    timetableModal: document.getElementById('timetableModal'),
    timetableGrid: document.getElementById('timetableGrid'),
    apiUrlInput: document.getElementById('apiUrlInput'),
    recorderNameInput: document.getElementById('recorderNameInput'),
    testConnBtn: document.getElementById('testConnBtn'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
    testConnResult: document.getElementById('testConnResult'),
    toastContainer: document.getElementById('toastContainer'),
  };

  // ===== 工具函式 =====
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getTodayDateString() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function formatNowTime() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
      d.getHours()
    )}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function parseDateLocal(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function shiftDate(dateStr, deltaDays) {
    const d = parseDateLocal(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getWeekday(dateStr) {
    return parseDateLocal(dateStr).getDay(); // 0=日, 1=一 ... 6=六
  }

  function getWeekdayLabel(dateStr) {
    return '週' + WEEKDAY_NAMES[getWeekday(dateStr)];
  }

  function createEmptyDay(dateStr) {
    return {
      date: dateStr,
      attendance: '',
      attendanceNote: '',
      attendanceUpdatedAt: '',
      attendanceUpdatedBy: '',
      periods: {},
      updatedAt: '',
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function shortTime(ts) {
    if (!ts) return '';
    const match = String(ts).match(/(\d{2}:\d{2})/);
    return match ? match[1] : ts;
  }

  function getApiUrl() {
    const saved = localStorage.getItem(STORAGE_KEY_API);
    if (saved !== null) {
      return saved.trim();
    }
    return ((window.APP_CONFIG && window.APP_CONFIG.DEFAULT_API_URL) || '').trim();
  }

  function getRecorderName() {
    return (localStorage.getItem(STORAGE_KEY_RECORDER) || '').trim();
  }

  function isPeriodCurrentNow(period) {
    if (state.selectedDate !== getTodayDateString()) return false;
    const now = new Date();
    const curMin = now.getHours() * 60 + now.getMinutes();
    const [sh, sm] = period.start.split(':').map(Number);
    const [eh, em] = period.end.split(':').map(Number);
    return curMin >= sh * 60 + sm && curMin < eh * 60 + em;
  }

  // ===== Toast =====
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 2800);
  }

  // ===== 資料存取層 (Google Sheet API 或 LocalStorage 測試模式) =====
  function readLocalDb() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_LOCAL_DB) || '{}');
    } catch {
      return {};
    }
  }

  function writeLocalDb(db) {
    localStorage.setItem(STORAGE_KEY_LOCAL_DB, JSON.stringify(db));
  }

  async function apiGetDay(dateStr) {
    const apiUrl = getApiUrl();
    if (!apiUrl) {
      const db = readLocalDb();
      return db[dateStr] || createEmptyDay(dateStr);
    }

    const url = `${apiUrl}?action=getDay&date=${encodeURIComponent(dateStr)}&_t=${Date.now()}`;
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || '讀取資料失敗');
    return json.data || createEmptyDay(dateStr);
  }

  async function apiPost(payload) {
    const apiUrl = getApiUrl();
    if (!apiUrl) {
      return localApplyMutation(payload);
    }

    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || '寫入失敗');
    return json.data;
  }

  function localApplyMutation(payload) {
    const db = readLocalDb();
    const dateStr = payload.date;
    const dayData = db[dateStr] ? JSON.parse(JSON.stringify(db[dateStr])) : createEmptyDay(dateStr);
    const now = formatNowTime();
    const recorder = payload.recorder || '本機使用者';

    if (payload.action === 'setAttendance') {
      // 更動到校或請假時，完整保留既有 periods
      dayData.attendance = payload.attendance;
      if (payload.note !== undefined) {
        dayData.attendanceNote = payload.note;
      }
      dayData.attendanceUpdatedAt = now;
      dayData.attendanceUpdatedBy = recorder;
    } else if (payload.action === 'setPeriod') {
      if (dayData.attendance === 'leave') {
        throw new Error('目前為請假狀態，無法登錄行蹤。若需登錄請先切換為「到校」。');
      }
      if (!dayData.attendance) {
        dayData.attendance = 'present';
        dayData.attendanceUpdatedAt = now;
        dayData.attendanceUpdatedBy = recorder;
      }
      dayData.periods = dayData.periods || {};
      dayData.periods[payload.periodId] = {
        location: payload.location,
        note: payload.note || '',
        course: payload.course || '',
        teacher: payload.teacher || '',
        updatedAt: now,
        updatedBy: recorder,
      };
    } else if (payload.action === 'clearPeriod') {
      if (dayData.attendance === 'leave') {
        throw new Error('目前為請假狀態，已鎖定既有紀錄，無法清除。');
      }
      if (dayData.periods && dayData.periods[payload.periodId]) {
        delete dayData.periods[payload.periodId];
      }
    }

    dayData.updatedAt = now;
    db[dateStr] = dayData;
    writeLocalDb(db);
    return dayData;
  }

  // ===== UI 狀態更新 =====
  function setSyncing(flag, text = '正在與 Google Sheet 同步...') {
    state.isSyncing = flag;
    el.loadingBar.hidden = !flag;
    el.loadingText.textContent = text;
    el.refreshBtn.classList.toggle('spinning', flag);
  }

  function updateConnectionBadge() {
    const hasApi = Boolean(getApiUrl());
    el.connStatusBtn.classList.toggle('connected', hasApi);
    el.connStatusLabel.textContent = hasApi ? 'Google Sheet 已連線' : '本機測試模式';
  }

  function updateLiveClock() {
    const now = new Date();
    const weekday = WEEKDAY_NAMES[now.getDay()];
    el.liveClockText.textContent = `${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${pad2(
      now.getDate()
    )} (週${weekday}) ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  }

  function renderAll() {
    const dateStr = state.selectedDate;
    const weekday = getWeekday(dateStr);
    const isWeekend = weekday === 0 || weekday === 6;
    const isLeave = state.dayData.attendance === 'leave';
    const isPresent = state.dayData.attendance === 'present';

    // 日期列
    el.dateInput.value = dateStr;
    el.weekdayPill.textContent = getWeekdayLabel(dateStr);
    el.weekdayPill.classList.toggle('weekend', isWeekend);

    // 出缺席按鈕
    el.btnPresent.classList.toggle('active', isPresent);
    el.btnLeave.classList.toggle('active', isLeave);

    // 備註欄：切換日期或尚未修改草稿時才同步，避免存檔其他節次時清掉輸入中的備註
    const savedNote = state.dayData.attendanceNote || '';
    const isSameBoundDate = el.attendanceNoteInput.dataset.boundDate === dateStr;
    const isDirty =
      isSameBoundDate &&
      el.attendanceNoteInput.value !== (el.attendanceNoteInput.dataset.savedValue || '');
    if (!isDirty) {
      el.attendanceNoteInput.value = savedNote;
    }
    el.attendanceNoteInput.dataset.boundDate = dateStr;
    el.attendanceNoteInput.dataset.savedValue = savedNote;

    // 狀態更新時間
    if (state.dayData.attendanceUpdatedAt) {
      const statusText = isLeave ? '請假' : isPresent ? '到校' : '未設定';
      const byText = state.dayData.attendanceUpdatedBy ? ` (${state.dayData.attendanceUpdatedBy})` : '';
      el.attMetaValue.textContent = `${statusText}・${shortTime(state.dayData.attendanceUpdatedAt)}${byText}`;
      el.attMetaChip.hidden = false;
    } else {
      el.attMetaChip.hidden = true;
    }

    // 摘要統計
    const periodsObj = state.dayData.periods || {};
    const recordedIds = PERIODS.filter((p) => periodsObj[p.id] && periodsObj[p.id].location);
    el.recordedCountValue.textContent = `${recordedIds.length} / ${PERIODS.length}`;

    if (recordedIds.length > 0) {
      const lastPeriod = recordedIds[recordedIds.length - 1];
      const rec = periodsObj[lastPeriod.id];
      const locDisplay =
        rec.location === '其他' && rec.note ? `其他（${rec.note}）` : rec.location;
      el.latestStatusValue.textContent = `${lastPeriod.label}・${locDisplay}`;
    } else if (isLeave) {
      el.latestStatusValue.textContent = '今日請假';
    } else if (isPresent) {
      el.latestStatusValue.textContent = '已到校（尚無節次紀錄）';
    } else {
      el.latestStatusValue.textContent = '尚未登錄';
    }

    // 橫幅顯示
    el.leaveBanner.hidden = !isLeave;
    el.weekendBanner.hidden = !isWeekend;

    // 渲染課表與各時段卡片
    renderScheduleCards(weekday, isLeave);
  }

  function renderScheduleCards(weekday, isLeave) {
    const items = getScheduleForWeekday(weekday);
    const sections = [
      { key: 'morning', title: '上午時段（07:30 – 12:00）' },
      { key: 'noon', title: '中午時段（12:35 – 13:05）' },
      { key: 'afternoon', title: '下午時段（13:10 – 17:00）' },
    ];

    const html = sections
      .map((sec) => {
        const secItems = items.filter((item) => item.section === sec.key);
        const cardsHtml = secItems.map((item) => renderPeriodCard(item, isLeave)).join('');
        return `
          <div class="section-group">
            <div class="section-header">
              <h2>${sec.title}</h2>
              <div class="section-line"></div>
            </div>
            <div class="period-list">${cardsHtml}</div>
          </div>
        `;
      })
      .join('');

    el.scheduleContainer.innerHTML = html;
  }

  function renderPeriodCard(item, isLeave) {
    const rec = (state.dayData.periods && state.dayData.periods[item.id]) || null;
    const activeLoc = rec ? rec.location : '';
    const isNow = isPeriodCurrentNow(item);
    const isEditingOther = !isLeave && state.openOtherPeriodId === item.id;

    const cardClasses = [
      'period-card',
      item.isFixed ? 'is-fixed' : '',
      isNow ? 'is-now' : '',
      isLeave ? 'is-locked' : '',
      activeLoc ? 'recorded' : 'unrecorded',
    ]
      .filter(Boolean)
      .join(' ');

    const locButtonsHtml = LOCATION_OPTIONS.map((opt) => {
      const isActive = activeLoc === opt.id;
      return `
        <button
          type="button"
          class="loc-btn loc-${opt.color} ${isActive ? 'active' : ''}"
          data-action="pick-location"
          data-period-id="${item.id}"
          data-location="${opt.id}"
          ${isLeave ? 'disabled' : ''}
        >${opt.label}</button>
      `;
    }).join('');

    let metaHtml = '';
    if (rec && rec.location) {
      const noteBadge =
        rec.location === '其他' && rec.note
          ? `<span class="other-note-pill">${escapeHtml(rec.note)}</span>`
          : '';
      const timeStr = shortTime(rec.updatedAt);
      const byStr = rec.updatedBy ? `・${escapeHtml(rec.updatedBy)}` : '';
      metaHtml = `
        <div class="period-meta">
          ${noteBadge}
          <span>${timeStr ? `${timeStr} 登錄` : '已登錄'}${byStr}</span>
          <button
            type="button"
            class="clear-period-btn"
            data-action="clear-period"
            data-period-id="${item.id}"
            ${isLeave ? 'disabled' : ''}
          >清除</button>
        </div>
      `;
    } else if (isLeave) {
      metaHtml = `<div class="period-meta"><span>請假鎖定</span></div>`;
    }

    const otherEditorHtml = isEditingOther
      ? `
        <div class="other-editor">
          <div class="other-presets">
            <span class="preset-label">快速點選：</span>
            ${OTHER_PRESETS.map(
              (preset) =>
                `<button type="button" class="preset-chip" data-action="fill-preset" data-period-id="${item.id}" data-preset="${preset}">${preset}</button>`
            ).join('')}
          </div>
          <div class="other-input-row">
            <input
              type="text"
              id="otherInput-${item.id}"
              value="${escapeHtml(rec && rec.location === '其他' ? rec.note : '')}"
              placeholder="輸入其他空間說明（例如：圖書館、教官室、家長接回）"
              maxlength="40"
            />
            <button type="button" class="btn-primary" data-action="save-other" data-period-id="${item.id}">儲存</button>
            <button type="button" class="btn-secondary" data-action="cancel-other">取消</button>
          </div>
        </div>
      `
      : '';

    return `
      <article class="${cardClasses}" data-period-id="${item.id}">
        <div class="period-main">
          <div class="period-time-col">
            <div class="period-name-row">
              <span class="period-name">${item.label}</span>
              ${isNow ? '<span class="now-badge">進行中</span>' : ''}
            </div>
            <span class="period-clock">${item.start} – ${item.end}</span>
          </div>

          <div class="period-course-col">
            <div class="course-title">${escapeHtml(item.course)}</div>
            <div class="teacher-row">
              <span class="teacher-tag">${item.isFixed ? '' : '任課：'}${escapeHtml(item.teacher)}</span>
              ${isLeave && activeLoc ? '<span class="preserved-tag">紀錄已保留</span>' : ''}
            </div>
          </div>

          <div class="period-actions-col">
            <div class="loc-group">${locButtonsHtml}</div>
            ${metaHtml}
          </div>
        </div>
        ${otherEditorHtml}
      </article>
    `;
  }

  // ===== 週課表總覽 Modal =====
  function renderWeeklyTimetableModal() {
    const days = [1, 2, 3, 4, 5];
    const headerRow = `
      <thead>
        <tr>
          <th>時段</th>
          <th>星期一</th>
          <th>星期二</th>
          <th>星期三</th>
          <th>星期四</th>
          <th>星期五</th>
        </tr>
      </thead>
    `;

    const bodyRows = PERIODS.map((p) => {
      if (p.isFixed) {
        return `
          <tr class="tt-fixed-row">
            <td class="time-cell">${p.label}<small>${p.start}–${p.end}</small></td>
            <td colspan="5">${p.fixedCourse}（${p.fixedTeacher}）</td>
          </tr>
        `;
      }
      const cells = days
        .map((d) => {
          const slot = WEEKLY_SCHEDULE[d][p.id];
          return `
            <td>
              <div class="tt-course">${escapeHtml(slot.course)}</div>
              <span class="tt-teacher">${escapeHtml(slot.teacher)}</span>
            </td>
          `;
        })
        .join('');
      return `
        <tr>
          <td class="time-cell">${p.label}<small>${p.start}–${p.end}</small></td>
          ${cells}
        </tr>
      `;
    }).join('');

    el.timetableGrid.innerHTML = `${headerRow}<tbody>${bodyRows}</tbody>`;
  }

  // 僅更新各時段「進行中」標示，避免重畫整個畫面導致輸入中的備註被清掉
  function updateCurrentPeriodHighlight() {
    const cards = el.scheduleContainer.querySelectorAll('.period-card[data-period-id]');
    cards.forEach((card) => {
      const pid = card.dataset.periodId;
      const period = PERIODS.find((p) => p.id === pid);
      if (!period) return;
      const isNow = isPeriodCurrentNow(period);
      card.classList.toggle('is-now', isNow);
      const nameRow = card.querySelector('.period-name-row');
      if (!nameRow) return;
      const existingBadge = nameRow.querySelector('.now-badge');
      if (isNow && !existingBadge) {
        const badge = document.createElement('span');
        badge.className = 'now-badge';
        badge.textContent = '進行中';
        nameRow.appendChild(badge);
      } else if (!isNow && existingBadge) {
        existingBadge.remove();
      }
    });
  }

  // ===== 業務操作 =====
  async function loadDate(dateStr, showSuccessToast = false) {
    const reqId = ++state.loadRequestSeq;
    state.selectedDate = dateStr;
    state.openOtherPeriodId = null;

    // 立即更新日期與星期顯示，提升切換手感
    const weekday = getWeekday(dateStr);
    el.dateInput.value = dateStr;
    el.weekdayPill.textContent = getWeekdayLabel(dateStr);
    el.weekdayPill.classList.toggle('weekend', weekday === 0 || weekday === 6);

    setSyncing(true, '正在讀取當日紀錄...');
    try {
      const data = await apiGetDay(dateStr);
      // 若期間使用者已切換到其他日期，忽略過期的舊回應
      if (reqId !== state.loadRequestSeq) return;
      state.dayData = {
        ...createEmptyDay(dateStr),
        ...data,
        periods: (data && data.periods) || {},
      };
      renderAll();
      if (showSuccessToast) {
        showToast('已同步最新資料', 'success');
      }
    } catch (err) {
      if (reqId !== state.loadRequestSeq) return;
      showToast(`讀取失敗：${err.message}`, 'error');
      state.dayData = createEmptyDay(dateStr);
      renderAll();
    } finally {
      if (reqId === state.loadRequestSeq) {
        setSyncing(false);
      }
    }
  }

  async function handleSetAttendance(status) {
    if (state.isSyncing) return;
    const targetDate = state.selectedDate;
    const note = el.attendanceNoteInput.value.trim();

    setSyncing(true, '正在更新出缺席狀態...');
    try {
      const updated = await apiPost({
        action: 'setAttendance',
        date: targetDate,
        weekday: getWeekdayLabel(targetDate),
        attendance: status,
        note,
        recorder: getRecorderName(),
      });
      if (state.selectedDate !== targetDate || (updated.date && updated.date !== state.selectedDate)) {
        showToast(`${targetDate} 已更新狀態為「${status === 'present' ? '到校' : '請假'}」`, 'success');
        return;
      }
      // 讓切走又切回途中尚未回傳的舊 loadDate 失效，避免舊讀取蓋掉剛存好的最新資料
      state.loadRequestSeq++;
      state.dayData = updated;
      // 已明確儲存備註，重置草稿基準值
      el.attendanceNoteInput.dataset.savedValue = updated.attendanceNote || '';
      el.attendanceNoteInput.value = updated.attendanceNote || '';
      if (status === 'leave') {
        state.openOtherPeriodId = null;
      }
      renderAll();
      const recordedCount = Object.keys(state.dayData.periods || {}).length;
      if (status === 'leave' && recordedCount > 0) {
        showToast(`已切換為「請假」（先前 ${recordedCount} 筆紀錄已完整保留）`, 'success');
      } else {
        showToast(`已更新今日狀態為「${status === 'present' ? '到校' : '請假'}」`, 'success');
      }
    } catch (err) {
      if (state.selectedDate === targetDate) {
        showToast(`更新失敗：${err.message}`, 'error');
      }
    } finally {
      if (state.selectedDate === targetDate) {
        setSyncing(false);
      }
    }
  }

  async function handleSaveAttendanceNote() {
    if (state.isSyncing) return;
    if (!state.dayData.attendance) {
      showToast('請先點選「到校」或「請假」後再儲存備註', 'error');
      return;
    }
    await handleSetAttendance(state.dayData.attendance);
  }

  async function handleSavePeriod(periodId, location, note = '') {
    if (state.isSyncing) return;
    if (state.dayData.attendance === 'leave') {
      showToast('目前為請假狀態，無法登錄行蹤', 'error');
      return;
    }

    const targetDate = state.selectedDate;
    const weekday = getWeekday(targetDate);
    const periodInfo = getScheduleForWeekday(weekday).find((p) => p.id === periodId);
    if (!periodInfo) return;

    setSyncing(true, `正在儲存 ${periodInfo.label} 行蹤...`);
    try {
      const updated = await apiPost({
        action: 'setPeriod',
        date: targetDate,
        weekday: getWeekdayLabel(targetDate),
        periodId,
        periodLabel: periodInfo.label,
        course: periodInfo.course,
        teacher: periodInfo.teacher,
        location,
        note,
        recorder: getRecorderName(),
      });
      const label = location === '其他' && note ? `其他（${note}）` : location;
      if (state.selectedDate !== targetDate || (updated.date && updated.date !== state.selectedDate)) {
        showToast(`${targetDate} ${periodInfo.label} 已記錄：${label}`, 'success');
        return;
      }
      state.loadRequestSeq++;
      state.dayData = updated;
      state.openOtherPeriodId = null;
      renderAll();
      showToast(`${periodInfo.label} 已記錄：${label}`, 'success');
    } catch (err) {
      if (state.selectedDate === targetDate) {
        showToast(`儲存失敗：${err.message}`, 'error');
      }
    } finally {
      if (state.selectedDate === targetDate) {
        setSyncing(false);
      }
    }
  }

  async function handleClearPeriod(periodId) {
    if (state.isSyncing) return;
    if (state.dayData.attendance === 'leave') {
      showToast('請假狀態下已鎖定紀錄，無法清除', 'error');
      return;
    }

    const targetDate = state.selectedDate;
    const weekday = getWeekday(targetDate);
    const periodInfo = getScheduleForWeekday(weekday).find((p) => p.id === periodId);
    if (!periodInfo) return;

    setSyncing(true, `正在清除 ${periodInfo.label} 紀錄...`);
    try {
      const updated = await apiPost({
        action: 'clearPeriod',
        date: targetDate,
        weekday: getWeekdayLabel(targetDate),
        periodId,
        periodLabel: periodInfo.label,
        course: periodInfo.course,
        teacher: periodInfo.teacher,
        recorder: getRecorderName(),
      });
      if (state.selectedDate !== targetDate || (updated.date && updated.date !== state.selectedDate)) {
        showToast(`已清除 ${targetDate} ${periodInfo.label} 紀錄`, 'info');
        return;
      }
      state.loadRequestSeq++;
      state.dayData = updated;
      renderAll();
      showToast(`已清除 ${periodInfo.label} 紀錄`, 'info');
    } catch (err) {
      if (state.selectedDate === targetDate) {
        showToast(`清除失敗：${err.message}`, 'error');
      }
    } finally {
      if (state.selectedDate === targetDate) {
        setSyncing(false);
      }
    }
  }

  // ===== Modal 控制 =====
  function openSettingsModal() {
    el.apiUrlInput.value = getApiUrl();
    el.recorderNameInput.value = getRecorderName();
    el.testConnResult.hidden = true;
    el.settingsModal.hidden = false;
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.hidden = true;
  }

  async function testConnection() {
    const url = el.apiUrlInput.value.trim();
    el.testConnResult.hidden = false;
    if (!url) {
      el.testConnResult.className = 'test-result ok';
      el.testConnResult.textContent = '網址為空：將使用本機測試模式（資料存在此瀏覽器中）。';
      return;
    }

    el.testConnResult.className = 'test-result';
    el.testConnResult.textContent = '正在測試 Google Sheet 連線...';
    try {
      const res = await fetch(`${url}?action=ping&_t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '回應格式異常');
      el.testConnResult.className = 'test-result ok';
      el.testConnResult.textContent = `連線成功！${json.message || ''} (${json.timestamp || ''})`;
    } catch (err) {
      el.testConnResult.className = 'test-result err';
      el.testConnResult.textContent = `連線失敗：${err.message}。請確認網址是否為「網頁應用程式」結尾 /exec，且部署權限設為「所有人」。`;
    }
  }

  function saveSettings() {
    const url = el.apiUrlInput.value.trim();
    const recorder = el.recorderNameInput.value.trim();
    localStorage.setItem(STORAGE_KEY_API, url);
    localStorage.setItem(STORAGE_KEY_RECORDER, recorder);
    updateConnectionBadge();
    closeModal('settingsModal');
    showToast(url ? '已儲存設定，正在同步 Google Sheet' : '已切換為本機測試模式', 'success');
    loadDate(state.selectedDate);
  }

  // ===== 事件綁定 =====
  function bindEvents() {
    el.prevDayBtn.addEventListener('click', () => loadDate(shiftDate(state.selectedDate, -1)));
    el.nextDayBtn.addEventListener('click', () => loadDate(shiftDate(state.selectedDate, 1)));
    el.todayBtn.addEventListener('click', () => loadDate(getTodayDateString()));
    el.refreshBtn.addEventListener('click', () => loadDate(state.selectedDate, true));
    el.dateInput.addEventListener('change', (e) => {
      if (e.target.value) loadDate(e.target.value);
    });

    el.btnPresent.addEventListener('click', () => handleSetAttendance('present'));
    el.btnLeave.addEventListener('click', () => handleSetAttendance('leave'));
    el.saveAttNoteBtn.addEventListener('click', handleSaveAttendanceNote);
    el.attendanceNoteInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        handleSaveAttendanceNote();
      }
    });

    // 時段區事件委派
    el.scheduleContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn || btn.disabled) return;

      const action = btn.dataset.action;
      const periodId = btn.dataset.periodId;

      if (action === 'pick-location') {
        const location = btn.dataset.location;
        if (location === '其他') {
          state.openOtherPeriodId = state.openOtherPeriodId === periodId ? null : periodId;
          renderAll();
          if (state.openOtherPeriodId) {
            const input = document.getElementById(`otherInput-${periodId}`);
            if (input) input.focus();
          }
        } else {
          handleSavePeriod(periodId, location, '');
        }
      } else if (action === 'fill-preset') {
        const input = document.getElementById(`otherInput-${periodId}`);
        if (input) {
          input.value = btn.dataset.preset;
          input.focus();
        }
      } else if (action === 'save-other') {
        const input = document.getElementById(`otherInput-${periodId}`);
        const note = input ? input.value.trim() : '';
        handleSavePeriod(periodId, '其他', note);
      } else if (action === 'cancel-other') {
        state.openOtherPeriodId = null;
        renderAll();
      } else if (action === 'clear-period') {
        handleClearPeriod(periodId);
      }
    });

    el.scheduleContainer.addEventListener('keydown', (e) => {
      if (
        e.key === 'Enter' &&
        !e.isComposing &&
        e.keyCode !== 229 &&
        e.target.id &&
        e.target.id.startsWith('otherInput-')
      ) {
        const periodId = e.target.id.replace('otherInput-', '');
        handleSavePeriod(periodId, '其他', e.target.value.trim());
      }
    });

    // Modal 開關
    el.openSettingsBtn.addEventListener('click', openSettingsModal);
    el.connStatusBtn.addEventListener('click', openSettingsModal);
    el.openTimetableBtn.addEventListener('click', () => {
      renderWeeklyTimetableModal();
      el.timetableModal.hidden = false;
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    [el.settingsModal, el.timetableModal].forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });

    el.testConnBtn.addEventListener('click', testConnection);
    el.saveSettingsBtn.addEventListener('click', saveSettings);
  }

  // ===== 初始化 =====
  function init() {
    updateConnectionBadge();
    updateLiveClock();
    setInterval(() => {
      updateLiveClock();
      updateCurrentPeriodHighlight();
    }, 30000);
    bindEvents();
    loadDate(state.selectedDate);
  }

  init();
})();
