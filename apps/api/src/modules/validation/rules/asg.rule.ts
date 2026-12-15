import { ASG_CAPABLE_COMPUTE_TYPES, type ArchitectureGraph } from '@nangman/shared-types';
import { evaluateAzDiversity } from './az-diversity.util.js';
import { evaluateGroupRedundancy } from './group-redundancy.util.js';
import type { RuleEvaluation } from './rule.types.js';

/**
 * ASG-001: 웹 서버/ECS/Elastic Beanstalk가 Auto Scaling Group에 속해 있고, 유효 개수(그룹 내
 * instanceCount 합, 2단계 후속)가 최소 2 이상인가. "최소 인스턴스 수"를 별도 입력값으로 받지 않고,
 * 캔버스에 실제로 배치된 값을 그대로 센다.
 *
 * ASG_CAPABLE_COMPUTE_TYPES에는 실제로 AWS EC2 Auto Scaling Group을 쓰는 타입만 들어있다 —
 * Lambda(인스턴스 개념 자체가 없음), Fargate/App Runner(ASG가 아니라 각자 다른 메커니즘으로
 * 스케일링)는 이 규칙의 대상이 아니다.
 *
 * 9단계에서 Auto Scaling Group을 물리적 그룹(parentId 소속)에서 Target Group과 같은
 * 논리적 그룹(logicalGroupId 표시)으로 바꿨다 — 실제 AWS의 ASG도 하나의 서브넷 안에 갇히지 않고
 * 여러 AZ/서브넷에 걸쳐 있는 게 정상이라, 물리적 포함 관계로는 이 구조를 표현할 수 없었다.
 * 그래서 이 규칙도 parentId 조상 체인이 아니라 logicalGroupId로 ASG 소속을 판단한다.
 *
 * 그룹핑·유효 개수 계산 로직 자체는 FARGATE-001(fargate.rule.ts)과 동일해서
 * group-redundancy.util.ts로 합쳤다.
 */
export function evaluateAsgRule(graph: ArchitectureGraph): RuleEvaluation {
  return evaluateGroupRedundancy(graph, 'ASG-001', ASG_CAPABLE_COMPUTE_TYPES, 'AUTO_SCALING_GROUP');
}

/**
 * ASG-002: ASG 안의 멤버들이 실제로 서로 다른 AZ 박스(AVAILABILITY_ZONE)에 나뉘어 배치돼 있는가.
 * ASG-001은 "개수가 충분한가"만 보고, 이 규칙은 "그 개수가 실제로 분산 배치됐는가"를 본다 —
 * az-diversity.util.ts 참고.
 */
export function evaluateAsgAzDiversityRule(graph: ArchitectureGraph): RuleEvaluation {
  return evaluateAzDiversity(graph, 'ASG-002', ASG_CAPABLE_COMPUTE_TYPES, 'AUTO_SCALING_GROUP');
}
