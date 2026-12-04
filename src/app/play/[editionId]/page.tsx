'use client';

import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, ShieldAlert, Swords } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { SCORING, calculateRank, calculateRoundScore, computeCurrentLives } from '@/lib/gameRules';
import editionsData from '@/data/editions.json';
import { PaperPage } from '@/components/PaperPage';
import { SeniorEditor, type EditorName } from '@/components/SeniorEditor';
import { Countdown } from '@/components/Countdown';
import { btnDisplay } from '@/lib/ui';

interface WordMeta {
  wordId: string;
  answer: string;
  wrongFeedback: string;
  typo?: string;
  options?: string[];
  clue?: string;
}

interface ParagraphStep {
  step: number;
  type: 'context' | 'spelling' | 'typein';
  instruction: string;
  segments: string[];
  blanks?: WordMeta[];
  targets?: WordMeta[];
  trayOptions?: string[];
}

interface EditionEntry {
  id: string;
  category: string;
  editionNumber: string;
  nextEditionId: string | null;
  headline: string;
  paragraphs: ParagraphStep[];
}

const EDITIONS = editionsData as unknown as Record<string, EditionEntry>;
const ROUND_DURATION_SECONDS = 120;
const COUNTDOWN_SECONDS = 3;
const DEFAULT_UNLOCKED = ['editorial-01', 'feature-01', 'entertainment-01'];

function editorFor(editionId: string): EditorName {
  if (editionId.startsWith('editorial')) return 'bald';
  if (editionId.startsWith('entertainment')) return 'woman';
  return 'glasses';
}

const blankCls = (active: boolean) =>
  `mx-1 border-2 px-2 py-0.5 font-serif text-base ${
    active ? 'border-brand-red bg-card' : 'border-stroke bg-row'
  }`;

const optionCls =
  'min-h-11 border-2 border-stroke bg-row px-4 py-2 text-left font-serif text-base transition-colors hover:border-ink hover:bg-card';

