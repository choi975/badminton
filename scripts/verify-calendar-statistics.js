import assert from "node:assert/strict";
import "../court-pricing.js";
import "../calendar-statistics.js";

const core = globalThis.BadmintonCalendarStatistics;
const today = "2026-11-10";
const mondayDates = ["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"];
const tuesdayDates = ["2026-10-06", "2026-10-13", "2026-10-20", "2026-10-27", "2026-11-03"];
assert.deepEqual(core.recentWeekdayDates(1, today), mondayDates);
assert.deepEqual(core.recentWeekdayDates(2, today), tuesdayDates);
assert.deepEqual(core.recentWeekdayDates(3, today), ["2026-10-07", "2026-10-14", "2026-10-21", "2026-10-28", "2026-11-04"]);
assert.equal(core.today("2026-11-09T15:59:59Z"), "2026-11-09");
assert.equal(core.today("2026-11-09T16:00:00Z"), today, "Beijing midnight determines today's exclusion");
assert.equal(core.today("2026-11-10T07:00:00-08:00"), today, "browser timezone does not change club dates");
for (let day = 0; day < 7; day++) {
  for (const date of [today, "2026-11-09", "2026-11-15", "2026-11-16", "2027-01-01", "2028-03-01"]) {
    const dates = core.recentWeekdayDates(day, date);
    assert.equal(dates.length, 5);
    assert.equal(new Set(dates).size, 5);
    assert.ok(dates.every(value => value < date && new Date(value + "T00:00:00Z").getUTCDay() === day));
    assert.deepEqual(dates, [...dates].sort());
    assert.ok(dates.every((value, index) => !index || Date.parse(value) - Date.parse(dates[index - 1]) === 7 * 86400000));
  }
}
assert.equal(core.recentWeekdayDates(3, "2026-11-11").at(-1), "2026-11-04");
assert.equal(core.recentWeekdayDates(3, "2026-11-12").at(-1), "2026-11-11", "completed days this week become eligible the next day");
assert.equal(core.recentWeekdayDates(2, "2026-11-11").at(-1), today);

const history = [...mondayDates, "2026-08-04", "2026-08-18", "2026-09-01", "2026-09-08",
  "2026-10-06", "2026-10-06", "2026-11-03", today, "2026-11-17"].reverse().map(date => ({ date }));
const recentMonday = core.recentWeekdayScope(1, history, today);
const recentTuesday = core.navigate(recentMonday, 1, history, today);
assert.deepEqual(recentTuesday.dates, ["2026-08-18", "2026-09-01", "2026-09-08", "2026-10-06", "2026-11-03"]);
assert.deepEqual(core.comparisonScope(recentTuesday).dates, ["2026-08-04"]);
assert.deepEqual(core.navigate(recentTuesday, -1, history, today), recentMonday);
const emptySunday = core.navigate(recentMonday, -1, history, today);
assert.equal(emptySunday.weekday, 0);
assert.deepEqual(emptySunday.dates, []);
assert.deepEqual(core.navigate(emptySunday, 1, history, today), recentMonday);

