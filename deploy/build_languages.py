#!/usr/bin/env python3
"""Write translated editions of the website (/ru/, /ko/, /fr/, /de/, /es/, /zh/) from the English pages.

The English pages stay the only source: releases rewrite their version numbers and scores, so translated
copies would go stale. deploy-release.sh runs this on the files it is about to publish.

Each deploy/<code>.json maps each English piece of text to its translation. A piece is the text of one
block element. Inside it, a tag with attributes becomes a number (<1>like this</1>) and a version number
becomes {v1}, so a new link target or release needs no new translation. Untranslated pieces stay English.

    python3 deploy/build_languages.py website                 write all non-English editions
    python3 deploy/build_languages.py website --lang ko       write only website/ko
    python3 deploy/build_languages.py website --lang ko --missing
"""
from __future__ import annotations
import argparse
import hashlib
from html import escape
import json
from pathlib import Path
import re
import shutil

SITE = 'https://dunelegacy.com/'
DEPLOY_DIR = Path(__file__).resolve().parent

LANGUAGES = (
    ('en', 'English', '', 'en'),
    ('ru', 'Русский', 'ru/', 'ru'),
    ('ko', '한국어', 'ko/', 'ko'),
    ('fr', 'Français', 'fr/', 'fr'),
    ('de', 'Deutsch', 'de/', 'de'),
    ('es', 'Español', 'es/', 'es'),
    ('zh', '中文', 'zh/', 'zh-Hans'),
)

EDITIONS = {
    'ru': {
        'name': 'Russian',
        'native': 'Русский',
        'html_lang': 'ru',
        'thousands': '\u00a0',
        'css': 'ru.css',
        'js': 'ru.js',
    },
    'ko': {
        'name': 'Korean',
        'native': '한국어',
        'html_lang': 'ko',
        'thousands': ',',
        'css': 'cjk.css',
        'js': 'ko.js',
    },
    'fr': {
        'name': 'French',
        'native': 'Français',
        'html_lang': 'fr',
        'thousands': '\u00a0',
        'css': 'latin-i18n.css',
        'js': 'fr.js',
    },
    'de': {
        'name': 'German',
        'native': 'Deutsch',
        'html_lang': 'de',
        'thousands': '.',
        'css': 'latin-i18n.css',
        'js': 'de.js',
    },
    'es': {
        'name': 'Spanish',
        'native': 'Español',
        'html_lang': 'es',
        'thousands': '.',
        'css': 'latin-i18n.css',
        'js': 'es.js',
    },
    'zh': {
        'name': 'Mandarin',
        'native': '中文',
        'html_lang': 'zh-Hans',
        'thousands': ',',
        'css': 'cjk.css',
        'js': 'zh.js',
    },
}

INLINE = set('a abbr b br code em i img kbd q s small span strong sub sup svg time u var wbr'.split())
VOID = set('br img input link meta source wbr'.split())
TOKEN = re.compile(r'<!--.*?-->|<(script|style|pre|svg)\b.*?</\1>|<(?:"[^"]*"|\'[^\']*\'|[^>"\'])*>|[^<]+', re.S | re.I)
VERSION = re.compile(r'\b\d+(?:\.\d+){2,}\b')
MARKER = re.compile(r'</?[\w/ ]+>|\{v\d+\}')
TEXT_ATTRIBUTE = re.compile(r'\b(alt|title|aria-label|placeholder)="([^"]*)"')
SPOKEN_META = re.compile(r'name="(?:description|keywords|twitter:title|twitter:description)"|property="og:(?:title|description)"')
THOUSANDS = re.compile(r'(?<=\d),(?=\d{3}\b)')
WORD = re.compile(r'[A-Za-z]{2}')
LEAD = re.compile(r'<strong>([^<]*)</strong> ')
SENTENCE = re.compile(r'(?<=[.!?]) ')
LANGUAGE_MENU_BLOCK = re.compile(r'<details class="site-language">.*?</details>', re.S)
LEGACY_LANGUAGE_LINK = re.compile(r'<a class="site-language"[^>]*>.*?</a>', re.S)


