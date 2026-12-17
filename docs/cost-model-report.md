# 비용 계산 방식 및 산정 현황 보고서

작성일: 2026-12-10 (2026-12-17 갱신 — API Gateway·ECS(EC2 launch type)·App Runner·Elastic Beanstalk·DynamoDB(On-Demand)·S3·SQS·SNS·Route 53·WAF·Global Accelerator·Kinesis Data Streams(On-Demand)·Kinesis Data Firehose 비용 계산 구현 반영)
대상: 현재 main에 반영된 비용 계산 로직 전체

---

## 1. 설계 원칙 (지금까지 지켜온 것)

1. **하한값 원칙** — 계산에 못 넣은 항목이 있으면 합계를 "최소값(lower bound)"으로 표시한다. 조용히 $0으로 보여주지 않는다.
2. **비용과 시뮬레이션(RPS) 분리** — 비용 프리셋(가격)과 트래픽 시뮬레이션 처리 능력(M/M/c의 c)은 서로 다른 데이터라 섞지 않는다.
3. **가정값은 "가정" 표시** — AWS 공식 출처가 없는 추정값(예: NAT 호출당 평균 바이트)은 화면에 "가정" 칩으로 구분한다.
4. **가격 출처 명시** — AWS 공식 가격 페이지 또는 Price List Bulk API에서 직접 확인하고, 기준일·리전을 화면에 표시한다.

---

## 2. 타입별 계산 방식

### 2.1 프리셋 기반 타입 (가장 단순한 방식)
`WEB_SERVER`, `DB_PRIMARY`, `DB_REPLICA`, `CACHE`, `AURORA`, `AURORA_REPLICA`, `DOCUMENT_DB`, `DOCUMENT_DB_REPLICA`, `REDSHIFT`, `OPENSEARCH`, `ECS`(6단계 추가), `ELASTIC_BEANSTALK`(8단계 추가)

```
월 비용 = 프리셋 단가(월) × 인스턴스 수
```

- 프리셋 단가는 AWS Price List Bulk API에서 받아온 인스턴스 시간당 요금 × 730시간으로 미리 계산돼 카탈로그에 저장돼 있다.
- Aurora/DocumentDB/Redshift/OpenSearch(1단계 A1 그룹)는 **스토리지·IOPS·백업·서버리스 모드 요금을 반영하지 않음** — 인스턴스 시간당 요금만 포함된다는 문구를 항상 같이 보여준다.
- 프리셋을 아직 안 골랐거나 그 프리셋에 가격 데이터가 없으면 계산에서 제외(= 하한값 처리).
- **ECS(6단계, 2026-12-16 추가)**: 이 캔버스에서 `ECS` 노드는 "EC2 launch type"을 뜻한다(`component-meta.ts` 주석대로, 그 밑에 실제 EC2 Auto Scaling Group이 있다고 본다) — ECS 컨트롤 플레인 자체는 AWS가 과금하지 않고, 과금은 그 노드가 곧 나타내는 EC2 인스턴스에서 일어난다. 그래서 새 가격 조사 없이 `WEB_SERVER`와 완전히 같은 EC2 인스턴스 타입·가격(코드만 `ecs-ec2-*`로 구분)을 그대로 재사용한다. Fargate launch type은 이미 별도로 사용량 기반 계산을 하는 `FARGATE` 노드가 맡고, `ECS_SERVICE`(논리적 그룹)는 여전히 과금 대상이 아니다.
- **ELASTIC_BEANSTALK(8단계, 2026-12-16 추가)**: ECS와 같은 이유 — AWS 공식 입장상 Beanstalk 자체는 무료고, 로드밸런싱 환경이면 내부에 실제 EC2 Auto Scaling Group을 만들어 관리한다(`component-meta.ts` 주석 참고). 새 가격 조사 없이 `WEB_SERVER`/`ECS`와 완전히 같은 EC2 인스턴스 타입·가격(코드만 `eb-ec2-*`로 구분)을 그대로 재사용한다.

### 2.2 ALB (LOAD_BALANCER) — 사용량 기반
```
월 비용 = (시간당 고정요금 + LCU × LCU시간당요금) × 730시간
LCU = (RPS ÷ 연결당 평균 요청 수) ÷ 25   // "신규 연결" 차원만 반영
```
- LCU는 4개 차원(신규 연결/활성 연결/처리 데이터/규칙 평가) 중 최댓값으로 매겨지는데, **신규 연결 차원만** 계산한다. 나머지 3개는 검증 안 된 가정이 필요해서 반영하지 않음 → 실제 청구액이 이 값보다 클 수 있음.
- "연결당 평균 요청 수"가 없으면 계산 자체가 안 되는데, 사용자가 `acceptPartialCost`를 켜면 LCU 없이 **고정 시간당 요금만** 반영하고 `isPartial: true`로 표시.
- 무료 제공량 로직 없음(ALB는 AWS 자체에 프리티어가 없음).

### 2.3 CDN(CloudFront) — 사용량 기반 + 프리티어 반영
```
월 요청수 = RPS × (730시간 기준 초, 2,628,000초)
월 전송량(GB) = RPS × 평균응답크기(KB) × (730시간 기준 초) ÷ 1,000,000
요청 요금 = max(0, 월 요청수 - 1천만) ÷ 10,000 × $0.012
전송 요금 = 구간별 단가 테이블 적용(첫 1,000GB는 $0/GB로 테이블에 포함돼 있음)
```
- CDN·Lambda 비용에는 각 서비스의 **상시 무료 제공량을 반영한다**(월 1TB 전송 + 1천만 요청) — 4절 결정 참고. 전송량 구간표(`CLOUDFRONT_KR_TRANSFER_TIERS`)는 AWS 가격 재확인 없이 그대로 둔다(5.2절 참고, 프리티어를 유지하기로 하면서 더 손댈 이유가 없어짐).
- 캐시 적중률은 CDN 자체 비용에는 영향 없음(캐시가 맞든 틀리든 뷰어에게는 과금됨 — 대신 origin으로 가는 트래픽을 줄여 뒷단 비용에 영향).
- 평균 응답 크기를 안 정하면 기본값 2.6KB(가정) 사용.
- rps=0이면 "트래픽 연결 없음: 처리량 0"으로 표시(프리티어라서 $0인 것과 구분).

### 2.4 Fargate — 사용량 기반(vCPU/메모리 조합)
```
월 비용 = vCPU × $0.04048 × 730시간 × 태스크수
        + 메모리(GB) × $0.004445 × 730시간 × 태스크수
        + (퍼블릭 IPv4를 켰으면) $0.005 × 730시간 × 태스크수
        + max(0, 임시 스토리지(GB) − 20) × $0.000111 × 730시간 × 태스크수
```
- vCPU/메모리를 아직 안 골랐으면 계산 제외.
- 퍼블릭 IPv4는 기본 꺼짐(off, 요금 없음) — 2026-12-15 AWS Price List Bulk API(AmazonVPC, SKU `4GQUNXTFWVSGPUZK`, "Hourly charge for In-use Public IPv4 Addresses")로 확인, 프리티어 없이 첫 번째 주소부터 바로 과금되고 유휴 상태도 동일 요율.
- 임시 스토리지(ephemeral storage)는 태스크당 기본 20GB 무료, 최대 200GB까지 설정 가능. 20GB 초과분만 GB-시간당 $0.000111 과금(2026-12-15 AWS Price List Bulk API, AmazonECS, SKU `7KPDPTDSCT4J3Z64`로 확인 — 공식 가격 페이지의 초당 요율 $0.0000000308과 교차 검증 완료).
- 무료 제공량 로직 없음(Fargate 컴퓨트 자체는 AWS 프리티어 대상이 아님, 단 임시 스토리지 20GB는 위와 같이 별도로 무료).

