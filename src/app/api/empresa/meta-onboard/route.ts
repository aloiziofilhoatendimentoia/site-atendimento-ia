import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';

export const dynamic = 'force-dynamic';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_atendimento_ia_key';
const GATEWAY_KEY = process.env.EVOLUTION_API_KEY || 'atendimentoia_mestre_evolution_2026';
const META_ONBOARD_URL =
  process.env.META_OAUTH_ONBOARD_URL || 'https://n8n.atendimentoiaclinicas.tech/webhook/meta-oauth-onboard';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const code = String(body.code || '').trim();
    const accessToken = String(body.accessToken || '').trim();
    if (!code && !accessToken) {
      return NextResponse.json({ error: 'Código de autorização da Meta ausente.' }, { status: 400 });
    }

    let ownerEmail = String(body.ownerEmail || '').trim().toLowerCase();
    const clinicaId = body.clinicaId ? String(body.clinicaId) : '';

    // Se houver sessão JWT, prioriza o e-mail autenticado
    const cookieStore = await cookies();
    const tokenCookie = cookieStore.get('auth_token');
    if (tokenCookie?.value) {
      try {
        const decoded: any = jwt.verify(tokenCookie.value, JWT_SECRET);
        if (decoded?.email && !ownerEmail) {
          ownerEmail = String(decoded.email).trim().toLowerCase();
        }
      } catch {}
    }

    if (!clinicaId && !ownerEmail) {
      return NextResponse.json(
        { error: 'Não foi possível identificar a clínica para vincular o WhatsApp Oficial.' },
        { status: 400 }
      );
    }

    const res = await fetch(META_ONBOARD_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-demo-key': GATEWAY_KEY
      },
      body: JSON.stringify({
        code,
        access_token: accessToken,
        waba_id: body.wabaId || '',
        phone_number_id: body.phoneNumberId || '',
        target_type: 'clinic',
        clinica_id: clinicaId,
        owner_email: ownerEmail,
        coexistence: body.coexistence !== false
      })
    });

    const data = await res.json().catch(() => ({ ok: false }));
    if (!res.ok || data?.ok === false) {
      return NextResponse.json(
        { error: data?.error || 'Falha ao conectar WhatsApp Business na API Oficial da Meta.' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        displayPhone: data.display_phone || '',
        verifiedName: data.verified_name || '',
        wabaId: data.waba_id || '',
        phoneNumberId: data.phone_number_id || '',
        metaStatus: data.meta_status || 'CONNECTED',
        subscribed: Boolean(data.subscribed),
        templateReady: Boolean(data.template_ready)
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error('[Empresa Meta Onboard] Erro:', err);
    return NextResponse.json({ error: err?.message || 'Erro interno ao conectar Meta.' }, { status: 500 });
  }
}
