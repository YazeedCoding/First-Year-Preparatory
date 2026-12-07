/**
 * QuizEngine — Pure state machine for Practice Mode & Strict Exam Simulation Mode.
 * Handles question/option shuffling (with safe correctIndex remapping),
 * hints (Practice only), flagging, countdown timer, per-chapter breakdown,
 * mistakes retry generation, and JSON snapshot serialization for auto-save/resume.
 */

import { shuffleArray } from '../services/dataService.js';

export class QuizEngine {
  constructor({
    quiz,
    mode = 'practice', // 'practice' | 'exam'
    shuffleQuestions = false,
    shuffleOptions = false,
    timeLimitMinutes = null,
    fromSnapshot = null,
  }) {
    if (fromSnapshot) {
      this.quiz = fromSnapshot.quiz;
      this.mode = fromSnapshot.mode;
      this.questions = fromSnapshot.questions;
      this.answers = { ...fromSnapshot.answers };
      this.flagged = new Set(fromSnapshot.flagged || []);
      this.revealedHints = new Set(fromSnapshot.revealedHints || []);
      this.currentIndex = fromSnapshot.currentIndex || 0;
      this.remainingSeconds = fromSnapshot.remainingSeconds;
      this.elapsedSeconds = fromSnapshot.elapsedSeconds || 0;
      this.submitted = Boolean(fromSnapshot.submitted);
      return;
    }

    this.quiz = {
      id: quiz.id,
      subjectId: quiz.subjectId,
      titleAr: quiz.titleAr || quiz.title || '',
      titleEn: quiz.titleEn || '',
      language: quiz.language || 'en',
      bilingualExplanations: quiz.bilingualExplanations ?? (quiz.language === 'en'),
      passScore: quiz.passScore || 60,
      isCustom: Boolean(quiz.isCustom),
    };
    this.mode = mode;

    let prepared = quiz.questions.map((q) => {
      if (!shuffleOptions) {
        return { ...q, options: [...q.options] };
      }
      const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
      const mixed = shuffleArray(indexed);
      return {
        ...q,
        options: mixed.map((item) => item.text),
        correctIndex: mixed.findIndex((item) => item.isCorrect),
      };
    });

    if (shuffleQuestions) {
      prepared = shuffleArray(prepared);
    }

    this.questions = prepared;
    this.answers = {}; // { [questionIndex]: selectedOptionIndex }
    this.flagged = new Set();
    this.revealedHints = new Set();
    this.currentIndex = 0;

    const mins = timeLimitMinutes ?? quiz.timeLimitMinutes ?? 20;
    this.remainingSeconds = mode === 'exam' ? Math.max(1, Number(mins)) * 60 : null;
    this.elapsedSeconds = 0;
    this.submitted = false;
  }

  get currentQuestion() {
    return this.questions[this.currentIndex];
  }

  get totalQuestions() {
    return this.questions.length;
  }

  get answeredCount() {
    return Object.keys(this.answers).length;
  }

  selectAnswer(optionIndex) {
    if (this.submitted) return false;
    // In Practice Mode, once answered, lock that question so explanation is shown clearly
    if (this.mode === 'practice' && this.answers[this.currentIndex] !== undefined) {
      return false;
    }
    this.answers[this.currentIndex] = optionIndex;
    return true;
  }

  toggleFlag(index = this.currentIndex) {
    if (this.submitted) return;
    if (this.flagged.has(index)) {
      this.flagged.delete(index);
    } else {
      this.flagged.add(index);
    }
  }

  revealHint(index = this.currentIndex) {
    // Strict Exam Mode never allows hints
    if (this.mode !== 'practice') return false;
    this.revealedHints.add(index);
    return true;
  }

  goTo(index) {
    if (index >= 0 && index < this.questions.length) {
      this.currentIndex = index;
    }
  }

  next() {
    if (this.currentIndex < this.questions.length - 1) {
      this.currentIndex++;
      return true;
    }
    return false;
  }

  prev() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      return true;
    }
    return false;
  }

  tick() {
    if (this.submitted) return { timedOut: false };
    this.elapsedSeconds++;
    if (this.mode === 'exam' && this.remainingSeconds !== null) {
      this.remainingSeconds = Math.max(0, this.remainingSeconds - 1);
      if (this.remainingSeconds === 0) {
        this.submit();
        return { timedOut: true };
      }
    }
    return { timedOut: false };
  }

  submit() {
    this.submitted = true;
    return this.getResults();
  }

  getResults() {
    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;
    const chapterMap = new Map();
    const mistakes = [];

    const details = this.questions.map((q, idx) => {
      const selected = this.answers[idx];
      const isSkipped = selected === undefined;
      const isCorrect = !isSkipped && selected === q.correctIndex;

      if (isSkipped) skippedCount++;
      else if (isCorrect) correctCount++;
      else wrongCount++;

      if (!isCorrect) {
        mistakes.push(q);
      }

      const chKey = q.chapterId || this.quiz.id;
      const chLabel = q.chapterTitle || this.quiz.titleAr || this.quiz.titleEn;
      if (!chapterMap.has(chKey)) {
        chapterMap.set(chKey, { id: chKey, title: chLabel, correct: 0, total: 0 });
      }
      const chStat = chapterMap.get(chKey);
      chStat.total++;
      if (isCorrect) chStat.correct++;

      return {
        index: idx,
        question: q,
        selected,
        isCorrect,
        isSkipped,
        isFlagged: this.flagged.has(idx),
      };
    });

    const totalCount = this.questions.length;
    const percentage = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const passed = percentage >= (this.quiz.passScore || 60);

    const chapterBreakdown = Array.from(chapterMap.values()).map((c) => ({
      ...c,
      percentage: c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0,
    }));

    return {
      correctCount,
      wrongCount,
      skippedCount,
      totalCount,
      percentage,
      passed,
      elapsedSeconds: this.elapsedSeconds,
      chapterBreakdown,
      mistakes,
      details,
    };
  }

  createMistakesRetryQuiz() {
    const { mistakes } = this.getResults();
    if (mistakes.length === 0) return null;
    return {
      id: `retry-${this.quiz.id}-${Date.now()}`,
      subjectId: this.quiz.subjectId,
      titleAr: `إعادة الأخطاء — ${this.quiz.titleAr || this.quiz.titleEn}`,
      titleEn: `Mistakes Review — ${this.quiz.titleEn || this.quiz.titleAr}`,
      language: this.quiz.language,
      bilingualExplanations: this.quiz.bilingualExplanations,
      passScore: this.quiz.passScore,
      timeLimitMinutes: Math.max(5, Math.ceil(mistakes.length * 1.5)),
      questions: mistakes,
    };
  }

  toSnapshot() {
    return {
      quiz: this.quiz,
      mode: this.mode,
      questions: this.questions,
      answers: this.answers,
      flagged: Array.from(this.flagged),
      revealedHints: Array.from(this.revealedHints),
      currentIndex: this.currentIndex,
      remainingSeconds: this.remainingSeconds,
      elapsedSeconds: this.elapsedSeconds,
      submitted: this.submitted,
      savedAt: Date.now(),
    };
  }
}

export function formatTime(totalSeconds) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
