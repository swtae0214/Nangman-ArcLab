import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * 2가지 시나리오만 시딩한다. "AZ 하나 다운"은 실제로는 어느 물리적 AZ에 뭐가 있는지까지
 * 모델링해야 정확하지만, 우리 그래프는 "Multi-AZ 그룹에 속해 있다"는 사실만 표현하므로
 * capacityReductionRatio(절반 상실)로 근사한다 — 완벽히 같은 의미는 아니라는 걸 밝혀둔다.
 */
const FAILURE_SCENARIOS = [
  {
    code: 'AZ_DOWN',
    displayName: '가용 영역(AZ) 하나 다운',
    description:
      'Multi-AZ 또는 Auto Scaling Group 안의 인스턴스 중 절반을 잃는다고 가정합니다 (어느 AZ에 무엇이 있는지까지는 구분하지 않는 근사치입니다).',
    defaultDurationSec: 1800,
    affectsRule: { capacityReductionRatio: 0.5, scope: ['MULTI_AZ_GROUP', 'AUTO_SCALING_GROUP', 'MULTI_REGION_GROUP'] },
  },
  {
    code: 'DB_PRIMARY_DOWN',
    displayName: 'DB Primary 장애',
    description: 'DB Primary가 완전히 사라진 것으로 가정합니다. Replica가 있다면 그쪽으로만 트래픽 경로가 계산됩니다.',
    defaultDurationSec: 600,
    affectsRule: { removeNodeTypes: ['DB_PRIMARY'] },
  },
  /**
   * 18단계: 다른 두 시나리오와 달리 "어느 노드를 차단할지"가 아키텍처마다 다르다(그래프에 IAM
   * 역할 노드가 여러 개 있을 수 있음) — 그래서 affectsRule에는 "이 시나리오는 역할 차단형이다"라는
   * 표시(blockIamRoleFully)만 두고, 실제로 어느 역할인지는 실행마다 CreateSimulationRunRequest.
   * targetNodeId로 받는다.
   */
  {
    code: 'IAM_ROLE_BLOCKED',
    displayName: 'IAM 역할 차단',
    description: '선택한 IAM 역할의 모든 권한이 장애 시간 동안 차단된다고 가정합니다. 그 역할을 쓰는 서버의 요청 중 일부가 실패합니다.',
    defaultDurationSec: 600,
    affectsRule: { blockIamRoleFully: true },
  },
] as const;

async function main(): Promise<void> {
  const prisma = new PrismaClient({ adapter: new PrismaPg(process.env.DATABASE_URL ?? '') });

  for (const scenario of FAILURE_SCENARIOS) {
    await prisma.failureScenario.upsert({
      where: { code: scenario.code },
      update: scenario,
      create: scenario,
    });
  }

  console.log(`Seeded ${FAILURE_SCENARIOS.length} failure scenarios.`);
  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
