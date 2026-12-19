import {
  buildBlockedTargetIdsByRoleId,
  computeIamRoleIdsByComputeNodeId,
  isIamBlockedEdge,
  isIamGovernedEdge,
  type ArchitectureGraph,
  type GraphEdge,
} from "@nangman/shared-types";

type Adjacency = Map<string, Set<string>>;

function buildReverseAdjacency(graph: ArchitectureGraph): Adjacency {
  const adjacency: Adjacency = new Map(graph.nodes.map((node) => [node.id, new Set<string>()]));
  for (const edge of graph.edges) adjacency.get(edge.target)?.add(edge.source);
  return adjacency;
}

function bfsReachable(adjacency: Adjacency, startIds: string[]): Set<string> {
  const visited = new Set(startIds);
  const queue = [...startIds];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    for (const next of adjacency.get(current) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited;
}

/**
 * 12단계: "외부 사용자의 요청이 LB·EC2·RDS를 거쳐 이동하는 흐름을 시각적으로 보여달라"는 피드백.
 * 백엔드 시뮬레이션 엔진(apps/api의 pipeline.util.ts)이 쓰는 것과 같은 패턴(시작점에서 정방향
 * BFS ∩ 도착점에서 역방향 BFS)을 그대로 가져오되, 시작점을 LOAD_BALANCER가 아니라 USER로 바꿔서
 * "사용자가 실제로 체감하는" 전체 구간을 구한다. 시뮬레이션 실행 여부와 무관하게 현재 그래프
 * 구조만으로 바로 계산되고, 저장되는 값이 아니라 화면 표시 전용이라 그래프 타입에 새 필드를
 * 추가하지 않는다.
 */
export function computeTrafficPathEdgeIds(graph: ArchitectureGraph): Set<string> {
  const { flowingEdgeIds } = computeTrafficFlowEdges(graph);
  return flowingEdgeIds;
}

/**
 * 15단계: IAM 노드 위 캔버스 배지("▲ 차단 N")용 — 그 역할의 data.blockedTargetIds 길이를 그대로
 * 쓴다(권한이 역할 데이터에 직접 저장되므로 더 이상 엣지를 뒤질 필요가 없다).
 */
export function computeIamBlockedCountByNodeId(graph: ArchitectureGraph): Map<string, number> {
  const counts = new Map<string, number>();
  for (const node of graph.nodes) {
    if (node.type !== "IAM") continue;
    const blockedCount = node.data.blockedTargetIds?.length ?? 0;
    if (blockedCount > 0) counts.set(node.id, blockedCount);
  }
  return counts;
}

/** 16단계: "흐름 보기" 애니메이션 한 홉(hop)이 지나가는 데 걸리는 시간 — 재생 속도와 다음 홉까지의
 *  지연(hop 깊이 × 이 값)을 동시에 결정한다. LabeledEdge(점 이동)와 ArchitectureEditor(자동 반복
 *  타이머 길이 계산)가 같은 값을 써야 해서 여기서 export한다. */
export const TRAFFIC_FLOW_STEP_SECONDS = 1.1;

export interface TrafficFlowEdges {
  /** 정상적으로 흐르는 선 — 초록 애니메이션으로 강조한다. */
  flowingEdgeIds: Set<string>;
  /** IAM 권한이 없어서 실제로는 못 지나가는 선 — 빨간 점선+✕로 표시하고, 그 지점에서 흐름이 멈춘다. */
  blockedEdgeIds: Set<string>;
  /** 16단계: 각 flowingEdgeIds 엣지가 시작점(USER 등)으로부터 몇 홉째인지 — "모든 선이 동시에
   *  각자 끊임없이 움직여서 정신없다"는 피드백으로, 점이 전체 경로를 홉 순서대로 한 번에 훑고
   *  지나가게 바꾸면서 각 엣지가 몇 번째에 움직여야 하는지 알려주는 지연 배수로 쓴다. */
  edgeHopDepthById: Map<string, number>;
  /** 16단계: flowingEdgeIds가 지나가는 노드들이 시작점으로부터 몇 홉째인지 — 노드 테두리가
   *  "흐름이 도착한 순간" 잠깐 반짝이는 연출(LeafNode)에 쓴다. */
  nodeHopDepthById: Map<string, number>;
}

export function computeTrafficFlowEdges(graph: ArchitectureGraph): TrafficFlowEdges {
  const userIds = graph.nodes.filter((node) => node.type === "USER").map((node) => node.id);
  const seedIds = userIds.length > 0 ? userIds : graph.nodes.filter((node) => node.type === "LOAD_BALANCER").map((node) => node.id);
  const dbIds = graph.nodes
    .filter((node) => node.type === "DB_PRIMARY" || node.type === "DB_REPLICA")
    .map((node) => node.id);

  if (seedIds.length === 0 || dbIds.length === 0) {
    return { flowingEdgeIds: new Set(), blockedEdgeIds: new Set(), edgeHopDepthById: new Map(), nodeHopDepthById: new Map() };
  }

  const iamRoleIdsByComputeNodeId = computeIamRoleIdsByComputeNodeId(graph);
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));

  const blockedTargetIdsByRoleId = iamRoleIdsByComputeNodeId ? buildBlockedTargetIdsByRoleId(graph) : new Map();
  const isBlocked = (edge: GraphEdge) =>
    iamRoleIdsByComputeNodeId !== null &&
    isIamGovernedEdge(edge, nodesById) &&
    isIamBlockedEdge(edge, iamRoleIdsByComputeNodeId, blockedTargetIdsByRoleId);

  const outgoingEdgesByNodeId = new Map<string, GraphEdge[]>();
  for (const edge of graph.edges) {
    const list = outgoingEdgesByNodeId.get(edge.source) ?? [];
    list.push(edge);
    outgoingEdgesByNodeId.set(edge.source, list);
  }

  // 막힌 "IAM 적용 대상"으로 가는 선만 따라가지 않는다 — 그 외(DB 등)로 가는 선은 그대로 따라가서,
  // DB 경로까지 통째로 막힌 것처럼 보이지 않게 한다.
  const reachableFromSeed = new Set(seedIds);
  const depthByNodeId = new Map<string, number>(seedIds.map((id) => [id, 0]));
  const queue = [...seedIds];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    const currentDepth = depthByNodeId.get(current) ?? 0;
    for (const edge of outgoingEdgesByNodeId.get(current) ?? []) {
      if (isBlocked(edge)) continue;
      if (!reachableFromSeed.has(edge.target)) {
        reachableFromSeed.add(edge.target);
        depthByNodeId.set(edge.target, currentDepth + 1);
        queue.push(edge.target);
      }
    }
  }

  const canReachDb = bfsReachable(buildReverseAdjacency(graph), dbIds);
  const onPathNodeIds = new Set([...reachableFromSeed].filter((id) => canReachDb.has(id)));

  const flowingEdgeIds = new Set(
    graph.edges.filter((edge) => onPathNodeIds.has(edge.source) && onPathNodeIds.has(edge.target)).map((edge) => edge.id),
  );

  const blockedEdgeIds = new Set(
    graph.edges.filter((edge) => reachableFromSeed.has(edge.source) && isBlocked(edge)).map((edge) => edge.id),
  );

  const edgeHopDepthById = new Map<string, number>();
  for (const edge of graph.edges) {
    if (!flowingEdgeIds.has(edge.id)) continue;
    edgeHopDepthById.set(edge.id, depthByNodeId.get(edge.source) ?? 0);
  }

  const nodeHopDepthById = new Map<string, number>();
  for (const nodeId of onPathNodeIds) {
    nodeHopDepthById.set(nodeId, depthByNodeId.get(nodeId) ?? 0);
  }

  return { flowingEdgeIds, blockedEdgeIds, edgeHopDepthById, nodeHopDepthById };
}
