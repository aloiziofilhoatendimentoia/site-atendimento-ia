'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Logo from '@/components/Logo';
import {
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Clock,
  CheckCircle,
  AlertTriangle,
  Plus,
  Trash2,
  Smartphone,
  Monitor,
  Stethoscope,
  MessageCircle,
  Loader2,
  ShieldCheck,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import {
  TipoClinicaDemo,
  ProfissionalDemo,
  DEMO_AREA_PRESETS,
  DEMO_DURATION_MINUTES,
  DEMO_MAX_MESSAGES
} from '@/lib/demo-presets';

const NOMES_SECRETARIA_SUGERIDOS = ['Sofia', 'Clara', 'Giovanna', 'Helena', 'Beatriz', 'Júlia'];

interface ActiveDemoSession {
  sessionId: number;
  nomeClinica: string;
  nomeSecretaria: string;
  tipoClinica: TipoClinicaDemo;
  expiresAt: string;
  whatsappAppUrl: string;
  whatsappWebUrl: string;
  mensagensEnviadas: number;
  maxMensagens: number;
  isVip?: boolean;
}

function formatBrPhoneInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function DemonstracaoPage() {
  const [isMobile, setIsMobile] = useState(false);

  // Campos do formulário (WhatsApp, Nome da Clínica, Secretária, Tipo, Profissionais e Especialidades)
  const [whatsapp, setWhatsapp] = useState('');
  const [nomeClinica, setNomeClinica] = useState('');
  const [nomeSecretaria, setNomeSecretaria] = useState('Sofia');
  const [tipoClinica, setTipoClinica] = useState<TipoClinicaDemo>('medica');
  const [profissionais, setProfissionais] = useState<ProfissionalDemo[]>([
    { nome: '', especialidade: '' }
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cooldownInfo, setCooldownInfo] = useState<{ message: string; remainingHours?: number } | null>(null);

  // Sessão ativa
  const [activeSession, setActiveSession] = useState<ActiveDemoSession | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isExpired, setIsExpired] = useState(false);

  const areaPreset = DEMO_AREA_PRESETS[tipoClinica] || DEMO_AREA_PRESETS.medica;

  // Detectar celular vs computador
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const ua = navigator.userAgent || '';
      setIsMobile(/android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(ua.toLowerCase()));

      // Restaurar sessão ativa se o visitante voltar à aba dentro dos 15 minutos
      const savedId = window.localStorage.getItem('demo_active_session_id');
      if (savedId) {
        fetch(`/api/demo/status?session_id=${encodeURIComponent(savedId)}`)
          .then(res => (res.ok ? res.json() : null))
          .then(data => {
            if (data && data.sessionId && data.status === 'active' && data.remainingSeconds > 0) {
              setActiveSession({
                sessionId: data.sessionId,
                nomeClinica: data.nomeClinica,
                nomeSecretaria: data.nomeSecretaria,
                tipoClinica: data.tipoClinica || 'medica',
                expiresAt: data.expiresAt,
                whatsappAppUrl: data.whatsappAppUrl,
                whatsappWebUrl: data.whatsappWebUrl,
                mensagensEnviadas: data.mensagensEnviadas || 0,
                maxMensagens: data.maxMensagens || DEMO_MAX_MESSAGES
              });
              setRemainingSeconds(data.remainingSeconds);
              setIsExpired(false);
            } else {
              window.localStorage.removeItem('demo_active_session_id');
            }
          })
          .catch(() => {});
      }
    }
  }, []);

  // Cronômetro regressivo 1s + sincronização com servidor a cada 15s
  useEffect(() => {
    if (!activeSession) return;

    let triggeredExpirySync = false;

    const updateTimer = () => {
      const diff = Math.floor((new Date(activeSession.expiresAt).getTime() - Date.now()) / 1000);
      if (diff <= 0) {
        setRemainingSeconds(0);
        setIsExpired(true);
        if (!triggeredExpirySync) {
          triggeredExpirySync = true;
          fetch(`/api/demo/status?session_id=${encodeURIComponent(String(activeSession.sessionId))}`).catch(() => {});
        }
      } else {
        setRemainingSeconds(diff);
      }
    };

    updateTimer();
    const tick = setInterval(updateTimer, 1000);

    const sync = setInterval(() => {
      fetch(`/api/demo/status?session_id=${encodeURIComponent(String(activeSession.sessionId))}`)
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (!data) return;
          setActiveSession(prev =>
            prev
              ? {
                  ...prev,
                  mensagensEnviadas: data.mensagensEnviadas ?? prev.mensagensEnviadas
                }
              : null
          );
          if (data.status === 'expired' || data.remainingSeconds <= 0) {
            setRemainingSeconds(0);
            setIsExpired(true);
          }
        })
        .catch(() => {});
    }, 15000);

    return () => {
      clearInterval(tick);
      clearInterval(sync);
    };
  }, [activeSession?.sessionId, activeSession?.expiresAt]);

  const addProfissional = () => {
    if (profissionais.length >= 6) return;
    setProfissionais([...profissionais, { nome: '', especialidade: '' }]);
  };

  const removeProfissional = (index: number) => {
    if (profissionais.length <= 1) return;
    setProfissionais(profissionais.filter((_, i) => i !== index));
  };

  const updateProfissional = (index: number, field: keyof ProfissionalDemo, val: string) => {
    const next = [...profissionais];
    next[index] = { ...next[index], [field]: val };
    setProfissionais(next);
  };

  const toggleEspecialidadeChip = (index: number, esp: string) => {
    const atual = profissionais[index]?.especialidade || '';
    const partes = atual
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const exists = partes.some(p => p.toLowerCase() === esp.toLowerCase());
    const nextPartes = exists ? partes.filter(p => p.toLowerCase() !== esp.toLowerCase()) : [...partes, esp];
    updateProfissional(index, 'especialidade', nextPartes.join(', '));
  };

  const handleStartDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCooldownInfo(null);

    const digits = whatsapp.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 11) {
      setError('Informe um WhatsApp válido com DDD (ex: (81) 99999-9999).');
      return;
    }
    if (nomeClinica.trim().length < 2) {
      setError('Informe o nome da sua clínica.');
      return;
    }
    if (nomeSecretaria.trim().length < 2) {
      setError('Escolha ou digite o nome da secretária IA.');
      return;
    }

    const validProfs = profissionais.filter(p => p.nome.trim() || p.especialidade.trim());
    if (validProfs.length === 0) {
      setError('Informe pelo menos 1 profissional e especialidade para personalizar a demonstração.');
      return;
    }

    setLoading(true);

    // Pré-abrir aba em branco no clique do usuário (evita bloqueador de pop-up em navegadores desktop/iOS)
    let popupWin: Window | null = null;
    if (typeof window !== 'undefined') {
      try {
        popupWin = window.open('', '_blank');
      } catch {
        popupWin = null;
      }
    }

    try {
      const res = await fetch('/api/demo/criar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatsapp: digits,
          nomeClinica: nomeClinica.trim(),
          nomeSecretaria: nomeSecretaria.trim(),
          tipoClinica,
          profissionais: validProfs
        })
      });

      const data = await res.json();

      if (!res.ok) {
        if (popupWin && !popupWin.closed) popupWin.close();
        if (res.status === 429 && data.cooldownActive) {
          setCooldownInfo({ message: data.error, remainingHours: data.remainingHours });
        } else {
          setError(data.error || 'Não foi possível iniciar a demonstração.');
        }
        setLoading(false);
        return;
      }

      const sessionObj: ActiveDemoSession = {
        sessionId: data.sessionId,
        nomeClinica: data.nomeClinica,
        nomeSecretaria: data.nomeSecretaria,
        tipoClinica: data.tipoClinica || tipoClinica,
        expiresAt: data.expiresAt,
        whatsappAppUrl: data.whatsappAppUrl,
        whatsappWebUrl: data.whatsappWebUrl,
        mensagensEnviadas: data.mensagensEnviadas || 0,
        maxMensagens: data.maxMensagens || DEMO_MAX_MESSAGES,
        isVip: data.isVip
      };

      setActiveSession(sessionObj);
      setIsExpired(false);
      const diff = Math.max(0, Math.floor((new Date(data.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSeconds(diff);

      if (typeof window !== 'undefined') {
        window.localStorage.setItem('demo_active_session_id', String(data.sessionId));
      }

      // Redirecionar a aba aberta para o WhatsApp (App no celular ou link universal no computador)
      const targetUrl = isMobile ? data.whatsappAppUrl : data.whatsappWebUrl;
      if (popupWin && !popupWin.closed) {
        popupWin.location.href = targetUrl;
      } else if (isMobile && typeof window !== 'undefined') {
        window.location.href = data.whatsappAppUrl;
      }
    } catch (err: any) {
      if (popupWin && !popupWin.closed) popupWin.close();
      setError('Erro de conexão ao iniciar a demonstração. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const resetForNewTest = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('demo_active_session_id');
    }
    setActiveSession(null);
    setIsExpired(false);
    setRemainingSeconds(0);
    setCooldownInfo(null);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#08090a] text-gray-100 font-sans flex flex-col items-center pt-6 pb-16 px-4">
      {/* HEADER */}
      <div className="w-full max-w-4xl flex items-center justify-between mb-8">
        <Link
          href="/"
          className="inline-flex items-center text-xs sm:text-sm text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Voltar ao site
        </Link>
        <Logo size="md" />
        <Link
          href="/pagamento"
          className="text-xs font-bold text-teal-400 hover:text-teal-300 border border-teal-800/60 bg-teal-950/30 px-3 py-1.5 rounded-lg transition-colors"
        >
          Assinar Plano
        </Link>
      </div>

      {/* TÍTULO */}
      <div className="text-center max-w-2xl mb-8">
        <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Teste ao vivo no WhatsApp • 100% Gratuito</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight mb-3">
          Demonstração Gratuita <span className="text-teal-400">Personalizada</span>
        </h1>
        <p className="text-sm sm:text-base text-gray-400 leading-relaxed">
          Configure em <strong>20 segundos</strong> e converse no WhatsApp com a secretária virtual atendendo com o nome da sua clínica durante <strong>{DEMO_DURATION_MINUTES} minutos</strong> — sem cadastro e sem cartão.
        </p>
      </div>

      {/* TELA DE BLOQUEIO 24H */}
      {cooldownInfo && !activeSession && (
        <div className="w-full max-w-2xl bg-[#111317] border border-amber-800/50 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-950/50 border border-amber-700/50 flex items-center justify-center text-amber-400">
            <Clock className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white mb-2">Demonstração já utilizada neste WhatsApp</h2>
            <p className="text-sm text-gray-300 leading-relaxed">{cooldownInfo.message}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              href="/pagamento"
              className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm shadow-lg transition-all"
            >
              Contratar / Assinar Plano Agora
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
            <a
              href="https://api.whatsapp.com/send?phone=5581995462240&text=Ol%C3%A1!%20Fiz%20a%20demonstra%C3%A7%C3%A3o%20gratuita%20e%20tenho%20d%C3%BAvidas%20sobre%20como%20contratar."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center px-5 py-3.5 rounded-xl bg-[#1a1d24] hover:bg-[#222630] border border-[#2c313d] text-gray-200 font-semibold text-sm transition-all"
            >
              <MessageCircle className="w-4 h-4 mr-2 text-emerald-400" />
              Falar com Consultora
            </a>
          </div>
          <button
            type="button"
            onClick={() => setCooldownInfo(null)}
            className="text-xs text-gray-500 hover:text-gray-300 underline cursor-pointer"
          >
            Testar com outro número de WhatsApp
          </button>
        </div>
      )}

      {/* TELA DE SESSÃO ATIVA / EXPIRADA */}
      {activeSession && (
        <div className="w-full max-w-2xl space-y-6">
          <div
            className={`rounded-2xl p-6 sm:p-8 border shadow-2xl ${
              isExpired
                ? 'bg-[#121318] border-teal-600/60'
                : 'bg-[#111317] border-emerald-800/60'
            }`}
          >
            {!isExpired ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#23262f]">
                  <div>
                    <span className="inline-flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/50 border border-emerald-800/50 px-2.5 py-1 rounded-full mb-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Demonstração Ativa</span>
                    </span>
                    <h2 className="text-xl font-bold text-white">{activeSession.nomeClinica}</h2>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Secretária IA: <strong className="text-teal-300">{activeSession.nomeSecretaria}</strong> • Mensagens usadas:{' '}
                      <strong className="text-white">
                        {activeSession.mensagensEnviadas}/{activeSession.maxMensagens}
                      </strong>
                    </p>
                  </div>

                  <div className="bg-[#090a0d] border border-emerald-900/50 rounded-xl px-5 py-3 text-center shrink-0">
                    <span className="text-[10px] uppercase tracking-widest text-gray-500 block font-bold">
                      Tempo Restante
                    </span>
                    <span className="text-3xl font-mono font-extrabold text-emerald-400">
                      {formatCountdown(remainingSeconds)}
                    </span>
                  </div>
                </div>

                {/* BOTÕES GARANTIDOS PARA CELULAR E WHATSAPP WEB (COMPUTADOR) */}
                <div className="py-6 space-y-3">
                  <p className="text-sm text-gray-300 font-medium">
                    Escolha abaixo como deseja abrir o WhatsApp agora (a frase inicial já vai preenchida — basta clicar em <strong>Enviar</strong>!):
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <a
                      href={activeSession.whatsappAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center space-x-2.5 py-4 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-950/50 transition-all"
                    >
                      <Smartphone className="w-5 h-5 shrink-0" />
                      <span>Abrir no WhatsApp (Celular / App)</span>
                      <ExternalLink className="w-4 h-4 shrink-0 opacity-80" />
                    </a>

                    <a
                      href={activeSession.whatsappWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center space-x-2.5 py-4 px-5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold text-sm shadow-lg transition-all border border-teal-500/40"
                    >
                      <Monitor className="w-5 h-5 shrink-0" />
                      <span>Abrir no WhatsApp Web (PC)</span>
                      <ExternalLink className="w-4 h-4 shrink-0 opacity-80" />
                    </a>
                  </div>

                  <p className="text-xs text-gray-500 text-center">
                    WhatsApp de demonstração: <strong className="text-gray-300">(81) 99718-3951</strong> • Use o mesmo número de WhatsApp que você informou no formulário.
                  </p>
                </div>

                {/* ROTEIRO UAU DO QUE TESTAR */}
                <div className="bg-[#0b0d11] border border-[#23262f] rounded-xl p-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-teal-400">
                    O que testar nos próximos {DEMO_DURATION_MINUTES} minutos:
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-sm text-gray-300">
                    <li className="flex items-start space-x-2">
                      <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Pergunte sobre <strong>valores, convênios, endereço ou especialidades</strong> (pode até mandar um <strong>áudio</strong>!).</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Simule um <strong>agendamento real</strong> — a IA verifica horários disponíveis, agenda no Google Agenda e ainda envia no seu WhatsApp a <strong>Visão da Recepção</strong>!</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Peça para <strong>falar com um atendente humano</strong> para ver o resumo automático que sua recepção receberia (sem travar o seu teste!).</span>
                    </li>
                  </ul>
                </div>

                {/* CTA SEMPRE DISPONÍVEL */}
                <div className="mt-6 pt-6 border-t border-[#23262f] flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-xs text-gray-400">
                    Aprovou a <strong className="text-white">{activeSession.nomeSecretaria}</strong> atendendo sua clínica?
                  </div>
                  <Link
                    href="/pagamento"
                    className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3 rounded-xl bg-white hover:bg-gray-100 text-[#004A7F] font-extrabold text-sm shadow-lg transition-all"
                  >
                    Contratar / Assinar Plano
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Link>
                </div>
              </>
            ) : (
              /* CARD DE EXPIRAÇÃO COM BOTÃO DESTACADO DE CONTRATAR */
              <div className="text-center py-4 space-y-5">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-teal-950/60 border border-teal-600/50 flex items-center justify-center text-teal-400">
                  <Sparkles className="w-8 h-8" />
                </div>
                <div>
                  <span className="inline-block text-xs font-bold uppercase tracking-wider text-amber-400 bg-amber-950/50 border border-amber-800/50 px-3 py-1 rounded-full mb-3">
                    Tempo de Demonstração Encerrado
                  </span>
                  <h2 className="text-2xl font-extrabold text-white mb-2">
                    Gostou de ver a {activeSession.nomeSecretaria} atendendo a {activeSession.nomeClinica}?
                  </h2>
                  <p className="text-sm text-gray-400 max-w-lg mx-auto leading-relaxed">
                    Agora você já viu na prática como sua clínica pode responder pacientes em segundos, 24 horas por dia, com agendamento automático no Google Agenda e confirmação de consultas 24h antes.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                  <Link
                    href="/pagamento"
                    className="inline-flex items-center justify-center px-8 py-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-white font-extrabold text-base shadow-xl shadow-teal-950/60 transition-all transform hover:-translate-y-0.5"
                  >
                    Contratar / Assinar Plano Agora
                    <ArrowRight className="w-5 h-5 ml-2" />
                  </Link>
                </div>

                <div className="pt-2 flex items-center justify-center gap-4 text-xs text-gray-500">
                  <a
                    href="https://api.whatsapp.com/send?phone=5581995462240&text=Ol%C3%A1!%20Acabei%20de%20testar%20a%20demonstra%C3%A7%C3%A3o%20gratuita%20e%20quero%20tirar%20uma%20d%C3%BAvida."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-400 hover:underline"
                  >
                    Falar com consultora no WhatsApp
                  </a>
                  {activeSession.isVip && (
                    <button
                      type="button"
                      onClick={resetForNewTest}
                      className="inline-flex items-center text-purple-400 hover:text-purple-300 underline cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 mr-1" />
                      Iniciar novo teste (VIP)
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {activeSession.isVip && !isExpired && (
            <div className="text-center">
              <button
                type="button"
                onClick={resetForNewTest}
                className="inline-flex items-center text-xs text-purple-400 hover:text-purple-300 bg-purple-950/30 border border-purple-900/50 px-4 py-2 rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                Modo Administrador (VIP): Configurar outra clínica de teste agora
              </button>
            </div>
          )}
        </div>
      )}

      {/* FORMULÁRIO RÁPIDO (SEM LOGIN, SEM E-MAIL, SEM OTP, SEM HORÁRIO) */}
      {!activeSession && !cooldownInfo && (
        <form
          onSubmit={handleStartDemo}
          className="w-full max-w-2xl bg-[#111317] border border-[#23262f] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6"
        >
          {error && (
            <div className="bg-red-950/40 border border-red-800/60 text-red-300 px-4 py-3 rounded-xl text-sm flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. WHATSAPP DO INTERESSADO */}
          <div>
            <label className="block text-sm font-bold text-white mb-1.5">
              1. Seu WhatsApp (com DDD) <span className="text-teal-400">*</span>
            </label>
            <input
              type="tel"
              required
              placeholder="(81) 99999-9999"
              value={whatsapp}
              onChange={e => setWhatsapp(formatBrPhoneInput(e.target.value))}
              className="w-full bg-[#090a0d] border border-[#2c303a] focus:border-teal-500 rounded-xl px-4 py-3.5 text-white text-sm outline-none transition-colors"
            />
            <p className="text-xs text-gray-500 mt-1.5">
              Informe o número de WhatsApp que você vai usar agora para conversar com a IA (celular ou WhatsApp Web).
            </p>
          </div>

          {/* 2. TIPO DA CLÍNICA */}
          <div>
            <label className="block text-sm font-bold text-white mb-2">
              2. Tipo da Clínica <span className="text-teal-400">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(Object.keys(DEMO_AREA_PRESETS) as TipoClinicaDemo[]).map(key => {
                const item = DEMO_AREA_PRESETS[key];
                const selected = tipoClinica === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTipoClinica(key)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-teal-950/50 border-teal-500 text-white shadow-md shadow-teal-950/50'
                        : 'bg-[#0b0d11] border-[#252832] text-gray-400 hover:border-gray-600 hover:text-gray-200'
                    }`}
                  >
                    <div className="text-xs font-bold leading-snug">{item.label}</div>
                    <div className="text-[10px] text-gray-500 mt-0.5">{item.badge}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. NOME DA CLÍNICA + NOME DA SECRETÁRIA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-white mb-1.5">
                3. Nome da sua Clínica <span className="text-teal-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder={areaPreset.placeholderClinica}
                value={nomeClinica}
                onChange={e => setNomeClinica(e.target.value)}
                className="w-full bg-[#090a0d] border border-[#2c303a] focus:border-teal-500 rounded-xl px-4 py-3 text-white text-sm outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-white mb-1.5">
                4. Nome da Secretária IA <span className="text-teal-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Sofia"
                value={nomeSecretaria}
                onChange={e => setNomeSecretaria(e.target.value)}
                className="w-full bg-[#090a0d] border border-[#2c303a] focus:border-teal-500 rounded-xl px-4 py-3 text-white text-sm outline-none transition-colors"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {NOMES_SECRETARIA_SUGERIDOS.map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNomeSecretaria(n)}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      nomeSecretaria === n
                        ? 'bg-teal-600/30 border-teal-500 text-teal-200'
                        : 'bg-[#0b0d11] border-[#262933] text-gray-400 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5. PROFISSIONAIS E ESPECIALIDADES */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-white flex items-center">
                <Stethoscope className="w-4 h-4 mr-1.5 text-teal-400" />
                5. Profissionais e Especialidades <span className="text-teal-400 ml-1">*</span>
              </label>
              {profissionais.length < 6 && (
                <button
                  type="button"
                  onClick={addProfissional}
                  className="inline-flex items-center text-xs font-bold text-teal-400 hover:text-teal-300 bg-teal-950/40 border border-teal-800/50 px-3 py-1 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Adicionar outro
                </button>
              )}
            </div>

            {profissionais.map((prof, idx) => (
              <div
                key={idx}
                className="bg-[#0b0d11] border border-[#23262f] rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    Profissional #{idx + 1}
                  </span>
                  {profissionais.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeProfissional(idx)}
                      className="text-xs text-red-400 hover:text-red-300 inline-flex items-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1" />
                      Remover
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder={areaPreset.placeholderProfissional}
                    value={prof.nome}
                    onChange={e => updateProfissional(idx, 'nome', e.target.value)}
                    className="w-full bg-[#090a0d] border border-[#2c303a] focus:border-teal-500 rounded-lg px-3.5 py-2.5 text-white text-sm outline-none"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Especialidade (ou clique abaixo)"
                    value={prof.especialidade}
                    onChange={e => updateProfissional(idx, 'especialidade', e.target.value)}
                    className="w-full bg-[#090a0d] border border-[#2c303a] focus:border-teal-500 rounded-lg px-3.5 py-2.5 text-white text-sm outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {areaPreset.especialidadesSugeridas.map(esp => {
                    const active = prof.especialidade
                      .split(',')
                      .map(s => s.trim().toLowerCase())
                      .includes(esp.toLowerCase());
                    return (
                      <button
                        key={esp}
                        type="button"
                        onClick={() => toggleEspecialidadeChip(idx, esp)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-600/30 border-teal-500 text-teal-200'
                            : 'bg-[#111317] border-[#262933] text-gray-400 hover:text-white'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {esp}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* AVISO TRANSPARENTE DE DADOS FICTÍCIOS */}
          <div className="bg-amber-950/25 border border-amber-800/40 rounded-xl p-4 flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-100/90 leading-relaxed">
              <strong className="text-amber-300 block mb-0.5">Aviso sobre a Demonstração ({DEMO_DURATION_MINUTES} minutos):</strong>
              Para que você teste imediatamente, informações complementares como horário de atendimento (Seg a Sex, 08h às 18h), endereço, valores e convênios são <strong>fictícios apenas para esta demonstração</strong>. Ao contratar o plano oficial, 100% das informações será personalizada para a sua clínica.
            </div>
          </div>

          {/* BOTÃO DE INICIAR */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 px-6 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-600 hover:from-emerald-400 hover:via-teal-400 hover:to-cyan-500 text-white font-extrabold text-base shadow-xl shadow-teal-950/60 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Preparando sua Secretária IA...</span>
              </>
            ) : (
              <>
                <MessageCircle className="w-5 h-5" />
                <span>Iniciar Demonstração Gratuita no WhatsApp</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>

          <div className="flex items-center justify-center space-x-2 text-xs text-gray-500">
            <ShieldCheck className="w-4 h-4 text-teal-500" />
            <span>Funciona no celular e no WhatsApp Web pelo computador • Duração de {DEMO_DURATION_MINUTES} minutos</span>
          </div>
        </form>
      )}
    </div>
  );
}
