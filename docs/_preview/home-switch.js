/* Temporary switch between home layouts. Remove once the owner picks one. */
document.addEventListener('DOMContentLoaded', function () {
  var KEY = 'paygap-home-layout-v2';
  var six = document.getElementById('bigs'), three = document.getElementById('bigs3');
  if (!six || !three) return;
  var bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:1rem;bottom:1rem;z-index:50;display:flex;gap:.25rem;padding:.3rem;' +
    'background:var(--paper-raised);border:1px solid var(--rule-strong);border-radius:3px;' +
    'box-shadow:var(--shadow);font-size:.82rem';
  var opts = [['three', '4 · Three'], ['stack', '1 · Stack'], ['grid', '2 · Grid'], ['lead', '3 · Lead']];
  function set(v) {
    localStorage.setItem(KEY, v);
    three.hidden = v !== 'three';
    six.hidden = v === 'three';
    if (v !== 'three') six.className = 'bigs bigs--' + v;
    var sub = document.getElementById('bigs-sub'), on = v === 'three' ? three : six;
    if (on.dataset.sub) sub.textContent = on.dataset.sub;
    [].forEach.call(bar.children, function (b) {
      var pressed = b.value === v;
      b.setAttribute('aria-pressed', String(pressed));
      b.style.background = pressed ? 'var(--blue)' : 'none';
      b.style.color = pressed ? '#fff' : 'var(--ink)';
    });
  }
  opts.forEach(function (o) {
    var b = document.createElement('button');
    b.type = 'button'; b.value = o[0]; b.textContent = o[1];
    b.style.cssText = 'font:inherit;border:0;padding:.35rem .75rem;border-radius:2px;cursor:pointer';
    b.onclick = function () { set(o[0]); };
    bar.appendChild(b);
  });
  document.body.appendChild(bar);
  set(localStorage.getItem(KEY) === null ? 'three' : localStorage.getItem(KEY));
});
