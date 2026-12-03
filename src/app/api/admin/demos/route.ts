import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { getSupabaseAdmin } from '@/lib/clinic-lifecycle';
import { DEMO_MAX_MESSAGES, isVipDemoPhone } from '@/lib/demo-presets';

export const dynamic = 'force-dynamic';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_atendimento_ia_key';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'atendimentoia35@gmail.com';

async function verifyAdmin() {
  const cookieStore = await cookies();
  const tokenCookie = cookieStore.get('auth_token');
  if (!tokenCookie?.value) return false;
  try {
    const decoded: any = jwt.verify(tokenCookie.value, JWT_SECRET);
    return Boolean(decoded?.email && decoded.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    if (!(await verifyAdmin())) {
      return NextResponse.json({ error: 'Acesso negado. Apenas administradores.' }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase não configurado.' }, { status: 500 });
    }

    const { data, error } = await supabase
      .from('demo_sessoes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      console.error('[Admin demos] Erro GET:', error);
      return NextResponse.json(
        {
          success: true,
          demos: [],
          warning: 'Tabela demo_sessoes ainda não criada no Supabase.'
        },
        { status: 200 }
      );
    }

    const now = Date.now();
    const demos = (data || []).map((row: any) => {
      const expiresMs = new Date(row.expires_at).getTime();
      const cooldownMs = new Date(row.cooldown_until).getTime();
      const remainingMinutes = Math.max(0, Math.ceil((expiresMs - now) / 60000));
      const reachedLimit = Number(row.mensagens_enviadas || 0) >= DEMO_MAX_MESSAGES;
      const isAtiva = row.status === 'active' && now < expiresMs && !reachedLimit;
      const isCooldown = !isAtiva && now < cooldownMs && !isVipDemoPhone(row.whatsapp_lead);

      let profissionaisStr = 'Não informado';
      try {
        const parsed =
          typeof row.dados_demo_json === 'string' ? JSON.parse(row.dados_demo_json) : row.dados_demo_json || {};
        const esps = parsed?.clinica?.especialistas || [];
        if (Array.isArray(esps) && esps.length > 0) {
          profissionaisStr = esps
            .map((e: any) => (e?.nome && e?.especialidade ? `${e.nome} (${e.especialidade})` : e?.nome || e?.especialidade))
            .filter(Boolean)
            .join(', ');
        }
      } catch {}

      return {
        id: row.id,
        created_at: row.created_at,
        whatsapp_lead: row.whatsapp_lead,
        nome_clinica: row.nome_clinica,
        nome_secretaria: row.nome_secretaria,
        tipo_clinica: row.tipo_clinica,
        profissionais: profissionaisStr,
        mensagens_enviadas: row.mensagens_enviadas || 0,
        max_mensagens: DEMO_MAX_MESSAGES,
        expires_at: row.expires_at,
        cooldown_until: row.cooldown_until,
        remaining_minutes: isAtiva ? remainingMinutes : 0,
        status_visual: isAtiva ? 'ativa' : isCooldown ? 'bloqueada_24h' : 'expirada',
        is_vip: isVipDemoPhone(row.whatsapp_lead)
      };
    });

    return NextResponse.json({ success: true, demos }, { status: 200 });
  } catch (err: any) {
    console.error('[Admin demos] Crash GET:', err);
    return NextResponse.json({ error: 'Erro ao carregar demonstrações.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    if (!(await verifyAdmin())) {
      return NextResponse.json({ error: 'Acesso negado. Apenas administradores.' }, { status: 401 });
    }

    const body = await req.json();
    const id = body.id;
    const action = body.action || 'delete'; // 'delete' | 'unlock_24h'

    if (!id) {
      return NextResponse.json({ error: 'ID da demonstração não informado.' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase não configurado.' }, { status: 500 });
    }

    if (action === 'unlock_24h') {
      const pastIso = new Date(Date.now() - 60000).toISOString();
      const { error } = await supabase
        .from('demo_sessoes')
        .update({ cooldown_until: pastIso, status: 'expired' })
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true, message: 'Trava de 24h liberada com sucesso!' }, { status: 200 });
    }

    const { error } = await supabase.from('demo_sessoes').delete().eq('id', id);
    if (error) throw error;

    return NextResponse.json({ success: true, message: 'Registro de demonstração excluído.' }, { status: 200 });
  } catch (err: any) {
    console.error('[Admin demos] Crash DELETE:', err);
    return NextResponse.json({ error: err?.message || 'Erro ao atualizar demonstração.' }, { status: 500 });
  }
}
