import { openFocus } from "./focus.js";
import { moveDailyTask, remove, save } from "./api.js";
import { confirmDeletion } from "./deletion.js";
import { locale, t } from "./i18n.js";
import { icon } from "./icons.js";
import { setupPlanOrdering } from "./ordering.js";
import { editTask } from "./task-editor.js";

export function setupPlan(items, categories, time, tasks) {
  const section = document.querySelector("#plan");
  const list = section.querySelector("ul");
  const meter = section.querySelector(".plan-progress");
  const bar = meter.querySelector("progress");
  const add = section.querySelector("#add-daily");
  const status = section.querySelector("#plan-status");
  let moving = false;
  const planPath = () => "/api/days/" + time.dateTime + "/plan";
  const path = task => planPath() + "/" + task.id;

  setupPlanOrdering(list, () => tasks, task => {
    save(planPath() + "/order", tasks.map(item => item.id));
    render();
    list.children[tasks.indexOf(task)].querySelector(".plan-name").focus();
  });

  function progress() {
    meter.hidden = !tasks.length;
    bar.max = tasks.length || 1;
    bar.value = tasks.filter(task => task.finished).length;
    meter.querySelector("output").textContent = bar.value + " / " + tasks.length;
  }

  function edit(task, isNew = false) {
    editTask(task, () => {
      if (isNew) tasks.push(task);
      save(path(task), task);
      render();
      list.children[tasks.indexOf(task)].querySelector(".plan-name").focus({ preventScroll: true });
    }, categories, { date: time.textContent, items, isNew });
  }

  add.onclick = () => edit({
    id: crypto.randomUUID(), name: "", details: "", subtasks: [], linked_id: null, finished: false,
  }, true);

  async function postpone(task, destination) {
    if (moving) return;
    moving = true;
    section.inert = true;
    status.textContent = "";
    try {
      await moveDailyTask(path(task));
      tasks.splice(tasks.indexOf(task), 1);
      render();
      status.textContent = t("movedDaily") + " · " + destination;
    } catch (error) {
      status.textContent = error.constructor === Error ? error.message : t("moveDailyError");
    } finally {
      section.inert = false;
      moving = false;
      add.focus({ preventScroll: true });
    }
  }

  function render() {
    status.textContent = "";
    const tomorrow = new Date(time.dateTime + "T12:00:00");
    tomorrow.setDate(tomorrow.getDate() + 1);
    const destination = tomorrow.toLocaleDateString(locale(), { day: "numeric", month: "long" });
    list.replaceChildren();
    for (const task of tasks) {
      const row = document.createElement("li");
      row.dataset.id = task.id;
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = task.finished;
      check.setAttribute("aria-label", task.name);
      check.onchange = () => {
        task.finished = check.checked;
        move.hidden = task.finished || time.dateTime === "9999-12-31";
        status.textContent = "";
        progress();
        save(path(task), task);
      };
      const name = document.createElement("button");
      name.className = "plan-name";
      name.title = t("dragTask") + task.name;
      name.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
      name.setAttribute("aria-haspopup", "dialog");
      const label = document.createElement("bdi");
      label.textContent = task.name;
      name.append(label);
      name.onclick = () => edit(task);
      row.append(check, name);

      const parent = items.find(item => item.id === task.linked_id);
      if (parent) {
        const link = document.createElement("button");
        link.className = "plan-link";
        link.dataset.parent = parent.id;
        link.title = t("openTask") + parent.name;
        link.setAttribute("aria-haspopup", "dialog");
        const text = document.createElement("bdi");
        text.textContent = parent.name;
        link.append(icon("link"), text);
        link.onclick = () => document.querySelector(`.row[data-id="${parent.id}"] button.name`).click();
        row.append(link);
      } else {
        task.linked_id = null;
      }
      const focus = document.createElement("button");
      focus.className = "start-focus icon-button";
      focus.dataset.tip = t("focusMode");
      focus.setAttribute("aria-label", t("focusMode") + " · " + task.name);
      focus.setAttribute("aria-haspopup", "dialog");
      focus.append(icon("focus"));
      focus.onclick = () => openFocus(task, parent, path(task), () => {
        render();
        list.children[tasks.indexOf(task)].querySelector(".plan-name").focus({ preventScroll: true });
      });
      row.append(focus);
      const move = document.createElement("button");
      move.type = "button";
      move.className = "next-day icon-button";
      move.hidden = task.finished || time.dateTime === "9999-12-31";
      move.dataset.tip = t("moveDaily") + " · " + destination;
      move.setAttribute("aria-label", move.dataset.tip + " · " + task.name);
      move.append(icon("nextDay"));
      move.onclick = () => postpone(task, destination);
      row.append(move);
      const trash = document.createElement("button");
      trash.className = "delete";
      trash.dataset.tip = t("deleteTask");
      trash.setAttribute("aria-label", t("deleteTaskLabel") + task.name);
      trash.append(icon("trash"));
      trash.onclick = () => confirmDeletion({
        title: t("deleteTaskQuestion"), name: task.name, description: t("deleteDaily"),
        onDelete() {
          remove(path(task));
          tasks.splice(tasks.indexOf(task), 1);
          render();
          add.focus({ preventScroll: true });
        },
      });
      row.append(trash);
      list.append(row);
    }
    progress();
  }

  return {
    render,
    get moving() { return moving; },
    rename(parent) {
      for (const link of list.querySelectorAll(`[data-parent="${parent.id}"]`)) {
        link.title = t("openTask") + parent.name;
        link.querySelector("bdi").textContent = parent.name;
      }
    },
    load(next) { tasks = next; },
    setLoading(value) { section.inert = value; },
  };
}
