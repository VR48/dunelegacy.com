#!/usr/bin/env python3
"""Render website/ai-models.html from website/ai-models.md, the AI model player setup guide.

The guide's source is docs/ai-models.md in the game repository, which also installs it beside
dunecity-agent as README.md. After it changes there, copy it here and render the page:

    python3 scripts/build-ai-models.py --source PATH/TO/dunecity/docs/ai-models.md

The Markdown file is published as it is, for AI assistants. This renders the subset the guide
uses: headings, paragraphs, nested lists, pipe tables, fenced code, bold, code, links and URLs.
"""
import argparse
from html import escape
from pathlib import Path
import re
import shutil

from site_navigation import render_page

WEBSITE = Path(__file__).resolve().parents[1] / 'website'
GUIDE = WEBSITE / 'ai-models.md'
PAGE = WEBSITE / 'ai-models.html'
URL = 'https://dunelegacy.com/ai-models.html'
DESCRIPTION = ('Set up a language model to play a house in Dune City, with a Claude, ChatGPT or Google plan, an API key '
               'or a free local model. An AI assistant can walk you through it.')
INLINE = re.compile(r'`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)'
                    r"|(https?://[^\s<>()`]*[^\s<>()`.,;:!?'\"])")
LIST_ITEM = re.compile(r'( *)(- |\d+\. )(.*)')


def inline(text, links=True):
    out, last = [], 0
    for match in INLINE.finditer(text):
        out.append(escape(text[last:match.start()], quote=False))
        code, bold, label, href, url = match.groups()
        if code is not None:
            out.append(f'<code>{escape(code, quote=False)}</code>')
        elif bold is not None:
            # Bold quotes on-screen text and messages: keep any address in it as text.
            out.append(f'<strong>{inline(bold, links=False)}</strong>')
        elif not links:
            out.append(escape(match[0], quote=False))
        elif label is not None:
            out.append(f'<a href="{escape(href)}">{inline(label, links=False)}</a>')
        else:
            out.append(f'<a href="{escape(url)}">{escape(url, quote=False)}</a>')
        last = match.end()
    out.append(escape(text[last:], quote=False))
    return ''.join(out)


def slug(heading):
    """GitHub's heading anchors, which the guide's own links use."""
    return re.sub(r'[^\w\- ]', '', heading.lower()).replace(' ', '-')


def continues(kind, line):
    if kind == 'table':
        return line.startswith('|')
    if kind == 'list':
        return LIST_ITEM.fullmatch(line) is not None
    return bool(line.strip()) and not line.startswith(('```', '#', '|')) and not LIST_ITEM.fullmatch(line)


def blocks(lines):
    index = 0
    while index < len(lines):
        line = lines[index]
        if not line.strip():
            index += 1
        elif line.startswith('```'):
            end = lines.index('```', index + 1)
            yield 'code', line[3:].strip(), '\n'.join(lines[index + 1:end])
            index = end + 1
        elif heading := re.fullmatch(r'(#{1,3}) (.+)', line):
            yield 'heading', len(heading[1]), heading[2]
            index += 1
        else:
            kind = 'table' if line.startswith('|') else 'list' if LIST_ITEM.fullmatch(line) else 'paragraph'
            end = index + 1
            while end < len(lines) and continues(kind, lines[end]):
                end += 1
            yield kind, lines[index:end]
            index = end


def render_list(lines, index=0, indent=0):
    tag = 'ol' if LIST_ITEM.fullmatch(lines[index])[2] != '- ' else 'ul'
    html = [f'<{tag}>']
    while index < len(lines):
        depth, _, text = LIST_ITEM.fullmatch(lines[index]).groups()
        if len(depth) < indent:
            break
        if len(depth) > indent:
            nested, index = render_list(lines, index, len(depth))
            html[-1] = html[-1].removesuffix('</li>') + nested + '</li>'
            continue
        html.append(f'<li>{inline(text)}</li>')
        index += 1
    html.append(f'</{tag}>')
    return '\n'.join(html), index


def render_table(rows):
    cells = [[cell.strip() for cell in row.strip().strip('|').split('|')] for row in rows]
    head = ''.join(f'<th>{inline(cell)}</th>' for cell in cells[0])
    body = '\n'.join('<tr>' + ''.join(f'<td>{inline(cell)}</td>' for cell in row) + '</tr>' for row in cells[2:])
    return (f'<div class="manual-table"><table><thead><tr>{head}</tr></thead><tbody>\n{body}\n'
            '</tbody></table></div>')


def render_code(language, text):
    code = f'<code>{escape(text, quote=False)}</code>'
    if language == 'text':  # a prompt to paste into an AI assistant
        return (f'<div class="manual-prompt"><pre>{code}</pre>'
                '<button type="button" class="button secondary" data-copy>Copy</button></div>')
    return f'<pre>{code}</pre>'


