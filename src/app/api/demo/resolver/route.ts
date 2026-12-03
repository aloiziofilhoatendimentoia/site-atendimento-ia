import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/clinic-lifecycle';
import { DEMO_MAX_MESSAGES, getBrPhoneVariants } from '@/lib/demo-presets';

export const dynamic = 'force-dynamic';

const TABLE_DEMO = 'demo_sessoes';
const EXPECTED_KEY = process.env.EVOLUTION_API_KEY || 'atendimentoia_mestre_evolution_2026';

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('x-demo-key') || req.headers.get('apikey') || '';
    if (authHeader !== EXPECTED_KEY) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const body = await req.json();
    const patientPhone = String(body.patientPhone || '').replace(/@s\.whatsapp\.net$/i, '').trim();
    const phoneVariants = getBrPhoneVariants(patientPhone);

    if (phoneVariants.length === 0) {
      return NextResponse.json(
        {
          demo_status: 'not_found',
          should_reply_system: false
        },
        { status: 200 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase indisponível.' }, { status: 500 });
    }

    const { data: sessions, error } = await supabase
      .from(TABLE_DEMO)
      .select('*')
      .in('whatsapp_lead', phoneVariants)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('[Demo resolver] Erro Supabase:', error);
      return NextResponse.json({ error: 'Erro ao consultar sessão demo.' }, { status: 500 });
    }

    const latest = sessions && sessions.length > 0 ? sessions[0] : null;

    if (!latest) {
      return NextResponse.json(
        {
          demo_status: 'not_found',
          should_reply_system: true,
          system_message:
            'Olá! 😊 Este é o canal de *Demonstração Gratuita Personalizada* da *Atendimento IA Clínicas*.\n\nPara testar a secretária IA atendendo com o nome, os profissionais e as informações da *sua clínica* durante 15 minutos, configure rapidinho aqui (leva menos de 30 segundos):\n\n👉 https://atendimentoiaclinicas.tech/demonstracao'
        },
        { status: 200 }
      );
    }

    const now = Date.now();
    const expiresMs = new Date(latest.expires_at).getTime();
    const msgsAtual = Number(latest.mensagens_enviadas || 0);
    const isExpired = latest.status !== 'active' || now >= expiresMs || msgsAtual >= DEMO_MAX_MESSAGES;

    if (isExpired) {
      const shouldNotify = !latest.expiry_notified;

      await supabase
        .from(TABLE_DEMO)
        .update({
          status: latest.status === 'replaced' ? 'replaced' : 'expired',
          expiry_notified: true
        })
        .eq('id', latest.id);

      return NextResponse.json(
        {
          demo_status: 'expired',
          session_id: latest.id,
          nome_clinica: latest.nome_clinica,
          nome_secretaria: latest.nome_secretaria,
          should_reply_system: shouldNotify,
          system_message: shouldNotify
            ? `⏳ *Sua demonstração gratuita personalizada da ${latest.nome_clinica} chegou ao fim!*\n\nGostou de ver a *${latest.nome_secretaria}* atendendo seus pacientes 24 horas por dia, realizando agendamentos no Google Agenda e enviando resumos automáticos para sua recepção? 😊\n\n🚀 *Clique abaixo para contratar e ativar na sua clínica hoje mesmo:*\nhttps://atendimentoiaclinicas.tech/pagamento\n\nSe preferir tirar alguma dúvida com nossa equipe comercial, fale com a Giovanna no WhatsApp: (81) 99546-2240.`
            : ''
        },
        { status: 200 }
      );
    }

    // Sessão ativa! Incrementar contador de interações
    const nextCount = msgsAtual + 1;
    await supabase.from(TABLE_DEMO).update({ mensagens_enviadas: nextCount }).eq('id', latest.id);

    const dadosJsonStr =
      typeof latest.dados_demo_json === 'string'
        ? latest.dados_demo_json
        : JSON.stringify(latest.dados_demo_json || {});

    const remainingMinutes = Math.max(1, Math.ceil((expiresMs - now) / 60000));

    return NextResponse.json(
      {
        demo_status: 'active',
        session_id: latest.id,
        nome_clinica: latest.nome_clinica,
        nome_secretaria: latest.nome_secretaria,
        tipo_clinica: latest.tipo_clinica,
        dados_completos_json: dadosJsonStr,
        mensagens_enviadas: nextCount,
        remaining_minutes: remainingMinutes,
        should_reply_system: false
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error('[Demo resolver] Crash:', err);
    return NextResponse.json({ error: 'Erro interno no resolver demo.' }, { status: 500 });
  }
}
