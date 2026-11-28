import Link from 'next/link';

export function Countdown({
  category,
  editionNumber,
  headline,
  count,
  duelRival,
  duelTarget,
}: {
  category: string;
  editionNumber: string;
  headline: string;
  count: number;
  duelRival?: string;
  duelTarget?: number;
}) {
  return (
    <div className="mx-auto max-w-lg border-2 border-stroke bg-card p-8 text-center">
      <p className="font-display text-sm uppercase text-brand-red">
        {category} • {editionNumber}
      </p>
      <h1 className="mt-1 font-serif text-2xl font-medium leading-snug">{headline}</h1>
      <p className="mt-3 font-display text-sm uppercase tracking-wide">3 paragraphs • 120 seconds</p>
      {duelTarget ? (
        <p className="mt-2 font-display text-sm uppercase tracking-wide text-brand-red">
          Duel vs @{duelRival || 'rival'} • Target {duelTarget} pts
        </p>
      ) : null}
      <p role="timer" aria-live="assertive" className="my-6 font-display text-8xl font-bold leading-none">
        {count}
      </p>
      <Link href="/newsroom" className="font-mono text-xs uppercase underline">
        ← Back to Newsroom
      </Link>
    </div>
  );
}