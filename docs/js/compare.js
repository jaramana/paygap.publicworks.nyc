/* Compare: up to six titles or agencies side by side.
   ------------------------------------------------------------------
   One sheet. A column per slot and every measure down the side, in
   labeled groups. Empty slots stay on the sheet as hollow columns, so it
   never changes shape. Every figure comes from the ranking files, the same
   numbers the Titles and Agencies lists sort by. Each figure sits on a
   small histogram of every title or agency, the same one the title and
   agency pages show, so a pick is placed against all of them. The pay
   range row puts every pick on one scale that spans all of them too.

   State lives in the URL (compare.html?titles=a,b or ?agencies=a,b) and
   in the comparison basket the title and agency pages share. */

(function () {
  'use strict';
  var f = PG.fmt, M = PGMeasures;
  var SLOTS = 6;

  // Old ranking links (?metric=…&scope=…) now open the sorted lists.
  if (PG.param('metric')) {
    location.replace(PG.page(PG.param('scope') === 'agency' ? 'agency' : 'title') +
      '?sort=' + encodeURIComponent(PG.param('metric')));
    return;
  }

  var PARAM = { title: 'titles', agency: 'agencies' };
  var TRY = {
    title:  { label: 'police officer, firefighter, sanitation worker and teacher',
              slugs: ['police-officer', 'firefighter', 'sanitation-worker', 'teacher'] },
    agency: { label: 'police, fire, sanitation and correction',
              slugs: ['police-department', 'fire-department', 'department-of-sanitation',
                      'department-of-correction'] }
  };

  var k = M.k;
  var signedK = function (v) { return (v >= 0 ? '+' : '−') + k(Math.abs(v)); };

  // ---- Rows ---------------------------------------------------------

  var GROUPS = [
    { label: 'Pay', rows: [
      { label: 'Typical pay', sub: 'half earn more, half less', file: 'pay', key: 'median_salary',
        fmt: function (v) { return f.dollars(v); } },
      { label: 'Pay range', sub: 'bottom 10% to top 10%', file: 'pay', range: true },
      { label: 'Real pay', sub: 'change in buying power since FY2014', file: 'real-change', key: 'real_change',
        fmt: function (v, r) {
          return f.delta(v, 0) + (r.first_year && r.first_year !== indexYear
            ? '<span class="period">from FY' + r.first_year + '</span>' : '');
        } },
      { label: 'Overtime', sub: 'share of all pay', file: 'overtime', key: 'ot_share_of_pay',
        fmt: function (v) { return f.pct(v, 0); } },
      { label: 'Experience', sub: '10+ years over new hires', file: 'compression', key: 'experience_premium',
        words: ['Bigger raise', 'smallest raise', 'biggest raise'],
        fmt: function (v, r) {
          return signedK(v) + '<span class="period">' + k(r.median_new) + ' → ' + k(r.median_vet) + '</span>';
        } }
    ] },
    { label: 'Staff', rows: [
      { label: 'Tenure', sub: 'typical years at the agency', file: 'tenure', key: 'median_tenure',
        words: ['Longer', 'shortest', 'longest'],
        fmt: function (v) { return v.toFixed(1) + ' yrs'; } },
      { label: 'Turnover', sub: 'records marked as departures', file: 'churn', key: 'separation_rate',
        agencyOnly: true, fmt: function (v) { return f.pct(v, 0); } }
    ] }
  ];

  var indexYear = null;
  var cache = {};
  var scope, picks;
  var fresh = null;            // slug that just arrived, flashed once
  var host = document.getElementById('cmp-wrap');
  var scopeBtns = document.querySelectorAll('.cmp-scope button');
  var search;

  function say(text) { document.getElementById('cmp-status').textContent = text; }

  function groups() {
    return GROUPS.map(function (g) {
      return { label: g.label, rows: g.rows.filter(function (r) { return scope === 'agency' || !r.agencyOnly; }) };
    });
  }

  // ---- State --------------------------------------------------------

  // The address bar wins, so a shared link opens as sent. Without one the
  // sheet opens with the picks remembered from the title and agency pages.
  function readState() {
    var q = new URLSearchParams(location.search);
    if (q.has('agencies') || q.has('titles')) {
      scope = q.has('agencies') ? 'agency' : 'title';
      picks = (q.get(PARAM[scope]) || '').split(',').filter(Boolean);
    } else {
      scope = !PG.basket.get('title').length && PG.basket.get('agency').length ? 'agency' : 'title';
      picks = PG.basket.get(scope);
      history.replaceState({}, '', '?' + PARAM[scope] + '=' + picks.join(','));
    }
    picks = picks.filter(function (s, i, a) { return a.indexOf(s) === i; }).slice(0, SLOTS);
    PG.basket.set(scope, picks);
  }

  function writeState() {
    var u = new URL(location);
    u.search = '?' + PARAM[scope] + '=' + picks.join(',');
    history.pushState({}, '', u);
    PG.basket.set(scope, picks);
  }

  // Every ranking file for a scope, indexed by slug, plus the search index
  // for names and headcounts.
  function tables(s) {
    if (cache[s]) return cache[s];
    var files = [];
    GROUPS.forEach(function (g) {
      g.rows.forEach(function (r) {
        if ((s === 'agency' || !r.agencyOnly) && files.indexOf(r.file) === -1) files.push(r.file);
      });
    });
    cache[s] = Promise.all([PG.load(PGSearch.SOURCES[s].file)].concat(files.map(function (x) {
      return PG.load('rank/' + x + '-' + s + '.json').catch(function () { return []; });
    }))).then(function (r) {
      var out = { index: {} };
      r[0].forEach(function (x) { out.index[x.slug] = x; });
      files.forEach(function (x, i) {
        var by = {};
        r[i + 1].forEach(function (row) { by[row.slug] = row; });
        out[x] = by;
      });
      return out;
    });
    return cache[s];
  }

  // ---- Sheet --------------------------------------------------------

  var NR = '<td class="nr">Not reported</td>';

  function draw() {
    scopeBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.scope === scope)); });
    document.getElementById('cmp-clear').disabled = !picks.length;
    var t = TRY[scope];
    document.getElementById('cmp-try').innerHTML = picks.length ? '' :
      'Try <a href="compare.html?' + PARAM[scope] + '=' + t.slugs.join(',') + '" data-try>' + t.label + '</a>.';
    var tryLink = document.querySelector('[data-try]');
    if (tryLink) tryLink.addEventListener('click', function (e) {
      e.preventDefault(); picks = t.slugs.slice(); writeState(); draw();
    });

    tables(scope).then(function (T) {
      var slots = picks.concat(new Array(SLOTS - picks.length).fill(null));
      var isNew = function (slug) { return slug && slug === fresh ? 'is-new' : ''; };

      var head = '<tr><th scope="col" class="corner">' + (scope === 'agency' ? 'Agency' : 'Title') + '</th>' +
        slots.map(function (slug) {
          if (!slug) {
            return '<th scope="col" class="slot-head is-empty"><button type="button" class="slot-add">+ Add ' +
              (scope === 'agency' ? 'an agency' : 'a title') + '</button></th>';
          }
          var row = T.index[slug];
          var name = row ? row[PGSearch.SOURCES[scope].key] : slug;
          return '<th scope="col" class="slot-head ' + isNew(slug) + '"><span class="head-top">' +
            '<a href="' + PG.page(scope, slug) + '">' + name + '</a>' +
            '<button type="button" class="head-remove" data-remove="' + slug + '" aria-label="Remove ' + name + '">×</button>' +
            '</span><span class="head-sub">' + (row ? f.num(row.n) + ' people' : '') + '</span></th>';
        }).join('') + '</tr>';

      var body = groups().map(function (g) {
        var out = '<tr class="group"><th scope="rowgroup" colspan="' + (SLOTS + 1) + '"><span>' + g.label + '</span></th></tr>';
        return out + g.rows.map(function (row) {
          // undefined: an empty slot. null: picked, but not in this file.
          var recs = slots.map(function (slug) { return slug ? T[row.file][slug] || null : undefined; });
          var cells;
          if (row.range) {
            // One scale for every title or agency, trimmed at the 2nd and
            // 98th percentiles so one outlier does not squash the rest.
            var p10s = [], p90s = [];
            Object.keys(T.pay).forEach(function (s) {
              var r = T.pay[s];
              if (r.p10 != null) p10s.push(r.p10);
              if (r.p90 != null) p90s.push(r.p90);
            });
            p10s.sort(function (a, b) { return a - b; }); p90s.sort(function (a, b) { return a - b; });
            var lo = p10s[Math.floor(p10s.length * 0.02)], hi = p90s[Math.ceil(p90s.length * 0.98) - 1];
            recs.forEach(function (r) { if (r) { lo = Math.min(lo, r.p10); hi = Math.max(hi, r.p90); } });
            var at = function (v) { return ((v - lo) / (hi - lo || 1) * 100).toFixed(1) + '%'; };
            cells = recs.map(function (r, i) {
              if (r === undefined) return '<td class="hollow"></td>';
              if (!r) return NR;
              return '<td class="' + isNew(slots[i]) + '"><span class="cmp-v">' + k(r.p10) + '–' + k(r.p90) + '</span>' +
                '<span class="cmp-range"><span class="band" style="left:' + at(r.p10) +
                ';width:calc(' + at(r.p90) + ' - ' + at(r.p10) + ')"></span>' +
                '<span class="mid" style="left:' + at(r.median_salary) + '"></span></span></td>';
            });
          } else {
            var all = [];
            Object.keys(T[row.file]).forEach(function (s) {
              var v = T[row.file][s][row.key];
              if (v != null && !isNaN(v)) all.push(v);
            });
            var noun = scope === 'agency' ? 'agencies' : 'titles';
            cells = recs.map(function (r, i) {
              if (r === undefined) return '<td class="hollow"></td>';
              var v = r && r[row.key];
              if (v == null || isNaN(v)) return NR;
              var place = all.length >= 5 ? PG.placing(all, v, noun, row.words) : '';
              var strip = place
                ? '<span class="cmp-hist" title="' + place + '">' +
                  PG.hist(all, v, { width: 120, height: 22, bins: 20 }).outerHTML +
                  '<span class="sr-only">' + place + '</span></span>'
                : '';
              return '<td class="' + isNew(slots[i]) + '"><span class="cmp-v">' + row.fmt(v, r) + '</span>' + strip + '</td>';
            });
          }
          return '<tr><th scope="row" class="spec-label">' + row.label +
            '<span class="th-sub">' + row.sub + '</span></th>' + cells.join('') + '</tr>';
        }).join('');
      }).join('');

      host.innerHTML = '<table class="cmp">' +
        '<colgroup><col class="col-label">' + new Array(SLOTS + 1).join('<col>') + '</colgroup>' +
        '<thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
      fresh = null;

      host.querySelectorAll('[data-remove]').forEach(function (b) {
        b.addEventListener('click', function () {
          var gone = b.dataset.remove;
          picks = picks.filter(function (s) { return s !== gone; });
          writeState(); draw();
          say('Removed. ' + picks.length + ' of ' + SLOTS + ' on the sheet.');
          search.focus();
        });
      });
      host.querySelectorAll('.slot-add').forEach(function (b) {
        b.addEventListener('click', function () { search.focus(); });
      });
    }).catch(function (e) { PG.fail(host, e); });
  }

  // ---- Controls -----------------------------------------------------

  function mountSearch() {
    var el = document.getElementById('cmp-search');
    el.innerHTML = '';
    search = PGSearch.mount(el, {
      scope: scope, fixed: true,
      onPick: function (r) {
        search.clear();
        if (picks.indexOf(r.slug) !== -1) { say(r.name + ' is already on the sheet.'); return; }
        if (picks.length >= SLOTS) { say('Six is the most. Remove one to add another.'); return; }
        picks.push(r.slug);
        fresh = r.slug;
        writeState(); draw();
        say(r.name + ' added. ' + picks.length + ' of ' + SLOTS + ' on the sheet.');
      }
    });
  }

  scopeBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.scope === scope) return;
      scope = b.dataset.scope; picks = PG.basket.get(scope);
      writeState(); mountSearch(); draw();
    });
  });

  document.getElementById('cmp-clear').addEventListener('click', function () {
    picks = []; writeState(); draw(); say('Sheet cleared.'); search.focus();
  });

  document.getElementById('cmp-copy').addEventListener('click', function () {
    var b = this;
    navigator.clipboard.writeText(location.href).then(function () {
      b.textContent = 'Copied';
      setTimeout(function () { b.textContent = 'Copy link'; }, 1600);
    }, function () { say('Could not copy. Copy the address bar instead.'); });
  });

  window.addEventListener('popstate', function () {
    var was = scope;
    readState();
    if (scope !== was) mountSearch();
    draw();
  });

  PG.load('citywide.json').then(function (d) {
    indexYear = d.meta.index_year;
    readState(); mountSearch(); draw();
  }).catch(function (e) { PG.fail(host, e); });
})();
