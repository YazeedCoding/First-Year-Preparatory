/**
 * DataService — Clean abstraction layer for loading subjects & quizzes.
 * Currently fetches static JSON files from ./data/.
 * In the future, swap fetchJson() to call a backend REST API + auth headers
 * without changing any view or quiz engine code.
 */

const SUBJECTS_URL = 'data/subjects.json';

class DataService {
  constructor() {
    this.subjectsCache = null;
    this.quizCache = new Map();
  }

  async fetchJson(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`تعذر تحميل الملف (${res.status}): ${url}`);
    }
    return res.json();
  }

  async getSubjects() {
    if (this.subjectsCache) return this.subjectsCache;
    const data = await this.fetchJson(SUBJECTS_URL);
    if (!data || !Array.isArray(data.subjects)) {
      throw new Error('تنسيق ملف subjects.json غير صالح.');
    }
    this.subjectsCache = data.subjects;
    return this.subjectsCache;
  }

  async getSubjectById(subjectId) {
    const subjects = await this.getSubjects();
    return subjects.find((s) => s.id === subjectId) || null;
  }

  validateQuiz(quiz, sourceFile) {
    if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      throw new Error(`ملف الاختبار فارغ أو غير صالح: ${sourceFile}`);
    }
    quiz.questions.forEach((q, idx) => {
      if (!q.text || !Array.isArray(q.options) || q.options.length < 2) {
        throw new Error(`سؤال رقم ${idx + 1} غير مكتمل في ${sourceFile}`);
      }
      if (typeof q.correctIndex !== 'number' || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
        throw new Error(`رقم الإجابة الصحيحة غير صالح في السؤال ${idx + 1} (${sourceFile})`);
      }
    });
    return quiz;
  }

  async getQuiz(subjectId, quizId) {
    const cacheKey = `${subjectId}::${quizId}`;
    if (this.quizCache.has(cacheKey)) {
      return structuredClone(this.quizCache.get(cacheKey));
    }
    const subject = await this.getSubjectById(subjectId);
    if (!subject) throw new Error(`المادة غير موجودة: ${subjectId}`);
    const entry = subject.quizzes.find((q) => q.id === quizId);
    if (!entry) throw new Error(`الاختبار غير موجود: ${quizId}`);

    const quiz = await this.fetchJson(entry.file);
    this.validateQuiz(quiz, entry.file);
    quiz.language = quiz.language || subject.language || 'en';
    quiz.bilingualExplanations = subject.bilingualExplanations ?? (quiz.language === 'en');
    quiz.questions = quiz.questions.map((q) => ({
      ...q,
      chapterId: quiz.id,
      chapterTitle: quiz.titleAr || quiz.titleEn || quiz.id,
      language: q.language || quiz.language,
    }));

    this.quizCache.set(cacheKey, quiz);
    return structuredClone(quiz);
  }

  async getSubjectQuizzesMeta(subjectId) {
    const subject = await this.getSubjectById(subjectId);
    if (!subject) return [];
    const results = await Promise.all(
      subject.quizzes.map(async (entry) => {
        try {
          const quiz = await this.getQuiz(subjectId, entry.id);
          return {
            id: quiz.id,
            subjectId,
            chapterNumber: quiz.chapterNumber ?? null,
            badgeLabel: quiz.badgeLabel || null,
            titleEn: quiz.titleEn || '',
            titleAr: quiz.titleAr || quiz.title || quiz.id,
            description: quiz.description || '',
            language: quiz.language,
            timeLimitMinutes: quiz.timeLimitMinutes || 20,
            passScore: quiz.passScore || 60,
            questionCount: quiz.questions.length,
            tier: quiz.tier || 'free',
          };
        } catch (err) {
          console.error('[DataService] Failed to load quiz:', entry.file, err);
          return null;
        }
      })
    );
    return results.filter(Boolean);
  }

  async getAllSubjectsWithStats() {
    const subjects = await this.getSubjects();
    const enriched = await Promise.all(
      subjects.map(async (subject) => {
        const quizzesMeta = await this.getSubjectQuizzesMeta(subject.id);
        const totalQuestions = quizzesMeta.reduce((acc, q) => acc + q.questionCount, 0);
        return {
          ...subject,
          quizzesMeta,
          quizCount: quizzesMeta.length,
          totalQuestions,
        };
      })
    );
    return enriched;
  }

  /**
   * Builds a custom multi-chapter quiz by fairly sampling questions
   * across the selected chapters.
   */
  async buildCustomQuiz(subjectId, chapterIds, { questionCount = 20, timeLimitMinutes = 25 } = {}) {
    const subject = await this.getSubjectById(subjectId);
    if (!subject) throw new Error('المادة غير موجودة');

    const loadedChapters = await Promise.all(
      chapterIds.map((id) => this.getQuiz(subjectId, id))
    );

    // Fair round-robin sampling from shuffled chapter pools
    const pools = loadedChapters.map((ch) => shuffleArray([...ch.questions]));
    const totalAvailable = pools.reduce((sum, p) => sum + p.length, 0);
    const targetCount = questionCount === 'all'
      ? totalAvailable
      : Math.min(Number(questionCount) || 20, totalAvailable);

    const selected = [];
    let cursor = 0;
    while (selected.length < targetCount) {
      let pickedAny = false;
      for (const pool of pools) {
        if (pool.length > 0 && selected.length < targetCount) {
          selected.push(pool.pop());
          pickedAny = true;
        }
      }
      cursor++;
      if (!pickedAny || cursor > totalAvailable + 5) break;
    }

    const chapterNames = loadedChapters.map((c) =>
      c.chapterNumber ? `ف${c.chapterNumber}` : (c.titleAr || c.titleEn)
    );

    return {
      id: `custom-${subjectId}-${Date.now()}`,
      subjectId,
      isCustom: true,
      selectedChapterIds: chapterIds,
      titleAr: `اختبار مخصّص (${loadedChapters.length} ${loadedChapters.length === 1 ? 'فصل' : 'فصول'})`,
      titleEn: `${subject.code} Custom Quiz (${chapterNames.join(', ')})`,
      description: `أسئلة مختارة من: ${loadedChapters.map((c) => c.titleAr || c.titleEn).join('، ')}`,
      language: subject.language || 'en',
      bilingualExplanations: subject.bilingualExplanations ?? (subject.language === 'en'),
      timeLimitMinutes,
      passScore: 60,
      questions: selected,
    };
  }
}

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const dataService = new DataService();
