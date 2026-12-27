from uuid import uuid4

from .support import AppTest

TODAY = "/api/days/2028-03-01"
YESTERDAY = "/api/days/2028-02-29"
EMPTY = {"rating": None, "item_ids": []}


class JournalTests(AppTest):
    def test_each_day_remembers_selection_order_and_removes_duplicates(self):
        a, b, c = (self.add_item(name) for name in ("A", "B", "C"))
        today = {"rating": 3, "item_ids": [c, a, b]}
        previous = {"rating": None, "item_ids": [b, a]}
        self.client.put(YESTERDAY, json=previous)
        result = self.client.put(TODAY, json={**today, "item_ids": [c, a, c, b]})
        self.assertEqual(result.json(), today)
        with self.open_app() as reopened:
            self.assertEqual(reopened.get(TODAY).json(), today)
            self.assertEqual(reopened.get(YESTERDAY).json(), previous)
            self.assertEqual([item["id"] for item in reopened.get("/api/items").json()], [a, b, c])

    def test_delete_keeps_only_recorded_names_and_preserves_other_selections(self):
        removed = self.add_item("Activity")
        kept = self.add_item("Other")
        self.client.put(TODAY, json={"rating": 4, "item_ids": [removed, kept]})
        self.client.put(YESTERDAY, json={"rating": 2, "item_ids": [removed]})
        for _ in range(2):
            self.assertEqual(self.client.delete(f"/api/items/{removed}").status_code, 204)
        with self.open_app() as reopened:
            today = reopened.get(TODAY).json()
            self.assertCountEqual(today["item_ids"], [removed, kept])
            self.assertEqual(today["archived"], {removed: "Activity"})
            self.assertEqual(today["rating"], 4)
            yesterday = reopened.get(YESTERDAY).json()
            self.assertEqual(yesterday["item_ids"], [removed])
            self.assertEqual(yesterday["rating"], 2)
            self.assertEqual(yesterday["archived"], {removed: "Activity"})
            self.assertEqual(reopened.get("/api/days/2028-03-02").json(), EMPTY)

            # Rating changes and clearing the active selection leave the label intact.
            for selected in ([removed], []):
                response = reopened.put(TODAY, json={"rating": 5, "item_ids": selected})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(reopened.get(TODAY).json(), yesterday | {"rating": 5})
            self.assertEqual(reopened.get(YESTERDAY).json(), yesterday)

    def test_independent_dates_and_task_completion(self):
        self.assertEqual(self.client.get(TODAY).json(), EMPTY)
        item = self.add_item()
        self.client.put(TODAY, json={"rating": 3, "item_ids": [item, item]})
        self.assertFalse(self.client.get("/api/items").json()[0]["finished"])
        yesterday = {"rating": 1, "item_ids": []}
        self.client.put(YESTERDAY, json=yesterday)
        self.client.put(
            f"/api/items/{item}",
            json={"name": "Example", "group_name": "Tasks", "finished": True},
        )

        with self.open_app() as reopened:
            self.assertEqual(reopened.get(TODAY).json(), {"rating": 3, "item_ids": [item]})
            self.assertEqual(reopened.get(YESTERDAY).json(), yesterday)
            reopened.put(TODAY, json=EMPTY)
            self.assertEqual(reopened.get(TODAY).json(), EMPTY)
            self.assertEqual(reopened.get(YESTERDAY).json(), yesterday)

    def test_failed_write_rolls_back_rating_and_selections(self):
        original = {"rating": 2, "item_ids": [self.add_item()]}
        self.client.put(TODAY, json=original)
        invalid = {"rating": 5, "item_ids": [self.add_item(), str(uuid4())]}
        self.assertEqual(self.client.put(TODAY, json=invalid).status_code, 422)
        self.assertEqual(self.client.get(TODAY).json(), original)

    def test_invalid_dates_and_ratings(self):
        for rating in (0, 6, 2.5, True, "5"):
            response = self.client.put(TODAY, json=EMPTY | {"rating": rating})
            self.assertEqual(response.status_code, 422)
        self.assertEqual(self.client.get("/api/days/2029-02-29").status_code, 422)
        self.assertEqual(self.client.get(TODAY).json(), EMPTY)

    def test_notes_survive_reopening_and_are_isolated_by_day(self):
        item = self.add_item()
        data = {"rating": 3, "item_ids": [item], "note": "התקדמות\nNext step"}
        self.assertEqual(self.client.put(TODAY, json=data).json(), data)
        self.client.put(YESTERDAY, json=EMPTY | {"note": "Yesterday"})
        with self.open_app() as reopened:
            self.assertEqual(reopened.get(TODAY).json(), data)
            reopened.put(TODAY, json=EMPTY)
            self.assertEqual(reopened.get(TODAY).json()["note"], data["note"])
            reopened.put(TODAY, json=EMPTY | {"note": ""})
            self.assertEqual(reopened.get(TODAY).json(), EMPTY)
            self.assertEqual(reopened.get(YESTERDAY).json()["note"], "Yesterday")


