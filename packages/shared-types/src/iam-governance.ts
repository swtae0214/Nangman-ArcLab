import { COMPUTE_COMPONENT_TYPES, IAM_GOVERNED_TARGET_TYPES } from "./component-tiers.js";
import type { ArchitectureGraph, ComponentType, GraphEdge, GraphNode } from "./architecture.js";

/**
 * 18단계: apps/web(traffic-path.ts, ArchitectureCanvas.tsx)에만 있던 "IAM 역할이 실제로 어떤
 * 선을 막는지" 판정 로직을 공용 패키지로 옮긴다 — apps/api의 "IAM 역할 차단" 시뮬레이션
 * 시나리오가 화면과 똑같은 공식을 써야 하는데, 과거에 프론트/백엔드가 같은 계산을 각자 들고
 * 있다가 한쪽만 고쳐서 어긋난 적이 있었다(component-tiers.ts의 COST_RELEVANT_TYPES 주석 참고).
 */

/** 컴퓨트 노드 id → 이 노드와 연결된 IAM 역할 노드 id 목록. IAM 노드가 그래프에 없거나 아무 데도
 *  연결 안 돼 있으면 null(= 검사 끔)을 돌려준다. */
export function computeIamRoleIdsByComputeNodeId(graph: ArchitectureGraph): Map<string, string[]> | null {
  const iamNodeIds = new Set(graph.nodes.filter((node) => node.type === "IAM").map((node) => node.id));
  if (iamNodeIds.size === 0) return null;

  const iamEdges = graph.edges.filter((edge) => iamNodeIds.has(edge.source) || iamNodeIds.has(edge.target));
  if (iamEdges.length === 0) return null;

  const byComputeNodeId = new Map<string, string[]>();
  for (const edge of iamEdges) {
    const iamNodeId = iamNodeIds.has(edge.source) ? edge.source : edge.target;
    const computeNodeId = iamNodeIds.has(edge.source) ? edge.target : edge.source;
    const list = byComputeNodeId.get(computeNodeId) ?? [];
    list.push(iamNodeId);
    byComputeNodeId.set(computeNodeId, list);
  }
  return byComputeNodeId;
}

/** IAM 역할 노드 id → 그 역할의 data.blockedTargetIds(저장된 차단 대상 id 목록). */
export function buildBlockedTargetIdsByRoleId(graph: ArchitectureGraph): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const node of graph.nodes) {
    if (node.type !== "IAM") continue;
    map.set(node.id, new Set(node.data.blockedTargetIds ?? []));
  }
  return map;
}

/** IAM 권한은 S3/DynamoDB/SQS 같은 AWS API 호출만 통제한다 — DB 연결은 보안 그룹·DB 계정으로
 *  따로 통제되므로, "IAM 적용 대상"(IAM_GOVERNED_TARGET_TYPES)으로 가는 선만 대상으로 본다. */
export function isIamGovernedEdge(edge: GraphEdge, nodesById: Map<string, GraphNode>): boolean {
  const targetType = nodesById.get(edge.target)?.type;
  return targetType !== undefined && IAM_GOVERNED_TARGET_TYPES.includes(targetType);
}

/** 컴퓨트 노드 하나에 역할이 여러 개 연결돼 있으면, 그중 하나라도 그 대상을 막지 않았으면(= 하나라도
 *  허용) 허용으로 본다. 역할이 아예 없는 컴퓨트 노드는 모든 IAM 적용 대상을 차단으로 본다. */
export function isIamBlockedEdge(
  edge: GraphEdge,
  iamRoleIdsByComputeNodeId: Map<string, string[]>,
  blockedTargetIdsByRoleId: Map<string, Set<string>>,
): boolean {
  const roleIds = iamRoleIdsByComputeNodeId.get(edge.source) ?? [];
  if (roleIds.length === 0) return true;
  return roleIds.every((roleId) => blockedTargetIdsByRoleId.get(roleId)?.has(edge.target) ?? false);
}

export interface IamRoleTarget {
  nodeId: string;
  label: string;
  type: ComponentType;
  blocked: boolean;
  edgeIds: string[];
}

export interface IamRoleInfo {
  computeNodes: { nodeId: string; label: string; type: ComponentType }[];
  targets: IamRoleTarget[];
}

/** 이 IAM 역할 노드(iamNodeId)에 연결된 컴퓨트 노드들과, 그 노드들이 "IAM 통제 대상"으로 보내는
 *  선들을 모아서 "영향받는 대상" 목록을 만든다(IAM 노드 패널, 시뮬레이션의 "역할 차단" 시나리오가
 *  공통으로 쓴다). */
export function computeIamRoleInfo(graph: ArchitectureGraph, iamNodeId: string): IamRoleInfo {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const iamNode = nodesById.get(iamNodeId);
  const blockedTargetIds = new Set(iamNode?.data.blockedTargetIds ?? []);

  const attachedComputeNodeIds = graph.edges
    .filter((edge) => edge.source === iamNodeId || edge.target === iamNodeId)
    .map((edge) => (edge.source === iamNodeId ? edge.target : edge.source))
    .filter((otherId) => {
      const otherNode = nodesById.get(otherId);
      return otherNode !== undefined && COMPUTE_COMPONENT_TYPES.includes(otherNode.type);
    });

  const targetsById = new Map<string, IamRoleTarget>();
  for (const computeNodeId of attachedComputeNodeIds) {
    for (const edge of graph.edges) {
      if (edge.source !== computeNodeId) continue;
      const targetNode = nodesById.get(edge.target);
      if (!targetNode || !IAM_GOVERNED_TARGET_TYPES.includes(targetNode.type)) continue;
      const existing = targetsById.get(targetNode.id);
      if (existing) existing.edgeIds.push(edge.id);
      else
        targetsById.set(targetNode.id, {
          nodeId: targetNode.id,
          label: targetNode.data.label,
          type: targetNode.type,
          blocked: blockedTargetIds.has(targetNode.id),
          edgeIds: [edge.id],
        });
    }
  }

  return {
    computeNodes: attachedComputeNodeIds.map((id) => {
      const node = nodesById.get(id)!;
      return { nodeId: id, label: node.data.label, type: node.type };
    }),
    targets: Array.from(targetsById.values()),
  };
}
