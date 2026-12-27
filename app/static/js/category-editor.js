import { categoryExists, categoryLabel, t } from "./i18n.js";
import { iconPicker } from "./icon-picker.js";
import { updateCategory } from "./api.js";

const dialog = document.querySelector("#category-editor");
const form = dialog.querySelector("form");
const error = dialog.querySelector('[role="alert"]');

function edit(title, field, submit, afterSave, { custom, selectedIcon }) {
  dialog.querySelector("h2").textContent = title;
  field.setAttribute("aria-label", custom ? title : t("categoryName"));
  const picker = iconPicker(selectedIcon);
  picker.hidden = Boolean(custom);
  const fields = dialog.querySelector(".editor-field");
  fields.replaceChildren(field);
  if (custom) fields.append(custom);
  fields.append(picker);
  error.hidden = true;
  form.onsubmit = async event => {
    event.preventDefault();
    const source = custom && !field.value ? custom : field;
    const value = source.value.trim();
    if (!value) return source.focus();
    const symbol = picker.hidden ? undefined : form.elements.categoryIcon.value;
    dialog.oncancel = event => event.preventDefault();
    for (const control of form.elements) control.disabled = true;
    try {
      await submit(value, symbol);
    } catch (reason) {
      error.textContent = reason.constructor === Error ? reason.message : t("noConnection");
      error.hidden = false;
      return;
    } finally {
      dialog.oncancel = null;
      for (const control of form.elements) control.disabled = false;
      field.focus();
    }
    dialog.close();
    afterSave(value, symbol);
  };
  dialog.showModal();
  field.focus();
}

form.querySelector(".cancel").onclick = () => dialog.close();

export function editCategory(name, categories, onRename) {
  const input = document.createElement("input");
  input.required = true;
  input.maxLength = 50;
  const label = categoryLabel(name, categories);
  input.value = label;
  input.dir = "auto";
  const current = categories.get(name);
  const storedName = value => value === label ? name : value;
  edit(t("rename"), input, (value, symbol) => {
    const next = storedName(value);
    if (next === name && symbol === current) return;
    if (categoryExists(next, categories, name)) throw new Error(t("duplicate"));
    return updateCategory(name, next, symbol);
  }, (value, symbol) => {
    const next = storedName(value);
    if (next !== name || symbol !== current) onRename(next, symbol);
  }, { selectedIcon: current });
  input.select();
}

export function chooseCategory(item, categories, onMove) {
  const select = document.createElement("select");
  for (const name of categories.keys()) select.add(new Option(categoryLabel(name, categories), name));
  select.add(new Option(t("newCategory"), ""));
  select.value = item.group_name;
  const custom = document.createElement("input");
  custom.hidden = true;
  custom.dir = "auto";
  custom.maxLength = 50;
  custom.placeholder = t("categoryName");
  custom.setAttribute("aria-label", custom.placeholder);
  select.onchange = () => {
    custom.hidden = Boolean(select.value);
    form.querySelector(".icon-picker").hidden = custom.hidden;
    custom.required = !custom.hidden;
    if (!custom.hidden) custom.focus();
  };
  edit(t("moveTo").replace("{task}", () => item.name), select, value => {
    if (!select.value && categoryExists(value, categories)) throw new Error(t("duplicate"));
  }, onMove, { custom });
}
