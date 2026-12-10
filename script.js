(() => {
  'use strict';

  const API = 'https://dummyjson.com';   // open test API (CORS enabled, no key)
  const KEY = 'taskflow.tasks.v1';
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const CATS = {
    work:     { label: 'Work',     desc: 'Move your work forward.' },
    health:   { label: 'Health',   desc: 'Small steps for a healthier day.' },
    personal: { label: 'Personal', desc: 'Take a moment for yourself.' },
    learning: { label: 'Learning', desc: 'Make a little progress today.' },
    mindful:  { label: 'Mindful',  desc: 'Take a quiet moment to reset.' }
  };
  const SEED = [
    ['Outline the project proposal', 'work', false], ['Take a 20-minute walk', 'health', true],
    ['Pick up groceries', 'personal', false], ['Send the weekly update', 'work', true],
    ['Read 20 pages', 'personal', true], ['Refill the water bottle', 'health', true]
  ];
  const FALLBACK = [
    ['Do 50 push-ups', 'health', 'Split it into sets at your own pace.', 'i-dumbbell'],
    ['Finish homework', 'learning', 'Wrap up your current assignment.', 'i-cap'],
    ['Read 20 pages', 'personal', 'Pick up where you left off.', 'i-book'],
    ['Meditate 10 min', 'mindful', 'Take a quiet moment to reset.', 'i-leaf'],
    ['Drink 2L water', 'health', 'Stay hydrated throughout the day.', 'i-drop'],
    ['Walk 5000 steps', 'health', 'Get outside for a brisk walk.', 'i-walk']
  ].map(([text, cat, desc, icon]) => ({ text, cat, desc, icon }));

  /* ---------- helpers ---------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function icon(id) {
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#' + id);
    s.appendChild(u); return s;
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const norm = (s) => s.trim().replace(/\s+/g, ' ');

  function classify(text) {
    const t = text.toLowerCase();
    if (/meditat|mindful|breath|relax|journal|gratitude|calm|медит|дыш/.test(t)) return 'mindful';
    if (/walk|run\b|jog|water|push-?up|gym|exercise|workout|yoga|sleep|stretch|vitamin|swim|bike|cycl|steps|hike|dance|sport|fruit|vegetable|health|зарядк|вод[уы]|бег|спорт|прогулк/.test(t)) return 'health';
    if (/learn|study|homework|course|lesson|language|memori[sz]e|school|exam|учи|урок|курс|экзамен/.test(t)) return 'learning';
    if (/project|report|email|e-mail|meeting|client|proposal|deadline|update|invoice|code|office|presentation|work\b|проект|отч[её]т|встреч|работ|письм/.test(t)) return 'work';
    return 'personal';
  }
  function iconFor(text, cat) {
    const t = text.toLowerCase();
    if (cat === 'health') return /water|drink|вод/.test(t) ? 'i-drop' : /walk|run|jog|steps|hike|прогулк|бег/.test(t) ? 'i-walk' : 'i-dumbbell';
    return { learning: 'i-cap', mindful: 'i-leaf', work: 'i-brief', personal: 'i-book' }[cat];
  }

  /* ---------- state ---------- */
  let tasks = load();
  let filter = 'all';
  let sugs = [];
  let focusId = null;

  function load() {
    try {
      const a = JSON.parse(localStorage.getItem(KEY));
      if (Array.isArray(a)) {
        return a.filter((t) => t && typeof t.text === 'string' && t.text.trim())
          .map((t) => ({ id: String(t.id || uid()), text: t.text, cat: CATS[t.cat] ? t.cat : 'personal', done: !!t.done, rid: t.rid }));
      }
    } catch (e) { /* ignore corrupt storage */ }
    return SEED.map(([text, cat, done], i) => ({ id: 's' + (i + 1), text, cat, done }));
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(tasks)); } catch (e) { /* private mode */ } }

  /* ---------- API ---------- */
  function setSync(state) {
    const s = $('#sync');
    s.className = 'sync' + (state === 'ok' ? '' : state === 'wait' ? ' wait' : ' off');
    $('#syncText').textContent = state === 'ok' ? 'Live sync' : state === 'wait' ? 'Connecting…' : 'Offline';
  }
  async function api(path, opts = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(API + path, {
        ...opts, signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' }
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      setSync('ok');
      return await res.json();
    } catch (e) {
      setSync('off');
      throw e;
    } finally { clearTimeout(timer); }
  }

  /* ---------- tasks ---------- */
  const list = $('#taskList'), input = $('#taskInput'), form = $('#addForm');

  function taskEl(t) {
    const li = el('li', 'task' + (t.done ? ' done' : '')); li.dataset.id = t.id;
    const cb = el('input', 'check'); cb.type = 'checkbox'; cb.id = 'c-' + t.id; cb.checked = t.done; cb.dataset.id = t.id;
    const box = el('label', 'box'); box.htmlFor = cb.id; box.setAttribute('aria-hidden', 'true'); box.appendChild(icon('i-check'));
    const txt = el('label', 'text', t.text); txt.htmlFor = cb.id;
    const chip = el('span', 'chip c-' + t.cat, CATS[t.cat].label);
    const del = el('button', 'del'); del.type = 'button'; del.dataset.del = t.id;
    del.setAttribute('aria-label', 'Delete task: ' + t.text); del.appendChild(icon('i-trash'));
    li.append(cb, box, txt, chip, del);
    return li;
  }

  function render() {
    const total = tasks.length, done = tasks.filter((t) => t.done).length;
    const vis = tasks.filter((t) => filter === 'all' || (filter === 'done' ? t.done : !t.done));
    let nodes;
    if (vis.length) nodes = vis.map(taskEl);
    else {
      const msg = !total ? 'No tasks yet — add your first one above.'
        : filter === 'done' ? 'No completed tasks yet.' : 'Nothing left to do. Nice work!';
      nodes = [el('li', 'empty', msg)];
    }
    list.replaceChildren(...nodes);
    const pct = total ? Math.round((done / total) * 100) : 0;
    $('#statTitle').textContent = `${done} of ${total} completed`;
    $('#statShow').textContent = `Showing ${vis.length} of ${total} tasks`;
    $('#statFill').style.width = pct + '%';
    $('#statBar').setAttribute('aria-valuenow', pct);
    document.querySelectorAll('.filters button').forEach((b) => {
      const on = b.dataset.filter === filter;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
    });
    if (focusId) { const c = document.getElementById('c-' + focusId); if (c) c.focus(); focusId = null; }
    updateSugButtons();
  }

  function addTask(text, cat, rid) {
    text = norm(text).slice(0, 120);
    if (!text) return false;
    const t = { id: uid(), text, cat: cat || classify(text), done: false };
    if (rid) t.rid = rid;
    tasks.unshift(t); filter = 'all';
    save(); render();
    api('/todos/add', { method: 'POST', body: JSON.stringify({ todo: text, completed: false, userId: 1 }) }).catch(() => {});
    return true;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!addTask(input.value)) {
      input.classList.remove('err'); void input.offsetWidth; input.classList.add('err');
      input.focus(); toast('Type a task first'); return;
    }
    input.value = ''; input.focus(); toast('Task added');
  });

  list.addEventListener('change', (e) => {
    const cb = e.target.closest('.check'); if (!cb) return;
    const t = tasks.find((x) => x.id === cb.dataset.id); if (!t) return;
    t.done = cb.checked; focusId = t.id; save(); render();
    if (t.rid) api('/todos/' + t.rid, { method: 'PUT', body: JSON.stringify({ completed: t.done }) }).catch(() => {});
  });

  list.addEventListener('click', (e) => {
    const b = e.target.closest('.del'); if (!b) return;
    const id = b.dataset.del, li = b.closest('.task');
    const t = tasks.find((x) => x.id === id); if (!t) return;
    b.disabled = true; li.classList.add('removing');
    setTimeout(() => {
      tasks = tasks.filter((x) => x.id !== id); save(); render(); toast('Task deleted');
    }, 180);
    if (t.rid) api('/todos/' + t.rid, { method: 'DELETE' }).catch(() => {});
  });

  document.querySelector('.filters').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-filter]'); if (!b) return;
    filter = b.dataset.filter; render();
  });

  window.addEventListener('storage', (e) => { if (e.key === KEY) { tasks = load(); render(); } });

  /* ---------- suggestions ---------- */
  const grid = $('#sgrid'), refreshBtn = $('#refresh'), note = $('#apiNote');

  function toSug(item) {
    const raw = norm(String(item.todo || ''));
    const text = raw.charAt(0).toUpperCase() + raw.slice(1);
    const cat = classify(text);
    return { text, cat, desc: CATS[cat].desc, icon: iconFor(text, cat), rid: item.id };
  }

  function renderSugs() {
    grid.replaceChildren(...sugs.map((s, i) => {
      const c = el('article', 's-card c-' + s.cat);
      const ic = el('div', 's-icon'); ic.appendChild(icon(s.icon));
      const b = el('button', 's-add'); b.type = 'button'; b.dataset.i = i;
      c.append(ic, el('span', 's-cat', CATS[s.cat].label), el('h3', 's-title', s.text), el('p', 's-desc', s.desc), b);
      return c;
    }));
    updateSugButtons();
  }

  function updateSugButtons() {
    const have = new Set(tasks.map((t) => t.text.toLowerCase()));
    grid.querySelectorAll('.s-add').forEach((b) => {
      const s = sugs[b.dataset.i]; if (!s) return;
      const added = have.has(s.text.toLowerCase());
      if (b.dataset.added === String(added)) return;
      b.dataset.added = String(added); b.disabled = added;
      b.replaceChildren(icon(added ? 'i-check' : 'i-plus'), document.createTextNode(added ? 'Added' : 'Add to my list'));
    });
  }

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.s-add'); if (!b || b.disabled) return;
    const s = sugs[b.dataset.i]; if (!s) return;
    addTask(s.text, s.cat, s.rid); toast('Added: ' + s.text);
  });

  async function loadSuggestions() {
    refreshBtn.disabled = true; refreshBtn.classList.add('spin');
    grid.setAttribute('aria-busy', 'true');
    grid.replaceChildren(...Array.from({ length: 6 }, () => el('div', 'skel')));
    setSync('wait');
    try {
      const skip = Math.floor(Math.random() * 240);
      const data = await api(`/todos?limit=6&skip=${skip}`);
      const items = (data.todos || []).filter((x) => x && x.todo).slice(0, 6);
      if (!items.length) throw new Error('empty response');
      sugs = items.map(toSug);
      note.hidden = true; note.textContent = '';
    } catch (e) {
      sugs = FALLBACK;
      note.textContent = 'Could not reach the API — showing saved ideas. Press refresh to try again.';
      note.hidden = false;
    } finally {
      refreshBtn.disabled = false; refreshBtn.classList.remove('spin');
      grid.removeAttribute('aria-busy');
    }
    renderSugs();
  }
  refreshBtn.addEventListener('click', loadSuggestions);

  /* ---------- toast, nav, demo ---------- */
  let tt;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2400);
  }

  document.querySelectorAll('[data-start]').forEach((a) =>
    a.addEventListener('click', () => setTimeout(() => input.focus({ preventScroll: true }), 450)));

  let demoBusy = false;
  $('#demoBtn').addEventListener('click', async () => {
    if (demoBusy) return;
    demoBusy = true;
    $('#tasks').scrollIntoView({ behavior: 'smooth' });
    await sleep(600);
    if (!input.value.trim()) {
      input.focus({ preventScroll: true });
      for (const ch of 'Plan tomorrow') { input.value += ch; await sleep(60); }
      await sleep(300);
      form.requestSubmit();
    } else input.focus({ preventScroll: true });
    demoBusy = false;
  });

  /* ---------- init ---------- */
  render();
  loadSuggestions();
})();
