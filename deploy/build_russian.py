#!/usr/bin/env python3
"""Write the Russian edition of the website, /ru/*.html, from the English pages and deploy/ru.json.

The English pages stay the only source: releases rewrite their version numbers and scores, so Russian
copies would go stale. deploy-release.sh runs this on the files it is about to publish.

ru.json maps each English piece of text to its Russian one. A piece is the text of one block element.
Inside it, a tag with attributes becomes a number (<1>like this</1>) and a version number becomes {v1},
so a new link target or release needs no new translation. A piece without a translation stays English.

    python3 deploy/build_russian.py website            write website/ru
    python3 deploy/build_russian.py website --missing  print the untranslated pieces as JSON, by page
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import re
import shutil

SITE = 'https://dunelegacy.com/'
CATALOGUE = Path(__file__).with_name('ru.json')
INLINE = set('a abbr b br code em i img kbd q s small span strong sub sup svg time u var wbr'.split())
VOID = set('br img input link meta source wbr'.split())
TOKEN = re.compile(r'<!--.*?-->|<(script|style|pre|svg)\b.*?</\1>|<(?:"[^"]*"|\'[^\']*\'|[^>"\'])*>|[^<]+', re.S | re.I)
VERSION = re.compile(r'\b\d+(?:\.\d+){2,}\b')
MARKER = re.compile(r'</?[\w/ ]+>|\{v\d+\}')
TEXT_ATTRIBUTE = re.compile(r'\b(alt|title|aria-label|placeholder)="([^"]*)"')
SPOKEN_META = re.compile(r'name="(?:description|keywords|twitter:title|twitter:description)"|property="og:(?:title|description)"')
THOUSANDS = re.compile(r'(?<=\d),(?=\d{3}\b)')      # in Russian a comma is the decimal point
WORD = re.compile(r'[A-Za-z]{2}')
LEAD = re.compile(r'<strong>([^<]*)</strong> ')
SENTENCE = re.compile(r'(?<=[.!?]) ')
RUSSIAN_HEAD = '''    <link rel="stylesheet" href="/css/ru.css?v={0}">
    <script src="/js/ru.js?v={0}"></script>
'''
ASSET_VERSION = '20261227'


def tag_name(token):
    match = re.match(r'</?([a-zA-Z][\w-]*)', token)
    return match[1].lower() if match else ''


class Translator:
    def __init__(self, catalogue):
        self.texts = catalogue['texts']
        # "New in 1.2.3: ..." repeats the bold leads of that release's notes.
        self.leads = {}
        for source, target in self.texts.items():
            lead, russian = LEAD.match(source), LEAD.match(target)
            if lead and russian:
                self.leads[lead[1]] = russian[1]
        self.patterns = [(re.compile(source, re.S), target) for source, target in catalogue.get('patterns', [])]
        self.missing = []

    def text(self, source):
        """The Russian for one piece, or the piece itself."""
        source = ' '.join(source.split())
        if not self.words(source):
            return THOUSANDS.sub('\u00a0', source)
        versions = VERSION.findall(source)
        numbers = iter(range(1, len(versions) + 1))
        key = VERSION.sub(lambda _: '{v%d}' % next(numbers), source)
        found = self.find(key)
        if found is None:
            self.missing.append(key)
            return source
        return re.sub(r'\{v(\d+)\}', lambda m: versions[int(m[1]) - 1], found)

    def find(self, key):
        """The catalogue's Russian: exact, by pattern, or sentence by sentence when it has them all."""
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


def russian_address(value, pages):
    """Links between pages stay in the Russian edition; every other relative address starts at the root."""
    if value.startswith(SITE):
        path = value[len(SITE):]
        return SITE + 'ru/' + path if path.split('#')[0] in pages else value
    if re.match(r'[a-z][a-z+.-]*:|//|#', value, re.I):
        return value
    path = value.lstrip('/')
    if path == 'play/':
        return '/play/?lang=ru'
    if path.startswith('play/?') and 'lang=' not in path:
        return '/' + path + '&lang=ru'
    return ('/ru/' if path.split('#')[0].split('?')[0] in pages else '/') + path


def russian_page(source, name, translator, pages):
    result = translator.page(source)

    def address(match):
        tag = match[0]
        if 'hreflang=' in tag:
            return tag
        if re.match(r'<meta\b', tag):
            return re.sub(r'(property="og:url"[^>]*content=|name="twitter:url"[^>]*content=)"([^"]*)"',
                          lambda m: m[1] + '"' + russian_address(m[2], pages) + '"', tag)
        return re.sub(r'(?<=\s)(href|src|srcset|poster|data-source)="([^"]*)"',
                      lambda m: m[1] + '="' + (m[2] if tag.startswith('<a') and m[2].startswith(SITE + 'metaserver')
                                               else russian_address(m[2], pages)) + '"', tag)
    result = re.sub(r'<[a-z](?:"[^"]*"|[^>"])*>', address, result)
    english = '/' if name == 'index.html' else '/' + name
    result = re.sub(r'<a class="site-language"[^>]*>.*?</a>',
                    f'<a class="site-language" href="{english}" hreflang="en" lang="en">English</a>', result, flags=re.S)
    result = re.sub(r'<html lang="[^"]*"', '<html lang="ru"', result, count=1)
    return re.sub(r'(?=[ \t]*</head>)', lambda _: RUSSIAN_HEAD.format(ASSET_VERSION), result, count=1)


def build(website, catalogue):
    """Write website/ru and add it to the sitemap. Returns {page: [untranslated pieces]}."""
    sources = {path.name: path.read_text(encoding='utf-8') for path in sorted(website.glob('*.html'))}
    pages = set(sources) | {''}
    target = website / 'ru'
    if target.exists():
        shutil.rmtree(target)
    target.mkdir()
    missing = {}
    for name, source in sources.items():
        translator = Translator(catalogue)
        (target / name).write_text(russian_page(source, name, translator, pages), encoding='utf-8')
        missing[name] = list(dict.fromkeys(translator.missing))
    sitemap = website / 'sitemap.xml'
    if sitemap.is_file():
        text = re.sub(r'\s*<url><loc>' + SITE + 'ru/[^<]*</loc></url>', '', sitemap.read_text(encoding='utf-8'))
        links = ''.join(f'  <url><loc>{SITE}ru/{"" if name == "index.html" else name}</loc></url>\n' for name in sources)
        sitemap.write_text(text.replace('</urlset>', links + '</urlset>'), encoding='utf-8')
    return missing


def broken(catalogue):
    """Translations that lost or gained a tag or a version number."""
    return [source for source, target in catalogue['texts'].items()
            if sorted(MARKER.findall(source)) != sorted(MARKER.findall(target))]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('website', type=Path)
    parser.add_argument('--missing', action='store_true', help='Print the untranslated pieces as JSON')
    args = parser.parse_args()
    catalogue = json.loads(CATALOGUE.read_text(encoding='utf-8'))
    for source in broken(catalogue):
        del catalogue['texts'][source]
    missing = build(args.website, catalogue)
    if args.missing:
        print(json.dumps({name: found for name, found in missing.items() if found}, ensure_ascii=False, indent=1))
    else:
        print('Russian edition: ' + str(len(missing)) + ' pages; pieces left in English: '
              + (', '.join(f'{name} {len(found)}' for name, found in missing.items() if found) or 'none'))


if __name__ == '__main__':
    main()
