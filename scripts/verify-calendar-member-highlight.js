import assert from "node:assert/strict";
import "../level-groups.js";
import { loadPaymentFunctions, paymentHtml } from "./payment-test-helpers.js";

function element(tag = "div") {
  let text = "";
  const el = {
    tagName: tag.toUpperCase(), children: [], className: "", dataset: {}, attrs: {}, events: {},
    style: new Map(),
    get textContent() { return text + this.children.map((child) => child.textContent).join(""); },
    set textContent(value) { text = value; this.children = []; },
    append(...children) { this.children.push(...children); children.forEach((child) => { child.parentElement = this; }); },
    replaceChildren(...children) { text = ""; this.children = []; this.append(...children); },
    setAttribute(key, value) { this.attrs[key] = String(value); },
    getAttribute(key) { return this.attrs[key]; },
    addEventListener(event, handler) { this.events[event] = handler; },
    querySelectorAll(selector) {
      return descendants(this).slice(1).filter((child) => selector.startsWith(".calendar-day[")
        ? child.classList.contains("calendar-day") && child.dataset.date
        : child.classList.contains("calendar-member-name") && child.dataset.memberKey
          && (!selector.includes("aria-pressed") || child.attrs["aria-pressed"] === "true"));
    },
    closest() {
      if (["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA"].includes(this.tagName)
        || this.attrs.role === "button" || this.attrs.contenteditable === "true") return this;
      return this.parentElement?.closest() || null;
    },
  };
  el.style.setProperty = el.style.set.bind(el.style);
  el.style.removeProperty = el.style.delete.bind(el.style);
  el.classList = {
    contains(name) { return el.className.split(" ").includes(name); },
    toggle(name, on) {
      const classes = new Set(el.className.split(" ").filter(Boolean));
      if (on) classes.add(name); else classes.delete(name);
      el.className = [...classes].join(" ");
    },
  };
  return el;
}
const descendants = (el) => [el, ...el.children.flatMap(descendants)];
const byClass = (el, name) => descendants(el).filter((child) => child.classList.contains(name));
const row = (id, extra = {}) => ({
  playerId: id, ownerPlayerId: id, ownerName: id === 2 ? "阿11" : "choi", playerName: id === 2 ? "阿11" : "choi",
  isCompanion: false, slots: 1, plusCount: 0, amount: 20, ...extra,
});
const session = (id, date, players) => ({ id, date, players, venue: "广羽", courtCount: 1, courtFee: 70 });
const sessions = [
  session(1, "2026-11-01", [row(1, { level: "4.5级" }), row(2, { level: "1级" }), row(7), row(1, { isCompanion: true, playerId: null })]),
  session(2, "2026-11-02", [row(1, { isCompanion: true, playerId: null, playerName: "choi+1", level: "3.5级" })]),
  session(3, "2026-11-03", [row(1, { slots: 0, amount: 0 }), row(1, { isCompanion: true, playerId: null })]),
  session(4, "2026-11-04", [row(1, { slots: 2, plusCount: 2, level: "4级" })]),
  session(5, "2026-11-05", [row(1, { slots: 3, plusCount: 2, level: "2.5级" })]),
  session(6, "2026-11-05", [row(1, { level: "2.5级" }), row(1, { isCompanion: true, playerId: null, level: "1.5级" })]),
  session(7, "2026-11-06", [row(3)]), // Same display name, different member identity.
  session(8, "2026-11-07", [row(1, { amount: 0 })]), // A free attendance still counts.
  session(9, "2026-10-31", [row(1)]),
  session(10, "2026-12-01", [row(1, { ownerName: "旧昵称" })]),
  session(11, "2026-11-08", [row(null, { ownerName: " Ａｎｎ ", playerName: "Ａｎｎ" })]),
  session(12, "2026-11-09", [row(null, { ownerName: "Ann", isCompanion: true })]),
  session(13, "2026-11-10", []),
  session(14, "2026-11-11", [row(1, { slots: "2", plusCount: "1" })]),
  session(15, "2026-12-03", [row(4, { level: "3级" })]),
  session(16, "2026-11-12", [row(5, { isCompanion: true, playerId: null })]),
];
const originalSessions = structuredClone(sessions);
const state = {
  sessions, readOnly: true,
  players: [
    { id: 1, name: "choi,旧昵称", level: "1.5级" }, { id: 2, name: "阿11", level: "2级" }, { id: 3, name: "choi", level: "1级" },
    { id: 4, name: "本月首次出现", level: "0.5级" }, { id: 5, name: "只代报名", level: "1.5级" },
    { id: 6, name: "从未出勤", level: "1级" }, { id: 7, name: "未知等级", level: "不详" },
  ],
  levelGroups: [{ name: "入门组", min: 0.5, max: 1.5 }, { name: "进阶", min: 2, max: 2.5 }, { name: "单级", min: 3, max: 3 }],
  calendar: { year: 2026, month: 11, selectedDates: ["2026-11-05"], highlightedMembers: new Map(), levelGroupName: "", highlightPointerStartedOnControl: false },
};
const els = Object.fromEntries([
  "calendarGrid", "calendarDayRecords", "calendarLevelFilter", "calendarLevelLabel", "calendarLevelName", "calendarLevelRange", "calendarLevelPicker",
].map(key => [key, element()]));
els.calendarLevelLabel.append(els.calendarLevelName, els.calendarLevelRange);
const ui = loadPaymentFunctions([
  "calendarHighlightTargetIsControl", "handleCalendarHighlightPointerDown", "clearCalendarMemberHighlightOnBlank",
  "collectCalendarHighlights", "refreshCalendarHighlights", "refreshCalendarMemberButtons", "toggleCalendarMemberHighlight",
  "formatCalendarLevelRange", "renderCalendarLevelOptions", "selectCalendarLevelGroup",
  "calendarMonthIndex", "calendarMonthFromIndex", "getCalendarRangeStartDate", "getCalendarRangeEndDate", "getLocalDateString",
  "createCalendarMemberLabel", "createAggregateCalendarCard", "createCalendarRecordCard", "setCalendarRecordMetaText",
  "getSessionOwnerKey", "projectSessionParticipants", "normalizePlayerId", "getPlayerById", "normalizeAlias",
  "splitAliases", "firstName", "paymentDisplayName", "formatMoney",
], {
  state, els, LevelGroups: globalThis.BadmintonLevelGroups, collator: new Intl.Collator("zh-CN"),
  document: { createElement: element, createTextNode(text) { const el = element("#text"); el.textContent = text; return el; } },
  buildCalendarSummaryLine: () => "原有费用汇总", openCalendarDetailModal() {},
});
const dates = (key) => [...ui.collectCalendarHighlights(sessions, new Map([[key, key]])).keys()].sort();
const choiDates = ["2026-10-31", "2026-11-01", "2026-11-05", "2026-11-07", "2026-11-11", "2026-12-01"];
assert.deepEqual(dates("player:1"), choiDates, "Only actual self-attendance counts, across months and multiple sessions");
assert.deepEqual(dates("player:2"), ["2026-11-01"]);
assert.deepEqual(dates("player:3"), ["2026-11-06"], "Never match a different member by display name");
assert.deepEqual(dates("name:ann"), ["2026-11-08"], "Historical name-only identities retain normalization but exclude companions");
assert.deepEqual(dates(undefined), []);
assert.deepEqual(dates("player:999"), []);

