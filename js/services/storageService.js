/**
 * StorageService — Persists student progress, theme, and active quiz auto-save
 * in browser localStorage. Structured cleanly for future backend cloud sync.
 */

const KEYS = {
  THEME: 'fyp_theme',
  STATS: 'fyp_quiz_stats',
  ACTIVE_SESSION: 'fyp_active_quiz_session',
};

class StorageService {
  getTheme() {
    try {
      return localStorage.getItem(KEYS.THEME) || 'light';
    } catch {
      return 'light';
    }
  }

  setTheme(theme) {
    try {
      localStorage.setItem(KEYS.THEME, theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  getAllStats() {
    try {
      const raw = localStorage.getItem(KEYS.STATS);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  getQuizStat(quizId) {
    const all = this.getAllStats();
    return all[quizId] || null;
  }

  recordAttempt(quizId, { subjectId, percentage, correctCount, totalCount }) {
    if (!quizId || quizId.startsWith('custom-') || quizId.startsWith('retry-')) {
      // Still track subject-level activity if desired, but don't pollute chapter best scores
      return;
    }
    try {
      const all = this.getAllStats();
      const prev = all[quizId] || { bestScore: 0, attempts: 0 };
      all[quizId] = {
        subjectId,
        bestScore: Math.max(prev.bestScore, percentage),
        lastScore: percentage,
        attempts: prev.attempts + 1,
        correctCount,
        totalCount,
        updatedAt: Date.now(),
      };
      localStorage.setItem(KEYS.STATS, JSON.stringify(all));
    } catch {
      // Ignore storage errors
    }
  }

  getSubjectCompletion(subjectId, quizIds) {
    if (!quizIds || quizIds.length === 0) return { completed: 0, total: 0, percent: 0 };
    const all = this.getAllStats();
    let completed = 0;
    for (const id of quizIds) {
      if (all[id] && all[id].attempts > 0) completed++;
    }
    return {
      completed,
      total: quizIds.length,
      percent: Math.round((completed / quizIds.length) * 100),
    };
  }

  saveActiveSession(snapshot) {
    try {
      localStorage.setItem(KEYS.ACTIVE_SESSION, JSON.stringify(snapshot));
    } catch {
      // Ignore storage errors
    }
  }

  getActiveSession() {
    try {
      const raw = localStorage.getItem(KEYS.ACTIVE_SESSION);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      // Expire saved sessions older than 24 hours
      if (!parsed || !parsed.savedAt || Date.now() - parsed.savedAt > 24 * 60 * 60 * 1000) {
        this.clearActiveSession();
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  clearActiveSession() {
    try {
      localStorage.removeItem(KEYS.ACTIVE_SESSION);
    } catch {
      // Ignore
    }
  }
}

export const storageService = new StorageService();
