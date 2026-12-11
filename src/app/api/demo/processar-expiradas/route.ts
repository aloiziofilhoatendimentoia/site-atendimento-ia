import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/clinic-lifecycle';
import { processExpiredDemoSessions } from '@/lib/demo-expiry';

export const dynamic = 'force-dynamic';

const EXPECTED_KEY = process.env.EVOLUTION_API_KEY || 'atendimentoia_mestre_evolution_2026';

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('x-demo-key') || req.headers.get('apikey') || '';
    if (authHeader !== EXPECTED_KEY) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase indisponível.' }, { status: 500 });
    }

    const result = await processExpiredDemoSessions(supabase);
    return NextResponse.json({ success: true, ...result }, { status: 200 });
  } catch (err: any) {
    console.error('[Demo processar-expiradas] Erro:', err);
    return NextResponse.json({ error: 'Erro ao processar sessões expiradas.' }, { status: 500 });
  }
}
