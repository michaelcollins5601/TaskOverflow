from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from .categories import CategoryIcon
from .database import Database

router = APIRouter(prefix="/api/items")


class Subtask(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(min_length=1, max_length=300)
    finished: StrictBool = False


class ItemData(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    group_name: str = Field(min_length=1, max_length=50)
    note: str = Field(default="", max_length=300)
    subtasks: list[Subtask] = Field(default_factory=list)
    details: str = Field(default="", max_length=50000)
    finished: StrictBool = False


class ItemSave(ItemData):
    new_category_icon: CategoryIcon = "folder"


class Item(ItemData):
    id: UUID


@router.get("")
def list_items(db: Database) -> list[Item]:
    rows = db.execute(
        "SELECT id, name, group_name, note, details, finished FROM items "
        "ORDER BY position IS NULL, position, rowid"
    )
    items = {row["id"]: Item(**{**row, "finished": bool(row["finished"])}) for row in rows}
    for row in db.execute("SELECT item_id, name, finished FROM subtasks ORDER BY item_id, position"):
        items[row["item_id"]].subtasks.append(Subtask(name=row["name"], finished=bool(row["finished"])))
    return list(items.values())


@router.put("/{item_id}")
def save_item(item_id: UUID, item: ItemSave, db: Database) -> Item:
    """A stable client-generated ID makes a retried creation safe."""
    with db:
        db.execute(
            "INSERT OR IGNORE INTO categories (name, icon) VALUES (?, ?)",
            (item.group_name, item.new_category_icon),
        )
        result = db.execute(
            """
            INSERT INTO items (id, name, group_name, note, details, finished) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name, group_name = excluded.group_name,
                note = excluded.note, finished = excluded.finished,
                details = CASE WHEN ? THEN excluded.details ELSE items.details END
            RETURNING details
            """,
            (str(item_id), item.name, item.group_name, item.note, item.details,
             item.finished, "details" in item.model_fields_set),
        ).fetchone()
        item.details = result["details"]
        # A quick edit or an older client may omit the checklist entirely.
        if "subtasks" in item.model_fields_set:
            db.execute("DELETE FROM subtasks WHERE item_id = ?", (str(item_id),))
            db.executemany(
                "INSERT INTO subtasks (item_id, position, name, finished) VALUES (?, ?, ?, ?)",
                [(str(item_id), i, sub.name, sub.finished) for i, sub in enumerate(item.subtasks)],
            )
        else:
            item.subtasks = [
                Subtask(name=row["name"], finished=bool(row["finished"]))
                for row in db.execute(
                    "SELECT name, finished FROM subtasks WHERE item_id = ? ORDER BY position",
                    (str(item_id),),
                )
            ]
    return Item(id=item_id, **item.model_dump(exclude={"new_category_icon"}))


@router.delete("/{item_id}", status_code=204)
def delete_item(item_id: UUID, db: Database) -> None:
    """Preserve recorded days and remove the task atomically, even on retry."""
    with db:
        db.execute("DELETE FROM items WHERE id = ?", (str(item_id),))
