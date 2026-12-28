import "../roster-review.js";
import "../level-groups.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadPaymentFunctions } from "./payment-test-helpers.js";

const Review = globalThis.BadmintonRosterReview;
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const players = [
  { id: 1, name: "oi", level: "3.5级", gender: "男", affiliation: "球友", updatedAt: "2026-11-02 00:00:00" },
  { id: 2, name: "choi", level: "2.5级", gender: "男", affiliation: "特殊", updatedAt: "2026-11-02 00:00:00" },
  { id: 3, name: "羊", level: "不详", gender: "男", affiliation: "球友", updatedAt: "2026-11-02 00:00:00" },
  { id: 4, name: "Hx7", level: "3级", gender: "男", affiliation: "球友", updatedAt: "2026-11-02 00:00:00" },
  { id: 5, name: "1fan", level: "3级", gender: "男", affiliation: "球友", updatedAt: "2026-11-02 00:00:00" },
  { id: 6, name: "Hx", level: "2级", gender: "男", affiliation: "球友", updatedAt: "2026-11-02 00:00:00" },
  { id: 7, name: "四叶草", level: "3级", gender: "女", affiliation: "球友", updatedAt: "2026-11-02 00:00:00" },
  { id: 154, name: "威", level: "3.5级", gender: "男", affiliation: "特殊" },
  { id: 175, name: "球友甲，威", level: "2.5级", gender: "男", affiliation: "球友" },
  { id: 140, name: "顺景五金", level: "3级", gender: "男", affiliation: "球友" },
  { id: 220, name: "球友乙（小乙）", level: "2级", gender: "男", affiliation: "球友" },
];
const state = { players, plusOverrides: {}, chainEntries: [], readOnly: false, levelGroups: globalThis.BadmintonLevelGroups.normalize(null) };
const names = ["parseChainLine", "parseSharedChainLevelPrefix", "parsePlusEntryMetadata", "cleanChainLine", "findPlayerMatchForLine", "getPlayerById", "normalizePlayerId",
  "getMemberLineSuffix", "getLevelGroupLabel", "extractCompanionOwnerName", "paymentDisplayName", "firstName", "splitAliases", "normalizeAlias", "removeChainAnnotations", "levelRank",
  "buildAliasIndex", "normalizeRepeatedMemberEntries", "resolveChainEntryOwnership", "getChainEntryBaseName", "getChainEntryDisplayName", "getSessionOwnerKey", "projectSessionParticipants", "isRosterGradeReviewNeeded", "buildRosterReviewItems", "buildRosterReviewPlan", "renderRosterReviewRow", "rosterReviewSelect", "rosterReviewField", "rosterReviewOptions", "rosterReviewMemberOptions", "rosterReviewPendingMembers", "materializeRosterReviewResolutions", "escapeHtml"];
