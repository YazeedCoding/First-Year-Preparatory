/**
 * App Entry Point — Bootstraps First Year Preparatory SPA,
 * manages theme toggle, resume banner, routing, and view lifecycle.
 */

import { dataService } from './services/dataService.js';
import { storageService } from './services/storageService.js';
import { QuizEngine } from './engine/quizEngine.js';
import { renderHomeView } from './views/homeView.js';
import { renderSubjectView } from './views/subjectView.js';
import { mountQuizView } from './views/quizView.js';
import { parseRoute, navigate } from './router.js';

const appEl = document.getElementById('app');
const resumeSlot = document.getElementById('resume-banner-slot');
const toastContainer = document.getElementById('toast-container');
const themeToggleBtn = document.getElementById('theme-toggle');
const navHomeLink = document.getElementById('nav-home-link');

let activeQuizCleanup = null;
let pendingQuizLaunch = null;

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

function initTheme() {
  const saved = storageService.getTheme();
  document.documentElement.setAttribute('data-theme', saved);
  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    storageService.setTheme(next);
  });
}

function renderResumeBanner() {
  const route = parseRoute();
  const saved = storageService.getActiveSession();
  if (!saved || saved.submitted || route.name === 'quiz' || route.name === 'resume') {
    resumeSlot.innerHTML = '';
    return;
  }

  const title = saved.quiz?.titleAr || saved.quiz?.titleEn || 'اختبار سابق';
  const answered = Object.keys(saved.answers || {}).length;
  const total = (saved.questions || []).length;

  resumeSlot.innerHTML = `
    <div class="resume-banner">
      <div class="container resume-banner-inner">
        <div class="resume-banner-text">
          <span>لديك اختبار غير مكتمل: <strong>${title}</strong> (${answered} / ${total} سؤال)</span>
        </div>
        <div class="resume-banner-actions">
          <button type="button" class="btn-resume-go" id="btn-resume-now">استكمال الاختبار</button>
          <button type="button" class="btn-resume-dismiss" id="btn-resume-clear">تجاهل</button>
        </div>
      </div>
    </div>
  `;

  resumeSlot.querySelector('#btn-resume-now').addEventListener('click', () => {
    navigate('/resume');
  });
  resumeSlot.querySelector('#btn-resume-clear').addEventListener('click', () => {
    storageService.clearActiveSession();
    resumeSlot.innerHTML = '';
  });
}

function cleanupCurrentView() {
  if (activeQuizCleanup) {
    activeQuizCleanup();
    activeQuizCleanup = null;
  }
}

function launchEngine(engine, retakeFactory) {
  cleanupCurrentView();
  resumeSlot.innerHTML = '';
  window.scrollTo({ top: 0, behavior: 'instant' });
  activeQuizCleanup = mountQuizView(appEl, engine, {
    onExit: (subjectId) => navigate(`/subject/${subjectId}`),
    onRetryMistakes: (retryQuiz) => {
      const retryEngine = new QuizEngine({
        quiz: retryQuiz,
        mode: 'practice',
        shuffleQuestions: true,
        shuffleOptions: true,
      });
      launchEngine(retryEngine, () => launchEngine(new QuizEngine({ quiz: retryQuiz, mode: 'practice' }), retakeFactory));
    },
    onRetakeAll: () => {
      if (retakeFactory) retakeFactory();
    },
    onToast: showToast,
  });
}

async function handleRoute() {
  cleanupCurrentView();
  const route = parseRoute();
  navHomeLink.classList.toggle('active', route.name === 'home');
  renderResumeBanner();

  try {
    if (route.name === 'home') {
      appEl.innerHTML = `<div class="loading-screen"><div class="spinner"></div><p>جاري تحميل المواد...</p></div>`;
      const subjects = await dataService.getAllSubjectsWithStats();
      renderHomeView(appEl, subjects);
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    if (route.name === 'subject') {
      appEl.innerHTML = `<div class="loading-screen"><div class="spinner"></div><p>جاري تحميل الفصول...</p></div>`;
      const subject = await dataService.getSubjectById(route.subjectId);
      if (!subject) {
        showToast('المادة المطلوبة غير موجودة.');
        navigate('/');
        return;
      }
      if (subject.comingSoon) {
        showToast('هذه المادة قيد التجهيز وستتوفر قريبًا');
        navigate('/');
        return;
      }
      const quizzesMeta = await dataService.getSubjectQuizzesMeta(subject.id);
      renderSubjectView(appEl, subject, quizzesMeta, {
        onStartQuiz: async (subjectId, quizId, opts) => {
          pendingQuizLaunch = { type: 'single', subjectId, quizId, opts };
          navigate(`/quiz/${subjectId}/${quizId}`);
        },
        onStartCustomQuiz: async (subjectId, chapterIds, opts) => {
          appEl.innerHTML = `<div class="loading-screen"><div class="spinner"></div><p>جاري تجهيز الاختبار المخصّص...</p></div>`;
          const customQuiz = await dataService.buildCustomQuiz(subjectId, chapterIds, opts);
          const buildAndLaunch = () => {
            const engine = new QuizEngine({
              quiz: customQuiz,
              mode: opts.mode,
              shuffleQuestions: opts.shuffleQuestions,
              shuffleOptions: opts.shuffleOptions,
              timeLimitMinutes: opts.timeLimitMinutes,
            });
            launchEngine(engine, buildAndLaunch);
          };
          buildAndLaunch();
        },
      });
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    if (route.name === 'quiz') {
      appEl.innerHTML = `<div class="loading-screen"><div class="spinner"></div><p>جاري تحميل الاختبار...</p></div>`;
      const subjCheck = await dataService.getSubjectById(route.subjectId);
      if (subjCheck?.comingSoon) {
        showToast('هذه المادة قيد التجهيز وستتوفر قريبًا.');
        navigate('/');
        return;
      }
      const quiz = await dataService.getQuiz(route.subjectId, route.quizId);
      const opts =
        pendingQuizLaunch &&
        pendingQuizLaunch.type === 'single' &&
        pendingQuizLaunch.quizId === route.quizId
          ? pendingQuizLaunch.opts
          : { mode: 'practice', shuffleQuestions: true, shuffleOptions: true };
      pendingQuizLaunch = null;

      const buildAndLaunch = () => {
        const engine = new QuizEngine({
          quiz,
          mode: opts.mode,
          shuffleQuestions: opts.shuffleQuestions,
          shuffleOptions: opts.shuffleOptions,
        });
        launchEngine(engine, buildAndLaunch);
      };
      buildAndLaunch();
      return;
    }

    if (route.name === 'resume') {
      const saved = storageService.getActiveSession();
      if (!saved || saved.submitted) {
        navigate('/');
        return;
      }
      const engine = new QuizEngine({ fromSnapshot: saved });
      launchEngine(engine, () => navigate(`/subject/${saved.quiz.subjectId}`));
      return;
    }
  } catch (err) {
    console.error('[App] Route error:', err);
    appEl.innerHTML = `
      <div class="container page-section" style="text-align:center;padding:4rem 1rem;">
        <h2 style="margin-bottom:0.75rem;">حدث خطأ أثناء تحميل البيانات</h2>
        <p style="color:var(--text-secondary);margin-bottom:1.5rem;">${err.message || 'تأكد من تشغيل الموقع عبر خادم محلي (HTTP Server).'}</p>
        <a href="#/" class="btn btn-primary">العودة للرئيسية</a>
      </div>
    `;
  }
}

initTheme();
window.addEventListener('hashchange', handleRoute);
handleRoute();
