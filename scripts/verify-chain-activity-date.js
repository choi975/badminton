import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "../session-planner-core.js";
import "../chain-activity-date.js";
const dates = globalThis.BadmintonChainActivityDate;
const parse = (text, today = "2026-11-11", referenceDate = today) => dates.parse(text, { today, referenceDate });
for (const text of ["活动时间：11-09 (周一) 19:00 ~ 22:00", "活动时间: 11/9（星期一）19:00-22:00", "活动日期：11月9日", "活动时间：2026-11-09 19:00 ~ 22:00", "活动时间：2026年11月9日", "活动时间：2026.11.9", "活动时间：２０２６－１１－０９ （周一）"]) {
  assert.equal(parse(text).date, "2026-11-09", text);
  assert.equal(Boolean(parse(text).needsConfirmation), false, "Unambiguous same-year dates need no interruption");
}
assert.equal(parse("活动时间：2025/11/09 (周日)").date, "2025-11-09", "An explicit year always wins");
assert.equal(parse("活动时间：11-09 (周日)", "2026-11-11", "2025-11-09").date, "2025-11-09", "Editing an older record preserves its year");
assert.equal(parse("活动时间：11-09 (周二)").needsConfirmation, true, "A weekday mismatch needs confirmation, not silent date arithmetic");
assert.equal(parse("活动时间：11-09 (周二)").date, "2026-11-09");
assert.equal(parse("活动时间：12-31", "2027-01-02").date, "2026-12-31");
assert.equal(parse("活动时间：12-31", "2027-01-02").needsConfirmation, true);
assert.equal(parse("活动时间：1月2日", "2026-12-30").date, "2027-01-02");
assert.equal(parse("活动时间：1月2日", "2026-12-30").needsConfirmation, true);
assert.equal(parse("活动时间：06-01").date, "2026-06-01", "Ordinary dates default to the current year");
for (const text of ["活动时间：2026-02-30", "活动时间：13-09", "活动时间：11-00", "活动时间：19:00 ~ 22:00", "活动时间：2026-99-99", "活动时间：0000-11-09", "活动时间：2026-11-310"]) assert.equal(parse(text).status, "invalid", text);
assert.equal(parse("活动时间：2024-02-29 (星期四)").date, "2024-02-29");
assert.equal(parse("活动时间：11-09 ~ 11-10").status, "ambiguous");
assert.equal(parse("活动时间：11-09\n活动时间：11-10").status, "ambiguous");
assert.equal(parse("活动时间：11-09\n活动日期：2026-11-09").date, "2026-11-09");
for (const text of ["", "周一 11-09\nAA费用：11.09元\n1. 【3级】某人", "活动地点：11-09馆"]) assert.equal(parse(text).status, "missing", "Only activity date/time metadata is authoritative");
assert.equal(dates.weekday("2026-11-09"), "周一");
assert.equal(dates.metadata("  活动时间：２０２６－１１－０９ \r\n1. A"), dates.metadata("活动时间:2026-11-09\n1. B"), "Roster-only edits retain a manual date decision");

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8").replaceAll("\r\n", "\n");
function source(name) {
  const start = html.search(new RegExp("    (?:async )?function " + name + "\\("));
  assert.ok(start >= 0, name);
  return html.slice(start, html.indexOf("\n    }", start) + 6);
}
const state = { chainActivityDate: "2026-11-09", currentPaymentRecord: { courtCount: 1, courtFee: 70, shuttlePrice: 10, shuttleCount: 0, players: [] } };
const submitted = [];
const noop = () => {};
const context = vm.createContext({ state, getBeijingDateString: () => "2026-11-11", els: { paymentRecordBtn: {} },
  setSync: noop, saveSessionRequest: async (path, body) => { submitted.push({ path, body }); return { session: { id: 1 } }; },
  upsertSession: noop, applyEdcBalanceResponse: () => "", finishSessionSaveFollowups: noop, applyGroupAttemptResponse: noop,
  closeModal: noop, renderTable: noop, appendTodoCounterMessage: noop, toast: noop,
  hasUnknownShuttleType: () => false,
});
vm.runInContext(source("getChainActivityDate") + "\n" + source("savePaymentRecordDirect"), context);
assert.equal(context.getChainActivityDate(), "2026-11-09");
await context.savePaymentRecordDirect();
assert.equal(submitted[0].body.date, "2026-11-09", "The direct-save path must use the selected activity date, not today's date");
assert.equal(submitted[0].path, "/api/sessions");
assert.doesNotMatch(html, /trainingAnomalyModal|openTrainingDecision|finishAnomalyTraining/, "The retired training dialog must not remain in the UI or save flow");
for (const shuttlePriceRows of [[], [{ type: "rsl3", price: 11.3, count: 34 }], [{ type: "rsl3", price: 11.3, count: 17 }, { type: "as05", price: 13.5, count: 17 }]]) {
  const shuttleCount = shuttlePriceRows.reduce((sum, row) => sum + row.count, 0);
  state.currentPaymentRecord = { courtCount: 3, courtFee: 210, shuttlePrice: 11.3, shuttleCount, players: [], shuttlePriceRows };
  const before = submitted.length;
  await context.savePaymentRecordDirect();
  assert.equal(submitted.length, before + 1, "Zero, anomalous and mixed usage each save once without a confirmation step");
  const { body } = submitted.at(-1);
  assert.equal(body.trainCourt, true);
  assert.equal(body.trainShuttle, true);
  assert.equal(body.actualShuttleConfirmed, true, "New records accept the primary actual-usage confirmation by default");
  assert.equal(body.shuttleCount, shuttleCount, "Defaults must not alter the submitted actual usage");
  assert.equal(state.currentPaymentRecord, null, "A completed save consumes the current payment result");
}
const savedCount = submitted.length;
state.currentPaymentRecord = { courtCount: 3, courtFee: 210, players: [] };
state.readOnly = true; await context.savePaymentRecordDirect(); state.readOnly = false;
state.sessionSaving = true; await context.savePaymentRecordDirect(); state.sessionSaving = false;
assert.equal(submitted.length, savedCount, "Read-only and duplicate-submit protections remain in place");
state.pendingSessionEdit = { id: 2, date: "2025-11-09" };
assert.equal(context.getChainActivityDate(), "2025-11-09", "An existing record's selected date remains authoritative");
assert.doesNotMatch(html, /recordDateInput/);
assert.match(html, /const reportDate = getChainActivityDate\(\)/);
assert.match(html, /id="chainActivityDateInput" type="date"/);
assert.match(html, /getChainActivityDate\(\) !== getBeijingDateString\(\) \|\| isChainActivityDatePending\(\)/);
assert.match(html, /id="chainActivityDateBar" class="chain-date-bar" hidden/, "Hide the date row before initialization to avoid a flash");
assert.match(html, /\.chain-date-bar\[hidden\]\s*\{\s*display:\s*none;/, "Author grid styles must not override the hidden attribute");
assert.ok(html.includes(".chain-panel--input:has(.chain-date-bar[hidden]) { grid-template-rows: auto minmax(0, 1fr) auto; }"), "Hiding the date removes its grid track without shrinking the roster");
const visibilityState = {};
const visibilityEls = { chainActivityDateBar: {}, chainActivityDateInput: {}, chainActivityDateHint: {} };
let beijingToday = "2026-11-11";
const visibilityContext = vm.createContext({ state: visibilityState, els: visibilityEls, ChainActivityDate: dates,
  getBeijingDateString: () => beijingToday, isChainActivityDatePending: () => false, updateShakePeopleButtonVisibility() {},
});
vm.runInContext(source("getChainActivityDate") + "\n" + source("renderChainActivityDate"), visibilityContext);
function checkDateVisibility(date, hidden, message) {
  visibilityState.chainActivityDate = date;
  visibilityContext.renderChainActivityDate();
  assert.equal(visibilityEls.chainActivityDateBar.hidden, hidden, message);
  assert.equal(visibilityEls.chainActivityDateInput.value, visibilityContext.getChainActivityDate(), "Visibility must not clear or change the actual activity date");
}
checkDateVisibility("", true, "Default today's date is hidden");
checkDateVisibility("2026-11-11", true, "Explicit today's date is hidden");
checkDateVisibility("2026-11-09", false, "Past activity date is visible");
checkDateVisibility("2026-11-12", false, "Future activity date is visible");
visibilityState.chainDateChanging = true;
checkDateVisibility("2026-11-09", false, "Pending selection preserves a non-today date row");
assert.equal(visibilityEls.chainActivityDateInput.disabled, true);
visibilityState.chainDateChanging = false;
checkDateVisibility("2026-11-11", true, "Selecting today again hides the full row");
visibilityState.pendingSessionEdit = { id: 10, date: "2026-11-09" };
checkDateVisibility("2026-11-11", false, "Editing a historical booking uses the booking date for visibility");
visibilityState.pendingSessionEdit.date = "2026-11-11";
checkDateVisibility("2026-11-09", true, "Editing a today booking hides the row even when the draft date differs");
visibilityState.pendingSessionEdit = null;
visibilityState.readOnly = true;
checkDateVisibility("2026-11-09", false, "Read-only backup keeps historical dates visible");
checkDateVisibility("2026-11-11", true, "Read-only backup also hides today's date");
beijingToday = globalThis.BadmintonSessionPlannerCore.date("2026-11-11T16:00:00Z");
assert.equal(beijingToday, "2026-11-12");
checkDateVisibility("2026-11-12", true, "A future date becomes hidden at Beijing midnight, not UTC midnight");
checkDateVisibility("2026-11-11", false, "A pinned former-today date is visible after Beijing midnight");
console.log("Date visibility passed: hidden default/today, visible past/future, unchanged date values, edit precedence, read-only backup, no empty grid track and Beijing midnight.");
console.log("Activity dates passed: labeled formats, Beijing defaults, explicit/old years, cross-year confirmation, invalid/ambiguous dates, weekday checks, selected-date saves, automatic training defaults for zero/anomalous/mixed usage, read-only/duplicate guards and historical training isolation.");
