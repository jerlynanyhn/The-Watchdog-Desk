'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Feather,
  Film,
  Landmark,
  Lock,
  Medal,
  Newspaper,
  Star,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { computeCurrentLives } from '@/lib/gameRules';
import { PaperPage } from '@/components/PaperPage';
import { btn } from '@/lib/ui';
import editionsData from '@/data/editions.json';

interface Profile {
  id: string;
  full_name: string;
  username: string;
  total_score: number;
  editorial_rank: string;
  lives_count: number;
  lives_updated_at: string;
  unlocked_editions: string[] | null;
  completed_editions: string[] | null;
}

interface EditionItem {
  id: string;
  headline: string;
}

const EDITIONS_MAP = editionsData as unknown as Record<string, EditionItem>;

const DESKS = [
  {
    slug: 'editorial',
    Icon: Landmark,
    name: 'Editorial',
    subtitle: 'Civic commentary and public policy',
    ids: ['editorial-01', 'editorial-02', 'editorial-03'],
  },
  {
    slug: 'feature',
    Icon: Feather,
    name: 'Feature Writing',
    subtitle: 'Human interest and cultural heritage',
    ids: ['feature-01', 'feature-02', 'feature-03'],
  },
  {
    slug: 'entertainment',
    Icon: Film,
    name: 'Entertainment',
    subtitle: 'Arts, cinema and pop culture',
    ids: ['entertainment-01', 'entertainment-02', 'entertainment-03'],
  },
] as const;

const PROFILE_COLUMNS =
  'id, full_name, username, total_score, editorial_rank, lives_count, lives_updated_at, unlocked_editions, completed_editions';

