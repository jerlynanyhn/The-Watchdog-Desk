export function calculateRank(totalScore: number): string {
  if (totalScore >= 8000) return 'Editor-in-Chief';
  if (totalScore >= 5500) return 'Managing Editor';
  if (totalScore >= 3200) return 'Copy Desk Chief';
  if (totalScore >= 1200) return 'Junior Copy Editor';
  return 'Proofreader Trainee';
}

const LIFE_REGEN_MS = 10 * 60 * 1000; // 1 life per 10 minutes

// Life regeneration (max 5). newUpdatedAt keeps leftover regen progress.
export function computeCurrentLives(livesCount: number, livesUpdatedAt: string) {
  const now = Date.now();

  if (livesCount >= 5) {
    return { currentLives: 5, justRefilled: false, newUpdatedAt: new Date(now).toISOString() };
  }

  const lastMs = new Date(livesUpdatedAt).getTime();
  const regen = Math.max(0, Math.floor((now - lastMs) / LIFE_REGEN_MS));
  const currentLives = Math.min(5, livesCount + regen);
  const newUpdatedAt =
    currentLives >= 5
      ? new Date(now).toISOString()
      : new Date(lastMs + regen * LIFE_REGEN_MS).toISOString();

  return { currentLives, justRefilled: currentLives === 5 && livesCount < 5, newUpdatedAt };
}

// Single source of truth for every scoring number
export const SCORING = {
  PER_WORD: 100,
  MAX_CREDIBILITY: 5, // each mistake removes one
  PER_CREDIBILITY: 50,
  PER_SECOND: 3,
  PER_HINT: 25,
  DUEL_BONUS: 150,
  MAX_DUEL_BONUSES: 4, // lifetime
  MIN_GHOST_FOR_BONUS: 500, // rival's best round must be at least this
} as const;

export function scoreBreakdown(p: {
  wordsSolved: number;
  mistakes: number;
  secondsLeft: number;
  hintsUsed: number;
}) {
  const words = p.wordsSolved * SCORING.PER_WORD;
  const credibility =
    Math.max(0, SCORING.MAX_CREDIBILITY - p.mistakes) * SCORING.PER_CREDIBILITY;
  const speed = Math.max(0, p.secondsLeft) * SCORING.PER_SECOND;
  const hints = p.hintsUsed * SCORING.PER_HINT;
  return { words, credibility, speed, hints, total: Math.max(0, words + credibility + speed - hints) };
}

export function calculateRoundScore(p: {
  wordsSolved: number;
  mistakes: number;
  secondsLeft: number;
  hintsUsed: number;
}) {
  return scoreBreakdown(p).total;
}