const source = names.map(name => {
  const start = html.indexOf(`    function ${name}(`), end = html.indexOf("\n    }", start);
  assert.ok(start >= 0 && end > start, "Production function " + name);
  return html.slice(start, end + 6);
}).join("\n");
const api = new Function("state", "RosterReview", "LevelGroups", "CHAIN_NUMBER_PREFIX", source + `\nreturn { ${names.join(",")} };`)(state, Review, globalThis.BadmintonLevelGroups, /^\s*\d+\s*[\.、\):：-]\s*/);
function roster(lines, overrides = {}) {
  state.plusOverrides = overrides;
  state.chainEntries = lines.map((line, index) => api.parseChainLine(line, index, api.buildAliasIndex(), "row-" + index, overrides["row-" + index]));
  api.normalizeRepeatedMemberEntries(state.chainEntries);
  api.resolveChainEntryOwnership(state.chainEntries, api.buildAliasIndex());
  return state.chainEntries;
}
function member(item, id, mode = "member") {
  item.mode = mode; item.playerId = id; item.profile = { ...players.find(p => p.id === id) };
  item.level = item.hint || item.profile.level;
  return item;
}
for (const [input, expected] of [["2.2", "2级"], ["2.25", "2级"], ["2.29999", "2级"], ["2.3", "2.5级"], ["2.5", "2.5级"], ["2.7", "2.5级"], ["2.75", "2.5级"], ["2.79999", "2.5级"], ["2.8", "3级"], ["3.2", "3级"], ["3.3", "3.5级"], ["5.3", "5.5级"], ["8.8", "9级"], ["０２．８级", "3级"], ["不详", "不详"]]) assert.equal(Review.normalizeLevel(input), expected, input);
for (const value of ["0.2", "9.8", "-3", "Infinity", "3级x"]) assert.equal(Review.normalizeLevel(value), null, value);
assert.equal(Review.parseLevelPrefix("【3】choi").normalizedLevel, "3级");
assert.equal(Review.parseLevelPrefix("【2.8级】choi").normalizedLevel, "3级");
for (const raw of ["oi1", "oi+1", "oi➕1", "【2.5】oi1"]) {
  const entry = roster([raw])[0];
  assert.equal(entry.plusEntry, true, raw);
  assert.equal(entry.ownerPlayer.id, 1);
  assert.equal(entry.player, null);
  assert.ok(entry.clean.includes("oi+1") || entry.clean.includes("oi➕1"));
  const guest = api.buildRosterReviewItems()[0];
  assert.equal(guest.category, "companion");
  assert.equal(guest.mode, "companion");
  assert.equal(guest.ownerId, 1);
}
roster(["8、【L2.5】威", "12、【L2.0】顺景五金2🌸", "【L2.0】顺景五金+2🌸", "薯条🌸"]);
const [wei, numbered, plus, unknown] = api.buildRosterReviewItems();
assert.equal(wei.category, "level");
assert.equal(wei.playerId, 154);
assert.equal(unknown.mode, "new");
assert.equal(unknown.affiliation, "特殊");
assert.equal(unknown.gender, "女");
const unknownMarkup = reviewRowMarkup(unknown);
assert.doesNotMatch(unknownMarkup, /请选择处理方式/);
assert.doesNotMatch(unknownMarkup, /已有成员，仅本次关联/);
assert.match(unknownMarkup, /<option value="alias"[^>]*>已有成员的新外号<\/option>/);
assert.match(unknownMarkup, /<option value="new"[^>]*>新成员<\/option>/);
assert.match(unknownMarkup, /<option value="companion"[^>]*>随行人员<\/option>/);
assert.doesNotMatch(unknownMarkup, /memberSearch|搜索成员 \/ 外号|随行人员性别|companionGender|加入该成员档案的外号|data-review-field="alias"/);
assert.match(unknownMarkup, /value="new" selected>新成员/);
const aliasMarkup = reviewRowMarkup({ ...unknown, mode: "alias" });
assert.match(aliasMarkup, /role="combobox"/);
assert.match(aliasMarkup, /实际参加的成员/);
const memberOption = api.rosterReviewMemberOptions(unknown, "playerId").find(([key]) => key === "1");
assert.equal(memberOption?.[1], "oi", "Member dropdown shows only the member name");
const guestMarkup = reviewRowMarkup(numbered);
assert.match(guestMarkup, /由哪位成员带来？/);
assert.doesNotMatch(guestMarkup, /由哪位成员带来、代付？|随行人员性别|companionGender/);
for (const guest of [numbered, plus]) {
  const guestPlan = api.buildRosterReviewPlan([guest]);
  assert.equal(guestPlan.errors.size, 0);
  assert.equal(guestPlan.creates.length, 0);
  const [resolution] = guestPlan.resolutions;
  assert.equal(resolution.kind, "companion");
  assert.equal(resolution.ownerPlayerId, 140);
  assert.equal(resolution.gender, "女");
  assert.equal(resolution.levelText, "2级");
}
assert.equal(roster(["球友甲"])[0].player.id, 175);
assert.equal(roster(["威+1"])[0].ownerPlayer.id, 154);
roster(["11、【L2.5】球友乙（小乙）1"]);
const [annotatedGuest] = api.buildRosterReviewItems();
assert.equal(annotatedGuest.mode, "companion");
assert.equal(annotatedGuest.ownerId, 220);
assert.equal(annotatedGuest.level, "2.5级");
assert.equal(roster(["【2.5级】oi1"])[0].levelText, "2.5级", "Guest grade never comes from oi's profile");
for (const [name, id] of [["Hx7", 4], ["1fan", 5]]) assert.equal(roster([name])[0].player.id, id, "Exact complete name beats numeric suffix");
assert.equal(roster(["Hx71"])[0].clean, "Hx7+1");
assert.equal(roster(["四叶草🍀1🌸"])[0].clean, "四叶草🍀+1🌸");
assert.equal(roster(["choi陌生外号"])[0].player, null, "No substring identity guessing");
assert.equal(roster(["【3.1级】1fan"])[0].levelText, "3级");
assert.equal(api.buildRosterReviewItems().length, 0, "Same standardized database grade needs no review");
roster(["【2.8】choi"]);
let item = api.buildRosterReviewItems()[0];
assert.equal(item.category, "level");
assert.equal(item.level, "3级");
assert.equal(players[1].level, "2.5级", "Parsing must never write the database");
assert.equal(api.buildRosterReviewPlan([item]).errors.size, 1, "Explicit yes/no is required");
item.update = "update";
let plan = api.buildRosterReviewPlan([item]);
assert.equal(plan.updates[0].level, "3级");
item.update = "keep";
plan = api.buildRosterReviewPlan([item]);
assert.equal(plan.updates.length, 0);
assert.equal(plan.resolutions[0].levelText, "3级", "No update keeps the source grade for this event");
roster(["羊"]);
item = api.buildRosterReviewItems()[0];
assert.equal(item.category, "level");
assert.equal(api.buildRosterReviewPlan([item]).errors.size, 1);
item.update = "keep";
assert.equal(api.buildRosterReviewPlan([item]).errors.size, 0, "Explicitly retaining unknown is allowed");
roster(["【3.3级】羊"]);
item = api.buildRosterReviewItems()[0]; item.update = "update";
assert.equal(api.buildRosterReviewPlan([item]).updates[0].level, "3.5级");
roster(["【2.8】新外号"]);
item = member(api.buildRosterReviewItems()[0], 2, "alias"); item.update = "update";
plan = api.buildRosterReviewPlan([item]);
assert.equal(plan.errors.size, 0);
assert.deepEqual(plan.updates[0].aliases, ["新外号"]);
assert.equal(plan.updates[0].level, "3级", "Alias and grade update are reviewed in the same row");
roster(["【2.3】新球友🌸", "【3.2】新特殊"]);
const newItems = api.buildRosterReviewItems();
assert.ok(newItems.every(item => item.notes === ""), "Every new-member draft starts with an optional blank note");
const rawNotes = "  喜欢双打 🌸\n</textarea><script>alert(\"测试\")</script>  ";
newItems[0].notes = rawNotes;
newItems[1].notes = "每周末参加";
newItems.forEach((item, index) => { item.mode = "new"; item.affiliation = index ? "特殊" : "球友"; });
plan = api.buildRosterReviewPlan(newItems);
assert.equal(plan.errors.size, 0);
assert.deepEqual(plan.creates.map(p => [p.name, p.level, p.affiliation]), [["新球友", "2.5级", "球友"], ["新特殊", "3级", "特殊"]]);
assert.equal(plan.creates[0].gender, "女");
assert.deepEqual(plan.creates.map(p => p.notes), [rawNotes.trim(), "每周末参加"], "Each member carries its own multiline note into the save payload");
assert.equal(api.buildRosterReviewPlan([{ ...newItems[1], notes: undefined }]).creates[0].notes, "", "Omitted notes remain optional");
assert.equal(api.buildRosterReviewPlan([{ ...newItems[1], notes: " \n " }]).creates[0].notes, "", "Whitespace-only notes save as blank");
const noteMarkup = reviewRowMarkup(newItems[0]);
assert.match(noteMarkup, /<label for="review-entry-0-notes">备注（选填）<\/label>/);
assert.match(noteMarkup, /<textarea id="review-entry-0-notes" data-review-field="notes" rows="2"/);
assert.ok(noteMarkup.includes(api.escapeHtml(rawNotes)), "Notes are restored with HTML escaping and line breaks intact");
assert.doesNotMatch(noteMarkup, /<\/textarea><script>/, "Notes cannot close the textarea or inject executable markup");
newItems[0].level = "3级";
assert.ok(reviewRowMarkup(newItems[0]).includes(api.escapeHtml(rawNotes)), "Rerendering another field retains notes");
newItems[0].mode = "companion";
assert.doesNotMatch(reviewRowMarkup(newItems[0]), /data-review-field="notes"/, "Guests do not have member-profile notes");
newItems[0].mode = "new";
assert.ok(reviewRowMarkup(newItems[0]).includes(api.escapeHtml(rawNotes)), "Returning to a new-member draft restores its notes");
roster(["陌生成员"]);
item = api.buildRosterReviewItems()[0];
assert.equal(item.mode, "new");
assert.equal(api.buildRosterReviewPlan([item]).creates[0].affiliation, "特殊");
item.mode = "companion"; item.ownerId = 1;
assert.equal(api.buildRosterReviewPlan([item]).creates.length, 0, "A confirmed registered member's guest needs no new profile");
assert.equal(api.buildRosterReviewPlan([item]).errors.size, 0);
assert.equal(api.buildRosterReviewPlan([item]).resolutions[0].gender,"男","Companions without 🌸 default to male");
roster(["陌生成员🌸"]);
item = api.buildRosterReviewItems()[0];
item.mode = "companion"; item.ownerId = 1;
assert.equal(api.buildRosterReviewPlan([item]).resolutions[0].gender,"女","Companions with 🌸 are female");
roster(["choi", "choi"], {"row-1": {levelText:"3.5级",reviewResolution:{kind:"member",playerId:1,ownerPlayerId:1,sourceLevel:null,databaseLevel:"3.5级",levelText:"3.5级",gender:"男"}}});
assert.equal(state.chainEntries[1].clean,"oi","Resolved repeated-name registrations display the actual participant");
assert.equal(state.chainEntries[1].ownerPlayerId,1);
roster(["oi", "oi1"]);
item = member(api.buildRosterReviewItems()[0], 2);
plan = api.buildRosterReviewPlan([item]);
assert.equal(plan.errors.size, 0);
const selected = plan.resolutions[0];
const resolution = { kind: "member", playerId: selected.playerId, ownerPlayerId: selected.playerId, sourceLevel: selected.sourceLevel,
  levelText: selected.levelText, databaseLevel: players[1].level, gender: "男" };
