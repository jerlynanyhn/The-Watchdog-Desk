import { NextResponse } from 'next/server';
import { admin } from '@/lib/supabaseAdmin';
import { QUESTIONS } from '@/lib/recoveryQuestions';
import { fallbackQuestionId, findUserId } from '@/lib/recoveryServer';

export async function POST(req: Request) {
  const { identifier } = (await req.json().catch(() => ({}))) as { identifier?: string };
  const id = String(identifier ?? '').trim();
  if (!id) return NextResponse.json({ error: 'Enter your username or email.' }, { status: 400 });

  let questionId: string = fallbackQuestionId(id);
  const userId = await findUserId(id);
  if (userId) {
    const { data } = await admin()
      .from('recovery')
      .select('question_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (data) questionId = data.question_id;
  }
  const q = QUESTIONS.find((x) => x.id === questionId) ?? QUESTIONS[0];
  return NextResponse.json({ question: q.text });
}