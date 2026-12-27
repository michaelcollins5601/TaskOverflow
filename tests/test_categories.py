import sqlite3
from contextlib import closing
from uuid import uuid4

from .support import AppTest


class CategoryTests(AppTest):
    def categories(self):
        return self.client.get("/api/categories").json()

    def remove(self, name, ids):
        return self.client.request(
            "DELETE", "/api/categories", json={"name": name, "item_ids": ids}
        )

    def test_delete_custom_group_preserves_history_and_other_groups(self):
        group = "תרגול / JS & CSS"
        ids = [str(uuid4()), str(uuid4())]
        for index, item_id in enumerate(ids):
            data = {"name": f"Task {index}", "group_name": group, "finished": bool(index)}
            self.client.put(f"/api/items/{item_id}", json=data)
        self.assertIn(group, self.categories())
        kept = self.add_item()
        day = "/api/days/2028-02-29"
        self.client.put(day, json={"rating": 4, "item_ids": [*ids, kept]})

        for _ in range(2):
            self.assertEqual(self.remove(group, ids).status_code, 204)
        with self.open_app() as reopened:
            self.assertNotIn(group, reopened.get("/api/categories").json())
            self.assertEqual([item["id"] for item in reopened.get("/api/items").json()], [kept])
            entry = reopened.get(day).json()
            self.assertEqual(entry["rating"], 4)
            self.assertCountEqual(entry["item_ids"], [*ids, kept])
            self.assertEqual(entry["archived"], {ids[0]: "Task 0", ids[1]: "Task 1"})

    def test_empty_defaults_stay_deleted_until_recreated(self):
        defaults = self.categories()
        self.assertTrue(defaults)
        for name in defaults:
            self.assertEqual(self.remove(name, []).status_code, 204)
        with self.open_app() as reopened:
            self.assertEqual(reopened.get("/api/categories").json(), [])
            data = {"name": "New", "group_name": defaults[0]}
            reopened.put(f"/api/items/{uuid4()}", json=data)
            self.assertEqual(reopened.get("/api/categories").json(), [defaults[0]])

    def test_changed_task_list_requires_new_confirmation(self):
        first = self.add_item()
        second = self.add_item()
        self.assertEqual(self.remove("בדיקה", [first]).status_code, 409)
        self.assertIn("בדיקה", self.categories())
        self.assertEqual([i["id"] for i in self.client.get("/api/items").json()], [first, second])

    def test_rename_keeps_items_and_days(self):
        active, finished = self.add_item(), self.add_item()
        self.client.put(f"/api/items/{finished}", json={
            "name": "Done", "group_name": "בדיקה", "note": "Memo", "finished": True,
        })
        day = "/api/days/2028-02-29"
        record = {"rating": 3, "item_ids": [finished, active]}
        self.client.put(day, json=record)
        before = self.client.get("/api/items").json()
        rename = {"name": "בדיקה", "new_name": "  Project / תרגול  "}
        self.assertEqual(self.client.patch("/api/categories", json=rename).status_code, 204)
        with self.open_app() as reopened:
            names = reopened.get("/api/categories").json()
            self.assertNotIn("בדיקה", names)
            self.assertIn("Project / תרגול", names)
            expected = [item | {"group_name": "Project / תרגול"} for item in before]
            self.assertEqual(reopened.get("/api/items").json(), expected)
            self.assertEqual(reopened.get(day).json(), record)

    def test_rename_rejects_collisions_and_invalid_names(self):
        initial = self.categories()
        for old, new, status in [
            (initial[0], initial[1], 409), ("missing", "test", 404),
            (initial[0], " ", 422), (initial[0], "x" * 51, 422),
        ]:
            result = self.client.patch("/api/categories", json={"name": old, "new_name": new})
            self.assertEqual(result.status_code, status)
            self.assertEqual(self.categories(), initial)

    def icons(self, client):
        rows = client.get("/api/categories?include_icons=true").json()
        return {row["name"]: row["icon"] for row in rows}

    def test_icon_survives_task_saves_rename_and_restart(self):
        path = f"/api/items/{uuid4()}"
        data = {"name": "Photo", "group_name": "Travel", "new_category_icon": "camera"}
        self.assertEqual(self.client.put(path, json=data).status_code, 200)
        self.assertEqual(self.icons(self.client)["Travel"], "camera")
        edit = {"name": "Travel", "new_name": "Travel", "icon": "plane"}
        self.assertEqual(self.client.patch("/api/categories", json=edit).status_code, 204)
        self.client.put(path, json=data)
        self.assertEqual(self.icons(self.client)["Travel"], "plane")
        rename = {"name": "Travel", "new_name": "Trips"}
        self.assertEqual(self.client.patch("/api/categories", json=rename).status_code, 204)
        with self.open_app() as client:
            self.assertEqual(self.icons(client)["Trips"], "plane")
            self.assertEqual(client.get("/api/items").json()[0]["group_name"], "Trips")

    def test_invalid_icon_changes_nothing(self):
        before = self.icons(self.client)
        edit = {"name": "אישי", "new_name": "New", "icon": "unknown"}
        self.assertEqual(self.client.patch("/api/categories", json=edit).status_code, 422)
        data = {"name": "Test", "group_name": "New", "new_category_icon": "unknown"}
        self.assertEqual(self.client.put(f"/api/items/{uuid4()}", json=data).status_code, 422)
        self.assertEqual(self.icons(self.client), before)
        self.assertEqual(self.client.get("/api/items").json(), [])

    def test_upgrade_keeps_custom_and_default_icons_without_reseeding(self):
        self.add_item()
        self.remove("אישי", [])
        names = self.categories()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("ALTER TABLE categories DROP COLUMN icon")
            db.execute("ALTER TABLE items DROP COLUMN details")
            db.execute("ALTER TABLE daily_tasks DROP COLUMN position")
            db.execute("PRAGMA user_version = 3")
        with self.open_app() as client:
            icons = self.icons(client)
            self.assertEqual(list(icons), names)
            self.assertEqual(icons["נגינה"], "music")
            self.assertEqual(icons["בדיקה"], "folder")
