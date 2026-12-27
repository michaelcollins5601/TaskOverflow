import { weeklyGoals } from "./weekly-goals.js";
import { read, waitForWrites } from "./api.js";
import { locale, t } from "./i18n.js";

const dialog = document.querySelector("#weekly");
const find = selector => dialog.querySelector(selector);
const asDate = key => new Date(key + "T12:00:00Z");
const formatter = options => new Intl.DateTimeFormat(locale(), { timeZone: "UTC", ...options });
const dayLabel = day => formatter({ weekday: "long", day: "numeric", month: "long" }).format(asDate(day.day));
const shortDay = day => formatter({ weekday: "short" }).format(asDate(day.day)).replace(/^יום /, "");

function rangeLabel(days) {
  const range = formatter({ day: "numeric", month: "long", year: "numeric" })
    .formatRange(asDate(days[0].day), asDate(days[6].day));
  // Keep a same-month numeric range in ascending order inside RTL text.
  return range.replace(/^(\d+–\d+)/, "\u2066$1\u2069");
}

function offset(day, delta) {
  const date = asDate(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function describe(node, text, hint = text) {
  node.dataset.help = hint;
  node.setAttribute("aria-label", text);
}

function setupTips() {
  const tip = find("#week-tip");
  function hide() { tip.hidden = true; }
  function show(event) {
    const node = event.target.closest("[data-help]");
    if (!node) return hide();
    tip.textContent = node.dataset.help;
    tip.hidden = false;
    const box = node.getBoundingClientRect();
    const x = box.left + (box.width - tip.offsetWidth) / 2;
    tip.style.left = Math.max(8, Math.min(x, innerWidth - tip.offsetWidth - 8)) + "px";
    const top = box.top - tip.offsetHeight - 8;
    tip.style.top = (top > 4 ? top : box.bottom + 8) + "px";
  }
  dialog.addEventListener("pointerover", show);
  dialog.addEventListener("pointerdown", show);
  dialog.addEventListener("focusin", show);
  dialog.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch") hide();
  });
  dialog.addEventListener("focusout", hide);
  dialog.addEventListener("scroll", hide, true);
  dialog.addEventListener("close", hide);
  window.addEventListener("resize", hide);
}

function showStats(days) {
  const total = days.reduce((sum, d) => sum + d.total, 0);
  const completed = days.reduce((sum, d) => sum + d.completed, 0);
  const rated = days.filter(d => d.rating !== null);
  const active = days.filter(d => Object.keys(d.activities).length);
  const average = rated.length
    ? (rated.reduce((sum, d) => sum + d.rating, 0) / rated.length).toFixed(1) + " / 5"
    : "—";
  find("#week-tasks strong").textContent = total ? completed + " / " + total : "—";
  find("#week-average strong").textContent = average;
  find("#week-active strong").textContent = active.length + " / 7";
  const progress = find("#week-tasks progress");
  progress.hidden = !total;
  progress.max = total || 1;
  progress.value = completed;
}

