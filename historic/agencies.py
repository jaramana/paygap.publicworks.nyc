"""Link Civil List agencies (DPT codes) to City Payroll agencies.

Agencies are matched by DPT code, never by the printed name. The CY2003 to
CY2005 PDFs print the wrong name for some codes, such as HEALTH & HOSPITAL
CORP for ACS, and several agencies were renumbered in CY2006.

Each DPT gets:
  in_scope        yes if the agency is one the City payroll covers. Rows from
                  agencies out of scope (Transit, Bridge and Tunnel, Off-Track
                  Betting, CUNY senior colleges) are left out of every figure.
  payroll_agency  the agency's name in the FY2015 payroll, which lines up with
                  CY2014. Blank where no single agency page fits.
  agency_slug     the page that name publishes to, if it is published.

historic/agency_overrides.csv decides scope and renumbered or misprinted
codes. The rest match on name, with CY2014 rates as a tiebreak.

Inputs:
  data-raw/civil-list/civil-list-CY2003-CY2014.csv.gz  (parse_civil_list.py)
  data-raw/payroll_FY2014.csv.gz to payroll_FY2025.csv.gz  (run.R)
  historic/agency_overrides.csv
  docs/data/agencies/
Output: historic/agencies.csv

Run from the repository root:
    python3 historic/agencies.py
"""

import collections
import csv
import difflib
import gzip
import os
import re

CIVIL_LIST = 'data-raw/civil-list/civil-list-CY2003-CY2014.csv.gz'
PAYROLL = 'data-raw/payroll_FY{}.csv.gz'
PAYROLL_YEARS = range(2014, 2026)
ALIGNED_FY = 2015
OVERRIDES = 'historic/agency_overrides.csv'
PAGES = 'docs/data/agencies'
OUT = 'historic/agencies.csv'

MIN_NAME_SCORE = 0.75

# Spellings that differ between the two sources, applied to both before
# comparing names.
WORDS = [
    (r'\bDEPT\b\.?', 'DEPARTMENT'), (r'\bDEPARTMENT OF\b', 'DEPARTMENT'),
    (r'&', ' AND '), (r'\bSVCS?\b|\bSRVS\b|\bSERV\b', 'SERVICES'),
    (r'\bADMIN\b|\bADMINISTR\w*', 'ADMINISTRATION'), (r'\bDVLPMNT\b|\bDEV\b', 'DEVELOPMENT'),
    (r'\bCOMM\b', 'COMMISSION'), (r'\bINFO\b', 'INFORMATION'), (r'\bBD\b', 'BOARD'),
    (r'\bQNS\b', 'QUEENS'), (r'\bOFF\b', 'OFFICE'), (r'\bSYS\b', 'SYSTEM'),
    (r'\bCOU\w*\b|\bCO\b', 'COUNTY'), (r'\bRICHMOND\b', 'STATEN ISLAND'),
    (r'\bNEW YORK\b', 'MANHATTAN'), (r'\bN\.?Y\.?C\.?\b|\bNYC\b', ''),
    (r'\bTHE\b|\bFOR\b|\bOF\b|\bAND\b', ''), (r'\bNO\.?\s*|#', ''),
]


def slugify(x):
    """Same steps as slugify() in R/04_export.R."""
    s = x.lower().replace('&', ' and ')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def simplify(name):
    s = name.upper()
    for pat, rep in WORDS:
        s = re.sub(pat, rep, s)
    s = re.sub(r'[^A-Z0-9 ]+', ' ', s)
    return ' '.join(sorted(s.split()))


def community_board(name):
    """COMMUNITY BOARD NO.10-BRON and BRONX COMMUNITY BOARD #10 to (10, BRONX)."""
    m = re.search(r'COMMUNITY (?:BOARD|BD)\s*(?:N[O0]\.?|#)?\s*(\d+)', name)
    if not m:
        return None
    for boro, key in (('MANH', 'MANHATTAN'), ('BRON', 'BRONX'), ('BROO', 'BROOKLYN'),
                      ('QUEE', 'QUEENS'), ('RICH', 'STATEN ISLAND'), ('STATEN', 'STATEN ISLAND')):
        if boro in name:
            return int(m.group(1)), key
    return None


