/**
 * SubjectView — Renders subject header, Custom Multi-Chapter Quiz Builder,
 * and individual chapter quiz cards with Practice & Exam launch buttons.
 */

import { storageService } from '../services/storageService.js';

export function renderSubjectView(container, subject, quizzesMeta, { onStartQuiz, onStartCustomQuiz }) {
  const totalQuestions = quizzesMeta.reduce((sum, q) => sum + q.questionCount, 0);
  const showCustomBuilder = quizzesMeta.length >= 2;

  const builderState = {
    selectedIds: new Set(quizzesMeta.map((q) => q.id)),
    questionCount: 20,
    mode: 'practice',
    timeLimitMinutes: 25,
    shuffleQuestions: true,
    shuffleOptions: true,
  };

  const chapterChecklistHtml = quizzesMeta
    .map(
      (q) => `
      <label class="chapter-check-item checked" data-check-id="${q.id}">
        <input type="checkbox" value="${q.id}" checked />
        <div class="chapter-check-text">
          <span class="chapter-check-title">${q.titleAr || q.titleEn}</span>
          <span class="chapter-check-meta" dir="ltr">${q.titleEn ? `${q.titleEn} • ` : ''}${q.questionCount} Qs</span>
        </div>
      </label>
    `
    )
    .join('');

  const quizCardsHtml = quizzesMeta
    .map((q) => {
      const stat = storageService.getQuizStat(q.id);
      const chapterTag = q.chapterNumber ? `الفصل ${q.chapterNumber}` : (q.badgeLabel || 'اختبار تدريبي');
      const bestScoreHtml = stat
        ? `<span class="best-score-pill">أفضل درجة: ${stat.bestScore}%</span>`
        : '';

      return `
        <article class="quiz-item-card">
          <div class="quiz-item-header">
            <span class="chapter-pill">${chapterTag}</span>
            ${bestScoreHtml}
          </div>
          ${q.titleEn ? `<h3 class="quiz-item-title-en" dir="ltr">${q.titleEn}</h3>` : ''}
          <div class="quiz-item-title-ar">${q.titleAr}</div>
          <p class="quiz-item-desc">${q.description}</p>
          <div class="quiz-item-meta">
            <span>${q.questionCount} سؤال</span>
            <span>•</span>
            <span>مدة الاختبار: ${q.timeLimitMinutes} دقيقة</span>
          </div>
          <div class="quiz-item-actions">
            <button type="button" class="btn btn-primary" data-launch-quiz="${q.id}" data-mode="practice">
              وضع التدريب
            </button>
            <button type="button" class="btn btn-secondary" data-launch-quiz="${q.id}" data-mode="exam">
              وضع الاختبار
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="container page-section">
      <div class="breadcrumb-bar">
        <a href="#/" class="back-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          <span>العودة إلى المواد</span>
        </a>
        <span class="course-code-badge" dir="ltr">${subject.code}</span>
      </div>

      <section class="subject-hero">
        <div class="subject-hero-row">
          <div class="subject-hero-info">
            <h1 dir="ltr">${subject.titleEn}</h1>
            <div class="subject-hero-ar">${subject.titleAr}</div>
            <p class="subject-hero-desc">${subject.descriptionAr}</p>
          </div>
          <div class="hero-stats">
            <div class="stat-pill">
              <div>
                <div class="stat-pill-value">${quizzesMeta.length}</div>
                <div class="stat-pill-label">فصول / اختبارات</div>
              </div>
            </div>
            <div class="stat-pill">
              <div>
                <div class="stat-pill-value">${totalQuestions}</div>
                <div class="stat-pill-label">إجمالي الأسئلة</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      ${
        showCustomBuilder
          ? `
      <section class="custom-builder-card" id="custom-builder">
        <div class="builder-header">
          <div class="builder-title-wrap">
            <div class="builder-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
            </div>
            <div>
              <h2 class="builder-title">إنشاء اختبار مخصّص من عدة فصول</h2>
              <p class="builder-subtitle">اختر الفصول التي تريد مراجعتها وحدّد عدد الأسئلة ووضع الاختبار المناسب لك</p>
            </div>
          </div>
          <div class="builder-select-actions">
            <button type="button" class="btn-xs" id="btn-select-all">تحديد الكل</button>
            <button type="button" class="btn-xs" id="btn-clear-all">إلغاء التحديد</button>
          </div>
        </div>

        <div class="chapters-checklist" id="chapters-checklist">
          ${chapterChecklistHtml}
        </div>

        <div class="builder-controls">
          <div class="control-group">
            <label class="control-label">عدد الأسئلة</label>
            <div class="pill-group" data-control="count">
              <button type="button" class="pill-btn" data-value="10">10</button>
              <button type="button" class="pill-btn active" data-value="20">20</button>
              <button type="button" class="pill-btn" data-value="30">30</button>
              <button type="button" class="pill-btn" data-value="50">50</button>
              <button type="button" class="pill-btn" data-value="all">الكل</button>
            </div>
          </div>

          <div class="control-group">
            <label class="control-label">وضع الاختبار</label>
            <div class="pill-group" data-control="mode">
              <button type="button" class="pill-btn active" data-value="practice">وضع التدريب (مع شرح وتلميح)</button>
              <button type="button" class="pill-btn" data-value="exam">وضع الاختبار (مؤقت صارم)</button>
            </div>
          </div>

          <div class="control-group" id="exam-timer-group" style="display: none;">
            <label class="control-label">مدة الاختبار (بالدقائق)</label>
            <div class="pill-group" data-control="timer">
              <button type="button" class="pill-btn" data-value="15">15 د</button>
              <button type="button" class="pill-btn active" data-value="25">25 د</button>
              <button type="button" class="pill-btn" data-value="45">45 د</button>
              <button type="button" class="pill-btn" data-value="60">60 د</button>
            </div>
          </div>
        </div>

        <div class="toggle-row">
          <label class="switch-label">
            <input type="checkbox" id="opt-shuffle-q" checked />
            <span>خلط ترتيب الأسئلة</span>
          </label>
          <label class="switch-label">
            <input type="checkbox" id="opt-shuffle-o" checked />
            <span>خلط ترتيب الخيارات</span>
          </label>
        </div>

        <div class="builder-footer">
          <div class="builder-summary" id="builder-summary"></div>
          <button type="button" class="btn btn-primary" id="btn-start-custom">
            <span>ابدأ الاختبار المخصّص</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          </button>
        </div>
      </section>
      `
          : ''
      }

      <div class="section-header">
        <div>
          <h2 class="section-title">اختبارات الفصول المتاحة</h2>
          <p class="section-subtitle">يمكنك البدء في أي فصل بوضع التدريب الفوري أو بوضع محاكاة الاختبار</p>
        </div>
      </div>

      <div class="quizzes-grid">
        ${quizCardsHtml}
      </div>
    </div>
  `;

  // Individual Quiz Launch Buttons
  container.querySelectorAll('[data-launch-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const quizId = btn.dataset.launchQuiz;
      const mode = btn.dataset.mode;
      onStartQuiz(subject.id, quizId, {
        mode,
        shuffleQuestions: true,
        shuffleOptions: true,
      });
    });
  });

  // Custom Multi-Chapter Builder Wiring
  if (showCustomBuilder) {
    const checklist = container.querySelector('#chapters-checklist');
    const summaryEl = container.querySelector('#builder-summary');
    const startCustomBtn = container.querySelector('#btn-start-custom');
    const timerGroup = container.querySelector('#exam-timer-group');

    const updateBuilderSummary = () => {
      const selectedMetas = quizzesMeta.filter((q) => builderState.selectedIds.has(q.id));
      const availableQs = selectedMetas.reduce((acc, q) => acc + q.questionCount, 0);
      const effectiveCount =
        builderState.questionCount === 'all'
          ? availableQs
          : Math.min(Number(builderState.questionCount), availableQs);

      if (selectedMetas.length === 0) {
        summaryEl.innerHTML = 'الرجاء تحديد فصل واحد على الأقل للبدء.';
        startCustomBtn.disabled = true;
      } else {
        summaryEl.innerHTML = `المحدد: <strong>${selectedMetas.length}</strong> ${
          selectedMetas.length === 1 ? 'فصل' : 'فصول'
        } • سيتم إنشاء اختبار من <strong>${effectiveCount}</strong> سؤال (من أصل ${availableQs} متاح)`;
        startCustomBtn.disabled = false;
      }
    };

    checklist.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const label = cb.closest('.chapter-check-item');
        if (cb.checked) {
          builderState.selectedIds.add(cb.value);
          label.classList.add('checked');
        } else {
          builderState.selectedIds.delete(cb.value);
          label.classList.remove('checked');
        }
        updateBuilderSummary();
      });
    });

    container.querySelector('#btn-select-all').addEventListener('click', () => {
      checklist.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = true;
        builderState.selectedIds.add(cb.value);
        cb.closest('.chapter-check-item').classList.add('checked');
      });
      updateBuilderSummary();
    });

    container.querySelector('#btn-clear-all').addEventListener('click', () => {
      checklist.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = false;
        builderState.selectedIds.delete(cb.value);
        cb.closest('.chapter-check-item').classList.remove('checked');
      });
      updateBuilderSummary();
    });

    container.querySelectorAll('.pill-group').forEach((group) => {
      const type = group.dataset.control;
      group.querySelectorAll('.pill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          group.querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const val = btn.dataset.value;
          if (type === 'count') {
            builderState.questionCount = val === 'all' ? 'all' : Number(val);
          } else if (type === 'mode') {
            builderState.mode = val;
            timerGroup.style.display = val === 'exam' ? 'block' : 'none';
          } else if (type === 'timer') {
            builderState.timeLimitMinutes = Number(val);
          }
          updateBuilderSummary();
        });
      });
    });

    container.querySelector('#opt-shuffle-q').addEventListener('change', (e) => {
      builderState.shuffleQuestions = e.target.checked;
    });
    container.querySelector('#opt-shuffle-o').addEventListener('change', (e) => {
      builderState.shuffleOptions = e.target.checked;
    });

    startCustomBtn.addEventListener('click', () => {
      if (builderState.selectedIds.size === 0) return;
      onStartCustomQuiz(subject.id, Array.from(builderState.selectedIds), {
        questionCount: builderState.questionCount,
        mode: builderState.mode,
        timeLimitMinutes: builderState.timeLimitMinutes,
        shuffleQuestions: builderState.shuffleQuestions,
        shuffleOptions: builderState.shuffleOptions,
      });
    });

    updateBuilderSummary();
  }
}