### 2.5 NAT Gateway — 사용량 기반(3단계)
```
월 처리량(GB) = RPS × 호출당평균바이트(KB, 가정) × (730시간 기준 초) ÷ 1,000,000
시간당 요금(월) = $0.045 × 730시간
데이터 처리 요금 = 월 처리량(GB) × $0.045
월 비용 = 시간당 요금 + 데이터 처리 요금
```
- **들어오는 RPS가 0이어도 시간당 요금은 계속 과금**(NAT는 트래픽과 무관하게 떠 있는 동안 과금되는 서비스) — "트래픽 연결 없음: 처리량 0, 시간당 요금만 반영"으로 명시.
- 호출당 평균 바이트는 CDN의 "사용자 응답 크기" 가정을 재사용하지 않고 NAT 전용 가정(기본 5KB)을 따로 둠 — NAT를 지나는 바이트는 사용자 응답이 아니라 프라이빗 서브넷 서버의 아웃바운드 호출이기 때문.
- 무료 제공량 로직 없음(NAT Gateway는 AWS 프리티어 대상이 아님 — 첫 시간/첫 바이트부터 과금).

### 2.6 Lambda — 사용량 기반(3단계, 가장 최근 추가)
```
월 호출수 = RPS × (730시간 기준 초)
월 GB-초 = 월 호출수 × (메모리MB ÷ 1024) × (평균 실행시간ms ÷ 1000)
요청 요금 = max(0, 월 호출수 - 1백만) × $0.0000002
실행시간 요금 = max(0, 월 GB-초 - 40만) × GB-초당 단가(아키텍처별)
월 비용 = 요청 요금 + 실행시간 요금
        + (Provisioned Concurrency를 켰으면) 프로비전된 동시성 요금
        + max(0, 임시 스토리지(MB) − 512) 기준 GB-초당 요금
```
- 메모리(기본 128MB, "AWS 기본값"), 평균 실행시간(기본 200ms, "가정"), 아키텍처(기본 x86_64, "가정") 3가지를 입력받는다. 메모리는 128~10,240MB 정수로 보정.
- x86_64와 arm64는 GB-초 단가가 다름(arm64가 더 쌈) — 요청 요금은 아키텍처와 무관하게 동일.
- Lambda는 요청 수만큼 자동으로 확장되는 서비스라 **인스턴스 수를 곱하지 않는다**(Fargate 태스크 수와 다른 지점).
- CDN과 같은 상시 무료 제공량(월 100만 요청 + 40만 GB-초)을 반영한다 — 4절 결정 참고. 단, **Provisioned Concurrency를 켠 함수는 AWS 정책상 이 무료 제공량 대상에서 제외된다**(요청/실행시간 둘 다 첫 건부터 과금).
- rps=0이면 "트래픽 연결 없음: 처리량 0"으로 표시(프리티어라서 $0인 것과 구분). NAT Gateway와 달리 Lambda는 고정 요금이 없어서, 트래픽이 없으면 비용은 정말로 0이다 — 단 Provisioned Concurrency를 켠 경우는 예외로, 트래픽이 없어도 프로비전해둔 동시성만큼은 계속 과금된다.
- **Provisioned Concurrency**(2026-12-15 추가): 프로비전해둔 동시성(인스턴스) 수 × 메모리(GB) × $0.0000041667(x86)/$0.0000033334(arm64) × 730시간. 켜둔 동안은 호출 여부와 무관하게 과금된다(AWS Price List Bulk API, SKU `BMKCD2ZCEYKTYYCB`/`MV7PTBS82AVCMXJJ`, us-east-1). 실제로는 프로비전 구간 중 호출된 실행 시간에 더 싼 할인 단가(SKU `ZZF88MXYPS4DGSEZ`, $0.0000097222/GB-s)가 적용되지만, 이 계산기는 그 구간 분리를 모델링하지 않고 요청/실행시간 요금 전체를 평소 온디맨드 단가로 계산한다 — 실제보다 살짝 높게 나올 수 있지만(하한값 원칙에 안전한 방향), 그만큼 더 정확한 추정이라고는 할 수 없다는 점을 안내 문구로 밝힌다.
- **임시 스토리지(ephemeral storage)**(2026-12-15 추가): 함수당 기본 512MB 무료, 512~10,240MB(1MB 단위)로 설정 가능. 512MB 초과분만 "호출 1건당 실행 시간 × 초과 스토리지(GB)"를 GB-초로 환산해 $0.0000000309/GB-s로 과금(AWS Price List Bulk API, SKU `CVY5JH8RFRXMP92N`/`CH6HMM86MH4K8KCS`, 아키텍처 무관 동일 단가. 공식 가격 페이지 예제 텍스트와 교차 검증 완료).
- 가격은 us-east-1 기준, 2026-12-10(기본 요청/실행시간)·2026-12-15(Provisioned Concurrency·임시 스토리지) AWS Price List Bulk API로 확인.
- 백로그(2.6절 범위 밖): SnapStart(활성화해도 추가 요금이 거의 없어 반영할 실익이 작음), Lambda@Edge(이 캔버스에 별도 컴포넌트 타입이 없음), API Gateway 등 앞단 서비스 비용(그 자체 기본 비용 계산이 아직 없음).

### 2.7 인터넷 데이터 전송(아웃바운드, Data Transfer Out) — 사용량 기반(4단계, 가장 최근 추가)
```
월 전송량(GB) = RPS × 평균응답크기(KB) × (730시간 기준 초) ÷ 1,000,000
과금 대상(GB) = max(0, 월 전송량 - 100)
월 비용 = 구간별 단가 테이블 적용(처음 10TB $0.09 → 다음 40TB $0.085 → 다음 100TB $0.07 → 150TB 초과 $0.05)
```
- **"CDN 없이 사용자에게 직접 응답하는 경로"에만 적용** — USER(입구) 노드에서 바로 이어지는(1홉) 노드 중 CDN이 아닌 것만 대상이다. CDN이 1홉이면 CloudFront 자체 전송 요금에 이미 포함되므로 이 요금을 또 더하지 않고, CDN 뒤(2홉 이상)의 노드도 응답이 사용자에게 직접 가지 않으므로 대상이 아니다.
- 대상 타입: `LOAD_BALANCER`(ALB), `WEB_SERVER`(EC2), `FARGATE`, `LAMBDA`, `API_GATEWAY`, `ECS`(EC2 launch type), `APP_RUNNER`, `ELASTIC_BEANSTALK`(2026-12-16 추가) — 지금 기본 비용 계산이 있는 컴퓨트 타입 중 USER와 바로 연결될 수 있는 것만 넣었다.
- 프리티어(월 100GB)는 CDN(1TB)·Lambda(100만 요청/40만 GB-초)와 달리 **EC2/RDS/S3 등 계정 전체의 인터넷 아웃바운드를 합산해서 공유하는 전역 풀**이다 — 그래서 같은 방식(`isPartial: true` + 행 바로 아래 안내문)으로 하한값 처리하되, 문구는 "프리티어(월 100GB, 계정 전체 공유) 반영됨"으로 CDN/Lambda와 구분해서 보여준다.
- 평균 응답 크기는 CDN/ALB가 쓰는 것과 같은 USER 입구 노드의 전역 가정(기본값 2.6KB)을 그대로 쓴다.
- 이미 기본 비용이 계산된 라인에만 추가 구성요소로 붙인다 — 기본 비용조차 못 구한 라인(`needs-input` 등)에는 붙이지 않는다.
- 비용 탭(apps/web/node-cost.ts)과 시뮬레이션/What-if 추정(apps/api/cost.util.ts) 양쪽에 같은 판정 기준(`computeDirectToUserNodeIds`)과 같은 공식(`computeInternetEgressCost`)으로 반영했다.
- 가격은 us-east-1 기준, 2026-12-15 AWS Price List Bulk API(`AWSDataTransfer` 서비스, SKU `HQEH3ZWJVT46JHRG`, usagetype `DataTransfer-Out-Bytes`)로 확인. 프리티어 100GB는 같은 API가 아니라 AWS EC2 가격 페이지("Data Transfer" 항목)에 별도로 안내돼 있다.

