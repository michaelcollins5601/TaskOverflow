from uuid import uuid4

from .support import AppTest


class WeekTests(AppTest):
    def test_sunday_to_saturday_across_years_and_leap_day(self):
        week = self.client.get("/api/weeks/2027-01-01").json()
        self.assertEqual(len(week["days"]), 7)
        self.assertEqual(week["days"][0]["day"], "2026-12-27")
        self.assertEqual(week["days"][-1]["day"], "2027-01-02")
        self.assertTrue(all(day["rating"] is None for day in week["days"]))
        leap = self.client.get("/api/weeks/2028-02-29").json()
        self.assertEqual(leap["days"][2]["day"], "2028-02-29")
        self.assertEqual(leap["days"][-1]["day"], "2028-03-04")

    def test_activity_history_and_daily_tasks_without_journal_entries(self):
        live, deleted = self.add_item("Run"), self.add_item("Read")
        data = {"rating": 4, "note": "Notes", "item_ids": [live, deleted]}
        self.client.put("/api/days/2026-12-20", json=data)
        self.client.delete("/api/items/" + deleted)
        for day in ("19", "21", "27"):
            for finished in (True, False):
                key = str(uuid4())
                self.client.put(f"/api/days/2026-12-{day}/plan/{key}",
                                json={"id": key, "name": "A", "finished": finished})
        days = self.client.get("/api/weeks/2026-12-26").json()["days"]
        self.assertEqual(days[0]["activities"], {live: "Run", deleted: "Read"})
        self.assertEqual((days[0]["rating"], days[0]["note"]), (4, "Notes"))
        self.assertEqual((days[1]["completed"], days[1]["total"]), (1, 2))
        self.assertEqual(sum(d["total"] for d in days), 2)

    def test_reflections_are_isolated_and_persistent(self):
        path = "/api/weeks/2026-12-23"
        note = {"note": "סיכום\nNext week"}
        self.assertEqual(self.client.put(path, json=note).status_code, 204)
        self.assertEqual(self.client.put(path, json={"note": "x" * 10001}).status_code, 422)
        with self.open_app() as client:
            self.assertEqual(client.get("/api/weeks/2026-12-20").json()["note"], note["note"])
            self.assertEqual(client.get("/api/weeks/2026-12-27").json()["note"], "")
            self.assertEqual(client.get("/api/days/2026-12-23").json(), {"rating": None, "item_ids": []})
            client.put(path, json={"note": ""})
            self.assertEqual(client.get(path).json()["note"], "")

    def test_recurring_goals_exceptions_and_removal(self):
        item = self.add_item()
        first = "/api/weeks/2026-12-23"
        second = "/api/weeks/2026-12-27"
        third = "/api/weeks/2027-01-03"

        def set_goal(path, scope, target):
            data = {"goals": {item: {"scope": scope, "target": target}}}
            self.assertEqual(self.client.put(path, json=data).status_code, 204)

        def goal(path):
            return self.client.get(path).json()["goals"][item]["target"]

        self.client.put(first, json={"note": "keep"})
        set_goal(first, "recurring", 4)
        self.assertEqual(self.client.get(first).json()["note"], "keep")
        self.assertEqual(self.client.get("/api/weeks/2026-12-19").json()["goals"], {})
        set_goal(second, "once", 2)
        self.assertEqual([goal(first), goal(second), goal(third)], [4, 2, 4])
        set_goal(second, "once", None)
        self.assertIsNone(goal(second))
        set_goal(second, "inherit", None)
        self.assertEqual(goal(second), 4)
        set_goal(second, "recurring", 7)
        set_goal(third, "recurring", None)
        self.assertEqual([goal(first), goal(second), goal(third)], [4, 7, None])
        self.client.delete("/api/items/" + item)
        self.assertEqual(self.client.get(first).json()["goals"], {})

    def test_converting_new_recurring_goal_to_this_week_only(self):
        item = self.add_item()
        path = "/api/weeks/2026-12-20"
        for scope in ("recurring", "once"):
            goal = {"scope": scope, "target": 5}
            if scope == "once":
                goal["convert_recurring"] = True
            response = self.client.put(path, json={"goals": {item: goal}})
            self.assertEqual(response.status_code, 204)
        self.assertEqual(self.client.get(path).json()["goals"][item], {"scope": "once", "target": 5})
        self.assertNotIn(item, self.client.get("/api/weeks/2026-12-27").json()["goals"])

    def test_invalid_goals_do_not_change_reflection(self):
        path = "/api/weeks/2026-12-20"
        item = self.add_item()
        for value in (0, 8, True, "3", 2.5):
            data = {"note": "reject", "goals": {item: {"scope": "once", "target": value}}}
            self.assertEqual(self.client.put(path, json=data).status_code, 422)
        missing = "00000000-0000-0000-0000-000000000000"
        goal = {"scope": "once", "target": 1}
        data = {"note": "reject", "goals": {item: goal, missing: goal}}
        self.assertEqual(self.client.put(path, json=data).status_code, 409)
        self.assertEqual(self.client.get(path).json()["goals"], {})
        self.assertEqual(self.client.get(path).json()["note"], "")
