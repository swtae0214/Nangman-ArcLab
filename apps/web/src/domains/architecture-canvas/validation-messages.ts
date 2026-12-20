/**
 * V8: 정적 검증 패널의 위반/통과 행을 펼쳤을 때, DB에서 오는 일반적인 규칙 설명(description) 대신
 * "내 그림 기준 맞춤 문장"을 보여주기 위한 규칙 코드별 문구 틀. 노드 이름(labelText, "·"로 이어붙인
 * 문자열)만 끼워 넣으면 완성되는 구조라, 문구를 고치고 싶을 때 이 파일 하나만 보면 된다.
 *
 * 규칙 코드가 이 표에 없으면(새 규칙을 추가했는데 아직 문구를 안 채운 경우) 호출하는 쪽이 기존
 * description을 그대로 보여주는 걸로 자연스럽게 대체한다 — 여기서 억지로 기본값을 만들지 않는다.
 */

export interface ViolatedMessage {
  problem: string;
  direction: string;
}

export interface PassedMessage {
  checked: string;
  result: string;
}

type ViolatedMessageBuilder = (labelText: string) => ViolatedMessage;
type PassedMessageBuilder = (labelText: string) => PassedMessage;

export const VIOLATED_MESSAGES: Record<string, ViolatedMessageBuilder> = {
  "SPOF-001": (labelText) => ({
    problem: `"${labelText}"가 단일 장애점(SPOF)이에요 — 이 노드가 멈추면 로드밸런서에서 DB까지 가는 길이 완전히 끊겨요.`,
    direction: `"${labelText}"를 여러 대로 늘리거나, 다른 경로로도 DB에 닿을 수 있게 연결선을 추가하세요.`,
  }),
  "MULTIAZ-001": (labelText) => ({
    problem: `"${labelText}"가 Multi-AZ(또는 Multi-Region) 그룹 밖에 있어요.`,
    direction: `"${labelText}"를 Multi-AZ 그룹 안으로 옮기세요.`,
  }),
  "MULTIAZ-002": (labelText) => ({
    problem: `"${labelText}"가 Multi-AZ(또는 Multi-Region) 그룹 밖에 있어요.`,
    direction: `"${labelText}"를 Multi-AZ 그룹 안으로 옮기세요.`,
  }),
  "ASG-001": (labelText) => ({
    problem: `"${labelText}"가 Auto Scaling Group 밖에 있거나, 그룹 안의 유효 대수가 2대 미만이에요.`,
    direction: `"${labelText}"를 Auto Scaling Group 안에 넣고, 최소 2대 이상이 되게 하세요.`,
  }),
  "ASG-002": (labelText) => ({
    problem: `"${labelText}"가 서로 다른 가용 영역(AZ)에 나뉘어 있지 않아요(또는 AZ 박스를 그리지 않았어요).`,
    direction: `"${labelText}"를 서로 다른 가용 영역(AZ) 박스 안에 나눠 배치하세요.`,
  }),
  "FARGATE-001": (labelText) => ({
    problem: `"${labelText}"가 ECS 서비스 밖에 있거나, 서비스 안의 유효 태스크 수가 2개 미만이에요.`,
    direction: `"${labelText}"를 ECS 서비스 안에 넣고, 태스크 수를 2개 이상으로 늘리세요.`,
  }),
  "FARGATE-002": (labelText) => ({
    problem: `"${labelText}"가 서로 다른 가용 영역(AZ)에 나뉘어 있지 않아요(또는 AZ 박스를 그리지 않았어요).`,
    direction: `"${labelText}"를 서로 다른 가용 영역(AZ) 박스 안에 나눠 배치하세요.`,
  }),
  "NAT-001": (labelText) => ({
    problem: `"${labelText}" 하나뿐이라, 이 가용 영역(또는 NAT Gateway 자체)에 장애가 나면 아웃바운드 트래픽이 전부 끊겨요.`,
    direction: `다른 가용 영역에도 NAT Gateway를 하나 더 추가하세요(최소 2개).`,
  }),
  "APPRUNNER-001": (labelText) => ({
    problem: `"${labelText}"의 최소 인스턴스 수(min size)가 2 미만이에요.`,
    direction: `"${labelText}"의 최소 인스턴스 수를 2 이상으로 설정하세요.`,
  }),
  "QUEUE-001": (labelText) => ({
    problem: `"${labelText}"의 유입 속도가 컨슈머 처리 능력을 넘었어요 — 메시지(레코드)가 쌓이기 시작해요.`,
    direction: `"${labelText}"의 컨슈머(처리하는 쪽) 수를 늘리거나 처리 능력을 올리세요.`,
  }),
  "SEC-001": (labelText) => ({
    problem: `"${labelText}"가 Public Subnet 안에 직접 배치돼 있어요 — 인터넷에서 접근 가능한 경로가 생겨요.`,
    direction: `"${labelText}"를 Private Subnet으로 옮기세요.`,
  }),
  "SEC-002": (labelText) => ({
    problem: `"${labelText}"에 WAF가 연결돼 있지 않아요(그 앞 CDN에도 없어요) — SQL 인젝션 같은 흔한 웹 공격을 막을 수 없어요.`,
    direction: `"${labelText}"(또는 그 앞 CDN)에 WAF를 연결하세요.`,
  }),
  "SEC-003": (labelText) => ({
    problem: `"${labelText}"에 KMS가 연결돼 있지 않아요 — 평문으로 저장되고 있을 수 있어요.`,
    direction: `"${labelText}"에 KMS(암호화 키) 노드를 연결하세요.`,
  }),
  "DB-002": (labelText) => ({
    problem: `"${labelText}"만 있고 읽기 확장용 복제본이 없어요 — 읽기 트래픽을 분산할 수 없어요.`,
    direction: `"${labelText}"에 Read Replica를 추가하세요.`,
  }),
};

