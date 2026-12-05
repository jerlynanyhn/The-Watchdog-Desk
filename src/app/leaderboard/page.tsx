'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Swords } from 'lucide-react';
import editionsData from '@/data/editions.json';
import { supabase } from '@/lib/supabase';
import { SCORING, calculateRank } from '@/lib/gameRules';
import { AvatarPortrait } from '@/components/AvatarPortrait';
import { PaperPage } from '@/components/PaperPage';
import { btn } from '@/lib/ui';

interface EditionInfo {
  category: string;
  editionNumber: string;
  headline: string;
}

interface PublicProfile {
  id: string;
  username: string;
  avatar_id: string;
  total_score: number;
  best_round_score: number;
  duel_wins: number;
  created_at: string;
  unlocked_editions: string[] | null;
}

type MyProfile = PublicProfile;

const EDITIONS = editionsData as unknown as Record<string, EditionInfo>;
const DEFAULT_UNLOCKED = ['editorial-01', 'feature-01', 'entertainment-01'];
const PUBLIC_COLUMNS =
  'id, username, avatar_id, total_score, best_round_score, duel_wins, created_at, unlocked_editions';

function PodiumSpot({
  player,
  place,
  blockClass,
}: {
  player?: PublicProfile;
  place: number;
  blockClass: string;
}) {
  if (!player) return <div className="flex-1" aria-hidden />;
  return (
    <li className="flex flex-1 flex-col items-center text-center">
      <AvatarPortrait avatarId={player.avatar_id} size="lg" />
      <p className="mt-1 max-w-full truncate font-display text-base font-bold uppercase sm:text-lg">
        @{player.username}
      </p>
      <p className="font-serif text-xs sm:text-sm">{calculateRank(player.total_score)}</p>
      <div
        className={`mt-2 flex w-full flex-col items-center justify-start border-2 border-stroke bg-row px-1 py-2 ${blockClass}`}
      >
        <p className="font-display text-xs uppercase">{player.total_score} pts</p>
        <p className="font-display text-5xl font-bold leading-none sm:text-7xl">{place}</p>
      </div>
    </li>
  );
}

