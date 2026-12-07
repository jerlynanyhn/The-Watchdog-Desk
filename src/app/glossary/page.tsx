'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, CheckCircle2, Sparkles, Volume2, XCircle } from 'lucide-react';
import editionsData from '@/data/editions.json';
import { supabase } from '@/lib/supabase';
import { calculateRank } from '@/lib/gameRules';
import { PaperPage } from '@/components/PaperPage';
import { btnDisplay } from '@/lib/ui';

type Tier = 'new' | 'familiar' | 'mastered';
type DrillMode = 'definition' | 'word';

interface WordEntry {
  wordId: string;
  answer: string;
  phonetic: string;
  partOfSpeech: string;
  definition: string;
  synonyms: string[];
  example: string;
  category: string;
}

interface GlossaryProgressRow {
  word_id: string;
  mastery_tier: Tier;
  next_review_at: string | null;
}

interface VocabularyItem {
  wordId: string;
  answer: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition: string;
  synonyms?: string[];
  example: string;
}

interface ParagraphData {
  blanks?: VocabularyItem[];
  targets?: VocabularyItem[];
}

interface EditionData {
  category: string;
  paragraphs: ParagraphData[];
}

// Glossary point rules
const POINTS_NEW_TO_FAMILIAR = 15;
const POINTS_FAMILIAR_TO_MASTERED = 25;
const COOLDOWN_MS = 15 * 60 * 1000;

// Every word in the game, built once (the data never changes while the app runs)
const ALL_WORDS: WordEntry[] = (() => {
  const byId = new Map<string, WordEntry>();
  for (const ed of Object.values(editionsData as unknown as Record<string, EditionData>)) {
    for (const p of ed.paragraphs) {
      for (const item of p.blanks || p.targets || []) {
        if (byId.has(item.wordId)) continue;
        byId.set(item.wordId, {
          wordId: item.wordId,
          answer: item.answer,
          phonetic: item.phonetic || '',
          partOfSpeech: item.partOfSpeech || 'term',
          definition: item.definition,
          synonyms: item.synonyms || [],
          example: item.example,
          category: ed.category,
        });
      }
    }
  }
  return [...byId.values()];
})();

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

// Reads the word aloud with the browser's built-in voice (optional feature)
function speak(text: string) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    window.speechSynthesis.speak(u);
  } catch {
    // speech is optional, so a failure here is ignored
  }
}

const TIER_BADGE: Record<Tier, string> = {
  new: 'border-ink bg-brand-red text-paper',
  familiar: 'border-ink bg-row text-ink',
  mastered: 'border-ink bg-brand-green text-paper',
};

