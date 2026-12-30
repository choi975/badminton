(function attachCalendarStatistics(root) {
  "use strict";
  const DAY_MS = 86400000;
  const WEEKDAYS = Object.freeze(["周日", "周一", "周二", "周三", "周四", "周五", "周六"]);

  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function addDays(date, days) {
    return new Date(Date.parse(date + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
  }

  function weekday(date) {
    return new Date(date + "T00:00:00Z").getUTCDay();
  }

  function today(now = new Date()) {
    // Calendar statistics use the club's Beijing date, not the browser's timezone.
    return new Date(new Date(now).getTime() + 8 * 3600000).toISOString().slice(0, 10);
  }

  function normalizeDates(dates) {
    return [...new Set((dates || []).filter(validDate))].sort();
  }

  function monthScope(year, month) {
    const index = Number(year) * 12 + Number(month) - 1;
    const normalizedYear = Math.floor(index / 12);
    if (!Number.isInteger(index) || normalizedYear < 1 || normalizedYear > 9999) throw new RangeError("Invalid calendar month");
    return { kind: "month", year: normalizedYear, month: index - normalizedYear * 12 + 1 };
  }

  function recentWeekdayDates(day, before = today(), count = 5) {
    if (!Number.isInteger(day) || day < 0 || day > 6 || !validDate(before) || !Number.isInteger(count) || count < 1) {
      throw new RangeError("Invalid weekday statistics range");
    }
    // Strictly before today: yesterday's weekday is allowed, today's is not.
    const distance = (weekday(before) - day + 7) % 7 || 7;
    const last = addDays(before, -distance);
    return Array.from({ length: count }, (_, index) => addDays(last, -7 * (count - index - 1)));
  }

  function recentWeekdayScope(day, sessions, before = today()) {
    if (!Number.isInteger(day) || day < 0 || day > 6 || !validDate(before)) {
      throw new RangeError("Invalid weekday statistics range");
    }
    // 同一天的多场球局共用一个日期，汇总时再取回当天所有场次。
    const dates = normalizeDates(sessions.map(session => session.date))
      .filter(date => date < before && weekday(date) === day);
    return {
      kind: "weekday", mode: "recent", weekday: day,
      dates: dates.slice(-5), comparisonDates: dates.slice(-10, -5),
    };
  }

  function selectionScope(selectedDates, year, month) {
    const dates = normalizeDates(selectedDates);
    if (!dates.length) return monthScope(year, month);
    const day = weekday(dates[0]);
    if (dates.length > 1 && dates.every(date => weekday(date) === day)) {
      return { kind: "weekday", mode: "manual", weekday: day, dates };
    }
    return { kind: "dates", dates };
  }

  function navigate(scope, direction, sessions, before = today()) {
    if (direction !== -1 && direction !== 1) throw new RangeError("Navigation must move one period");
    if (scope.kind === "month") return monthScope(scope.year, scope.month + direction);
    if (scope.kind !== "weekday") return scope;
    const day = (scope.weekday + direction + 7) % 7;
    if (scope.mode === "recent") return recentWeekdayScope(day, sessions, before);
    // Manual selections retain their exact Monday-Sunday weeks, including gaps.
    // Sunday -> Monday wraps within those same weeks rather than moving a week.
    const offset = (day + 6) % 7 - (scope.weekday + 6) % 7;
    return { ...scope, weekday: day, dates: scope.dates.map(date => addDays(date, offset)) };
  }

  function comparisonScope(scope) {
    if (scope.kind === "month") return monthScope(scope.year, scope.month - 1);
    if (scope.kind === "weekday") {
      if (scope.mode === "recent") return { kind: "dates", dates: scope.comparisonDates };
      return { kind: "dates", dates: recentWeekdayDates(scope.weekday, scope.dates[0], scope.dates.length) };
    }
    const end = addDays(scope.dates[0], -1);
    return { kind: "range", start: addDays(end, 1 - scope.dates.length), end };
  }

  function sessionsForScope(sessions, scope) {
    if (scope.kind === "month") {
      const prefix = `${String(scope.year).padStart(4, "0")}-${String(scope.month).padStart(2, "0")}-`;
      return sessions.filter(session => session.date?.startsWith(prefix));
    }
    if (scope.kind === "range") return sessions.filter(session => session.date >= scope.start && session.date <= scope.end);
    const dates = new Set(scope.dates);
    return sessions.filter(session => dates.has(session.date));
  }

  function label(scope) {
    if (scope.kind === "month") return `${scope.month}月`;
    if (scope.kind === "weekday") return WEEKDAYS[scope.weekday];
    return `选中 ${scope.dates.length} 天`;
  }

  function describe(scope) {
    const dateLabel = date => `${Number(date.slice(0, 4))}年${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;
    if (scope.kind === "month") return `${scope.year}年${scope.month}月`;
    if (scope.kind === "range") return `${dateLabel(scope.start)}～${dateLabel(scope.end)}`;
    if (!scope.dates.length) return "暂无订场记录";
    return scope.dates.map(dateLabel).join("、");
  }

  function sessionGenderCounts(session) {
    let maleCount = 0;
    let femaleCount = 0;
    const rows = Array.isArray(session?.players) ? session.players : [];
    for (const row of rows) {
      const slots = Math.max(0, Math.floor(Number(row?.slots) || 0));
      if (!slots) continue;
      const gender = ["男", "女", "不详"].includes(row.gender)
        ? row.gender
        : (row.isFemale ? "女" : "不详");
      const plusCount = Math.max(0, Math.floor(Number(row.plusCount ?? row.plus_count) || 0));
      const isCompanion = [true, 1, "1"].includes(row.isCompanion ?? row.is_companion);
      if (gender !== "女") {
        maleCount += slots;
      } else if (isCompanion || (slots === 1 && plusCount === 0)) {
        femaleCount += slots;
      } else if (slots > plusCount) {
        femaleCount += 1;
        maleCount += slots - 1;
      } else {
        maleCount += slots;
      }
    }
    return { totalParticipants: maleCount + femaleCount, maleCount, femaleCount };
  }

  function sessionCourtHours(session, courtPricing = root.BadmintonCourtPricing) {
    const rows = Array.isArray(session?.courtPriceRows) && session.courtPriceRows.length
      ? session.courtPriceRows
      : [{ count: Number(session?.courtCount) || 0 }];
    const hours = typeof courtPricing?.totalHours === "function"
      ? courtPricing.totalHours(rows)
      : rows.reduce((sum, row) => {
          const count = Number(row?.count) || 0;
          const unitHours = Number(row?.hours);
          return sum + count * (Number.isFinite(unitHours) && unitHours > 0 ? unitHours : 3);
        }, 0);
    return Math.round((Number(hours) || 0) * 100) / 100;
  }

  function sessionShuttleCount(session) {
    if (Array.isArray(session?.shuttlePriceRows) && session.shuttlePriceRows.length) {
      return session.shuttlePriceRows.reduce((sum, row) => sum + Math.max(0, Number(row?.count) || 0), 0);
    }
    return Math.max(0, Number(session?.shuttleCount) || 0);
  }

  function monthlyOverview(sessions, options = {}) {
    const {
      now = new Date(),
      currentMonth = today(now).slice(0, 7),
      courtPricing = root.BadmintonCourtPricing,
    } = options;
    const seenIds = new Set();
    const byMonth = new Map();
    for (const session of Array.isArray(sessions) ? sessions : []) {
      if (!validDate(session?.date)) continue;
      if (session.id != null) {
        const idKey = String(session.id);
        if (seenIds.has(idKey)) continue;
        seenIds.add(idKey);
      }
      const key = session.date.slice(0, 7);
      const year = Number(key.slice(0, 4));
      const month = Number(key.slice(5, 7));
      const entry = byMonth.get(key) || {
        key,
        year,
        month,
        totalParticipants: 0,
        maleCount: 0,
        femaleCount: 0,
        courtHours: 0,
        shuttleCount: 0,
      };
      const counts = sessionGenderCounts(session);
      entry.totalParticipants += counts.totalParticipants;
      entry.maleCount += counts.maleCount;
      entry.femaleCount += counts.femaleCount;
      entry.courtHours += sessionCourtHours(session, courtPricing);
      entry.shuttleCount += sessionShuttleCount(session);
      byMonth.set(key, entry);
    }

    const sortedKeys = [...byMonth.keys()].sort();
    const years = new Set(sortedKeys.map((key) => key.slice(0, 4)));
    const multiYear = years.size > 1;
    const snapshot = (entry) => {
      const courtHours = Math.round(entry.courtHours * 100) / 100;
      const shuttleCount = Math.round(entry.shuttleCount * 100) / 100;
      const totalParticipants = entry.totalParticipants;
      const round4 = (value) => Math.round(value * 10000) / 10000;
      return {
        totalParticipants,
        maleCount: entry.maleCount,
        femaleCount: entry.femaleCount,
        courtHours,
        shuttleCount,
        hoursPerPerson: totalParticipants > 0 ? round4(courtHours / totalParticipants) : null,
        shuttlesPerPerson: totalParticipants > 0 ? round4(shuttleCount / totalParticipants) : null,
        hoursPerSix: totalParticipants > 0 ? round4(courtHours * 6 / totalParticipants) : null,
        shuttlesPerSix: totalParticipants > 0 ? round4(shuttleCount * 6 / totalParticipants) : null,
        shuttlesPerHour: courtHours > 0 ? round4(shuttleCount / courtHours) : null,
      };
    };
    const zeroSnapshot = () => ({
      totalParticipants: 0,
      maleCount: 0,
      femaleCount: 0,
      courtHours: 0,
      shuttleCount: 0,
      hoursPerPerson: null,
      shuttlesPerPerson: null,
      hoursPerSix: null,
      shuttlesPerSix: null,
      shuttlesPerHour: null,
    });

    const months = sortedKeys.map((key, index) => {
      const entry = byMonth.get(key);
      const rounded = snapshot(entry);
      const prevScope = monthScope(entry.year, entry.month - 1);
      const previousMonthKey = `${String(prevScope.year).padStart(4, "0")}-${String(prevScope.month).padStart(2, "0")}`;
      const isFirstMonth = index === 0;
      const hasPreviousMonth = byMonth.has(previousMonthKey);
      return {
        key,
        year: entry.year,
        month: entry.month,
        label: `${entry.year}年${entry.month}月`,
        shortLabel: multiYear ? `${String(entry.year).slice(-2)}/${entry.month}月` : `${entry.month}月`,
        isCurrentMonth: key === currentMonth,
        ...rounded,
        isFirstMonth,
        previousMonthKey,
        previousGap: !isFirstMonth && !hasPreviousMonth,
        previous: isFirstMonth
          ? null
          : (hasPreviousMonth ? snapshot(byMonth.get(previousMonthKey)) : zeroSnapshot()),
      };
    });

    return { currentMonth, months };
  }

  root.BadmintonCalendarStatistics = Object.freeze({ WEEKDAYS, today, normalizeDates, monthScope,
    recentWeekdayDates, recentWeekdayScope, selectionScope, navigate, comparisonScope, sessionsForScope, label, describe,
    sessionGenderCounts, sessionCourtHours, sessionShuttleCount, monthlyOverview });
})(globalThis);
