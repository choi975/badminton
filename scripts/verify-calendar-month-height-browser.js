// 在本机预览中通过 playwright-cli run-code --filename 运行。
async (page) => {
  const calendar = page.locator('[data-nav-page="calendar"]');
  const previous = page.locator('#calendarPrevBtn');
  const next = page.locator('#calendarNextBtn');
  const expand = page.locator('#calendarExpandBtn');

  // 固定今天，仅替换日期；平滑滚动和 requestAnimationFrame 继续使用真实时间。
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00+08:00'));
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.reload();
  await calendar.click();

  async function checkMonth(title, firstMonday, lastSunday, nextMonday) {
    await page.waitForFunction(({ title, firstMonday, lastSunday, nextMonday }) => {
      if (document.querySelector('#calendarMonthLabel').textContent !== title) return false;
      const rect = (date) => document.querySelector(`#calendarGrid [data-date="${date}"]`)?.getBoundingClientRect();
      const first = rect(firstMonday);
      const last = rect(lastSunday);
      const next = rect(nextMonday);
      if (!first || !last || !next) return false;

      const viewport = document.querySelector('#calendarScroll').getBoundingClientRect();
      return Math.abs(first.top - viewport.top) <= 1 && last.bottom <= viewport.bottom + 1 && next.top >= viewport.bottom - 1;
    }, { title, firstMonday, lastSunday, nextMonday }, { timeout: 6000 });
  }

  const november = () => checkMonth('2026年11月', '2026-10-26', '2026-12-06', '2026-12-07');
  const december = () => checkMonth('2026年12月', '2026-11-30', '2027-01-03', '2027-01-04');

  await november();
  // 六行和五行的交界处，连续小步下滚、上滚应当各切换一次月份。
  const transitions = await page.locator('#calendarScroll').evaluate(async (scroll) => {
    const label = document.querySelector('#calendarMonthLabel');
    const titles = [label.textContent];
    const position = (date) => scroll.scrollTop + scroll.querySelector(`[data-date="${date}"]`).getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    const start = position('2026-11-09');
    const end = position('2026-11-23');

    for (const direction of [1, -1]) {
      for (let offset = 0; offset <= end - start; offset += 4) {
        scroll.scrollTop = direction === 1 ? start + offset : end - offset;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (label.textContent !== titles.at(-1)) titles.push(label.textContent);
      }
    }
    return titles;
  });
  if (transitions.join('、') !== '2026年11月、2026年12月、2026年11月') {
    throw new Error(`交界处慢滚的月份变化异常：${transitions.join('、')}`);
  }

  await page.locator('#calendarScroll').evaluate((scroll) => {
    const decemberFirst = scroll.querySelector('[data-date="2026-12-01"]');
    scroll.scrollTop += decemberFirst.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
  });
  await december();
  await page.locator('#calendarTodayBtn').click();
  await november();
  await previous.click();
  await checkMonth('2026年10月', '2026-09-28', '2026-11-01', '2026-11-02');
  await next.click();
  await november();
  await expand.click();
  await expand.click();
  await november();
  await next.click();
  await december();
  await page.locator('#calendarTodayBtn').click();
  await november();

  await next.click();
  await december();
  await next.click();
  await checkMonth('2027年1月', '2026-12-28', '2027-01-31', '2027-02-01');
  await next.click();
  // 2 月 1 日到 28 日刚好四周，默认仍显示五个完整周。
  await checkMonth('2027年2月', '2027-02-01', '2027-03-07', '2027-03-08');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#calendarTodayBtn').click();
  await november();
  await page.locator('#calendarLedgerToggle').click();
  await november();
  return '通过：首次打开、滚动换月、前后切月、展开还原、今天、跨年、四周二月和手机记账行高。';
}
