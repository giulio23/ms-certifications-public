/*
 * Choice types (single, multiple, truefalse) keep the pages' own option buttons; their response is an array of
 *   dropdown / yesno : segments[{label, choices[], answer}]   response = chosen choice index per row (null = none)
 *   buildlist        : options[] + order[] (option indexes)    response = option indexes in the answer area
 *   match            : tiles[] + segments[{label, answer}]     response = tile index per target (drag-and-drop matching)
 * plus exhibit images (click to enlarge), the case-study scenario box and the "answer key doubtful" note.
 */
const QT = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = s => esc(s).replace(/`([^`]+)`/g, '<code class="px-1 rounded bg-gray-100 text-[0.92em]">$1</code>').replace(/\n/g, '<br>');
  const CHOICE = new Set(['single', 'multiple', 'truefalse']);
  const sortNum = a => [...a].sort((x, y) => x - y);

  const fmt = (q, s) => q.sourceBank === 'bankc' ? md(s) : (s ?? '');
  const isChoice = q => CHOICE.has(q.type);
  const blank = q => isChoice(q) ? [] : q.type === 'buildlist' ? [] : q.segments.map(() => null);
  const answered = (q, r) => {
    if (!r) return false;
    if (isChoice(q) || q.type === 'buildlist') return r.length > 0;
    return r.every(v => v !== null && v !== undefined);
  };
  const grade = (q, r) => {
    if (!answered(q, r)) return false;
    if (isChoice(q)) return sortNum(r).join() === sortNum(q.correct).join();
    if (q.type === 'buildlist') return r.length === q.order.length && r.every((v, i) => v === q.order[i]);
    return q.segments.every((s, k) => r[k] === s.answer);
  };
  const chip = q => ({ multiple: 'Select all that apply', dropdown: 'Select one answer per row', yesno: 'Select Yes or No for each statement',
    buildlist: 'Move the options into the answer area in the correct order. Not every option is used.',
    match: 'Drag each value to the correct target (or tap a value, then a target). Each value may be used once, more than once, or not at all.' }[q.type] || '');

  // Plain-text correct answer (copy helper, review).
  function answerText(q) {
    if (isChoice(q)) return q.correct.map(i => q.options[i]).join(' | ');
    if (q.type === 'buildlist') return q.order.map((i, n) => `${n + 1}. ${q.options[i]}`).join('  ');
    return q.segments.map(s => `${s.label} => ${s.choices[s.answer]}`).join('  |  ');
  }

  // Non-choice body. opts: { done, onChange(resp) }. Re-renders itself on every change.
  function renderBody(q, el, resp, opts) {
    const done = !!opts.done;
    const rowCls = st => 'p-3 rounded-xl border ' + (st === 'ok' ? 'border-emerald-300 bg-emerald-50' : st === 'bad' ? 'border-red-300 bg-red-50' : 'border-gray-200');
    const fb = (ok, right) => done ? `<div class="mt-1 text-xs font-medium ${ok ? 'text-emerald-700' : 'text-red-700'}">${ok ? '✓ Correct' : '✕ Correct answer: ' + md(right)}</div>` : '';
    if (q.type === 'dropdown') {
      el.innerHTML = q.segments.map((s, k) => {
        const st = done ? (resp[k] === s.answer ? 'ok' : 'bad') : '';
        return `<div class="${rowCls(st)}"><div class="text-sm text-gray-700 mb-2">${md(s.label)}</div>
          <select data-k="${k}" ${done ? 'disabled' : ''} class="qt-dd w-full text-sm border border-gray-300 rounded-lg px-3 py-2"><option value="">Select...</option>
          ${s.choices.map((c, i) => `<option value="${i}"${resp[k] === i ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>${fb(st === 'ok', s.choices[s.answer])}</div>`;
      }).join('');
      el.querySelectorAll('.qt-dd').forEach(sel => sel.onchange = () => { const r = [...resp]; r[+sel.dataset.k] = sel.value === '' ? null : +sel.value; opts.onChange(r); });
      return;
    }
    if (q.type === 'match') {
      // Drag-and-drop matching: a pool of value tiles (always available, reusable) and one slot per target.
      // Mouse: drag a tile onto a slot. Touch/keyboard: tap a tile to pick it up, then tap a slot. × clears a slot.
      const tiles = q.tiles || q.segments[0].choices;
      if (el.dataset.pickq !== String(q.id)) { el.dataset.pickq = String(q.id); el.dataset.pick = ''; }   // a picked-up tile never carries over to another question
      const picked = el.dataset.pick === undefined || el.dataset.pick === '' ? null : +el.dataset.pick;
      const tile = i => `<button type="button" class="qt-tile px-3 py-1.5 rounded-lg border text-sm ${picked === i ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-300' : 'border-gray-300 bg-white hover:border-blue-400'}" draggable="${!done}" data-i="${i}" ${done ? 'disabled' : ''}>${md(tiles[i])}</button>`;
      el.innerHTML = `<div class="text-xs font-semibold text-gray-400 mb-2">VALUES</div>
        <div class="flex flex-wrap gap-2 p-3 mb-4 rounded-xl border border-dashed border-gray-300 bg-gray-50">${tiles.map((_, i) => tile(i)).join('')}</div>
        <div class="text-xs font-semibold text-gray-400 mb-2">ANSWER AREA</div><div class="space-y-2">` +
        q.segments.map((s, k) => {
          const st = done ? (resp[k] === s.answer ? 'ok' : 'bad') : '';
          const v = resp[k];
          const slot = v === null || v === undefined
            ? `<span class="text-xs text-gray-400">${picked !== null ? 'Tap to place here' : 'Drop a value here'}</span>`
            : `<span class="font-medium text-gray-800">${md(tiles[v])}</span>${done ? '' : `<button type="button" data-clr="${k}" aria-label="Clear" class="qt-clr ml-2 px-2 rounded bg-gray-100 text-gray-500">×</button>`}`;
          return `<div class="${rowCls(st)}"><div class="flex flex-col sm:flex-row sm:items-center gap-2"><div class="flex-1 text-sm text-gray-700">${md(s.label)}</div>
            <div class="qt-slot sm:w-64 min-h-10 flex items-center justify-between px-3 py-2 rounded-lg border-2 border-dashed ${v === null || v === undefined ? 'border-gray-300' : 'border-blue-300 bg-blue-50/50'} ${done ? '' : 'cursor-pointer'}" data-k="${k}">${slot}</div></div>${fb(st === 'ok', tiles[s.answer])}</div>`;
        }).join('') + '</div>';
      if (done) { el.dataset.pick = ''; return; }
      const place = (k, i) => { el.dataset.pick = ''; const r = [...resp]; r[k] = i; opts.onChange(r); };
      el.querySelectorAll('.qt-tile').forEach(b => {
        b.onclick = () => { el.dataset.pick = picked === +b.dataset.i ? '' : b.dataset.i; renderBody(q, el, resp, opts); };
        b.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', b.dataset.i));
      });
      el.querySelectorAll('.qt-clr').forEach(b => b.onclick = e => { e.stopPropagation(); const r = [...resp]; r[+b.dataset.clr] = null; opts.onChange(r); });
      el.querySelectorAll('.qt-slot').forEach(z => {
        z.onclick = () => { if (picked !== null) place(+z.dataset.k, picked); };
        z.addEventListener('dragover', e => e.preventDefault());
        z.addEventListener('drop', e => { e.preventDefault(); const raw = e.dataTransfer.getData('text/plain'); if (raw !== '') place(+z.dataset.k, +raw); });
      });
      return;
    }
    if (q.type === 'yesno') {
      const cols = q.segments[0].choices;
      el.innerHTML = `<div class="flex justify-end gap-6 pr-3 text-xs font-semibold text-gray-500">${cols.map(c => `<span class="w-8 text-center">${esc(c)}</span>`).join('')}</div>` +
        q.segments.map((s, k) => {
          const st = done ? (resp[k] === s.answer ? 'ok' : 'bad') : '';
          return `<div class="${rowCls(st)}"><div class="flex items-start gap-4"><div class="flex-1 text-sm text-gray-700">${md(s.label)}</div>
            <div class="flex gap-6">${s.choices.map((c, i) => `<label class="w-8 flex justify-center"><input type="radio" class="qt-yn w-4 h-4" name="qt-yn-${k}" data-k="${k}" value="${i}" aria-label="${esc(c)}" ${resp[k] === i ? 'checked' : ''} ${done ? 'disabled' : ''}></label>`).join('')}</div></div>${fb(st === 'ok', s.choices[s.answer])}</div>`;
        }).join('');
      el.querySelectorAll('.qt-yn').forEach(inp => inp.onchange = () => { const r = [...resp]; r[+inp.dataset.k] = +inp.value; opts.onChange(r); });
      return;
    }
    // buildlist
    const avail = q.options.map((_, i) => i).filter(i => !resp.includes(i));
    const item = (i, pos) => {
      const inAns = pos !== null, st = done && inAns ? (q.order[pos] === i ? ' border-emerald-300 bg-emerald-50' : ' border-red-300 bg-red-50') : ' border-gray-200 bg-white';
      const ctl = done ? '' : inAns
        ? `<span class="flex gap-1"><button data-mv="-1" data-i="${i}" aria-label="Move up" class="qt-b px-2 rounded bg-gray-100">↑</button><button data-mv="1" data-i="${i}" aria-label="Move down" class="qt-b px-2 rounded bg-gray-100">↓</button><button data-rm data-i="${i}" aria-label="Remove" class="qt-b px-2 rounded bg-gray-100">×</button></span>`
        : `<button data-add data-i="${i}" aria-label="Add" class="qt-b px-2 rounded bg-gray-100">→</button>`;
      return `<div class="qt-item flex items-center gap-2 p-2 rounded-lg border text-sm${st}" draggable="${!done}" data-i="${i}">${inAns ? `<span class="w-5 text-xs font-semibold text-gray-400">${pos + 1}</span>` : ''}<span class="flex-1">${md(q.options[i])}</span>${ctl}</div>`;
    };
    el.innerHTML = `<div class="grid sm:grid-cols-2 gap-3">
      <div><div class="text-xs font-semibold text-gray-400 mb-2">AVAILABLE OPTIONS</div><div class="qt-zone min-h-16 space-y-2 p-2 rounded-xl border border-dashed border-gray-300" data-z="avail">${avail.map(i => item(i, null)).join('') || '<span class="text-xs text-gray-400">All options used</span>'}</div></div>
      <div><div class="text-xs font-semibold text-gray-400 mb-2">ANSWER AREA</div><div class="qt-zone min-h-16 space-y-2 p-2 rounded-xl border border-dashed border-gray-300" data-z="ans">${resp.map((i, p) => item(i, p)).join('') || '<span class="text-xs text-gray-400">Drag options here, or use →</span>'}</div></div></div>` +
      (done ? `<div class="mt-3 text-xs text-gray-600"><span class="font-semibold">Correct order:</span> ${q.order.map((i, n) => `${n + 1}. ${md(q.options[i])}`).join(' &nbsp; ')}</div>` : '');
    if (done) return;
    el.querySelectorAll('.qt-b').forEach(b => b.onclick = () => {
      const i = +b.dataset.i;
      if (b.hasAttribute('data-add')) return opts.onChange([...resp, i]);
      if (b.hasAttribute('data-rm')) return opts.onChange(resp.filter(x => x !== i));
      const k = resp.indexOf(i), j = k + +b.dataset.mv;
      if (j < 0 || j >= resp.length) return;
      const r = [...resp]; [r[k], r[j]] = [r[j], r[k]]; opts.onChange(r);
    });
    el.querySelectorAll('.qt-item').forEach(it => it.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', it.dataset.i)));
    el.querySelectorAll('.qt-zone').forEach(z => {
      z.addEventListener('dragover', e => e.preventDefault());
      z.addEventListener('drop', e => {
        e.preventDefault();
        const raw = e.dataTransfer.getData('text/plain'); if (raw === '') return;
        const i = +raw, r = resp.filter(x => x !== i);
        if (z.dataset.z === 'ans') {
          const before = [...z.querySelectorAll('.qt-item')].find(el2 => +el2.dataset.i !== i && e.clientY < el2.getBoundingClientRect().top + el2.offsetHeight / 2);
          const idx = before ? r.indexOf(+before.dataset.i) : r.length;
          r.splice(idx < 0 ? r.length : idx, 0, i);
        }
        opts.onChange(r);
      });
    });
  }

  // Exhibit image + case-study scenario, shown above the options.
  let caseTab = 0;
  function extrasHtml(q) {
    let h = '';
    const c = q.caseStudyId && typeof COMBINED_CASES !== 'undefined' ? COMBINED_CASES[q.caseStudyId] : null;
    if (c) {
      const sec = c.sections[caseTab] || c.sections[0];
      h += `<details class="qt-case mb-4 rounded-xl border border-indigo-200 bg-indigo-50/40" open><summary class="cursor-pointer px-4 py-2 text-sm font-semibold text-indigo-800">Case study: ${esc(c.title)}</summary>
        <div class="px-4 pb-3"><div class="flex flex-wrap gap-1 mb-2">${c.sections.map((s, i) => `<button data-t="${i}" class="qt-tab text-xs px-2 py-1 rounded ${i === caseTab ? 'bg-indigo-600 text-white' : 'bg-white border border-indigo-200 text-indigo-700'}">${esc(s.label)}</button>`).join('')}</div>
        <div class="text-sm text-gray-700 max-h-72 overflow-y-auto space-y-2">${sec.items.map(it => `<div><div class="font-semibold">${esc(it.title)}</div><div>${md(it.content)}</div></div>`).join('')}</div></div></details>`;
    }
    if (q.image) h += `<figure class="mb-4"><img class="qt-img max-w-full rounded-lg border border-gray-200 cursor-zoom-in" src="${esc(q.image.src)}" alt="${esc(q.image.alt)}"><figcaption class="text-xs text-gray-400 mt-1">${esc(q.image.alt || 'Exhibit')} · click to enlarge</figcaption></figure>`;
    return h;
  }
  function wireExtras(root, rerender) {
    const img = root.querySelector('.qt-img');
    if (img) img.onclick = () => {
      const z = document.createElement('div');
      z.className = 'fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out';
      z.innerHTML = `<img src="${img.src}" alt="${esc(img.alt)}" class="max-w-full max-h-full bg-white rounded">`;
      z.onclick = () => z.remove();
      document.body.appendChild(z);
    };
    root.querySelectorAll('.qt-tab').forEach(b => b.onclick = () => { caseTab = +b.dataset.t; rerender(); });
  }

  // Shown with the explanation when the keyed answer was checked and looks wrong.
  function doubtHtml(q) {
    const d = q.answerDoubtful;
    if (!d) return '';
    const head = d.verdict === 'wrong' ? 'The keyed answer looks wrong.' : d.verdict === 'dated' ? 'Dated: the product has changed.' : 'The keyed answer is doubtful.';
    return `<div class="mt-3 p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-sm"><strong>⚠ ${head}</strong> ${esc(d.reason || '')}` +
      (d.suggested ? `<div class="mt-1">Likely correct: <strong>${esc(d.suggested)}</strong></div>` : '') +
      (d.url ? `<div class="mt-1 text-xs">Check: <a class="underline" href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url)}</a>${d.checkedOnLearn ? '' : ' (not yet confirmed on the page)'}</div>` : '') + '</div>';
  }
  const originLabel = q => {
    if (!q.origin) return '';
    if (q.origin.caseStudy) return 'Case: ' + q.origin.caseStudy.replace(/^Ext /, '').replace(/ Analytics Platform$/, '');
    return (q.origin.module || '').replace(/ in Microsoft Fabric$/, '');
  };
  const issueHtml = q => q.issue ? `<div class="mt-3 p-3 rounded-xl border border-gray-300 bg-gray-50 text-gray-700 text-xs"><strong>Item problem:</strong> ${esc(q.issue)}</div>` : '';

  // Where a question comes from, for "Repeat: same question as ..." (needs COMBINED_QUESTIONS).
  let byId = null;
  const sourceLabel = id => {
    if (!byId) byId = new Map((typeof COMBINED_QUESTIONS !== 'undefined' ? COMBINED_QUESTIONS : []).map(q => [q.id, q]));
    const q = byId.get(id);
    if (!q) return id;
    if (q.sourceBank === 'bankb') return `Tests Set ${q.set}${q.setQuestion ? ' Q' + q.setQuestion : ''}`;
    if (q.sourceBank === 'bankc') return 'Ext' + (originLabel(q) ? ' (' + originLabel(q) + ')' : '');
    return q.sourceBank === 'microsoft-learn' ? 'Learn question' : 'Generated question';
  };

  // Pattern card from js/insights.js: deeper why, repeats, "don't confuse", exam tip + trap, link to the group.
  // opts.studyLink: false hides the "Study the N questions" link.
  const insightHtml = (q, opts = {}) => {
    if (typeof INSIGHTS === 'undefined' || !INSIGHTS.q[q.id]) return '';
    const x = INSIGHTS.q[q.id], g = INSIGHTS.groups[x.g];
    const n = g.ids.length;
    const confuse = x.confuse || g.confuse;
    const learn = (g.learn || []).map(u => `<a class="underline text-blue-500 hover:text-blue-700 break-all" href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https:\/\/learn\.microsoft\.com\/(en-us\/)?/, ''))}</a>`).join('<br>');
    return `<div class="qt-insight mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm leading-relaxed text-gray-800">
      <div class="flex flex-wrap items-baseline gap-x-2 mb-2"><span class="text-[10px] font-bold uppercase tracking-wider text-amber-700">Pattern</span><span class="font-semibold">${esc(g.title)}</span><span class="ml-auto text-xs text-gray-500">${n} question${n === 1 ? '' : 's'}</span></div>
      <p>${md(x.why)}</p>
      ${x.sameAs && x.sameAs.length ? `<p class="mt-2 text-xs text-gray-600"><strong>Repeat:</strong> same question as ${x.sameAs.map(sourceLabel).map(esc).join(', ')}.</p>` : ''}
      ${confuse ? `<p class="mt-2"><strong>Don't confuse:</strong> ${md(confuse)}</p>` : ''}
      ${x.keyDoubt ? `<div class="mt-2 p-2 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs"><strong>Answer key doubtful:</strong> ${md(x.keyDoubt)}</div>` : ''}
      <div class="mt-3 p-3 rounded-lg bg-white border border-amber-200"><strong>Exam tip:</strong> ${md(g.tip)}${g.trap ? `<div class="mt-1"><strong>Trap:</strong> ${md(g.trap)}</div>` : ''}</div>
      <details class="mt-2 text-xs text-gray-600"><summary class="cursor-pointer select-none">What this pattern tests${learn ? ' + Learn pages' : ''}</summary><p class="mt-1">${md(g.testing)}</p>${learn ? `<div class="mt-1">${learn}</div>` : ''}</details>
      ${opts.studyLink !== false && n > 1 ? `<a href="study.html?group=${encodeURIComponent(x.g)}&start=1" target="_blank" rel="noopener" class="inline-block mt-3 text-xs font-medium text-blue-600 hover:text-blue-800">Study the ${n} questions in this pattern &rarr;</a>` : ''}
    </div>`;
  };

  return { esc, md, fmt, isChoice, blank, answered, grade, chip, answerText, renderBody, extrasHtml, wireExtras, doubtHtml, issueHtml, originLabel, insightHtml, sourceLabel };
})();
