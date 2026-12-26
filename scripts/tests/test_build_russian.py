"""The Russian edition is built from the English pages at deploy; a missing translation must never break it."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

DEPLOY = Path(__file__).parents[2] / 'deploy'
spec = importlib.util.spec_from_file_location('build_russian', DEPLOY / 'build_russian.py')
build_russian = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build_russian)

PAGE = '''<!DOCTYPE html>
<html lang="en-GB">
<head>
    <title>Play</title>
    <link rel="stylesheet" href="css/style.css">
</head>
<body><a class="site-language" href="/ru/guide.html" hreflang="ru" lang="ru">Русский</a>
<p>Get version 1.2.3 from the <a class="x" href="guide.html#start">guide</a>.</p>
<p>Not translated yet.</p>
<td>1,000</td><img src="img/a.webp" alt="Play"><a href="https://example.org/">Play</a>
</body>
</html>'''
TEXTS = {'Play': 'Играть', 'Get version {v1} from the <1>guide</1>.': 'В <1>руководстве</1> есть версия {v1}.'}


class RussianEditionTests(unittest.TestCase):
    def build(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        website = Path(folder.name)
        (website / 'guide.html').write_text(PAGE, encoding='utf-8')
        (website / 'sitemap.xml').write_text('<urlset>\n</urlset>\n', encoding='utf-8')
        missing = build_russian.build(website, {'texts': TEXTS})
        build_russian.build(website, {'texts': TEXTS})      # building again changes nothing
        return (website / 'ru/guide.html').read_text(encoding='utf-8'), missing, (website / 'sitemap.xml').read_text()

    def test_translates_and_keeps_links_versions_and_untranslated_text(self):
        page, missing, sitemap = self.build()
        self.assertIn('<html lang="ru">', page)
        self.assertIn('В <a class="x" href="/ru/guide.html#start">руководстве</a> есть версия 1.2.3.', page)
        self.assertIn('<p>Not translated yet.</p>', page)
        self.assertEqual(missing, {'guide.html': ['Not translated yet.']})
        self.assertIn('href="/css/style.css"', page)
        self.assertIn('<img src="/img/a.webp" alt="Играть"><a href="https://example.org/">Играть</a>', page)
        self.assertIn('<td>1\u00a0000</td>', page)
        self.assertIn('<a class="site-language" href="/guide.html" hreflang="en" lang="en">English</a>', page)
        self.assertEqual(sitemap.count('https://dunelegacy.com/ru/guide.html'), 1)

    def test_every_translation_keeps_its_tags_and_versions(self):
        catalogue = json.loads((DEPLOY / 'ru.json').read_text(encoding='utf-8'))
        self.assertEqual(build_russian.broken(catalogue), [])


if __name__ == '__main__':
    unittest.main()
