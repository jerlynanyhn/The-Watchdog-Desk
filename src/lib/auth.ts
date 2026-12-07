import { supabase } from '@/lib/supabase';

const GENERIC_ERROR = 'Wrong username/email or password.';

// Accepts an email OR a username. Same error for every failure,
// so nobody can tell which usernames exist.
export async function signInWithIdentifier(identifier: string, password: string) {
  let email = identifier.trim();
  if (!email || !password) return { ok: false as const, error: GENERIC_ERROR };

  if (!email.includes('@')) {
    const { data } = await supabase.rpc('email_for_username', { u: email });
    if (!data) return { ok: false as const, error: GENERIC_ERROR };
    email = data as string;
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false as const, error: GENERIC_ERROR };
  return { ok: true as const };
}