"""Sunday-to-Saturday summaries calculated from the journal and daily plans."""

from datetime import date, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from .database import Database

router = APIRouter(prefix="/api/weeks")


class Reflection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    note: str = Field(max_length=10000)


class DaySummary(BaseModel):
    day: date
    rating: int | None = None
    note: str = ""
    total: int = 0
    completed: int = 0
    activities: dict[UUID, str] = Field(default_factory=dict)


class FocusTotal(BaseModel):
    activity_id: UUID | None
    activity_name: str | None
    milliseconds: int


class FocusTime(FocusTotal):
    activity_name: str | None = Field(max_length=120)
    milliseconds: StrictInt = Field(gt=0, le=172800000)


@router.put("/{day}/focus/{session_id}", status_code=204)
def record_focus(day: date, session_id: UUID, entry: FocusTime, db: Database) -> None:
    # Each checkpoint contains the cumulative time for this run on this date.
    with db:
        db.execute(
            """INSERT INTO focus_time(day, session_id, activity_id, activity_name, milliseconds)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(day, session_id) DO UPDATE SET
                 milliseconds = MAX(milliseconds, excluded.milliseconds)""",
            (day.isoformat(), str(session_id), str(entry.activity_id) if entry.activity_id else None,
             entry.activity_name if entry.activity_id else None, entry.milliseconds),
        )


class Goal(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scope: Literal["recurring", "once", "inherit"]
    target: StrictInt | None = Field(ge=1, le=7)


class GoalEdit(Goal):
    convert_recurring: bool = False


class WeekEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    note: str = Field(default="", max_length=10000)
    goals: dict[UUID, GoalEdit] = Field(default_factory=dict)


class Week(Reflection):
    goals: dict[UUID, Goal]
    recurring: dict[UUID, int | None]
    focus: list[FocusTotal]
    days: list[DaySummary]


def week_start(day: date) -> date:
    try:
        start = day - timedelta(days=(day.weekday() + 1) % 7)
        if start <= date.max - timedelta(days=6):
            return start
    except OverflowError:
        pass
    raise HTTPException(422, "Week outside supported date range")


@router.get("/{day}")
def read_week(day: date, db: Database) -> Week:
    start = week_start(day)
    dates = [start + timedelta(days=i) for i in range(7)]
    days = {d.isoformat(): DaySummary(day=d) for d in dates}
    bounds = (start.isoformat(), dates[-1].isoformat())
    with db:
        db.execute("BEGIN")
        reflection = db.execute("SELECT note FROM weeks WHERE start = ?", (bounds[0],)).fetchone()
        for row in db.execute("SELECT day, rating, note FROM days WHERE day BETWEEN ? AND ?", bounds):
            entry = days[row["day"]]
            entry.rating, entry.note = row["rating"], row["note"]
        for row in db.execute(
            """SELECT day, COUNT(*) AS total, SUM(finished) AS completed
               FROM daily_tasks WHERE day BETWEEN ? AND ? GROUP BY day""", bounds
        ):
            entry = days[row["day"]]
            entry.total, entry.completed = row["total"], row["completed"]
        for row in db.execute(
            """SELECT day, item_id, name FROM day_items JOIN items ON items.id = item_id
               WHERE day BETWEEN ? AND ?
               UNION ALL
               SELECT day, item_id, name FROM journal_history WHERE day BETWEEN ? AND ?""",
            bounds + bounds,
        ):
            days[row["day"]].activities[UUID(row["item_id"])] = row["name"]
        focus = db.execute(
            """SELECT f.activity_id, COALESCE(i.name, MAX(f.activity_name)) AS activity_name,
                      SUM(f.milliseconds) AS milliseconds
               FROM focus_time f LEFT JOIN items i ON i.id = f.activity_id
               WHERE f.day BETWEEN ? AND ? GROUP BY f.activity_id
               ORDER BY milliseconds DESC""", bounds
        ).fetchall()
        # Resolve standing goals as of this Sunday, then apply weekly exceptions.
        recurring = {
            UUID(row["item_id"]): row["target"] for row in db.execute(
                """SELECT item_id, target FROM weekly_goals AS g
                   WHERE recurring = 1 AND start = (
                       SELECT MAX(start) FROM weekly_goals
                       WHERE item_id = g.item_id AND recurring = 1 AND start <= ?
                   )""", (bounds[0],)
            )
        }
        goals = {key: Goal(scope="recurring", target=value) for key, value in recurring.items()}
        for row in db.execute(
            "SELECT item_id, target FROM weekly_goals WHERE recurring = 0 AND start = ?", (bounds[0],)
        ):
            goals[UUID(row["item_id"])] = Goal(scope="once", target=row["target"])
    return Week(days=list(days.values()), focus=[FocusTotal(**row) for row in focus],
                note=reflection["note"] if reflection else "", goals=goals, recurring=recurring)


@router.put("/{day}", status_code=204)
def save_week(day: date, edit: WeekEdit, db: Database) -> None:
    start = week_start(day).isoformat()
    with db:
        db.execute("BEGIN IMMEDIATE")
        if "note" in edit.model_fields_set:
            db.execute(
                """INSERT INTO weeks (start, note) VALUES (?, ?)
                   ON CONFLICT(start) DO UPDATE SET note = excluded.note""",
                (start, edit.note),
            )
        for key, goal in edit.goals.items():
            item = str(key)
            if not db.execute("SELECT 1 FROM items WHERE id = ?", (item,)).fetchone():
                raise HTTPException(409, "Activity no longer exists")
            db.execute(
                "DELETE FROM weekly_goals WHERE item_id = ? AND start = ? AND recurring = 0",
                (item, start),
            )
            if goal.scope == "once" and goal.convert_recurring and goal.target:
                # Earlier standing goals still apply after this week's exception.
                db.execute(
                    "DELETE FROM weekly_goals WHERE item_id = ? AND start = ? AND recurring = 1 AND target IS NOT NULL",
                    (item, start),
                )
            if goal.scope != "inherit":
                db.execute(
                    """INSERT INTO weekly_goals (item_id, start, recurring, target) VALUES (?, ?, ?, ?)
                       ON CONFLICT(item_id, recurring, start) DO UPDATE SET target = excluded.target""",
                    (item, start, goal.scope == "recurring", goal.target),
                )
