// 高三戊 明佑 課表與時段設定
const STUDENT_INFO = {
  name: '明佑',
  className: '高三戊',
};

const LOCATION_OPTIONS = [
  { id: '教室', label: '教室', color: 'classroom', icon: 'school' },
  { id: '輔導室', label: '輔導室', color: 'counseling', icon: 'heart' },
  { id: '保健中心', label: '保健中心', color: 'health', icon: 'med' },
  { id: '其他', label: '其他', color: 'other', icon: 'pin' },
];

const PERIODS = [
  { id: 'morning_self', label: '自主時間', shortLabel: '自主', start: '07:30', end: '08:00', section: 'morning', isFixed: true, fixedCourse: '自主時間', fixedTeacher: '自主管理' },
  { id: 'p1', label: '第一節', shortLabel: '一', start: '08:10', end: '09:00', section: 'morning' },
  { id: 'p2', label: '第二節', shortLabel: '二', start: '09:10', end: '10:00', section: 'morning' },
  { id: 'p3', label: '第三節', shortLabel: '三', start: '10:10', end: '11:00', section: 'morning' },
  { id: 'p4', label: '第四節', shortLabel: '四', start: '11:10', end: '12:00', section: 'morning' },
  { id: 'lunch', label: '午休', shortLabel: '午休', start: '12:35', end: '13:05', section: 'noon', isFixed: true, fixedCourse: '午休', fixedTeacher: '午休時間' },
  { id: 'p5', label: '第五節', shortLabel: '五', start: '13:10', end: '14:00', section: 'afternoon' },
  { id: 'p6', label: '第六節', shortLabel: '六', start: '14:10', end: '15:00', section: 'afternoon' },
  { id: 'p7', label: '第七節', shortLabel: '七', start: '15:10', end: '16:00', section: 'afternoon' },
  { id: 'p8', label: '第八節', shortLabel: '八', start: '16:10', end: '17:00', section: 'afternoon' },
];

// 星期 1 (週一) ~ 5 (週五) 的課程表
const WEEKLY_SCHEDULE = {
  1: {
    p1: { course: '化學平衡一', teacher: '張財福' },
    p2: { course: '波動、光及聲音', teacher: '黃守田' },
    p3: { course: '數學甲', teacher: '黃承福' },
    p4: { course: '國語文', teacher: '林思梅' },
    p5: { course: '班週會', teacher: '盧俊達' },
    p6: { course: '班週會', teacher: '盧俊達' },
    p7: { course: '音樂', teacher: '俞思迦' },
    p8: { course: '英語文輔導', teacher: '萬劭安' },
  },
  2: {
    p1: { course: '體育', teacher: '侯麗惠' },
    p2: { course: '化學平衡二', teacher: '張財福' },
    p3: { course: '健康與護理', teacher: '吳耘吏' },
    p4: { course: '波動、光及聲音', teacher: '黃守田' },
    p5: { course: '國語文', teacher: '林思梅' },
    p6: { course: '藝術生活', teacher: '林思梅' },
    p7: { course: '高三彈性課程', teacher: '黃承福' },
    p8: { course: '英語文輔導', teacher: '萬劭安' },
  },
  3: {
    p1: { course: '化學平衡一', teacher: '張財福' },
    p2: { course: '體育', teacher: '侯麗惠' },
    p3: { course: '國語文', teacher: '林思梅' },
    p4: { course: '動物體的構造與功能', teacher: '盧俊達' },
    p5: { course: '數學甲', teacher: '黃承福' },
    p6: { course: '英文作文', teacher: '萬劭安' },
    p7: { course: '英文作文', teacher: '萬劭安' },
    p8: { course: '物理 輔', teacher: '黃守田' },
  },
  4: {
    p1: { course: '英語文', teacher: '萬劭安' },
    p2: { course: '電磁現象一', teacher: '黃守田' },
    p3: { course: '細胞與遺傳', teacher: '盧俊達' },
    p4: { course: '細胞與遺傳', teacher: '盧俊達' },
    p5: { course: '美術', teacher: '王秀雯' },
    p6: { course: '團體活動', teacher: '林思梅' },
    p7: { course: '數學甲', teacher: '黃承福' },
    p8: { course: '數學輔導', teacher: '黃承福' },
  },
  5: {
    p1: { course: '英語文', teacher: '萬劭安' },
    p2: { course: '數學甲', teacher: '黃承福' },
    p3: { course: '國語文', teacher: '林思梅' },
    p4: { course: '國學常識', teacher: '林思梅' },
    p5: { course: '生命教育', teacher: '萬劭安' },
    p6: { course: '高三彈性課程', teacher: '黃承福' },
    p7: { course: '健康與護理', teacher: '劉信廷' },
    p8: { course: '化學輔', teacher: '張財福' },
  },
};

const WEEKDAY_NAMES = ['日', '一', '二', '三', '四', '五', '六'];

function getScheduleForWeekday(weekday) {
  const dayCourses = WEEKLY_SCHEDULE[weekday] || null;
  return PERIODS.map((period) => {
    if (period.isFixed) {
      return {
        ...period,
        course: period.fixedCourse,
        teacher: period.fixedTeacher,
      };
    }
    const slot = dayCourses ? dayCourses[period.id] : null;
    return {
      ...period,
      course: slot ? slot.course : '無排課',
      teacher: slot ? slot.teacher : '—',
    };
  });
}
