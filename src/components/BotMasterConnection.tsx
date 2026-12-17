'use client';

import React, { useState, useEffect } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, Radio, ShieldCheck, Sparkles, Bot } from 'lucide-react';
import MetaIcon from '@/components/MetaIcon';
import MetaEmbeddedSignupButton, { MetaSignupPayload } from '@/components/MetaEmbeddedSignupButton';

interface BotStatus {
  canal: 'giovanna' | 'demo';
  label: string;
  provider: 'meta_cloud' | 'evolution_legacy';
  display_phone: string;
  waba_id: string;
  phone_number_id: string;
  coexistence: boolean;
  connected: boolean;
  status: string;
  quality_rating: string;
  verified_name: string;
  subscribed: boolean;
  error?: string;
}

export default function BotMasterConnection() {
  const [loading, setLoading] = useState(true);
  const [bots, setBots] = useState<{ giovanna: BotStatus; demo: BotStatus } | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [resubBusy, setResubBusy] = useState<'giovanna' | 'demo' | null>(null);

  const loadStatus = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/meta-bots', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data?.bots) {
        setBots(data.bots);
      }
    } catch (e) {
      console.error('Erro ao carregar status oficial dos robôs Meta:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleMetaOnboard = async (targetType: 'giovanna' | 'demo', payload: MetaSignupPayload) => {
    setFeedback(null);
    const res = await fetch('/api/admin/meta-bots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'onboard',
        targetType,
        code: payload.code || '',
        accessToken: payload.accessToken || '',
        wabaId: payload.wabaId || '',
        phoneNumberId: payload.phoneNumberId || '',
        coexistence: targetType === 'giovanna'
      })
    });
    const data = await res.json();
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || 'Falha ao conectar canal na API Oficial da Meta.');
    }
    const r = data.result || {};
    setFeedback({
      ok: true,
      text: `${targetType === 'giovanna' ? 'Giovanna (Atendimento IA Clínicas)' : 'Demonstração Gratuita'} conectada com sucesso na API Oficial da Meta! Número: ${r.display_phone || 'Verificado'} • Webhook assinado: ${r.subscribed ? 'SIM' : 'Verificar'}.`
    });
    await loadStatus();
  };

  const handleResubscribe = async (channel: 'giovanna' | 'demo', wabaId?: string) => {
    setResubBusy(channel);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/meta-bots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resubscribe',
          channel,
          wabaId: wabaId || ''
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Erro ao reassinar webhook.');
      }
      setFeedback({
        ok: true,
        text: `Webhook oficial da Meta reassinado com sucesso para ${channel === 'giovanna' ? 'Giovanna' : 'Demonstração Gratuita'}!`
      });
      await loadStatus();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Erro ao reassinar webhook.' });
    } finally {
      setResubBusy(null);
    }
  };

  const renderStatusPill = (bot?: BotStatus) => {
    if (!bot) {
      return (
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border bg-zinc-900 text-gray-400 border-zinc-700">
          Verificando...
        </span>
      );
    }
    if (bot.provider === 'meta_cloud' && bot.connected) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border bg-emerald-950/40 text-emerald-400 border-emerald-800/60">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Meta Oficial Conectado</span>
        </span>
      );
    }
    if (bot.provider === 'evolution_legacy') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border bg-amber-950/40 text-amber-300 border-amber-800/60">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{bot.connected ? 'Evolution Legado • Migrar p/ Meta' : 'Desconectado • Conectar Meta'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase border bg-red-950/40 text-red-400 border-red-800/60">
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Desconectado</span>
      </span>
    );
  };

  const gio = bots?.giovanna;
  const demo = bots?.demo;

  return (
    <div className="bg-[#121417] border border-[#27272a] rounded-2xl p-6 shadow-xl relative overflow-hidden mb-8">
      <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-[#0081FB] to-teal-500" />

      {/* CABEÇALHO DO PAINEL OFICIAL META */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#0081FB] to-[#0064E0] flex items-center justify-center text-white shadow">
              <MetaIcon className="w-5 h-5" />
            </span>
            <span>Robôs Oficiais — API Oficial da Meta</span>
          </h2>
          <p className="text-gray-400 text-xs mt-1">
            Gerencie e reconecte em 1 clique os dois canais oficiais da Atendimento IA Clínicas (Giovanna Comercial e Demonstração Gratuita).
          </p>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-300 hover:text-white bg-[#18181b] border border-[#27272a] px-3.5 py-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar Status</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-5 rounded-xl px-4 py-3 text-xs font-semibold border flex items-start gap-2 ${
            feedback.ok
              ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
              : 'bg-red-950/30 border-red-800/60 text-red-300'
          }`}
        >
          {feedback.ok ? <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* DOIS CARDS LADO A LADO: GIOVANNA + DEMONSTRAÇÃO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* CARD 1: GIOVANNA (81995462240) */}
        <div className="bg-[#0c0d0f] border border-[#27272a] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-blue-950/50 border border-blue-800/50 text-blue-400 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Giovanna • Atendimento IA Clínicas</h3>
                  <p className="text-xs font-mono text-gray-400">{gio?.display_phone || '+55 81 99546-2240'}</p>
                </div>
              </div>
              {renderStatusPill(gio)}
            </div>

            <p className="text-xs text-gray-400 leading-relaxed">
              Secretária comercial oficial no WhatsApp Business. Usa modo <strong className="text-blue-300">Coexistence da Meta</strong> (mantém o app WhatsApp Business ativo no seu celular).
            </p>

            {gio?.provider === 'meta_cloud' && (
              <div className="flex flex-wrap gap-2 text-[11px] font-mono text-gray-400 bg-[#121417] border border-[#27272a] rounded-lg px-3 py-2">
                <span>Phone ID: <strong className="text-gray-200">{gio.phone_number_id}</strong></span>
                <span>•</span>
                <span>Webhook: <strong className={gio.subscribed ? 'text-emerald-400' : 'text-amber-400'}>{gio.subscribed ? 'Assinado' : 'Pendente'}</strong></span>
                <span>•</span>
                <span>Qualidade: <strong className="text-emerald-400">{gio.quality_rating || 'GREEN'}</strong></span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#27272a]/70">
            <MetaEmbeddedSignupButton
              label={gio?.provider === 'meta_cloud' ? 'Reconectar Giovanna via Meta' : 'Conectar Giovanna na Meta (Coexistence)'}
              loadingLabel="Conectando Giovanna..."
              prefill={{
                businessName: 'Atendimento IA Clínicas',
                email: 'atendimentoia35@gmail.com',
                website: 'https://atendimentoiaclinicas.tech',
                phone: '5581995462240'
              }}
              onSuccess={payload => handleMetaOnboard('giovanna', payload)}
              onError={msg => setFeedback({ ok: false, text: msg })}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#0081FB] to-[#0064E0] hover:from-[#168BFF] hover:to-[#0057C8] disabled:opacity-50 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer"
            />
            {gio?.provider === 'meta_cloud' && (
              <button
                type="button"
                onClick={() => handleResubscribe('giovanna', gio.waba_id)}
                disabled={resubBusy === 'giovanna'}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-300 hover:text-white bg-blue-950/40 hover:bg-blue-900/50 border border-blue-800/50 px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                title="Reassina imediatamente os webhooks da Meta para este número"
              >
                <Radio className={`w-3.5 h-3.5 ${resubBusy === 'giovanna' ? 'animate-spin' : ''}`} />
                <span>Reassinar Webhook</span>
              </button>
            )}
          </div>
        </div>

        {/* CARD 2: DEMONSTRAÇÃO GRATUITA (81997183951) */}
        <div className="bg-[#0c0d0f] border border-[#27272a] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-teal-950/50 border border-teal-800/50 text-teal-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Demonstração Gratuita Personalizada</h3>
                  <p className="text-xs font-mono text-gray-400">{demo?.display_phone || '+55 81 9718-3951'}</p>
                </div>
              </div>
              {renderStatusPill(demo)}
            </div>

            <p className="text-xs text-gray-400 leading-relaxed">
              Número dedicado aos testes gratuitos de 15 minutos direto pelo site <span className="text-teal-300">/demonstracao</span>, operando 100% na Cloud API Oficial da Meta.
            </p>

            <div className="flex flex-wrap gap-2 text-[11px] font-mono text-gray-400 bg-[#121417] border border-[#27272a] rounded-lg px-3 py-2">
              <span>Phone ID: <strong className="text-gray-200">{demo?.phone_number_id || '1556004174254581'}</strong></span>
              <span>•</span>
              <span>Webhook: <strong className={demo?.subscribed ? 'text-emerald-400' : 'text-amber-400'}>{demo?.subscribed ? 'Assinado' : 'Verificar'}</strong></span>
              <span>•</span>
              <span>Qualidade: <strong className="text-emerald-400">{demo?.quality_rating || 'GREEN'}</strong></span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#27272a]/70">
            <button
              type="button"
              onClick={() => handleResubscribe('demo', demo?.waba_id)}
              disabled={resubBusy === 'demo'}
              className="flex-1 inline-flex items-center justify-center gap-2 text-xs font-bold text-teal-300 hover:text-white bg-teal-950/40 hover:bg-teal-900/50 border border-teal-800/50 px-4 py-2.5 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Radio className={`w-3.5 h-3.5 ${resubBusy === 'demo' ? 'animate-spin' : ''}`} />
              <span>{resubBusy === 'demo' ? 'Reassinando...' : 'Reassinar Webhook Meta'}</span>
            </button>

            <MetaEmbeddedSignupButton
              label="Reconectar via Meta"
              loadingLabel="Reconectando..."
              prefill={{
                businessName: 'Atendimento IA Clínicas',
                email: 'atendimentoia35@gmail.com',
                website: 'https://atendimentoiaclinicas.tech',
                phone: '5581997183951'
              }}
              onSuccess={payload => handleMetaOnboard('demo', payload)}
              onError={msg => setFeedback({ ok: false, text: msg })}
              className="inline-flex items-center justify-center gap-2 bg-[#18181b] hover:bg-[#27272a] border border-[#3f3f46] disabled:opacity-50 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
