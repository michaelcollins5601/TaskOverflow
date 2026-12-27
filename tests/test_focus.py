from uuid import uuid4

from .support import AppTest


class FocusTests(AppTest):
    def test_weekly_time_retries_midnight_and_deleted_activity(self):
        parent = self.add_item("Study")
        run = uuid4()
        saturday = "/api/weeks/2026-12-26"
        sunday = "/api/weeks/2026-12-27"
        linked = {"activity_id": parent, "activity_name": "Study"}

        def log(week, session, ms, activity=linked):
            return self.client.put(f"{week}/focus/{session}", json=activity | {"milliseconds": ms})

        for duration in (5000, 10000, 10000, 5000):
            self.assertEqual(log(saturday, run, duration).status_code, 204)
        log(saturday, uuid4(), 23000)
        log(sunday, run, 60000)
        log(sunday, uuid4(), 3000, {"activity_id": None, "activity_name": None})
        self.assertEqual(log(sunday, run, -1).status_code, 422)
        self.client.delete("/api/items/" + parent)
        with self.open_app() as client:
            self.assertEqual(client.get(saturday).json()["focus"], [linked | {"milliseconds": 33000}])
            self.assertEqual(client.get(sunday).json()["focus"], [
                linked | {"milliseconds": 60000},
                {"activity_id": None, "activity_name": None, "milliseconds": 3000},
            ])

    def test_notes_follow_task_and_are_independent_of_description(self):
        key = str(uuid4())
        plan = "/api/days/2026-12-26/plan"
        task = {"id": key, "name": "Focus", "details": "Original"}
        path = f"{plan}/{key}"
        self.client.put(path, json=task | {"focus_note": "Notes\nהערות"})
        self.client.put(path, json=task)
        self.client.post(path + "/next")
        target = "/api/days/2026-12-27/plan"
        moved = self.client.get(target).json()[0]
        self.assertEqual((moved["details"], moved["focus_note"]), ("Original", "Notes\nהערות"))
        self.client.delete(f"{target}/{key}")
        self.client.put(f"{target}/{key}", json=task)
        self.assertEqual(self.client.get(target).json()[0]["focus_note"], "")
