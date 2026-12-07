import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { admin } from '@/lib/supabaseAdmin';
import { QUESTIONS } from '@/lib/recoveryQuestions';

// "St. Mary's" and "stmarys" count as the same answer; Ñ becomes n
export function normalizeAnswer(a: string) {
  return a.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
}

export function hashAnswer(answer: string) {
  const salt = randomBytes(16);
  const hash = scryptSync(normalizeAnswer(answer), salt, 32);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export function verifyAnswer(answer: string, stored: string) {
  const [saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(normalizeAnswer(answer), Buffer.from(saltHex, 'hex'), 32);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Same fake question every time for an unknown name, so nobody can test which accounts exist
export function fallbackQuestionId(identifier: string) {
  let n = 0;
  for (const c of identifier.toLowerCase()) n += c.charCodeAt(0);
  return QUESTIONS[n % QUESTIONS.length].id;
}

export async function findUserId(identifier: string): Promise<string | null> {
  const id = identifier.trim().toLowerCase();
  if (!id || id.length > 100) return null;
  const col = (id.includes('@') ? 'email' : 'username') as 'email' | 'username';
  const escaped = id.replace(/[\\%_]/g, (c) => '\\' + c);
  const { data } = await admin()
    .from('profiles')
    .select('id, username, email')
    .ilike(col, escaped)
    .limit(5);
  return data?.find((r) => (r[col] ?? '').toLowerCase() === id)?.id ?? null;
}