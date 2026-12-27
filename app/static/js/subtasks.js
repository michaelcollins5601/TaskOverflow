import { t } from "./i18n.js";
import { icon } from "./icons.js";

export function editSubtasks(form, original = [], onChange) {
  const section = form.querySelector(".subtasks");
  const list = section.querySelector("ul");
  const count = section.querySelector("output");
  const input = form.elements.step;
  const steps = original.map(step => ({ ...step }));
  input.value = "";

  function progress() {
    count.hidden = !steps.length;
    count.textContent = steps.filter(step => step.finished).length + " / " + steps.length;
  }

  function append(step) {
    const row = document.createElement("li");
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = step.finished;
    checkbox.onchange = () => {
      step.finished = checkbox.checked;
      progress();
      onChange?.(steps.slice());
    };
    const text = document.createElement("bdi");
    text.textContent = step.name;
    label.append(checkbox, text);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete";
    remove.setAttribute("aria-label", t("removeSubtask") + step.name);
    remove.append(icon("close"));
    remove.onclick = () => {
      const next = row.nextElementSibling ?? row.previousElementSibling;
      steps.splice(steps.indexOf(step), 1);
      row.remove();
      progress();
      onChange?.(steps.slice());
      (next?.querySelector("input") ?? input).focus();
    };
    row.append(label, remove);
    list.append(row);
  }

  function add() {
    const name = input.value.trim();
    if (name) {
      const step = { name, finished: false };
      steps.push(step);
      append(step);
      input.value = "";
      progress();
      onChange?.(steps.slice());
    }
    input.focus();
    input.scrollIntoView({ block: "nearest" });
  }

  list.replaceChildren();
  steps.forEach(append);
  progress();
  section.querySelector(".add").onclick = add;
  input.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      add();
    }
  };

  // Include a typed last step when Save is clicked without pressing Enter.
  function value() {
    const name = input.value.trim();
    return name ? [...steps, { name, finished: false }] : steps;
  }
  return { value, changed: () => JSON.stringify(value()) !== JSON.stringify(original) };
}
