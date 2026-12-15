import type { ArchitectureGraph } from '@nangman/shared-types';
import { describe, expect, it } from 'vitest';
import { evaluateAzDiversity } from './az-diversity.util.js';

function graph(nodes: ArchitectureGraph['nodes']): ArchitectureGraph {
  return { nodes, edges: [] };
}

describe('evaluateAzDiversity', () => {
  it('멤버 2개가 서로 다른 AZ 박스 안에 있으면 통과한다', () => {
    const result = evaluateAzDiversity(
      graph([
        { id: 'asg1', type: 'AUTO_SCALING_GROUP', position: { x: 0, y: 0 }, data: { label: 'ASG' } },
        { id: 'az1', type: 'AVAILABILITY_ZONE', position: { x: 0, y: 0 }, data: { label: 'AZ-a' } },
        { id: 'az2', type: 'AVAILABILITY_ZONE', position: { x: 0, y: 0 }, data: { label: 'AZ-b' } },
        { id: 'web1', type: 'WEB_SERVER', parentId: 'az1', logicalGroupId: 'asg1', position: { x: 1, y: 0 }, data: { label: 'Web1' } },
        { id: 'web2', type: 'WEB_SERVER', parentId: 'az2', logicalGroupId: 'asg1', position: { x: 2, y: 0 }, data: { label: 'Web2' } },
      ]),
      'ASG-002',
      ['WEB_SERVER', 'ECS', 'ELASTIC_BEANSTALK'],
      'AUTO_SCALING_GROUP',
    );

    expect(result.passed).toBe(true);
  });

  it('멤버 2개가 같은 AZ 박스 안에 몰려 있으면 위반으로 잡는다', () => {
    const result = evaluateAzDiversity(
      graph([
        { id: 'asg1', type: 'AUTO_SCALING_GROUP', position: { x: 0, y: 0 }, data: { label: 'ASG' } },
        { id: 'az1', type: 'AVAILABILITY_ZONE', position: { x: 0, y: 0 }, data: { label: 'AZ-a' } },
        { id: 'web1', type: 'WEB_SERVER', parentId: 'az1', logicalGroupId: 'asg1', position: { x: 1, y: 0 }, data: { label: 'Web1' } },
        { id: 'web2', type: 'WEB_SERVER', parentId: 'az1', logicalGroupId: 'asg1', position: { x: 2, y: 0 }, data: { label: 'Web2' } },
      ]),
      'ASG-002',
      ['WEB_SERVER', 'ECS', 'ELASTIC_BEANSTALK'],
      'AUTO_SCALING_GROUP',
    );

    expect(result.passed).toBe(false);
    expect(result.detail.nodeIds).toEqual(['web1', 'web2']);
  });

  it('AZ 박스를 아예 안 그렸으면 위반으로 잡는다(모르면 경고)', () => {
    const result = evaluateAzDiversity(
      graph([
        { id: 'asg1', type: 'AUTO_SCALING_GROUP', position: { x: 0, y: 0 }, data: { label: 'ASG' } },
        { id: 'web1', type: 'WEB_SERVER', logicalGroupId: 'asg1', position: { x: 1, y: 0 }, data: { label: 'Web1' } },
        { id: 'web2', type: 'WEB_SERVER', logicalGroupId: 'asg1', position: { x: 2, y: 0 }, data: { label: 'Web2' } },
      ]),
      'ASG-002',
      ['WEB_SERVER', 'ECS', 'ELASTIC_BEANSTALK'],
      'AUTO_SCALING_GROUP',
    );

    expect(result.passed).toBe(false);
    expect(result.detail.nodeIds).toEqual(['web1', 'web2']);
  });

  it('3개 중 2개가 같은 AZ, 1개가 다른 AZ면 통과한다(AZ 2개 이상이면 충분)', () => {
    const result = evaluateAzDiversity(
      graph([
        { id: 'asg1', type: 'AUTO_SCALING_GROUP', position: { x: 0, y: 0 }, data: { label: 'ASG' } },
        { id: 'az1', type: 'AVAILABILITY_ZONE', position: { x: 0, y: 0 }, data: { label: 'AZ-a' } },
        { id: 'az2', type: 'AVAILABILITY_ZONE', position: { x: 0, y: 0 }, data: { label: 'AZ-b' } },
        { id: 'web1', type: 'WEB_SERVER', parentId: 'az1', logicalGroupId: 'asg1', position: { x: 1, y: 0 }, data: { label: 'Web1' } },
        { id: 'web2', type: 'WEB_SERVER', parentId: 'az1', logicalGroupId: 'asg1', position: { x: 2, y: 0 }, data: { label: 'Web2' } },
        { id: 'web3', type: 'WEB_SERVER', parentId: 'az2', logicalGroupId: 'asg1', position: { x: 3, y: 0 }, data: { label: 'Web3' } },
      ]),
      'ASG-002',
      ['WEB_SERVER', 'ECS', 'ELASTIC_BEANSTALK'],
      'AUTO_SCALING_GROUP',
    );

    expect(result.passed).toBe(true);
  });

  it('ASG 밖에 혼자 있는 멤버는 AZ 분산 검사 대상이 아니다(ASG-001이 이미 잡는 문제)', () => {
    const result = evaluateAzDiversity(
      graph([{ id: 'web1', type: 'WEB_SERVER', position: { x: 0, y: 0 }, data: { label: 'Web1' } }]),
      'ASG-002',
      ['WEB_SERVER', 'ECS', 'ELASTIC_BEANSTALK'],
      'AUTO_SCALING_GROUP',
    );

    expect(result.passed).toBe(true);
    expect(result.applicable).toBe(true);
    expect(result.detail.nodeIds).toBeUndefined();
  });

  it('대상 컴퓨트가 하나도 없으면 해당 없음으로 본다', () => {
    const result = evaluateAzDiversity(graph([]), 'ASG-002', ['WEB_SERVER', 'ECS', 'ELASTIC_BEANSTALK'], 'AUTO_SCALING_GROUP');
    expect(result.passed).toBe(true);
    expect(result.applicable).toBe(false);
  });
});
