/*
 * Copyright (c) 2026 Giulio Stefanica. All rights reserved.
 * Microsoft-Learn questions are original work by Giulio Stefanica.
 */
let questions = [];
let currentIndex = 0;
let answers = {};          // index -> sorted array of selected option indices
let flagged = new Set();
let timerInterval = null;
let timeRemaining = 45 * 60;
let examStartTime = null;
let useTimer = true;
let instantFeedback = false;

const SOURCE_META = {
  'microsoft-learn': { label: 'Microsoft Learn', badge: 'bg-blue-100 text-blue-700', bar: 'bg-blue-500' },
  'bankb':    { label: 'Tests',    badge: 'bg-rose-100 text-rose-700', bar: 'bg-rose-500' },
  'bankc':        { label: 'Ext', badge: 'bg-indigo-100 text-indigo-700', bar: 'bg-indigo-500' },
};
let checkedQ = new Set();  // dropdown / yes-no / build-list questions revealed with Check (instant feedback)

// Study-guide sub-skills (bullet points). domain = first digit.
const SUBSKILLS = {
  '1.1': "Describe the business value of Microsoft Power Platform services",
  '2.1': "Describe Microsoft Dataverse",
  '2.2': "Describe Microsoft Power Platform administration and governance",
  '3.1': "Describe Power Apps capabilities and use cases",
  '3.2': "Describe how to build basic apps by using Power Apps",
  '4.1': "Describe Power Automate use cases and capabilities",
  '4.2': "Describe how to build basic flows by using Power Automate",
  '5.1': "Describe how to build agents in Copilot Studio",
  '5.2': "Describe how to manage agents in Copilot Studio",
};

// ---------- helpers ----------
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function arraysEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function isCorrect(q, ans) { return !!ans && QT.grade(q, ans); }
function isAnswered(i) { return answers[i] !== undefined && QT.answered(questions[i], answers[i]); }
// revealed = instant feedback is on and the answer is final (one-answer choice: picked; others: Check pressed)
function needsCheck(q) { return q.type === 'multiple' || !QT.isChoice(q); }
function isRevealed(i) { return instantFeedback && isAnswered(i) && (!needsCheck(questions[i]) || checkedQ.has(i)); }
function badgeFor(q) {
  const m = SOURCE_META[q.sourceBank] || SOURCE_META['microsoft-learn'];
  let sub = '';
  if (q.sourceBank === 'bankb' && q.set) sub += ' · Set ' + q.set + (q.setQuestion ? ' · Q' + q.setQuestion : '');
  if (QT.originLabel(q)) sub += ' · ' + QT.originLabel(q);   // Ext module or case study
  if (q.bullet && q.skill) sub += ' · ' + q.bullet + ' ' + (SUBSKILLS[q.sub] || '');
  else if (q.sub) sub += ' · ' + q.sub + ' ' + (SUBSKILLS[q.sub] || '');
  else if (q.skill === 0) sub += ' · off the outline';
  else if (q.skill) sub += ' · D' + q.skill;
  const low = q.confidence === 'low' ? ' ⚠' : '';
  const flags = (q.retired ? ' · retired by Ext' : '');
  return { cls: m.badge, text: m.label + sub + low + flags };
}

// Copy the current question (+options, answer, explanation) as clean text.
function copyCurrentQuestion(btn) {
  const q = questions[currentIndex];
  if (q) copyText(questionToText(q), btn);
}

