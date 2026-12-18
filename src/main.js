import './styles.css';
import gsap from 'gsap';
import { initThreeHero } from './three-hero.js';
import { initMatterSkills } from './matter-skills.js';
import { mountP5Thumbnail } from './p5-thumbnails.js';
import { renderPortfolioStackChart, initTelemetryChart } from './chart-telemetry.js';
import { initRiveBadge } from './rive-mascot.js';
import { ScormEmulator } from './scorm-api.js';

const els = {
  statCount: document.getElementById('stat-count'),
  lessonGrid: document.getElementById('lesson-grid'),
  resultsLabel: document.getElementById('results-label'),
  filterChips: document.getElementById('filter-chips'),
  searchInput: document.getElementById('search-input'),
  resetFiltersBtn: document.getElementById('btn-reset-filters'),
  modal: document.getElementById('player-modal'),
  playerTitle: document.getElementById('player-title'),
  playerBadge: document.getElementById('player-badge'),
  iframe: document.getElementById('scorm-iframe'),
  iframeShell: document.getElementById('iframe-shell'),
  lmsDrawer: document.getElementById('lms-drawer'),
  toggleLmsBtn: document.getElementById('btn-toggle-lms'),
  resetCmiBtn: document.getElementById('btn-reset-cmi'),
  closeModalBtn: document.getElementById('btn-close-modal'),
  kpiStatus: document.getElementById('kpi-status'),
  kpiScore: document.getElementById('kpi-score'),
  kpiLocation: document.getElementById('kpi-location'),
  suspendBox: document.getElementById('suspend-data-box'),
  apiLog: document.getElementById('api-log')
};

let allLessons = [];
let activeTag = 'All';
let searchQuery = '';
let currentLesson = null;
let activeP5Instances = [];

const hero3D = initThreeHero(document.getElementById('three-hero-canvas'));
initRiveBadge(document.getElementById('rive-badge-canvas'), document.getElementById('rive-fallback-svg'));
const updateTelemetryChart = initTelemetryChart(document.getElementById('telemetry-chart'));

const scormEmulator = new ScormEmulator({
  onLog: ({ time, fn, args, result }) => {
    const line = document.createElement('div');
    line.className = 'log-line';
    line.innerHTML = `<span class="muted">${time}</span> <span class="fn">${fn}</span>(${escapeHtml(args)}) &rarr; <span class="val">${escapeHtml(result)}</span>`;
    els.apiLog.prepend(line);
  },
  onUpdate: ({ status, score, location, suspendData }) => {
    els.kpiStatus.textContent = status || 'not attempted';
    els.kpiScore.textContent = score != null ? `${score}%` : '--';
    els.kpiLocation.textContent = location || '--';
    els.suspendBox.textContent = suspendData || '(empty)';
    updateTelemetryChart(score);
  }
});

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getAllTags(lessons) {
  const set = new Set();
  lessons.forEach((l) => (l.tags || []).forEach((t) => set.add(t)));
  return Array.from(set);
}

