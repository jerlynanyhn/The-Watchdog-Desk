'use client';

import { QUESTIONS } from '@/lib/recoveryQuestions';

const field =
  'w-full border-b-2 border-ink bg-transparent py-2 font-serif text-base outline-none focus-visible:border-brand-red';
const label = 'block font-display text-sm uppercase tracking-wide';

export function RecoveryFields({
  questionId,
  answer,
  onChange,
}: {
  questionId: string;
  answer: string;
  onChange: (v: { questionId: string; answer: string }) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="font-display text-sm uppercase tracking-wide">Account recovery</legend>
      <div>
        <label htmlFor="rq" className={label}>
          Recovery question
        </label>
        <select
          id="rq"
          value={questionId}
          onChange={(e) => onChange({ questionId: e.target.value, answer })}
          className={`${field} bg-row`}
        >
          <option value="">Choose a question...</option>
          {QUESTIONS.map((q) => (
            <option key={q.id} value={q.id}>
              {q.text}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="ra" className={label}>
          Your answer
        </label>
        <input
          id="ra"
          value={answer}
          autoComplete="off"
          onChange={(e) => onChange({ questionId, answer: e.target.value })}
          className={field}
        />
      </div>
      <p className="font-serif text-xs">
        We can&rsquo;t email you a reset link, so remember this answer. Capitals, spaces and
        punctuation don&rsquo;t matter.
      </p>
    </fieldset>
  );
}