### 2.8 API Gateway — 요청 기반(5단계, 가장 최근 추가)
```
월 요청 수 = RPS × (730시간 기준 초)
월 비용 = 구간별 단가 테이블 적용(HTTP API: 처음 3억 건 $1.00/백만 → 이후 $0.90/백만,
          REST API: 처음 3.33억 건 $3.50/백만 → 다음 6.67억 건(10억까지) $2.80/백만 →
          다음 190억 건(200억까지) $2.38/백만 → 200억 건 초과 $1.51/백만)
```
- `HTTP API`/`REST API` 중 사용자가 직접 고른다(완전히 다른 가격 체계라 자동 판정 불가) — 비워두면 AWS가 새 API에 권장하는 `HTTP API`를 기본값으로 쓴다.
- NAT Gateway/Lambda와 같은 이유로 고정 요금이 없는 요청당 과금이라, 들어오는 트래픽 선이 없으면(RPS 미지정) "계산 못 함"이 아니라 실제로 $0으로 계속 계산하고(`isPartial: true` + "트래픽 연결 없음" 안내로 구분), 들어오는 선이 있으면 그 자체로 완결된 값이다.
- 무료 제공량(REST/HTTP 각각 월 100만 건)은 Lambda/CDN의 무료 제공량과 달리 **"신규 AWS 고객에게 가입 후 12개월만" 적용되는 한시적 혜택**이라 상시 적용을 가정할 수 없어 반영하지 않는다 — 계산값은 실제보다 보수적으로(약간 높게) 나올 수 있다.
- 데이터 전송(아웃바운드)은 API Gateway 전용 요율이 따로 있는 게 아니라, 공식 가격 페이지의 REST API 예시도 "$0.09/GB"를 그대로 써서 2.7절의 일반 인터넷 전송 요금(`computeInternetEgressCost`)을 그대로 재사용한다.
- 백로그(범위 밖): WebSocket API(이 캔버스에 별도 컴포넌트 타입이 없음), 캐싱, Private API(PrivateLink).
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`AmazonApiGateway` 서비스, SKU `FC2TWT2UEPTBKVBX`(HTTP API, usagetype `USE1-ApiGatewayHttpRequest`)/`KKDZ3TFSXUSMCZ3A`(REST API, usagetype `USE1-ApiGatewayRequest`))로 확인. 공식 가격 페이지(https://aws.amazon.com/api-gateway/pricing/)의 예시 계산과 교차 검증 완료.

### 2.9 App Runner — 사용량 기반(7단계, 가장 최근 추가)
```
처리 중(Active) 인스턴스 수 = RPS > 0 ? max(1, ceil(RPS / 동시성)) : 0
메모리 과금 인스턴스 수 = max(처리 중 인스턴스 수, 최소 인스턴스 수)
월 비용 = 처리 중 인스턴스 수 × vCPU × $0.064/vCPU-시간 × 730시간
        + 메모리 과금 인스턴스 수 × 메모리(GB) × $0.007/GB-시간 × 730시간
```
- Fargate처럼 vCPU/메모리를 AWS가 허용하는 고정 조합(0.25~4 vCPU, 11개 조합) 중에서 직접 고른다 — 아직 안 골랐으면 "needs-input".
- AWS 공식 과금 구조는 "요청을 실제로 처리 중인 Active 인스턴스"(vCPU+메모리)와 "최소로 켜둔 Provisioned 인스턴스"(메모리만, 트래픽 없어도 항상 붙음)로 나뉘는데, us-east-1에서는 Active/Provisioned의 GB-시간 단가가 우연히 같아서(둘 다 $0.007) "메모리는 인스턴스당 한 번만, max(Active, 최소) 개만큼만 과금"으로 단순화해도 AWS 공식 예제 계산과 정확히 일치한다(2026-12-16 Playwright로 직접 확인: 1vCPU/2GB, 트래픽 0 → 월 $10.22 = 2GB × $0.007 × 730시간, AWS 공식 예제와 같은 계산식).
- "인스턴스당 최대 동시 요청 수"(동시성)는 AWS 콘솔이 새 서비스에 기본 적용하는 값(80)을 기본값으로 쓰되, 성우 결정(2026-12-16)에 따라 사용자가 직접 바꿀 수 있다.
- NAT Gateway처럼 트래픽이 없어도(RPS 0) 최소 인스턴스의 메모리 요금은 계속 붙어서 실제로 $0이 아니다 — "계산 안 됨"이 아니라 그 자체로 완결된 값이라 isPartial은 켜지지 않는다.
- 백로그(범위 밖): 빌드 시간(분당 $0.005), 자동 배포 월 $1/파이프라인 고정 요금 — 배포 파이프라인 비용이라 이 캔버스(아키텍처 설계/트래픽 비용)의 범위 밖으로 본다.
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`AWSAppRunner` 서비스, SKU `8FZ3ANRH34DG5WJ2`(vCPU, usagetype `USE1-AppRunner-vCPU-hours`)/`DH9DXBVSTZFG449B`(Active GB, usagetype `USE1-AppRunner-GB-hours`)/`YYWUT3AQDJMRWWGA`(Provisioned GB, usagetype `USE1-AppRunner-Provisioned-GB-hours`))로 확인. 공식 가격 페이지(https://aws.amazon.com/apprunner/pricing/)의 예시 계산과 교차 검증 완료(페이지 자체의 세 번째 예시(고트래픽 시나리오)는 소계와 합계가 서로 안 맞는 오류가 있었는데, 공식 수식을 그대로 따라 계산한 값은 일치해서 수식 쪽을 신뢰했다).

### 2.10 DynamoDB — On-Demand 모드, 사용량 기반(9단계, 가장 최근 추가)
```
쓰기 RPS = RPS × 쓰기 비율(%)            읽기 RPS = RPS × (1 − 쓰기 비율(%))
WRU/요청 = ceil(아이템 크기(KB) / 1KB)
RRU/요청 = ceil(아이템 크기(KB) / 4KB) × (강한 일관성이면 1, 최종 일관성이면 0.5)
월 비용 = 쓰기 RPS × 730시간 × 3600 × WRU/요청 ÷ 1,000,000 × $0.625
        + 읽기 RPS × 730시간 × 3600 × RRU/요청 ÷ 1,000,000 × $0.125
        + max(0, 저장 데이터량(GB) − 25) × $0.25/GB-월
```
- **On-Demand 모드만 구현**(성우 결정, 2026-12-16) — Provisioned(WCU/RCU 예약 + 오토스케일링)은 이 캔버스에 없는 새로운 입력 개념이 필요해서 범위 밖, 6절 백로그로 남겼다.
- 아이템 크기(KB)·쓰기 비율(%)·읽기 일관성(최종/강한)은 App Runner의 동시성 필드와 같은 패턴 — 기본값(1KB·20%·최종 일관성)을 제공하되 노드 인스펙터에서 직접 바꿀 수 있다.
- 저장 데이터량(GB)은 하한값 원칙에 따라 비워두면 스토리지 요금을 0으로 본다(AWS 기본값이 아니라 "입력 안 함" 취급) — API Gateway/ECS처럼 비워도 자동으로 그럴듯한 기본값을 추정하지 않는다. 25GB까지는 AWS 상시 무료 제공량이라 그 이하는 입력해도 $0이다.
- 트래픽이 없어도(RPS 0) 스토리지를 입력해뒀으면 그만큼은 계속 과금된다(NAT Gateway와 같은 패턴) — 스토리지도 안 정하고 트래픽도 없을 때만 `isPartial`로 "트래픽 연결 없음" 표시.
- 트랜잭션 읽기/쓰기(단가 2배)·백업·PITR(Point-in-Time Recovery)·Streams·Global Tables 요금은 범위 밖(백로그) — 이 캔버스에 트랜잭션 여부를 구분할 입력이 없고, 나머지는 부가 기능이라 아키텍처 설계/트래픽 비용이라는 범위 밖으로 본다.
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`AmazonDynamoDB` 서비스, SKU `FGXVD96DKJMUASY3`(Write Request Units, usagetype `WriteRequestUnits`, $0.625/백만)/`4W4ZMC46EHE8XTTZ`(Read Request Units, usagetype `ReadRequestUnits`, $0.125/백만)/`F3E2EDSYC6ZNW7XP`(TimedStorage-ByteHrs, 첫 25GB-월 무료 이후 $0.25/GB-월))로 확인. 공식 가격 페이지(https://aws.amazon.com/dynamodb/pricing/on-demand/)의 "On-Demand 간단 예시"(3.55M 쓰기 → $2.22, 3.55M 읽기 → $0.44)와 교차 검증 완료 — 아이템 크기 1KB·강한 일관성 읽기로 계산하면 정확히 같은 숫자가 나온다.

### 2.11 S3 — Standard/Standard-IA/Glacier 3개 클래스, 사용량 기반(10단계, 가장 최근 추가)
```
PUT RPS = RPS × PUT 비율(%)            GET RPS = RPS × (1 − PUT 비율(%))
요청 비용 = PUT 월 건수 × 클래스별 PUT 단가 + GET 월 건수 × 클래스별 GET 단가
스토리지 비용 = Standard면 누진 구간(50TB/500TB 경계) 적용, Standard-IA·Glacier는 GB당 정액
월 비용 = 요청 비용 + 스토리지 비용
```
- **스토리지 클래스는 Standard/Standard-IA/Glacier(클래식) 3개만 지원**(성우 결정, 2026-12-16) — One Zone-IA, Glacier Instant Retrieval/Deep Archive, Intelligent-Tiering은 범위 밖.
- **Glacier의 검색(Retrieval) 요금과 최소 90일 저장 보장 조기 삭제 수수료는 범위 밖**(성우 결정, 2026-12-16, 6절 백로그) — Expedited/Standard/Bulk 속도별로 GB당 단가가 또 갈려서 복잡도가 크다는 이유로, 저장료+요청료만 우선 반영하고 검색 요금은 나중에 추가하기로 했다.
- PUT/COPY/POST/LIST 비율(%)은 DynamoDB 쓰기 비율과 같은 패턴 — 기본값 10%(정적 자산 호스팅처럼 GET 위주 워크로드 가정)를 제공하되 직접 바꿀 수 있다. 저장 데이터량(GB)은 DynamoDB와 같은 하한값 원칙(비워두면 $0).
- S3는 CDN 없이 USER와 바로 연결해 정적 자산을 서빙하는 구성이 흔해서, `INTERNET_EGRESS_ELIGIBLE_TYPES`(2.7절)에도 추가했다 — DynamoDB/SQS/SNS는 데이터 저장소·메시징 백엔드 성격이라 추가하지 않았다.
- S3 Price List에는 상시 무료 제공량이 없다(신규 가입 12개월 한정 프리티어만 있고, 이 프로젝트의 기존 정책상(3절 "프리셋 기반 타입" 참고) 그런 한시적 혜택은 반영하지 않는다).
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`AmazonS3` 서비스): Standard 저장료(SKU `WP9ANXZGBYYSGJEA`) 첫 50TB(0~51,200GB) $0.023/GB, 다음 450TB(51,200~512,000GB) $0.022/GB, 500TB 초과 $0.021/GB. Standard 요청료: PUT/COPY/POST/LIST(SKU `E9YHNFENF4XQBZR6`) 1,000건당 $0.005, GET·기타(SKU `ZWQ6Q48CRJXX4FXE`) 10,000건당 $0.004. Standard-IA 저장료(SKU `379GYJUQ5WFBUYGM`) 전구간 $0.0125/GB, 요청료: PUT 계열(SKU `FNYHUPR3T466JJYM`) 1,000건당 $0.01, GET·기타(SKU `GWU4HUHFNSRYMYNK`) 10,000건당 $0.01. Glacier(클래식) 저장료(SKU `ZGASJWMFVH7NM8RK`) 전구간 $0.0036/GB, 요청료: PUT(SKU `ETMMA5922DBD756V`) 1,000건당 $0.03, GET·기타(SKU `MCSM8FJDHGJSZXJQ`) 10,000건당 $0.004.

