
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, HelpCircle, User } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { computeCurrentLives } from '@/lib/gameRules';
import editionsData from '@/data/editions.json';

interface Profile {
  id: string;
  full_name: string;
  username: string;
  gender: string;
  avatar_id: string;
  total_score: number;
  best_round_score: number;
  editorial_rank: string;
  lives_count: number;
  lives_updated_at: string;
  unlocked_editions: string[];
}

interface EditionItem {
  id: string;
  category: string;
  editionNumber: string;
  headline: string;
}

interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

const EDITIONS_MAP = editionsData as Record<string, EditionItem>;

const CATEGORY_META = [
  {
    name: 'EDITORIAL',
    subtitle: 'Civic Commentary & Public Policy',
    ids: ['editorial-01', 'editorial-02', 'editorial-03'],
  },
  {
    name: 'ENTERTAINMENT',
    subtitle: 'Arts, Cinema & Pop Culture',
    ids: ['entertainment-01', 'entertainment-02', 'entertainment-03'],
  },
  {
    name: 'FEATURE',
    subtitle: 'Human Interest & Cultural Heritage',
    ids: ['feature-01', 'feature-02', 'feature-03'],
  },
] as const;

const TICKER_ITEMS = [
  'STOP THE PRESSES',
  'CHECK THE SPELLING TWICE',
  '120 SECONDS TO PRINT',
  'CLEAR COPY ONLY',
  'ACCURACY HAS NO TYPOS',
  'FACT-CHECK',
];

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
      router.push('/');
      return;
    }

    const { data: prof } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (prof) {
      const {
        currentLives: computed,
        justRefilled,
        newUpdatedAt,
      } = computeCurrentLives(prof.lives_count, prof.lives_updated_at);

      setCurrentLives(computed);
      setProfile(prof as Profile);

      if (computed !== prof.lives_count) {
        await supabase
          .from('profiles')
          .update({
            lives_count: computed,
            lives_updated_at: newUpdatedAt,
          })
          .eq('id', user.id);

        if (justRefilled) {
          await supabase.from('notifications').insert({
            user_id: user.id,
            type: 'lives_full',
            message: 'All 5 Rolled Newspaper lives have been restored! Ready for print.',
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

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/');
  }

  async function markNotifsRead() {
    const nextVisibility = !showNotifs;
    setShowNotifs(nextVisibility);

    if (nextVisibility && profile) {
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', profile.id)
        .eq('is_read', false);

      setNotifications((prev) =>
        prev.map((notification) => ({
          ...notification,
          is_read: true,
        }))
      );
    }
  }

  if (loading || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#F2EDE1] font-mono">
        <p className="animate-pulse tracking-widest uppercase text-sm">
          Preparing the newsroom edition...
        </p>
      </div>
    );
  }

  const unreadCount = notifications.filter((notification) => !notification.is_read).length;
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
            <span className="px-3 py-1.5 bg-[#29231C] text-[#F4EEDF] text-[10px] font-extrabold uppercase tracking-wider">
              NEWSROOM
            </span>

            <Link
              href="/glossary"
              className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              GLOSSARY
            </Link>

            <Link
              href="/leaderboard"
              className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              LEADERBOARD &amp; DUELS
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative">
              <button
                onClick={markNotifsRead}
                className="p-1.5 border border-[#29231C] bg-[#FAF7EF] hover:bg-[#E4DAC5] transition relative"
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-3.5 h-3.5 px-1 rounded-full bg-[#932A13] text-white text-[9px] flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-[#F4EEDF] border-2 border-[#29231C] shadow-[5px_5px_0px_#29231C] z-40 p-3 text-left">
                  <div className="flex justify-between items-center border-b border-[#29231C] pb-2 mb-2">
                    <span className="font-serif font-bold text-sm uppercase">
                      Newsroom Wire Alerts
                    </span>
                    <button
                      onClick={() => setShowNotifs(false)}
                      className="text-xs font-bold px-2 py-0.5 hover:bg-[#E4DAC5]"
                    >
                      ✕
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#65594A] py-4 text-center">
                      No new wire alerts yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {notifications.map((notification) => (
                        <div
                          key={notification.id}
                          className="p-2 bg-[#FAF7EF] border border-[#D2C6AF] text-xs"
                        >
                          <p>{notification.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={() => setShowHowToPlay(true)}
              className="p-1.5 border border-[#29231C] bg-[#FAF7EF] hover:bg-[#E4DAC5] transition"
              aria-label="How to Play"
              title="How to Play"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            <Link
              href="/profile"
              className="p-1.5 border border-[#29231C] bg-[#FAF7EF] hover:bg-[#E4DAC5] transition"
              aria-label="Profile"
              title="Press ID Card"
            >
              <User className="w-3.5 h-3.5" />
            </Link>
          </div>
        </nav>

        {/* Welcome header */}
        <section className="px-5 md:px-8 pt-6 pb-4 border-b border-[#C9BDA6]">
          <h2 className="font-serif font-black text-2xl md:text-3xl uppercase tracking-tight">
            WELCOME BACK, {profile.full_name || profile.username}
          </h2>
          <p className="font-mono text-[11px] text-[#5C5246] mt-1">
            Rank: {profile.editorial_rank} | {profile.total_score} pts
          </p>
        </section>

        {/* Three-column desk grid */}
        <section className="px-5 md:px-8 py-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          {CATEGORY_META.map((category) => {
            const firstUnlockedId = category.ids.find((id) =>
              profile.unlocked_editions?.includes(id)
            );

            return (
              <article
                key={category.name}
                className="border border-[#BFB29A] bg-[#F8F4E9] p-4 flex flex-col"
              >
                <div className="border-b border-[#C9BDA6] pb-3 mb-4">
                  <h3 className="font-serif font-black text-xl tracking-tight">
                    {category.name}
                  </h3>
                  <p className="font-mono text-[10px] text-[#65594A] mt-0.5">
                    {category.subtitle}
                  </p>
                </div>

                <div className="space-y-3 flex-1">
                  {category.ids.map((id, index) => {
                    const edition = EDITIONS_MAP[id];
                    if (!edition) return null;

                    const isUnlocked = profile.unlocked_editions?.includes(edition.id);
                    const isActiveCard = isUnlocked && edition.id === firstUnlockedId;

                    return (
                      <div
                        key={edition.id}
                        className={`p-3.5 border ${
                          isActiveCard
                            ? 'bg-[#FFFCF5] border-[#29231C]'
                            : isUnlocked
                            ? 'bg-[#F4EFE4] border-[#C9BDA6]'
                            : 'bg-[#EAE3D5] border-[#D2C6AF] opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase tracking-wider text-[#65594A]">
                            EDITION {index + 1}
                          </span>

                          {isActiveCard && (
                            <span className="px-1.5 py-0.5 bg-[#932A13] text-white font-mono text-[8px] font-bold uppercase tracking-wider">
                              READY FOR COPY
                            </span>
                          )}
                        </div>

                        <h4 className="font-serif font-bold text-sm leading-snug mt-1.5">
                          {edition.headline}
                        </h4>

                        {isActiveCard && (
                          <Link
                            href={`/play/${edition.id}`}
                            className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#29231C] text-[#F4EEDF] font-mono text-[10px] font-bold uppercase tracking-wider hover:bg-[#1E4D3B] transition"
                          >
                            ENTER COPY DESK →
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </section>
      </div>

      {/* How to Play modal */}
      {showHowToPlay && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="max-w-lg w-full bg-[#F4EEDF] border-2 border-[#29231C] shadow-[7px_7px_0px_#29231C] p-6">
            <div className="flex justify-between items-center border-b-2 border-[#29231C] pb-3">
              <h2 className="font-serif text-2xl font-black">
                How to Play: Copy Desk Guide
              </h2>
              <button
                onClick={() => setShowHowToPlay(false)}
                className="px-2.5 py-1 bg-[#29231C] text-white font-bold text-xs"
                aria-label="Close How to Play"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm leading-relaxed">
              <p>
                <strong>1. Beat the 120-Second Print Deadline:</strong> Each edition has{' '}
                <strong>3 paragraphs</strong> with <strong>2 vocabulary tasks each</strong> (6
                unique words total).
              </p>
              <p>
                <strong>2. Guard Your 5 Newspaper Lives:</strong> Currently you have{' '}
                <strong>{currentLives}/5</strong> lives. Wrong answers deduct 1 life and regenerate
                1 every 10 minutes.
              </p>
            </div>

            <button
              onClick={() => setShowHowToPlay(false)}
              className="mt-5 w-full py-2.5 bg-[#1E4D3B] text-[#F4EEDF] font-bold uppercase text-xs border border-[#29231C]"
            >
              Got It — Back to Newsroom
            </button>
          </div>
        </div>
      )}
    </main>
  );
}