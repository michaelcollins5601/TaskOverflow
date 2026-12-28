import { save, waitForWrites } from "./api.js";
import { t } from "./i18n.js";
import { icon } from "./icons.js";
import { editSubtasks } from "./subtasks.js";

function clockText(seconds) {
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return parts.map(n => String(n).padStart(2, "0")).join(":");
}

// A run lasts from Start/Resume until Pause. Report cumulative values so
// repeated requests are safe, splitting at local midnight even across DST.
function checkpoint(run, end, parent) {
  if (end <= run.saved) return;
  while (run.start < end) {
    const date = new Date(run.start);
    const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(n => String(n).padStart(2, "0")).join("-");
    const midnight = date.setHours(24, 0, 0, 0);
    const milliseconds = Math.min(midnight, end) - run.start;
    save("/api/weeks/" + day + "/focus/" + run.id, {
      activity_id: parent?.id ?? null, activity_name: parent?.name ?? null, milliseconds,
    });
    if (end < midnight) break;
    run.start = midnight;
  }
  run.saved = end;
}

export function openFocus(task, parent, path, refresh) {
  const dialog = document.querySelector("#focus-mode");
  const find = selector => dialog.querySelector(selector);
  const form = find("form");
  const notes = find("#focus-note");
  const state = find("#focus-saved");
  const toggle = find("#clock-toggle");
  const mode = find("#clock-mode");
  const custom = find("#clock-custom");
  const message = find("#clock-alert");
  const options = find(".focus-options");
  const finish = find("#focus-finish");
  const ring = find("#clock-ring");
  const clock = find("#focus-clock");
  const caption = find("#clock-caption");
  const controller = new AbortController();
  const { signal } = controller;
  let duration;
  let elapsed = 0;
  let run;
  let interval;
  let revision = 0;

  find("#focus-title").textContent = task.name;
  find("#focus-parent").hidden = !parent;
  find("#focus-parent bdi").textContent = parent?.name ?? "";
  find("details").open = false;
  find("details").hidden = !task.details;
  find("details p").textContent = task.details;
  finish.hidden = task.finished;
  notes.value = task.focus_note ?? "";
  state.textContent = "";
  message.textContent = "";
  form.onsubmit = event => event.preventDefault();

  async function persist() {
    const version = ++revision;
    save(path, task);
    state.textContent = t("saving");
    try {
      await waitForWrites();
      if (!signal.aborted && revision === version) state.textContent = "✓ " + t("saved");
    } catch {
      if (!signal.aborted) state.textContent = t("saveError");
    }
  }
  notes.oninput = () => {
    task.focus_note = notes.value;
    persist();
  };
  const steps = editSubtasks(form, task.subtasks, value => {
    task.subtasks = value;
    persist();
  });

  function draw(ms) {
    const seconds = duration ? Math.ceil((duration - ms) / 1000) : Math.floor(ms / 1000);
    clock.textContent = clockText(seconds);
    ring.classList.toggle("long-time", seconds >= 3600);
    const fraction = duration ? 1 - ms / duration : (ms % 60000) / 60000;
    ring.querySelector("circle:last-child").style.strokeDasharray = (fraction * 100) + " 100";
  }

  function controls() {
    const done = duration && elapsed >= duration;
    toggle.replaceChildren(icon(run ? "pause" : "play"),
      t(run ? "pauseFocus" : elapsed && !done ? "resumeFocus" : "startFocus"));
    caption.textContent = done ? t("focusDone") : duration
      ? t("focusOf").replace("{n}", duration / 60000) : t("unlimited");
    options.hidden = !!run;
  }

  function tick(stop = false, force = false) {
    if (!run) return;
    const delta = Math.max(run.saved, Date.now()) - run.origin;
    const ms = Math.min(elapsed + delta, duration || Infinity);
    const end = run.origin + ms - elapsed;
    draw(ms);
    if (stop || ms === duration || force || end - run.saved >= 5000) {
      checkpoint(run, end, parent);
    }
    if (stop || ms === duration) {
      elapsed = ms;
      clearInterval(interval);
      run.release?.();
      run = null;
      controls();
    }
  }

  function reset() {
    tick(true);
    elapsed = 0;
    const selected = mode.querySelector(":checked").value;
    custom.disabled = find("#custom-duration").hidden = selected !== "custom";
    duration = Number(custom.disabled ? selected : custom.value) * 60000;
    message.textContent = "";
    draw(0);
    controls();
  }

  function start(release) {
    if (signal.aborted) return release?.();
    if (elapsed === duration && duration) elapsed = 0;
    const origin = Date.now();
    run = { origin, start: origin, saved: origin, id: crypto.randomUUID(), release };
    message.textContent = "";
    controls();
    draw(elapsed);
    interval = setInterval(tick, 250);
  }
  toggle.onclick = () => {
    if (run) return tick(true);
    if (!custom.disabled && !custom.reportValidity()) return;
    if (!navigator.locks) return start();
    // Share the lock with tabs opened before the TaskOverflow rename.
    navigator.locks.request("task-manager-focus", { ifAvailable: true }, lock => {
      if (signal.aborted) return;
      if (!lock) {
        message.textContent = t("focusBusy");
        return;
      }
      return new Promise(resolve => start(resolve));
    });
  };
  mode.onchange = () => {
    reset();
    if (!custom.disabled) custom.select();
  };
  custom.oninput = () => { if (custom.validity.valid) reset(); };
  find("#clock-reset").onclick = reset;
  reset();

  function leave(complete) {
    tick(true);
    if (complete) task.finished = true;
    if (form.elements.step.value.trim()) task.subtasks = steps.value();
    if (complete || form.elements.step.value.trim()) persist();
    controller.abort();
    dialog.close();
    refresh();
  }
  document.addEventListener("visibilitychange", () => tick(false, true), { signal });
  window.addEventListener("pagehide", () => tick(true), { signal });
  dialog.oncancel = event => { event.preventDefault(); leave(false); };
  find("#focus-back").onclick = () => leave(false);
  finish.onclick = () => leave(true);
  dialog.showModal();
  dialog.scrollTop = 0;
}
