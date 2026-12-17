import type { ArchitectureGraph, ComponentPresetCatalogItem, ComponentType } from '@nangman/shared-types';
import {
  computeApiGatewayCost,
  computeAppRunnerCost,
  COST_RELEVANT_TYPES as COST_RELEVANT_TYPES_LIST,
  computeAlbCost,
  computeCdnCost,
  computeDirectToUserNodeIds,
  computeDynamoDbCost,
  computeFargateCost,
  computeFirehoseCost,
  computeInternetEgressCost,
  computeLambdaCost,
  computeGlobalAcceleratorCost,
  computeKinesisDataStreamsCost,
  computeNatGatewayCost,
  computeNodeRps,
  computeRoute53Cost,
  computeS3Cost,
  computeSnsCost,
  computeSqsCost,
  computeWafCost,
  countOutgoingEdges,
  countSnsHttpSubscribers,
  DEFAULT_ALB_REQUESTS_PER_CONNECTION,
  DEFAULT_API_GATEWAY_TYPE,
  DEFAULT_APP_RUNNER_MAX_CONCURRENCY,
  DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT,
  DEFAULT_DYNAMODB_CONSISTENCY,
  DEFAULT_DYNAMODB_ITEM_SIZE_KB,
  DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT,
  DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB,
  DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB,
  DEFAULT_FIREHOSE_BUFFER_SIZE_MB,
  DEFAULT_FIREHOSE_PARTITION_KEY_COUNT,
  DEFAULT_KINESIS_AVG_RECORD_SIZE_KB,
  DEFAULT_LAMBDA_ARCHITECTURE,
  DEFAULT_LAMBDA_AVG_DURATION_MS,
  DEFAULT_LAMBDA_MEMORY_MB,
  DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL,
  DEFAULT_S3_PUT_RATIO_PERCENT,
  DEFAULT_S3_STORAGE_CLASS,
  DEFAULT_SQS_QUEUE_TYPE,
  DEFAULT_SQS_REQUESTS_PER_MESSAGE,
  DEFAULT_WAF_RULE_COUNT,
  normalizeInstanceCount,
  PRESET_SELECTABLE_TYPES as PRESET_SELECTABLE_TYPES_LIST,
} from '@nangman/shared-types';

/**
 * 4단계: apps/web(node-cost.ts)과 같은 대상 타입 — CDN 없이 사용자에게 직접 응답하는 경로에만
 * 인터넷 아웃바운드 전송 요금을 더한다. 자세한 이유는 node-cost.ts의 같은 이름 상수 주석 참고.
 * 5단계: API_GATEWAY, 6단계: ECS(EC2 launch type), 7단계: APP_RUNNER, 8단계: ELASTIC_BEANSTALK
 * (ECS와 같은 이유) 기본 비용 계산이 생기면서 egress 대상에도 추가했다.
 */
const INTERNET_EGRESS_ELIGIBLE_TYPES = new Set<ComponentType>([
  'LOAD_BALANCER',
  'WEB_SERVER',
  'FARGATE',
  'LAMBDA',
  'API_GATEWAY',
  'ECS',
  'APP_RUNNER',
  'ELASTIC_BEANSTALK',
  'S3',
]);

/**
 * 2단계: 과금 대상 목록을 packages/shared-types/component-tiers.ts에서 가져온다 — 전에는 이 목록을
 * apps/web의 node-cost.ts와 따로 하드코딩해서 들고 있다가, 1단계에서 Aurora 등 A1 타입을 node-cost.ts
 * 쪽에만 추가하고 여기는 빠뜨린 적이 있다(Cost 탭엔 비용이 보이는데 시뮬레이션/What-if 추정에는
 * $0으로 빠지는 불일치 — 2단계에서 발견 후 수정). 이제 한 곳에서만 관리해서 다시 어긋나지 않는다.
 */
export const COST_RELEVANT_TYPES = new Set(COST_RELEVANT_TYPES_LIST);
const PRESET_SELECTABLE_TYPES = new Set(PRESET_SELECTABLE_TYPES_LIST);

/**
 * 그래프(현재 그래프, 과거 스냅샷, 또는 "빼고 시험해 보기"의 가상 그래프)를 기준으로 월 예상
 * 비용을 어림잡는다. 프리셋이 없거나 그 프리셋에 가격 데이터가 아직 없는 노드(WEB_SERVER 등)와,
 * 연결된 트래픽 경로가 없어 RPS를 구할 수 없는 CDN/LOAD_BALANCER는 합계에서 제외한다 —
 * apps/web의 node-cost.ts(summarizeArchitectureCost)와 같은 계산(프리셋 단가 + CDN/ALB 사용량
 * 기반 요금)을 그대로 따라야, Cost 탭 숫자와 시뮬레이션(F2)/What-if 미리보기(F3) 숫자가 어긋나지
 * 않는다. simulation.service.ts(F2)와 validation.controller.ts(F3)가 함께 쓴다.
 */
