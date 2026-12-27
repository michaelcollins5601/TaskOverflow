from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .database import Database

router = APIRouter(prefix="/api/categories")


CategoryIcon = Literal[
    "folder", "home", "work", "book", "art", "music",
    "sport", "heart", "star", "calendar", "monitor", "code",
    "wallet", "cart", "plane", "coffee", "leaf", "camera",
]


class CategoryDeletion(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    item_ids: set[UUID]


@router.get("")
def list_categories(db: Database, include_icons: bool = False) -> list[str] | list[dict[str, str]]:
    rows = db.execute("SELECT name, icon FROM categories ORDER BY position IS NULL, position, rowid")
    if include_icons:
        return [dict(row) for row in rows]
    return [row["name"] for row in rows]


@router.delete("", status_code=204)
def delete_category(request: CategoryDeletion, db: Database) -> None:
    """Only delete the set of tasks the user saw when confirming."""
    key = (request.name,)
    with db:
        db.execute("BEGIN IMMEDIATE")
        if not db.execute("SELECT 1 FROM categories WHERE name = ?", key).fetchone():
            return  # The original response may have been lost.
        rows = db.execute("SELECT id FROM items WHERE group_name = ?", key)
        if {UUID(row["id"]) for row in rows} != request.item_ids:
            raise HTTPException(status_code=409, detail="Category contents changed")
        db.execute("DELETE FROM items WHERE group_name = ?", key)
        db.execute("DELETE FROM categories WHERE name = ?", key)


class CategoryUpdate(BaseModel):
    model_config = {"str_strip_whitespace": True, "extra": "forbid"}

    name: str = Field(min_length=1, max_length=50)
    new_name: str = Field(min_length=1, max_length=50)
    icon: CategoryIcon | None = None


@router.patch("", status_code=204)
def update_category(request: CategoryUpdate, db: Database) -> None:
    """Save the icon and any name change in one transaction."""
    old, new = request.name, request.new_name
    with db:
        db.execute("BEGIN IMMEDIATE")
        if not db.execute("SELECT 1 FROM categories WHERE name = ?", (old,)).fetchone():
            raise HTTPException(status_code=404, detail="Category not found")
        if old != new and db.execute("SELECT 1 FROM categories WHERE name = ?", (new,)).fetchone():
            raise HTTPException(status_code=409, detail="Category already exists")
        db.execute(
            "UPDATE categories SET name = ?, icon = COALESCE(?, icon) WHERE name = ?",
            (new, request.icon, old),
        )
        if old != new:
            db.execute("UPDATE items SET group_name = ? WHERE group_name = ?", (new, old))
