/* Landing page: the search box, then three cards that race pay against
   prices.

   Each card shows two numbers over the same years: how much typical base
   salary rose, and how much New York prices rose. The bars share one scale
   across all three cards. The section header says once what every card
   shares (years, base salary, which titles), so no card has to.

   Values, names and slugs come from the data at runtime, so a rename
   upstream cannot leave a stale claim on the page. Titles count only if
   they have LARGE_N or more people and were reported since the first year,
   so every card covers the same span. */

(function () {
  'use strict';
  var f = PG.fmt;
  var LARGE_N = 1000;

  PGSearch.mount('#home-search', { autofocus: true, scope: PG.param('scope') || 'title' });

  var top = function (rows, key, dir) {
    return rows.filter(function (r) {
      var v = r[key];
      return v !== null && v !== undefined && !isNaN(v);
    }).sort(function (a, b) { return dir === 'asc' ? a[key] - b[key] : b[key] - a[key]; })[0];
  };
  var signed = function (v) { return (v >= 0 ? '+' : '−') + f.pct(Math.abs(v), 0); };
  var title = function (s) { return s.charAt(0) + s.slice(1).toLowerCase(); };

  Promise.all([
    PG.load('citywide.json'),
    PG.load('rank/real-change-title.json'),
    PG.load('rank/overtime-title.json')
  ]).then(function (r) {
    var cw = r[0], meta = cw.meta, h = cw.headline;
    var prices = h.cpi_growth;
    var from = meta.index_year, to = meta.latest_year;

    var large = r[1].filter(function (x) { return x.n >= LARGE_N && x.first_year === from; });
    var gain = top(large, 'real_change', 'desc');
    var loss = top(large, 'real_change', 'asc');

    var CARDS = [
      { label: 'All city workers', href: 'citywide.html', pay: h.wage_growth,
        says: h.wage_growth >= prices ? 'Salary beat prices.' : 'Salary fell behind prices.' },
      loss && { label: title(loss.name), href: PG.page('title', loss.slug), pay: loss.nominal_change,
        says: loss.real_change < 0 ? 'Salary fell behind prices.' : 'Salary just kept up.' },
      gain && { label: title(gain.name), href: PG.page('title', gain.slug), pay: gain.nominal_change,
        says: 'Salary beat prices.' }
    ].filter(Boolean);

    var max = Math.max.apply(null, CARDS.map(function (c) { return Math.max(c.pay, prices); }));
    var bar = function (v) { return Math.max(2, v / max * 100).toFixed(1) + '%'; };
    var row = function (cls, name, v) {
      return '<span class="race-row ' + cls + '">' +
        '<span class="race-name">' + name + '</span>' +
        '<span class="race-num">' + signed(v) + '</span>' +
        '<span class="race-bar" aria-hidden="true"><span style="width:' + bar(v) + '"></span></span>' +
      '</span>';
    };

    var ul = document.getElementById('race');
    CARDS.forEach(function (c) {
      var li = document.createElement('li');
      li.innerHTML =
        '<a class="race" href="' + c.href + '">' +
          '<span class="big-label">' + c.label + '</span>' +
          row('is-pay', 'Salary', c.pay) +
          row('is-prices', 'Prices', prices) +
          '<span class="race-says">' + c.says + '</span>' +
        '</a>';
      ul.appendChild(li);
    });

    document.getElementById('race-h').textContent = 'Pay against prices, ' + from + ' to ' + to;
    document.getElementById('race-sub').textContent =
      'Typical base salary, before overtime, against New York prices. City payroll data starts in fiscal year ' +
      from + '. The two titles had the biggest gain and the biggest drop among titles with ' +
      f.num(LARGE_N) + ' or more people.';

    // The cards as they were before 26 November, for side-by-side review.
    var otBig = top(r[2].filter(function (x) { return x.n >= LARGE_N; }), 'ot_share_of_pay', 'desc');
    var since = 'FY' + from;
    var BEFORE = [
      { label: 'Citywide', href: 'citywide.html', value: '+' + f.pct(h.wage_growth, 0),
        says: 'typical city pay since ' + since + '. New York rent rose ' + f.pct(h.rent_growth, 0) + '.' },
      otBig && { label: otBig.name, href: PG.page('title', otBig.slug), value: f.pct(otBig.ot_share_of_pay, 0),
        says: 'of pay to ' + f.num(otBig.n) + ' people in this title was overtime, the most of any large title.' },
      loss && { label: loss.name, href: PG.page('title', loss.slug),
        value: signed(loss.real_change),
        says: 'buying power since ' + since + ' for ' + f.num(loss.n) + ' people, the steepest drop of any large title.' }
    ].filter(Boolean);
    var old = document.getElementById('bigs3');
    if (old) BEFORE.forEach(function (it) {
      var li = document.createElement('li');
      li.innerHTML =
        '<a class="big-item" href="' + it.href + '">' +
          '<span class="big-label">' + it.label + '</span>' +
          '<span class="big-value"><span>' + it.value + '</span></span>' +
          '<span class="big-says">' + it.says + '</span>' +
        '</a>';
      old.appendChild(li);
    });
  }).catch(function (e) { PG.fail(document.getElementById('race'), e); });
})();
