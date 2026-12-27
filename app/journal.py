import json
import sqlite3
from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

from .database import Database
from .items import Subtask

router = APIRouter(prefix="/api/days")


class Entry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: StrictInt | None = Field(ge=1, le=5)
    item_ids: list[UUID]
    note: str = Field(default="", max_length=4000)


class RecordedDay(Entry):
    archived: dict[UUID, str] = Field(default_factory=dict)


@router.get("/{day}", response_model_exclude_defaults=True)
def read_day(day: date, db: Database) -> RecordedDay:
    rows = db.execute(
        """
        SELECT rating, note, item_id, NULL AS name, 0 AS archived, day_items.rowid AS position
        FROM days LEFT JOIN day_items USING (day)
        WHERE day = ?
        UNION ALL
        SELECT rating, note, item_id, name, 1, journal_history.rowid
        FROM days JOIN journal_history USING (day)
        WHERE day = ?
        ORDER BY archived, position
        """,
        (day.isoformat(), day.isoformat()),
    ).fetchall()
    return RecordedDay(
        note=rows[0]["note"] if rows else "",
        rating=rows[0]["rating"] if rows else None,
        item_ids=[row["item_id"] for row in rows if row["item_id"]],
        archived={row["item_id"]: row["name"] for row in rows if row["name"]},
    )


@router.put("/{day}", response_model_exclude_defaults=True)
def save_day(day: date, entry: Entry, db: Database) -> Entry:
    key = day.isoformat()
    try:
        with db:
            db.execute(
                """
                INSERT INTO days (day, rating) VALUES (?, ?)
                ON CONFLICT(day) DO UPDATE SET rating = excluded.rating
                """,
                (key, entry.rating),
            )
            if "note" in entry.model_fields_set:
                db.execute("UPDATE days SET note = ? WHERE day = ?", (entry.note, key))
            note = db.execute("SELECT note FROM days WHERE day = ?", (key,)).fetchone()["note"]
            # Recorded labels remain independent of edits to live activities.
            archived = [
                UUID(row["item_id"])
                for row in db.execute("SELECT item_id FROM journal_history WHERE day = ? ORDER BY rowid", (key,))
            ]
            # Each save replaces the full day in display order, newest first.
            live = [item for item in dict.fromkeys(entry.item_ids) if item not in archived]
            db.execute("DELETE FROM day_items WHERE day = ?", (key,))
            db.executemany(
                "INSERT INTO day_items (day, item_id) VALUES (?, ?)",
                [(key, str(item_id)) for item_id in live],
            )
    except sqlite3.IntegrityError as exc:
        raise HTTPException(status_code=422, detail="Unknown item") from exc
    return Entry(rating=entry.rating, item_ids=live + archived, note=note)


class DailyTask(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: UUID
    name: str = Field(min_length=1, max_length=120)
    details: str = Field(default="", max_length=50000)
    finished: StrictBool = False
    linked_id: UUID | None = None
    focus_note: str = Field(default="", max_length=50000)
    subtasks: list[Subtask] = Field(default_factory=list)


@router.get("/{day}/plan")
def read_plan(day: date, db: Database) -> list[DailyTask]:
    rows = db.execute(
        "SELECT id, name, details, finished, linked_id, subtasks, COALESCE(n.note, '') AS focus_note "
        "FROM daily_tasks d LEFT JOIN focus_notes n ON n.day = d.day AND n.task_id = d.id "
        "WHERE d.day = ? ORDER BY d.position, d.rowid", (day.isoformat(),)
    )
    return [
        DailyTask(**{**row, "finished": bool(row["finished"]), "subtasks": json.loads(row["subtasks"])})
        for row in rows
    ]


@router.put("/{day}/plan/order", status_code=204)
def order_daily_tasks(day: date, ids: list[UUID], db: Database) -> None:
    key = day.isoformat()
    ordered = [str(task_id) for task_id in ids]
    with db:
        db.execute("BEGIN IMMEDIATE")
        current = {row["id"] for row in db.execute("SELECT id FROM daily_tasks WHERE day = ?", (key,))}
        if len(ordered) != len(current) or set(ordered) != current:
            raise HTTPException(409, "The daily plan changed")
        db.executemany(
            "UPDATE daily_tasks SET position = ? WHERE day = ? AND id = ?",
            [(index, key, task_id) for index, task_id in enumerate(ordered)],
        )


@router.put("/{day}/plan/{task_id}", status_code=204)
def save_daily_task(day: date, task_id: UUID, task: DailyTask, db: Database) -> None:
    if task.id != task_id:
        raise HTTPException(status_code=422, detail="Task ID mismatch")
    # A general task deleted in another tab leaves its daily tasks independent.
    with db:
        db.execute(
            """
            INSERT INTO daily_tasks (day, id, name, details, finished, linked_id, subtasks, position)
            VALUES (?, ?, ?, ?, ?, (SELECT id FROM items WHERE id = ?), ?,
                    (SELECT COALESCE(MAX(position), -1) + 1 FROM daily_tasks WHERE day = ?))
            ON CONFLICT(day, id) DO UPDATE SET
                name = excluded.name, details = excluded.details, finished = excluded.finished,
                linked_id = excluded.linked_id, subtasks = excluded.subtasks
            """,
            (day.isoformat(), str(task_id), task.name, task.details, task.finished,
             str(task.linked_id) if task.linked_id else None,
             json.dumps([step.model_dump() for step in task.subtasks], ensure_ascii=False), day.isoformat()),
        )

        if "focus_note" in task.model_fields_set:
            db.execute(
                """INSERT INTO focus_notes (day, task_id, note) VALUES (?, ?, ?)
                   ON CONFLICT(day, task_id) DO UPDATE SET note = excluded.note""",
                (day.isoformat(), str(task_id), task.focus_note),
            )


@router.delete("/{day}/plan/{task_id}", status_code=204)
def delete_daily_task(day: date, task_id: UUID, db: Database) -> None:
    with db:
        db.execute("DELETE FROM daily_tasks WHERE day = ? AND id = ?", (day.isoformat(), str(task_id)))


@router.post("/{day}/plan/{task_id}/next", status_code=204)
def move_to_next_day(day: date, task_id: UUID, db: Database) -> None:
    if day == date.max:
        raise HTTPException(status_code=422, detail="No next day")
    source = day.isoformat()
    target = (day + timedelta(days=1)).isoformat()
    key = str(task_id)
    with db:
        db.execute("BEGIN IMMEDIATE")
        task = db.execute(
            "SELECT finished FROM daily_tasks WHERE day = ? AND id = ?", (source, key)
        ).fetchone()
        exists = db.execute(
            "SELECT 1 FROM daily_tasks WHERE day = ? AND id = ?", (target, key)
        ).fetchone()
        if task is None:
            if exists:
                return  # The previous request succeeded but its response was lost.
            raise HTTPException(status_code=404, detail="Task not found")
        if task["finished"] or exists:
            raise HTTPException(status_code=409, detail="Task completed or destination occupied")
        db.execute(
            """UPDATE daily_tasks SET day = ?, position = (
                SELECT COALESCE(MAX(position), -1) + 1 FROM daily_tasks WHERE day = ?
            ) WHERE day = ? AND id = ?""",
            (target, target, source, key),
        )