for (const date of [...new Set(sessions.map((s) => s.date))]) {
  const cell = element("button");
  cell.className = "calendar-day";
  cell.dataset.date = date;
  cell.dataset.summaryLabel = date;
  if (date === "2026-11-05") cell.classList.toggle("selected", true);
  if (date === "2026-11-07") cell.classList.toggle("today", true);
  els.calendarGrid.append(cell);
}
const aggregate = ui.createAggregateCalendarCard(sessions, "11月合计");
const daily = ui.createCalendarRecordCard(sessions[0], "第1场 · 广羽");
els.calendarDayRecords.append(aggregate, daily);
const labels = byClass(els.calendarDayRecords, "calendar-record-player");
const originalLabels = labels.map((el) => el.textContent);
const buttons = () => byClass(els.calendarDayRecords, "calendar-member-name");
const memberButton = (key) => buttons().find((el) => el.dataset.memberKey === key);
const highlightedDates = () => byClass(els.calendarGrid, "member-highlighted").map((el) => el.dataset.date).sort();
const selectedDate = () => byClass(els.calendarGrid, "selected").map((el) => el.dataset.date);
const click = (target) => {
  ui.handleCalendarHighlightPointerDown({ target });
  target.events.click?.({ target });
  ui.clearCalendarMemberHighlightOnBlank({ target });
};
click(memberButton("player:1"));
assert.deepEqual(highlightedDates(), choiDates);
assert.ok(buttons().filter((el) => el.dataset.memberKey === "player:1").every((el) => el.attrs["aria-pressed"] === "true"), "Repeated names in multiple session cards stay in sync");
assert.equal(memberButton("player:2").attrs["aria-pressed"], "false");
assert.equal(memberButton("player:1").attrs["aria-controls"], "calendarGrid");
assert.equal(memberButton("player:1").type, "button");
assert.deepEqual(byClass(els.calendarDayRecords, "calendar-record-player"), labels, "Highlighting must not rebuild or move the detail rows");
assert.deepEqual(labels.map((el) => el.textContent), originalLabels, "Names, amounts and sorting must remain unchanged");
assert.deepEqual(selectedDate(), ["2026-11-05"]);
assert.deepEqual(state.calendar.selectedDates, ["2026-11-05"], "Attendance highlighting is not a date selection/filter");
assert.equal(byClass(els.calendarGrid, "today").length, 1);
assert.equal(ui.createCalendarMemberLabel({ key: "player:1", name: "choi", amount: 20 }).children[0].attrs["aria-pressed"], "true", "New daily/monthly detail rows retain the selection");

