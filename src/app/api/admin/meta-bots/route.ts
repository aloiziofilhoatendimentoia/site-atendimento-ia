import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';

export const dynamic = 'force-dynamic';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_atendimento_ia_key';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'atendimentoia35@gmail.com';
const GATEWAY_KEY = process.env.EVOLUTION_API_KEY || 'atendimentoia_mestre_evolution_2026';

const META_OPS_URL =
  process.env.META_CHANNEL_OPS_URL || 'https://n8n.atendimentoiaclinicas.tech/webhook/meta-channel-ops';
const META_ONBOARD_URL =
  process.env.META_OAUTH_ONBOARD_URL || 'https://n8n.atendimentoiaclinicas.tech/webhook/meta-oauth-onboard';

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

    const res = await fetch(META_OPS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-demo-key': GATEWAY_KEY
      },
      body: JSON.stringify({ action: 'bots_overview' }),
      cache: 'no-store'
    });

    const data = await res.json().catch(() => ({ ok: false }));
    if (!res.ok || data?.ok === false) {
      return NextResponse.json(
        { success: false, error: data?.error || 'Falha ao consultar status oficial dos robôs na Meta.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, bots: data.bots }, { status: 200 });
  } catch (err: any) {
    console.error('[Admin Meta Bots GET] Erro:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Erro interno.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    if (!(await verifyAdmin())) {
      return NextResponse.json({ error: 'Acesso negado. Apenas administradores.' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || '').toLowerCase();

    if (action === 'onboard') {
      const targetType = body.targetType === 'demo' ? 'demo' : 'giovanna';
      const code = String(body.code || '').trim();
      const accessToken = String(body.accessToken || '').trim();
      if (!code && !accessToken) {
        return NextResponse.json({ error: 'Código de autorização da Meta não recebido.' }, { status: 400 });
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
          target_type: targetType,
          coexistence: body.coexistence !== false
        })
      });

      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || data?.ok === false) {
        return NextResponse.json(
          { error: data?.error || 'Falha ao finalizar conexão oficial com a Meta.' },
          { status: 400 }
        );
      }

      return NextResponse.json({ success: true, result: data }, { status: 200 });
    }

    if (action === 'resubscribe') {
      const channel = body.channel === 'giovanna' ? 'giovanna' : 'demo';
      const res = await fetch(META_OPS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-demo-key': GATEWAY_KEY
        },
        body: JSON.stringify({
          action: 'resubscribe',
          channel,
          waba_id: body.wabaId || ''
        })
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || data?.ok === false) {
        return NextResponse.json(
          { error: data?.error || 'Falha ao reassinar webhook oficial na Meta.' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, result: data }, { status: 200 });
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  } catch (err: any) {
    console.error('[Admin Meta Bots POST] Erro:', err);
    return NextResponse.json({ error: err?.message || 'Erro interno.' }, { status: 500 });
  }
}
