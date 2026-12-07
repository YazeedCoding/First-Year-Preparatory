/**
 * HomeView — Renders Hero section with dynamic platform stats
 * and the 4 big interactive subject cards (MATH001, CS001, COMM001, CI001).
 */

import { storageService } from '../services/storageService.js';

const SUBJECT_ICONS = {
  math: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="12" x2="10" y2="12"/><line x1="14" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="10" y2="16"/><line x1="14" y1="16" x2="16" y2="16"/></svg>`,
  cs: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>`,
  comm: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
  academic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="9" y1="7" x2="15" y2="7"/><line x1="9" y1="11" x2="15" y2="11"/></svg>`,
};

const ACCENT_GRADIENTS = {
  math001: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)',
  cs001: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
  comm001: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
  ci001: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
};

export function renderHomeView(container, subjects) {
  const activeSubjects = subjects.filter((s) => !s.comingSoon);
  const totalQuizzes = activeSubjects.reduce((sum, s) => sum + s.quizCount, 0);
  const totalQuestions = activeSubjects.reduce((sum, s) => sum + s.totalQuestions, 0);

  const lockIconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;

  const cardsHtml = subjects
    .map((subject) => {
      const iconSvg = SUBJECT_ICONS[subject.icon] || SUBJECT_ICONS.academic;
      const accent = subject.accent || '#2563eb';
      const grad = ACCENT_GRADIENTS[subject.id] || 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)';

      if (subject.comingSoon) {
        return `
          <div class="subject-card is-locked" aria-disabled="true" style="--card-accent: ${accent}; --card-accent-grad: ${grad};">
            <div class="subject-card-top">
              <div class="subject-icon-wrap" aria-hidden="true">${iconSvg}</div>
              <div class="subject-badges">
                <span class="course-code-badge" dir="ltr">${subject.code}</span>
                <span class="coming-soon-badge">
                  ${lockIconSvg}
                  <span>قريبًا</span>
                </span>
              </div>
            </div>

            <h2 class="subject-title-en" dir="ltr">${subject.titleEn}</h2>
            <div class="subject-title-ar">${subject.titleAr}</div>
            <p class="subject-desc">${subject.descriptionAr}</p>

            <div class="subject-cta is-locked-cta">
              ${lockIconSvg}
              <span>قريبًا — جاري تجهيز الاختبارات</span>
            </div>
          </div>
        `;
      }

      const quizIds = subject.quizzesMeta.map((q) => q.id);
      const completion = storageService.getSubjectCompletion(subject.id, quizIds);
      const langLabel = subject.language === 'ar' ? 'اختبارات عربية' : 'English + شرح عربي';

      return `
        <a href="#/subject/${subject.id}" class="subject-card" style="--card-accent: ${accent}; --card-accent-grad: ${grad};">
          <div class="subject-card-top">
            <div class="subject-icon-wrap" aria-hidden="true">${iconSvg}</div>
            <div class="subject-badges">
              <span class="course-code-badge" dir="ltr">${subject.code}</span>
              <span class="lang-badge">${langLabel}</span>
            </div>
          </div>

          <h2 class="subject-title-en" dir="ltr">${subject.titleEn}</h2>
          <div class="subject-title-ar">${subject.titleAr}</div>
          <p class="subject-desc">${subject.descriptionAr}</p>

          <div class="subject-meta-row">
            <div class="subject-meta-items">
              <span class="subject-meta-item">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                ${subject.quizCount} ${subject.quizCount === 1 ? 'اختبار' : 'اختبارات / فصول'}
              </span>
              <span class="subject-meta-item">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                ${subject.totalQuestions} سؤال
              </span>
            </div>
          </div>

          <div class="subject-progress">
            <div class="progress-header">
              <span>تقدّمك في المادة</span>
              <span>${completion.completed} / ${completion.total} (${completion.percent}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${completion.percent}%"></div>
            </div>
          </div>

          <div class="subject-cta">
            <span>استعراض الفصول والاختبارات</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          </div>
        </a>
      `;
    })
    .join('');

  container.innerHTML = `
    <section class="hero">
      <div class="container hero-content">
        <div class="hero-badge">
          <span class="hero-badge-dot"></span>
          <span>منصة مجانية وتفاعلية لطلاب السنة التحضيرية</span>
        </div>
        <h1>
          استعد لاختبارات <span class="gradient-text">السنة التحضيرية</span> بذكاء وثقة
        </h1>
        <p class="hero-desc">
          تدرّب على المواد المشتركة عبر وضع التدريب مع الشرح المفصّل، أو اختبر نفسك في وضع محاكاة الاختبار الحقيقي، أو صمّم اختبارك المخصّص من الفصول التي تختارها.
        </p>

        <div class="hero-stats">
          <div class="stat-pill">
            <div class="stat-pill-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
            </div>
            <div>
              <div class="stat-pill-value">${subjects.length}</div>
              <div class="stat-pill-label">مواد أساسية</div>
            </div>
          </div>

          <div class="stat-pill">
            <div class="stat-pill-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            </div>
            <div>
              <div class="stat-pill-value">${totalQuizzes}</div>
              <div class="stat-pill-label">اختبار وفصل</div>
            </div>
          </div>

          <div class="stat-pill">
            <div class="stat-pill-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </div>
            <div>
              <div class="stat-pill-value">${totalQuestions}+</div>
              <div class="stat-pill-label">سؤال تدريبي</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="subjects-section">
      <div class="container">
        <div class="section-header">
          <div>
            <h2 class="section-title">المواد الدراسية المشتركة</h2>
            <p class="section-subtitle">اختر المادة للبدء في مراجعة الفصول أو إنشاء اختبار مخصّص</p>
          </div>
        </div>
        <div class="subjects-grid">
          ${cardsHtml}
        </div>
      </div>
    </section>
  `;
}
