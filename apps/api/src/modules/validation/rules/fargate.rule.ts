import type { ArchitectureGraph } from '@nangman/shared-types';
import { evaluateAzDiversity } from './az-diversity.util.js';
import { evaluateGroupRedundancy } from './group-redundancy.util.js';
import type { RuleEvaluation } from './rule.types.js';

/**
 * FARGATE-001: Fargate 컨테이너가 ECS 서비스로 묶여 있고, 유효 개수(그룹 내 instanceCount 합,
 * 2단계 후속)가 최소 2 이상인가. Fargate의 instanceCount는 "태스크 수"(AWS가 실제로 쓰는 desired
 * task count)라서, 노드 1개에 태스크 수 5를 설정한 것도 유효한 이중화로 본다 — 전에는 노드 개수만
 * 셌어서 이 경우를 놓쳤다.
 *
 * ASG-001과 성격은 같지만(최소 2 이중화), Fargate는 EC2 Auto Scaling Group을 쓰지 않고
 * ECS 서비스의 "원하는 태스크 수"로 스케일링하기 때문에 별도 규칙·별도 논리적 그룹
 * (ECS_SERVICE)으로 분리했다 — asg.rule.ts의 "ASG_CAPABLE_COMPUTE_TYPES에서 Fargate를
 * 왜 뺐는지" 설명 참고. 그룹핑·유효 개수 계산 로직 자체는 group-redundancy.util.ts로 합쳤다.
 *
 * REL 7(수요에 맞춘 탄력적 확장/복제본 충분성) 기반 규칙이라 "개별 태스크/인스턴스 장애" 대응이고,
 * AZ 장애 대응은 별도(REL 10, MULTIAZ-001/002 등)라 이 규칙에 섞지 않는다.
 */
export function evaluateFargateRule(graph: ArchitectureGraph): RuleEvaluation {
  return evaluateGroupRedundancy(graph, 'FARGATE-001', ['FARGATE'], 'ECS_SERVICE');
}

/**
 * FARGATE-002: ECS 서비스 안의 Fargate 태스크들이 실제로 서로 다른 AZ 박스(AVAILABILITY_ZONE)에
 * 나뉘어 배치돼 있는가. FARGATE-001은 "개수가 충분한가"만 보고, 이 규칙은 "그 개수가 실제로 분산
 * 배치됐는가"를 본다 — az-diversity.util.ts 참고.
 */
export function evaluateFargateAzDiversityRule(graph: ArchitectureGraph): RuleEvaluation {
  return evaluateAzDiversity(graph, 'FARGATE-002', ['FARGATE'], 'ECS_SERVICE');
}
