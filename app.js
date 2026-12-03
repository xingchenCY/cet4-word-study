(() => {
  const books = {
    full: {
      label: "四级完整词表",
      descriptor: "大学英语四级 · 完整词库",
      words: window.CET4_WORDS || []
    },
    common: {
      label: "四级常用词",
      descriptor: "大学英语四级 · 常用词汇",
      words: window.CET4_COMMON_WORDS || []
    }
  };
  const pageSize = 25;
  let currentBookId = loadSelectedBook();
  let words = books[currentBookId].words;
  let state = loadState(currentBookId);
  let view = "list";
  let filter = "all";
  let query = "";
  let page = 1;
  let toastTimer;

  const nodes = {
    title: document.getElementById("page-title"),
    description: document.getElementById("page-description"),
    headingNote: document.getElementById("heading-note"),
    bookSelect: document.getElementById("book-select"),
    bookSize: document.getElementById("book-size"),
    breadcrumb: document.getElementById("breadcrumb"),
    panelKicker: document.getElementById("panel-kicker"),
    panelTitle: document.getElementById("panel-title"),
    resultSummary: document.getElementById("result-summary"),
    filters: document.getElementById("filter-tabs"),
    rows: document.getElementById("word-rows"),
    table: document.getElementById("word-table"),
    empty: document.getElementById("empty-state"),
    emptyTitle: document.getElementById("empty-title"),
    emptyDescription: document.getElementById("empty-description"),
    emptyAction: document.getElementById("empty-action"),
    footer: document.getElementById("table-footer"),
    pageJump: document.getElementById("page-jump"),
    pageJumpInput: document.getElementById("page-jump-input"),
    total: document.getElementById("total-count"),
    known: document.getElementById("known-count"),
    review: document.getElementById("review-count"),
    today: document.getElementById("today-count"),
    search: document.getElementById("word-search"),
    toast: document.getElementById("toast"),
    storageStatus: document.getElementById("storage-status").querySelector("span")
  };

  function createEmptyState() {
    return { known: {}, review: {}, today: { date: todayKey(), done: {} } };
  }

  function storageKey(bookId) {
    return "cet4-word-study-state-v1:" + bookId;
  }

  function loadSelectedBook() {
    try {
      const savedBookId = localStorage.getItem("cet4-word-study-selected-book-v1");
      return Object.hasOwn(books, savedBookId) ? savedBookId : "full";
    } catch {
      return "full";
    }
  }

  function loadState(bookId) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(bookId)) || "null");
      if (!saved || typeof saved !== "object") return createEmptyState();
      const today = saved.today && saved.today.date === todayKey() && saved.today.done && typeof saved.today.done === "object"
        ? saved.today
        : { date: todayKey(), done: {} };
      return {
        known: saved.known && typeof saved.known === "object" ? saved.known : {},
        review: saved.review && typeof saved.review === "object" ? saved.review : {},
        today
      };
    } catch {
      return createEmptyState();
    }
  }

  function todayKey() {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  }

  function saveState() {
    try {
      localStorage.setItem(storageKey(currentBookId), JSON.stringify(state));
      nodes.storageStatus.textContent = "保存在此浏览器";
    } catch {
      nodes.storageStatus.textContent = "当前浏览器无法保存进度";
    }
  }

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function counts() {
    return {
      total: words.length,
      known: Object.keys(state.known).length,
      review: Object.keys(state.review).length,
      today: Object.keys(state.today.done).length
    };
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    nodes.toast.textContent = message;
    nodes.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => nodes.toast.classList.remove("is-visible"), 2300);
  }

  function renderStats() {
    const current = counts();
    nodes.total.textContent = current.total.toLocaleString("zh-CN");
    nodes.known.textContent = current.known.toLocaleString("zh-CN");
    nodes.review.textContent = current.review.toLocaleString("zh-CN");
    nodes.today.textContent = current.today.toLocaleString("zh-CN");
    document.querySelectorAll("[data-review-count]").forEach(node => {
      node.textContent = current.review.toLocaleString("zh-CN");
    });
  }

  function renderNavigation() {
    document.querySelectorAll("[data-view]").forEach(button => {
      button.setAttribute("aria-current", button.dataset.view === view ? "page" : "false");
    });
  }

  function filteredWords() {
    let list = view === "review"
      ? words.filter(word => Boolean(state.review[word.id])).sort((left, right) =>
        state.review[left.id].addedAt - state.review[right.id].addedAt || left.id - right.id)
      : words;
    if (view === "list" && filter === "unmarked") {
      list = list.filter(word => !state.known[word.id] && !state.review[word.id]);
    } else if (view === "list" && filter === "known") {
      list = list.filter(word => Boolean(state.known[word.id]));
    }
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
    if (!normalizedQuery) return list;
    return list.filter(word => (word.word + " " + word.ipa + " " + word.meaning).toLocaleLowerCase("zh-CN").includes(normalizedQuery));
  }

  function renderFilters() {
    if (view === "review") {
      nodes.filters.innerHTML = "";
      return;
    }
    const current = counts();
    const unmarked = current.total - current.known - current.review;
    const items = [
      ["all", "全部", current.total],
      ["unmarked", "未标记", unmarked],
      ["known", "已认识", current.known]
    ];
    nodes.filters.innerHTML = items.map(item =>
      '<button class="filter-button" type="button" data-filter="' + item[0] + '" aria-pressed="' + (filter === item[0]) + '">' +
        item[1] + '<span class="filter-count">' + item[2].toLocaleString("zh-CN") + '</span>' +
      '</button>'
    ).join("");
  }

  function renderSpeakButton(word, label, className) {
    return '<button class="word-speak ' + className + '" type="button" data-action="speak" data-word="' + escapeHtml(word) + '" aria-label="朗读 ' +
      escapeHtml(word) + '" title="点击朗读">' + label +
      '<svg class="speaker-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 3V7l-4 3z"></path><path d="M15 9.5a4 4 0 0 1 0 5M17.5 7a7.5 7.5 0 0 1 0 10"></path></svg></button>';
  }

  function renderWordRow(word) {
    const key = String(word.id);
    const known = Boolean(state.known[key]);
    const inReview = Boolean(state.review[key]);
    const firstLabel = known ? "已认识" : (view === "review" ? "认识了" : "认识");
    const secondLabel = inReview ? (view === "review" ? "仍不会" : "待复习") : "不会";
    const reviewActionLabel = view === "review"
      ? "记录 " + word.word + " 仍需复习"
      : inReview ? "将 " + word.word + " 移出待复习" : "将 " + word.word + " 加入待复习";
    return '<tr>' +
      '<td class="word-order">' + String(word.id).padStart(2, "0") + '</td>' +
      '<td class="word-name">' + renderSpeakButton(word.word,
        '<span class="word-title">' + escapeHtml(word.word) + '</span>', "") +
        '<div class="word-ipa">' + escapeHtml(word.ipa || "暂缺音标") + '</div>' +
      '</td>' +
      '<td class="word-meaning">' + escapeHtml(word.meaning || "暂无释义") +
        '<details class="similar-words" data-word="' + escapeHtml(word.word) + '">' +
          '<summary>形近词</summary><div class="similar-words-content"></div>' +
        '</details></td>' +
      '<td class="row-actions"><div class="action-group">' +
        '<button class="action-button known" type="button" data-action="known" data-id="' + key + '" aria-pressed="' + known + '" aria-label="' + (known ? "取消 " + escapeHtml(word.word) + " 已认识标记" : "将 " + escapeHtml(word.word) + " 标记为认识") + '">' + firstLabel + '</button>' +
        '<button class="action-button review" type="button" data-action="review" data-id="' + key + '" aria-pressed="' + inReview + '" aria-label="' + escapeHtml(reviewActionLabel) + '">' + secondLabel + '</button>' +
      '</div></td>' +
    '</tr>';
  }

  function highlightSpelling(original, similar) {
    const base = original.toLowerCase();
    const other = similar.toLowerCase();
    const length = Math.min(base.length, other.length);
    let start = 0;
    let end = 0;
    while (start < length && base[start] === other[start]) start++;
    while (start + end < length && base.at(-1 - end) === other.at(-1 - end)) end++;

    const middle = escapeHtml(similar.slice(start, similar.length - end));
    return escapeHtml(similar.slice(0, start)) + (middle ? '<mark>' + middle + '</mark>' : '')
      + escapeHtml(similar.slice(similar.length - end));
  }

  nodes.rows.addEventListener("toggle", event => {
    const details = event.target;
    if (!details.matches(".similar-words") || !details.open) return;
    const content = details.querySelector(".similar-words-content");
    if (content.childElementCount) return;

    const word = details.dataset.word;
    const candidates = window.similarWords.find(word);
    content.innerHTML = candidates.length ? '<ul>' + candidates.map(candidate => {
      const label = '<span class="similar-spelling" lang="en">' + highlightSpelling(word, candidate.word) + '</span>';
      return '<li>' + renderSpeakButton(candidate.word, label, "similar-speak") +
        '<div>' + escapeHtml(candidate.meaning) + '</div></li>';
    }).join("") + '</ul>' : '<p>暂未找到拼写足够接近的词。</p>';
  }, true);

  function renderRows() {
    const results = filteredWords();
    const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
    page = Math.min(page, pageCount);
    const startIndex = (page - 1) * pageSize;
    const shown = results.slice(startIndex, startIndex + pageSize);
    const hasWords = shown.length > 0;
    nodes.table.hidden = !hasWords;
    nodes.empty.hidden = hasWords;
    nodes.footer.hidden = !hasWords;
    nodes.rows.innerHTML = shown.map(renderWordRow).join("");
    nodes.resultSummary.textContent = results.length
      ? results.length.toLocaleString("zh-CN") + " 个词 · " + (startIndex + 1) + "–" + Math.min(startIndex + pageSize, results.length)
      : "0 个词";
    document.getElementById("range-label").textContent = results.length
      ? "显示 " + (startIndex + 1) + "–" + Math.min(startIndex + pageSize, results.length) + " 个，共 " + results.length.toLocaleString("zh-CN") + " 个"
      : "共 0 个词";
    document.getElementById("page-number").textContent = page + " / " + pageCount;
    document.getElementById("previous-page").disabled = page <= 1;
    document.getElementById("next-page").disabled = page >= pageCount;
    nodes.pageJumpInput.max = pageCount;
    nodes.pageJump.reset();
    nodes.pageJumpInput.removeAttribute("aria-invalid");
    if (!hasWords) renderEmptyState();
  }

  function renderEmptyState() {
    if (!words.length) {
      nodes.emptyTitle.textContent = "词库没有载入";
      nodes.emptyDescription.textContent = "请确认两本词书数据文件和 index.html 保存在同一文件夹。";
      nodes.emptyAction.hidden = true;
    } else if (view === "review" && !query.trim()) {
      nodes.emptyTitle.textContent = "待复习列表还是空的";
      nodes.emptyDescription.textContent = "在词汇列表里点“不会”，这个词就会留在这里，方便之后复习。";
      nodes.emptyAction.hidden = false;
      nodes.emptyAction.textContent = "返回词汇列表";
    } else {
      nodes.emptyTitle.textContent = "没有找到匹配的单词";
      nodes.emptyDescription.textContent = query.trim() ? "试试单词拼写、音标或中文释义。" : "这个筛选条件下暂时没有单词。";
      nodes.emptyAction.hidden = view === "list";
      nodes.emptyAction.textContent = "返回词汇列表";
    }
  }

  function renderPage() {
    const book = books[currentBookId];
    const reviewMode = view === "review";
    nodes.bookSelect.value = currentBookId;
    nodes.bookSize.textContent = words.length.toLocaleString("zh-CN") + " 词";
    nodes.breadcrumb.textContent = "我的词库 / " + book.label;
    nodes.title.textContent = reviewMode ? "待复习" : book.label;
    nodes.description.textContent = reviewMode
      ? "这些词会保存在本机，记住后点“认识了”即可移出列表。"
      : "附音标与中文释义，点击单词可听发音，点“不会”加入复习。";
    nodes.panelKicker.textContent = reviewMode ? "回顾已标记的词" : book.descriptor;
    nodes.panelTitle.textContent = reviewMode ? "待复习单词" : "词汇列表";
    nodes.search.setAttribute("aria-label", reviewMode ? "搜索待复习单词" : "搜索词汇");
    renderNavigation();
    renderStats();
    renderFilters();
    renderRows();
  }

  function markWord(id, action) {
    const key = String(id);
    const now = Date.now();
    if (action === "known") {
      if (view === "list" && state.known[key]) {
        delete state.known[key];
        showToast("已取消认识标记");
      } else {
        state.known[key] = now;
        delete state.review[key];
        state.today.done[key] = true;
        showToast("已标记为认识");
      }
    } else {
      const previous = state.review[key];
      if (view === "list" && previous) {
        delete state.review[key];
        showToast("已移出待复习");
      } else {
        delete state.known[key];
        state.review[key] = {
          addedAt: previous ? previous.addedAt : now,
          lastReviewedAt: now,
          attempts: previous ? previous.attempts + 1 : 1
        };
        state.today.done[key] = true;
        showToast(previous ? "已记录，稍后继续复习" : "已加入待复习");
      }
    }
    saveState();
    renderPage();
  }

  document.addEventListener("click", event => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) {
      view = viewButton.dataset.view;
      filter = "all";
      page = 1;
      renderPage();
      return;
    }
    const filterButton = event.target.closest("[data-filter]");
    if (filterButton) {
      filter = filterButton.dataset.filter;
      page = 1;
      renderPage();
      return;
    }
    const actionButton = event.target.closest("[data-action]");
    if (actionButton) {
      if (actionButton.dataset.action === "speak") {
        window.wordAudio.play(actionButton.dataset.word,
          () => showToast("当前设备无法朗读这个单词"));
      } else {
        markWord(actionButton.dataset.id, actionButton.dataset.action);
      }
      return;
    }
    if (event.target.closest("#previous-page") && page > 1) {
      page -= 1;
      renderRows();
      return;
    }
    if (event.target.closest("#next-page")) {
      page += 1;
      renderRows();
      return;
    }
    if (event.target.closest("#empty-action")) {
      view = "list";
      filter = "all";
      query = "";
      nodes.search.value = "";
      page = 1;
      renderPage();
    }
  });

  nodes.pageJump.addEventListener("submit", event => {
    event.preventDefault();
    const input = nodes.pageJumpInput;
    const target = input.valueAsNumber;
    const max = Number(input.max);
    if (!/^\d+$/.test(input.value) || !Number.isInteger(target) || target < 1 || target > max) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
      showToast("请输入 1 至 " + max + " 的整数页码");
      return;
    }
    page = target;
    renderRows();
    nodes.panelTitle.focus({ preventScroll: true });
    nodes.panelTitle.scrollIntoView({ block: "start" });
  });
  nodes.pageJumpInput.addEventListener("input", () => nodes.pageJumpInput.removeAttribute("aria-invalid"));

  nodes.search.addEventListener("input", () => {
    query = nodes.search.value;
    page = 1;
    renderRows();
  });

  nodes.bookSelect.addEventListener("change", () => {
    currentBookId = nodes.bookSelect.value;
    try {
      localStorage.setItem("cet4-word-study-selected-book-v1", currentBookId);
    } catch {
      showToast("当前浏览器无法保存词书选择");
    }
    words = books[currentBookId].words;
    state = loadState(currentBookId);
    view = "list";
    filter = "all";
    query = "";
    page = 1;
    nodes.search.value = "";
    renderPage();
  });

  function exportProgress() {
    const exported = Object.fromEntries(Object.entries({ full: "full", common: "common" }).map(([destination, bookId]) => {
      const saved = bookId === currentBookId ? state : loadState(bookId);
      const spellings = new Map(books[bookId].words.map(entry => [String(entry.id), entry.word]));
      const byWord = marks => Object.fromEntries(Object.entries(marks)
        .filter(([id]) => spellings.has(id))
        .map(([id, value]) => [spellings.get(id), value]));
      return [destination, {
        known: byWord(saved.known),
        review: byWord(saved.review),
        today: { date: saved.today.date, done: byWord(saved.today.done) }
      }];
    }));
    const backup = { type: "cet4-word-study-progress", version: 1, books: exported };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "四级词汇进度-" + todayKey() + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  document.getElementById("export-progress").addEventListener("click", exportProgress);

  const importFile = document.getElementById("import-progress-file");
  const progressReport = document.getElementById("progress-report");
  const progressMessage = document.getElementById("progress-message");
  const unmatchedDetails = document.getElementById("progress-unmatched");
  const unmatchedWords = document.getElementById("progress-unmatched-words");

  function showProgressResult(message, unmatched = []) {
    progressReport.hidden = false;
    progressMessage.textContent = message;
    unmatchedDetails.open = false;
    unmatchedDetails.hidden = unmatched.length === 0;
    unmatchedWords.textContent = unmatched.join("、");
  }

  function validBackup(backup) {
    const isRecord = value => value && typeof value === "object" && !Array.isArray(value);
    const validMarks = (marks, check) => isRecord(marks) &&
      Object.entries(marks).every(([word, value]) => word.trim() && check(value));
    const timestamp = value => Number.isFinite(value) && value >= 0;
    return backup?.type === "cet4-word-study-progress" && backup.version === 1 &&
      ["full", "common"].every(bookId => {
        const book = backup.books?.[bookId];
        return validMarks(book?.known, timestamp) &&
          validMarks(book.review, value => isRecord(value) && timestamp(value.addedAt) &&
            timestamp(value.lastReviewedAt) && Number.isInteger(value.attempts) && value.attempts > 0) &&
          typeof book.today?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(book.today.date) &&
          validMarks(book.today.done, value => value === true);
      });
  }

  function importProgress(backup) {
    const normalize = word => word.trim().toLowerCase();
    const entries = bookId => new Map(books[bookId].words.map(entry => [normalize(entry.word), entry.id]));
    const byWord = { full: entries("full"), common: entries("common") };
    const target = { full: loadState("full"), common: loadState("common") };
    const changed = new Set();
    const unmatched = new Map();
    let added = 0;
    let retained = 0;

    for (const bookId of ["full", "common"]) {
      const source = backup.books[bookId];
      const today = source.today.date === todayKey() ? source.today.done : {};
      const spellings = new Set([...Object.keys(source.known), ...Object.keys(source.review), ...Object.keys(today)]);
      for (const spelling of spellings) {
        const word = normalize(spelling);
        const destination = byWord[bookId].has(word) ? bookId : "full";
        const id = byWord[destination].get(word);
        if (id === undefined) {
          unmatched.set(word, spelling);
          continue;
        }
        const saved = target[destination];
        const mark = Object.hasOwn(source.review, spelling) ? "review"
          : Object.hasOwn(source.known, spelling) ? "known" : null;
        if (mark && (Object.hasOwn(saved.known, id) || Object.hasOwn(saved.review, id))) {
          retained += 1;
        } else if (mark) {
          saved[mark][id] = source[mark][spelling];
          added += 1;
          changed.add(destination);
        }
        if (Object.hasOwn(today, spelling) && !Object.hasOwn(saved.today.done, id)) {
          saved.today.done[id] = true;
          changed.add(destination);
        }
      }
    }

    for (const bookId of changed) {
      localStorage.setItem(storageKey(bookId), JSON.stringify(target[bookId]));
    }
    state = target[currentBookId];
    page = 1;
    renderPage();
    const missing = [...unmatched.values()];
    const result = "已导入 " + added + " 条标记，保留 " + retained + " 条已有标记。";
    showProgressResult(result + (missing.length
      ? " 有 " + missing.length + " 个单词未匹配，请保留原备份。"
      : ""), missing);
  }

  document.getElementById("import-progress").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files[0];
    importFile.value = "";
    if (!file) return;
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      showProgressResult("无法读取这份进度文件，请选择网页导出的 JSON 备份。");
      return;
    }
    if (!validBackup(backup)) {
      showProgressResult("进度文件格式不符，请选择网页导出的 JSON 备份。");
      return;
    }
    try {
      importProgress(backup);
    } catch {
      state = loadState(currentBookId);
      renderPage();
      showProgressResult("未能完成进度导入，请保留备份并重试。");
    }
  });

  for (const option of nodes.bookSelect.options) {
    const book = books[option.value];
    option.textContent = book.label + " · " + book.words.length + "词";
  }
  renderPage();
})();