export const PASSED_MESSAGES: Record<string, PassedMessageBuilder> = {
  "SPOF-001": () => ({
    checked: "로드밸런서에서 DB까지 가는 길에 단일 장애점이 있는지",
    result: "단일 장애점이 없어요 — 어떤 노드 하나가 멈춰도 다른 경로로 DB까지 갈 수 있어요.",
  }),
  "MULTIAZ-001": (labelText) => ({
    checked: "DB(Primary/Replica)·Redshift·OpenSearch가 Multi-AZ 그룹 안에 있는지",
    result: `"${labelText}"가 Multi-AZ 그룹 안에 있어요.`,
  }),
  "MULTIAZ-002": (labelText) => ({
    checked: "캐시가 Multi-AZ 그룹 안에 있는지",
    result: `"${labelText}"가 Multi-AZ 그룹 안에 있어요.`,
  }),
  "ASG-001": (labelText) => ({
    checked: "웹 서버/ECS/Elastic Beanstalk가 Auto Scaling Group 안에 2대 이상 있는지",
    result: `"${labelText}"가 Auto Scaling Group 안에서 2대 이상으로 이중화돼 있어요.`,
  }),
  "ASG-002": (labelText) => ({
    checked: "Auto Scaling Group 멤버들이 서로 다른 가용 영역(AZ)에 나뉘어 있는지",
    result: `"${labelText}"가 서로 다른 가용 영역(AZ)에 나뉘어 배치돼 있어요.`,
  }),
  "FARGATE-001": (labelText) => ({
    checked: "Fargate 컨테이너가 ECS 서비스 안에 2개 이상 있는지",
    result: `"${labelText}"가 ECS 서비스 안에서 2개 이상으로 이중화돼 있어요.`,
  }),
  "FARGATE-002": (labelText) => ({
    checked: "ECS 서비스 안의 Fargate 태스크들이 서로 다른 가용 영역(AZ)에 나뉘어 있는지",
    result: `"${labelText}"가 서로 다른 가용 영역(AZ)에 나뉘어 배치돼 있어요.`,
  }),
  "NAT-001": (labelText) => ({
    checked: "NAT Gateway가 2개 이상 있는지",
    result: `"${labelText}"로 NAT Gateway가 2개 이상 있어요.`,
  }),
  "APPRUNNER-001": (labelText) => ({
    checked: "App Runner의 최소 인스턴스 수가 2 이상인지",
    result: `"${labelText}"의 최소 인스턴스 수가 2 이상이에요.`,
  }),
  "QUEUE-001": (labelText) => ({
    checked: "SQS/Kinesis Data Streams의 유입 속도가 컨슈머 처리 능력을 넘는지",
    result: `"${labelText}"는 유입 속도가 컨슈머 처리 능력 안에 있어요.`,
  }),
  "SEC-001": (labelText) => ({
    checked: "데이터 저장소가 Public Subnet 안에 직접 배치돼 있는지",
    result: `"${labelText}"는 Public Subnet 밖에 있어요.`,
  }),
  "SEC-002": (labelText) => ({
    checked: "진입점(로드밸런서/API Gateway)에 WAF가 연결돼 있는지",
    result: `"${labelText}"에 WAF가 연결돼 있어요.`,
  }),
  "SEC-003": (labelText) => ({
    checked: "RDS/OpenSearch/DocumentDB에 KMS가 연결돼 있는지",
    result: `"${labelText}"에 KMS가 연결돼 있어요.`,
  }),
  "DB-002": (labelText) => ({
    checked: "1차 DB(Primary/Aurora/DocumentDB)에 읽기 확장용 복제본이 있는지",
    result: `"${labelText}"에 복제본이 있어요.`,
  }),
};