def read_payroll():
    years = collections.defaultdict(set)
    rates = collections.defaultdict(collections.Counter)
    for fy in PAYROLL_YEARS:
        with gzip.open(PAYROLL.format(fy), 'rt') as fh:
            for r in csv.DictReader(fh):
                a = re.sub(r'\s+', ' ', r['agency_name'].strip().upper())
                years[a].add(fy)
                if fy == ALIGNED_FY:
                    try:
                        rates[a][round(float(r['base_salary']), 2)] += 1
                    except ValueError:
                        pass
    return years, rates


def read_civil_list():
    names = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    years = collections.defaultdict(set)
    salaried = collections.Counter()
    rates = collections.defaultdict(collections.Counter)
    with gzip.open(CIVIL_LIST, 'rt') as fh:
        for r in csv.DictReader(fh):
            d = int(r['dpt'])
            names[d][int(r['calendar_year'])][r['agency_name']] += 1
            years[d].add(int(r['calendar_year']))
            if r['pay_basis'] == 'per Annum':
                salaried[d] += 1
            if r['calendar_year'] == '2014':
                rates[d][round(float(r['salary_rate']), 2)] += 1
    return names, years, salaried, rates


def overlap(a, b):
    n = sum(a.values())
    return sum(min(k, b[r]) for r, k in a.items()) / n if n else 0


def match(cl_name, cl_rates, candidates, pay_rates):
    """Best payroll agency by name, rates breaking near ties."""
    board = community_board(cl_name)
    if board:
        hits = [p for p in candidates if community_board(p) == board]
        return (hits[0], 1.0, 'board') if len(hits) == 1 else ('', 0, '')
    s = simplify(cl_name)
    scored = []
    for p in candidates:
        t = simplify(p)
        name = max(difflib.SequenceMatcher(None, s, t).ratio(),
                   difflib.SequenceMatcher(None, s, t[:len(s)]).ratio())
        scored.append((name + 0.25 * overlap(cl_rates, pay_rates[p]), name, p))
    scored.sort(reverse=True)
    _, name, best = scored[0]
    return (best, name, 'name') if name >= MIN_NAME_SCORE else ('', name, '')


def main():
    pay_years, pay_rates = read_payroll()
    names, cl_years, salaried, cl_rates = read_civil_list()
    with open(OVERRIDES, newline='') as fh:
        overrides = {int(r['dpt']): r for r in csv.DictReader(fh)}
    pages = {f[:-5] for f in os.listdir(PAGES) if f.endswith('.json')}

    # Prefer names in the aligned year, then any name the payroll has used.
    aligned = [a for a, y in pay_years.items() if ALIGNED_FY in y]
    later = [a for a in pay_years if a not in aligned]

    out = []
    for d in sorted(names):
        last = max(cl_years[d])
        cl_name = names[d][last].most_common(1)[0][0]
        if d in overrides:
            o = overrides[d]
            agency, in_scope, method, note = o['payroll_agency'], o['in_scope'], 'override', o['note']
            if agency and agency not in pay_years:
                raise SystemExit(f'override for DPT {d} names an agency not in the payroll: {agency}')
        else:
            agency, score, method = match(cl_name, cl_rates[d], aligned, pay_rates)
            if not agency:
                agency, score, method = match(cl_name, cl_rates[d], later, pay_rates)
            in_scope, note = 'yes', '' if agency else 'no payroll agency matched by name'
        slug = slugify(agency) if agency else ''
        out.append([d, cl_name, f'{min(cl_years[d])}-{last}', salaried[d], in_scope, agency,
                     slug if slug in pages else '', method, note])

    with open(OUT, 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n')
        w.writerow(['dpt', 'civil_list_name', 'years', 'salaried_rows_cy2003_2014', 'in_scope',
                    'payroll_agency', 'agency_slug', 'method', 'note'])
        w.writerows(out)

    total = sum(r[3] for r in out)
    for label, keep in (('in scope', lambda r: r[4] == 'yes'),
                        ('  with an agency page', lambda r: r[4] == 'yes' and r[6]),
                        ('  no payroll agency', lambda r: r[4] == 'yes' and not r[5]),
                        ('out of scope', lambda r: r[4] == 'no')):
        rows = [r for r in out if keep(r)]
        n = sum(r[3] for r in rows)
        print(f'{label:24} {len(rows):>4} DPTs {n:>10,} salaried rows ({n / total:.1%})')
    print(f'wrote {OUT}')


if __name__ == '__main__':
    main()
