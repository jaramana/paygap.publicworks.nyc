/* City Payroll (paygap.publicworks.nyc) / trend chart
   ------------------------------------------------------------------
   Lines over fiscal years, with optional shaded bands between two
   series. Labels sit at the line ends instead of in a legend. The chart
   draws at the width of its box, so text keeps its set size on a phone
   as well as a desktop. */

(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var MAX_W = 680, MIN_W = 300;

  function el(tag, attrs, text) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function ok(v) { return v !== null && v !== undefined && !isNaN(v); }

  function niceStep(range, target) {
    var raw = range / (target || 4);
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var norm = raw / mag;
    return (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag;
  }

  // Push labels apart so none sit closer than `gap` px, keeping their order.
  function spread(items, gap, lo, hi) {
    items.sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < items.length; i++) {
      if (items[i].y - items[i - 1].y < gap) items[i].y = items[i - 1].y + gap;
    }
    var over = items.length ? items[items.length - 1].y - hi : 0;
    if (over > 0) items.forEach(function (it) { it.y -= over; });
    items.forEach(function (it) { if (it.y < lo) it.y = lo; });
    return items;
  }

  /* opts: {
       lines: [{ key, label, color, dashed, end(row) }],
       bands: [{ lo, hi, fill, opacity, loLabel(row), hiLabel(row) }],
       refs: [{ value, label }],
       yFormat, yZero, height, ariaLabel }
     `end` and the band labels return the text drawn at the right edge. */
  function trend(target, rows, o) {
    var host = typeof target === 'string' ? document.querySelector(target) : target;
    if (!host) return;
    host.innerHTML = '';
    host.classList.add('chart');

    var W = Math.max(MIN_W, Math.min(MAX_W, host.clientWidth || MAX_W));
    var H = o.height || +host.dataset.height || 240;
    var m = { t: 12, r: Math.min(150, W * 0.3), b: 28, l: 48 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var lines = o.lines || [], bands = o.bands || [];
    var fmt = o.yFormat || String;

    var refs = o.refs || [];
    var keys = lines.map(function (s) { return s.key; });
    bands.forEach(function (b) { keys.push(b.lo, b.hi); });
    var vals = refs.map(function (r) { return r.value; });
    rows.forEach(function (r) { keys.forEach(function (k) { if (ok(r[k])) vals.push(r[k]); }); });
    if (!vals.length) { host.innerHTML = '<p class="muted">No data to chart.</p>'; return; }

    var lo = o.yZero ? 0 : Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (lo === hi) { lo -= 1; hi += 1; }
    var step = niceStep(hi - lo, 4);
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;

    var xs = rows.map(function (r) { return r.fiscal_year; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var x = function (v) { return m.l + (x1 === x0 ? iw / 2 : (v - x0) / (x1 - x0) * iw); };
    var y = function (v) { return m.t + ih - (v - lo) / (hi - lo) * ih; };

    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img',
                          'aria-label': o.ariaLabel || 'Line chart' });

    var grid = el('g', { class: 'grid' }), axis = el('g', { class: 'axis' });
    for (var v = lo; v <= hi + 1e-9; v += step) {
      grid.appendChild(el('line', { x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v) }));
      axis.appendChild(el('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
    }
    var every = iw < 360 ? 3 : 2;
    xs.forEach(function (yr, i) {
      if (i % every && i !== xs.length - 1) return;
      axis.appendChild(el('text', { x: x(yr), y: H - 8, 'text-anchor': 'middle' }, "'" + String(yr).slice(2)));
    });
    svg.appendChild(grid); svg.appendChild(axis);

    var labels = [];

    bands.forEach(function (b) {
      var pts = rows.filter(function (r) { return ok(r[b.lo]) && ok(r[b.hi]); });
      if (!pts.length) return;
      var top = pts.map(function (r, i) { return (i ? 'L' : 'M') + x(r.fiscal_year) + ' ' + y(r[b.hi]); });
      var bot = pts.slice().reverse().map(function (r) { return 'L' + x(r.fiscal_year) + ' ' + y(r[b.lo]); });
      svg.appendChild(el('path', {
        d: top.join(' ') + ' ' + bot.join(' ') + ' Z',
        fill: b.fill || 'var(--series-1)', 'fill-opacity': b.opacity || 0.12
      }));
      var last = pts[pts.length - 1];
      var hiText = b.hiLabel && b.hiLabel(last), loText = b.loLabel && b.loLabel(last);
      if (hiText) labels.push({ y: y(last[b.hi]) + 4, text: hiText, cls: 'nx-lab-faint' });
      if (loText) labels.push({ y: y(last[b.lo]) + 4, text: loText, cls: 'nx-lab-faint' });
    });

    // A reader's own value, as a flat dashed line across every year.
    refs.forEach(function (r) {
      svg.appendChild(el('line', { class: 'ref-line', x1: m.l, x2: m.l + iw, y1: y(r.value), y2: y(r.value) }));
      labels.push({ y: y(r.value) + 4, text: r.label, cls: 'nx-lab-ref' });
    });

    lines.forEach(function (s) {
      var pts = rows.filter(function (r) { return ok(r[s.key]); });
      if (!pts.length) return;
      var path = el('path', {
        class: 'series-line', stroke: s.color,
        d: pts.map(function (r, i) {
          return (i ? 'L' : 'M') + x(r.fiscal_year).toFixed(1) + ' ' + y(r[s.key]).toFixed(1);
        }).join(' ')
      });
      if (s.dashed) path.setAttribute('stroke-dasharray', '5 4');
      svg.appendChild(path);
      pts.forEach(function (r) {
        var hit = el('circle', { cx: x(r.fiscal_year), cy: y(r[s.key]), r: 8, fill: 'transparent' });
        hit.appendChild(el('title', {}, 'FY' + r.fiscal_year + ' · ' + s.label + ': ' + fmt(r[s.key])));
        svg.appendChild(hit);
      });
      var last = pts[pts.length - 1];
      svg.appendChild(el('circle', { class: 'dot', cx: x(last.fiscal_year), cy: y(last[s.key]), r: 3.5, fill: s.color }));
      labels.push({
        y: y(last[s.key]) + 4, color: s.color,
        text: s.end ? s.end(last) : s.label + ' ' + fmt(last[s.key])
      });
    });

    spread(labels, 15, m.t + 4, m.t + ih + 4).forEach(function (l) {
      var t = el('text', { x: m.l + iw + 10, y: l.y, class: l.cls || 'nx-lab' }, l.text);
      if (l.color) t.setAttribute('fill', l.color);
      svg.appendChild(t);
    });

    host.appendChild(svg);
  }

  window.PGNext = { trend: trend };
})();