function renderFilterChips(tags) {
  const all = ['All', ...tags];
  els.filterChips.innerHTML = '';
  for (const tag of all) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip${activeTag === tag ? ' active' : ''}`;
    btn.textContent = tag;
    btn.addEventListener('click', () => {
      activeTag = tag;
      renderFilterChips(tags);
      renderLessons();
    });
    els.filterChips.appendChild(btn);
  }
}

function clearP5Instances() {
  activeP5Instances.forEach((inst) => inst.remove());
  activeP5Instances = [];
}

function renderLessons() {
  clearP5Instances();

  const q = searchQuery.trim().toLowerCase();
  const filtered = allLessons.filter((lesson) => {
    const matchesTag = activeTag === 'All' || (lesson.tags || []).includes(activeTag);
    const haystack = `${lesson.title} ${lesson.description} ${(lesson.tags || []).join(' ')} ${lesson.scormVersion}`.toLowerCase();
    const matchesSearch = !q || haystack.includes(q);
    return matchesTag && matchesSearch;
  });

  els.resultsLabel.textContent = `Showing ${filtered.length} of ${allLessons.length} package${allLessons.length === 1 ? '' : 's'}`;
  els.lessonGrid.innerHTML = '';

  if (filtered.length === 0) {
    els.lessonGrid.innerHTML = `<div class="glass-card" style="grid-column:1/-1;text-align:center;">No SCORM packages match your filter. Click <strong>Reset</strong> to view all.</div>`;
    return;
  }

  for (const lesson of filtered) {
    const saved = scormEmulator.getSavedSummary(lesson.slug);
    const statusPill = saved?.status && saved.status !== 'not attempted'
      ? `<span class="thumb-status">${escapeHtml(saved.status)}${saved.score ? ` · ${saved.score}%` : ''}</span>`
      : '';

    const card = document.createElement('article');
    card.className = 'lesson-card';
    card.innerHTML = `
      <div class="lesson-thumb">
        ${lesson.thumbnailUrl ? `<img src="${lesson.thumbnailUrl}" alt="${escapeHtml(lesson.title)}" loading="lazy" />` : `<div class="p5-thumb-host"></div>`}
        <span class="thumb-badge">${escapeHtml(lesson.scormVersion)}</span>
        ${statusPill}
      </div>
      <div class="lesson-body">
        <h3>${escapeHtml(lesson.title)}</h3>
        <p class="lesson-desc">${escapeHtml(lesson.description)}</p>
        <div class="lesson-tags">
          ${(lesson.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}
        </div>
        <div class="lesson-foot">
          <span class="lesson-meta">${escapeHtml(lesson.duration)} &bull; ${lesson.sizeKB} KB</span>
          <button class="btn-primary launch-btn" type="button">Launch Lesson</button>
        </div>
      </div>
    `;

    if (!lesson.thumbnailUrl) {
      const host = card.querySelector('.p5-thumb-host');
      activeP5Instances.push(mountP5Thumbnail(host, lesson.slug + lesson.title));
    }

    card.querySelector('.launch-btn').addEventListener('click', () => openLesson(lesson));
    els.lessonGrid.appendChild(card);
  }

  gsap.fromTo(
    '.lesson-card',
    { opacity: 0, y: 20 },
    { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, ease: 'power2.out', clearProps: 'transform' }
  );
}

function openLesson(lesson) {
  currentLesson = lesson;
  hero3D.pause();

  els.playerTitle.textContent = lesson.title;
  els.playerBadge.textContent = lesson.scormVersion;
  els.apiLog.innerHTML = '';

  scormEmulator.attach(lesson.slug, lesson.scormVersion);

  els.modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  gsap.fromTo(els.modal, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: 'power1.out' });
  els.iframe.src = lesson.launchUrl;
}

function closeLesson() {
  els.iframe.src = 'about:blank';
  els.modal.classList.add('hidden');
  document.body.style.overflow = '';
  currentLesson = null;
  hero3D.resume();
  renderLessons(); // Refresh saved completion/score badges on cards
}

// Modal & Filter controls
els.closeModalBtn.addEventListener('click', closeLesson);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.modal.classList.contains('hidden')) closeLesson();
});

els.toggleLmsBtn.addEventListener('click', () => {
  els.lmsDrawer.classList.toggle('collapsed');
});

els.resetCmiBtn.addEventListener('click', () => {
  if (!currentLesson) return;
  els.apiLog.innerHTML = '';
  scormEmulator.resetCurrent();
  els.iframe.src = currentLesson.launchUrl;
});

document.querySelectorAll('.vp-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.vp-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    els.iframeShell.className = `iframe-shell vp-${btn.dataset.vp}`;
  });
});

els.searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderLessons();
});

els.resetFiltersBtn.addEventListener('click', () => {
  activeTag = 'All';
  searchQuery = '';
  els.searchInput.value = '';
  renderFilterChips(getAllTags(allLessons));
  renderLessons();
});

// Boot
async function boot() {
  try {
    const res = await fetch('/scorm-catalog.json', { cache: 'no-store' });
    const data = await res.json();
    allLessons = data.lessons || [];
  } catch (err) {
    console.error('Failed to load SCORM catalog:', err);
    allLessons = [];
  }

  els.statCount.textContent = String(allLessons.length);
  const tags = getAllTags(allLessons);

  renderPortfolioStackChart(document.getElementById('portfolio-stack-chart'), allLessons);
  renderFilterChips(tags);
  initMatterSkills(document.getElementById('matter-stage'), tags, (clickedTag) => {
    activeTag = activeTag === clickedTag ? 'All' : clickedTag;
    renderFilterChips(tags);
    renderLessons();
  });

  renderLessons();

  gsap.fromTo(
    '.hero-copy > *, .hero-chart-card',
    { opacity: 0, y: 18 },
    { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: 'power2.out' }
  );
}

boot();