const selected = ["2026-11-04", "2026-10-21", "2026-10-28", "2026-10-21"];
const manual = core.selectionScope(selected, 2026, 11);
assert.deepEqual(manual, { kind: "weekday", mode: "manual", weekday: 3, dates: ["2026-10-21", "2026-10-28", "2026-11-04"] });
assert.deepEqual(selected, ["2026-11-04", "2026-10-21", "2026-10-28", "2026-10-21"], "normalizing does not mutate calendar selection");
assert.deepEqual(core.navigate(manual, 1, today).dates, ["2026-10-22", "2026-10-29", "2026-11-05"]);
assert.deepEqual(core.navigate(manual, -1, today).dates, ["2026-10-20", "2026-10-27", "2026-11-03"]);
assert.deepEqual(core.comparisonScope(manual).dates, ["2026-09-30", "2026-10-07", "2026-10-14"]);
const gapped = core.selectionScope(["2026-10-14", "2026-11-04"], 2026, 11);
assert.deepEqual(core.navigate(gapped, 1, today).dates, ["2026-10-15", "2026-11-05"], "nonconsecutive weeks remain nonconsecutive");
const sunday = core.selectionScope(["2026-11-01", "2026-11-15"], 2026, 11);
assert.deepEqual(core.navigate(sunday, 1, today).dates, ["2026-10-26", "2026-11-09"], "weekday wrap retains the selected weeks");
assert.deepEqual(core.navigate(core.navigate(sunday, 1, today), -1, today), sunday, "manual future selections are retained on round-trip");
let roundTrip = manual;
for (let index = 0; index < 7; index++) roundTrip = core.navigate(roundTrip, 1, today);
assert.deepEqual(roundTrip, manual);
const mixed = core.selectionScope(["2026-11-04", "2026-11-05"], 2026, 11);
assert.equal(mixed.kind, "dates");
assert.equal(core.navigate(mixed, 1, today), mixed, "arbitrary selections have no implied period navigation");
assert.deepEqual(core.comparisonScope(mixed), { kind: "range", start: "2026-11-02", end: "2026-11-03" });
assert.equal(core.selectionScope(["2026-11-04"], 2026, 11).kind, "dates", "single-day selection stays in the daily-record flow");
const month = core.selectionScope([], 2026, 11);
assert.deepEqual(month, { kind: "month", year: 2026, month: 11 });
assert.deepEqual(core.comparisonScope(month), { kind: "month", year: 2026, month: 10 });
assert.deepEqual(core.navigate(core.monthScope(2026, 12), 1), { kind: "month", year: 2027, month: 1 });
assert.deepEqual(core.navigate(core.monthScope(2026, 1), -1), { kind: "month", year: 2025, month: 12 });
assert.deepEqual(core.normalizeDates(["2026-02-29", "2028-02-29", "invalid", "2028-02-29"]), ["2028-02-29"]);
assert.throws(() => core.recentWeekdayDates(7, today), RangeError);

const sessions = [
  ...mondayDates.map((date, index) => ({ id: index + 1, date })),
  { id: 6, date: "2026-11-09" }, { id: 7, date: today }, { id: 8, date: "2026-11-16" },
  { id: 9, date: "2026-09-07" }, { id: 10, date: "2026-09-08" }, { id: 11, date: "2026-10-05" },
  { id: 12, date: "2028-02-29" },
];
const before = structuredClone(sessions);
assert.deepEqual(core.sessionsForScope(sessions, recentMonday).map(s => s.id), [1, 2, 3, 4, 5, 6], "count all sessions on selected dates, including holidays and same-day games");
assert.deepEqual(core.sessionsForScope(sessions, core.comparisonScope(core.recentWeekdayScope(1, sessions, today))).map(s => s.id), [9, 11], "same-weekday comparison excludes intervening dates");
assert.deepEqual(core.sessionsForScope(sessions, month).map(s => s.id), [4, 5, 6, 7, 8], "monthly views retain existing full-month semantics");
assert.deepEqual(core.sessionsForScope(sessions, core.monthScope(2028, 2)).map(s => s.id), [12]);
assert.deepEqual(sessions, before);
assert.equal(core.label(month), "11月");
assert.equal(core.label(manual), "周三");
assert.equal(core.describe(core.monthScope(2025, 12)), "2025年12月");
assert.ok(core.describe(manual).includes("2026年10月21日"));
console.log("Calendar statistics core passed: latest five strictly past weekdays, Beijing midnight, manual-week preservation, month/year wrap, same-weekday comparison, gaps, duplicates, holidays, and read-only filtering.");

// Exercise the real modal controller and aggregation, not only the date helper.
const { paymentHtml: html, loadPaymentFunctions } = await import("./payment-test-helpers.js");
const element = () => ({ textContent: "", title: "", hidden: false, attrs: {}, scrollTop: 70,
  setAttribute(key, value) { this.attrs[key] = String(value); } });
const els = Object.fromEntries(["calendarDetailTitle", "calendarDetailPeriodLabel", "calendarDetailPrevBtn",
  "calendarDetailNextBtn", "calendarDetailTableWrap"].map(key => [key, element()]));
const state = { calendar: { year: 2026, month: 11, selectedDates: [...manual.dates], anchorDate: manual.dates[0] },
  players: [{ id: 1, name: "成员A" }],
  sessions: sessions.map(session => ({ ...session, players: [{ ownerPlayerId: 1, ownerPresent: true, guestCount: 0, amount: 10 }] })),
  calendarDetailScope: null, calendarDetailEntries: [], calendarDetailSort: { key: "playCount", dir: "asc" },
  calendarDetailColumnOrder: ["weekdays", "name", "playCount"] };