const overrides = { "row-1": { levelText: selected.levelText, gender: "男", reviewResolution: resolution } };
const resolved = roster(["oi", "oi1"], overrides)[1];
assert.equal(resolved.clean, "choi");
assert.equal(resolved.player.id, 2);
assert.equal(resolved.ownerPlayerId, 2);
assert.equal(resolved.ownerName, "choi");
assert.equal(resolved.isCompanion, false);
assert.equal(api.buildRosterReviewItems().length, 0, "Unchanged accepted decisions are not asked again");
const grouped = api.projectSessionParticipants([{playerId:2,playerName:"choi",ownerPlayerId:2,ownerName:"choi",isCompanion:false,slots:1,plusCount:0,amount:25}]);
assert.equal(grouped[0].ownerPlayerId,2);
assert.equal(grouped[0].ownerPresent,true);
assert.equal(grouped[0].guestCount,0,"Actual participant projection is a self attendance, not a guest");
const paymentState = { ...state, paymentOrders: {}, paymentSortModes: {}, paymentGroupOverrides: {} };
const payments = loadPaymentFunctions(["calculatePayment", "calculatePaymentRates", "shouldCountForPayment", "getSharedPaymentGroup", "canEntryUsePaymentGroup", "hasPlayerAffiliation", "getPlayerAffiliations", "getPaymentGroup",
  "isSpecialPlayer", "addPaymentLine", "mapToPaymentRows", "normalizePlayerId", "paymentDisplayName", "firstName", "splitAliases", "getChainEntryBaseName", "ceilTwoDecimals"],
  { state: paymentState, PAYMENT_GROUPS: { friends: "球友", heineken: "Hytronik" }, collator: new Intl.Collator("zh-CN", { numeric: true }) });
