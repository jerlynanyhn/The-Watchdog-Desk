'use client';

import { useState, type FormEvent } from 'react';
import { btn } from '@/lib/ui';

const field =
  'w-full border-b-2 border-ink bg-transparent py-2 font-serif text-base outline-none focus-visible:border-brand-red';
const label = 'block font-display text-sm uppercase tracking-wide';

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
    <div className="space-y-4">
      <h2 className="font-display text-2xl font-bold uppercase">Recover your press pass</h2>

      {step === 'who' && (
        <form onSubmit={findQuestion} className="space-y-4">
          <div>
            <label htmlFor="fp-id" className={label}>
              Email or username
            </label>
            <input id="fp-id" value={identifier} onChange={(e) => setIdentifier(e.target.value)} className={field} />
          </div>
          <button disabled={busy || !identifier.trim()} className={btn('danger', 'w-full')}>
            {busy ? 'Checking...' : 'Continue'}
          </button>
        </form>
      )}

      {step === 'answer' && (
        <form onSubmit={reset} className="space-y-4">
          <p className="font-serif text-base">{question}</p>
          <div>
            <label htmlFor="fp-a" className={label}>
              Your answer
            </label>
            <input id="fp-a" value={answer} autoComplete="off" onChange={(e) => setAnswer(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="fp-p" className={label}>
              New password (min. 8)
            </label>
            <input id="fp-p" type="password" value={pw} onChange={(e) => setPw(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="fp-p2" className={label}>
              Confirm new password
            </label>
            <input id="fp-p2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={field} />
          </div>
          <button disabled={busy || !answer.trim()} className={btn('danger', 'w-full')}>
            {busy ? 'Saving...' : 'Set new password'}
          </button>
        </form>
      )}

      {step === 'done' && (
        <p role="status" className="font-serif text-base">
          Password changed. You can sign in with your new password now.
        </p>
      )}

      {error && (
        <p role="alert" className="border-2 border-brand-red bg-row px-3 py-2 font-serif text-sm text-brand-red">
          {error}
        </p>
      )}

      <button type="button" onClick={onBack} className={btn('outline')}>
        Back to sign in
      </button>
    </div>
  );
}