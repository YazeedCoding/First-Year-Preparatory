/**
 * QuizView — Interactive Quiz Runner (Practice Mode & Strict Exam Mode)
 * + KaTeX math rendering + Keyboard shortcuts + Auto-save + Results & Filterable Review.
 */

import { formatTime } from '../engine/quizEngine.js';
import { storageService } from '../services/storageService.js';
import { attachScratchpad } from '../components/scratchpad.js';

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderMathIn(el) {
  if (!el || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true },
      ],
      throwOnError: false,
    });
  } catch (err) {
    console.warn('[KaTeX] Render warning:', err);
  }
}

export function mountQuizView(container, engine, { onExit, onRetryMistakes, onRetakeAll, onToast }) {
  let timerId = null;
  let reviewFilter = 'all'; // 'all' | 'wrong' | 'flagged'
  let keyHandler = null;

  // MATH001-only freehand scratchpad state (persists per question during the quiz)
  const isMathSubject = engine.quiz.subjectId === 'math001';
  let scratchpadOpen = false;
  let scratchpadColor = '#f1f5f9';
  const scratchpadStrokesByQuestion = new Map();
  let scratchpadController = null;

  const getStrokesForQuestion = (qIdx) => {
    if (!scratchpadStrokesByQuestion.has(qIdx)) {
      scratchpadStrokesByQuestion.set(qIdx, []);
    }
    return scratchpadStrokesByQuestion.get(qIdx);
  };

  const destroyScratchpad = () => {
    if (scratchpadController) {
      scratchpadController.destroy();
      scratchpadController = null;
    }
  };

  const persistSession = () => {
    if (!engine.submitted) {
      storageService.saveActiveSession(engine.toSnapshot());
    }
  };

  const cleanup = () => {
    destroyScratchpad();
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (keyHandler) {
      document.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
  };

  const handleFinish = (isTimeout = false) => {
    cleanup();
    const results = engine.submit();
    storageService.clearActiveSession();
    storageService.recordAttempt(engine.quiz.id, {
      subjectId: engine.quiz.subjectId,
      percentage: results.percentage,
      correctCount: results.correctCount,
      totalCount: results.totalCount,
    });
    if (isTimeout && onToast) {
      onToast('انتهى وقت الاختبار — تم تسليم إجاباتك تلقائياً');
    }
    renderResults(results);
  };

  const renderExplanationBlock = (q) => {
    const hasEn = Boolean(q.explanationEn);
    const hasAr = Boolean(q.explanationAr || q.explanation);
    if (!hasEn && !hasAr) return '';

    return `
      <div class="explanation-box">
        <div class="explanation-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          <span>الشرح والحل المفصّل</span>
        </div>
        ${
          hasEn
            ? `<div class="explanation-en"><span class="explanation-lang-label">English Solution</span>${escapeHtml(q.explanationEn)}</div>`
            : ''
        }
        ${
          hasAr
            ? `<div class="explanation-ar"><span class="explanation-lang-label">الشرح بالعربية</span>${escapeHtml(q.explanationAr || q.explanation)}</div>`
            : ''
        }
      </div>
    `;
  };

  const showSubmitModal = () => {
    const unanswered = engine.totalQuestions - engine.answeredCount;
    const flaggedCount = engine.flagged.size;
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true">
        <h3>تأكيد تسليم الاختبار</h3>
        <p>
          لقد أجبت على <strong>${engine.answeredCount}</strong> من أصل <strong>${engine.totalQuestions}</strong> سؤال.
          ${unanswered > 0 ? `<br/>يوجد <strong>${unanswered}</strong> سؤال لم تُجب عليه بعد.` : ''}
          ${flaggedCount > 0 ? `<br/>لديك <strong>${flaggedCount}</strong> سؤال مُعلّم للمراجعة.` : ''}
        </p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" id="modal-cancel">مراجعة الأسئلة</button>
          <button type="button" class="btn btn-primary" id="modal-confirm">تسليم وإنهاء الاختبار</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#modal-cancel').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
    modal.querySelector('#modal-confirm').addEventListener('click', () => {
      modal.remove();
      handleFinish(false);
    });
  };

  const renderActiveQuestion = () => {
    destroyScratchpad();
    const q = engine.currentQuestion;
    const idx = engine.currentIndex;
    const currentStrokes = isMathSubject ? getStrokesForQuestion(idx) : [];
    const selected = engine.answers[idx];
    const isAnswered = selected !== undefined;
    const isPractice = engine.mode === 'practice';
    const isFlagged = engine.flagged.has(idx);
    const hintRevealed = engine.revealedHints.has(idx);
    const langClass = q.language === 'ar' ? 'lang-ar' : 'lang-en';
    const letters = q.language === 'ar' ? ['أ', 'ب', 'ج', 'د', 'هـ'] : ['A', 'B', 'C', 'D', 'E'];

    const timerText =
      engine.mode === 'exam'
        ? formatTime(engine.remainingSeconds)
        : formatTime(engine.elapsedSeconds);
    const isLowTime =
      engine.mode === 'exam' &&
      engine.remainingSeconds !== null &&
      engine.remainingSeconds <= 120;

    const optionsHtml = q.options
      .map((opt, optIdx) => {
        let cls = 'option-btn';
        if (isPractice && isAnswered) {
          if (optIdx === q.correctIndex) cls += ' correct';
          else if (optIdx === selected) cls += ' wrong';
        } else if (selected === optIdx) {
          cls += ' selected';
        }
        const disabledAttr = isPractice && isAnswered ? 'disabled' : '';
        return `
          <button type="button" class="${cls}" data-option="${optIdx}" ${disabledAttr}>
            <span class="option-key">${letters[optIdx] || optIdx + 1}</span>
            <span class="option-text">${escapeHtml(opt)}</span>
          </button>
        `;
      })
      .join('');

    const mapPillsHtml = engine.questions
      .map((item, i) => {
        let cls = 'map-pill';
        if (i === idx) cls += ' current';
        const ans = engine.answers[i];
        if (ans !== undefined) {
          if (isPractice) {
            cls += ans === item.correctIndex ? ' practice-correct' : ' practice-wrong';
          } else {
            cls += ' answered';
          }
        }
        if (engine.flagged.has(i)) cls += ' flagged';
        return `<button type="button" class="${cls}" data-goto="${i}" title="السؤال ${i + 1}">${i + 1}</button>`;
      })
      .join('');

    const showHintBtn = isPractice && !isAnswered && q.hint && !hintRevealed;

    container.innerHTML = `
      <div class="container page-section">
        <div class="quiz-topbar">
          <div class="quiz-topbar-info">
            <span class="quiz-mode-badge ${engine.mode}">
              ${isPractice ? 'وضع التدريب — شرح فوري' : 'وضع الاختبار — محاكاة صارمة'}
            </span>
            <div class="quiz-topbar-title">${escapeHtml(engine.quiz.titleAr || engine.quiz.titleEn)}</div>
          </div>

          <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;">
            ${
              isMathSubject
                ? `
              <button type="button" class="btn-scratchpad-toggle ${scratchpadOpen ? 'active' : ''}" id="btn-toggle-scratchpad" aria-expanded="${scratchpadOpen}">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/></svg>
                <span>${scratchpadOpen ? 'إخفاء المسوّدة' : 'ورقة المسوّدة'}</span>
              </button>
            `
                : ''
            }
            <div class="timer-box ${isLowTime ? 'warning' : ''}" id="quiz-timer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              <span>${timerText}</span>
            </div>
            <button type="button" class="btn btn-secondary" id="btn-exit-quiz">خروج</button>
          </div>
        </div>

        <div class="quiz-layout">
          <div class="question-card">
            <div class="question-meta-bar">
              <span class="question-counter">السؤال ${idx + 1} من ${engine.totalQuestions}</span>
              <div class="question-tags">
                ${q.chapterTitle && engine.quiz.isCustom ? `<span class="topic-tag">${escapeHtml(q.chapterTitle)}</span>` : ''}
                ${q.topic ? `<span class="topic-tag" dir="ltr">${escapeHtml(q.topic)}</span>` : ''}
                <button type="button" class="flag-btn ${isFlagged ? 'flagged' : ''}" id="btn-flag">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="${isFlagged ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
                  <span>${isFlagged ? 'مُعلّم للمراجعة' : 'تحديد للمراجعة'}</span>
                </button>
              </div>
            </div>

            <div class="question-body ${langClass}">
              <div class="question-text">${escapeHtml(q.text)}</div>
              ${q.code ? `<pre class="question-code"><code>${escapeHtml(q.code)}</code></pre>` : ''}
            </div>

            ${
              isMathSubject && scratchpadOpen
                ? `
              <section class="scratchpad-panel" aria-label="مساحة الكتابة الحرة">
                <div class="scratchpad-toolbar">
                  <div class="scratchpad-title">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>
                    <span>مساحة الحل الحر (تدعم قلم الآيباد واللمس)</span>
                  </div>
                  <div class="scratchpad-tools">
                    <div class="scratchpad-colors" role="group" aria-label="لون القلم">
                      ${['#f1f5f9', '#60a5fa', '#c084fc', '#fbbf24']
                        .map(
                          (col) => `
                        <button type="button" class="color-dot ${scratchpadColor === col ? 'active' : ''}" data-pen-color="${col}" style="--dot-color:${col};" aria-label="اختيار لون القلم"></button>
                      `
                        )
                        .join('')}
                    </div>
                    <button type="button" class="btn-pad" id="btn-pad-undo" ${currentStrokes.length === 0 ? 'disabled' : ''}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
                      <span>تراجع</span>
                    </button>
                    <button type="button" class="btn-pad btn-pad-danger" id="btn-pad-clear" ${currentStrokes.length === 0 ? 'disabled' : ''}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
                      <span>مسح الكل</span>
                    </button>
                    <button type="button" class="btn-pad" id="btn-pad-hide">
                      <span>إخفاء</span>
                    </button>
                  </div>
                </div>
                <div class="scratchpad-canvas-wrap">
                  <canvas id="math-scratchpad-canvas" class="scratchpad-canvas"></canvas>
                </div>
              </section>
            `
                : ''
            }

            <div class="question-body ${langClass}">
              <div class="options-list">
                ${optionsHtml}
              </div>
            </div>

            ${
              showHintBtn
                ? `
              <div class="hint-area">
                <button type="button" class="btn btn-secondary" id="btn-show-hint">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>
                  <span>إظهار تلميح</span>
                </button>
              </div>
            `
                : ''
            }

            ${
              isPractice && hintRevealed && q.hint
                ? `<div class="hint-box ${langClass}"><strong>تلميح / Hint:</strong> ${escapeHtml(q.hint)}</div>`
                : ''
            }

            ${isPractice && isAnswered ? renderExplanationBlock(q) : ''}

            <div class="question-nav-footer">
              <button type="button" class="btn btn-secondary" id="btn-prev" ${idx === 0 ? 'disabled' : ''}>
                السابق
              </button>

              ${
                idx < engine.totalQuestions - 1
                  ? `<button type="button" class="btn btn-primary" id="btn-next">السؤال التالي</button>`
                  : `<button type="button" class="btn btn-primary" id="btn-finish-bottom">إنهاء وعرض النتيجة</button>`
              }
            </div>
          </div>

          <aside class="quiz-sidebar">
            <div class="sidebar-title">
              <span>خريطة الأسئلة</span>
              <span style="font-size:0.82rem;color:var(--text-muted);">${engine.answeredCount} / ${engine.totalQuestions}</span>
            </div>

            <div class="question-map-grid">
              ${mapPillsHtml}
            </div>

            <div class="map-legend">
              <span class="legend-item"><span class="legend-dot answered"></span> مُجاب</span>
              <span class="legend-item"><span class="legend-dot"></span> غير مُجاب</span>
              <span class="legend-item"><span class="legend-dot flagged"></span> مُعلّم</span>
            </div>

            <button type="button" class="btn btn-primary" style="width:100%;" id="btn-submit-side">
              ${isPractice ? 'إنهاء التدريب وعرض التقرير' : 'تسليم الاختبار'}
            </button>

            <div class="keyboard-tip">
              اختصارات لوحة المفاتيح: <strong>1–4</strong> للاختيار • <strong>F</strong> للتعليم • <strong>الأسهم</strong> للتنقل
            </div>
          </aside>
        </div>
      </div>
    `;

    // Render KaTeX equations inside the active card
    renderMathIn(container);

    // Wire MATH001 Scratchpad toggle & canvas
    if (isMathSubject) {
      container.querySelector('#btn-toggle-scratchpad')?.addEventListener('click', () => {
        scratchpadOpen = !scratchpadOpen;
        renderActiveQuestion();
      });

      if (scratchpadOpen) {
        const canvas = container.querySelector('#math-scratchpad-canvas');
        const undoBtn = container.querySelector('#btn-pad-undo');
        const clearBtn = container.querySelector('#btn-pad-clear');
        const updatePadButtons = () => {
          const isEmpty = currentStrokes.length === 0;
          if (undoBtn) undoBtn.disabled = isEmpty;
          if (clearBtn) clearBtn.disabled = isEmpty;
        };

        scratchpadController = attachScratchpad(canvas, {
          strokes: currentStrokes,
          getColor: () => scratchpadColor,
          onStrokesChange: updatePadButtons,
        });

        undoBtn?.addEventListener('click', () => scratchpadController?.undo());
        clearBtn?.addEventListener('click', () => scratchpadController?.clear());
        container.querySelector('#btn-pad-hide')?.addEventListener('click', () => {
          scratchpadOpen = false;
          renderActiveQuestion();
        });
        container.querySelectorAll('[data-pen-color]').forEach((dot) => {
          dot.addEventListener('click', () => {
            scratchpadColor = dot.dataset.penColor;
            container.querySelectorAll('[data-pen-color]').forEach((d) => d.classList.remove('active'));
            dot.classList.add('active');
          });
        });
      }
    }

    // Wire events
    container.querySelectorAll('[data-option]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const optIdx = Number(btn.dataset.option);
        if (engine.selectAnswer(optIdx)) {
          persistSession();
          renderActiveQuestion();
        }
      });
    });

    container.querySelector('#btn-flag')?.addEventListener('click', () => {
      engine.toggleFlag();
      persistSession();
      renderActiveQuestion();
    });

    container.querySelector('#btn-show-hint')?.addEventListener('click', () => {
      engine.revealHint();
      persistSession();
      renderActiveQuestion();
    });

    container.querySelector('#btn-prev')?.addEventListener('click', () => {
      if (engine.prev()) {
        persistSession();
        renderActiveQuestion();
      }
    });

    container.querySelector('#btn-next')?.addEventListener('click', () => {
      if (engine.next()) {
        persistSession();
        renderActiveQuestion();
      }
    });

    container.querySelector('#btn-finish-bottom')?.addEventListener('click', () => {
      if (engine.mode === 'exam') showSubmitModal();
      else handleFinish(false);
    });

    container.querySelector('#btn-submit-side')?.addEventListener('click', () => {
      if (engine.mode === 'exam') showSubmitModal();
      else handleFinish(false);
    });

    container.querySelector('#btn-exit-quiz')?.addEventListener('click', () => {
      persistSession();
      cleanup();
      onExit(engine.quiz.subjectId);
    });

    container.querySelectorAll('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.goTo(Number(btn.dataset.goto));
        persistSession();
        renderActiveQuestion();
      });
    });
  };

  const renderResults = (results) => {
    const circumference = 2 * Math.PI * 62;
    const dashOffset = circumference - (results.percentage / 100) * circumference;
    const strokeColor = results.passed ? 'var(--success)' : 'var(--danger)';

    const filteredDetails = results.details.filter((d) => {
      if (reviewFilter === 'wrong') return !d.isCorrect;
      if (reviewFilter === 'flagged') return d.isFlagged;
      return true;
    });

    const breakdownHtml =
      results.chapterBreakdown.length > 1
        ? `
      <section class="breakdown-card">
        <h3 class="section-title" style="font-size:1.15rem;">الأداء حسب الفصل</h3>
        <div class="breakdown-list">
          ${results.chapterBreakdown
            .map(
              (ch) => `
            <div>
              <div class="breakdown-row-head">
                <span>${escapeHtml(ch.title)}</span>
                <span>${ch.correct} / ${ch.total} (${ch.percentage}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${ch.percentage}%"></div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </section>
    `
        : '';

    const reviewHtml =
      filteredDetails.length === 0
        ? `<div class="review-item" style="text-align:center;color:var(--text-muted);">لا توجد أسئلة مطابقة لهذا الفلتر.</div>`
        : filteredDetails
            .map((d) => {
              const q = d.question;
              const langClass = q.language === 'ar' ? 'lang-ar' : 'lang-en';
              const statusText = d.isCorrect ? 'إجابة صحيحة' : d.isSkipped ? 'لم يُجب' : 'إجابة خاطئة';
              const statusColor = d.isCorrect ? 'var(--success)' : 'var(--danger)';
              const userAnsText =
                d.selected !== undefined ? escapeHtml(q.options[d.selected]) : '—';
              const correctAnsText = escapeHtml(q.options[q.correctIndex]);

              return `
                <article class="review-item ${d.isCorrect ? 'is-correct' : 'is-wrong'}">
                  <div class="question-meta-bar" style="margin-bottom:0.85rem;padding-bottom:0.65rem;">
                    <span class="question-counter">السؤال ${d.index + 1}</span>
                    <div class="question-tags">
                      ${d.isFlagged ? '<span class="topic-tag" style="color:var(--warning);">مُعلّم</span>' : ''}
                      <span class="topic-tag" style="color:${statusColor};font-weight:800;">${statusText}</span>
                    </div>
                  </div>
                  <div class="question-body ${langClass}">
                    <div class="question-text" style="font-size:1.05rem;margin-bottom:0.9rem;">${escapeHtml(q.text)}</div>
                    <div style="display:flex;flex-direction:column;gap:0.45rem;font-size:0.94rem;">
                      <div><strong>إجابتك / Your Answer:</strong> <span style="color:${statusColor};font-weight:700;">${userAnsText}</span></div>
                      ${
                        !d.isCorrect
                          ? `<div><strong>الإجابة الصحيحة / Correct Answer:</strong> <span style="color:var(--success);font-weight:700;">${correctAnsText}</span></div>`
                          : ''
                      }
                    </div>
                  </div>
                  ${renderExplanationBlock(q)}
                </article>
              `;
            })
            .join('');

    container.innerHTML = `
      <div class="container page-section">
        <section class="results-card">
          <div class="score-ring-wrap">
            <svg viewBox="0 0 140 140">
              <circle cx="70" cy="70" r="62" fill="none" stroke="var(--border-subtle)" stroke-width="11" />
              <circle cx="70" cy="70" r="62" fill="none" stroke="${strokeColor}" stroke-width="11"
                stroke-linecap="round"
                stroke-dasharray="${circumference}"
                stroke-dashoffset="${dashOffset}" />
            </svg>
            <div class="score-ring-value">${results.percentage}%</div>
          </div>

          <div class="results-badge ${results.passed ? 'pass' : 'fail'}">
            ${results.passed ? 'أحسنت! نتيجة ممتازة' : 'تحتاج لمراجعة إضافية — استمر في التدريب'}
          </div>
          <h2 style="font-size:1.45rem;font-weight:800;margin-bottom:0.25rem;">
            ${escapeHtml(engine.quiz.titleAr || engine.quiz.titleEn)}
          </h2>

          <div class="results-stats-grid">
            <div class="result-stat-box">
              <div class="result-stat-num" style="color:var(--success);">${results.correctCount}</div>
              <div class="result-stat-label">إجابات صحيحة</div>
            </div>
            <div class="result-stat-box">
              <div class="result-stat-num" style="color:var(--danger);">${results.wrongCount}</div>
              <div class="result-stat-label">إجابات خاطئة</div>
            </div>
            <div class="result-stat-box">
              <div class="result-stat-num" style="color:var(--warning);">${results.skippedCount}</div>
              <div class="result-stat-label">غير مُجاب</div>
            </div>
            <div class="result-stat-box">
              <div class="result-stat-num" style="color:var(--primary);">${formatTime(results.elapsedSeconds)}</div>
              <div class="result-stat-label">الوقت المستغرق</div>
            </div>
          </div>

          <div class="results-actions">
            ${
              results.mistakes.length > 0
                ? `<button type="button" class="btn btn-primary" id="btn-retry-mistakes">إعادة الأسئلة الخاطئة فقط (${results.mistakes.length})</button>`
                : ''
            }
            <button type="button" class="btn btn-secondary" id="btn-retake-all">إعادة الاختبار بالكامل</button>
            <button type="button" class="btn btn-secondary" id="btn-back-subject">العودة للمادة</button>
          </div>
        </section>

        ${breakdownHtml}

        <section>
          <div class="review-header">
            <h3 class="section-title" style="font-size:1.25rem;">مراجعة الأسئلة والإجابات</h3>
            <div class="pill-group" id="review-filters">
              <button type="button" class="pill-btn ${reviewFilter === 'all' ? 'active' : ''}" data-filter="all">الكل (${results.totalCount})</button>
              <button type="button" class="pill-btn ${reviewFilter === 'wrong' ? 'active' : ''}" data-filter="wrong">الأخطاء (${results.mistakes.length})</button>
              <button type="button" class="pill-btn ${reviewFilter === 'flagged' ? 'active' : ''}" data-filter="flagged">المُعلّمة (${engine.flagged.size})</button>
            </div>
          </div>
          <div class="review-list">
            ${reviewHtml}
          </div>
        </section>
      </div>
    `;

    renderMathIn(container);

    container.querySelector('#btn-retry-mistakes')?.addEventListener('click', () => {
      const retryQuiz = engine.createMistakesRetryQuiz();
      if (retryQuiz) onRetryMistakes(retryQuiz);
    });

    container.querySelector('#btn-retake-all')?.addEventListener('click', () => {
      onRetakeAll();
    });

    container.querySelector('#btn-back-subject')?.addEventListener('click', () => {
      onExit(engine.quiz.subjectId);
    });

    container.querySelectorAll('#review-filters [data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reviewFilter = btn.dataset.filter;
        renderResults(results);
      });
    });
  };

  // Start Timer
  timerId = setInterval(() => {
    const { timedOut } = engine.tick();
    const timerEl = container.querySelector('#quiz-timer span');
    const timerBox = container.querySelector('#quiz-timer');
    if (timerEl) {
      timerEl.textContent =
        engine.mode === 'exam'
          ? formatTime(engine.remainingSeconds)
          : formatTime(engine.elapsedSeconds);
    }
    if (timerBox && engine.mode === 'exam' && engine.remainingSeconds <= 120) {
      timerBox.classList.add('warning');
    }
    if (engine.elapsedSeconds % 5 === 0) {
      persistSession();
    }
    if (timedOut) {
      handleFinish(true);
    }
  }, 1000);

  // Keyboard shortcuts (1-4 select, F flag, Left/Right navigate)
  keyHandler = (e) => {
    if (engine.submitted || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (['1', '2', '3', '4', '5'].includes(e.key)) {
      const optIdx = Number(e.key) - 1;
      if (optIdx < engine.currentQuestion.options.length) {
        if (engine.selectAnswer(optIdx)) {
          persistSession();
          renderActiveQuestion();
        }
      }
    } else if (e.key === 'f' || e.key === 'F') {
      engine.toggleFlag();
      persistSession();
      renderActiveQuestion();
    } else if (e.key === 'ArrowLeft') {
      // In RTL, ArrowLeft advances forward
      if (engine.next()) {
        persistSession();
        renderActiveQuestion();
      }
    } else if (e.key === 'ArrowRight') {
      if (engine.prev()) {
        persistSession();
        renderActiveQuestion();
      }
    }
  };
  document.addEventListener('keydown', keyHandler);

  // Initial render
  persistSession();
  renderActiveQuestion();

  return cleanup;
}
