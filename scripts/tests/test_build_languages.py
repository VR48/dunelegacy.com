"""All translated site editions are built from the English pages at deploy; missing translations stay English."""
import importlib.util
import json
from pathlib import Path
import re
import tempfile
import unittest

DEPLOY = Path(__file__).parents[2] / 'deploy'
spec = importlib.util.spec_from_file_location('build_languages', DEPLOY / 'build_languages.py')
build_languages = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build_languages)

PAGE = '''<!DOCTYPE html>
<html lang="en">
<head>
    <title>Play</title>
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
<header class="site-header">
    <details class="site-language">
        <summary aria-label="Language"><span lang="en">English</span></summary>
        <ul class="site-language-list">
            <li><a href="/guide.html" hreflang="en" lang="en" aria-current="true">English</a></li>
            <li><a href="/ru/guide.html" hreflang="ru" lang="ru">Русский</a></li>
            <li><a href="/ko/guide.html" hreflang="ko" lang="ko">한국어</a></li>
            <li><a href="/fr/guide.html" hreflang="fr" lang="fr">Français</a></li>
            <li><a href="/de/guide.html" hreflang="de" lang="de">Deutsch</a></li>
            <li><a href="/es/guide.html" hreflang="es" lang="es">Español</a></li>
            <li><a href="/zh/guide.html" hreflang="zh-Hans" lang="zh-Hans">中文</a></li>
        </ul>
    </details>
</header>
<p>Get version 1.2.3 from the <a class="x" href="guide.html#start">guide</a>.</p>
<p><a href="play/">Play Online</a></p>
<p>Not translated yet.</p>
<td>1,000</td>
</body>
</html>'''


class MultiLanguageEditionTests(unittest.TestCase):
    def test_builds_every_edition_with_selector_links_and_head_assets(self):
        samples = {
            'ru': ('ru', 'Русский', 'Играть', 'Язык', '1\u00a0000'),
            'ko': ('ko', '한국어', '플레이', '언어', '1,000'),
            'fr': ('fr', 'Français', 'Jouer', 'Langue', '1\u00a0000'),
            'de': ('de', 'Deutsch', 'Spielen', 'Sprache', '1.000'),
            'es': ('es', 'Español', 'Jugar', 'Idioma', '1.000'),
            'zh': ('zh-Hans', '中文', '开始游玩', '语言', '1,000'),
        }
        with tempfile.TemporaryDirectory() as folder:
            website = Path(folder)
            (website / 'guide.html').write_text(PAGE, encoding='utf-8')
            (website / 'sitemap.xml').write_text('<urlset>\n</urlset>\n', encoding='utf-8')
            for code, (html_lang, native, play, lang_word, num) in samples.items():
                catalogue = {
                    'texts': {
                        'Play': play,
                        'Play Online': play,
                        'Language': lang_word,
                        'Get version {v1} from the <1>guide</1>.': f'{play} <1>guide</1> {{v1}}.',
                    }
                }
                missing = build_languages.build_edition(website, code, catalogue)
                build_languages.build_edition(website, code, catalogue)  # idempotent
                page = (website / code / 'guide.html').read_text(encoding='utf-8')
                self.assertIn(f'<html lang="{html_lang}">', page)
                self.assertIn(f'<summary aria-label="{lang_word}"><span lang="{html_lang}">{native}</span></summary>', page)
                self.assertIn(f'href="/{code}/guide.html" hreflang="{html_lang}" lang="{html_lang}" aria-current="true"', page)
                self.assertIn(f'href="/play/?lang={code}"', page)
                self.assertIn(f'href="/{code}/guide.html#start"', page)
                self.assertIn(f'<td>{num}</td>', page)
                self.assertIn(f'/js/{code}.js', page)
                self.assertEqual(missing, {'guide.html': ['Not translated yet.']})
            sitemap = (website / 'sitemap.xml').read_text(encoding='utf-8')
            for code in samples:
                self.assertEqual(sitemap.count(f'https://dunelegacy.com/{code}/guide.html'), 1)

    def test_a_changed_script_gets_a_new_address(self):
        """A cache in front of the site must never answer a new page with an old translation script."""
        with tempfile.TemporaryDirectory() as folder:
            website, addresses = Path(folder), []
            (website / 'js').mkdir()
            (website / 'guide.html').write_text(PAGE, encoding='utf-8')
            for script in ('one', 'two', 'one'):
                (website / 'js/de.js').write_text(script, encoding='utf-8')
                build_languages.build_edition(website, 'de', {'texts': {}})
                page = (website / 'de/guide.html').read_text(encoding='utf-8')
                addresses.append(re.search(r'/js/de\.js\?v=\w+', page)[0])
            self.assertEqual(addresses[0], addresses[2])
            self.assertNotEqual(addresses[0], addresses[1])

    def test_every_language_catalogue_is_valid(self):
        for code in build_languages.EDITIONS:
            path = DEPLOY / f'{code}.json'
            with self.subTest(lang=code):
                self.assertTrue(path.is_file(), f'Missing {path}')
                catalogue = json.loads(path.read_text(encoding='utf-8'))
                self.assertEqual(build_languages.broken(catalogue), [])
                self.assertIn('Language', catalogue['texts'])


if __name__ == '__main__':
    unittest.main()
