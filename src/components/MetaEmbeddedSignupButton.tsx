'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import MetaIcon from '@/components/MetaIcon';

export interface MetaSignupPayload {
  code?: string;
  accessToken?: string;
  wabaId?: string;
  phoneNumberId?: string;
  businessId?: string;
  event?: string;
}

export interface MetaSignupPrefill {
  businessName?: string;
  email?: string;
  website?: string;
  phone?: string;
}

interface MetaEmbeddedSignupButtonProps {
  onSuccess: (payload: MetaSignupPayload) => Promise<void> | void;
  onError?: (message: string) => void;
  prefill?: MetaSignupPrefill;
  label?: string;
  loadingLabel?: string;
  disabled?: boolean;
  className?: string;
  appId?: string;
  configId?: string;
  graphVersion?: string;
}

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
    __metaSdkInitDone?: boolean;
  }
}

/**
 * Converte nomes todos em MAIÚSCULAS para Title Case natural, pois a Meta rejeita nomes empresariais em CAPS LOCK.
 */
function sanitizeMetaBusinessName(raw?: string): string {
  const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const letters = trimmed.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const isAllUpper = letters.length >= 3 && letters === letters.toUpperCase();
  if (!isAllUpper) return trimmed;
  const minor = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para']);
  return trimmed
    .toLowerCase()
    .split(' ')
    .map((word, idx) => {
      if (word === 'ia') return 'IA';
      if (word === 'ltda' || word === 'ltda.') return 'Ltda';
      if (idx > 0 && minor.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Constrói o objeto `extras.setup` oficial da Meta para pré-preencher o formulário do cliente.
 */
function buildMetaSetupPrefill(prefill?: MetaSignupPrefill): Record<string, any> {
  if (!prefill) return {};
  const setup: Record<string, any> = {};

  const business: Record<string, any> = {};
  const cleanName = sanitizeMetaBusinessName(prefill.businessName);
  if (cleanName) business.name = cleanName;
  const cleanEmail = String(prefill.email || '').trim();
  if (cleanEmail && cleanEmail.includes('@')) business.email = cleanEmail;
  const cleanSite = String(prefill.website || '').trim();
  if (cleanSite && /^https?:\/\//i.test(cleanSite)) business.website = cleanSite;

  if (Object.keys(business).length > 0) {
    setup.business = business;
  }

  const digits = String(prefill.phone || '').replace(/\D/g, '');
  if (digits.length >= 10) {
    const localDigits = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
    setup.phone = {
      code: 55,
      number: localDigits
    };
  }

  return setup;
}

export default function MetaEmbeddedSignupButton({
  onSuccess,
  onError,
  prefill,
  label = 'Conectar WhatsApp Business (Meta)',
  loadingLabel = 'Conectando com a Meta...',
  disabled = false,
  className = '',
  appId = '1709522410535058',
  configId = '1688792766327060',
  graphVersion = 'v25.0'
}: MetaEmbeddedSignupButtonProps) {
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);

  // Isola a sessão ativa deste botão (importante quando há 2 botões na mesma tela, ex: Giovanna e Demo)
  const activeSessionRef = useRef(false);
  const submittedRef = useRef(false);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const authRef = useRef<{ code?: string; accessToken?: string }>({});
  const signupInfoRef = useRef<{ wabaId?: string; phoneNumberId?: string; businessId?: string; event?: string; finished?: boolean }>({});
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  }, [onSuccess, onError]);

  const clearFallbackTimer = () => {
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  };

  const finalizeIfReady = async (forceNow = false) => {
    if (!activeSessionRef.current || submittedRef.current) return;
    const { code, accessToken } = authRef.current;
    const info = signupInfoRef.current;

    const hasAuth = Boolean(code || accessToken);
    const hasAssets = Boolean(info.finished || info.wabaId || info.phoneNumberId);

    // Se já temos tanto o código OAuth quanto os dados do WA_EMBEDDED_SIGNUP (ou forceNow), finaliza imediatamente!
    if (hasAuth && (hasAssets || forceNow)) {
      submittedRef.current = true;
      activeSessionRef.current = false;
      clearFallbackTimer();
      try {
        await onSuccessRef.current({
          code,
          accessToken,
          wabaId: info.wabaId,
          phoneNumberId: info.phoneNumberId,
          businessId: info.businessId,
          event: info.event
        });
      } catch (err: any) {
        if (onErrorRef.current) {
          onErrorRef.current(err?.message || 'Erro ao concluir a conexão oficial com a Meta.');
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Se só chegou o authResponse (code/token) primeiro, aguarda até 2.5s pelos IDs do postMessage antes de enviar
    // (o n8n também faz descoberta automática de waba_id/phone_number_id via debug_token caso não venham)
    if (hasAuth && !fallbackTimerRef.current) {
      fallbackTimerRef.current = setTimeout(() => {
        finalizeIfReady(true);
      }, 2500);
    }
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!activeSessionRef.current) return;
      const origin = String(event.origin || '');
      if (!origin.endsWith('.facebook.com') && origin !== 'https://facebook.com') return;

      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.type !== 'WA_EMBEDDED_SIGNUP') return;

        const evtName = String(data.event || '').toUpperCase();
        console.log('[MetaEmbeddedSignup] postMessage:', evtName, data.data || {});

        if (evtName === 'CANCEL') {
          activeSessionRef.current = false;
          clearFallbackTimer();
          setBusy(false);
          const step = data.data?.current_step ? ` (etapa: ${data.data.current_step})` : '';
          if (onErrorRef.current) {
            onErrorRef.current(`Fluxo da Meta cancelado antes da conclusão${step}. Tente novamente até clicar em Concluir.`);
          }
          return;
        }

        if (evtName === 'ERROR') {
          activeSessionRef.current = false;
          clearFallbackTimer();
          setBusy(false);
          const errMsg = data.data?.error_message || data.error_message || 'Erro reportado pela Meta durante o cadastro.';
          if (onErrorRef.current) {
            onErrorRef.current(`Erro Meta: ${errMsg}`);
          }
          return;
        }

        const isFinish = evtName.startsWith('FINISH');
        signupInfoRef.current = {
          event: evtName || signupInfoRef.current.event,
          wabaId: data.data?.waba_id || signupInfoRef.current.wabaId,
          phoneNumberId: data.data?.phone_number_id || signupInfoRef.current.phoneNumberId,
          businessId: data.data?.business_id || signupInfoRef.current.businessId,
          finished: isFinish || signupInfoRef.current.finished
        };

        if (isFinish || signupInfoRef.current.wabaId || signupInfoRef.current.phoneNumberId) {
          finalizeIfReady(false);
        }
      } catch {}
    };

    window.addEventListener('message', onMessage);

    const initSdk = () => {
      if (window.FB && !window.__metaSdkInitDone) {
        window.FB.init({
          appId,
          cookie: true,
          autoLogAppEvents: true,
          xfbml: true,
          version: graphVersion
        });
        window.__metaSdkInitDone = true;
      }
      if (window.FB) {
        setSdkReady(true);
      }
    };

    if (window.FB) {
      initSdk();
    } else {
      const prevInit = window.fbAsyncInit;
      window.fbAsyncInit = function () {
        if (typeof prevInit === 'function') {
          try {
            prevInit();
          } catch {}
        }
        initSdk();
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

    return () => {
      window.removeEventListener('message', onMessage);
      clearFallbackTimer();
    };
  }, [appId, graphVersion]);

  const handleClick = () => {
    if (!window.FB) {
      const msg = 'O SDK oficial da Meta ainda está carregando. Aguarde 2 segundos e clique novamente.';
      if (onError) onError(msg);
      else alert(msg);
      return;
    }

    activeSessionRef.current = true;
    submittedRef.current = false;
    authRef.current = {};
    signupInfoRef.current = {};
    clearFallbackTimer();
    setBusy(true);

    const setupObj = buildMetaSetupPrefill(prefill);

    window.FB.login(
      (response: any) => {
        console.log('[MetaEmbeddedSignup] FB.login callback:', {
          status: response?.status,
          hasCode: Boolean(response?.authResponse?.code),
          hasAccessToken: Boolean(response?.authResponse?.accessToken)
        });

        const code = response?.authResponse?.code;
        const accessToken = response?.authResponse?.accessToken;

        if (code || accessToken) {
          authRef.current = { code, accessToken };
          finalizeIfReady(false);
          return;
        }

        // Caso o callback do FB.login retorne sem code mas o postMessage de FINISH já tenha chegado ou esteja chegando
        setTimeout(() => {
          if (!activeSessionRef.current || submittedRef.current) return;
          if (authRef.current.code || authRef.current.accessToken) {
            finalizeIfReady(true);
            return;
          }
          activeSessionRef.current = false;
          clearFallbackTimer();
          setBusy(false);
          if (onErrorRef.current) {
            onErrorRef.current(
              signupInfoRef.current.wabaId
                ? `A Meta autorizou o WABA ${signupInfoRef.current.wabaId}, mas o navegador não recebeu o código OAuth (code) no fechamento do popup. Clique novamente no botão e aguarde clicar em "Concluir" até a janela fechar sozinha.`
                : 'Conexão com a Meta não retornou autorização. Verifique se o popup não foi bloqueado ou fechado antes de clicar em "Concluir".'
            );
          }
        }, 1200);
      },
      {
        config_id: configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: {
          setup: setupObj,
          featureType: 'whatsapp_business_app_onboarding',
          sessionInfoVersion: '3'
        }
      }
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || busy || !sdkReady}
      className={
        className ||
        'inline-flex items-center justify-center gap-2.5 bg-gradient-to-r from-[#0081FB] to-[#0064E0] hover:from-[#168BFF] hover:to-[#0057C8] disabled:opacity-50 text-white font-bold text-sm px-5 py-3 rounded-xl shadow-lg shadow-blue-950/40 transition-all cursor-pointer'
      }
    >
      {busy ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" /> : <MetaIcon className="w-5 h-5 shrink-0" />}
      <span>{busy ? loadingLabel : !sdkReady ? 'Carregando SDK Meta...' : label}</span>
    </button>
  );
}
