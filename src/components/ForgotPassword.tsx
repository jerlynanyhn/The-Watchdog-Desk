'use client';

import { useState, type FormEvent } from 'react';

// Same look as the sign in / sign up form on /auth
const INPUT =
  'w-full min-h-12 border-2 border-ink bg-row px-4 py-2.5 font-serif text-base text-ink placeholder:text-ink/45 focus:bg-white';
const LABEL = 'mb-1.5 block font-serif text-sm font-semibold text-ink';
const SUBMIT =
  'w-full min-h-14 border-2 border-ink bg-brand-red px-4 py-3 font-display text-lg font-bold uppercase tracking-wider text-paper shadow-[5px_5px_0_#101311] transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 sm:text-xl';

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [step, setStep] = useState<'who' | 'answer' | 'done'>('who');
  const [identifier, setIdentifier] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function findQuestion(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!identifier.trim()) return setError('Enter your email or username.');
    setBusy(true);
    const { ok, data } = await post('/api/recovery/question', { identifier });
    setBusy(false);
    if (!ok) return setError(data.error ?? 'Something went wrong.');
    setQuestion(data.question);
    setStep('answer');
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!answer.trim()) return setError('Enter your answer.');
    if (pw.length < 8) return setError('New password must be at least 8 characters.');
    if (pw !== pw2) return setError('Passwords do not match.');
    setBusy(true);
    const { ok, data } = await post('/api/recovery/reset', {
      identifier,
      answer,
      newPassword: pw,
    });
    setBusy(false);
    if (!ok) return setError(data.error ?? 'Something went wrong.');
    setStep('done');
  }

  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="font-display text-[clamp(1.05rem,4.6vw,1.875rem)] font-bold uppercase tracking-wide">
          Recover your press pass
        </h2>
        <p className="mx-auto mt-2 max-w-md font-serif text-base leading-relaxed text-ink/80">
          {step === 'who' && 'Enter your email or username to find your security question.'}
          {step === 'answer' && 'Answer your security question, then choose a new password.'}
          {step === 'done' && 'All set.'}
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="border-2 border-ink bg-brand-red px-3 py-2 font-serif text-sm text-paper"
        >
          {error}
        </p>
      )}

      {step === 'who' && (
        <form onSubmit={findQuestion} className="space-y-5">
          <div>
            <label htmlFor="fp-id" className={LABEL}>
              Email or username
            </label>
            <input
              id="fp-id"
              value={identifier}
              autoComplete="username"
              placeholder="Enter your email or username"
              onChange={(e) => setIdentifier(e.target.value)}
              className={INPUT}
            />
          </div>
          <button disabled={busy} className={SUBMIT}>
            {busy ? 'Checking...' : 'Continue'}
          </button>
        </form>
      )}

      {step === 'answer' && (
        <form onSubmit={reset} className="space-y-5">
          <div className="border-2 border-ink bg-row p-4">
            <p className="font-serif text-sm font-semibold text-ink/70">Your security question</p>
            <p className="mt-1 font-serif text-base text-ink">{question}</p>
          </div>
          <div>
            <label htmlFor="fp-a" className={LABEL}>
              Your answer
            </label>
            <input
              id="fp-a"
              value={answer}
              autoComplete="off"
              placeholder="Your answer"
              onChange={(e) => setAnswer(e.target.value)}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="fp-p" className={LABEL}>
              New password
            </label>
            <input
              id="fp-p"
              type="password"
              value={pw}
              maxLength={72}
              autoComplete="new-password"
              placeholder="8–72 characters"
              onChange={(e) => setPw(e.target.value)}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="fp-p2" className={LABEL}>
              Confirm new password
            </label>
            <input
              id="fp-p2"
              type="password"
              value={pw2}
              maxLength={72}
              autoComplete="new-password"
              placeholder="Re-type password"
              onChange={(e) => setPw2(e.target.value)}
              className={INPUT}
            />
          </div>
          <button disabled={busy} className={SUBMIT}>
            {busy ? 'Saving...' : 'Set new password'}
          </button>
        </form>
      )}

      {step === 'done' && (
        <p
          role="status"
          className="border-2 border-ink bg-row p-4 text-center font-serif text-base text-ink"
        >
          Password changed. You can sign in with your new password now.
        </p>
      )}

      <button
        type="button"
        onClick={onBack}
        className="mx-auto block font-serif text-sm font-semibold text-brand-red underline underline-offset-2"
      >
        ← Back to sign in
      </button>
    </div>
  );
}
