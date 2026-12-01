
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Sparkles,
  XCircle,
} from 'lucide-react';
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

export default function GlossaryPage() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, ProgressRecord>>({});
  const [filterTier, setFilterTier] = useState<FilterTier>('all');

  const [drillWord, setDrillWord] = useState<WordEntry | null>(null);
  const [drillOptions, setDrillOptions] = useState<string[]>([]);
  const [drillFeedback, setDrillFeedback] = useState('');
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
      setCurrentTime(new Date().getTime());
    }, 0);

    return () => window.clearTimeout(timer);
  }, [progressMap]);

  function startQuickDrill(word: WordEntry) {
    const others = allWords
      .filter((item) => item.wordId !== word.wordId)
      .sort(() => 0.5 - Math.random())
      .slice(0, 3)
      .map((item) => item.definition);

    const choices = [word.definition, ...others].sort(
      () => 0.5 - Math.random()
    );

    setDrillWord(word);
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

    // eslint-disable-next-line react-hooks/purity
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

  const filterOptions: FilterTier[] = [
    'all',
    'new',
    'familiar',
    'mastered',
  ];

  return (
    <main className="min-h-screen px-3 py-5 md:px-8 md:py-8 text-[#171713]">
      <div className="max-w-7xl mx-auto bg-[#F4EEDF] border border-[#33291F] shadow-[8px_8px_0px_rgba(0,0,0,0.45)]">

        {/* Newspaper masthead */}
        <header className="px-5 md:px-9 pt-5">
          <div className="border-y-[3px] border-[#211C17] py-4 text-center">
            <p className="font-serif text-[10px] md:text-xs uppercase tracking-[0.35em] mb-2 text-[#65594A]">
              The Watchdog Desk • Campus Press
            </p>

            <h1 className="font-serif font-black text-4xl sm:text-5xl md:text-7xl leading-none tracking-tight">
              The Boolean Bulletin
            </h1>

            <div className="mt-3 flex flex-wrap justify-center items-center gap-x-3 gap-y-1 text-[9px] md:text-[10px] uppercase tracking-[0.18em] font-mono text-[#65594A]">
              <span>Campus News</span>
              <span>✦</span>
              <span>Words That Matter</span>
              <span>✦</span>
              <span>Stories That Shape</span>
            </div>
          </div>
        </header>

        {/* Newspaper navigation */}
        <nav className="mx-5 md:mx-9 mt-4 border-y border-[#33291F] py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            <Link
              href="/newsroom"
              className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              Newsroom
            </Link>

            <span className="px-3 py-2 bg-[#29231C] text-[#F4EEDF] text-[10px] font-bold uppercase tracking-wider">
              Glossary
            </span>

            <Link
              href="/leaderboard"
              className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              Leaderboard & Duels
            </Link>
          </div>

          <Link
            href="/profile"
            className="text-[10px] font-bold uppercase tracking-wider px-3 py-2 hover:bg-[#E4DAC5] transition"
          >
            Press ID
          </Link>
        </nav>

        {/* Glossary introduction */}
        <section className="px-5 md:px-9 pt-7 pb-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b-2 border-[#29231C] pb-3">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#932A13] mb-1">
                The Language Desk • Reference Archive
              </p>

              <h2 className="font-serif text-3xl md:text-4xl font-black">
                Press Glossary
              </h2>

              <p className="font-mono text-[10px] text-[#65594A] mt-2">
                Spaced-Repetition Lexicon • {unlockedWords.length} / {allWords.length} Words Unlocked
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {filterOptions.map((tier) => (
                <button
                  key={tier}
                  onClick={() => setFilterTier(tier)}
                  className={`px-3 py-2 uppercase font-mono text-[10px] font-bold border border-[#29231C] transition ${
                    filterTier === tier
                      ? 'bg-[#29231C] text-[#F4EEDF]'
                      : 'bg-[#F8F4E9] hover:bg-[#E4DAC5]'
                  }`}
                >
                  {tier === 'all' ? 'All' : tier}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Glossary cards */}
        <section className="px-5 md:px-9 pb-8">
          {unlockedWords.length === 0 ? (
            <div className="p-10 text-center border-2 border-dashed border-[#BFB29A] bg-[#F8F4E9]">
              <BookOpen className="w-10 h-10 mx-auto text-[#932A13] mb-2" />

              <h3 className="font-serif text-xl font-bold">
                Your Lexicon Is Empty
              </h3>

              <p className="text-xs text-[#65594A] mt-1">
                Complete any edition on the Copy Desk to unlock its 6 vocabulary words here.
              </p>

              <Link
                href="/newsroom"
                className="inline-block mt-4 px-4 py-2 bg-[#29231C] text-[#F4EEDF] text-xs font-bold uppercase"
              >
                Go to Copy Desk →
              </Link>
            </div>
          ) : filteredWords.length === 0 ? (
            <div className="p-8 text-center border border-[#BFB29A] bg-[#F8F4E9]">
              <BookOpen className="w-8 h-8 mx-auto text-[#932A13] mb-2" />

              <h3 className="font-serif text-lg font-bold">
                No Words in This Category
              </h3>

              <p className="text-xs text-[#65594A] mt-1">
                Try selecting another mastery filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredWords.map((word) => {
                const progress = progressMap[word.wordId];
                const tier = progress?.mastery_tier || 'new';

                const cooldownLeftMs = progress?.next_review_at && currentTime > 0
                  ? new Date(progress.next_review_at).getTime() - currentTime
                  : 0;

                const onCooldown = cooldownLeftMs > 0;
                const minsLeft = Math.ceil(cooldownLeftMs / 60000);

                return (
                  <article
                    key={word.wordId}
                    className="p-4 bg-[#F8F4E9] border border-[#BFB29A] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <span className="font-mono text-[9px] uppercase tracking-wider text-[#65594A]">
                          {word.category}
                        </span>

                        <span
                          className={`px-2 py-1 font-mono text-[9px] font-bold uppercase border border-[#BFB29A] ${
                            tier === 'mastered'
                              ? 'bg-[#1E4D3B] text-white'
                              : tier === 'familiar'
                                ? 'bg-[#EAE2D0] text-[#29231C]'
                                : 'bg-[#932A13] text-white'
                          }`}
                        >
                          {tier}
                        </span>
                      </div>

                      <h3 className="font-serif text-2xl font-black mt-3">
                        {word.answer}
                      </h3>

                      {word.phonetic && (
                        <p className="font-mono text-xs text-[#8B7C66] mt-1">
                          {word.phonetic}
                        </p>
                      )}

                      <p className="font-mono text-[10px] uppercase text-[#932A13] mt-2">
                        {word.partOfSpeech}
                      </p>

                      <p className="text-xs text-[#29231C] mt-3 leading-relaxed">
                        {word.definition}
                      </p>

                      <p className="text-[11px] italic text-[#65594A] mt-3 bg-[#EEE7D8] p-2 border-l-2 border-[#932A13]">
                        &quot;{word.example}&quot;
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#D2C6AF]">
                      <button
                        disabled={onCooldown}
                        onClick={() => startQuickDrill(word)}
                        className={`w-full py-2.5 text-[10px] font-bold uppercase tracking-wider border border-[#29231C] flex items-center justify-center gap-1.5 transition ${
                          onCooldown
                            ? 'bg-[#E5DED1] text-[#8B7C66] cursor-not-allowed'
                            : 'bg-[#932A13] text-[#F4EEDF] hover:bg-[#29231C]'
                        }`}
                      >
                        {onCooldown ? (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            Cooldown ({minsLeft}m)
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            Quick Practice Drill
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Newspaper footer */}
        <footer className="mx-5 md:mx-9 border-t-2 border-[#29231C] py-4 flex flex-col sm:flex-row justify-between items-center gap-2 text-center sm:text-left">
          <p className="font-serif text-xs italic text-[#65594A]">
            The Boolean Bulletin — Words That Matter.
          </p>

          <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-[#8B7C66]">
            The Watchdog Desk • Digital Press Edition
          </p>
        </footer>
      </div>

      {/* Quick Practice Drill modal */}
      {drillWord && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="max-w-lg w-full bg-[#F4EEDF] border-2 border-[#29231C] shadow-[8px_8px_0px_#29231C] p-6">
            <div className="flex justify-between items-center border-b-2 border-[#29231C] pb-3">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#932A13]">
                Spaced-Repetition Verification
              </span>

              <button
                onClick={() => setDrillWord(null)}
                className="px-2 py-1 bg-[#29231C] text-white text-xs font-bold"
                aria-label="Close practice drill"
              >
                ✕
              </button>
            </div>

            <h2 className="font-serif text-3xl font-black mt-3">
              {drillWord.answer}
            </h2>

            <p className="text-xs text-[#65594A] mt-1 mb-4">
              Select the accurate editorial definition to advance mastery tier:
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
