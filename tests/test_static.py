from .support import AppTest


class InterfaceTests(AppTest):
    def test_reload_revalidates_page_styles_and_imported_modules(self):
        for path in ("/", "/static/v2/css/tasks.css", "/static/v2/js/main.js",
                     "/static/v2/js/category-editor.js"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.headers.get("cache-control"), "no-cache")
                if path == "/":
                    self.assertIn('/static/v2/js/main.js', response.text)
