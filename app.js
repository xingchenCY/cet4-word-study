(() => {
  const pdfBookKey = "cet4-word-study-pdf-order-v1";
  const pdfWordCount = 1367;
  const books = {
    full: {
      label: "四级完整词表",
      category: "大学英语四级",
      words: window.CET4_WORDS || []
    },
    common: {
      label: "四级常用词（ECDICT）",
      category: "大学英语四级",
      words: window.CET4_COMMON_WORDS || []
    },
    graduate: {
      label: "考研英语大纲词汇",
      category: "考研英语",
      words: window.GRADUATE_WORDS || []
    },
    lianlian: {
      label: "恋恋有词 · 真题词汇",
      category: "考研英语",
      words: window.LIANLIAN_WORDS || []
    }
  };
  const savedPdfWords = loadPdfWords();
  if (savedPdfWords) books.pdf = pdfBook(savedPdfWords);
  const unimportedPdfBook = pdfBook([]);
  const url = new URLSearchParams(window.location.search);
  const pdfAccess = new URLSearchParams(window.location.hash.slice(1)).get("pdf");
  const personalPdf = pdfAccess !== null;
  const openPdf = personalPdf || url.get("book") === "pdf";
  const pageParam = url.get("page") || "";
  const pdfLinkPage = /^\d+$/.test(pageParam) && Number.isSafeInteger(Number(pageParam))
    ? Math.max(1, Number(pageParam))
    : 1;
  const pageSize = 25;
  const compactPageSize = 75;
  const compactViewKey = "cet4-word-study-compact-v1";
  let compactView = loadCompactView();
  let progressSync;
  let currentBookId = openPdf ? "pdf" : loadSelectedBook();
  let words = (books[currentBookId] ?? unimportedPdfBook).words;
  let state = loadState(currentBookId);
  let view = "list";
  let filter = "all";
  let query = "";
  let page = openPdf ? pdfLinkPage : 1;
  let toastTimer;
  let personalPdfFailed = false;

  const nodes = {
    title: document.getElementById("page-title"),
    bookCategory: document.getElementById("book-category"),
    bookSelect: document.getElementById("book-select"),
    progressMenu: document.querySelector(".progress-menu"),
    panelKicker: document.getElementById("panel-kicker"),
    panelTitle: document.getElementById("panel-title"),
    resultSummary: document.getElementById("result-summary"),
    filters: document.getElementById("filter-tabs"),
    rows: document.getElementById("word-rows"),
    table: document.getElementById("word-table"),
    controls: document.getElementById("word-controls"),
    densityToggle: document.getElementById("toggle-density"),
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

  function normalizedWord(word) {
    return word.trim().toLowerCase();
  }

  function loadCompactView() {
    try {
      return localStorage.getItem(compactViewKey) === "true";
    } catch {
      return false;
    }
  }

  function parsePdfWords(data) {
    if (data?.type !== "cet4-pdf-order" || data.version !== 1 ||
        !Array.isArray(data.words) || data.words.length !== pdfWordCount) return null;
    const seen = new Set();
    const isText = (value, maxLength) => typeof value === "string" &&
      value.length <= maxLength && !/[\x00-\x1f\x7f]/.test(value);
    const words = [];
    for (const [index, entry] of data.words.entries()) {
      if (!entry || entry.id !== index + 1 || typeof entry.word !== "string" ||
          !/^[a-z0-9][a-z0-9.-]{0,63}$/i.test(entry.word) ||
          !isText(entry.ipa, 100) || !isText(entry.meaning, 1000) || !entry.meaning.trim()) return null;
      const spelling = normalizedWord(entry.word);
      if (seen.has(spelling)) return null;
      seen.add(spelling);
      words.push({ id: entry.id, word: entry.word, ipa: entry.ipa, meaning: entry.meaning });
    }
    return words;
  }

  function loadPdfWords() {
    try {
      return parsePdfWords(JSON.parse(localStorage.getItem(pdfBookKey) || "null"));
    } catch {
      return null;
    }
  }

  function pdfBook(words) {
    return { label: "考纲高频词（PDF 原顺序）", category: "大学英语四级", words };
  }

  function createEmptyState() {
    return { known: {}, review: {}, today: { date: todayKey(), done: {} } };
  }

  function storageKey(bookId) {
    return "cet4-word-study-state-v1:" + bookId;
  }

  function loadSelectedBook() {
    try {
      const savedBookId = localStorage.getItem("cet4-word-study-selected-book-v1");
      return savedBookId === "pdf" || Object.hasOwn(books, savedBookId) ? savedBookId : "full";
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
        today,
        ...(bookId === "pdf" ? { copiedFromCommon: saved.copiedFromCommon || {} } : {})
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
    let list = words;
    if (view === "review") {
      list = words.filter(word => Boolean(state.review[word.id]));
      if (currentBookId !== "pdf") {
        list.sort((left, right) => state.review[left.id].addedAt - state.review[right.id].addedAt || left.id - right.id);
      }
    } else if (filter === "unmarked") {
      list = list.filter(word => !state.known[word.id] && !state.review[word.id]);
    } else if (filter === "known") {
      list = list.filter(word => Boolean(state.known[word.id]));
    }
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
    if (!normalizedQuery) return list;
    return list.filter(word => (word.word + " " + pronunciationsFor(word).map(([ipa]) => formatIpa(ipa)).join(" ") +
      " " + word.meaning).toLocaleLowerCase("zh-CN").includes(normalizedQuery));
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

  function pronunciationsFor(entry) {
    const pronunciations = window.CET4_PRONUNCIATIONS?.[entry.word.toLowerCase()];
    if (Array.isArray(pronunciations)) return pronunciations;
    return entry.ipa ? [[entry.ipa]] : [];
  }

  function formatIpa(ipa) {
    return ipa.startsWith("/") ? ipa : "/" + ipa + "/";
  }

  function renderPronunciations(entry) {
    const rows = pronunciationsFor(entry);
    if (!rows.length) return "";
    return '<div class="word-ipa">' + escapeHtml(formatIpa(rows[0][0])) + '</div>';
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
        '<span class="word-title" lang="en">' + escapeHtml(word.word) + '</span>', "") +
        renderPronunciations(word) +
      '</td>' +
      '<td class="word-meaning"><div class="definition-layout"><span>' +
        escapeHtml((word.meaning || "暂无释义").replace(/(?:\\r)?\\n|\r?\n/g, "；")) + '</span>' +
        '<details class="similar-words" data-word="' + escapeHtml(word.word) + '">' +
          '<summary>形近词</summary><div class="similar-words-content"></div>' +
        '</details></div></td>' +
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
    candidates.forEach(candidate => window.wordAudio.preload(candidate.word));
    content.innerHTML = candidates.length ? '<ul>' + candidates.map(candidate => {
      const label = '<span class="similar-spelling" lang="en">' + highlightSpelling(word, candidate.word) + '</span>';
      return '<li>' + renderSpeakButton(candidate.word, label, "similar-speak") + renderPronunciations(candidate) +
        '<div>' + escapeHtml(candidate.meaning) + '</div></li>';
    }).join("") + '</ul>' : '<p>暂未找到拼写足够接近的词。</p>';
  }, true);

  function usesPdfPages() {
    return currentBookId === "pdf" && view === "list" && filter === "all" && !query.trim();
  }

  function renderRows() {
    const results = filteredWords();
    const pdfPages = usesPdfPages();
    const rowsPerPage = pdfPages ? 32 : compactView ? compactPageSize : pageSize;
    const firstPageSize = pdfPages ? 20 : rowsPerPage;
    const pageCount = 1 + Math.max(0, Math.ceil((results.length - firstPageSize) / rowsPerPage));
    page = Math.min(page, pageCount);
    const lastPage = pdfPages && compactView && page > 1 ? Math.min(pageCount, page + 1) : page;
    const startIndex = pdfPages
      ? page === 1 ? 0 : firstPageSize + (page - 2) * rowsPerPage
      : (page - 1) * rowsPerPage;
    const endIndex = pdfPages
      ? Math.min(firstPageSize + (lastPage - 1) * rowsPerPage, results.length)
      : Math.min(page * rowsPerPage, results.length);
    const shown = results.slice(startIndex, endIndex);
    const hasWords = shown.length > 0;
    shown.slice(0, pdfPages && !compactView ? rowsPerPage : pageSize)
      .forEach(word => window.wordAudio.preload(word.word));
    nodes.table.classList.toggle("is-compact", compactView);
    nodes.densityToggle.setAttribute("aria-pressed", String(compactView));
    const densityLabel = compactView ? "常规" : "紧凑";
    nodes.densityToggle.querySelector("span").textContent = densityLabel;
    nodes.densityToggle.setAttribute("aria-label", "切换到" + densityLabel + "版");
    nodes.densityToggle.title = "切换到" + densityLabel + "版";
    nodes.table.hidden = !hasWords;
    nodes.empty.hidden = hasWords;
    nodes.footer.hidden = !hasWords;
    nodes.rows.innerHTML = shown.map(renderWordRow).join("");
    nodes.panelKicker.hidden = !pdfPages || !hasWords;
    const pageLabel = lastPage === page ? String(page) : page + "–" + lastPage;
    nodes.panelKicker.textContent = pdfPages && hasWords ? "PDF 第 " + pageLabel + " 页" : "";
    nodes.resultSummary.textContent = results.length
      ? (startIndex + 1).toLocaleString("zh-CN") + "–" + endIndex.toLocaleString("zh-CN") + " / " + results.length.toLocaleString("zh-CN") + " 词"
      : "0 个词";
    document.getElementById("range-label").textContent = results.length
      ? "显示 " + (startIndex + 1) + "–" + endIndex + " 个，共 " + results.length.toLocaleString("zh-CN") + " 个"
      : "共 0 个词";
    document.getElementById("page-number").textContent = (pdfPages ? "PDF " : "") + pageLabel + " / " + pageCount;
    document.getElementById("previous-page").disabled = page <= 1;
    document.getElementById("next-page").disabled = lastPage >= pageCount;
    nodes.pageJumpInput.max = pageCount;
    nodes.pageJumpInput.setAttribute("aria-label", pdfPages ? "跳转 PDF 页码" : "跳转页码");
    if (document.activeElement !== nodes.pageJumpInput) nodes.pageJump.reset();
    if (!hasWords) renderEmptyState();
  }

  function renderEmptyState() {
    if (currentBookId === "pdf" && !books.pdf && personalPdf) {
      nodes.emptyTitle.textContent = personalPdfFailed ? "个人词书加载失败" : "正在打开 1367 词词书";
      nodes.emptyDescription.textContent = personalPdfFailed ? "请重新打开完整的个人词书链接。" : "";
      nodes.emptyAction.hidden = true;
    } else if (currentBookId === "pdf" && !books.pdf) {
      nodes.emptyTitle.textContent = "请导入 1367 词 PDF 词书";
      nodes.emptyDescription.textContent = "选择 1367词-PDF原顺序.json。每个浏览器首次使用时导入一次。";
      nodes.emptyAction.textContent = "导入 PDF 词序";
      nodes.emptyAction.hidden = false;
    } else if (!words.length) {
      nodes.emptyTitle.textContent = "词库没有载入";
      nodes.emptyDescription.textContent = "请确认词书数据文件和 index.html 保存在同一文件夹。";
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
    const book = books[currentBookId] ?? unimportedPdfBook;
    const needsPdf = book === unimportedPdfBook;
    const reviewMode = view === "review";
    nodes.bookSelect.value = currentBookId;
    nodes.controls.hidden = needsPdf;
    document.getElementById("default-book-source").hidden = currentBookId === "pdf";
    document.getElementById("pdf-book-source").hidden = currentBookId !== "pdf" || needsPdf;
    nodes.bookCategory.textContent = book.category;
    nodes.title.textContent = book.label;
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
    if (progressSync?.code) state = loadState(currentBookId);
    if (state.today.date !== todayKey()) state.today = { date: todayKey(), done: {} };
    if (state.copiedFromCommon) delete state.copiedFromCommon[key];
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
    if (progressSync?.code) {
      const word = words.find(entry => entry.id === Number(id));
      if (word) progressSync.queue([entryForSync(currentBookId, word, state, now)]);
    }
    renderPage();
  }

  document.addEventListener("click", event => {
    if (nodes.progressMenu.open && !nodes.progressMenu.contains(event.target)) nodes.progressMenu.open = false;

    if (event.target.closest(".skip-link")) {
      event.preventDefault();
      focusWordList();
      return;
    }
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
          () => showToast("发音加载失败，请稍后重试"));
      } else {
        markWord(actionButton.dataset.id, actionButton.dataset.action);
      }
      return;
    }
    if (event.target.closest("#previous-page") && page > 1) {
      if (compactView && usesPdfPages()) page = page === 2 ? 1 : page === 3 ? 2 : Math.max(1, page - 2);
      else page -= 1;
      renderRows();
      focusWordList();
      return;
    }
    if (event.target.closest("#next-page")) {
      page += compactView && usesPdfPages() && page > 1 ? 2 : 1;
      renderRows();
      focusWordList();
      return;
    }
    if (event.target.closest("#empty-action")) {
      if (currentBookId === "pdf" && !books.pdf) {
        pdfOrderFile.click();
        return;
      }
      view = "list";
      filter = "all";
      query = "";
      nodes.search.value = "";
      page = 1;
      renderPage();
    }
  });

  nodes.progressMenu.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !nodes.progressMenu.open) return;
    nodes.progressMenu.open = false;
    nodes.progressMenu.querySelector("summary").focus();
  });

  nodes.densityToggle.addEventListener("click", () => {
    const pdfPages = usesPdfPages();
    const firstIndex = pdfPages ? page : (page - 1) * (compactView ? compactPageSize : pageSize);
    compactView = !compactView;
    if (pdfPages) page = firstIndex;
    else page = 1 + Math.floor(firstIndex / (compactView ? compactPageSize : pageSize));
    try {
      localStorage.setItem(compactViewKey, String(compactView));
    } catch {
      // The current view can still be switched when storage is unavailable.
    }
    renderRows();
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
    input.value = "";
    input.removeAttribute("aria-invalid");
    page = target;
    renderRows();
    focusWordList();
  });
  function focusWordList() {
    nodes.panelTitle.focus({ preventScroll: true });
    nodes.panelTitle.closest(".panel-heading").scrollIntoView({ block: "start" });
  }
  nodes.pageJumpInput.addEventListener("input", () => nodes.pageJumpInput.removeAttribute("aria-invalid"));

  nodes.search.addEventListener("input", () => {
    query = nodes.search.value;
    page = 1;
    renderRows();
  });

  function selectBook(bookId, targetPage = 1) {
    currentBookId = bookId;
    try {
      localStorage.setItem("cet4-word-study-selected-book-v1", currentBookId);
    } catch {
      showToast("当前浏览器无法保存词书选择");
    }
    words = (books[currentBookId] ?? unimportedPdfBook).words;
    state = loadState(currentBookId);
    view = "list";
    filter = "all";
    query = "";
    page = targetPage;
    nodes.search.value = "";
    renderPage();
  }

  function renderBookOptions() {
    nodes.bookSelect.replaceChildren(...Object.entries(books).map(([bookId, book]) =>
      new Option(book.label, bookId)));
    if (!books.pdf) nodes.bookSelect.add(new Option(unimportedPdfBook.label + (personalPdf ? "" : " · 待导入"), "pdf"));
  }

  nodes.bookSelect.addEventListener("change", () => selectBook(nodes.bookSelect.value));

  function exportProgress() {
    const exported = Object.fromEntries(Object.keys(books).map(bookId => {
      const saved = bookId === currentBookId ? state : loadState(bookId);
      const spellings = new Map(books[bookId].words.map(entry => [String(entry.id), entry.word]));
      const byWord = marks => Object.fromEntries(Object.entries(marks)
        .filter(([id]) => spellings.has(id))
        .map(([id, value]) => [spellings.get(id), value]));
      return [bookId, {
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
  const pdfOrderFile = document.getElementById("import-pdf-order-file");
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

  function commonProgressByPdfId(pdfWords) {
    const source = loadState("common");
    const ids = new Map(books.common.words.map(word => [normalizedWord(word.word), word.id]));
    const copy = createEmptyState();
    copy.copiedFromCommon = {};
    for (const word of pdfWords) {
      const oldId = ids.get(normalizedWord(word.word));
      if (oldId === undefined) continue;
      if (Object.hasOwn(source.known, oldId)) copy.known[word.id] = source.known[oldId];
      if (Object.hasOwn(source.review, oldId)) copy.review[word.id] = source.review[oldId];
      if (Object.hasOwn(copy.known, word.id) || Object.hasOwn(copy.review, word.id)) copy.copiedFromCommon[word.id] = true;
      if (Object.hasOwn(source.today.done, oldId)) copy.today.done[word.id] = true;
    }
    return copy;
  }

  function storePdfWords(pdfWords, previousWords) {
    let seeded = false;
    try {
      if (!previousWords && localStorage.getItem(storageKey("pdf")) === null) {
        localStorage.setItem(storageKey("pdf"), JSON.stringify(commonProgressByPdfId(pdfWords)));
        seeded = true;
      }
      localStorage.setItem(pdfBookKey, JSON.stringify({ type: "cet4-pdf-order", version: 1, words: pdfWords }));
      return true;
    } catch {
      if (seeded) localStorage.removeItem(storageKey("pdf"));
      return false;
    }
  }

  async function openPersonalPdf() {
    let pdfWords;
    try {
      if (!/^[A-Za-z0-9_-]{43}$/.test(pdfAccess)) throw new Error("Invalid access key");
      const keyBytes = Uint8Array.from(atob(pdfAccess.replace(/-/g, "+").replace(/_/g, "/")),
        character => character.charCodeAt(0));
      const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
      const response = await fetch("personal-pdf.enc");
      if (!response.ok) throw new Error("Vocabulary download failed");
      const payload = new Uint8Array(await response.arrayBuffer());
      const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: payload.subarray(0, 12) },
        key, payload.subarray(12));
      pdfWords = parsePdfWords(JSON.parse(new TextDecoder().decode(plaintext)));
      if (!pdfWords) throw new Error("Invalid vocabulary data");
    } catch {
      personalPdfFailed = true;
      if (currentBookId === "pdf") renderPage();
      return;
    }

    const saved = storePdfWords(pdfWords, null);
    activatePdfBook(pdfWords);
    renderBookOptions();
    if (currentBookId === "pdf") {
      selectBook("pdf", pdfLinkPage);
      focusWordList();
    } else {
      nodes.bookSelect.value = currentBookId;
    }
    if (!saved) showToast("词书已打开，当前浏览器无法本地保存");
  }

  document.getElementById("import-pdf-order").hidden = personalPdf;
  document.getElementById("import-pdf-order").addEventListener("click", () => pdfOrderFile.click());
  pdfOrderFile.addEventListener("change", async () => {
    const file = pdfOrderFile.files[0];
    pdfOrderFile.value = "";
    if (!file) return;
    let pdfWords;
    try {
      if (file.size <= 2 * 1024 * 1024) pdfWords = parsePdfWords(JSON.parse(await file.text()));
    } catch {
      // Unreadable or non-JSON files use the same validation message.
    }
    if (!pdfWords) {
      showProgressResult("无法导入，请选择包含 1 至 1367 号词条的 PDF 词序 JSON 文件。");
      if (!books.pdf && currentBookId === "pdf") nodes.emptyDescription.textContent = progressMessage.textContent;
      return;
    }

    const previousWords = loadPdfWords();
    if (previousWords?.some((word, index) => normalizedWord(word.word) !== normalizedWord(pdfWords[index].word))) {
      showProgressResult("这份文件的词序与当前 PDF 词书不同，已保留当前词书。");
      return;
    }

    if (!storePdfWords(pdfWords, previousWords)) {
      showProgressResult("当前浏览器无法保存 PDF 词书，请检查浏览器存储设置。");
      if (!books.pdf && currentBookId === "pdf") nodes.emptyDescription.textContent = progressMessage.textContent;
      return;
    }
    const followPdfLink = openPdf && currentBookId === "pdf" && !books.pdf;
    activatePdfBook(pdfWords);
    renderBookOptions();
    selectBook("pdf", followPdfLink ? pdfLinkPage : 1);
    showProgressResult("已导入 1367 个单词，按 PDF 原顺序排列。");
    if (followPdfLink) focusWordList();
  });

  function validBackup(backup) {
    const isRecord = value => value && typeof value === "object" && !Array.isArray(value);
    const validMarks = (marks, check) => isRecord(marks) &&
      Object.entries(marks).every(([word, value]) => word.trim() && check(value));
    const timestamp = value => Number.isFinite(value) && value >= 0;
    const validBook = book => validMarks(book?.known, timestamp) &&
      validMarks(book?.review, value => isRecord(value) && timestamp(value.addedAt) &&
        timestamp(value.lastReviewedAt) && Number.isInteger(value.attempts) && value.attempts > 0) &&
      typeof book?.today?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(book.today.date) &&
      validMarks(book.today.done, value => value === true);
    const allowedBookIds = new Set([...Object.keys(books), "pdf"]);
    const bookIds = Object.keys(backup?.books || {});
    return backup?.type === "cet4-word-study-progress" && backup.version === 1 &&
      isRecord(backup.books) && ["full", "common"].every(bookId => bookIds.includes(bookId)) &&
      bookIds.every(bookId => allowedBookIds.has(bookId) && validBook(backup.books[bookId]));
  }

  function importProgress(backup) {
    const bookIds = Object.keys(books);
    const byWord = Object.fromEntries(bookIds.map(bookId => [bookId,
      new Map(books[bookId].words.map(entry => [normalizedWord(entry.word), entry.id]))]));
    const target = Object.fromEntries(bookIds.map(bookId => [bookId, loadState(bookId)]));
    const changed = new Set();
    const importedMarks = [];
    const unmatched = new Map();
    let added = 0;
    let retained = 0;

    for (const bookId of bookIds) {
      const source = backup.books[bookId];
      if (!source) continue;
      const today = source.today.date === todayKey() ? source.today.done : {};
      const spellings = new Set([...Object.keys(source.known), ...Object.keys(source.review), ...Object.keys(today)]);
      for (const spelling of spellings) {
        const word = normalizedWord(spelling);
        const destination = bookId === "common" && !byWord.common.has(word) ? "full" : bookId;
        const id = byWord[destination].get(word);
        if (id === undefined) {
          unmatched.set(word, spelling);
          continue;
        }
        const saved = target[destination];
        const mark = Object.hasOwn(source.review, spelling) ? "review"
          : Object.hasOwn(source.known, spelling) ? "known" : null;
        const copiedFromCommon = saved.copiedFromCommon?.[id];
        if (mark && !copiedFromCommon && (Object.hasOwn(saved.known, id) || Object.hasOwn(saved.review, id))) {
          retained += 1;
        } else if (mark) {
          if (copiedFromCommon) {
            delete saved.known[id];
            delete saved.review[id];
            delete saved.copiedFromCommon[id];
          }
          saved[mark][id] = source[mark][spelling];
          added += 1;
          changed.add(destination);
          importedMarks.push({ destination, word });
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
    if (progressSync?.code && importedMarks.length) {
      progressSync.queue(importedMarks.map(({ destination, word }) =>
        entryForSync(destination, syncWordIds[destination].get(word), target[destination])));
    }
    state = target[currentBookId];
    page = 1;
    renderPage();
    const missing = [...unmatched.values()];
    const result = "已导入 " + added + " 条标记，保留 " + retained + " 条已有标记。";
    const pdfNotice = backup.books.pdf && !books.pdf ? " 请先导入 PDF 词序，再重新导入这份备份以恢复 PDF 进度。" : "";
    showProgressResult(result + (missing.length
      ? " 有 " + missing.length + " 个单词未匹配，请保留原备份。"
      : "") + pdfNotice, missing);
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

  function entryForSync(book, word, saved, now = 0) {
    const known = saved.known[word.id];
    const review = saved.review[word.id];
    return {
      book,
      word: normalizedWord(word.word),
      mark: review ? "review" : known !== undefined ? "known" : "clear",
      at: review ? review.lastReviewedAt : known ?? now,
      ...(review ? { review } : {}),
      doneDate: saved.today.done[word.id] ? saved.today.date : null
    };
  }

  function snapshotForSync(onlyBook) {
    const entries = [];
    for (const bookId of onlyBook ? [onlyBook] : Object.keys(books)) {
      const saved = loadState(bookId);
      for (const word of books[bookId].words) {
        if (Object.hasOwn(saved.known, word.id) || saved.review[word.id] || saved.today.done[word.id]) {
          entries.push(entryForSync(bookId, word, saved));
        }
      }
    }
    return entries;
  }

  function applySyncEntries(entries) {
    const updates = new Map();
    for (const entry of entries) {
      if (!Object.hasOwn(syncWordIds, entry.book)) continue;
      const word = syncWordIds[entry.book].get(entry.word);
      if (!word) continue;
      if (!updates.has(entry.book)) updates.set(entry.book, loadState(entry.book));
      const saved = updates.get(entry.book);
      if (saved.copiedFromCommon?.[word.id]) {
        const copied = entryForSync(entry.book, word, saved);
        if (copied.mark !== entry.mark || copied.at !== entry.at) delete saved.copiedFromCommon[word.id];
      }
      delete saved.known[word.id];
      delete saved.review[word.id];
      if (entry.mark === "known") saved.known[word.id] = entry.at;
      if (entry.mark === "review") saved.review[word.id] = entry.review;
      if (entry.doneDate === saved.today.date) saved.today.done[word.id] = true;
    }
    for (const [bookId, saved] of updates) {
      localStorage.setItem(storageKey(bookId), JSON.stringify(saved));
    }
    if (updates.has(currentBookId)) {
      state = updates.get(currentBookId);
      renderPage();
    }
  }

  function indexSyncWords(words) {
    return new Map(words.map(word => [normalizedWord(word.word), word]));
  }

  function activatePdfBook(pdfWords) {
    books.pdf = pdfBook(pdfWords);
    syncWordIds.pdf = indexSyncWords(pdfWords);
    progressSync.refresh();
  }

  const syncWordIds = Object.fromEntries(Object.keys(books).map(id =>
    [id, indexSyncWords(books[id].words)]));
  const syncToggle = document.getElementById("open-sync");
  const syncButtonLabel = document.getElementById("sync-button-label");
  const syncPanel = document.getElementById("sync-panel");
  const syncForm = document.getElementById("sync-form");
  const syncCodeInput = document.getElementById("sync-code");
  const syncConnected = document.getElementById("sync-connected");
  const syncVisibleCode = document.getElementById("show-sync-code");
  const syncStatus = document.getElementById("sync-status");
  const syncMessages = {
    idle: "尚未连接", syncing: "正在同步…", synced: "已同步",
    offline: "待同步，联网后重试", error: "暂时无法同步，标记已保存在本机"
  };
  syncStatus.textContent = syncMessages.idle;
  progressSync = window.createProgressSync({
    endpoint: document.querySelector('meta[name="cet4-sync-endpoint"]').content,
    bookIds: () => Object.keys(books),
    snapshot: snapshotForSync,
    apply: applySyncEntries,
    onStatus(status) {
      if (progressSync) updateSyncControls();
      syncStatus.textContent = syncMessages[status] || syncMessages.error;
      if (status !== "idle") syncButtonLabel.textContent = status === "synced" ? "已同步" : "云端同步";
    }
  });

  function updateSyncControls() {
    syncToggle.hidden = !progressSync.enabled;
    syncForm.hidden = Boolean(progressSync.code);
    syncConnected.hidden = !progressSync.code;
    if (!progressSync.code) {
      hideSyncCode();
      syncButtonLabel.textContent = "云端同步";
    }
  }

  function hideSyncCode() {
    syncVisibleCode.hidden = true;
    syncVisibleCode.value = "";
  }

  syncToggle.addEventListener("click", () => {
    syncPanel.hidden = !syncPanel.hidden;
    syncToggle.setAttribute("aria-expanded", String(!syncPanel.hidden));
    if (syncPanel.hidden) hideSyncCode();
  });
  syncForm.addEventListener("submit", event => {
    event.preventDefault();
    if (progressSync.connect(syncCodeInput.value)) {
      syncCodeInput.value = "";
      updateSyncControls();
    } else {
      syncStatus.textContent = "无法连接，请确认配对码和浏览器存储设置。";
    }
  });
  document.getElementById("create-sync").addEventListener("click", () => {
    const code = progressSync.createCode();
    if (!progressSync.connect(code)) {
      syncStatus.textContent = "浏览器无法保存配对码。";
      return;
    }
    updateSyncControls();
    syncVisibleCode.value = code;
    syncVisibleCode.hidden = false;
  });
  document.getElementById("copy-sync").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(progressSync.code);
      showToast("已复制配对码");
    } catch {
      syncVisibleCode.value = progressSync.code;
      syncVisibleCode.hidden = false;
      syncVisibleCode.select();
    }
  });
  document.getElementById("refresh-sync").addEventListener("click", () => progressSync.refresh());
  document.getElementById("disconnect-sync").addEventListener("click", () => {
    progressSync.disconnect();
    updateSyncControls();
  });
  window.addEventListener("storage", event => {
    if (!progressSync.code || event.key !== storageKey(currentBookId)) return;
    state = loadState(currentBookId);
    renderPage();
  });
  updateSyncControls();

  renderBookOptions();
  renderPage();
  if (personalPdf && !savedPdfWords) {
    openPersonalPdf();
  } else if (openPdf) {
    window.requestAnimationFrame(focusWordList);
  }
})();
