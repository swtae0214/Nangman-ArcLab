import type { ArchitectureGraph } from '@nangman/shared-types';
import { describe, expect, it } from 'vitest';
import {
  computeIamRoleBlockFailureRatios,
  findNodesUnderScope,
  parseAffectsRule,
  removeNodesByType,
} from './failure-scenario.util.js';

function graph(nodes: ArchitectureGraph['nodes'], edges: ArchitectureGraph['edges']): ArchitectureGraph {
  return { nodes, edges };
}

describe('parseAffectsRule', () => {
  it('알려진 필드만 안전하게 꺼내고 나머지는 무시한다', () => {
    const rule = parseAffectsRule({ removeNodeTypes: ['DB_PRIMARY'], extra: 'ignored' });
    expect(rule.removeNodeTypes).toEqual(['DB_PRIMARY']);
  });

  it('blockIamRoleFully도 꺼낸다', () => {
    expect(parseAffectsRule({ blockIamRoleFully: true }).blockIamRoleFully).toBe(true);
  });

  it('형태가 다르면 빈 규칙으로 처리한다', () => {
    expect(parseAffectsRule(null)).toEqual({});
    expect(parseAffectsRule('오류')).toEqual({});
  });
});

describe('removeNodesByType', () => {
  it('지정된 타입의 노드와 그 노드가 걸린 엣지를 함께 제거한다', () => {
    const result = removeNodesByType(
      graph(
        [
          { id: 'ws1', type: 'WEB_SERVER', position: { x: 0, y: 0 }, data: { label: 'WS' } },
          { id: 'db1', type: 'DB_PRIMARY', position: { x: 1, y: 0 }, data: { label: 'DB' } },
        ],
        [{ id: 'e1', source: 'ws1', target: 'db1' }],
      ),
      ['DB_PRIMARY'],
    );

    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0]?.id).toBe('ws1');
    expect(result.edges).toHaveLength(0);
  });
});

describe('findNodesUnderScope', () => {
  it('scope 그룹의 자손 노드 id를 찾아낸다', () => {
    const affected = findNodesUnderScope(
      graph(
        [
          { id: 'az1', type: 'MULTI_AZ_GROUP', position: { x: 0, y: 0 }, data: { label: 'AZ' } },
          { id: 'db1', type: 'DB_PRIMARY', parentId: 'az1', position: { x: 0, y: 0 }, data: { label: 'DB' } },
          { id: 'ws1', type: 'WEB_SERVER', position: { x: 1, y: 0 }, data: { label: 'WS' } },
        ],
        [],
      ),
      ['MULTI_AZ_GROUP'],
    );

    expect(affected.has('db1')).toBe(true);
    expect(affected.has('ws1')).toBe(false);
  });
});

describe('computeIamRoleBlockFailureRatios', () => {
  it('IAM 노드를 못 찾으면 빈 결과를 돌려준다', () => {
    const result = computeIamRoleBlockFailureRatios(graph([], []), 'missing');
    expect(result.requestFailureRatioByNodeId.size).toBe(0);
    expect(result.roleLabel).toBeNull();
  });

  it('callsPerRequest를 안 적어둔 선은 기본값(1)을 써서 요청이 전부 실패한다고 본다', () => {
    const result = computeIamRoleBlockFailureRatios(
      graph(
        [
          { id: 'iam1', type: 'IAM', position: { x: 0, y: 0 }, data: { label: '웹서버 역할' } },
          { id: 'ws1', type: 'WEB_SERVER', position: { x: 1, y: 0 }, data: { label: 'WS' } },
          { id: 's3-1', type: 'S3', position: { x: 2, y: 0 }, data: { label: 'S3' } },
        ],
        [
          { id: 'e-iam', source: 'iam1', target: 'ws1' },
          { id: 'e-s3', source: 'ws1', target: 's3-1' },
        ],
      ),
      'iam1',
    );

    expect(result.roleLabel).toBe('웹서버 역할');
    expect(result.requestFailureRatioByNodeId.get('ws1')).toBe(1);
  });

  it('차단된 대상이 여러 개면 합집합 공식(1-(1-p1)(1-p2))으로 합친다', () => {
    const result = computeIamRoleBlockFailureRatios(
      graph(
        [
          { id: 'iam1', type: 'IAM', position: { x: 0, y: 0 }, data: { label: '역할' } },
          { id: 'ws1', type: 'WEB_SERVER', position: { x: 1, y: 0 }, data: { label: 'WS' } },
          { id: 's3-1', type: 'S3', position: { x: 2, y: 0 }, data: { label: 'S3' } },
          { id: 'sqs-1', type: 'SQS', position: { x: 2, y: 1 }, data: { label: 'SQS' } },
        ],
        [
          { id: 'e-iam', source: 'iam1', target: 'ws1' },
          { id: 'e-s3', source: 'ws1', target: 's3-1', callsPerRequest: 0.5 },
          { id: 'e-sqs', source: 'ws1', target: 'sqs-1', callsPerRequest: 0.5 },
        ],
      ),
      'iam1',
    );

    expect(result.requestFailureRatioByNodeId.get('ws1')).toBeCloseTo(0.75);
  });

  it('IAM이 통제하지 않는 대상(DB 등)으로 가는 선은 무시한다', () => {
    const result = computeIamRoleBlockFailureRatios(
      graph(
        [
          { id: 'iam1', type: 'IAM', position: { x: 0, y: 0 }, data: { label: '역할' } },
          { id: 'ws1', type: 'WEB_SERVER', position: { x: 1, y: 0 }, data: { label: 'WS' } },
          { id: 'db1', type: 'DB_PRIMARY', position: { x: 2, y: 0 }, data: { label: 'DB' } },
        ],
        [
          { id: 'e-iam', source: 'iam1', target: 'ws1' },
          { id: 'e-db', source: 'ws1', target: 'db1' },
        ],
      ),
      'iam1',
    );

    expect(result.requestFailureRatioByNodeId.size).toBe(0);
  });
});