### 2.12 SQS — 요청 기반(10단계, 가장 최근 추가)
```
월 요청 수 = 메시지 RPS × 메시지당 요청 수 × 730시간 × 3600
월 비용 = max(0, 월 요청 수 − 100만) ÷ 1,000,000 × (표준 $0.40 또는 FIFO $0.50)
```
- **메시지당 요청 수는 기본값 3건**(Send+Receive+Delete, 성우 결정, 2026-12-16) — 폴링 방식/배치 설정에 따라 실제 값이 갈리기 때문에 App Runner의 동시성 필드와 같은 패턴으로 직접 바꿀 수 있게 했다.
- 큐 종류(Standard/FIFO)는 사용자가 직접 고른다 — 기본값은 AWS가 새 큐에 권장하는 Standard.
- **무료 제공량(월 100만 건)은 상시(12개월 한정이 아닌) 혜택**이라 Lambda/CDN과 같은 정책으로 반영한다.
- 긴 폴링 요금 차이·FIFO 하이 처리량 모드·데이터 전송 요금은 범위 밖.
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`AWSQueueService` 서비스, SKU `8RN6B8U4MERHRXP3`(표준, 100만 건당 $0.40)/`624ZQ7K46KHFAD9Y`(FIFO, 100만 건당 $0.50)/`MNCJEPJRCSC9RFY2`(무료 제공량, 월 100만 건)).