def tag_name(token):
    match = re.match(r'</?([a-zA-Z][\w-]*)', token)
    return match[1].lower() if match else ''


class Translator:
    def __init__(self, catalogue, thousands='\u00a0'):
        self.texts = catalogue['texts']
        self.thousands = thousands
        # "New in 1.2.3: ..." repeats the bold leads of that release's notes.
        self.leads = {}
        for source, target in self.texts.items():
            lead, translated = LEAD.match(source), LEAD.match(target)
            if lead and translated:
                self.leads[lead[1]] = translated[1]
        self.patterns = [(re.compile(source, re.S), target) for source, target in catalogue.get('patterns', [])]
        self.missing = []

    def text(self, source):
        """The translation for one piece, or the piece itself."""
        source = ' '.join(source.split())
        if not self.words(source):
            return THOUSANDS.sub(self.thousands, source) if self.thousands != ',' else source
        versions = VERSION.findall(source)
        numbers = iter(range(1, len(versions) + 1))
        key = VERSION.sub(lambda _: '{v%d}' % next(numbers), source)
        found = self.find(key)
        if found is None:
            self.missing.append(key)
            return source
        return re.sub(r'\{v(\d+)\}', lambda m: versions[int(m[1]) - 1], found)

    def find(self, key):
        """The catalogue's translation: exact, by pattern, or sentence by sentence when it has them all."""
        if not self.words(key):
            return key
        found = self.texts.get(key) or self.leads.get(key)
        if found:
            return found
        for pattern, target in self.patterns:
            match = pattern.fullmatch(key)
            if match:
                return re.sub(r'\$(\d)', lambda m: self.part(match[int(m[1])]), target)
        sentences = SENTENCE.split(key)
        found = [self.find(sentence) for sentence in sentences] if len(sentences) > 1 else [None]
        return None if None in found else ' '.join(found)

    def part(self, source):
        """What a pattern captured. A sentence without a translation stays English on its own."""
        found = self.find(source)
        if found is None:
            sentences = SENTENCE.split(source)
            if len(sentences) > 1:
                return ' '.join(map(self.part, sentences))
            self.missing.append(source)
        return found or source

    @staticmethod
    def words(source):
        return WORD.search(re.sub(r'<[^>]*>|&\w+;|\{v\d+\}', '', source))

    def attributes(self, token):
        if tag_name(token) == 'meta' and SPOKEN_META.search(token):
            return re.sub(r'content="([^"]*)"', lambda m: 'content="' + self.text(m[1]) + '"', token)
        return TEXT_ATTRIBUTE.sub(lambda m: m[1] + '="' + self.text(m[2]) + '"', token)

    def piece(self, tokens):
        """Translate a run of text and inline tags."""
        start, end = 0, len(tokens)
        while start < end and not self.speaks(tokens[start]):
            # Peel what surrounds the text: spaces, pictures and a tag pair around everything.
            token = tokens[start]
            if token.startswith('<') and not self.closed(token):
                if self.partner(tokens, start, end) != self.last(tokens, start, end):
                    break
                end = self.last(tokens, start, end)
            start += 1
        while end > start and not tokens[end - 1].strip():
            end -= 1
        inner = tokens[start:end]
        if not any(self.speaks(token) for token in inner):
            return ''.join(map(self.attributes, tokens))
        parts = self.separate(inner)
        if len(parts) > 1:      # links and labels side by side, each its own piece
            return (''.join(map(self.attributes, tokens[:start])) + ''.join(map(self.piece, parts))
                    + ''.join(tokens[end:]))
        marks, opened, key = [], [], ''
        for token in inner:
            if not token.startswith('<'):
                key += token
            elif token.startswith('</'):
                key += opened.pop()
            elif self.closed(token) or ' ' in token:
                marks.append(self.attributes(token))
                number = str(len(marks))
                key += '<' + number + ('/>' if self.closed(token) else '>')
                if not self.closed(token):
                    opened.append('</' + number + '>')
                    marks[-1] = (marks[-1], '</' + tag_name(token) + '>')
            else:
                key += token
                opened.append('</' + tag_name(token) + '>')
        lead, tail = key[:len(key) - len(key.lstrip())], key[len(key.rstrip()):]
        result = self.text(key)

        def restore(match):
            mark = marks[int(match[2]) - 1]
            return mark if isinstance(mark, str) else mark[1] if match[1] else mark[0]
        result = re.sub(r'<(/?)(\d+)/?>', restore, result)
        return ''.join(map(self.attributes, tokens[:start])) + lead + result + tail + ''.join(tokens[end:])

    @staticmethod
    def speaks(token):
        return not token.startswith('<') and bool(token.strip())

    @staticmethod
    def closed(token):
        return token.startswith('<!--') or tag_name(token) in VOID or tag_name(token) == 'svg'

    @staticmethod
    def last(tokens, start, end):
        return max((i for i in range(start, end) if tokens[i].strip()), default=start)

    def partner(self, tokens, start, end):
        depth = 0
        for index in range(start, end):
            token = tokens[index]
            if token.startswith('<') and not self.closed(token):
                depth += -1 if token.startswith('</') else 1
                if not depth:
                    return index
        return -1

    def separate(self, tokens):
        """Split at the top level when no text stands there; otherwise the whole run is one piece."""
        parts, index = [], 0
        while index < len(tokens):
            if self.speaks(tokens[index]):
                return [tokens]
            stop = index + 1
            if tokens[index].startswith('<') and not self.closed(tokens[index]):
                stop = self.partner(tokens, index, len(tokens)) + 1
            parts.append(tokens[index:stop])
            index = stop
        return parts

    def page(self, source):
        result, run = [], []
        for match in TOKEN.finditer(source):
            token = match[0]
            if match[1] and match[1].lower() != 'svg':
                kind = 'opaque'
            elif not token.startswith('<') or (tag_name(token) in INLINE):
                run.append(token)
                continue
            else:
                kind = 'block'
            result.append(self.piece(run))
            run = []
            result.append(token if kind == 'opaque' else self.attributes(token))
        return ''.join(result) + self.piece(run)