// Filtering pipeline: source + set + area (domain OR sub-skill) + low-confidence
function filteredPool() {
  const source = document.getElementById('opt-source').value;
  const setVal = document.getElementById('opt-set').value;
  const area   = document.getElementById('opt-area').value;   // 'all' | '2' (domain) | '2.2' (sub-skill) | '2.2.3' (bullet)
  const hideLow = document.getElementById('opt-hidelow').checked;
  const hideOff = (document.getElementById('opt-hideoff') || {}).checked;
  const hideDup = (document.getElementById('opt-hidedup') || {}).checked;
  const hideRet = (document.getElementById('opt-hideretired') || {}).checked;
  const focusEl = document.getElementById('opt-focus');
  const [fKey, fLvl] = (focusEl && focusEl.value ? focusEl.value : ':').split(':');   // 'sql:core' | 'sql:all' | ''
  return COMBINED_QUESTIONS.filter(q => {
    if (source !== 'all' && q.sourceBank !== source) return false;
    if (fKey && !(q.focus && q.focus[fKey] && (fLvl === 'all' || q.focus[fKey] === 'core'))) return false;
    if (setVal !== 'all' && q.set !== parseInt(setVal, 10)) return false;   // ML has set=null -> excluded when a set is chosen
    if (area !== 'all') {                                                    // untagged -> excluded when an area is chosen
      if (area.split('.').length === 3) { if (q.bullet !== area) return false; }   // bullet match
      else if (area.includes('.')) { if (q.sub !== area) return false; }    // sub-skill match
      else if (q.skill !== parseInt(area, 10)) return false;                // whole-domain match
    }
    if (hideLow && q.confidence === 'low') return false;
    if (hideOff && q.offOutline && area !== '0') return false;
    if (hideDup && q.dupOf) return false;
    if (hideRet && q.retired) return false;
    return true;
  });
}
// Source option labels with live counts (the bank changes with every refresh).
function labelSources() {
  const sel = document.getElementById('opt-source');
  if (!sel) return;
  const n = (k) => COMBINED_QUESTIONS.filter(q => k === 'all' || q.sourceBank === k).length;
  [...sel.options].forEach(o => { o.textContent = (o.dataset.label || o.textContent) + ' (' + n(o.value) + ')'; });
}
function updatePoolNote() {
  const el = document.getElementById('pool-note');
  if (!el) return;
  const n = filteredPool().length;
  el.textContent = n + ' question' + (n === 1 ? '' : 's') + ' match your current filters.';
}
function initStart() {
  // Focus options (SQL statements, DAX query view, Performance Analyzer) come from the combined bank.
  const fsel = document.getElementById('opt-focus');
  if (fsel && typeof COMBINED_FOCUS !== 'undefined') Object.entries(COMBINED_FOCUS).forEach(([k, label]) => {
    fsel.insertAdjacentHTML('beforeend', `<option value="${k}:core">${label}</option><option value="${k}:all">${label} (incl. related)</option>`);
  });
  labelSources();
  ['opt-source', 'opt-set', 'opt-area', 'opt-hidelow', 'opt-hideoff', 'opt-hidedup', 'opt-hideretired', 'opt-focus'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', updatePoolNote);
  });
  // Deep-link from the Learn pages: exam.html?area=1.1 (&source=… &focus=sql:core) preselects the filter.
  const params = new URLSearchParams(location.search);
  ['area', 'source', 'focus'].forEach(key => {
    const val = params.get(key);
    const el = document.getElementById('opt-' + key);
    if (val && el && [...el.options].some(o => o.value === val)) el.value = val;
  });
  updatePoolNote();
}
if (typeof document !== 'undefined') {
  if (document.readyState !== 'loading') initStart();
  else document.addEventListener('DOMContentLoaded', initStart);
}

// ---------- start ----------
function startExam() {
  useTimer = document.getElementById('opt-timer').checked;
  const shuffle = document.getElementById('opt-shuffle').checked;
  instantFeedback = document.getElementById('opt-instant').checked;
  const count = parseInt(document.getElementById('opt-count').value, 10); // 0 = all

  let pool = filteredPool();
  if (pool.length === 0) {
    alert('No questions match those filters.\n\nTip: some combinations are empty. For example, Microsoft Learn has no set numbers, and a specific set + a non-matching sub-skill can yield nothing. Widen the source, set, or area.');
    return;
  }
  pool = shuffle ? shuffleArray(pool) : [...pool];
  if (count > 0 && pool.length > count) pool = pool.slice(0, count);
  questions = pool;

  answers = {};
  flagged = new Set();
  checkedQ = new Set();
  currentIndex = 0;
  examStartTime = Date.now();

  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('exam-area').classList.remove('hidden');
  document.getElementById('nav-total').textContent = questions.length;

  buildQuestionMap();
  renderQuestion();

  if (useTimer) {
    timeRemaining = 45 * 60;
    updateTimerDisplay();
    timerInterval = setInterval(() => {
      timeRemaining--;
      updateTimerDisplay();
      if (timeRemaining <= 0) { clearInterval(timerInterval); finishExam(); }
    }, 1000);
  } else {
    document.getElementById('timer').textContent = '--:--';
  }
}

