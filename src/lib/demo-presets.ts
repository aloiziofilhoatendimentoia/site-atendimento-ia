export type TipoClinicaDemo = 'medica' | 'odontologica' | 'estetica' | 'outras';

export interface ProfissionalDemo {
  nome: string;
  especialidade: string;
}

export const DEMO_INSTANCE_PHONE = '81997183951';
export const DEMO_WHATSAPP_NUMBER = '5581997183951';
export const DEMO_DURATION_MINUTES = 15;
export const DEMO_COOLDOWN_HOURS = 24;
export const DEMO_MAX_MESSAGES = 20;
export const DEMO_DEFAULT_HORARIO = 'Segunda a Sexta, das 08:00 às 18:00';
export const DEMO_INITIAL_MESSAGE = 'Olá! Quero saber informações sobre a clínica.';

// Número VIP do administrador liberado 24h sem trava de cooldown para testes ilimitados
const VIP_DEMO_BASE_DIGITS = ['81979066573', '8179066573'];

export function normalizeBrPhone(raw: string): string {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) {
    d = '55' + d;
  }
  return d;
}

/**
 * Gera todas as variações válidas de um telefone brasileiro (com/sem 55 e com/sem 9º dígito),
 * garantindo match 100% confiável entre o que o lead digita no site e o remoteJid que a Evolution API envia.
 */
export function getBrPhoneVariants(raw: string): string[] {
  const d = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!d) return [];
  const set = new Set<string>([d]);
  const no55 = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  set.add(no55);
  set.add('55' + no55);

  if (no55.length === 11 && no55[2] === '9') {
    const without9 = no55.slice(0, 2) + no55.slice(3);
    set.add(without9);
    set.add('55' + without9);
  } else if (no55.length === 10) {
    const with9 = no55.slice(0, 2) + '9' + no55.slice(2);
    set.add(with9);
    set.add('55' + with9);
  }

  return Array.from(set);
}

export function isVipDemoPhone(raw: string): boolean {
  const variants = getBrPhoneVariants(raw);
  return variants.some(v => {
    const no55 = v.startsWith('55') && v.length >= 12 ? v.slice(2) : v;
    return VIP_DEMO_BASE_DIGITS.includes(no55);
  });
}

export function buildDemoWhatsappLinks(nomeClinica?: string, sessionId?: number | string) {
  const message =
    nomeClinica && sessionId
      ? `Olá! Quero saber informações sobre a clínica ${nomeClinica.trim()}. (Código #${sessionId})`
      : DEMO_INITIAL_MESSAGE;
  const encoded = encodeURIComponent(message);
  return {
    whatsappAppUrl: `https://api.whatsapp.com/send?phone=${DEMO_WHATSAPP_NUMBER}&text=${encoded}`,
    whatsappWebUrl: `https://web.whatsapp.com/send?phone=${DEMO_WHATSAPP_NUMBER}&text=${encoded}`
  };
}

export interface DemoAreaPreset {
  id: TipoClinicaDemo;
  label: string;
  badge: string;
  placeholderClinica: string;
  placeholderProfissional: string;
  especialidadesSugeridas: string[];
  valorConsultaPadrao: string;
  conveniosPadrao: string[];
  procedimentosPadrao: Array<{ nome: string; valor: string; preparo: string }>;
  instrucoesPadrao: string;
  enderecoFicticio: string;
}

