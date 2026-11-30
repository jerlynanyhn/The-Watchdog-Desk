import { NextResponse } from 'next/server';
import { admin } from '@/lib/supabaseAdmin';
import { findUserId, verifyAnswer } from '@/lib/recoveryServer';

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const FAIL = {
  error: 'That answer did not match, or recovery is locked for a while. Try again later.',
};

export async function POST(req: Request) {
  const { identifier, answer, newPassword } = (await req.json().catch(() => ({}))) as {
    identifier?: string;
    answer?: string;
    newPassword?: string;
  };

  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return NextResponse.json({ error: 'New password must be at least 8 characters.' }, { status: 400 });
  }
  if (typeof identifier !== 'string' || typeof answer !== 'string') {
    return NextResponse.json(FAIL, { status: 400 });
  }

  const db = admin();
  const userId = await findUserId(identifier);
  if (!userId) return NextResponse.json(FAIL, { status: 400 });

  const { data: rec } = await db.from('recovery').select('*').eq('user_id', userId).maybeSingle();
  if (!rec) return NextResponse.json(FAIL, { status: 400 });
  if (rec.locked_until && new Date(rec.locked_until).getTime() > Date.now()) {
    return NextResponse.json(FAIL, { status: 400 });
  }

  if (!verifyAnswer(answer, rec.answer_hash)) {
    const attempts = rec.failed_attempts + 1;
    await db
      .from('recovery')
      .update(
        attempts >= MAX_ATTEMPTS
          ? { failed_attempts: 0, locked_until: new Date(Date.now() + LOCK_MS).toISOString() }
          : { failed_attempts: attempts }
      )
      .eq('user_id', userId);
    return NextResponse.json(FAIL, { status: 400 });
  }

  const { error } = await db.auth.admin.updateUserById(userId, { password: newPassword });
  if (error) return NextResponse.json({ error: 'Could not change the password.' }, { status: 500 });

  await db.from('recovery').update({ failed_attempts: 0, locked_until: null }).eq('user_id', userId);
  return NextResponse.json({ ok: true });
}