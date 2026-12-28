from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from app.database import default_database


class DatabaseLocationTests(TestCase):
    def test_new_and_existing_installations(self):
        home = Path(self.enterContext(TemporaryDirectory()))
        data = home / ".local" / "share"
        current = data / "taskoverflow" / "tasks.sqlite3"
        legacy = data / "task-manager" / "tasks.sqlite3"
        self.assertEqual(default_database(home), current)

        legacy.parent.mkdir(parents=True)
        legacy.touch()
        self.assertEqual(default_database(home), legacy)

        current.parent.mkdir()
        current.touch()
        self.assertEqual(default_database(home), current)