const untouchedCalendar = structuredClone(state.calendar), untouchedSessions = structuredClone(state.sessions);
const fixedClock = { ...core,
  recentWeekdayScope: (day, rows) => core.recentWeekdayScope(day, rows, today),
  navigate: (scope, direction, rows) => core.navigate(scope, direction, rows, today),
};
let opens = 0, renders = 0;
const ui = loadPaymentFunctions(["openCalendarMonthDetail", "openCalendarWeekdayDetail", "openCalendarDetailModal",
  "syncCalendarDetailViewUI",
  "shiftCalendarDetail", "renderCalendarDetailPeriod", "renderCalendarDetailStatistics",
  "getMemberDetailStatsMap", "getMemberStatsMapForSessions", "parseLocalDate"], {
  state, els, CalendarStatistics: fixedClock, projectSessionParticipants: rows => rows,
  globalThis: { BadmintonMemberStatistics: { partnerIdsMap: () => new Map() } },
  getMemberStatistics: () => ({}), getBestPartnerIdsMap: () => new Map(), firstName: name => name,
  collator: new Intl.Collator("zh-CN"), renderCalendarDetailTable: () => { renders++; },
  openModal: id => { assert.equal(id, "calendarDetailModal"); opens++; },
});
ui.openCalendarMonthDetail();
assert.equal(els.calendarDetailPeriodLabel.textContent, "11月");
assert.equal(state.calendarDetailEntries[0].playCount, 5, "month shortcut ignores a previous manual selection");
assert.equal(state.calendarDetailEntries[0].previousPlayCount, 4);
assert.ok(els.calendarDetailPeriodLabel.title.includes("2026年11月") && els.calendarDetailPeriodLabel.title.includes("2026年10月"));
assert.equal(els.calendarDetailPrevBtn.attrs["aria-label"], "上个月：2026年10月");
assert.equal(els.calendarDetailNextBtn.attrs["aria-label"], "下个月：2026年12月");
ui.shiftCalendarDetail(1);
assert.equal(els.calendarDetailPeriodLabel.textContent, "12月");
assert.equal(state.calendarDetailEntries.length, 0, "empty periods remain navigable");
assert.ok(!els.calendarDetailPrevBtn.hidden && !els.calendarDetailNextBtn.hidden);
ui.shiftCalendarDetail(1);
assert.equal(els.calendarDetailPeriodLabel.textContent, "1月");
assert.ok(els.calendarDetailPeriodLabel.title.includes("2027年1月"));
assert.equal(opens, 1, "navigation rerenders without reopening or resetting modal focus");
ui.openCalendarWeekdayDetail(1);
assert.equal(els.calendarDetailPeriodLabel.textContent, "周一");
assert.deepEqual(state.calendarDetailSessions.map(session => session.id), [1, 2, 3, 4, 5, 6]);
assert.equal(state.calendarDetailEntries[0].playCount, 6);
assert.equal(state.calendarDetailEntries[0].previousPlayCount, 2, "previous counts come only from the previous five Mondays");
assert.deepEqual(Object.values(state.calendarDetailEntries[0].weekdays), [0, 6, 0, 0, 0, 0, 0]);
ui.shiftCalendarDetail(1);
assert.deepEqual(state.calendarDetailScope.dates, ["2026-09-08"]);
assert.equal(els.calendarDetailPeriodLabel.textContent, "周二");
assert.deepEqual(state.calendarDetailSessions.map(session => session.id), [10]);
ui.shiftCalendarDetail(1);
assert.equal(state.calendarDetailEntries.length, 0);
assert.ok(els.calendarDetailPeriodLabel.title.includes("暂无订场记录"));
ui.openCalendarDetailModal([], "选中 3 天");
assert.equal(els.calendarDetailPeriodLabel.textContent, "周三");
assert.deepEqual(state.calendarDetailScope.dates, manual.dates);
ui.shiftCalendarDetail(1);
assert.deepEqual(state.calendarDetailScope.dates, ["2026-10-22", "2026-10-29", "2026-11-05"]);
assert.deepEqual(state.calendar, untouchedCalendar, "no shortcut or detail navigation changes the calendar selection");
assert.deepEqual(state.sessions, untouchedSessions, "statistics never mutate saved bookings");
assert.deepEqual(state.calendarDetailSort, { key: "playCount", dir: "asc" });
assert.deepEqual(state.calendarDetailColumnOrder, ["weekdays", "name", "playCount"]);
assert.equal(els.calendarDetailTableWrap.scrollTop, 0);
ui.openCalendarDetailModal([], "", mixed);
assert.equal(els.calendarDetailPeriodLabel.textContent, "选中 2 天");
assert.ok(els.calendarDetailPrevBtn.hidden && els.calendarDetailNextBtn.hidden);
assert.ok(renders >= 7);

