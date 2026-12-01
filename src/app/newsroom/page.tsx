
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Bell,
  HelpCircle,
  User,
  LogOut,
  Lock,
  Newspaper,
  ChevronRight,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { computeCurrentLives } from '@/lib/gameRules';
import { AvatarPortrait } from '@/components/AvatarPortrait';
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
    name: 'Editorial',
    subtitle: 'Civic Commentary & Public Policy',
    label: '01',
    ids: ['editorial-01', 'editorial-02', 'editorial-03'],
  },
  {
    name: 'Entertainment',
    subtitle: 'Arts, Cinema & Pop Culture',
    label: '02',
    ids: ['entertainment-01', 'entertainment-02', 'entertainment-03'],
  },
  {
    name: 'Feature Writing',
    subtitle: 'Human Interest & Cultural Heritage',
    label: '03',
    ids: ['feature-01', 'feature-02', 'feature-03'],
  },
] as const;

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

      setNotifications((prev) => prev.map((notification) => ({
        ...notification,
        is_read: true,
      })));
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

  const unlockedCount = CATEGORY_META.reduce(
    (total, category) =>
      total +
      category.ids.filter((id) => profile.unlocked_editions?.includes(id)).length,
    0
  );

  return (
    <main className="min-h-screen px-3 py-5 md:px-8 md:py-8 text-[#171713]">
      <div className="max-w-7xl mx-auto bg-[#F4EEDF] border border-[#33291F] shadow-[8px_8px_0px_rgba(0,0,0,0.45)]">

        {/* Newspaper top line */}
        <div className="px-5 md:px-9 pt-5 flex flex-wrap justify-between items-center gap-2 text-[9px] md:text-[10px] uppercase tracking-[0.2em] font-mono text-[#65594A]">
          <span>The Watchdog Desk • Campus Press</span>
          <span>Independent Student Journalism</span>
          <span>Official Digital Edition</span>
        </div>

        {/* Newspaper masthead */}
        <header className="px-5 md:px-9 pt-5 pb-4 text-center">
          <div className="border-y-[3px] border-[#211C17] py-4">
            <p className="font-serif text-[10px] md:text-xs uppercase tracking-[0.35em] mb-2 text-[#65594A]">
              The Watchdog Desk Presents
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
        <nav className="mx-5 md:mx-9 border-y border-[#33291F] py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            <span className="px-3 py-2 bg-[#29231C] text-[#F4EEDF] text-[10px] font-bold uppercase tracking-wider">
              Newsroom
            </span>

            <Link
              href="/glossary"
              className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              Glossary
            </Link>

            <Link
              href="/leaderboard"
              className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider hover:bg-[#E4DAC5] transition"
            >
              Leaderboard & Duels
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHowToPlay(true)}
              className="p-2 hover:bg-[#E4DAC5] transition"
              aria-label="How to Play"
              title="How to Play"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                onClick={markNotifsRead}
                className="p-2 hover:bg-[#E4DAC5] transition relative"
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-[#932A13] text-white text-[9px] flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-[#F4EEDF] border-2 border-[#29231C] shadow-[5px_5px_0px_#29231C] z-40 p-3">
                  <div className="flex justify-between items-center border-b border-[#29231C] pb-2 mb-2">
                    <span className="font-serif font-bold text-sm uppercase">
                      Newsroom Wire Alerts
                    </span>
                    <button
                      onClick={() => setShowNotifs(false)}
                      className="text-xs font-bold px-2 py-1 hover:bg-[#E4DAC5]"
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

                          {(notification.type === 'duel_challenge' ||
                            notification.type === 'rematch') && (
                            <Link
                              href="/leaderboard"
                              className="inline-block mt-2 text-[#932A13] font-bold underline"
                            >
                              View Duel / Rematch →
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              href="/profile"
              className="p-2 hover:bg-[#E4DAC5] transition"
              aria-label="Profile"
              title="Press ID Card"
            >
              <User className="w-4 h-4" />
            </Link>

            <button
              onClick={handleLogout}
              className="p-2 hover:bg-[#E4DAC5] transition"
              aria-label="Log out"
              title="Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </nav>

        {/* Editor information strip */}
        <section className="mx-5 md:mx-9 mt-5 p-4 md:p-5 border border-[#C9BDA6] bg-[#ECE4D3] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AvatarPortrait avatarId={profile.avatar_id} size="md" />

            <div>
              <p className="font-serif text-lg md:text-xl font-bold">
                Welcome back, {profile.full_name}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] font-mono uppercase text-[#65594A]">
                <span>{profile.editorial_rank}</span>
                <span>•</span>
                <span>@{profile.username}</span>
                <span>•</span>
                <span>{profile.total_score.toLocaleString()} points</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-[10px] uppercase tracking-wider font-mono text-[#65594A]">
              <span className="block mb-1">Newspaper Lives</span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((num) => (
                  <Newspaper
                    key={num}
                    className={`w-4 h-4 ${
                      num <= currentLives ? 'text-[#932A13]' : 'text-[#C9BDA6]'
                    }`}
                  />
                ))}
                <strong className="ml-1 text-[#29231C]">{currentLives}/5</strong>
              </div>
            </div>

            <div className="h-9 border-l border-[#C9BDA6] hidden sm:block" />

            <div className="text-[10px] uppercase tracking-wider font-mono text-[#65594A]">
              <span className="block mb-1">Editions Unlocked</span>
              <strong className="text-lg text-[#29231C]">
                {unlockedCount} <span className="text-xs">/ 9</span>
              </strong>
            </div>
          </div>
        </section>

        {/* Section heading */}
        <section className="px-5 md:px-9 pt-7 pb-4">
          <div className="flex items-end justify-between gap-3 border-b-2 border-[#29231C] pb-2">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#932A13] mb-1">
                The Editorial Department
              </p>
              <h2 className="font-serif text-2xl md:text-3xl font-black">
                Choose Your Desk
              </h2>
            </div>

            <p className="hidden sm:block font-mono text-[9px] uppercase tracking-wider text-[#65594A]">
              Select an edition to begin
            </p>
          </div>
        </section>

        {/* Three newspaper category columns */}
        <section className="px-5 md:px-9 pb-8 grid grid-cols-1 md:grid-cols-3 gap-5">
          {CATEGORY_META.map((category) => (
            <article
              key={category.name}
              className="min-w-0 border border-[#BFB29A] bg-[#F8F4E9] flex flex-col"
            >
              <div className="p-4 border-b border-[#BFB29A]">
                <div className="flex justify-between items-start gap-2">
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#932A13]">
                    Department {category.label}
                  </span>
                  <Newspaper className="w-4 h-4 text-[#8B7C66]" />
                </div>

                <h3 className="font-serif text-2xl font-black mt-2">
                  {category.name}
                </h3>

                <p className="font-mono text-[10px] text-[#65594A] mt-1">
                  {category.subtitle}
                </p>
              </div>

              <div className="p-3 space-y-3 flex-1">
                {category.ids.map((id) => {
                  const edition = EDITIONS_MAP[id];
                  if (!edition) return null;

                  const isUnlocked = profile.unlocked_editions?.includes(edition.id);

                  return (
                    <div
                      key={edition.id}
                      className={`relative p-3 border ${
                        isUnlocked
                          ? 'bg-[#FFFCF5] border-[#BFB29A]'
                          : 'bg-[#EAE3D5] border-[#D2C6AF]'
                      }`}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-mono text-[9px] uppercase tracking-wider text-[#932A13] font-bold">
                          {edition.editionNumber} • 6 WORDS
                        </span>

                        {isUnlocked ? (
                          <span className="font-mono text-[9px] uppercase tracking-wider text-[#1E4D3B] font-bold">
                            Available
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-[#776B5A]">
                            <Lock className="w-3 h-3" />
                            Locked
                          </span>
                        )}
                      </div>

                      <h4 className="font-serif font-bold text-base leading-snug mt-2">
                        {edition.headline}
                      </h4>

                      {isUnlocked ? (
                        <Link
                          href={`/play/${edition.id}`}
                          className={`mt-3 w-full flex items-center justify-center gap-2 py-2 px-3 text-[10px] font-bold uppercase tracking-wider border transition ${
                            currentLives > 0
                              ? 'bg-[#29231C] text-[#F4EEDF] border-[#29231C] hover:bg-[#1E4D3B] hover:border-[#1E4D3B]'
                              : 'bg-[#D8D1C4] text-[#766E62] border-[#BFB29A] pointer-events-none'
                          }`}
                          aria-disabled={currentLives <= 0}
                          onClick={(event) => {
                            if (currentLives <= 0) event.preventDefault();
                          }}
                        >
                          {currentLives > 0 ? 'Enter Copy Desk' : 'Out of Lives'}
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <div className="mt-3 w-full py-2 px-3 border border-dashed border-[#C9BDA6] text-center font-mono text-[9px] uppercase tracking-wider text-[#8B7C66]">
                          Complete previous edition to unlock
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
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
                <strong>2. Three Escalating Tasks:</strong>
                <br />
                • <strong>Paragraph 1:</strong> Tap the right context words from the word tray.
                <br />
                • <strong>Paragraph 2:</strong> Spot and fix two misspelled words.
                <br />
                • <strong>Paragraph 3:</strong> Type the final two formal words from memory.
              </p>

              <p>
                <strong>3. Guard Your 5 Newspaper Lives:</strong> Wrong answers deduct 1 life and
                trigger feedback from the Senior Desk Editor. Lives regenerate automatically (1 every
                10 mins).
              </p>

              <p>
                <strong>4. Master Words in the Press Glossary:</strong> Review unlocked words in
                the time-gated <em>Quick Practice Drill</em> to earn bonus rank points!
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