export const DEMO_AREA_PRESETS: Record<TipoClinicaDemo, DemoAreaPreset> = {
  medica: {
    id: 'medica',
    label: 'Clínica Médica',
    badge: 'Medicina & Exames',
    placeholderClinica: 'Ex: Clínica Vida Plena',
    placeholderProfissional: 'Ex: Dr. Carlos Almeida',
    especialidadesSugeridas: [
      'Clínica Médica',
      'Cardiologia',
      'Dermatologia',
      'Ginecologia',
      'Pediatria',
      'Ortopedia',
      'Endocrinologia',
      'Psiquiatria'
    ],
    valorConsultaPadrao: 'R$ 280,00',
    conveniosPadrao: ['Unimed', 'Bradesco Saúde', 'SulAmérica', 'Amil'],
    procedimentosPadrao: [
      { nome: 'Consulta Médica', valor: 'R$ 280,00', preparo: 'Trazer documento com foto e exames recentes' },
      { nome: 'Consulta de Retorno', valor: 'Incluso em até 30 dias', preparo: 'Trazer resultados dos exames solicitados' },
      { nome: 'Check-up Completo', valor: 'R$ 450,00', preparo: 'Jejum de 8 horas para exames laboratoriais' },
      { nome: 'Eletrocardiograma (ECG)', valor: 'R$ 120,00', preparo: 'Evitar cremes na região do tórax no dia' }
    ],
    instrucoesPadrao:
      'Chegar com 15 minutos de antecedência. Trazer documento oficial com foto e carteirinha do convênio (se aplicável).',
    enderecoFicticio: 'BR-232, s/n, Curado I - Jaboatão dos Guararapes/PE (Endereço fictício de demonstração)'
  },
  odontologica: {
    id: 'odontologica',
    label: 'Clínica Odontológica',
    badge: 'Odontologia & Sorriso',
    placeholderClinica: 'Ex: Odonto Prime',
    placeholderProfissional: 'Ex: Dra. Mariana Costa',
    especialidadesSugeridas: [
      'Clínico Geral',
      'Ortodontia (Aparelho)',
      'Implantodontia',
      'Endodontia (Canal)',
      'Clareamento & Estética',
      'Odontopediatria',
      'Harmonização Orofacial',
      'Prótese Dentária'
    ],
    valorConsultaPadrao: 'R$ 150,00',
    conveniosPadrao: ['OdontoPrev', 'Bradesco Dental', 'Amil Dental', 'SulAmérica Odonto'],
    procedimentosPadrao: [
      { nome: 'Avaliação Odontológica', valor: 'R$ 150,00', preparo: 'Trazer radiografias recentes se possuir' },
      { nome: 'Limpeza (Profilaxia)', valor: 'R$ 220,00', preparo: 'Escovação normal antes da consulta' },
      { nome: 'Clareamento Dental', valor: 'A partir de R$ 890,00', preparo: 'Avaliação prévia obrigatória' },
      { nome: 'Implante Dentário', valor: 'Sob avaliação', preparo: 'Necessária avaliação clínica e tomografia' }
    ],
    instrucoesPadrao:
      'Chegar com 15 minutos de antecedência. Trazer documento com foto e carteirinha do plano odontológico (se aplicável).',
    enderecoFicticio: 'BR-232, s/n, Curado I - Jaboatão dos Guararapes/PE (Endereço fictício de demonstração)'
  },
  estetica: {
    id: 'estetica',
    label: 'Estética & Bem-estar',
    badge: 'Harmonização & Pele',
    placeholderClinica: 'Ex: Studio Lumière Estética',
    placeholderProfissional: 'Ex: Dra. Juliana Prado',
    especialidadesSugeridas: [
      'Harmonização Facial',
      'Biomedicina Estética',
      'Dermatologia Estética',
      'Estética Corporal',
      'Laser & Rejuvenescimento',
      'Limpeza de Pele Profunda'
    ],
    valorConsultaPadrao: 'R$ 200,00',
    conveniosPadrao: [],
    procedimentosPadrao: [
      { nome: 'Avaliação Estética Personalizada', valor: 'R$ 200,00', preparo: 'Vir com a pele limpa se possível' },
      { nome: 'Limpeza de Pele Profunda', valor: 'R$ 240,00', preparo: 'Evitar exposição solar intensa no dia' },
      { nome: 'Toxina Botulínica (Botox)', valor: 'A partir de R$ 1.100,00', preparo: 'Avaliação prévia com a profissional' },
      { nome: 'Bioestimulador de Colágeno', valor: 'Sob avaliação', preparo: 'Informar alergias ou medicações em uso' }
    ],
    instrucoesPadrao:
      'Atendimento particular com parcelamento em até 6x sem juros. Chegar 10 minutos antes para ficha de avaliação.',
    enderecoFicticio: 'BR-232, s/n, Curado I - Jaboatão dos Guararapes/PE (Endereço fictício de demonstração)'
  },
  outras: {
    id: 'outras',
    label: 'Outras Áreas de Saúde',
    badge: 'Psicologia, Fisio, Nutri',
    placeholderClinica: 'Ex: Instituto Equilíbrio Saúde',
    placeholderProfissional: 'Ex: Dra. Patrícia Souza',
    especialidadesSugeridas: [
      'Psicologia',
      'Fisioterapia',
      'Nutrição',
      'Fonoaudiologia',
      'Pilates Clínico',
      'Terapia Ocupacional',
      'Quiropraxia'
    ],
    valorConsultaPadrao: 'R$ 220,00',
    conveniosPadrao: ['Unimed', 'Bradesco Saúde', 'SulAmérica'],
    procedimentosPadrao: [
      { nome: 'Sessão / Consulta Inicial', valor: 'R$ 220,00', preparo: 'Chegar com 10 minutos de antecedência' },
      { nome: 'Acompanhamento / Sessão Avulsa', valor: 'R$ 180,00', preparo: 'Roupas confortáveis quando aplicável' },
      { nome: 'Pacote Mensal (4 sessões)', valor: 'R$ 640,00', preparo: 'Horários fixos combinados na avaliação' }
    ],
    instrucoesPadrao:
      'Chegar com 10 minutos de antecedência. Em caso de remarcação, avisar com pelo menos 24h de antecedência.',
    enderecoFicticio: 'BR-232, s/n, Curado I - Jaboatão dos Guararapes/PE (Endereço fictício de demonstração)'
  }
};

