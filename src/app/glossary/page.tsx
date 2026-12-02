'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, CheckCircle2, HelpCircle, User, XCircle } from 'lucide-react';
import editionsData from '@/data/editions.json';
import { supabase } from '@/lib/supabase';
import { calculateRank } from '@/lib/gameRules';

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

interface Profile {
  id: string;
  total_score: number;
  editorial_rank: string;
}

interface ProgressRecord {
  user_id: string;
  word_id: string;
  mastery_tier: 'new' | 'familiar' | 'mastered';
  next_review_at: string | null;
}

interface EditionWordItem {
  wordId: string;
  answer: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition: string;
  synonyms?: string[];
  example: string;
}

interface EditionParagraph {
  blanks?: EditionWordItem[];
  targets?: EditionWordItem[];
}

interface EditionData {
  category: string;
  paragraphs: EditionParagraph[];
}

type FilterTier = 'all' | 'new' | 'familiar' | 'mastered';

const TICKER_ITEMS = [
  'STOP THE PRESSES',
  'CHECK THE SPELLING TWICE',
  '120 SECONDS TO PRINT',
  'CLEAR COPY ONLY',
  'ACCURACY HAS NO TYPOS',
  'FACT-CHECK',
];

export default function GlossaryPage() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, ProgressRecord>>({});
  const [filterTier, setFilterTier] = useState<FilterTier>('all');

  const [drillWord, setDrillWord] = useState<WordEntry | null>(null);
  const [drillOptions, setDrillOptions] = useState<string[]>([]);
  const [drillFeedback, setDrillFeedback] = useState('');
  const [drillNotice, setDrillNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);

  const allWords = useMemo(() => {
    const extracted: WordEntry[] = [];
    const editions = editionsData as Record<string, EditionData>;

    Object.values(editions).forEach((edition) => {
      edition.paragraphs.forEach((paragraph) => {
        const items = paragraph.blanks || paragraph.targets || [];

        items.forEach((item) => {
          extracted.push({
            wordId: item.wordId,
            answer: item.answer,
            phonetic: item.phonetic || '',
            partOfSpeech: item.partOfSpeech || 'Term',
            definition: item.definition,
            synonyms: item.synonyms || [],
            example: item.example,
            category: edition.category,
          });
        });
      });
    });

    return extracted;
  }, []);

  const loadGlossaryData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push('/');
      return;
    }

    setUserId(user.id);

    const { data: prof } = await supabase
      .from('profiles')
      .select('id, total_score, editorial_rank')
      .eq('id', user.id)
      .single();

    if (prof) {
      setProfile(prof as Profile);
    }

    const { data: rows } = await supabase
      .from('glossary_progress')
      .select('*')
      .eq('user_id', user.id);

    const map: Record<string, ProgressRecord> = {};

    (rows || []).forEach((row) => {
      map[row.word_id] = row as ProgressRecord;
    });

    setProgressMap(map);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadGlossaryData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadGlossaryData]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentTime(Date.now());
    }, 0);

    return () => window.clearTimeout(timer);
  }, [progressMap]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/');
  }

  function startQuickDrill() {
    setDrillNotice('');
    const now = Date.now();
    setCurrentTime(now);

    const unlockedList = allWords.filter((word) => Boolean(progressMap[word.wordId]));
    const readyWords = unlockedList.filter((word) => {
      const nextReview = progressMap[word.wordId]?.next_review_at;
      if (!nextReview) return true;
      return new Date(nextReview).getTime() <= now;
    });

    if (readyWords.length === 0) {
      setDrillNotice(
        unlockedList.length === 0
          ? 'Unlock words in the Newsroom first to run a Quick Practice Drill.'
          : 'All unlocked words are currently in their 15-minute review cooldown.'
      );
      return;
    }

    const chosen = readyWords[Math.floor(Math.random() * readyWords.length)];
    const distractors = allWords
      .filter((item) => item.wordId !== chosen.wordId)
      .sort(() => 0.5 - Math.random())
      .slice(0, 3)
      .map((item) => item.definition);

    const choices = [chosen.definition, ...distractors].sort(
      () => 0.5 - Math.random()
    );

    setDrillWord(chosen);
    setDrillOptions(choices);
    setDrillFeedback('');
  }

  async function handleDrillAnswer(selectedDef: string) {
    if (!drillWord || !userId || !profile) return;

    const record = progressMap[drillWord.wordId];
    const currentTier = record?.mastery_tier || 'new';
    const isCorrect = selectedDef === drillWord.definition;

    let nextTier = currentTier;
    let bonusPts = 0;

    if (isCorrect) {
      if (currentTier === 'new') {
        nextTier = 'familiar';
        bonusPts = 25;
      } else if (currentTier === 'familiar') {
        nextTier = 'mastered';
        bonusPts = 50;
      } else {
        bonusPts = 10;
      }

      setDrillFeedback(
        `Correct! "${drillWord.answer}" promoted to ${nextTier.toUpperCase()} (+${bonusPts} pts). Next review unlocked in 15 mins.`
      );
    } else {
      nextTier = currentTier === 'mastered' ? 'familiar' : 'new';

      setDrillFeedback(
        `Incorrect. "${drillWord.answer}" means: "${drillWord.definition}". Tier adjusted to ${nextTier.toUpperCase()}.`
      );
    }

    const nextReview = new Date(Date.now() + 15 * 60000).toISOString();

    await supabase
      .from('glossary_progress')
      .update({
        mastery_tier: nextTier,
        next_review_at: nextReview,
      })
      .eq('user_id', userId)
      .eq('word_id', drillWord.wordId);

    if (bonusPts > 0) {
      const newTotal = profile.total_score + bonusPts;

      await supabase
        .from('profiles')
        .update({
          total_score: newTotal,
          editorial_rank: calculateRank(newTotal),
        })
        .eq('id', userId);
    }

    await loadGlossaryData();
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#F2EDE1] font-mono">
        <p className="animate-pulse tracking-widest uppercase text-sm">
          Opening Press Glossary Archive...
        </p>
      </div>
    );
  }

  const unlockedWords = allWords.filter((word) =>
    Boolean(progressMap[word.wordId])
  );

  const filteredWords = unlockedWords.filter((word) => {
    if (filterTier === 'all') return true;
    return progressMap[word.wordId]?.mastery_tier === filterTier;
  });

  const filterOptions: FilterTier[] = ['all', 'new', 'familiar', 'mastered'];
  const formattedDate = new Date()
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();

  return (
    <main className="min-h-screen px-3 py-5 md:px-8 md:py-8 text-[#171713]">
      <div className="max-w-6xl mx-auto bg-[#F4EEDF] border-2 border-[#29231C] shadow-[6px_6px_0px_rgba(0,0,0,0.35)]">
        {/* Top date & Log Out row */}
        <div className="px-5 md:px-8 pt-4 pb-2 flex items-center justify-between gap-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5C5246]">
            {formattedDate}
          </span>

          <button
            onClick={handleLogout}
            className="px-3 py-1 bg-[#FAF7EF] border border-[#29231C] text-[10px] font-mono uppercase tracking-wider hover:bg-[#E4DAC5] transition"
          >
            Log Out
          </button>
        </div>

        {/* Masthead */}
        <header className="px-5 md:px-8 pt-1 pb-4 text-center">
          <p className="font-serif italic text-xs text-[#5C5246] mb-1">
            The Watchdog Desk • Metro Malinam
          </p>
          <h1 className="font-serif font-black text-4xl sm:text-5xl md:text-6xl tracking-tight text-[#171713]">
            The Boolean Bulletin
          </h1>
        </header>

        {/* Newsroom ticker strip */}
        <div className="mx-5 md:mx-8 border-t-2 border-[#29231C] py-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[9px] font-mono uppercase tracking-[0.14em] text-[#4B4237]">
          {TICKER_ITEMS.map((item, idx) => (
            <span key={item} className="inline-flex items-center gap-3">
              {idx > 0 && <span className="text-[#932A13]">✦</span>}
              <span>{item}</span>
            </span>
          ))}
        </div>

        {/* Navigation bar */}
        <nav className="mx-5 md:mx-8 border-y-2 border-[#29231C] py-1.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Link
              href="/newsroom"
              className="px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              NEWSROOM
            </Link>

            <span className="px-3 py-1.5 bg-[#29231C] text-[#F4EEDF] text-[10px] font-mono font-bold uppercase tracking-wider">
              GLOSSARY
            </span>

            <Link
              href="/leaderboard"
              className="px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              LEADERBOARD &amp; DUELS
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/newsroom"
              className="p-1.5 border border-[#29231C] bg-[#FAF7EF] hover:bg-[#E4DAC5] transition"
              aria-label="Newsroom Alerts"
              title="Newsroom Alerts"
            >
              <Bell className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/newsroom"
              className="p-1.5 border border-[#29231C] bg-[#FAF7EF] hover:bg-[#E4DAC5] transition"
              aria-label="Newsroom Guide"
              title="Newsroom Guide"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/profile"
              className="p-1.5 border border-[#29231C] bg-[#FAF7EF] hover:bg-[#E4DAC5] transition"
              aria-label="Press ID Card"
              title="Press ID Card"
            >
              <User className="w-3.5 h-3.5" />
            </Link>
          </div>
        </nav>

        {/* Filter tabs & Quick Practice Drill toolbar */}
        <section className="px-5 md:px-8 pt-5 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {filterOptions.map((tier) => (
                <button
                  key={tier}
                  onClick={() => setFilterTier(tier)}
                  className={`px-3 py-1.5 uppercase font-mono text-[10px] font-bold border border-[#29231C] transition ${
                    filterTier === tier
                      ? 'bg-[#29231C] text-[#F4EEDF]'
                      : 'bg-[#FAF7EF] text-[#171713] hover:bg-[#E4DAC5]'
                  }`}
                >
                  {tier === 'all' ? 'ALL' : tier.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              onClick={startQuickDrill}
              className="px-3.5 py-1.5 bg-[#932A13] text-[#F4EEDF] border border-[#29231C] font-mono text-[10px] font-bold uppercase tracking-wider hover:bg-[#29231C] transition"
            >
              [ QUICK PRACTICE DRILL ]
            </button>
          </div>

          {drillNotice && (
            <p className="mt-2.5 font-mono text-[11px] text-[#932A13]">
              {drillNotice}
            </p>
          )}
        </section>

        {/* Glossary word cards */}
        <section className="px-5 md:px-8 pb-8">
          {filteredWords.length === 0 ? (
            <div className="p-10 text-center border border-[#BFB29A] bg-[#F8F4E9]">
              <h3 className="font-serif text-xl font-bold">
                {unlockedWords.length === 0
                  ? 'No Words Unlocked Yet'
                  : 'No Words in This Filter'}
              </h3>
              <p className="font-mono text-xs text-[#65594A] mt-1">
                {unlockedWords.length === 0
                  ? 'Complete an edition on the Copy Desk to add words to your glossary.'
                  : 'Switch to ALL or another mastery tier to view unlocked entries.'}
              </p>
              {unlockedWords.length === 0 && (
                <Link
                  href="/newsroom"
                  className="inline-block mt-4 px-4 py-2 bg-[#29231C] text-[#F4EEDF] font-mono text-[10px] font-bold uppercase tracking-wider"
                >
                  Go to Newsroom →
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredWords.map((word) => {
                const progress = progressMap[word.wordId];
                const cooldownLeftMs =
                  progress?.next_review_at && currentTime > 0
                    ? new Date(progress.next_review_at).getTime() - currentTime
                    : 0;

                return (
                  <article
                    key={word.wordId}
                    className="p-4 bg-[#F8F4E9] border border-[#BFB29A] flex flex-col justify-between"
                  >
                    <div>
                      <h2 className="font-serif font-black text-xl text-[#171713] pb-2 border-b-2 border-[#29231C]">
                        {word.answer}
                      </h2>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#65594A]">
                        {word.phonetic && <span>{word.phonetic}</span>}
                        <span>[{word.partOfSpeech}]</span>
                        {cooldownLeftMs > 0 && (
                          <span className="text-[#932A13]">
                            • {Math.ceil(cooldownLeftMs / 60000)}m
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#29231C] mt-3 leading-relaxed">
                        {word.definition}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Quick Practice Drill modal */}
      {drillWord && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="max-w-lg w-full bg-[#F4EEDF] border-2 border-[#29231C] shadow-[8px_8px_0px_#29231C] p-6">
            <div className="flex justify-between items-center border-b-2 border-[#29231C] pb-3">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#932A13]">
                Quick Practice Drill
              </span>

              <button
                onClick={() => setDrillWord(null)}
                className="px-2 py-1 bg-[#29231C] text-white text-xs font-bold"
                aria-label="Close practice drill"
              >
                ✕
              </button>
            </div>

            <h3 className="font-serif text-3xl font-black mt-3">
              {drillWord.answer}
            </h3>

            <p className="text-xs text-[#65594A] mt-1 mb-4">
              Select the accurate definition to advance mastery tier:
            </p>

            <div className="space-y-2">
              {drillOptions.map((option, index) => (
                <button
                  key={`${drillWord.wordId}-${index}`}
                  disabled={Boolean(drillFeedback)}
                  onClick={() => handleDrillAnswer(option)}
                  className="w-full p-3 text-left text-xs bg-[#FFFCF5] hover:bg-[#EAE2D0] border border-[#BFB29A] font-medium transition disabled:opacity-75"
                >
                  {option}
                </button>
              ))}
            </div>

            {drillFeedback && (
              <div className="mt-4 p-3 bg-[#29231C] text-[#F4EEDF] text-xs flex items-start gap-2">
                {drillFeedback.startsWith('Correct') ? (
                  <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                )}

                <span>{drillFeedback}</span>
              </div>
            )}

            {drillFeedback && (
              <button
                onClick={() => setDrillWord(null)}
                className="mt-4 w-full py-2.5 bg-[#932A13] text-white font-bold uppercase text-xs border border-[#29231C]"
              >
                Done
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}