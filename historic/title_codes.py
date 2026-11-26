"""Link Civil List title codes to City Payroll titles.

The Civil List gives a five-character title code; the payroll gives a title
name and no code. Each code gets the payroll title it matches, by the first
of four passes that finds one:

  0. alias    A hand-checked spelling in historic/title_aliases.csv, for
              names no rule should guess at (P.O. DA DET GR3).
  1. name    Civil Service's link from code to City Payroll title, an exact
              match on the normalized name (its docs/data/titles.json).
  2. stripped The full catalog name, else the name with its bracketed
              qualifier cut off, such as LIEUTENANT (FIRE) to LIEUTENANT, else
              a truncated name that is the prefix of exactly one title. The title must exist in the same
              agency in the FY2015 payroll.
  3. rate     CY2014 rates against FY2015 base salaries in the same agency.
              Each code's rows vote for the payroll titles that carry the
              same rate; kept when one title wins at least 70% of the vote.

Pass 3 was checked against pass 1. At 70% it agreed on 120 codes and
disagreed on 4, mostly near-synonyms such as INSPECTOR for INSPECTOR
(CONSTRUCTION). Codes not matched by any pass keep a blank slug. Teachers, paras and other
DOE school staff, and CUNY senior college staff, are not in the Civil List,
so their titles have no codes to match.

Inputs:
  data-raw/civil-list/civil-list-CY2003-CY2014.csv.gz  (parse_civil_list.py)
  data-raw/payroll_FY2015.csv.gz                        (run.R)
  ../civilservice.publicworks.nyc/docs/data/titles.json
  ../civilservice.publicworks.nyc/data-raw/titles_catalog.json
  historic/title_aliases.csv
Output: historic/title_codes.csv

Run from the repository root:
    python3 historic/title_codes.py
"""

import collections
import csv
import gzip
import json
import re

CIVIL_LIST = 'data-raw/civil-list/civil-list-CY2003-CY2014.csv.gz'
PAYROLL = 'data-raw/payroll_FY2015.csv.gz'
CS_TITLES = '../civilservice.publicworks.nyc/docs/data/titles.json'
CS_CATALOG = '../civilservice.publicworks.nyc/data-raw/titles_catalog.json'
ALIASES = 'historic/title_aliases.csv'
OUT = 'historic/title_codes.csv'

# Transit Authority, Bridge and Tunnel and Off-Track Betting classes.
OUT_OF_SCOPE = {'01', '02', '03', '04', '0', '00', 'BW', 'WK', 'C', ''}

MIN_VOTE_SHARE = 0.7
MIN_AGENCY_OVERLAP = 0.3
CATALOG_NAME_LENGTH = 30


def normalize_title(x):
    """Same steps as normalize_title() in R/02_prepare.R."""
    x = x.upper().strip()
    x = re.sub(r'^[*]+\s*', '', x)
    x = re.sub(r'\s*-\s*', ' ', x)
    x = re.sub(r'[^A-Z0-9/&. ]+', ' ', x)
    return re.sub(r'\s+', ' ', x).strip()


def slugify(x):
    """Same steps as slugify() in R/04_export.R."""
    s = x.lower().replace('&', ' and ')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def read_payroll():
    by_agency_rate = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    agency_rates = collections.defaultdict(collections.Counter)
    agency_slugs = collections.defaultdict(set)
    names = collections.defaultdict(collections.Counter)
    with gzip.open(PAYROLL, 'rt') as fh:
        for r in csv.DictReader(fh):
            agency = r['agency_name'].strip().upper()
            name = normalize_title(r['title_description'])
            slug = slugify(name)
            names[slug][name] += 1
            agency_slugs[agency].add(slug)
            try:
                rate = round(float(r['base_salary']), 2)
            except ValueError:
                continue
            by_agency_rate[agency][rate][slug] += 1
            agency_rates[agency][rate] += 1
    names = {s: c.most_common(1)[0][0] for s, c in names.items()}
    return by_agency_rate, agency_rates, agency_slugs, names


def read_civil_list():
    rates = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    agency_rates = collections.defaultdict(collections.Counter)
    code_agencies = collections.defaultdict(collections.Counter)
    rows = collections.Counter()
    with gzip.open(CIVIL_LIST, 'rt') as fh:
        for r in csv.DictReader(fh):
            if r['pay_class'] in OUT_OF_SCOPE or not r['title_code']:
                continue
            code, agency = r['title_code'], r['agency_name']
            rows[code] += 1
            code_agencies[code][agency] += 1
            if r['calendar_year'] == '2014':
                rate = round(float(r['salary_rate']), 2)
                rates[agency][code][rate] += 1
                agency_rates[agency][rate] += 1
    return rates, agency_rates, code_agencies, rows


