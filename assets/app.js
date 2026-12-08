const chapters = [
  "操作系统引论", "进程管理", "调度与死锁", "存储管理",
  "设备管理", "文件管理", "操作系统接口"
];
const types = ["单选", "多选", "判断", "填空", "简答", "计算", "设计", "连线", "问答", "主观"];
const collections = ["exams", "quizzes", "homework", "original"];
const ui = Object.fromEntries([
  "collected-stat", "original-stat", "collected-count", "original-count", "progress-text",
  "chapters", "search", "types", "sources", "results-count", "only-saved", "index-open",
  "question", "pager", "previous", "position", "next", "index-dialog", "index-list",
  "about-open", "about-dialog", "source-list"
].map(id => [id, document.getElementById(id)]));
const bankButtons = [...document.querySelectorAll("[data-bank]")];

function readStorage() {
  try {
    const record = JSON.parse(localStorage.getItem("os-bank-v1") || "{}");
    return {
      saved: new Set(Array.isArray(record.saved) ? record.saved : []),
      completed: new Set(Array.isArray(record.completed) ? record.completed : [])
    };
  } catch {
    return { saved: new Set(), completed: new Set() };
  }
}

const record = readStorage();
const state = {
  bank: "collected", chapter: 0, index: 0, savedOnly: false,
  banks: { collected: [], original: [] }, matches: []
};

function saveStorage() {
  try {
    localStorage.setItem("os-bank-v1", JSON.stringify({
      saved: [...record.saved], completed: [...record.completed]
    }));
  } catch {
    // The current session still retains its changes.
  }
}

function element(tag, className, message) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (message !== undefined) node.textContent = message;
  return node;
}

function button(className, name) {
  const node = element("button", className, name);
  node.type = "button";
  return node;
}

function setChoices(select, label, choices) {
  const previous = select.value;
  select.replaceChildren(new Option(label, ""), ...choices.map(choice => new Option(choice, choice)));
  select.value = choices.includes(previous) ? previous : "";
}

function normalize(value) {
  return value.normalize("NFKC").toLocaleLowerCase("zh-CN");
}

function updateProgress() {
  const bank = state.banks[state.bank];
  const done = bank.filter(question => record.completed.has(question.id)).length;
  ui["progress-text"].textContent = `本题库已完成 ${done} / ${bank.length} 题`;
}

function renderChapters() {
  const counts = Array(8).fill(0);
  const bank = state.banks[state.bank];
  counts[0] = bank.length;
  for (const question of bank) counts[question.chapter]++;
  ui.chapters.replaceChildren(...["全部章节", ...chapters].map((chapter, index) => {
    const node = button("chapter");
    node.dataset.chapter = index;
    node.setAttribute("aria-pressed", String(state.chapter === index));
    const label = element("span");
    if (index) label.append(element("span", "chapter-index", String(index).padStart(2, "0")));
    label.append(chapter);
    node.append(label, element("span", "chapter-count", counts[index]));
    return node;
  }));
}

function updateBank() {
  const bank = state.banks[state.bank];
  for (const node of bankButtons) {
    const active = node.dataset.bank === state.bank;
    node.setAttribute("aria-pressed", String(active));
    node.classList.toggle("is-active", active);
  }
  setChoices(ui.types, "全部题型", types.filter(type => bank.some(question => question.type === type)));
  const sources = [...new Set(bank.map(question => question.source))];
  setChoices(ui.sources, "全部来源", sources);
  ui.sources.closest("label").hidden = sources.length < 2;
  updateProgress();
  renderChapters();
  filterQuestions();
}

function filterQuestions() {
  const terms = normalize(ui.search.value.trim()).split(/\s+/).filter(Boolean);
  const type = ui.types.value;
  const source = ui.sources.value;
  state.matches = state.banks[state.bank].filter(question =>
    (!state.chapter || question.chapter === state.chapter) &&
    (!type || question.type === type) &&
    (!source || question.source === source) &&
    (!state.savedOnly || record.saved.has(question.id)) &&
    terms.every(term => question.searchText.includes(term))
  );
  state.index = 0;
  ui["only-saved"].setAttribute("aria-pressed", String(state.savedOnly));
  ui["only-saved"].textContent = state.savedOnly ? "★ 只看收藏" : "☆ 只看收藏";
  ui["results-count"].textContent = `共 ${state.matches.length} 题`;
  ui["index-open"].disabled = state.matches.length === 0;
  renderQuestion();
}

