import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { getUserByEmail, getDashboardData, getDraftPayload } from '@/lib/db';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_atendimento_ia_key';

import { createClient } from '@supabase/supabase-js';

// GET /api/empresa/dashboard - Retorna todas as configurações da empresa do usuário autenticado
export async function GET() {
  try {
    // 1. Validar autenticação do usuário
    const cookieStore = await cookies();
    const tokenCookie = cookieStore.get('auth_token');

    if (!tokenCookie || !tokenCookie.value) {
      return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    let decoded: any;
    try {
      decoded = jwt.verify(tokenCookie.value, JWT_SECRET);
    } catch (e) {
      return NextResponse.json({ error: 'Sessão expirada.' }, { status: 401 });
    }

    const user = await getUserByEmail(decoded.email);
    if (!user) {
      return NextResponse.json({ error: 'Usuário não localizado.' }, { status: 401 });
    }

    // 2. Buscar todos os dados integrados do painel
    let dashboardData = await getDashboardData(user.id);
    let clinicaId: string | null = null;
    let metaWhatsapp: {
      provider: string;
      phoneNumberId: string;
      displayPhone: string;
      verifiedName: string;
      coexistence: boolean;
    } | null = null;

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const SYSTEM_EMAIL = '__system_meta_channels__@internal.atendimentoiaclinicas.tech';

    if (supabaseUrl && supabaseServiceKey) {
      try {
        const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
        const { data: clinics } = await supabaseAdmin
          .from('CLIENTES ATENDIMENTO IA SITE')
          .select('*')
          .eq('email', user.email)
          .neq('email', SYSTEM_EMAIL)
          .order('id', { ascending: false })
          .limit(1);

        const c = clinics && clinics.length > 0 ? clinics[0] : null;
        if (c) {
          let parsedJson: any = {};
          try {
            parsedJson = typeof c.dados_completos_json === 'string'
              ? JSON.parse(c.dados_completos_json)
              : (c.dados_completos_json || {});
          } catch {}

          if (!parsedJson.is_system_config && !parsedJson.is_deleted) {
            clinicaId = String(c.id);
            if (parsedJson?.meta_whatsapp?.provider === 'meta_cloud' && parsedJson?.meta_whatsapp?.phone_number_id) {
              metaWhatsapp = {
                provider: 'meta_cloud',
                phoneNumberId: String(parsedJson.meta_whatsapp.phone_number_id),
                displayPhone: String(parsedJson.meta_whatsapp.display_phone || ''),
                verifiedName: String(parsedJson.meta_whatsapp.verified_name || ''),
                coexistence: Boolean(parsedJson.meta_whatsapp.coexistence)
              };
            }

            if (!dashboardData || !dashboardData.empresa) {
              dashboardData = {
                empresa: {
                  id: String(c.id),
                  nome_empresa: c.nome_clinica || parsedJson?.clinica?.nomeClinica || 'Minha Clínica',
                  cnpj: '00.000.000/0001-00',
                  nome_empresario: parsedJson?.clinica?.nomeEmpresario || 'Doutor(a)',
                  cpf: '000.000.000-00',
                  nicho: parsedJson?.clinica?.tipoClinica || 'Médico'
                },
                suporte: {
                  dias_funcionamento: 'seg,ter,qua,qui,sex',
                  horario_funcionamento: '08:00 - 18:00',
                  endereco: c.endereco || parsedJson?.clinica?.endereco || 'Endereço da Clínica',
                  whatsapp_empresa: metaWhatsapp?.displayPhone || c.telefone_principal || parsedJson?.clinica?.whatsappClinica || '',
                  telefone_suporte: parsedJson?.integracoes?.whatsappHumano || c.telefone_principal || ''
                },
                agendamento: {
                  usa_whatsapp: true,
                  usa_google_calendar: Boolean(parsedJson?.googleTokens?.access_token),
                  whatsapp_agendamento: parsedJson?.integracoes?.whatsappReceberAgendamento || c.telefone_principal || ''
                },
                venda: { link_pagamento: '', chave_pix: '' },
                servicos: c.especialistas ? [{ servico: c.especialistas, valor: 0 }] : [],
                googleIntegration: parsedJson?.googleTokens?.email
                  ? { google_email: parsedJson.googleTokens.email }
                  : null
              };
            }
          }
        }
      } catch (err) {
        console.error('Erro ao buscar Supabase no dashboard:', err);
      }
    }

    if (!dashboardData) {
      return NextResponse.json({
        success: false,
        message: 'Nenhuma empresa cadastrada para este usuário.'
      }, { status: 200 });
    }

    // 3. Retornar dados completos com rascunho de onboarding
    const savedDraft = await getDraftPayload(user.email) || await getDraftPayload(dashboardData.suporte?.whatsapp_empresa || '');

    return NextResponse.json({
      success: true,
      data: {
        clinicaId,
        ownerEmail: user.email,
        metaWhatsapp,
        empresa: dashboardData.empresa,
        suporte: dashboardData.suporte,
        agendamento: dashboardData.agendamento,
        venda: dashboardData.venda,
        servicos: dashboardData.servicos,
        googleIntegration: dashboardData.googleIntegration
      },
      onboardingData: savedDraft ? savedDraft : null
    }, { status: 200 });

  } catch (error) {
    console.error('Erro na API de dados do dashboard:', error);
    return NextResponse.json({ error: 'Erro interno no servidor.' }, { status: 500 });
  }
}
