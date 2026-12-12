/* Monthly Dream Mode uses the original month image store. */
(() => {
  'use strict';

  function openMonth(year, monthIndex) {
    const y = Number(year);
    const m = Number(monthIndex);
    if (!Number.isInteger(m) || m < 0 || m > 11) return;

    // A marker can belong to a different year than the one highlighted in the sidebar.
    const yearIndex = chapters.findIndex(chapter => Number(chapter.year) === y);
    if (yearIndex < 0) return;
    selectedYearIdx = yearIndex;
    selectedYear = y;
    selectMonthChapter(m);

    const name = MONTH_FULL[m];
    return window.LQDreamGallery.open({
      level: 'month',
      period: `${name} ${y}`,
      title: getMonthChapterName(y, m),
      caption: getMonthChapterTitle(y, m),
      photos: monthGallerySpec(y, m),
      edit: () => window.LQEditor.month(y, m),
      move: step => openMonth(y, (m + step + 12) % 12),
      explore: () => window.LQHierarchy.openWeeks(y, m)
    });
  }

  window.LQMonthVisions = { openMonth };
})();