### 2.13 SNS — 발행 + 구독자별 전달, 사용량 기반(10단계, 가장 최근 추가)
```
발행 비용 = max(0, 월 발행 건수 − 100만) ÷ 1,000,000 × $0.50
HTTP/HTTPS 전달 비용 = max(0, 월 발행 건수 × HTTP 구독자 수 − 10만) ÷ 1,000,000 × $0.60
월 비용 = 발행 비용 + HTTP/HTTPS 전달 비용
```
- **구독자 프로토콜은 사용자가 직접 입력하지 않고, 이 토픽에서 나가는 선이 가리키는 노드 타입을 보고 자동 판단한다**(성우 결정, 2026-12-16, "연결된 선 구조로 자동 판단") — SQS/LAMBDA로 가는 선은 무료, 그 외(API Gateway 등)로 가는 선은 전부 HTTP/HTTPS 유료로 센다. 이메일/SMS/모바일 푸시는 이 캔버스에 해당 컴포넌트 타입이 없어서 범위 밖.
- 새 필드 없이 `traffic-rps.ts`의 `countSnsHttpSubscribers`(엣지만 보고 판단하는 `computeDirectToUserNodeIds`와 같은 패턴)로 구현했다.
- 발행 무료 제공량(월 100만 건)·HTTP 전달 무료 제공량(월 10만 건) 둘 다 상시 혜택이라 반영한다.
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`AmazonSNS` 서비스, SKU `QDX8G2WMY9NPXXPG`(발행, 월 100만 건 무료 이후 100만 건당 $0.50)/`5N4XS8YGXD4JGDTN`(HTTP/HTTPS 전달, 월 10만 건 무료 이후 10만 건당 $0.06=100만 건당 $0.60)/`RN6V7ZMAAKU36Y77`(SQS 전달, 요금 없음)/`CT2KS3UK2VVZNU7J`(Lambda 전달, 요금 없음)).

### 2.14 Route 53 — 호스팅 영역 1개 고정 + 표준 쿼리, 사용량 기반(11단계, 가장 최근 추가)
```
월 쿼리 수 = 쿼리 RPS × 730시간 × 3600
쿼리 비용 = min(월 쿼리 수, 10억) ÷ 1,000,000 × $0.40 + max(0, 월 쿼리 수 − 10억) ÷ 1,000,000 × $0.20
월 비용 = 호스팅 영역 고정 요금($0.50) + 쿼리 비용
```
- **노드 1개 = 호스팅 영역 1개로 고정**(성우 결정, 2026-12-16) — 이 캔버스는 보통 도메인을 하나만 그리므로 영역 개수를 직접 입력하는 필드는 두지 않았다. 호스팅 영역이 여러 개인 경우를 위한 "영역 개수 직접 입력" 필드는 TODO(6절 백로그).
- **표준 쿼리 요금만 반영**(성우 결정, 2026-12-16) — 지연 시간 기반(Latency-based)/지리적(Geo)/가중치(Weighted) 라우팅 정책 쿼리는 단가가 다른데, 이번엔 표준 쿼리 단가만 쓴다. 라우팅 정책을 직접 고르는 필드는 TODO(6절 백로그).
- 상태 확인(Health Check) 요금은 범위 밖.
- 트래픽이 없어도(쿼리 RPS 0) 호스팅 영역 고정 요금은 계속 붙으므로, NAT Gateway와 같은 방식으로 0으로 보고 계속 계산하며 isPartial로 표시한다.
- 가격은 **aws-other 리전**(Route 53 호스팅 영역/쿼리 요금은 리전이 없는 전역 상품이라 us-east-1이 아니라 aws-other 파일에 있다) 기준, 2026-12-16 AWS Price List Bulk API(`AmazonRoute53` 서비스): 호스팅 영역(SKU `KVPGEJE88UW8S779`) 첫 25개까지 영역당 월 $0.50, 그 이상은 영역당 월 $0.10. 표준 쿼리(SKU `JHRA6QBEDT9FZVT5`) 월 10억 건까지 100만 건당 $0.40, 그 이상은 100만 건당 $0.20. 무료 제공량 없음.

### 2.15 WAF — Web ACL + 규칙 수 직접 입력 + 요청 처리, 사용량 기반(11단계, 가장 최근 추가)
```
월 요청 수 = 요청 RPS × 730시간 × 3600
월 비용 = Web ACL 고정 요금($5) + 규칙 수 × $1 + 월 요청 수 ÷ 1,000,000 × $0.60
```
- **규칙 수는 사용자가 직접 입력하는 필드**(기본값 1개 제공, 성우 결정, 2026-12-16) — DynamoDB 아이템 크기/App Runner 동시성과 같은 패턴. 커스텀 규칙과 관리형 규칙 그룹을 합친 "과금 대상 규칙 수"로 본다(관리형 규칙 그룹도 각각 규칙 1개로 과금된다).
- Bot Control·계정 사기 방지(Fraud Control)·CAPTCHA/Challenge 추가 요금은 범위 밖.
- 트래픽이 없어도(요청 RPS 0) Web ACL·규칙 고정 요금은 계속 붙으므로, NAT Gateway와 같은 방식으로 0으로 보고 계속 계산하며 isPartial로 표시한다.
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`awswaf` 서비스, 현재 WAFv2 API 기준): Web ACL(SKU `KF2QAJUBXF7XNYSM`) 월 $5.00, 규칙(SKU `JGH3VFMTQFNJUV5W`) 규칙당 월 $1.00, 요청 처리(SKU `3T4KMURJGZDP3439`) 100만 건당 $0.60. 무료 제공량 없음.

### 2.16 Global Accelerator — 시간당 고정 요금만, 트래픽과 무관(11단계, 가장 최근 추가)
```
월 비용 = $0.025 × 730시간 = $18.25 (항상 고정)
```
- **데이터 전송 프리미엄(리전 쌍별 GB당 요금)은 범위 밖**(성우 결정, 2026-12-16) — 이 프로젝트는 "단일 리전" 단순화 전제라 리전 쌍(출발지→도착지) 개념 자체를 모델링하지 않는다. 고정 요금만 반영하고, 제외 사실을 excludedItemsNote로 항상 표시한다.
- 트래픽(RPS)과 완전히 무관하다 — 연결이 없어도, 있어도 항상 같은 금액이다.
- 가격은 **aws-other 리전**(전역 상품) 기준, 2026-12-16 AWS Price List Bulk API(`AWSGlobalAccelerator` 서비스, SKU `CCPK7CE8AERPKWBM`) 시간당 $0.025. 데이터 전송 프리미엄은 리전 쌍마다 수십~수백 개의 별도 SKU(예: `NA-EU-OUT-Bytes-Internet`)로 나뉘어 있어 이번 범위에서 제외했다.

