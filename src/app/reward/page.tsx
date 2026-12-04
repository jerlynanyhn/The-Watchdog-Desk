'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import editionsData from '@/data/editions.json';
import { supabase } from '@/lib/supabase';
import { scoreBreakdown } from '@/lib/gameRules';
import { PaperPage } from '@/components/PaperPage';
import { btn } from '@/lib/ui';
import type { ProfileRow } from '@/types/database';

interface Word {
  answer: string;
}

interface Paragraph {
  segments: string[];
  blanks?: Word[];
  targets?: Word[];
}

interface EditionEntry {
  id: string;
  category: string;
  editionNumber: string;
  headline: string;
  paragraphs: Paragraph[];
}

type RewardProfile = Pick<
  ProfileRow,
  'full_name' | 'completed_editions'
>;

const EDITIONS = editionsData as unknown as Record<string, EditionEntry>;

function EditionImage({ editionId }: { editionId: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null; // no illustration for this edition: just skip it
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/reward-${editionId}.webp`}
      alt=""
      onError={() => setFailed(true)}
      className="mb-4 aspect-[16/7] w-full border-2 border-stroke object-cover"
    />
  );
}

function ArticleParagraph({ p }: { p: Paragraph }) {
  const answers = (p.blanks ?? p.targets ?? []).map((w) => w.answer);
  return (
    <p className="mb-4 text-justify font-serif text-base leading-relaxed">
      {p.segments.map((seg, i) => (
        <span key={i}>
          {seg}
          {answers[i] && (
            <strong className="font-bold text-brand-green underline decoration-2 underline-offset-2">
              {answers[i].toLowerCase()}
            </strong>
          )}
        </span>
      ))}
    </p>
  );
}

function ScoreRow({
  label,
  detail,
  value,
  strong = false,
}: {
  label: string;
  detail?: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 border-b border-ink py-2 last:border-b-0 ${
        strong ? 'font-bold' : ''
      }`}
    >
      <dt className="font-display text-lg uppercase tracking-wide sm:text-xl">
        {label}
        {detail && (
          <span className="ml-2 font-serif text-xs font-normal normal-case opacity-70">
            ({detail})
          </span>
        )}
      </dt>
      <dd className="shrink-0 font-serif text-base sm:text-lg">{value}</dd>
    </div>
  );
}

function RewardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [profile, setProfile] = useState<RewardProfile | null>(null);

  const editionId = searchParams.get('editionId') ?? '';
  const edition = EDITIONS[editionId];

  const num = (key: string) => {
    const n = Number(searchParams.get(key) ?? 0);
    return Number.isFinite(n) ? n : 0;
  };
  const pointsEarned = num('score'); // what was added to career total
  const roundScore = num('roundScore');
  const secondsLeft = num('secondsLeft');
  const mistakes = num('mistakes');
  const isRepeat = searchParams.get('repeat') === '1';
  const duelOutcome = searchParams.get('duelOutcome') ?? 'none';
  const duelBonus = num('duelBonus');
  const duelTarget = num('duelTarget');

  useEffect(() => {
    let active = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/auth');
        return;
      }

      const { data } = await supabase
        .from('profiles')
        .select('full_name, completed_editions')
        .eq('id', user.id)
        .single();

      if (!active) return;

      const done: string[] = Array.isArray(data?.completed_editions) ? data.completed_editions : [];
      // Only editions you actually finished can be shown here
      if (!data || !edition || !done.includes(editionId)) {
        router.replace('/newsroom');
        return;
      }
      setProfile(data as RewardProfile);
    }

    load();
    return () => {
      active = false;
    };
  }, [router, editionId, edition]);

  if (!edition || !profile) {
    return (
      <PaperPage nav={false} compact big>
        <p role="status" className="py-16 text-center font-mono text-sm">
          Printing front page...
        </p>
      </PaperPage>
    );
  }

  const words = edition.paragraphs
    .flatMap((p) => [...(p.blanks ?? []), ...(p.targets ?? [])])
    .map((w) => w.answer);

  const b = scoreBreakdown({
    wordsSolved: words.length,
    mistakes,
    secondsLeft,
    hintsUsed: 0,
  });

  return (
    <PaperPage nav={false} compact big>
      <article>
        <p className="font-display text-sm uppercase text-brand-red">
          {edition.category} • {edition.editionNumber}
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold leading-tight sm:text-4xl">
          {edition.headline}
        </h1>
        <p className="mb-4 mt-1 border-b border-ink pb-3 font-serif text-xs">
          By {profile.full_name}
        </p>

        <EditionImage key={editionId} editionId={editionId} />

        <div className="lg:columns-2 lg:gap-8">
          {edition.paragraphs.map((p, i) => (
            <ArticleParagraph key={i} p={p} />
          ))}
        </div>
      </article>

      {/* Score breakdown */}
      <section className="mt-6 border-2 border-stroke bg-card p-4 sm:p-6" aria-label="Score breakdown">
        {isRepeat && (
          <p
            role="status"
            className="mb-3 border-2 border-ink bg-ink px-3 py-2 text-center font-display text-sm font-bold uppercase tracking-wide text-paper"
          >
            This edition is already scored
          </p>
        )}

        <dl>
          <ScoreRow label="Words solved" value={`+${b.words.toLocaleString()} pts`} />
          <ScoreRow
            label="Credibility bonus"
            detail={mistakes === 0 ? 'clean copy' : `${mistakes} mistake${mistakes > 1 ? 's' : ''}`}
            value={`+${b.credibility.toLocaleString()} pts`}
          />
          <ScoreRow label="Deadline speed bonus" value={`+${b.speed.toLocaleString()} pts`} />
          <ScoreRow label="Total edition score" value={`${roundScore.toLocaleString()} pts`} strong />
          {duelBonus > 0 && (
            <ScoreRow label="1v1 duel bonus" value={`+${duelBonus.toLocaleString()} pts`} />
          )}
          <ScoreRow
            label="Added to career"
            value={`+${pointsEarned.toLocaleString()} pts`}
            strong
          />
        </dl>

        {duelOutcome === 'won' && (
          <p className="mt-3 font-serif text-sm">
            {duelBonus > 0
              ? 'Ghost defeated! Duel bonus awarded.'
              : "Ghost defeated, but no bonus: you already beat this rival on this edition, or reached the bonus limit, or the rival's ghost was too weak for a bonus."}
          </p>
        )}
        {duelOutcome === 'lost' && (
          <p className="mt-3 font-serif text-sm">
            The ghost held on this time. You needed more than {duelTarget.toLocaleString()} pts.
          </p>
        )}
      </section>

      {/* Words + stamp */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-6">
        <section className="min-w-0 flex-1" aria-label="Words">
          <h2 className="font-display text-xl uppercase">
            {isRepeat ? 'Words from this edition' : 'Words logged to glossary'}
          </h2>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {words.map((w) => (
              <li
                key={w}
                className="border-2 border-stroke bg-row px-2 py-3 text-center font-serif text-sm font-bold capitalize"
              >
                {w.toLowerCase()}
              </li>
            ))}
          </ul>
        </section>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/stamp-approved.png"
          alt="Approved"
          className="w-32 -rotate-6 sm:w-40"
        />
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/newsroom" className={btn('primary')}>
          Return to newsroom
        </Link>
        <Link href={`/play/${editionId}`} className={btn('outline')}>
          Play again
        </Link>
        <Link href="/glossary" className={btn('outline')}>
          Press glossary
        </Link>
        {duelOutcome !== 'none' && (
          <Link href="/leaderboard" className={btn('danger')}>
            Duel standings
          </Link>
        )}
      </div>
    </PaperPage>
  );
}

export default function RewardPage() {
  return (
    <Suspense
      fallback={
        <PaperPage nav={false} compact big>
          <p role="status" className="py-16 text-center font-mono text-sm">
            Printing front page...
          </p>
        </PaperPage>
      }
    >
      <RewardContent />
    </Suspense>
  );
}