export function buildDemoClinicJson(params: {
  sessionId?: number | string;
  nomeClinica: string;
  nomeSecretaria: string;
  tipoClinica: TipoClinicaDemo;
  profissionais: ProfissionalDemo[];
  whatsappLead: string;
}) {
  const preset = DEMO_AREA_PRESETS[params.tipoClinica] || DEMO_AREA_PRESETS.medica;
  const profissionaisValidos = (params.profissionais || [])
    .map(p => ({
      nome: String(p.nome || '').trim(),
      especialidade: String(p.especialidade || '').trim()
    }))
    .filter(p => p.nome || p.especialidade);

  const especialistasFinais =
    profissionaisValidos.length > 0
      ? profissionaisValidos.map(p => ({
          nome: p.nome || preset.placeholderProfissional.replace(/^Ex:\s*/i, ''),
          especialidade: p.especialidade || preset.especialidadesSugeridas[0]
        }))
      : [
          {
            nome: preset.placeholderProfissional.replace(/^Ex:\s*/i, ''),
            especialidade: preset.especialidadesSugeridas[0]
          }
        ];

  const aceitaConvenio = preset.conveniosPadrao.length > 0;

  return {
    modo_demonstracao: true,
    demo_session_id: params.sessionId || null,
    demo_whatsapp_lead: normalizeBrPhone(params.whatsappLead),
    demo_aviso_ficticio:
      'DADOS COMPLEMENTARES FICTÍCIOS APENAS PARA DEMONSTRAÇÃO (endereço, valores, convênios e horário padrão Segunda a Sexta 08:00 às 18:00).',
    is_active: true,
    nome_atendente: params.nomeSecretaria.trim(),
    clinica: {
      tipoClinica: params.tipoClinica === 'estetica' ? 'outras' : params.tipoClinica,
      areaDemo: params.tipoClinica,
      nomeClinica: params.nomeClinica.trim(),
      nomeSecretaria: params.nomeSecretaria.trim(),
      endereco: preset.enderecoFicticio,
      pontoReferencia: 'Ao lado do estacionamento principal (dado fictício de demonstração)',
      estacionamento: {
        temEstacionamento: true,
        detalhes: 'Estacionamento próprio e gratuito no local (dado fictício de demonstração)'
      },
      faixaEtaria: {
        grupos: ['Crianças', 'Adolescentes', 'Adultos', 'Idosos / Geriatria'],
        regras: 'Atendemos todas as faixas etárias.'
      },
      whatsappClinica: DEMO_WHATSAPP_NUMBER,
      especialistas: especialistasFinais,
      convenios: {
        aceitaConvenio,
        planos: preset.conveniosPadrao,
        observacoes: aceitaConvenio
          ? 'Atendemos particular e os convênios listados (dados fictícios de demonstração).'
          : 'Atendimento particular com facilidade de parcelamento (dados fictícios de demonstração).'
      }
    },
    integracoes: {
      opcoesAgendamento: {
        whatsapp: true,
        calendar: true
      },
      // Em modo demonstração, as notificações são direcionadas ao próprio WhatsApp do interessado (Opção B — Efeito UAU)
      whatsappHumano: normalizeBrPhone(params.whatsappLead),
      whatsappReceberAgendamento: normalizeBrPhone(params.whatsappLead)
    },
    horarios: {
      tempoConsulta: '30',
      valorConsulta: preset.valorConsultaPadrao,
      prazoRetorno: 'Até 30 dias',
      modalidadeAtendimento: 'Apenas Presencial',
      blocosHorario: [
        {
          dias: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'],
          inicio: '08:00',
          fim: '18:00'
        }
      ],
      formasPagamento: ['Pix', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro'],
      parcelamentoMaximo: 'Até 3x',
      regraJuros: 'Sem juros'
    },
    procedimentosExames: {
      lista: preset.procedimentosPadrao,
      entregaResultados: {
        forma: 'whatsapp_recepcao',
        detalhe: 'Enviamos os resultados diretamente pelo WhatsApp assim que ficam prontos.'
      },
      instrucoesGerais: preset.instrucoesPadrao
    }
  };
}
