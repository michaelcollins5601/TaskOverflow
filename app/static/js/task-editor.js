import { categoryLabel, t } from "./i18n.js";
import { icon } from "./icons.js";
import { editSubtasks } from "./subtasks.js";

export function editTask(item, onSave, categories, daily = null) {
  const dialog = document.querySelector("#task-editor");
  const form = dialog.querySelector("form");
  const { task, note, details } = form.elements;
  const link = form.elements.linked;
  note.closest("label").hidden = !!daily;
  link.closest("label").hidden = !daily;
  link.disabled = !daily;
  if (daily) {
    dialog.querySelector(".task-category").replaceChildren(icon("calendar"), daily.date);
    link.replaceChildren(new Option(t("noLink"), ""));
    const groups = new Map();
    for (const parent of daily.items) {
      if (!groups.has(parent.group_name)) {
        const group = document.createElement("optgroup");
        group.label = categoryLabel(parent.group_name, categories);
        groups.set(parent.group_name, group);
      }
      groups.get(parent.group_name).append(new Option(parent.name, parent.id));
    }
    for (const name of categories.keys()) {
      if (groups.has(name)) link.append(groups.get(name));
    }
    link.value = item.linked_id ?? "";
  } else dialog.querySelector(".task-category").replaceChildren(
    icon(categories.get(item.group_name)), categoryLabel(item.group_name, categories)
  );
  task.value = item.name;
  note.value = item.note ?? "";
  details.value = item.details;
  details.setSelectionRange(0, 0);
  const steps = editSubtasks(form, item.subtasks);
  const changed = () => steps.changed() || task.value !== item.name ||
    (daily ? link.value !== (item.linked_id ?? "") : note.value !== item.note) ||
    details.value !== item.details;
  dialog.oncancel = event => {
    if (changed() && !window.confirm(t("discardTask"))) event.preventDefault();
  };
  form.querySelector(".cancel").onclick = () => dialog.requestClose();
  form.onsubmit = event => {
    event.preventDefault();
    dialog.close();
    if (!changed()) return;
    item.name = task.value.trim();
    if (daily) item.linked_id = link.value || null;
    else item.note = note.value.trim();
    item.details = details.value.trim();
    const saveSteps = steps.changed();
    if (saveSteps) item.subtasks = steps.value();
    onSave(saveSteps);
  };
  form.onkeydown = event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  };
  dialog.showModal();
  dialog.scrollTop = 0;
  if (daily?.isNew) task.focus();
}
