'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Bell,
  Feather,
  Film,
  HelpCircle,
  Landmark,
  Lock,
  Medal,
  Newspaper,
  Star,
  X,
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

interface NotificationItem {
  id: string;
  type: string;
  message: string;
  is_read: boolean;
  created_at: string;
  opponent_name?: string;
  challenger_name?: string;
  duel_result?: string;
  challenger_won?: boolean;
  metadata?: {
    opponent_name?: string;
    challenger_name?: string;
    duel_result?: string;
    challenger_won?: boolean;
  };
}

function formatNotifTime(dateString?: string): string {
  if (!dateString) return 'Just now';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return 'Just now';

  const now = new Date();
  const seconds = Math.max(0, Math.floor((now.getTime() - d.getTime()) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (seconds < 60) return 'Just now';
  if (sameDay && minutes < 60) return `${minutes}m ago`;
  if (sameDay && hours < 24) return `${hours}h ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDuelDetails(n: NotificationItem) {
  const challenger =
    n.challenger_name || n.opponent_name || n.metadata?.challenger_name || n.metadata?.opponent_name || null;
  const raw = (n.duel_result || n.metadata?.duel_result || '').toLowerCase();

  let status: 'won' | 'lost' | null = null;
  if (n.challenger_won === true || n.metadata?.challenger_won === true || raw === 'won' || raw === 'win') {
    status = 'won';
  } else if (n.challenger_won === false || n.metadata?.challenger_won === false || raw === 'lost' || raw === 'loss') {
    status = 'lost';
  }
  return { challenger, status };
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
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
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

    const { data: notifs } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10);

    setNotifications((notifs || []) as NotificationItem[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadNewsroom();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadNewsroom]);

  // Close the How to Play dialog with the Escape key
  useEffect(() => {
    if (!showHowToPlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowHowToPlay(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showHowToPlay]);

  async function toggleNotifs() {
    const next = !showNotifs;
    setShowNotifs(next);

    if (next && profile) {
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', profile.id)
        .eq('is_read', false);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    }
  }

  if (loading || !profile) {
    return (
      <PaperPage ticker={false} masthead="md">
        <p className="animate-pulse py-16 text-center font-serif text-lg" role="status">
          Preparing the newsroom...
        </p>
      </PaperPage>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const unlocked = profile.unlocked_editions ?? [];
  const completed = profile.completed_editions ?? [];
  const displayName = profile.full_name?.trim() || profile.username;

  const iconButton =
    'relative grid h-10 w-10 place-items-center border-2 border-ink bg-row hover:bg-card';

  const actions = (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={toggleNotifs}
          className={iconButton}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          aria-expanded={showNotifs}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-red px-1 font-display text-xs text-paper">
              {unreadCount}
            </span>
          )}
        </button>

        {showNotifs && (
          <>
            <div
              className="fixed inset-0 z-30 bg-ink/25"
              onClick={() => setShowNotifs(false)}
              aria-hidden
            />
            <div className="fixed inset-x-3 top-28 z-40 border-2 border-ink bg-paper p-3 shadow-[5px_5px_0_#101311] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[26rem]">
              <div className="mb-2 flex items-center justify-between border-b-2 border-ink pb-2">
                <span className="font-display text-base font-bold uppercase tracking-wide">
                  Newsroom alerts
                </span>
                <button
                  type="button"
                  onClick={() => setShowNotifs(false)}
                  className="grid h-8 w-8 place-items-center hover:bg-card"
                  aria-label="Close notifications"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {notifications.length === 0 ? (
                <p className="py-4 text-center font-serif text-sm text-ink/70">No alerts yet.</p>
              ) : (
                <ul className="max-h-[60vh] space-y-2 overflow-y-auto pr-1 sm:max-h-[26rem]">
                  {notifications.map((n) => {
                    const { challenger, status } = getDuelDetails(n);
                    const isDuelType =
                      n.type === 'duel_challenge' || n.type === 'rematch' || n.type === 'duel_result';
                    const isDuel = isDuelType || Boolean(challenger) || Boolean(status);

                    return (
                      <li key={n.id} className="space-y-1 border border-stroke bg-row p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="border border-ink bg-card px-1.5 py-0.5 font-display text-xs font-bold uppercase tracking-wider">
                            {n.type === 'lives_full' ? 'Lives restored' : isDuel ? '1v1 duel' : 'Alert'}
                          </span>
                          <span className="font-serif text-xs text-ink/60">
                            {formatNotifTime(n.created_at)}
                          </span>
                        </div>

                        {isDuel && (challenger || status) && (
                          <p className="font-serif text-sm">
                            {challenger && (
                              <>
                                Duelist: <strong>{challenger}</strong>
                              </>
                            )}
                            {challenger && status && ' · '}
                            {status && (
                              <strong className={status === 'won' ? 'text-brand-green' : 'text-brand-red'}>
                                {status === 'won' ? 'Won the duel' : 'Lost the duel'}
                              </strong>
                            )}
                          </p>
                        )}

                        <p className="font-serif text-sm leading-snug">{n.message}</p>

                        {isDuelType && (
                          <Link
                            href="/leaderboard"
                            onClick={() => setShowNotifs(false)}
                            className="inline-block font-display text-sm font-bold uppercase tracking-wider text-brand-red underline underline-offset-2"
                          >
                            View duel or rematch
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => setShowHowToPlay(true)}
        className={iconButton}
        aria-label="How to play"
      >
        <HelpCircle className="h-5 w-5" />
      </button>
    </>
  );

  return (
    <PaperPage ticker={false} masthead="md" navActions={actions}>
      {/* Welcome card */}
      <section className="flex flex-col gap-3 border-2 border-ink bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase leading-tight tracking-wide sm:text-3xl">
            Welcome back, {displayName}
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

      {/* How to play dialog */}
      {showHowToPlay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowHowToPlay(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg border-2 border-ink bg-paper p-6 shadow-[7px_7px_0_#101311]"
          >
            <div className="flex items-center justify-between border-b-2 border-ink pb-3">
              <h2 id="how-title" className="font-display text-2xl font-bold uppercase tracking-wide">
                How to play
              </h2>
              <button
                type="button"
                onClick={() => setShowHowToPlay(false)}
                className="grid h-9 w-9 place-items-center bg-ink text-paper"
                aria-label="Close how to play"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="mt-4 space-y-3 font-serif text-base leading-relaxed">
              <li>
                <strong>1. Beat the 120-second deadline.</strong> Each edition has 3 paragraphs with
                2 blanks each, 6 words in all.
              </li>
              <li>
                <strong>2. Three tasks per edition.</strong> Paragraph 1: tap the right word.
                Paragraph 2: spot and fix the misspelled words. Paragraph 3: type the missing words
                from memory.
              </li>
              <li>
                <strong>3. Guard your 5 lives.</strong> A wrong answer costs 1 life and the Senior
                Desk Editor reacts. You have <strong>{currentLives}/5</strong> now, and one life
                returns every 10 minutes. Missing the deadline costs no life.
              </li>
              <li>
                <strong>4. Practice in the Press Glossary.</strong> The quick drill earns bonus points
                on new and familiar words. Replaying a finished edition earns 0 points.
              </li>
            </ul>

            <button
              type="button"
              onClick={() => setShowHowToPlay(false)}
              className={btn('primary', 'mt-5 w-full')}
            >
              Got it, back to the newsroom
            </button>
          </div>
        </div>
      )}
    </PaperPage>
  );
}
