/**
 * 제품 이름이 아직 확정 전(최종 이름 변경 가능)이라, 랜딩 페이지에서 이름을 쓰는 모든 곳이 이
 * 상수 하나만 보도록 모아뒀다. 이름이 바뀌면 여기만 고치면 된다.
 *
 * 엔진/시뮬레이션/검증 로직, 저장 데이터 키, API 경로, 세션 쿠키 이름(archlab_session), Harbor/DB
 * 등 인프라 설정은 이 이름과 무관하게 별도로 관리되므로 여기서 건드리지 않는다.
 */
export const siteConfig = {
  name: "Bluprif",
  nameLower: "bluprif",
  tagline: "AWS 구성도를 그리면 비용과 약점이 바로 보여요",
  author: "Seongwoo",
  team: "Nangman Infra",
  githubUrl: "https://github.com/swtae0214/Nangman-ArcLab",
  appUrl: "https://bluprif.nangman.cloud",
} as const;