// Cover for each desk. Uses public/images/desk-<slug>.webp when it exists, otherwise an icon.
function DeskCover({ slug, Icon }: { slug: string; Icon: LucideIcon }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="grid h-36 place-items-center border-b-2 border-ink bg-card">
        <Icon className="h-14 w-14 text-ink/80" strokeWidth={1.25} aria-hidden />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/desk-${slug}.webp`}
      alt=""
      onError={() => setFailed(true)}
      className="h-36 w-full border-b-2 border-ink object-cover"
    />
  );
}

export default function NewsroomPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [currentLives, setCurrentLives] = useState(5);
  const [loading, setLoading] = useState(true);

  const loadNewsroom = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace('/auth');
      return;
    }

    const { data: prof } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', user.id)
      .single();

    if (prof) {
      const { currentLives: computed, justRefilled, newUpdatedAt } = computeCurrentLives(
        prof.lives_count,
        prof.lives_updated_at,
      );

      setCurrentLives(computed);
      setProfile(prof as unknown as Profile);

      if (computed !== prof.lives_count) {
        await supabase
          .from('profiles')
          .update({ lives_count: computed, lives_updated_at: newUpdatedAt })
          .eq('id', user.id);

        if (justRefilled) {
          await supabase.from('notifications').insert({
            user_id: user.id,
            type: 'lives_full',
            message: 'All 5 lives are restored. Ready to print.',
          });
        }
      }
    }

    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadNewsroom();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadNewsroom]);

  if (loading || !profile) {
    return (
      <PaperPage ticker={false} masthead="md">
        <p className="animate-pulse py-16 text-center font-serif text-lg" role="status">
          Preparing the newsroom...
        </p>
      </PaperPage>
    );
  }

  const unlocked = profile.unlocked_editions ?? [];
  const completed = profile.completed_editions ?? [];
  const displayName = profile.full_name?.trim() || profile.username;

  return (
    <PaperPage ticker={false} masthead="md">
      {/* Welcome card */}
      <section className="flex flex-col gap-3 border-2 border-ink bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
        <h1 className="font-display text-2xl font-bold uppercase leading-tight tracking-wide sm:text-3xl">
  {(profile.completed_editions?.length ?? 0) === 0 && profile.total_score === 0
    ? 'Welcome'
    : 'Welcome back'}
  , {displayName}
</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-display text-base font-semibold uppercase tracking-wider text-ink">
            <span className="inline-flex items-center gap-1.5">
              <Medal className="h-5 w-5 text-brand-red" aria-hidden />
              {profile.editorial_rank}
            </span>
            <span className="h-5 w-px bg-ink/30" aria-hidden />
            <span className="inline-flex items-center gap-1.5">
              <Star className="h-5 w-5 text-brand-red" aria-hidden />
              {profile.total_score.toLocaleString()} pts
            </span>
          </div>
        </div>

        <div
          className="flex items-center gap-1.5"
          role="img"
          aria-label={`${currentLives} of 5 lives left`}
        >
          {Array.from({ length: 5 }, (_, i) => (
            <Newspaper
              key={i}
              className={`h-7 w-7 ${i < currentLives ? 'text-ink' : 'text-ink/30'}`}
              aria-hidden
            />
          ))}
        </div>
      </section>

      {currentLives === 0 && (
        <p role="status" className="mt-4 border-2 border-ink bg-row p-3 font-serif text-base">
          You are out of lives. One life returns every 10 minutes.
        </p>
      )}

      {/* Three desks */}
      <section className="grid grid-cols-1 gap-6 pt-6 lg:grid-cols-2 xl:grid-cols-3">
        {DESKS.map((desk) => {
          return (
            <article key={desk.name} className="border-2 border-ink bg-card p-4">
              {/* Desk header card. The image is optional: add public/images/desk-<name>.webp */}
              <header className="overflow-hidden border-2 border-ink bg-paper">
                <DeskCover slug={desk.slug} Icon={desk.Icon} />
                <div className="p-4">
                  <h2 className="font-display text-2xl font-bold uppercase tracking-wide sm:text-3xl">
                    {desk.name}
                  </h2>
                  <p className="mt-0.5 font-serif text-base text-ink/70">{desk.subtitle}</p>
                </div>
              </header>

              {/* Edition cards: same size whether locked or unlocked */}
              <ul className="mt-4 space-y-4">
                {desk.ids.map((id, index) => {
                  const edition = EDITIONS_MAP[id];
                  if (!edition) return null;

                  const isUnlocked = unlocked.includes(id);
                  const isDone = completed.includes(id);

                  return (
                    <li
                      key={id}
                      className={`flex min-h-[13.5rem] flex-col p-4 ${
                        isUnlocked ? 'border-2 border-ink bg-row' : 'border border-stroke bg-panel/60'
                      }`}
                    >
                      <div className="flex min-h-7 items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold uppercase tracking-wider text-brand-red">
                          Edition {String(index + 1).padStart(2, '0')}
                        </span>

                        {!isUnlocked && (
                          <span className="inline-flex items-center gap-1 bg-ink px-2 py-0.5 font-display text-xs font-bold uppercase tracking-wider text-paper">
                            <Lock className="h-3 w-3" aria-hidden /> Locked
                          </span>
                        )}
                        {isUnlocked && isDone && (
                          <span className="bg-brand-green px-2 py-0.5 font-display text-xs font-bold uppercase tracking-wider text-paper">
                            Completed
                          </span>
                        )}
                      </div>

                      <h3
                        className={`mt-2 flex-1 font-serif text-lg font-semibold leading-snug ${
                          isUnlocked ? 'text-ink' : 'text-ink/55'
                        }`}
                      >
                        {edition.headline}
                      </h3>

                      {isUnlocked && currentLives === 0 ? (
                        <p className="mt-3 flex min-h-11 items-center justify-center border-2 border-stroke bg-panel/60 px-3 text-center font-display text-base font-bold uppercase tracking-wider text-ink/60">
                          Out of lives
                        </p>
                      ) : isUnlocked ? (
                        <Link
                          href={`/play/${id}`}
                          className={btn(isDone ? 'outline' : 'primary', 'mt-3 w-full')}
                        >
                          {isDone ? 'Replay' : 'Enter copy desk'}
                        </Link>
                      ) : (
                        <p className="mt-3 flex min-h-11 items-center justify-center border border-dashed border-stroke px-3 text-center font-serif text-sm text-ink/60">
                          {index > 0 ? `Finish Edition ${index} to unlock` : 'Locked'}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </section>
    </PaperPage>
  );
}
