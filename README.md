# City Payroll

[City Payroll](https://paygap.publicworks.nyc), called The Pay Gap until
November 2026, is an independent
[publicworks.nyc](https://publicworks.nyc) site for
exploring what New York City pays its employees. It covers fiscal years 2014–2025.
Titles and Agencies list every civil service title and agency, sortable by each
measure, and open to one page each, where every measure shows its history chart
and where it sits among the rest. Compare puts up to six side by side. Citywide
tracks pay against New York prices and rent.

## Data sources

| Source | Used for |
| --- | --- |
| [Citywide Payroll Data](https://data.cityofnewyork.us/d/k397-673e), `k397-673e` | Pay, titles, agencies and employment records |
| [BLS New York area CPI-U](https://www.bls.gov/cpi/), `CUURS12ASA0` | Inflation-adjusted pay |
| [BLS New York area rent index](https://www.bls.gov/cpi/), `CUURS12ASEHA` | Rent growth |
| [Zillow Observed Rent Index](https://www.zillow.com/research/data/) | Rent in dollars for the New York metro area |

## Method and limits

In FY2025, the median base salary was $91,938. Nominal pay rose 37.8% from FY2014,
while New York area inflation rose 31.5% and rent rose 38.8%. These comparisons
use fiscal-year averages; FY2025 runs from July 2024 through June 2025.

- Groups with fewer than 30 employees have their statistics suppressed. The
  downloads retain those rows with a `suppressed` flag.
- Hourly pay excludes rates below $5 and above $500, which include bookkeeping
  artifacts. Agency tenure is not total public-service tenure. `CEASED` records a
  departure, not its cause.

The [Data page](https://paygap.publicworks.nyc/data.html) lists the downloads,
sources and process.

## Corrections to earlier figures

The current analysis replaces a 2020 script whose errors changed published
results:

1. The pay-gap denominator was `male + female` instead of `male`, roughly halving
   reported gaps. The FY2021 citywide figure of 1.1% should have been about 2.2%.
2. Summary tables reused data from the preceding loop, so some year labels did not
   match their contents.
3. The uncommon-names chart calculated the gender gap and overwrote the gender-gap
   file. No valid uncommon-names chart was published.
4. Inflation used a national index and one November reading instead of New York
   area fiscal-year averages.
5. Downloads formatted numbers as currency and percentage strings, making them
   difficult to analyze.
6. A 200-employee filter applied to charts but not to the main download, despite
   the site's description.

The rewrite also moved from New York State to national SSA name records and added
medians alongside means. These are method changes, not corrections to the six
errors above.

The site no longer shows the gender gap or the uncommon first names analysis.
Items 1 and 3 describe figures it published before November 2026. The R pipeline
still computes both, and their files remain in `docs/data/` and `docs/downloads/`
until the pipeline is changed.

## Updates

The R pipeline builds the site data and public CSV files. The site has no
scheduled rebuild, so check the fiscal year on a figure before using it.

```sh
Rscript run.R
```

The first run downloads about 12 years of payroll data and takes about 20
minutes. Later runs download only the most recent fiscal year. `R/00_config.R`
holds each threshold, the inflation base year and the suppression floor; change a
value there and run the pipeline again. The five scripts in `R/` run in order from
`run.R`.

The pages read JSON from `docs/data/`. One file per title or agency sits in
`docs/data/titles/` and `docs/data/agencies/`. The ranking files in
`docs/data/rank/` hold one measure for every title or agency. They feed the sorted
lists, Compare, and the histogram on each measure row. Compare keeps its picks in
the browser's local storage, so they follow the reader between pages. The salary
box on a title or agency page places a typed salary against that group's published
cut points in the browser. Nothing is sent anywhere.

To preview the site, which is all of `docs/` with no build step:

```sh
python3 -m http.server 8786 --directory docs
```

Open http://localhost:8786.

## Tools

Data pipeline: R joins payroll records, adjusts dollar amounts and aggregates
results, using `data.table`, `dplyr`, `tidyr` and `jsonlite`. Website: static
HTML, CSS and JavaScript, served from GitHub Pages. Claude was used in
development.

## License and reuse

Code is [BSD 3-Clause licensed](LICENSE). Compiled data can be reused with
attribution; the City, BLS and Zillow data retain their own terms. Carry the
fiscal year when republishing a figure.
