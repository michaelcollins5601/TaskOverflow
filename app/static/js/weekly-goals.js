import { t } from "./i18n.js";
import { icon } from "./icons.js";

// Keep goal changes in the same draft as the reflection until Save.
export function weeklyGoals(dialog) {
  const picker = dialog.querySelector("#goal-picker");
  const choices = picker.querySelector(".goal-options");
  const inherit = picker.querySelector(".goal-inherit");
  const remove = picker.querySelector(".goal-remove");
  const edits = new Map();
  let week;
  let active;
  const scope = () => picker.querySelector("input:checked").value;
  const recurring = id => week.recurring[id] ?? null;
  const original = id => week.goals[id] ?? { scope: "recurring", target: null };
  function value(id) {
    const edit = edits.get(id);
    if (edit?.scope === "inherit") return { scope: "recurring", target: recurring(id) };
    return edit ?? original(id);
  }

  function stage(target, mode) {
    const { id, draw } = active;
    const initial = original(id);
    if ((mode === initial.scope && target === initial.target) ||
        (mode === "inherit" && initial.scope === "recurring")) {
      edits.delete(id);
    } else {
      const edit = { scope: mode, target };
      if (mode === "once" && target && initial.scope === "recurring" && initial.target) {
        edit.convert_recurring = true;
      }
      edits.set(id, edit);
    }
    draw();
  }

  function choose(target, mode = scope()) {
    const { id, button, orderRows } = active;
    const hadTarget = !!value(id).target;
    stage(target, mode);
    picker.hidePopover();
    if (hadTarget !== !!value(id).target) {
      orderRows();
      button.scrollIntoView({ block: "nearest" });
    }
    button.focus({ preventScroll: true });
  }

  for (let n = 1; n <= 7; n++) {
    const option = document.createElement("button");
    option.textContent = n;
    option.onclick = () => choose(n);
    choices.append(option);
  }
  remove.onclick = () => choose(null);
  inherit.onclick = () => choose(null, "inherit");

  function highlight() {
    const { id } = active;
    const selected = value(id);
    const target = scope() === "recurring" && selected.scope === "once" ? recurring(id) : selected.target;
    for (const option of choices.children) {
      option.setAttribute("aria-pressed", Number(option.textContent) === target);
    }
    inherit.hidden = selected.scope !== "once" || (!selected.target && !recurring(id));
    remove.hidden = !target && !selected.target;
  }
  picker.onchange = () => {
    const { target } = value(active.id);
    if (target) stage(target, scope());
    highlight();
  };

  function open(editor) {
    active = editor;
    const { id, name, button } = editor;
    dialog.querySelector("#week-tip").hidden = true;
    picker.querySelector("strong").textContent = name;
    const selected = value(id);
    const mode = selected.target ? selected.scope : "once";
    picker.querySelector(`input[value="${mode}"]`).checked = true;
    highlight();
    picker.showPopover({ source: button });
    const box = button.getBoundingClientRect();
    const left = box.left + (box.width - picker.offsetWidth) / 2;
    const top = box.bottom + picker.offsetHeight + 12 <= innerHeight
      ? box.bottom + 6 : box.top - picker.offsetHeight - 6;
    picker.style.left = Math.max(8, Math.min(left, innerWidth - picker.offsetWidth - 8)) + "px";
    picker.style.top = Math.max(8, top) + "px";
    button.setAttribute("aria-expanded", "true");
    picker.querySelector("input:checked").focus({ preventScroll: true });
  }

  picker.addEventListener("beforetoggle", event => {
    if (event.newState === "closed") active?.button.setAttribute("aria-expanded", "false");
  });
  function dismiss() {
    if (picker.matches(":popover-open")) picker.hidePopover();
  }
  dialog.addEventListener("scroll", event => {
    if (!picker.contains(event.target)) dismiss();
  }, true);
  window.addEventListener("resize", dismiss);
  dialog.addEventListener("close", dismiss);

  function button(id, name, count, orderRows) {
    const control = document.createElement("button");
    control.className = "weekly-goal";
    control.setAttribute("aria-controls", picker.id);
    control.setAttribute("aria-expanded", "false");
    function draw() {
      const { target } = value(id);
      const met = target && count >= target;
      control.replaceChildren();
      control.classList.toggle("unset", !target);
      control.dataset.help = t("goalEdit");
      const state = target ? count + " / " + target : t("goalUnset");
      control.setAttribute("aria-label", [control.dataset.help, name, state, met ? t("goalMet") : ""].filter(Boolean).join(" · "));
      if (!target) return;
      const text = document.createElement("bdi");
      text.dir = "ltr";
      text.textContent = state;
      if (met) control.append(icon("check"));
      const bar = document.createElement("progress");
      bar.max = target;
      bar.value = Math.min(count, target);
      bar.setAttribute("aria-hidden", "true");
      control.append(text, bar);
    }
    control.onclick = () => open({ id, name, button: control, draw, orderRows });
    draw();
    return control;
  }

  return {
    load(data) { week = data; edits.clear(); },
    button,
    hasTarget: id => !!value(id).target,
    changed: () => edits.size > 0,
    edits: () => Object.fromEntries(edits),
  };
}
