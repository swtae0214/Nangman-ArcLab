import type { ArchitectureGraph } from '@nangman/shared-types';
import { describe, expect, it } from 'vitest';
import { evaluateFargateAzDiversityRule, evaluateFargateRule } from './fargate.rule.js';

function graph(nodes: ArchitectureGraph['nodes']): ArchitectureGraph {
  return { nodes, edges: [] };
}

describe('evaluateFargateRule', () => {
  it('Fargate가 ECS 서비스 안에 2개 있으면 통과한다', () => {
    const result = evaluateFargateRule(
      graph([
        { id: 'svc1', type: 'ECS_SERVICE', position: { x: 0, y: 0 }, data: { label: 'Service' } },
        { id: 'fg1', type: 'FARGATE', logicalGroupId: 'svc1', position: { x: 1, y: 0 }, data: { label: 'FG1' } },
        { id: 'fg2', type: 'FARGATE', logicalGroupId: 'svc1', position: { x: 2, y: 0 }, data: { label: 'FG2' } },
      ]),
    );

    expect(result.passed).toBe(true);
  });

  it('Fargate가 ECS 서비스 밖에 혼자 있으면 위반으로 잡는다', () => {
    const result = evaluateFargateRule(
      graph([{ id: 'fg1', type: 'FARGATE', position: { x: 0, y: 0 }, data: { label: 'FG' } }]),
    );

    expect(result.passed).toBe(false);
    expect(result.detail.nodeIds).toEqual(['fg1']);
  });

  it('ASG(AUTO_SCALING_GROUP)에 들어있어도 ECS 서비스가 아니라서 위반으로 잡는다', () => {
    const result = evaluateFargateRule(
      graph([
        { id: 'asg1', type: 'AUTO_SCALING_GROUP', position: { x: 0, y: 0 }, data: { label: 'ASG' } },
        { id: 'fg1', type: 'FARGATE', logicalGroupId: 'asg1', position: { x: 1, y: 0 }, data: { label: 'FG' } },
      ]),
    );

    expect(result.passed).toBe(false);
  });

  it('Fargate가 하나도 없으면 해당 없음으로 본다', () => {
    const result = evaluateFargateRule(graph([]));
    expect(result.passed).toBe(true);
    expect(result.applicable).toBe(false);
  });

  /**
   * 2단계 후속: Fargate의 instanceCount는 AWS의 실제 "desired task count"라서, 노드 1개에
   * instanceCount 5(태스크 5개)로 설정한 것도 유효한 이중화다 — 전에는 노드 개수만 세서 이 경우를
   * 놓쳤다.
   */
  it('노드 1개 + instanceCount 5(태스크 5개)면 통과한다(유효 개수 5)', () => {
    const result = evaluateFargateRule(
      graph([
        { id: 'svc1', type: 'ECS_SERVICE', position: { x: 0, y: 0 }, data: { label: 'Service' } },
        { id: 'fg1', type: 'FARGATE', logicalGroupId: 'svc1', position: { x: 1, y: 0 }, data: { label: 'FG1', instanceCount: 5 } },
      ]),
    );

    expect(result.passed).toBe(true);
  });

  it('instanceCount가 미정의면 노드 수만큼으로 센다(기존과 동일한 결과)', () => {
    const result = evaluateFargateRule(
      graph([
        { id: 'svc1', type: 'ECS_SERVICE', position: { x: 0, y: 0 }, data: { label: 'Service' } },
        { id: 'fg1', type: 'FARGATE', logicalGroupId: 'svc1', position: { x: 1, y: 0 }, data: { label: 'FG1' } },
      ]),
    );

    // instanceCount 없는 노드 1개뿐이라 유효 개수는 1 — 2 미만이라 여전히 위반이다.
    expect(result.passed).toBe(false);
    expect(result.detail.nodeIds).toEqual(['fg1']);
  });
});

/** FARGATE-002는 az-diversity.util.spec.ts에서 로직을 상세히 검증한다 — 여기서는 올바른 타입/그룹으로 연결됐는지만 확인한다. */
describe('evaluateFargateAzDiversityRule', () => {
  it('ruleCode가 FARGATE-002다', () => {
    const result = evaluateFargateAzDiversityRule(graph([{ id: 'fg1', type: 'FARGATE', position: { x: 0, y: 0 }, data: { label: 'FG' } }]));
    expect(result.ruleCode).toBe('FARGATE-002');
  });
});