def language_menu_html(current, active, aria_label='Language'):
    active_entry = next((entry for entry in LANGUAGES if entry[0] == active), LANGUAGES[0])
    _code, active_label, _prefix, active_lang = active_entry
    lines = [
        '<details class="site-language">',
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


def language_address(value, pages, code):
    """Links between pages stay in this language edition; every other relative address starts at the root."""
    if value.startswith(SITE):
        path = value[len(SITE):]
        return f'{SITE}{code}/{path}' if path.split('#')[0] in pages else value
    if re.match(r'[a-z][a-z+.-]*:|//|#', value, re.I):
        return value
    path = value.lstrip('/')
    if path == 'play/':
        return f'/play/?lang={code}'
    if path.startswith('play/?') and 'lang=' not in path:
        return f'/{path}&lang={code}'
    return (f'/{code}/' if path.split('#')[0].split('?')[0] in pages else '/') + path


def edition_head(website, code):
    """The edition's own style sheet and script. A label made from their content keeps old copies in caches out."""
    def labelled(path):
        file = website / path
        return f'/{path}?v={hashlib.sha256(file.read_bytes()).hexdigest()[:12]}' if file.is_file() else f'/{path}'
    spec = EDITIONS[code]
    parts = []
    if spec.get('css'):
        parts.append(f'    <link rel="stylesheet" href="{labelled("css/" + spec["css"])}">\n')
    if spec.get('js'):
        parts.append(f'    <script src="{labelled("js/" + spec["js"])}"></script>\n')
    return ''.join(parts)


def language_page(source, name, translator, pages, code, head_inject=''):
    spec = EDITIONS[code]
    placeholder = '<!--SITE_LANGUAGE_MENU-->'
    had_menu = bool(LANGUAGE_MENU_BLOCK.search(source))
    protected = LANGUAGE_MENU_BLOCK.sub(placeholder, source, count=1) if had_menu else source
    result = translator.page(protected)

    def address(match):
        tag = match[0]
        if 'hreflang=' in tag:
            return tag
        if re.match(r'<meta\b', tag):
            return re.sub(r'(property="og:url"[^>]*content=|name="twitter:url"[^>]*content=)"([^"]*)"',
                          lambda m: m[1] + '"' + language_address(m[2], pages, code) + '"', tag)
        return re.sub(r'(?<=\s)(href|src|srcset|poster|data-source)="([^"]*)"',
                      lambda m: m[1] + '="' + (m[2] if tag.startswith('<a') and m[2].startswith(SITE + 'metaserver')
                                               else language_address(m[2], pages, code)) + '"', tag)
    result = re.sub(r'<[a-z](?:"[^"]*"|[^>"])*>', address, result)
    current = '/' if name == 'index.html' else '/' + name
    if had_menu:
        aria_label = translator.texts.get('Language', 'Language')
        result = result.replace(placeholder, language_menu_html(current, code, aria_label), 1)
    else:
        result = LEGACY_LANGUAGE_LINK.sub(
            f'<a class="site-language" href="{current}" hreflang="en" lang="en">English</a>', result, count=1)
    result = re.sub(r'<html lang="[^"]*"', f'<html lang="{spec["html_lang"]}"', result, count=1)
    if head_inject:
        result = re.sub(r'(?=[ \t]*</head>)', lambda _: head_inject, result, count=1)
    return result


def build_edition(website, code, catalogue):
    """Write website/<code> and add it to the sitemap. Returns {page: [untranslated pieces]}."""
    spec = EDITIONS[code]
    sources = {path.name: path.read_text(encoding='utf-8') for path in sorted(website.glob('*.html'))}
    pages = set(sources) | {''}
    target = website / code
    if target.exists():
        shutil.rmtree(target)
    target.mkdir()
    missing, head = {}, edition_head(website, code)
    for name, source in sources.items():
        translator = Translator(catalogue, thousands=spec['thousands'])
        (target / name).write_text(language_page(source, name, translator, pages, code, head), encoding='utf-8')
        missing[name] = list(dict.fromkeys(translator.missing))
    sitemap = website / 'sitemap.xml'
    if sitemap.is_file():
        text = re.sub(rf'\s*<url><loc>{re.escape(SITE)}{re.escape(code)}/[^<]*</loc></url>', '',
                      sitemap.read_text(encoding='utf-8'))
        links = ''.join(f'  <url><loc>{SITE}{code}/{"" if name == "index.html" else name}</loc></url>\n'
                        for name in sources)
        sitemap.write_text(text.replace('</urlset>', links + '</urlset>'), encoding='utf-8')
    return missing


def broken(catalogue):
    """Translations that lost or gained a tag or a version number."""
    return [source for source, target in catalogue['texts'].items()
            if sorted(MARKER.findall(source)) != sorted(MARKER.findall(target))]


def load_catalogue(code):
    path = DEPLOY_DIR / f'{code}.json'
    catalogue = json.loads(path.read_text(encoding='utf-8'))
    for source in broken(catalogue):
        del catalogue['texts'][source]
    return catalogue


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('website', type=Path)
    parser.add_argument('--lang', choices=tuple(EDITIONS), help='Build only one language edition')
    parser.add_argument('--missing', action='store_true', help='Print the untranslated pieces as JSON')
    args = parser.parse_args()
    codes = [args.lang] if args.lang else list(EDITIONS)
    all_missing = {}
    for code in codes:
        catalogue = load_catalogue(code)
        missing = build_edition(args.website, code, catalogue)
        if args.missing:
            all_missing[code] = {name: found for name, found in missing.items() if found}
        else:
            label = EDITIONS[code]['name']
            print(f'{label} edition ({code}): ' + str(len(missing)) + ' pages; pieces left in English: '
                  + (', '.join(f'{name} {len(found)}' for name, found in missing.items() if found) or 'none'))
    if args.missing:
        output = all_missing[args.lang] if args.lang else all_missing
        print(json.dumps(output, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
