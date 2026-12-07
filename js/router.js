/**
 * Simple Hash-Based SPA Router
 * Supported routes:
 *   #/                        -> Home
 *   #/subject/:subjectId      -> Subject & Custom Quiz Builder
 *   #/quiz/:subjectId/:quizId -> Individual Quiz
 *   #/resume                  -> Resume auto-saved quiz
 */

export function parseRoute() {
  const hash = window.location.hash.replace(/^#/, '') || '/';
  const parts = hash.split('/').filter(Boolean);

  if (parts.length === 0) {
    return { name: 'home' };
  }
  if (parts[0] === 'subject' && parts[1]) {
    return { name: 'subject', subjectId: parts[1] };
  }
  if (parts[0] === 'quiz' && parts[1] && parts[2]) {
    return { name: 'quiz', subjectId: parts[1], quizId: parts[2] };
  }
  if (parts[0] === 'resume') {
    return { name: 'resume' };
  }
  return { name: 'home' };
}

export function navigate(path) {
  const target = path.startsWith('#') ? path : `#${path}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}
