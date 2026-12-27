"""All static site pages must expose the complete menu and language selector to plain HTML readers."""
from html.parser import HTMLParser
from pathlib import Path
import unittest


WEBSITE = Path(__file__).parents[2] / 'website'
EXPECTED_LANGS = (
    ('en', ''),
    ('ru', 'ru/'),
    ('ko', 'ko/'),
    ('fr', 'fr/'),
    ('de', 'de/'),
    ('es', 'es/'),
    ('zh-Hans', 'zh/'),
)


class Menu(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.in_header = False
        self.in_language = False
        self.links = set()
        self.current = []
        self.languages = {}
        self.active_language = []
        self.feed(source)

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if tag == 'header':
            self.in_header = 'site-header' in attributes.get('class', '').split()
        elif self.in_header and tag == 'details' and 'site-language' in attributes.get('class', '').split():
            self.in_language = True
        elif self.in_language and tag == 'a':
            hreflang = attributes.get('hreflang')
            self.languages[hreflang] = attributes['href']
            if attributes.get('aria-current') == 'true':
                self.active_language.append(hreflang)
        elif self.in_header and tag == 'a':
            self.links.add(attributes['href'])
            if attributes.get('aria-current') == 'page':
                self.current.append(attributes['href'])

    def handle_endtag(self, tag):
        if tag == 'header':
            self.in_header = False
            self.in_language = False
        elif tag == 'details' and self.in_language:
            self.in_language = False


class NavigationTests(unittest.TestCase):
    def test_every_page_has_the_complete_same_menu(self):
        pages = sorted(WEBSITE.glob('*.html'))
        expected = Menu((WEBSITE / 'index.html').read_text()).links
        required = {'/' if page.name == 'index.html' else '/' + page.name for page in pages}
        self.assertIn('/dune-bench-harness.html', expected)
        self.assertTrue(required <= expected, required - expected)
        for page in pages:
            with self.subTest(page=page.name):
                menu = Menu(page.read_text())
                self.assertEqual(menu.links, expected)
                path = '/' if page.name == 'index.html' else '/' + page.name
                self.assertEqual(menu.current, [path])
                suffix = '' if path == '/' else path.lstrip('/')
                expected_languages = {hreflang: '/' + prefix + suffix for hreflang, prefix in EXPECTED_LANGS}
                self.assertEqual(menu.languages, expected_languages)
                self.assertEqual(menu.active_language, ['en'])


if __name__ == '__main__':
    unittest.main()