export default function PlayEditionPage({
  params,
}: {
  params: Promise<{ editionId: string }>;
}) {
  const { editionId } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const edition = EDITIONS[editionId];
  const editor = editorFor(editionId);

  // Duel params (display only; real values are re-read from the database)
  const duelId = searchParams.get('duelId');
  const duelTargetScore = Number(searchParams.get('targetScore') || 0);
  const duelRival = searchParams.get('rival') || '';

  const [userId, setUserId] = useState('');
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lives, setLives] = useState(5);
  const [livesClock, setLivesClock] = useState(new Date().toISOString());
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION_SECONDS);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  const [step1Answers, setStep1Answers] = useState<string[]>(['', '']);
  const [activeBlankIdx, setActiveBlankIdx] = useState(0);
  const [step2Answers, setStep2Answers] = useState<string[]>(['', '']);
  const [openTargetIdx, setOpenTargetIdx] = useState<number>(0);
  const [step3Inputs, setStep3Inputs] = useState<string[]>(['', '']);

  const hasLives = lives > 0;
  const playing = !loading && countdown <= 0;
  const mood = feedback?.type === 'error' ? 'angry' : feedback?.type === 'success' ? 'happy' : 'neutral';

  // Load profile, block locked editions, sync lives
  useEffect(() => {
    let active = true;

    async function initCopyDesk() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace('/auth');
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('lives_count, lives_updated_at, completed_editions, unlocked_editions')
        .eq('id', user.id)
        .single();

      if (!active) return;

      if (profile) {
        const unlocked: string[] = Array.isArray(profile.unlocked_editions)
          ? profile.unlocked_editions
          : DEFAULT_UNLOCKED;
        if (!unlocked.includes(editionId)) {
          router.replace('/newsroom');
          return;
        }

        const synced = computeCurrentLives(profile.lives_count ?? 5, profile.lives_updated_at);
        setLives(synced.currentLives);
        setLivesClock(synced.newUpdatedAt);

        const completedList: string[] = Array.isArray(profile.completed_editions)
          ? profile.completed_editions
          : [];
        setAlreadyCompleted(completedList.includes(editionId));

        if (synced.currentLives !== profile.lives_count) {
          await supabase
            .from('profiles')
            .update({ lives_count: synced.currentLives, lives_updated_at: synced.newUpdatedAt })
            .eq('id', user.id);
        }
      }

      setUserId(user.id);
      setLoading(false);
    }

    initCopyDesk();
    return () => {
      active = false;
    };
  }, [router, editionId]);

  // Preload the 3 NPC moods for this category
  useEffect(() => {
    (['neutral', 'happy', 'angry'] as const).forEach((m) => {
      new Image().src = `/editors/${editor}-${m}.webp`;
    });
  }, [editor]);

  // 3-2-1 countdown (starts after data has loaded, only if the player has lives)
  useEffect(() => {
    if (loading || !edition || !hasLives || countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [loading, edition, hasLives, countdown]);

  // 120-second timer starts only when the countdown reaches 0.
  // A missed deadline costs NO life (game rule).
  useEffect(() => {
    if (!playing || !edition || !hasLives || submitting) return;

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [playing, edition, hasLives, submitting]);

  const currentParagraph = edition?.paragraphs[currentStepIndex];

  const allEditionWords = useMemo(() => {
    if (!edition) return [];
    const words: WordMeta[] = [];
    for (const p of edition.paragraphs) {
      if (p.blanks) words.push(...p.blanks);
      if (p.targets) words.push(...p.targets);
    }
    return words;
  }, [edition]);

  async function penalizeMistake(message: string) {
    setMistakes((m) => m + 1);
    setFeedback({ type: 'error', text: message });

    const nextLives = Math.max(0, lives - 1);
    const nextClock = lives >= 5 ? new Date().toISOString() : livesClock;
    setLives(nextLives);
    setLivesClock(nextClock);

    if (userId) {
      const { error } = await supabase
        .from('profiles')
        .update({ lives_count: nextLives, lives_updated_at: nextClock })
        .eq('id', userId);
      if (error) console.error('Life update error:', error.message);
    }
  }

  function handleSelectToken(token: string) {
    if (!currentParagraph || currentParagraph.type !== 'context') return;
    setFeedback(null);
    const updated = [...step1Answers];
    updated[activeBlankIdx] = token;
    setStep1Answers(updated);
    const nextEmpty = updated.findIndex((val) => !val);
    if (nextEmpty !== -1) setActiveBlankIdx(nextEmpty);
  }

  async function verifyStep1() {
    if (!currentParagraph?.blanks) return;
    const blanks = currentParagraph.blanks;
    for (let i = 0; i < blanks.length; i++) {
      if (!step1Answers[i]) {
        setFeedback({ type: 'error', text: `Fill Blank #${i + 1} before approving Paragraph 1.` });
        return;
      }
      if (step1Answers[i].toUpperCase() !== blanks[i].answer.toUpperCase()) {
        await penalizeMistake(blanks[i].wrongFeedback);
        return;
      }
    }
    setFeedback({ type: 'success', text: 'Paragraph 1 cleared! On to Paragraph 2.' });
    window.setTimeout(() => {
      setFeedback(null);
      setCurrentStepIndex(1);
    }, 900);
  }

  function handleSelectSpelling(targetIdx: number, choice: string) {
    setFeedback(null);
    const updated = [...step2Answers];
    updated[targetIdx] = choice;
    setStep2Answers(updated);
    setOpenTargetIdx(targetIdx === 0 ? 1 : 0);
  }

  async function verifyStep2() {
    if (!currentParagraph?.targets) return;
    const targets = currentParagraph.targets;
    for (let i = 0; i < targets.length; i++) {
      if (!step2Answers[i]) {
        setFeedback({ type: 'error', text: `Pick the right spelling for typo #${i + 1}.` });
        return;
      }
      if (step2Answers[i].toUpperCase() !== targets[i].answer.toUpperCase()) {
        await penalizeMistake(targets[i].wrongFeedback);
        return;
      }
    }
    setFeedback({ type: 'success', text: 'Paragraph 2 proofread! On to the final paragraph.' });
    window.setTimeout(() => {
      setFeedback(null);
      setCurrentStepIndex(2);
    }, 900);
  }

  async function verifyStep3AndPublish() {
    if (!currentParagraph?.blanks || submitting) return;
    const blanks = currentParagraph.blanks;

    for (let i = 0; i < blanks.length; i++) {
      const typed = step3Inputs[i].trim().toUpperCase();
      if (!typed) {
        setFeedback({ type: 'error', text: `Type the missing word for Blank #${i + 1}.` });
        return;
      }
      if (typed !== blanks[i].answer.toUpperCase()) {
        await penalizeMistake(blanks[i].wrongFeedback);
        return;
      }
    }

    setSubmitting(true);

    const rawRoundScore = calculateRoundScore({
      wordsSolved: allEditionWords.length,
      mistakes,
      secondsLeft: timeLeft,
      hintsUsed: 0,
    });

    const { data: profile, error: fetchErr } = await supabase
      .from('profiles')
      .select('total_score, best_round_score, unlocked_editions, completed_editions, duel_wins')
      .eq('id', userId)
      .single();
    if (fetchErr) console.error('Profile fetch error:', fetchErr.message);

    const prevCompleted: string[] = Array.isArray(profile?.completed_editions)
      ? profile.completed_editions
      : [];
    const isRepeat = prevCompleted.includes(edition.id);
    const editionPointsEarned = isRepeat ? 0 : rawRoundScore;

    let duelBonus = 0;
    let duelOutcome = 'none';
    let duelTarget = 0;

    if (duelId) {
      const { data: duelRecord } = await supabase
        .from('press_duels')
        .select('id, status, challenger_id, opponent_id, edition_id, target_score')
        .eq('id', duelId)
        .single();

      const validDuel =
        duelRecord &&
        duelRecord.status === 'pending' &&
        duelRecord.challenger_id === userId &&
        duelRecord.edition_id === edition.id;

      if (validDuel && duelRecord) {
        duelTarget = duelRecord.target_score;

        const { data: priorWins } = await supabase
          .from('press_duels')
          .select('edition_id')
          .eq('challenger_id', userId)
          .eq('opponent_id', duelRecord.opponent_id)
          .eq('status', 'won');

        const wins = priorWins ?? [];
        const alreadyBeatThisEdition = wins.some((w) => w.edition_id === duelRecord.edition_id);
        const beatRival = rawRoundScore > duelRecord.target_score;

        const { count: bonusesUsed } = await supabase
          .from('press_duels')
          .select('id', { count: 'exact', head: true })
          .eq('challenger_id', userId)
          .eq('bonus_awarded', true);

        duelOutcome = beatRival ? 'won' : 'lost';
        duelBonus =
          beatRival &&
          !alreadyBeatThisEdition &&
          (bonusesUsed ?? 0) < SCORING.MAX_DUEL_BONUSES &&
          duelRecord.target_score >= SCORING.MIN_GHOST_FOR_BONUS
            ? SCORING.DUEL_BONUS
            : 0;

        const { error: duelErr } = await supabase
          .from('press_duels')
          .update({
            challenger_score: rawRoundScore,
            status: beatRival ? 'won' : 'lost',
            bonus_awarded: duelBonus > 0,
          })
          .eq('id', duelId);
        if (duelErr) console.error('Duel update error:', duelErr.message);

        if (beatRival) {
          const { error: notifErr } = await supabase.from('notifications').insert({
            user_id: duelRecord.opponent_id,
            type: 'rematch',
            message: `Your Copy Desk Ghost (${duelRecord.target_score} pts) was defeated with ${rawRoundScore} pts!`,
            reference_id: duelId,
          });
          if (notifErr) console.error('Notification error:', notifErr.message);
        }
      }
    }

    const totalEarnedThisRun = editionPointsEarned + duelBonus;
    const updatedTotal = (profile?.total_score ?? 0) + totalEarnedThisRun;
    const updatedBest = Math.max(profile?.best_round_score ?? 0, rawRoundScore);
    const updatedRank = calculateRank(updatedTotal);
    const updatedDuelWins = (profile?.duel_wins ?? 0) + (duelOutcome === 'won' ? 1 : 0);

    const prevEditions: string[] = Array.isArray(profile?.unlocked_editions)
      ? profile.unlocked_editions
      : DEFAULT_UNLOCKED;
    const nextEditions =
      edition.nextEditionId && !prevEditions.includes(edition.nextEditionId)
        ? [...prevEditions, edition.nextEditionId]
        : prevEditions;
    const nextCompleted = isRepeat ? prevCompleted : [...prevCompleted, edition.id];

    const { error: updateErr } = await supabase
      .from('profiles')
      .update({
        total_score: updatedTotal,
        best_round_score: updatedBest,
        editorial_rank: updatedRank,
        unlocked_editions: nextEditions,
        completed_editions: nextCompleted,
        duel_wins: updatedDuelWins,
      })
      .eq('id', userId);
    if (updateErr) console.error('Profile update error:', updateErr.message);

    const { data: existingWords } = await supabase
      .from('glossary_progress')
      .select('word_id')
      .eq('user_id', userId);

    const existingSet = new Set((existingWords || []).map((row) => row.word_id));
    const newGlossaryRows = allEditionWords
      .filter((w) => !existingSet.has(w.wordId))
      .map((w) => ({
        user_id: userId,
        word_id: w.wordId,
        mastery_tier: 'new',
        next_review_at: new Date().toISOString(),
      }));

    if (newGlossaryRows.length > 0) {
      const { error: glossaryErr } = await supabase.from('glossary_progress').insert(newGlossaryRows);
      if (glossaryErr) console.error('Glossary insert error:', glossaryErr.message);
    }

    const rewardParams = new URLSearchParams({
      editionId: edition.id,
      score: String(totalEarnedThisRun),
      roundScore: String(rawRoundScore),
      secondsLeft: String(timeLeft),
      mistakes: String(mistakes),
      repeat: isRepeat ? '1' : '0',
      duelOutcome,
      duelTarget: String(duelTarget),
      duelBonus: String(duelBonus),
      rival: duelRival,
    });

    router.push(`/reward?${rewardParams.toString()}`);
  }

  const menuLink = (
    <Link href="/newsroom" className={btnDisplay('outline', '!min-h-9 !px-3 !py-1 !text-xs')}>
      Menu / Esc
    </Link>
  );

  if (!edition) {
    return (
      <PaperPage nav={false} compact topRight={menuLink}>
        <div className="mx-auto max-w-md border-2 border-stroke bg-card p-6 text-center">
          <h1 className="font-display text-2xl font-bold uppercase">Edition Not Found</h1>
          <p className="mt-2 font-serif text-sm">No assignment matched &ldquo;{editionId}&rdquo;.</p>
          <Link href="/newsroom" className={btnDisplay('primary', 'mt-4')}>
            Back to Newsroom
          </Link>
        </div>
      </PaperPage>
    );
  }

  if (loading) {
    return (
      <PaperPage nav={false} compact topRight={menuLink}>
        <p role="status" className="py-16 text-center font-mono text-sm">
          Loading copy desk manuscript...
        </p>
      </PaperPage>
    );
  }

  if (lives <= 0 || timeLeft === 0) {
    return (
      <PaperPage nav={false} compact topRight={menuLink}>
        <div className="mx-auto max-w-md border-2 border-stroke bg-card p-6 text-center">
          <ShieldAlert className="mx-auto mb-2 h-10 w-10 text-brand-red" aria-hidden />
          <p className="font-mono text-xs font-bold uppercase text-brand-red">
            {lives <= 0 ? 'Credibility meter depleted' : 'Print deadline missed'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold uppercase">
            {lives <= 0 ? 'Out of press lives (0/5)' : 'Time ran out!'}
          </h1>
          <p className="mt-2 font-serif text-sm leading-relaxed">
            {lives <= 0
              ? 'Lives come back automatically, 1 every 10 minutes. Review your words in the Press Glossary while you wait.'
              : 'You missed the print deadline, but no life was lost. Try this edition again.'}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            {timeLeft === 0 && lives > 0 && (
              <button onClick={() => window.location.reload()} className={btnDisplay('danger')}>
                Try Again
              </button>
            )}
            <Link href="/newsroom" className={btnDisplay('primary')}>
              Return to Newsroom
            </Link>
            <Link href="/glossary" className={btnDisplay('outline')}>
              Open Press Glossary
            </Link>
          </div>
        </div>
      </PaperPage>
    );
  }

  // Countdown screen
  if (!playing) {
    return (
      <PaperPage nav={false} compact topRight={menuLink}>
        <Countdown
          category={edition.category}
          editionNumber={edition.editionNumber}
          headline={edition.headline}
          count={countdown}
          duelRival={duelRival}
          duelTarget={duelTargetScore}
        />
      </PaperPage>
    );
  }

  const minutes = Math.floor(timeLeft / 60);
  const seconds = String(timeLeft % 60).padStart(2, '0');
  const timePct = (timeLeft / ROUND_DURATION_SECONDS) * 100;
  const lowTime = timeLeft <= 25;

  const articleBlank = (i: 0 | 1) => {
    if (!currentParagraph) return null;
    if (currentParagraph.type === 'context') {
      return (
        <button
          type="button"
          onClick={() => setActiveBlankIdx(i)}
          className={blankCls(activeBlankIdx === i)}
        >
          {step1Answers[i].toLowerCase() || `[ ${i + 1} ]`}
        </button>
      );
    }
    if (currentParagraph.type === 'spelling' && currentParagraph.targets) {
      return (
        <button
          type="button"
          onClick={() => setOpenTargetIdx(i)}
          className={`${blankCls(openTargetIdx === i)} text-brand-red`}
        >
          {(step2Answers[i] || currentParagraph.targets[i].typo || '').toLowerCase()}
        </button>
      );
    }
    return (
      <input
        type="text"
        value={step3Inputs[i]}
        onChange={(e) => {
          const next = [...step3Inputs];
          next[i] = e.target.value;
          setStep3Inputs(next);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') verifyStep3AndPublish();
        }}
        placeholder={`word ${i + 1}`}
        aria-label={`Missing word ${i + 1}`}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="mx-1 w-32 border-2 border-stroke bg-row px-2 py-0.5 font-serif text-base sm:w-40"
      />
    );
  };

  return (
    <PaperPage nav={false} compact topRight={menuLink}>
      {/* Status card: paragraph, lives, timer bar */}
      <section className="border-2 border-stroke bg-card p-4" aria-label="Round status">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-display text-sm uppercase tracking-wide">
          <span>Paragraph {currentStepIndex + 1} of 3</span>
          {alreadyCompleted && <span className="bg-ink px-2 py-1 text-paper">Replay • no points</span>}
          <span>Lives {lives}/5</span>
          <span className={lowTime ? 'font-bold text-brand-red' : ''}>
            {minutes}:{seconds}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Time left"
          aria-valuemin={0}
          aria-valuemax={ROUND_DURATION_SECONDS}
          aria-valuenow={timeLeft}
          className="h-3 border-2 border-ink bg-panel"
        >
          <div
            className="h-full bg-brand-red"
            style={{ width: `${100 - timePct}%`, transition: 'width 1s linear' }}
          />
        </div>
        {duelId && duelTargetScore > 0 && (
          <p className="mt-3 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wide text-brand-red">
            <Swords className="h-4 w-4" aria-hidden />
            Duel vs @{duelRival || 'rival'} • Target {duelTargetScore} pts
          </p>
        )}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Article */}
        <section className="border-2 border-stroke bg-card p-5" aria-label="Article">
          <p className="font-display text-xs uppercase text-brand-red">
            {edition.category} • {edition.editionNumber}
          </p>
          <h1 className="mt-1 font-serif text-xl font-medium leading-snug sm:text-2xl">
            {edition.headline}
          </h1>
          <hr className="my-3 border-ink" />
          {currentParagraph && (
            <p className="font-serif text-lg leading-loose">
              <span>{currentParagraph.segments[0]}</span>
              {articleBlank(0)}
              <span>{currentParagraph.segments[1]}</span>
              {articleBlank(1)}
              <span>{currentParagraph.segments[2]}</span>
            </p>
          )}
        </section>

        {/* Task panel + Senior Desk Editor */}
        <div className="flex flex-col gap-4">
          {currentParagraph && (
            <section className="border-2 border-stroke bg-card p-5" aria-label="Task">
              <h2 className="font-display text-xl font-bold uppercase">
                {currentParagraph.type === 'context' && 'Tap to play'}
                {currentParagraph.type === 'spelling' && 'Spelling proofreader'}
                {currentParagraph.type === 'typein' && 'Active recall'}
              </h2>
              <p className="mb-3 border-b border-ink pb-2 font-serif text-xs">
                {currentParagraph.instruction}
              </p>

              {currentParagraph.type === 'context' && (
                <>
                  <p className="mb-2 font-display text-sm uppercase tracking-wide">
                    Choosing for blank #{activeBlankIdx + 1}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {currentParagraph.trayOptions?.map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() => handleSelectToken(token)}
                        className={optionCls}
                      >
                        {token.toLowerCase()}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={verifyStep1} className={btnDisplay('primary', 'mt-4 w-full')}>
                    Approve paragraph 1
                  </button>
                </>
              )}

              {currentParagraph.type === 'spelling' && currentParagraph.targets && (
                <>
                  <p className="mb-2 font-display text-sm uppercase tracking-wide">
                    Choose valid word for &ldquo;{currentParagraph.targets[openTargetIdx].typo?.toLowerCase()}&rdquo;
                  </p>
                  <div className="flex flex-col gap-2">
                    {currentParagraph.targets[openTargetIdx].options?.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleSelectSpelling(openTargetIdx, opt)}
                        className={`${optionCls} ${
                          step2Answers[openTargetIdx] === opt ? '!border-ink !bg-ink !text-paper' : ''
                        }`}
                      >
                        {opt.toLowerCase()}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={verifyStep2} className={btnDisplay('primary', 'mt-4 w-full')}>
                    Approve paragraph 2
                  </button>
                </>
              )}

              {currentParagraph.type === 'typein' && currentParagraph.blanks && (
                <>
                  <ul className="space-y-2">
                    {currentParagraph.blanks.map((blank, idx) => (
                      <li key={blank.wordId} className="border border-stroke bg-row p-2 font-serif text-sm">
                        <strong>Blank #{idx + 1}:</strong> {blank.clue}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={verifyStep3AndPublish}
                    disabled={submitting}
                    className={btnDisplay('danger', 'mt-4 w-full')}
                  >
                    {submitting ? 'Publishing...' : 'Publish final edition'}
                  </button>
                </>
              )}
            </section>
          )}

          <section className="flex items-start gap-4 border-2 border-stroke bg-card p-4" aria-label="Senior Desk Editor">
            <SeniorEditor
              editor={editor}
              mood={mood}
              className="h-40 w-32 shrink-0 object-top sm:h-52 sm:w-40"
            />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold uppercase">Senior Desk Editor</h2>
              <div role="status" aria-live="polite" className="mt-1 font-serif text-sm leading-relaxed">
                {feedback ? (
                  <p className="flex items-start gap-2">
                    {feedback.type === 'error' ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand-red" aria-hidden />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" aria-hidden />
                    )}
                    <span>
                      <strong>{feedback.type === 'error' ? 'Not quite. ' : 'Nice. '}</strong>
                      {feedback.text}
                    </span>
                  </p>
                ) : (
                  <p className="text-ink/70">Read the clues carefully. Wrong answers cost a life.</p>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </PaperPage>
  );
}