def render_guide(markdown):
    parts = list(blocks(markdown.splitlines()))
    if parts[0][:2] != ('heading', 1) or parts[1][0] != 'paragraph':
        raise ValueError('The guide must start with its title and a lead paragraph')
    title, lead = parts[0][2], ' '.join(parts[1][1])
    intro, sections = [], []
    for part in parts[2:]:
        if part[0] == 'heading' and part[1] == 2:
            sections.append((part[2], []))
            continue
        if part[0] == 'heading':
            html = f'<h4 id="{slug(part[2])}">{inline(part[2])}</h4>'
        elif part[0] == 'code':
            html = render_code(part[1], part[2])
        elif part[0] == 'table':
            html = render_table(part[1])
        elif part[0] == 'list':
            html = render_list(part[1])[0]
        else:
            html = f'<p>{inline(" ".join(part[1]))}</p>'
        (sections[-1][1] if sections else intro).append(html)
    contents = ''.join(f'<a href="#{slug(name)}">{escape(name)}</a>' for name, _ in sections)
    body = '\n'.join(f'<section id="{slug(name)}"><h3>{escape(name)}</h3>\n' + '\n'.join(html) + '\n</section>'
                     for name, html in sections)
    return title, lead, (f'<p class="manual-kicker">FIELD MANUAL / 03</p><h2>{escape(title)}</h2>\n'
                         f'<p class="manual-lead">{inline(lead)}</p>\n' + '\n'.join(intro) + '\n'
                         f'<nav class="manual-contents" aria-label="On this page">{contents}</nav>\n{body}')


def render_page_source(markdown):
    title, _, main = render_guide(markdown)
    head = f'''<!DOCTYPE html>
<html lang="en">
<head>
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-YZX2NQVEPK"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){{dataLayer.push(arguments);}}
      gtag('js', new Date());
      gtag('config', 'G-YZX2NQVEPK');
    </script>

    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="{DESCRIPTION}">
    <meta name="keywords" content="DuneCity, Dune Legacy, AI model, LLM, ChatGPT, Claude, Ollama, LM Studio, API key, RTS">
    <meta name="author" content="Dune Legacy Team">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="{URL}">
    <link rel="alternate" type="text/markdown" href="/ai-models.md" title="This guide as plain text, for AI assistants">

    <meta property="og:type" content="website">
    <meta property="og:url" content="{URL}">
    <meta property="og:title" content="{escape(title)}">
    <meta property="og:description" content="{DESCRIPTION}">
    <meta property="og:image" content="https://dunelegacy.com/img/dunecity/dunecity-01.png">
    <meta property="og:site_name" content="Dune Legacy">

    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:url" content="{URL}">
    <meta name="twitter:title" content="{escape(title)}">
    <meta name="twitter:description" content="{DESCRIPTION}">
    <meta name="twitter:image" content="https://dunelegacy.com/img/dunecity/dunecity-01.png">

    <title>{escape(title)} | Dune Legacy</title>
    <link rel="stylesheet" href="css/style.css?v=20260914-monthly-downloads">
    <link rel="icon" type="image/x-icon" href="img/favicon.ico">
    <link rel="stylesheet" href="css/manual.css">
</head>
<body class="player-manual">
<!-- Generated from ai-models.md by scripts/build-ai-models.py: edit the guide, not this page. -->
<a class="manual-skip" href="#main-content">Skip to instructions</a>
<header class="site-header"></header>
<main id="main-content" class="container manual">
'''
    tail = '''</main>    <footer><div class="container">
        <p>&copy; 2024 Dune Legacy Team · <a href="/">Home</a> · <a href="dune-city.html">DuneCity</a> · <a href="https://github.com/dunecity-project/dunecity">GitHub</a></p>
        <p>Dune II &copy; 1992 Westwood Studios | GPL-2.0+</p>
        <p>Unofficial fan project, not affiliated with or endorsed by Electronic Arts, Westwood Studios, the Herbert estate or any Dune licensee. Dune and SimCity are trademarks of their respective owners.</p>
    </div></footer>
<script>
document.querySelectorAll('[data-copy]').forEach(function (button) {
    button.addEventListener('click', function () {
        navigator.clipboard.writeText(button.previousElementSibling.textContent).then(function () {
            button.textContent = 'Copied';
        });
    });
});
</script>
</body>
</html>
'''
    return render_page(head + main + '\n' + tail, PAGE.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--source', type=Path, help="the game repository's docs/ai-models.md, copied here first")
    parser.add_argument('--check', action='store_true', help='fail if the guide or its page is stale')
    args = parser.parse_args()
    if args.source and (not GUIDE.exists() or args.source.read_bytes() != GUIDE.read_bytes()):
        if args.check:
            raise SystemExit(f'{GUIDE.name} differs from {args.source}; run without --check')
        shutil.copyfile(args.source, GUIDE)
    page = render_page_source(GUIDE.read_text())
    if not PAGE.exists() or PAGE.read_text() != page:
        if args.check:
            raise SystemExit(f'{PAGE.name} is stale; run python3 scripts/build-ai-models.py')
        PAGE.write_text(page)


if __name__ == '__main__':
    main()
