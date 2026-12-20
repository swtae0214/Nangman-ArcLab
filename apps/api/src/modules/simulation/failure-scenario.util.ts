import { computeIamRoleInfo, getDefaultCallsPerRequest, type ArchitectureGraph, type ComponentType } from '@nangman/shared-types';
import { buildNodesById, findAncestorTypes } from '../validation/graph.util.js';

/**
 * failure_scenarios.affects_rule에 담기는 내용. 두 가지 방식만 지원한다:
 * - removeNodeTypes: 해당 타입의 노드를 그래프에서 통째로 지운다 (예: DB Primary 장애).
 * - capacityReductionRatio + scope: scope 그룹(들) 아래에 있는 노드의 인스턴스 수를 비율만큼 줄인다
 *   (예: "AZ 하나 다운" → Multi-AZ/ASG 그룹 아래 인스턴스 절반 상실).
 *
 * 우리는 노드가 "어느 물리적 AZ에 있는지"까지는 모델링하지 않으므로(Multi-AZ 그룹은 "여러 AZ에
 * 걸쳐 있다"는 사실만 표현), "AZ 하나 다운"을 정확히 절반이 아니라 근사치로 다룬다는 점을 밝혀둔다.
 */
export interface FailureAffectsRule {
  removeNodeTypes?: ComponentType[];
  capacityReductionRatio?: number;
  scope?: ComponentType[];
  /** 18단계: "IAM 역할 차단" 시나리오 전용 — 타입이 아니라 CreateSimulationRunRequest.targetNodeId로
   *  가리킨 특정 IAM 역할 노드 하나를 "모두 차단"한 것으로 가정하고 요청 실패율을 계산한다. */
  blockIamRoleFully?: boolean;
}

export function parseAffectsRule(value: unknown): FailureAffectsRule {
  if (typeof value !== 'object' || value === null) return {};
  const rule = value as Record<string, unknown>;
  return {
    removeNodeTypes: Array.isArray(rule.removeNodeTypes) ? (rule.removeNodeTypes as ComponentType[]) : undefined,
    capacityReductionRatio: typeof rule.capacityReductionRatio === 'number' ? rule.capacityReductionRatio : undefined,
    scope: Array.isArray(rule.scope) ? (rule.scope as ComponentType[]) : undefined,
    blockIamRoleFully: typeof rule.blockIamRoleFully === 'boolean' ? rule.blockIamRoleFully : undefined,
  };
}

/** removeNodeTypes에 해당하는 노드(와 그 노드가 걸린 엣지)를 그래프에서 제거한다. */
export function removeNodesByType(graph: ArchitectureGraph, removeNodeTypes: ComponentType[] | undefined): ArchitectureGraph {
  if (!removeNodeTypes || removeNodeTypes.length === 0) return graph;
  const removeTypes = new Set(removeNodeTypes);
  const remainingIds = new Set(graph.nodes.filter((node) => !removeTypes.has(node.type)).map((node) => node.id));

  return {
    nodes: graph.nodes.filter((node) => remainingIds.has(node.id)),
    edges: graph.edges.filter((edge) => remainingIds.has(edge.source) && remainingIds.has(edge.target)),
  };
}

export interface IamRoleBlockOutcome {
  /** 이 역할이 차단되면 각 컴퓨트 노드의 요청이 얼마나(0~1) 실패하는지 — 역할이 없거나 영향받는
   *  대상이 없으면 빈 Map. */
  requestFailureRatioByNodeId: Map<string, number>;
  roleLabel: string | null;
  blockedTargetLabels: string[];
  /** 실패율 계산에 쓰인 연결선 중 하나라도 callsPerRequest를 직접 입력하지 않아 기본값을 썼던
   *  컴퓨트 노드 id — 화면에 "기본값으로 계산했어요"를 밝히기 위함(사용자 보고에서 지적된 투명성
   *  부족 문제). */
  usedDefaultCallsPerRequestNodeIds: Set<string>;
}

