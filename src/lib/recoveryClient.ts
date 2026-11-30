import { supabase } from '@/lib/supabase';

// Call right after a successful signUp (and from the profile page to change it)
export async function saveRecovery(questionId: string, answer: string) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { ok: false, error: 'Not signed in.' };

  const res = await fetch('/api/recovery/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ questionId, answer }),
  });
  const body = await res.json().catch(() => ({}));
  return res.ok ? { ok: true } : { ok: false, error: body.error ?? 'Could not save.' };
}