function renderPrompt(text) {
  const prompt = element("div", "prompt");
  prompt.id = "question-prompt";
  prompt.tabIndex = -1;
  const lines = text.split("\n");
  const isTableRow = line => line.trim().startsWith("|") && line.trim().endsWith("|");
  const cells = line => line.trim().slice(1, -1).split("|").map(cell => cell.trim());
  const tableDivider = /^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/;
  let paragraph = [];

  function flushParagraph() {
    const body = paragraph.join("\n").trim();
    if (body) prompt.append(element("p", "prompt-text", body));
    paragraph = [];
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (/^\s*```[\w+-]*\s*$/.test(line)) {
      flushParagraph();
      const code = [];
      while (++index < lines.length && !/^\s*```\s*$/.test(lines[index])) code.push(lines[index]);
      const pre = element("pre", "prompt-code");
      pre.append(element("code", "", code.join("\n")));
      prompt.append(pre);
      continue;
    }

    if (isTableRow(line) && tableDivider.test(lines[index + 1] || "")) {
      flushParagraph();
      const table = element("table", "prompt-table");
      const head = table.createTHead().insertRow();
      for (const cell of cells(line)) {
        const header = element("th", "", cell);
        header.scope = "col";
        head.append(header);
      }
      const body = table.createTBody();
      index += 2;
      while (index < lines.length && isTableRow(lines[index])) {
        const row = body.insertRow();
        for (const cell of cells(lines[index++])) row.insertCell().textContent = cell;
      }
      index--;
      const wrapper = element("div", "prompt-table-wrap");
      wrapper.append(table);
      prompt.append(wrapper);
      continue;
    }

    paragraph.push(line);
  }
  flushParagraph();
  return prompt;
}

function renderQuestion(focus = false) {
  const question = state.matches[state.index];
  ui.pager.hidden = !question;
  if (!question) {
    ui.question.removeAttribute("aria-labelledby");
    ui.question.replaceChildren(element("p", "notice", "没有找到符合条件的题目。"));
    return;
  }

  const metadata = element("div", "metadata");
  metadata.id = "question-source";
  metadata.append(
    element("span", "type", question.type),
    element("span", "", chapters[question.chapter - 1]),
    element("span", "", question.locator ? `${question.source} · ${question.locator}` : question.source)
  );
  const savedButton = button("save-button");
  function showSaved() {
    const saved = record.saved.has(question.id);
    savedButton.textContent = saved ? "★" : "☆";
    savedButton.setAttribute("aria-pressed", String(saved));
  }
  savedButton.setAttribute("aria-label", "收藏本题");
  showSaved();
  savedButton.addEventListener("click", () => {
    if (record.saved.has(question.id)) record.saved.delete(question.id);
    else record.saved.add(question.id);
    saveStorage();
    if (state.savedOnly) {
      filterQuestions();
      ui["only-saved"].focus();
    } else {
      showSaved();
    }
  });

  const header = element("div", "question-top");
  header.append(metadata, savedButton);
  const prompt = renderPrompt(question.prompt);
  const body = [header, prompt];
  for (const figure of question.figures || []) {
    const image = element("img");
    image.src = new URL(figure.src, document.baseURI);
    image.alt = figure.alt;
    const frame = element("figure", "figure");
    frame.append(image);
    body.push(frame);
  }

  const choices = question.options?.length > 0;
  const graded = choices && question.correct?.length > 0;
  const inputs = [];
  const submit = button("button primary", "提交答案");
  submit.disabled = true;
  const reveal = button(graded ? "button" : "button primary", "查看答案与解析");
  reveal.setAttribute("aria-controls", "answer");
  reveal.setAttribute("aria-expanded", "false");
  const complete = button("button", record.completed.has(question.id) ? "已完成" : "标记为完成");
  complete.disabled = record.completed.has(question.id);
  const feedback = element("span", "feedback");
  feedback.setAttribute("role", "status");

  if (choices) {
    const options = element(graded ? "fieldset" : "div", "options");
    if (graded) options.append(element("legend", "sr-only", question.type === "多选" ? "选择所有正确项" : "选择一项"));
    question.options.forEach((text, index) => {
      const label = element(graded ? "label" : "div", graded ? "option" : "option static-option");
      if (question.type !== "判断") {
        const letter = element("span", "option-letter", question.optionLabels?.[index] || String.fromCharCode(65 + index));
        letter.setAttribute("aria-hidden", "true");
        label.append(letter);
      } else {
        label.classList.add("judgment-option");
      }
      label.append(element("span", "", text));
      options.append(label);
      if (!graded) return;
      const input = element("input");
      input.type = question.type === "多选" ? "checkbox" : "radio";
      input.name = "response";
      input.value = index;
      input.addEventListener("change", () => {
        submit.disabled = !inputs.some(item => item.checked);
        feedback.textContent = "";
        for (const item of inputs) item.parentElement.classList.remove("is-correct", "is-incorrect");
      });
      inputs.push(input);
      label.prepend(input);
    });
    body.push(options);
  }

  const actions = element("div", "question-actions");
  if (graded) actions.append(submit);
  actions.append(reveal);
  if (!graded) actions.append(complete);
  actions.append(feedback);

  const answer = element("section", "answer");
  answer.id = "answer";
  answer.hidden = true;
  answer.append(
    element("h4", "", "参考答案"),
    element("p", "answer-value", question.answer),
    element("p", "answer-detail", question.explanation),
    element("p", "reference", `解析依据 · ${question.reference}`)
  );

  function showAnswer(visible) {
    answer.hidden = !visible;
    reveal.setAttribute("aria-expanded", String(visible));
    reveal.textContent = visible ? "收起答案与解析" : "查看答案与解析";
    if (!visible) {
      for (const input of inputs) input.parentElement.classList.remove("is-correct", "is-incorrect");
    }
  }

  function markComplete() {
    record.completed.add(question.id);
    saveStorage();
    updateProgress();
  }

  reveal.addEventListener("click", () => showAnswer(answer.hidden));
  complete.addEventListener("click", () => {
    markComplete();
    complete.disabled = true;
    complete.textContent = "已完成";
  });
  submit.addEventListener("click", () => {
    const selected = inputs.filter(input => input.checked).map(input => Number(input.value));
    if (selected.length === 0) return;
    const correct = question.correct;
    const pass = selected.length === correct.length && selected.every(index => correct.includes(index));
    showAnswer(true);
    feedback.dataset.kind = pass ? "correct" : "incorrect";
    feedback.textContent = pass ? "回答正确" : "回答有误，请对照解析";
    inputs.forEach((input, index) => {
      input.parentElement.classList.toggle("is-correct", correct.includes(index));
      input.parentElement.classList.toggle("is-incorrect", input.checked && !correct.includes(index));
    });
    markComplete();
  });

  ui.question.setAttribute("aria-labelledby", metadata.id);
  ui.question.replaceChildren(...body, actions, answer);
  ui.previous.disabled = state.index === 0;
  ui.next.disabled = state.index === state.matches.length - 1;
  ui.position.textContent = `${state.index + 1} / ${state.matches.length}`;
  if (focus) prompt.focus();
}

