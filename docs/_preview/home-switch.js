/* Temporary review switch for the home page. Remove once the owner picks.
   Hero: photo or none. Cards: the pay-against-prices race, or the three
   big numbers from before 26 November. */
document.addEventListener('DOMContentLoaded', function () {
  var KEY = 'paygap-home-review';
  var race = document.getElementById('race'), before = document.getElementById('bigs3');
  if (!race || !before) return;
  var state = { hero: 'photo', cards: 'race' };
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}

  var raceH = null, raceSub = null;
  var bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:1rem;bottom:1rem;z-index:50;display:flex;flex-wrap:wrap;gap:.5rem;padding:.35rem .5rem;' +
    'background:var(--paper-raised);border:1px solid var(--rule-strong);border-radius:3px;' +
    'box-shadow:var(--shadow);font-size:.82rem;align-items:center';

  function apply() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    document.body.classList.toggle('hero-off', state.hero === 'none');
    var h = document.getElementById('race-h'), sub = document.getElementById('race-sub');
    if (raceH === null && h.textContent !== 'Pay against prices') { raceH = h.textContent; raceSub = sub.textContent; }
    race.hidden = state.cards !== 'race';
    before.hidden = state.cards === 'race';
    if (state.cards === 'race') {
      if (raceH) { h.textContent = raceH; sub.textContent = raceSub; }
    } else {
      h.textContent = 'What the payroll shows';
      sub.textContent = 'Large titles have 1,000 or more people. Open one to see the working.';
    }
    [].forEach.call(bar.querySelectorAll('button'), function (b) {
      var on = state[b.dataset.k] === b.value;
      b.setAttribute('aria-pressed', String(on));
      b.style.background = on ? 'var(--blue)' : 'none';
      b.style.color = on ? '#fff' : 'var(--ink)';
    });
  }
  [['hero', 'Hero', [['photo', 'Photo'], ['none', 'None']]],
   ['cards', 'Cards', [['race', 'New'], ['before', 'Before']]]].forEach(function (g) {
    var lab = document.createElement('span');
    lab.textContent = g[1];
    lab.style.cssText = 'font-weight:700;color:var(--ink-soft);margin-left:.25rem';
    bar.appendChild(lab);
    g[2].forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button'; b.value = o[0]; b.dataset.k = g[0]; b.textContent = o[1];
      b.style.cssText = 'font:inherit;border:0;padding:.3rem .65rem;border-radius:2px;cursor:pointer';
      b.onclick = function () { state[g[0]] = o[0]; apply(); };
      bar.appendChild(b);
    });
  });
  document.body.appendChild(bar);
  apply();
  // The race header is written once the data loads; pick it up then.
  new MutationObserver(function () { if (state.cards === 'race') { raceH = null; apply(); } })
    .observe(document.getElementById('race'), { childList: true });
});
