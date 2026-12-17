'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import MetaIcon from '@/components/MetaIcon';

export interface MetaSignupPayload {
  code: string;
  wabaId?: string;
  phoneNumberId?: string;
  event?: string;
}

interface MetaEmbeddedSignupButtonProps {
  onSuccess: (payload: MetaSignupPayload) => Promise<void> | void;
  onError?: (message: string) => void;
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

export default function MetaEmbeddedSignupButton({
  onSuccess,
  onError,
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

  const signupInfoRef = useRef<{ wabaId?: string; phoneNumberId?: string; event?: string }>({});

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://www.facebook.com' && event.origin !== 'https://web.facebook.com') return;
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.type === 'WA_EMBEDDED_SIGNUP') {
          signupInfoRef.current = {
            event: data.event || signupInfoRef.current.event,
            wabaId: data.data?.waba_id || signupInfoRef.current.wabaId,
            phoneNumberId: data.data?.phone_number_id || signupInfoRef.current.phoneNumberId
          };
        }
      } catch {}
    };

    window.addEventListener('message', onMessage);

    const initSdk = () => {
      if (window.FB && !window.__metaSdkInitDone) {
        window.FB.init({
          appId,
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
    };
  }, [appId, graphVersion]);

  const handleClick = () => {
    if (!window.FB) {
      const msg = 'O SDK oficial da Meta ainda está carregando. Aguarde 2 segundos e clique novamente.';
      if (onError) onError(msg);
      else alert(msg);
      return;
    }

    signupInfoRef.current = {};
    setBusy(true);

    window.FB.login(
      (response: any) => {
        const code = response?.authResponse?.code;
        if (!code) {
          setBusy(false);
          if (onError) {
            onError('Conexão com a Meta cancelada antes da conclusão. Tente novamente quando estiver pronto.');
          }
          return;
        }

        // Aguarda brevemente caso o evento postMessage WA_EMBEDDED_SIGNUP chegue milissegundos depois do callback
        setTimeout(async () => {
          try {
            await onSuccess({
              code,
              wabaId: signupInfoRef.current.wabaId,
              phoneNumberId: signupInfoRef.current.phoneNumberId,
              event: signupInfoRef.current.event
            });
          } catch (err: any) {
            if (onError) onError(err?.message || 'Erro ao concluir a conexão oficial com a Meta.');
          } finally {
            setBusy(false);
          }
        }, 500);
      },
      {
        config_id: configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: {
          setup: {},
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