for (const node of bankButtons) {
  node.addEventListener("click", () => {
    if (state.bank === node.dataset.bank) return;
    state.bank = node.dataset.bank;
    state.chapter = 0;
    state.savedOnly = false;
    ui.search.value = "";
    ui.types.value = "";
    ui.sources.value = "";
    updateBank();
  });
}

ui.chapters.addEventListener("click", event => {
  const active = event.target.closest("[data-chapter]");
  if (!active) return;
  state.chapter = Number(active.dataset.chapter);
  for (const node of ui.chapters.children) node.setAttribute("aria-pressed", String(node === active));
  filterQuestions();
});

for (const control of [ui.search, ui.types, ui.sources]) {
  control.addEventListener(control === ui.search ? "input" : "change", filterQuestions);
}

ui["only-saved"].addEventListener("click", () => {
  state.savedOnly = !state.savedOnly;
  filterQuestions();
});

ui.previous.addEventListener("click", () => {
  if (state.index > 0) state.index--;
  renderQuestion(true);
});
ui.next.addEventListener("click", () => {
  if (state.index < state.matches.length - 1) state.index++;
  renderQuestion(true);
});

ui["index-open"].addEventListener("click", () => {
  ui["index-list"].replaceChildren(...state.matches.map((question, index) => {
    const row = button("index-row");
    row.dataset.index = index;
    if (index === state.index) row.setAttribute("aria-current", "true");
    const description = element("span");
    description.append(
      element("span", "index-prompt", question.prompt.split("\n", 1)[0]),
      element("small", "", [question.type, question.source, question.locator].filter(Boolean).join(" · "))
    );
    row.append(element("span", "index-number", String(index + 1).padStart(2, "0")), description);
    return row;
  }));
  const dialog = ui["index-dialog"];
  dialog.showModal();
  const current = ui["index-list"].querySelector('[aria-current="true"]');
  current?.scrollIntoView({ block: "nearest" });
});

ui["index-list"].addEventListener("click", event => {
  const row = event.target.closest("[data-index]");
  if (!row) return;
  state.index = Number(row.dataset.index);
  ui["index-dialog"].close();
  renderQuestion(true);
});

ui["about-open"].addEventListener("click", () => ui["about-dialog"].showModal());

async function loadBanks() {
  try {
    const datasets = await Promise.all(collections.map(async collection => {
      const response = await fetch(`./data/${collection}.json`, { cache: "no-cache" });
      if (!response.ok) throw new Error(`Could not load ${collection}: ${response.status}`);
      return (await response.json()).map(question => ({
        ...question,
        searchText: normalize([
          question.prompt, question.source, question.locator, question.type,
          chapters[question.chapter - 1], ...(question.options || [])
        ].join(" "))
      }));
    }));
    const [exams, quizzes, homework, original] = datasets;
    state.banks.collected = [...exams, ...quizzes, ...homework];
    state.banks.original = original;
    for (const [name, bank] of Object.entries(state.banks)) {
      ui[`${name}-stat`].textContent = bank.length;
      ui[`${name}-count`].textContent = `${bank.length} 题`;
    }
    const counts = new Map();
    for (const question of state.banks.collected) counts.set(question.source, (counts.get(question.source) || 0) + 1);
    ui["source-list"].replaceChildren(...[...counts].map(([source, count]) =>
      element("li", "", `${source}（${count} 题）`)
    ));
    updateBank();
  } catch (error) {
    console.error(error);
    ui["results-count"].textContent = "题库加载失败";
    ui.question.replaceChildren(element("p", "notice",
      location.protocol === "file:" ? "请通过 GitHub Pages 或本地 HTTP 服务打开此页面。" : "请刷新页面重试。"
    ));
  } finally {
    ui.question.setAttribute("aria-busy", "false");
  }
}

loadBanks();
