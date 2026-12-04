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
      <p className="bg-ink py-2 text-center font-display text-sm uppercase tracking-[0.25em] text-paper">
        Now hiring • Copy editors • Apply inside
      </p>

      <section className="mt-8 grid items-center gap-8 lg:grid-cols-2">
        <div>
          <h1 className="font-display text-5xl font-bold uppercase leading-none sm:text-6xl">
            Fix the words.
            <span className="block text-brand-red">Catch the errors.</span>
          </h1>
          <p className="mt-4 inline-block border-y-2 border-ink py-1 font-display text-xl uppercase">
            Beat the 120-second print deadline
          </p>
          <p className="mt-3 max-w-md font-serif text-base leading-relaxed">
            The Bulletin&rsquo;s copy desk has an opening. Fix the words, fix the spelling and clear
            the page before the presses roll.
          </p>
          <Link href="/auth" className={btn('primary', 'mt-5')}>
            Enter press desk
          </Link>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero.svg"
          alt="A copy editor proofreading under deadline in a vintage newsroom"
          className="h-auto w-full border-2 border-stroke"
        />
      </section>

      <section className="mt-10 border-t border-ink pt-4">
        <h2 className="font-display text-2xl uppercase">How a shift works</h2>
        <ol className="mt-3 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="border-2 border-stroke bg-panel p-4">
              <p className="border-b border-ink pb-1 font-mono text-xs uppercase">Paragraph {s.n}</p>
              <h3 className="mt-2 font-display text-2xl font-bold uppercase">{s.title}</h3>
              <p className="mt-1 font-serif text-sm leading-relaxed">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10 border-t border-ink pt-4">
        <h2 className="font-display text-2xl uppercase">Meet your senior desk editors</h2>
        <ul className="mt-3 grid gap-4 md:grid-cols-3">
          {EDITORS.map((e) => (
            <li key={e.name} className="flex flex-col items-center border-2 border-stroke bg-panel p-3">
              <SeniorEditor editor={e.name} mood="neutral" className="h-64 w-full object-contain object-top" />
              <p className="mt-2 font-display text-lg uppercase">{e.label}</p>
            </li>
          ))}
        </ul>
      </section>
    </PaperPage>
  );
}