function showMatrix(days, items, categories, goals) {
  const recorded = new Map(days.flatMap(d => Object.entries(d.activities)));
  const ranks = new Map([...categories.keys()].map((name, index) => [name, index]));
  const ordered = [...items].sort((a, b) => ranks.get(a.group_name) - ranks.get(b.group_name));
  // Keep recorded activities (including archived ones) above unmarked rows.
  const rows = new Map();
  for (const item of ordered) {
    if (recorded.has(item.id)) rows.set(item.id, recorded.get(item.id));
  }
  for (const [id, name] of recorded) rows.set(id, name);
  for (const item of ordered) {
    if ((!item.finished || goals.hasTarget(item.id)) && !rows.has(item.id)) rows.set(item.id, item.name);
  }
  const matrix = find("#week-matrix");
  matrix.hidden = !rows.size;
  find("#week-empty").hidden = !!rows.size;
  const heading = element("tr");
  heading.append(element("th"), ...days.map(day => element("th", shortDay(day))), element("th", t("goal")));
  find("thead").replaceChildren(heading);
  const body = find("tbody");
  body.replaceChildren();
  const live = new Set(items.map(item => item.id));
  for (const [id, name] of rows) {
    const row = element("tr");
    const label = element("th");
    label.scope = "row";
    label.append(element("bdi", name));
    row.append(label);
    for (const day of days) {
      const marked = Object.hasOwn(day.activities, id);
      const cell = element("td");
      const dot = element("span");
      dot.className = marked ? "marked" : "unmarked";
      dot.tabIndex = body.childElementCount === 0 && row.children.length === 1 ? 0 : -1;
      dot.setAttribute("role", "img");
      const hint = dayLabel(day);
      describe(dot, [name, hint, t(marked ? "marked" : "unmarked")].join(" · "), hint);
      cell.append(dot);
      row.append(cell);
    }
    const goal = element("td");
    goal.className = "goal-cell";
    if (live.has(id)) goal.append(goals.button(id, name, row.querySelectorAll(".marked").length));
    else goal.textContent = "—";
    row.append(goal);
    body.append(row);
  }
  matrix.scrollTop = 0;
}

// One tab stop for the matrix, with arrow navigation matching the visual order.
function moveCell(event) {
  const cell = event.target.closest("td:not(.goal-cell)");
  if (!cell) return;
  const forward = document.documentElement.dir === "rtl" ? -1 : 1;
  const delta = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, forward], ArrowLeft: [0, -forward] }[event.key];
  if (!delta) return;
  event.preventDefault();
  const row = find("tbody").rows[cell.parentElement.sectionRowIndex + delta[0]];
  const next = row?.cells[cell.cellIndex + delta[1]]?.querySelector("span[data-help]");
  if (!next) return;
  event.target.tabIndex = -1;
  next.tabIndex = 0;
  next.focus();
}

function showBars(days) {
  const chart = find("#week-bars");
  chart.replaceChildren();
  for (let n = 0; n <= 5; n++) {
    const tick = element("span");
    tick.className = "week-tick";
    tick.append(element("span", n));
    tick.style.bottom = n * 20 + "%";
    chart.append(tick);
  }
  for (const day of days) {
    const column = element("div");
    column.tabIndex = 0;
    column.setAttribute("role", "img");
    const rating = day.rating ? day.rating + t("outOfFive") + t("rating" + day.rating) : t("unrated");
    describe(column, dayLabel(day) + " · " + rating);
    const bar = element("span");
    bar.style.height = (day.rating ?? 0) * 20 + "%";
    column.append(bar, element("small", shortDay(day)));
    chart.append(column);
  }
}

function toggleDays(open) {
  const toggle = find("#show-days");
  toggle.setAttribute("aria-expanded", open);
  toggle.querySelector("span").textContent = t(open ? "hideDays" : "showDays");
  const days = find("#week-days");
  days.hidden = !open;
  if (open) days.scrollIntoView({ block: "nearest" });
}

function showDays(days) {
  toggleDays(false);
  const list = find("#week-days");
  list.replaceChildren();
  for (const day of days) {
    const entry = element("article");
    const note = element("p", day.note.trim() || t("noDayNote"));
    note.dir = "auto";
    if (!day.note.trim()) note.className = "missing";
    entry.append(element("strong", dayLabel(day)), note);
    list.append(entry);
  }
  list.scrollTop = 0;
}

