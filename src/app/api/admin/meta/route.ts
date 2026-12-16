import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';

export const dynamic = 'force-dynamic';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_atendimento_ia_key';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'atendimentoia35@gmail.com';
const GATEWAY_KEY = process.env.EVOLUTION_API_KEY || 'atendimentoia_mestre_evolution_2026';

const META_SEND_URL =
  process.env.META_DEMO_SEND_URL || 'https://n8n.atendimentoiaclinicas.tech/webhook/meta-send-message';
const META_TEMPLATES_URL =
  process.env.META_TEMPLATES_URL || 'https://n8n.atendimentoiaclinicas.tech/webhook/meta-templates';

const META_PUBLIC_CONFIG = {
  appId: '1709522410535058',
  configId: '1688792766327060',
  wabaId: '29298212103180961',
  phoneNumberId: '1556004174254581',
  displayPhone: '+55 81 9718-3951',
  graphVersion: 'v25.0'
};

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

    const res = await fetch(META_TEMPLATES_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-demo-key': GATEWAY_KEY
      },
      body: JSON.stringify({ action: 'list' }),
      cache: 'no-store'
    });

    const data = await res.json().catch(() => ({ ok: false, templates: [] }));
    return NextResponse.json(
      {
        success: true,
        config: META_PUBLIC_CONFIG,
        templates: Array.isArray(data?.templates) ? data.templates : []
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error('[Admin Meta GET] Erro:', err);
    return NextResponse.json(
      { success: false, config: META_PUBLIC_CONFIG, templates: [], error: err?.message || 'Erro ao consultar Meta.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    if (!(await verifyAdmin())) {
      return NextResponse.json({ error: 'Acesso negado. Apenas administradores.' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || '');

    if (action === 'send_message') {
      const to = String(body.to || '').replace(/\D/g, '');
      const text = String(body.text || '').trim();
      if (!to || !text) {
        return NextResponse.json({ error: 'Informe o número de destino e a mensagem.' }, { status: 400 });
      }

      const res = await fetch(META_SEND_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-demo-key': GATEWAY_KEY
        },
        body: JSON.stringify({
          to,
          text,
          phone_number_id: body.phoneNumberId || META_PUBLIC_CONFIG.phoneNumberId
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        return NextResponse.json(
          { error: data?.error || 'Falha ao enviar mensagem pela API Oficial da Meta.' },
          { status: 400 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          messageId: data?.meta_response?.messages?.[0]?.id || null,
          to,
          raw: data?.meta_response || data
        },
        { status: 200 }
      );
    }

    if (action === 'create_template') {
      const name = String(body.name || '').trim();
      const category = String(body.category || 'UTILITY').toUpperCase();
      const language = String(body.language || 'pt_BR');
      const bodyText = String(body.bodyText || '').trim();
      const examples = Array.isArray(body.examples) ? body.examples : [];

      if (!name || !bodyText) {
        return NextResponse.json({ error: 'Informe o nome e o texto do modelo.' }, { status: 400 });
      }

      const res = await fetch(META_TEMPLATES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-demo-key': GATEWAY_KEY
        },
        body: JSON.stringify({
          action: 'create',
          name,
          category,
          language,
          bodyText,
          examples
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        return NextResponse.json(
          { error: data?.error || 'Falha ao criar modelo na Meta.' },
          { status: 400 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          name: data?.name || name,
          templateId: data?.meta_response?.id || null,
          status: data?.meta_response?.status || 'PENDING',
          category: data?.meta_response?.category || category
        },
        { status: 200 }
      );
    }

    if (action === 'delete_template') {
      const name = String(body.name || '').trim();
      if (!name) {
        return NextResponse.json({ error: 'Informe o nome do modelo a excluir.' }, { status: 400 });
      }

      const res = await fetch(META_TEMPLATES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-demo-key': GATEWAY_KEY
        },
        body: JSON.stringify({ action: 'delete', name })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        return NextResponse.json({ error: data?.error || 'Falha ao excluir modelo.' }, { status: 400 });
      }

      return NextResponse.json({ success: true, message: `Modelo "${name}" excluído na Meta.` }, { status: 200 });
    }

    return NextResponse.json({ error: 'Ação não reconhecida.' }, { status: 400 });
  } catch (err: any) {
    console.error('[Admin Meta POST] Erro:', err);
    return NextResponse.json({ error: err?.message || 'Erro interno na rota Meta.' }, { status: 500 });
  }
}
