/*
 * Copyright (c) 2026 Giulio Stefanica. All rights reserved.
 * https://www.linkedin.com/in/giuliostefanica/
 *
 * This content is original work by Giulio Stefanica.
 * Unauthorized copying, redistribution, or reproduction of this
 * material in any form is strictly prohibited without written
 * permission from the author.
 */
// PL-900 Study Mode Engine (ported from AI-901 on 2026-11-22)

let studyQuestions = [];
let studyIndex = 0;
let studyAnswers = {};          // index -> array of selected option indices (submitted)
let selectedBullets = new Set();
let studyAnswered = false;
let pendingSel = new Set();      // in-progress selection for the current question
let pendingResp = null;          // in-progress response for dropdown / yes-no / build-list questions
let studyRevealed = new Set();   // indexes where "Show answer" was used without answering (not scored)

const SKILL_BADGE_COLORS = {
  0: 'bg-violet-100 text-violet-700',
  1: 'bg-blue-100 text-blue-700',
  2: 'bg-emerald-100 text-emerald-700',
  3: 'bg-amber-100 text-amber-700',
  4: 'bg-violet-100 text-violet-700',
  5: 'bg-rose-100 text-rose-700'
};

// Sources shown in Study (checkboxes on the selection screen, remembered in this browser).
const STUDY_SOURCES = [
  { key: 'microsoft-learn', label: 'Learn' },
];
const FILTER_KEY = 'pl900-study-filters';
let studyFilters = (() => {
  const def = { sources: STUDY_SOURCES.map(s => s.key), hideRepeats: true, hideRetired: true, focus: '', origin: '' };
  try { return Object.assign(def, JSON.parse(localStorage.getItem(FILTER_KEY)) || {}); } catch (e) { return def; }
})();
function saveFilters() { try { localStorage.setItem(FILTER_KEY, JSON.stringify(studyFilters)); } catch (e) { /* private mode */ } }

// Focus filter ("sql:core" / "sql:all", ...) from the focus marks in the combined bank.
// core = in the question or its correct answer (SQL / DAX: actual code); all = also related or wrong-option mentions.
function focusOptions() {
  const F = typeof COMBINED_FOCUS !== 'undefined' ? COMBINED_FOCUS : {};
  return Object.entries(F).flatMap(([k, label]) => [
    { value: k + ':core', label: label },
    { value: k + ':all', label: label + ' (incl. related)' },
  ]);
}
function matchesOrigin(q, origin) { return !origin || (origin === 'Case: all' ? QT.originLabel(q).startsWith('Case: ') : QT.originLabel(q) === origin); }
// One question pattern (study.html?group=<id>, from the pattern card); for this visit only, not saved.
let studyGroup = '';
function matchesGroup(q) { return !studyGroup || (typeof INSIGHTS !== 'undefined' && INSIGHTS.q[q.id] && INSIGHTS.q[q.id].g === studyGroup); }
function originOptions() {
  const n = {};
  COMBINED_QUESTIONS.forEach(q => { const l = QT.originLabel(q); if (l) n[l] = (n[l] || 0) + 1; });
  const opts = Object.keys(n).sort((a, b) => a.startsWith('Case') - b.startsWith('Case') || a.localeCompare(b)).map(l => ({ label: l, n: n[l] }));
  const cases = opts.filter(o => o.label.startsWith('Case: '));
  if (cases.length > 1) opts.push({ label: 'Case: all', n: cases.reduce((t, o) => t + o.n, 0) });
  return opts;
}
function matchesFocus(q, focus) {
  if (!focus) return true;
  const [k, lvl] = focus.split(':');
  const v = q.focus && q.focus[k];
  return !!v && (lvl === 'all' || v === 'core');
}

