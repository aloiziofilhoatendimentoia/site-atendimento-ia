'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Send,
  FileText,
  Plus,
  RefreshCw,
  Trash2,
  Link2,
  ShieldCheck,
  Sparkles,
  AlertCircle
} from 'lucide-react';

interface MetaTemplate {
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  components?: Array<{ type: string; text?: string }>;
}

interface MetaConfig {
  appId: string;
  configId: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhone: string;
  graphVersion: string;
}

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

export default function MetaCloudAdminPanel() {
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<MetaConfig>({
    appId: '1709522410535058',
    configId: '1688792766327060',
    wabaId: '29298212103180961',
    phoneNumberId: '1556004174254581',
    displayPhone: '+55 81 9718-3951',
    graphVersion: 'v25.0'
  });
  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [sdkReady, setSdkReady] = useState(false);

  // Embedded Signup state
  const [signupResult, setSignupResult] = useState<{
    code?: string;
    wabaId?: string;
    phoneNumberId?: string;
    event?: string;
  } | null>(null);

  // Envio de mensagem oficial (whatsapp_business_messaging)
  const [toPhone, setToPhone] = useState('558179066573');
  const [messageText, setMessageText] = useState(
    'Olá! Esta é uma confirmação oficial da Atendimento IA Clínicas enviada via WhatsApp Business Cloud API.'
  );
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ ok: boolean; text: string; wamid?: string } | null>(null);

  // Criação de modelo/template (whatsapp_business_management)
  const [tplName, setTplName] = useState('confirmacao_consulta_24h');
  const [tplCategory, setTplCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('UTILITY');
  const [tplLanguage, setTplLanguage] = useState('pt_BR');
  const [tplBody, setTplBody] = useState(
    'Olá {{1}}, lembramos da sua consulta na {{2}} amanhã às {{3}}. Podemos confirmar sua presença?'
  );
  const [tplExamples, setTplExamples] = useState('João Silva, Clínica Vida Plena, 14:30');
  const [creatingTpl, setCreatingTpl] = useState(false);
  const [tplFeedback, setTplFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    loadMetaData();
  }, []);

  useEffect(() => {
    // Escuta o retorno oficial do Embedded Signup (Coexistence)
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://www.facebook.com' && event.origin !== 'https://web.facebook.com') return;
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.type === 'WA_EMBEDDED_SIGNUP') {
          setSignupResult(prev => ({
            ...prev,
            event: data.event,
            wabaId: data.data?.waba_id || prev?.wabaId,
            phoneNumberId: data.data?.phone_number_id || prev?.phoneNumberId
          }));
        }
      } catch {}
    };
    window.addEventListener('message', onMessage);

    // Carregar SDK oficial da Meta para Embedded Signup
    if (window.FB) {
      setSdkReady(true);
    } else {
      window.fbAsyncInit = function () {
        window.FB.init({
          appId: config.appId,
          autoLogAppEvents: true,
          xfbml: true,
          version: config.graphVersion
        });
        setSdkReady(true);
      };

      if (!document.getElementById('facebook-jssdk')) {
        const script = document.createElement('script');
        script.id = 'facebook-jssdk';
        script.src = 'https://connect.facebook.net/pt_BR/sdk.js';
        script.async = true;
        script.defer = true;
        document.body.appendChild(script);
      }
    }

    return () => window.removeEventListener('message', onMessage);
  }, [config.appId, config.graphVersion]);

  async function loadMetaData() {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/meta');
      const data = await res.json();
      if (data?.config) setConfig(data.config);
      if (Array.isArray(data?.templates)) setTemplates(data.templates);
    } catch (e) {
      console.error('Erro ao carregar dados Meta:', e);
    } finally {
      setLoading(false);
    }
  }

  function handleLaunchEmbeddedSignup() {
    if (!window.FB) {
      alert('SDK oficial da Meta ainda está carregando. Aguarde 2 segundos e tente novamente.');
      return;
    }
    window.FB.login(
      (response: any) => {
        if (response?.authResponse?.code) {
          setSignupResult(prev => ({
            ...prev,
            code: response.authResponse.code
          }));
        }
      },
      {
        config_id: config.configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: {
          setup: {},
          featureType: 'whatsapp_business_app_onboarding',
          sessionInfoVersion: '3'
        }
      }
    );
  }

  async function handleSendOfficialMessage(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setSendFeedback(null);
    try {
      const res = await fetch('/api/admin/meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_message',
          to: toPhone,
          text: messageText,
          phoneNumberId: config.phoneNumberId
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar mensagem');
      setSendFeedback({
        ok: true,
        text: `Mensagem oficial entregue pela Meta Cloud API para ${data.to}!`,
        wamid: data.messageId || undefined
      });
    } catch (err: any) {
      setSendFeedback({ ok: false, text: err.message });
    } finally {
      setSending(false);
    }
  }

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    setCreatingTpl(true);
    setTplFeedback(null);
    try {
      const examplesArr = tplExamples
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/admin/meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_template',
          name: tplName,
          category: tplCategory,
          language: tplLanguage,
          bodyText: tplBody,
          examples: examplesArr
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar modelo na Meta');
      setTplFeedback({
        ok: true,
        text: `Modelo "${data.name}" criado com sucesso na Meta! (ID: ${data.templateId || 'OK'} • Status: ${data.status})`
      });
      await loadMetaData();
    } catch (err: any) {
      setTplFeedback({ ok: false, text: err.message });
    } finally {
      setCreatingTpl(false);
    }
  }

  async function handleDeleteTemplate(name: string) {
    if (!confirm(`Excluir o modelo "${name}" da conta WhatsApp Business da Meta?`)) return;
    try {
      const res = await fetch('/api/admin/meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_template', name })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir modelo');
      await loadMetaData();
    } catch (err: any) {
      alert(err.message);
    }
  }

  function renderStatusBadge(status: string) {
    const st = (status || '').toUpperCase();
    if (st === 'APPROVED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-950/50 text-emerald-400 border border-emerald-800/60">
          APROVADO
        </span>
      );
    }
    if (st === 'PENDING' || st === 'IN_APPEAL') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-950/40 text-amber-300 border border-amber-800/60">
          EM ANÁLISE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-950/40 text-red-400 border border-red-800/60">
        {st || 'DESCONHECIDO'}
      </span>
    );
  }

  return (
    <div className="p-6 space-y-8">
      {/* BLOCO 1: STATUS DA CONEXÃO + EMBEDDED SIGNUP COEXISTENCE */}
      <div className="bg-[#0c0d0f] border border-blue-900/40 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center space-x-2 text-blue-400 text-xs font-bold uppercase tracking-wider bg-blue-950/40 border border-blue-800/50 px-3 py-1 rounded-full">
            <ShieldCheck className="w-4 h-4" />
            <span>API Oficial da Meta • WhatsApp Cloud API {config.graphVersion}</span>
          </div>
          <h3 className="text-xl font-extrabold text-white">
            Integração Provedor de Tecnologia & Cadastro Incorporado (Coexistence)
          </h3>
          <p className="text-xs text-gray-400 max-w-2xl">
            Número ativo: <strong className="text-emerald-400 font-mono">{config.displayPhone}</strong> • WABA ID:{' '}
            <span className="font-mono text-gray-300">{config.wabaId}</span> • Phone ID:{' '}
            <span className="font-mono text-gray-300">{config.phoneNumberId}</span> • Config ID:{' '}
            <span className="font-mono text-gray-300">{config.configId}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleLaunchEmbeddedSignup}
          disabled={!sdkReady}
          className="inline-flex items-center justify-center space-x-2 bg-[#1877F2] hover:bg-[#166fe5] disabled:opacity-50 text-white font-bold text-sm px-5 py-3 rounded-xl shadow-lg shadow-blue-950/50 transition-all cursor-pointer shrink-0"
        >
          <Link2 className="w-4 h-4" />
          <span>Conectar WhatsApp Business (Meta Coexistence)</span>
        </button>
      </div>

      {signupResult && (
        <div className="bg-emerald-950/30 border border-emerald-800/50 rounded-xl p-4 text-xs text-emerald-300 space-y-1">
          <div className="font-bold flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Retorno oficial do Cadastro Incorporado da Meta recebido!</span>
          </div>
          {signupResult.wabaId && (
            <div>
              WABA ID: <span className="font-mono text-white">{signupResult.wabaId}</span>
            </div>
          )}
          {signupResult.phoneNumberId && (
            <div>
              Phone Number ID: <span className="font-mono text-white">{signupResult.phoneNumberId}</span>
            </div>
          )}
          {signupResult.code && (
            <div className="truncate">
              OAuth Code: <span className="font-mono text-white">{signupResult.code.slice(0, 48)}...</span>
            </div>
          )}
        </div>
      )}

      {/* GRID PRINCIPAL: ENVIO DE MENSAGEM (VÍDEO 1) + CRIADOR DE MODELOS (VÍDEO 2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* BLOCO 2: ENVIO DE MENSAGEM OFICIAL */}
        <form
          onSubmit={handleSendOfficialMessage}
          className="bg-[#0c0d0f] border border-[#27272a] rounded-2xl p-6 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-950/50 border border-emerald-800/50 text-emerald-400 flex items-center justify-center">
                  <Send className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-white text-sm">Enviar Mensagem Oficial</h4>
                  <p className="text-[11px] text-gray-500 font-mono">whatsapp_business_messaging</p>
                </div>
              </div>
              <span className="text-[10px] font-bold uppercase text-emerald-400 bg-emerald-950/40 px-2 py-1 rounded border border-emerald-900/50">
                Cloud API Real
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-400 mb-1.5">
                WhatsApp de Destino (com DDI 55)
              </label>
              <input
                type="text"
                value={toPhone}
                onChange={e => setToPhone(e.target.value)}
                placeholder="558179066573"
                required
                className="w-full bg-[#121417] border border-[#27272a] rounded-xl px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-400 mb-1.5">Conteúdo da Mensagem</label>
              <textarea
                rows={4}
                value={messageText}
                onChange={e => setMessageText(e.target.value)}
                required
                className="w-full bg-[#121417] border border-[#27272a] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 resize-none"
              />
            </div>

            {sendFeedback && (
              <div
                className={`rounded-xl p-3 text-xs border flex items-start space-x-2 ${
                  sendFeedback.ok
                    ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300'
                    : 'bg-red-950/30 border-red-800/50 text-red-300'
                }`}
              >
                {sendFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 break-all">
                  <div className="font-bold">{sendFeedback.text}</div>
                  {sendFeedback.wamid && (
                    <div className="font-mono text-[11px] text-emerald-400/90">ID Meta: {sendFeedback.wamid}</div>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={sending}
            className="w-full inline-flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm py-3 rounded-xl transition-all cursor-pointer"
          >
            {sending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{sending ? 'Enviando pela Meta...' : 'Enviar Mensagem via Meta Cloud API'}</span>
          </button>
        </form>

        {/* BLOCO 3: CRIADOR DE MODELOS / TEMPLATES */}
        <form
          onSubmit={handleCreateTemplate}
          className="bg-[#0c0d0f] border border-[#27272a] rounded-2xl p-6 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-9 h-9 rounded-xl bg-purple-950/50 border border-purple-800/50 text-purple-400 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-white text-sm">Criar Modelo de Mensagem (Template)</h4>
                  <p className="text-[11px] text-gray-500 font-mono">whatsapp_business_management</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTplName(`confirmacao_consulta_${Math.floor(100 + Math.random() * 899)}`);
                  setTplCategory('UTILITY');
                  setTplLanguage('pt_BR');
                  setTplBody(
                    'Olá {{1}}, passando para confirmar sua consulta na {{2}} amanhã às {{3}}. Você confirma presença?'
                  );
                  setTplExamples('João Silva, Clínica Vida Plena, 14:30');
                }}
                className="inline-flex items-center space-x-1 text-[11px] font-bold text-purple-300 hover:text-purple-200 bg-purple-950/40 border border-purple-800/50 px-2.5 py-1 rounded-lg cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Sugerir Confirmação</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-bold text-gray-400 mb-1">Nome do Modelo</label>
                <input
                  type="text"
                  value={tplName}
                  onChange={e => setTplName(e.target.value)}
                  placeholder="confirmacao_consulta_24h"
                  required
                  className="w-full bg-[#121417] border border-[#27272a] rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 mb-1">Categoria</label>
                <select
                  value={tplCategory}
                  onChange={e => setTplCategory(e.target.value as any)}
                  className="w-full bg-[#121417] border border-[#27272a] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="UTILITY">UTILITY (Utilidade)</option>
                  <option value="MARKETING">MARKETING</option>
                  <option value="AUTHENTICATION">AUTHENTICATION</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 mb-1">Idioma</label>
                <select
                  value={tplLanguage}
                  onChange={e => setTplLanguage(e.target.value)}
                  className="w-full bg-[#121417] border border-[#27272a] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="pt_BR">pt_BR (Português BR)</option>
                  <option value="en_US">en_US (English)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-400 mb-1">Texto do Modelo (use {'{{1}}'}, {'{{2}}'}...)</label>
              <textarea
                rows={3}
                value={tplBody}
                onChange={e => setTplBody(e.target.value)}
                required
                className="w-full bg-[#121417] border border-[#27272a] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-purple-500 resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-400 mb-1">
                Exemplos das variáveis (separados por vírgula)
              </label>
              <input
                type="text"
                value={tplExamples}
                onChange={e => setTplExamples(e.target.value)}
                placeholder="João Silva, Clínica Vida Plena, 14:30"
                className="w-full bg-[#121417] border border-[#27272a] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
              />
            </div>

            {tplFeedback && (
              <div
                className={`rounded-xl p-3 text-xs border flex items-start space-x-2 ${
                  tplFeedback.ok
                    ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300'
                    : 'bg-red-950/30 border-red-800/50 text-red-300'
                }`}
              >
                {tplFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="font-bold">{tplFeedback.text}</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={creatingTpl}
            className="w-full inline-flex items-center justify-center space-x-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold text-sm py-3 rounded-xl transition-all cursor-pointer"
          >
            {creatingTpl ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{creatingTpl ? 'Criando na Meta...' : 'Criar Modelo (Template) na Meta'}</span>
          </button>
        </form>
      </div>

      {/* BLOCO 4: LISTA DE MODELOS OFICIAIS DA CONTA WABA */}
      <div className="bg-[#0c0d0f] border border-[#27272a] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#27272a] flex items-center justify-between">
          <div>
            <h4 className="font-bold text-white text-sm">Modelos de Mensagem da Conta Oficial ({templates.length})</h4>
            <p className="text-[11px] text-gray-500">Sincronizado em tempo real com a Meta Graph API ({config.wabaId})</p>
          </div>
          <button
            type="button"
            onClick={loadMetaData}
            disabled={loading}
            className="inline-flex items-center space-x-1.5 text-xs font-bold text-gray-300 hover:text-white bg-[#18181b] border border-[#27272a] px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sincronizar Meta</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#121417] border-b border-[#27272a]">
                <th className="py-3 px-6 text-xs font-bold text-gray-400 uppercase">Modelo</th>
                <th className="py-3 px-6 text-xs font-bold text-gray-400 uppercase">Categoria</th>
                <th className="py-3 px-6 text-xs font-bold text-gray-400 uppercase">Idioma</th>
                <th className="py-3 px-6 text-xs font-bold text-gray-400 uppercase">Status Meta</th>
                <th className="py-3 px-6 text-xs font-bold text-gray-400 uppercase">Conteúdo</th>
                <th className="py-3 px-6 text-xs font-bold text-gray-400 uppercase w-20">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272a]/50">
              {templates.map(t => {
                const bodyComp = t.components?.find(c => c.type === 'BODY');
                return (
                  <tr key={t.id} className="hover:bg-[#18181b]/60">
                    <td className="py-3 px-6 font-mono text-xs text-purple-300 font-bold">{t.name}</td>
                    <td className="py-3 px-6 text-xs text-gray-300">{t.category}</td>
                    <td className="py-3 px-6 text-xs font-mono text-gray-400">{t.language}</td>
                    <td className="py-3 px-6">{renderStatusBadge(t.status)}</td>
                    <td className="py-3 px-6 text-xs text-gray-300 max-w-md truncate">
                      {bodyComp?.text || '—'}
                    </td>
                    <td className="py-3 px-6">
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(t.name)}
                        className="p-1.5 rounded bg-red-950/30 text-red-400 border border-red-900/50 hover:bg-red-900/60 cursor-pointer"
                        title="Excluir modelo na Meta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && templates.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-gray-500">
                    Nenhum modelo encontrado ainda. Crie o primeiro acima!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
