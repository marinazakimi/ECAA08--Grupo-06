/**
 * SCADA · AgroDrone — Etapa 04: Relações Binárias sobre a Planta
 * Módulo: GraphRenderer (Integrante 3 — Luis Felipe)
 *
 * Renderizador SVG interativo para grafos direcionados com suporte a:
 *  - Setas direcionais claras com <marker> por tipo de conexão e estado
 *  - Auto-laços (u → u) projetados radialmente para fora do centroide do grafo
 *  - Arestas bidirecionais (u → v e v → u) com curvas quadráticas separadas e rótulos deslocados
 *  - Destaque visual no hover e na seleção (nó, aresta e vizinhança imediata)
 *  - Destaque de evidências matemáticas (arestas/nós que violam ou satisfazem + setas fantasma)
 *  - Drag-and-drop de vértices e controles de zoom/enquadramento
 */
(function (global) {
  'use strict';

  var ns = (global.SCADARelacoes = global.SCADARelacoes || {});
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var NODE_RADIUS = 30;
  var BASE_WIDTH = 920;
  var BASE_HEIGHT = 560;

  function el(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      });
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function edgeKey(from, to) {
    return from + '->' + to;
  }

  function truncate(text, maxLen) {
    var str = String(text || '');
    if (str.length <= maxLen) return str;
    return str.slice(0, maxLen - 1) + '…';
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function GraphRenderer(svgElement, options) {
    this.svg = svgElement;
    this.options = options || {};
    this.subsystems = this.options.subsystems || {};
    this.edgeTypes = this.options.edgeTypes || {};

    this.nodes = [];
    this.edges = [];
    this.nodeMap = {};
    this.edgeSet = {};

    this.selectedNodeId = null;
    this.selectedEdgeKey = null;
    this.hoverNodeId = null;
    this.hoverEdgeKey = null;

    this.highlight = {
      nodes: {},
      edges: {},
      ghostEdges: [],
      mode: null
    };

    this.zoom = 1;
    this.pan = { x: 0, y: 0 };

    this.dragState = null;
    this.layers = {};

    this._initSvg();
    this._bindEvents();
  }

  GraphRenderer.prototype._initSvg = function () {
    this.svg.innerHTML = '';
    this.svg.setAttribute('viewBox', '0 0 ' + BASE_WIDTH + ' ' + BASE_HEIGHT);
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    var defs = el('defs');

    // Padrão sutil de grade técnica SCADA
    var pattern = el('pattern', {
      id: 'scada-grid-pattern',
      width: 40,
      height: 40,
      patternUnits: 'userSpaceOnUse'
    });
    pattern.appendChild(
      el('path', {
        d: 'M 40 0 L 0 0 0 40',
        fill: 'none',
        stroke: 'rgba(140, 199, 214, 0.06)',
        'stroke-width': 1
      })
    );
    defs.appendChild(pattern);

    // Marcadores de seta por tipo de aresta
    var self = this;
    Object.keys(this.edgeTypes).forEach(function (typeId) {
      var info = self.edgeTypes[typeId];
      defs.appendChild(self._createArrowMarker('arrow-' + typeId, info.color, 1));
    });

    // Marcadores especiais de destaque, violação e fantasma
    defs.appendChild(this._createArrowMarker('arrow-default', '#B8D0C1', 1));
    defs.appendChild(this._createArrowMarker('arrow-selected', '#FFFFFF', 1.15));
    defs.appendChild(this._createArrowMarker('arrow-violation', '#FF7369', 1.15));
    defs.appendChild(this._createArrowMarker('arrow-satisfied', '#CFF266', 1.15));
    defs.appendChild(this._createArrowMarker('arrow-ghost', '#F7C65E', 1));

    // Filtro suave de brilho para seleção
    var glow = el('filter', { id: 'node-glow', x: '-35%', y: '-35%', width: '170%', height: '170%' });
    glow.appendChild(el('feGaussianBlur', { stdDeviation: '3.2', result: 'blur' }));
    var merge = el('feMerge');
    merge.appendChild(el('feMergeNode', { in: 'blur' }));
    merge.appendChild(el('feMergeNode', { in: 'SourceGraphic' }));
    glow.appendChild(merge);
    defs.appendChild(glow);

    this.svg.appendChild(defs);

    this.bgRect = el('rect', {
      x: 0,
      y: 0,
      width: BASE_WIDTH,
      height: BASE_HEIGHT,
      fill: 'url(#scada-grid-pattern)',
      'data-canvas-bg': '1'
    });
    this.svg.appendChild(this.bgRect);

    this.viewportGroup = el('g', { class: 'graph-viewport' });
    this.layers.ghosts = el('g', { class: 'layer-ghosts' });
    this.layers.edges = el('g', { class: 'layer-edges' });
    this.layers.labels = el('g', { class: 'layer-edge-labels' });
    this.layers.nodes = el('g', { class: 'layer-nodes' });

    this.viewportGroup.appendChild(this.layers.ghosts);
    this.viewportGroup.appendChild(this.layers.edges);
    this.viewportGroup.appendChild(this.layers.labels);
    this.viewportGroup.appendChild(this.layers.nodes);
    this.svg.appendChild(this.viewportGroup);

    this._applyViewTransform();
  };

  GraphRenderer.prototype._createArrowMarker = function (id, color, scale) {
    var marker = el('marker', {
      id: id,
      viewBox: '0 0 12 10',
      refX: '10.5',
      refY: '5',
      markerWidth: String(9.5 * scale),
      markerHeight: String(8 * scale),
      orient: 'auto-start-reverse',
      markerUnits: 'userSpaceOnUse'
    });
    marker.appendChild(
      el('path', {
        d: 'M 1 1.2 L 10.8 5 L 1 8.8 L 3.1 5 Z',
        fill: color
      })
    );
    return marker;
  };

  GraphRenderer.prototype._clientToSvg = function (clientX, clientY) {
    var rect = this.svg.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return { x: BASE_WIDTH / 2, y: BASE_HEIGHT / 2 };
    }
    var viewX = ((clientX - rect.left) / rect.width) * BASE_WIDTH;
    var viewY = ((clientY - rect.top) / rect.height) * BASE_HEIGHT;
    return {
      x: (viewX - BASE_WIDTH / 2 - this.pan.x) / this.zoom + BASE_WIDTH / 2,
      y: (viewY - BASE_HEIGHT / 2 - this.pan.y) / this.zoom + BASE_HEIGHT / 2
    };
  };

  GraphRenderer.prototype._applyViewTransform = function () {
    var cx = BASE_WIDTH / 2;
    var cy = BASE_HEIGHT / 2;
    var tx = cx + this.pan.x - cx * this.zoom;
    var ty = cy + this.pan.y - cy * this.zoom;
    this.viewportGroup.setAttribute(
      'transform',
      'translate(' + tx.toFixed(2) + ', ' + ty.toFixed(2) + ') scale(' + this.zoom.toFixed(3) + ')'
    );
  };

  GraphRenderer.prototype._bindEvents = function () {
    var self = this;

    this.svg.addEventListener('pointerdown', function (e) {
      var nodeEl = e.target.closest('[data-node-id]');
      if (nodeEl) {
        var nodeId = nodeEl.getAttribute('data-node-id');
        var node = self.nodeMap[nodeId];
        if (!node) return;
        var pt = self._clientToSvg(e.clientX, e.clientY);
        self.dragState = {
          nodeId: nodeId,
          pointerId: e.pointerId,
          startSvg: pt,
          origX: node.x,
          origY: node.y,
          moved: false
        };
        try {
          self.svg.setPointerCapture(e.pointerId);
        } catch (_) {
          // Ignora caso não suportado
        }
        return;
      }

      var edgeEl = e.target.closest('[data-edge-key]');
      if (edgeEl) {
        var key = edgeEl.getAttribute('data-edge-key');
        if (typeof self.options.onSelectEdge === 'function') {
          self.options.onSelectEdge(key);
        }
        return;
      }

      if (e.target.closest('[data-canvas-bg]')) {
        if (typeof self.options.onCanvasClick === 'function') {
          self.options.onCanvasClick();
        }
      }
    });

    this.svg.addEventListener('pointermove', function (e) {
      if (self.dragState) {
        var pt = self._clientToSvg(e.clientX, e.clientY);
        var dx = pt.x - self.dragState.startSvg.x;
        var dy = pt.y - self.dragState.startSvg.y;
        if (Math.hypot(dx, dy) > 3) {
          self.dragState.moved = true;
        }
        var node = self.nodeMap[self.dragState.nodeId];
        if (node) {
          node.x = Math.round(clamp(self.dragState.origX + dx, 48, BASE_WIDTH - 48));
          node.y = Math.round(clamp(self.dragState.origY + dy, 48, BASE_HEIGHT - 48));
          self.render();
          if (typeof self.options.onNodeDrag === 'function') {
            self.options.onNodeDrag(node.id, node.x, node.y);
          }
        }
        return;
      }

      var nodeEl = e.target.closest('[data-node-id]');
      var nextHoverNode = nodeEl ? nodeEl.getAttribute('data-node-id') : null;
      var edgeEl = e.target.closest('[data-edge-key]');
      var nextHoverEdge = !nextHoverNode && edgeEl ? edgeEl.getAttribute('data-edge-key') : null;

      if (nextHoverNode !== self.hoverNodeId || nextHoverEdge !== self.hoverEdgeKey) {
        self.hoverNodeId = nextHoverNode;
        self.hoverEdgeKey = nextHoverEdge;
        self._applyInteractiveClasses();
        if (typeof self.options.onHoverChange === 'function') {
          self.options.onHoverChange({ nodeId: nextHoverNode, edgeKey: nextHoverEdge });
        }
      }
    });

    function finishDrag(e) {
      if (!self.dragState) return;
      var dragged = self.dragState;
      self.dragState = null;
      try {
        self.svg.releasePointerCapture(e.pointerId);
      } catch (_) {
        // Ignora
      }
      if (!dragged.moved && typeof self.options.onSelectNode === 'function') {
        self.options.onSelectNode(dragged.nodeId);
      }
    }

    this.svg.addEventListener('pointerup', finishDrag);
    this.svg.addEventListener('pointercancel', finishDrag);

    this.svg.addEventListener('pointerleave', function () {
      if (!self.dragState && (self.hoverNodeId || self.hoverEdgeKey)) {
        self.hoverNodeId = null;
        self.hoverEdgeKey = null;
        self._applyInteractiveClasses();
        if (typeof self.options.onHoverChange === 'function') {
          self.options.onHoverChange({ nodeId: null, edgeKey: null });
        }
      }
    });
  };

  GraphRenderer.prototype.setConfig = function (config) {
    if (config && config.subsystems) this.subsystems = config.subsystems;
    if (config && config.edgeTypes) this.edgeTypes = config.edgeTypes;
  };

  GraphRenderer.prototype.setData = function (nodes, edges) {
    this.nodes = nodes || [];
    this.edges = edges || [];
    this.nodeMap = {};
    this.edgeSet = {};

    var self = this;
    this.nodes.forEach(function (n) {
      self.nodeMap[n.id] = n;
    });
    this.edges.forEach(function (e) {
      self.edgeSet[edgeKey(e.from, e.to)] = e;
    });

    this.render();
  };

  GraphRenderer.prototype.setSelection = function (selection) {
    this.selectedNodeId = (selection && selection.nodeId) || null;
    this.selectedEdgeKey = (selection && selection.edgeKey) || null;
    this.render();
  };

  GraphRenderer.prototype.setHighlight = function (highlight) {
    this.highlight = {
      nodes: (highlight && highlight.nodes) || {},
      edges: (highlight && highlight.edges) || {},
      ghostEdges: (highlight && highlight.ghostEdges) || [],
      mode: (highlight && highlight.mode) || null
    };
    this.render();
  };

  GraphRenderer.prototype.clearHighlight = function () {
    this.setHighlight({ nodes: {}, edges: {}, ghostEdges: [], mode: null });
  };

  GraphRenderer.prototype.zoomIn = function () {
    this.zoom = clamp(this.zoom + 0.14, 0.65, 1.85);
    this._applyViewTransform();
  };

  GraphRenderer.prototype.zoomOut = function () {
    this.zoom = clamp(this.zoom - 0.14, 0.65, 1.85);
    this._applyViewTransform();
  };

  GraphRenderer.prototype.resetView = function () {
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this._applyViewTransform();
  };

  GraphRenderer.prototype._computeCentroid = function () {
    if (this.nodes.length === 0) {
      return { x: BASE_WIDTH / 2, y: BASE_HEIGHT / 2 };
    }
    var sumX = 0;
    var sumY = 0;
    this.nodes.forEach(function (n) {
      sumX += n.x;
      sumY += n.y;
    });
    return {
      x: sumX / this.nodes.length,
      y: sumY / this.nodes.length
    };
  };

  /**
   * Calcula caminho geométrico (d) e posição do rótulo para:
   *  - Auto-laço (u → u): curva cúbica projetada radialmente para fora do centroide
   *  - Bidirecional (u ↔ v): arco quadrático deslocado para a esquerda da direção u→v
   *  - Simples (u → v): linha reta limpa recortada na borda dos círculos
   */
  GraphRenderer.prototype._computeEdgeGeometry = function (fromNode, toNode, isBidirectional, centroid) {
    if (fromNode.id === toNode.id) {
      var dxC = fromNode.x - centroid.x;
      var dyC = fromNode.y - centroid.y;
      var theta = Math.hypot(dxC, dyC) < 18 ? -Math.PI / 2 : Math.atan2(dyC, dxC);

      var a1 = theta - 0.56;
      var a2 = theta + 0.56;
      var startX = fromNode.x + Math.cos(a1) * (NODE_RADIUS + 1);
      var startY = fromNode.y + Math.sin(a1) * (NODE_RADIUS + 1);
      var endX = fromNode.x + Math.cos(a2) * (NODE_RADIUS + 3);
      var endY = fromNode.y + Math.sin(a2) * (NODE_RADIUS + 3);

      var loopDist = NODE_RADIUS + 62;
      var c1x = fromNode.x + Math.cos(theta - 0.42) * loopDist;
      var c1y = fromNode.y + Math.sin(theta - 0.42) * loopDist;
      var c2x = fromNode.x + Math.cos(theta + 0.42) * loopDist;
      var c2y = fromNode.y + Math.sin(theta + 0.42) * loopDist;

      var apexX = fromNode.x + Math.cos(theta) * (NODE_RADIUS + 54);
      var apexY = fromNode.y + Math.sin(theta) * (NODE_RADIUS + 54);

      return {
        kind: 'self-loop',
        d:
          'M ' +
          startX.toFixed(1) +
          ' ' +
          startY.toFixed(1) +
          ' C ' +
          c1x.toFixed(1) +
          ' ' +
          c1y.toFixed(1) +
          ', ' +
          c2x.toFixed(1) +
          ' ' +
          c2y.toFixed(1) +
          ', ' +
          endX.toFixed(1) +
          ' ' +
          endY.toFixed(1),
        labelX: apexX,
        labelY: apexY
      };
    }

    var dx = toNode.x - fromNode.x;
    var dy = toNode.y - fromNode.y;
    var dist = Math.hypot(dx, dy) || 1;
    var ux = dx / dist;
    var uy = dy / dist;
    // Normal à esquerda da direção from → to (garante separação simétrica entre u→v e v→u)
    var nx = -uy;
    var ny = ux;

    if (isBidirectional) {
      var curveOffset = clamp(dist * 0.22, 34, 62);
      var midX = (fromNode.x + toNode.x) / 2;
      var midY = (fromNode.y + toNode.y) / 2;
      var ctrlX = midX + nx * curveOffset;
      var ctrlY = midY + ny * curveOffset;

      var t1x = ctrlX - fromNode.x;
      var t1y = ctrlY - fromNode.y;
      var t1Len = Math.hypot(t1x, t1y) || 1;
      var p1x = fromNode.x + (t1x / t1Len) * (NODE_RADIUS + 2);
      var p1y = fromNode.y + (t1y / t1Len) * (NODE_RADIUS + 2);

      var t2x = toNode.x - ctrlX;
      var t2y = toNode.y - ctrlY;
      var t2Len = Math.hypot(t2x, t2y) || 1;
      var p2x = toNode.x - (t2x / t2Len) * (NODE_RADIUS + 4);
      var p2y = toNode.y - (t2y / t2Len) * (NODE_RADIUS + 4);

      // Ponto médio da curva quadrática B(0.5)
      var labelX = 0.25 * p1x + 0.5 * ctrlX + 0.25 * p2x;
      var labelY = 0.25 * p1y + 0.5 * ctrlY + 0.25 * p2y;

      return {
        kind: 'bidirectional',
        d:
          'M ' +
          p1x.toFixed(1) +
          ' ' +
          p1y.toFixed(1) +
          ' Q ' +
          ctrlX.toFixed(1) +
          ' ' +
          ctrlY.toFixed(1) +
          ' ' +
          p2x.toFixed(1) +
          ' ' +
          p2y.toFixed(1),
        labelX: labelX,
        labelY: labelY
      };
    }

    var sx = fromNode.x + ux * (NODE_RADIUS + 2);
    var sy = fromNode.y + uy * (NODE_RADIUS + 2);
    var ex = toNode.x - ux * (NODE_RADIUS + 4);
    var ey = toNode.y - uy * (NODE_RADIUS + 4);

    return {
      kind: 'straight',
      d: 'M ' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' L ' + ex.toFixed(1) + ' ' + ey.toFixed(1),
      labelX: (sx + ex) / 2,
      labelY: (sy + ey) / 2
    };
  };

  GraphRenderer.prototype.render = function () {
    this.layers.ghosts.innerHTML = '';
    this.layers.edges.innerHTML = '';
    this.layers.labels.innerHTML = '';
    this.layers.nodes.innerHTML = '';

    var self = this;
    var centroid = this._computeCentroid();

    // 1. Arestas fantasma (arestas ausentes que causam violação de propriedade)
    (this.highlight.ghostEdges || []).forEach(function (ghost) {
      var u = self.nodeMap[ghost.from];
      var v = self.nodeMap[ghost.to];
      if (!u || !v) return;
      var hasReverse = u.id !== v.id && Boolean(self.edgeSet[edgeKey(v.id, u.id)]);
      var geom = self._computeEdgeGeometry(u, v, hasReverse, centroid);

      var gGhost = el('g', { class: 'edge-ghost' });
      gGhost.appendChild(
        el('path', {
          d: geom.d,
          fill: 'none',
          stroke: '#F7C65E',
          'stroke-width': 2.2,
          'stroke-dasharray': '6 5',
          'marker-end': 'url(#arrow-ghost)'
        })
      );
      var tag = '(' + u.id + ', ' + v.id + ') ausente';
      var pillW = Math.max(82, tag.length * 6.5 + 14);
      gGhost.appendChild(
        el('rect', {
          x: geom.labelX - pillW / 2,
          y: geom.labelY - 10,
          width: pillW,
          height: 20,
          rx: 4,
          fill: '#142A1E',
          stroke: '#F7C65E',
          'stroke-width': 1
        })
      );
      gGhost.appendChild(
        el(
          'text',
          {
            x: geom.labelX,
            y: geom.labelY + 3.5,
            'text-anchor': 'middle',
            class: 'edge-ghost-label'
          },
          tag
        )
      );
      self.layers.ghosts.appendChild(gGhost);
    });

    // 2. Arestas reais de R
    this.edges.forEach(function (edge) {
      var u = self.nodeMap[edge.from];
      var v = self.nodeMap[edge.to];
      if (!u || !v) return;

      var key = edgeKey(edge.from, edge.to);
      var isSelf = edge.from === edge.to;
      var isBidirectional = !isSelf && Boolean(self.edgeSet[edgeKey(edge.to, edge.from)]);
      var geom = self._computeEdgeGeometry(u, v, isBidirectional, centroid);

      var typeInfo = self.edgeTypes[edge.type] || { color: '#B8D0C1', dashed: false };
      var hlState = self.highlight.edges[key]; // 'violation' | 'satisfied' | undefined
      var isSelected = self.selectedEdgeKey === key;

      var strokeColor = typeInfo.color;
      var markerId = self.edgeTypes[edge.type] ? 'arrow-' + edge.type : 'arrow-default';

      if (hlState === 'violation') {
        strokeColor = '#FF7369';
        markerId = 'arrow-violation';
      } else if (hlState === 'satisfied') {
        strokeColor = '#CFF266';
        markerId = 'arrow-satisfied';
      }
      if (isSelected) {
        strokeColor = '#FFFFFF';
        markerId = 'arrow-selected';
      }

      var gEdge = el('g', {
        class:
          'graph-edge' +
          (isSelf ? ' is-self-loop' : '') +
          (isBidirectional ? ' is-bidirectional' : '') +
          (isSelected ? ' is-selected' : '') +
          (hlState ? ' hl-' + hlState : ''),
        'data-edge-key': key,
        'data-from': edge.from,
        'data-to': edge.to
      });

      // Área invisível larga para facilitar clique e hover
      gEdge.appendChild(
        el('path', {
          d: geom.d,
          fill: 'none',
          stroke: 'transparent',
          'stroke-width': 16,
          class: 'edge-hit-area'
        })
      );

      var visiblePath = el('path', {
        d: geom.d,
        fill: 'none',
        stroke: strokeColor,
        'stroke-width': isSelected || hlState ? 2.8 : 2.0,
        'marker-end': 'url(#' + markerId + ')',
        class: 'edge-stroke'
      });
      if (typeInfo.dashed) {
        visiblePath.setAttribute('stroke-dasharray', '6 4');
      }
      gEdge.appendChild(visiblePath);
      self.layers.edges.appendChild(gEdge);

      // Rótulo legível da aresta em camada superior
      var labelText = truncate(edge.label || (isSelf ? 'Auto-laço' : typeInfo.label), 22);
      var pillWidth = Math.max(58, labelText.length * 6.3 + 14);
      var gLabel = el('g', {
        class:
          'graph-edge-label' +
          (isSelected ? ' is-selected' : '') +
          (hlState ? ' hl-' + hlState : ''),
        'data-edge-key': key,
        'data-from': edge.from,
        'data-to': edge.to
      });
      gLabel.appendChild(
        el('rect', {
          x: geom.labelX - pillWidth / 2,
          y: geom.labelY - 10,
          width: pillWidth,
          height: 20,
          rx: 4,
          fill: 'rgba(14, 25, 18, 0.92)',
          stroke: isSelected ? '#FFFFFF' : hlState === 'violation' ? '#FF7369' : strokeColor,
          'stroke-width': isSelected || hlState ? 1.3 : 0.9
        })
      );
      gLabel.appendChild(
        el(
          'text',
          {
            x: geom.labelX,
            y: geom.labelY + 3.5,
            'text-anchor': 'middle',
            fill: isSelected ? '#FFFFFF' : '#E2EFE6',
            class: 'edge-label-text'
          },
          labelText
        )
      );
      self.layers.labels.appendChild(gLabel);
    });

    // 3. Vértices V
    this.nodes.forEach(function (node) {
      var sub = self.subsystems[node.subsystem] || { color: '#CFF266', label: 'Planta' };
      var isSelected = self.selectedNodeId === node.id;
      var hlState = self.highlight.nodes[node.id];
      var hasLoop = Boolean(self.edgeSet[edgeKey(node.id, node.id)]);

      var gNode = el('g', {
        class:
          'graph-node' +
          (isSelected ? ' is-selected' : '') +
          (hlState ? ' hl-' + hlState : ''),
        'data-node-id': node.id,
        transform: 'translate(' + node.x + ', ' + node.y + ')'
      });

      if (isSelected || hlState) {
        gNode.appendChild(
          el('circle', {
            r: NODE_RADIUS + 7,
            fill: 'none',
            stroke: hlState === 'violation' ? '#FF7369' : isSelected ? '#FFFFFF' : '#CFF266',
            'stroke-width': 2,
            'stroke-dasharray': hlState === 'violation' ? '4 3' : null,
            class: 'node-halo'
          })
        );
      }

      gNode.appendChild(
        el('circle', {
          r: NODE_RADIUS,
          fill: '#17271F',
          stroke: hlState === 'violation' ? '#FF7369' : sub.color,
          'stroke-width': isSelected ? 3 : 2.3,
          filter: isSelected ? 'url(#node-glow)' : null,
          class: 'node-circle'
        })
      );

      // Indicador discreto de auto-laço presente no vértice
      if (hasLoop) {
        gNode.appendChild(
          el('circle', {
            cx: NODE_RADIUS - 6,
            cy: -NODE_RADIUS + 6,
            r: 4.5,
            fill: '#CFF266',
            stroke: '#0E1912',
            'stroke-width': 1.5
          })
        );
      }

      // ID curto dentro do vértice
      gNode.appendChild(
        el(
          'text',
          {
            x: 0,
            y: -2,
            'text-anchor': 'middle',
            fill: '#FFFFFF',
            class: 'node-id-text'
          },
          truncate(node.id, 10)
        )
      );

      // Tag ISA 5.1 dentro da parte inferior do nó
      gNode.appendChild(
        el(
          'text',
          {
            x: 0,
            y: 13,
            'text-anchor': 'middle',
            fill: sub.color,
            class: 'node-tag-text'
          },
          truncate(node.tag || node.subsystem, 12)
        )
      );

      // Nome legível abaixo do nó com fundo sutil
      var caption = truncate(node.label, 24);
      var capW = Math.max(76, caption.length * 6.8 + 14);
      gNode.appendChild(
        el('rect', {
          x: -capW / 2,
          y: NODE_RADIUS + 7,
          width: capW,
          height: 19,
          rx: 4,
          fill: 'rgba(14, 25, 18, 0.88)',
          stroke: 'rgba(69, 107, 85, 0.65)',
          'stroke-width': 0.8
        })
      );
      gNode.appendChild(
        el(
          'text',
          {
            x: 0,
            y: NODE_RADIUS + 20,
            'text-anchor': 'middle',
            fill: '#E2EFE6',
            class: 'node-caption-text'
          },
          caption
        )
      );

      self.layers.nodes.appendChild(gNode);
    });

    this._applyInteractiveClasses();
  };

  /**
   * Atualiza opacidade e foco no hover/seleção sem recriar os elementos SVG.
   */
  GraphRenderer.prototype._applyInteractiveClasses = function () {
    var focusNode = this.hoverNodeId || this.selectedNodeId;
    var focusEdge = this.hoverEdgeKey || this.selectedEdgeKey;
    var hasFocus = Boolean(focusNode || focusEdge);

    var connectedNodes = {};
    var connectedEdges = {};

    if (focusNode) {
      connectedNodes[focusNode] = true;
      this.edges.forEach(function (e) {
        if (e.from === focusNode || e.to === focusNode) {
          connectedEdges[edgeKey(e.from, e.to)] = true;
          connectedNodes[e.from] = true;
          connectedNodes[e.to] = true;
        }
      });
    } else if (focusEdge) {
      connectedEdges[focusEdge] = true;
      var parts = focusEdge.split('->');
      if (parts.length === 2) {
        connectedNodes[parts[0]] = true;
        connectedNodes[parts[1]] = true;
      }
    }

    var nodeEls = this.layers.nodes.querySelectorAll('.graph-node');
    nodeEls.forEach(function (elNode) {
      var id = elNode.getAttribute('data-node-id');
      elNode.classList.toggle('is-dimmed', hasFocus && !connectedNodes[id]);
      elNode.classList.toggle('is-focused', hasFocus && connectedNodes[id]);
    });

    var edgeEls = this.layers.edges.querySelectorAll('.graph-edge');
    edgeEls.forEach(function (elEdge) {
      var k = elEdge.getAttribute('data-edge-key');
      elEdge.classList.toggle('is-dimmed', hasFocus && !connectedEdges[k]);
      elEdge.classList.toggle('is-focused', hasFocus && connectedEdges[k]);
    });

    var labelEls = this.layers.labels.querySelectorAll('.graph-edge-label');
    labelEls.forEach(function (elLabel) {
      var k = elLabel.getAttribute('data-edge-key');
      elLabel.classList.toggle('is-dimmed', hasFocus && !connectedEdges[k]);
      elLabel.classList.toggle('is-focused', hasFocus && connectedEdges[k]);
    });
  };

  ns.GraphRenderer = GraphRenderer;
})(typeof window !== 'undefined' ? window : globalThis);

