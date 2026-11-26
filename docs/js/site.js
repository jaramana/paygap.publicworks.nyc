/* City Payroll (paygap.publicworks.nyc) / shared behavior
   ------------------------------------------------------------------
   Formatting, data loading, the theme toggle and URL parameters.
   Every page loads this first. No dependencies. */

(function () {
  'use strict';

  // ---- Formatting -------------------------------------------------

  var fmt = {
    // Salaries read better without cents, and with a thousands separator
    // the eye can land on.
    dollars: function (n, opts) {
      if (n === null || n === undefined || isNaN(n)) return '—';
      var o = opts || {};
      return '$' + Math.round(n).toLocaleString('en-US', {
        minimumFractionDigits: o.cents ? 2 : 0,
        maximumFractionDigits: o.cents ? 2 : 0
      });
    },
    // 2026-07-29 as 29 July 2026.
    date: function (iso) {
      return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
      }).format(new Date(iso + 'T00:00:00Z'));
    },
    rate: function (n) {
      if (n === null || n === undefined || isNaN(n)) return '—';
      return '$' + n.toFixed(2);
    },
    pct: function (n, places) {
      if (n === null || n === undefined || isNaN(n)) return '—';
      return (n * 100).toFixed(places === undefined ? 1 : places) + '%';
    },
    // Percentage points, bare. A gap of 2.9% that makes up part of a larger
    // gap is "2.9 points", never "2.9% points".
    points: function (n, places) {
      if (n === null || n === undefined || isNaN(n)) return '—';
      return (n * 100).toFixed(places === undefined ? 1 : places);
    },
    // Signed, for changes where the direction is the point.
    delta: function (n, places) {
      if (n === null || n === undefined || isNaN(n)) return '—';
      var v = (n * 100).toFixed(places === undefined ? 1 : places);
      return (n > 0 ? '+' : '') + v + '%';
    },
    num: function (n) {
      if (n === null || n === undefined || isNaN(n)) return '—';
      return Math.round(n).toLocaleString('en-US');
    },
    years: function (n) {
      if (n === null || n === undefined || isNaN(n)) return '—';
      return n.toFixed(1) + ' yr';
    },
    // FY2025 covers July 2024 to June 2025; say so on hover.
    fyTitle: function (y) {
      return 'Fiscal year ' + y + ': July ' + (y - 1) + ' to June ' + y;
    }
  };

  // Named formatters, so metrics.json can say fmt:"dollars" and the browser
  // resolves it here. Adding a metric in R needs no change in the browser as
  // long as it reuses one of these names.
  var FORMATTERS = {
    num:            function (v) { return fmt.num(v); },
    year:           function (v) { return v === null || v === undefined ? '—' : 'FY' + v; },
    dollars:        function (v) { return fmt.dollars(v); },
    dollars_signed: function (v) {
      if (v === null || v === undefined || isNaN(v)) return '—';
      return (v >= 0 ? '+' : '−') + fmt.dollars(Math.abs(v));
    },
    rate:           function (v) { return fmt.rate(v); },
    pct:            function (v) { return fmt.pct(v); },
    pct0:           function (v) { return fmt.pct(v, 0); },
    delta:          function (v) { return fmt.delta(v); },
    ratio:          function (v) {
      return v === null || v === undefined || isNaN(v) ? '—' : v.toFixed(3);
    },
    years:          function (v) { return fmt.years(v); }
  };

  function formatter(name) { return FORMATTERS[name] || function (v) { return v; }; }

  // ---- Data -------------------------------------------------------

  var cache = {};

  function load(path) {
    if (cache[path]) return cache[path];
    // Relative so the site works at a subpath (jaramana.github.io/paygap.publicworks.nyc)
    // as readily as at a bare domain.
    cache[path] = fetch('data/' + path).then(function (r) {
      if (!r.ok) {
        var err = new Error('Could not load ' + path + ' (' + r.status + ')');
        err.status = r.status;
        throw err;
      }
      return r.json();
    });
    return cache[path];
  }

  function fail(el, err) {
    if (!el) return;
    var message = (err && err.message) ? err.message : String(err);
    el.innerHTML = '<div class="note-box caution" role="alert"><p><strong>' +
      'Could not load the data.</strong> ' + escapeHtml(message) +
      ' Try reloading. If it keeps happening, the build may be mid-publish.</p></div>';
    if (window.console) console.error(err);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  // ---- URL parameters ---------------------------------------------

  function param(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  // Push state so a chosen title or agency is shareable and the back
  // button behaves.
  function setParam(name, value, replace) {
    var u = new URL(window.location);
    if (value === null || value === undefined || value === '') u.searchParams.delete(name);
    else u.searchParams.set(name, value);
    history[replace ? 'replaceState' : 'pushState']({}, '', u);
  }

  // ---- Theme ------------------------------------------------------

  var THEME_KEY = 'paygap-theme';

  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }

  function currentTheme() {
    return localStorage.getItem(THEME_KEY) || 'auto';
  }

  function initTheme() {
    applyTheme(currentTheme());
    var btn = document.querySelector('.theme-toggle');
    if (!btn) return;
    var label = { auto: 'Auto', light: 'Light', dark: 'Dark' };
    function render() {
      var t = currentTheme();
      btn.textContent = label[t];
      btn.setAttribute('aria-label', 'Color theme: ' + label[t] + '. Click to change.');
    }
    render();
    btn.addEventListener('click', function () {
      var order = ['auto', 'light', 'dark'];
      var next = order[(order.indexOf(currentTheme()) + 1) % order.length];
      if (next === 'auto') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
      render();
    });
  }

  // ---- Chrome -----------------------------------------------------
  // Masthead and footer are built here rather than pasted into ten HTML
  // files, so a nav change is one edit. The page content is rendered from
  // JSON anyway, so nothing is lost by building the chrome the same way.

  var PAGES = [
    { href: 'titles.html',   nav: 'Titles' },
    { href: 'agencies.html', nav: 'Agencies' },
    { href: 'compare.html',  nav: 'Compare' },
    { href: 'citywide.html', nav: 'Citywide' },
    { href: 'data.html',     nav: 'Data' },
    { href: 'about.html',    nav: 'About' }
  ];

  // On a phone the nav folds behind a menu button. Escape, a tap outside the
  // masthead, a tap on a link, or a window wide enough to show the nav folds
  // it again. Open, the page underneath stops scrolling.
  function menu(head) {
    var button = head.querySelector('.nav-toggle');
    var wide = window.matchMedia('(min-width: 40.01rem)');
    var nav = head.querySelector('.nav');
    function set(open) {
      if (open) nav.style.setProperty('--sheet-top', head.getBoundingClientRect().bottom + 'px');
      button.setAttribute('aria-expanded', String(open));
      head.classList.toggle('menu-open', open);
      document.documentElement.classList.toggle('menu-locked', open);
    }
    button.addEventListener('click', function () {
      set(button.getAttribute('aria-expanded') !== 'true');
    });
    head.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && head.classList.contains('menu-open')) { set(false); button.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (head.classList.contains('menu-open') && !head.contains(e.target)) set(false);
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    wide.addEventListener('change', function () { if (wide.matches) set(false); });
  }

  function buildChrome() {
    var here = location.pathname.split('/').pop() || 'index.html';

    var head = document.querySelector('[data-chrome="masthead"]');
    if (head) {
      var links = PAGES.map(function (p) {
        return '<a href="' + p.href + '"' +
          (p.href === here ? ' aria-current="page"' : '') + '>' + p.nav + '</a>';
      }).join('');
      head.className = 'masthead';
      head.innerHTML =
        '<div class="wrap masthead-inner">' +
          '<a class="wordmark" href="index.html">City Payroll</a>' +
          '<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">' +
            '<span class="sr-only">Menu</span>' +
            '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
              '<path class="bar-top" d="M4 7h16"/>' +
              '<path class="bar-mid" d="M4 12h16"/>' +
              '<path class="bar-bottom" d="M4 17h16"/>' +
            '</svg>' +
          '</button>' +
          '<nav class="nav" id="site-nav" aria-label="Sections">' + links +
            '<span class="nav-end"><button class="theme-toggle" type="button">Auto</button></span>' +
          '</nav>' +
        '</div>';
      menu(head);
    }

    var foot = document.querySelector('[data-chrome="footer"]');
    if (foot) {
      foot.className = 'footer';
      foot.innerHTML =
        '<div class="wrap"><div class="footer-grid">' +
          '<div><h2 class="footer-head">Views</h2><ul>' +
            '<li><a href="titles.html">Titles</a></li>' +
            '<li><a href="agencies.html">Agencies</a></li>' +
            '<li><a href="compare.html">Compare</a></li>' +
            '<li><a href="citywide.html">Citywide</a></li>' +
          '</ul></div>' +
          // Pages, not sections. Three entries that all opened one page at
          // a different anchor read as three destinations and were one.
          '<div><h2 class="footer-head">Reference</h2><ul>' +
            '<li><a href="data.html">Data</a></li>' +
            '<li><a href="about.html">About</a></li>' +
          '</ul></div>' +
          '<div><h2 class="footer-head">Sources</h2><ul>' +
            '<li><a href="https://data.cityofnewyork.us/d/k397-673e">NYC Citywide Payroll</a></li>' +
            '<li><a href="https://www.bls.gov/regions/new-york-new-jersey/">BLS New York region</a></li>' +
            '<li><a href="https://www.zillow.com/research/data/">Zillow rent index</a></li>' +
          '</ul></div>' +
          // Code, not pages. About lives in Reference and was listed twice.
          '<div><h2 class="footer-head">Project</h2><ul>' +
            '<li><a href="https://github.com/jaramana/paygap.publicworks.nyc">Source on GitHub</a></li>' +
            '<li><a href="https://github.com/jaramana/paygap.publicworks.nyc/issues">Report an error</a></li>' +
          '</ul></div>' +
        '</div>' +
        // The disclaimer, word for word as it appears in the home page banner.
        // One sentence, in one place in the source of each project, so the two
        // can never drift apart. Only the agency changes between projects.
        '<p class="colophon"><strong>This is not an official product.</strong> ' +
          'It is an independent initiative, not affiliated with, endorsed by, ' +
          'or produced by the <a href="https://www.nyc.gov/site/opa/index.page">' +
          'Office of Payroll Administration</a> or the City of New York. ' +
          'Please refer to them for authoritative information.</p>' +
        // The portfolio mark, below everything and outside the columns. It is
        // a filing cabinet, not a section of this site, so it is announced
        // once at the foot rather than filed among the site's own pages.
        '<p class="portfolio">A <a href="https://publicworks.nyc/">publicworks.nyc</a> project.</p>' +
        '</div>';
    }
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { node.appendChild(c); });
    return node;
  }

  // Theme is applied before paint so a dark-mode reader never sees a
  // flash of the light palette.
  applyTheme(currentTheme());

  document.addEventListener('DOMContentLoaded', function () {
    buildChrome();
    initTheme();
  });

  // A status line, so the instrument reports what it is showing. Any element
  // with data-status gets it.
  function stampStatus() {
    var nodes = document.querySelectorAll('[data-status]');
    if (!nodes.length) return;
    load('citywide.json').then(function (d) {
      var m = d.meta;
      var txt = 'FY' + m.years[0] + '–' + m.years[1] + ' · ' +
        fmt.num(d.headline.headcount) + ' salaried · ' +
        m.n_titles.toLocaleString('en-US') + ' titles · ' +
        'FY' + m.base_year + ' dollars · built ' + m.generated;
      nodes.forEach(function (n) { n.textContent = txt; });
    }).catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', stampStatus);

  // The page for one title or agency, or the list of them without a slug.
  function page(scope, slug) {
    var p = scope === 'agency' ? 'agencies.html' : 'titles.html';
    return slug ? p + '?' + scope + '=' + encodeURIComponent(slug) : p;
  }

  // ---- Comparison basket --------------------------------------------

  // The titles or agencies picked for Compare, one list per scope, kept in
  // local storage so picks survive moving between pages. Anything showing
  // the basket listens for `pg-basket`. A change in another tab arrives as
  // a `storage` event and is passed on the same way.
  var BASKET_MAX = 6;
  var basketKey = function (scope) { return 'paygap-compare-' + (scope === 'agency' ? 'agency' : 'title'); };

  var basket = {
    max: BASKET_MAX,
    get: function (scope) {
      try {
        var v = JSON.parse(localStorage.getItem(basketKey(scope)) || '[]');
        return Array.isArray(v) ? v.slice(0, BASKET_MAX) : [];
      } catch (e) { return []; }
    },
    set: function (scope, list) {
      try { localStorage.setItem(basketKey(scope), JSON.stringify(list.slice(0, BASKET_MAX))); } catch (e) {}
      document.dispatchEvent(new CustomEvent('pg-basket', { detail: { scope: scope } }));
    },
    href: function (scope) {
      return 'compare.html?' + (scope === 'agency' ? 'agencies' : 'titles') + '=' + basket.get(scope).join(',');
    }
  };

  window.addEventListener('storage', function (ev) {
    if (ev.key && ev.key.indexOf('paygap-compare-') === 0) {
      document.dispatchEvent(new CustomEvent('pg-basket', { detail: { scope: ev.key.slice(15) } }));
    }
  });

  // ---- Histogram ----------------------------------------------------
  // Every title or agency as small bars, with one value marked. Bins run
  // from the 2nd to the 98th percentile, so one outlier does not squash the
  // rest; values beyond fall into the end bins. The picture repeats words
  // said nearby, so it is hidden from screen readers.

  function hist(vals, mine, o) {
    o = o || {};
    var NS = 'http://www.w3.org/2000/svg';
    var svgEl = function (tag, attrs) {
      var n = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (a) { n.setAttribute(a, attrs[a]); });
      return n;
    };
    var t = o.log ? function (v) { return Math.log10(Math.max(1, v)); } : function (v) { return v; };
    var sorted = vals.map(t).sort(function (a, b) { return a - b; });
    var lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.ceil(sorted.length * 0.98) - 1];
    if (hi <= lo) { lo = sorted[0]; hi = sorted[sorted.length - 1] || lo + 1; }
    var BINS = o.bins || 24, W = o.width || 132, H = o.height || 28, bins = new Array(BINS).fill(0);
    var at = function (v) { return Math.max(0, Math.min(1, (t(v) - lo) / (hi - lo || 1))); };
    vals.forEach(function (v) { bins[Math.min(BINS - 1, Math.floor(at(v) * BINS))]++; });
    var max = Math.max.apply(null, bins), bw = W / BINS;

    var svg = svgEl('svg', { class: 'peer-strip', viewBox: '0 0 ' + W + ' ' + H, width: W, height: H,
                             preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
    bins.forEach(function (c, i) {
      if (!c) return;
      var h = Math.max(1.5, c / max * (H - 3));
      svg.appendChild(svgEl('rect', { x: (i * bw + 0.5).toFixed(1), y: (H - h).toFixed(1),
        width: Math.max(1, bw - 1).toFixed(1), height: h.toFixed(1) }));
    });
    if (mine != null && !isNaN(mine)) {
      var x = Math.max(1.25, Math.min(W - 1.25, at(mine) * W));
      svg.appendChild(svgEl('line', { class: 'here', x1: x, x2: x, y1: 0, y2: H,
                                      'vector-effect': 'non-scaling-stroke' }));
    }
    return svg;
  }

  // Where one value sits among the rest, in words: "Higher than 75% of
  // titles", or the end words when it is the lowest or highest.
  function placing(vals, mine, noun, words) {
    words = words || ['Higher', 'lowest', 'highest'];
    var below = 0, above = 0;
    vals.forEach(function (v) { if (v < mine) below++; else if (v > mine) above++; });
    var tied = vals.length - below - above > 1;
    var end = function (w) {
      return tied ? 'Tied for ' + w : w.charAt(0).toUpperCase() + w.slice(1) + ' of ' + vals.length + ' ' + noun;
    };
    return !below ? end(words[1])
      : !above ? end(words[2])
      : words[0] + ' than ' + Math.max(1, Math.min(99, Math.round(below / vals.length * 100))) + '% of ' + noun;
  }

  window.PG = {
    fmt: fmt, load: load, fail: fail, formatter: formatter,
    param: param, setParam: setParam, el: el, page: page, basket: basket,
    hist: hist, placing: placing
  };
})();
