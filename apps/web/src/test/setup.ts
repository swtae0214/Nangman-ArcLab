import "@testing-library/jest-dom";
import { beforeEach } from "vitest";
import { installIntersectionObserverMock } from "./intersection-observer-mock";

// jsdom의 localStorage·URL은 한 테스트 파일 안의 여러 테스트가 서로 공유해버린다 — 어떤 테스트가
// "표 보기"로 바꾸거나 localStorage에 값을 쓰면, 그 값이 같은 파일의 다음 테스트에도 그대로 남아
// 테스트 실행 순서에 따라 결과가 달라지는 사고로 이어질 수 있다. 매 테스트 시작 전에 둘 다 초기화해서
// 테스트 간 격리를 보장한다.
beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
});

// jsdom은 requestAnimationFrame과 IntersectionObserver를 구현하지 않아서, 랜딩 페이지의
// 스크롤/카운트업 연출 훅들이 렌더링만 해도 터진다. setTimeout 기반의 최소 폴리필과 스텁으로 대체한다.
if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = (callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(performance.now()), 0) as unknown as number;
  window.cancelAnimationFrame = (handle: number) => window.clearTimeout(handle);
}

// jsdom엔 ResizeObserver도 없어서(Scrollytelling의 useStageCenterStyle이 씀), observe/unobserve만
// 흉내 내는 최소 스텁으로 대체한다 — 크기 변화를 실제로 감지할 필요는 없고, 터지지만 않으면 된다.
if (!window.ResizeObserver) {
  window.ResizeObserver = class ResizeObserverStub {
    observe() {
      // 크기 변화를 실제로 감지할 필요는 없고, 터지지만 않으면 된다 — 의도적으로 비워 둔다.
    }
    unobserve() {
      // 위와 같은 이유로 의도적으로 비워 둔다.
    }
    disconnect() {
      // 위와 같은 이유로 의도적으로 비워 둔다.
    }
  };
}

beforeEach(() => {
  installIntersectionObserverMock();
});
