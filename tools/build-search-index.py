#!/usr/bin/env python3
"""Rebuild the text the /materials/assistant page searches.

Every lecture PDF under assets/materials/*/pdf is text-based (the files are
built from markdown), so no OCR is needed: pdftotext gives the page text, the
page number is the index, and the PDF is opened at that page.

Run it from the repo root whenever a lecture file is added:

    python3 tools/build-search-index.py

It writes assets/materials/search-index.json. The Day 1 OSCE cards are indexed
separately (build-assistant-index.py) because they are question-and-answer, not
prose, and they should stay the richest results.
"""
import glob
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'materials', 'search-index.json')

# running heads and footers repeat on every page and would match everything
NOISE = re.compile(
    r'(?i)^(team nexamed|nexamed · foundation|n e x a m e d|anatomy · lecture|'
    r'histology · lecture|embryology · lecture|\d+ / \d+$|page \d+ of \d+$)')

SUBJECTS = {
    'anatomy': 'Anatomy',
    'embryology': 'Embryology',
    'histology': 'Histology',
    'biochem': 'Biochemistry',
    'tropical-medicine': 'Tropical Medicine',
}


def clean_page(text):
    lines = []
    for line in text.splitlines():
        line = re.sub(r'\s+', ' ', line).strip()
        if not line:
            continue
        if NOISE.match(line):
            continue
        lines.append(line)
    return ' '.join(lines)


def title_of(pdf, first_page):
    """The file's own title: the biggest line on its cover, else the filename."""
    lines = [l for l in first_page.splitlines() if l.strip()]
    for line in lines[:6]:
        candidate = re.sub(r'\s+', ' ', line).strip()
        if 3 < len(candidate) < 60 and not candidate.isupper():
            return candidate
    return os.path.basename(pdf)[:-4].replace('-', ' ')


def main():
    pdfs = sorted(glob.glob(os.path.join(ROOT, 'assets', 'materials', '*', 'pdf', '*.pdf')))
    if not pdfs:
        sys.exit('no PDFs found under assets/materials')
    docs = []
    for pdf in pdfs:
        rel = os.path.relpath(pdf, ROOT).replace(os.sep, '/')
        subject_key = rel.split('/')[2]
        raw = subprocess.run(['pdftotext', '-layout', pdf, '-'],
                             capture_output=True, text=True).stdout
        raw_pages = raw.split('\f')
        pages = [clean_page(p) for p in raw_pages]
        if pages and len(pages[-1]) < 40:
            pages = pages[:-1]
        title = title_of(pdf, raw_pages[0] if raw_pages else '')
        keep = [p for p in pages if len(p) >= 40]
        if not keep:
            continue
        docs.append({
            't': title,
            's': SUBJECTS.get(subject_key, subject_key.title()),
            'u': '/' + rel,
            'p': pages,
        })

    out = {'docs': docs}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    size = os.path.getsize(OUT)
    pages = sum(len(d['p']) for d in docs)
    print('documents: %d | pages: %d | bytes: %d (%.0f KB)' % (len(docs), pages, size, size / 1024))


if __name__ == '__main__':
    main()
