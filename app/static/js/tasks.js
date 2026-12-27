import { categoryLabel, t, categoryWarning } from "./i18n.js";
import { deleteCategory, remove, save } from "./api.js";
import { confirmDeletion } from "./deletion.js";
import { editCategory, chooseCategory } from "./category-editor.js";
import { setupOrdering } from "./ordering.js";
import { icon } from "./icons.js";
import { editTask } from "./task-editor.js";
import { setupComposer } from "./composer.js";

function button(label, className, symbol) {
  const control = document.createElement("button");
  control.type = "button";
  control.className = className;
  control.setAttribute("aria-label", label);
  control.append(icon(symbol));
  return control;
}

// Swap just this field on blur, leaving the next click target in place.
function editableNote(item, onSave) {
  const control = document.createElement("button");
  control.type = "button";
  control.className = "field note";
  control.dir = "auto";
  function refresh() {
    control.textContent = item.note;
    control.classList.toggle("blank", !item.note);
    if (!item.note) {
      const hint = document.createElement("span");
      hint.textContent = t("addNote");
      control.append(icon("art"), hint);
    }
  }
  refresh();
  control.onclick = () => {
    const input = document.createElement("input");
    input.className = control.className;
    input.value = item.note;
    input.dir = "auto";
    input.maxLength = 300;
    input.setAttribute("aria-label", t("note"));
    control.replaceWith(input);
    input.focus();
    input.select();
    input.onkeydown = (event) => {
      if (event.isComposing) return;
      if (event.key === "Escape") input.value = item.note;
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        input.blur();
        control.focus();
      }
    };
    input.onblur = () => {
      const value = input.value.trim();
      input.replaceWith(control);
      if (item.note === value) return;
      item.note = value;
      refresh();
      onSave();
    };
  };
  return control;
}

