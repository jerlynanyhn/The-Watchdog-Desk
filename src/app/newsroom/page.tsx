'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, HelpCircle, BookOpen, Trophy, User, LogOut, Lock, Newspaper } from 'lucide-react';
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
  opponent_name?: string;
  challenger_name?: string;
  duel_result?: 'won' | 'lost' | 'win' | 'loss' | string;
  challenger_won?: boolean;
  metadata?: {
    opponent_name?: string;
    challenger_name?: string;
    duel_result?: string;
    challenger_won?: boolean;
  };
}

const EDITIONS_MAP = editionsData as Record<string, EditionItem>;

const CATEGORY_META = [
  {
    name: 'Editorial',
    subtitle: 'Civic Commentary & Public Policy',
    ids: ['editorial-01', 'editorial-02', 'editorial-03'],
  },
  {
    name: 'Feature Writing',
    subtitle: 'Human Interest & Cultural Heritage',
    ids: ['feature-01', 'feature-02', 'feature-03'],
  },
  {
    name: 'Entertainment',
    subtitle: 'Arts, Cinema & Pop Culture',
    ids: ['entertainment-01', 'entertainment-02', 'entertainment-03'],
  },
] as const;

function formatNotifTime(dateString?: string): string {
  if (!dateString) return 'Just now';

  const notifDate = new Date(dateString);
  if (Number.isNaN(notifDate.getTime())) return 'Just now';

  const now = new Date();
  const diffMs = now.getTime() - notifDate.getTime();
  const diffSeconds = Math.max(0, Math.floor(diffMs / 1000));
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);

  const isSameDay =
    notifDate.getFullYear() === now.getFullYear() &&
    notifDate.getMonth() === now.getMonth() &&
    notifDate.getDate() === now.getDate();

  if (diffSeconds < 60) {
    return 'Just now';
  }

  if (isSameDay && diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  if (isSameDay && diffHours < 24) {
    return `${diffHours}h ago`;
  }

  return notifDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getDuelDetails(notif: NotificationItem) {
  const challenger =
    notif.challenger_name ||
    notif.opponent_name ||
    notif.metadata?.challenger_name ||
    notif.metadata?.opponent_name ||
    null;

  const rawResult = (
    notif.duel_result ||
    notif.metadata?.duel_result ||
    ''
  ).toLowerCase();

  let statusLabel: string | null = null;
  if (
    notif.challenger_won === true ||
    notif.metadata?.challenger_won === true ||
    rawResult === 'won' ||
    rawResult === 'win'
  ) {
    statusLabel = 'Won the duel';
  } else if (
    notif.challenger_won === false ||
    notif.metadata?.challenger_won === false ||
    rawResult === 'lost' ||
    rawResult === 'loss'
  ) {
    statusLabel = 'Lost the duel';
  }

  return { challenger, statusLabel };
}

export default function NewsroomPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [currentLives, setCurrentLives] = useState(5);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNewsroom();
  }, []);

  async function loadNewsroom() {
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

    let latestLives = 5;

    if (prof) {
      const { currentLives: computed, justRefilled } = computeCurrentLives(
        prof.lives_count,
        prof.lives_updated_at
      );
      latestLives = computed;
      setCurrentLives(computed);
      setProfile(prof);

      if (computed !== prof.lives_count) {
        await supabase
          .from('profiles')
          .update({ lives_count: computed, lives_updated_at: new Date().toISOString() })
          .eq('id', user.id);

        if (justRefilled || computed === 5) {
          await supabase.from('notifications').insert({
            user_id: user.id,
            type: 'lives_full',
            message: 'All 5 Rolled Newspaper lives are complete and restored! Ready for print.',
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

    const loadedNotifs: NotificationItem[] = notifs || [];

    // Kung complete na ang 5 lives pero wala pang lives_full alert sa listahan, idagdag sa top display
    const hasLivesFullNotif = loadedNotifs.some((n) => n.type === 'lives_full');
    if (latestLives >= 5 && !hasLivesFullNotif) {
      loadedNotifs.unshift({
        id: 'lives-complete-status',
        user_id: user.id,
        type: 'lives_full',
        message: 'Lives are complete (5/5). All Rolled Newspaper lives are ready!',
        is_read: true,
        created_at: new Date().toISOString(),
      });
    }

    setNotifications(loadedNotifs);
    setLoading(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/');
  }

  async function markNotifsRead() {
    const nextState = !showNotifs;
    setShowNotifs(nextState);

    if (nextState && profile) {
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
      <div className="min-h-screen bg-[#191410] text-[#F2EDE1] flex items-center justify-center font-mono">
        Loading Newsroom Copy Desk...
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="min-h-screen bg-[#191410] text-[#101311] p-4 md:p-6 relative">
      {/* Light Faded Gray Page Overlay when Notification Box is Open */}
      {showNotifs && (
        <div
          onClick={() => setShowNotifs(false)}
          className="fixed inset-0 bg-gray-900/30 z-40 transition-opacity"
          aria-hidden="true"
        />
      )}

      <div className="max-w-6xl mx-auto bg-[#F2EDE1] border-4 border-[#101311] shadow-[8px_8px_0px_#101311]">
        {/* Top Newsroom Header */}
        <header className="p-4 md:p-6 border-b-4 border-[#101311] bg-[#EAE2D0] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <AvatarPortrait avatarId={profile.avatar_id} size="md" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-serif text-2xl md:text-3xl font-black">THE BOOLEAN BULLETIN</h1>
                <span className="px-2 py-0.5 bg-[#101311] text-[#F2EDE1] font-mono text-[11px] uppercase">
                  {profile.editorial_rank}
                </span>
              </div>
              <p className="text-xs font-mono mt-0.5 text-[#2C251E]">
                Editor: <strong>{profile.full_name}</strong> (@{profile.username}) • Career Score:{' '}
                <strong>{profile.total_score} pts</strong>
              </p>
            </div>
          </div>

          {/* Right HUD Controls */}
          <div className="flex flex-wrap items-center gap-2 relative">
            {/* Shared 5/5 Rolled Newspaper Lives */}
            <div
              className="px-3 py-2 bg-white border-2 border-[#101311] flex items-center gap-1.5"
              title="Shared Newspaper Lives (1 regenerates every 10 mins)"
            >
              {[1, 2, 3, 4, 5].map((num) => (
                <Newspaper
                  key={num}
                  className={`w-4 h-4 ${
                    num <= currentLives ? 'text-[#932A13]' : 'text-gray-300'
                  }`}
                />
              ))}
              <span className="font-mono text-xs font-bold ml-1">{currentLives}/5</span>
            </div>

            {/* How to Play Modal Trigger */}
            <button
              onClick={() => setShowHowToPlay(true)}
              className="px-3 py-2 bg-white hover:bg-[#EAE2D0] border-2 border-[#101311] text-xs font-bold flex items-center gap-1.5"
            >
              <HelpCircle className="w-4 h-4 text-[#1E4D3B]" />
              How to Play
            </button>

            {/* Notifications Bell & Dropdown */}
            <div className="z-50">
              <button
                onClick={markNotifsRead}
                className="p-2 bg-white hover:bg-[#EAE2D0] border-2 border-[#101311] relative"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-[#932A13] text-white text-[10px] font-bold flex items-center justify-center rounded-full">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifs && (
                <div className="fixed inset-x-4 top-20 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 w-auto sm:w-[27.5rem] max-w-[calc(100vw-3rem)] bg-[#F2EDE1] border-3 border-[#101311] shadow-[6px_6px_0px_#101311] z-50 p-3">
                  <div className="flex justify-between items-center border-b-2 border-[#101311] pb-2 mb-2">
                    <span className="font-bold text-xs uppercase">Newsroom Wire Alerts</span>
                    <button
                      onClick={() => setShowNotifs(false)}
                      className="text-xs font-bold px-1.5 hover:bg-[#EAE2D0]"
                    >
                      ✕
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#2C251E] py-3 text-center">
                      No new wire alerts yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-[65vh] sm:max-h-[30rem] overflow-y-auto pr-1">
                      {notifications.map((n) => {
                        const { challenger, statusLabel } = getDuelDetails(n);
                        const isDuel =
                          n.type === 'duel_challenge' ||
                          n.type === 'rematch' ||
                          n.type === 'duel_result' ||
                          Boolean(challenger) ||
                          Boolean(statusLabel);

                        return (
                          <div
                            key={n.id}
                            className="p-2.5 bg-white border border-[#101311] text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] uppercase font-bold px-1.5 py-0.5 bg-[#EAE2D0] border border-[#101311]">
                                {n.type === 'lives_full'
                                  ? '5 Lives Complete'
                                  : isDuel
                                  ? '1v1 Duel'
                                  : 'Wire Alert'}
                              </span>
                              <span className="font-mono text-[10px] text-[#2C251E]">
                                {formatNotifTime(n.created_at)}
                              </span>
                            </div>

                            {isDuel && (challenger || statusLabel) && (
                              <p className="font-mono text-[11px] text-[#101311]">
                                {challenger && (
                                  <>
                                    Duelist: <strong>{challenger}</strong>
                                  </>
                                )}
                                {challenger && statusLabel && ' • '}
                                {statusLabel && (
                                  <strong
                                    className={
                                      statusLabel.includes('Won')
                                        ? 'text-[#1E4D3B]'
                                        : 'text-[#932A13]'
                                    }
                                  >
                                    {statusLabel}
                                  </strong>
                                )}
                              </p>
                            )}

                            <p className="leading-snug">{n.message}</p>

                            {(n.type === 'duel_challenge' ||
                              n.type === 'rematch' ||
                              n.type === 'duel_result') && (
                              <Link
                                href="/leaderboard"
                                onClick={() => setShowNotifs(false)}
                                className="inline-block mt-1 px-2 py-1 bg-[#932A13] text-white font-bold text-[11px]"
                              >
                                View Duel / Rematch →
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={handleLogout}
              className="px-3 py-2 bg-[#101311] text-[#F2EDE1] hover:bg-[#2C251E] text-xs font-bold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log out
            </button>
          </div>
        </header>

        {/* Sub-Navigation Bar */}
        <nav className="px-4 md:px-6 py-3 border-b-2 border-[#101311] bg-[#F7F3EA] flex flex-wrap gap-3">
          <Link
            href="/glossary"
            className="px-4 py-2 bg-white hover:bg-[#EAE2D0] border-2 border-[#101311] text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4 text-[#1E4D3B]" />
            Press Glossary & Quick Drill
          </Link>
          <Link
            href="/leaderboard"
            className="px-4 py-2 bg-white hover:bg-[#EAE2D0] border-2 border-[#101311] text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <Trophy className="w-4 h-4 text-[#932A13]" />
            Leaderboards & 1v1 Duels
          </Link>
          <Link
            href="/profile"
            className="px-4 py-2 bg-white hover:bg-[#EAE2D0] border-2 border-[#101311] text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <User className="w-4 h-4" />
            Press ID Card
          </Link>
        </nav>

        {/* 3-Column Category Desk Grid (Driven by editions.json) */}
        <section className="p-4 md:p-6 grid md:grid-cols-3 gap-6">
          {CATEGORY_META.map((cat) => (
            <div key={cat.name} className="border-2 border-[#101311] bg-[#F7F3EA] p-4 flex flex-col">
              <div className="border-b-2 border-[#101311] pb-3 mb-4">
                <h2 className="font-serif text-2xl font-black">{cat.name}</h2>
                <p className="text-xs text-[#2C251E] mt-0.5">{cat.subtitle}</p>
              </div>

              <div className="space-y-3 flex-1">
                {cat.ids.map((id) => {
                  const ed = EDITIONS_MAP[id];
                  if (!ed) return null;
                  const isUnlocked = profile.unlocked_editions?.includes(ed.id);

                  return (
                    <div
                      key={ed.id}
                      className={`p-3.5 border-2 border-[#101311] ${
                        isUnlocked ? 'bg-white' : 'bg-[#E5DEC9] opacity-75'
                      }`}
                    >
                      <div className="flex justify-between items-center text-[11px] font-mono font-bold">
                        <span className="text-[#932A13]">{ed.editionNumber} • 6 WORDS</span>
                        {!isUnlocked && (
                          <span className="px-2 py-0.5 bg-[#101311] text-[#F2EDE1] flex items-center gap-1">
                            <Lock className="w-3 h-3" /> LOCKED
                          </span>
                        )}
                      </div>

                      <h3 className="font-serif font-bold text-base mt-1.5 leading-snug">
                        {ed.headline}
                      </h3>

                      {isUnlocked && (
                        <div className="mt-3 flex gap-2">
                          <Link
                            href={`/play/${ed.id}`}
                            className={`flex-1 py-2 text-center text-xs font-bold uppercase border-2 border-[#101311] ${
                              currentLives > 0
                                ? 'bg-[#101311] text-[#F2EDE1] hover:bg-[#1E4D3B]'
                                : 'bg-gray-300 text-gray-600 pointer-events-none'
                            }`}
                          >
                            {currentLives > 0 ? 'Enter Copy Desk →' : 'Out of Lives'}
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* How to Play Tutorial Modal */}
      {showHowToPlay && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="max-w-lg w-full bg-[#F2EDE1] border-4 border-[#101311] shadow-[8px_8px_0px_#101311] p-6">
            <div className="flex justify-between items-center border-b-2 border-[#101311] pb-3">
              <h2 className="font-serif text-2xl font-black">How to Play: Copy Desk Guide</h2>
              <button
                onClick={() => setShowHowToPlay(false)}
                className="px-2.5 py-1 bg-[#101311] text-white font-bold text-xs"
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
                <br />• <strong>Paragraph 1:</strong> Tap the right context words from the word tray.
                <br />• <strong>Paragraph 2:</strong> Spot and fix two misspelled words.
                <br />• <strong>Paragraph 3:</strong> Type the final two formal words from memory.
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
              className="mt-5 w-full py-2.5 bg-[#1E4D3B] text-[#F2EDE1] font-bold uppercase text-xs border-2 border-[#101311]"
            >
              Got It — Back to Newsroom
            </button>
          </div>
        </div>
      )}
    </div>
  );
}