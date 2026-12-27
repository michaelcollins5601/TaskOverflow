from uuid import uuid4

from .support import AppTest


class ItemTests(AppTest):
    def test_delete_active_and_finished_tasks_is_retry_safe(self):
        active = self.add_item()
        finished = self.add_item()
        kept = self.add_item()
        self.client.put(
            f"/api/items/{finished}",
            json={"name": "Example", "group_name": "Test", "finished": True},
        )
        for item in (active, finished, finished):
            response = self.client.delete(f"/api/items/{item}")
            self.assertEqual(response.status_code, 204)
            self.assertEqual(response.content, b"")
        with self.open_app() as reopened:
            self.assertEqual([item["id"] for item in reopened.get("/api/items").json()], [kept])

    def test_empty_then_create_rename_finish_and_restore(self):
        self.assertEqual(self.client.get("/api/items").json(), [])
        item_id = self.add_item()
        second_id = self.add_item("דוגמה 2")
        data = {"name": " New שם ", "group_name": "דוגמה", "note": "עדכון", "finished": True}
        for _ in range(2):
            saved = self.client.put(f"/api/items/{item_id}", json=data)
            self.assertEqual(saved.status_code, 200)

        with self.open_app() as reopened:
            first, second = reopened.get("/api/items").json()
            self.assertEqual(first, {**data, "details": "", "subtasks": [], "name": "New שם", "id": item_id})
            self.assertEqual(second["id"], second_id)
            data["finished"] = False
            reopened.put(f"/api/items/{item_id}", json=data)
            self.assertFalse(reopened.get("/api/items").json()[0]["finished"])

    def test_task_details_survive_legacy_updates_and_can_be_cleared(self):
        path = f"/api/items/{self.add_item()}"
        data = {"name": "Example", "group_name": "Test", "note": "Short"}
        details = "שורה ראשונה\n\n" + "More details\n" * 200 + "End"
        self.assertEqual(self.client.put(path, json=data | {"details": details}).status_code, 200)
        updated = self.client.put(path, json=data | {"finished": True}).json()
        self.assertEqual(updated["details"], details)
        with self.open_app() as client:
            task = client.get("/api/items").json()[0]
            self.assertEqual((task["note"], task["details"]), ("Short", details))
            client.put(path, json=data | {"details": ""})
            self.assertEqual(client.get("/api/items").json()[0]["details"], "")

    def test_subtasks_keep_order_and_state_independent_of_parent(self):
        path = f"/api/items/{self.add_item()}"
        data = {"name": "Task", "group_name": "Test"}
        steps = [{"name": "א", "finished": True}, {"name": "ב", "finished": False}]
        for _ in range(2):
            task = self.client.put(path, json=data | {"subtasks": steps}).json()
            self.assertFalse(task["finished"])
            self.assertEqual(task["subtasks"], steps)
        self.client.put(path, json=data | {"finished": True})
        for invalid in ({"name": " "}, {"name": "x" * 301}, {"name": "A", "finished": 1}):
            response = self.client.put(path, json=data | {"subtasks": [invalid]})
            self.assertEqual(response.status_code, 422)
        with self.open_app() as client:
            task = client.get("/api/items").json()[0]
            self.assertTrue(task["finished"])
            self.assertEqual(task["subtasks"], steps)
            self.assertEqual(client.put(path, json=data | {"subtasks": []}).json()["subtasks"], [])
            self.assertEqual(client.get("/api/items").json()[0]["subtasks"], [])

    def test_delete_clears_only_its_own_subtasks(self):
        a, b = [f"/api/items/{self.add_item()}" for _ in range(2)]
        data = {"name": "Task", "group_name": "Test"}
        for path in (a, b):
            self.client.put(path, json=data | {"subtasks": [{"name": "Step"}]})
        self.client.delete(a)
        self.assertEqual(self.client.put(a, json=data).json()["subtasks"], [])
        self.assertEqual(self.client.get("/api/items").json()[0]["subtasks"][0]["name"], "Step")

    def test_reject_invalid_edits(self):
        path = f"/api/items/{uuid4()}"
        valid = {"name": "Test", "group_name": "Example"}
        for invalid in ({"name": "  "}, {"group_name": ""}, {"note": "x" * 301}, {"details": "x" * 50001}, {"finished": 1}):
            with self.subTest(fields=invalid.keys()):
                result = self.client.put(path, json=valid | invalid)
                self.assertEqual(result.status_code, 422)
        self.assertEqual(self.client.get("/api/items").json(), [])

    def test_host_and_file_boundaries(self):
        self.assertEqual(self.client.get("/api/items", headers={"host": "example.org"}).status_code, 400)
        self.assertEqual(self.client.get("/static/test.sqlite3").status_code, 404)

    def test_move_keeps_one_item_with_its_original_history(self):
        item_id = self.add_item()
        day = "/api/days/2028-03-02"
        entry = {"rating": 4, "item_ids": [item_id]}
        self.client.put(day, json=entry)
        task = {"name": "Task", "group_name": "A", "note": "Memo", "finished": True}
        for destination in ("A", "B", "A"):
            task["group_name"] = destination
            response = self.client.put(f"/api/items/{item_id}", json=task)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.client.get("/api/items").json(), [task | {"details": "", "subtasks": [], "id": item_id}])
            self.assertEqual(self.client.get(day).json(), entry)