### 2.17 Kinesis Data Streams — On-Demand 모드만, 사용량 기반(12단계, 가장 최근 추가)
```
월 수신(Incoming) GB = RPS × 레코드 평균 크기(KB) × 730시간 × 3600 ÷ 1,000,000
월 조회(Outgoing) GB = 월 수신 GB × 컨슈머 수
월 비용 = 스트림-시간 고정 요금($0.04×730=$29.2) + 월 수신 GB × $0.08 + 월 조회 GB × $0.04
```
- **Provisioned 모드(샤드 수 직접 관리)는 범위 밖, On-Demand만 구현**(성우 결정, 2026-12-16) — API Gateway/DynamoDB On-Demand와 같은 패턴으로 샤드 개념 없이 RPS만으로 계산한다.
- 레코드 평균 크기(KB)는 NAT Gateway의 호출당 평균 바이트와 같은 패턴 — 기본값 5KB(가정)를 제공하되 직접 바꿀 수 있다.
- **컨슈머 수(조회 트래픽)는 사용자가 직접 입력하지 않고, 이 스트림에서 나가는 선(엣지)의 개수를 세어 자동 판단한다**(SNS의 `countSnsHttpSubscribers`와 같은 패턴, 새 필드 없음) — 각 컨슈머가 전체 데이터를 한 번씩 읽는다고 가정한다. `traffic-rps.ts`의 `countOutgoingEdges`로 구현했다(타입 필터 없이 나가는 선 전부를 센다는 점만 SNS와 다르다).
- 기본 보관 기간(24시간)은 무료라 요금 자체가 없다. **확장 보관(1~7일, GB-월당 $0.10)·장기 보관(7일 초과, GB-월당 $0.023)·Enhanced Fan-Out 전용 처리량·Advantage/신규 Channel(S3·S3 Tables 목적지) 요금은 범위 밖**(성우 결정, 2026-12-16) — 선택적 고급 기능이라 우선순위에서 제외했다.
- 트래픽이 없어도(레코드 RPS 0) 스트림-시간 고정 요금은 계속 붙으므로, NAT Gateway와 같은 방식으로 0으로 보고 계속 계산하며 isPartial로 표시한다.
- 가격은 us-east-1 기준, 2026-12-16 AWS Price List Bulk API(`AmazonKinesis` 서비스): 스트림-시간(SKU `S69RFKAH58MYJ6TF`) 시간당 $0.04. 수신(SKU `826E7FJQWVKN3CBH`) GB당 $0.08. 조회(SKU `PNHYMNK9TM59MTU8`, GetRecords 컨슈머 기준) GB당 $0.04. 무료 제공량 없음.

### 2.18 Kinesis Data Firehose — 수집 티어 요금 + 포맷 변환/동적 파티셔닝(선택), 사용량 기반(13단계, 가장 최근 추가)
```
월 수집 GB = RPS × 레코드 평균 크기(KB) × 730시간 × 3600 ÷ 1,000,000
수집 요금 = 3단 티어(첫 500,000GB $0.029/GB, 다음 1,536,000GB $0.025/GB, 초과분 $0.020/GB)
포맷 변환 요금(선택) = 월 수집 GB × $0.018
동적 파티셔닝(선택) = 월 수집 GB × $0.02
                    + (월 수집 MB ÷ 버퍼 크기(MB) × 파티션 키 개수) ÷ 1,000 × $0.005
                    + (JQ 파서 사용 시) $0.07 × 730시간
월 비용 = 수집 요금 + 포맷 변환 요금(켜져 있으면) + 동적 파티셔닝 3항목 합(켜져 있으면)
```
- **소스가 Direct PUT이든 Kinesis Data Streams든 요율이 완전히 같아서, 소스 종류를 캔버스에서 판별하는 로직을 두지 않는다**(성우와 합의, 2026-12-17) — "어떤 노드를 Firehose에 연결할지"는 그리는 사람의 설계 선택일 뿐, 비용 계산 로직에는 영향이 없다.
- 수집 요금은 **5KB 단위로 반올림하는 표준 티어 요금을 그대로 구현**한다(성우 결정, 2026-12-17) — AWS Price List Bulk API에 "반올림 없는 플랫 요금"(no-rounding, $0.08/GB) 옵션도 존재하지만 공식 가격 페이지가 설명하는 기본 모델이 아니라서 채택하지 않았다. 이 프로젝트가 다루는 트래픽 규모에서는 사실상 항상 1단 요금($0.029/GB)만 적용되지만, 정확성을 위해 3단 티어 계산을 그대로 구현했다.
- 레코드 평균 크기(KB)는 Kinesis Data Streams와 같은 패턴 — 기본값 5KB(가정)를 제공하되 직접 바꿀 수 있다.
- **포맷 변환·동적 파티셔닝은 둘 다 기본 꺼짐인 선택 기능**(성우 결정, 2026-12-17: "S3에 쌓은 데이터를 분석할 계획이 있으면 보통 둘 다 켠다"는 설명과 함께 둘 다 반영하기로 함).
- 동적 파티셔닝의 "S3 객체 수" 요금을 계산하려면 "파티션 키 개수"와 "버퍼 크기(MB)" 가정이 필요해서, 새 입력 필드 2개(기본값 각각 1개/128MB)를 추가했다(성우 결정, 2026-12-17) — 객체 수 = (월 수집 MB ÷ 버퍼 크기) × 파티션 키 개수.
- JQ 파서 요금은 "JQ 파서 사용" 토글을 켜면 한 달 내내(730시간) 켜져 있다고 가정해 계산한다(성우 결정, 2026-12-17) — 동적 파티셔닝이 꺼져 있으면 이 토글 자체가 의미 없어 숨긴다.
- 트래픽이 없어도(레코드 RPS 0) 고정 요금이 없어서 요금 자체가 0원이지만, Kinesis Data Streams와 일관되게 "needs-input"으로 막지 않고 항상 계산하며 isPartial로 표시한다.
- 가격은 us-east-1 기준, 2026-12-17 AWS Price List Bulk API(`AmazonKinesisFirehose` 서비스): 수집(SKU `B674W3KVY282C9AV`, usagetype `USE1-BilledBytes`, group "Batch Processing") 3단 티어 $0.029/$0.025/$0.020 per GB. 포맷 변환(SKU `MHBWEUY8DCMVQ66Y`) GB당 $0.018. 동적 파티셔닝 처리(SKU `WBB3WSH3G5E5NK3F`) GB당 $0.02, S3 객체(SKU `672ZXFMAWFMXFU89`) 1,000개당 $0.005, JQ 파서(SKU `7EYXASUNJEVDHMAB`) 시간당 $0.07. 무료 제공량 없음.

---

## 3. 계산에 아예 들어가지 않는 것 (3가지 성격이 다름)

| 성격 | 예시 | 처리 방식 |
|---|---|---|
| **AWS가 이 타입 자체에 요금을 안 매김** (`costFree`) | USER, VPC, Subnet, IAM, TEXT_BOX, Auto Scaling Group 등 | 비용 탭 "계산 대상" 분모에서 제외(합계·분모 모두 안 건드림) |
| **지원 목록에 아직 없는 타입** (`not-supported`) | EventBridge 등 (COST_RELEVANT_TYPES 밖, Lambda는 2.6절, DynamoDB는 2.10절, S3/SQS/SNS는 2.11~2.13절, Route 53/WAF/Global Accelerator는 2.14~2.16절, Kinesis Data Streams는 2.17절, Kinesis Data Firehose는 2.18절 추가로 제외됨) | 하한값 처리, "아직 지원하지 않아요" 표시 |
| **지원은 하지만 입력이 부족해서 못 구함** (`needs-preset`/`needs-input`) | 프리셋 안 고름, Fargate vCPU 안 고름, ALB 연결당 요청수 없음 | 하한값 처리, 이유별 안내 문구 |

---

## 4. 프리티어(무료 제공량) 현황 — 결정 완료(2026-12-11)

### 지금 코드 상태
- **CDN·Lambda 둘 다 구현돼 있음**: CDN은 월 1TB 전송 + 1천만 요청, Lambda는 월 100만 요청 + 40만 GB-초까지 $0, 넘는 만큼만 과금.
- ALB/Fargate/NAT Gateway: 프리티어 로직 없음(해당 서비스 자체에 AWS 프리티어가 없어서 처음부터 안 넣음).
- 프리셋 기반 타입(EC2/RDS 등): 프리티어 로직 없음(있어도 12개월 한정 체험판 성격이라 애초에 반영 대상이 아니었음).

