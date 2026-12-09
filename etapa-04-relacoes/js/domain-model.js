/**
 * SCADA · AgroDrone — Etapa 04: Relações Binárias sobre a Planta
 * Módulo: DomainModel (Integrante 1 — Arthur)
 *
 * Responsável pelo modelo de domínio do Drone Agrícola de Pulverização
 * (Estação de Solo + Unidade Embarcada), carregamento dos cenários JSON
 * com fallback offline para file://, criação/validação de vértices e arestas
 * e cálculo de posicionamento automático no canvas.
 */
(function (global) {
  'use strict';

  var ns = (global.SCADARelacoes = global.SCADARelacoes || {});

  var CANVAS_BOUNDS = {
    width: 920,
    height: 560,
    paddingX: 84,
    paddingY: 78
  };

  /**
   * Cópia embutida idêntica a data/drone-relacoes.json para garantir
   * funcionamento 100% estático mesmo quando aberto diretamente via file://
   * (onde navegadores bloqueiam fetch de arquivos locais por CORS).
   */
  var FALLBACK_DATASET = {
    metadata: {
      project: 'SCADA · AgroDrone',
      discipline: 'ECAA08 — Arquitetura de Sistemas SCADA',
      institution: 'UNIFEI',
      group: 'Grupo 06',
      module: 'Etapa 04 — Simulador Gráfico de Relações da Planta',
      plant: 'Drone Agrícola de Pulverização (Estação de Solo + Unidade Embarcada)',
      team: [
        { name: 'Arthur', role: 'Modelo e dados do drone' },
        { name: 'Caique', role: 'Motor matemático de relações' },
        { name: 'Luis Felipe', role: 'Renderização gráfica interativa do grafo' },
        { name: 'Marina', role: 'Interface HTML/CSS, integração e documentação' }
      ]
    },
    subsystems: {
      solo: { id: 'solo', label: 'Estação de Solo', color: '#F59E5D' },
      hidraulica: { id: 'hidraulica', label: 'Malha Hidráulica Embarcada', color: '#8CC7D6' },
      voo: { id: 'voo', label: 'Aviônica & Energia', color: '#CFF266' },
      supervisao: { id: 'supervisao', label: 'SCADA & Telemetria', color: '#F7C65E' },
      estado: { id: 'estado', label: 'Estados Operacionais', color: '#B8D0C1' }
    },
    edgeTypes: {
      fluxo: { id: 'fluxo', label: 'Fluxo de Calda', color: '#8CC7D6', dashed: false },
      comando: { id: 'comando', label: 'Comando / Atuação', color: '#F59E5D', dashed: false },
      telemetria: { id: 'telemetria', label: 'Telemetria / Sensor', color: '#F7C65E', dashed: true },
      energia: { id: 'energia', label: 'Alimentação Elétrica', color: '#CFF266', dashed: false },
      transicao: { id: 'transicao', label: 'Transição / Dependência', color: '#B8D0C1', dashed: false }
    },
    presets: [
      {
        id: 'planta_completa',
        name: 'Planta Completa — Operação SCADA AgroDrone',
        badge: 'Planta Real + Auto-laços + Bidirecionais',
        description:
          'Grafo completo de acoplamento entre Estação de Solo, Malha Hidráulica, Aviônica e Servidor SCADA, incluindo auto-laços operacionais (recirculação, estabilização RTK/LiDAR e watchdog) e enlaces bidirecionais de telemetria/comando.',
        relationMeaning: '(u, v) ∈ R ⇔ u envia fluido, energia, comando ou telemetria direta para v',
        nodes: [
          {
            id: 'EST_TNQ',
            label: 'Tanque de Calda',
            tag: 'EST_LT_01',
            subsystem: 'solo',
            description: 'Tanque estacionário de preparo e mistura da calda agrícola (0–500 L).',
            x: 140,
            y: 135
          },
          {
            id: 'EST_ABAST',
            label: 'Skid Abastecimento',
            tag: 'EST_PMP_01 / EST_XV_01',
            subsystem: 'solo',
            description: 'Bomba de transferência e válvula solenoide de engate rápido na estação de solo.',
            x: 140,
            y: 365
          },
          {
            id: 'DRN_RES',
            label: 'Reservatório VANT',
            tag: 'DRN_LT_01',
            subsystem: 'hidraulica',
            description: 'Tanque embarcado de calda (0–30 L) com medição de nível ultrassônica.',
            x: 365,
            y: 425
          },
          {
            id: 'DRN_PMP',
            label: 'Bomba Pulverização',
            tag: 'DRN_PMP_01 / DRN_PT_01',
            subsystem: 'hidraulica',
            description: 'Bomba hidráulica PWM embarcada com transmissor de pressão piezorresistivo.',
            x: 585,
            y: 425
          },
          {
            id: 'DRN_BIC',
            label: 'Válvulas & Bicos',
            tag: 'DRN_XV_01 / DRN_FT_01',
            subsystem: 'hidraulica',
            description: 'Seccionadoras solenoides, bicos atomizadores e fluxômetro eletromagnético.',
            x: 790,
            y: 355
          },
          {
            id: 'DRN_BAT',
            label: 'Bateria LiPo 14S',
            tag: 'DRN_ET_01',
            subsystem: 'voo',
            description: 'Banco energético principal (44,4–51,8 V) com monitor Hall de tensão e corrente.',
            x: 775,
            y: 140
          },
          {
            id: 'DRN_NAV',
            label: 'GNSS RTK & Altitude',
            tag: 'DRN_GPS_01 / DRN_ZT_01',
            subsystem: 'voo',
            description: 'Controlador de voo com módulo GNSS RTK dual, LiDAR de copa e barômetro.',
            x: 570,
            y: 95
          },
          {
            id: 'SCADA_SRV',
            label: 'Servidor SCADA',
            tag: 'RTU / HMI',
            subsystem: 'supervisao',
            description: 'Núcleo de intertravamento lógico, diagnóstico de falhas e supervisão remota.',
            x: 455,
            y: 245
          }
        ],
        edges: [
          { from: 'EST_TNQ', to: 'EST_TNQ', type: 'fluxo', label: 'Recirculação contínua' },
          { from: 'EST_TNQ', to: 'EST_ABAST', type: 'fluxo', label: 'Sucção de calda' },
          { from: 'EST_ABAST', to: 'DRN_RES', type: 'fluxo', label: 'Abastecimento solo→VANT' },
          { from: 'DRN_RES', to: 'DRN_PMP', type: 'fluxo', label: 'Alimentação da bomba' },
          { from: 'DRN_PMP', to: 'DRN_BIC', type: 'fluxo', label: 'Linha pressurizada' },
          { from: 'DRN_BAT', to: 'DRN_PMP', type: 'energia', label: 'Barramento 24 V PWM' },
          { from: 'DRN_BAT', to: 'DRN_NAV', type: 'energia', label: 'Alimentação aviônica' },
          { from: 'EST_TNQ', to: 'SCADA_SRV', type: 'telemetria', label: 'EST_LT_01 (%)' },
          { from: 'EST_ABAST', to: 'SCADA_SRV', type: 'telemetria', label: 'Status válvula/bomba' },
          { from: 'DRN_RES', to: 'SCADA_SRV', type: 'telemetria', label: 'DRN_LT_01 (%)' },
          { from: 'DRN_BIC', to: 'SCADA_SRV', type: 'telemetria', label: 'DRN_FT_01 (L/min)' },
          { from: 'SCADA_SRV', to: 'EST_ABAST', type: 'comando', label: 'Permissivo abastec.' },
          { from: 'SCADA_SRV', to: 'DRN_BIC', type: 'comando', label: 'Seccionamento DRN_XV_01' },
          { from: 'SCADA_SRV', to: 'DRN_PMP', type: 'comando', label: 'Setpoint PWM bomba' },
          { from: 'DRN_PMP', to: 'SCADA_SRV', type: 'telemetria', label: 'DRN_PT_01 (bar)' },
          { from: 'SCADA_SRV', to: 'DRN_NAV', type: 'comando', label: 'Rota / RTL seguro' },
          { from: 'DRN_NAV', to: 'SCADA_SRV', type: 'telemetria', label: 'RTK & altitude LiDAR' },
          { from: 'DRN_BAT', to: 'SCADA_SRV', type: 'telemetria', label: 'DRN_ET_01 (V / %)' },
          { from: 'SCADA_SRV', to: 'DRN_BAT', type: 'comando', label: 'Corte carga crítica' },
          { from: 'DRN_NAV', to: 'DRN_NAV', type: 'transicao', label: 'Malha RTK/LiDAR' },
          { from: 'SCADA_SRV', to: 'SCADA_SRV', type: 'transicao', label: 'Watchdog SCADA' }
        ]
      },
      {
        id: 'ordem_parcial',
        name: 'Ordem Parcial — Hierarquia de Permissivos & Fluxo',
        badge: 'Reflexiva · Antissimétrica · Transitiva',
        description:
          'Relação de precedência causal (u ⪯ v): u é pré-requisito físico ou lógico de v para liberar a pulverização. É reflexiva, antissimétrica e transitiva, porém não total porque o Tanque de Solo e a Bateria do Drone são ramos paralelos independentes.',
        relationMeaning: '(u, v) ∈ R ⇔ u é pré-requisito causal (ou igual) para a operação de v',
        nodes: [
          {
            id: 'EST_TNQ',
            label: 'Tanque de Solo',
            tag: 'EST_LT_01',
            subsystem: 'solo',
            description: 'Pré-requisito de calda preparada na estação de solo.',
            x: 140,
            y: 155
          },
          {
            id: 'EST_ABAST',
            label: 'Skid Abastecimento',
            tag: 'EST_PMP_01',
            subsystem: 'solo',
            description: 'Transfere a calda do tanque estacionário ao reservatório do drone.',
            x: 310,
            y: 155
          },
          {
            id: 'DRN_RES',
            label: 'Reservatório VANT',
            tag: 'DRN_LT_01',
            subsystem: 'hidraulica',
            description: 'Armazena a calda embarcada disponível para bombeamento.',
            x: 495,
            y: 155
          },
          {
            id: 'DRN_BAT',
            label: 'Bateria LiPo 14S',
            tag: 'DRN_ET_01',
            subsystem: 'voo',
            description: 'Fonte energética paralela necessária para bomba e aviônica.',
            x: 310,
            y: 405
          },
          {
            id: 'DRN_PMP',
            label: 'Bomba Embarcada',
            tag: 'DRN_PMP_01',
            subsystem: 'hidraulica',
            description: 'Depende tanto do reservatório (calda) quanto da bateria (energia).',
            x: 635,
            y: 280
          },
          {
            id: 'DRN_BIC',
            label: 'Bicos Pulverizadores',
            tag: 'DRN_XV_01',
            subsystem: 'hidraulica',
            description: 'Atuação final de pulverização na faixa de aplicação.',
            x: 815,
            y: 185
          },
          {
            id: 'DRN_NAV',
            label: 'Voo em Rota RTK',
            tag: 'DRN_GPS_01',
            subsystem: 'voo',
            description: 'Sustentação e navegação autônoma alimentadas pela bateria.',
            x: 815,
            y: 405
          }
        ],
        edges: [
          { from: 'EST_TNQ', to: 'EST_TNQ', type: 'transicao', label: 'Auto-permissivo' },
          { from: 'EST_ABAST', to: 'EST_ABAST', type: 'transicao', label: 'Auto-permissivo' },
          { from: 'DRN_RES', to: 'DRN_RES', type: 'transicao', label: 'Auto-permissivo' },
          { from: 'DRN_BAT', to: 'DRN_BAT', type: 'transicao', label: 'Auto-permissivo' },
          { from: 'DRN_PMP', to: 'DRN_PMP', type: 'transicao', label: 'Auto-permissivo' },
          { from: 'DRN_BIC', to: 'DRN_BIC', type: 'transicao', label: 'Auto-permissivo' },
          { from: 'DRN_NAV', to: 'DRN_NAV', type: 'transicao', label: 'Auto-permissivo' },
          { from: 'EST_TNQ', to: 'EST_ABAST', type: 'fluxo', label: 'Libera sucção' },
          { from: 'EST_TNQ', to: 'DRN_RES', type: 'transicao', label: 'Fecho transitivo' },
          { from: 'EST_TNQ', to: 'DRN_PMP', type: 'transicao', label: 'Fecho transitivo' },
          { from: 'EST_TNQ', to: 'DRN_BIC', type: 'transicao', label: 'Fecho transitivo' },
          { from: 'EST_ABAST', to: 'DRN_RES', type: 'fluxo', label: 'Enche VANT' },
          { from: 'EST_ABAST', to: 'DRN_PMP', type: 'transicao', label: 'Fecho transitivo' },
          { from: 'EST_ABAST', to: 'DRN_BIC', type: 'transicao', label: 'Fecho transitivo' },
          { from: 'DRN_RES', to: 'DRN_PMP', type: 'fluxo', label: 'Calda na sucção' },
          { from: 'DRN_RES', to: 'DRN_BIC', type: 'transicao', label: 'Fecho transitivo' },
          { from: 'DRN_BAT', to: 'DRN_PMP', type: 'energia', label: 'Alimenta bomba' },
          { from: 'DRN_BAT', to: 'DRN_BIC', type: 'transicao', label: 'Fecho transitivo' },
          { from: 'DRN_BAT', to: 'DRN_NAV', type: 'energia', label: 'Alimenta propulsão' },
          { from: 'DRN_PMP', to: 'DRN_BIC', type: 'fluxo', label: 'Pressuriza bicos' }
        ]
      },
      {
        id: 'ordem_total',
        name: 'Ordem Total — Sequência Linear de Estados da Missão',
        badge: 'Ordem Parcial + Totalidade',
        description:
          'Cadeia sequencial completa dos estados operacionais da missão agrícola (S0 ≤ S1 ≤ S2 ≤ S3 ≤ S4). Todos os pares de estados são comparáveis entre si, satisfazendo Reflexividade, Antissimetria, Transitividade e Totalidade.',
        relationMeaning: '(Si, Sj) ∈ R ⇔ o estado Si precede ou coincide com Sj na linha do tempo da missão',
        nodes: [
          {
            id: 'S0_SOLO',
            label: 'S0 · Prontidão Solo',
            tag: 'EST_CHECK',
            subsystem: 'estado',
            description: 'Checagem pré-voo, telemetria pareada e calibração de sensores.',
            x: 115,
            y: 280
          },
          {
            id: 'S1_ABAST',
            label: 'S1 · Abastecimento',
            tag: 'EST_XV_01=1',
            subsystem: 'solo',
            description: 'Transferência controlada de calda da estação de solo para o VANT.',
            x: 290,
            y: 280
          },
          {
            id: 'S2_DECOL',
            label: 'S2 · Decolagem RTK',
            tag: 'DRN_ZT_01↑',
            subsystem: 'voo',
            description: 'Subida vertical até a altitude de cruzeiro e alinhamento ao talhão.',
            x: 465,
            y: 280
          },
          {
            id: 'S3_PULV',
            label: 'S3 · Pulverização',
            tag: 'DRN_PMP_01>0',
            subsystem: 'hidraulica',
            description: 'Aplicação ativa sobre a lavoura com controle de vazão e pressão.',
            x: 640,
            y: 280
          },
          {
            id: 'S4_POUSO',
            label: 'S4 · Retorno & Pouso',
            tag: 'RTL_SAFE',
            subsystem: 'supervisao',
            description: 'Corte de bicos, retorno à base (RTL) e desarmamento seguro.',
            x: 815,
            y: 280
          }
        ],
        edges: [
          { from: 'S0_SOLO', to: 'S0_SOLO', type: 'transicao', label: 'S0 ≤ S0' },
          { from: 'S1_ABAST', to: 'S1_ABAST', type: 'transicao', label: 'S1 ≤ S1' },
          { from: 'S2_DECOL', to: 'S2_DECOL', type: 'transicao', label: 'S2 ≤ S2' },
          { from: 'S3_PULV', to: 'S3_PULV', type: 'transicao', label: 'S3 ≤ S3' },
          { from: 'S4_POUSO', to: 'S4_POUSO', type: 'transicao', label: 'S4 ≤ S4' },
          { from: 'S0_SOLO', to: 'S1_ABAST', type: 'transicao', label: 'Libera abastec.' },
          { from: 'S0_SOLO', to: 'S2_DECOL', type: 'transicao', label: 'S0 ≤ S2' },
          { from: 'S0_SOLO', to: 'S3_PULV', type: 'transicao', label: 'S0 ≤ S3' },
          { from: 'S0_SOLO', to: 'S4_POUSO', type: 'transicao', label: 'S0 ≤ S4' },
          { from: 'S1_ABAST', to: 'S2_DECOL', type: 'transicao', label: 'Tanque cheio' },
          { from: 'S1_ABAST', to: 'S3_PULV', type: 'transicao', label: 'S1 ≤ S3' },
          { from: 'S1_ABAST', to: 'S4_POUSO', type: 'transicao', label: 'S1 ≤ S4' },
          { from: 'S2_DECOL', to: 'S3_PULV', type: 'transicao', label: 'Chegou ao talhão' },
          { from: 'S2_DECOL', to: 'S4_POUSO', type: 'transicao', label: 'S2 ≤ S4' },
          { from: 'S3_PULV', to: 'S4_POUSO', type: 'transicao', label: 'Fim de faixa / RTL' }
        ]
      },
      {
        id: 'equivalencia',
        name: 'Equivalência — Partição por Domínio Físico',
        badge: 'Reflexiva · Simétrica · Transitiva',
        description:
          'Particiona os elementos do drone em três classes de equivalência acopladas: Estação de Solo, Malha Hidráulica Embarcada e Aviônica/Energia. Configura Relação de Equivalência (não é ordem por violar a antissimetria nos pares bidirecionais).',
        relationMeaning: '(u, v) ∈ R ⇔ u e v pertencem ao mesmo subsistema físico de operação',
        nodes: [
          {
            id: 'EST_TNQ',
            label: 'Tanque de Solo',
            tag: 'EST_LT_01',
            subsystem: 'solo',
            description: 'Classe 1: Estação de Solo.',
            x: 165,
            y: 170
          },
          {
            id: 'EST_ABAST',
            label: 'Bomba Abastec.',
            tag: 'EST_PMP_01',
            subsystem: 'solo',
            description: 'Classe 1: Estação de Solo.',
            x: 165,
            y: 390
          },
          {
            id: 'DRN_RES',
            label: 'Reservatório VANT',
            tag: 'DRN_LT_01',
            subsystem: 'hidraulica',
            description: 'Classe 2: Malha Hidráulica Embarcada.',
            x: 460,
            y: 130
          },
          {
            id: 'DRN_PMP',
            label: 'Bomba Pulveriz.',
            tag: 'DRN_PMP_01',
            subsystem: 'hidraulica',
            description: 'Classe 2: Malha Hidráulica Embarcada.',
            x: 385,
            y: 385
          },
          {
            id: 'DRN_BIC',
            label: 'Bicos & Válvulas',
            tag: 'DRN_XV_01',
            subsystem: 'hidraulica',
            description: 'Classe 2: Malha Hidráulica Embarcada.',
            x: 555,
            y: 385
          },
          {
            id: 'DRN_BAT',
            label: 'Bateria LiPo 14S',
            tag: 'DRN_ET_01',
            subsystem: 'voo',
            description: 'Classe 3: Aviônica & Energia.',
            x: 765,
            y: 170
          },
          {
            id: 'DRN_NAV',
            label: 'GNSS RTK & LiDAR',
            tag: 'DRN_GPS_01',
            subsystem: 'voo',
            description: 'Classe 3: Aviônica & Energia.',
            x: 765,
            y: 390
          }
        ],
        edges: [
          { from: 'EST_TNQ', to: 'EST_TNQ', type: 'fluxo', label: 'Mesmo subsistema' },
          { from: 'EST_ABAST', to: 'EST_ABAST', type: 'fluxo', label: 'Mesmo subsistema' },
          { from: 'EST_TNQ', to: 'EST_ABAST', type: 'fluxo', label: 'Solo ↔ Solo' },
          { from: 'EST_ABAST', to: 'EST_TNQ', type: 'fluxo', label: 'Solo ↔ Solo' },
          { from: 'DRN_RES', to: 'DRN_RES', type: 'fluxo', label: 'Mesma malha' },
          { from: 'DRN_PMP', to: 'DRN_PMP', type: 'fluxo', label: 'Mesma malha' },
          { from: 'DRN_BIC', to: 'DRN_BIC', type: 'fluxo', label: 'Mesma malha' },
          { from: 'DRN_RES', to: 'DRN_PMP', type: 'fluxo', label: 'Hidráulica' },
          { from: 'DRN_PMP', to: 'DRN_RES', type: 'fluxo', label: 'Hidráulica' },
          { from: 'DRN_PMP', to: 'DRN_BIC', type: 'fluxo', label: 'Hidráulica' },
          { from: 'DRN_BIC', to: 'DRN_PMP', type: 'fluxo', label: 'Hidráulica' },
          { from: 'DRN_RES', to: 'DRN_BIC', type: 'fluxo', label: 'Hidráulica' },
          { from: 'DRN_BIC', to: 'DRN_RES', type: 'fluxo', label: 'Hidráulica' },
          { from: 'DRN_BAT', to: 'DRN_BAT', type: 'energia', label: 'Mesmo bloco' },
          { from: 'DRN_NAV', to: 'DRN_NAV', type: 'energia', label: 'Mesmo bloco' },
          { from: 'DRN_BAT', to: 'DRN_NAV', type: 'energia', label: 'Voo ↔ Voo' },
          { from: 'DRN_NAV', to: 'DRN_BAT', type: 'telemetria', label: 'Voo ↔ Voo' }
        ]
      }
    ]
  };

  var activeDataset = deepClone(FALLBACK_DATASET);

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function sanitizeId(rawId) {
    return String(rawId || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  /**
   * Carrega o JSON de dados do drone via fetch quando servido por HTTP/HTTPS
   * (GitHub Pages / Live Server) e usa o dataset embutido como fallback seguro.
   */
  function loadDataset() {
    if (typeof global.fetch !== 'function' || (global.location && global.location.protocol === 'file:')) {
      activeDataset = deepClone(FALLBACK_DATASET);
      return Promise.resolve(deepClone(activeDataset));
    }

    return global
      .fetch('./data/drone-relacoes.json', { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        return response.json();
      })
      .then(function (json) {
        if (json && Array.isArray(json.presets) && json.subsystems && json.edgeTypes) {
          activeDataset = json;
        }
        return deepClone(activeDataset);
      })
      .catch(function () {
        activeDataset = deepClone(FALLBACK_DATASET);
        return deepClone(activeDataset);
      });
  }

  function getDataset() {
    return deepClone(activeDataset);
  }

  function getSubsystems() {
    return deepClone(activeDataset.subsystems);
  }

  function getEdgeTypes() {
    return deepClone(activeDataset.edgeTypes);
  }

  function getPresets() {
    return deepClone(activeDataset.presets);
  }

  function getPresetById(id) {
    var list = activeDataset.presets || [];
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) {
        return deepClone(list[i]);
      }
    }
    return list.length > 0 ? deepClone(list[0]) : null;
  }

  /**
   * Encontra uma posição livre no canvas evitando sobreposição direta com nós existentes.
   */
  function findFreePosition(existingNodes, subsystemId) {
    var anchors = {
      solo: { x: 165, y: 240 },
      hidraulica: { x: 460, y: 360 },
      voo: { x: 740, y: 175 },
      supervisao: { x: 460, y: 180 },
      estado: { x: 460, y: 280 }
    };
    var base = anchors[subsystemId] || { x: CANVAS_BOUNDS.width / 2, y: CANVAS_BOUNDS.height / 2 };

    for (var ring = 0; ring <= 6; ring += 1) {
      var steps = ring === 0 ? 1 : 8;
      var radius = ring * 68;
      for (var s = 0; s < steps; s += 1) {
        var angle = (Math.PI * 2 * s) / steps;
        var candidateX = clamp(
          Math.round(base.x + Math.cos(angle) * radius),
          CANVAS_BOUNDS.paddingX,
          CANVAS_BOUNDS.width - CANVAS_BOUNDS.paddingX
        );
        var candidateY = clamp(
          Math.round(base.y + Math.sin(angle) * radius),
          CANVAS_BOUNDS.paddingY,
          CANVAS_BOUNDS.height - CANVAS_BOUNDS.paddingY
        );

        var overlaps = existingNodes.some(function (node) {
          var dx = node.x - candidateX;
          var dy = node.y - candidateY;
          return Math.hypot(dx, dy) < 86;
        });

        if (!overlaps) {
          return { x: candidateX, y: candidateY };
        }
      }
    }

    return {
      x: clamp(base.x + (existingNodes.length % 4) * 35, CANVAS_BOUNDS.paddingX, CANVAS_BOUNDS.width - CANVAS_BOUNDS.paddingX),
      y: clamp(base.y + (existingNodes.length % 3) * 35, CANVAS_BOUNDS.paddingY, CANVAS_BOUNDS.height - CANVAS_BOUNDS.paddingY)
    };
  }

  /**
   * Valida e cria um novo vértice V para a planta do drone.
   */
  function createNode(input, existingNodes) {
    var nodes = existingNodes || [];
    var id = sanitizeId(input && input.id);
    var label = String((input && input.label) || '').trim();
    var tag = String((input && input.tag) || '').trim();
    var subsystem = (input && input.subsystem) || 'hidraulica';
    var description = String((input && input.description) || '').trim();

    if (!id) {
      return { ok: false, error: 'Informe um identificador válido para o vértice (ex.: DRN_FLT).' };
    }
    if (id.length > 14) {
      return { ok: false, error: 'O ID do vértice deve ter no máximo 14 caracteres.' };
    }
    if (nodes.some(function (n) { return n.id === id; })) {
      return { ok: false, error: 'Já existe um vértice com o ID "' + id + '".' };
    }
    if (!label) {
      label = id;
    }
    if (!activeDataset.subsystems[subsystem]) {
      subsystem = 'hidraulica';
    }

    var pos =
      typeof input.x === 'number' && typeof input.y === 'number'
        ? {
            x: clamp(input.x, CANVAS_BOUNDS.paddingX, CANVAS_BOUNDS.width - CANVAS_BOUNDS.paddingX),
            y: clamp(input.y, CANVAS_BOUNDS.paddingY, CANVAS_BOUNDS.height - CANVAS_BOUNDS.paddingY)
          }
        : findFreePosition(nodes, subsystem);

    return {
      ok: true,
      node: {
        id: id,
        label: label,
        tag: tag || id,
        subsystem: subsystem,
        description: description || 'Elemento adicionado dinamicamente à planta SCADA · AgroDrone.',
        x: pos.x,
        y: pos.y
      }
    };
  }

  /**
   * Valida e cria uma nova aresta direcionada (u, v) ∈ R.
   */
  function createEdge(input, existingNodes, existingEdges) {
    var nodes = existingNodes || [];
    var edges = existingEdges || [];
    var from = String((input && input.from) || '').trim();
    var to = String((input && input.to) || '').trim();
    var type = (input && input.type) || 'fluxo';
    var label = String((input && input.label) || '').trim();

    if (!from || !to) {
      return { ok: false, error: 'Selecione o vértice de origem e o vértice de destino.' };
    }
    var hasFrom = nodes.some(function (n) { return n.id === from; });
    var hasTo = nodes.some(function (n) { return n.id === to; });
    if (!hasFrom || !hasTo) {
      return { ok: false, error: 'Origem ou destino não pertencem ao conjunto de vértices V.' };
    }
    if (edges.some(function (e) { return e.from === from && e.to === to; })) {
      return { ok: false, error: 'O par ordenado (' + from + ', ' + to + ') já pertence à relação R.' };
    }
    if (!activeDataset.edgeTypes[type]) {
      type = 'transicao';
    }

    var defaultLabel = from === to ? 'Auto-laço' : activeDataset.edgeTypes[type].label;

    return {
      ok: true,
      edge: {
        from: from,
        to: to,
        type: type,
        label: label || defaultLabel
      }
    };
  }

  /**
   * Recalcula coordenadas de todos os vértices no canvas SVG.
   * Modos suportados: 'subsystem' (agrupamento por camada física) e 'circular'.
   */
  function computeAutoLayout(nodes, mode) {
    var list = deepClone(nodes || []);
    if (list.length === 0) {
      return list;
    }

    if (mode === 'circular') {
      var cx = CANVAS_BOUNDS.width / 2;
      var cy = CANVAS_BOUNDS.height / 2;
      var rx = Math.min(320, 175 + list.length * 16);
      var ry = Math.min(205, 130 + list.length * 10);

      for (var i = 0; i < list.length; i += 1) {
        var angle = -Math.PI / 2 + (Math.PI * 2 * i) / list.length;
        list[i].x = Math.round(cx + rx * Math.cos(angle));
        list[i].y = Math.round(cy + ry * Math.sin(angle));
      }
      return list;
    }

    // Modo 'subsystem': colunas por domínio físico do drone agrícola
    var columns = {
      solo: 155,
      hidraulica: 425,
      supervisao: 530,
      voo: 765,
      estado: 460
    };
    var buckets = {};
    list.forEach(function (node) {
      var key = node.subsystem || 'hidraulica';
      if (!buckets[key]) {
        buckets[key] = [];
      }
      buckets[key].push(node);
    });

    Object.keys(buckets).forEach(function (key) {
      var group = buckets[key];
      var isHorizontalRow = key === 'estado';
      if (isHorizontalRow) {
        var usableW = CANVAS_BOUNDS.width - 2 * CANVAS_BOUNDS.paddingX;
        for (var j = 0; j < group.length; j += 1) {
          group[j].x =
            group.length === 1
              ? CANVAS_BOUNDS.width / 2
              : Math.round(CANVAS_BOUNDS.paddingX + (usableW * j) / (group.length - 1));
          group[j].y = 280;
        }
        return;
      }

      var colX = columns[key] || 460;
      var usableH = CANVAS_BOUNDS.height - 2 * CANVAS_BOUNDS.paddingY;
      for (var k = 0; k < group.length; k += 1) {
        var offsetX = key === 'hidraulica' && group.length > 2 ? (k % 2 === 0 ? -42 : 42) : 0;
        group[k].x = clamp(colX + offsetX, CANVAS_BOUNDS.paddingX, CANVAS_BOUNDS.width - CANVAS_BOUNDS.paddingX);
        group[k].y =
          group.length === 1
            ? Math.round(CANVAS_BOUNDS.height / 2)
            : Math.round(CANVAS_BOUNDS.paddingY + (usableH * k) / (group.length - 1));
      }
    });

    return list;
  }

  ns.DomainModel = {
    CANVAS_BOUNDS: CANVAS_BOUNDS,
    loadDataset: loadDataset,
    getDataset: getDataset,
    getSubsystems: getSubsystems,
    getEdgeTypes: getEdgeTypes,
    getPresets: getPresets,
    getPresetById: getPresetById,
    createNode: createNode,
    createEdge: createEdge,
    computeAutoLayout: computeAutoLayout,
    sanitizeId: sanitizeId
  };
})(typeof window !== 'undefined' ? window : globalThis);