click(memberButton("player:2"));
assert.deepEqual(highlightedDates(), choiDates, "Multiple selections coexist across the calendar");
const cell = date => els.calendarGrid.children.find(button => button.dataset.date === date);
const both = cell("2026-11-01"), one = cell("2026-11-05");
assert.equal(both.dataset.memberCount, "2人");
assert.equal(one.dataset.memberCount, "1人", "One person in multiple sessions contributes once per date");
const depth = day => parseFloat(day.style.get("--calendar-attendance-depth"));
assert.ok(depth(both) - depth(one) >= 30, "One and two attendees must have visually distinct fills");
assert.equal(memberButton("player:1").attrs["aria-pressed"], "true");
assert.equal(memberButton("player:2").attrs["aria-pressed"], "true");

const twoPersonDepth = depth(both);
click(memberButton("player:7"));
assert.equal(both.dataset.memberCount, "3人");
assert.ok(depth(both) - twoPersonDepth >= 15, "The third attendee further darkens the entire cell");
assert.match(both.attrs["aria-label"], /已选成员到场 3 人/);
click(memberButton("player:7"));

click(memberButton("player:2"));
assert.deepEqual(highlightedDates(), choiDates, "Clicking a selected name removes just that person");
assert.deepEqual([...state.calendar.highlightedMembers.keys()], ["player:1"]);
const blank = element();
click(blank);
assert.deepEqual(highlightedDates(), [], "Clicking non-interactive calendar whitespace cancels");
assert.ok(buttons().every((el) => el.attrs["aria-pressed"] === "false"));
assert.deepEqual(selectedDate(), ["2026-11-05"], "Blank cancellation must not clear the user's selected dates");

