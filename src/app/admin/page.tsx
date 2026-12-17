'use client';

import { useState, useEffect } from 'react';
import {
  Users,
  Activity,
  PhoneOff,
  LogOut,
  RefreshCw,
  Search,
  CheckCircle,
  XCircle,
  ShieldAlert,
  CreditCard,
  Sparkles,
  MessageCircle,
  Unlock,
  Trash2,
  Clock
} from 'lucide-react';
import Logo from '@/components/Logo';
import BotMasterConnection from '@/components/BotMasterConnection';
import MetaCloudAdminPanel from '@/components/MetaCloudAdminPanel';

interface Clinica {
  id: string;
  nome_empresa: string;
  nome_empresario: string;
  email: string;
  telefone: string;
  especialistas: string;
  status: 'verificando' | 'online' | 'offline';
  is_active?: boolean;
  stripe_status?: string | null;
  stripe_payment_method?: string | null;
  stripe_subscription_id?: string | null;
  suspended_reason?: string | null;
  manual_override_suspended?: boolean;
  whatsapp_provider?: 'meta_cloud' | 'evolution';
  meta_phone_number_id?: string | null;
  meta_coexistence?: boolean;
  created_at: string;
}

interface DemoLead {
  id: number;
  created_at: string;
  whatsapp_lead: string;
  nome_clinica: string;
  nome_secretaria: string;
  tipo_clinica: string;
  profissionais: string;
  mensagens_enviadas: number;
  max_mensagens: number;
  expires_at: string;
  cooldown_until: string;
  remaining_minutes: number;
  status_visual: 'ativa' | 'bloqueada_24h' | 'expirada';
  is_vip: boolean;
}

function getSuspendedReasonLabel(reason?: string | null): string {
  if (reason === 'stripe_payment_failed' || reason === 'inadimplencia_stripe') return 'Suspensa • Inadimplente';
  if (reason === 'stripe_subscription_canceled' || reason === 'cancelamento_stripe') return 'Suspensa • Cancelada';
  if (reason === 'manual_admin') return 'Suspensa • Manual';
  return 'Suspensa';
}

