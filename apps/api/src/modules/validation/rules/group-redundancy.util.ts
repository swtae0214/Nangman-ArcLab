import { normalizeInstanceCount, type ArchitectureGraph, type ComponentType, type GraphNode } from '@nangman/shared-types';
import { buildNodesById } from '../graph.util.js';
import type { RuleEvaluation } from './rule.types.js';

/**
 * ASG-001(asg.rule.ts)과 FARGATE-001(fargate.rule.ts)은 "컴퓨트 멤버가 논리적 그룹(ASG/ECS
 * 서비스) 안에 최소 2대/2개 있는가"를 거의 똑같은 모양으로 각자 중복 구현하고 있었다 — 멤버 타입과
 * 그룹 타입, 규칙 코드만 다르고 나머지 로직은 동일해서 하나로 합쳤다.
 *
 * 멤버 수를 셀 때 노드 개수가 아니라 normalizeInstanceCount(node.data.instanceCount)의 합("유효
 * 개수")을 쓴다 — Fargate의 "태스크 수"는 AWS가 실제로 쓰는 desired task count라서 노드 1개에
 * instanceCount 5를 설정한 것도 실제로는 유효한 이중화다(2단계 후속 조사에서 확인). WEB_SERVER도
 * 같은 필드(instanceCount)를 "몇 대"로 쓰므로 같은 방식이 맞다. instanceCount가 비어있으면
 * normalizeInstanceCount가 1로 보니, 기존처럼 "노드 개수만 세는" 경우와 결과가 똑같다 — 더 관대해
 * 지는 방향으로만 바뀐다(노드 수가 그대로면 유효 개수도 최소 노드 수 이상이라 기존에 통과하던
 * 아키텍처가 새로 탈락하는 경우는 없다).
 */
export function evaluateGroupRedundancy(
  graph: ArchitectureGraph,
  ruleCode: string,
  memberTypes: readonly ComponentType[],
  groupType: ComponentType,
): RuleEvaluation {
  const nodesById = buildNodesById(graph);
  const memberNodes = graph.nodes.filter((node) => memberTypes.includes(node.type));

  // 대상 컴퓨트가 하나도 없으면 이중화 여부를 따질 대상 자체가 없다 — "해당 없음"으로 표시한다.
  if (memberNodes.length === 0) {
    return { ruleCode, passed: true, applicable: false, detail: {} };
  }

  const notInGroup: string[] = [];
  const effectiveCountByGroupId = new Map<string, number>();

  const findGroupId = (node: GraphNode): string | undefined => {
    const groupId = node.logicalGroupId;
    if (!groupId) return undefined;
    const group = nodesById.get(groupId);
    return group?.type === groupType ? groupId : undefined;
  };

  for (const node of memberNodes) {
    const groupId = findGroupId(node);
    if (!groupId) {
      notInGroup.push(node.id);
      continue;
    }
    effectiveCountByGroupId.set(groupId, (effectiveCountByGroupId.get(groupId) ?? 0) + normalizeInstanceCount(node.data.instanceCount));
  }

  const underMinimumIds = memberNodes
    .filter((node) => {
      const groupId = findGroupId(node);
      if (!groupId) return false;
      return (effectiveCountByGroupId.get(groupId) ?? 0) < 2;
    })
    .map((node) => node.id);

  const violatingNodeIds = [...new Set([...notInGroup, ...underMinimumIds])];

  // V8: 통과했을 때도 "검사한 노드가 누구인지"를 알려줘야 화면에서 "웹 서버 1·2가 이중화돼 있어요"처럼
  // 이름을 붙일 수 있다 — 위반이면 위반한 노드, 통과면 검사 대상 전체(memberNodes)를 돌려준다.
  const reportedNodeIds = violatingNodeIds.length > 0 ? violatingNodeIds : memberNodes.map((node) => node.id);

  return {
    ruleCode,
    passed: violatingNodeIds.length === 0,
    applicable: true,
    detail: { nodeIds: reportedNodeIds },
  };
}