/**
 * 18단계: "IAM 역할 차단" 시나리오 — targetNodeId가 가리키는 역할의 "영향받는 대상"
 * (computeIamRoleInfo, IamInspectorSection의 "모두 차단" 버튼과 같은 범위)을 전부 차단된 것으로
 * 가정하고, 그 역할을 쓰는 각 서버가 요청을 얼마나 실패시킬지 추정한다.
 *
 * 근사치임을 밝혀둔다:
 * - 한 서버가 차단된 대상을 여러 개 호출하면(예: S3도 쓰고 SQS도 씀), 각 호출의 실패가 서로
 *   독립 사건이라고 가정하고 합집합 공식(1 - (1-p1)(1-p2)...)으로 합친다 — 단순히 더하면 실패율이
 *   100%를 넘어갈 수 있고, 실제로는 두 호출이 같은 요청 안에서 같이 실패해도 그 요청은 "한 번만"
 *   실패한다.
 * - 각 선의 callsPerRequest(요청 1건당 호출 횟수)를 "이 호출에 의존하는 요청의 비율"로 본다 —
 *   값이 없으면 이 앱의 다른 계산(traffic-rps.ts)과 같은 기본값(getDefaultCallsPerRequest)을 쓰는데,
 *   S3/SQS 등으로 가는 선 대부분은 기본값이 1(= 모든 요청이 이 호출에 의존)이라, 호출이 가끔만
 *   필요하다면 연결선 상세에서 직접 더 낮은 값을 입력해야 정확해진다.
 */
export function computeIamRoleBlockFailureRatios(graph: ArchitectureGraph, iamNodeId: string): IamRoleBlockOutcome {
  const iamNode = graph.nodes.find((node) => node.id === iamNodeId && node.type === 'IAM');
  if (!iamNode) {
    return {
      requestFailureRatioByNodeId: new Map(),
      roleLabel: null,
      blockedTargetLabels: [],
      usedDefaultCallsPerRequestNodeIds: new Set(),
    };
  }

  const roleInfo = computeIamRoleInfo(graph, iamNodeId);
  const nodesById = buildNodesById(graph);
  const edgesById = new Map(graph.edges.map((edge) => [edge.id, edge]));

  const requestFailureRatioByNodeId = new Map<string, number>();
  const usedDefaultCallsPerRequestNodeIds = new Set<string>();
  for (const target of roleInfo.targets) {
    for (const edgeId of target.edgeIds) {
      const edge = edgesById.get(edgeId);
      const sourceNode = edge ? nodesById.get(edge.source) : undefined;
      if (!edge || !sourceNode) continue;

      if (edge.callsPerRequest === undefined) {
        usedDefaultCallsPerRequestNodeIds.add(edge.source);
      }
      const rawRatio = edge.callsPerRequest ?? getDefaultCallsPerRequest(sourceNode.type, target.type);
      const edgeRatio = Math.min(1, Math.max(0, rawRatio));
      const existingRatio = requestFailureRatioByNodeId.get(edge.source) ?? 0;
      requestFailureRatioByNodeId.set(edge.source, 1 - (1 - existingRatio) * (1 - edgeRatio));
    }
  }

  return {
    requestFailureRatioByNodeId,
    roleLabel: iamNode.data.label,
    blockedTargetLabels: roleInfo.targets.map((target) => target.label),
    usedDefaultCallsPerRequestNodeIds,
  };
}

/** scope 그룹들의 자손인 노드 id를 전부 찾는다 (용량 축소 대상 판별용). */
export function findNodesUnderScope(graph: ArchitectureGraph, scope: ComponentType[] | undefined): Set<string> {
  if (!scope || scope.length === 0) return new Set();
  const nodesById = buildNodesById(graph);
  const scopeSet = new Set<string>(scope);
  const affected = new Set<string>();

  for (const node of graph.nodes) {
    const ancestorTypes = findAncestorTypes(node, nodesById);
    for (const ancestorType of ancestorTypes) {
      if (scopeSet.has(ancestorType)) {
        affected.add(node.id);
        break;
      }
    }
  }

  return affected;
}