class PlanTests(AppTest):
    def test_plans_are_independent_and_survive_unlinking(self):
        parent = self.add_item()
        plan = TODAY + "/plan"
        task = {"id": str(uuid4()), "name": "Read", "details": "One\nTwo", "finished": True,
                "focus_note": "Focus", "linked_id": parent, "subtasks": [{"name": "Review", "finished": False}]}
        path = plan + "/" + task["id"]
        for _ in range(2):
            self.assertEqual(self.client.put(path, json=task).status_code, 204)
        self.assertEqual(self.client.get(YESTERDAY + "/plan").json(), [])
        self.assertEqual(self.client.get(TODAY).json(), EMPTY)
        self.assertFalse(self.client.get("/api/items").json()[0]["finished"])
        entry = {"rating": 4, "item_ids": [parent], "note": "Summary"}
        self.client.put(TODAY, json=entry)
        with self.open_app() as client:
            self.assertEqual(client.get(plan).json(), [task])
            client.delete("/api/items/" + parent)
            self.assertEqual(client.get(plan).json(), [task | {"linked_id": None}])
            self.assertEqual(client.get(TODAY).json()["note"], "Summary")
            for _ in range(2):
                self.assertEqual(client.delete(path).status_code, 204)
            self.assertEqual(client.get(plan).json(), [])

    def test_plan_edits_keep_order_and_reject_invalid_fields(self):
        plan = TODAY + "/plan"
        ids = [str(uuid4()), str(uuid4())]
        for key in ids:
            self.client.put(plan + "/" + key, json={"id": key, "name": "Task"})
        path = plan + "/" + ids[0]
        data = {"id": ids[0], "name": "Updated"}
        self.client.put(path, json=data)
        for change in ({"name": " "}, {"id": ids[1]}, {"finished": 1}, {"subtasks": [{"name": ""}]}):
            self.assertEqual(self.client.put(path, json=data | change).status_code, 422)
        tasks = self.client.get(plan).json()
        self.assertEqual([task["id"] for task in tasks], ids)
        self.assertEqual(tasks[0]["name"], "Updated")

    def test_move_to_next_day_preserves_progress_and_links_on_retry(self):
        parent = self.add_item()
        task = {"id": str(uuid4()), "name": "Study", "details": "Lesson 1", "finished": False,
                "focus_note": "Focus", "linked_id": parent, "subtasks": [{"name": "Read", "finished": True}]}
        for source, target in [("2028-02-29", "2028-03-01"), ("2028-12-31", "2029-01-01")]:
            plan = f"/api/days/{source}/plan"
            next_plan = f"/api/days/{target}/plan"
            path = plan + "/" + task["id"]
            self.client.put(path, json=task)
            other = task | {"id": str(uuid4()), "name": "Other"}
            self.client.put(next_plan + "/" + other["id"], json=other)
            for _ in range(2):
                self.assertEqual(self.client.post(path + "/next").status_code, 204)
            self.assertEqual(self.client.get(plan).json(), [])
            self.assertCountEqual(self.client.get(next_plan).json(), [task, other])

    def test_move_rejects_finished_missing_and_conflicting_tasks(self):
        key = str(uuid4())
        path = YESTERDAY + "/plan/" + key
        move = path + "/next"
        self.assertEqual(self.client.post(move).status_code, 404)
        task = {"id": key, "name": "Original", "finished": True}
        self.client.put(path, json=task)
        self.assertEqual(self.client.post(move).status_code, 409)
        self.client.put(path, json=task | {"finished": False})
        self.client.put(TODAY + "/plan/" + key, json=task | {"name": "Existing"})
        self.assertEqual(self.client.post(move).status_code, 409)
        self.assertEqual(self.client.get(YESTERDAY + "/plan").json()[0]["name"], "Original")
        self.assertEqual(self.client.get(TODAY + "/plan").json()[0]["name"], "Existing")

    def test_reorder_daily_tasks_is_date_scoped_and_survives_edits(self):
        plan = TODAY + "/plan"
        previous = YESTERDAY + "/plan"
        a, b, c, d = [str(uuid4()) for _ in range(4)]
        for path, key in [(previous, d), (plan, a), (plan, b), (plan, c)]:
            self.client.put(path + "/" + key, json={"id": key, "name": "Task", "finished": key == b})
        for invalid in ([a, b], [a, b, b], [a, b, d]):
            self.assertEqual(self.client.put(plan + "/order", json=invalid).status_code, 409)
        self.assertEqual([r["id"] for r in self.client.get(plan).json()], [a, b, c])
        for _ in range(2):
            self.assertEqual(self.client.put(plan + "/order", json=[c, b, a]).status_code, 204)
        self.client.put(plan + "/" + c, json={"id": c, "name": "Updated"})
        self.assertEqual([r["id"] for r in self.client.get(previous).json()], [d])
        self.client.post(previous + "/" + d + "/next")
        with self.open_app() as client:
            rows = client.get(plan).json()
            self.assertEqual([r["id"] for r in rows], [c, b, a, d])
            self.assertTrue(rows[1]["finished"])
            self.assertEqual(rows[0]["name"], "Updated")