assert.match(html, /<button id="calendarMonthLabel"[^>]*type="button"[^>]*aria-haspopup="dialog"/);
assert.match(html, /id="calendarWeekdayRow"[^>]*role="group"/);
assert.equal((html.match(/<button type="button" data-weekday="[0-6]"/g) || []).length, 7);
assert.doesNotMatch(html, /查看订场记录与成员出勤|上下滚动连续查看日期|上下滑动连续查看 · 点按日期/);
assert.doesNotMatch(html, /calendar-weekday-row" aria-hidden/);
assert.match(html, /els\.calendarMonthLabel\.addEventListener\("click", openCalendarMonthDetail\)/);
assert.match(html, /els\.calendarDetailPrevBtn\.addEventListener\("click", \(\) => shiftCalendarDetail\(-1\)\)/);
assert.match(html, /els\.calendarDetailNextBtn\.addEventListener\("click", \(\) => shiftCalendarDetail\(1\)\)/);
assert.match(html, /navSubtitle\.hidden = !subtitle/);
assert.match(html, /class="calendar-detail-period" role="status" aria-live="polite"/);
assert.match(html, /\.calendar-detail-nav\[hidden\] \{ display: none; \}/);
console.log("Calendar statistics UI passed: period/weekday shortcuts, sparse/manual selection, comparison rows, independent state, concise accessible labels, empty navigation, and preserved sorting.");

// Month shortcut must not pick an intermediate month during smooth scrolling.
const scrollState = { calendar: { scrollTargetMonth: { year: 2026, month: 11 }, monthScrollTimer: 0 } };
let nextTimer = 0, settled = 0;
const callbacks = new Map(), cancelled = [];
const settleUi = loadPaymentFunctions(["scheduleCalendarMonthScrollEnd"], { state: scrollState,
  setTimeout(callback, delay) { assert.equal(delay, 160); callbacks.set(++nextTimer, callback); return nextTimer; },
  clearTimeout(timer) { cancelled.push(timer); }, syncCalendarMonthFromViewport() { settled++; } });
settleUi.scheduleCalendarMonthScrollEnd();
settleUi.scheduleCalendarMonthScrollEnd();
assert.deepEqual(cancelled, [1], "each scroll event renews the settling timer");
callbacks.get(2)();
assert.equal(scrollState.calendar.scrollTargetMonth, null);
assert.equal(scrollState.calendar.monthScrollTimer, 0);
assert.equal(settled, 1);
const lockedUi = loadPaymentFunctions(["syncCalendarMonthFromViewport"], {
  state: { calendar: { scrollTargetMonth: { year: 2026, month: 11 } } },
  els: { calendarScroll: { getBoundingClientRect() { throw new Error("intermediate viewport must not replace the chosen month"); } } },
});
lockedUi.syncCalendarMonthFromViewport();
console.log("Calendar month shortcut stays stable during programmatic smooth scrolling.");

// Monthly overview pure functions: gender rules, hours, shuttles, dedupe, gaps, year wrap.
const overviewSessions = [
  {
    id: 101,
    date: "2026-10-10",
    courtCount: 2,
    shuttleCount: 9,
    shuttlePriceRows: [{ price: 11, count: 6 }, { price: 12, count: 4 }],
    players: [
      { slots: 1, gender: "男", isFemale: false, plusCount: 0, isCompanion: false },
      { slots: 1, gender: "女", isFemale: true, plusCount: 0, isCompanion: false },
      { slots: 1, gender: "不详", isFemale: false, plusCount: 0, isCompanion: true },
      { slots: 1, gender: "女", isFemale: true, plusCount: 0, isCompanion: true },
      { slots: 8, gender: "女", isFemale: false, plusCount: 7, isCompanion: false },
      { slots: 2, gender: "女", isFemale: true, plusCount: 2, isCompanion: false },
      { slots: 0, gender: "女", isFemale: true, plusCount: 0, isCompanion: false },
    ],
  },
  // Duplicate session id must be ignored.
  {
    id: 101,
    date: "2026-10-10",
    courtCount: 9,
    shuttleCount: 99,
    players: [{ slots: 10, gender: "男" }],
  },
  // Invalid date must be ignored.
  { id: 102, date: "invalid-date", courtCount: 5, shuttleCount: 5, players: [{ slots: 5, gender: "男" }] },
  // 2026-11 intentionally omitted to verify gap handling on 2026-12.
  {
    id: 103,
    date: "2026-12-05",
    courtCount: 1.5,
    courtPriceRows: [{ price: 70, count: 1 }, { price: 35, count: 1, hours: 1.5 }],
    shuttleCount: 7,
    players: [
      { slots: 2, gender: "男" },
      { slots: 1, gender: "女" },
    ],
  },
  {
    id: 104,
    date: "2027-01-03",
    courtCount: 1,
    shuttleCount: 5,
    players: [
      { slots: 1, gender: "不详" },
      { slots: 1, isFemale: true },
    ],
  },
];
const overviewBefore = structuredClone(overviewSessions);
const overview = core.monthlyOverview(overviewSessions, {
  now: "2026-12-30T08:00:00Z",
  courtPricing: globalThis.BadmintonCourtPricing,
});
assert.deepEqual(overviewSessions, overviewBefore, "monthlyOverview must not mutate sessions");
assert.equal(overview.currentMonth, "2026-12");
assert.equal(overview.months.length, 3, "only months with sessions are included");

const oct = overview.months[0];
assert.equal(oct.key, "2026-10");
assert.equal(oct.label, "2026年10月");
assert.equal(oct.shortLabel, "26/10月");
assert.equal(oct.isCurrentMonth, false);
assert.equal(oct.isFirstMonth, true);
assert.equal(oct.previous, null);
assert.equal(oct.previousGap, false);
assert.equal(oct.maleCount, 11, "unknown=1, male=1, legacy female+7=>7, proxy female+2=>2");
assert.equal(oct.femaleCount, 3, "self female=1, companion female=1, legacy female self=1");
assert.equal(oct.totalParticipants, 14);
assert.equal(oct.maleCount + oct.femaleCount, oct.totalParticipants);
assert.equal(oct.courtHours, 6);
assert.equal(oct.shuttleCount, 10, "shuttlePriceRows sum overrides shuttleCount");
assert.equal(oct.hoursPerSix, Math.round((6 * 6 / 14) * 10000) / 10000);
assert.equal(oct.shuttlesPerSix, Math.round((10 * 6 / 14) * 10000) / 10000);
assert.equal(oct.hoursPerPerson, Math.round((6 / 14) * 10000) / 10000);
assert.equal(oct.shuttlesPerPerson, Math.round((10 / 14) * 10000) / 10000);
assert.equal(oct.shuttlesPerHour, Math.round((10 / 6) * 10000) / 10000);

const dec = overview.months[1];
assert.equal(dec.key, "2026-12");
assert.equal(dec.isCurrentMonth, true);
assert.equal(dec.isFirstMonth, false);
assert.equal(dec.previousGap, true);
assert.equal(dec.previousMonthKey, "2026-11");
assert.deepEqual(dec.previous, {
  totalParticipants: 0, maleCount: 0, femaleCount: 0, courtHours: 0, shuttleCount: 0,
  hoursPerPerson: null, shuttlesPerPerson: null, hoursPerSix: null, shuttlesPerSix: null, shuttlesPerHour: null,
});
assert.equal(dec.courtHours, 4.5, "supports half-hour courtPriceRows");
assert.equal(dec.shuttleCount, 7);
assert.equal(dec.maleCount, 2);
assert.equal(dec.femaleCount, 1);
assert.equal(dec.hoursPerSix, 9);
assert.equal(dec.shuttlesPerSix, 14);
assert.equal(dec.hoursPerPerson, 1.5);
assert.equal(dec.shuttlesPerPerson, Math.round((7 / 3) * 10000) / 10000);
assert.equal(dec.shuttlesPerHour, Math.round((7 / 4.5) * 10000) / 10000);

// Extreme zero-participant and zero-hour month safely returns null ratios.
const edgeOverview = core.monthlyOverview([
  { id: 901, date: "2026-09-01", courtCount: 0, shuttleCount: 5, players: [] },
], { now: "2026-09-10T00:00:00Z", courtPricing: globalThis.BadmintonCourtPricing });
assert.equal(edgeOverview.months[0].hoursPerPerson, null);
assert.equal(edgeOverview.months[0].shuttlesPerPerson, null);
assert.equal(edgeOverview.months[0].hoursPerSix, null);
assert.equal(edgeOverview.months[0].shuttlesPerSix, null);
assert.equal(edgeOverview.months[0].shuttlesPerHour, null);

// Real-world ratio check matching December snapshot (420 : 185.5 : 429).
const decReal = core.monthlyOverview([
  { id: 902, date: "2026-12-01", courtPriceRows: [{ price: 70, count: 1, hours: 185.5 }], shuttleCount: 429, players: [{ slots: 420, gender: "男" }] },
], { now: "2026-12-30T08:00:00Z", courtPricing: globalThis.BadmintonCourtPricing }).months[0];
assert.equal(decReal.hoursPerSix, 2.65);
assert.equal(decReal.shuttlesPerSix, 6.1286);
assert.equal(decReal.hoursPerPerson, 0.4417);
assert.equal(decReal.shuttlesPerPerson, 1.0214);
assert.equal(decReal.shuttlesPerHour, 2.3127);

const jan = overview.months[2];
assert.equal(jan.key, "2027-01");
assert.equal(jan.shortLabel, "27/1月");
assert.equal(jan.previousGap, false);
assert.equal(jan.previousMonthKey, "2026-12", "cross-year previous month points to December");
assert.equal(jan.previous.totalParticipants, 3);
assert.equal(jan.previous.courtHours, 4.5);
assert.equal(jan.maleCount, 1, "missing gender defaults to unknown -> male");
assert.equal(jan.femaleCount, 1, "isFemale without gender counts as female");

// Same-year short labels drop the year prefix.
const singleYear = core.monthlyOverview([
  { id: 1, date: "2026-07-01", courtCount: 1, shuttleCount: 3, players: [{ slots: 1, gender: "男" }] },
  { id: 2, date: "2026-08-01", courtCount: 1, shuttleCount: 4, players: [{ slots: 1, gender: "女" }] },
], { now: "2026-08-10T00:00:00Z", courtPricing: globalThis.BadmintonCourtPricing });
assert.deepEqual(singleYear.months.map((m) => m.shortLabel), ["7月", "8月"]);
assert.equal(singleYear.months[1].isCurrentMonth, true);

// Exercise view switch, monthly sorting, and drill-down back to members view.
const mockNode = (tagName = "div") => {
  const classes = new Set();
  return {
    tagName, children: [], dataset: {}, style: {}, attrs: {}, events: {}, hidden: false,
    scrollTop: 0, scrollLeft: 0, scrollWidth: 0, clientWidth: 0, ownText: "", className: "",
    get textContent() { return this.ownText + this.children.map((c) => c.textContent).join(""); },
    set textContent(v) { this.ownText = String(v); this.children = []; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.ownText = ""; this.children = items; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    addEventListener(k, fn) { this.events[k] = fn; },
    classList: {
      add(k) { classes.add(k); }, remove(k) { classes.delete(k); },
      contains(k) { return classes.has(k); },
      toggle(k, on) { if (on) classes.add(k); else classes.delete(k); },
    },
  };
};
const mEls = Object.fromEntries([
  "calendarDetailMembersTab", "calendarDetailMonthlyTab", "calendarDetailPeriodControls",
  "calendarDetailMonthlyHint", "calendarDetailTableWrap", "calendarDetailMonthlyPanel",
  "calendarDetailMonthlyChartSection", "calendarDetailMonthlyLegend",
  "calendarDetailMonthlyChart", "calendarDetailMonthlyTableWrap",
].map((k) => [k, mockNode()]));
mEls.calendarDetailMonthlyChartSection.querySelectorAll = () => [];
const mState = {
  sessions: overviewSessions,
  calendarDetailScope: core.monthScope(2026, 10),
  calendarDetailView: "members",
  calendarMonthlyMetric: "totalParticipants",
  calendarMonthlySort: { key: "month", dir: "desc" },
  calendarMonthlyColumnOrder: ["month", "totalParticipants", "maleCount", "femaleCount", "courtHours", "shuttleCount", "ratioSix"],
  calendarMonthlyRows: [],
};
let detailRenders = 0;
const mUi = loadPaymentFunctions([
  "syncCalendarDetailViewUI", "setCalendarDetailView", "openCalendarMonthFromOverview",
  "setCalendarMonthlyMetric", "toggleCalendarMonthlySort", "sortCalendarMonthlyRows",
  "getOrderedCalendarMonthlyColumns",
  "formatMonthlyFixed2",
  "formatMonthlyMetricDelta", "formatCalendarDetailPercent", "formatCalendarDetailChange",
  "getCalendarDetailChangeClass", "createSvgElement", "renderCalendarMonthlyChartLegend",
  "renderCalendarMonthlyChart", "createCalendarMonthlySortButton", "renderCalendarMonthlyTable",
  "renderCalendarMonthlyOverview",
], {
  state: mState, els: mEls, CalendarStatistics: core, CourtPricing: globalThis.BadmintonCourtPricing,
  draggedCalendarMonthlyColumnKey: null,
  CALENDAR_MONTHLY_COLUMNS: [
    { key: "month", label: "月份", numeric: false, sortKey: "month" },
    { key: "totalParticipants", label: "总人次", numeric: true, sortKey: "totalParticipants", unit: "" },
    { key: "maleCount", label: "男性人次", numeric: true, sortKey: "maleCount", unit: "", share: true },
    { key: "femaleCount", label: "女性人次", numeric: true, sortKey: "femaleCount", unit: "", share: true },
    { key: "courtHours", label: "场地总时长", numeric: true, sortKey: "courtHours", unit: "小时" },
    { key: "shuttleCount", label: "用球总数", numeric: true, sortKey: "shuttleCount", unit: "个" },
    { key: "ratioSix", label: "人:时:球", numeric: true, sortKey: "shuttlesPerSix", title: "按每 6 人折算：6 人 : 场地时长(小时) : 用球数(个)；点击按人均用球排序" },
  ],
  formatCompactNumber: (n) => {
    const r = Math.round(Number(n) * 100) / 100;
    return Number.isInteger(r) ? String(r) : String(r);
  },
  document: {
    createElement: mockNode,
    createElementNS: (_ns, tag) => mockNode(tag),
    createTextNode: (v) => { const n = mockNode("#text"); n.textContent = v; return n; },
  },
  renderCalendarDetailStatistics: () => { detailRenders++; },
});
mUi.setCalendarDetailView("monthly");
assert.equal(mEls.calendarDetailTableWrap.hidden, true);
assert.equal(mEls.calendarDetailMonthlyPanel.hidden, false);
assert.equal(mEls.calendarDetailPeriodControls.hidden, true);
assert.equal(mEls.calendarDetailMonthlyHint.hidden, false);
assert.match(mEls.calendarDetailMonthlyHint.textContent, /共 3 个月/);
assert.equal(mState.calendarMonthlyRows.length, 3);
assert.equal(mEls.calendarDetailMonthlyChart.children[0].tagName, "svg");
const tbodyRows = mEls.calendarDetailMonthlyTableWrap.children[0].children[1].children;
assert.deepEqual(tbodyRows.map((tr) => tr.children[0].children[0].children[0].textContent), ["2027年1月", "2026年12月", "2026年10月"], "default sort shows latest month first");
assert.equal(tbodyRows[0].children.length, 7, "includes seventh ratioSix column");
const decRatioCell = tbodyRows[1].children[6];
assert.equal(decRatioCell.dataset.columnKey, "ratioSix");
assert.match(decRatioCell.textContent, /6 : 9\.00 : 14\.00/);
assert.doesNotMatch(decRatioCell.textContent, /个\/h/, "ratioSix cell must omit per-hour shuttle text");
mState.calendarMonthlyColumnOrder = [...mState.calendarMonthlyColumnOrder].reverse();
mUi.renderCalendarMonthlyTable(mState.calendarMonthlyRows);
assert.deepEqual(
  mEls.calendarDetailMonthlyTableWrap.children[0].children[0].children[0].children.map((th) => th.dataset.columnKey),
  mState.calendarMonthlyColumnOrder,
  "monthly table headers follow reordered columns",
);
assert.deepEqual(
  mEls.calendarDetailMonthlyTableWrap.children[0].children[1].children[0].children.map((td) => td.dataset.columnKey),
  mState.calendarMonthlyColumnOrder,
  "monthly table cells follow reordered columns",
);
mState.calendarMonthlyColumnOrder = [...mState.calendarMonthlyColumnOrder].reverse();
mUi.renderCalendarMonthlyTable(mState.calendarMonthlyRows);
assert.equal(
  mEls.calendarDetailMonthlyTableWrap.children[0].children[0].children[0].children[0].draggable,
  true,
  "monthly table headers are draggable",
);
mUi.toggleCalendarMonthlySort("shuttlesPerSix");
const sortedByRatio = mEls.calendarDetailMonthlyTableWrap.children[0].children[1].children;
assert.equal(sortedByRatio[0].children[0].children[0].children[0].textContent, "2027年1月", "Jan has 15 shuttles per 6 vs Dec 14 vs Oct 4.29");
mUi.toggleCalendarMonthlySort("totalParticipants");
const sortedByTotal = mEls.calendarDetailMonthlyTableWrap.children[0].children[1].children;
assert.equal(sortedByTotal[0].children[0].children[0].children[0].textContent, "2026年10月");
mUi.setCalendarMonthlyMetric("courtHours");
assert.equal(mState.calendarMonthlyMetric, "courtHours");
assert.match(mEls.calendarDetailMonthlyLegend.textContent, /场地总时长/);
mUi.setCalendarMonthlyMetric("shuttleCount");
assert.match(mEls.calendarDetailMonthlyLegend.textContent, /用球总数/);
mUi.setCalendarMonthlyMetric("hoursPerPerson");
assert.equal(mState.calendarMonthlyMetric, "hoursPerPerson");
assert.match(mEls.calendarDetailMonthlyLegend.textContent, /人均时长/);
mUi.setCalendarMonthlyMetric("shuttlesPerPerson");
assert.equal(mState.calendarMonthlyMetric, "shuttlesPerPerson");
assert.match(mEls.calendarDetailMonthlyLegend.textContent, /人均用球/);
mUi.setCalendarMonthlyMetric("shuttlesPerHour");
assert.equal(mState.calendarMonthlyMetric, "shuttlesPerHour");
assert.match(mEls.calendarDetailMonthlyLegend.textContent, /每小时用球/);
mUi.openCalendarMonthFromOverview(2026, 12);
assert.equal(mState.calendarDetailView, "members");
assert.deepEqual(mState.calendarDetailScope, { kind: "month", year: 2026, month: 12 });
assert.equal(mEls.calendarDetailTableWrap.hidden, false);
assert.equal(mEls.calendarDetailMonthlyPanel.hidden, true);
assert.equal(detailRenders, 1);

assert.match(html, /id="calendarDetailMembersTab"/);
assert.match(html, /id="calendarDetailMonthlyTab"/);
assert.match(html, /id="calendarDetailMonthlyPanel"/);
assert.match(html, /id="calendarDetailMonthlyChart"/);
assert.match(html, /id="calendarDetailMonthlyTableWrap"/);
assert.match(html, /data-metric="hoursPerPerson"/);
assert.match(html, /data-metric="shuttlesPerPerson"/);
assert.match(html, /data-metric="shuttlesPerHour"/);
assert.match(html, /key: "ratioSix"/);
assert.doesNotMatch(html, /CALENDAR_MONTHLY_COLUMNS\s*=\s*\[[\s\S]*?球局场次/, "monthly overview omits session count column per user preference");
console.log("Monthly overview passed: gender rules, legacy plus rows, half-hour totals, shuttle rows, dedupe, gap & cross-year deltas, 6-person ratios, per-person/hour metrics, sorting, metric switching, and drill-down.");
