/* Landing page: the search box, then a few big numbers worth opening.

   Each number links to the page that produced it. Values, names and slugs
   come from the data at runtime, so a rename upstream cannot leave a stale
   claim on the page. Title rankings count only groups of MIN_N or more
   people, and pay changes count only titles reported since the first year,
   so every "since" means the same year. */

(function () {
  'use strict';
  var f = PG.fmt, M = PGMeasures;
  var MIN_N = 100, LARGE_N = 1000;

  PGSearch.mount('#home-search', { autofocus: true, scope: PG.param('scope') || 'title' });

  var top = function (rows, key, dir) {
    return rows.filter(function (r) {
      var v = r[key];
      return v !== null && v !== undefined && !isNaN(v);
    }).sort(function (a, b) { return dir === 'asc' ? a[key] - b[key] : b[key] - a[key]; })[0];
  };
  var big = function (n) { return n >= 0 ? '+' : '−'; };

  Promise.all([
    PG.load('citywide.json'),
    PG.load('rank/real-change-title.json'),
    PG.load('rank/overtime-title.json'),
    PG.load('rank/compression-title.json'),
    PG.load('rank/churn-agency.json')
  ]).then(function (r) {
    var cw = r[0], meta = cw.meta, h = cw.headline;
    var sized = function (rows) { return rows.filter(function (x) { return x.n >= MIN_N; }); };
    var since = 'FY' + meta.index_year, now = 'FY' + meta.latest_year;

    var real  = sized(r[1]).filter(function (x) { return x.first_year === meta.index_year; });
    var gain  = top(real, 'real_change', 'desc');
    var loss  = top(real, 'real_change', 'asc');
    var ot    = top(sized(r[2]), 'ot_share_of_pay', 'desc');
    var exp   = top(sized(r[3]), 'experience_premium', 'desc');
    var churn = top(r[4].filter(function (x) { return x.active + x.ceased >= MIN_N; }),
                    'separation_rate', 'desc');

    var ITEMS = [
      { label: 'Citywide', href: 'citywide.html',
        value: M.k(h.median_salary),
        says: 'is typical pay for a salaried city worker in ' + now + '.' },
      gain && { label: gain.name, href: PG.page('title', gain.slug),
        value: big(gain.real_change) + f.pct(Math.abs(gain.real_change), 0),
        says: 'more buying power than in ' + since + ', after New York inflation. No title gained more.' },
      loss && { label: loss.name, href: PG.page('title', loss.slug),
        value: big(loss.real_change) + f.pct(Math.abs(loss.real_change), 0),
        says: 'less buying power than in ' + since + '. No title lost more.' },
      ot && { label: ot.name, href: PG.page('title', ot.slug),
        value: '$' + Math.round(ot.ot_share_of_pay * 100) + ' of $100',
        says: 'paid to this title in ' + now + ' was overtime, the most of any title.' },
      exp && { label: exp.name, href: PG.page('title', exp.slug),
        value: '+' + M.k(exp.experience_premium),
        says: 'a year more for staff with 10+ years than for new hires. No title has a wider gap.' },
      churn && { label: churn.name, href: PG.page('agency', churn.slug),
        value: Math.round(churn.separation_rate * 100) + ' of 100',
        says: 'records at this agency were marked as departures in ' + now + ', the highest of any agency.' }
    ].filter(Boolean);

    // Three numbers about many people: the whole payroll, then the largest
    // titles, where a figure describes thousands of workers.
    var large  = function (rows) { return rows.filter(function (x) { return x.n >= LARGE_N; }); };
    var otBig  = top(large(r[2]), 'ot_share_of_pay', 'desc');
    var lossBig = top(large(r[1]).filter(function (x) { return x.first_year === meta.index_year; }),
                      'real_change', 'asc');
    var THREE = [
      { label: 'Citywide', href: 'citywide.html',
        value: '+' + f.pct(h.wage_growth, 0),
        says: 'typical city pay since ' + since + '. New York rent rose ' + f.pct(h.rent_growth, 0) + '.' },
      otBig && { label: otBig.name, href: PG.page('title', otBig.slug),
        value: f.pct(otBig.ot_share_of_pay, 0),
        says: 'of pay to ' + f.num(otBig.n) + ' people in this title was overtime, the most of any large title.' },
      lossBig && { label: lossBig.name, href: PG.page('title', lossBig.slug),
        value: big(lossBig.real_change) + f.pct(Math.abs(lossBig.real_change), 0),
        says: 'buying power since ' + since + ' for ' + f.num(lossBig.n) + ' people, the steepest drop of any large title.' }
    ].filter(Boolean);

    function fill(id, items) {
      var ul = document.getElementById(id);
      items.forEach(function (it) {
        var li = document.createElement('li');
        li.innerHTML =
          '<a class="big-item" href="' + it.href + '">' +
            '<span class="big-label">' + it.label + '</span>' +
            '<span class="big-value"><span>' + it.value + '</span></span>' +
            '<span class="big-says">' + it.says + '</span>' +
          '</a>';
        ul.appendChild(li);
      });
    }
    fill('bigs', ITEMS);
    fill('bigs3', THREE);
    document.getElementById('bigs').dataset.sub =
      'Titles and agencies with ' + MIN_N + ' or more people. Open one to see the working.';
    document.getElementById('bigs3').dataset.sub =
      'Large titles have ' + f.num(LARGE_N) + ' or more people. Open one to see the working.';
    var sub = document.getElementById('bigs-sub');
    sub.textContent = document.querySelector('.bigs:not([hidden])').dataset.sub;
  }).catch(function (e) { PG.fail(document.getElementById('bigs'), e); });
})();
