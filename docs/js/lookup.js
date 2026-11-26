/* Titles and Agencies pages.
   ------------------------------------------------------------------
   One script serves both. <main data-scope> says which kind the page
   holds. With no slug in the URL the page lists every title or agency,
   sortable by each measure. With one, it renders that entity from a
   payload the R export gives the same shape to either way. The only
   branch is the breakdown panel: a title lists the agencies employing
   it, an agency lists its titles. */

(function () {
  'use strict';
  var f = PG.fmt;

  var entity  = document.getElementById('entity');
  var browse  = document.getElementById('browse');
  var SCOPE   = document.getElementById('main').dataset.scope === 'agency' ? 'agency' : 'title';
  var current = null;
  var search;

  function show(scope, slug, replace) {
    if (current === scope + '/' + slug) return;
    current = scope + '/' + slug;
    PG.setParam('sort', null, true);
    PG.setParam(scope, slug, replace);
    PG.load((scope === 'agency' ? 'agencies/' : 'titles/') + slug + '.json')
      .then(render)
      .catch(function (e) {
        if (e.status === 404) return notFound(scope, slug);
        entity.hidden = false;
        PG.fail(entity, e);
      });
  }

  // A link to a title or agency that is not in the data. The message sits
  // outside #entity so a later search can still render into it, and the
  // browse list below stays open.
  function notFound(scope, slug) {
    var kind = scope === 'agency' ? 'agency' : 'title';
    clearNotFound();
    entity.hidden = true;
    var box = PG.el('div', { id: 'not-found', class: 'wrap note-box caution', role: 'alert' }, [
      PG.el('p', { text: 'No ' + kind + ' matches “' + slug + '”. Search for one, or pick it from the list below.' })
    ]);
    entity.parentNode.insertBefore(box, entity);
  }

  function clearNotFound() {
    var old = document.getElementById('not-found');
    if (old) old.remove();
  }

  function render(d) {
    var isAgency = d.kind === 'agency';
    clearNotFound();
    entity.hidden = false;
    browse.hidden = true;
    document.title = d.title + ' · The Pay Gap';

    var prof   = d.profile.filter(function (r) { return !r.suppressed; });
    var latest = prof[prof.length - 1];

    document.getElementById('e-kind').textContent = isAgency ? 'agency' : 'civil service title';
    document.getElementById('e-name').textContent = d.title;
    here = { scope: isAgency ? 'agency' : 'title', slug: d.slug, name: d.title };
    basketOpen = false;
    renderBasket();

    var sub = document.getElementById('e-sub');
    var facts = document.getElementById('e-facts');
    document.getElementById('s-break').hidden = true;
    document.getElementById('e-rows').hidden = true;
    facts.innerHTML = '';

    if (!latest) {
      sub.textContent = 'Fewer than 30 people in every year, so figures are withheld.';
      sub.hidden = false;
      facts.hidden = document.getElementById('e-rows-src').hidden = true;
      return;
    }
    sub.hidden = true;
    facts.hidden = document.getElementById('e-rows-src').hidden = false;

    // ---- Facts -------------------------------------------------------
    // A year is reported when 30 or more people held the title or worked
    // at the agency. A gap means some years in between were withheld.
    var spans = isAgency ? latest.n_titles : latest.n_agencies;
    var first = prof[0].fiscal_year, span = latest.fiscal_year - first + 1;
    var fact = function (term, value, note) {
      facts.appendChild(PG.el('div', { class: 'fact' }, [
        PG.el('dt', { text: term }),
        PG.el('dd', {}, [document.createTextNode(value)].concat(note ? [PG.el('span', { class: 'note', text: note })] : []))
      ]));
    };
    fact('Salaried staff', f.num(latest.n), 'FY' + latest.fiscal_year);
    fact(isAgency ? 'Titles' : (spans === 1 ? 'Agency' : 'Agencies'), f.num(spans), 'FY' + latest.fiscal_year);
    fact('Years reported', first === latest.fiscal_year ? 'FY' + first : 'FY' + first + '–FY' + latest.fiscal_year,
      prof.length < span ? prof.length + ' of ' + span : null);

    var M = PGMeasures, k = M.k;
    var fy = 'FY' + latest.fiscal_year;
    var pct = function (v) { return f.pct(v, Math.abs(v) < 0.1 ? 1 : 0); };

    // Each measure is one spec: its figure, a plain sentence, a chart drawn
    // on demand and the ranking file that places it among the others. Every
    // title shows the same measures in the same order. One without enough
    // data says "Not reported" in place of its figure.
    var specs = [];
    function measure(id, o) {
      o.id = id;
      o.q = o.q || M.get(id).q;
      if (!o.rank && M.get(id)) o.rank = { file: 'rank/' + id + '-' + here.scope + '.json', key: M.get(id).sort };
      specs.push(o);
    }
    function notReported(id, why) {
      specs.push({ id: id, q: M.get(id).q, big: 'Not reported', absent: true,
                   note: why.charAt(0).toUpperCase() + why.slice(1) + '.' });
    }
    function since(a, b, fmt) {
      if (fmt(a) === fmt(b)) return 'About the same as';
      return (b > a ? 'Up from ' : 'Down from ') + fmt(a) + ' in';
    }

    // ---- What does it pay? -----------------------------------------
    measure('pay', {
      big: k(latest.median_salary),
      note: 'Typical pay in ' + fy + '. Half earn more, half less.',
      draw: function (host) {
        var narrow = host.clientWidth < 480;
        PGNext.trend(host, prof, {
          bands: [
            { lo: 'p10', hi: 'p90', opacity: 0.1,
              // A label that repeats the typical figure is dropped.
              hiLabel: function (r) {
                return k(r.p90) === k(r.median_salary) ? '' : (narrow ? '' : 'Top 10% ') + k(r.p90) + '+';
              },
              loLabel: function (r) { return (narrow ? 'under ' : 'Bottom 10% under ') + k(r.p10); } },
            { lo: 'p25', hi: 'p75', opacity: 0.2 }
          ],
          lines: [{ key: 'median_salary', label: 'Typical', color: 'var(--series-1)' }],
          yFormat: k, ariaLabel: 'Pay range over time for ' + d.title
        });
      },
      // Many titles pay on a scale that tops out, so cuts can coincide.
      cap: k(latest.p25) === k(latest.p75)
        ? 'The middle half all earn about ' + k(latest.median_salary) + '.'
        : 'The middle half earn between ' + k(latest.p25) + ' and ' + k(latest.p75) + '.'
    });

    // ---- Is pay keeping up? ----------------------------------------
    var w = d.wages.filter(function (r) { return r.wage_index != null && r.real_median != null; });
    if (w.length > 1) {
      var a = w[0], b = w[w.length - 1];
      // Deflated medians, as Compare uses. Ratios of the rounded indexes drift.
      var real = b.real_median / a.real_median - 1;
      var moved = function (v) {
        return (v >= 100 ? 'rose ' : 'fell ') + Math.abs(Math.round(v - 100)) + '%';
      };
      measure('real-change', {
        big: M.change(real),
        note: 'Change in buying power since FY' + a.fiscal_year + ', after New York inflation.',
        draw: function (host) {
          PGNext.trend(host, w, {
            lines: [
              { key: 'wage_index', label: 'Pay', color: 'var(--series-1)' },
              { key: 'rent_index', label: 'Rent', color: 'var(--series-2)' },
              { key: 'cpi_index', label: 'Prices', color: 'var(--ink-faint)', dashed: true }
            ],
            yFormat: function (v) { return Math.round(v); },
            ariaLabel: 'Pay, rent and prices indexed to 100 for ' + d.title
          });
        },
        cap: 'Since FY' + a.fiscal_year + ', typical pay ' + moved(b.wage_index) +
          ', rent ' + moved(b.rent_index) + ' and prices ' + moved(b.cpi_index) + '.'
      });
    } else {
      notReported('real-change', 'needs two reported years');
    }

    // ---- How much is overtime? -------------------------------------
    // The share of all pay that went to overtime. It weighs each hour by
    // what was paid for it, so one short shift counts for little.
    var ot = d.overtime.filter(function (r) { return r.ot_share_of_pay != null; });
    if (ot.length > 1) {
      var o0 = ot[0], o1 = ot[ot.length - 1];
      var otMax = Math.max.apply(null, ot.map(function (r) { return r.ot_share_of_pay; }));
      var c100 = function (v) { return '$' + Math.round(v * 100); };
      measure('overtime', {
        big: M.per100(o1.ot_share_of_pay),
        note: 'Share of pay in FY' + o1.fiscal_year + ' that went to overtime.',
        draw: function (host) {
          PGNext.trend(host, ot, {
            lines: [{ key: 'ot_share_of_pay', label: 'Overtime', color: 'var(--series-2)',
                      end: function (r) { return 'Overtime ' + pct(r.ot_share_of_pay); } }],
            bands: [],
            // Small shares need a decimal, or the axis repeats "1%".
            yZero: true, yFormat: function (v) { return (v * 100).toFixed(otMax < 0.05 ? 1 : 0) + '%'; },
            ariaLabel: 'Overtime share of pay over time for ' + d.title
          });
        },
        cap: since(o0.ot_share_of_pay, o1.ot_share_of_pay, c100) + ' FY' + o0.fiscal_year + '.'
      });
    } else {
      notReported('overtime', 'needs two reported years');
    }

    // ---- What does experience pay? ---------------------------------
    var comp = d.compression.filter(function (r) {
      return r.median_new != null && r.median_vet != null;
    });
    if (comp.length > 1) {
      var c1 = comp[comp.length - 1];
      measure('compression', {
        big: k(c1.median_new) + ' → ' + k(c1.median_vet),
        note: 'Typical pay for new hires, then for staff with 10+ years at the agency, FY' + c1.fiscal_year + '.',
        words: ['Bigger raise', 'smallest raise', 'biggest raise'],
        draw: function (host) {
          PGNext.trend(host, comp, {
            bands: [{ lo: 'median_new', hi: 'median_vet', opacity: 0.12 }],
            lines: [
              { key: 'median_vet', label: '10+ years', color: 'var(--series-4)' },
              { key: 'median_new', label: 'New hire', color: 'var(--series-1)' }
            ],
            yFormat: k, ariaLabel: 'New hire and 10+ year pay for ' + d.title
          });
        }
      });
    } else {
      notReported('compression', 'too few new hires or 10+ year staff to compare');
    }

    // ---- How long do people stay? ----------------------------------
    var ten = prof.filter(function (r) { return r.median_tenure != null; });
    if (ten.length > 1) {
      var t0 = ten[0], t1 = ten[ten.length - 1];
      var yrs = function (v) { return v.toFixed(1) + ' years'; };
      var newShare = ((d.tenure || []).filter(function (r) { return r.band === '0-2'; })[0] || {}).share;
      measure('tenure', {
        big: yrs(t1.median_tenure),
        note: 'Typical time at the agency, FY' + t1.fiscal_year + '.',
        words: ['Longer', 'shortest', 'longest'],
        draw: function (host) {
          PGNext.trend(host, ten, {
            lines: [{ key: 'median_tenure', label: 'Typical', color: 'var(--series-1)',
                      end: function (r) { return 'Typical ' + r.median_tenure.toFixed(1) + ' yrs'; } }],
            yZero: true, yFormat: function (v) { return v; },
            ariaLabel: 'Typical tenure over time for ' + d.title
          });
        },
        cap: since(t0.median_tenure, t1.median_tenure, yrs) + ' FY' + t0.fiscal_year + '.' +
          (newShare != null ? ' ' + f.pct(newShare, 0) + ' arrived in the last 2 years.' : '')
      });
    } else {
      notReported('tenure', 'needs two reported years');
    }

    // ---- How many leave each year? (agencies) ----------------------
    var sep = (d.separations || []).filter(function (r) { return r.separation_rate != null; });
    if (isAgency && sep.length > 1) {
      var s0 = sep[0], s1 = sep[sep.length - 1];
      var of100 = function (v) { return Math.round(v * 100) + ' of 100'; };
      measure('churn', {
        big: of100(s1.separation_rate),
        note: 'Share of records marked ceased in FY' + s1.fiscal_year + '.',
        draw: function (host) {
          PGNext.trend(host, sep, {
            lines: [{ key: 'separation_rate', label: 'Left', color: 'var(--series-2)',
                      end: function (r) { return 'Left ' + Math.round(r.separation_rate * 100) + '%'; } }],
            yZero: true, yFormat: function (v) { return Math.round(v * 100) + '%'; },
            ariaLabel: 'Share of records marked ceased for ' + d.title
          });
        },
        cap: since(s0.separation_rate, s1.separation_rate, of100) + ' FY' + s0.fiscal_year + '.'
      });
    }

    // ---- How many people work here? (agencies) ---------------------
    if (isAgency && d.headcount && d.headcount.length > 1) {
      var h0 = d.headcount[0], h1 = d.headcount[d.headcount.length - 1];
      measure('head', {
        q: 'Headcount',
        big: f.num(h1.n),
        note: 'Active records, FY' + h1.fiscal_year + '.',
        words: ['Larger', 'smallest', 'largest'],
        rank: { file: PGSearch.SOURCES.agency.file, key: 'n', log: true },
        draw: function (host) {
          PGNext.trend(host, d.headcount, {
            lines: [{ key: 'n', label: 'People', color: 'var(--series-1)' }],
            yZero: true,
            yFormat: function (v) { return v >= 1000 ? Math.round(v / 1000) + 'k' : String(v); },
            ariaLabel: 'Headcount for ' + d.title
          });
        },
        cap: (h1.n >= h0.n ? 'Up' : 'Down') + ' from ' + f.num(h0.n) + ' in FY' + h0.fiscal_year + '.'
      });
    }

    fillRows(specs);

    // ---- Breakdown -------------------------------------------------
    document.getElementById('s-break').hidden = false;
    var rows = isAgency ? d.titles : d.agencies;
    document.getElementById('e-break-label').textContent =
      isAgency ? 'Titles' : 'Agencies';
    if (rows && rows.length) {
      PGTable.render('#e-breakdown', {
        rows: rows,
        sortKey: 'n', sortDir: 'desc',
        limit: 15,
        search: rows.length > 12,
        searchPlaceholder: isAgency ? 'Filter titles…' : 'Filter agencies…',
        columns: [
          { key: isAgency ? 'title' : 'agency',
            label: isAgency ? 'Title' : 'Agency', name: true,
            render: function (v, r) {
              // Only titles with a page of their own become links; the rest
              // are below the reporting threshold and have nothing to show.
              return (isAgency && r.has_page)
                ? '<a href="' + PG.page('title', r.slug) + '">' + v + '</a>'
                : v;
            } },
          { key: 'n', label: 'People', num: true, render: function (v) { return f.num(v); } },
          { key: 'median_salary', label: 'Median salary', num: true,
            render: function (v) { return f.dollars(v); } }
        ]
      });
    } else {
      document.getElementById('e-breakdown').innerHTML =
        '<p class="muted">Nothing above the reporting threshold.</p>';
    }
    // Deliberately no scrolling here. The result renders immediately below
    // the search box, so moving the page would only push the box the reader
    // just used off screen and cost them their bearings.
  }

  // ---- Measures ----------------------------------------------------
  // One line per measure, with a small histogram of every title or agency.
  // A row opens to its history chart.

  function fillRows(specs) {
    var ul = document.getElementById('e-rows');
    ul.innerHTML = '';
    ul.hidden = false;
    specs.forEach(function (s) { ul.appendChild(measureRow(s)); });
  }

  var rowCount = 0;

  function measureRow(s) {
    var el = PG.el, id = 'mrow-' + (++rowCount);
    var li = el('li', { class: 'mrow' + (s.absent ? ' is-absent' : '') });
    var head = s.draw
      ? el('button', { type: 'button', class: 'mrow-btn', 'aria-expanded': 'false', 'aria-controls': id })
      : el('div', { class: 'mrow-btn' });
    var peer = el('span', { class: 'mrow-peer' });
    head.appendChild(el('span', { class: 'mrow-label', text: s.q }));
    head.appendChild(el('span', { class: 'mrow-note', text: s.note }));
    head.appendChild(el('span', { class: 'mrow-value', html: s.big }));
    head.appendChild(peer);
    if (s.draw) head.appendChild(el('span', { class: 'mrow-chev', 'aria-hidden': 'true' }));
    li.appendChild(head);
    if (!s.absent && s.rank) peerStrip(peer, s);
    if (!s.draw) return li;

    var panel = el('div', { class: 'mrow-panel', id: id, hidden: '' });
    var chart = el('div', { class: 'chart' });
    var fig = el('figure', {}, [chart]);
    if (s.cap) fig.appendChild(el('figcaption', { html: s.cap }));
    panel.appendChild(fig);
    li.appendChild(panel);
    var drawn = false;
    head.addEventListener('click', function () {
      var open = head.getAttribute('aria-expanded') !== 'true';
      head.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
      if (open && !drawn) { drawn = true; s.draw(chart); }
    });
    return li;
  }

  // Every title or agency as a small histogram, with this one marked, and
  // the same placing said in words beneath it. The picture repeats the
  // words, so it is hidden from screen readers.
  function peerStrip(slot, s) {
    var NS = 'http://www.w3.org/2000/svg';
    var svgEl = function (tag, attrs) {
      var n = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (a) { n.setAttribute(a, attrs[a]); });
      return n;
    };
    var slug = here.slug, scope = here.scope;
    PG.load(s.rank.file).then(function (rows) {
      if (here.slug !== slug) return;
      var key = s.rank.key, mine = null, vals = [];
      rows.forEach(function (r) {
        var v = r[key];
        if (v == null || isNaN(v)) return;
        vals.push(v);
        if (r.slug === slug) mine = v;
      });
      if (mine === null || vals.length < 5) return;

      // Bins run from the 2nd to the 98th percentile, so one outlier does
      // not squash the rest. Values beyond fall into the end bins.
      var t = s.rank.log ? function (v) { return Math.log10(Math.max(1, v)); } : function (v) { return v; };
      var sorted = vals.map(t).sort(function (a, b) { return a - b; });
      var lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.ceil(sorted.length * 0.98) - 1];
      if (hi <= lo) { lo = sorted[0]; hi = sorted[sorted.length - 1] || lo + 1; }
      var BINS = 24, W = 132, H = 28, bins = new Array(BINS).fill(0);
      var at = function (v) { return Math.max(0, Math.min(1, (t(v) - lo) / (hi - lo || 1))); };
      vals.forEach(function (v) { bins[Math.min(BINS - 1, Math.floor(at(v) * BINS))]++; });
      var max = Math.max.apply(null, bins), bw = W / BINS;

      var svg = svgEl('svg', { class: 'peer-strip', viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
                               'aria-hidden': 'true', focusable: 'false' });
      bins.forEach(function (c, i) {
        if (!c) return;
        var h = Math.max(1.5, c / max * (H - 3));
        svg.appendChild(svgEl('rect', { x: (i * bw + 0.5).toFixed(1), y: (H - h).toFixed(1),
          width: Math.max(1, bw - 1).toFixed(1), height: h.toFixed(1) }));
      });
      var x = Math.max(1.25, Math.min(W - 1.25, at(mine) * W));
      svg.appendChild(svgEl('line', { class: 'here', x1: x, x2: x, y1: 0, y2: H }));

      var below = 0, above = 0;
      vals.forEach(function (v) { if (v < mine) below++; else if (v > mine) above++; });
      var words = s.words || ['Higher', 'lowest', 'highest'];
      var noun = scope === 'agency' ? 'agencies' : 'titles';
      var tied = vals.length - below - above > 1;
      var end = function (w) {
        return tied ? 'Tied for ' + w : w.charAt(0).toUpperCase() + w.slice(1) + ' of ' + vals.length + ' ' + noun;
      };
      var text = !below ? end(words[1])
        : !above ? end(words[2])
        : words[0] + ' than ' + Math.max(1, Math.min(99, Math.round(below / vals.length * 100))) + '% of ' + noun;
      slot.appendChild(svg);
      slot.appendChild(PG.el('span', { class: 'mrow-rank', text: text }));
    }).catch(function () {});
  }

  // ---- Comparison basket ------------------------------------------
  // The same picks Compare shows. Beside the add button, "Comparing 3 of 6"
  // opens the list already chosen, so a reader always sees what is on it.

  var here = null;
  var basketOpen = false;
  var basketNames = null;

  function renderBasket() {
    if (!here) return;
    var B = PG.basket, el = PG.el;
    var host = document.getElementById('e-compare');
    var list = B.get(here.scope);
    var inList = list.indexOf(here.slug) !== -1;
    var noun = here.scope === 'agency' ? 'agencies' : 'titles';
    host.innerHTML = '';

    var status = document.getElementById('basket-msg');
    if (!status) {
      status = el('p', { class: 'basket-msg', id: 'basket-msg', role: 'status' });
      host.parentNode.insertBefore(status, host.nextSibling);
    }
    var add = el('button', {
      type: 'button', class: 'pill pill-check', 'aria-pressed': String(inList),
      text: inList ? '✓ In comparison' : 'Add to comparison'
    });
    add.addEventListener('click', function () {
      var now = B.get(here.scope);
      var at = now.indexOf(here.slug);
      if (at !== -1) now.splice(at, 1);
      else if (now.length >= B.max) {
        status.className = 'basket-msg';
        status.textContent = 'Compare holds ' + B.max + ' ' + noun + '. Remove one first.';
        return;
      }
      else now.push(here.slug);
      // The count is on screen already, so this line is for screen readers.
      status.className = 'basket-msg sr-only';
      status.textContent = (at !== -1 ? 'Removed. ' : 'Added. ') + now.length + ' of ' + B.max + ' in the comparison.';
      B.set(here.scope, now);
    });
    host.appendChild(add);

    if (!list.length) basketOpen = false;
    if (list.length) {
      var pop = el('div', { class: 'basket-pop' });
      var toggle = el('button', {
        type: 'button', class: 'basket-toggle', id: 'basket-toggle',
        'aria-expanded': String(basketOpen), 'aria-controls': 'basket-menu'
      }, [document.createTextNode('Comparing '), el('b', { text: String(list.length) }),
          document.createTextNode(' of ' + B.max + ' '),
          el('span', { class: 'chev', 'aria-hidden': 'true', text: '▾' })]);
      toggle.addEventListener('click', function () {
        basketOpen = !basketOpen;
        renderBasket();
        document.getElementById('basket-toggle').focus();
      });
      pop.appendChild(toggle);

      if (basketOpen) {
        var menu = el('div', { class: 'basket-menu', id: 'basket-menu' });
        var ul = el('ul');
        list.forEach(function (slug) {
          var label = (basketNames && basketNames[slug]) || slug;
          var name = slug === here.slug
            ? el('span', { class: 'basket-name is-here' }, [document.createTextNode(label),
                el('span', { class: 'here-tag', text: here.scope === 'agency' ? 'This agency' : 'This title' })])
            : el('a', { class: 'basket-name', href: PG.page(here.scope, slug), text: label });
          var remove = el('button', { type: 'button', class: 'basket-remove', text: '×',
            'aria-label': 'Remove ' + label + ' from the comparison' });
          remove.addEventListener('click', function () {
            B.set(here.scope, B.get(here.scope).filter(function (s) { return s !== slug; }));
          });
          ul.appendChild(el('li', {}, [name, remove]));
        });
        var clear = el('button', { type: 'button', class: 'text-button', text: 'Clear comparison' });
        clear.addEventListener('click', function () { B.set(here.scope, []); });
        menu.appendChild(ul);
        menu.appendChild(el('div', { class: 'basket-foot' }, [clear]));
        pop.appendChild(menu);
      }
      host.appendChild(pop);
      host.appendChild(el('a', { class: 'pill pill-go', href: B.href(here.scope), text: 'Compare →' }));
    }
  }

  // Names come from the search index, which the page loads anyway.
  PG.load(PGSearch.SOURCES[SCOPE].file).then(function (rows) {
    basketNames = {};
    rows.forEach(function (r) { basketNames[r.slug] = r[PGSearch.SOURCES[SCOPE].key]; });
    if (basketOpen) renderBasket();
  });

  // The list follows changes made in it, on Compare or in another tab, and
  // closes on Escape or a click elsewhere.
  document.addEventListener('pg-basket', renderBasket);
  document.addEventListener('mousedown', function (ev) {
    if (basketOpen && !ev.target.closest('.basket-pop')) { basketOpen = false; renderBasket(); }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && basketOpen) {
      basketOpen = false; renderBasket();
      document.getElementById('basket-toggle').focus();
    }
  });

  // ---- Browse all --------------------------------------------------
  // The list carries one column per measure, read from the ranking files,
  // so sorting a column ranks every title or agency by it. ?sort=<measure>
  // opens the list sorted that way.

  var COLS = [
    { id: 'pay',         key: 'median_salary',      label: 'Typical pay',
      fmt: function (v) { return f.dollars(v); } },
    { id: 'real-change', key: 'real_change',        label: 'Real pay',
      fmt: function (v, r) {
        return f.delta(v) + (r.first_year && r.first_year !== indexYear
          ? ' <span class="faint">from FY' + String(r.first_year).slice(2) + '</span>' : '');
      } },
    { id: 'overtime',    key: 'ot_share_of_pay',    label: 'Overtime',
      fmt: function (v) { return f.pct(v, 0); } },
    { id: 'compression', key: 'experience_premium', label: 'Experience',
      fmt: function (v) { return (v >= 0 ? '+' : '−') + PGMeasures.k(Math.abs(v)); } },
    { id: 'tenure',      key: 'median_tenure',      label: 'Tenure',
      fmt: function (v) { return v.toFixed(1) + ' yrs'; } },
    { id: 'churn',       key: 'separation_rate',    label: 'Turnover', agencyOnly: true,
      fmt: function (v) { return f.pct(v, 0); } }
  ];
  var indexYear = null;

  function renderBrowse(scope) {
    var src  = PGSearch.SOURCES[scope];
    var cols = COLS.filter(function (c) { return scope === 'agency' || !c.agencyOnly; });
    var want = PG.param('sort');
    var sortCol = cols.filter(function (c) { return c.id === want; })[0];

    document.getElementById('browse-key').textContent =
      'Real pay is the change in buying power since FY2014, after New York inflation. ' +
      'Overtime is its share of all pay. Experience is what staff with 10+ years earn over new hires. ' +
      'Tenure is typical years at the agency.' +
      (scope === 'agency' ? ' Turnover is the share of records marked as departures.' : '') +
      ' Click a column to sort.';

    Promise.all([PG.load(src.file), PG.load('citywide.json')].concat(cols.map(function (c) {
      return PG.load('rank/' + c.id + '-' + scope + '.json').catch(function () { return []; });
    }))).then(function (r) {
      var rows = r[0];
      indexYear = r[1].meta.index_year;
      var bySlug = {};
      rows.forEach(function (x) { bySlug[x.slug] = x; });
      cols.forEach(function (c, i) {
        r[i + 2].forEach(function (x) {
          var row = bySlug[x.slug];
          if (!row) return;
          if (c.id === 'pay') return;  // The index already carries pay.
          row[c.key] = x[c.key];
          if (c.id === 'real-change') row.first_year = x.first_year;
        });
      });

      var cell = function (c) {
        return function (v, row) {
          return v === null || v === undefined || isNaN(v) ? '<span class="faint">—</span>' : c.fmt(v, row);
        };
      };

      PGTable.render('#browse-table', {
        rows: rows,
        sortKey: sortCol ? sortCol.key : 'n', sortDir: 'desc',
        limit: 25,
        searchPlaceholder: 'Filter ' + rows.length + ' ' + (scope === 'agency' ? 'agencies' : 'titles') + '…',
        csv: scope === 'agency' ? 'downloads/real_wages_by_agency.csv'
                                : 'downloads/salary_by_title.csv',
        columns: [
          { key: src.key, label: scope === 'agency' ? 'Agency' : 'Title', name: true,
            render: function (v, row) {
              return '<a href="' + PG.page(scope, row.slug) + '">' + v + '</a>';
            } },
          { key: 'n', label: 'People', num: true, render: function (v) { return f.num(v); } }
        ].concat(cols.map(function (c) {
          return { key: c.key, label: c.label, num: true, render: cell(c) };
        })).concat([
          { key: 'fiscal_year', label: 'Year', num: true,
            render: function (v) { return 'FY' + v; } }
        ])
      });
    }).catch(function (e) { PG.fail(document.getElementById('browse-table'), e); });
  }

  // ---- Boot ---------------------------------------------------------

  search = PGSearch.mount('#lookup-search', {
    scope: SCOPE, fixed: true,
    autofocus: !PG.param(SCOPE),
    onPick: function (r) {
      search.setValue(r.name);
      show(r.scope, r.slug);
    }
  });

  renderBrowse(SCOPE);

  var want = PG.param(SCOPE);
  if (want) {
    PG.load(PGSearch.SOURCES[SCOPE].file).then(function (rows) {
      var hit = rows.filter(function (x) { return x.slug === want; })[0];
      if (hit) search.setValue(hit[PGSearch.SOURCES[SCOPE].key]);
    });
    show(SCOPE, want, true);
  }

  window.addEventListener('popstate', function () {
    var slug = PG.param(SCOPE);
    if (!slug) {
      entity.hidden = true;
      browse.hidden = false;
      current = null;
      search.clear();
    } else if (current !== SCOPE + '/' + slug) {
      current = null;
      show(SCOPE, slug, true);
    }
  });
})();