def overlap(a, b):
    return sum(min(n, b[k]) for k, n in a.items())


def map_agencies(cl_agencies, pay_agencies, cl_rates, pay_rates):
    """Civil List names are cut at 26 characters and worded differently, so
    take a name prefix match first, then the agency whose rates overlap most."""
    out = {}
    for a in cl_agencies:
        prefix = [b for b in pay_agencies if b.startswith(a) or a.startswith(b)]
        if len(prefix) == 1:
            out[a] = prefix[0]
            continue
        rc = cl_rates.get(a)
        if not rc:
            continue
        best = max(pay_agencies, key=lambda b: overlap(rc, pay_rates[b]))
        if overlap(rc, pay_rates[best]) / sum(rc.values()) >= MIN_AGENCY_OVERLAP:
            out[a] = best
    return out


def stripped_candidates(name, slugs):
    """Slugs a catalog name can stand for once its qualifier is cut off."""
    name = name.upper().strip()
    full = slugify(normalize_title(name))
    if full in slugs:
        return {full}
    base = normalize_title(name.split('(')[0])
    found = {slugify(base)} & slugs if base else set()
    if not found and len(name) >= CATALOG_NAME_LENGTH:
        prefix = slugify(normalize_title(name))
        found = {s for s in slugs if s.startswith(prefix)}
    return found


def main():
    pay_by_rate, pay_rates, agency_slugs, payroll_names = read_payroll()
    cl_rates, cl_agency_rates, code_agencies, rows = read_civil_list()
    agencies = map_agencies(set(a for c in code_agencies.values() for a in c),
                            list(pay_rates), cl_agency_rates, pay_rates)

    with open(CS_TITLES) as fh:
        cs = json.load(fh)
    by_name = {t['code']: t['paygap']['slug'] for t in cs if t.get('paygap')}
    cs_names = {t['code']: t['title'] for t in cs}
    with open(CS_CATALOG) as fh:
        catalog = {t['title']: t['descr'] for t in json.load(fh)}
    with open(ALIASES, newline='') as fh:
        aliases = {r['title_code']: r['slug'] for r in csv.DictReader(fh)}
    unknown = set(aliases.values()) - set(payroll_names)
    if unknown:
        raise SystemExit(f'alias slugs not in the FY2015 payroll: {sorted(unknown)}')

    votes = collections.defaultdict(collections.Counter)
    voted = collections.Counter()
    for agency, codes in cl_rates.items():
        b = agencies.get(agency)
        if not b:
            continue
        for code, rates in codes.items():
            for rate, n in rates.items():
                voted[code] += n
                pool = pay_by_rate[b][rate]
                total = sum(pool.values())
                for slug, m in pool.items():
                    votes[code][slug] += n * m / total

    out = []
    for code in sorted(rows):
        name = cs_names.get(code) or catalog.get(code) or ''
        slug, method, share = '', '', ''
        if code in aliases:
            slug, method = aliases[code], 'alias'
        elif code in by_name:
            slug, method = by_name[code], 'name'
        else:
            local = set()
            for a in code_agencies[code]:
                local |= agency_slugs.get(agencies.get(a), set())
            found = stripped_candidates(name, local) if name else set()
            if len(found) == 1:
                slug, method = found.pop(), 'stripped'
            elif votes[code]:
                top, w = votes[code].most_common(1)[0]
                if w / voted[code] >= MIN_VOTE_SHARE:
                    slug, method, share = top, 'rate', f'{w / voted[code]:.2f}'
        out.append([code, name.upper(), slug, payroll_names.get(slug, ''), method, share,
                    rows[code], code_agencies[code].most_common(1)[0][0]])

    with open(OUT, 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n')
        w.writerow(['title_code', 'catalog_name', 'slug', 'payroll_title', 'method',
                    'vote_share', 'rows_cy2003_2014', 'main_agency'])
        w.writerows(out)

    by_method = collections.Counter()
    for r in out:
        by_method[r[4] or 'none'] += r[6]
    total = sum(by_method.values())
    print(f'{len(out):,} codes, {total:,} in-scope rows')
    for m, n in by_method.most_common():
        print(f'  {m:9} {n:>9,} rows ({n / total:.0%})')
    print(f'{len(agencies)} of {len(set(a for c in code_agencies.values() for a in c))} agencies mapped')
    print(f'wrote {OUT}')


if __name__ == '__main__':
    main()
