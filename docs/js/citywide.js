/* Citywide: the whole payroll at once. */

(function () {
  'use strict';
  var f = PG.fmt;

  function tiles(hostId, list) {
    var dl = document.getElementById(hostId);
    dl.innerHTML = '';
    list.forEach(function (t) {
      var w = PG.el('div', { class: 'stat' });
      w.appendChild(PG.el('dt', { text: t.label }));
      var dd = PG.el('dd', { text: String(t.value) });
      if (t.cls) dd.classList.add(t.cls);
      w.appendChild(dd);
      if (t.note) w.appendChild(PG.el('dd', { class: 'note', text: t.note }));
      dl.appendChild(w);
    });
  }

  Promise.all([
    PG.load('citywide.json'),
    PG.load('hourly-titles.json'),
    PG.load('headcount.json')
  ]).then(function (r) {
    var d = r[0], hourlyTitles = r[1], headcount = r[2];
    var m = d.meta, wages = d.wages;
    var last = wages[wages.length - 1], first = wages[0];

    // ---- Pay -----------------------------------------------------
    tiles('cw-stats', [
      { label: 'Median salary, FY' + m.latest_year, value: f.dollars(last.median_salary),
        note: f.num(d.headline.headcount) + ' salaried' },
      { label: 'Real change since FY' + m.index_year,
        value: f.delta(last.real_median / first.real_median - 1),
        cls: last.real_median >= first.real_median ? 'up' : 'down',
        note: 'after NY inflation' },
      { label: 'NY prices, same period', value: f.delta(d.headline.cpi_growth),
        note: 'CPI-U, NY area' },
      { label: 'NY rent, same period', value: f.delta(d.headline.rent_growth),
        cls: 'down', note: 'rent of primary residence' }
    ]);

    PGCharts.lineChart('#cw-index', wages, {
      series: [
        { key: 'wage_index', label: 'City median pay' },
        { key: 'rent_index', label: 'NY rent (BLS)', color: 'var(--series-2)' },
        { key: 'cpi_index', label: 'NY prices', dashed: true, color: 'var(--ink-faint)' }
      ],
      xFormat: function (v) { return "'" + String(v).slice(2); },
      ariaLabel: 'Pay, rent and prices indexed to 100 in FY' + m.index_year
    });
    // Each index starts at 100, so its value less 100 is the percent change.
    var moved = function (v) {
      return (v >= 100 ? 'up ' : 'down ') + Math.abs(Math.round(v - 100)) + '%';
    };
    document.getElementById('cw-index-cap').innerHTML =
      'Since FY' + m.index_year + ', median pay is <strong>' + moved(last.wage_index) +
      '</strong>, rent ' + moved(last.rent_index) + ' and prices ' +
      moved(last.cpi_index) + '.';

    var zori = wages.filter(function (x) { return x.zori != null; })
      .map(function (x) {
        return Object.assign({}, x, { monthly_pay: x.median_salary / 12 });
      });
    if (zori.length) {
      PGCharts.lineChart('#cw-rent', zori, {
        series: [
          { key: 'monthly_pay', label: 'Median monthly pay, gross' },
          { key: 'zori', label: 'Typical NYC asking rent', color: 'var(--series-2)' }
        ],
        yFormat: function (v) { return '$' + f.num(v); },
        xFormat: function (v) { return "'" + String(v).slice(2); },
        ariaLabel: 'Monthly pay against asking rent'
      });
      var z0 = zori[0], z1 = zori[zori.length - 1];
      document.getElementById('cw-rent-cap').innerHTML =
        'Since FY' + z0.fiscal_year + ', asking rent is <strong>' +
        (z1.zori >= z0.zori ? 'up ' : 'down ') + f.pct(Math.abs(z1.zori / z0.zori - 1)) +
        '</strong>, to ' + f.dollars(z1.zori) + ' a month.';
    }

    // ---- Hourly ---------------------------------------------------
    var h = d.hourly, hl = h[h.length - 1], hf = h[0];
    tiles('h-stats', [
      { label: 'On the hourly roster', value: f.num(hl.n_roster), note: 'FY' + hl.fiscal_year },
      { label: '$1.00 placeholder rate', value: f.pct(hl.n_placeholder / hl.n_roster, 0),
        note: 'mostly election workers' },
      { label: 'Median hourly rate', value: f.rate(hl.median_rate), note: 'excluding placeholders' },
      { label: 'Worked 1,000+ hours', value: f.pct(hl.pct_substantial, 1),
        note: f.num(hl.n_substantial) + ' people' }
    ]);

    PGCharts.lineChart('#h-chart', h, {
      series: [
        { key: 'median_rate', label: 'Median rate, nominal' },
        { key: 'real_median_rate', label: 'In FY' + m.base_year + ' money', color: 'var(--series-2)' },
        { key: 'p90', label: '90th percentile', dashed: true, color: 'var(--ink-faint)' }
      ],
      yFormat: function (v) { return '$' + v.toFixed(0); },
      xFormat: function (v) { return "'" + String(v).slice(2); },
      yZero: true, ariaLabel: 'Hourly rates, nominal and inflation adjusted'
    });
    document.getElementById('h-cap').innerHTML =
      'After inflation, the median hourly rate is <strong>' +
      (hl.real_median_rate >= hf.real_median_rate ? 'up ' : 'down ') +
      f.pct(Math.abs(hl.real_median_rate / hf.real_median_rate - 1)) +
      '</strong> since FY' + hf.fiscal_year + ', at ' + f.rate(hl.median_rate) + '.';

    PGTable.render('#h-table', {
      rows: hourlyTitles, sortKey: 'n', sortDir: 'desc', limit: 20,
      searchPlaceholder: 'Search hourly titles…',
      csv: 'downloads/hourly_and_daily_by_title.csv',
      columns: [
        { key: 'title', label: 'Title', name: true },
        { key: 'pay_basis', label: 'Basis' },
        { key: 'n', label: 'People', num: true, render: function (v) { return f.num(v); } },
        { key: 'median_rate', label: 'Rate', num: true, render: function (v) { return f.rate(v); } },
        { key: 'median_hours', label: 'Hours', num: true, render: function (v) { return f.num(v); } },
        { key: 'median_gross', label: 'Gross', num: true, render: function (v) { return f.dollars(v); } }
      ]
    });

    // ---- Headcount -------------------------------------------------
    var byYear = {};
    headcount.forEach(function (x) {
      var y = byYear[x.fiscal_year] || (byYear[x.fiscal_year] =
        { fiscal_year: x.fiscal_year, n: 0, n_salaried: 0, n_hourly: 0, n_daily: 0 });
      y.n += x.n; y.n_salaried += x.n_salaried;
      y.n_hourly += x.n_hourly; y.n_daily += x.n_daily;
    });
    var years = Object.keys(byYear).map(function (k) { return byYear[k]; })
      .sort(function (a, b) { return a.fiscal_year - b.fiscal_year; });

    PGCharts.lineChart('#w-head', years, {
      series: [
        { key: 'n', label: 'All active' },
        { key: 'n_salaried', label: 'Salaried', color: 'var(--series-1)' },
        { key: 'n_hourly', label: 'Hourly', color: 'var(--series-2)' },
        { key: 'n_daily', label: 'Day rate', color: 'var(--series-4)' }
      ],
      yFormat: function (v) { return Math.round(v / 1000) + 'k'; },
      xFormat: function (v) { return "'" + String(v).slice(2); },
      yZero: true, ariaLabel: 'Headcount by pay basis'
    });
    var y0 = years[0], y1 = years[years.length - 1];
    document.getElementById('w-head-cap').innerHTML =
      'Headcount went from ' + f.num(y0.n) + ' in FY' + y0.fiscal_year +
      ' to <strong>' + f.num(y1.n) + '</strong> in FY' + y1.fiscal_year + '.';
  }).catch(function (e) { PG.fail(document.getElementById('cw-stats'), e); })
    .then(function () {
      document.getElementById('main').classList.remove('is-loading');

      // The sections were hidden when the browser looked for the anchor, so
      // land on it now that they show.
      var target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) target.scrollIntoView();
    });
})();
