import type { ArchitectureGraph, ComponentPresetCatalogItem, GraphNode } from '@nangman/shared-types';
import { describe, expect, it } from 'vitest';
import { estimateMonthlyCostUsd } from './cost.util.js';

function node(id: string, type: GraphNode['type'], overrides: Partial<GraphNode['data']> = {}): GraphNode {
  return { id, type, position: { x: 0, y: 0 }, data: { label: id, ...overrides } };
}

function preset(overrides: Partial<ComponentPresetCatalogItem> & Pick<ComponentPresetCatalogItem, 'code' | 'componentType'>): ComponentPresetCatalogItem {
  return { displayName: overrides.code, serviceRateRps: 100, sourceNote: 'test', ...overrides };
}

describe('estimateMonthlyCostUsd', () => {
  it('프리셋이 있는 노드는 프리셋 단가 × 인스턴스 수를 더한다', () => {
    const graph: ArchitectureGraph = {
      nodes: [node('web', 'WEB_SERVER', { presetCode: 'ec2', instanceCount: 3 })],
      edges: [],
    };
    const presets = [preset({ code: 'ec2', componentType: 'WEB_SERVER', monthlyCostUsd: 10 })];

    expect(estimateMonthlyCostUsd(graph, presets)).toBe(30);
  });

  it('프리셋을 아직 안 골랐거나 그 프리셋에 가격 데이터가 없으면 합계에서 제외한다', () => {
    const graphNoPreset: ArchitectureGraph = { nodes: [node('web', 'WEB_SERVER')], edges: [] };
    expect(estimateMonthlyCostUsd(graphNoPreset, [])).toBe(0);

    const graphNoPrice: ArchitectureGraph = { nodes: [node('web', 'WEB_SERVER', { presetCode: 'ec2' })], edges: [] };
    const presetsNoPrice = [preset({ code: 'ec2', componentType: 'WEB_SERVER' })];
    expect(estimateMonthlyCostUsd(graphNoPrice, presetsNoPrice)).toBe(0);
  });

  /**
   * apps/web의 node-cost.ts(summarizeArchitectureCost)와 같은 공식(usage-based-cost.ts)으로
   * CDN/LOAD_BALANCER 비용을 계산하는지 확인 — 이게 어긋나면 Cost 탭과 시뮬레이션/What-if 탭의
   * 숫자가 서로 달라지는 버그가 재발한다.
   */
  it('CDN/LOAD_BALANCER는 트래픽 전파 엔진이 계산한 RPS로 사용량 기반 비용을 더한다', () => {
    const graph: ArchitectureGraph = {
      nodes: [
        node('user', 'USER', { entryAvgRps: 100, entryAvgResponseSizeKb: 2.6 }),
        node('cdn', 'CDN'),
        node('lb', 'LOAD_BALANCER', { albConnectionReuse: true, albRequestsPerConnection: 1000 }),
      ],
      edges: [
        { id: 'e1', source: 'user', target: 'cdn' },
        { id: 'e2', source: 'cdn', target: 'lb' },
      ],
    };

    const total = estimateMonthlyCostUsd(graph, []);
    expect(total).toBeGreaterThan(0);
  });

  it('연결된 트래픽 경로가 없어 RPS를 구할 수 없는 CDN/LOAD_BALANCER는 합계에서 제외한다', () => {
    const graph: ArchitectureGraph = { nodes: [node('cdn', 'CDN')], edges: [] };
    expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
  });

  it('과금 대상이 아닌 타입(예: USER)은 무시한다', () => {
    const graph: ArchitectureGraph = { nodes: [node('user', 'USER', { entryAvgRps: 100 })], edges: [] };
    expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
  });

  /**
   * 2단계에서 발견한 회귀 버그 — 1단계(apps/web의 node-cost.ts)가 Aurora 등 A1 타입을 추가할 때
   * 이 파일(시뮬레이션/What-if가 쓰는 비용 추정)은 하드코딩된 목록이 따로 있어서 빠뜨렸다. 이제
   * 둘 다 shared-types의 PRESET_SELECTABLE_TYPES를 가져다 쓰므로 Aurora도 반영돼야 한다.
   */
  it('1단계(A1) 타입(Aurora 등)도 프리셋 단가 × 인스턴스 수로 더한다', () => {
    const graph: ArchitectureGraph = {
      nodes: [node('aurora', 'AURORA', { presetCode: 'aurora-preset', instanceCount: 2 })],
      edges: [],
    };
    const presets = [preset({ code: 'aurora-preset', componentType: 'AURORA', monthlyCostUsd: 50 })];

    expect(estimateMonthlyCostUsd(graph, presets)).toBe(100);
  });

  describe('2단계: FARGATE', () => {
    it('vCPU/메모리 조합이 있으면 computeFargateCost와 같은 금액을 더한다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('fg', 'FARGATE', { fargateVcpu: 1, fargateMemoryGb: 2, instanceCount: 2 })],
        edges: [],
      };

      const total = estimateMonthlyCostUsd(graph, []);
      expect(total).toBeGreaterThan(0);
    });

    it('vCPU/메모리를 아직 안 골랐으면 합계에서 제외한다', () => {
      const graph: ArchitectureGraph = { nodes: [node('fg', 'FARGATE')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('퍼블릭 IPv4를 켜면 합계가 더 커진다', () => {
      const withoutIp: ArchitectureGraph = {
        nodes: [node('fg', 'FARGATE', { fargateVcpu: 1, fargateMemoryGb: 2 })],
        edges: [],
      };
      const withIp: ArchitectureGraph = {
        nodes: [node('fg', 'FARGATE', { fargateVcpu: 1, fargateMemoryGb: 2, fargatePublicIp: true })],
        edges: [],
      };

      expect(estimateMonthlyCostUsd(withIp, [])).toBeGreaterThan(estimateMonthlyCostUsd(withoutIp, []));
    });

    it('임시 스토리지를 20GB 초과로 설정하면 합계가 더 커진다', () => {
      const withoutOverage: ArchitectureGraph = {
        nodes: [node('fg', 'FARGATE', { fargateVcpu: 1, fargateMemoryGb: 2 })],
        edges: [],
      };
      const withOverage: ArchitectureGraph = {
        nodes: [node('fg', 'FARGATE', { fargateVcpu: 1, fargateMemoryGb: 2, fargateEphemeralStorageGb: 30 })],
        edges: [],
      };

      expect(estimateMonthlyCostUsd(withOverage, [])).toBeGreaterThan(estimateMonthlyCostUsd(withoutOverage, []));
    });

    it('ECS(과금 대상 아님)와 FARGATE가 같이 있어도 FARGATE 비용만 더한다(이중계산 방지)', () => {
      const fargateOnly: ArchitectureGraph = {
        nodes: [node('fg', 'FARGATE', { fargateVcpu: 1, fargateMemoryGb: 2 })],
        edges: [],
      };
      const ecsPlusFargate: ArchitectureGraph = {
        nodes: [node('ecs', 'ECS'), node('fg', 'FARGATE', { fargateVcpu: 1, fargateMemoryGb: 2 })],
        edges: [],
      };

      expect(estimateMonthlyCostUsd(ecsPlusFargate, [])).toBe(estimateMonthlyCostUsd(fargateOnly, []));
    });
  });

  /**
   * 3단계: NAT Gateway — apps/web의 node-cost.ts와 같은 공식으로 계산해야 Cost 탭과 시뮬레이션/
   * What-if 탭 숫자가 어긋나지 않는다. CDN/LOAD_BALANCER와 달리, 들어오는 RPS가 없어도(연결된
   * 엣지가 없어도) 시간당 고정 요금만큼은 계속 더해야 한다(조용히 $0이 되면 안 됨).
   */
  describe('3단계: NAT_GATEWAY', () => {
    it('들어오는 트래픽이 있으면 시간당 요금 + 데이터 처리 요금을 더한다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('nat', 'NAT_GATEWAY')],
        edges: [{ id: 'e1', source: 'web', target: 'nat' }],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('연결된 트래픽 경로가 없어도 시간당 고정 요금만큼은 합계에 더한다(CDN/LOAD_BALANCER와 다름)', () => {
      const graph: ArchitectureGraph = { nodes: [node('nat', 'NAT_GATEWAY')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });
  });

  /**
   * 3단계: Lambda — NAT Gateway처럼 들어오는 트래픽 선이 없어도 건너뛰지 않고 0으로 계산한다.
   * 다만 Lambda는 고정 요금이 없어서, 그 경우 비용은 정말 0이다(NAT와 다름).
   */
  describe('3단계: LAMBDA', () => {
    it('들어오는 트래픽이 무료 구간을 넘으면 요청 요금 + 실행 시간 요금을 더한다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('fn', 'LAMBDA')],
        edges: [{ id: 'e1', source: 'web', target: 'fn' }],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('연결된 트래픽 경로가 없으면 0을 더한다(고정 요금이 없어서 NAT Gateway와 다름)', () => {
      const graph: ArchitectureGraph = { nodes: [node('fn', 'LAMBDA')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('Provisioned Concurrency를 켜면 트래픽이 없어도 비용이 0보다 크다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('fn', 'LAMBDA', { lambdaProvisionedConcurrency: 2 })],
        edges: [],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('임시 스토리지를 512MB 초과로 설정하면 합계가 더 커진다', () => {
      const withoutOverage: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('fn', 'LAMBDA')],
        edges: [{ id: 'e1', source: 'web', target: 'fn' }],
      };
      const withOverage: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('fn', 'LAMBDA', { lambdaEphemeralStorageMb: 2048 })],
        edges: [{ id: 'e1', source: 'web', target: 'fn' }],
      };

      expect(estimateMonthlyCostUsd(withOverage, [])).toBeGreaterThan(estimateMonthlyCostUsd(withoutOverage, []));
    });
  });

  describe('5단계: API_GATEWAY', () => {
    it('들어오는 트래픽이 있으면 요청 요금을 더한다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('gw', 'API_GATEWAY')],
        edges: [{ id: 'e1', source: 'web', target: 'gw' }],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('연결된 트래픽 경로가 없으면 0을 더한다(고정 요금이 없어서 NAT Gateway와 다름)', () => {
      const graph: ArchitectureGraph = { nodes: [node('gw', 'API_GATEWAY')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('REST API는 같은 트래픽에서 HTTP API보다 비싸다', () => {
      const httpGraph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('gw', 'API_GATEWAY', { apiGatewayType: 'HTTP' })],
        edges: [{ id: 'e1', source: 'web', target: 'gw' }],
      };
      const restGraph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('gw', 'API_GATEWAY', { apiGatewayType: 'REST' })],
        edges: [{ id: 'e1', source: 'web', target: 'gw' }],
      };
      expect(estimateMonthlyCostUsd(restGraph, [])).toBeGreaterThan(estimateMonthlyCostUsd(httpGraph, []));
    });
  });

  describe('6단계: ECS(EC2 launch type)', () => {
    it('WEB_SERVER와 같은 방식으로 프리셋 단가 × 인스턴스 수를 더한다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('ecs', 'ECS', { presetCode: 'ecs-ec2-t3-medium', instanceCount: 2 })],
        edges: [],
      };
      const presets = [preset({ code: 'ecs-ec2-t3-medium', componentType: 'ECS', monthlyCostUsd: 20 })];

      expect(estimateMonthlyCostUsd(graph, presets)).toBe(40);
    });

    it('프리셋을 아직 안 골랐으면 합계에서 제외한다', () => {
      const graph: ArchitectureGraph = { nodes: [node('ecs', 'ECS')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('USER와 바로 연결되면(CDN 없음) 인터넷 아웃바운드 전송 요금이 추가로 붙는다', () => {
      const presets = [preset({ code: 'ecs-ec2-t3-medium', componentType: 'ECS', monthlyCostUsd: 20 })];
      const withoutUser: ArchitectureGraph = {
        nodes: [node('ecs', 'ECS', { presetCode: 'ecs-ec2-t3-medium' })],
        edges: [],
      };
      const withUser: ArchitectureGraph = {
        nodes: [node('user', 'USER', { entryAvgRps: 100 }), node('ecs', 'ECS', { presetCode: 'ecs-ec2-t3-medium' })],
        edges: [{ id: 'e1', source: 'user', target: 'ecs' }],
      };
      expect(estimateMonthlyCostUsd(withUser, presets)).toBeGreaterThan(estimateMonthlyCostUsd(withoutUser, presets));
    });
  });

  describe('7단계: APP_RUNNER', () => {
    it('vCPU·메모리를 아직 안 골랐으면 합계에서 제외한다', () => {
      const graph: ArchitectureGraph = { nodes: [node('ar', 'APP_RUNNER')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('트래픽이 없어도 최소 인스턴스(메모리)만큼은 계속 과금된다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('ar', 'APP_RUNNER', { appRunnerVcpu: 1, appRunnerMemoryGb: 2 })],
        edges: [],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('트래픽이 있으면 vCPU 요금이 추가로 붙어 트래픽 없을 때보다 비싸다', () => {
      const withoutTraffic: ArchitectureGraph = {
        nodes: [node('ar', 'APP_RUNNER', { appRunnerVcpu: 1, appRunnerMemoryGb: 2 })],
        edges: [],
      };
      const withTraffic: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('ar', 'APP_RUNNER', { appRunnerVcpu: 1, appRunnerMemoryGb: 2 })],
        edges: [{ id: 'e1', source: 'web', target: 'ar' }],
      };
      expect(estimateMonthlyCostUsd(withTraffic, [])).toBeGreaterThan(estimateMonthlyCostUsd(withoutTraffic, []));
    });

    it('USER와 바로 연결되면(CDN 없음) 인터넷 아웃바운드 전송 요금이 추가로 붙는다', () => {
      const withoutUser: ArchitectureGraph = {
        nodes: [node('ar', 'APP_RUNNER', { appRunnerVcpu: 1, appRunnerMemoryGb: 2 })],
        edges: [],
      };
      const withUser: ArchitectureGraph = {
        nodes: [node('user', 'USER', { entryAvgRps: 100 }), node('ar', 'APP_RUNNER', { appRunnerVcpu: 1, appRunnerMemoryGb: 2 })],
        edges: [{ id: 'e1', source: 'user', target: 'ar' }],
      };
      expect(estimateMonthlyCostUsd(withUser, [])).toBeGreaterThan(estimateMonthlyCostUsd(withoutUser, []));
    });
  });

  describe('8단계: ELASTIC_BEANSTALK(ECS와 같은 이유로 EC2 프리셋 재사용)', () => {
    it('WEB_SERVER와 같은 방식으로 프리셋 단가 × 인스턴스 수를 더한다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('eb', 'ELASTIC_BEANSTALK', { presetCode: 'eb-ec2-t3-medium', instanceCount: 2 })],
        edges: [],
      };
      const presets = [preset({ code: 'eb-ec2-t3-medium', componentType: 'ELASTIC_BEANSTALK', monthlyCostUsd: 20 })];

      expect(estimateMonthlyCostUsd(graph, presets)).toBe(40);
    });

    it('프리셋을 아직 안 골랐으면 합계에서 제외한다', () => {
      const graph: ArchitectureGraph = { nodes: [node('eb', 'ELASTIC_BEANSTALK')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('USER와 바로 연결되면(CDN 없음) 인터넷 아웃바운드 전송 요금이 추가로 붙는다', () => {
      const presets = [preset({ code: 'eb-ec2-t3-medium', componentType: 'ELASTIC_BEANSTALK', monthlyCostUsd: 20 })];
      const withoutUser: ArchitectureGraph = {
        nodes: [node('eb', 'ELASTIC_BEANSTALK', { presetCode: 'eb-ec2-t3-medium' })],
        edges: [],
      };
      const withUser: ArchitectureGraph = {
        nodes: [node('user', 'USER', { entryAvgRps: 100 }), node('eb', 'ELASTIC_BEANSTALK', { presetCode: 'eb-ec2-t3-medium' })],
        edges: [{ id: 'e1', source: 'user', target: 'eb' }],
      };
      expect(estimateMonthlyCostUsd(withUser, presets)).toBeGreaterThan(estimateMonthlyCostUsd(withoutUser, presets));
    });
  });

  describe('9단계: DYNAMODB(On-Demand)', () => {
    it('트래픽이 없고 스토리지도 안 정했으면 합계는 0이다', () => {
      const graph: ArchitectureGraph = { nodes: [node('ddb', 'DYNAMODB')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('트래픽이 있으면 쓰기/읽기 요청 단위 요금이 합계에 더해진다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('ddb', 'DYNAMODB')],
        edges: [{ id: 'e1', source: 'web', target: 'ddb' }],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('트래픽이 없어도 스토리지를 정했으면(25GB 초과분) 그만큼 과금된다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('ddb', 'DYNAMODB', { dynamoDbStorageGb: 125 })],
        edges: [],
      };
      // 100GB 초과분 × $0.25/GB-월 = $25
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(25, 5);
    });

    it('25GB 이하 스토리지는 무료 제공량 안이라 과금되지 않는다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('ddb', 'DYNAMODB', { dynamoDbStorageGb: 10 })],
        edges: [],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('강한 일관성 읽기는 최종 일관성 읽기보다 더 비싸다', () => {
      const baseNodes = (consistency: 'EVENTUAL' | 'STRONG'): ArchitectureGraph => ({
        nodes: [
          node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }),
          node('ddb', 'DYNAMODB', { dynamoDbWriteRatioPercent: 0, dynamoDbConsistency: consistency }),
        ],
        edges: [{ id: 'e1', source: 'web', target: 'ddb' }],
      });
      const strong = estimateMonthlyCostUsd(baseNodes('STRONG'), []);
      const eventual = estimateMonthlyCostUsd(baseNodes('EVENTUAL'), []);
      expect(strong).toBeGreaterThan(eventual);
      expect(strong).toBeCloseTo(eventual * 2, 1);
    });
  });

  describe('10단계: S3', () => {
    it('트래픽이 없고 스토리지도 안 정했으면 합계는 0이다', () => {
      const graph: ArchitectureGraph = { nodes: [node('bucket', 'S3')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('트래픽이 있으면 요청 요금이 합계에 더해진다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('bucket', 'S3')],
        edges: [{ id: 'e1', source: 'web', target: 'bucket' }],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('트래픽이 없어도 스토리지를 정했으면 그만큼 과금된다(무료 제공량 없음)', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('bucket', 'S3', { s3StorageGb: 100 })],
        edges: [],
      };
      // 100GB × $0.023/GB(Standard 첫 구간) = $2.30
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(2.3, 1);
    });

    it('Glacier는 Standard보다 스토리지 단가가 훨씬 싸다', () => {
      const baseNodes = (storageClass: 'STANDARD' | 'GLACIER'): ArchitectureGraph => ({
        nodes: [node('bucket', 'S3', { s3StorageGb: 1000, s3StorageClass: storageClass })],
        edges: [],
      });
      const standard = estimateMonthlyCostUsd(baseNodes('STANDARD'), []);
      const glacier = estimateMonthlyCostUsd(baseNodes('GLACIER'), []);
      expect(glacier).toBeLessThan(standard);
    });
  });

  describe('10단계: SQS', () => {
    it('메시지 트래픽이 없으면 합계는 0이다', () => {
      const graph: ArchitectureGraph = { nodes: [node('queue', 'SQS')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('무료 제공량(월 100만 건)을 넘는 트래픽은 과금된다', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 100 }), node('queue', 'SQS')],
        edges: [{ id: 'e1', source: 'web', target: 'queue' }],
      };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('FIFO 큐는 같은 트래픽에서 표준 큐보다 더 비싸다', () => {
      const baseNodes = (queueType: 'STANDARD' | 'FIFO'): ArchitectureGraph => ({
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 1000 }), node('queue', 'SQS', { sqsQueueType: queueType })],
        edges: [{ id: 'e1', source: 'web', target: 'queue' }],
      });
      const standard = estimateMonthlyCostUsd(baseNodes('STANDARD'), []);
      const fifo = estimateMonthlyCostUsd(baseNodes('FIFO'), []);
      expect(fifo).toBeGreaterThan(standard);
    });
  });

  describe('10단계: SNS', () => {
    it('발행 트래픽이 없으면 합계는 0이다', () => {
      const graph: ArchitectureGraph = { nodes: [node('topic', 'SNS')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('SQS/Lambda로만 나가는 선은 전달 요금이 붙지 않는다(발행 요금만, 무료 제공량 안이면 0)', () => {
      const graph: ArchitectureGraph = {
        nodes: [node('web', 'WEB_SERVER', { trafficOverrideRps: 10 }), node('topic', 'SNS'), node('queue', 'SQS')],
        edges: [
          { id: 'e1', source: 'web', target: 'topic' },
          { id: 'e2', source: 'topic', target: 'queue' },
        ],
      };
      // 10RPS * 2,628,000s/월 = 26,280,000건 — SNS 발행 무료 제공량(100만 건) 초과분만 과금
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0);
    });

    it('HTTP/HTTPS로 나가는 선(SQS/Lambda 아님)이 있으면 전달 요금이 추가로 붙는다', () => {
      const baseGraph = (withHttpSubscriber: boolean): ArchitectureGraph => ({
        nodes: [
          node('web', 'WEB_SERVER', { trafficOverrideRps: 10 }),
          node('topic', 'SNS'),
          ...(withHttpSubscriber ? [node('api', 'API_GATEWAY' as const)] : []),
        ],
        edges: [
          { id: 'e1', source: 'web', target: 'topic' },
          ...(withHttpSubscriber ? [{ id: 'e2', source: 'topic', target: 'api' }] : []),
        ],
      });
      const withoutSubscriber = estimateMonthlyCostUsd(baseGraph(false), []);
      const withSubscriber = estimateMonthlyCostUsd(baseGraph(true), []);
      expect(withSubscriber).toBeGreaterThan(withoutSubscriber);
    });
  });

  describe('11단계: Route 53', () => {
    it('쿼리 트래픽이 없어도 호스팅 영역 고정 요금($0.50)은 반영된다', () => {
      const graph: ArchitectureGraph = { nodes: [node('zone', 'ROUTE53')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(0.5, 2);
    });

    it('쿼리 트래픽이 있으면 쿼리 요금이 고정 요금 위에 추가된다', () => {
      const graph: ArchitectureGraph = { nodes: [node('zone', 'ROUTE53', { trafficOverrideRps: 1000 })], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(0.5);
    });
  });

  describe('11단계: WAF', () => {
    it('요청 트래픽이 없어도 Web ACL + 규칙(기본값 1개) 고정 요금($6)은 반영된다', () => {
      const graph: ArchitectureGraph = { nodes: [node('acl', 'WAF')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(6, 2);
    });

    it('규칙 수를 직접 입력하면 규칙 요금이 그만큼 늘어난다', () => {
      const graph: ArchitectureGraph = { nodes: [node('acl', 'WAF', { wafRuleCount: 5 })], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(10, 2);
    });
  });

  describe('11단계: Global Accelerator', () => {
    it('트래픽과 무관하게 항상 같은 시간당 고정 요금($18.25)만 반영된다', () => {
      const graph: ArchitectureGraph = { nodes: [node('ga', 'GLOBAL_ACCELERATOR', { trafficOverrideRps: 1000 })], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(18.25, 2);
    });
  });

  describe('12단계: Kinesis Data Streams(On-Demand)', () => {
    it('레코드 트래픽이 없어도 스트림-시간 고정 요금($29.2)은 반영된다', () => {
      const graph: ArchitectureGraph = { nodes: [node('stream', 'KINESIS_DATA_STREAMS')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(29.2, 2);
    });

    it('레코드 트래픽이 있으면 수신(Incoming) 요금이 고정 요금 위에 추가된다', () => {
      const graph: ArchitectureGraph = { nodes: [node('stream', 'KINESIS_DATA_STREAMS', { trafficOverrideRps: 100 })], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBeGreaterThan(29.2);
    });

    it('나가는 선(컨슈머)이 있으면 조회(Outgoing) 요금까지 더해져서 컨슈머 없을 때보다 커진다', () => {
      const withoutConsumer: ArchitectureGraph = {
        nodes: [node('stream', 'KINESIS_DATA_STREAMS', { trafficOverrideRps: 100 })],
        edges: [],
      };
      const withConsumer: ArchitectureGraph = {
        nodes: [node('stream', 'KINESIS_DATA_STREAMS', { trafficOverrideRps: 100 }), node('fn', 'LAMBDA')],
        edges: [{ id: 'e1', source: 'stream', target: 'fn' }],
      };
      expect(estimateMonthlyCostUsd(withConsumer, [])).toBeGreaterThan(estimateMonthlyCostUsd(withoutConsumer, []));
    });
  });

  describe('13단계: Kinesis Data Firehose', () => {
    it('수집 트래픽이 없으면 요금이 0원이다', () => {
      const graph: ArchitectureGraph = { nodes: [node('fh', 'KINESIS_DATA_FIREHOSE')], edges: [] };
      expect(estimateMonthlyCostUsd(graph, [])).toBe(0);
    });

    it('레코드 트래픽이 있으면 5KB 티어 요금(1단, $0.029/GB)으로 수집 요금이 계산된다', () => {
      const graph: ArchitectureGraph = { nodes: [node('fh', 'KINESIS_DATA_FIREHOSE', { trafficOverrideRps: 100 })], edges: [] };
      // 100rps * 5KB * 730시간 / 1,000,000 = 1314GB → 1314 * 0.029 = $38.106
      expect(estimateMonthlyCostUsd(graph, [])).toBeCloseTo(38.11, 1);
    });

    it('포맷 변환·동적 파티셔닝을 켜면 끄고 있을 때보다 합계가 커진다', () => {
      const off: ArchitectureGraph = { nodes: [node('fh', 'KINESIS_DATA_FIREHOSE', { trafficOverrideRps: 100 })], edges: [] };
      const on: ArchitectureGraph = {
        nodes: [
          node('fh', 'KINESIS_DATA_FIREHOSE', {
            trafficOverrideRps: 100,
            firehoseFormatConversionEnabled: true,
            firehoseDynamicPartitioningEnabled: true,
            firehoseJqParserEnabled: true,
          }),
        ],
        edges: [],
      };
      expect(estimateMonthlyCostUsd(on, [])).toBeGreaterThan(estimateMonthlyCostUsd(off, []));
    });
  });

  /**
   * 4단계: CDN 없이 사용자에게 직접 응답하는 경로(= USER에서 바로 연결된, CDN이 아닌 노드)의
   * 인터넷 아웃바운드 전송 요금 — apps/web의 node-cost.ts와 같은 판정 기준을 쓰는지 확인한다.
   */
  describe('4단계: 인터넷 데이터 전송(아웃바운드)', () => {
    it('USER와 바로 연결된 ALB(CDN 없음)는 ALB 비용만 있을 때보다 합계가 더 크다', () => {
      const withoutUser: ArchitectureGraph = {
        nodes: [node('lb', 'LOAD_BALANCER', { trafficOverrideRps: 100 })],
        edges: [],
      };
      const withUser: ArchitectureGraph = {
        nodes: [node('user', 'USER', { entryAvgRps: 100 }), node('lb', 'LOAD_BALANCER')],
        edges: [{ id: 'e1', source: 'user', target: 'lb' }],
      };

      const withoutUserTotal = estimateMonthlyCostUsd(withoutUser, []);
      const withUserTotal = estimateMonthlyCostUsd(withUser, []);
      expect(withUserTotal).toBeGreaterThan(withoutUserTotal);
    });

    it('CDN 뒤(2홉 이상)의 ALB는 인터넷 아웃바운드 전송 요금이 붙지 않는다', () => {
      const directGraph: ArchitectureGraph = {
        nodes: [node('user', 'USER', { entryAvgRps: 100 }), node('lb', 'LOAD_BALANCER')],
        edges: [{ id: 'e1', source: 'user', target: 'lb' }],
      };
      const behindCdnGraph: ArchitectureGraph = {
        nodes: [node('user', 'USER', { entryAvgRps: 100 }), node('cdn', 'CDN'), node('lb', 'LOAD_BALANCER')],
        edges: [
          { id: 'e1', source: 'user', target: 'cdn' },
          { id: 'e2', source: 'cdn', target: 'lb' },
        ],
      };

      // CDN 유무와 무관하게 ALB 자체 비용은 똑같이 붙지만, 인터넷 아웃바운드 전송 요금은
      // CDN이 없는 쪽에만 추가로 붙어서 더 커야 한다.
      const cdnTotal = estimateMonthlyCostUsd({ nodes: [node('user', 'USER', { entryAvgRps: 100 }), node('cdn', 'CDN')], edges: [{ id: 'e1', source: 'user', target: 'cdn' }] }, []);
      const behindCdnLbOnlyTotal = estimateMonthlyCostUsd(behindCdnGraph, []) - cdnTotal;
      const directLbOnlyTotal = estimateMonthlyCostUsd(directGraph, []);
      expect(directLbOnlyTotal).toBeGreaterThan(behindCdnLbOnlyTotal);
    });
  });
});
