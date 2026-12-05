'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Award, BookOpen, Newspaper, Swords, Pencil } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { calculateRank } from '@/lib/gameRules';
import { PRESET_AVATARS } from '@/components/AvatarPortrait';
import { PaperPage } from '@/components/PaperPage';
import { btn } from '@/lib/ui';

interface ProfileRow {
  id: string;
  full_name: string | null;
  username: string;
  avatar_id: string | null;
  total_score: number | null;
  duel_wins: number | null;
  completed_editions: string[] | null;
}

const ALL_AVATARS = [...PRESET_AVATARS.Female, ...PRESET_AVATARS.Male];
const TOTAL_EDITIONS = 9;
const TOTAL_WORDS = 54;
const POINT_GOAL = 5000;
const DUEL_GOAL = 5;

function validAvatar(id: string | null | undefined): string {
  return ALL_AVATARS.some((a) => a.id === id) ? (id as string) : 'M1';
}

function Achievement({
  icon: Icon,
  title,
  value,
  goal,
  hint,
}: {
  icon: LucideIcon;
  title: string;
  value: number;
  goal: number;
  hint: string;
}) {
  const shown = Math.min(value, goal);
  const pct = Math.round((shown / goal) * 100);
  const done = value >= goal;
  return (
    <li className="flex items-center gap-4 border-2 border-stroke bg-card p-4">
      <div className="grid h-20 w-20 shrink-0 place-items-center border-2 border-stroke bg-row">
        <Icon className="h-10 w-10" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-xl font-bold uppercase tracking-wide sm:text-2xl">
            {title}
          </h3>
          <p className="font-display text-xl font-bold sm:text-2xl">
            {shown}/{goal}
          </p>
        </div>
        <div
          className="mt-2 h-3 w-full bg-panel"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={shown}
          aria-label={title}
        >
          <div
            className={`h-full ${done ? 'bg-brand-green' : 'bg-ink'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-1.5 font-display text-sm font-medium tracking-wide">
          {done ? 'Completed' : hint}
        </p>
      </div>
    </li>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [wordsUnlocked, setWordsUnlocked] = useState(0);
  const [loadError, setLoadError] = useState(false);

  const [editing, setEditing] = useState(false);
  const [pick, setPick] = useState('M1');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/auth');
        return;
      }

      const { data: prof, error } = await supabase
        .from('profiles')
        .select('id, full_name, username, avatar_id, total_score, duel_wins, completed_editions')
        .eq('id', user.id)
        .single();
      if (cancelled) return;
      if (error || !prof) {
        console.error('Profile load error:', error?.message);
        setLoadError(true);
        return;
      }
      setProfile(prof as ProfileRow);

      const { count } = await supabase
        .from('glossary_progress')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id);
      if (!cancelled) setWordsUnlocked(count ?? 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  function openEditor() {
    if (!profile) return;
    setPick(validAvatar(profile.avatar_id));
    setSaveError(null);
    setEditing(true);
  }

  async function saveAvatar() {
    if (!profile || saving) return;
    setSaving(true);
    setSaveError(null);
    const { error } = await supabase
      .from('profiles')
      .update({ avatar_id: pick })
      .eq('id', profile.id);
    setSaving(false);
    if (error) {
      console.error('Avatar save error:', error.message);
      setSaveError('Could not save your portrait. Please try again.');
      return;
    }
    setProfile({ ...profile, avatar_id: pick });
    setEditing(false);
  }

  if (loadError) {
    return (
      <PaperPage ticker={false} masthead="md">
        <p role="alert" className="py-16 text-center font-display text-lg font-medium">
          Could not load your press credentials. Please refresh the page.
        </p>
      </PaperPage>
    );
  }

  if (!profile) {
    return (
      <PaperPage ticker={false} masthead="md">
        <p role="status" className="py-16 text-center font-display text-lg font-medium">
          Verifying press credentials...
        </p>
      </PaperPage>
    );
  }

  const avatarId = validAvatar(profile.avatar_id);
  const avatarInfo = ALL_AVATARS.find((a) => a.id === avatarId)!;
  const total = profile.total_score ?? 0;
  const rank = calculateRank(total);
  const editionsDone = profile.completed_editions?.length ?? 0;
  const duelWins = profile.duel_wins ?? 0;

  return (
    <PaperPage ticker={false} masthead="md">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* Press ID card */}
        <section aria-label="Press ID" className="mx-auto w-full max-w-md">
          <div className="border-4 border-stroke bg-card p-2">
            <div className="border-2 border-stroke bg-row">
              <div className="bg-panel px-4 py-3 text-center">
                <p className="font-masthead text-3xl leading-tight sm:text-4xl">
                  The Boolean Bulletin
                </p>
                <p className="font-serif text-xs tracking-[0.2em]">
                  The Watchdog Desk • Metro Malinam
                </p>
              </div>

              <div className="flex gap-4 px-5 pb-6 pt-5">
                <div className="min-w-0 flex-1">
                  <div className="relative border-2 border-ink bg-card">
                    <Image
                      src={`/avatars/${avatarId}.webp`}
                      alt={avatarInfo.label}
                      width={512}
                      height={512}
                      priority
                      className="aspect-square w-full object-cover"
                    />
                  </div>
                  <button
                    onClick={openEditor}
                    className="mt-2 inline-flex items-center gap-1.5 border-2 border-stroke bg-row px-3 py-1.5 font-display text-sm font-medium uppercase tracking-wide hover:border-ink"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                  </button>

                  <dl className="mt-4 space-y-3">
                    {[
                      ['Name', profile.full_name || profile.username],
                      ['Username', `@${profile.username}`],
                      ['Rank', rank],
                    ].map(([label, val]) => (
                      <div key={label} className="border-b-2 border-ink pb-1">
                        <dt className="font-display text-xs font-medium uppercase tracking-widest text-stroke">
                          {label}
                        </dt>
                        <dd className="truncate font-serif text-base font-semibold">{val}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <p
                  aria-hidden
                  className="select-none self-stretch font-display text-7xl font-bold leading-none tracking-wide sm:text-8xl"
                  style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                >
                  PRESS
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Achievements */}
        <section aria-label="Achievements">
          <h2 className="font-display text-3xl font-bold uppercase tracking-wide">Achievements</h2>
          <ul className="mt-4 space-y-4">
            <Achievement
              icon={Award}
              title="Point Master"
              value={total}
              goal={POINT_GOAL}
              hint={`Earn ${POINT_GOAL} points`}
            />
            <Achievement
              icon={Newspaper}
              title="Edition Explorer"
              value={editionsDone}
              goal={TOTAL_EDITIONS}
              hint={`Complete ${TOTAL_EDITIONS} editions`}
            />
            <Achievement
              icon={BookOpen}
              title="Wordsmith"
              value={wordsUnlocked}
              goal={TOTAL_WORDS}
              hint={`Unlock ${TOTAL_WORDS} words`}
            />
            <Achievement
              icon={Swords}
              title="Duel Champion"
              value={duelWins}
              goal={DUEL_GOAL}
              hint={`Win ${DUEL_GOAL} duels`}
            />
          </ul>
        </section>
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose your portrait"
        >
          <div className="w-full max-w-lg border-2 border-ink bg-paper p-6">
            <h2 className="font-display text-2xl font-bold uppercase">Choose your portrait</h2>
            <p className="mt-1 font-display text-base font-medium">
              Tap a portrait, then save.
            </p>

            <ul className="mt-4 grid grid-cols-3 gap-3">
              {ALL_AVATARS.map((a) => {
                const selected = pick === a.id;
                return (
                  <li key={a.id}>
                    <button
                      onClick={() => setPick(a.id)}
                      aria-pressed={selected}
                      aria-label={a.label}
                      className={`block w-full border-4 p-0.5 ${
                        selected ? 'border-brand-red' : 'border-stroke hover:border-ink'
                      }`}
                    >
                      <Image
                        src={`/avatars/${a.id}.webp`}
                        alt={a.label}
                        width={256}
                        height={256}
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>

            {saveError && (
              <p
                role="alert"
                className="mt-3 border-2 border-brand-red px-3 py-2 font-display text-base font-medium text-brand-red"
              >
                {saveError}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button
                disabled={saving}
                onClick={saveAvatar}
                className={btn('danger', 'flex-1 font-display font-medium')}
              >
                {saving ? 'Saving...' : 'Save portrait'}
              </button>
              <button
                onClick={() => setEditing(false)}
                className={btn('outline', 'font-display font-medium')}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </PaperPage>
  );
}
