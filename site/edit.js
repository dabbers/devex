/* dabberz site annotation mode.
 *
 * Loaded only when the URL carries ?edit, so an ordinary visitor never
 * downloads it and never sees any of it. Tap any piece of copy, say what you
 * want changed, and it collects the notes into a brief you can hand to an
 * agent. It changes nothing on its own: there is no token here, nothing is
 * saved to the server, and the page itself is never modified.
 *
 * Notes survive a reload via localStorage, because the likeliest way to lose
 * them is a phone call arriving halfway through.
 */
(function () {
  'use strict';

  var KEY = 'dbz.edit.notes.' + location.pathname;
  var notes = [];
  try { notes = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { notes = []; }
  if (!Array.isArray(notes)) notes = [];

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(notes)); } catch (e) { /* private mode */ }
  }

  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    // textContent throughout: a note is the author's own input and never
    // reaches an HTML sink, the same rule the signup fallback follows.
    if (text != null) n.textContent = text;
    return n;
  };

  function squash(s) { return (s || '').replace(/\s+/g, ' ').trim(); }
  function clip(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  /* Which block is this, in words a person can act on. */
  function describe(node) {
    var section = '';
    var scope = node.closest('section, .hero, footer, header');
    if (scope) {
      var h = scope.querySelector('h1, h2');
      if (h && h !== node) section = squash(h.textContent);
    }
    return { section: clip(section, 60), tag: node.tagName.toLowerCase() };
  }

  var SELECTOR = 'h1, h2, h3, h4, p, li, figcaption, blockquote, label, dt, dd';
  /* Scanned from the body rather than from a named wrapper: the page is a
     sequence of sections with no <main>, and keying off the markup's shape
     would silently find nothing the next time it is rebuilt. */
  function targets() {
    var out = [];
    var found = document.body.querySelectorAll(SELECTOR);
    for (var i = 0; i < found.length; i++) {
      var n = found[i];
      if (n.closest('#dbz-edit')) continue;           // our own UI
      if (!squash(n.textContent)) continue;            // empty
      if (n.querySelector(SELECTOR)) continue;         // a wrapper, not a leaf
      out.push(n);
    }
    return out;
  }

  /* ---- UI ------------------------------------------------------------- */

  var panel, list, count, composer, current = null;

  function render() {
    count.textContent = String(notes.length);
    panel.setAttribute('data-empty', notes.length ? 'no' : 'yes');
    while (list.firstChild) list.removeChild(list.firstChild);
    notes.forEach(function (note, i) {
      var li = el('li', 'dbz-note');
      var where = el('div', 'dbz-note-where', (note.section ? note.section + ' · ' : '') + note.tag);
      var was = el('div', 'dbz-note-was', '“' + clip(note.current, 90) + '”');
      var want = el('div', 'dbz-note-want', note.request);
      var del = el('button', 'dbz-note-del', 'Remove');
      del.type = 'button';
      del.setAttribute('aria-label', 'Remove note ' + (i + 1));
      del.addEventListener('click', function () { notes.splice(i, 1); save(); render(); });
      li.appendChild(where); li.appendChild(was); li.appendChild(want); li.appendChild(del);
      list.appendChild(li);
    });
  }

  function brief() {
    var lines = ['dabberz site — edit brief',
                 'Page: ' + location.pathname,
                 'Date: ' + new Date().toISOString().slice(0, 10), ''];
    notes.forEach(function (n, i) {
      lines.push((i + 1) + '. ' + (n.section ? 'In “' + n.section + '” — ' : '') + n.tag.toUpperCase());
      lines.push('   Current: ' + n.current);
      lines.push('   Change:  ' + n.request);
      lines.push('');
    });
    return lines.join('\n');
  }

  function openComposer(node) {
    current = node;
    var d = describe(node);
    composer.querySelector('.dbz-c-where').textContent =
      (d.section ? d.section + ' · ' : '') + d.tag;
    composer.querySelector('.dbz-c-text').textContent = clip(squash(node.textContent), 220);
    var ta = composer.querySelector('textarea');
    ta.value = '';
    composer.hidden = false;
    document.querySelectorAll('.dbz-sel').forEach(function (n) { n.classList.remove('dbz-sel'); });
    node.classList.add('dbz-sel');
    ta.focus();
  }

  function closeComposer() {
    composer.hidden = true;
    if (current) current.classList.remove('dbz-sel');
    current = null;
  }

  function commit() {
    var ta = composer.querySelector('textarea');
    var request = squash(ta.value);
    if (!request || !current) { closeComposer(); return; }
    var d = describe(current);
    notes.push({ section: d.section, tag: d.tag, current: squash(current.textContent), request: request });
    save(); render(); closeComposer();
  }

  function build() {
    panel = el('div', null); panel.id = 'dbz-edit';

    var bar = el('div', 'dbz-bar');
    var title = el('span', 'dbz-title', 'Edit notes');
    count = el('span', 'dbz-count', '0');
    var copy = el('button', 'dbz-btn dbz-btn--go', 'Copy brief'); copy.type = 'button';
    var clear = el('button', 'dbz-btn', 'Clear'); clear.type = 'button';
    var done = el('button', 'dbz-btn', 'Exit'); done.type = 'button';
    bar.appendChild(title); bar.appendChild(count);
    bar.appendChild(copy); bar.appendChild(clear); bar.appendChild(done);

    list = el('ul', 'dbz-list');

    composer = el('div', 'dbz-composer'); composer.hidden = true;
    composer.appendChild(el('div', 'dbz-c-where', ''));
    composer.appendChild(el('div', 'dbz-c-text', ''));
    var ta = document.createElement('textarea');
    ta.rows = 3; ta.placeholder = 'What should change here?';
    ta.setAttribute('aria-label', 'What should change here?');
    composer.appendChild(ta);
    var row = el('div', 'dbz-c-row');
    var add = el('button', 'dbz-btn dbz-btn--go', 'Add note'); add.type = 'button';
    var cancel = el('button', 'dbz-btn', 'Cancel'); cancel.type = 'button';
    row.appendChild(add); row.appendChild(cancel);
    composer.appendChild(row);

    panel.appendChild(bar); panel.appendChild(list); panel.appendChild(composer);
    document.body.appendChild(panel);

    add.addEventListener('click', commit);
    cancel.addEventListener('click', closeComposer);
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); commit(); }
      if (e.key === 'Escape') closeComposer();
    });

    copy.addEventListener('click', function () {
      if (!notes.length) { copy.textContent = 'Nothing yet'; setTimeout(function () { copy.textContent = 'Copy brief'; }, 1200); return; }
      var text = brief();
      var done2 = function () { copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = 'Copy brief'; }, 1400); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done2, function () { fallbackCopy(text, done2); });
      } else { fallbackCopy(text, done2); }
    });

    clear.addEventListener('click', function () {
      if (!notes.length) return;
      notes.length = 0; save(); render();
    });

    done.addEventListener('click', function () {
      var u = new URL(location.href); u.searchParams.delete('edit'); location.href = u.toString();
    });
  }

  function fallbackCopy(text, after) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); after(); } catch (e) { /* nothing to do */ }
    document.body.removeChild(ta);
  }

  function arm() {
    targets().forEach(function (n) {
      n.classList.add('dbz-target');
      n.setAttribute('tabindex', '0');
      n.setAttribute('role', 'button');
      n.addEventListener('click', function (e) {
        if (e.target.closest('a, button, input, textarea')) return; // let real controls work
        e.preventDefault(); e.stopPropagation(); openComposer(n);
      });
      n.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openComposer(n); }
      });
    });
  }

  function stylesheet() {
    var l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = '/edit.css';
    document.head.appendChild(l);
  }

  function start() {
    stylesheet(); build(); arm(); render();
    document.documentElement.classList.add('dbz-editing');
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeComposer(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