click(memberButton("player:1"));
for (const tag of ["button", "a", "input", "select", "textarea"]) {
  const control = element(tag), nested = element("span");
  control.append(nested);
  click(nested);
  assert.ok(state.calendar.highlightedMembers.has("player:1"), "Calendar controls and their children retain highlights");
}
const venue = element("span"); venue.setAttribute("role", "button"); click(venue);
assert.ok(state.calendar.highlightedMembers.has("player:1"));
ui.handleCalendarHighlightPointerDown({ target: els.calendarGrid.children[0] });
ui.clearCalendarMemberHighlightOnBlank({ target: els.calendarGrid });
assert.ok(state.calendar.highlightedMembers.has("player:1"), "A rectangular date drag's synthetic blank click keeps highlights");

state.calendar.month = 12;
const newDate = element("button"); newDate.className = "calendar-day ghost"; newDate.dataset.date = "2026-12-01";
els.calendarGrid.append(newDate);
ui.refreshCalendarHighlights();
assert.ok(state.calendar.highlightedMembers.has("player:1"), "Month navigation retains the selected member");
assert.ok(newDate.classList.contains("member-highlighted"), "Newly rendered and ghost-month cells must also highlight");
state.sessions = sessions.filter((s) => s.id !== 10);
ui.refreshCalendarHighlights();
assert.ok(!newDate.classList.contains("member-highlighted"), "Deleted/updated attendance must not leave stale highlights");
assert.equal(newDate.title, "");
state.sessions = sessions;
state.calendar.highlightedMembers.clear();
ui.refreshCalendarHighlights();
assert.deepEqual(highlightedDates(), []);
assert.equal(ui.createCalendarMemberLabel({ key: "unresolved:1", name: "未知成员", amount: 5 }).textContent, "未知成员（5.00元）");
assert.equal(ui.createCalendarMemberLabel({ key: "unresolved:1", name: "未知成员", amount: 5 }).children.length, 0, "Unresolved identities must not match unrelated unknown members");

ui.renderCalendarLevelOptions();
assert.deepEqual(els.calendarLevelFilter.children.map(option => [option.value, option.textContent]), [
  ["", "清除等级筛选"], ["入门组", "入门组（0.5级~1.5级）"], ["进阶", "进阶（2级~2.5级）"], ["单级", "单级（3级）"],
]);
state.calendar.month = 11;
els.calendarDayRecords.replaceChildren(ui.createAggregateCalendarCard(sessions.filter(item => item.date.startsWith("2026-11")), "11月合计"));
click(memberButton("player:2"));
ui.selectCalendarLevelGroup("入门组");
assert.equal(els.calendarLevelLabel.textContent, "入门组（0.5级~1.5级）");
assert.equal(els.calendarLevelLabel.hidden, false);
assert.ok(els.calendarLevelPicker.classList.contains("is-active"));
assert.equal(memberButton("player:1").attrs["aria-pressed"], "true", "Use the current database level despite a higher historic grade");
assert.equal(memberButton("player:2").attrs["aria-pressed"], "false", "An old level does not qualify a member after they moved groups");
assert.equal(memberButton("player:5").attrs["aria-pressed"], "false", "A guest-only payer did not attend");
assert.equal(memberButton("player:7").attrs["aria-pressed"], "false", "Unknown database levels are not in any saved range");
assert.equal(memberButton("player:4"), undefined, "A member with no November record is absent from the current details");
assert.ok(state.calendar.highlightedMembers.has("player:4"), "All database members in the range are included for attendance lookup");
assert.equal(cell("2026-11-12").dataset.memberCount, undefined);
assert.equal(cell("2026-12-03").dataset.memberCount, "1人", "The next month's attendee is included without another selection");