### 알게 된 사실
- Lambda도 CDN과 같은 성격의 **상시 무료 제공량**(월 100만 요청 + 40만 GB-초, 기간 제한 없음)을 가지고 있음 — 계정이 오래됐든 새 계정이든 매달 동일하게 리셋됨.
- 둘 다 "초과분만 과금"되는 방식(0부터 과금되는 게 아니라, 문턱값을 넘는 양만큼만).

### 결정 내용
처음엔 "무료 제공량은 계정 단위라 다이어그램(=아키텍처 하나) 단위로 반영하면 부정확하다(엔터프라이즈가 계정을 여러 개/여러 서비스로 공유하는 상황을 가정)"는 이유로 CDN의 기존 반영분도 제거하고 Lambda도 처음부터 미반영으로 구현하자는 쪽으로 논의가 시작됐었음.

그런데 이 프로젝트가 **엔터프라이즈가 아니라 개인/학생 학습용**이라는 점을 다시 짚으면서, 오히려 "계정 하나 = 이 다이어그램 하나"에 더 가까운 상황이라 프리티어를 반영하는 쪽이 더 정확한 추정일 수 있다는 반론이 나와 최종적으로 **프리티어를 반영하는 쪽으로 결정**했음. 다만:
- 같은 계정으로 이 다이어그램 밖의 다른 용도도 쓰고 있다면 과대 혜택이 될 수 있음.
- 의미 있는 트래픽 규모에서는 프리티어가 금방 소진돼 반영 여부의 실질적 영향이 작음(예: 1 RPS만 돼도 Lambda 월 100만 건 요청 한도를 몇 시간 안에 넘김).

**→ 위 전제가 깨지는 상황(계정을 공유해서 쓰는 경우 등)을 위해, 프리티어가 적용된 비용 행은 `isPartial: true`로 표시해 전체 합계의 "하한값" 배지가 켜지게 하고, 해당 행 바로 아래에 "계정별로 이미 다른 용도로 쓴 프리티어가 있으면 실제 청구액은 더 클 수 있어요" 안내문을 붙였다.** 안내문은 전체를 요약하는 공용 섹션이 아니라, 영향을 받는 그 비용 행 바로 밑에 둔다(Fargate/NAT의 `excludedItemsNote` 패턴과 동일).

---

## 5. 구현 중 발견한 기술적 이슈 — 해결됨(2026-12-11)

### 5.1 "한 달 길이" 상수가 통일돼 있지 않았음 → 730시간으로 통일
- `SECONDS_PER_MONTH`(CDN 요청수/전송량, 전체 트래픽 패널, Lambda에서 사용)가 원래 30일 기준(720시간)이었던 걸, `FARGATE_HOURS_PER_MONTH`/`NAT_GATEWAY_HOURS_PER_MONTH`와 같은 **730시간**(AWS가 공식적으로 쓰는 월평균 시간, 365일/12개월)으로 통일했음.
- `SECONDS_PER_MONTH = 730 * 60 * 60`(2,628,000초)로 변경 — RPS로 추정하는 모든 월간 수치가 전보다 약 +1.39% 커짐.

### 5.2 CDN 전송량 "무료 1TB"가 가격 구간표 자체에 섞여 있음 → 그대로 두기로 결정, 이슈 아님
`CLOUDFRONT_KR_TRANSFER_TIERS`의 첫 번째 구간이 `{ upToGb: 1_000, usdPerGb: 0 }`로, 무료 제공량이 별도 차감 로직이 아니라 가격 구간표 1번 칸으로 들어가 있던 구조. 당초엔 "프리티어를 제거하면 전송량 쪽은 0GB부터의 실제 단가가 비어버려서 AWS 가격을 다시 확인해야 한다"는 우려였는데, 4절에서 **프리티어를 유지**하기로 결정하면서 이 우려 자체가 없어졌음 — 구간표는 수정 없이 그대로 둠.

### 5.3 API 저장 검증(`NodeDataDto`)이 여러 필드를 whitelist에 등록하지 않아 저장 자체가 실패하고 있었음 → 해결됨(2026-12-16)
DynamoDB 인스펙터로 아이템 크기 등을 바꿔 저장하려 하니 "저장 실패"가 떴다. 원인은 `apps/api/src/main.ts`의 전역 `ValidationPipe`가 `whitelist: true, forbidNonWhitelisted: true`로 엄격하게 설정돼 있는데, `apps/api/src/modules/architecture/dto/graph.dto.ts`의 `NodeDataDto`에 이번에 추가하는 `dynamoDb*` 필드뿐 아니라 **이미 구현 완료된 기능들의 필드도 등록이 안 돼 있었다**: `apiGatewayType`(2.8절, 5단계), `appRunnerVcpu`/`appRunnerMemoryGb`/`appRunnerMaxConcurrency`(2.9절, 7단계), `blockedTargetIds`(15단계 IAM 차단 대상). 즉 사용자가 이 값들을 실제로 지정해서 저장하면 전부 400 에러로 막혀 있었다 — 이전 세션들의 Playwright 검증이 우연히 이 필드들을 실제로 저장하는 경로(예: App Runner에서 vCPU/메모리를 직접 선택해 저장)를 안 거쳐서 지금까지 못 잡혔다. 9단계에서 누락된 필드를 전부 `NodeDataDto`에 추가해서 해결했다.

---

## 6. 백로그 (의도적으로 미착수, 합의된 항목)

1. (미래 기능, 지금은 해당 없음) 그룹/서브넷 박스(VPC/Subnet/AZ 등) 자체를 엣지의 출발점·도착점으로 연결하는 기능 — 2026-12-15 확인: `GroupNode.tsx`/`LogicalGroupNode.tsx`는 React Flow `Handle`이 없어서 지금 UI에서는 그룹 박스 자체에 선을 연결하는 게 애초에 불가능하다(리프 노드끼리 연결은 정상 동작하고, `computeNodeRps`도 `parentId`와 무관하게 리프 단위로 이미 잘 전파됨 — 지금 당장 고칠 버그 없음). 나중에 그룹 박스에 연결 핸들을 추가하는 기능을 만들게 되면, 그때 "그룹에 연결하면 그 안의 멤버 전체에 어떻게 트래픽을 전파할지"를 함께 설계해야 한다.
2. Lambda 고급 기능(2.6절) 중 SnapStart·Lambda@Edge 비용(사유는 2.6절 백로그 참고). ~~API Gateway 등 앞단 서비스 비용~~ — 2026-12-16 구현 완료(2.8절 참고).
   - ~~Lambda Provisioned Concurrency·512MB 초과 임시 스토리지~~ — 2026-12-15 구현 완료(2.6절 참고).
   - ~~Fargate 퍼블릭 IPv4/임시 스토리지 초과분~~ — 2026-12-15 구현 완료(2.4절 참고). vCPU/메모리와 같은 공식으로 반영됨.
   - ~~AZ 간 전송 요금~~ — 2026-12-15 AWS Price List Bulk API(`AWSDataTransfer`, us-east-1)로 확인: 일반적인 EC2↔EC2/ELB AZ 간 전송은 현재 **$0.00/GB(무료)**라서 반영할 요금 자체가 없음(SKU `ZAABTWMCFZUXNRMA`/`22AJRQH2RDJKRGKF`, "regional data transfer - in/out/between EC2 Azs or using elastic IPs or ELB"). 예외로 **VPC 피어링(VPC Peering)**을 통해 AZ를 넘는 트래픽만 $0.01/GB(양방향)로 과금되는데, 이 캔버스엔 VPC 피어링 컴포넌트 자체가 아직 없어서(2026-12-15 확인, `COMPONENT_TYPES`에 없음) 지금은 해당 없음. → **나중에 AWS 컴포넌트를 더 추가할 때 VPC 피어링도 추가하게 되면, 그때 이 $0.01/GB 요금을 같이 넣는다.**
