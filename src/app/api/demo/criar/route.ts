import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/clinic-lifecycle';
import {
  TipoClinicaDemo,
  ProfissionalDemo,
  DEMO_DURATION_MINUTES,
  DEMO_COOLDOWN_HOURS,
  DEMO_DEFAULT_HORARIO,
  DEMO_MAX_MESSAGES,
  normalizeBrPhone,
  getBrPhoneVariants,
  isVipDemoPhone,
  buildDemoClinicJson,
  buildDemoWhatsappLinks
} from '@/lib/demo-presets';

export const dynamic = 'force-dynamic';

const TABLE_DEMO = 'demo_sessoes';

export async function POST(req: Request) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Servidor de banco de dados indisponível.' }, { status: 500 });
    }

    const body = await req.json();
    const rawWhatsapp = String(body.whatsapp || '').trim();
    const nomeClinica = String(body.nomeClinica || '').trim();
    const nomeSecretaria = String(body.nomeSecretaria || '').trim();
    const tipoClinica: TipoClinicaDemo = ['medica', 'odontologica', 'estetica', 'outras'].includes(body.tipoClinica)
      ? body.tipoClinica
      : 'medica';

    const profissionaisInput: ProfissionalDemo[] = Array.isArray(body.profissionais)
      ? body.profissionais
          .map((p: any) => ({
            nome: String(p?.nome || '').trim(),
            especialidade: String(p?.especialidade || '').trim()
          }))
          .filter((p: ProfissionalDemo) => p.nome.length > 0 || p.especialidade.length > 0)
      : [];

    const normalizedPhone = normalizeBrPhone(rawWhatsapp);
    if (!normalizedPhone || normalizedPhone.length < 12 || normalizedPhone.length > 13) {
      return NextResponse.json(
        { error: 'Informe um WhatsApp válido com DDD (ex: (81) 99999-9999).' },
        { status: 400 }
      );
    }

    if (nomeClinica.length < 2) {
      return NextResponse.json({ error: 'Informe o nome da sua clínica.' }, { status: 400 });
    }

    if (nomeSecretaria.length < 2) {
      return NextResponse.json({ error: 'Informe o nome da secretária virtual.' }, { status: 400 });
    }

    if (profissionaisInput.length === 0) {
      return NextResponse.json(
        { error: 'Informe pelo menos 1 profissional e especialidade para personalizar a demonstração.' },
        { status: 400 }
      );
    }

    const isVip = isVipDemoPhone(normalizedPhone);
    const phoneVariants = getBrPhoneVariants(normalizedPhone);
    const now = new Date();

    // Buscar sessões recentes deste telefone (tratando 9º dígito e DDI 55)
    const { data: recentSessions, error: queryErr } = await supabase
      .from(TABLE_DEMO)
      .select('*')
      .in('whatsapp_lead', phoneVariants)
      .order('created_at', { ascending: false })
      .limit(5);

    if (queryErr) {
      console.error('[Demo criar] Erro ao consultar demo_sessoes:', queryErr);
      return NextResponse.json(
        {
          error:
            'A tabela de demonstrações ainda não foi inicializada no Supabase. Execute o SQL da tabela demo_sessoes.'
        },
        { status: 500 }
      );
    }

    const latest = recentSessions && recentSessions.length > 0 ? recentSessions[0] : null;

    if (isVip) {
      // Número VIP (81979066573): encerra sessões anteriores ativas para iniciar sempre uma demonstração nova limpa
      if (recentSessions && recentSessions.length > 0) {
        const activeIds = recentSessions.filter(s => s.status === 'active').map(s => s.id);
        if (activeIds.length > 0) {
          await supabase.from(TABLE_DEMO).update({ status: 'replaced' }).in('id', activeIds);
        }
      }
    } else if (latest) {
      const expiresAt = new Date(latest.expires_at);
      const cooldownUntil = new Date(latest.cooldown_until);
      const reachedMsgLimit = Number(latest.mensagens_enviadas || 0) >= DEMO_MAX_MESSAGES;

      // Se já existe uma demonstração ativa dentro dos 15 minutos, retoma ela sem burlar o tempo
      if (latest.status === 'active' && now < expiresAt && !reachedMsgLimit) {
        const links = buildDemoWhatsappLinks(latest.nome_clinica, latest.id);
        return NextResponse.json(
          {
            success: true,
            resumed: true,
            sessionId: latest.id,
            nomeClinica: latest.nome_clinica,
            nomeSecretaria: latest.nome_secretaria,
            tipoClinica: latest.tipo_clinica,
            expiresAt: latest.expires_at,
            mensagensEnviadas: latest.mensagens_enviadas || 0,
            maxMensagens: DEMO_MAX_MESSAGES,
            ...links
          },
          { status: 200 }
        );
      }

      // Se já expirou e ainda está dentro da trava de 24 horas -> bloqueia!
      if (now < cooldownUntil) {
        const remainingMs = cooldownUntil.getTime() - now.getTime();
        const remainingHours = Math.ceil(remainingMs / (1000 * 60 * 60));
        return NextResponse.json(
          {
            error: `Este WhatsApp já utilizou a demonstração gratuita de ${DEMO_DURATION_MINUTES} minutos. Nova demonstração disponível em aproximadamente ${remainingHours}h.`,
            cooldownActive: true,
            cooldownUntil: latest.cooldown_until,
            remainingHours
          },
          { status: 429 }
        );
      }
    }

    // Criar nova sessão personalizada de 15 minutos (+ trava 24h após expiração)
    const expiresAt = new Date(now.getTime() + DEMO_DURATION_MINUTES * 60 * 1000);
    const cooldownUntil = new Date(expiresAt.getTime() + DEMO_COOLDOWN_HOURS * 60 * 60 * 1000);

    const demoClinicJson = buildDemoClinicJson({
      nomeClinica,
      nomeSecretaria,
      tipoClinica,
      profissionais: profissionaisInput,
      whatsappLead: normalizedPhone
    });

    const { data: inserted, error: insertErr } = await supabase
      .from(TABLE_DEMO)
      .insert([
        {
          whatsapp_lead: normalizedPhone,
          nome_clinica: nomeClinica,
          nome_secretaria: nomeSecretaria,
          tipo_clinica: tipoClinica,
          horario_funcionamento: DEMO_DEFAULT_HORARIO,
          dados_demo_json: demoClinicJson,
          expires_at: expiresAt.toISOString(),
          cooldown_until: cooldownUntil.toISOString(),
          mensagens_enviadas: 0,
          expiry_notified: false,
          status: 'active'
        }
      ])
      .select('*')
      .single();

    if (insertErr || !inserted) {
      console.error('[Demo criar] Erro ao inserir sessão:', insertErr);
      return NextResponse.json({ error: 'Erro ao iniciar sua demonstração. Tente novamente.' }, { status: 500 });
    }

    // Gravar o sessionId dentro do JSON para rastreabilidade
    const jsonWithId = { ...demoClinicJson, demo_session_id: inserted.id };
    await supabase.from(TABLE_DEMO).update({ dados_demo_json: jsonWithId }).eq('id', inserted.id);

    const links = buildDemoWhatsappLinks(inserted.nome_clinica, inserted.id);

    return NextResponse.json(
      {
        success: true,
        resumed: false,
        isVip,
        sessionId: inserted.id,
        nomeClinica: inserted.nome_clinica,
        nomeSecretaria: inserted.nome_secretaria,
        tipoClinica: inserted.tipo_clinica,
        expiresAt: inserted.expires_at,
        mensagensEnviadas: 0,
        maxMensagens: DEMO_MAX_MESSAGES,
        ...links
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error('[Demo criar] Crash:', err);
    return NextResponse.json({ error: 'Erro interno ao criar demonstração.' }, { status: 500 });
  }
}