export default function GlossaryPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, GlossaryProgressRow>>({});
  const [filterTier, setFilterTier] = useState<'all' | Tier>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Quick practice drill state
  const [drillWord, setDrillWord] = useState<WordEntry | null>(null);
  const [drillMode, setDrillMode] = useState<DrillMode>('definition');
  const [drillOptions, setDrillOptions] = useState<string[]>([]);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [drillResult, setDrillResult] = useState<{ correct: boolean; text: string } | null>(null);
  const [drilling, setDrilling] = useState(false);

  const loadGlossaryData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace('/auth');
      return;
    }
    setUserId(user.id);

    const { data: rows, error: rowsErr } = await supabase
      .from('glossary_progress')
      .select('word_id, mastery_tier, next_review_at')
      .eq('user_id', user.id);
    if (rowsErr) console.error('Glossary load error:', rowsErr.message);
    setLoadError(rowsErr ? rowsErr.message : null);

    const map: Record<string, GlossaryProgressRow> = {};
    for (const r of rows || []) {
      map[r.word_id] = r as GlossaryProgressRow;
    }
    setProgressMap(map);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void loadGlossaryData();
  }, [loadGlossaryData]);

  // Keeps the "due in N min" labels fresh
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  // Esc closes the drill
  useEffect(() => {
    if (!drillWord) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrillWord(null);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drillWord]);

  function startQuickDrill(word: WordEntry) {
    const others = shuffle(ALL_WORDS.filter((w) => w.wordId !== word.wordId)).slice(0, 3);
    // Half the time we show the word and ask for its meaning, half the time the reverse
    const mode = pickRandom<DrillMode>(['definition', 'word']);
    const options =
      mode === 'definition'
        ? shuffle([word.definition, ...others.map((w) => w.definition)])
        : shuffle([word.answer, ...others.map((w) => w.answer)]);
    setDrillWord(word);
    setDrillMode(mode);
    setDrillOptions(options);
    setPickedOption(null);
    setDrillResult(null);
  }

  // Moves a word to a new tier only if it is still in the tier we read.
  // A double click or a second tab therefore can never award points twice.
  async function moveTier(
    uid: string,
    wordId: string,
    fromTier: Tier,
    patch: { mastery_tier?: Tier; next_review_at: string }
  ): Promise<boolean> {
    const { data, error } = await supabase
      .from('glossary_progress')
      .update({ ...patch, last_reviewed_at: new Date().toISOString() })
      .eq('user_id', uid)
      .eq('word_id', wordId)
      .eq('mastery_tier', fromTier)
      .select('word_id');
    if (error) {
      console.error('Glossary update error:', error.message);
      return false;
    }
    return (data ?? []).length > 0;
  }

  async function awardPoints(uid: string, points: number) {
    const { data: fresh, error } = await supabase
      .from('profiles')
      .select('total_score')
      .eq('id', uid)
      .single();
    if (error || !fresh) {
      console.error('Profile read error:', error?.message);
      return;
    }
    const newTotal = fresh.total_score + points;
    const { error: updErr } = await supabase
      .from('profiles')
      .update({ total_score: newTotal, editorial_rank: calculateRank(newTotal) })
      .eq('id', uid);
    if (updErr) console.error('Profile update error:', updErr.message);
  }

  async function handleDrillAnswer(selected: string) {
    if (!drillWord || !userId || drilling || drillResult) return;
    setDrilling(true);
    setPickedOption(selected);

    const word = drillWord;
    const wordLower = word.answer.toLowerCase();
    const record = progressMap[word.wordId];
    const currentTier: Tier = record?.mastery_tier ?? 'new';
    const correctAnswer = drillMode === 'definition' ? word.definition : word.answer;
    const isCorrect = selected === correctAnswer;

    // A familiar word cannot be drilled again until its cooldown is over
    const familiarNotDue =
      currentTier === 'familiar' &&
      record?.next_review_at &&
      new Date(record.next_review_at).getTime() > Date.now();
    if (familiarNotDue) {
      setDrillResult({
        correct: false,
        text: 'This word is on cooldown. Come back when it shows "ready".',
      });
      setDrilling(false);
      return;
    }

    const cooldownEnd = new Date(Date.now() + COOLDOWN_MS).toISOString();
    const rightNow = new Date().toISOString();

    if (isCorrect) {
      if (currentTier === 'new') {
        const moved = await moveTier(userId, word.wordId, 'new', {
          mastery_tier: 'familiar',
          next_review_at: cooldownEnd,
        });
        if (moved) await awardPoints(userId, POINTS_NEW_TO_FAMILIAR);
        setDrillResult({
          correct: true,
          text: moved
            ? `Correct! +${POINTS_NEW_TO_FAMILIAR} pts. "${wordLower}" is now familiar. Drill it again in 15 minutes to master it.`
            : 'Correct! This word was already updated.',
        });
      } else if (currentTier === 'familiar') {
        const moved = await moveTier(userId, word.wordId, 'familiar', {
          mastery_tier: 'mastered',
          next_review_at: rightNow,
        });
        if (moved) await awardPoints(userId, POINTS_FAMILIAR_TO_MASTERED);
        setDrillResult({
          correct: true,
          text: moved
            ? `Correct! +${POINTS_FAMILIAR_TO_MASTERED} pts. "${wordLower}" is now mastered.`
            : 'Correct! This word was already updated.',
        });
      } else {
        setDrillResult({
          correct: true,
          text: `Correct! "${wordLower}" stays mastered (no extra points).`,
        });
      }
    } else {
      // A wrong answer never lowers a tier. Otherwise a player could fail on
      // purpose and earn the same points again and again.
      if (currentTier === 'familiar') {
        await moveTier(userId, word.wordId, 'familiar', { next_review_at: cooldownEnd });
      }
      setDrillResult({
        correct: false,
        text: `Not quite. "${wordLower}" stays ${currentTier}${
          currentTier === 'familiar' ? ' and the 15-minute cooldown restarts' : ''
        }.`,
      });
    }

    await loadGlossaryData();
    setDrilling(false);
  }

  if (loading) {
    return (
      <PaperPage masthead="md" ticker={false}>
        <p role="status" className="py-16 text-center font-display text-xl font-medium uppercase">
          Opening the press glossary...
        </p>
      </PaperPage>
    );
  }

  const unlockedWords = ALL_WORDS.filter((w) => Boolean(progressMap[w.wordId]));
  const filteredWords = unlockedWords.filter(
    (w) => filterTier === 'all' || progressMap[w.wordId]?.mastery_tier === filterTier
  );

  // A familiar word is not drillable until its cooldown is over
  const isDue = (w: WordEntry) => {
    const prog = progressMap[w.wordId];
    return !(
      prog?.mastery_tier === 'familiar' &&
      prog.next_review_at &&
      new Date(prog.next_review_at).getTime() > now
    );
  };
  const drillPool = filteredWords.filter(isDue);
  const hasNextWord = drillPool.some((w) => w.wordId !== drillWord?.wordId);

  // Picks a random word to practice. Words still being learned come first.
  function pickWord(excludeId?: string): WordEntry | null {
    const candidates = drillPool.filter((w) => w.wordId !== excludeId);
    const learning = candidates.filter((w) => progressMap[w.wordId]?.mastery_tier !== 'mastered');
    const pool = learning.length > 0 ? learning : candidates;
    return pool.length > 0 ? pickRandom(pool) : null;
  }

  function startRandomDrill() {
    const w = pickWord();
    if (w) startQuickDrill(w);
  }

  function nextDrillWord() {
    const w = pickWord(drillWord?.wordId);
    if (w) startQuickDrill(w);
    else setDrillWord(null);
  }

  const correctAnswer = drillWord
    ? drillMode === 'definition'
      ? drillWord.definition
      : drillWord.answer
    : '';

  if (drillWord) {
    const tierNow: Tier = progressMap[drillWord.wordId]?.mastery_tier ?? 'new';
    const worth =
      tierNow === 'new'
        ? POINTS_NEW_TO_FAMILIAR
        : tierNow === 'familiar'
        ? POINTS_FAMILIAR_TO_MASTERED
        : 0;
    const closeButton = (
      <button
        onClick={() => setDrillWord(null)}
        className={btnDisplay('outline', '!min-h-9 !px-3 !py-1 !text-xs')}
      >
        Close / Esc
      </button>
    );

    return (
      <PaperPage nav={false} compact topRight={closeButton}>
        <section
          className="mx-auto max-w-xl border-2 border-stroke bg-card p-6 text-center sm:p-8"
          aria-label="Quick practice drill"
        >
          <p className="font-display text-base font-medium uppercase text-brand-red">
            Quick drill &bull; {drillWord.category} &bull; {tierNow} word
          </p>

          {drillMode === 'definition' ? (
            <>
              <h1 className="mt-3 font-display text-5xl font-bold lowercase leading-none sm:text-6xl">
                {drillWord.answer}
              </h1>
              <p className="mt-3 font-display text-lg font-medium uppercase">
                Pick the correct definition
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-3 font-serif text-2xl font-medium leading-snug sm:text-3xl">
                {drillWord.definition}
              </h1>
              <p className="mt-3 font-display text-lg font-medium uppercase">
                Which word fits this definition?
              </p>
            </>
          )}
          <p className="mt-1 font-display text-base font-medium uppercase text-ink/80">
            {worth > 0 ? `Correct answer: +${worth} pts` : 'Mastered word: no extra points'}
          </p>

          <div className="mt-5 flex flex-col gap-2 text-left">
            {drillOptions.map((opt) => {
              const isRight = opt === correctAnswer;
              const isPicked = opt === pickedOption;
              const state = drillResult
                ? isRight
                  ? '!border-brand-green !bg-card'
                  : isPicked
                  ? '!border-brand-red !bg-card'
                  : 'opacity-60'
                : '';
              return (
                <button
                  key={opt}
                  disabled={Boolean(drillResult) || drilling}
                  onClick={() => handleDrillAnswer(opt)}
                  className={`min-h-11 border-2 border-stroke bg-row px-4 py-2 text-left transition-colors hover:border-ink hover:bg-card disabled:cursor-default ${
                    drillMode === 'definition'
                      ? 'font-serif text-base'
                      : 'font-display text-xl font-medium lowercase'
                  } ${state}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {drillResult && (
            <div role="status" className="mt-5 border-2 border-ink bg-row p-3 text-left">
              <p className="flex items-start gap-2 font-display text-base font-medium">
                {drillResult.correct ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" aria-hidden />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-red" aria-hidden />
                )}
                <span>{drillResult.text}</span>
              </p>
              <p className="mt-2 font-serif text-base leading-relaxed">
                <span className="font-display font-semibold uppercase">Meaning:</span>{' '}
                {drillWord.definition}
              </p>
              <p className="mt-1 font-serif text-base leading-relaxed">
                <span className="font-display font-semibold uppercase">Ex:</span>{' '}
                &ldquo;{drillWord.example}&rdquo;
              </p>
            </div>
          )}

          {drillResult && (
            <div className="mt-5 flex gap-2">
              {hasNextWord && (
                <button onClick={nextDrillWord} className={btnDisplay('danger', 'flex-1')}>
                  Next word
                </button>
              )}
              <button
                onClick={() => setDrillWord(null)}
                className={btnDisplay('outline', hasNextWord ? '' : 'w-full')}
              >
                Done
              </button>
            </div>
          )}

          <button
            onClick={() => setDrillWord(null)}
            className="mt-6 font-display text-base font-medium uppercase underline underline-offset-4"
          >
            &larr; Back to glossary
          </button>
        </section>
      </PaperPage>
    );
  }

  return (
    <PaperPage masthead="md" ticker={false}>
      <h1 className="sr-only">Press glossary</h1>

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter by tier">
        {(['all', 'new', 'familiar', 'mastered'] as const).map((tier) => (
          <button
            key={tier}
            role="tab"
            aria-selected={filterTier === tier}
            onClick={() => setFilterTier(tier)}
            className={`min-h-11 border-2 border-ink px-4 py-1.5 font-display text-base font-bold uppercase ${
              filterTier === tier ? 'bg-ink text-paper' : 'bg-row hover:bg-card'
            }`}
          >
            {tier}
          </button>
        ))}
        <button
          onClick={startRandomDrill}
          disabled={drillPool.length === 0}
          className={btnDisplay('danger', '!min-h-11 disabled:cursor-not-allowed disabled:opacity-50')}
        >
          <Sparkles className="h-4 w-4" aria-hidden /> Quick practice drill
        </button>
      </div>

      <p className="mt-3 font-display text-base font-medium">
        {unlockedWords.length} of {ALL_WORDS.length} words unlocked. New to familiar: +
        {POINTS_NEW_TO_FAMILIAR} pts, then a 15-minute cooldown. Familiar to mastered: +
        {POINTS_FAMILIAR_TO_MASTERED} pts. Mastered words earn no more points.
      </p>

      {loadError && (
        <p
          role="alert"
          className="mt-3 border-2 border-brand-red px-3 py-2 font-display text-base font-medium text-brand-red"
        >
          Could not load your words: {loadError}
        </p>
      )}

      <section className="mt-5" aria-label="Words">
        {unlockedWords.length === 0 ? (
          <div className="border-2 border-dashed border-ink bg-card p-10 text-center">
            <BookOpen className="mx-auto mb-2 h-10 w-10 text-brand-red" aria-hidden />
            <h2 className="font-display text-xl font-bold uppercase">Your lexicon is empty</h2>
            <p className="mt-1 font-display text-lg font-medium">
              Complete any edition on the copy desk to unlock its vocabulary words here.
            </p>
            <Link href="/newsroom" className={btnDisplay('primary', 'mt-4')}>
              Go to the newsroom
            </Link>
          </div>
        ) : filteredWords.length === 0 ? (
          <p className="border-2 border-stroke bg-card p-6 text-center font-display text-lg font-medium uppercase">
            No {filterTier} words yet.
          </p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredWords.map((word) => {
              const prog = progressMap[word.wordId];
              const tier: Tier = prog?.mastery_tier || 'new';
              const cooldownLeftMs =
                tier === 'familiar' && prog?.next_review_at
                  ? new Date(prog.next_review_at).getTime() - now
                  : 0;
              const onCooldown = cooldownLeftMs > 0;
              const minsLeft = Math.ceil(cooldownLeftMs / 60000);

              return (
                <li
                  key={word.wordId}
                  className="flex flex-col justify-between border-2 border-stroke bg-card p-5"
                >
                  <div>
                    <h2 className="font-display text-3xl font-bold lowercase leading-none">
                      {word.answer}
                    </h2>
                    <div className="mt-2 flex items-center gap-2 font-display text-base font-medium">
                      <button
                        type="button"
                        onClick={() => speak(word.answer)}
                        aria-label={`Hear ${word.answer}`}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ink bg-row hover:bg-card"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      {word.phonetic && (
                        <span
                          className="truncate text-[15px] font-normal normal-case tracking-normal"
                          style={{
                            fontFamily:
                              '"Segoe UI", "Lucida Grande", "Helvetica Neue", Arial, "Noto Sans", sans-serif',
                          }}
                        >
                          {word.phonetic}
                        </span>
                      )}
                      <span className="ml-auto shrink-0">[{word.partOfSpeech.toLowerCase()}]</span>
                    </div>
                    <hr className="my-3 border-ink" />
                    <p className="font-serif text-base leading-relaxed">{word.definition}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-stroke pt-3">
                    <span
                      className={`border px-2 py-0.5 font-display text-sm font-semibold uppercase ${TIER_BADGE[tier]}`}
                    >
                      {tier}
                    </span>
                    <span className="font-display text-base font-medium uppercase text-ink/80">
                      {onCooldown ? `Due in ${minsLeft} min` : 'Ready'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PaperPage>
  );
}
