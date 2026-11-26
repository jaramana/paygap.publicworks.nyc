"""Parse DCAS Civil List text into one clean CSV.

Input: data-raw/civil-list/text/civil-list-CY<year>[-partN].txt, made by
extract_text.swift from the PDFs on the Department of Records portal.
Output: data-raw/civil-list/civil-list-CY2003-CY2014.csv.gz

One row per person, title and agency, as the PDF lists them. Names are
dropped; the site reports by title and agency only. Agency names are
truncated to 26 characters in the source, as printed.

pay_basis uses the payroll's own values (per Annum, per Hour, per Day,
Prorated Annual), decoded from the pay class in historic/pay_classes.csv.

Run from the repository root:
    python3 historic/parse_civil_list.py
"""

import collections
import csv
import gzip
import os
import re
import sys

TEXT = 'data-raw/civil-list/text'
OUT = 'data-raw/civil-list/civil-list-CY2003-CY2014.csv.gz'
SOURCE = 'DCAS Civil List (PDF), NYC Department of Records Government Publications Portal'
PAY_CLASSES = 'historic/pay_classes.csv'

# DPT, then name and agency run together, then title code, pay class, rate.
# A few rows lack a title code (bridge and tunnel staff) or a pay class
# (Off-Track Betting), and some rates print without a leading zero.
ROW = re.compile(r'^(\d{1,3}) (.+?)(?: ([0-9][0-9A-Z]{4}|[A-Z][0-9]{4}))?(?: ([A-Z0-9]{1,2}))? \$\s*([\d,]*\.\d\d)$')

# Older files start each page's first row with a carriage-control "0 ".
CONTROL = re.compile(r'^[01] (?=\d{1,3} )')

FILE = re.compile(r'civil-list-CY(\d{4})(?:-part(\d))?\.txt$')


def rows(path):
    with open(path, encoding='utf-8') as fh:
        text = fh.read().replace('\f', '\n')
    n_bad = 0
    for line in text.split('\n'):
        line = CONTROL.sub('', line.strip())
        if not line or line.startswith(('DPT', '---', '1 DPT')):
            continue
        m = ROW.match(line)
        if m:
            yield m.groups()
        else:
            n_bad += 1
            if n_bad <= 2:
                print(f'  unparsed: {line[:100]!r}', file=sys.stderr)
    if n_bad:
        print(f'  {os.path.basename(path)}: {n_bad} lines unparsed', file=sys.stderr)


def agency_suffixes(recs):
    """Each DPT prints one agency name per file. Find it as the longest
    word suffix that nine in ten of that DPT's rows share."""
    by_dpt = collections.defaultdict(list)
    for dpt, name_agency, *_ in recs:
        by_dpt[dpt].append(name_agency.split(' '))
    out = {}
    for dpt, words in by_dpt.items():
        sample = words[:400]
        best = ''
        for k in range(1, 8):
            tails = collections.Counter(' '.join(w[-k:]) for w in sample if len(w) > k)
            if not tails:
                break
            tail, n = tails.most_common(1)[0]
            if n / len(sample) >= 0.9:
                best = tail
            else:
                break
        out[dpt] = best
    return out


def load_pay_classes():
    with open(PAY_CLASSES, newline='') as fh:
        return {r['pay_class']: (r['pay_basis'], float(r['per_day_from']) if r['per_day_from'] else None)
                for r in csv.DictReader(fh)}


def pay_basis(classes, pc, rate):
    """CUNY classes M, N and P mix hourly and daily rates, so the rate decides."""
    basis, per_day_from = classes.get(pc, ('unknown', None))
    if per_day_from is not None and rate >= per_day_from:
        return 'per Day'
    return basis


def main():
    classes = load_pay_classes()
    files = sorted(f for f in os.listdir(TEXT) if FILE.search(f))
    with gzip.open(OUT, 'wt', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['calendar_year', 'dpt', 'agency_name', 'title_code', 'pay_class',
                    'salary_rate', 'pay_basis', 'source_file', 'source'])
        for f in files:
            year = FILE.search(f).group(1)
            recs = list(rows(os.path.join(TEXT, f)))
            agencies = agency_suffixes(recs)
            for dpt, _name_agency, ttl, pc, rate in recs:
                rate = rate.replace(',', '')
                w.writerow([year, dpt, agencies.get(dpt, ''), ttl or '', pc or '', rate,
                            pay_basis(classes, pc or '', float(rate)),
                            f.replace('.txt', '.pdf'), SOURCE])
            print(f'{f}: {len(recs):,} rows, {len(agencies)} agencies')
    print(f'wrote {OUT}')


if __name__ == '__main__':
    main()