// uniform answer helpers: choice answers are arrays of option indexes; other types are graded by QT
function correctSet(q) { return (Array.isArray(q.correct) ? q.correct : [q.correct]).slice().sort((a, b) => a - b); }
function isMultiQ(q)   { return q.type === 'multiple' || (QT.isChoice(q) && correctSet(q).length > 1); }
function isRight(i)    { return studyAnswers[i] !== undefined && QT.grade(studyQuestions[i], studyAnswers[i]); }
function correctResp(q) { return QT.isChoice(q) ? correctSet(q) : q.type === 'buildlist' ? q.order.slice() : q.segments.map(s => s.answer); }
function sectionByCode(code) {
  for (const s of STUDY_GUIDE) { const sec = s.sections.find(x => x.code === code); if (sec) return { skill: s.skill, section: sec }; }
  return null;
}

// ─── INIT ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  buildStudyGuide();
  applyUrlParams();
});

// Deep links from the Learn page: study.html?focus=sql:core | ?bullet=a,b | ?section=2B | ?origin=... (&start=1).
// Focus and origin set the filters for this visit (not saved); bullet/section tick the topics; start=1 begins at once.
function applyUrlParams() {
  const p = new URLSearchParams(location.search);
  if (![...p.keys()].length) return;
  if (p.has('focus')) studyFilters.focus = p.get('focus');
  if (p.has('origin')) studyFilters.origin = p.get('origin');
  if (p.get('group') && typeof INSIGHTS !== 'undefined' && INSIGHTS.groups[p.get('group')]) studyGroup = p.get('group');
  let slugs = [];
  if (p.get('bullet')) slugs = p.get('bullet').split(',');
  if (p.get('section')) {
    for (const s of STUDY_GUIDE) for (const sec of s.sections) if (sec.code === p.get('section')) slugs = slugs.concat(sec.bullets.map(b => b.slug));
  }
  buildStudyGuide();
  // With only a focus or origin, tick every topic that still has questions
  if (!slugs.length) slugs = [...new Set(getAllQuestions().map(q => q.bullet))];
  document.querySelectorAll('.bullet-checkbox').forEach(cb => { cb.checked = slugs.includes(cb.dataset.bullet); });
  STUDY_GUIDE.forEach(s => { if (s.sections.some(sec => sec.bullets.some(b => slugs.includes(b.slug)))) { const b = document.getElementById(`skill-body-${s.skill}`); if (b && b.classList.contains('hidden')) toggleSkillAccordion(s.skill); } });
  updateSelection();
  if (p.get('start') === '1' && selectedBullets.size) startStudy();
}

// ─── SELECTION SCREEN ──────────────────────────────────

