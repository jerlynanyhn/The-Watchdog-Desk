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
      <p className="font-display text-sm font-medium uppercase text-brand-red">
        {category} • {editionNumber}
      </p>
      <h1 className="mt-1 font-serif text-2xl font-semibold leading-snug">{headline}</h1>
      <p className="mt-3 font-display text-base font-medium uppercase tracking-wide">3 paragraphs • 120 seconds</p>
      {duelTarget ? (
        <p className="mt-2 font-display text-sm uppercase tracking-wide text-brand-red">
          Duel vs @{duelRival || 'rival'} • Target {duelTarget} pts
        </p>
      ) : null}
      <style>{`
        @keyframes cd-pop{from{opacity:0;transform:scale(1.35)}to{opacity:1;transform:none}}
        .cd-pop{animation:cd-pop .35s ease-out both}
        @media (prefers-reduced-motion:reduce){.cd-pop{animation:none}}
      `}</style>
      <p key={count} role="timer" aria-live="assertive" className="cd-pop my-6 font-display text-8xl font-bold leading-none">
        {count}
      </p>
      <Link href="/newsroom" className="font-display text-sm font-medium uppercase tracking-wide underline">
        ← Back to Newsroom
      </Link>
    </div>
  );
}