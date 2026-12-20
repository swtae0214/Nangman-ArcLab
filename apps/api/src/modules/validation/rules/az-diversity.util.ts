import type { ArchitectureGraph, ComponentType, GraphNode } from '@nangman/shared-types';
import { buildNodesById, findNearestAncestorOfType } from '../graph.util.js';
import type { RuleEvaluation } from './rule.types.js';

/**
 * ASG-002/FARGATE-002: 이중화 그룹(ASG/ECS 서비스) 멤버들이 실제로 서로 다른 AZ 박스
 * (AVAILABILITY_ZONE)에 나뉘어 배치돼 있는가. ASG-001/FARGATE-001(group-redundancy.util.ts)은
 * "그룹 안에 유효 개수가 2 이상인가"만 보고 물리적 위치는 안 본다 — 이 규칙은 그 뒷단을 본다
 * (2026-12-16, 백로그 "컴퓨트 AZ 분산을 실제 배치로 판정하는 규칙 부재" 해결).
 *
 * "모르면 경고" 원칙(성우 결정, 2026-12-16): AZ 박스를 아예 안 그렸거나, 멤버들이 전부 같은 AZ
 * 박스 안에 있으면 "AZ 분산이 증명되지 않음"으로 보고 통과 못 함(WARNING)으로 표시한다. 의도적으로
 * 단일 AZ를 쓰는 경우에도 똑같이 띄운다 — NAT-001/DB-002 등 기존 규칙들도 "의도적일 수 있는 선택"을
 * 똑같이 WARNING으로 알리고 판단은 사용자에게 맡기는 방식이라 일관성을 맞췄다. WARNING은 저장/공유를
 * 막지 않는다(검증 패널에 카드 하나가 뜨는 것뿐).
 *
 * 그룹에 아예 속하지 않은 멤버(ASG-001/FARGATE-001이 이미 "그룹 미소속"으로 잡는 경우)는 이 규칙이
 * 중복으로 다시 잡지 않는다 — "그룹 자체가 없다"는 문제와 "그룹은 있는데 AZ가 안 나뉘었다"는 문제는
 * 서로 다른 원인이라 카드를 분리했는데, 그룹조차 없으면 AZ 분산을 물어볼 전제 자체가 없다.
 *
 * App Runner는 이 규칙 대상이 아니다 — 서비스당 박스 하나(+최소 인스턴스 수)로만 표현되는
 * 완전관리형 서비스라, 애초에 "박스를 여러 AZ에 나눠 그릴" 방법이 없다(AWS가 내부적으로 AZ
 * 분산을 처리). 적용 대상 없이 규칙만 만들면 항상 위반으로만 뜨는 의미 없는 카드가 된다.
 */
export function evaluateAzDiversity(
  graph: ArchitectureGraph,
  ruleCode: string,
  memberTypes: readonly ComponentType[],
  groupType: ComponentType,
): RuleEvaluation {
  const nodesById = buildNodesById(graph);
  const memberNodes = graph.nodes.filter((node) => memberTypes.includes(node.type));

  // 대상 컴퓨트가 하나도 없으면 AZ 분산을 따질 대상 자체가 없다 — "해당 없음"으로 표시한다.
  if (memberNodes.length === 0) {
    return { ruleCode, passed: true, applicable: false, detail: {} };
  }

  const findGroupId = (node: GraphNode): string | undefined => {
    const groupId = node.logicalGroupId;
    if (!groupId) return undefined;
    const group = nodesById.get(groupId);
    return group?.type === groupType ? groupId : undefined;
  };

  const membersByGroupId = new Map<string, GraphNode[]>();
  for (const node of memberNodes) {
    const groupId = findGroupId(node);
    if (!groupId) continue;
    const members = membersByGroupId.get(groupId) ?? [];
    members.push(node);
    membersByGroupId.set(groupId, members);
  }

  const violatingNodeIds: string[] = [];
  for (const members of membersByGroupId.values()) {
    const azIds = new Set(
      members
        .map((member) => findNearestAncestorOfType(member, nodesById, 'AVAILABILITY_ZONE'))
        .filter((id): id is string => id !== undefined),
    );
    if (azIds.size < 2) {
      violatingNodeIds.push(...members.map((member) => member.id));
    }
  }

  // V8: 통과했을 때도 "검사한 노드가 누구인지" 알려준다 — 단, 그룹에 아예 안 속한 멤버는 이 규칙이
  // 검사한 대상이 아니라서(ASG-001/FARGATE-001이 이미 잡는 문제) 뺀다(membersByGroupId에 든 것만).
  const checkedNodeIds = [...membersByGroupId.values()].flat().map((member) => member.id);
  const reportedNodeIds = violatingNodeIds.length > 0 ? violatingNodeIds : checkedNodeIds;

  return {
    ruleCode,
    passed: violatingNodeIds.length === 0,
    applicable: true,
    detail: reportedNodeIds.length > 0 ? { nodeIds: reportedNodeIds } : {},
  };
}