export function estimateMonthlyCostUsd(graph: ArchitectureGraph, presets: ComponentPresetCatalogItem[]): number {
  const presetsByCode = new Map(presets.map((preset) => [preset.code, preset]));
  const { rpsByNodeId } = computeNodeRps(graph);
  const userNode = graph.nodes.find((node) => node.type === 'USER');
  const avgResponseSizeKb = userNode?.data.entryAvgResponseSizeKb ?? DEFAULT_ENTRY_AVG_RESPONSE_SIZE_KB;
  // 4단계: CDN 없이 사용자에게 직접 응답하는 경로(= USER에서 바로 연결된, CDN이 아닌 노드)에만
  // 인터넷 아웃바운드 전송 요금을 더한다 — apps/web의 node-cost.ts와 같은 판정 기준을 쓴다.
  const directToUserNodeIds = computeDirectToUserNodeIds(graph.nodes, graph.edges);
  const addInternetEgressIfDirect = (node: ArchitectureGraph['nodes'][number]): number => {
    if (!INTERNET_EGRESS_ELIGIBLE_TYPES.has(node.type) || !directToUserNodeIds.has(node.id)) return 0;
    const rps = rpsByNodeId.get(node.id) ?? 0;
    return computeInternetEgressCost({ rps, avgResponseSizeKb }).monthlyCostUsd;
  };

  let total = 0;
  for (const node of graph.nodes) {
    if (!COST_RELEVANT_TYPES.has(node.type)) continue;

    if (PRESET_SELECTABLE_TYPES.has(node.type)) {
      const presetMonthlyCostUsd = node.data.presetCode ? presetsByCode.get(node.data.presetCode)?.monthlyCostUsd : undefined;
      // F4: 인스턴스 수를 지정했으면(기본값 1) 프리셋 단가에 그만큼 곱한다.
      if (presetMonthlyCostUsd !== undefined) {
        total += presetMonthlyCostUsd * normalizeInstanceCount(node.data.instanceCount);
        total += addInternetEgressIfDirect(node);
      }
      continue;
    }

    // 3단계: NAT Gateway는 들어오는 트래픽 선이 없어도(rps 없음) 시간당 고정 요금은 계속 붙기
    // 때문에, CDN/ALB처럼 rps가 없으면 건너뛰지 않고 0으로 보고 계속 더한다.
    if (node.type === 'NAT_GATEWAY') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      const avgPayloadKbPerCall = node.data.natAvgPayloadKbPerCall ?? DEFAULT_NAT_AVG_PAYLOAD_KB_PER_CALL;
      total += computeNatGatewayCost({ rps, avgPayloadKbPerCall }).monthlyCostUsd;
      continue;
    }

    // 3단계: Lambda는 NAT Gateway처럼 들어오는 트래픽 선이 없으면 0으로 보고 계속 계산한다(고정
    // 요금은 없지만, rps가 없다고 건너뛰면 "계산 안 됨"과 "트래픽이 없어서 0원"을 구분할 수 없다).
    if (node.type === 'LAMBDA') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      const memoryMb = node.data.lambdaMemoryMb ?? DEFAULT_LAMBDA_MEMORY_MB;
      const avgDurationMs = node.data.lambdaAvgDurationMs ?? DEFAULT_LAMBDA_AVG_DURATION_MS;
      const architecture = node.data.lambdaArchitecture ?? DEFAULT_LAMBDA_ARCHITECTURE;
      total += computeLambdaCost({
        rps,
        memoryMb,
        avgDurationMs,
        architecture,
        provisionedConcurrency: node.data.lambdaProvisionedConcurrency,
        ephemeralStorageMb: node.data.lambdaEphemeralStorageMb,
      }).monthlyCostUsd;
      total += addInternetEgressIfDirect(node);
      continue;
    }

    // 5단계: API Gateway도 NAT/Lambda처럼 고정 요금은 없지만 들어오는 트래픽 선이 없으면 "계산
    // 안 됨"이 아니라 실제로 0원이라, rps가 없어도 건너뛰지 않고 0으로 보고 계속 계산한다.
    if (node.type === 'API_GATEWAY') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      const apiType = node.data.apiGatewayType ?? DEFAULT_API_GATEWAY_TYPE;
      total += computeApiGatewayCost({ rps, apiType }).monthlyCostUsd;
      total += addInternetEgressIfDirect(node);
      continue;
    }

    // 7단계: App Runner는 vCPU/메모리를 아직 안 골랐으면(Fargate와 같은 "needs-input") 계산에서
    // 빼고, 골랐으면 트래픽이 없어도(최소 인스턴스는 항상 떠 있어서) 0으로 보고 계속 계산한다.
    if (node.type === 'APP_RUNNER') {
      if (node.data.appRunnerVcpu === undefined || node.data.appRunnerMemoryGb === undefined) continue;
      const rps = rpsByNodeId.get(node.id) ?? 0;
      const minInstanceCount = node.data.appRunnerMinInstanceCount ?? DEFAULT_APP_RUNNER_MIN_INSTANCE_COUNT;
      const maxConcurrency = node.data.appRunnerMaxConcurrency ?? DEFAULT_APP_RUNNER_MAX_CONCURRENCY;
      total += computeAppRunnerCost({
        rps,
        vcpu: node.data.appRunnerVcpu,
        memoryGb: node.data.appRunnerMemoryGb,
        minInstanceCount,
        maxConcurrency,
      }).monthlyCostUsd;
      total += addInternetEgressIfDirect(node);
      continue;
    }

    // 9단계: DynamoDB(On-Demand)도 NAT/Lambda/API Gateway처럼 고정 요금은 없지만, 스토리지를
    // 입력해뒀으면 트래픽이 없어도(rps 0) 스토리지 요금은 계속 붙기 때문에 rps가 없어도 건너뛰지
    // 않고 0으로 보고 계속 계산한다.
    if (node.type === 'DYNAMODB') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      total += computeDynamoDbCost({
        rps,
        itemSizeKb: node.data.dynamoDbItemSizeKb ?? DEFAULT_DYNAMODB_ITEM_SIZE_KB,
        writeRatioPercent: node.data.dynamoDbWriteRatioPercent ?? DEFAULT_DYNAMODB_WRITE_RATIO_PERCENT,
        consistency: node.data.dynamoDbConsistency ?? DEFAULT_DYNAMODB_CONSISTENCY,
        storageGb: node.data.dynamoDbStorageGb,
      }).monthlyCostUsd;
      continue;
    }

    // 10단계: S3도 DynamoDB와 같은 이유로 rps가 없어도(스토리지만 있어도) 0으로 보고 계속 계산한다.
    if (node.type === 'S3') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      total += computeS3Cost({
        rps,
        storageClass: node.data.s3StorageClass ?? DEFAULT_S3_STORAGE_CLASS,
        putRatioPercent: node.data.s3PutRatioPercent ?? DEFAULT_S3_PUT_RATIO_PERCENT,
        storageGb: node.data.s3StorageGb,
      }).monthlyCostUsd;
      total += addInternetEgressIfDirect(node);
      continue;
    }

    // 10단계: SQS는 API Gateway처럼 고정 요금이 없어서 메시지 RPS가 없으면 0으로 보고 계속 계산한다.
    if (node.type === 'SQS') {
      const messageRps = rpsByNodeId.get(node.id) ?? 0;
      total += computeSqsCost({
        messageRps,
        queueType: node.data.sqsQueueType ?? DEFAULT_SQS_QUEUE_TYPE,
        requestsPerMessage: node.data.sqsRequestsPerMessage ?? DEFAULT_SQS_REQUESTS_PER_MESSAGE,
      }).monthlyCostUsd;
      continue;
    }

    // 10단계: SNS는 구독자 프로토콜을 사용자가 입력하지 않고, 이 토픽에서 나가는 선이 가리키는
    // 노드 타입(SQS/LAMBDA는 무료, 그 외는 HTTP/HTTPS 유료)으로 자동 판단한다.
    if (node.type === 'SNS') {
      const publishRps = rpsByNodeId.get(node.id) ?? 0;
      const httpSubscriberCount = countSnsHttpSubscribers(node.id, graph.nodes, graph.edges);
      total += computeSnsCost({ publishRps, httpSubscriberCount }).monthlyCostUsd;
      continue;
    }

    // 11단계: Route 53도 호스팅 영역 월 고정 요금이 있어서 쿼리 RPS가 없어도 0으로 보고 계속 계산한다.
    if (node.type === 'ROUTE53') {
      const queryRps = rpsByNodeId.get(node.id) ?? 0;
      total += computeRoute53Cost({ queryRps }).monthlyCostUsd;
      continue;
    }

    // 11단계: WAF도 Web ACL 월 고정 요금 + 규칙 요금이 있어서 요청 RPS가 없어도 0으로 보고 계속 계산한다.
    if (node.type === 'WAF') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      const ruleCount = node.data.wafRuleCount ?? DEFAULT_WAF_RULE_COUNT;
      total += computeWafCost({ rps, ruleCount }).monthlyCostUsd;
      continue;
    }

    // 11단계: Global Accelerator는 트래픽과 무관한 순수 시간당 고정 요금만 반영한다(데이터 전송
    // 프리미엄은 범위 밖).
    if (node.type === 'GLOBAL_ACCELERATOR') {
      total += computeGlobalAcceleratorCost().monthlyCostUsd;
      continue;
    }

    // 12단계: Kinesis Data Streams(On-Demand)도 스트림-시간 월 고정 요금이 있어서 레코드 RPS가
    // 없어도 0으로 보고 계속 계산한다.
    if (node.type === 'KINESIS_DATA_STREAMS') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      const avgRecordSizeKb = node.data.kinesisAvgRecordSizeKb ?? DEFAULT_KINESIS_AVG_RECORD_SIZE_KB;
      const consumerCount = countOutgoingEdges(node.id, graph.edges);
      total += computeKinesisDataStreamsCost({ rps, avgRecordSizeKb, consumerCount }).monthlyCostUsd;
      continue;
    }

    // 13단계: Kinesis Data Firehose도 수신 데이터가 없어도(RPS=0) 티어 1단 요금은 GB=0이라
    // 어차피 0원이지만, 포맷 변환/동적 파티셔닝을 켜둔 상태라면 계산 자체는 계속 진행해야 한다.
    if (node.type === 'KINESIS_DATA_FIREHOSE') {
      const rps = rpsByNodeId.get(node.id) ?? 0;
      const avgRecordSizeKb = node.data.firehoseAvgRecordSizeKb ?? DEFAULT_FIREHOSE_AVG_RECORD_SIZE_KB;
      const formatConversionEnabled = node.data.firehoseFormatConversionEnabled ?? false;
      const dynamicPartitioningEnabled = node.data.firehoseDynamicPartitioningEnabled ?? false;
      const partitionKeyCount = node.data.firehosePartitionKeyCount ?? DEFAULT_FIREHOSE_PARTITION_KEY_COUNT;
      const bufferSizeMb = node.data.firehoseBufferSizeMb ?? DEFAULT_FIREHOSE_BUFFER_SIZE_MB;
      const jqParserEnabled = node.data.firehoseJqParserEnabled ?? false;
      total += computeFirehoseCost({
        rps,
        avgRecordSizeKb,
        formatConversionEnabled,
        dynamicPartitioningEnabled,
        partitionKeyCount,
        bufferSizeMb,
        jqParserEnabled,
      }).monthlyCostUsd;
      continue;
    }

    const rps = rpsByNodeId.get(node.id);
    if (rps === undefined) continue;

    if (node.type === 'CDN') {
      total += computeCdnCost({ rps, avgResponseSizeKb }).monthlyCostUsd;
      continue;
    }

    if (node.type === 'LOAD_BALANCER') {
      const albResult = computeAlbCost({
        rps,
        connectionReuse: node.data.albConnectionReuse ?? true,
        requestsPerConnection: node.data.albRequestsPerConnection ?? DEFAULT_ALB_REQUESTS_PER_CONNECTION,
        acceptPartialCost: node.data.albAcceptPartialCost,
      });
      if (albResult) {
        total += albResult.monthlyCostUsd;
        total += addInternetEgressIfDirect(node);
      }
    }
  }

  // 2단계: FARGATE는 RPS가 아니라 vCPU/메모리 조합 기준 과금이라 위의 rps 루프와는 별개로 더한다.
  for (const node of graph.nodes) {
    if (node.type !== 'FARGATE') continue;
    if (node.data.fargateVcpu === undefined || node.data.fargateMemoryGb === undefined) continue;
    total += addInternetEgressIfDirect(node);
    total += computeFargateCost({
      vcpu: node.data.fargateVcpu,
      memoryGb: node.data.fargateMemoryGb,
      taskCount: normalizeInstanceCount(node.data.instanceCount),
      hasPublicIp: node.data.fargatePublicIp,
      ephemeralStorageGb: node.data.fargateEphemeralStorageGb,
    }).monthlyCostUsd;
  }

  return Math.round(total * 100) / 100;
}
