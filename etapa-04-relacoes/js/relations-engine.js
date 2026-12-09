/**
 * SCADA · AgroDrone — Etapa 04: Relações Binárias sobre a Planta
 * Módulo: RelationsEngine (Integrante 2 — Caique)
 *
 * Motor matemático puro para análise em tempo real de uma relação binária R ⊆ V × V:
 *  - Reflexividade, Simetria, Antissimetria, Transitividade e Totalidade (Conexidade)
 *  - Identificação de auto-laços e pares bidirecionais
 *  - Listagem exata dos pares que atendem e que violam cada propriedade
 *  - Classificação em Ordem Total, Ordem Parcial ou Nenhuma das anteriores
 *    (com detecção auxiliar de Relação de Equivalência)
 *  - Cálculo de fechos reflexivo, simétrico e transitivo (algoritmo de Warshall)
 */
(function (global) {
  'use strict';

  var ns = (global.SCADARelacoes = global.SCADARelacoes || {});

  function buildIndex(nodes, edges) {
    var ids = (nodes || []).map(function (n) {
      return n.id;
    });
    var idSet = {};
    ids.forEach(function (id) {
      idSet[id] = true;
    });

    var adj = {};
    var edgeMap = {};
    ids.forEach(function (id) {
      adj[id] = {};
    });

    var validPairs = [];
    (edges || []).forEach(function (edge) {
      if (!idSet[edge.from] || !idSet[edge.to]) {
        return;
      }
      var key = edge.from + '->' + edge.to;
      if (!adj[edge.from][edge.to]) {
        adj[edge.from][edge.to] = true;
        edgeMap[key] = edge;
        validPairs.push({ from: edge.from, to: edge.to, label: edge.label || '', type: edge.type || 'transicao' });
      }
    });

    return {
      ids: ids,
      adj: adj,
      edgeMap: edgeMap,
      validPairs: validPairs
    };
  }

  function hasPair(adj, u, v) {
    return Boolean(adj[u] && adj[u][v]);
  }

  /**
   * Analisa completamente a relação binária R sobre o conjunto de vértices V.
   */
  function analyzeRelation(nodes, edges) {
    var idx = buildIndex(nodes, edges);
    var ids = idx.ids;
    var adj = idx.adj;
    var n = ids.length;
    var pairs = idx.validPairs;

    // 1. Auto-laços e pares bidirecionais (u != v com (u,v) e (v,u) em R)
    var selfLoops = [];
    var bidirectionalPairs = [];
    for (var i = 0; i < n; i += 1) {
      var u0 = ids[i];
      if (hasPair(adj, u0, u0)) {
        selfLoops.push({ from: u0, to: u0, text: '(' + u0 + ', ' + u0 + ')' });
      }
      for (var j = i + 1; j < n; j += 1) {
        var v0 = ids[j];
        if (hasPair(adj, u0, v0) && hasPair(adj, v0, u0)) {
          bidirectionalPairs.push({
            u: u0,
            v: v0,
            text: '(' + u0 + ', ' + v0 + ') ↔ (' + v0 + ', ' + u0 + ')'
          });
        }
      }
    }

    // 2. Reflexiva: ∀ v ∈ V, (v, v) ∈ R
    var reflexiveSatisfied = [];
    var reflexiveViolations = [];
    for (i = 0; i < n; i += 1) {
      var nodeId = ids[i];
      if (hasPair(adj, nodeId, nodeId)) {
        reflexiveSatisfied.push({
          from: nodeId,
          to: nodeId,
          text: '(' + nodeId + ', ' + nodeId + ') ∈ R'
        });
      } else {
        reflexiveViolations.push({
          node: nodeId,
          missing: { from: nodeId, to: nodeId },
          text: 'Falta auto-laço (' + nodeId + ', ' + nodeId + ')'
        });
      }
    }
    var isReflexive = n > 0 && reflexiveViolations.length === 0;

    // 3. Simétrica: ∀ (u, v) ∈ R, (v, u) ∈ R
    var symmetricSatisfied = [];
    var symmetricViolations = [];
    pairs.forEach(function (pair) {
      if (pair.from === pair.to) {
        symmetricSatisfied.push({
          from: pair.from,
          to: pair.to,
          text: '(' + pair.from + ', ' + pair.to + ') é auto-simétrico'
        });
      } else if (hasPair(adj, pair.to, pair.from)) {
        symmetricSatisfied.push({
          from: pair.from,
          to: pair.to,
          reverse: { from: pair.to, to: pair.from },
          text: '(' + pair.from + ', ' + pair.to + ') e (' + pair.to + ', ' + pair.from + ') ∈ R'
        });
      } else {
        symmetricViolations.push({
          existing: { from: pair.from, to: pair.to },
          missing: { from: pair.to, to: pair.from },
          text: 'Existe (' + pair.from + ', ' + pair.to + '), falta (' + pair.to + ', ' + pair.from + ')'
        });
      }
    });
    var isSymmetric = n > 0 && symmetricViolations.length === 0;

    // 4. Antissimétrica: ∀ u ≠ v, ¬((u,v) ∈ R ∧ (v,u) ∈ R)
    var antisymmetricSatisfied = [];
    var antisymmetricViolations = [];
    for (i = 0; i < n; i += 1) {
      for (j = i + 1; j < n; j += 1) {
        var au = ids[i];
        var av = ids[j];
        var uv = hasPair(adj, au, av);
        var vu = hasPair(adj, av, au);
        if (uv && vu) {
          antisymmetricViolations.push({
            u: au,
            v: av,
            edges: [
              { from: au, to: av },
              { from: av, to: au }
            ],
            text: '(' + au + ', ' + av + ') e (' + av + ', ' + au + ') simultâneos com ' + au + ' ≠ ' + av
          });
        } else if (uv) {
          antisymmetricSatisfied.push({
            from: au,
            to: av,
            text: '(' + au + ', ' + av + ') ∈ R e (' + av + ', ' + au + ') ∉ R'
          });
        } else if (vu) {
          antisymmetricSatisfied.push({
            from: av,
            to: au,
            text: '(' + av + ', ' + au + ') ∈ R e (' + au + ', ' + av + ') ∉ R'
          });
        }
      }
    }
    var isAntisymmetric = n > 0 && antisymmetricViolations.length === 0;

    // 5. Transitiva: ∀ u,v,w ∈ V, (u,v) ∈ R ∧ (v,w) ∈ R ⇒ (u,w) ∈ R
    var transitiveSatisfied = [];
    var transitiveViolations = [];
    for (i = 0; i < n; i += 1) {
      var tu = ids[i];
      for (j = 0; j < n; j += 1) {
        var tv = ids[j];
        if (!hasPair(adj, tu, tv)) {
          continue;
        }
        for (var k = 0; k < n; k += 1) {
          var tw = ids[k];
          if (!hasPair(adj, tv, tw)) {
            continue;
          }
          // Ignora passos triviais com auto-laço puro apenas quando ambos são iguais ao meio,
          // mas ainda assim inclui cadeias reais na explicação.
          var isTrivialSelf = tu === tv && tv === tw;
          if (hasPair(adj, tu, tw)) {
            if (!isTrivialSelf) {
              transitiveSatisfied.push({
                u: tu,
                v: tv,
                w: tw,
                edges: [
                  { from: tu, to: tv },
                  { from: tv, to: tw },
                  { from: tu, to: tw }
                ],
                text: '(' + tu + ', ' + tv + ') ∧ (' + tv + ', ' + tw + ') ⇒ (' + tu + ', ' + tw + ') ∈ R'
              });
            }
          } else {
            transitiveViolations.push({
              u: tu,
              v: tv,
              w: tw,
              existing: [
                { from: tu, to: tv },
                { from: tv, to: tw }
              ],
              missing: { from: tu, to: tw },
              text: '(' + tu + ', ' + tv + ') ∧ (' + tv + ', ' + tw + '), mas falta (' + tu + ', ' + tw + ')'
            });
          }
        }
      }
    }
    var isTransitive = n > 0 && transitiveViolations.length === 0;

    // 6. Totalidade (Comparabilidade / Conexidade): ∀ u ≠ v, (u,v) ∈ R ∨ (v,u) ∈ R
    var totalSatisfied = [];
    var totalViolations = [];
    for (i = 0; i < n; i += 1) {
      for (j = i + 1; j < n; j += 1) {
        var cu = ids[i];
        var cv = ids[j];
        if (hasPair(adj, cu, cv) || hasPair(adj, cv, cu)) {
          totalSatisfied.push({
            u: cu,
            v: cv,
            text: hasPair(adj, cu, cv) ? cu + ' ⪯ ' + cv : cv + ' ⪯ ' + cu
          });
        } else {
          totalViolations.push({
            u: cu,
            v: cv,
            missingOptions: [
              { from: cu, to: cv },
              { from: cv, to: cu }
            ],
            text: cu + ' e ' + cv + ' são incomparáveis (falta (' + cu + ', ' + cv + ') ou (' + cv + ', ' + cu + '))'
          });
        }
      }
    }
    var isTotal = n > 0 && totalViolations.length === 0;

    // 7. Matriz booleana M_R
    var matrix = ids.map(function (rowId) {
      return ids.map(function (colId) {
        return hasPair(adj, rowId, colId) ? 1 : 0;
      });
    });

    // 8. Classificação final
    var isPartialOrder = n > 0 && isReflexive && isAntisymmetric && isTransitive;
    var isTotalOrder = isPartialOrder && isTotal;
    var isEquivalence = n > 0 && isReflexive && isSymmetric && isTransitive;

    var orderType = 'Nenhuma das anteriores';
    var badgeTone = 'neutral';
    var summary = '';

    if (n === 0) {
      summary = 'Conjunto V vazio. Adicione pelo menos um vértice da planta para analisar R.';
    } else if (isTotalOrder) {
      orderType = 'Ordem Total';
      badgeTone = 'total';
      summary =
        'R é Reflexiva, Antissimétrica, Transitiva e Total (todos os pares distintos em V são comparáveis). Configura um conjunto totalmente ordenado (cadeia).';
    } else if (isPartialOrder) {
      orderType = 'Ordem Parcial';
      badgeTone = 'partial';
      summary =
        'R é Reflexiva, Antissimétrica e Transitiva (poset), porém há ' +
        totalViolations.length +
        ' par(es) incomparável(is) — por isso não é Ordem Total.';
    } else {
      badgeTone = 'none';
      var missingOrderProps = [];
      if (!isReflexive) missingOrderProps.push('Reflexividade');
      if (!isAntisymmetric) missingOrderProps.push('Antissimetria');
      if (!isTransitive) missingOrderProps.push('Transitividade');

      summary =
        'Não configura Ordem Parcial nem Ordem Total porque viola: ' +
        missingOrderProps.join(', ') +
        '.';
      if (isEquivalence) {
        summary += ' Entretanto, satisfaz Reflexividade, Simetria e Transitividade (Relação de Equivalência).';
      }
    }

    return {
      vertexCount: n,
      edgeCount: pairs.length,
      possiblePairsCount: n * n,
      selfLoops: selfLoops,
      bidirectionalPairs: bidirectionalPairs,
      pairs: pairs,
      matrix: {
        ids: ids,
        values: matrix
      },
      properties: {
        reflexive: {
          key: 'reflexive',
          title: 'Reflexiva',
          formula: '∀ v ∈ V, (v, v) ∈ R',
          holds: isReflexive,
          satisfied: reflexiveSatisfied,
          violations: reflexiveViolations
        },
        symmetric: {
          key: 'symmetric',
          title: 'Simétrica',
          formula: '∀ (u, v) ∈ R ⇒ (v, u) ∈ R',
          holds: isSymmetric,
          satisfied: symmetricSatisfied,
          violations: symmetricViolations
        },
        antisymmetric: {
          key: 'antisymmetric',
          title: 'Antissimétrica',
          formula: '(u, v) ∈ R ∧ (v, u) ∈ R ⇒ u = v',
          holds: isAntisymmetric,
          satisfied: antisymmetricSatisfied,
          violations: antisymmetricViolations
        },
        transitive: {
          key: 'transitive',
          title: 'Transitiva',
          formula: '(u, v) ∈ R ∧ (v, w) ∈ R ⇒ (u, w) ∈ R',
          holds: isTransitive,
          satisfied: transitiveSatisfied,
          violations: transitiveViolations
        },
        total: {
          key: 'total',
          title: 'Total (Conexa)',
          formula: '∀ u ≠ v ∈ V, (u, v) ∈ R ∨ (v, u) ∈ R',
          holds: isTotal,
          satisfied: totalSatisfied,
          violations: totalViolations
        }
      },
      classification: {
        orderType: orderType,
        badgeTone: badgeTone,
        isPartialOrder: isPartialOrder,
        isTotalOrder: isTotalOrder,
        isEquivalence: isEquivalence,
        summary: summary
      }
    };
  }

  /**
   * Retorna apenas as novas arestas necessárias para o Fecho Reflexivo de R.
   */
  function getReflexiveClosureAdditions(nodes, edges) {
    var idx = buildIndex(nodes, edges);
    var additions = [];
    idx.ids.forEach(function (id) {
      if (!hasPair(idx.adj, id, id)) {
        additions.push({
          from: id,
          to: id,
          type: 'transicao',
          label: 'Fecho reflexivo'
        });
      }
    });
    return additions;
  }

  /**
   * Retorna apenas as novas arestas necessárias para o Fecho Simétrico de R.
   */
  function getSymmetricClosureAdditions(nodes, edges) {
    var idx = buildIndex(nodes, edges);
    var additions = [];
    var seen = {};
    idx.validPairs.forEach(function (pair) {
      if (pair.from !== pair.to && !hasPair(idx.adj, pair.to, pair.from)) {
        var key = pair.to + '->' + pair.from;
        if (!seen[key]) {
          seen[key] = true;
          additions.push({
            from: pair.to,
            to: pair.from,
            type: pair.type || 'transicao',
            label: 'Fecho simétrico'
          });
        }
      }
    });
    return additions;
  }

  /**
   * Calcula o Fecho Transitivo R+ pelo algoritmo de Warshall e retorna apenas as arestas novas.
   */
  function getTransitiveClosureAdditions(nodes, edges) {
    var idx = buildIndex(nodes, edges);
    var ids = idx.ids;
    var n = ids.length;

    var reach = [];
    for (var i = 0; i < n; i += 1) {
      reach[i] = [];
      for (var j = 0; j < n; j += 1) {
        reach[i][j] = hasPair(idx.adj, ids[i], ids[j]);
      }
    }

    for (var k = 0; k < n; k += 1) {
      for (i = 0; i < n; i += 1) {
        if (!reach[i][k]) continue;
        for (j = 0; j < n; j += 1) {
          if (reach[k][j]) {
            reach[i][j] = true;
          }
        }
      }
    }

    var additions = [];
    for (i = 0; i < n; i += 1) {
      for (j = 0; j < n; j += 1) {
        if (reach[i][j] && !hasPair(idx.adj, ids[i], ids[j])) {
          additions.push({
            from: ids[i],
            to: ids[j],
            type: 'transicao',
            label: 'Fecho transitivo'
          });
        }
      }
    }
    return additions;
  }

  ns.RelationsEngine = {
    analyzeRelation: analyzeRelation,
    getReflexiveClosureAdditions: getReflexiveClosureAdditions,
    getSymmetricClosureAdditions: getSymmetricClosureAdditions,
    getTransitiveClosureAdditions: getTransitiveClosureAdditions
  };
})(typeof window !== 'undefined' ? window : globalThis);