state.calendar.month = 12;
els.calendarDayRecords.replaceChildren(ui.createAggregateCalendarCard(sessions.filter(item => item.date.startsWith("2026-12")), "12月合计"));
ui.refreshCalendarHighlights();
assert.equal(memberButton("player:4").attrs["aria-pressed"], "true", "Changing months checks first-time visible attendees");
assert.equal(els.calendarLevelFilter.value, "入门组");
click(memberButton("player:4"));
assert.equal(els.calendarLevelLabel.hidden, true);
assert.deepEqual([...state.calendar.highlightedMembers.keys()], ["player:1"], "A manual adjustment starts with the visible checked members");
assert.equal(cell("2026-12-03").dataset.memberCount, undefined);
ui.selectCalendarLevelGroup("入门组");
ui.selectCalendarLevelGroup("");
assert.equal(els.calendarLevelLabel.hidden, true);
assert.deepEqual(highlightedDates(), []);

assert.deepEqual(sessions, originalSessions, "The feature must not mutate any saved attendance, identity, or amount");

const reset = paymentHtml.slice(paymentHtml.indexOf("    function openCalendarModal("), paymentHtml.indexOf("    function shiftCalendarMonth("));
assert.match(reset, /highlightedMembers: new Map\(\)/, "Reopening the calendar clears selected members");
const render = paymentHtml.slice(paymentHtml.indexOf("    function renderCalendar("), paymentHtml.indexOf("    function ensureCalendarMonthRendered("));
assert.match(render, /refreshCalendarHighlights\(\)/, "Every grid rerender reapplies highlights");
assert.match(render, /renderCalendarLevelOptions\(\)/);
assert.match(paymentHtml, /<label id="calendarLevelPicker"[^>]*>[\s\S]*?data-lucide="list-filter"[\s\S]*?<select id="calendarLevelFilter"/);
assert.match(paymentHtml, /calendarLevelFilter\.addEventListener\("change", \(\) => selectCalendarLevelGroup/);
assert.doesNotMatch(paymentHtml, /calendarGradeToggle|data-average-grade|showAverageGrade/);
assert.match(paymentHtml, /calendarModal\.addEventListener\("pointerdown", handleCalendarHighlightPointerDown, \{ capture: true \}\)/);
assert.match(paymentHtml, /calendarModal\.addEventListener\("click", clearCalendarMemberHighlightOnBlank\)/);
assert.match(paymentHtml, /\.calendar-day\.member-highlighted\s*\{\s*background: color-mix\([^}]*--calendar-attendance-depth/, "The entire cell uses the attendance intensity");
assert.match(paymentHtml, /\.calendar-day\.member-highlighted:not\(\.selected\):not\(\.today\)/, "Preserve selected-date and today borders");
assert.match(paymentHtml, /\.calendar-record-player \.calendar-member-name\s*\{[^}]*min-height: 0;[^}]*padding: 0;[^}]*border: 0;[^}]*font: inherit;/);
assert.ok(paymentHtml.indexOf("    .calendar-day.member-highlighted {") > paymentHtml.indexOf("      .calendar-day.has-bookings {"), "Member highlight backgrounds must win over the mobile booking background");
const selectedNameStyle = paymentHtml.match(/\.calendar-record-player \.calendar-member-name\[aria-pressed="true"\]\s*\{([^}]+)\}/)?.[1];
assert.ok(selectedNameStyle, "Selected member names need a dedicated style that overrides the plain-text button reset");
assert.match(selectedNameStyle, /background: var\(--amber\)/, "Selected names get a strong amber fill, not just an underline");
assert.match(selectedNameStyle, /color: var\(--panel\)/, "Selected names use contrasting light text");
assert.doesNotMatch(selectedNameStyle, /(?:padding|margin|font(?:-size|-weight)?|line-height|display|width|height)\s*:/, "Name emphasis must not change layout, typography or wrapping");
console.log("Calendar highlights verified: clearly separated attendance colors, member multi-select, saved level groups, current levels, cross-month arrivals, guest-only exclusions, and manual overrides.");
