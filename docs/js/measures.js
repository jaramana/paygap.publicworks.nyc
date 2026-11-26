/* Measures: one list shared by Look up, Compare and the home page.
   ------------------------------------------------------------------
   Each entry names a measure with a single term, in the order Look up
   shows them. `id` matches data/metrics.json and the ranking
   files in data/rank/. `sort` is the field Compare ranks by, chosen so
   the ranking reads the same number Look up puts in its headline. */

(function () {
  'use strict';
  var f = PG.fmt;

  var k = function (v) { return '$' + Math.round(v / 1000) + 'k'; };
  var per100 = function (v) {
    var d = Math.round(v * 100);
    return d < 1 ? 'Under $1 of every $100' : '$' + d + ' of every $100';
  };
  var change = function (v) {
    return v >= 0.005 ? 'Up ' + f.pct(v) : v <= -0.005 ? 'Down ' + f.pct(-v) : 'Flat';
  };

  var LIST = [
    { id: 'pay', q: 'Pay', sort: 'median_salary',
      big: k, note: 'typical pay' },
    { id: 'real-change', q: 'Real pay', sort: 'real_change',
      big: change, note: 'in buying power since the first reported year, after New York inflation' },
    { id: 'overtime', q: 'Overtime', sort: 'ot_share_of_pay',
      big: per100, note: 'paid was overtime' },
    { id: 'compression', q: 'Experience', sort: 'experience_premium',
      big: function (v) { return (v >= 0 ? '+' : '−') + k(Math.abs(v)); },
      note: 'more a year for staff with 10+ years than for new hires',
      blurb: 'Typical pay for staff with 10+ years at the agency, minus typical pay for new hires.' },
    { id: 'tenure', q: 'Tenure', sort: 'median_tenure',
      big: function (v) { return v.toFixed(1) + ' years'; }, note: 'typical time at the agency' },
    { id: 'churn', q: 'Turnover', sort: 'separation_rate',
      big: function (v) { return Math.round(v * 100) + ' of 100'; }, note: 'records marked ceased' }
  ];

  var byId = {};
  LIST.forEach(function (m, i) { m.order = i; byId[m.id] = m; });

  window.PGMeasures = {
    list: LIST,
    get: function (id) { return byId[id]; },
    k: k, per100: per100, change: change
  };
})();