function updateTimerDisplay() {
  const m = Math.floor(timeRemaining / 60), s = timeRemaining % 60;
  const el = document.getElementById('timer');
  el.textContent = `${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
  if (timeRemaining <= 300) el.classList.add('text-red-500', 'font-bold');
}

function buildQuestionMap() {
  const map = document.getElementById('question-map');
  map.innerHTML = '';
  questions.forEach((_, i) => {
    const btn = document.createElement('button');
    btn.className = 'w-7 h-7 text-xs rounded flex items-center justify-center transition';
    btn.textContent = i + 1;
    btn.onclick = () => { currentIndex = i; renderQuestion(); };
    map.appendChild(btn);
  });
  updateQuestionMap();
}
function updateQuestionMap() {
  const btns = document.getElementById('question-map').children;
  for (let i = 0; i < btns.length; i++) {
    btns[i].className = 'w-7 h-7 text-xs rounded flex items-center justify-center transition cursor-pointer ';
    if (i === currentIndex) btns[i].className += 'ring-2 ring-blue-500 ring-offset-1 ';
    if (flagged.has(i)) btns[i].className += 'bg-amber-400 text-white';
    else if (isAnswered(i)) btns[i].className += 'bg-blue-500 text-white';
    else btns[i].className += 'bg-gray-200 text-gray-600 hover:bg-gray-300';
  }
}

// ---------- render ----------
function renderQuestion() {
  const q = questions[currentIndex];
  const isMulti = q.type === 'multiple';
  document.getElementById('nav-current').textContent = currentIndex + 1;
  document.getElementById('progress-bar').style.width = ((currentIndex + 1) / questions.length) * 100 + '%';

  // Source badge (replaces domain-only badge)
  const b = badgeFor(q);
  const skillEl = document.getElementById('q-skill');
  skillEl.className = 'text-xs font-semibold px-2 py-1 rounded-full ' + b.cls;
  skillEl.textContent = b.text;
  document.getElementById('q-topic').textContent = q.topic || '';

  document.getElementById('q-text').innerHTML = QT.fmt(q, q.question);
  const hint = document.getElementById('q-multi-hint');
  const chip = QT.chip(q);
  hint.textContent = chip ? '☑ ' + chip : '';
  hint.classList.toggle('hidden', !chip);

  // Case study + exhibit, above the options
  let extras = document.getElementById('q-extras');
  if (!extras) {
    extras = document.createElement('div');
    extras.id = 'q-extras';
    document.getElementById('q-options').before(extras);
  }
  extras.innerHTML = QT.extrasHtml(q);
  QT.wireExtras(extras, renderQuestion);

  const optContainer = document.getElementById('q-options');
  optContainer.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const answered = isAnswered(currentIndex);
  const revealed = isRevealed(currentIndex);

  if (!QT.isChoice(q)) {
    const resp = answers[currentIndex] || QT.blank(q);
    QT.renderBody(q, optContainer, resp, {
      done: revealed,
      onChange: r => {
        if (QT.answered(q, r) || r.some(v => v !== null)) answers[currentIndex] = r; else delete answers[currentIndex];
        renderQuestion();
      },
    });
  } else {
    const ans = answers[currentIndex] || [];
    q.options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.className = 'w-full text-left p-4 rounded-xl border transition flex items-start gap-3 ';
      const selected = ans.includes(i);
      const correctOpt = q.correct.includes(i);

      if (revealed) {
        if (correctOpt) btn.className += 'border-emerald-300 bg-emerald-50 text-emerald-800';
        else if (selected) btn.className += 'border-red-300 bg-red-50 text-red-800';
        else btn.className += 'border-gray-100 bg-gray-50 text-gray-400';
      } else if (selected) {
        btn.className += 'border-blue-300 bg-blue-50 text-blue-800';
      } else {
        btn.className += 'border-gray-200 hover:border-blue-300 hover:bg-blue-50/50 text-gray-700';
      }

      const marker = isMulti
        ? `<span class="w-6 h-6 rounded-md flex-shrink-0 flex items-center justify-center text-xs font-semibold ${selected ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-500 border border-gray-300'}">${selected ? '✓' : ''}</span>`
        : `<span class="w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center text-xs font-semibold ${selected ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-500'}">${letters[i]}</span>`;
      btn.innerHTML = `${marker}<span class="text-sm leading-relaxed">${QT.fmt(q, opt)}</span>`;

      if (!revealed) btn.onclick = () => selectAnswer(i);
      optContainer.appendChild(btn);
    });
  }
  if (instantFeedback && !revealed && needsCheck(q)) {
    const chk = document.createElement('button');
    chk.className = 'mt-3 bg-violet-500 hover:bg-violet-600 text-white text-sm font-medium px-5 py-2 rounded-lg disabled:opacity-40';
    chk.textContent = 'Check';
    chk.disabled = !answered;
    chk.onclick = () => { checkedQ.add(currentIndex); renderQuestion(); };
    optContainer.appendChild(chk);
  }

  // Explanation / feedback
  const explEl = document.getElementById('q-explanation');
  const srcEl = document.getElementById('q-source');
  const srcLink = document.getElementById('q-source-link');
  if (revealed) {
    explEl.classList.remove('hidden');
    const ok = isCorrect(q, answers[currentIndex]);
    explEl.className = 'mt-6 p-4 rounded-xl border text-sm leading-relaxed ' +
      (ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800');
    const attribution = q.sourceBank === 'microsoft-learn'
      ? '<br><span style="font-size:10px;color:#999;margin-top:4px;display:inline-block">© Giulio Stefanica · giulio.dk</span>'
      : '';
    const keyText = QT.isChoice(q) ? q.correct.map(ci => letters[ci]).join(', ') : QT.esc(QT.answerText(q));
    const body = q.explanation
      ? `${QT.fmt(q, q.explanation)}${attribution}`
      : `Correct answer: <strong>${keyText}</strong>`;
    explEl.innerHTML = `<strong>${ok ? 'Correct!' : 'Incorrect.'}</strong> ${body}` + QT.doubtHtml(q) + QT.issueHtml(q);
    if (q.source && q.source.url) {
      srcEl.classList.remove('hidden');
      srcLink.textContent = q.source.title || q.source.url;
      srcLink.href = q.source.url;
    } else { srcEl.classList.add('hidden'); }
  } else {
    explEl.classList.add('hidden');
    srcEl.classList.add('hidden');
  }
  // Pattern card (similar questions + exam tip), once the answer is revealed
  let insightEl = document.getElementById('q-insight');
  if (!insightEl) {
    insightEl = document.createElement('div');
    insightEl.id = 'q-insight';
    srcEl.after(insightEl);
  }
  insightEl.innerHTML = revealed ? QT.insightHtml(q) : '';

  document.getElementById('btn-prev').disabled = currentIndex === 0;
  const isLast = currentIndex === questions.length - 1;
  const nextBtn = document.getElementById('btn-next');
  if (isLast) { nextBtn.textContent = 'Finish Exam'; nextBtn.onclick = () => confirmFinish(); }
  else { nextBtn.textContent = 'Next'; nextBtn.onclick = () => nextQuestion(); }

  const flagBtn = document.getElementById('btn-flag');
  flagBtn.classList.toggle('text-amber-500', flagged.has(currentIndex));
  flagBtn.classList.toggle('text-gray-400', !flagged.has(currentIndex));
  updateQuestionMap();
}

function selectAnswer(i) {
  const q = questions[currentIndex];
  const cur = answers[currentIndex] || [];
  if (q.type === 'multiple') {
    const idx = cur.indexOf(i);
    if (idx >= 0) cur.splice(idx, 1); else cur.push(i);
    answers[currentIndex] = cur.sort((a, b) => a - b);
    if (answers[currentIndex].length === 0) delete answers[currentIndex];
  } else {
    answers[currentIndex] = [i];
  }
  renderQuestion();
}

function nextQuestion() { if (currentIndex < questions.length - 1) { currentIndex++; renderQuestion(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }
function prevQuestion() { if (currentIndex > 0) { currentIndex--; renderQuestion(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }
function flagQuestion() { flagged.has(currentIndex) ? flagged.delete(currentIndex) : flagged.add(currentIndex); renderQuestion(); }

function confirmFinish() {
  const unanswered = questions.length - Object.keys(answers).length;
  let msg = 'Submit your exam?';
  if (unanswered > 0) msg += `\n\n${unanswered} question(s) unanswered.`;
  if (flagged.size > 0) msg += `\n${flagged.size} question(s) flagged for review.`;
  if (confirm(msg)) finishExam();
}

// ---------- results ----------
// Abandon the running exam and return to the start screen (asks first if something was answered).
function backToStart() {
  const done = Object.keys(answers).length;
  if (done && !confirm(`Leave this exam? Your ${done} answer${done === 1 ? '' : 's'} will be discarded.`)) return;
  if (timerInterval) clearInterval(timerInterval);
  document.getElementById('exam-area').classList.add('hidden');
  document.getElementById('start-screen').classList.remove('hidden');
  updatePoolNote();
  window.scrollTo({ top: 0 });
}

function finishExam() {
  if (timerInterval) clearInterval(timerInterval);
  const elapsed = Math.floor((Date.now() - examStartTime) / 1000);
  const elapsedMin = Math.floor(elapsed / 60), elapsedSec = elapsed % 60;

  let correct = 0;
  const bySource = {}; // sourceBank -> {correct,total}
  const byDomain = {}; // skill(1-3) -> {correct,total}
  const bySub = {};    // '2.2' -> {correct,total}
  questions.forEach((q, i) => {
    const s = q.sourceBank;
    bySource[s] = bySource[s] || { correct: 0, total: 0 };
    bySource[s].total++;
    const ok = isCorrect(q, answers[i]);
    if (ok) { correct++; bySource[s].correct++; }
    if (q.skill) {
      byDomain[q.skill] = byDomain[q.skill] || { correct: 0, total: 0 };
      byDomain[q.skill].total++;
      if (ok) byDomain[q.skill].correct++;
    }
    if (q.sub) {
      bySub[q.sub] = bySub[q.sub] || { correct: 0, total: 0 };
      bySub[q.sub].total++;
      if (ok) bySub[q.sub].correct++;
    }
  });

  const score = Math.round((correct / questions.length) * 1000);
  const passed = score >= 700;

  document.getElementById('exam-area').classList.add('hidden');
  document.getElementById('results-screen').classList.remove('hidden');

  const icon = document.getElementById('result-icon');
  if (passed) {
    icon.className = 'w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl bg-emerald-100';
    icon.textContent = '🎉';
    document.getElementById('result-subtitle').textContent = 'Congratulations! You passed!';
    document.getElementById('result-subtitle').className = 'text-emerald-600 font-medium';
  } else {
    icon.className = 'w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl bg-red-100';
    icon.textContent = '📚';
    document.getElementById('result-subtitle').textContent = 'You need 700 to pass. Keep studying!';
    document.getElementById('result-subtitle').className = 'text-red-500 font-medium';
  }

  document.getElementById('result-score').textContent = score;
  document.getElementById('result-correct').textContent = `${correct}/${questions.length}`;
  document.getElementById('result-time').textContent = `${elapsedMin}:${elapsedSec.toString().padStart(2, '0')}`;

  // Breakdown by source, then by domain (where tagged)
  const bd = document.getElementById('result-breakdown');
  bd.innerHTML = '';
  const DOMAIN_META = {
    1: { label: 'D1: Business value of Power Platform', bar: 'bg-blue-500' },
    2: { label: 'D2: Manage the Power Platform environment', bar: 'bg-emerald-500' },
    3: { label: 'D3: Power Apps', bar: 'bg-amber-500' },
    4: { label: 'D4: Power Automate', bar: 'bg-rose-500' },
    5: { label: 'D5: Copilot Studio agents', bar: 'bg-teal-500' },
    0: { label: 'Off the outline', bar: 'bg-violet-500' },
  };
  function row(label, c, t, bar, indent) {
    const pct = t > 0 ? Math.round((c / t) * 100) : 0;
    bd.insertAdjacentHTML('beforeend', `
      <div${indent ? ' class="ml-4"' : ''}>
        <div class="flex justify-between text-sm mb-1">
          <span class="text-gray-600">${label}</span>
          <span class="font-medium">${c}/${t} (${pct}%)</span>
        </div>
        <div class="h-2 bg-gray-100 rounded-full"><div class="h-full ${bar} rounded-full transition-all" style="width:${pct}%"></div></div>
      </div>`);
  }
  bd.insertAdjacentHTML('beforeend', '<div class="text-xs font-semibold text-gray-400 uppercase tracking-wide">By source</div>');
  Object.keys(bySource).forEach(s => {
    const m = SOURCE_META[s] || SOURCE_META['microsoft-learn'];
    row(m.label, bySource[s].correct, bySource[s].total, m.bar);
  });
  const domainKeys = Object.keys(byDomain);
  if (domainKeys.length) {
    bd.insertAdjacentHTML('beforeend', '<div class="text-xs font-semibold text-gray-400 uppercase tracking-wide pt-2">By exam area</div>');
    [1, 2, 3].filter(k => byDomain[k]).forEach(k => {
      row(DOMAIN_META[k].label, byDomain[k].correct, byDomain[k].total, DOMAIN_META[k].bar);
      // nested sub-skill rows for this domain, where present
      Object.keys(bySub).filter(s => s[0] === String(k)).sort().forEach(s =>
        row(s + ' ' + (SUBSKILLS[s] || ''), bySub[s].correct, bySub[s].total, DOMAIN_META[k].bar, true));
    });
  }

  window.scrollTo({ top: 0 });
}

function showReview() {
  const section = document.getElementById('review-section');
  section.classList.remove('hidden');
  section.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  questions.forEach((q, i) => {
    const ans = answers[i];
    const ok = isCorrect(q, ans);
    const wasAnswered = isAnswered(i);
    const b = badgeFor(q);

    const card = document.createElement('div');
    card.className = `bg-white rounded-2xl border p-6 ${ok ? 'border-emerald-200' : 'border-red-200'}`;

    let optionsHtml;
    if (QT.isChoice(q)) {
      optionsHtml = q.options.map((opt, oi) => {
        let cls = 'text-gray-600', marker = '';
        const correctOpt = q.correct.includes(oi);
        const picked = wasAnswered && ans.includes(oi);
        if (correctOpt) { cls = 'text-emerald-700 font-medium'; marker = ' ✓'; }
        if (picked && !correctOpt) { cls = 'text-red-600 line-through'; marker = ' ✗'; }
        return `<div class="${cls} text-sm">${letters[oi]}. ${QT.fmt(q, opt)}${marker}</div>`;
      }).join('');
    } else {
      const box = document.createElement('div');
      QT.renderBody(q, box, wasAnswered ? ans : QT.blank(q), { done: true, onChange: () => {} });
      optionsHtml = box.innerHTML;
    }

    const keyText = QT.isChoice(q) ? q.correct.map(ci => letters[ci]).join(', ') : QT.esc(QT.answerText(q));
    const explHtml = (q.explanation
      ? `<div class="ml-10 text-sm text-gray-500 bg-gray-50 rounded-lg p-3">${QT.fmt(q, q.explanation)}</div>`
      : `<div class="ml-10 text-xs text-gray-400">Correct: ${keyText}</div>`) +
      `<div class="ml-10">${QT.doubtHtml(q)}</div>` +
      `<div class="ml-10">${QT.insightHtml(q)}</div>`;
    const srcHtml = (q.source && q.source.url)
      ? `<div class="ml-10 mt-2 text-xs text-gray-400">Source: <a href="${q.source.url}" target="_blank" rel="noopener" class="text-blue-400 hover:text-blue-600 underline">${q.source.title || q.source.url}</a></div>`
      : '';

    card.innerHTML = `
      <div class="flex items-start gap-3 mb-2">
        <span class="w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center text-xs font-bold ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}">${i + 1}</span>
        <div class="flex-1">
          <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full ${b.cls}">${b.text}</span>${q.type === 'multiple' ? ' <span class="text-[10px] text-violet-600 font-semibold">multi</span>' : ''}
          <div class="text-sm font-medium leading-relaxed mt-1">${QT.fmt(q, q.question)}</div>
        </div>
      </div>
      <div class="ml-10 space-y-1 mb-3">${optionsHtml}</div>
      ${explHtml}
      ${srcHtml}
    `;
    section.appendChild(card);
  });

  section.scrollIntoView({ behavior: 'smooth' });
}
