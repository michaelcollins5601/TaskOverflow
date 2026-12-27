import { t } from "./i18n.js";
const error = document.querySelector("#error");
const retry = error.querySelector("button");
const pending = [];
let busy = null;

export async function read(path) {
  // A day can be reopened before its last edit reaches SQLite.
  const draft = pending.findLast(edit => edit.path === path && edit.method === "PUT");
  if (draft) return JSON.parse(draft.body);
  const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Load failed");
  return response.json();
}

export function showError(message, tryAgain) {
  error.querySelector("span").dataset.text = message;
  error.querySelector("span").textContent = t(message);
  error.hidden = false;
  retry.onclick = () => {
    error.hidden = true;
    tryAgain();
  };
}

// Snapshot each edit before another click can change it. Writes are idempotent,
// so even a lost response can be retried without creating a second row.
export function save(path, data) {
  enqueue({ path, method: "PUT", body: JSON.stringify(data) });
}

export function remove(path) {
  enqueue({ path, method: "DELETE" });
}

function enqueue(edit) {
  // A new keystroke supersedes the last waiting snapshot for the same day.
  // Never replace a request already in flight.
  const last = pending.at(-1);
  if ((edit.path.startsWith("/api/days/") || edit.path.includes("/focus/")) && last?.path === edit.path &&
      (!busy || pending.length > 1)) {
    pending.pop();
  }
  pending.push(edit);
  if (!busy && error.hidden) flush();
}

function flush() {
  busy = sendPending();
}

async function sendPending() {
  try {
    while (pending.length) {
      const { path, method, body } = pending[0];
      const response = await fetch(path, {
        method,
        keepalive: path.includes("/focus/"),
        headers: body ? { "Content-Type": "application/json" } : {},
        body,
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Save failed");
      pending.shift();
    }
  } catch {
    showError("saveError", flush);
  } finally {
    busy = null;
  }
}

window.addEventListener("beforeunload", (event) => {
  if (pending.length) event.preventDefault();
});

// A bulk deletion needs a fresh confirmation if the set of tasks changed.
// Keep its dialog open until the server acknowledges the entire operation.
export async function deleteCategory(name, items) {
  if (pending.length) {
    throw new Error(t("pendingDelete"));
  }
  const response = await fetch("/api/categories", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, item_ids: items.map(item => item.id) }),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 409) {
    throw new Error(t("conflict"));
  }
  if (!response.ok) throw new Error(t("deleteError"));
}

export async function updateCategory(name, newName, icon) {
  if (pending.length) throw new Error(t("pending"));
  const response = await fetch("/api/categories", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, new_name: newName, icon }),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 409) throw new Error(t("duplicate"));
  if (response.status === 404) throw new Error(t("missing"));
  if (!response.ok) throw new Error(t("renameError"));
}

// Include writes that may still be in flight when returning to a date.
export async function readPlan(path) {
  const edits = pending.filter(edit => edit.path.startsWith(path + "/"));
  const tasks = new Map((await read(path)).map(task => [task.id, task]));
  for (const edit of edits) {
    const id = edit.path.slice(path.length + 1);
    if (id === "order") {
      const order = JSON.parse(edit.body).map(key => tasks.get(key)).filter(Boolean);
      for (const task of order) tasks.delete(task.id);
      for (const task of order) tasks.set(task.id, task);
    } else if (edit.method === "DELETE") tasks.delete(id);
    else tasks.set(id, JSON.parse(edit.body));
  }
  return [...tasks.values()];
}

// Wait for a consistent journal before moving a task or calculating a week.
export async function waitForWrites() {
  await busy;
  if (pending.length) throw new Error(t("pending"));
}

export async function moveDailyTask(path) {
  await waitForWrites();
  const response = await fetch(path + "/next", {
    method: "POST", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(t("moveDailyError"));
}
