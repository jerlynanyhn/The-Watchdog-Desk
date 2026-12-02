'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Newspaper, ShieldAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { signInWithIdentifier } from '@/lib/auth';
import { saveRecovery } from '@/lib/recoveryClient';
import { ForgotPassword } from '@/components/ForgotPassword';

type AuthMode = 'login' | 'register';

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

  return (
    <main className="min-h-screen bg-[#191410] text-[#101311] p-4 md:p-8 flex items-center justify-center">
      <div className="max-w-lg w-full bg-[#F2EDE1] border-4 border-[#101311] shadow-[10px_10px_0px_#101311]">
        {/* Mode Toggle Tabs & Contextual Prompt */}
        <div className="px-6 pt-6">
          <div className="grid grid-cols-2 border-2 border-[#101311] shadow-[4px_4px_0px_#101311] font-mono text-xs font-bold uppercase">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`py-3 px-2 flex items-center justify-center text-center border-r-2 border-[#101311] transition-colors ${
                mode === 'login' ? 'bg-[#101311] text-[#F2EDE1]' : 'bg-white hover:bg-[#EAE2D0]'
              }`}
            >
              Press Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`py-3 px-2 flex items-center justify-center text-center transition-colors ${
                mode === 'register' ? 'bg-[#101311] text-[#F2EDE1]' : 'bg-white hover:bg-[#EAE2D0]'
              }`}
            >
              Issue New Press ID
            </button>
          </div>

          <div className="mt-5 pb-4 border-b-2 border-[#101311]">
            {mode === 'login' ? (
              <>
                <h2 className="font-serif text-2xl md:text-[26px] font-black uppercase leading-tight tracking-tight">
                  WELCOME BACK TO THE COPY DESK
                </h2>
                <p className="font-mono text-[11px] uppercase tracking-wide text-[#2C251E] mt-1.5 leading-relaxed">
                  SIGN IN TO PICK UP YOUR EDITION AND BEAT THE PRINT DEADLINE
                </p>
              </>
            ) : (
              <>
                <h2 className="font-serif text-2xl md:text-[26px] font-black uppercase leading-tight tracking-tight">
                  APPLY FOR YOUR PRESS ID
                </h2>
                <p className="font-mono text-[11px] uppercase tracking-wide text-[#2C251E] mt-1.5 leading-relaxed">
                  THE BOOLEAN BULLETIN HAS AN OPENING ON THE COPY DESK. ENTER YOUR DETAILS BELOW TO
                  CLAIM YOUR PRESS PASS AND START YOUR SHIFT.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="p-6">
          {errorMsg && (
            <div className="mb-4 p-3 bg-[#932A13] text-white text-xs font-mono flex items-start gap-2 border-2 border-[#101311]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'login' && showForgot ? (
            <ForgotPassword onBack={() => setShowForgot(false)} />
          ) : mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block font-mono text-xs font-bold uppercase mb-1"
                >
                  Email or Username
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setIdentifier(e.target.value)}
                  placeholder="Enter your email or @username"
                  className="w-full p-2.5 bg-white border-2 border-[#101311] text-sm font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block font-mono text-xs font-bold uppercase mb-1"
                >
                  Game Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                  placeholder="Enter your game password"
                  className="w-full p-2.5 bg-white border-2 border-[#101311] text-sm font-mono"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowForgot(true);
                }}
                className="block ml-auto text-xs font-mono underline text-[#932A13]"
              >
                Forgot password?
              </button>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#1E4D3B] hover:bg-[#101311] text-[#F2EDE1] font-bold uppercase text-xs border-2 border-[#101311] shadow-[4px_4px_0px_#101311] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Newspaper className="w-4 h-4" />
                {loading ? 'Verifying Credentials...' : 'Enter Newsroom →'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="block font-mono text-xs font-bold uppercase mb-1"
                  >
                     Full Name
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full p-2 bg-white border-2 border-[#101311] text-xs font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-username"
                    className="block font-mono text-xs font-bold uppercase mb-1"
                  >
                    Username (@handle)
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e: ChangeEvent<HTMLInputElement>) =>
                      setUsername(e.target.value.toLowerCase())
                    }
                    placeholder="E.g. @editor"
                    className="w-full p-2 bg-white border-2 border-[#101311] text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block font-mono text-xs font-bold uppercase mb-1"
                >
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                  placeholder="editor123@example.com"
                  className="w-full p-2 bg-white border-2 border-[#101311] text-xs font-mono"
                />
                <p className="text-[10px] font-mono text-[#2C251E] mt-1">
                  Used as your login ID (no verification email will be sent).
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block font-mono text-xs font-bold uppercase mb-1"
                  >
                    Create Game Password
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                    placeholder="8–72 characters"
                    className="w-full p-2 bg-white border-2 border-[#101311] text-xs font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block font-mono text-xs font-bold uppercase mb-1"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="reg-confirm-password"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e: ChangeEvent<HTMLInputElement>) =>
                      setConfirmPassword(e.target.value)
                    }
                    placeholder="Re-type password"
                    className="w-full p-2 bg-white border-2 border-[#101311] text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="bg-[#EAE2D0] border-2 border-[#101311] shadow-[4px_4px_0px_#101311] p-3.5">
                  {/* Top Header with Boxed REQUIRED on top-right */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-xs font-bold uppercase text-[#101311]">
                      Account Recovery Question
                    </span>
                    <span className="px-2 py-0.5 bg-[#932A13] text-white font-mono text-[10px] font-bold uppercase border-2 border-[#101311] shrink-0">
                      Required
                    </span>
                  </div>

                  <div className="space-y-4">
                    {/* Boxed Dropdown */}
                    <div className="border-2 border-[#101311] bg-white shadow-[2px_2px_0px_#101311]">
                      <select
                        id="recovery-question"
                        aria-label="Select a security question"
                        required
                        value={recoveryQuestionId}
                        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                          setRecoveryQuestionId(e.target.value)
                        }
                        className="w-full p-2 bg-transparent text-xs font-mono focus:outline-none"
                      >
                        <option value="" disabled>
                          Select a security question
                        </option>
                        {RECOVERY_QUESTIONS.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Boxed Input */}
                    <div className="border-2 border-[#101311] bg-white shadow-[2px_2px_0px_#101311]">
                      <input
                        id="recovery-answer"
                        aria-label="Recovery answer"
                        type="text"
                        required
                        value={recoveryAnswer}
                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                          setRecoveryAnswer(e.target.value)
                        }
                        placeholder="Recovery answer"
                        className="w-full p-2 bg-transparent text-xs font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-[10px] font-mono text-[#2C251E] mt-1.5 leading-snug">
                  Password reset via email is unavailable. Please remember your security answer for account recovery.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#932A13] hover:bg-[#101311] text-white font-bold uppercase text-xs border-2 border-[#101311] shadow-[4px_4px_0px_#101311] disabled:opacity-60"
              >
                {loading ? 'Printing Press Pass...' : 'Issue Press ID & Start →'}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