function buildStudyGuide() {
  const container = document.getElementById('study-guide-container');
  container.innerHTML = '';
  const progress = loadProgress();
  const allQuestions = getAllQuestions();

  // Source filter + repeats toggle
  const bar = document.createElement('div');
  bar.id = 'source-filter';
  bar.className = 'bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm';
  const totalBy = k => COMBINED_QUESTIONS.filter(q => q.bullet && q.sourceBank === k && !(studyFilters.hideRepeats && q.dupOf) && !(studyFilters.hideRetired && q.retired) && matchesFocus(q, studyFilters.focus) && matchesOrigin(q, studyFilters.origin) && matchesGroup(q)).length;
  const oopts = originOptions();
  const fopts = focusOptions();
  bar.innerHTML = `<span class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Sources</span>` +
    STUDY_SOURCES.map(s => `<label class="flex items-center gap-2 cursor-pointer"><input type="checkbox" class="src-filter w-4 h-4 rounded border-gray-300" data-src="${s.key}" ${studyFilters.sources.includes(s.key) ? 'checked' : ''}>${s.label} <span class="text-xs text-gray-300">${totalBy(s.key)}</span></label>`).join('') +
    `<label class="flex items-center gap-2 cursor-pointer ml-auto"><input type="checkbox" id="opt-hide-repeats" class="w-4 h-4 rounded border-gray-300" ${studyFilters.hideRepeats ? 'checked' : ''}>Hide repeats</label>` +
    `<label class="flex items-center gap-2 cursor-pointer"><input type="checkbox" id="opt-hide-retired" class="w-4 h-4 rounded border-gray-300" ${studyFilters.hideRetired ? 'checked' : ''}>Hide retired</label>` +
    (fopts.length ? `<div class="w-full flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
      <span class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Focus</span>
      <select id="opt-focus" class="text-sm border border-gray-300 rounded-lg px-2 py-1"><option value="">All questions</option>${fopts.map(o => `<option value="${o.value}" ${studyFilters.focus === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
      ${oopts.length ? `<span class="text-xs font-semibold text-gray-400 uppercase tracking-wider ml-2">Ext placement</span>
      <select id="opt-origin" class="text-sm border border-gray-300 rounded-lg px-2 py-1"><option value="">All</option>${oopts.map(o => `<option value="${QT.esc(o.label)}" ${studyFilters.origin === o.label ? 'selected' : ''}>${QT.esc(o.label)} (${o.n})</option>`).join('')}</select>` : ''}
      ${studyFilters.focus || studyFilters.origin ? `<button id="btn-focus-all" class="text-sm font-medium text-blue-600 hover:text-blue-800">Study all ${allQuestions.length} →</button>` : ''}
    </div>` : '');
  container.appendChild(bar);
  if (studyGroup) {
    const chipEl = document.createElement('div');
    chipEl.className = 'w-full flex items-center gap-2 pt-2 border-t border-gray-100';
    chipEl.innerHTML = `<span class="text-xs font-semibold text-amber-700 uppercase tracking-wider">Pattern</span><span>${QT.esc(INSIGHTS.groups[studyGroup].title)}</span><button id="btn-clear-group" class="text-xs text-blue-600 hover:text-blue-800 ml-2">Show all questions</button>`;
    bar.appendChild(chipEl);
    chipEl.querySelector('#btn-clear-group').onclick = () => { studyGroup = ''; refreshGuideKeepSelection(); };
  }
  const fsel = bar.querySelector('#opt-focus');
  if (fsel) fsel.onchange = () => { studyFilters.focus = fsel.value; saveFilters(); refreshGuideKeepSelection(); };
  const osel = bar.querySelector('#opt-origin');
  if (osel) osel.onchange = () => { studyFilters.origin = osel.value; saveFilters(); refreshGuideKeepSelection(); };
  const fall = bar.querySelector('#btn-focus-all');
  if (fall) fall.onclick = () => { selectedBullets = new Set(allQuestions.map(q => q.bullet)); startStudy(); };
  bar.querySelectorAll('.src-filter').forEach(cb => cb.onchange = () => {
    studyFilters.sources = [...bar.querySelectorAll('.src-filter:checked')].map(x => x.dataset.src);
    saveFilters(); refreshGuideKeepSelection();
  });
  bar.querySelector('#opt-hide-repeats').onchange = (e) => { studyFilters.hideRepeats = e.target.checked; saveFilters(); refreshGuideKeepSelection(); };
  bar.querySelector('#opt-hide-retired').onchange = (e) => { studyFilters.hideRetired = e.target.checked; saveFilters(); refreshGuideKeepSelection(); };

  STUDY_GUIDE.forEach(skill => {
    const colorMap = { blue: 'blue', emerald: 'emerald', amber: 'amber', violet: 'violet', rose: 'rose' };
    const c = colorMap[skill.color] || 'blue';

    const card = document.createElement('div');
    card.className = 'bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden';

    // Header
    const header = document.createElement('button');
    header.className = 'w-full flex items-center justify-between p-5 text-left hover:bg-gray-50 transition';
    header.innerHTML = `
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 bg-${c}-100 rounded-xl flex items-center justify-center text-${c}-600 font-bold text-sm">${skill.skill}</div>
        <div>
          <div class="font-semibold text-sm">${skill.title}</div>
          <div class="text-xs text-gray-400 mt-0.5">${skill.weight}</div>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button onclick="event.stopPropagation(); selectAllSkill(${skill.skill})" class="text-xs text-${c}-500 hover:text-${c}-700 font-medium px-2 py-1 rounded hover:bg-${c}-50 transition">Select All</button>
        <svg class="w-4 h-4 text-gray-400 transition-transform skill-chevron-${skill.skill}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
      </div>
    `;
    header.onclick = () => toggleSkillAccordion(skill.skill);

    // Body
    const body = document.createElement('div');
    body.id = `skill-body-${skill.skill}`;
    body.className = 'hidden border-t border-gray-100';

    skill.sections.forEach(section => {
      const sectionDiv = document.createElement('div');
      sectionDiv.className = 'px-5 py-3';
      sectionDiv.innerHTML = `<div class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">${section.code}. ${section.title}</div>`;

      section.bullets.forEach(bullet => {
        const count = allQuestions.filter(q => q.bullet === bullet.slug).length;
        const prog = progress[bullet.slug];
        const progText = prog ? `${prog.correct}/${prog.total}` : '';
        const progColor = prog ? (prog.correct / prog.total >= 0.8 ? 'text-emerald-500' : prog.correct / prog.total >= 0.5 ? 'text-amber-500' : 'text-red-500') : '';

        const row = document.createElement('label');
        row.className = 'flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-gray-50 cursor-pointer transition';
        row.innerHTML = `
          <input type="checkbox" data-bullet="${bullet.slug}" class="bullet-checkbox w-4 h-4 text-${c}-500 rounded border-gray-300 focus:ring-${c}-500" onchange="updateSelection()">
          <span class="flex-1 text-sm text-gray-700">${bullet.label}</span>
          ${progText ? `<span class="text-xs font-medium ${progColor}">${progText}</span>` : ''}
          <span class="text-xs text-gray-300">${count}q</span>
        `;
        sectionDiv.appendChild(row);
      });

      body.appendChild(sectionDiv);
    });

    card.appendChild(header);
    card.appendChild(body);
    container.appendChild(card);
  });
}

