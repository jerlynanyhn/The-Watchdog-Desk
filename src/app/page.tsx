import Link from 'next/link';
import { PaperPage } from '@/components/PaperPage';
import { SeniorEditor, type EditorName } from '@/components/SeniorEditor';
import { btn } from '@/lib/ui';

const STEPS = [
  { n: '01', title: 'Tap the word', text: 'Read the opening paragraph and tap the vocabulary word that fits each blank.' },
  { n: '02', title: 'Proofread', text: 'Spot the misspelled words in the draft and pick the right spelling.' },
  { n: '03', title: 'Type it in', text: 'Type the missing word to complete the story before the 120-second deadline expires.' },
];

const EDITORS: { name: EditorName; label: string }[] = [
  { name: 'bald', label: 'Editorial desk' },
  { name: 'glasses', label: 'Feature desk' },
  { name: 'woman', label: 'Entertainment desk' },
];

export default function Landing() {
  return (
    <PaperPage nav={false} topRight={<span />}>
      <p className="bg-ink py-2 text-center font-display text-sm font-medium uppercase tracking-[0.25em] text-paper">
        Now hiring • Copy editors • Apply inside
      </p>

      {/* Hero: the headline block and the picture share the same height */}
      <section className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-stretch">
        <div className="flex flex-col justify-between gap-5">
          {/* Both headline lines are sized to the same width, and the deadline line sits under them with rules the same width */}
          <div className="w-fit max-w-full">
            <h1 className="font-display font-bold uppercase leading-[0.95]">
              <span className="block text-[3.9rem] tracking-[0.02em] sm:text-[4.6rem]">Fix the words.</span>
              <span className="block text-[3.3rem] text-brand-red sm:text-[3.9rem]">Catch the errors.</span>
            </h1>
            <p className="mt-3 block w-full border-y-2 border-ink py-1.5 text-center font-display text-xl font-medium uppercase tracking-wide sm:text-2xl">
              Beat the 120-second print deadline
            </p>
            {/* w-0 + min-w-full: matches the headline width without making it wider */}
            <p className="mt-4 w-0 min-w-full font-serif text-xl leading-relaxed">
              The Bulletin&rsquo;s copy desk has an opening. Fix the words, fix the spelling and clear
              the page before the presses roll.
            </p>
          </div>

          <div>
            <Link href="/auth" className={btn('primary', '!px-8 !text-lg')}>
              Enter press desk
            </Link>
          </div>
        </div>

        {/* Picture fills its box. The empty wall on the left of the artwork is cropped out. */}
        <div className="relative min-h-[300px] overflow-hidden border-2 border-stroke lg:min-h-[380px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero.svg"
            alt="A copy editor proofreading under deadline in a vintage newsroom"
            className="absolute inset-0 h-full w-full object-cover object-right"
          />
        </div>
      </section>

      <section className="mt-8 border-t border-ink pt-4">
        <h2 className="font-display text-2xl font-bold uppercase tracking-wide">How a shift works</h2>
        <ol className="mt-3 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="border-2 border-stroke bg-panel p-4">
              <p className="border-b border-ink pb-1 font-display text-sm font-medium uppercase tracking-widest">
                Paragraph {s.n}
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold uppercase">{s.title}</h3>
              <p className="mt-1 font-serif text-base leading-relaxed">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Editors: small squares, picture fills the whole tile */}
      <section className="mt-8 border-t border-ink pt-4">
        <h2 className="font-display text-2xl font-bold uppercase tracking-wide">
          Meet your senior desk editors
        </h2>
        <ul className="mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-6">
          {EDITORS.map((e) => (
            <li key={e.name} className="w-full max-w-[220px] border-2 border-stroke bg-panel p-2">
              <div className="aspect-[4/5] overflow-hidden border-2 border-stroke bg-row">
                <SeniorEditor
                  editor={e.name}
                  mood="neutral"
                  className="h-full w-full !border-0 object-cover object-top"
                />
              </div>
              <p className="mt-2 bg-ink py-1.5 text-center font-display text-base font-medium uppercase tracking-wider text-paper">
                {e.label}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </PaperPage>
  );
}
