"""Render the shared, static site menu. Run this file after adding a site page."""
import argparse
from html import escape
from pathlib import Path
import re


LANGUAGES = (
    ('en', 'English', '', 'en'),
    ('ru', 'Русский', 'ru/', 'ru'),
    ('ko', '한국어', 'ko/', 'ko'),
    ('fr', 'Français', 'fr/', 'fr'),
    ('de', 'Deutsch', 'de/', 'de'),
    ('es', 'Español', 'es/', 'es'),
    ('zh', '中文', 'zh/', 'zh-Hans'),
)

GROUPS = (
    ('Play', (
        ('Play Online', '/play/'),
        ('Download', '/#download'),
        ('Multiplayer co-op', '/coop.html'),
        ('AI support', '/coop.html#ai-support'),
        ('AI model players', '/ai-models.html'),
        ('Popular custom maps', '/popular-maps.html'),
        ('Modding guide', '/modding.html'),
    )),
    ('Dune Classic', (
        ('Dune Classic', '/dune-classic.html'),
        ('Play guide', '/how-to-play.html'),
        ('Level 9 leaderboard', '/level9-leaderboard.html'),
    )),
    ('Sega Campaigns', (
        ('Sega Campaigns', '/sega-campaigns.html'),
        ('Razor Missions', '/razor.html'),
        ('Razor play guide', '/razor-guide.html'),
        ('Razor leaderboard', '/razor-leaderboard.html'),
    )),
    ('DuneCity', (
        ('DuneCity', '/dune-city.html'),
        ('Play guide', '/dune-city-guide.html'),
        ('Campaign leaderboard', '/dunecity-leaderboard.html'),
    )),
    ('Dune Bench', (
        ('Scores', '/dune-bench.html'),
        ('How it is scored', '/dune-bench-method.html'),
        ('Run it yourself', '/dune-bench-run.html'),
        ('Set up a harness', '/dune-bench-harness.html'),
    )),
    ('Mods', (
        ('Tornie mod', '/tornie.html'),
        ('Mod variants', '/tornie.html#variants'),
    )),
    ('Project', (
        ("What's new", '/changelog.html'),
        ('Usage stats', '/usage.html'),
        ('Download stats', '/#download-statistics'),
        ("How it's built", '/pipeline.html'),
        ('Support', '/support.html'),
        ('Privacy', '/privacy.html'),
    )),
    ('Community', (
        ('Discord', 'https://discord.com/invite/6sAcZr6y3B'),
        ('GitHub', 'https://github.com/dunecity-project/dunecity'),
    )),
)
ASSET_VERSION = '20261227-languages'
ASSETS = (f'    <link rel="stylesheet" href="/css/site-navigation.css?v={ASSET_VERSION}">\n'
          f'    <script src="/js/site-navigation.js?v={ASSET_VERSION}" defer></script>\n')
LANGUAGE_LINK = re.compile(r'[ \t]*<link rel="alternate" hreflang=[^\n]*\n')


def alternates(filename):
    """Tell search engines about all language editions, which deploy/build_languages.py writes at deployment."""
    path = '' if filename == 'index.html' else filename
    links = [f'    <link rel="alternate" hreflang="{hreflang}" href="https://dunelegacy.com/{prefix}{path}">\n'
             for _code, _label, prefix, hreflang in LANGUAGES]
    links.append(f'    <link rel="alternate" hreflang="x-default" href="https://dunelegacy.com/{path}">\n')
    return ''.join(links)


def language_menu(current, active='en', aria_label='Language'):
    """Render the native <details> language picker with all supported site editions."""
    active_entry = next((entry for entry in LANGUAGES if entry[0] == active), LANGUAGES[0])
    _code, active_label, _prefix, active_lang = active_entry
    lines = [
        '    <details class="site-language">',
        f'        <summary aria-label="{escape(aria_label, quote=True)}"><span lang="{active_lang}">{escape(active_label)}</span></summary>',
        '        <ul class="site-language-list">',
    ]
    for code, label, prefix, hreflang in LANGUAGES:
        href = '/' + prefix + ('' if current == '/' else current.lstrip('/'))
        aria_current = ' aria-current="true"' if code == active else ''
        lines.append(
            f'            <li><a href="{escape(href, quote=True)}" hreflang="{hreflang}" lang="{hreflang}"{aria_current}>{escape(label)}</a></li>'
        )
    lines.extend([
        '        </ul>',
        '    </details>',
    ])
    return '\n'.join(lines)


def header(filename):
    current = '/' if filename == 'index.html' else '/' + filename

    def link(label, href):
        attributes = ' aria-current="page"' if href == current else ''
        if href.startswith('https://'):
            attributes += ' target="_blank" rel="noopener noreferrer"'
        return f'<a href="{escape(href, quote=True)}"{attributes}>{escape(label)}</a>'

    lines = ['<header class="site-header">']
    if current != '/':
        lines.append('    <a class="site-brand" href="/"><img src="/img/dune.svg" width="118" height="15" alt="Dune"> Legacy</a>')
    lines.extend([
        language_menu(current),
        '    <details class="site-menu">',
        '        <summary aria-controls="site-navigation"><span class="site-menu-open">Menu</span><span class="site-menu-close">Close menu</span></summary>',
        '    </details>',
        '    <nav class="site-nav" id="site-navigation" aria-label="Main navigation">',
        '        ' + link('Home', '/'),
    ])
    for index, (group, entries) in enumerate(GROUPS):
        lines.extend([
            f'        <section class="site-nav-group" aria-labelledby="site-nav-group-{index}">',
            f'            <h2 id="site-nav-group-{index}">{escape(group)}</h2>',
            '            <ul>',
        ])
        lines.extend('                <li>' + link(label, href) + '</li>' for label, href in entries)
        lines.extend(['            </ul>', '        </section>'])
    lines.extend(['    </nav>', '</header>'])
    return '\n'.join(lines)


def render_page(source, filename):
    source, count = re.subn(r'<header\b[^>]*>.*?</header>', lambda _: header(filename), source, count=1, flags=re.S)
    if not count:
        raise ValueError(f'{filename} has no site header')
    source = re.sub(r'[ \t]*<(?:link|script)\b[^\n]*(?:css/(?:play-guide-menu|site-navigation)\.css|js/(?:play-guide-menu|site-navigation)\.js)[^\n]*\n', '', source)
    source = re.sub(r'(css/(?:style|changelog|manual)\.css|js/main\.js)(?:\?v=[^"]*)?"',
                    rf'\g<1>?v={ASSET_VERSION}"', source)
    source = LANGUAGE_LINK.sub('', source)
    source = source.replace('</head>', alternates(filename) + ASSETS + '</head>', 1)

    def body(match):
        attributes = match.group(1)
        classes = re.search(r'\bclass="([^"]*)"', attributes)
        if classes:
            names = classes.group(1).split()
            if 'site-page' not in names:
                names.append('site-page')
            attributes = attributes[:classes.start()] + 'class="' + ' '.join(names) + '"' + attributes[classes.end():]
        else:
            attributes += ' class="site-page"'
        return '<body' + attributes + '>'

    return re.sub(r'<body([^>]*)>', body, source, count=1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Fail if any checked-in menu is stale')
    args = parser.parse_args()
    website = Path(__file__).resolve().parents[1] / 'website'
    for path in sorted(website.glob('*.html')):
        source = path.read_text()
        result = render_page(source, path.name)
        if result != source:
            if args.check:
                raise ValueError(f'{path.name} has a stale menu; run python3 scripts/site_navigation.py')
            path.write_text(result)


if __name__ == '__main__':
    main()
