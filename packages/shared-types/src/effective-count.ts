/**
 * 2단계 후속: 비용 계산(인스턴스 수 곱셈)과 ASG-001/FARGATE-001(그룹 내 최소 2대 이상 이중화
 * 판정)이 전부 "노드 하나가 실제로 몇 대/몇 태스크를 나타내는가"를 같은 방식으로 읽어야 한다 —
 * 전에는 비용 쪽만 `node.data.instanceCount ?? 1`을 썼고 규칙 쪽은 이 필드를 전혀 안 읽어서(노드
 * 개수만 셈) 두 계산이 서로 다른 전제를 쓰고 있었다. 이 함수가 그 단일 출처다.
 *
 * M/M/c 큐잉 시뮬레이션의 c(서버 수)는 정수여야 계산이 성립해서, 소수는 버림(올림이 아니라 내림 —
 * "0.9대"를 "1대"로 과대평가하지 않는다)으로 정수화하고, 그 결과가 1 미만(0, 음수, NaN, undefined
 * 포함)이면 최소 1대로 본다 — 노드가 캔버스에 그려져 있다는 것 자체가 최소 1대가 있다는 뜻이라서다.
 */
export function normalizeInstanceCount(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw)) return 1;
  const floored = Math.floor(raw);
  return floored < 1 ? 1 : floored;
}
