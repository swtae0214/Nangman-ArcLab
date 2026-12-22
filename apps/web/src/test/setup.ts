import "@testing-library/jest-dom";
import { beforeEach } from "vitest";

// jsdom의 localStorage·URL은 한 테스트 파일 안의 여러 테스트가 서로 공유해버린다 — 어떤 테스트가
// "표 보기"로 바꾸거나 localStorage에 값을 쓰면, 그 값이 같은 파일의 다음 테스트에도 그대로 남아
// 테스트 실행 순서에 따라 결과가 달라지는 사고로 이어질 수 있다. 매 테스트 시작 전에 둘 다 초기화해서
// 테스트 간 격리를 보장한다.
beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
});