const result = payments.calculatePayment(state.chainEntries, 70, 5, 2, { mode: "discount", amount: 3.5 });
assert.equal(result.groups.special[0].playerId, 2);
assert.equal(result.groups.special[0].guestCount, 0);
assert.equal(result.groups.friends[0].playerId, 1);
assert.equal(result.groups.friends[0].slots, 1, "oi is not charged for choi");

// Confirming a companion/proxy entry as an existing member resolves identity without writing profiles.
function reviewRowMarkup(item) {
  const row = { innerHTML: "", querySelectorAll: () => [] };
  api.renderRosterReviewRow(row, item);
  return row.innerHTML;
}
const confirmStart = html.indexOf("    async function confirmRosterReview(");
const confirmEnd = html.indexOf("\n    }", confirmStart);
assert.ok(confirmStart >= 0 && confirmEnd > confirmStart, "Production confirmation function");
const confirmSource = html.slice(confirmStart, confirmEnd + 6);
const profilesBeforeOnce = JSON.stringify(players);
const proxyLine = "1、【2.5级】oi1";
for (const readOnly of [false, true]) {
  state.readOnly = readOnly;
  roster(["神秘嘉宾1号"]);
  const unknownItem = api.buildRosterReviewItems()[0];
  assert.equal(unknownItem.category, "unknown");
  assert.equal(unknownItem.mode, readOnly ? "companion" : "new");
  assert.doesNotMatch(reviewRowMarkup(unknownItem), /请选择处理方式|已有成员，仅本次关联/);
  roster([proxyLine]);
  item = api.buildRosterReviewItems()[0];
  assert.equal(item.category, "companion");
  item.mode = "member";
  item.playerId = null;
  item.profile = null;
  assert.match(api.buildRosterReviewPlan([item]).errors.get(item.key), /请选择实际参加的已有成员/);
  member(item, 2);
  assert.doesNotMatch(reviewRowMarkup(item), /data-review-field="alias"/);
  assert.doesNotMatch(reviewRowMarkup(item), /data-review-field="notes"/, "Associating an existing member must not edit its notes");
  plan = api.buildRosterReviewPlan([item]);
  assert.equal(plan.errors.size, 0);
  assert.deepEqual(plan.updates, [], "Identity alone never updates a profile");
  assert.deepEqual(plan.creates, []);
  assert.equal(plan.resolutions[0].kind, "member");
  assert.equal(plan.resolutions[0].playerId, 2);
  const controls = [{ disabled: false }];
  const elements = { chainInput: { value: proxyLine }, rosterReviewConfirmBtn: { disabled: false }, rosterReviewMessage: {} };
  const fakeDocument = { getElementById: () => ({ querySelectorAll: () => controls }) };
  let profileWrites = 0, paymentsOpened = 0;
  const confirm = new Function("state", "els", "document", "buildRosterReviewPlan", "getPlayerById", "api", "closeModal", "processChain", "scheduleGroupAttemptSnapshot", "openPaymentModal", "renderRosterReviewRow", "materializeRosterReviewResolutions",
    confirmSource + "\nreturn confirmRosterReview;")(state, elements, fakeDocument, api.buildRosterReviewPlan, api.getPlayerById,
    async () => { profileWrites++; throw new Error("Unexpected member-profile write"); },
    () => {}, () => roster([proxyLine], state.plusOverrides), () => {}, () => { paymentsOpened++; }, () => {}, api.materializeRosterReviewResolutions);
  state.rosterReview = { items: [item], input: proxyLine, overrides: JSON.stringify(state.plusOverrides), requestId: "", payload: "" };
  await confirm();
  assert.equal(profileWrites, 0, "Actual confirmation must not call the profile API");
  assert.equal(paymentsOpened, 1);
  assert.equal(controls[0].disabled, false);
  const onceEntry = state.chainEntries[0];
  assert.equal(onceEntry.raw, proxyLine, "Original registration remains in this roster's source record");
  assert.equal(onceEntry.clean, "choi", "Resolved roster uses the actual member's canonical name");
  assert.equal(onceEntry.player.id, 2);
  assert.equal(onceEntry.ownerPlayerId, 2);
  assert.equal(onceEntry.isCompanion, false);
  const oncePayment = payments.calculatePayment(state.chainEntries, 70, 5, 1, { mode: "discount", amount: 3.5 });
  assert.equal(oncePayment.groups.special[0].name, "choi", "Payment must use the canonical member name");
  assert.equal(oncePayment.groups.special[0].playerId, 2);
  assert.equal(oncePayment.groups.special[0].guestCount, 0);
  const onceAttendance = api.projectSessionParticipants([{ playerId: 2, playerName: onceEntry.clean, ownerPlayerId: 2, ownerName: onceEntry.ownerName, isCompanion: false, slots: 1, plusCount: 0, amount: 75 }]);
  assert.equal(onceAttendance[0].ownerPresent, true);
  assert.equal(onceAttendance[0].guestCount, 0);
  assert.equal(api.buildRosterReviewItems().length, 0, "This roster reuses its accepted decision");
  assert.equal(JSON.stringify(players), profilesBeforeOnce);
}
const jokeLine = "1、【2.5级】神秘嘉宾1号";
state.readOnly = false;
roster(["【2.8级】临时玩笑昵称"]);
item = member(api.buildRosterReviewItems()[0], 2);
assert.match(api.buildRosterReviewPlan([item]).errors.get(item.key), /是否更新数据库等级/);
item.update = "keep";
plan = api.buildRosterReviewPlan([item]);
assert.equal(plan.updates.length, 0);
assert.equal(plan.resolutions[0].levelText, "3级");
item.update = "update";
plan = api.buildRosterReviewPlan([item]);
assert.equal(plan.updates[0].level, "3级", "Explicit grade updates remain available for one-time identities");
assert.deepEqual(plan.updates[0].aliases, [], "Even an explicit grade update never stores the joke nickname");
state.readOnly = true;
assert.match(api.buildRosterReviewPlan([item]).errors.get(item.key), /只读版不能更新等级/);
state.readOnly = false;
roster(["choi", jokeLine]);
item = member(api.buildRosterReviewItems()[0], 2);
assert.match(api.buildRosterReviewPlan([item]).errors.get(item.key), /不能重复收款/);
roster([jokeLine, "【2.5级】另一个玩笑昵称"]);
const duplicateOnceItems = api.buildRosterReviewItems().map(item => member(item, 2));
assert.match(api.buildRosterReviewPlan(duplicateOnceItems).errors.get(duplicateOnceItems[1].key), /不能重复收款/);
assert.equal(JSON.stringify(players), profilesBeforeOnce);