function toggleSkillAccordion(skillNum) {
  const body = document.getElementById(`skill-body-${skillNum}`);
  const chevron = document.querySelector(`.skill-chevron-${skillNum}`);
  body.classList.toggle('hidden');
  chevron.classList.toggle('rotate-180');
}

function selectAllSkill(skillNum) {
  const skill = STUDY_GUIDE.find(s => s.skill === skillNum);
  const slugs = skill.sections.flatMap(s => s.bullets.map(b => b.slug));
  const checkboxes = document.querySelectorAll('.bullet-checkbox');
  const allSelected = slugs.every(slug => {
    const cb = [...checkboxes].find(c => c.dataset.bullet === slug);
    return cb && cb.checked;
  });
  checkboxes.forEach(cb => {
    if (slugs.includes(cb.dataset.bullet)) cb.checked = !allSelected;
  });
  // Expand if not already
  const body = document.getElementById(`skill-body-${skillNum}`);
  if (body.classList.contains('hidden')) toggleSkillAccordion(skillNum);
  updateSelection();
}

function updateSelection() {
  selectedBullets.clear();
  document.querySelectorAll('.bullet-checkbox:checked').forEach(cb => {
    selectedBullets.add(cb.dataset.bullet);
  });
  const allQ = getAllQuestions();
  const filtered = allQ.filter(q => selectedBullets.has(q.bullet));

  document.getElementById('selected-count').textContent = selectedBullets.size;
  document.getElementById('question-count').textContent = filtered.length;

  const bar = document.getElementById('action-bar');
  const btn = document.getElementById('btn-start-study');
  if (selectedBullets.size > 0) {
    bar.classList.remove('translate-y-full');
    btn.disabled = false;
  } else {
    bar.classList.add('translate-y-full');
    btn.disabled = true;
  }
}

// ─── PRACTICE ENGINE ───────────────────────────────────

// Every source comes from the combined bank, each question under its own study-guide bullet.
function getAllQuestions() {
  return COMBINED_QUESTIONS.filter(q => q.bullet && studyFilters.sources.includes(q.sourceBank) && !(studyFilters.hideRepeats && q.dupOf) && !(studyFilters.hideRetired && q.retired) && matchesFocus(q, studyFilters.focus) && matchesOrigin(q, studyFilters.origin) && matchesGroup(q));
}

function refreshGuideKeepSelection() {
  const picked = new Set([...document.querySelectorAll('.bullet-checkbox:checked')].map(cb => cb.dataset.bullet));
  const open = [...document.querySelectorAll('[id^="skill-body-"]')].filter(b => !b.classList.contains('hidden')).map(b => b.id);
  buildStudyGuide();
  document.querySelectorAll('.bullet-checkbox').forEach(cb => { cb.checked = picked.has(cb.dataset.bullet); });
  open.forEach(id => { const b = document.getElementById(id); if (b) b.classList.remove('hidden'); });
  updateSelection();
}

