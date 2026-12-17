import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const SYSTEM_EMAIL = '__system_meta_channels__@internal.atendimentoiaclinicas.tech';
const META_OPS_URL =
  process.env.META_CHANNEL_OPS_URL || 'https://n8n.atendimentoiaclinicas.tech/webhook/meta-channel-ops';

function parseJsonSafe(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) || {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const instanceName = searchParams.get('instance') || '';
    const clinicaId = searchParams.get('clinicaId') || '';
    let phoneNumberId = searchParams.get('phoneNumberId') || '';
    let wabaId = searchParams.get('wabaId') || '';

    if (!instanceName && !clinicaId && !phoneNumberId) {
      return NextResponse.json({ error: 'Faltando parâmetro instance, clinicaId ou phoneNumberId' }, { status: 400 });
    }

    const evoUrl = process.env.EVOLUTION_API_URL || 'https://api-whatsapp.atendimentoiaclinicas.tech';
    const evoKey = process.env.EVOLUTION_API_KEY || 'atendimentoia_mestre_evolution_2026';

    // 1. Verificar primeiro se a clínica está operando na API Oficial da Meta
    if (!phoneNumberId) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
      const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      if (supabaseUrl && supabaseServiceKey) {
        try {
          const supabase = createClient(supabaseUrl, supabaseServiceKey);
          if (clinicaId) {
            const { data: row } = await supabase
              .from('CLIENTES ATENDIMENTO IA SITE')
              .select('id,email,dados_completos_json')
              .eq('id', clinicaId)
              .maybeSingle();
            if (row && row.email !== SYSTEM_EMAIL) {
              const cfg = parseJsonSafe(row.dados_completos_json);
              if (cfg?.meta_whatsapp?.provider === 'meta_cloud' && cfg?.meta_whatsapp?.phone_number_id) {
                phoneNumberId = String(cfg.meta_whatsapp.phone_number_id);
                wabaId = String(cfg.meta_whatsapp.waba_id || '');
              }
            }
          } else if (instanceName) {
            const clean = instanceName.replace(/\D/g, '');
            const { data: allRows } = await supabase
              .from('CLIENTES ATENDIMENTO IA SITE')
              .select('id,email,telefone_principal,dados_completos_json');
            if (Array.isArray(allRows)) {
              for (const row of allRows) {
                if (row.email === SYSTEM_EMAIL) continue;
                const cfg = parseJsonSafe(row.dados_completos_json);
                if (cfg.is_system_config) continue;
                const tel = String(row.telefone_principal || cfg?.clinica?.whatsappClinica || '').replace(/\D/g, '');
                if (clean && tel && (tel === clean || tel.endsWith(clean) || clean.endsWith(tel))) {
                  if (cfg?.meta_whatsapp?.provider === 'meta_cloud' && cfg?.meta_whatsapp?.phone_number_id) {
                    phoneNumberId = String(cfg.meta_whatsapp.phone_number_id);
                    wabaId = String(cfg.meta_whatsapp.waba_id || '');
                  }
                  break;
                }
              }
            }
          }
        } catch (errSupa) {
          console.warn('[status-conexao] Aviso ao buscar Meta no Supabase:', errSupa);
        }
      }
    }

    if (phoneNumberId) {
      try {
        const metaRes = await fetch(META_OPS_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-demo-key': evoKey
          },
          body: JSON.stringify({
            action: 'status',
            phone_number_id: phoneNumberId,
            waba_id: wabaId
          }),
          cache: 'no-store'
        });
        const metaData = await metaRes.json().catch(() => ({ ok: false }));
        const connected = Boolean(metaData?.ok && metaData?.connected);
        return NextResponse.json(
          {
            state: connected ? 'open' : 'offline',
            rawState: metaData?.status || 'DISCONNECTED',
            isConnected: connected,
            provider: 'meta_cloud',
            qualityRating: metaData?.quality_rating || 'UNKNOWN',
            displayPhone: metaData?.display_phone_number || '',
            verifiedName: metaData?.verified_name || '',
            subscribed: Boolean(metaData?.subscribed)
          },
          { status: 200 }
        );
      } catch (errMeta) {
        console.error('[status-conexao] Erro ao consultar Meta Cloud API:', errMeta);
        return NextResponse.json(
          { state: 'offline', rawState: 'META_ERROR', isConnected: false, provider: 'meta_cloud' },
          { status: 200 }
        );
      }
    }

    // 2. Fallback legado: Evolution API (apenas para clínicas antigas ainda não migradas)
    if (!instanceName) {
      return NextResponse.json({ state: 'offline', rawState: 'NOT_CONNECTED', isConnected: false, provider: 'meta_cloud' }, { status: 200 });
    }

    const clean = instanceName.replace(/\D/g, '');
    const variants = [instanceName];
    if (clean) {
      if (!variants.includes(clean)) variants.push(clean);
      const with55 = clean.startsWith('55') ? clean : '55' + clean;
      const without55 = clean.startsWith('55') ? clean.slice(2) : clean;
      if (!variants.includes(with55)) variants.push(with55);
      if (!variants.includes(without55)) variants.push(without55);
    }

    let isConnected = false;
    let finalState = 'offline';

    for (const v of variants) {
      try {
        const res = await fetch(`${evoUrl}/instance/connectionState/${v}`, {
          method: 'GET',
          headers: { apikey: evoKey },
          cache: 'no-store'
        });

        if (res.ok) {
          const data = await res.json();
          const raw = data?.instance?.state || data?.state || data?.status || '';
          const s = String(raw).toLowerCase();
          if (s === 'open' || s === 'connected') {
            isConnected = true;
            finalState = 'open';
            break;
          } else if (s) {
            finalState = s;
          }
        }
      } catch {}
    }

    if (!isConnected) {
      try {
        const listRes = await fetch(`${evoUrl}/instance/fetchInstances`, {
          headers: { apikey: evoKey },
          cache: 'no-store'
        });
        if (listRes.ok) {
          const instances = await listRes.json();
          if (Array.isArray(instances)) {
            const match = instances.find((inst: any) => {
              const instName = String(inst.name || '').replace(/\D/g, '');
              const owner = String(inst.ownerJid || '').replace(/\D/g, '');
              return variants.some(v => {
                const vClean = v.replace(/\D/g, '');
                return (
                  (vClean && (instName === vClean || owner === vClean || owner.endsWith(vClean) || vClean.endsWith(owner))) ||
                  inst.name === v
                );
              });
            });

            if (match) {
              const status = String(match.connectionStatus || match.state || '').toLowerCase();
              if (status === 'open' || status === 'connected') {
                isConnected = true;
                finalState = 'open';
              } else if (status) {
                finalState = status;
              }
            }
          }
        }
      } catch (errList) {
        console.error('Erro fallback fetchInstances:', errList);
      }
    }

    return NextResponse.json(
      {
        state: isConnected ? 'open' : finalState === 'open' ? 'open' : 'offline',
        rawState: finalState,
        isConnected,
        provider: 'evolution'
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('Erro no status-conexao:', error);
    return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 });
  }
}