roster(["choi", "oi1"]);
item = member(api.buildRosterReviewItems()[0], 2);
assert.match(api.buildRosterReviewPlan([item]).errors.get(item.key), /不能重复收款/);
roster(["【3】choi"], { "row-0": { levelText: "3级", reviewResolution: { ...resolution, sourceLevel: "3级", levelText: "3级" } } });
assert.equal(state.chainEntries[0].levelText, "3级");
assert.equal(api.buildRosterReviewItems().length, 0);
players[1].level = "2级";
roster(["【3】choi"], { "row-0": { levelText: "3级", reviewResolution: { ...resolution, sourceLevel: "3级", levelText: "3级" } } });
assert.equal(api.buildRosterReviewItems().length, 1, "Later database changes invalidate the level decision");
players[1].level = "2.5级";
const historical = { "row-0": { preserveSnapshot: true, playerId: 2, ownerPlayerId: 2, playerName: "choi", ownerName: "choi", levelText: "2级", gender: "男" } };
roster(["【3】choi"], historical);
assert.equal(state.chainEntries[0].levelText, "2级");
assert.equal(api.buildRosterReviewItems().length, 0, "Historical activity snapshots never update current profiles");
state.readOnly = true;
roster(["陌生人"]); item = api.buildRosterReviewItems()[0]; item.mode = "new";
assert.equal(api.buildRosterReviewPlan([item]).errors.size, 1);
state.readOnly = false;
players.push({id:8,name:"同名",level:"3级",gender:"男",affiliation:"球友"},{id:9,name:"同名",level:"3级",gender:"男",affiliation:"特殊"});
roster(["同名"]); item = api.buildRosterReviewItems()[0];
assert.equal(item.category,"ambiguous");
member(item,8);
assert.equal(api.buildRosterReviewPlan([item]).errors.size,0,"Ambiguous registered names can be resolved without creating or stealing an alias");
players.splice(-2);
for (const [, script] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) if (script.trim()) new vm.Script(script);
assert.match(html, /processChain\(\);\s*if \(maybeOpenRosterReview\(\)\) return;/);
assert.match(html, /id="rosterReviewModal"/);
assert.match(html, /id === "rosterReviewModal" && state\.rosterReviewSaving/);
console.log("Roster review: standardized grades, exact numeric names, explicit identities including one-time nicknames without profile writes, one-row identity/grade decisions, actual-member payment ownership, duplicate protection, accepted decision reuse, read-only mode and historical snapshots passed.");