function startStudy() {
  const allQ = getAllQuestions();
  const pool = allQ.filter(q => selectedBullets.has(q.bullet));
  const shuffleEl = document.getElementById('opt-study-shuffle');
  studyQuestions = (shuffleEl && shuffleEl.checked) ? shuffleArr(pool) : pool;
  studyIndex = 0;
  studyAnswers = {};
  studyRevealed = new Set();
  studyAnswered = false;
  pendingSel = new Set();
  pendingResp = null;

  document.getElementById('select-screen').classList.add('hidden');
  document.getElementById('practice-screen').classList.remove('hidden');
  document.getElementById('study-total').textContent = studyQuestions.length;

  renderStudyQuestion();
}

function renderStudyQuestion() {
  const q = studyQuestions[studyIndex];
  studyAnswered = studyAnswers[studyIndex] !== undefined;
  if (!studyAnswered) pendingSel = new Set(pendingSel); // keep pending across re-renders of the same question
  const revealed = !studyAnswered && studyRevealed.has(studyIndex);
  const shown = studyAnswered || revealed;   // answer visible: either answered or revealed with "Show answer"
  const multi = isMultiQ(q);
  const cset = correctSet(q);

  document.getElementById('study-current').textContent = studyIndex + 1;
  document.getElementById('study-progress-bar').style.width = ((studyIndex + 1) / studyQuestions.length * 100) + '%';

  // Breadcrumb + source label
  const SRC_LABEL = { bankb: 'Tests', bankc: 'Ext', 'microsoft-learn': 'Microsoft Learn' };
  const bulletLabel = findBulletLabel(q.bullet);
  const sectionHit = sectionByCode(q.section);
  const crumb = q.skill === 0
    ? `Off the outline › ${bulletLabel || ''}`
    : `Domain ${q.skill} › ${sectionHit ? sectionHit.section.title : (q.section || '')} › ${bulletLabel || q.topic || ''}`;
  document.getElementById('study-breadcrumb').textContent = crumb;

  // Skill badge
  const skillEl = document.getElementById('sq-skill');
  skillEl.className = 'text-xs font-semibold px-2 py-1 rounded-full ' + (SKILL_BADGE_COLORS[q.skill] || SKILL_BADGE_COLORS[1]);
  skillEl.textContent = q.skill === 0 ? 'Off outline' : 'Domain ' + q.skill;
  document.getElementById('sq-topic').textContent = (SRC_LABEL[q.sourceBank] || '') +
    (QT.originLabel(q) ? ' · ' + QT.originLabel(q) : '') +
    (q.sourceBank === 'bankb' && q.set ? ' · Set ' + q.set + (q.setQuestion ? ' · Q' + q.setQuestion : '') : '') +
    (q.confidence === 'low' ? ' · topic tag uncertain' : '');
  document.getElementById('sq-text').innerHTML = QT.fmt(q, q.question);
  const hint = document.getElementById('sq-multi-hint');
  const chip = QT.chip(q);
  hint.textContent = chip ? '☑ ' + chip : '';
  hint.classList.toggle('hidden', !chip);

  // Correct count so far
  const correctSoFar = Object.keys(studyAnswers).filter(i => isRight(i)).length;
  document.getElementById('study-correct-count').textContent = correctSoFar;

  // Case study + exhibit, above the options
  let extras = document.getElementById('sq-extras');
  if (!extras) {
    extras = document.createElement('div');
    extras.id = 'sq-extras';
    document.getElementById('sq-options').before(extras);
  }
  extras.innerHTML = QT.extrasHtml(q);
  QT.wireExtras(extras, renderStudyQuestion);

  // Options
  const container = document.getElementById('sq-options');
  container.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  if (!QT.isChoice(q)) {
    if (!pendingResp) pendingResp = QT.blank(q);
    QT.renderBody(q, container, studyAnswered ? studyAnswers[studyIndex] : revealed ? correctResp(q) : pendingResp, {
      done: shown,
      onChange: r => { pendingResp = r; renderStudyQuestion(); },
    });
  } else {
    const submitted = studyAnswers[studyIndex] || (revealed ? cset : []);
    q.options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.className = 'w-full text-left p-4 rounded-xl border transition flex items-start gap-3 ';
      const isCorrectOpt = cset.includes(i);
      const chosen = shown ? submitted.includes(i) : pendingSel.has(i);

      if (shown) {
        if (isCorrectOpt) btn.className += 'border-emerald-300 bg-emerald-50 text-emerald-800';
        else if (chosen) btn.className += 'border-red-300 bg-red-50 text-red-800';
        else btn.className += 'border-gray-100 bg-gray-50 text-gray-400';
      } else if (chosen) {
        btn.className += 'border-violet-300 bg-violet-50 text-violet-800';
      } else {
        btn.className += 'border-gray-200 hover:border-blue-300 hover:bg-blue-50/50 text-gray-700';
      }

      const marker = multi
        ? `<span class="w-6 h-6 rounded-md flex-shrink-0 flex items-center justify-center text-xs ${chosen ? 'bg-violet-500 text-white' : 'bg-gray-100 text-gray-400'} ${shown && isCorrectOpt ? 'bg-emerald-500 text-white' : ''}">${chosen || (shown && isCorrectOpt) ? '✓' : ''}</span>`
        : `<span class="w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center text-xs font-semibold ${chosen ? (shown ? (isCorrectOpt ? 'bg-emerald-500' : 'bg-red-500') : 'bg-violet-500') + ' text-white' : isCorrectOpt && shown ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-500'}">${letters[i]}</span>`;

      btn.innerHTML = `${marker}<span class="text-sm leading-relaxed">${QT.fmt(q, opt)}</span>`;
      if (!shown) btn.onclick = () => toggleSel(i, multi);
      container.appendChild(btn);
    });
  }

  // Explanation & source
  const explEl = document.getElementById('sq-explanation');
  const srcEl = document.getElementById('sq-source');
  if (shown) {
    const ok = isRight(studyIndex);
    explEl.classList.remove('hidden');
    explEl.className = 'mt-6 p-4 rounded-xl border text-sm leading-relaxed ' +
      (revealed ? 'bg-blue-50 border-blue-200 text-blue-900' : ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800');
    const attribution = q.sourceBank === 'microsoft-learn' ? '<br><span style="font-size:10px;color:#999;margin-top:4px;display:inline-block">© Giulio Stefanica · giulio.dk</span>' : '';
    explEl.innerHTML = `<strong>${revealed ? 'Answer shown (not scored).' : ok ? 'Correct!' : 'Incorrect.'}</strong> ${QT.fmt(q, q.explanation || '')}${attribution}` + QT.doubtHtml(q) + QT.issueHtml(q);
    if (q.source && q.source.url) {
      srcEl.classList.remove('hidden');
      document.getElementById('sq-source-link').textContent = q.source.title || q.source.url;
      document.getElementById('sq-source-link').href = q.source.url;
    } else {
      srcEl.classList.add('hidden');
    }
  } else {
    explEl.classList.add('hidden');
    srcEl.classList.add('hidden');
  }
  // Pattern card (similar questions + exam tip), once the answer is visible
  let insightEl = document.getElementById('sq-insight');
  if (!insightEl) {
    insightEl = document.createElement('div');
    insightEl.id = 'sq-insight';
    srcEl.after(insightEl);
  }
  insightEl.innerHTML = shown ? QT.insightHtml(q, { studyLink: !studyGroup }) : '';

  // Nav: Previous (always), Skip + Show answer (before the answer is shown), Check (multi and non-choice types,
  // before answering), Next (after)
  const needsCheck = multi || !QT.isChoice(q);
  document.getElementById('btn-study-prev').disabled = studyIndex === 0;
  document.getElementById('btn-skip').classList.toggle('hidden', shown);
  document.getElementById('btn-reveal').classList.toggle('hidden', shown);
  const checkBtn = document.getElementById('btn-check');
  checkBtn.classList.toggle('hidden', shown || !needsCheck);
  checkBtn.disabled = QT.isChoice(q) ? pendingSel.size === 0 : !QT.answered(q, pendingResp);
  document.getElementById('btn-study-next').classList.toggle('hidden', !shown);

  const isLast = studyIndex === studyQuestions.length - 1;
  document.getElementById('btn-study-next').textContent = isLast ? 'See Results' : 'Next';

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// toggle an option. Single-answer: pick + reveal immediately. Multi: accumulate, reveal on Check.
function toggleSel(i, multi) {
  if (studyAnswered) return;
  if (multi) {
    if (pendingSel.has(i)) pendingSel.delete(i); else pendingSel.add(i);
    renderStudyQuestion();
  } else {
    studyAnswers[studyIndex] = [i];
    studyAnswered = true;
    pendingSel = new Set();
    renderStudyQuestion();
  }
}

// Copy the current study question (+options, answer, explanation) as clean text.
function copyStudyQuestion(btn) {
  const q = studyQuestions[studyIndex];
  if (q) copyText(questionToText(q), btn);
}

function checkStudyAnswer() {
  if (studyAnswered) return;
  const q = studyQuestions[studyIndex];
  if (QT.isChoice(q)) {
    if (pendingSel.size === 0) return;
    studyAnswers[studyIndex] = [...pendingSel].sort((a, b) => a - b);
  } else {
    if (!QT.answered(q, pendingResp)) return;
    studyAnswers[studyIndex] = pendingResp;
  }
  studyAnswered = true;
  pendingSel = new Set();
  pendingResp = null;
  renderStudyQuestion();
}

// Show the correct answer and explanation without scoring the question.
function revealStudyAnswer() {
  if (studyAnswered) return;
  studyRevealed.add(studyIndex);
  pendingSel = new Set();
  pendingResp = null;
  renderStudyQuestion();
}

// Back one question; answered and revealed questions keep their state.
function prevStudyQuestion() {
  if (studyIndex === 0) return;
  studyIndex--;
  pendingSel = new Set();
  pendingResp = null;
  renderStudyQuestion();
}

function skipStudyQuestion() {
  if (studyIndex < studyQuestions.length - 1) {
    studyIndex++;
    studyAnswered = false;
    pendingSel = new Set();
    pendingResp = null;
    renderStudyQuestion();
  } else {
    showStudyResults();
  }
}

function nextStudyQuestion() {
  if (studyIndex < studyQuestions.length - 1) {
    studyIndex++;
    studyAnswered = false;
    pendingSel = new Set();
    pendingResp = null;
    renderStudyQuestion();
  } else {
    showStudyResults();
  }
}

// ─── RESULTS ───────────────────────────────────────────

function showStudyResults() {
  document.getElementById('practice-screen').classList.add('hidden');
  document.getElementById('results-screen').classList.remove('hidden');

  // Calculate per-bullet results
  const bulletResults = {};
  studyQuestions.forEach((q, i) => {
    if (!bulletResults[q.bullet]) bulletResults[q.bullet] = { correct: 0, total: 0, label: findBulletLabel(q.bullet) || q.topic || q.sub };
    if (studyAnswers[i] !== undefined) {
      bulletResults[q.bullet].total++;
      if (isRight(i)) bulletResults[q.bullet].correct++;
    }
  });

  // Save progress
  const progress = loadProgress();
  Object.entries(bulletResults).forEach(([slug, data]) => {
    progress[slug] = { correct: data.correct, total: data.total, lastAttempt: new Date().toISOString().slice(0, 10) };
  });
  saveProgress(progress);

  // Totals
  const totalCorrect = Object.values(bulletResults).reduce((s, b) => s + b.correct, 0);
  const totalAnswered = Object.values(bulletResults).reduce((s, b) => s + b.total, 0);
  document.getElementById('study-final-correct').textContent = totalCorrect;
  document.getElementById('study-final-total').textContent = totalAnswered;

  // Icon
  const pct = totalAnswered > 0 ? totalCorrect / totalAnswered : 0;
  const icon = document.getElementById('study-result-icon');
  if (pct >= 0.8) { icon.textContent = '🎉'; icon.className = 'w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl bg-emerald-100'; }
  else if (pct >= 0.5) { icon.textContent = '📝'; icon.className = 'w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl bg-amber-100'; }
  else { icon.textContent = '📚'; icon.className = 'w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl bg-red-100'; }

  // Per-bullet breakdown
  const breakdown = document.getElementById('bullet-breakdown');
  breakdown.innerHTML = '<h3 class="font-semibold mb-4">Results by Topic</h3>';
  let hasWeak = false;

  Object.entries(bulletResults).sort((a, b) => {
    const pa = a[1].total > 0 ? a[1].correct / a[1].total : 0;
    const pb = b[1].total > 0 ? b[1].correct / b[1].total : 0;
    return pa - pb;
  }).forEach(([slug, data]) => {
    const p = data.total > 0 ? Math.round(data.correct / data.total * 100) : 0;
    let barColor = 'bg-emerald-500';
    if (p < 80) { barColor = 'bg-amber-500'; hasWeak = true; }
    if (p < 50) barColor = 'bg-red-500';

    const row = document.createElement('div');
    row.className = 'mb-3';
    row.innerHTML = `
      <div class="flex justify-between text-sm mb-1">
        <span class="text-gray-600 truncate mr-2">${data.label}</span>
        <span class="font-medium flex-shrink-0">${data.correct}/${data.total} (${p}%)</span>
      </div>
      <div class="h-2 bg-gray-100 rounded-full"><div class="h-full ${barColor} rounded-full" style="width:${p}%"></div></div>
    `;
    breakdown.appendChild(row);
  });

  // Show retry weak button if applicable
  const retryBtn = document.getElementById('btn-retry-weak');
  if (hasWeak) {
    retryBtn.classList.remove('hidden');
    retryBtn.textContent = 'Retry Weak Areas (<80%)';
  }

  window.scrollTo({ top: 0 });
}

function retryWeak() {
  const progress = loadProgress();
  selectedBullets.clear();
  Object.entries(progress).forEach(([slug, data]) => {
    if (data.total > 0 && data.correct / data.total < 0.8) selectedBullets.add(slug);
  });
  document.getElementById('results-screen').classList.add('hidden');
  startStudy();
}

// From a running session back to the skill/focus selection (asks first if something was answered).
function backToStart() {
  const done = Object.keys(studyAnswers).length;
  if (done && !confirm(`Leave this session? Your ${done} answer${done === 1 ? '' : 's'} won't be saved to your progress.`)) return;
  backToGuide();
}

function backToGuide() {
  document.getElementById('results-screen').classList.add('hidden');
  document.getElementById('practice-screen').classList.add('hidden');
  document.getElementById('select-screen').classList.remove('hidden');
  // Refresh to show updated progress, keeping the topics of the last session ticked and their skills open
  const picked = new Set(selectedBullets);
  buildStudyGuide();
  document.querySelectorAll('.bullet-checkbox').forEach(cb => { cb.checked = picked.has(cb.dataset.bullet); });
  STUDY_GUIDE.forEach(s => {
    if (!s.sections.some(sec => sec.bullets.some(b => picked.has(b.slug)))) return;
    const b = document.getElementById(`skill-body-${s.skill}`);
    if (b && b.classList.contains('hidden')) toggleSkillAccordion(s.skill);
  });
  updateSelection();
  window.scrollTo({ top: 0 });
}

// ─── HELPERS ───────────────────────────────────────────

function findBulletLabel(slug) {
  if (typeof slug === 'string' && slug.startsWith('x-b:')) {
    const hit = sectionByCode(slug.slice(4));
    return hit ? 'Tests: ' + hit.section.title : 'Tests';
  }
  for (const skill of STUDY_GUIDE) {
    for (const section of skill.sections) {
      const bullet = section.bullets.find(b => b.slug === slug);
      if (bullet) return bullet.label;
    }
  }
  return null;
}

function shuffleArr(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem('pl900-study-progress') || '{}');
  } catch { return {}; }
}

function saveProgress(data) {
  localStorage.setItem('pl900-study-progress', JSON.stringify(data));
}
