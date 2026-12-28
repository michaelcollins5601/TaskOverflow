# TaskOverflow

Keep long-term tasks, today's checklist and a daily journal in one place. Link **Run 3 km** to **Train for a 5K**, check off today's run and keep the bigger goal open.

The app runs on your computer in **Hebrew or English**. After setup, it works offline without an account.

[macOS setup](#macos) · [Windows setup](#windows) · [Start again](#start-again) · [Back up your data](#back-up-your-data)

![TaskOverflow task list and daily journal showing two of three daily tasks completed and linked to longer-term goals](docs/preview.png)

## Quick start

1. Install [Python 3.11 or newer](https://www.python.org/downloads/) if you don't already have it.
2. On GitHub, choose **Code → Download ZIP** and extract the archive. If you already cloned the repository, use your existing folder.
3. Find the folder containing `requirements.txt` and the `app` directory. Follow the steps for your system below. You'll need an internet connection to install the packages.

### macOS

Open **Terminal**, type `cd` followed by a space, drag the project folder from Finder into Terminal and press Return. Run these commands in order.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m app
```

Open **[http://127.0.0.1:8765/](http://127.0.0.1:8765/)** in your browser. Keep Terminal open while using the app. Press **Control+C** in Terminal to stop it.

Linux users can run the same commands from the project folder.

### Windows

In **File Explorer**, open the extracted project folder. Type `powershell` in the address bar and press Enter. Run these commands in order.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app
```

Open **[http://127.0.0.1:8765/](http://127.0.0.1:8765/)** in your browser. Keep PowerShell open while using the app. Press **Ctrl+C** in PowerShell to stop it.

If Windows doesn't recognize `py`, check `python --version`. If it shows 3.11 or newer, use `python -m venv .venv` for the first command.

### Start again

Open Terminal or PowerShell in the same project folder and run just the command for your system.

| System | Start command |
| --- | --- |
| macOS / Linux | `.venv/bin/python -m app` |
| Windows | `.\.venv\Scripts\python.exe -m app` |

Return to [the local app](http://127.0.0.1:8765/). If you see an “address already in use” error, check whether the app is already running there.

## Try it in a minute

The app opens in Hebrew by default. Select **EN** at the top for English. A new database starts with six categories and no tasks or journal entries.

1. At the top of **TaskOverflow**, choose **Add**, enter *Train for a 5K*, choose **Sports & fitness** and press Enter.
2. Under **Daily plan**, choose **Add task**, enter *Run 3 km* and link it to *Train for a 5K*. Save it, then check it off to update today's progress.
3. Under **Daily activities**, select *Train for a 5K* to record the activity. Write a **Daily summary** and rate the day with the stars.

<details>
<summary>Editing tasks and subtasks</summary>

- Add a task with the button at the top or the plus sign beside a group. Press Enter to save.
- Click a task name to edit its title, short note and extended details. Save with the button or Cmd/Ctrl+Enter. A document icon marks tasks with details. Click a short note to edit it inline with Enter or cancel with Escape. Hover over a row to reveal an empty note.
- In task details, add subtasks with Enter or the plus button. Check or uncheck each independently and save the task. Completing all subtasks leaves the parent task unchanged.
- Use a row's circle to finish a task. Reopen it in the completed section. Its recorded days remain intact.

</details>

<details>
<summary>Organizing categories and moving tasks</summary>

- Choose an icon when creating a category while adding or moving a task. Use the pencil by a category heading to change its name or icon. For an empty or completed category, select it in the add form to find the pencil.
- Drag a category heading or task name to reorder it. Drop a task on another group to move it. With the heading or name focused, use the up and down arrows to reorder within the list or group.
- Use the folder arrow on a task to move it to an existing or new category. The task keeps its note, completion state and journal history.

</details>

<details>
<summary>Daily plans and journal entries</summary>

- Select the displayed journal date to open a calendar and jump to a day, or switch days with the arrows. On small screens, the calendar shortcut jumps directly to the journal.
- Use **Add task** in the daily plan to enter a title, details, subtasks and an optional link to a general task. Click a daily title to edit it or its link badge to open the general task.
- Drag daily task names or focus a name and press Up or Down to reorder the selected day. New and transferred tasks appear at the end.
- Use the calendar arrow beside an unfinished daily task to move it to the day after the selected date. Its details, link and subtask progress move with it.
- Each date has its own checklist and progress bar. Checking a daily task saves immediately and leaves general tasks, subtasks and activity marks unchanged. Deleting a general task removes its links and keeps the daily tasks.
- Write a daily summary below the rating. Changes save automatically for the selected date.
- Select an activity in the journal to record it on the displayed date. Select it again to undo. Click the current star a second time to clear the rating.
- The last activity you mark moves to the front of the same group. Each day keeps its own order. Unmarked activities follow the task list.

</details>

<details>
<summary>Focus mode</summary>

- Select the target icon next to a daily task. Choose 25, 45 or 60 minutes, enter a custom duration, or choose **Stopwatch**. Select **Start** to begin.
- Pause to exclude breaks. Reset clears the display and keeps logged time. Returning to the journal stops the timer. Only **Complete task** marks the daily task done.
- Notes save separately from the description. Subtasks stay in sync with the daily task.
- **Weekly summary** shows total time and a breakdown by linked activity, including a separate unlinked group. Time is recorded on the local date worked, split at midnight. Running timers continue in background tabs. Checkpoints save every five seconds while active and on pause or exit.

</details>

<details>
<summary>Weekly summaries</summary>

- Open **Weekly summary** beside the journal title to review the Sunday through Saturday containing the selected day. The arrows change weeks without moving the daily journal.
- Completed tasks count daily plan entries on their current dates. Average rating excludes unrated days. An active day has at least one activity marked in the journal.
- Hover, tap or use keyboard focus to inspect a day in the rating chart or activity table. Use arrow keys to move between cells. Recorded activities appear first, including those later deleted.
- Select a **Weekly goal** cell to set a target of 1–7 marked days for an activity. New targets default to **This week only**. Choose **This week onward** to repeat a target. Changing the scope keeps the selected number of days. A check appears when the target is met. You can remove a goal or restore the recurring target from the same cell. Save the summary to apply your changes.
- Expand **View daily summaries** to read the seven daily entries without leaving your draft. Use **Save** or Ctrl/Cmd+Enter to store the personal reflection for that week.

</details>

<details>
<summary>Language and appearance</summary>

- Switch languages with **EN** or **עב** at the top. The browser remembers the choice. Built-in categories have localized labels. Custom names and notes keep their original text.
- Use the monitor, sun or moon beside the language button to choose the system appearance (default), light or dark mode. The browser remembers your choice.

</details>

<details>
<summary>Deleting tasks and categories</summary>

- Hover over a row or focus it with the keyboard to reveal the trash button. On touchscreens it is always visible. Confirming deletion permanently removes the task and its note. Previously recorded days keep a read-only copy of the activity name.
- The trash button beside a category heading removes the category and all its tasks, including completed ones, after confirmation. For categories with no active tasks, select the category in the add form and use the trash button beside the selection.

</details>

## Back up your data

The server only listens on this computer. Tasks and journal entries live in a local SQLite file outside the project folder. There is no automatic backup or sync.

| System | Default database file |
| --- | --- |
| macOS / Linux | `~/.local/share/taskoverflow/tasks.sqlite3` |
| Windows | `%USERPROFILE%\.local\share\taskoverflow\tasks.sqlite3` |

Existing installations keep using the file in the original `task-manager` directory if there is no database in `taskoverflow`. The original `TASK_MANAGER_DB` setting also works when `TASKOVERFLOW_DB` is unset.

**To make a backup**, wait for edits to save, stop the server and copy the file to a private location outside the repository. If you set `TASKOVERFLOW_DB`, back up the file at that path instead.

Use one editing tab at a time. Tabs can overwrite each other's changes. If a save fails, select **Retry** before refreshing or closing the tab.

## Development

[FastAPI](app/main.py) serves the API and the browser interface. [Database initialization](app/database.py) applies the [SQLite schema](app/schema.sql). The [frontend](app/static/) uses native JavaScript modules, CSS and locally bundled [Heebo fonts](app/static/fonts/OFL.txt). No frontend build is required.

After setup, run the tests with temporary databases.

**macOS / Linux**

```sh
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest -v
```

**Windows PowerShell**

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m unittest -v
```

## Optional local Codex integration (macOS and Linux)

Keep the TaskOverflow API running on 127.0.0.1:8765. Codex launches a separate
stdio process for the nine chat tools. The bridge opens no listening port.
Information returned by tools becomes part of your Codex conversation.

Run once from the project directory with the Codex CLI installed. This registers
the server for your user across projects. Repeat registration if the folder moves.

```sh
python3 -m venv .venv-mcp
.venv-mcp/bin/python -m pip install -r requirements-mcp.txt
codex mcp add taskoverflow -- "$(pwd -P)/.venv-mcp/bin/python" -I "$(pwd -P)/taskoverflow_mcp.py"
codex mcp get taskoverflow
```

If you previously registered the bridge as `task_manager`, run `codex mcp remove task_manager` after verifying the new registration to avoid duplicate tools.

Start a new Codex conversation and ask “What is on my daily plan today?”
You can search and edit tasks, complete or reopen them, move unfinished daily
tasks to the next day, list categories, read or update the journal and review
a Sunday-to-Saturday summary. Weekly summaries omit notes by default.
Completing a daily task leaves its linked general task open. No deletion tool
is exposed. Refresh an already open browser tab after chat edits. Avoid editing
the same record simultaneously because the API saves whole records.

Run `.venv-mcp/bin/python tests/mcp_integration.py` with both virtual environments
installed to exercise the tools against a temporary database.
Remove the registration with `codex mcp remove taskoverflow`.