assert.match(html, /\.roster-review-field\.is-mode\s*\{/);
assert.match(html, /\.roster-review-field\.is-level\s*\{/);
assert.match(html, /#rosterReviewModal \{ z-index: 100; \}/);
assert.match(html, /openIds.includes\("memberCreateModal"\) \|\| openIds.includes\("rosterReviewModal"\)/);

// Verify the direct-save flow: confirm button is named "确认" and no longer opens paymentModal.
assert.match(html, /<h2 id="rosterReviewTitle" class="modal-title">人员核对<\/h2>/);
assert.match(html, /<button id="rosterReviewConfirmBtn" class="primary-btn" type="button">确认<\/button>/);
assert.match(html, /<button id="paymentBtn" class="primary-btn" disabled>记录本次<\/button>/);
const openPaymentStart = html.indexOf("    function openPaymentModal(");
const openPaymentEnd = html.indexOf("\n    }", openPaymentStart);
assert.ok(openPaymentStart >= 0 && openPaymentEnd > openPaymentStart, "Production openPaymentModal");
const openPaymentSource = html.slice(openPaymentStart, openPaymentEnd + 6);
assert.doesNotMatch(openPaymentSource, /openModal\("paymentModal"\)/, "Direct save must not pop up paymentModal");
assert.match(openPaymentSource, /return savePaymentRecordDirect\(\);\s*\n\s*\}$/, "openPaymentModal must delegate directly to savePaymentRecordDirect");
const summaryStart = html.indexOf("    function updateRosterReviewSummary(");
const summaryEnd = html.indexOf("\n    }", summaryStart);
assert.ok(summaryStart >= 0 && summaryEnd > summaryStart, "Production updateRosterReviewSummary");
const summarySource = html.slice(summaryStart, summaryEnd + 6);
for (const hasChanges of [false, true]) {
  const summaryEls = { rosterReviewSummary: { textContent: "" }, rosterReviewConfirmBtn: { textContent: "" } };
  const updateSummary = new Function("state", "els", "buildRosterReviewPlan", summarySource + "\nreturn updateRosterReviewSummary;")(
    { rosterReview: { items: [{ key: "a" }] } },
    summaryEls,
    () => ({ errors: new Map(), updates: hasChanges ? [{ playerId: 1 }] : [], creates: [] }),
  );
  updateSummary();
  assert.equal(summaryEls.rosterReviewConfirmBtn.textContent, "确认");
  assert.doesNotMatch(summaryEls.rosterReviewSummary.textContent, /群收款/);
}
