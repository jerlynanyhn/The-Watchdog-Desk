'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, HelpCircle, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { computeCurrentLives } from '@/lib/gameRules';
import { btn } from '@/lib/ui';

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

const iconButton =
  'relative grid h-10 w-10 place-items-center border-2 border-ink bg-row hover:bg-card';

// Notification bell + How to Play button. Shown in the main nav on every page.
export function NavActions() {
  const [userId, setUserId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [lives, setLives] = useState(5);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);

  async function fetchNotifications(uid: string) {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(10);
    setNotifications((data || []) as NotificationItem[]);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      setUserId(user.id);

      const { data: prof } = await supabase
        .from('profiles')
        .select('lives_count, lives_updated_at')
        .eq('id', user.id)
        .single();
      if (prof && !cancelled) {
        setLives(computeCurrentLives(prof.lives_count ?? 5, prof.lives_updated_at).currentLives);
      }

      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10);
      if (!cancelled) setNotifications((data || []) as NotificationItem[]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

    if (next && userId) {
      await fetchNotifications(userId);
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userId)
        .eq('is_read', false);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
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
                Desk Editor reacts. You have <strong>{lives}/5</strong> now, and one life returns
                every 10 minutes. Missing the deadline costs no life.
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
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
