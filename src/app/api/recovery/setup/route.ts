import { NextResponse } from 'next/server';
import { admin } from '@/lib/supabaseAdmin';
import { QUESTIONS } from '@/lib/recoveryQuestions';
import { hashAnswer, normalizeAnswer } from '@/lib/recoveryServer';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace('Bearer ', '');
  const body = await req.json().catch(() => ({}));
  const { questionId, answer } = body as { questionId?: string; answer?: string };

  if (
    !token ||
    !QUESTIONS.some((q) => q.id === questionId) ||
    typeof answer !== 'string' ||
    normalizeAnswer(answer).length < 2
  ) {
    return NextResponse.json({ error: 'Please pick a question and give a real answer.' }, { status: 400 });
  }

  const db = admin();
  const { data } = await db.auth.getUser(token);
  if (!data.user) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });

  const { error } = await db.from('recovery').upsert({
    user_id: data.user.id,
    question_id: questionId,
    answer_hash: hashAnswer(answer),
    failed_attempts: 0,
    locked_until: null,
  });

  if (error) {
    console.error('RECOVERY SETUP ERROR:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}