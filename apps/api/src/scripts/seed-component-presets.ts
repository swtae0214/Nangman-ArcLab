import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const ESTIMATE_NOTE =
  '교육용 추정치입니다. AWS가 공식적으로 "인스턴스 1대당 초당 요청 수"를 규격화해 발표하지 않기 때문에, ' +
  '이 값은 상대적인 크기 비교(작음/중간/큼)를 위한 단순화된 값이며 실제 처리량은 애플리케이션 로직에 따라 크게 달라집니다.';

const COMPONENT_PRESETS = [
  { code: 'ec2-t3-medium', componentType: 'WEB_SERVER', displayName: 'EC2 t3.medium (2 vCPU)', serviceRateRps: 150 },
  { code: 'ec2-m5-large', componentType: 'WEB_SERVER', displayName: 'EC2 m5.large (2 vCPU)', serviceRateRps: 300 },
  { code: 'ec2-c5-xlarge', componentType: 'WEB_SERVER', displayName: 'EC2 c5.xlarge (4 vCPU)', serviceRateRps: 600 },
  // 6단계: ECS는 EC2 launch type(컨테이너를 호스팅하는 EC2 인스턴스)이라, WEB_SERVER와 완전히
  // 같은 EC2 인스턴스 타입·가격을 코드만 구분해서 그대로 재사용한다(fetch-aws-pricing.ts도 같은
  // instanceType으로 가격을 채운다).
  { code: 'ecs-ec2-t3-medium', componentType: 'ECS', displayName: 'EC2 t3.medium (2 vCPU)', serviceRateRps: 150 },
  { code: 'ecs-ec2-m5-large', componentType: 'ECS', displayName: 'EC2 m5.large (2 vCPU)', serviceRateRps: 300 },
  { code: 'ecs-ec2-c5-xlarge', componentType: 'ECS', displayName: 'EC2 c5.xlarge (4 vCPU)', serviceRateRps: 600 },
  // 8단계: Elastic Beanstalk도 ECS와 같은 이유(AWS가 내부에 EC2를 띄워서 관리)로 같은 EC2 인스턴스
  // 타입·가격을 코드만 구분해서 재사용한다.
  { code: 'eb-ec2-t3-medium', componentType: 'ELASTIC_BEANSTALK', displayName: 'EC2 t3.medium (2 vCPU)', serviceRateRps: 150 },
  { code: 'eb-ec2-m5-large', componentType: 'ELASTIC_BEANSTALK', displayName: 'EC2 m5.large (2 vCPU)', serviceRateRps: 300 },
  { code: 'eb-ec2-c5-xlarge', componentType: 'ELASTIC_BEANSTALK', displayName: 'EC2 c5.xlarge (4 vCPU)', serviceRateRps: 600 },
  { code: 'rds-primary-db-t3-medium', componentType: 'DB_PRIMARY', displayName: 'RDS db.t3.medium', serviceRateRps: 80 },
  { code: 'rds-primary-db-m5-large', componentType: 'DB_PRIMARY', displayName: 'RDS db.m5.large', serviceRateRps: 200 },
  { code: 'rds-replica-db-t3-medium', componentType: 'DB_REPLICA', displayName: 'RDS Read Replica db.t3.medium', serviceRateRps: 80 },
  { code: 'rds-replica-db-m5-large', componentType: 'DB_REPLICA', displayName: 'RDS Read Replica db.m5.large', serviceRateRps: 200 },
  { code: 'elasticache-cache-t3-micro', componentType: 'CACHE', displayName: 'ElastiCache cache.t3.micro', serviceRateRps: 5000 },
  { code: 'elasticache-cache-m5-large', componentType: 'CACHE', displayName: 'ElastiCache cache.m5.large', serviceRateRps: 20000 },
  // 1단계(A1): 비용 전용 프리셋 — serviceRateRps를 일부러 안 둔다(undefined). 프로비저닝 모드(고정
  // 인스턴스 클래스)만 다루고, Aurora Serverless v2 같은 서버리스 모드는 범위 밖("가격 준비 중")이다.
  { code: 'aurora-db-r6g-large', componentType: 'AURORA', displayName: 'Aurora db.r6g.large' },
  { code: 'aurora-db-r6g-xlarge', componentType: 'AURORA', displayName: 'Aurora db.r6g.xlarge' },
  { code: 'aurora-replica-db-r6g-large', componentType: 'AURORA_REPLICA', displayName: 'Aurora Replica db.r6g.large' },
  { code: 'aurora-replica-db-r6g-xlarge', componentType: 'AURORA_REPLICA', displayName: 'Aurora Replica db.r6g.xlarge' },
  { code: 'documentdb-db-r5-large', componentType: 'DOCUMENT_DB', displayName: 'DocumentDB db.r5.large' },
  { code: 'documentdb-db-r5-xlarge', componentType: 'DOCUMENT_DB', displayName: 'DocumentDB db.r5.xlarge' },
  { code: 'documentdb-replica-db-r5-large', componentType: 'DOCUMENT_DB_REPLICA', displayName: 'DocumentDB Replica db.r5.large' },
  { code: 'documentdb-replica-db-r5-xlarge', componentType: 'DOCUMENT_DB_REPLICA', displayName: 'DocumentDB Replica db.r5.xlarge' },
  { code: 'redshift-ra3-xlplus', componentType: 'REDSHIFT', displayName: 'Redshift ra3.xlplus' },
  { code: 'redshift-dc2-large', componentType: 'REDSHIFT', displayName: 'Redshift dc2.large' },
  { code: 'opensearch-r6g-large-search', componentType: 'OPENSEARCH', displayName: 'OpenSearch r6g.large.search' },
  { code: 'opensearch-m6g-large-search', componentType: 'OPENSEARCH', displayName: 'OpenSearch m6g.large.search' },
] as const;

const A1_EXCLUDED_ITEMS_NOTE =
  '인스턴스 시간당 요금만 반영합니다 — 스토리지, I/O, 백업, 서버리스(Serverless v2 등) 모드 요금은 포함하지 않습니다.';

async function main(): Promise<void> {
  const prisma = new PrismaClient({ adapter: new PrismaPg(process.env.DATABASE_URL ?? '') });

  for (const preset of COMPONENT_PRESETS) {
    const isA1 = 'serviceRateRps' in preset === false;
    const data = { ...preset, sourceNote: isA1 ? A1_EXCLUDED_ITEMS_NOTE : ESTIMATE_NOTE, metadata: {} };
    await prisma.componentPreset.upsert({
      where: { code: preset.code },
      update: data,
      create: data,
    });
  }

  console.log(`Seeded ${COMPONENT_PRESETS.length} component presets.`);
  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