export function setupWeekly(items, categories, selectedDay) {
  const content = find("#week-content");
  const note = find("#week-note");
  const error = find("#week-error");
  const previous = find("#week-prev");
  const next = find("#week-next");
  const submit = find(".submit");
  let week;
  let saving = false;
  let request = 0;
  const goals = weeklyGoals(dialog);
  const dirty = () => week && (note.value !== week.note || goals.changed());
  const allowDiscard = () => !dirty() || window.confirm(t("discardWeek"));
  setupTips();
  find("tbody").onkeydown = moveCell;
  find("#show-days").onclick = () => toggleDays(find("#week-days").hidden);
  function showError(message, retry) {
    error.querySelector("span").textContent = message;
    error.querySelector("button").onclick = retry;
    error.hidden = false;
    dialog.scrollTop = 0;
  }

  async function load(day) {
    const current = ++request;
    error.hidden = true;
    find("#week-loading").hidden = false;
    previous.disabled = next.disabled = true;
    content.inert = true;
    try {
      await waitForWrites();
      const data = await read("/api/weeks/" + day);
      if (request !== current) return;
      week = data;
      const { days } = data;
      find("#week-range").textContent = rangeLabel(days);
      content.hidden = false;
      showStats(days);
      showFocus(data.focus ?? []);
      goals.load(data);
      showMatrix(days, items, categories, goals);
      showBars(days);
      showDays(days);
      note.value = data.note;
      note.scrollTop = 0;
      dialog.scrollTop = 0;
    } catch (reason) {
      if (request !== current) return;
      if (reason.message === t("pending")) dialog.close();
      else showError(t("weekError"), () => { if (allowDiscard()) load(day); });
    } finally {
      if (request === current) {
        find("#week-loading").hidden = true;
        content.inert = false;
        previous.disabled = !week || week.days[0].day <= "0001-01-07";
        next.disabled = !week || week.days[6].day >= "9999-12-25";
      }
    }
  }

  document.querySelector("#open-week").onclick = () => {
    const day = selectedDay();
    if (!day) return;
    week = null;
    content.hidden = true;
    find("#week-range").textContent = "";
    dialog.showModal();
    load(day);
  };
  function navigate(delta) {
    if (!saving && allowDiscard()) load(offset(week.days[0].day, delta));
  }
  previous.onclick = () => navigate(-7);
  next.onclick = () => navigate(7);
  dialog.oncancel = event => {
    if (saving || !allowDiscard()) event.preventDefault();
  };
  dialog.onclose = () => { request++; };
  find("#week-close").onclick = find(".cancel").onclick = () => dialog.requestClose();
  window.addEventListener("beforeunload", event => {
    if (dialog.open && dirty()) event.preventDefault();
  });

  async function save() {
    if (saving) return;
    if (!dirty()) return dialog.close();
    saving = true;
    error.hidden = true;
    dialog.setAttribute("aria-busy", "true");
    note.readOnly = submit.disabled = find("#week-matrix").inert = true;
    try {
      const response = await fetch("/api/weeks/" + week.days[0].day, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: note.value !== week.note ? note.value : undefined, goals: goals.edits() }), signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error();
      dialog.close();
    } catch {
      showError(t("noResponse"), save);
    } finally {
      saving = false;
      note.readOnly = submit.disabled = find("#week-matrix").inert = false;
      dialog.removeAttribute("aria-busy");
    }
  }
  submit.onclick = save;
  note.onkeydown = event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      save();
    }
  };
}

function showFocus(entries) {
  const section = find("#week-focus");
  section.hidden = !entries.length;
  const format = ms => {
    const seconds = Math.floor(ms / 1000);
    const units = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    return units.map(n => String(n).padStart(2, "0")).join(":");
  };
  section.querySelector("strong").textContent = format(entries.reduce((sum, e) => sum + e.milliseconds, 0));
  const list = section.querySelector("ul");
  list.replaceChildren();
  for (const entry of entries) {
    const row = element("li");
    const bar = element("progress");
    bar.max = entries[0].milliseconds;
    bar.value = entry.milliseconds;
    bar.setAttribute("aria-hidden", "true");
    row.append(element("bdi", entry.activity_name ?? t("unlinkedTime")), bar,
      element("bdi", format(entry.milliseconds)));
    list.append(row);
  }
}