export function setupTasks(items, categories, journal) {
  const groups = document.querySelector("#groups");
  const finished = document.querySelector("#finished");
  const empty = document.querySelector("#empty");

  function persist(item, { editing = false, newIcon, saveSteps = false } = {}) {
    const { id, subtasks, ...data } = item;
    if (saveSteps) data.subtasks = subtasks;
    if (newIcon) {
      categories.set(item.group_name, newIcon);
      data.new_category_icon = newIcon;
    }
    save("/api/items/" + id, data);
    journal.refreshChoices(editing ? item : null);
  }

  const composer = setupComposer(items, categories, (name, groupName, newIcon) => {
    const item = { id: crypto.randomUUID(), name, group_name: groupName, note: "", details: "", subtasks: [], finished: false };
    items.push(item);
    persist(item, { newIcon });
    render();
    groups.querySelector(`[data-id="${item.id}"] .name`).focus();
  }, confirmCategory, rename);

  function rename(name) {
    editCategory(name, categories, (newName, symbol) => {
      const entries = [...categories];
      categories.clear();
      for (const [key, value] of entries) {
        if (key === name) categories.set(newName, symbol);
        else categories.set(key, value);
      }
      for (const item of items) {
        if (item.group_name === name) item.group_name = newName;
      }
      composer.renamed(name, newName);
      journal.refreshChoices();
      render();
      const item = items.find(item => !item.finished && item.group_name === newName);
      if (item) groups.querySelector(`[data-id="${item.id}"]`).closest("section").querySelector(".rename").focus();
    });
  }

  function removeFromList(removed) {
    const ids = new Set(removed.map(item => item.id));
    const remaining = items.filter(item => !ids.has(item.id));
    items.splice(0, items.length, ...remaining);
    journal.itemsDeleted(removed);
    render();
  }

  function confirmDelete(item, row) {
    confirmDeletion({
      title: t("deleteTaskQuestion"),
      name: item.name,
      description: t("deleteTaskDetail"),
      onDelete() {
        const index = [...document.querySelectorAll(".row")].indexOf(row);
        remove("/api/items/" + item.id);
        removeFromList([item]);
        const rows = document.querySelectorAll(".row");
        const next = rows[index] ?? rows[index - 1];
        const target = next?.closest("details:not([open])")?.querySelector("summary")
          ?? next?.querySelector(".name") ?? document.querySelector("#composer input");
        target.focus({ preventScroll: true });
      },
    });
  }

  function confirmCategory(name) {
    const removed = items.filter(item => item.group_name === name);
    const completed = removed.filter(item => item.finished).length;
    confirmDeletion({
      title: t("deleteCategoryQuestion"),
      name: categoryLabel(name, categories),
      description: categoryWarning(removed.length, completed),
      beforeDelete: () => deleteCategory(name, removed),
      onDelete() {
        categories.delete(name);
        removeFromList(removed);
        document.querySelector("#composer:not([hidden]) input, #add:not([hidden])").focus();
      },
    });
  }

  function makeRow(item) {
    const row = document.createElement("div");
    row.className = "row";
    row.dataset.id = item.id;
    const toggle = button("", "toggle", "check");
    toggle.onclick = () => {
      item.finished = !item.finished;
      persist(item);
      render();
      const target = item.finished
        ? finished.querySelector("summary")
        : groups.querySelector(`[data-id="${item.id}"] .toggle`);
      target.focus({ preventScroll: true });
    };
    const name = document.createElement("button");
    name.type = "button";
    name.className = "field name";
    name.dir = "auto";
    name.setAttribute("aria-haspopup", "dialog");
    name.onclick = () => editTask(item, saveSteps => {
      persist(item, { editing: true, saveSteps });
      const replacement = makeRow(item);
      row.replaceWith(replacement);
      replacement.querySelector(".name").focus({ preventScroll: true });
    }, categories);
    name.textContent = item.name;
    if (item.details) name.append(icon("details"));
    const note = editableNote(item, update);
    const move = button("", "move icon-button", "move");
    move.onclick = () => chooseCategory(item, categories, (destination, newIcon) => {
      if (item.group_name === destination) return;
      item.group_name = destination;
      persist(item, { newIcon });
      render();
      document.querySelector(`.row[data-id="${item.id}"] .move`).focus();
    });
    const trash = button("", "delete", "trash");
    trash.onclick = () => confirmDelete(item, row);
    function labels() {
      name.title = t("openTask") + item.name;
      if (!item.finished) {
        name.title += "\n" + t("dragTask") + item.name;
        name.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
      }
      const action = item.finished ? t("restore") : t("complete");
      toggle.title = action;
      toggle.setAttribute("aria-label", action + " " + item.name);
      move.dataset.tip = t("move");
      move.setAttribute("aria-label", t("moveTask") + item.name);
      trash.dataset.tip = t("deleteActivity");
      trash.setAttribute("aria-label", t("deleteTaskLabel") + item.name);
      name.setAttribute("aria-label", t("openTask") + item.name);
      const noteLabel = item.note ? t("editNoteFor") + item.name + ", " + item.note
        : t("addNoteFor") + item.name;
      note.setAttribute("aria-label", noteLabel);
      note.title = noteLabel;
    }
    function update() {
      labels();
      persist(item, { editing: true });
    }
    labels();
    row.append(toggle, name, note, move, trash);
    return row;
  }

  function render() {
    const active = new Map();
    const done = [];
    for (const item of items) {
      if (item.finished) {
        done.push(item);
      } else {
        if (!active.has(item.group_name)) active.set(item.group_name, []);
        active.get(item.group_name).push(item);
      }
    }
    composer.keepDraft();
    groups.replaceChildren();
    for (const [name, symbol] of categories) {
      const entries = active.get(name);
      if (!entries) continue;
      const section = document.createElement("section");
      section.dataset.category = name;
      const header = document.createElement("header");
      const title = document.createElement("h2");
      const label = categoryLabel(name, categories);
      title.append(icon(symbol), label);
      const plus = button(t("addIn") + label, "icon-button", "plus");
      plus.dataset.tip = t("addToCategory");
      plus.onclick = () => composer.showForm(name, section, plus);
      const actions = document.createElement("div");
      actions.className = "group-actions";
      const trash = button(t("deleteCategory") + label, "delete", "trash");
      trash.dataset.tip = t("deleteCategory").trim();
      trash.onclick = () => confirmCategory(name);
      const pencil = button(t("renameCategory") + label, "rename icon-button", "art");
      pencil.dataset.tip = t("renameCategory").trim();
      pencil.onclick = () => rename(name);
      actions.append(pencil, trash, plus);
      title.tabIndex = 0;
      title.title = t("dragCategory") + label;
      title.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
      header.append(title, actions);
      section.append(header, ...entries.map(makeRow));
      groups.append(section);
    }
    finished.hidden = !done.length;
    finished.querySelector(".count").textContent = done.length;
    finished.querySelector(".rows").replaceChildren(...done.map(makeRow));
    empty.hidden = !!items.length;
    if (!items.length && document.querySelector("#composer").hidden) composer.showForm();
  }

  setupOrdering(groups, items, categories, () => {
    render();
    journal.refreshChoices();
  });
  render();
  return render;
}
