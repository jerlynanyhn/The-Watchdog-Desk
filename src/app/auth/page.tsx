'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { signInWithIdentifier } from '@/lib/auth';
import { saveRecovery } from '@/lib/recoveryClient';
import { ForgotPassword } from '@/components/ForgotPassword';
import { PaperPage } from '@/components/PaperPage';

type AuthMode = 'login' | 'register';

const INPUT =
  'w-full min-h-12 border-2 border-ink bg-row px-4 py-2.5 font-serif text-base text-ink placeholder:text-ink/45 focus:bg-white';
const LABEL =
  'mb-1.5 block font-serif text-sm font-semibold text-ink';
const TAB =
  'min-h-12 flex-1 border-2 border-ink px-3 py-2 font-display text-base font-bold uppercase tracking-wider transition-colors sm:text-lg';
const SUBMIT =
  'w-full min-h-14 border-2 border-ink px-4 py-3 font-display text-lg font-bold uppercase tracking-wider text-paper sm:text-xl shadow-[5px_5px_0_#101311] transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60';

function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete: string;
  hint?: string;
}) {
  const [show, setShow] = useState<boolean>(false);
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          required
          value={value}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={72}
          autoComplete={autoComplete}
          className={`${INPUT} pr-12`}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink"
        >
          {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
      {hint && <p className="mt-1.5 font-serif text-sm text-ink/70">{hint}</p>}
    </div>
  );
}

const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

