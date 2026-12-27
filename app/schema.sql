CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    group_name TEXT NOT NULL CHECK (length(group_name) BETWEEN 1 AND 50),
    note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 300),
    finished INTEGER NOT NULL DEFAULT 0 CHECK (finished IN (0, 1))
);

CREATE TABLE IF NOT EXISTS days (
    day TEXT PRIMARY KEY NOT NULL,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5)
);

CREATE TABLE IF NOT EXISTS day_items (
    day TEXT NOT NULL REFERENCES days(day) ON DELETE CASCADE,
    item_id TEXT NOT NULL REFERENCES items(id),
    PRIMARY KEY (day, item_id)
);

-- A deleted task leaves only its recorded label on the days it was selected.
CREATE TABLE IF NOT EXISTS journal_history (
    day TEXT NOT NULL REFERENCES days(day) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    name TEXT NOT NULL,
    PRIMARY KEY (day, item_id)
);

-- Both individual and category deletes preserve the same journal history.
CREATE TRIGGER IF NOT EXISTS record_activity_before_delete
BEFORE DELETE ON items
BEGIN
    INSERT INTO journal_history (day, item_id, name)
    SELECT day, item_id, OLD.name FROM day_items WHERE item_id = OLD.id;
    DELETE FROM day_items WHERE item_id = OLD.id;
END;

CREATE TABLE IF NOT EXISTS categories (
    name TEXT PRIMARY KEY NOT NULL CHECK (length(name) BETWEEN 1 AND 50)
);

CREATE TABLE IF NOT EXISTS subtasks (
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 300),
    finished INTEGER NOT NULL CHECK (finished IN (0, 1)),
    PRIMARY KEY (item_id, position)
);

CREATE TABLE IF NOT EXISTS daily_tasks (
    day TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    details TEXT NOT NULL,
    finished INTEGER NOT NULL CHECK (finished IN (0, 1)),
    linked_id TEXT REFERENCES items(id) ON DELETE SET NULL,
    subtasks TEXT NOT NULL,
    PRIMARY KEY (day, id)
);

CREATE TABLE IF NOT EXISTS weeks (
    start TEXT PRIMARY KEY NOT NULL,
    note TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_notes (
    day TEXT NOT NULL,
    task_id TEXT NOT NULL,
    note TEXT NOT NULL,
    PRIMARY KEY (day, task_id),
    FOREIGN KEY (day, task_id) REFERENCES daily_tasks(day, id) ON UPDATE CASCADE ON DELETE CASCADE
);

-- Preserve attribution even if a task is moved, relinked or deleted.
CREATE TABLE IF NOT EXISTS focus_time (
    day TEXT NOT NULL,
    session_id TEXT NOT NULL,
    activity_id TEXT,
    activity_name TEXT,
    milliseconds INTEGER NOT NULL,
    PRIMARY KEY (day, session_id)
);

-- NULL explicitly pauses a goal, either for one week or from that week on.
CREATE TABLE IF NOT EXISTS weekly_goals (
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    start TEXT NOT NULL,
    recurring INTEGER NOT NULL CHECK (recurring IN (0, 1)),
    target INTEGER CHECK (target BETWEEN 1 AND 7),
    PRIMARY KEY (item_id, recurring, start)
);