function renderStripeBadge(clinica: Clinica) {
  const status = (clinica.stripe_status || '').toLowerCase();
  const method =
    clinica.stripe_payment_method === 'pix'
      ? 'PIX'
      : clinica.stripe_payment_method === 'card' || clinica.stripe_payment_method === 'cartao'
      ? 'Cartão'
      : '';
  const suffix = method ? ` • ${method}` : '';

  if (status === 'active' || status === 'trialing') {
    return (
      <span className="inline-flex items-center space-x-1.5 text-emerald-400 bg-emerald-950/30 px-2.5 py-1 rounded-full text-[11px] font-bold border border-emerald-900/50 w-max">
        <CreditCard className="w-3 h-3" />
        <span>{`Stripe Ativa${suffix}`}</span>
      </span>
    );
  }

  if (status === 'paid_pix') {
    return (
      <span className="inline-flex items-center space-x-1.5 text-emerald-400 bg-emerald-950/30 px-2.5 py-1 rounded-full text-[11px] font-bold border border-emerald-900/50 w-max">
        <CreditCard className="w-3 h-3" />
        <span>PIX Confirmado</span>
      </span>
    );
  }

  if (status === 'past_due' || status === 'unpaid' || status === 'incomplete' || status === 'incomplete_expired') {
    return (
      <span className="inline-flex items-center space-x-1.5 text-amber-400 bg-amber-950/30 px-2.5 py-1 rounded-full text-[11px] font-bold border border-amber-900/50 w-max">
        <CreditCard className="w-3 h-3" />
        <span>{`Inadimplente${suffix}`}</span>
      </span>
    );
  }

  if (status === 'canceled') {
    return (
      <span className="inline-flex items-center space-x-1.5 text-red-400 bg-red-950/30 px-2.5 py-1 rounded-full text-[11px] font-bold border border-red-900/50 w-max">
        <CreditCard className="w-3 h-3" />
        <span>{`Cancelada${suffix}`}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center space-x-1.5 text-gray-400 bg-zinc-900 px-2.5 py-1 rounded-full text-[11px] font-medium border border-zinc-800 w-max">
      <span>Controle Manual</span>
    </span>
  );
}

function formatDateTimePt(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'clinicas' | 'demos' | 'meta'>('clinicas');
  const [clinicas, setClinicas] = useState<Clinica[]>([]);
  const [demos, setDemos] = useState<DemoLead[]>([]);
  const [demosLoading, setDemosLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ total: 0, online: 0, offline: 0 });

  useEffect(() => {
    checkAdminAndLoad();
  }, []);

  async function checkAdminAndLoad() {
    try {
      const sessionRes = await fetch('/api/auth/session');
      const sessionData = await sessionRes.json();

      if (!sessionRes.ok || !sessionData.authenticated || !sessionData.isAdmin) {
        window.location.replace('/');
        return;
      }

      await Promise.all([loadClinicas(), loadDemos()]);
    } catch (e) {
      console.error(e);
      window.location.replace('/');
    }
  }

  async function loadDemos() {
    try {
      setDemosLoading(true);
      const res = await fetch('/api/admin/demos');
      const data = await res.json();
      if (res.ok && Array.isArray(data.demos)) {
        setDemos(data.demos);
      }
    } catch (e) {
      console.error('Erro ao carregar demos:', e);
    } finally {
      setDemosLoading(false);
    }
  }

  async function handleDemoAction(demo: DemoLead, action: 'unlock_24h' | 'delete') {
    const msg =
      action === 'unlock_24h'
        ? `Liberar a trava de 24h para o WhatsApp ${demo.whatsapp_lead} (${demo.nome_clinica})?`
        : `Excluir o registro de demonstração da clínica ${demo.nome_clinica}?`;
    if (!confirm(msg)) return;

    try {
      setDemosLoading(true);
      const res = await fetch('/api/admin/demos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: demo.id, action })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar registro');
      await loadDemos();
      alert(data.message);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setDemosLoading(false);
    }
  }

  async function handleToggleStatus(clinica: Clinica) {
    const currentActive = clinica.is_active !== false;
    const acao = currentActive ? 'SUSPENDER' : 'ATIVAR';
    const avisoExtra = currentActive
      ? '\n\nO WhatsApp da IA será desconectado imediatamente e o cliente perderá o acesso até ser reativado.'
      : '\n\nA clínica voltará a ter acesso imediato ao sistema.';

    if (!confirm(`Tem certeza que deseja ${acao} a clínica ${clinica.nome_empresa}?${avisoExtra}`)) return;

    try {
      setLoading(true);
      const instanceName = clinica.telefone ? clinica.telefone.replace(/\D/g, '') : null;
      const res = await fetch('/api/admin/toggle-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinicaId: clinica.id,
          is_active: !currentActive,
          instanceName
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao alterar status');

      setClinicas(prev =>
        prev.map(c =>
          c.id === clinica.id
            ? {
                ...c,
                is_active: !currentActive,
                status: currentActive ? 'offline' : c.status,
                manual_override_suspended: currentActive,
                suspended_reason: currentActive ? 'manual_admin' : null
              }
            : c
        )
      );
      alert(data.message);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteClinica(clinica: Clinica) {
    const temAssinaturaStripe = Boolean(clinica.stripe_subscription_id);
    const confirmMsg = temAssinaturaStripe
      ? `Tem certeza absoluta que deseja EXCLUIR a clínica ${clinica.nome_empresa}?\n\n• O WhatsApp será desconectado e removido.\n• O usuário perderá o acesso.\n• A assinatura recorrente na Stripe será CANCELADA automaticamente.`
      : `Tem certeza absoluta que deseja EXCLUIR a clínica ${clinica.nome_empresa}? O WhatsApp será desconectado e o usuário perderá o acesso.`;

    if (!confirm(confirmMsg)) return;

    try {
      setLoading(true);
      const instanceName = clinica.telefone ? clinica.telefone.replace(/\D/g, '') : null;
      const res = await fetch('/api/admin/delete-clinica', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinicaId: clinica.id,
          instanceName,
          cancelStripeSubscription: true
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir clínica');

      setClinicas(prev => prev.filter(c => c.id !== clinica.id));
      alert(data.message);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadClinicas() {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/clinicas');
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao carregar');
      }

      setClinicas(data.clinicas);
      checkAllWhatsappStatuses(data.clinicas);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function checkAllWhatsappStatuses(lista: Clinica[]) {
    let total = lista.length;
    let on = 0;
    let off = 0;
    setStats({ total, online: on, offline: off });

    const newList = [...lista];

    for (let i = 0; i < newList.length; i++) {
      const c = newList[i];
      if (!c.telefone && !c.meta_phone_number_id) {
        c.status = 'offline';
        off++;
        updateStats(total, on, off, newList);
        continue;
      }

      const instanceName = (c.telefone || '').replace(/\D/g, '');
      const qs = new URLSearchParams();
      if (instanceName) qs.set('instance', instanceName);
      if (c.id) qs.set('clinicaId', String(c.id));
      if (c.meta_phone_number_id) qs.set('phoneNumberId', String(c.meta_phone_number_id));
      try {
        const res = await fetch(`/api/empresa/status-conexao?${qs.toString()}`);
        if (res.ok) {
          const statusData = await res.json();
          if (statusData.state === 'open') {
            c.status = 'online';
            on++;
          } else {
            c.status = 'offline';
            off++;
          }
        } else {
          c.status = 'offline';
          off++;
        }
      } catch (e) {
        c.status = 'offline';
        off++;
      }

      updateStats(total, on, off, newList);
    }
  }

  function updateStats(t: number, on: number, off: number, list: Clinica[]) {
    setStats({ total: t, online: on, offline: off });
    setClinicas([...list]);
  }

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/session', { method: 'DELETE' });
      window.location.replace('/');
    } catch (e) {
      window.location.replace('/');
    }
  };

  const filteredClinicas = clinicas.filter(
    c =>
      c.nome_empresa.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase())
  );

  const filteredDemos = demos.filter(
    d =>
      d.nome_clinica.toLowerCase().includes(search.toLowerCase()) ||
      d.whatsapp_lead.toLowerCase().includes(search.toLowerCase()) ||
      d.nome_secretaria.toLowerCase().includes(search.toLowerCase())
  );

  const activeDemosCount = demos.filter(d => d.status_visual === 'ativa').length;

  if (loading && clinicas.length === 0) {
    return (
      <div className="min-h-screen bg-[#09090b] text-white flex items-center justify-center flex-col space-y-4">
        <RefreshCw className="w-8 h-8 animate-spin text-purple-500" />
        <p className="text-sm text-gray-400 font-bold uppercase tracking-widest">Validando Credenciais Master...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-gray-100 flex flex-col font-sans">
      {/* HEADER MASTER */}
      <header className="h-20 border-b border-[#27272a] bg-[#0c0d0f] flex items-center justify-between px-8 z-10 sticky top-0">
        <div className="flex items-center space-x-4">
          <Logo size="sm" />
          <div className="h-8 w-[1px] bg-[#27272a] mx-2" />
          <div className="flex items-center space-x-2 bg-purple-950/30 text-purple-400 px-3 py-1.5 rounded-lg border border-purple-900/50">
            <ShieldAlert className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">Modo Administrador</span>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center space-x-2 text-sm text-gray-400 hover:text-red-400 transition-colors bg-[#18181b] hover:bg-red-950/20 px-4 py-2 rounded-xl border border-[#27272a] hover:border-red-900/50 cursor-pointer"
        >
          <span>Sair do Sistema</span>
          <LogOut className="w-4 h-4" />
        </button>
      </header>

      <main className="flex-1 p-8 max-w-7xl mx-auto w-full space-y-8">
        <BotMasterConnection />

        {error && (
          <div className="bg-red-950/30 border border-red-900/50 text-red-400 px-4 py-3 rounded-xl text-sm">
            {error}
          </div>
        )}

        {/* CARDS HEADER */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          <div className="bg-[#121417] border border-[#27272a] p-6 rounded-2xl shadow-xl flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-1">Total de Clínicas</span>
              <span className="text-3xl font-extrabold text-white">{stats.total}</span>
            </div>
            <div className="w-12 h-12 bg-blue-950/40 text-blue-400 rounded-full flex items-center justify-center border border-blue-900/30">
              <Users className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-[#121417] border border-green-900/30 p-6 rounded-2xl shadow-xl flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-green-500/70 uppercase tracking-widest block mb-1">Online (WhatsApp OK)</span>
              <span className="text-3xl font-extrabold text-green-400">{stats.online}</span>
            </div>
            <div className="w-12 h-12 bg-green-950/40 text-green-400 rounded-full flex items-center justify-center border border-green-900/30">
              <Activity className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-[#121417] border border-red-900/30 p-6 rounded-2xl shadow-xl flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-red-500/70 uppercase tracking-widest block mb-1">Offline</span>
              <span className="text-3xl font-extrabold text-red-400">{stats.offline}</span>
            </div>
            <div className="w-12 h-12 bg-red-950/40 text-red-400 rounded-full flex items-center justify-center border border-red-900/30">
              <PhoneOff className="w-6 h-6" />
            </div>
          </div>

          <div
            onClick={() => setActiveTab('demos')}
            className="bg-[#121417] border border-teal-900/40 hover:border-teal-600/60 p-6 rounded-2xl shadow-xl flex items-center justify-between cursor-pointer transition-colors"
          >
            <div>
              <span className="text-xs font-bold text-teal-400/80 uppercase tracking-widest block mb-1">
                Demos Gratuitas
              </span>
              <div className="flex items-baseline space-x-2">
                <span className="text-3xl font-extrabold text-teal-300">{demos.length}</span>
                {activeDemosCount > 0 && (
                  <span className="text-[11px] font-bold text-emerald-400 bg-emerald-950/50 border border-emerald-800/50 px-2 py-0.5 rounded-full">
                    {activeDemosCount} ativa{activeDemosCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </div>
            <div className="w-12 h-12 bg-teal-950/40 text-teal-400 rounded-full flex items-center justify-center border border-teal-900/40">
              <Sparkles className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* ABAS + TABELA */}
        <div className="bg-[#121417] border border-[#27272a] rounded-2xl shadow-xl overflow-hidden flex flex-col">
          {/* BARRA DE ABAS */}
          <div className="px-6 pt-5 border-b border-[#27272a] flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('clinicas');
                  setSearch('');
                }}
                className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer border ${
                  activeTab === 'clinicas'
                    ? 'bg-purple-600/20 text-purple-300 border-purple-500/60'
                    : 'bg-[#0c0d0f] text-gray-400 border-[#27272a] hover:text-white'
                }`}
              >
                Clínicas Cadastradas ({clinicas.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('demos');
                  setSearch('');
                  loadDemos();
                }}
                className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer border flex items-center space-x-2 ${
                  activeTab === 'demos'
                    ? 'bg-teal-600/20 text-teal-300 border-teal-500/60'
                    : 'bg-[#0c0d0f] text-gray-400 border-[#27272a] hover:text-white'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>Demonstrações Gratuitas ({demos.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('meta');
                  setSearch('');
                }}
                className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer border flex items-center space-x-2 ${
                  activeTab === 'meta'
                    ? 'bg-blue-600/20 text-blue-300 border-blue-500/60'
                    : 'bg-[#0c0d0f] text-gray-400 border-[#27272a] hover:text-white'
                }`}
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Oficial (Meta)</span>
              </button>

              {activeTab !== 'meta' && (
                <button
                  onClick={() => (activeTab === 'clinicas' ? loadClinicas() : loadDemos())}
                  disabled={activeTab === 'clinicas' ? loading : demosLoading}
                  className="flex items-center space-x-1.5 text-xs text-gray-300 hover:text-white bg-[#18181b] border border-[#27272a] px-3 py-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  title="Atualizar dados"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      (activeTab === 'clinicas' ? loading : demosLoading) ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Atualizar</span>
                </button>
              )}
            </div>

            {activeTab !== 'meta' && (
              <div className="relative max-w-sm w-full">
                <Search className="absolute left-3 top-3 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  placeholder={
                    activeTab === 'clinicas'
                      ? 'Buscar por nome ou e-mail...'
                      : 'Buscar por clínica, secretária ou WhatsApp...'
                  }
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full bg-[#0c0d0f] border border-[#27272a] text-white text-sm rounded-xl pl-10 pr-4 py-2.5 focus:outline-none focus:border-purple-500 transition-colors"
                />
              </div>
            )}
          </div>

          {/* ABA 1: CLÍNICAS */}
          {activeTab === 'clinicas' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#0c0d0f] border-b border-[#27272a]">
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-32">WhatsApp</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-64">Clínica</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-44">Assinatura</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider">Especialistas</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-44">Número IA</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-40">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#27272a]/50">
                  {filteredClinicas.map(clinica => (
                    <tr key={clinica.id} className="hover:bg-[#18181b] transition-colors">
                      <td className="py-4 px-6">
                        {clinica.status === 'verificando' && (
                          <div className="flex items-center space-x-2 text-gray-400" title="Verificando...">
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          </div>
                        )}
                        {clinica.status === 'online' && (
                          <div className="flex items-center space-x-2 text-green-400 bg-green-950/30 px-3 py-1 rounded-full w-max border border-green-900/50">
                            <CheckCircle className="w-4 h-4" />
                            <span className="text-xs font-bold uppercase">Online</span>
                          </div>
                        )}
                        {clinica.status === 'offline' && (
                          <div className="flex items-center space-x-2 text-red-400 bg-red-950/30 px-3 py-1 rounded-full w-max border border-red-900/50">
                            <XCircle className="w-4 h-4" />
                            <span className="text-xs font-bold uppercase">Offline</span>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6">
                        <span className="font-bold text-white block">
                          {clinica.nome_empresa}
                          {clinica.is_active === false && (
                            <span className="text-red-400 text-[10px] uppercase ml-2 bg-red-950/50 px-2 py-0.5 rounded border border-red-900 inline-block">
                              {getSuspendedReasonLabel(clinica.suspended_reason)}
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-gray-500">{clinica.email}</span>
                      </td>
                      <td className="py-4 px-6">{renderStripeBadge(clinica)}</td>
                      <td className="py-4 px-6">
                        <div className="flex flex-wrap gap-1.5 max-w-xl">
                          {clinica.especialistas && clinica.especialistas !== 'Não informado' ? (
                            clinica.especialistas.split(', ').map((esp, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-950/40 text-blue-300 border border-blue-900/40"
                              >
                                {esp}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-gray-500 italic">Não informado</span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-6 font-mono text-sm text-purple-300">
                        <div>{clinica.telefone || 'Não Configurado'}</div>
                        {clinica.whatsapp_provider === 'meta_cloud' && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-sans font-bold uppercase bg-blue-950/50 text-blue-300 border border-blue-800/60">
                            API Oficial Meta
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => handleToggleStatus(clinica)}
                            className={`px-3 py-1 rounded text-xs font-bold uppercase transition-colors border cursor-pointer ${
                              clinica.is_active !== false
                                ? 'bg-orange-950/30 text-orange-400 border-orange-900/50 hover:bg-orange-900/50'
                                : 'bg-green-950/30 text-green-400 border-green-900/50 hover:bg-green-900/50'
                            }`}
                          >
                            {clinica.is_active !== false ? 'Suspender' : 'Ativar'}
                          </button>
                          <button
                            onClick={() => handleDeleteClinica(clinica)}
                            className="px-3 py-1 rounded text-xs font-bold uppercase transition-colors border bg-red-950/30 text-red-500 border-red-900/50 hover:bg-red-900/80 cursor-pointer"
                          >
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredClinicas.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-500">
                        Nenhuma clínica encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ABA 2: DEMONSTRAÇÕES GRATUITAS */}
          {activeTab === 'demos' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#0c0d0f] border-b border-[#27272a]">
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-40">Status</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-64">Clínica / Secretária</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider">Profissionais</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-48">WhatsApp Lead</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-36">Uso / Data</th>
                    <th className="py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-wider w-40">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#27272a]/50">
                  {filteredDemos.map(demo => (
                    <tr key={demo.id} className="hover:bg-[#18181b] transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex flex-col gap-1">
                          {demo.status_visual === 'ativa' && (
                            <span className="inline-flex items-center space-x-1.5 text-emerald-400 bg-emerald-950/40 px-2.5 py-1 rounded-full text-[11px] font-bold border border-emerald-800/50 w-max">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span>Ativa ({demo.remaining_minutes} min)</span>
                            </span>
                          )}
                          {demo.status_visual === 'bloqueada_24h' && (
                            <span className="inline-flex items-center space-x-1.5 text-amber-400 bg-amber-950/30 px-2.5 py-1 rounded-full text-[11px] font-bold border border-amber-900/50 w-max">
                              <Clock className="w-3 h-3" />
                              <span>Trava 24h</span>
                            </span>
                          )}
                          {demo.status_visual === 'expirada' && (
                            <span className="inline-flex items-center space-x-1.5 text-gray-400 bg-zinc-900 px-2.5 py-1 rounded-full text-[11px] font-medium border border-zinc-800 w-max">
                              <span>Expirada</span>
                            </span>
                          )}
                          {demo.is_vip && (
                            <span className="inline-flex items-center text-[10px] font-bold uppercase text-purple-300 bg-purple-950/40 border border-purple-800/50 px-2 py-0.5 rounded w-max">
                              VIP (Sem trava)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <span className="font-bold text-white block">{demo.nome_clinica}</span>
                        <span className="text-xs text-teal-400">
                          IA: {demo.nome_secretaria} • <span className="text-gray-400 capitalize">{demo.tipo_clinica}</span>
                        </span>
                      </td>
                      <td className="py-4 px-6 text-xs text-gray-300 max-w-xs">{demo.profissionais}</td>
                      <td className="py-4 px-6">
                        <div className="font-mono text-sm text-emerald-300">{demo.whatsapp_lead}</div>
                        <a
                          href={`https://api.whatsapp.com/send?phone=${demo.whatsapp_lead}&text=${encodeURIComponent(
                            `Olá! Vi que você testou a demonstração gratuita da Atendimento IA para a ${demo.nome_clinica}. O que achou da ${demo.nome_secretaria}? Posso te ajudar a ativar na sua clínica!`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center text-[11px] text-emerald-400 hover:text-emerald-300 mt-1 underline"
                        >
                          <MessageCircle className="w-3 h-3 mr-1" />
                          Chamar lead no WhatsApp
                        </a>
                      </td>
                      <td className="py-4 px-6">
                        <div className="text-xs font-bold text-white">
                          {demo.mensagens_enviadas}/{demo.max_mensagens} msgs
                        </div>
                        <div className="text-[11px] text-gray-500">{formatDateTimePt(demo.created_at)}</div>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center space-x-2">
                          {demo.status_visual === 'bloqueada_24h' && (
                            <button
                              onClick={() => handleDemoAction(demo, 'unlock_24h')}
                              className="inline-flex items-center px-2.5 py-1 rounded text-xs font-bold bg-teal-950/40 text-teal-300 border border-teal-800/50 hover:bg-teal-900/50 cursor-pointer"
                              title="Liberar nova demonstração antes das 24h"
                            >
                              <Unlock className="w-3 h-3 mr-1" />
                              Liberar
                            </button>
                          )}
                          <button
                            onClick={() => handleDemoAction(demo, 'delete')}
                            className="inline-flex items-center px-2.5 py-1 rounded text-xs font-bold bg-red-950/30 text-red-400 border border-red-900/50 hover:bg-red-900/60 cursor-pointer"
                            title="Excluir registro"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredDemos.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-500">
                        Nenhuma demonstração gratuita registrada ainda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ABA 3: WHATSAPP OFICIAL (META CLOUD API / TECH PROVIDER) */}
          {activeTab === 'meta' && <MetaCloudAdminPanel />}
        </div>
      </main>
    </div>
  );
}