const RECOVERY_QUESTIONS = [
  { id: 'pet', label: 'What was the name of your first pet?' },
  { id: 'school', label: 'What elementary school did you attend?' },
  { id: 'city', label: 'In what city were you born?' },
  { id: 'street', label: 'What street did you grow up on?' },
  { id: 'hero', label: 'Who was your childhood hero?' },
];

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>('login');

  // Login state (accepts Email OR Username)
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  // Registration state
  const [fullName, setFullName] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [recoveryQuestionId, setRecoveryQuestionId] = useState<string>('');
  const [recoveryAnswer, setRecoveryAnswer] = useState<string>('');
  const [showForgot, setShowForgot] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    const normalizedIdentifier = identifier.trim().toLowerCase();
    const result = await signInWithIdentifier(normalizedIdentifier.replace(/^@/, ''), password);

    if (!result.ok) {
      setErrorMsg(result.error);
      setLoading(false);
      return;
    }

    router.push('/newsroom');
  }

  async function handleRegister(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setErrorMsg('');

    const trimmedFullName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
    const cleanEmail = email.trim().toLowerCase();

    if (trimmedFullName.length < 2) {
      setErrorMsg('Please enter your byline full name (at least 2 characters).');
      return;
    }

    if (!USERNAME_PATTERN.test(cleanUsername)) {
      setErrorMsg('Username must be 3–20 lowercase letters, numbers, or underscores only.');
      return;
    }

    if (password.length < 8 || password.length > 72) {
      setErrorMsg('Game password must be 8 to 72 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter carefully.');
      return;
    }

    if (!recoveryQuestionId || !recoveryAnswer.trim()) {
      setErrorMsg('Please choose a recovery question and enter your answer.');
      return;
    }

    setLoading(true);

    // Check username availability before creating auth user
    const { data: available, error: checkError } = await supabase.rpc('username_available', {
      u: cleanUsername,
    });

    if (checkError) {
      setErrorMsg(`Database error: ${checkError.message}`);
      setLoading(false);
      return;
    }

    if (!available) {
      setErrorMsg('Username already taken.');
      setLoading(false);
      return;
    }

    const { error: signUpError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: trimmedFullName,
          username: cleanUsername,
          avatar_id: 'M1',
        },
      },
    });

    if (signUpError) {
      setErrorMsg(signUpError.message);
      setLoading(false);
      return;
    }

    const saved = await saveRecovery(recoveryQuestionId, recoveryAnswer);
    if (!saved.ok) {
        // Account exists and is signed in; recovery can be set again later from the profile page.
      console.error('Could not save recovery question:', saved.error);
    }

    router.push('/newsroom');
  }

  const isLogin = mode === 'login';

  function switchMode(next: AuthMode): void {
    setMode(next);
    setErrorMsg('');
    setShowForgot(false);
  }

  return (
    <PaperPage nav={false} topRight={<span />}>
      <div className="mx-auto w-full max-w-xl border-2 border-stroke bg-card p-5 sm:p-8">
        {/* Mode tabs */}
        <div className="flex gap-3" role="group" aria-label="Choose sign in or sign up">
          <button
            type="button"
            aria-pressed={isLogin}
            onClick={() => switchMode('login')}
            className={`${TAB} ${isLogin ? 'bg-ink text-paper' : 'bg-row text-ink hover:bg-card'}`}
          >
            Returning Editor
          </button>
          <button
            type="button"
            aria-pressed={!isLogin}
            onClick={() => switchMode('register')}
            className={`${TAB} ${!isLogin ? 'bg-ink text-paper' : 'bg-row text-ink hover:bg-card'}`}
          >
            New Press ID
          </button>
        </div>

        {!(isLogin && showForgot) && (
          <>
            <h1 className="mt-7 whitespace-nowrap text-center font-display text-[clamp(1.05rem,4.6vw,1.875rem)] font-bold uppercase tracking-wide">
              {isLogin ? 'Welcome back to the copy desk' : 'Apply for your press ID'}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-center font-serif text-base leading-relaxed text-ink/80">
              {isLogin
                ? 'Sign in to pick up your edition and beat the print deadline.'
                : 'Create your press ID to get started.'}
            </p>
          </>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2 border-2 border-ink bg-brand-red p-3 font-serif text-sm text-paper"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{errorMsg}</span>
          </div>
        )}

        {isLogin && showForgot ? (
          <div className="mt-7">
            <ForgotPassword onBack={() => setShowForgot(false)} />
          </div>
        ) : isLogin ? (
          <form onSubmit={handleLogin} className="mt-5 space-y-5">
            <div>
              <label htmlFor="login-identifier" className={LABEL}>
                Email or username
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setIdentifier(e.target.value)}
                placeholder="Enter your email or username"
                className={INPUT}
              />
            </div>

            <div>
              <PasswordInput
                id="login-password"
                label="Password"
                value={password}
                onChange={setPassword}
                placeholder="Enter your password"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowForgot(true);
                }}
                className="ml-auto mt-2 block font-serif text-sm font-semibold text-brand-red underline underline-offset-2"
              >
                Forgot password?
              </button>
            </div>

            <button type="submit" disabled={loading} className={`${SUBMIT} bg-brand-green`}>
              {loading ? 'Verifying...' : 'Enter newsroom'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="mt-5 space-y-5">
            <div>
              <label htmlFor="reg-fullname" className={LABEL}>
                Full name
              </label>
              <input
                id="reg-fullname"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setFullName(e.target.value)}
                placeholder="Your full name"
                className={INPUT}
              />
            </div>

            <div>
              <label htmlFor="reg-username" className={LABEL}>
                Username
              </label>
              <input
                id="reg-username"
                type="text"
                required
                autoComplete="off"
                autoCapitalize="none"
                maxLength={20}
                value={username}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setUsername(e.target.value.toLowerCase())
                }
                placeholder="Choose a username"
                className={INPUT}
              />
              <p className="mt-1.5 font-serif text-sm text-ink/70">
                3–20 letters, numbers or underscores.
              </p>
            </div>

            <div>
              <label htmlFor="reg-email" className={LABEL}>
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={INPUT}
              />
              <p className="mt-1.5 font-serif text-sm text-ink/70">
                Used as your login. No verification email is sent.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <PasswordInput
                id="reg-password"
                label="Game password"
                value={password}
                onChange={setPassword}
                placeholder="8–72 characters"
                autoComplete="new-password"
              />
              <PasswordInput
                id="reg-confirm-password"
                label="Confirm game password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Re-type password"
                autoComplete="new-password"
              />
            </div>

            <fieldset className="border-2 border-ink bg-row p-4">
              <legend className="sr-only">Account recovery question</legend>
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="font-serif text-sm font-semibold text-ink">
                  Account recovery question
                </span>
                <span className="shrink-0 border-2 border-ink bg-brand-red px-2 py-0.5 font-mono text-[10px] uppercase text-paper">
                  Required
                </span>
              </div>

              <div className="space-y-3">
                <select
                  id="recovery-question"
                  aria-label="Recovery question"
                  required
                  value={recoveryQuestionId}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                    setRecoveryQuestionId(e.target.value)
                  }
                  className={INPUT}
                >
                  <option value="" disabled>
                    Choose a recovery question
                  </option>
                  {RECOVERY_QUESTIONS.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.label}
                    </option>
                  ))}
                </select>

                <input
                  id="recovery-answer"
                  aria-label="Recovery answer"
                  type="text"
                  required
                  autoComplete="off"
                  value={recoveryAnswer}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setRecoveryAnswer(e.target.value)
                  }
                  placeholder="Your answer"
                  className={INPUT}
                />
              </div>
              <p className="mt-3 font-serif text-sm leading-snug text-ink/80">
                Password reset by email is not available. Remember this answer, because it is the
                only way to recover your account.
              </p>
            </fieldset>

            <button type="submit" disabled={loading} className={`${SUBMIT} bg-brand-red`}>
              {loading ? 'Printing press pass...' : 'Create press ID'}
            </button>
          </form>
        )}
      </div>
    </PaperPage>
  );
}