export default function LeaderboardPage() {
  const router = useRouter();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [editors, setEditors] = useState<PublicProfile[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [wonEditionsByRival, setWonEditionsByRival] = useState<Record<string, string[]>>({});
  const [bonusesUsed, setBonusesUsed] = useState(0);
  const [selectedRival, setSelectedRival] = useState<PublicProfile | null>(null);
  const [selectedEdition, setSelectedEdition] = useState('editorial-01');
  const [creatingDuel, setCreatingDuel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadLeaderboard = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.replace('/auth');
      return;
    }

    const { data: myProf } = await supabase
      .from('profiles')
      .select(PUBLIC_COLUMNS)
      .eq('id', user.id)
      .single();
    if (myProf) setMe(myProf as MyProfile);

    const { data: topProfiles } = await supabase
      .from('profiles')
      .select(PUBLIC_COLUMNS)
      .order('total_score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(20);

    const list = (topProfiles || []) as PublicProfile[];
    setEditors(list);

    if (!list.some((p) => p.id === user.id) && myProf) {
      const { count } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gt('total_score', myProf.total_score);
      setMyRank((count ?? 0) + 1);
    } else {
      setMyRank(null);
    }

    const { data: wonDuels } = await supabase
      .from('press_duels')
      .select('opponent_id, edition_id')
      .eq('challenger_id', user.id)
      .eq('status', 'won');

    const map: Record<string, string[]> = {};
    for (const d of wonDuels || []) {
      if (!map[d.opponent_id]) map[d.opponent_id] = [];
      map[d.opponent_id].push(d.edition_id);
    }
    setWonEditionsByRival(map);

    const { count: bonusCount } = await supabase
      .from('press_duels')
      .select('id', { count: 'exact', head: true })
      .eq('challenger_id', user.id)
      .eq('bonus_awarded', true);
    setBonusesUsed(bonusCount ?? 0);

    setLoading(false);
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await loadLeaderboard();
    })();
    return () => {
      cancelled = true;
    };
  }, [loadLeaderboard]);

  function myUnlocked(): string[] {
    return Array.isArray(me?.unlocked_editions) && me.unlocked_editions.length > 0
      ? me.unlocked_editions
      : DEFAULT_UNLOCKED;
  }

  // Editions both players have unlocked, minus ones already beaten against this rival.
  function availableEditions(rivalId: string): string[] {
    const beaten = new Set(wonEditionsByRival[rivalId] || []);
    const rival = editors.find((p) => p.id === rivalId);
    const theirRaw = rival?.unlocked_editions;
    const theirs = new Set(
      Array.isArray(theirRaw) && theirRaw.length > 0 ? theirRaw : DEFAULT_UNLOCKED,
    );
    return myUnlocked().filter((id) => theirs.has(id) && !beaten.has(id));
  }

  function bonusEligible(rival: PublicProfile): boolean {
    return (
      bonusesUsed < SCORING.MAX_DUEL_BONUSES &&
      (rival.best_round_score || 0) >= SCORING.MIN_GHOST_FOR_BONUS
    );
  }

  function openDuelModal(rival: PublicProfile) {
    const available = availableEditions(rival.id);
    if (available.length === 0) return;
    // eslint-disable-next-line react-hooks/purity -- runs in a click handler, not during render
    const randomEd = available[Math.floor(Math.random() * available.length)];
    setErrorMsg(null);
    setSelectedEdition(randomEd);
    setSelectedRival(rival);
  }

  async function startDuel() {
    if (!me || !selectedRival || creatingDuel) return;
    setCreatingDuel(true);
    setErrorMsg(null);

    // Display value only. The database sets the real target when the duel is created.
    const targetScore = Math.max(250, selectedRival.best_round_score || 0);

    const { data: duelRow, error } = await supabase
      .from('press_duels')
      .insert({
        challenger_id: me.id,
        opponent_id: selectedRival.id,
        edition_id: selectedEdition,
        target_score: targetScore,
        status: 'pending',
      })
      .select()
      .single();

    if (error || !duelRow) {
      console.error('Duel create error:', error?.message);
      setErrorMsg(
        error?.message?.includes('slow down')
          ? 'Wait 30 seconds before challenging this rival again.'
          : 'Could not start the duel. Please try again.',
      );
      setCreatingDuel(false);
      return;
    }

    const params = new URLSearchParams({
      duelId: duelRow.id,
      targetScore: String(duelRow.target_score),
      rival: selectedRival.username,
    });
    router.push(`/play/${selectedEdition}?${params.toString()}`);
  }

  if (loading || !me) {
    return (
      <PaperPage ticker={false} masthead="md">
        <p role="status" className="py-16 text-center font-mono text-sm">
          Loading newsroom standings...
        </p>
      </PaperPage>
    );
  }

  const assigned = EDITIONS[selectedEdition];
  const [first, second, third] = editors;

  return (
    <PaperPage ticker={false} masthead="md">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Podium */}
        {editors.length > 0 && (
          <ol aria-label="Top three" className="flex items-end gap-2 sm:gap-4">
            <PodiumSpot player={second} place={2} blockClass="h-28 sm:h-36" />
            <PodiumSpot player={first} place={1} blockClass="h-40 sm:h-52" />
            <PodiumSpot player={third} place={3} blockClass="h-24 sm:h-28" />
          </ol>
        )}

        {/* Full list */}
        <section className="border-2 border-stroke bg-card p-3" aria-label="All editors">
          {editors.length === 0 && (
            <p className="py-6 text-center font-serif text-sm">No editors on the board yet.</p>
          )}
          <ol className="space-y-2">
            {editors.map((ed, idx) => {
              const isMe = ed.id === me.id;
              const left = isMe ? [] : availableEditions(ed.id);
              const beaten = wonEditionsByRival[ed.id]?.length || 0;
              return (
                <li
                  key={ed.id}
                  className={`flex flex-wrap items-center justify-between gap-2 border-2 px-3 py-2 ${
                    isMe ? 'border-ink bg-card' : 'border-stroke bg-row'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-7 text-center font-display text-xl font-bold">
                      {idx + 1}
                    </span>
                    <AvatarPortrait avatarId={ed.avatar_id} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-bold uppercase">
                        @{ed.username}
                        {isMe && (
                          <span className="ml-2 bg-ink px-1.5 py-0.5 text-[10px] text-paper">
                            YOU
                          </span>
                        )}
                      </p>
                      <p className="font-serif text-xs">
                        {calculateRank(ed.total_score)} • Ghost {ed.best_round_score || 0}
                        {!isMe && ` • ${bonusEligible(ed) ? 'Bonus on' : 'No bonus'}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <p className="font-display text-lg font-bold">{ed.total_score}</p>
                    {!isMe &&
                      (left.length === 0 ? (
                        <span className="inline-flex items-center gap-1 border-2 border-stroke px-2 py-1 font-display text-xs uppercase">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Cleared ({beaten})
                        </span>
                      ) : (
                        <button
                          onClick={() => openDuelModal(ed)}
                          aria-label={`Duel ${ed.username}`}
                          className={btn('danger', '!min-h-9 !px-3 !py-1 !text-sm')}
                        >
                          <Swords className="h-4 w-4" aria-hidden /> Duel
                        </button>
                      ))}
                  </div>
                </li>
              );
            })}
          </ol>

          {myRank !== null && (
            <p className="mt-3 flex items-center justify-between border-2 border-ink bg-card px-3 py-2 font-display text-base font-bold uppercase">
              <span>
                Your rank: #{myRank} (@{me.username})
              </span>
              <span>{me.total_score} pts</span>
            </p>
          )}
        </section>
      </div>

      {selectedRival && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="1v1 ghost race challenge"
        >
          <div className="w-full max-w-md border-2 border-ink bg-paper p-6">
            <h2 className="font-display text-2xl font-bold uppercase">1v1 ghost race</h2>
            <p className="mt-2 font-serif text-sm leading-relaxed">
              You are challenging <strong>@{selectedRival.username}</strong>&rsquo;s ghost. Score
              higher than <strong>{Math.max(250, selectedRival.best_round_score || 0)} pts</strong>{' '}
              before the 120s deadline.{' '}
              {bonusEligible(selectedRival)
                ? `You can earn a +${SCORING.DUEL_BONUS} pt duel bonus.`
                : 'No bonus for this duel (ghost too weak or bonus limit reached), but you can still duel for fun.'}{' '}
              Wrong answers cost lives, same as a normal round.
            </p>

            <div className="mt-4 border-2 border-stroke bg-card p-3">
              <p className="font-display text-xs uppercase tracking-wide">
                Random edition you both unlocked
              </p>
              <p className="mt-1 font-serif text-sm font-medium">
                {assigned?.category} • {assigned?.editionNumber}: {assigned?.headline}
              </p>
            </div>

            {errorMsg && (
              <p role="alert" className="mt-3 border-2 border-brand-red px-3 py-2 font-serif text-sm text-brand-red">
                {errorMsg}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button disabled={creatingDuel} onClick={startDuel} className={btn('danger', 'flex-1')}>
                {creatingDuel ? 'Preparing...' : 'Start duel'}
              </button>
              <button onClick={() => setSelectedRival(null)} className={btn('outline')}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </PaperPage>
  );
}