import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/clinic-lifecycle';
import { DEMO_MAX_MESSAGES, buildDemoWhatsappLinks } from '@/lib/demo-presets';
import { processExpiredDemoSessions } from '@/lib/demo-expiry';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('session_id');

    if (!sessionId) {
      return NextResponse.json({ error: 'session_id não informado.' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Banco de dados indisponível.' }, { status: 500 });
    }

    const { data: session, error } = await supabase
      .from('demo_sessoes')
      .select('id, nome_clinica, nome_secretaria, tipo_clinica, expires_at, cooldown_until, mensagens_enviadas, status, expiry_notified')
      .eq('id', sessionId)
      .maybeSingle();

    if (error || !session) {
      return NextResponse.json({ error: 'Sessão de demonstração não encontrada.' }, { status: 404 });
    }

    const now = Date.now();
    const expiresMs = new Date(session.expires_at).getTime();
    const remainingSeconds = Math.max(0, Math.floor((expiresMs - now) / 1000));
    const reachedLimit = Number(session.mensagens_enviadas || 0) >= DEMO_MAX_MESSAGES;
    const isExpired = session.status !== 'active' || remainingSeconds <= 0 || reachedLimit;

    // Se acabou de expirar pelo relógio (ou após os 25s da 20ª msg) e ainda não notificou no WhatsApp,
    // dispara imediatamente o envio proativo via Evolution API!
    if (remainingSeconds <= 0 && !session.expiry_notified && session.status !== 'replaced') {
      try {
        await processExpiredDemoSessions(supabase, Number(session.id));
      } catch (e) {
        console.warn('[Demo status] Aviso ao disparar notificação proativa:', e);
      }
    } else if (isExpired && session.status === 'active' && remainingSeconds <= 0) {
      await supabase.from('demo_sessoes').update({ status: 'expired' }).eq('id', session.id);
    }

    const links = buildDemoWhatsappLinks(session.nome_clinica, session.id);

    return NextResponse.json(
      {
        sessionId: session.id,
        status: isExpired ? 'expired' : 'active',
        remainingSeconds: isExpired ? 0 : remainingSeconds,
        expiresAt: session.expires_at,
        nomeClinica: session.nome_clinica,
        nomeSecretaria: session.nome_secretaria,
        tipoClinica: session.tipo_clinica,
        mensagensEnviadas: session.mensagens_enviadas || 0,
        maxMensagens: DEMO_MAX_MESSAGES,
        ...links
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error('[Demo status] Erro:', err);
    return NextResponse.json({ error: 'Erro ao consultar status da demonstração.' }, { status: 500 });
  }
}
