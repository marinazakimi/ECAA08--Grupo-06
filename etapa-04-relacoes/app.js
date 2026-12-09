/**
 * SCADA · AgroDrone — Etapa 04: Relações Binárias sobre a Planta
 * Módulo: App Controller (Integrante 4 — Marina)
 *
 * Integra DomainModel, RelationsEngine e GraphRenderer em um simulador
 * 100% estático e reativo:
 *  - Carregamento de cenários do Drone Agrícola de Pulverização
 *  - Inclusão/remoção dinâmica de vértices V e arestas direcionadas R
 *  - Matriz de adjacência clicável, inspetor, fechos matemáticos e destaque de violações
 */
(function (global) {
  'use strict';

  var ns = global.SCADARelacoes || {};
  var DomainModel = ns.DomainModel;
  var RelationsEngine = ns.RelationsEngine;
  var GraphRenderer = ns.GraphRenderer;

  var state = {
    subsystems: {},
    edgeTypes: {},
    presets: [],
    activePresetId: 'planta_completa',
    nodes: [],
    edges: [],
    selectedNodeId: null,
    selectedEdgeKey: null,
    activeHighlightProp: null,
    analysis: null
  };

  var renderer = null;
  var toastTimer = null;

  var dom = {};

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, isError) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.toggle('is-error', Boolean(isError));
    dom.toast.classList.add('visible');
    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }
    toastTimer = global.setTimeout(function () {
      dom.toast.classList.remove('visible');
    }, 3200);
  }

  function cacheDom() {
    dom.navToggle = $('navToggle');
    dom.navLinks = $('navLinks');
    dom.presetButtons = $('presetButtons');
    dom.presetBadge = $('presetBadge');
    dom.presetDescription = $('presetDescription');
    dom.relationMeaningText = $('relationMeaningText');

    dom.graphSvg = $('graphSvg');
    dom.hoverHud = $('hoverHud');
    dom.legendItems = $('legendItems');
    dom.metricVertices = $('metricVertices');
    dom.metricEdges = $('metricEdges');
    dom.metricLoops = $('metricLoops');
    dom.metricBidir = $('metricBidir');

    dom.btnLayoutSubsystem = $('btnLayoutSubsystem');
    dom.btnLayoutCircular = $('btnLayoutCircular');
    dom.btnClosureReflexive = $('btnClosureReflexive');
    dom.btnClosureSymmetric = $('btnClosureSymmetric');
    dom.btnClosureTransitive = $('btnClosureTransitive');
    dom.btnClearEdges = $('btnClearEdges');
    dom.btnResetPreset = $('btnResetPreset');
    dom.btnZoomIn = $('btnZoomIn');
    dom.btnZoomOut = $('btnZoomOut');
    dom.btnZoomReset = $('btnZoomReset');

    dom.inspectorBody = $('inspectorBody');
    dom.btnClearHighlight = $('btnClearHighlight');

    dom.matrixContainer = $('matrixContainer');
    dom.formalPairsContainer = $('formalPairsContainer');
    dom.tabMatrix = $('tabMatrix');
    dom.tabPairs = $('tabPairs');

    dom.classificationCard = $('classificationCard');
    dom.classificationBadge = $('classificationBadge');
    dom.classificationTitle = $('classificationTitle');
    dom.classificationSummary = $('classificationSummary');
    dom.classificationFlags = $('classificationFlags');
    dom.propertiesList = $('propertiesList');

    dom.formAddEdge = $('formAddEdge');
    dom.edgeFromSelect = $('edgeFromSelect');
    dom.edgeToSelect = $('edgeToSelect');
    dom.edgeTypeSelect = $('edgeTypeSelect');
    dom.edgeLabelInput = $('edgeLabelInput');
    dom.edgeBidirectionalCheck = $('edgeBidirectionalCheck');
    dom.btnQuickSelfLoop = $('btnQuickSelfLoop');

    dom.formAddNode = $('formAddNode');
    dom.nodeIdInput = $('nodeIdInput');
    dom.nodeTagInput = $('nodeTagInput');
    dom.nodeLabelInput = $('nodeLabelInput');
    dom.nodeSubsystemSelect = $('nodeSubsystemSelect');
    dom.nodeDescInput = $('nodeDescInput');

    dom.manageContainer = $('manageContainer');
    dom.manageNodeCount = $('manageNodeCount');
    dom.manageEdgeCount = $('manageEdgeCount');
    dom.manageNodeList = $('manageNodeList');
    dom.manageEdgeList = $('manageEdgeList');

    dom.toast = $('toast');
  }

  function loadPreset(presetId) {
    var preset = DomainModel.getPresetById(presetId);
    if (!preset) return;

    state.activePresetId = preset.id;
    state.nodes = preset.nodes.map(function (n) {
      return Object.assign({}, n);
    });
    state.edges = preset.edges.map(function (e) {
      return Object.assign({}, e);
    });
    state.selectedNodeId = null;
    state.selectedEdgeKey = null;
    state.activeHighlightProp = null;

    if (renderer) {
      renderer.clearHighlight();
      renderer.setSelection({ nodeId: null, edgeKey: null });
      renderer.resetView();
    }

    renderPresetsBar();
    syncAll();
  }

  function syncAll() {
    state.analysis = RelationsEngine.analyzeRelation(state.nodes, state.edges);

    if (renderer) {
      renderer.setData(state.nodes, state.edges);
      renderer.setSelection({
        nodeId: state.selectedNodeId,
        edgeKey: state.selectedEdgeKey
      });
    }

    if (state.activeHighlightProp) {
      applyPropertyHighlight(state.activeHighlightProp, true);
    }

    renderMetrics();
    renderSelectOptions();
    renderClassification();
    renderProperties();
    renderInspector();
    renderMatrix();
    renderFormalPairs();
    renderManageLists();
  }

  function renderPresetsBar() {
    var activePreset = null;
    var buttonsHtml = state.presets
      .map(function (p) {
        var isActive = p.id === state.activePresetId;
        if (isActive) activePreset = p;
        return (
          '<button type="button" class="preset-btn' +
          (isActive ? ' active' : '') +
          '" data-preset-id="' +
          escapeHtml(p.id) +
          '">' +
          escapeHtml(p.name.split(' — ')[0]) +
          '</button>'
        );
      })
      .join('');

    dom.presetButtons.innerHTML = buttonsHtml;
    if (activePreset) {
      dom.presetBadge.textContent = activePreset.badge || activePreset.name;
      dom.presetDescription.textContent = activePreset.description || '';
      dom.relationMeaningText.textContent = activePreset.relationMeaning || 'R ⊆ V × V';
    }
  }

  function renderLegend() {
    var items = Object.keys(state.edgeTypes).map(function (key) {
      var info = state.edgeTypes[key];
      return (
        '<span class="legend-item">' +
        '<span class="legend-swatch' +
        (info.dashed ? ' dashed' : '') +
        '" style="background:' +
        escapeHtml(info.color) +
        '; border-color:' +
        escapeHtml(info.color) +
        '"></span>' +
        '<span>' +
        escapeHtml(info.label) +
        '</span>' +
        '</span>'
      );
    });
    items.push(
      '<span class="legend-item"><span class="legend-swatch" style="background:#CFF266;border-radius:50%;width:9px;height:9px;"></span><span>Ponto verde = auto-laço (v, v)</span></span>'
    );
    dom.legendItems.innerHTML = items.join('');
  }

  function renderMetrics() {
    var a = state.analysis;
    dom.metricVertices.textContent = String(a.vertexCount);
    dom.metricEdges.textContent = String(a.edgeCount);
    dom.metricLoops.textContent = String(a.selfLoops.length);
    dom.metricBidir.textContent = String(a.bidirectionalPairs.length);
  }

  function renderSelectOptions() {
    var prevFrom = dom.edgeFromSelect.value;
    var prevTo = dom.edgeToSelect.value;

    var nodeOpts = state.nodes
      .map(function (n) {
        return '<option value="' + escapeHtml(n.id) + '">' + escapeHtml(n.id + ' — ' + n.label) + '</option>';
      })
      .join('');

    dom.edgeFromSelect.innerHTML = nodeOpts || '<option value="">Sem vértices</option>';
    dom.edgeToSelect.innerHTML = nodeOpts || '<option value="">Sem vértices</option>';

    if (state.nodes.some(function (n) { return n.id === prevFrom; })) {
      dom.edgeFromSelect.value = prevFrom;
    }
    if (state.nodes.some(function (n) { return n.id === prevTo; })) {
      dom.edgeToSelect.value = prevTo;
    } else if (state.nodes.length > 1) {
      dom.edgeToSelect.value = state.nodes[1].id;
    }

    if (!dom.edgeTypeSelect.options.length) {
      dom.edgeTypeSelect.innerHTML = Object.keys(state.edgeTypes)
        .map(function (k) {
          return '<option value="' + escapeHtml(k) + '">' + escapeHtml(state.edgeTypes[k].label) + '</option>';
        })
        .join('');
    }

    if (!dom.nodeSubsystemSelect.options.length) {
      dom.nodeSubsystemSelect.innerHTML = Object.keys(state.subsystems)
        .map(function (k) {
          return '<option value="' + escapeHtml(k) + '">' + escapeHtml(state.subsystems[k].label) + '</option>';
        })
        .join('');
    }
  }

  function renderClassification() {
    var a = state.analysis;
    var cls = a.classification;
    var props = a.properties;

    dom.classificationCard.className = 'panel classification-card tone-' + cls.badgeTone;
    dom.classificationTitle.textContent = cls.orderType;
    dom.classificationSummary.textContent = cls.summary;

    if (cls.isTotalOrder) {
      dom.classificationBadge.textContent = 'Ordem Total';
    } else if (cls.isPartialOrder) {
      dom.classificationBadge.textContent = 'Ordem Parcial (Poset)';
    } else if (cls.isEquivalence) {
      dom.classificationBadge.textContent = 'Equivalência (Não é Ordem)';
    } else {
      dom.classificationBadge.textContent = 'Relação Geral';
    }

    var flags = [
      { label: 'Reflexiva', ok: props.reflexive.holds },
      { label: 'Simétrica', ok: props.symmetric.holds },
      { label: 'Antissimétrica', ok: props.antisymmetric.holds },
      { label: 'Transitiva', ok: props.transitive.holds },
      { label: 'Total', ok: props.total.holds }
    ];

    dom.classificationFlags.innerHTML = flags
      .map(function (f) {
        return (
          '<span class="flag-pill ' +
          (f.ok ? 'ok' : 'fail') +
          '">' +
          (f.ok ? '✓ ' : '✕ ') +
          escapeHtml(f.label) +
          '</span>'
        );
      })
      .join('');
  }

  function renderProperties() {
    var props = state.analysis.properties;
    var order = ['reflexive', 'symmetric', 'antisymmetric', 'transitive', 'total'];

    dom.propertiesList.innerHTML = order
      .map(function (key) {
        var prop = props[key];
        var holds = prop.holds && state.analysis.vertexCount > 0;
        var hasViolations = prop.violations.length > 0;
        var isHighlighting = state.activeHighlightProp === key;

        var fixBtn = '';
        if (key === 'reflexive' && hasViolations) {
          fixBtn = '<button type="button" class="btn btn-xs btn-accent" data-fix-prop="reflexive">Completar reflexividade</button>';
        } else if (key === 'symmetric' && hasViolations) {
          fixBtn = '<button type="button" class="btn btn-xs btn-accent" data-fix-prop="symmetric">Completar simetria</button>';
        } else if (key === 'transitive' && hasViolations) {
          fixBtn = '<button type="button" class="btn btn-xs btn-accent" data-fix-prop="transitive">Completar transitividade</button>';
        }

        var violationsHtml = '';
        if (hasViolations) {
          violationsHtml =
            '<details class="prop-details"' +
            (key !== 'total' ? ' open' : '') +
            '>' +
            '<summary>Pares que violam (' +
            prop.violations.length +
            ')</summary>' +
            '<ul class="evidence-list">' +
            prop.violations
              .slice(0, 24)
              .map(function (v) {
                return '<li>' + escapeHtml(v.text) + '</li>';
              })
              .join('') +
            (prop.violations.length > 24
              ? '<li>… e mais ' + (prop.violations.length - 24) + ' ocorrência(s).</li>'
              : '') +
            '</ul></details>';
        }

        var satisfiedHtml = '';
        if (prop.satisfied.length > 0) {
          satisfiedHtml =
            '<details class="prop-details">' +
            '<summary>Pares que atendem (' +
            prop.satisfied.length +
            ')</summary>' +
            '<ul class="evidence-list">' +
            prop.satisfied
              .slice(0, 24)
              .map(function (s) {
                return '<li>' + escapeHtml(s.text) + '</li>';
              })
              .join('') +
            (prop.satisfied.length > 24
              ? '<li>… e mais ' + (prop.satisfied.length - 24) + ' ocorrência(s).</li>'
              : '') +
            '</ul></details>';
        }

        return (
          '<article class="prop-card ' +
          (holds ? 'holds' : 'violates') +
          '">' +
          '<div class="prop-header">' +
          '<div class="prop-title-wrap">' +
          '<span class="prop-title">' +
          escapeHtml(prop.title) +
          '</span>' +
          '<span class="prop-formula">' +
          escapeHtml(prop.formula) +
          '</span>' +
          '</div>' +
          '<span class="prop-status ' +
          (holds ? 'ok' : 'fail') +
          '">' +
          (holds ? 'ATENDE' : 'VIOLA (' + prop.violations.length + ')') +
          '</span>' +
          '</div>' +
          '<div class="prop-actions">' +
          '<button type="button" class="btn btn-xs" data-highlight-prop="' +
          escapeHtml(key) +
          '">' +
          (isHighlighting ? 'Ocultar destaque' : 'Destacar no grafo') +
          '</button>' +
          fixBtn +
          '</div>' +
          violationsHtml +
          satisfiedHtml +
          '</article>'
        );
      })
      .join('');
  }

  function applyPropertyHighlight(propKey, keepSilent) {
    if (!renderer || !state.analysis) return;

    var prop = state.analysis.properties[propKey];
    if (!prop) return;

    var hlNodes = {};
    var hlEdges = {};
    var ghosts = [];
    var seenGhost = {};

    function addGhost(from, to) {
      var k = from + '->' + to;
      if (!seenGhost[k]) {
        seenGhost[k] = true;
        ghosts.push({ from: from, to: to });
      }
    }

    if (prop.violations.length > 0) {
      prop.violations.forEach(function (v) {
        if (propKey === 'reflexive') {
          hlNodes[v.node] = 'violation';
          addGhost(v.missing.from, v.missing.to);
        } else if (propKey === 'symmetric') {
          hlEdges[v.existing.from + '->' + v.existing.to] = 'violation';
          addGhost(v.missing.from, v.missing.to);
        } else if (propKey === 'antisymmetric') {
          v.edges.forEach(function (e) {
            hlEdges[e.from + '->' + e.to] = 'violation';
          });
          hlNodes[v.u] = 'violation';
          hlNodes[v.v] = 'violation';
        } else if (propKey === 'transitive') {
          v.existing.forEach(function (e) {
            hlEdges[e.from + '->' + e.to] = 'violation';
          });
          addGhost(v.missing.from, v.missing.to);
        } else if (propKey === 'total') {
          hlNodes[v.u] = 'violation';
          hlNodes[v.v] = 'violation';
        }
      });
    } else {
      prop.satisfied.forEach(function (s) {
        if (s.from && s.to) {
          hlEdges[s.from + '->' + s.to] = 'satisfied';
          hlNodes[s.from] = 'satisfied';
          hlNodes[s.to] = 'satisfied';
        } else if (s.edges) {
          s.edges.forEach(function (e) {
            hlEdges[e.from + '->' + e.to] = 'satisfied';
          });
        } else if (s.u && s.v) {
          hlNodes[s.u] = 'satisfied';
          hlNodes[s.v] = 'satisfied';
        }
      });
    }

    state.activeHighlightProp = propKey;
    dom.btnClearHighlight.hidden = false;
    renderer.setHighlight({
      nodes: hlNodes,
      edges: hlEdges,
      ghostEdges: ghosts.slice(0, 12),
      mode: propKey
    });

    if (!keepSilent) {
      showToast(
        prop.violations.length > 0
          ? 'Destacando ' + prop.violations.length + ' violação(ões) de ' + prop.title + ' no grafo.'
          : 'Destacando pares que satisfazem ' + prop.title + ' no grafo.'
      );
    }
  }

  function clearPropertyHighlight() {
    state.activeHighlightProp = null;
    dom.btnClearHighlight.hidden = true;
    if (renderer) {
      renderer.clearHighlight();
    }
    renderProperties();
  }

  function renderInspector() {
    if (state.selectedNodeId) {
      var node = state.nodes.find(function (n) {
        return n.id === state.selectedNodeId;
      });
      if (node) {
        var sub = state.subsystems[node.subsystem] || { label: node.subsystem, color: '#CFF266' };
        var outEdges = state.edges.filter(function (e) {
          return e.from === node.id;
        });
        var inEdges = state.edges.filter(function (e) {
          return e.to === node.id;
        });
        var hasSelfLoop = state.edges.some(function (e) {
          return e.from === node.id && e.to === node.id;
        });

        dom.inspectorBody.innerHTML =
          '<div class="inspector-card">' +
          '<div class="inspector-top">' +
          '<div><strong>' +
          escapeHtml(node.id) +
          '</strong> · ' +
          escapeHtml(node.label) +
          ' <span class="badge-pill" style="border-color:' +
          escapeHtml(sub.color) +
          ';color:' +
          escapeHtml(sub.color) +
          '">' +
          escapeHtml(sub.label) +
          '</span></div>' +
          '<div class="inspector-actions">' +
          '<button type="button" class="btn btn-xs btn-accent" data-toggle-loop="' +
          escapeHtml(node.id) +
          '">' +
          (hasSelfLoop ? 'Remover auto-laço' : '+ Auto-laço (' + escapeHtml(node.id) + ', ' + escapeHtml(node.id) + ')') +
          '</button>' +
          '<button type="button" class="btn btn-xs btn-danger" data-delete-node="' +
          escapeHtml(node.id) +
          '">Remover vértice</button>' +
          '</div>' +
          '</div>' +
          '<p class="muted-note">' +
          escapeHtml(node.description || '') +
          '</p>' +
          '<div class="inspector-meta">' +
          '<div><strong>Tag ISA 5.1:</strong> <code>' +
          escapeHtml(node.tag || node.id) +
          '</code></div>' +
          '<div><strong>Grau de saída:</strong> ' +
          outEdges.length +
          '</div>' +
          '<div><strong>Grau de entrada:</strong> ' +
          inEdges.length +
          '</div>' +
          '<div><strong>Auto-laço:</strong> ' +
          (hasSelfLoop ? 'Presente ✓' : 'Ausente ✕') +
          '</div>' +
          '</div>' +
          '</div>';
        return;
      }
    }

    if (state.selectedEdgeKey) {
      var parts = state.selectedEdgeKey.split('->');
      var edge = state.edges.find(function (e) {
        return e.from === parts[0] && e.to === parts[1];
      });
      if (edge) {
        var typeInfo = state.edgeTypes[edge.type] || { label: edge.type, color: '#B8D0C1' };
        var isSelf = edge.from === edge.to;
        var hasReverse =
          !isSelf &&
          state.edges.some(function (e) {
            return e.from === edge.to && e.to === edge.from;
          });

        dom.inspectorBody.innerHTML =
          '<div class="inspector-card">' +
          '<div class="inspector-top">' +
          '<div><code>(' +
          escapeHtml(edge.from) +
          ', ' +
          escapeHtml(edge.to) +
          ')</code> · ' +
          escapeHtml(edge.label || typeInfo.label) +
          '</div>' +
          '<div class="inspector-actions">' +
          (!isSelf && !hasReverse
            ? '<button type="button" class="btn btn-xs btn-accent" data-add-reverse="' +
              escapeHtml(edge.from + '->' + edge.to) +
              '">+ Criar par reverso (' +
              escapeHtml(edge.to) +
              ', ' +
              escapeHtml(edge.from) +
              ')</button>'
            : '') +
          '<button type="button" class="btn btn-xs btn-danger" data-delete-edge="' +
          escapeHtml(edge.from + '->' + edge.to) +
          '">Remover aresta</button>' +
          '</div>' +
          '</div>' +
          '<div class="inspector-meta">' +
          '<div><strong>Tipo:</strong> ' +
          escapeHtml(typeInfo.label) +
          '</div>' +
          '<div><strong>Natureza:</strong> ' +
          (isSelf ? 'Auto-laço (reflexivo)' : hasReverse ? 'Par bidirecional (simétrico)' : 'Direcionada simples') +
          '</div>' +
          '</div>' +
          '</div>';
        return;
      }
    }

    dom.inspectorBody.innerHTML =
      '<p class="muted-note">Selecione qualquer vértice ou aresta no grafo para ver detalhes SCADA, criar auto-laço, adicionar par reverso ou remover da relação.</p>';
  }

  function renderMatrix() {
    var m = state.analysis.matrix;
    if (!m.ids.length) {
      dom.matrixContainer.innerHTML = '<p class="muted-note">Adicione vértices para exibir a matriz M<sub>R</sub>.</p>';
      return;
    }

    var header =
      '<thead><tr><th>u \\ v</th>' +
      m.ids
        .map(function (id) {
          return '<th title="' + escapeHtml(id) + '">' + escapeHtml(id) + '</th>';
        })
        .join('') +
      '</tr></thead>';

    var rows = m.ids
      .map(function (rowId, rIdx) {
        var cells = m.ids
          .map(function (colId, cIdx) {
            var val = m.values[rIdx][cIdx];
            var isDiag = rIdx === cIdx;
            return (
              '<td>' +
              '<button type="button" class="matrix-cell-btn' +
              (val === 1 ? ' is-one' : '') +
              (isDiag ? ' is-diag' : '') +
              '" data-matrix-from="' +
              escapeHtml(rowId) +
              '" data-matrix-to="' +
              escapeHtml(colId) +
              '" title="Alternar (' +
              escapeHtml(rowId) +
              ', ' +
              escapeHtml(colId) +
              ')">' +
              val +
              '</button>' +
              '</td>'
            );
          })
          .join('');
        return '<tr><th class="row-head">' + escapeHtml(rowId) + '</th>' + cells + '</tr>';
      })
      .join('');

    dom.matrixContainer.innerHTML = '<table class="adj-matrix">' + header + '<tbody>' + rows + '</tbody></table>';
  }

  function renderFormalPairs() {
    var a = state.analysis;
    var bidirLookup = {};
    a.bidirectionalPairs.forEach(function (bp) {
      bidirLookup[bp.u + '->' + bp.v] = true;
      bidirLookup[bp.v + '->' + bp.u] = true;
    });

    var vText = 'V = {' + a.matrix.ids.join(', ') + '}';
    var pairsHtml =
      a.pairs.length === 0
        ? '<span class="muted-note">R = ∅ (nenhuma aresta cadastrada)</span>'
        : a.pairs
            .map(function (p) {
              var isLoop = p.from === p.to;
              var isBidir = !isLoop && Boolean(bidirLookup[p.from + '->' + p.to]);
              return (
                '<span class="pair-chip' +
                (isLoop ? ' is-loop' : isBidir ? ' is-bidir' : '') +
                '">(' +
                escapeHtml(p.from) +
                ', ' +
                escapeHtml(p.to) +
                ')</span>'
              );
            })
            .join('');

    dom.formalPairsContainer.innerHTML =
      '<div><strong>Conjunto V (' +
      a.vertexCount +
      '):</strong> <code>' +
      escapeHtml(vText) +
      '</code></div>' +
      '<div><strong>Relação R (' +
      a.edgeCount +
      ' pares):</strong></div>' +
      '<div class="pair-chips">' +
      pairsHtml +
      '</div>';
  }

  function renderManageLists() {
    dom.manageNodeCount.textContent = String(state.nodes.length);
    dom.manageEdgeCount.textContent = String(state.edges.length);

    dom.manageNodeList.innerHTML =
      state.nodes
        .map(function (n) {
          var sub = state.subsystems[n.subsystem] || { label: n.subsystem };
          return (
            '<li class="manage-item">' +
            '<div class="manage-item-info">' +
            '<strong>' +
            escapeHtml(n.id) +
            ' · ' +
            escapeHtml(n.label) +
            '</strong>' +
            '<span>' +
            escapeHtml(sub.label + ' · ' + (n.tag || n.id)) +
            '</span>' +
            '</div>' +
            '<button type="button" class="btn btn-xs btn-danger" data-delete-node="' +
            escapeHtml(n.id) +
            '">Excluir</button>' +
            '</li>'
          );
        })
        .join('') || '<li class="muted-note">Nenhum vértice em V.</li>';

    dom.manageEdgeList.innerHTML =
      state.edges
        .map(function (e) {
          var key = e.from + '->' + e.to;
          return (
            '<li class="manage-item">' +
            '<div class="manage-item-info">' +
            '<strong>(' +
            escapeHtml(e.from) +
            ', ' +
            escapeHtml(e.to) +
            ')</strong>' +
            '<span>' +
            escapeHtml(e.label || e.type) +
            '</span>' +
            '</div>' +
            '<button type="button" class="btn btn-xs btn-danger" data-delete-edge="' +
            escapeHtml(key) +
            '">Excluir</button>' +
            '</li>'
          );
        })
        .join('') || '<li class="muted-note">Nenhuma aresta em R.</li>';
  }

  function addEdgePair(from, to, type, label) {
    var result = DomainModel.createEdge(
      { from: from, to: to, type: type, label: label },
      state.nodes,
      state.edges
    );
    if (!result.ok) {
      return result;
    }
    state.edges.push(result.edge);
    return result;
  }

  function removeNodeById(nodeId) {
    state.nodes = state.nodes.filter(function (n) {
      return n.id !== nodeId;
    });
    state.edges = state.edges.filter(function (e) {
      return e.from !== nodeId && e.to !== nodeId;
    });
    if (state.selectedNodeId === nodeId) {
      state.selectedNodeId = null;
    }
    if (state.selectedEdgeKey) {
      var parts = state.selectedEdgeKey.split('->');
      if (parts[0] === nodeId || parts[1] === nodeId) {
        state.selectedEdgeKey = null;
      }
    }
    syncAll();
    showToast('Vértice ' + nodeId + ' e suas conexões foram removidos.');
  }

  function removeEdgeByKey(key) {
    var parts = key.split('->');
    if (parts.length !== 2) return;
    state.edges = state.edges.filter(function (e) {
      return !(e.from === parts[0] && e.to === parts[1]);
    });
    if (state.selectedEdgeKey === key) {
      state.selectedEdgeKey = null;
    }
    syncAll();
    showToast('Aresta (' + parts[0] + ', ' + parts[1] + ') removida de R.');
  }

  function applyClosure(kind) {
    var additions = [];
    var labelName = '';
    if (kind === 'reflexive') {
      additions = RelationsEngine.getReflexiveClosureAdditions(state.nodes, state.edges);
      labelName = 'Fecho Reflexivo';
    } else if (kind === 'symmetric') {
      additions = RelationsEngine.getSymmetricClosureAdditions(state.nodes, state.edges);
      labelName = 'Fecho Simétrico';
    } else if (kind === 'transitive') {
      additions = RelationsEngine.getTransitiveClosureAdditions(state.nodes, state.edges);
      labelName = 'Fecho Transitivo';
    }

    if (additions.length === 0) {
      showToast(labelName + ': a relação já satisfaz esta propriedade.');
      return;
    }

    additions.forEach(function (edge) {
      state.edges.push(edge);
    });
    syncAll();
    showToast(labelName + ': +' + additions.length + ' aresta(s) adicionada(s) a R.');
  }

  function bindEvents() {
    if (dom.navToggle && dom.navLinks) {
      dom.navToggle.addEventListener('click', function () {
        var open = dom.navLinks.classList.toggle('open');
        dom.navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    dom.presetButtons.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-preset-id]');
      if (!btn) return;
      loadPreset(btn.getAttribute('data-preset-id'));
      showToast('Cenário carregado: ' + btn.textContent.trim());
    });

    dom.btnLayoutSubsystem.addEventListener('click', function () {
      state.nodes = DomainModel.computeAutoLayout(state.nodes, 'subsystem');
      syncAll();
      showToast('Layout organizado por subsistema físico.');
    });

    dom.btnLayoutCircular.addEventListener('click', function () {
      state.nodes = DomainModel.computeAutoLayout(state.nodes, 'circular');
      syncAll();
      showToast('Layout circular aplicado.');
    });

    dom.btnClosureReflexive.addEventListener('click', function () {
      applyClosure('reflexive');
    });
    dom.btnClosureSymmetric.addEventListener('click', function () {
      applyClosure('symmetric');
    });
    dom.btnClosureTransitive.addEventListener('click', function () {
      applyClosure('transitive');
    });

    dom.btnClearEdges.addEventListener('click', function () {
      state.edges = [];
      state.selectedEdgeKey = null;
      clearPropertyHighlight();
      syncAll();
      showToast('Todas as arestas de R foram removidas (vértices mantidos).');
    });

    dom.btnResetPreset.addEventListener('click', function () {
      loadPreset(state.activePresetId);
      showToast('Cenário restaurado para o estado inicial.');
    });

    dom.btnZoomIn.addEventListener('click', function () {
      if (renderer) renderer.zoomIn();
    });
    dom.btnZoomOut.addEventListener('click', function () {
      if (renderer) renderer.zoomOut();
    });
    dom.btnZoomReset.addEventListener('click', function () {
      if (renderer) renderer.resetView();
    });

    dom.btnClearHighlight.addEventListener('click', clearPropertyHighlight);

    // Subabas: Matriz / Conjunto Formal
    document.querySelectorAll('[data-subtab]').forEach(function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        var target = tabBtn.getAttribute('data-subtab');
        document.querySelectorAll('[data-subtab]').forEach(function (b) {
          var active = b === tabBtn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        dom.tabMatrix.hidden = target !== 'matrix';
        dom.tabPairs.hidden = target !== 'pairs';
      });
    });

    // Subabas do editor: + Aresta / + Vértice / Gerenciar
    document.querySelectorAll('[data-edittab]').forEach(function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        var target = tabBtn.getAttribute('data-edittab');
        document.querySelectorAll('[data-edittab]').forEach(function (b) {
          var active = b === tabBtn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        dom.formAddEdge.hidden = target !== 'add-edge';
        dom.formAddNode.hidden = target !== 'add-node';
        dom.manageContainer.hidden = target !== 'manage';
      });
    });

    // Atalho de auto-laço no formulário de aresta
    dom.btnQuickSelfLoop.addEventListener('click', function () {
      if (!dom.edgeFromSelect.value) return;
      dom.edgeToSelect.value = dom.edgeFromSelect.value;
      dom.edgeBidirectionalCheck.checked = false;
      if (!dom.edgeLabelInput.value.trim()) {
        dom.edgeLabelInput.value = 'Auto-laço';
      }
      showToast('Destino ajustado para (' + dom.edgeFromSelect.value + ', ' + dom.edgeFromSelect.value + ').');
    });

    // Submeter nova aresta
    dom.formAddEdge.addEventListener('submit', function (e) {
      e.preventDefault();
      var from = dom.edgeFromSelect.value;
      var to = dom.edgeToSelect.value;
      var type = dom.edgeTypeSelect.value;
      var label = dom.edgeLabelInput.value.trim();
      var bidir = dom.edgeBidirectionalCheck.checked;

      var first = addEdgePair(from, to, type, label);
      if (!first.ok) {
        showToast(first.error, true);
        return;
      }

      var msg = 'Aresta (' + from + ', ' + to + ') adicionada a R.';
      if (bidir && from !== to) {
        var second = addEdgePair(to, from, type, label);
        if (second.ok) {
          msg = 'Par bidirecional (' + from + ' ↔ ' + to + ') adicionado a R.';
        }
      }

      dom.edgeLabelInput.value = '';
      state.selectedEdgeKey = from + '->' + to;
      state.selectedNodeId = null;
      syncAll();
      showToast(msg);
    });

    // Submeter novo vértice
    dom.formAddNode.addEventListener('submit', function (e) {
      e.preventDefault();
      var res = DomainModel.createNode(
        {
          id: dom.nodeIdInput.value,
          tag: dom.nodeTagInput.value,
          label: dom.nodeLabelInput.value,
          subsystem: dom.nodeSubsystemSelect.value,
          description: dom.nodeDescInput.value
        },
        state.nodes
      );

      if (!res.ok) {
        showToast(res.error, true);
        return;
      }

      state.nodes.push(res.node);
      state.selectedNodeId = res.node.id;
      state.selectedEdgeKey = null;

      dom.nodeIdInput.value = '';
      dom.nodeTagInput.value = '';
      dom.nodeLabelInput.value = '';
      dom.nodeDescInput.value = '';

      syncAll();
      showToast('Vértice ' + res.node.id + ' adicionado ao conjunto V.');
    });

    // Clique na matriz de adjacência (alternar par ordenado)
    dom.matrixContainer.addEventListener('click', function (e) {
      var cellBtn = e.target.closest('[data-matrix-from]');
      if (!cellBtn) return;
      var from = cellBtn.getAttribute('data-matrix-from');
      var to = cellBtn.getAttribute('data-matrix-to');
      var exists = state.edges.some(function (edge) {
        return edge.from === from && edge.to === to;
      });
      if (exists) {
        removeEdgeByKey(from + '->' + to);
      } else {
        addEdgePair(from, to, 'transicao', from === to ? 'Auto-laço' : 'Relação direta');
        syncAll();
        showToast('Par (' + from + ', ' + to + ') adicionado via matriz M_R.');
      }
    });

    // Ações nos cards de propriedades (destacar / corrigir)
    dom.propertiesList.addEventListener('click', function (e) {
      var hlBtn = e.target.closest('[data-highlight-prop]');
      if (hlBtn) {
        var key = hlBtn.getAttribute('data-highlight-prop');
        if (state.activeHighlightProp === key) {
          clearPropertyHighlight();
        } else {
          applyPropertyHighlight(key, false);
          renderProperties();
        }
        return;
      }

      var fixBtn = e.target.closest('[data-fix-prop]');
      if (fixBtn) {
        applyClosure(fixBtn.getAttribute('data-fix-prop'));
      }
    });

    // Ações delegadas no Inspetor e na lista Gerenciar V & R
    function handleDelegatedEntityAction(e) {
      var delNode = e.target.closest('[data-delete-node]');
      if (delNode) {
        removeNodeById(delNode.getAttribute('data-delete-node'));
        return;
      }

      var delEdge = e.target.closest('[data-delete-edge]');
      if (delEdge) {
        removeEdgeByKey(delEdge.getAttribute('data-delete-edge'));
        return;
      }

      var toggleLoop = e.target.closest('[data-toggle-loop]');
      if (toggleLoop) {
        var nodeId = toggleLoop.getAttribute('data-toggle-loop');
        var hasLoop = state.edges.some(function (edge) {
          return edge.from === nodeId && edge.to === nodeId;
        });
        if (hasLoop) {
          removeEdgeByKey(nodeId + '->' + nodeId);
        } else {
          addEdgePair(nodeId, nodeId, 'transicao', 'Auto-laço');
          syncAll();
          showToast('Auto-laço (' + nodeId + ', ' + nodeId + ') adicionado.');
        }
        return;
      }

      var addRev = e.target.closest('[data-add-reverse]');
      if (addRev) {
        var parts = addRev.getAttribute('data-add-reverse').split('->');
        if (parts.length === 2) {
          var res = addEdgePair(parts[1], parts[0], 'telemetria', 'Retorno bidirecional');
          if (res.ok) {
            syncAll();
            showToast('Par reverso (' + parts[1] + ', ' + parts[0] + ') adicionado.');
          } else {
            showToast(res.error, true);
          }
        }
      }
    }

    dom.inspectorBody.addEventListener('click', handleDelegatedEntityAction);
    dom.manageContainer.addEventListener('click', handleDelegatedEntityAction);

    // Atalho ESC limpa seleção e destaque
    global.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        state.selectedNodeId = null;
        state.selectedEdgeKey = null;
        clearPropertyHighlight();
        syncAll();
      }
    });
  }

  function init() {
    cacheDom();

    DomainModel.loadDataset().then(function (dataset) {
      state.subsystems = dataset.subsystems;
      state.edgeTypes = dataset.edgeTypes;
      state.presets = dataset.presets;

      renderer = new GraphRenderer(dom.graphSvg, {
        subsystems: state.subsystems,
        edgeTypes: state.edgeTypes,
        onSelectNode: function (nodeId) {
          state.selectedNodeId = nodeId;
          state.selectedEdgeKey = null;
          renderer.setSelection({ nodeId: nodeId, edgeKey: null });
          renderInspector();
        },
        onSelectEdge: function (edgeKey) {
          state.selectedEdgeKey = edgeKey;
          state.selectedNodeId = null;
          renderer.setSelection({ nodeId: null, edgeKey: edgeKey });
          renderInspector();
        },
        onCanvasClick: function () {
          state.selectedNodeId = null;
          state.selectedEdgeKey = null;
          renderer.setSelection({ nodeId: null, edgeKey: null });
          renderInspector();
        },
        onHoverChange: function (hover) {
          if (hover.nodeId) {
            var n = state.nodes.find(function (item) {
              return item.id === hover.nodeId;
            });
            if (n) {
              dom.hoverHud.textContent =
                'Vértice ' + n.id + ' (' + n.label + ') · Tag: ' + (n.tag || n.id) + ' — Clique para inspecionar ou arraste.';
              return;
            }
          }
          if (hover.edgeKey) {
            var parts = hover.edgeKey.split('->');
            var edge = state.edges.find(function (item) {
              return item.from === parts[0] && item.to === parts[1];
            });
            if (edge) {
              dom.hoverHud.textContent =
                'Par (' + edge.from + ', ' + edge.to + ') · ' + (edge.label || edge.type) + ' — Clique para editar ou remover.';
              return;
            }
          }
          dom.hoverHud.textContent =
            'Passe o mouse ou clique em um vértice/aresta para inspecionar. Arraste vértices para reorganizar.';
        }
      });

      renderLegend();
      bindEvents();
      loadPreset(state.presets[0] ? state.presets[0].id : 'planta_completa');
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);

