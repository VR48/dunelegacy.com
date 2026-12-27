#!/usr/bin/env python3
"""Compatibility wrapper for the Russian edition; see deploy/build_languages.py for all languages."""
from __future__ import annotations
import argparse
import importlib.util
import json
from pathlib import Path

_spec = importlib.util.spec_from_file_location('build_languages', Path(__file__).with_name('build_languages.py'))
_bl = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_bl)

ASSET_VERSION = _bl.ASSET_VERSION
DEPLOY_DIR = _bl.DEPLOY_DIR
EDITIONS = _bl.EDITIONS
SITE = _bl.SITE
Translator = _bl.Translator
broken = _bl.broken
build_edition = _bl.build_edition
language_address = _bl.language_address
language_page = _bl.language_page

CATALOGUE = DEPLOY_DIR / 'ru.json'


def russian_address(value, pages):
    return language_address(value, pages, 'ru')


def russian_page(source, name, translator, pages):
    return language_page(source, name, translator, pages, 'ru')


def build(website, catalogue):
    return build_edition(website, 'ru', catalogue)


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
