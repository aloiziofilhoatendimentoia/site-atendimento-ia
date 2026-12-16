import { SupabaseClient } from '@supabase/supabase-js';

const TABLE_DEMO = 'demo_sessoes';
const RECENT_EXPIRY_WINDOW_MS = 2 * 60 * 60 * 1000; // Só dispara proativamente para sessões expiradas há no máximo 2h

export function buildDemoExpiryMessage(nomeClinica: string, nomeSecretaria: string): string {
  return `⏳ *Sua demonstração gratuita personalizada da ${nomeClinica} chegou ao fim!*\n\nGostou de ver a *${nomeSecretaria}* atendendo seus pacientes 24 horas por dia, realizando agendamentos no Google Agenda e enviando resumos automáticos para sua recepção? 😊\n\n🚀 *Clique abaixo para contratar e ativar na sua clínica hoje mesmo:*\nhttps://atendimentoiaclinicas.tech/pagamento\n\nSe preferir tirar alguma dúvida com nossa equipe comercial, fale com a Giovanna no WhatsApp: (81) 99546-2240.`;
}

async function sendEvolutionDemoMessage(patientPhone: string, text: string): Promise<boolean> {
  const cleanNumber = String(patientPhone || '').replace(/@s\.whatsapp\.net$/i, '').replace(/\D/g, '');
  if (!cleanNumber) return false;

  const gatewayKey = process.env.EVOLUTION_API_KEY || 'atendimentoia_mestre_evolution_2026';
  const metaGatewayUrl =
    process.env.META_DEMO_SEND_URL || 'https://n8n.atendimentoiaclinicas.tech/webhook/meta-send-message';

  // Disparo oficial via Meta Cloud API (gateway protegido no n8n — sem expor o token permanente da Meta no código)
  const res = await fetch(metaGatewayUrl, {
    method: 'POST',
    headers: {
      'x-demo-key': gatewayKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      to: cleanNumber,
      text
    })
  });

  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    console.error(`[Demo Expiry] Falha Meta Cloud API gateway (${cleanNumber}) HTTP ${res.status}:`, errTxt.slice(0, 200));
    return false;
  }

  return true;
}

/**
 * Reivindica atomicamente o direito de notificar o encerramento de uma sessão (evita 100% envios duplicados
 * mesmo que o cron, a página /demonstracao e uma mensagem no WhatsApp disparem no mesmo segundo).
 */
export async function claimDemoExpiryNotification(
  supabase: SupabaseClient,
  sessionId: number,
  currentStatus?: string
): Promise<boolean> {
  const nextStatus = currentStatus === 'replaced' ? 'replaced' : 'expired';
  const { data, error } = await supabase
    .from(TABLE_DEMO)
    .update({
      status: nextStatus,
      expiry_notified: true
    })
    .eq('id', sessionId)
    .eq('expiry_notified', false)
    .select('id');

  if (error) {
    console.error(`[Demo Expiry] Erro no lock atômico sessão #${sessionId}:`, error);
    return false;
  }

  return Array.isArray(data) && data.length > 0;
}

/**
 * Varre todas as sessões de demonstração que já passaram do horário limite (15 min ou 25s após a 20ª msg),
 * que tiveram pelo menos 1 interação no WhatsApp e ainda não receberam a mensagem final, e dispara
 * automaticamente via Evolution API.
 */
export async function processExpiredDemoSessions(
  supabase: SupabaseClient,
  onlySessionId?: number
): Promise<{ checked: number; notified: number[]; skipped: number }> {
  const nowIso = new Date().toISOString();
  const minWindowIso = new Date(Date.now() - RECENT_EXPIRY_WINDOW_MS).toISOString();

  let query = supabase
    .from(TABLE_DEMO)
    .select('id, whatsapp_lead, nome_clinica, nome_secretaria, status, mensagens_enviadas, expires_at, expiry_notified')
    .eq('expiry_notified', false)
    .neq('status', 'replaced')
    .lte('expires_at', nowIso)
    .order('expires_at', { ascending: true })
    .limit(30);

  if (onlySessionId) {
    query = query.eq('id', onlySessionId);
  }

  const { data: candidates, error } = await query;

  if (error || !Array.isArray(candidates)) {
    if (error) console.error('[Demo Expiry] Erro ao buscar sessões expiradas:', error);
    return { checked: 0, notified: [], skipped: 0 };
  }

  const notified: number[] = [];
  let skipped = 0;

  for (const sess of candidates) {
    const msgs = Number(sess.mensagens_enviadas || 0);
    const expiredTooLongAgo = new Date(sess.expires_at).getTime() < new Date(minWindowIso).getTime();

    // Sessões muito antigas (>2h) ou que nunca abriram o WhatsApp (0 msgs): apenas encerra sem enviar spam tardio
    if (expiredTooLongAgo || msgs <= 0) {
      await claimDemoExpiryNotification(supabase, sess.id, sess.status);
      skipped++;
      continue;
    }

    // Lock atômico para impedir envio duplo
    const claimed = await claimDemoExpiryNotification(supabase, sess.id, sess.status);
    if (!claimed) {
      skipped++;
      continue;
    }

    const msgText = buildDemoExpiryMessage(sess.nome_clinica, sess.nome_secretaria);
    const sent = await sendEvolutionDemoMessage(sess.whatsapp_lead, msgText);
    if (sent) {
      notified.push(sess.id);
    } else {
      // Se houve falha temporária de rede na Evolution, libera para o cron tentar novamente no próximo minuto
      await supabase
        .from(TABLE_DEMO)
        .update({ expiry_notified: false })
        .eq('id', sess.id);
    }
  }

  return { checked: candidates.length, notified, skipped };
}