3. ~~컴퓨트 AZ 분산을 실제 배치로 판정하는 규칙 부재~~ — 2026-12-16 구현 완료. ASG-001/FARGATE-001(기존 규칙)은 "이중화 그룹의 유효 개수가 2 이상인가"만 보고 물리적 위치는 안 봐서, `ASG-002`/`FARGATE-002`를 새로 추가해 "그 멤버들이 실제로 서로 다른 Availability Zone 박스에 배치돼 있는가"를 별도로 판정한다. AZ 박스를 안 그렸거나 멤버가 전부 같은 AZ 박스 안에 있으면 WARNING으로 표시(의도적 단일 AZ도 동일하게 경고 — 판단은 사용자에게 맡김). App Runner는 서비스당 박스 하나로만 표현되는 완전관리형 구조라 애초에 "박스를 여러 AZ에 나눠 그릴" 방법이 없어 대상에서 제외.
4. ~~`ELASTIC_BEANSTALK`가 USER와 바로 연결된 경우의 인터넷 아웃바운드 전송 요금(2.7절)~~ — 2026-12-16 구현 완료. `ELASTIC_BEANSTALK`에 기본 비용 계산이 생기면서(2.1절 참고) 전송 요금도 같이 반영했다(2.7절 참고).
5. ~~ECS(컨테이너 노드)의 기본 비용 계산 부재~~ — 2026-12-16 구현 완료. 이 캔버스의 `ECS` 노드는 "EC2 launch type"을 뜻해서(2.1절 참고), 새 가격 조사 없이 `WEB_SERVER`와 같은 EC2 인스턴스 프리셋·가격을 그대로 재사용했다.
6. ~~App Runner의 기본 비용 계산 부재~~ — 2026-12-16 구현 완료(2.9절 참고). ~~`ELASTIC_BEANSTALK`는 여전히 기본 비용 계산이 없다~~ — 2026-12-16 구현 완료(2.1절 참고). ECS와 같은 이유로 `WEB_SERVER`의 EC2 프리셋을 재사용했다.
7. ~~DynamoDB의 기본 비용 계산 부재~~ — 2026-12-16 구현 완료(2.10절 참고, On-Demand 모드만). **DynamoDB Provisioned 모드**(WCU/RCU 예약 + 오토스케일링)는 이 캔버스에 없는 새로운 입력 개념(용량 예약치, 오토스케일링 목표)이 필요해서 범위 밖으로 남겼다(성우 결정, 2026-12-16) — On-Demand에서 만든 RPS 기반 공식(아이템 크기·읽기쓰기비율 가정)은 나중에 Provisioned을 추가할 때도 재사용 가능하다.
8. ~~S3/SQS/SNS의 기본 비용 계산 부재~~ — 2026-12-16 구현 완료(2.11~2.13절 참고). **S3 Glacier의 검색(Retrieval) 요금과 조기 삭제 수수료**는 Expedited/Standard/Bulk 속도별 복잡도 때문에 범위 밖으로 남겼다(성우 결정, 2026-12-16) — 저장료+요청료만 우선 반영. **SNS의 이메일/SMS/모바일 푸시 구독 요금**도 이 캔버스에 해당 컴포넌트 타입이 없어서 범위 밖(SQS/Lambda 구독만 자동으로 무료 판정, 그 외는 전부 HTTP/HTTPS 유료로 간주).
9. ~~Route 53/WAF/Global Accelerator의 기본 비용 계산 부재~~ — 2026-12-16 구현 완료(2.14~2.16절 참고). **Route 53 호스팅 영역 개수 직접 입력 필드**는 TODO로 남겼다(성우 결정, 2026-12-16) — 지금은 노드 1개 = 영역 1개로 고정, 나중에 여러 도메인을 한 그림에 그리는 수요가 생기면 추가. **Route 53 라우팅 정책(지연 시간 기반/지리적/가중치) 선택 필드**도 TODO로 남겼다(같은 날 결정) — 지금은 표준 쿼리 단가만 반영. **Global Accelerator의 리전 쌍별 데이터 전송 프리미엄**은 이 프로젝트의 "단일 리전" 단순화 전제와 맞지 않아 범위 밖으로 남겼다(성우 결정, 2026-12-16) — 고정 시간당 요금만 반영.
10. ~~Kinesis Data Streams의 기본 비용 계산 부재~~ — 2026-12-16 구현 완료(2.17절 참고, On-Demand 모드만). **Kinesis Data Streams Provisioned 모드**(샤드 수 직접 관리 + 샤드-시간/PUT 페이로드 단위 요금)는 DynamoDB Provisioned와 같은 이유(이 캔버스에 없는 새로운 입력 개념인 "샤드 수"가 필요)로 범위 밖으로 남겼다(성우 결정, 2026-12-16) — On-Demand에서 만든 RPS 기반 공식(레코드 크기 가정, 컨슈머 수 자동 판단)은 나중에 Provisioned을 추가할 때도 재사용 가능하다. **확장/장기 보관 요금과 Enhanced Fan-Out**도 같은 날 범위 밖으로 남겼다.
11. ~~Kinesis Data Firehose의 기본 비용 계산 부재~~ — 2026-12-17 구현 완료(2.18절 참고). 소스(Direct PUT/Kinesis Data Streams) 구분은 요율이 같아서 애초에 범위에 넣지 않았다(2.18절 참고, 판별 로직 자체가 불필요). **수집 요금의 "반올림 없는 플랫 요금"(no-rounding) 대안**은 공식 가격 페이지의 기본 모델이 아니라서 채택하지 않았다(성우 결정, 2026-12-17) — 5KB 반올림 표준 티어 요금만 구현. **MSK를 소스로 쓰는 Firehose, Snowflake/Apache Iceberg 등 S3 외 목적지, VPC 전용 전달(VPC Delivery)**은 이 캔버스에 해당 컴포넌트/개념이 없어서 범위 밖.
12. **Glue 이후의 장기 미지원 목록(Glue, Athena, EMR, Cognito, Secrets Manager, Step Functions, EventBridge, AppSync, SES, EKS, SageMaker, Bedrock, Rekognition, Comprehend, KMS, CloudTrail, X-Ray, CodeBuild, CodePipeline, ECR, VPN Gateway, Direct Connect, Transit Gateway)는 성우 결정으로 일단 TODO로 남기고 중단했다(2026-12-17)** — Glue를 조사하던 중, ETL 작업 비용은 RPS가 아니라 "DPU-시간"(작업 DPU 수 × 실행 시간 × 월간 실행 횟수) 기준의 배치 작업이라, 지금까지의 "트래픽 전파 기반" 계산 모델과 입력 방식 자체가 다르다는 게 확인됐다(AWS Price List Bulk API, `AWSGlue` 서비스, usagetype `USE1-ETL-DPU-Hour` 등 — ETL/크롤러/Data Catalog/DataBrew/Interactive Session 등 과금 항목이 많아 범위 확정이 더 필요함). 나중에 이 장기 목록을 다시 시작할 때는 Glue부터, "DPU-시간 직접 입력" 방식(Fargate의 vCPU/메모리 시간당 요금과 비슷한 패턴)으로 범위를 좁혀 진행한다.
