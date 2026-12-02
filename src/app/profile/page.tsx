'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { UnifrakturMaguntia } from 'next/font/google';
import { Award, Bell, BookOpen, Newspaper, ShieldCheck, User } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AvatarPortrait } from '@/components/AvatarPortrait';

const booleanBulletinFont = UnifrakturMaguntia({
  subsets: ['latin'],
  weight: '400',
});

const TICKER_ITEMS = [
  'METRO MALINAM EDITION',
  'WATCHDOG DESK DISPATCH',
  'PRESS CREDENTIAL VERIFIED',
  'FIELD REPORT ARCHIVE',
];

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [masteredCount, setMasteredCount] = useState(0);
  const [unlockedWordsCount, setUnlockedWordsCount] = useState(0);

  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);

  const formattedDate = new Date()
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();

  useEffect(() => {
    async function loadProfile() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push('/');
        return;
      }

      const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      if (prof) setProfile(prof);

      const { data: words } = await supabase
        .from('glossary_progress')
        .select('mastery_tier')
        .eq('user_id', user.id);

      if (words) {
        setUnlockedWordsCount(words.length);
        setMasteredCount(words.filter((w) => w.mastery_tier === 'mastered').length);
      }

      const { data: notifs } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(15);

      if (notifs) {
        setNotifications(notifs);
        setUnreadCount(notifs.filter((n) => !n.is_read).length);
      }
    }
    loadProfile();
  }, [router]);

  async function markNotifsRead() {
    const nextOpen = !showNotifs;
    setShowNotifs(nextOpen);

    if (nextOpen && unreadCount > 0 && profile?.id) {
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', profile.id)
        .eq('is_read', false);

      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/');
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#191410] text-[#F2EDE1] flex items-center justify-center font-mono">
        Verifying Press Credentials...
      </div>
    );
  }

  const pointMasterProgress = Math.min(100, Math.max(0, ((profile.total_score || 0) / 5000) * 100));
  const editionExplorerProgress = Math.min(100, Math.max(0, ((profile.best_round_score || 0) / 9) * 100));
  const wordsmithProgress = Math.min(100, Math.max(0, (unlockedWordsCount / 54) * 100));
  const duelChampionProgress = Math.min(100, Math.max(0, (masteredCount / 5) * 100));

  return (
    <main className="min-h-screen bg-[#191410] text-[#101311] p-4 md:p-8 flex items-center justify-center">
      <div className="max-w-4xl w-full bg-[#F2EDE1] border-4 border-[#101311] shadow-[10px_10px_0px_#101311]">
        {/* Top Date & LOG OUT Button */}
        <div className="px-6 md:px-8 pt-5 pb-2 flex items-center justify-between gap-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#787166]">
            {formattedDate}
          </span>

          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-1 bg-[#F6F2E6] border border-[#2A2520] font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#26211C] hover:bg-[#EAE3D2] transition"
          >
            LOG OUT
          </button>
        </div>

        {/* Masthead */}
        <header className="px-6 md:px-8 pt-1 pb-5 text-center">
          <p className="font-serif italic text-[11px] md:text-xs text-[#6C6255] mb-1.5 tracking-[0.03em]">
            The Watchdog Desk • Metro Malinam
          </p>
          <h1 className="font-serif font-black text-[42px] sm:text-[56px] md:text-[64px] leading-[1.02] tracking-[-0.01em] text-[#1A1612]">
            The Boolean Bulletin
          </h1>
        </header>

        {/* Ticker Strip */}
        <div className="mx-6 md:mx-8 border-t border-b-[1.5px] border-[#2A2520] py-1.5 px-2 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-[#3A332A]">
          {TICKER_ITEMS.map((item, idx) => (
            <span key={item} className="inline-flex items-center gap-3.5">
              {idx > 0 && <span className="text-[#8E240D] text-[8px]">✦</span>}
              <span>{item}</span>
            </span>
          ))}
        </div>

        {/* Navigation Bar */}
        <nav className="mx-6 md:mx-8 border-b-[1.5px] border-[#2A2520] py-0 flex flex-wrap items-stretch justify-between gap-3">
          {/* Left Navigation Links */}
          <div className="flex items-stretch gap-2">
            <Link
              href="/newsroom"
              className="px-3 py-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#1A1612] hover:bg-[#EAE3D2] transition flex items-center"
            >
              NEWSROOM
            </Link>

            <Link
              href="/glossary"
              className="px-3 py-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#1A1612] hover:bg-[#EAE3D2] transition flex items-center"
            >
              GLOSSARY
            </Link>

            <Link
              href="/leaderboard"
              className="px-3 py-2 font-mono text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#1A1612] hover:bg-[#EAE3D2] transition flex items-center"
            >
              LEADERBOARD &amp; DUELS
            </Link>
          </div>

          {/* Right Utility Icons (Notifications, Help, Profile) */}
          <div className="flex items-center gap-1.5 py-1">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={markNotifsRead}
                className="w-7 h-7 border border-[#2A2520] bg-[#F6F2E6] flex items-center justify-center text-[#26211C] hover:bg-[#EAE3D2] transition relative"
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="w-3.5 h-3.5 stroke-[2]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#8E240D] text-[#F6F2E6] font-mono text-[8px] font-bold leading-none flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Wire Alerts Dropdown */}
              {showNotifs && (
                <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-[#F6F2E6] border-[1.5px] border-[#2A2520] shadow-[5px_5px_0px_#26211C] z-40 p-3 text-left">
                  <div className="flex justify-between items-center border-b border-[#2A2520] pb-2 mb-2">
                    <span className="font-serif font-bold text-xs uppercase tracking-wider">
                      Newsroom Wire Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifs(false)}
                      className="text-xs font-bold px-2 py-0.5 hover:bg-[#EAE3D2]"
                    >
                      ✕
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#6C6255] py-4 text-center">
                      No new wire alerts yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {notifications.map((notification) => (
                        <div
                          key={notification.id}
                          className="p-2 bg-[#FCF9F2] border border-[#D4CCB8] text-xs"
                        >
                          <p>{notification.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* How to Play Help Button */}
            <button
              type="button"
              onClick={() => setShowHowToPlay(true)}
              className="w-7 h-7 border border-[#2A2520] bg-[#F6F2E6] flex items-center justify-center font-mono text-xs font-bold text-[#26211C] hover:bg-[#EAE3D2] transition"
              aria-label="How to Play"
              title="How to Play"
            >
              ?
            </button>

            {/* Profile Link */}
            <Link
              href="/profile"
              className="w-7 h-7 border border-[#2A2520] bg-[#1B1713] text-[#F6F2E6] flex items-center justify-center transition"
              aria-label="Profile"
              title="Press ID Card"
            >
              <User className="w-3.5 h-3.5 stroke-[2]" />
            </Link>
          </div>
        </nav>

        {/* Expanded Profile + Achievements Area */}
        <div className="p-6 md:p-8 flex flex-col md:flex-row items-stretch gap-7">
          {/* Press ID Card */}
          <div className="w-full md:w-[300px] shrink-0 border-2 border-[#101311] bg-[#F5F1E3] p-2 shadow-[6px_6px_0px_#101311] flex flex-col">
            <div className="flex-1 border-2 border-[#101311] bg-[#F7F3EA] overflow-hidden flex flex-col justify-between">
              <div>
                {/* Top Masthead Band */}
                <div className="bg-[#D5D6D2] px-3 pt-3.5 pb-2.5 text-center">
                  <h2
                    className={`${booleanBulletinFont.className} text-[23px] font-normal tracking-normal text-[#101311] leading-none`}
                  >
                    The Boolean Bulletin
                  </h2>
                  <p className="font-mono text-[9.5px] font-semibold tracking-wider text-[#2C251E] mt-1.5">
                    The Watchdog Desk • {profile.gender} Desk • Metro Malinam
                  </p>
                </div>

                {/* Vertical ID Portrait*/}
                <div className="relative px-3.5 pt-3 pb-2 flex items-stretch justify-between gap-2">
                  <div
                    className="absolute inset-x-0 top-0 h-14 bg-[#D5D6D2] pointer-events-none"
                    aria-hidden="true"
                  />

                  <div className="relative z-10 w-32 h-40 shrink-0 bg-[#EAE2D0] border-2 border-[#101311] overflow-hidden flex items-center justify-center [&>*]:w-full [&>*]:h-full [&>*]:rounded-none [&_img]:object-cover [&_img]:object-top">
                    <AvatarPortrait avatarId={profile.avatar_id} size="lg" />
                  </div>

                  <div
                    className="relative z-10 flex-1 flex items-center justify-center font-mono font-black text-6xl md:text-[64px] leading-none tracking-tight text-[#101311] select-none"
                    style={{ writingMode: 'vertical-rl' }}
                    aria-hidden="true"
                  >
                    PRESS
                  </div>
                </div>

                <div className="px-3.5 pt-2 pb-4 space-y-3.5 font-mono">
                  <div className="border-b border-[#101311] pb-1 min-h-[24px] flex items-end">
                    <span className="text-sm font-bold text-[#101311] truncate">
                      {profile.full_name}
                    </span>
                  </div>

                  <div className="border-b border-[#101311] pb-1 min-h-[24px] flex items-end">
                    <span className="text-sm font-bold text-[#101311] truncate">
                      @{profile.username}
                    </span>
                  </div>

                  <div className="border-b border-[#101311] pb-1 min-h-[24px] flex items-end">
                    <span className="text-sm font-bold uppercase text-[#101311] truncate">
                      {profile.editorial_rank}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="w-full flex-1 flex flex-col font-mono">
            <h2 className="font-mono text-xl font-black uppercase tracking-wide pb-2 mb-3 text-[#101311]">
              Achievements
            </h2>

            <div className="flex-1 flex flex-col gap-3.5">
              {/* POINT MASTER */}
              <div className="flex-1 min-h-[82px] px-4 py-3 bg-[#F7F3EA] border-2 border-[#101311] shadow-[4px_4px_0px_#101311] hover:shadow-[0_0_16px_rgba(245,158,11,0.55),4px_4px_0px_#101311] transition-shadow duration-200 flex items-center gap-3.5">
                <div className="p-2.5 bg-white border-2 border-[#101311] shrink-0">
                  <Award className="w-5 h-5 text-[#932A13]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black uppercase tracking-tight text-[#101311] truncate">
                      POINT MASTER
                    </span>
                    <p className="text-lg font-black text-[#101311] shrink-0">{profile.total_score}/5000</p>
                  </div>
                  <div className="w-full h-2 bg-[#D8D4CC] mt-1.5 overflow-hidden">
                    <div
                      className="h-full bg-[#101311] transition-all duration-300"
                      style={{ width: `${pointMasterProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#5C564E] mt-1">Earn 5000 points</p>
                </div>
              </div>

              {/* EDITION EXPLORER */}
              <div className="flex-1 min-h-[82px] px-4 py-3 bg-[#F7F3EA] border-2 border-[#101311] shadow-[4px_4px_0px_#101311] hover:shadow-[0_0_16px_rgba(245,158,11,0.55),4px_4px_0px_#101311] transition-shadow duration-200 flex items-center gap-3.5">
                <div className="p-2.5 bg-white border-2 border-[#101311] shrink-0">
                  <Newspaper className="w-5 h-5 text-[#1E4D3B]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black uppercase tracking-tight text-[#101311] truncate">
                      EDITION EXPLORER
                    </span>
                    <p className="text-lg font-black text-[#101311] shrink-0">{profile.best_round_score || 0}/9</p>
                  </div>
                  <div className="w-full h-2 bg-[#D8D4CC] mt-1.5 overflow-hidden">
                    <div
                      className="h-full bg-[#101311] transition-all duration-300"
                      style={{ width: `${editionExplorerProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#5C564E] mt-1">Complete 9 editions</p>
                </div>
              </div>

              {/* WORDSMITH */}
              <div className="flex-1 min-h-[82px] px-4 py-3 bg-[#F7F3EA] border-2 border-[#101311] shadow-[4px_4px_0px_#101311] hover:shadow-[0_0_16px_rgba(245,158,11,0.55),4px_4px_0px_#101311] transition-shadow duration-200 flex items-center gap-3.5">
                <div className="p-2.5 bg-white border-2 border-[#101311] shrink-0">
                  <BookOpen className="w-5 h-5 text-[#101311]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black uppercase tracking-tight text-[#101311] truncate">
                      WORDSMITH
                    </span>
                    <p className="text-lg font-black text-[#101311] shrink-0">{unlockedWordsCount}/54</p>
                  </div>
                  <div className="w-full h-2 bg-[#D8D4CC] mt-1.5 overflow-hidden">
                    <div
                      className="h-full bg-[#101311] transition-all duration-300"
                      style={{ width: `${wordsmithProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#5C564E] mt-1">Unlock 54 words</p>
                </div>
              </div>

              {/* DUEL CHAMPION */}
              <div className="flex-1 min-h-[82px] px-4 py-3 bg-[#F7F3EA] border-2 border-[#101311] shadow-[4px_4px_0px_#101311] hover:shadow-[0_0_16px_rgba(245,158,11,0.55),4px_4px_0px_#101311] transition-shadow duration-200 flex items-center gap-3.5">
                <div className="p-2.5 bg-white border-2 border-[#101311] shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[#1E4D3B]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black uppercase tracking-tight text-[#101311] truncate">
                      DUEL CHAMPION
                    </span>
                    <p className="text-lg font-black text-[#101311] shrink-0">{masteredCount}/5</p>
                  </div>
                  <div className="w-full h-2 bg-[#D8D4CC] mt-1.5 overflow-hidden">
                    <div
                      className="h-full bg-[#101311] transition-all duration-300"
                      style={{ width: `${duelChampionProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#5C564E] mt-1">Win 5 duels</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How to Play Modal */}
      {showHowToPlay && (
        <div className="fixed inset-0 bg-black/65 z-50 flex items-center justify-center p-4 font-mono">
          <div className="max-w-md w-full bg-[#F2EDE1] border-4 border-[#101311] shadow-[8px_8px_0px_#101311] p-5">
            <div className="flex items-center justify-between border-b-2 border-[#101311] pb-2.5 mb-3">
              <h3 className="font-serif text-lg font-black uppercase">How to Play</h3>
              <button
                type="button"
                onClick={() => setShowHowToPlay(false)}
                className="px-2 py-0.5 text-xs font-bold border border-[#101311] bg-[#F7F3EA] hover:bg-[#EAE3D2]"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}